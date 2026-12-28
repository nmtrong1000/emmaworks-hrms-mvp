import { DOTS, buildTemplate, readDocx } from './support/word-files';
import { type Actor, TestWorld, readData, readError } from './support/world';

const PROBATION = {
  number: '001/2027/HĐLĐ',
  type: 'PROBATION',
  startDate: '2027-01-04',
  endDate: '2027-03-04',
  probationJobGroup: 'COLLEGE_LEVEL',
  legalException: null,
  jobTitle: 'Nhân viên kinh doanh',
  salary: '12000000',
};

const INDEFINITE = {
  ...PROBATION,
  type: 'INDEFINITE_TERM',
  endDate: null,
  probationJobGroup: null,
};

const FILE_ID = '00000000-0000-4000-8000-00000000000f';
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000001';

const world = new TestWorld();
let lan: Actor;
let anId: string;
let lunchId: string;

beforeAll(() => world.start());
afterAll(() => world.stop());

beforeEach(async () => {
  await world.reset();
  world.setNow('2027-01-04T03:00:00.000Z');
  lan = await world.addActor('lan@emmaworks.store', 'HR', await addEmployee('NV001', 'Lan'));
  anId = await addEmployee('NV002', 'Nguyễn Văn An');
  lunchId = (await world.prisma.allowanceType.create({ data: { name: 'Ăn trưa' } })).id;
  await world.prisma.companyDetails.create({
    data: {
      id: '00000000-0000-4000-8000-000000000001',
      name: 'Công ty TNHH Emmaworks',
      taxCode: '0101234567',
      address: '12 Lý Thường Kiệt, Hà Nội',
      legalRepresentative: 'Trần Văn Hùng',
      legalRepresentativeTitle: 'Giám đốc',
    },
  });
});

async function addEmployee(code: string, fullName: string): Promise<string> {
  const id = await world.addEmployee({ code, fullName, workEmail: `${code}@emmaworks.store` });
  await world.prisma.employee.update({
    where: { id },
    data: { contractType: null, startDate: new Date('2027-01-04T00:00:00.000Z') },
  });
  return id;
}

async function addTemplate(
  kind: 'PROBATION' | 'INDEFINITE_TERM' | 'APPENDIX',
  lines: Parameters<typeof buildTemplate>[0],
  header?: string,
): Promise<void> {
  const { content, tagMap } = buildTemplate(lines, header);
  await world.prisma.contractTemplate.create({
    data: { kind, fileId: FILE_ID, fileName: 'mau.docx', tagMap: { ...tagMap } },
  });
  world.files.contents.set(`contract-templates/${FILE_ID}`, content);
}

function send(path: string, body: object = {}, actor = lan) {
  return world.http().post(`/contracts${path}`).set('Authorization', actor.token).send(body);
}

async function addContract(body: object): Promise<string> {
  const response = await send('', { employeeId: anId, allowances: [], ...body }).expect(201);
  return readData<{ id: string }>(response).id;
}

async function setSignedCopy(where: object, signedCopyFileId: string | null): Promise<void> {
  await world.prisma.contractVersion.updateMany({ where, data: { signedCopyFileId } });
}

/** Signs what is there first: only then can an appendix be added. */
async function addAppendix(contractId: string, body: object): Promise<string> {
  await setSignedCopy({ contractId }, FILE_ID);
  const { jobTitle, salary } = PROBATION;
  const response = await send(`/${contractId}/appendices`, {
    jobTitle,
    salary,
    allowances: [],
    otherTerms: null,
    ...body,
  }).expect(201);
  return readData<{ appendices: { id: string }[] }>(response).appendices[0].id;
}

function readMadeFile(response: { body: unknown }): string[] {
  const { pathname } = new URL(readData<{ url: string }>(response).url);
  return readDocx(world.files.contents.get(pathname.slice(1)) ?? Buffer.alloc(0));
}

describe('AC-15.04 HR downloads a contract as a filled Word file', () => {
  describe('given An’s probation contract with 12,000,000 and “Ăn trưa” 730,000', () => {
    let contractId: string;

    beforeEach(async () => {
      contractId = await addContract({
        ...PROBATION,
        allowances: [{ allowanceTypeId: lunchId, amount: '730000' }],
      });
    });

    it('when Lan makes the file, then every tag has its value', async () => {
      await addTemplate(
        'PROBATION',
        [
          '[company.tax_code], [company.legal_representative], [company.legal_representative_title]',
          ['Tên: [employee.full_name]'],
          'Số [contract.number] từ [contract.start_date] đến [contract.end_date]',
          'Lương [contract.base_salary] đồng ([contract.base_salary_words]), [contract.job_title]',
          '[contract.allowances]',
        ],
        '[company.name]',
      );

      const response = await send(`/${contractId}/make-file`).expect(200);

      expect(readMadeFile(response)).toEqual([
        'Công ty TNHH Emmaworks',
        '0101234567, Trần Văn Hùng, Giám đốc',
        'Tên: Nguyễn Văn An',
        'Số 001/2027/HĐLĐ từ 04/01/2027 đến 04/03/2027',
        'Lương 12.000.000 đồng (Mười hai triệu đồng), Nhân viên kinh doanh',
        'Ăn trưa: 730.000 đồng/tháng',
      ]);
    });

    it('when the national ID is on the profile, then the file has it', async () => {
      await world
        .http()
        .patch(`/employees/${anId}`)
        .set('Authorization', lan.token)
        .send({ nationalIdNumber: '001095012345', gender: 'MALE', dateOfBirth: '1995-02-03' })
        .expect(200);
      await addTemplate('PROBATION', [
        '[employee.id_number], [employee.gender], [employee.birth_date]',
      ]);

      const response = await send(`/${contractId}/make-file`).expect(200);

      expect(readMadeFile(response)[1]).toBe('001095012345, Nam, 03/02/1995');
    });

    it('when Lan makes the file, then the link names the contract and the employee', async () => {
      await addTemplate('PROBATION', ['[contract.base_salary]']);

      const response = await send(`/${contractId}/make-file`).expect(200);

      const url = new URL(readData<{ url: string }>(response).url);
      expect(url.searchParams.get('response-content-disposition')).toContain(
        '001-2027-HĐLĐ Nguyễn Văn An.docx',
      );
      expect(url.pathname).toMatch(/^\/exports\//);
    });
  });

  describe('given An has an indefinite-term contract without allowances', () => {
    it('when Lan makes the file, then the end keeps its dots and the allowances say so', async () => {
      const contractId = await addContract(INDEFINITE);
      await addTemplate('INDEFINITE_TERM', ['[contract.end_date]', '[contract.allowances]']);

      const response = await send(`/${contractId}/make-file`).expect(200);

      expect(readMadeFile(response).slice(1)).toEqual([DOTS, 'Không có']);
    });
  });

  describe('given no contract has the id', () => {
    it('when Lan makes the file, then it is not found', async () => {
      await send(`/${UNKNOWN_ID}/make-file`).expect(404);
    });
  });
});

describe('AC-15.05 HR downloads an appendix with only the terms it changes', () => {
  describe('given An’s contract has a template for appendices', () => {
    let contractId: string;

    beforeEach(async () => {
      contractId = await addContract(INDEFINITE);
      await addTemplate('APPENDIX', [
        '[contract.number]',
        'ngày [appendix.date_day] tháng [appendix.date_month] năm [appendix.date_year]',
        '[appendix.changed_terms]',
      ]);
    });

    it('when the appendix raises the salary, then the file has only that term', async () => {
      const id = await addAppendix(contractId, { salary: '17000000', effectiveFrom: '2027-07-01' });

      const response = await send(`/${contractId}/appendices/${id}/make-file`).expect(200);

      expect(readMadeFile(response).slice(1)).toEqual([
        '001/2027/HĐLĐ',
        'ngày 01 tháng 07 năm 2027',
        'Mức lương: 17.000.000 đồng/tháng (Mười bảy triệu đồng)',
      ]);
    });

    it('when it changes the rest, then each change has a line, and the salary none', async () => {
      const id = await addAppendix(contractId, {
        jobTitle: 'Trưởng nhóm',
        allowances: [{ allowanceTypeId: lunchId, amount: '730000' }],
        otherTerms: 'Làm việc từ xa thứ Sáu.',
        effectiveFrom: '2027-07-01',
      });

      const response = await send(`/${contractId}/appendices/${id}/make-file`).expect(200);

      expect(readMadeFile(response)[3].split('\n')).toEqual([
        'Chức danh: Trưởng nhóm',
        'Phụ cấp: Ăn trưa 730.000 đồng/tháng',
        'Làm việc từ xa thứ Sáu.',
      ]);
    });

    it('when a second appendix follows, then it is compared with the first', async () => {
      await addAppendix(contractId, { salary: '17000000', effectiveFrom: '2027-07-01' });
      const id = await addAppendix(contractId, {
        salary: '17000000',
        jobTitle: 'Trưởng nhóm',
        effectiveFrom: '2027-10-01',
      });

      const response = await send(`/${contractId}/appendices/${id}/make-file`).expect(200);

      expect(readMadeFile(response)[3]).toBe('Chức danh: Trưởng nhóm');
    });

    it('when the appendix does not exist, then it is not found', async () => {
      await send(`/${contractId}/appendices/${UNKNOWN_ID}/make-file`).expect(404);
    });
  });
});

describe('AC-15.06 without its template a file is refused', () => {
  describe('given only indefinite term has a template', () => {
    beforeEach(async () => {
      await addTemplate('INDEFINITE_TERM', ['[contract.base_salary]']);
    });

    it('when Lan makes the file of a probation contract, then it is refused', async () => {
      const contractId = await addContract(PROBATION);

      const response = await send(`/${contractId}/make-file`).expect(422);

      expect(readError(response).code).toBe('CONTRACTS_TEMPLATE_MISSING');
    });

    it('when Lan makes the file of an indefinite-term contract, then she gets it', async () => {
      const contractId = await addContract(INDEFINITE);

      const response = await send(`/${contractId}/make-file`).expect(200);

      expect(readMadeFile(response)[1]).toBe('12.000.000');
    });

    it('when Lan makes the file of an appendix, then it is refused', async () => {
      const contractId = await addContract(INDEFINITE);
      const id = await addAppendix(contractId, { salary: '17000000', effectiveFrom: '2027-07-01' });

      const response = await send(`/${contractId}/appendices/${id}/make-file`).expect(422);

      expect(readError(response).code).toBe('CONTRACTS_TEMPLATE_MISSING');
    });
  });
});

describe('AC-15.07 the workplace is the company address', () => {
  describe('given the company address is “12 Lý Thường Kiệt, Hà Nội”', () => {
    it('when Lan makes a contract file, then its workplace is that address', async () => {
      const contractId = await addContract(PROBATION);
      await addTemplate('PROBATION', ['Nơi làm việc: [company.address]']);

      const response = await send(`/${contractId}/make-file`).expect(200);

      expect(readMadeFile(response)[1]).toBe('Nơi làm việc: 12 Lý Thường Kiệt, Hà Nội');
    });
  });
});

describe('AC-15.09 the dots of the form stay where data is missing', () => {
  describe('given An has no national ID and the company details are not saved', () => {
    beforeEach(async () => {
      await world.prisma.companyDetails.deleteMany();
    });

    it('when Lan makes the file, then those keep their dots and the rest is filled in', async () => {
      const contractId = await addContract(PROBATION);
      await addTemplate('PROBATION', [
        '[employee.full_name], [employee.id_number]',
        '[company.name]',
      ]);

      const response = await send(`/${contractId}/make-file`).expect(200);

      expect(readMadeFile(response).slice(1)).toEqual([`Nguyễn Văn An, ${DOTS}`, DOTS]);
    });
  });
});

describe('AC-15.10 a signed paper has no Word file', () => {
  describe('given An’s contract and its appendix have templates', () => {
    let contractId: string;
    let appendixId: string;

    beforeEach(async () => {
      contractId = await addContract(INDEFINITE);
      appendixId = await addAppendix(contractId, {
        salary: '17000000',
        effectiveFrom: '2027-07-01',
      });
      await addTemplate('INDEFINITE_TERM', ['[contract.base_salary]']);
    });

    it('when the contract is signed, then its file is refused', async () => {
      await setSignedCopy({ contractId, sequence: 0 }, FILE_ID);

      const response = await send(`/${contractId}/make-file`).expect(422);

      expect(readError(response).code).toBe('CONTRACTS_SIGNED');
    });

    it('when the appendix is signed, then its file is refused', async () => {
      await setSignedCopy({ id: appendixId }, FILE_ID);

      const response = await send(`/${contractId}/appendices/${appendixId}/make-file`).expect(422);

      expect(readError(response).code).toBe('CONTRACTS_SIGNED');
    });

    it('when only the appendix is signed, then the file of the contract is made', async () => {
      await setSignedCopy({ contractId, sequence: 0 }, null);
      await setSignedCopy({ id: appendixId }, FILE_ID);

      const response = await send(`/${contractId}/make-file`).expect(200);

      expect(readMadeFile(response)[1]).toBe('12.000.000');
    });
  });
});
