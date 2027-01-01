import { type Actor, TestWorld, readData, readError } from './support/world';

interface TaxInsurance {
  readonly dependants: number;
  readonly insuranceSalary: string | null;
  readonly enteredInsuranceSalary: string | null;
  readonly contractInsuranceSalary: string | null;
  readonly entries: { fromMonth: string; dependants: number; insuranceSalary: string | null }[];
  readonly firstMonth: string;
  readonly canEdit: boolean;
}

interface ChangeRequest {
  readonly id: string;
  readonly status: string;
  readonly changes: unknown[];
  readonly taxInsuranceChange: object | null;
}

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000001';
const REQUESTS = '/me/profile-change-requests';

const world = new TestWorld();
let lan: Actor;
let lanId: string;
let maiId: string;
let hung: Actor;
let hungId: string;
let an: Actor;
let anId: string;
let contractId: string;

beforeAll(() => world.start());
afterAll(() => world.stop());

beforeEach(async () => {
  await world.reset();
  world.setNow('2027-04-10T09:00:00+07:00');
  ({ id: lanId, actor: lan } = await addStaff('HR01', 'Lan', 'HR'));
  ({ id: maiId } = await addStaff('HR02', 'Mai', 'HR'));
  ({ id: hungId, actor: hung } = await addStaff('QL01', 'Hùng', 'MANAGER'));
  ({ id: anId, actor: an } = await addStaff('NV001', 'An', 'EMPLOYEE'));
});

async function addStaff(code: string, fullName: string, role: 'HR' | 'MANAGER' | 'EMPLOYEE') {
  const workEmail = `${code.toLowerCase()}@emmaworks.store`;
  const id = await world.addEmployee({ code, fullName, workEmail });
  // Not from before the system, so the first contract may be of any type.
  await world.prisma.employee.update({ where: { id }, data: { contractType: null } });
  return { id, actor: await world.addActor(workEmail, role, id) };
}

/** 23,000,000 and “Trách nhiệm” 2,000,000, which counts for insurance, and “Ăn trưa”, which does not. */
async function addContract(): Promise<void> {
  const addType = async (name: string, inInsuranceSalary: boolean) =>
    (await world.prisma.allowanceType.create({ data: { name, inInsuranceSalary } })).id;
  const response = await world
    .http()
    .post('/contracts')
    .set('Authorization', lan.token)
    .send({
      employeeId: anId,
      number: '001/2027/HĐLĐ',
      type: 'INDEFINITE_TERM',
      startDate: '2027-03-01',
      endDate: null,
      probationJobGroup: null,
      legalException: null,
      jobTitle: 'Nhân viên kinh doanh',
      salary: '23000000',
      allowances: [
        { allowanceTypeId: await addType('Trách nhiệm', true), amount: '2000000' },
        { allowanceTypeId: await addType('Ăn trưa', false), amount: '730000' },
      ],
    })
    .expect(201);
  contractId = readData<{ id: string }>(response).id;
}

function get(path: string, actor: Actor) {
  return world.http().get(path).set('Authorization', actor.token);
}

async function getOf(employeeId = anId, actor = lan): Promise<TaxInsurance> {
  return readData<TaxInsurance>(
    await get(`/payroll/tax-insurance/${employeeId}`, actor).expect(200),
  );
}

function save(body: object, employeeId = anId, actor = lan) {
  return world
    .http()
    .patch(`/payroll/tax-insurance/${employeeId}`)
    .set('Authorization', actor.token)
    .send({ fromMonth: '2027-04', dependants: 0, insuranceSalary: null, ...body });
}

function submit(actor: Actor, body: object) {
  return world.http().post(REQUESTS).set('Authorization', actor.token).send(body);
}

function decide(id: string, decision: 'approve' | 'reject', actor = hung) {
  return world
    .http()
    .post(`/employees/profile-change-requests/${id}/${decision}`)
    .set('Authorization', actor.token)
    .send(decision === 'reject' ? { reason: 'Chưa có giấy tờ' } : undefined);
}

function listAudit(entityType: 'EMPLOYEE_TAX_INSURANCE' | 'PROFILE_CHANGE_REQUEST') {
  return world.prisma.auditLogEntry.findMany({
    where: { entityType },
    orderBy: { createdAt: 'asc' },
  });
}

describe('AC-16.05 HR enters dependants and the insurance salary', () => {
  describe('given An has a salary of 23,000,000 and “Trách nhiệm” 2,000,000 for insurance', () => {
    beforeEach(addContract);

    it('when Lan opens An’s, then the insurance salary is 25,000,000 from the contract', async () => {
      expect(await getOf()).toEqual({
        dependants: 0,
        insuranceSalary: '25000000',
        enteredInsuranceSalary: null,
        contractInsuranceSalary: '25000000',
        entries: [],
        firstMonth: '2027-03',
        canEdit: true,
      });
    });

    it('when Lan enters 20,000,000, then that one counts and is encrypted in the database', async () => {
      const response = await save({ insuranceSalary: '20000000' }).expect(200);

      expect(readData(response)).toMatchObject({
        insuranceSalary: '20000000',
        enteredInsuranceSalary: '20000000',
        contractInsuranceSalary: '25000000',
      });
      const rows = await world.prisma.employeeTaxInsurance.findMany();
      expect(rows).toHaveLength(1);
      expect(JSON.stringify(rows)).not.toContain('20000000');
    });

    it('when the contract salary then becomes 25,000,000, then the entered one stays', async () => {
      await save({ insuranceSalary: '20000000' }).expect(200);
      await world
        .http()
        .patch(`/contracts/${contractId}`)
        .set('Authorization', lan.token)
        .send({ salary: '25000000' })
        .expect(200);

      expect(await getOf()).toMatchObject({
        insuranceSalary: '20000000',
        contractInsuranceSalary: '27000000',
      });
    });

    it('when a raise is signed from May, then April keeps the salary before it', async () => {
      const [version] = await world.prisma.contractVersion.findMany();
      await world.prisma.contractVersion.create({
        data: {
          contractId: version.contractId,
          sequence: 1,
          effectiveFrom: new Date('2027-05-01'),
          jobTitle: version.jobTitle,
          salary: version.salary,
        },
      });

      expect((await getOf()).contractInsuranceSalary).toBe('25000000');
    });

    it('when Lan removes the entered amount from May, then April keeps it', async () => {
      await save({ insuranceSalary: '20000000' }).expect(200);
      await save({ fromMonth: '2027-05' }).expect(200);

      expect((await getOf()).insuranceSalary).toBe('20000000');
      world.setNow('2027-05-10T09:00:00+07:00');
      expect((await getOf()).insuranceSalary).toBe('25000000');
    });

    it('when the contract has ended, then it gives no insurance salary', async () => {
      await world.prisma.contract.update({
        where: { id: contractId },
        data: { endDate: new Date('2027-04-09') },
      });

      expect(await getOf()).toMatchObject({ insuranceSalary: null, contractInsuranceSalary: null });
    });
  });

  describe('given An has no contract and started on 2027-03-01', () => {
    it('when Lan enters 1 dependant from March, then the current period has it', async () => {
      await save({ fromMonth: '2027-03', dependants: 1 }).expect(200);

      expect(await getOf()).toMatchObject({
        dependants: 1,
        insuranceSalary: null,
        entries: [{ fromMonth: '2027-03', dependants: 1, insuranceSalary: null }],
      });
    });

    it('when Lan enters 2 dependants from May, then it is listed first and April has 1', async () => {
      await save({ fromMonth: '2027-03', dependants: 1 }).expect(200);
      await save({ fromMonth: '2027-05', dependants: 2 }).expect(200);

      expect(await getOf()).toMatchObject({
        dependants: 1,
        entries: [
          { fromMonth: '2027-05', dependants: 2 },
          { fromMonth: '2027-03', dependants: 1 },
        ],
      });
    });

    it('when Lan enters April twice, then the second replaces the first', async () => {
      await save({ dependants: 1 }).expect(200);
      await save({ dependants: 3 }).expect(200);

      expect(await getOf()).toMatchObject({ dependants: 3, entries: [{ fromMonth: '2027-04' }] });
    });

    it('when Lan enters February, then it is refused, as An had not started', async () => {
      const response = await save({ fromMonth: '2027-02', dependants: 1 }).expect(422);

      expect(readError(response).code).toBe('PAYROLL_BEFORE_START_DATE');
    });

    it('when Lan saves April twice at once, then both are saved one after the other', async () => {
      const responses = await Promise.all([save({ dependants: 1 }), save({ dependants: 2 })]);

      expect(responses.map(({ status }) => status)).toEqual([200, 200]);
      const entries = await listAudit('EMPLOYEE_TAX_INSURANCE');
      expect(entries.map(({ action }) => action).sort()).toEqual(['CREATE', 'UPDATE']);
    });

    it.each([
      { dependants: -1 },
      { dependants: 21 },
      { dependants: 1.5 },
      { insuranceSalary: '0' },
      { insuranceSalary: '1.5' },
      { fromMonth: '2027-13' },
    ])('when Lan sends %j, then it is refused', async (body) => {
      await save(body).expect(400);
    });

    it('when Lan opens someone who does not exist, then it is not found', async () => {
      await get(`/payroll/tax-insurance/${UNKNOWN_ID}`, lan).expect(404);
    });

    it('when Lan edits someone who does not exist, then it is not found', async () => {
      await save({}, UNKNOWN_ID).expect(404);
    });

    it('when An opens their own, then they see the 2 dependants and cannot edit', async () => {
      await save({ dependants: 2 }).expect(200);

      const response = await get('/me/tax-insurance', an).expect(200);

      expect(readData(response)).toMatchObject({ dependants: 2, canEdit: false });
    });

    it('when a user without a profile opens their own, then it is not found', async () => {
      const other = await world.addActor('other@emmaworks.store', 'EMPLOYEE');

      await get('/me/tax-insurance', other).expect(404);
    });
  });

  describe('given the cut-off day is 25 and An started on 26 March', () => {
    beforeEach(async () => {
      await world.prisma.payPeriodCutOff.create({ data: { fromMonth: '2027-01', cutOffDay: 25 } });
      await world.prisma.employee.update({
        where: { id: anId },
        data: { startDate: new Date('2027-03-26') },
      });
    });

    it('when Lan opens An’s, then April is the first period', async () => {
      expect((await getOf()).firstMonth).toBe('2027-04');
    });

    it.each([
      ['2027-03', 422],
      ['2027-04', 200],
    ])('when Lan enters it from %s, then the answer is %s', async (fromMonth, status) => {
      await save({ fromMonth }).expect(status);
    });
  });
});

describe('AC-16.06 HR users and Managers change their own through a request', () => {
  const CHANGE = { fromMonth: '2027-04', dependants: 2, insuranceSalary: '20000000' };

  describe('given Lan and Mai are HR users and Hùng is a Manager', () => {
    it.each([
      ['their own', () => lanId],
      ['Mai’s', () => maiId],
    ])('when Lan edits %s directly, then it is refused', async (_whose, getId) => {
      const response = await save(CHANGE, getId()).expect(422);

      expect(readError(response).code).toBe('PAYROLL_NOT_EDITABLE');
    });

    it('when Lan opens Mai’s, then it says that Lan cannot edit', async () => {
      expect((await getOf(maiId)).canEdit).toBe(false);
    });

    it('when Hùng edits Mai’s, then it is saved', async () => {
      const response = await save(CHANGE, maiId, hung).expect(200);

      expect(readData(response)).toMatchObject({ dependants: 2, canEdit: true });
    });

    it('when Hùng edits their own directly, then it is refused', async () => {
      await save(CHANGE, hungId, hung).expect(422);
    });

    it('when An sends a request for it, then it is refused', async () => {
      const response = await submit(an, { taxInsuranceChange: CHANGE }).expect(422);

      expect(readError(response).code).toBe('EMPLOYEES_CHANGE_REQUEST_FIELD_NOT_ALLOWED');
    });

    it('when Lan sends a period before they started, then it is refused at once', async () => {
      const taxInsuranceChange = { ...CHANGE, fromMonth: '2027-02' };
      const response = await submit(lan, { taxInsuranceChange }).expect(422);

      expect(readError(response).code).toBe('PAYROLL_BEFORE_START_DATE');
    });

    it.each([{ dependants: 21 }, { insuranceSalary: '-5' }])(
      'when Lan sends %j in a request, then it is refused',
      async (wrong) => {
        await submit(lan, { taxInsuranceChange: { ...CHANGE, ...wrong } }).expect(400);
      },
    );
  });

  describe('given Lan sent 2 dependants and 20,000,000 for themselves', () => {
    let request: ChangeRequest;

    beforeEach(async () => {
      const response = await submit(lan, { taxInsuranceChange: CHANGE }).expect(201);
      request = readData<{ request: ChangeRequest }>(response).request;
    });

    it('when it is pending, then nothing changed and the amount is encrypted', async () => {
      expect(request).toMatchObject({
        status: 'PENDING',
        changes: [],
        taxInsuranceChange: { ...CHANGE, currentDependants: 0, currentInsuranceSalary: null },
      });
      expect((await getOf(lanId)).dependants).toBe(0);
      const rows = await world.prisma.profileChangeRequest.findMany();
      expect(JSON.stringify(rows)).not.toContain('20000000');
    });

    it('when Hùng approves it, then both values count', async () => {
      await decide(request.id, 'approve').expect(200);

      expect(await getOf(lanId)).toMatchObject({ dependants: 2, insuranceSalary: '20000000' });
    });

    it('when Hùng rejects it, then nothing changed', async () => {
      await decide(request.id, 'reject').expect(200);

      expect(await getOf(lanId)).toMatchObject({ dependants: 0, entries: [] });
    });
  });
});

describe('AC-16.07 the audit log names the insurance salary without its amount', () => {
  describe('given Lan entered 20,000,000 and 1 dependant for An', () => {
    beforeEach(async () => {
      await save({ dependants: 1, insuranceSalary: '20000000' }).expect(200);
    });

    it('when Admin reads the log, then it has Lan, An and the fields, but no amount', async () => {
      expect(await listAudit('EMPLOYEE_TAX_INSURANCE')).toMatchObject([
        {
          actorAccountId: lan.accountId,
          action: 'CREATE',
          employeeId: anId,
          changes: [
            { field: 'fromMonth', old: null, new: '2027-04' },
            { field: 'dependants', old: null, new: 1 },
            { field: 'insuranceSalary', old: null, new: null },
          ],
        },
      ]);
    });

    it('when Lan changes only the amount of the period, then one more entry names the field', async () => {
      await save({ dependants: 1, insuranceSalary: '21000000' }).expect(200);

      const [, entry] = await listAudit('EMPLOYEE_TAX_INSURANCE');
      expect(entry).toMatchObject({
        action: 'UPDATE',
        changes: [{ field: 'insuranceSalary', old: null, new: null }],
      });
    });

    it('when Lan saves the same values again, then nothing is logged', async () => {
      await save({ dependants: 1, insuranceSalary: '20000000' }).expect(200);

      expect(await listAudit('EMPLOYEE_TAX_INSURANCE')).toHaveLength(1);
    });
  });

  describe('given Lan sent a request for themselves', () => {
    it('when Hùng approves it, then no entry has the amount', async () => {
      const taxInsuranceChange = {
        fromMonth: '2027-04',
        dependants: 2,
        insuranceSalary: '20000000',
      };
      const response = await submit(lan, { taxInsuranceChange }).expect(201);
      const { request } = readData<{ request: ChangeRequest }>(response);
      await decide(request.id, 'approve').expect(200);

      expect(await listAudit('EMPLOYEE_TAX_INSURANCE')).toMatchObject([
        { actorAccountId: hung.accountId, employeeId: lanId },
      ]);
      expect(JSON.stringify(await world.prisma.auditLogEntry.findMany())).not.toContain('20000000');
    });
  });
});
