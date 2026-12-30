import { type Actor, TestWorld, readData, readError } from './support/world';

interface Profile {
  readonly contractType: string | null;
  readonly officialStartDate: string | null;
  readonly priorDefiniteTerms: number;
  readonly needsFirstContract: boolean;
}

interface ChangeRequest {
  readonly id: string;
  readonly status: string;
  readonly changes: { field: string; currentValue: string | null; proposedValue: string | null }[];
  readonly contractChange: Record<string, unknown> | null;
}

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
  endDate: '2028-03-04',
  probationJobGroup: null,
  legalException: null,
};

const INDEFINITE = { ...DEFINITE, type: 'INDEFINITE_TERM', endDate: null };
const APPENDIX = { ...TERMS, salary: '17000000', effectiveFrom: '2027-07-01', otherTerms: null };
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000001';

const world = new TestWorld();
let lan: Actor;
let lanId: string;
let anId: string;

beforeAll(() => world.start());
afterAll(() => world.stop());

beforeEach(async () => {
  await world.reset();
  world.setNow('2027-01-04T03:00:00.000Z');
  lanId = await addPerson('NV001', 'Lan', { contractType: null, startDate: '2027-01-04' });
  lan = await world.addActor('lan@emmaworks.store', 'HR', lanId);
  anId = await addPerson('NV002', 'An', { contractType: null, startDate: '2027-01-04' });
});

async function addPerson(
  code: string,
  fullName: string,
  fields: {
    contractType: 'PROBATION' | 'DEFINITE_TERM' | null;
    startDate: string;
    officialStartDate?: string;
  },
): Promise<string> {
  const id = await world.addEmployee({ code, fullName, workEmail: `${code}@emmaworks.store` });
  await world.prisma.employee.update({
    where: { id },
    data: {
      gender: 'MALE',
      contractType: fields.contractType,
      startDate: new Date(`${fields.startDate}T00:00:00.000Z`),
      officialStartDate:
        fields.officialStartDate === undefined
          ? undefined
          : new Date(`${fields.officialStartDate}T00:00:00.000Z`),
    },
  });
  return id;
}

function send(
  method: 'get' | 'post' | 'patch' | 'delete',
  path: string,
  actor: Actor,
  body?: object,
) {
  return world.http()[method](path).set('Authorization', actor.token).send(body);
}

async function addContract(employeeId: string, contract: object, actor = lan): Promise<string> {
  const response = await send('post', '/contracts', actor, { employeeId, ...contract }).expect(201);
  return readData<{ id: string }>(response).id;
}

async function getProfile(employeeId: string, actor = lan): Promise<Profile> {
  return readData<Profile>(await send('get', `/employees/${employeeId}`, actor).expect(200));
}

async function countContracts(employeeId: string): Promise<number> {
  return world.prisma.contract.count({ where: { employeeId } });
}

describe('AC-14.08 the profile takes the contract type and official start from the contracts', () => {
  describe('given An has a probation and then a definite-term contract from 2027-03-05', () => {
    beforeEach(async () => {
      await addContract(anId, PROBATION);
      await addContract(anId, DEFINITE);
    });

    it.each([
      ['2027-03-04', 'PROBATION', null],
      ['2027-03-05', 'DEFINITE_TERM', '2027-03-05'],
      ['2028-06-01', 'DEFINITE_TERM', '2027-03-05'],
    ])(
      'when it is %s, then the profile shows %s and official start %s',
      async (day, type, official) => {
        world.setNow(`${day}T03:00:00.000Z`);

        expect(await getProfile(anId)).toMatchObject({
          contractType: type,
          officialStartDate: official,
          needsFirstContract: false,
        });
      },
    );

    it('when HR moves the start date past the first contract, then it is refused', async () => {
      const response = await send('patch', `/employees/${anId}`, lan, {
        startDate: '2027-01-05',
      }).expect(422);

      expect(readError(response).code).toBe('EMPLOYEES_START_AFTER_CONTRACT');
    });

    it('when HR moves the start date earlier, then it is saved', async () => {
      await send('patch', `/employees/${anId}`, lan, { startDate: '2027-01-01' }).expect(200);
    });

    it.each([{ officialStartDate: '2027-02-01' }, { priorDefiniteTerms: 1 }])(
      'when HR enters %j on the profile, then it is refused',
      async (change) => {
        const response = await send('patch', `/employees/${anId}`, lan, change).expect(422);

        expect(readError(response).code).toBe('EMPLOYEES_CONTRACT_HISTORY_LOCKED');
      },
    );

    it('when HR sends a contract type with the profile, then it is refused', async () => {
      await send('patch', `/employees/${anId}`, lan, { contractType: 'PROBATION' }).expect(400);
    });
  });

  describe('given An has no contract', () => {
    it('when HR opens the profile, then there is no contract type', async () => {
      expect(await getProfile(anId)).toMatchObject({
        contractType: null,
        officialStartDate: null,
        needsFirstContract: false,
      });
    });
  });
});

describe('AC-14.09 an employee without a contract has no annual leave to use', () => {
  describe('given An is a new employee without a contract', () => {
    let an: Actor;
    let typeIds: Map<string | null, string>;

    beforeEach(async () => {
      an = await world.addActor('an@emmaworks.store', 'EMPLOYEE', anId);
      const types = await world.prisma.leaveType.findMany();
      typeIds = new Map(types.map(({ code, id }) => [code, id]));
    });

    function requestLeave(code: string, day = '2027-01-05') {
      return send('post', '/me/leave-requests', an, {
        leaveTypeId: typeIds.get(code),
        startDate: day,
        startHalf: 'MORNING',
        endDate: day,
        endHalf: 'AFTERNOON',
        reason: 'Việc nhà',
      });
    }

    it('when An checks in, then the time is saved', async () => {
      const day = new Date('2026-12-01T00:00:00.000Z');
      const shiftId = await world.addShift();
      await world.prisma.shiftAssignment.create({
        data: { employeeId: anId, shiftId, effectiveFrom: day },
      });

      await send('post', '/me/attendance/check-in', an).expect(200);

      expect(await world.prisma.attendanceRecord.count({ where: { employeeId: anId } })).toBe(1);
    });

    it('when An requests annual leave, then it is refused and nothing is listed', async () => {
      const response = await requestLeave('ANNUAL').expect(422);

      expect([readError(response).code, await world.prisma.leaveRequest.count()]).toEqual([
        'LEAVE_NO_CONTRACT',
        0,
      ]);
    });

    it('when An requests sick leave, then it is saved', async () => {
      await requestLeave('SICK').expect(201);
    });

    it('when HR adds an official contract, then his balance is worked out from its start', async () => {
      world.setNow('2027-03-05T03:00:00.000Z');
      await addContract(anId, DEFINITE);

      const response = await send('get', '/me/leave-balance', an).expect(200);

      expect(readData(response)).toMatchObject({ status: 'CALCULATED', entitledDays: '9' });
    });

    it('when HR moves the start of that contract, then the balance follows', async () => {
      world.setNow('2027-06-01T03:00:00.000Z');
      const id = await addContract(anId, DEFINITE);
      await send('patch', `/contracts/${id}`, lan, { startDate: '2027-05-01' }).expect(200);

      const response = await send('get', '/me/leave-balance', an).expect(200);

      expect(readData(response)).toMatchObject({ entitledDays: '8' });
    });
  });
});

describe('AC-14.10 an existing employee before and at the first contract', () => {
  describe('given Dũng’s profile has official start 2023-06-01 and no contract is entered', () => {
    let dungId: string;

    beforeEach(async () => {
      dungId = await addPerson('NV003', 'Dũng', {
        contractType: 'DEFINITE_TERM',
        startDate: '2023-04-01',
        officialStartDate: '2023-06-01',
      });
    });

    it('when anyone opens his profile, then it keeps its contract type and official start', async () => {
      expect(await getProfile(dungId)).toMatchObject({
        contractType: 'DEFINITE_TERM',
        officialStartDate: '2023-06-01',
        needsFirstContract: true,
      });
    });

    it('when Lan enters his earlier contracts and the one in effect, then the official start stays', async () => {
      await send('patch', `/employees/${dungId}`, lan, {
        officialStartDate: '2023-07-01',
        priorDefiniteTerms: 1,
      }).expect(200);
      await addContract(dungId, { ...DEFINITE, startDate: '2026-06-01', endDate: '2028-05-31' });

      expect(await getProfile(dungId)).toMatchObject({
        contractType: 'DEFINITE_TERM',
        officialStartDate: '2023-07-01',
        priorDefiniteTerms: 1,
        needsFirstContract: false,
      });
    });

    it.each([-1, 11, 1.5, '1'])(
      'when Lan enters %j earlier contracts, then it is refused',
      async (value) => {
        await send('patch', `/employees/${dungId}`, lan, { priorDefiniteTerms: value }).expect(400);
      },
    );

    it('when Lan enters an official start before the start date, then it is refused', async () => {
      const body = { officialStartDate: '2023-03-31' };

      const response = await send('patch', `/employees/${dungId}`, lan, body).expect(422);

      expect(readError(response).code).toBe('EMPLOYEES_OFFICIAL_START_BEFORE_START');
    });
  });
});

describe('AC-14.11 the contract ends when the employee resigns', () => {
  describe('given An has an indefinite-term contract', () => {
    beforeEach(() => addContract(anId, INDEFINITE));

    async function resignAndGet() {
      world.setNow('2027-08-02T03:00:00.000Z');
      const body = { lastWorkingDay: '2027-08-31' };
      await send('post', `/employees/${anId}/resign`, lan, body).expect(200);
      const listed = await send('get', `/contracts?employeeId=${anId}`, lan).expect(200);
      const [{ id }] = readData<{ id: string }[]>(listed);
      const response = await send('get', `/contracts/${id}`, lan).expect(200);
      return readData<{ endDate: string | null; effectiveEndDate: string; status: string }>(
        response,
      );
    }

    it('when Lan marks him as resigned from 2027-08-31, then the contract ends on that day', async () => {
      expect(await resignAndGet()).toMatchObject({
        endDate: null,
        effectiveEndDate: '2027-08-31',
        status: 'IN_EFFECT',
      });
    });

    it('when he resigned, then his profile keeps the type of his last contract', async () => {
      await resignAndGet();
      world.setNow('2028-01-01T03:00:00.000Z');

      expect((await getProfile(anId)).contractType).toBe('INDEFINITE_TERM');
    });
  });
});

describe('AC-14.12 the profile has no document types for contracts', () => {
  describe('given Lan uploads a document on An’s profile', () => {
    it.each(['LABOUR_CONTRACT', 'CONTRACT_APPENDIX'])(
      'when she picks the type %s, then it is refused',
      async (type) => {
        const body = { uploadKey: `uploads/${UNKNOWN_ID}`, type, fileName: 'a.pdf' };

        await send('post', `/employees/${anId}/documents`, lan, body).expect(400);
      },
    );
  });
});

describe('AC-14.13 a change of one’s own contract waits for a Manager', () => {
  let hung: Actor;
  let hungId: string;

  beforeEach(async () => {
    hungId = await addPerson('NV006', 'Hùng', { contractType: null, startDate: '2027-01-04' });
    hung = await world.addActor('hung@emmaworks.store', 'MANAGER', hungId);
  });

  function submit(actor: Actor, body: object) {
    return send('post', '/me/profile-change-requests', actor, body);
  }

  async function submitted(actor: Actor, contractChange: object): Promise<ChangeRequest> {
    const response = await submit(actor, { contractChange }).expect(201);
    return readData<{ request: ChangeRequest }>(response).request;
  }

  function decide(id: string, action: 'approve' | 'reject') {
    const body = action === 'reject' ? { reason: 'Sai lương' } : {};
    return send('post', `/employees/profile-change-requests/${id}/${action}`, hung, body);
  }

  async function uploadSignedCopy(actor = lan): Promise<{ uploadKey: string; fileName: string }> {
    const body = { fileName: 'ban-ky.pdf', contentType: 'application/pdf' };
    const response = await send('post', '/contracts/signed-copy-uploads', actor, body).expect(201);
    const { uploadKey } = readData<{ uploadKey: string }>(response);
    world.files.upload(uploadKey, { sizeBytes: 2000, contentType: 'application/pdf' });
    return { uploadKey, fileName: 'ban-ky.pdf' };
  }

  describe('given Lan has no contract', () => {
    it('when she asks for a new one, then her contracts stay the same', async () => {
      const request = await submitted(lan, { action: 'ADD_CONTRACT', contract: DEFINITE });

      expect([request.status, await countContracts(lanId)]).toEqual(['PENDING', 0]);
    });

    it('when she asks for a new one, then the request shows the proposed form', async () => {
      const lunch = await world.prisma.allowanceType.create({ data: { name: 'Ăn trưa' } });
      const allowances = [{ allowanceTypeId: lunch.id, amount: '730000' }];

      const request = await submitted(lan, {
        action: 'ADD_CONTRACT',
        contract: { ...DEFINITE, allowances },
        signedCopy: await uploadSignedCopy(),
      });

      expect(request.contractChange).toEqual({
        action: 'ADD_CONTRACT',
        contractId: null,
        appendixId: null,
        contractNumber: '002/2027/HĐLĐ',
        currentContract: null,
        proposedContract: {
          number: '002/2027/HĐLĐ',
          type: 'DEFINITE_TERM',
          startDate: '2027-03-05',
          endDate: '2028-03-04',
          probationJobGroup: null,
          legalException: null,
          jobTitle: 'Nhân viên kinh doanh',
          salary: '12000000',
          allowances: [{ ...allowances[0], allowanceTypeName: 'Ăn trưa' }],
        },
        currentAppendix: null,
        proposedAppendix: null,
        signedCopy: { fileName: 'ban-ky.pdf', sizeBytes: 2000 },
      });
    });

    it('when she asks for a new one, then neither the request nor the audit log has the amount in clear', async () => {
      await submitted(lan, { action: 'ADD_CONTRACT', contract: DEFINITE });

      const saved = await world.prisma.profileChangeRequest.findMany();
      const audit = await world.prisma.auditLogEntry.findMany();
      expect(JSON.stringify([saved, audit])).not.toContain('12000000');
    });

    it('when Hùng approves it, then she has the contract with its signed copy', async () => {
      const request = await submitted(lan, {
        action: 'ADD_CONTRACT',
        contract: DEFINITE,
        signedCopy: await uploadSignedCopy(),
      });

      await decide(request.id, 'approve').expect(200);

      const response = await send('get', '/me/contracts', lan).expect(200);
      expect(readData(response)).toMatchObject([
        { number: '002/2027/HĐLĐ', salary: '12000000', signedCopy: { fileName: 'ban-ky.pdf' } },
      ]);
    });

    it('when Hùng rejects it, then she has no contract and the signed copy is deleted', async () => {
      const request = await submitted(lan, {
        action: 'ADD_CONTRACT',
        contract: DEFINITE,
        signedCopy: await uploadSignedCopy(),
      });

      await decide(request.id, 'reject').expect(200);

      expect([await countContracts(lanId), world.files.files.size]).toEqual([0, 0]);
    });

    it('when she cancels it, then the signed copy is deleted', async () => {
      const request = await submitted(lan, {
        action: 'ADD_CONTRACT',
        contract: DEFINITE,
        signedCopy: await uploadSignedCopy(),
      });

      await send('post', `/me/profile-change-requests/${request.id}/cancel`, lan).expect(200);

      expect(world.files.files.size).toBe(0);
    });

    it('when Hùng opens the signed copy of the pending request, then he gets a link', async () => {
      const { id } = await submitted(lan, {
        action: 'ADD_CONTRACT',
        contract: DEFINITE,
        signedCopy: await uploadSignedCopy(),
      });
      const path = `/employees/profile-change-requests/${id}/contract-signed-copy/download-url`;

      const response = await send('get', path, hung).expect(200);

      expect(readData<{ url: string }>(response).url).toContain('ban-ky.pdf');
    });

    it('when Hùng asks for the signed copy of her request as his own, then it is not found', async () => {
      const { id } = await submitted(lan, {
        action: 'ADD_CONTRACT',
        contract: DEFINITE,
        signedCopy: await uploadSignedCopy(),
      });

      await send(
        'get',
        `/me/profile-change-requests/${id}/contract-signed-copy/download-url`,
        hung,
      ).expect(404);
    });

    it('when it breaks a legal limit, then it is refused at once and the signed copy is deleted', async () => {
      const response = await submit(lan, {
        contractChange: {
          action: 'ADD_CONTRACT',
          contract: { ...DEFINITE, endDate: '2031-03-04' },
          signedCopy: await uploadSignedCopy(),
        },
      }).expect(422);

      expect([readError(response).code, world.files.files.size]).toEqual([
        'CONTRACTS_DEFINITE_TERM_TOO_LONG',
        0,
      ]);
    });

    it('when someone took the number since, then the approval is refused and it stays pending', async () => {
      const request = await submitted(lan, { action: 'ADD_CONTRACT', contract: DEFINITE });
      await addContract(anId, DEFINITE);

      const response = await decide(request.id, 'approve').expect(422);

      const saved = await world.prisma.profileChangeRequest.findUniqueOrThrow({
        where: { id: request.id },
      });
      expect([readError(response).code, saved.status]).toEqual([
        'CONTRACTS_NUMBER_TAKEN',
        'PENDING',
      ]);
    });

    it.each([
      ['contract', { action: 'ADD_CONTRACT' }],
      ['contractId', { action: 'DELETE_CONTRACT' }],
      ['appendix', { action: 'ADD_APPENDIX', contractId: UNKNOWN_ID }],
      ['appendixId', { action: 'DELETE_APPENDIX', contractId: UNKNOWN_ID }],
      ['signedCopy', { action: 'ADD_SIGNED_COPY', contractId: UNKNOWN_ID }],
    ])('when she leaves out %s, then it is refused', async (field, contractChange) => {
      const response = await submit(lan, { contractChange }).expect(400);

      expect(readError(response).details[0].field).toBe(`contractChange.${field}`);
    });
  });

  describe('given Lan has a contract', () => {
    let contractId: string;

    beforeEach(async () => {
      contractId = await addContract(lanId, DEFINITE, hung);
    });

    it('when she asks for a new salary, then the request shows both forms', async () => {
      const contract = { ...DEFINITE, salary: '15000000' };

      const request = await submitted(lan, { action: 'UPDATE_CONTRACT', contractId, contract });

      expect(request.contractChange).toMatchObject({
        contractId,
        currentContract: { salary: '12000000' },
        proposedContract: { salary: '15000000' },
      });
    });

    it('when the new salary is approved, then the contract has it', async () => {
      const contract = { ...DEFINITE, salary: '15000000' };
      const request = await submitted(lan, { action: 'UPDATE_CONTRACT', contractId, contract });

      await decide(request.id, 'approve').expect(200);

      const response = await send('get', '/me/contracts', lan).expect(200);
      expect(readData(response)).toMatchObject([{ salary: '15000000' }]);
    });

    it('when an appendix is approved, then the contract has it', async () => {
      await world.prisma.contractVersion.updateMany({
        where: { contractId },
        data: { signedCopyFileId: UNKNOWN_ID },
      });
      const request = await submitted(lan, {
        action: 'ADD_APPENDIX',
        contractId,
        appendix: APPENDIX,
      });

      await decide(request.id, 'approve').expect(200);

      const response = await send('get', '/me/contracts', lan).expect(200);
      expect(readData(response)).toMatchObject([{ appendices: [{ salary: '17000000' }] }]);
    });

    it('when a deletion is approved, then the contract is gone', async () => {
      const request = await submitted(lan, { action: 'DELETE_CONTRACT', contractId });

      await decide(request.id, 'approve').expect(200);

      expect(await countContracts(lanId)).toBe(0);
    });

    it('when the deletion of a wrong signed copy is approved, then its file is gone', async () => {
      const signedCopy = await uploadSignedCopy(hung);
      await send('post', `/contracts/${contractId}/attach-signed-copy`, hung, signedCopy).expect(
        200,
      );
      const request = await submitted(lan, { action: 'DELETE_SIGNED_COPY', contractId });

      await decide(request.id, 'approve').expect(200);

      expect(world.files.files.size).toBe(0);
    });

    it('when she names a contract of An, then it is not found', async () => {
      const otherId = await addContract(anId, { ...DEFINITE, number: 'A1' });

      await submit(lan, {
        contractChange: { action: 'DELETE_CONTRACT', contractId: otherId },
      }).expect(404);
    });
  });

  describe('given Lan is an existing employee without an official start', () => {
    beforeEach(async () => {
      await world.prisma.employee.update({
        where: { id: lanId },
        data: { contractType: 'DEFINITE_TERM' },
      });
    });

    it('when she sends it with her first contract, then both are approved together', async () => {
      const response = await submit(lan, {
        officialStartDate: '2027-02-01',
        priorDefiniteTerms: 1,
        contractChange: { action: 'ADD_CONTRACT', contract: DEFINITE },
      }).expect(201);
      await decide(readData<{ request: ChangeRequest }>(response).request.id, 'approve').expect(
        200,
      );
      world.setNow('2027-03-05T03:00:00.000Z');

      expect(await getProfile(lanId, hung)).toMatchObject({
        officialStartDate: '2027-02-01',
        priorDefiniteTerms: 1,
        needsFirstContract: false,
      });
    });
  });

  describe('given Hùng sent a contract for himself', () => {
    it('when he approves it, then it is on his profile', async () => {
      const request = await submitted(hung, { action: 'ADD_CONTRACT', contract: DEFINITE });

      await decide(request.id, 'approve').expect(200);

      expect(await countContracts(hungId)).toBe(1);
    });
  });

  describe('given An is an Employee', () => {
    it('when he asks to change his contract, then it is refused', async () => {
      const an = await world.addActor('an@emmaworks.store', 'EMPLOYEE', anId);

      const response = await submit(an, {
        contractChange: { action: 'ADD_CONTRACT', contract: DEFINITE },
      }).expect(422);

      expect(readError(response).code).toBe('EMPLOYEES_CHANGE_REQUEST_FIELD_NOT_ALLOWED');
    });
  });
});
