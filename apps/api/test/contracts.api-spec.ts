import { type Actor, TestWorld, readData, readError, readMeta } from './support/world';

interface Terms {
  readonly jobTitle: string;
  readonly salary: string;
  readonly allowances: { allowanceTypeId: string; allowanceTypeName: string; amount: string }[];
}

interface Appendix extends Terms {
  readonly id: string;
  readonly effectiveFrom: string;
  readonly signedCopy: { fileName: string } | null;
}

interface Contract extends Terms {
  readonly id: string;
  readonly number: string;
  readonly type: string;
  readonly startDate: string;
  readonly endDate: string | null;
  readonly effectiveEndDate: string | null;
  readonly status: string;
  readonly probationJobGroup: string | null;
  readonly currentTerms: Terms;
  readonly signedCopy: { fileName: string; sizeBytes: number; uploadedAt: string } | null;
  readonly appendices: Appendix[];
  readonly canEdit: boolean;
}

interface ListedContract {
  readonly id: string;
  readonly number: string;
  readonly employeeName: string;
}

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000001';

const TERMS = {
  jobTitle: 'Nhân viên kinh doanh',
  salary: '12000000',
  allowances: [] as { allowanceTypeId: string; amount: string }[],
};

const PROBATION = {
  ...TERMS,
  number: '001/2027/HĐLĐ',
  type: 'PROBATION',
  startDate: '2027-01-04',
  endDate: '2027-03-04',
  probationJobGroup: 'COLLEGE_LEVEL',
  legalException: null,
};

const DEFINITE = {
  ...TERMS,
  number: '002/2027/HĐLĐ',
  type: 'DEFINITE_TERM',
  startDate: '2027-03-05',
  endDate: '2030-03-04',
  probationJobGroup: null,
  legalException: null,
};

const INDEFINITE = {
  ...DEFINITE,
  number: '003/2027/HĐLĐ',
  type: 'INDEFINITE_TERM',
  endDate: null,
};

const APPENDIX = { ...TERMS, salary: '17000000', effectiveFrom: '2027-07-01', otherTerms: null };

const world = new TestWorld();
let lan: Actor;
let anId: string;

beforeAll(() => world.start());
afterAll(() => world.stop());

beforeEach(async () => {
  await world.reset();
  world.setNow('2027-01-04T03:00:00.000Z');
  lan = await world.addActor('lan@emmaworks.store', 'HR', await addNewEmployee('NV001', 'Lan'));
  anId = await addNewEmployee('NV002', 'An');
});

async function addNewEmployee(code: string, fullName: string): Promise<string> {
  const id = await world.addEmployee({ code, fullName, workEmail: `${code}@emmaworks.store` });
  await world.prisma.employee.update({
    where: { id },
    data: { contractType: null, startDate: new Date('2027-01-04T00:00:00.000Z') },
  });
  return id;
}

/** A profile of before the contracts, with its contract type on it. */
async function addExistingEmployee(
  code: string,
  fullName: string,
  more: { officialStartDate: string | null; priorDefiniteTerms?: number },
): Promise<string> {
  const id = await world.addEmployee({ code, fullName, workEmail: `${code}@emmaworks.store` });
  const { officialStartDate, priorDefiniteTerms } = more;
  await world.prisma.employee.update({
    where: { id },
    data: {
      contractType: 'DEFINITE_TERM',
      startDate: new Date('2023-04-01T00:00:00.000Z'),
      officialStartDate:
        officialStartDate === null ? null : new Date(`${officialStartDate}T00:00:00.000Z`),
      priorDefiniteTerms,
    },
  });
  return id;
}

async function addType(name: string, active = true): Promise<string> {
  return (await world.prisma.allowanceType.create({ data: { name, active } })).id;
}

function create(body: object, actor: Actor = lan) {
  return world
    .http()
    .post('/contracts')
    .set('Authorization', actor.token)
    .send({ employeeId: anId, ...body });
}

async function add(body: object, actor: Actor = lan): Promise<Contract> {
  return readData<Contract>(await create(body, actor).expect(201));
}

function send(method: 'post' | 'patch' | 'delete', path: string, body?: object, actor = lan) {
  return world.http()[method](`/contracts/${path}`).set('Authorization', actor.token).send(body);
}

async function list(employeeId = anId, actor: Actor = lan, query = ''): Promise<Contract[]> {
  const response = await world
    .http()
    .get(`/contracts?employeeId=${employeeId}${query}`)
    .set('Authorization', actor.token)
    .expect(200);
  const found = readData<ListedContract[]>(response);
  return Promise.all(found.map(({ id }) => getContract(id, actor)));
}

async function getContract(id: string, actor: Actor = lan): Promise<Contract> {
  const response = await world
    .http()
    .get(`/contracts/${id}`)
    .set('Authorization', actor.token)
    .expect(200);
  return readData<Contract>(response);
}

async function upload(sizeBytes = 1000, contentType = 'application/pdf'): Promise<string> {
  const response = await send('post', 'signed-copy-uploads', {
    fileName: 'hop-dong.pdf',
    contentType: 'application/pdf',
  });
  const { uploadKey } = readData<{ uploadKey: string }>(response);
  world.files.files.set(uploadKey, { sizeBytes, contentType });
  return uploadKey;
}

async function sign(path: string) {
  const uploadKey = await upload();
  return send('post', `${path}/attach-signed-copy`, { uploadKey, fileName: 'hop-dong.pdf' }).expect(
    200,
  );
}

function listAudit(entityType: 'CONTRACT' | 'CONTRACT_APPENDIX') {
  return world.prisma.auditLogEntry.findMany({
    where: { entityType },
    orderBy: { createdAt: 'asc' },
  });
}

describe('AC-14.01 HR creates a contract with a proposed number', () => {
  describe('given An has no contract', () => {
    it('when Lan adds a probation contract with an allowance, then it is listed with its values', async () => {
      const lunchId = await addType('Ăn trưa');

      await add({ ...PROBATION, allowances: [{ allowanceTypeId: lunchId, amount: '730000' }] });

      const terms = {
        jobTitle: 'Nhân viên kinh doanh',
        salary: '12000000',
        allowances: [{ allowanceTypeId: lunchId, allowanceTypeName: 'Ăn trưa', amount: '730000' }],
      };
      expect(await list()).toEqual([
        {
          id: expect.any(String),
          employeeId: anId,
          employeeCode: 'NV002',
          employeeName: 'An',
          number: '001/2027/HĐLĐ',
          type: 'PROBATION',
          startDate: '2027-01-04',
          endDate: '2027-03-04',
          effectiveEndDate: '2027-03-04',
          probationJobGroup: 'COLLEGE_LEVEL',
          legalException: null,
          status: 'IN_EFFECT',
          ...terms,
          currentTerms: terms,
          signedCopy: null,
          appendices: [],
          canEdit: true,
          isOwn: false,
        },
      ]);
    });

    it('when Lan adds a contract, then its salary and allowances are encrypted in the database', async () => {
      const lunchId = await addType('Ăn trưa');

      await add({ ...PROBATION, allowances: [{ allowanceTypeId: lunchId, amount: '730000' }] });

      const saved = await world.prisma.contractVersion.findMany({ include: { allowances: true } });
      expect(JSON.stringify(saved)).not.toMatch(/12000000|730000/);
    });

    it.each([
      ['salary', { salary: '0' }],
      ['salary', { salary: '12000000.5' }],
      ['jobTitle', { jobTitle: ' ' }],
      ['number', { number: ' ' }],
      ['startDate', { startDate: '2027-02-30' }],
      ['endDate', { endDate: '2027-01-03' }],
      ['endDate', { endDate: null }],
      ['endDate', { ...INDEFINITE, endDate: '2027-12-31' }],
      ['probationJobGroup', { probationJobGroup: null }],
      ['probationJobGroup', { ...DEFINITE, probationJobGroup: 'OTHER' }],
      ['legalException', { legalException: 'OLDER_WORKER' }],
    ])('when Lan enters a wrong %s, then it is refused: %j', async (field, change) => {
      const response = await create({ ...PROBATION, ...change }).expect(400);

      expect(readError(response).details.map((detail) => detail.field)).toContain(field);
    });

    it('when Lan adds the same allowance type twice, then it is refused', async () => {
      const allowance = { allowanceTypeId: await addType('Ăn trưa'), amount: '1' };

      await create({ ...PROBATION, allowances: [allowance, allowance] }).expect(400);
    });

    it('when Lan adds a contract that starts before the employee, then it is refused', async () => {
      const response = await create({ ...PROBATION, startDate: '2027-01-03' }).expect(422);

      expect(readError(response).code).toBe('CONTRACTS_BEFORE_EMPLOYMENT');
    });

    it('when Lan adds a contract for someone who does not exist, then it is not found', async () => {
      await create({ ...PROBATION, employeeId: UNKNOWN_ID }).expect(404);
    });

    it('when An has resigned, then a contract is refused', async () => {
      await world.prisma.employee.update({
        where: { id: anId },
        data: { status: 'RESIGNED', lastWorkingDay: new Date('2027-01-31T00:00:00.000Z') },
      });

      const response = await create(PROBATION).expect(422);

      expect(readError(response).code).toBe('CONTRACTS_RESIGNED');
    });
  });

  describe('given the numbers of 2027 and 2028', () => {
    async function getNextNumber(year: number): Promise<string> {
      const response = await world
        .http()
        .get(`/contracts/next-number?year=${year}`)
        .set('Authorization', lan.token)
        .expect(200);
      return readData<{ number: string }>(response).number;
    }

    it('when no contract exists, then 001/2027/HĐLĐ is proposed', async () => {
      expect(await getNextNumber(2027)).toBe('001/2027/HĐLĐ');
    });

    it('when 012/2027/HĐLĐ exists, then 013/2027/HĐLĐ is proposed', async () => {
      await add({ ...PROBATION, number: '012/2027/HĐLĐ' });

      expect(await getNextNumber(2027)).toBe('013/2027/HĐLĐ');
    });

    it('when 999/2027/HĐLĐ exists, then 1000/2027/HĐLĐ is proposed', async () => {
      await add({ ...PROBATION, number: '999/2027/HĐLĐ' });

      expect(await getNextNumber(2027)).toBe('1000/2027/HĐLĐ');
    });

    it('when only 2027 has contracts, then 2028 starts at 001 again', async () => {
      await add({ ...PROBATION, number: '012/2027/HĐLĐ' });

      expect(await getNextNumber(2028)).toBe('001/2028/HĐLĐ');
    });

    it('when a number has another form, then it is not counted', async () => {
      await add({ ...PROBATION, number: 'HD-77/2027' });

      expect(await getNextNumber(2027)).toBe('001/2027/HĐLĐ');
    });

    it('when Lan uses a number that is taken, then nothing is saved', async () => {
      await add({ ...PROBATION, number: '012/2027/HĐLĐ' });

      const response = await create({ ...DEFINITE, number: '012/2027/HĐLĐ' }).expect(422);

      expect(readError(response).code).toBe('CONTRACTS_NUMBER_TAKEN');
    });
  });
});

describe('AC-14.02 HR picks allowances only from the active types', () => {
  describe('given “Xăng xe” is on An’s contract and then deactivated', () => {
    let fuelId: string;
    let contract: Contract;

    beforeEach(async () => {
      fuelId = await addType('Xăng xe');
      const allowances = [{ allowanceTypeId: fuelId, amount: '500000' }];
      contract = await add({ ...PROBATION, allowances });
      await world.prisma.allowanceType.update({ where: { id: fuelId }, data: { active: false } });
    });

    it('when Lan lists the contracts, then it still shows “Xăng xe”', async () => {
      expect((await list())[0].allowances[0].allowanceTypeName).toBe('Xăng xe');
    });

    it('when Lan edits that allowance, then it is saved', async () => {
      const allowances = [{ allowanceTypeId: fuelId, amount: '600000' }];

      const response = await send('patch', contract.id, { allowances }).expect(200);

      expect(readData<Contract>(response).allowances[0].amount).toBe('600000');
    });

    it('when Lan adds another contract with it, then it is refused', async () => {
      const allowances = [{ allowanceTypeId: fuelId, amount: '500000' }];

      const response = await create({ ...DEFINITE, allowances }).expect(422);

      expect(readError(response).code).toBe('CONTRACTS_ALLOWANCE_TYPE_INACTIVE');
    });

    it('when Lan adds an appendix that keeps it, then it is saved', async () => {
      const allowances = [{ allowanceTypeId: fuelId, amount: '500000' }];
      const body = { ...APPENDIX, effectiveFrom: '2027-02-01', allowances };
      await sign(contract.id);

      await send('post', `${contract.id}/appendices`, body).expect(201);
    });

    it('when Lan picks a type that does not exist, then it is not found', async () => {
      const allowances = [{ allowanceTypeId: UNKNOWN_ID, amount: '500000' }];

      await create({ ...DEFINITE, allowances }).expect(404);
    });
  });
});

describe('AC-14.03 the definite-term limits', () => {
  describe('given An has no contract', () => {
    it('when a definite term lasts exactly 36 months, then it is saved', async () => {
      await create(DEFINITE).expect(201);
    });

    it('when a definite term lasts one day more, then it is refused', async () => {
      const response = await create({ ...DEFINITE, endDate: '2030-03-05' }).expect(422);

      expect(readError(response).code).toBe('CONTRACTS_DEFINITE_TERM_TOO_LONG');
    });

    it('when it has a legal exception, then a longer one is saved', async () => {
      const body = { ...DEFINITE, endDate: '2030-03-05', legalException: 'FOREIGN_WORKER' };

      await create(body).expect(201);
    });

    it('when it starts on 29 February, then it may end on 28 February 3 years later', async () => {
      const body = { ...DEFINITE, startDate: '2028-02-29', endDate: '2031-02-28' };

      await create(body).expect(201);
    });
  });

  describe('given An has had two definite-term contracts', () => {
    const third = { ...DEFINITE, number: 'C3', startDate: '2029-03-05', endDate: '2030-03-04' };

    beforeEach(async () => {
      await add({ ...DEFINITE, number: 'C1', endDate: '2028-03-04' });
      await add({ ...DEFINITE, number: 'C2', startDate: '2028-03-05', endDate: '2029-03-04' });
    });

    it('when Lan adds a third, then it is refused', async () => {
      const response = await create(third).expect(422);

      expect(readError(response).code).toBe('CONTRACTS_DEFINITE_TERM_LIMIT');
    });

    it('when Lan adds a third for an older worker, then it is saved', async () => {
      await create({ ...third, legalException: 'OLDER_WORKER' }).expect(201);
    });

    it('when Lan adds an indefinite-term contract, then it is saved', async () => {
      await create({ ...third, type: 'INDEFINITE_TERM', endDate: null }).expect(201);
    });

    it('when Lan turns an indefinite-term contract into a third one, then it is refused', async () => {
      const { id } = await add({ ...third, type: 'INDEFINITE_TERM', endDate: null });
      const body = { type: 'DEFINITE_TERM', endDate: '2030-03-04' };

      const response = await send('patch', id, body).expect(422);

      expect(readError(response).code).toBe('CONTRACTS_DEFINITE_TERM_LIMIT');
    });
  });
});

describe('AC-14.04 the probation limits', () => {
  describe('given An has no contract', () => {
    it.each([
      ['ENTERPRISE_MANAGER', '2027-07-02', 201],
      ['ENTERPRISE_MANAGER', '2027-07-03', 422],
      ['COLLEGE_LEVEL', '2027-03-04', 201],
      ['COLLEGE_LEVEL', '2027-03-05', 422],
      ['INTERMEDIATE_LEVEL', '2027-02-02', 201],
      ['INTERMEDIATE_LEVEL', '2027-02-03', 422],
      ['OTHER', '2027-01-11', 201],
      ['OTHER', '2027-01-12', 422],
    ])(
      'when a %s starts on 2027-01-04 and ends on %s, then it is %i',
      async (group, end, status) => {
        const response = await create({ ...PROBATION, probationJobGroup: group, endDate: end });

        expect([response.status, status === 422 ? readError(response).code : null]).toEqual([
          status,
          status === 422 ? 'CONTRACTS_PROBATION_TOO_LONG' : null,
        ]);
      },
    );

    it('when a public holiday falls inside the 6 working days, then it is not counted', async () => {
      const day = new Date('2027-01-08T00:00:00.000Z');
      await world.prisma.workingCalendarEntry.create({
        data: { name: 'Nghỉ', type: 'DAY_OFF', startDate: day, endDate: day },
      });

      await create({ ...PROBATION, probationJobGroup: 'OTHER', endDate: '2027-01-12' }).expect(201);
    });
  });

  describe('given An has a probation contract', () => {
    let contract: Contract;

    beforeEach(async () => {
      contract = await add({ ...PROBATION, endDate: '2027-02-04' });
    });

    it('when Lan adds another probation, then it is refused', async () => {
      const body = { ...PROBATION, number: 'P2', startDate: '2027-02-05' };

      const response = await create(body).expect(422);

      expect(readError(response).code).toBe('CONTRACTS_PROBATION_REPEATED');
    });

    it('when Lan opens it again, then its job group is still there', async () => {
      await send('patch', contract.id, { salary: '13000000' }).expect(200);

      expect((await list())[0]?.probationJobGroup).toBe('COLLEGE_LEVEL');
    });

    it('when Lan removes the job group, then it is refused', async () => {
      const response = await send('patch', contract.id, { probationJobGroup: null }).expect(400);

      expect(readError(response).details[0].field).toBe('probationJobGroup');
    });

    it.each([
      ['too long for its job group', { endDate: '2027-03-05' }],
      ['of a job group with a shorter limit', { probationJobGroup: 'INTERMEDIATE_LEVEL' }],
    ])('when Lan makes it %s, then it is refused', async (_what, body) => {
      const response = await send('patch', contract.id, body).expect(422);

      expect(readError(response).code).toBe('CONTRACTS_PROBATION_TOO_LONG');
    });
  });
});

describe('AC-14.05 a new contract closes the current one', () => {
  describe('given An’s probation runs to 2027-02-28', () => {
    beforeEach(() => add({ ...PROBATION, endDate: '2027-02-28' }));

    it('when a contract starts on 2027-02-15, then the probation ends on 2027-02-14', async () => {
      await add({ ...DEFINITE, startDate: '2027-02-15', endDate: '2028-02-14' });

      expect((await list()).map(({ effectiveEndDate }) => effectiveEndDate)).toEqual([
        '2028-02-14',
        '2027-02-14',
      ]);
    });

    it('when a contract starts on 2027-03-01, then the probation still ends on 2027-02-28', async () => {
      await add({ ...DEFINITE, startDate: '2027-03-01', endDate: '2028-02-28' });

      expect((await list())[1].effectiveEndDate).toBe('2027-02-28');
    });

    it('when the new contract is deleted, then the probation has its end date back', async () => {
      const added = await add({ ...DEFINITE, startDate: '2027-02-15', endDate: '2028-02-14' });

      await send('delete', added.id).expect(204);

      expect((await list()).map(({ effectiveEndDate }) => effectiveEndDate)).toEqual([
        '2027-02-28',
      ]);
    });

    it.each(['2027-01-04', '2027-01-05'])(
      'when An has a later contract and one is added from %s, then it is refused',
      async (startDate) => {
        await add({ ...DEFINITE, startDate: '2027-02-15', endDate: '2028-02-14' });

        const response = await create({ ...INDEFINITE, startDate }).expect(422);

        expect(readError(response).code).toBe('CONTRACTS_START_ORDER');
      },
    );

    it('when an edit moves the new contract to the start of the old one, then it is refused', async () => {
      const added = await add({ ...DEFINITE, startDate: '2027-02-15', endDate: '2028-02-14' });

      const response = await send('patch', added.id, { startDate: '2027-01-04' }).expect(422);

      expect(readError(response).code).toBe('CONTRACTS_START_ORDER');
    });
  });

  describe('given contracts in the past, now and later', () => {
    it('when Lan lists them, then each has its status and the newest is first', async () => {
      await add({ ...PROBATION, endDate: '2027-02-04' });
      await add({ ...DEFINITE, startDate: '2027-02-05', endDate: '2028-02-04' });
      await add({ ...INDEFINITE, startDate: '2028-02-05' });
      world.setNow('2027-06-01T03:00:00.000Z');

      expect((await list()).map(({ status }) => status)).toEqual([
        'UPCOMING',
        'IN_EFFECT',
        'ENDED',
      ]);
    });

    it('when Lan asks for definite terms only, then only that one is listed', async () => {
      await add({ ...PROBATION, endDate: '2027-02-04' });
      await add({ ...DEFINITE, startDate: '2027-02-05', endDate: '2028-02-04' });

      const found = await list(anId, lan, '&type=DEFINITE_TERM');

      expect(found.map(({ number }) => number)).toEqual(['002/2027/HĐLĐ']);
    });
  });
});

describe('AC-14.06 the signed copy locks a contract', () => {
  describe('given An’s contract has no signed copy', () => {
    let contract: Contract;

    beforeEach(async () => {
      contract = await add(PROBATION);
    });

    it('when Lan changes the salary, then the contract shows it', async () => {
      await send('patch', contract.id, { salary: '13000000' }).expect(200);

      expect((await list())[0]).toMatchObject({
        ...contract,
        salary: '13000000',
        currentTerms: { salary: '13000000' },
      });
    });

    it('when Lan clears the number, then it is refused', async () => {
      await send('patch', contract.id, { number: null }).expect(400);
    });

    it('when Lan deletes it, then it is gone', async () => {
      await send('delete', contract.id).expect(204);

      expect(await list()).toEqual([]);
    });

    it('when Lan uploads the signed copy, then the contract shows it', async () => {
      const response = await sign(contract.id);

      expect(readData<Contract>(response).signedCopy).toEqual({
        fileName: 'hop-dong.pdf',
        sizeBytes: 1000,
        uploadedAt: '2027-01-04T03:00:00.000Z',
      });
    });

    it.each([
      ['over 10 MB', 10 * 1024 * 1024 + 1, 'application/pdf'],
      ['empty', 0, 'application/pdf'],
      ['a Word file', 1000, 'application/msword'],
      ['a picture named .pdf', 1000, 'image/png'],
    ])('when the signed copy is %s, then it is refused', async (_what, sizeBytes, contentType) => {
      const uploadKey = await upload(sizeBytes, contentType);
      const body = { uploadKey, fileName: 'hop-dong.pdf' };

      const response = await send('post', `${contract.id}/attach-signed-copy`, body).expect(422);

      expect(readError(response).code).toBe('CONTRACTS_SIGNED_COPY_INVALID');
    });

    it('when nothing was uploaded, then the signed copy is refused', async () => {
      const body = { uploadKey: `uploads/${UNKNOWN_ID}`, fileName: 'hop-dong.pdf' };

      const response = await send('post', `${contract.id}/attach-signed-copy`, body).expect(422);

      expect(readError(response).code).toBe('CONTRACTS_SIGNED_COPY_INVALID');
    });

    it('when Lan asks to upload a .png as a PDF, then it is refused', async () => {
      const body = { fileName: 'hop-dong.png', contentType: 'application/pdf' };

      await send('post', 'signed-copy-uploads', body).expect(422);
    });

    it('when Lan asks to upload a Word file, then it is refused', async () => {
      const body = { fileName: 'hop-dong.docx', contentType: 'application/pdf' };

      await send('post', 'signed-copy-uploads', body).expect(400);
    });

    it('when Lan deletes a signed copy that is not there, then it is not found', async () => {
      await send('delete', `${contract.id}/signed-copy`).expect(404);
    });
  });

  describe('given An’s contract is signed', () => {
    let contract: Contract;

    beforeEach(async () => {
      contract = await add(PROBATION);
      await sign(contract.id);
    });

    it('when Lan downloads the signed copy, then she gets a link with its name', async () => {
      const response = await world
        .http()
        .get(`/contracts/${contract.id}/signed-copy/download-url`)
        .set('Authorization', lan.token)
        .expect(200);

      expect(readData<{ url: string }>(response).url).toContain('hop-dong.pdf');
    });

    it.each(['patch', 'delete'] as const)(
      'when Lan sends a %s of the contract, then it is refused',
      async (method) => {
        const response = await send(method, contract.id, { salary: '1' }).expect(422);

        expect(readError(response).code).toBe('CONTRACTS_SIGNED');
      },
    );

    it('when Lan adds a second signed copy, then it is refused and its file is deleted', async () => {
      const uploadKey = await upload();
      const body = { uploadKey, fileName: 'hop-dong.pdf' };

      const response = await send('post', `${contract.id}/attach-signed-copy`, body).expect(422);

      expect([readError(response).code, world.files.files.size]).toEqual(['CONTRACTS_SIGNED', 1]);
    });

    it('when Lan deletes the wrong signed copy, then the contract can be edited again', async () => {
      await send('delete', `${contract.id}/signed-copy`).expect(204);

      await send('patch', contract.id, { salary: '13000000' }).expect(200);
    });

    it('when Lan deletes the wrong signed copy, then its file is gone', async () => {
      await send('delete', `${contract.id}/signed-copy`).expect(204);

      expect(world.files.files.size).toBe(0);
    });

    it('when S3 fails while the signed copy is deleted, then the contract keeps it', async () => {
      world.files.failNextDelete = true;

      await send('delete', `${contract.id}/signed-copy`).expect(500);

      expect((await list())[0].signedCopy).not.toBeNull();
    });
  });
});

describe('AC-14.07 HR changes the terms with an appendix', () => {
  describe('given An’s contract runs from 2027-03-05 with salary 12,000,000', () => {
    let contract: Contract;

    beforeEach(async () => {
      contract = await add(DEFINITE);
      await sign(contract.id);
    });

    async function deleteSignedCopy(path: string): Promise<void> {
      await send('delete', `${path}/signed-copy`).expect(204);
    }

    function append(change: object = {}) {
      return send('post', `${contract.id}/appendices`, { ...APPENDIX, ...change });
    }

    async function addAppendix(change: object = {}): Promise<Appendix> {
      return readData<Contract>(await append(change).expect(201)).appendices[0];
    }

    it.each([
      ['2027-06-30', '12000000'],
      ['2027-07-01', '17000000'],
    ])(
      'when it is %s and an appendix applies from 2027-07-01, then the salary is %s',
      async (day, salary) => {
        await addAppendix();
        world.setNow(`${day}T03:00:00.000Z`);

        expect((await list())[0].currentTerms.salary).toBe(salary);
      },
    );

    it('when Lan adds an appendix, then the terms of the contract itself stay', async () => {
      await addAppendix();

      expect((await list())[0].salary).toBe('12000000');
    });

    it('when Lan sends a date of the contract with it, then it is refused', async () => {
      await append({ endDate: '2031-01-01' }).expect(400);
    });

    it.each(['2027-03-04', '2027-03-05', '2030-03-05'])(
      'when it applies from %s, then it is refused',
      async (effectiveFrom) => {
        const response = await append({ effectiveFrom }).expect(422);

        expect(readError(response).code).toBe('CONTRACTS_APPENDIX_DATE');
      },
    );

    it('when two apply from the same day, then the second is refused', async () => {
      const { id } = await addAppendix();
      await sign(`${contract.id}/appendices/${id}`);

      const response = await append({ salary: '18000000' }).expect(422);

      expect(readError(response).code).toBe('CONTRACTS_APPENDIX_DATE');
    });

    it('when it changes nothing, then it is refused', async () => {
      const response = await append({ salary: '12000000' }).expect(422);

      expect(readError(response).code).toBe('CONTRACTS_APPENDIX_EMPTY');
    });

    it('when it changes only another term as text, then it is saved', async () => {
      await append({ salary: '12000000', otherTerms: 'Làm việc từ 09:00 đến 18:00' }).expect(201);
    });

    it('when Lan edits it, then it shows the new values', async () => {
      const { id } = await addAppendix();
      const body = { ...APPENDIX, salary: '18000000', effectiveFrom: '2027-08-01' };

      const response = await send('patch', `${contract.id}/appendices/${id}`, body).expect(200);

      expect(readData<Contract>(response).appendices).toEqual([{ id, ...body, signedCopy: null }]);
    });

    it('when Lan deletes it, then only the contract is left', async () => {
      const { id } = await addAppendix();

      await send('delete', `${contract.id}/appendices/${id}`).expect(204);

      expect((await list())[0].appendices).toEqual([]);
    });

    it('when Lan deletes one and adds another, then both changes are saved', async () => {
      const first = `${contract.id}/appendices/${(await addAppendix()).id}`;
      await sign(first);
      const { id } = await addAppendix({ effectiveFrom: '2027-09-01', salary: '19000000' });
      await sign(`${contract.id}/appendices/${id}`);
      await deleteSignedCopy(first);
      await send('delete', first).expect(204);

      await append({ effectiveFrom: '2027-10-01', salary: '20000000' }).expect(201);
    });

    it('when Lan deletes the contract under it, then it is refused', async () => {
      await addAppendix();
      await deleteSignedCopy(contract.id);

      const response = await send('delete', contract.id).expect(422);

      expect(readError(response).code).toBe('CONTRACTS_HAS_APPENDICES');
    });

    it('when Lan moves the contract past the appendix, then it is refused', async () => {
      await addAppendix();
      await deleteSignedCopy(contract.id);

      const response = await send('patch', contract.id, { startDate: '2027-07-01' }).expect(422);

      expect(readError(response).code).toBe('CONTRACTS_APPENDIX_DATE');
    });

    it.each(['patch', 'delete'] as const)(
      'when it is signed and Lan sends a %s, then it is refused',
      async (method) => {
        const { id } = await addAppendix();
        await sign(`${contract.id}/appendices/${id}`);

        const path = `${contract.id}/appendices/${id}`;
        const response = await send(method, path, method === 'patch' ? APPENDIX : undefined);

        expect(readError(response).code).toBe('CONTRACTS_SIGNED');
      },
    );

    it('when the appendix is of another contract, then it is not found', async () => {
      const { id } = await addAppendix();
      const other = await add({ ...INDEFINITE, startDate: '2028-01-01' });

      await send('delete', `${other.id}/appendices/${id}`).expect(404);
    });
  });
});

describe('AC-15.12 only a signed contract gets an appendix, one unsigned at a time', () => {
  describe('given An’s contract', () => {
    let contract: Contract;

    beforeEach(async () => {
      contract = await add(DEFINITE);
    });

    function append(change: object = {}) {
      return send('post', `${contract.id}/appendices`, { ...APPENDIX, ...change });
    }

    it('when it is not signed, then an appendix is refused', async () => {
      const response = await append().expect(422);

      expect(readError(response).code).toBe('CONTRACTS_NOT_SIGNED');
    });

    it('when it is signed, then an appendix is added', async () => {
      await sign(contract.id);

      await append().expect(201);
    });

    it('when its appendix is not signed, then another is refused', async () => {
      await sign(contract.id);
      await append().expect(201);

      const response = await append({ effectiveFrom: '2027-09-01' }).expect(422);

      expect(readError(response).code).toBe('CONTRACTS_APPENDIX_UNSIGNED');
    });

    it('when its appendix is signed, then another is added', async () => {
      await sign(contract.id);
      const { appendices } = readData<Contract>(await append().expect(201));
      await sign(`${contract.id}/appendices/${appendices[0].id}`);

      await append({ effectiveFrom: '2027-09-01', salary: '19000000' }).expect(201);
    });
  });
});

describe('AC-14.10 the first contract of an existing employee', () => {
  describe('given Dũng’s official start is 2023-06-01 and he had one definite term before', () => {
    let dungId: string;
    const second = { ...DEFINITE, startDate: '2025-06-01', endDate: '2027-05-31' };

    beforeEach(async () => {
      dungId = await addExistingEmployee('NV003', 'Dũng', {
        officialStartDate: '2023-06-01',
        priorDefiniteTerms: 1,
      });
    });

    it('when Lan adds the one in effect, then it is saved', async () => {
      await create({ ...second, employeeId: dungId }).expect(201);
    });

    it('when Lan adds another definite term after it, then it is refused', async () => {
      await add({ ...second, employeeId: dungId });
      const third = { ...DEFINITE, number: 'C3', startDate: '2027-06-01', endDate: '2028-05-31' };

      const response = await create({ ...third, employeeId: dungId }).expect(422);

      expect(readError(response).code).toBe('CONTRACTS_DEFINITE_TERM_LIMIT');
    });
  });

  describe('given Dũng’s profile has no official start', () => {
    let dungId: string;

    beforeEach(async () => {
      dungId = await addExistingEmployee('NV003', 'Dũng', { officialStartDate: null });
    });

    it('when Lan adds his definite-term contract, then the official start is asked first', async () => {
      const response = await create({ ...DEFINITE, employeeId: dungId }).expect(422);

      expect(readError(response).code).toBe('CONTRACTS_OFFICIAL_START_REQUIRED');
    });

    it('when Lan adds his probation contract, then it is saved', async () => {
      await create({ ...PROBATION, employeeId: dungId }).expect(201);
    });
  });
});

describe('AC-14.12 every employee sees only their own contracts', () => {
  describe('given An has a signed contract and an appendix, and Bình has another', () => {
    let an: Actor;
    let contract: Contract;
    let otherId: string;

    beforeEach(async () => {
      an = await world.addActor('an@emmaworks.store', 'EMPLOYEE', anId);
      contract = await add(DEFINITE);
      await sign(contract.id);
      await send('post', `${contract.id}/appendices`, APPENDIX).expect(201);
      const binhId = await addNewEmployee('NV004', 'Bình');
      otherId = (await add({ ...DEFINITE, number: 'B1', employeeId: binhId })).id;
      await sign(otherId);
    });

    function get(path: string, actor: Actor = an) {
      return world.http().get(path).set('Authorization', actor.token);
    }

    it('when An opens his contracts, then he sees only his own, read-only', async () => {
      const response = await get('/me/contracts').expect(200);

      const found = readData<Contract[]>(response);
      expect(
        found.map(({ id, salary, appendices, canEdit }) => ({
          id,
          salary,
          appendices: appendices.length,
          canEdit,
        })),
      ).toEqual([{ id: contract.id, salary: '12000000', appendices: 1, canEdit: false }]);
    });

    it('when An opens one of his contracts, then he gets it with its appendix', async () => {
      const response = await get(`/me/contracts/${contract.id}`).expect(200);

      expect(readData<Contract>(response)).toMatchObject({
        id: contract.id,
        salary: '12000000',
        appendices: [{ salary: '17000000' }],
        canEdit: false,
        isOwn: true,
      });
    });

    it('when An opens a contract of Bình, then it is not found', async () => {
      await get(`/me/contracts/${otherId}`).expect(404);
    });

    it('when An downloads his signed copy, then he gets a link', async () => {
      const response = await get(`/me/contracts/${contract.id}/signed-copy/download-url`).expect(
        200,
      );

      expect(readData<{ url: string }>(response).url).toContain(`employees/${anId}/`);
    });

    it('when An asks for the signed copy of Bình, then it is not found', async () => {
      await get(`/me/contracts/${otherId}/signed-copy/download-url`).expect(404);
    });

    it('when An asks for the signed copy of an appendix that is not signed, then it is not found', async () => {
      const [{ appendices }] = await list();

      await get(
        `/me/contracts/${contract.id}/appendices/${appendices[0].id}/signed-copy/download-url`,
      ).expect(404);
    });
  });
});

describe('AC-14.13 who may change whose contracts', () => {
  describe('given HR users Lan and Mai, and Managers Hùng and Hoa', () => {
    let hung: Actor;
    let maiId: string;
    let hungId: string;
    let hoaId: string;

    beforeEach(async () => {
      maiId = await addNewEmployee('NV005', 'Mai');
      hungId = await addNewEmployee('NV006', 'Hùng');
      hoaId = await addNewEmployee('NV007', 'Hoa');
      await world.addActor('mai@emmaworks.store', 'HR', maiId);
      hung = await world.addActor('hung@emmaworks.store', 'MANAGER', hungId);
      await world.addActor('hoa@emmaworks.store', 'MANAGER', hoaId);
    });

    it('when Lan adds a contract for Mai, then it is refused', async () => {
      const response = await create({ ...PROBATION, employeeId: maiId }).expect(422);

      expect(readError(response).code).toBe('CONTRACTS_NOT_EDITABLE');
    });

    it('when Hùng adds a contract for Mai, then it is saved', async () => {
      await create({ ...PROBATION, employeeId: maiId }, hung).expect(201);
    });

    it('when Hùng adds a contract for himself or another Manager, then both are refused', async () => {
      const own = await create({ ...PROBATION, employeeId: hungId }, hung);
      const other = await create({ ...PROBATION, employeeId: hoaId }, hung);

      expect([own.status, other.status]).toEqual([422, 422]);
    });

    it('when Lan opens the contracts of Mai, then she can only view them', async () => {
      await add({ ...PROBATION, employeeId: maiId }, hung);

      expect((await list(maiId))[0].canEdit).toBe(false);
    });

    it.each([
      ['patch', ''],
      ['delete', ''],
      ['post', '/appendices'],
      ['post', '/attach-signed-copy'],
      ['delete', '/signed-copy'],
    ] as const)(
      'when Lan sends a %s to %s of Mai’s contract, then it is refused',
      async (method, path) => {
        const { id } = await add({ ...DEFINITE, employeeId: maiId }, hung);
        if (path === '/signed-copy') await sendSignedCopy(id);
        const body =
          path === '/appendices'
            ? APPENDIX
            : path === '/attach-signed-copy'
              ? { uploadKey: await upload(), fileName: 'hop-dong.pdf' }
              : {};

        const response = await send(method, `${id}${path}`, body).expect(422);

        expect(readError(response).code).toBe('CONTRACTS_NOT_EDITABLE');
      },
    );

    async function sendSignedCopy(id: string): Promise<void> {
      const body = { uploadKey: await upload(), fileName: 'hop-dong.pdf' };
      await send('post', `${id}/attach-signed-copy`, body, hung).expect(200);
    }
  });
});

describe('AC-14.14 the audit log shows no amounts', () => {
  describe('given An has a contract with salary 12,000,000 and an allowance', () => {
    let contract: Contract;
    let lunchId: string;

    beforeEach(async () => {
      lunchId = await addType('Ăn trưa');
      const allowances = [{ allowanceTypeId: lunchId, amount: '730000' }];
      contract = await add({ ...DEFINITE, allowances });
    });

    it('when Lan added it, then its entry has the values without the amounts', async () => {
      expect(await listAudit('CONTRACT')).toMatchObject([
        {
          actorAccountId: lan.accountId,
          action: 'CREATE',
          entityId: contract.id,
          employeeId: anId,
          changes: [
            { field: 'contractNumber', old: null, new: '002/2027/HĐLĐ' },
            { field: 'contractType', old: null, new: 'DEFINITE_TERM' },
            { field: 'startDate', old: null, new: '2027-03-05' },
            { field: 'endDate', old: null, new: '2030-03-04' },
            { field: 'jobTitle', old: null, new: 'Nhân viên kinh doanh' },
            { field: 'salary', old: null, new: null },
            { field: 'allowances', old: null, new: null },
          ],
        },
      ]);
    });

    it('when Lan changes the salary, then the entry names it and shows neither amount', async () => {
      await send('patch', contract.id, { salary: '13000000' }).expect(200);

      expect((await listAudit('CONTRACT'))[1].changes).toEqual([
        { field: 'salary', old: null, new: null },
      ]);
    });

    it('when Lan changes an allowance, then the entry names it and shows neither amount', async () => {
      const allowances = [{ allowanceTypeId: lunchId, amount: '800000' }];
      await send('patch', contract.id, { allowances }).expect(200);

      expect((await listAudit('CONTRACT'))[1].changes).toEqual([
        { field: 'allowances', old: null, new: null },
      ]);
    });

    it('when Lan saves it unchanged, then nothing is recorded', async () => {
      await send('patch', contract.id, { salary: '12000000' }).expect(200);

      expect(await listAudit('CONTRACT')).toHaveLength(1);
    });

    it('when Lan deletes a wrong signed copy, then the entry has Lan, the contract and the file', async () => {
      await sign(contract.id);
      await send('delete', `${contract.id}/signed-copy`).expect(204);

      expect((await listAudit('CONTRACT')).at(-1)).toMatchObject({
        actorAccountId: lan.accountId,
        entityId: contract.id,
        changes: [
          { field: 'contractNumber', old: '002/2027/HĐLĐ', new: '002/2027/HĐLĐ' },
          { field: 'signedCopy', old: 'hop-dong.pdf', new: null },
        ],
      });
    });

    it('when Lan adds and deletes an appendix, then both are recorded without amounts', async () => {
      await sign(contract.id);
      const response = await send('post', `${contract.id}/appendices`, APPENDIX).expect(201);
      const { id } = readData<Contract>(response).appendices[0];
      await send('delete', `${contract.id}/appendices/${id}`).expect(204);

      const entries = await listAudit('CONTRACT_APPENDIX');

      expect([
        entries.map(({ action, entityId }) => [action, entityId]),
        JSON.stringify(entries).includes('17000000'),
      ]).toEqual([
        [
          ['CREATE', id],
          ['DELETE', id],
        ],
        false,
      ]);
    });
  });
});

describe('AC-14.15 HR finds the contracts of all employees in one list', () => {
  describe('given An has a probation and a signed definite-term contract, and Bình an unsigned one', () => {
    let binhId: string;
    let signedId: string;

    beforeEach(async () => {
      binhId = await addNewEmployee('NV003', 'Bình');
      await add(PROBATION);
      signedId = (await add(DEFINITE)).id;
      await sign(signedId);
      await add({ ...INDEFINITE, startDate: '2027-02-01', employeeId: binhId });
    });

    async function find(query = ''): Promise<ListedContract[]> {
      const response = await world
        .http()
        .get(`/contracts?${query}`)
        .set('Authorization', lan.token)
        .expect(200);
      return readData<ListedContract[]>(response);
    }

    it('when Lan opens the list, then it has every contract, newest first, without amounts', async () => {
      const found = await find();

      expect(found.map(({ number }) => number)).toEqual([
        '002/2027/HĐLĐ',
        '003/2027/HĐLĐ',
        '001/2027/HĐLĐ',
      ]);
      expect(found[0]).toEqual({
        id: signedId,
        employeeId: anId,
        employeeCode: 'NV002',
        employeeName: 'An',
        number: '002/2027/HĐLĐ',
        type: 'DEFINITE_TERM',
        startDate: '2027-03-05',
        effectiveEndDate: '2030-03-04',
        status: 'UPCOMING',
        isSigned: true,
      });
    });

    it.each([
      ['a name without accents', 'q=binh', ['003/2027/HĐLĐ']],
      ['an employee code', 'q=NV002', ['002/2027/HĐLĐ', '001/2027/HĐLĐ']],
      ['a contract number', 'q=001/2027', ['001/2027/HĐLĐ']],
      ['a type', 'type=INDEFINITE_TERM', ['003/2027/HĐLĐ']],
      ['a status', 'status=IN_EFFECT', ['001/2027/HĐLĐ']],
      ['nothing that exists', 'q=xyz', []],
    ])('when Lan looks for %s, then only those are listed', async (_what, query, numbers) => {
      expect((await find(query)).map(({ number }) => number)).toEqual(numbers);
    });

    it('when Lan picks an employee, then only their contracts are listed', async () => {
      expect((await find(`employeeId=${binhId}`)).map(({ number }) => number)).toEqual([
        '003/2027/HĐLĐ',
      ]);
    });

    it('when Lan opens a page of two, then she gets two of three', async () => {
      const response = await world
        .http()
        .get('/contracts?page=1&pageSize=2')
        .set('Authorization', lan.token)
        .expect(200);

      expect(readData<ListedContract[]>(response)).toHaveLength(2);
      expect(readMeta(response).pagination?.total).toBe(3);
    });

    it('when Lan opens a contract that does not exist, then it is not found', async () => {
      await world
        .http()
        .get(`/contracts/${UNKNOWN_ID}`)
        .set('Authorization', lan.token)
        .expect(404);
    });
  });
});

describe('AC-14.16 HR picks the employee of a new contract from a list', () => {
  interface Offered {
    readonly id: string;
    readonly fullName: string;
    readonly isOwn: boolean;
  }

  async function find(query = '', actor: Actor = lan): Promise<Offered[]> {
    const response = await world
      .http()
      .get(`/contracts/employees?${query}`)
      .set('Authorization', actor.token)
      .expect(200);
    return readData<Offered[]>(response);
  }

  const getNames = (offered: Offered[]) => offered.map(({ fullName }) => fullName);

  describe('given An has no contract, Bình one without an end, and Cúc and Dung one that ends', () => {
    beforeEach(async () => {
      const binhId = await addNewEmployee('NV003', 'Bình');
      const dungId = await addNewEmployee('NV004', 'Dung');
      const cucId = await addNewEmployee('NV005', 'Cúc');
      await add({ ...INDEFINITE, startDate: '2027-01-04', employeeId: binhId });
      await add({ ...DEFINITE, employeeId: dungId });
      await add({ ...PROBATION, employeeId: cucId });
    });

    it('when Lan opens the list, then who needs a contract soonest comes first', async () => {
      expect(getNames(await find())).toEqual(['An', 'Lan', 'Cúc', 'Dung', 'Bình']);
    });

    it('when Lan opens the list, then each has their latest contract, without amounts', async () => {
      const [an, own, cuc] = await find();

      expect(an).toMatchObject({ id: anId, code: 'NV002', isOwn: false, latestContract: null });
      expect(own.isOwn).toBe(true);
      expect(cuc).toEqual({
        id: expect.any(String) as string,
        code: 'NV005',
        fullName: 'Cúc',
        departmentName: expect.any(String) as string,
        positionName: expect.any(String) as string,
        isOwn: false,
        latestContract: {
          number: '001/2027/HĐLĐ',
          type: 'PROBATION',
          effectiveEndDate: '2027-03-04',
          status: 'IN_EFFECT',
        },
      });
    });

    it.each([
      ['a name without accents', 'q=binh', ['Bình']],
      ['a code', 'q=NV004', ['Dung']],
      ['names in reverse', 'sort=-fullName', ['Lan', 'Dung', 'Cúc', 'Bình', 'An']],
      ['a page of two', 'page=1&pageSize=2', ['An', 'Lan']],
    ])('when Lan asks for %s, then she gets them', async (_what, query, names) => {
      expect(getNames(await find(query))).toEqual(names);
    });
  });

  describe('given HR user Mai, Managers Hùng and Hoa, and Bình who resigned', () => {
    let hung: Actor;

    beforeEach(async () => {
      const maiId = await addNewEmployee('NV005', 'Mai');
      const hungId = await addNewEmployee('NV006', 'Hùng');
      const hoaId = await addNewEmployee('NV007', 'Hoa');
      const binhId = await addNewEmployee('NV008', 'Bình');
      await world.addActor('mai@emmaworks.store', 'HR', maiId);
      hung = await world.addActor('hung@emmaworks.store', 'MANAGER', hungId);
      await world.addActor('hoa@emmaworks.store', 'MANAGER', hoaId);
      await world.prisma.employee.update({
        where: { id: binhId },
        data: { status: 'RESIGNED', lastWorkingDay: new Date('2027-01-02T00:00:00.000Z') },
      });
    });

    it('when Lan opens the list, then it has only Employees and herself', async () => {
      expect(getNames(await find())).toEqual(['An', 'Lan']);
    });

    it('when Hùng opens the list, then it has HR users too, but no other Manager', async () => {
      expect(getNames(await find('', hung))).toEqual(['An', 'Hùng', 'Lan', 'Mai']);
    });
  });
});
