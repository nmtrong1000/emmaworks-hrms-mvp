import { EntitlementService } from '@api/modules/leave/entitlement.service';
import { type Actor, TestWorld, readData, readError } from './support/world';

interface Balance {
  year: number;
  status: string;
  openingBalance: boolean;
  openingBalanceEditable: boolean;
  entitledDays: string;
  carriedOverDays: string;
  usedDays: string;
  pendingDays: string;
  availableDays: string;
  asOf: string | null;
}

interface LeaveRequest {
  id: string;
  status: string;
  days: string;
  reason: string;
  canCancel: boolean;
  canDecide: boolean;
  history: {
    status: string;
    byName: string | null;
    note: string | null;
    cancelCause: string | null;
  }[];
}

interface LeaveType {
  id: string;
  code: string | null;
  balanceRule: unknown;
}

interface EmployeeFields {
  gender: 'MALE' | 'FEMALE' | null;
  officialStartDate: string | null;
  contractType?: 'PROBATION' | 'DEFINITE_TERM';
  startDate?: string;
}

interface Staff {
  employeeId: string;
  actor: Actor;
}

interface WithAttachment {
  attachment: { fileName: string; sizeBytes: number } | null;
  canUploadAttachment: boolean;
}

const PERIOD = { startHalf: 'MORNING', endHalf: 'AFTERNOON' };

const world = new TestWorld();
let admin: Actor;
let hr: Actor;
let types: Map<string, LeaveType>;

beforeAll(() => world.start());
afterAll(() => world.stop());

beforeEach(async () => {
  await world.reset();
  world.setNow('2027-08-02T09:00:00+07:00');
  admin = await world.addActor('admin@emmaworks.store', 'ADMIN');
  const hrEmployeeId = await addEmployee('NV100', 'Trần Thị Mai', 'mai@emmaworks.store', {
    gender: 'FEMALE',
    officialStartDate: '2024-03-01',
  });
  hr = await world.addActor('mai@emmaworks.store', 'HR', hrEmployeeId);
  const response = await world.http().get('/leave/types').set('Authorization', admin.token);
  types = new Map(readData<LeaveType[]>(response).map((type) => [type.code ?? type.id, type]));
});

async function addEmployee(
  code: string,
  fullName: string,
  workEmail: string,
  fields: EmployeeFields,
): Promise<string> {
  const id = await world.addEmployee({ code, fullName, workEmail });
  await world.prisma.employee.update({
    where: { id },
    data: {
      gender: fields.gender,
      contractType: fields.contractType ?? 'DEFINITE_TERM',
      startDate: new Date(`${fields.startDate ?? '2024-01-01'}T00:00:00.000Z`),
      officialStartDate:
        fields.officialStartDate === null
          ? null
          : new Date(`${fields.officialStartDate}T00:00:00.000Z`),
    },
  });
  return id;
}

async function addStaff(
  code: string,
  name: string,
  email: string,
  fields: EmployeeFields,
): Promise<Staff> {
  const employeeId = await addEmployee(code, name, email, fields);
  const actor = await world.addActor(email, 'EMPLOYEE', employeeId);
  return { employeeId, actor };
}

function addAn(fields: Partial<EmployeeFields> = {}): Promise<Staff> {
  return addStaff('NV001', 'Nguyễn Văn An', 'an@emmaworks.store', {
    gender: 'MALE',
    officialStartDate: '2027-07-15',
    ...fields,
  });
}

function addLan(fields: Partial<EmployeeFields> = {}): Promise<Staff> {
  return addStaff('NV002', 'Lê Thị Lan', 'lan@emmaworks.store', {
    gender: 'FEMALE',
    officialStartDate: null,
    contractType: 'PROBATION',
    ...fields,
  });
}

function addBinh(): Promise<Staff> {
  return addStaff('NV003', 'Phạm Văn Bình', 'binh@emmaworks.store', {
    gender: 'MALE',
    officialStartDate: '2024-05-01',
  });
}

function typeId(code: string): string {
  const type = types.get(code);
  if (type === undefined) throw new Error(`No leave type ${code}`);
  return type.id;
}

/** What the job of 1 January runs. */
async function grantYear(year: number): Promise<void> {
  await world.app.get(EntitlementService).grantYear(year);
}

async function getBalance(actor: Actor, year?: number): Promise<Balance> {
  const response = await world
    .http()
    .get('/me/leave-balance')
    .query(year === undefined ? {} : { year })
    .set('Authorization', actor.token)
    .expect(200);
  return readData<Balance>(response);
}

function getEmployeeBalance(employeeId: string, year: number) {
  return world.http().get(`/leave/balances/${employeeId}/${year}`).set('Authorization', hr.token);
}

function setOpeningBalance(employeeId: string, days: string) {
  return world
    .http()
    .patch(`/leave/balances/${employeeId}/2027`)
    .set('Authorization', hr.token)
    .send({ openingDays: days });
}

function submit(actor: Actor, body: Record<string, unknown>) {
  return world
    .http()
    .post('/me/leave-requests')
    .set('Authorization', actor.token)
    .send({ leaveTypeId: typeId('ANNUAL'), reason: 'Việc gia đình', ...PERIOD, ...body });
}

async function submitOk(actor: Actor, body: Record<string, unknown>): Promise<LeaveRequest> {
  return readData<LeaveRequest>(await submit(actor, body).expect(201));
}

function decide(id: string, action: 'approve' | 'reject' | 'cancel', body = {}, by = hr) {
  return world
    .http()
    .post(`/leave/requests/${id}/${action}`)
    .set('Authorization', by.token)
    .send(body);
}

function cancelOwn(actor: Actor, id: string) {
  return world.http().post(`/me/leave-requests/${id}/cancel`).set('Authorization', actor.token);
}

function changeBalanceRule(code: string, yearlyRules: readonly Record<string, unknown>[]) {
  return world
    .http()
    .patch(`/leave/types/${typeId(code)}`)
    .set('Authorization', admin.token)
    .send({ balanceRule: { daysPerMonth: '1', carryOverCap: '6', yearlyRules } });
}

async function addHoliday(date: string): Promise<void> {
  await world
    .http()
    .post('/administration/working-calendar-entries')
    .set('Authorization', admin.token)
    .send({ name: 'Nghỉ lễ', type: 'DAY_OFF', startDate: date, endDate: date })
    .expect(201);
}

function requestUpload(actor: Actor, id: string, fileName: string) {
  return world
    .http()
    .post(`/me/leave-requests/${id}/attachment-uploads`)
    .set('Authorization', actor.token)
    .send({ fileName, contentType: 'application/pdf' });
}

async function attach(actor: Actor, id: string, fileName: string): Promise<WithAttachment> {
  const form = await requestUpload(actor, id, fileName).expect(201);
  const { uploadKey } = readData<{ uploadKey: string }>(form);
  world.files.upload(uploadKey, { sizeBytes: 1024, contentType: 'application/pdf' });
  const response = await world
    .http()
    .post(`/me/leave-requests/${id}/attach`)
    .set('Authorization', actor.token)
    .send({ uploadKey, fileName })
    .expect(200);
  return readData<WithAttachment>(response);
}

describe('AC-7.01 Admin manages leave types and the annual balance rule', () => {
  describe('given the default leave types', () => {
    it('when Admin adds a leave type, then it has no balance rule', async () => {
      const response = await world
        .http()
        .post('/leave/types')
        .set('Authorization', admin.token)
        .send({
          name: 'Nghỉ hiếu hỷ',
          maxDaysPerRequest: '3',
          paid: true,
          attachmentsAllowed: true,
        })
        .expect(201);

      expect(readData(response)).toMatchObject({ name: 'Nghỉ hiếu hỷ', balanceRule: null });
    });

    it('when Admin sets yearly days for men only, then it is refused', async () => {
      const response = await changeBalanceRule('ANNUAL', [
        { gender: 'MALE', minServiceYears: 1, yearlyDays: '14' },
      ]).expect(422);

      expect(readError(response).code).toBe('LEAVE_TYPE_BALANCE_RULE_INVALID');
    });

    it('when Admin gives sick leave a balance rule, then it is refused', async () => {
      const response = await changeBalanceRule('SICK', [
        { gender: null, minServiceYears: 1, yearlyDays: '5' },
      ]).expect(422);

      expect(readError(response).code).toBe('LEAVE_TYPE_BALANCE_RULE_NOT_ALLOWED');
    });

    it('when Admin deactivates annual leave, then it is refused', async () => {
      const response = await world
        .http()
        .post(`/leave/types/${typeId('ANNUAL')}/deactivate`)
        .set('Authorization', admin.token)
        .expect(422);

      expect(readError(response).code).toBe('LEAVE_TYPE_ANNUAL_ALWAYS_ACTIVE');
    });
  });

  describe('given Mai’s 2027 entitlement was calculated in February', () => {
    const rules = [
      { gender: null, minServiceYears: 1, yearlyDays: '15' },
      { gender: null, minServiceYears: 5, yearlyDays: '16.0' },
    ];

    beforeEach(async () => {
      world.setNow('2027-02-01T09:00:00+07:00');
      await getBalance(hr);
      world.setNow('2027-03-01T09:00:00+07:00');
    });

    it('when Admin changes the annual rule, then the rule is saved with plain numbers', async () => {
      const response = await changeBalanceRule('ANNUAL', rules).expect(200);

      expect(readData<LeaveType>(response).balanceRule).toEqual({
        daysPerMonth: '1',
        carryOverCap: '6',
        yearlyRules: [
          { gender: null, minServiceYears: 1, yearlyDays: '15' },
          { gender: null, minServiceYears: 5, yearlyDays: '16' },
        ],
      });
    });

    it('when Admin changes the annual rule, then only the next year follows it', async () => {
      await changeBalanceRule('ANNUAL', rules).expect(200);

      expect((await getBalance(hr)).entitledDays).toBe('16.5');
      expect((await getBalance(hr, 2028)).entitledDays).toBe('15');
    });
  });
});

describe('AC-7.02 the entitlement follows the official start and gender', () => {
  describe('given An, a man, starts officially on 2027-07-15', () => {
    let an: Staff;

    beforeEach(async () => {
      an = await addAn({ startDate: '2027-05-15' });
    });

    it('when An views his balance, then he has 5 days, August to December', async () => {
      const balance = await getBalance(an.actor);

      expect(balance).toMatchObject({
        status: 'CALCULATED',
        entitledDays: '5',
        availableDays: '5',
      });
    });

    it('when HR moves his official start to 2027-07-01, then July counts at once', async () => {
      await world
        .http()
        .patch(`/employees/${an.employeeId}`)
        .set('Authorization', hr.token)
        .send({ officialStartDate: '2027-07-01' })
        .expect(200);

      expect((await getBalance(an.actor)).entitledDays).toBe('6');
    });
  });

  describe('given Mai, a woman, has 3 years of service', () => {
    it('when Mai, a woman with 3 years of service, views her balance, then she has 16.5 days', async () => {
      const balance = await getBalance(hr);

      expect(balance.entitledDays).toBe('16.5');
    });
  });

  describe('given Lan has no official start', () => {
    let lan: Staff;

    beforeEach(async () => {
      lan = await addLan({ contractType: 'DEFINITE_TERM' });
    });

    it('when Lan views her balance, then it is not calculated', async () => {
      const balance = await getBalance(lan.actor);

      expect(balance).toMatchObject({ status: 'NOT_CALCULATED', entitledDays: '0' });
    });

    it('when Lan asks for annual leave, then it is refused', async () => {
      const response = await submit(lan.actor, {
        startDate: '2027-08-10',
        endDate: '2027-08-10',
      }).expect(422);

      expect(readError(response).code).toBe('LEAVE_ENTITLEMENT_NOT_CALCULATED');
    });
  });

  describe('given Bình took 3 days in February', () => {
    let binh: Staff;

    beforeEach(async () => {
      world.setNow('2027-01-04T09:00:00+07:00');
      binh = await addBinh();
      await submitOk(binh.actor, { startDate: '2027-02-01', endDate: '2027-02-03' });
    });

    it('when he resigns on 2027-04-20, then he keeps the days of January to March', async () => {
      await world
        .http()
        .post(`/employees/${binh.employeeId}/resign`)
        .set('Authorization', hr.token)
        .send({ lastWorkingDay: '2027-04-20' })
        .expect(200);

      const response = await getEmployeeBalance(binh.employeeId, 2027).expect(200);
      expect(readData(response)).toMatchObject({
        entitledDays: '3.5',
        usedDays: '3',
        availableDays: '0.5',
        asOf: '2027-04-20',
      });
    });
  });
});

describe('AC-7.03 on 1 January the entitlement is recalculated and unused days carry over', () => {
  describe('given An has 3 unused days of 2027', () => {
    let an: Staff;

    beforeEach(async () => {
      an = await addAn();
      await submitOk(an.actor, { startDate: '2027-08-10', endDate: '2027-08-11' });
    });

    it('when 2028 begins, then he has 12 days plus 3 carried over', async () => {
      world.setNow('2028-01-01T00:05:00+07:00');
      await grantYear(2028);
      const balance = await getBalance(an.actor, 2028);

      expect(balance).toMatchObject({
        entitledDays: '12',
        carriedOverDays: '3',
        availableDays: '15',
      });
    });
  });

  describe('given Mai has 4.5 unused days of 2027', () => {
    beforeEach(async () => {
      await submitOk(hr, { startDate: '2027-08-16', endDate: '2027-08-31' });
    });

    it('when 2028 begins, then the 4.5 days carry over', async () => {
      world.setNow('2028-01-01T00:05:00+07:00');
      await grantYear(2028);
      const balance = await getBalance(hr, 2028);

      expect(balance).toMatchObject({
        entitledDays: '16.5',
        carriedOverDays: '4.5',
        availableDays: '21',
      });
    });
  });

  describe('given Mai has 16.5 unused days of 2027', () => {
    beforeEach(async () => {
      await getBalance(hr);
    });

    it('when 2028 begins, then only 6 carry over', async () => {
      world.setNow('2028-01-03T09:00:00+07:00');
      await grantYear(2028);
      const balance = await getBalance(hr, 2028);

      expect(balance).toMatchObject({ carriedOverDays: '6', availableDays: '22.5' });
    });
  });
});

describe('AC-7.04 HR enters an opening balance, editable until the first request', () => {
  let an: Staff;

  beforeEach(async () => {
    world.setNow('2027-02-01T09:00:00+07:00');
    an = await addAn({ officialStartDate: '2025-01-01' });
  });

  describe('given An has no opening balance and no request', () => {
    it('when HR enters 7.5 days for An, then his balance is 7.5 and still editable', async () => {
      const response = await setOpeningBalance(an.employeeId, '7.5').expect(200);

      expect(readData(response)).toMatchObject({
        openingBalance: true,
        openingBalanceEditable: true,
        entitledDays: '7.5',
        availableDays: '7.5',
      });
    });
  });

  describe('given An has an opening balance of 7.5 days and asked for 1 day', () => {
    beforeEach(async () => {
      await setOpeningBalance(an.employeeId, '7.5').expect(200);
      await submitOk(an.actor, { startDate: '2027-02-02', endDate: '2027-02-02' });
    });

    it('when An views his balance, then 6.5 days are left', async () => {
      const balance = await getBalance(an.actor);

      expect(balance.availableDays).toBe('6.5');
    });

    it('when HR changes the opening balance, then it is refused', async () => {
      const response = await setOpeningBalance(an.employeeId, '8').expect(422);

      expect(readError(response).code).toBe('LEAVE_OPENING_BALANCE_LOCKED');
    });
  });

  describe('given Lan is on probation', () => {
    let lan: Staff;

    beforeEach(async () => {
      lan = await addLan();
    });

    it('when HR views her balance, then the opening balance is not editable', async () => {
      const response = await getEmployeeBalance(lan.employeeId, 2027).expect(200);

      expect(readData(response)).toMatchObject({ openingBalanceEditable: false });
    });

    it('when HR enters an opening balance for her, then it is refused', async () => {
      const response = await setOpeningBalance(lan.employeeId, '3').expect(422);

      expect(readError(response).code).toBe('LEAVE_OPENING_BALANCE_ON_PROBATION');
    });
  });
});

describe('AC-7.05 a request counts working days by the half and holds them while pending', () => {
  const FRIDAY_AFTERNOON_TO_MONDAY = {
    startDate: '2027-09-10',
    startHalf: 'AFTERNOON',
    endDate: '2027-09-13',
  };
  let an: Staff;

  beforeEach(async () => {
    an = await addAn();
    world.setNow('2027-09-06T09:00:00+07:00');
  });

  describe('given it is Monday 2027-09-06 and An has 5 days left', () => {
    it('when An counts Friday afternoon to Monday, then it is 1.5 days and 3.5 are left', async () => {
      const response = await world
        .http()
        .post('/me/leave-day-count')
        .set('Authorization', an.actor.token)
        .send({
          leaveTypeId: typeId('ANNUAL'),
          ...FRIDAY_AFTERNOON_TO_MONDAY,
          endHalf: 'AFTERNOON',
        })
        .expect(200);

      expect(readData(response)).toEqual({ days: '1.5', availableAfterDays: '3.5' });
    });

    it('when An asks for Friday afternoon to Monday, then the request is for 1.5 days', async () => {
      const request = await submitOk(an.actor, FRIDAY_AFTERNOON_TO_MONDAY);

      expect(request).toMatchObject({ days: '1.5', canCancel: true });
    });

    it('when An asks for last Friday, then the day is held from his balance while it is pending', async () => {
      await submitOk(an.actor, { startDate: '2027-09-03', endDate: '2027-09-03' });

      expect(await getBalance(an.actor)).toMatchObject({
        pendingDays: '1',
        availableDays: '4',
      });
    });
  });

  describe('given An asked for Friday afternoon to Monday', () => {
    beforeEach(async () => {
      await submitOk(an.actor, FRIDAY_AFTERNOON_TO_MONDAY);
    });

    it('when Mai lists her own requests, then it is not there', async () => {
      const response = await world
        .http()
        .get('/me/leave-requests')
        .set('Authorization', hr.token)
        .expect(200);

      expect(readData<LeaveRequest[]>(response)).toEqual([]);
    });
  });
});

describe('AC-7.06 a request that breaks a rule is refused', () => {
  const staff = {} as Record<'an' | 'lan', Staff>;

  beforeEach(async () => {
    staff.an = await addAn();
    staff.lan = await addLan();
    world.setNow('2027-09-09T09:00:00+07:00');
  });

  describe('given it is 2027-09-09, An has 5 days left and Lan is on probation', () => {
    it.each([
      [
        'An asks for 6 days with 5 left',
        'an',
        'ANNUAL',
        '2027-09-13',
        '2027-09-20',
        'LEAVE_BALANCE_INSUFFICIENT',
      ],
      [
        'Lan asks for annual leave on probation',
        'lan',
        'ANNUAL',
        '2027-09-14',
        '2027-09-14',
        'LEAVE_PROBATION_ANNUAL',
      ],
      [
        'An asks for a day before last month',
        'an',
        'ANNUAL',
        '2027-07-30',
        '2027-07-30',
        'LEAVE_SUBMITTED_TOO_LATE',
      ],
      [
        'An asks for 2027-12-31 to 2028-01-03',
        'an',
        'ANNUAL',
        '2027-12-31',
        '2028-01-03',
        'LEAVE_CROSSES_YEAR',
      ],
      [
        'An starts on a Saturday',
        'an',
        'ANNUAL',
        '2027-09-11',
        '2027-09-13',
        'LEAVE_NOT_WORKING_DAY',
      ],
      [
        'An ends on a Saturday',
        'an',
        'ANNUAL',
        '2027-09-10',
        '2027-09-11',
        'LEAVE_NOT_WORKING_DAY',
      ],
      [
        'An asks for more days than the type allows at once',
        'an',
        'PERSONAL_CHILD_MARRIAGE',
        '2027-09-23',
        '2027-09-24',
        'LEAVE_MAX_DAYS_EXCEEDED',
      ],
    ] as const)(
      'when %s, then it is refused',
      async (_case, who, type, startDate, endDate, code) => {
        const response = await submit(staff[who].actor, {
          leaveTypeId: typeId(type),
          startDate,
          endDate,
        }).expect(422);

        expect(readError(response).code).toBe(code);
      },
    );

    it('when An asks for half a day more than his balance, then it is refused', async () => {
      const response = await submit(staff.an.actor, {
        startDate: '2027-09-13',
        endDate: '2027-09-20',
        endHalf: 'MORNING',
      }).expect(422);

      expect(readError(response).code).toBe('LEAVE_BALANCE_INSUFFICIENT');
    });

    it.each([
      [
        'An asks for unpaid leave longer than his balance',
        'an',
        'UNPAID',
        '2027-09-13',
        '2027-09-20',
      ],
      ['Lan asks for unpaid leave on probation', 'lan', 'UNPAID', '2027-09-14', '2027-09-14'],
      [
        'An asks for the first working day of last month',
        'an',
        'ANNUAL',
        '2027-08-02',
        '2027-08-02',
      ],
    ] as const)('when %s, then it is pending', async (_case, who, type, startDate, endDate) => {
      const request = await submitOk(staff[who].actor, {
        leaveTypeId: typeId(type),
        startDate,
        endDate,
      });

      expect(request.status).toBe('PENDING');
    });

    it('when An asks for exactly the 5 days left, then it is accepted', async () => {
      await submitOk(staff.an.actor, { startDate: '2027-09-13', endDate: '2027-09-17' });

      expect(await getBalance(staff.an.actor)).toMatchObject({ availableDays: '0' });
    });
  });

  describe('given An gives no reason', () => {
    const NO_REASON = { startDate: '2027-09-14', endDate: '2027-09-14', reason: ' ' };

    it.each(['ANNUAL', 'UNPAID'])('when he asks for %s leave, then it is refused', async (type) => {
      const response = await submit(staff.an.actor, {
        ...NO_REASON,
        leaveTypeId: typeId(type),
      }).expect(422);

      expect(readError(response).code).toBe('LEAVE_REASON_REQUIRED');
    });

    it('when he asks for sick leave, then it is pending without a reason', async () => {
      const request = await submitOk(staff.an.actor, { ...NO_REASON, leaveTypeId: typeId('SICK') });

      expect(request).toMatchObject({ status: 'PENDING', reason: '' });
    });
  });

  describe('given An has unpaid leave for 2027-09-13 to 2027-09-20', () => {
    beforeEach(async () => {
      await submitOk(staff.an.actor, {
        leaveTypeId: typeId('UNPAID'),
        startDate: '2027-09-13',
        endDate: '2027-09-20',
      });
    });

    it('when he asks for 2027-09-14, then it is refused', async () => {
      const response = await submit(staff.an.actor, {
        startDate: '2027-09-14',
        endDate: '2027-09-14',
      }).expect(422);

      expect(readError(response).code).toBe('LEAVE_OVERLAP');
    });
  });

  describe('given An has leave this morning', () => {
    beforeEach(async () => {
      await submitOk(staff.an.actor, {
        startDate: '2027-09-09',
        endDate: '2027-09-09',
        endHalf: 'MORNING',
      });
    });

    it('when he asks for unpaid leave this afternoon, then it is pending', async () => {
      const request = await submitOk(staff.an.actor, {
        leaveTypeId: typeId('UNPAID'),
        startDate: '2027-09-09',
        startHalf: 'AFTERNOON',
        endDate: '2027-09-09',
      });

      expect(request.status).toBe('PENDING');
    });
  });
});

describe('leave of last year is requested in January', () => {
  describe('given An carried 5 days of 2027 over to 2028', () => {
    let an: Staff;

    beforeEach(async () => {
      an = await addAn();
      world.setNow('2028-01-03T09:00:00+07:00');
      await grantYear(2028);
    });

    it('when he asks for 2 days of December, then 3 days stay carried over', async () => {
      await submitOk(an.actor, { startDate: '2027-12-30', endDate: '2027-12-31' });

      expect(await getBalance(an.actor, 2028)).toMatchObject({
        carriedOverDays: '3',
        availableDays: '15',
      });
    });

    it('when he used them all in 2028, then a day of December is refused', async () => {
      await submitOk(an.actor, { startDate: '2028-06-05', endDate: '2028-06-27' });

      const response = await submit(an.actor, {
        startDate: '2027-12-31',
        endDate: '2027-12-31',
      }).expect(422);

      expect(readError(response).code).toBe('LEAVE_BALANCE_INSUFFICIENT');
      expect(await getBalance(an.actor, 2028)).toMatchObject({ availableDays: '0' });
    });
  });
});

describe('annual leave from today on is approved without an approver', () => {
  describe('given it is Monday 2027-08-02 and An has annual leave left', () => {
    let an: Staff;

    beforeEach(async () => {
      an = await addAn();
    });

    it.each([
      ['today', '2027-08-02'],
      ['tomorrow', '2027-08-03'],
    ])('when he asks for %s, then the system approves it', async (_day, date) => {
      const request = await submitOk(an.actor, { startDate: date, endDate: date });

      expect(request.status).toBe('APPROVED');
      expect(request.history).toEqual([
        expect.objectContaining({ status: 'APPROVED', byName: null }),
      ]);
      expect(await getBalance(an.actor)).toMatchObject({ usedDays: '1', pendingDays: '0' });
    });

    it('when he asks for today, then the audit log says so and no email is sent', async () => {
      const request = await submitOk(an.actor, { startDate: '2027-08-02', endDate: '2027-08-02' });

      const entry = await world.prisma.auditLogEntry.findFirstOrThrow({
        where: { entityId: request.id },
      });
      expect(entry.changes).toEqual(
        expect.arrayContaining([{ field: 'autoApproved', old: null, new: true }]),
      );
      expect(world.mail.sent).toEqual([]);
    });

    it.each([
      ['a past day', 'ANNUAL', '2027-07-30', '2027-07-30'],
      ['a past day to tomorrow', 'ANNUAL', '2027-07-30', '2027-08-03'],
      ['tomorrow as unpaid leave', 'UNPAID', '2027-08-03', '2027-08-03'],
    ])('when he asks for %s, then it waits for HR', async (_what, type, startDate, endDate) => {
      const request = await submitOk(an.actor, {
        leaveTypeId: typeId(type),
        startDate,
        endDate,
      });

      expect(request.status).toBe('PENDING');
    });

    it('when HR user Mai asks for tomorrow, then hers is approved too', async () => {
      const request = await submitOk(hr, { startDate: '2027-08-03', endDate: '2027-08-03' });

      expect(request.status).toBe('APPROVED');
    });
  });
});

describe('AC-7.07 HR approves or rejects a request', () => {
  describe('given An asked for last Friday', () => {
    let an: Staff;
    let request: LeaveRequest;

    beforeEach(async () => {
      an = await addAn();
      request = await submitOk(an.actor, { startDate: '2027-07-30', endDate: '2027-07-30' });
    });

    it('when HR rejects it without a reason, then it is refused', async () => {
      const response = await decide(request.id, 'reject', {}).expect(400);

      expect(readError(response).code).toBeDefined();
    });

    it('when An approves his own request, then it is forbidden', async () => {
      await decide(request.id, 'approve', {}, an.actor).expect(403);
    });

    it('when HR rejects it with a reason, then the history shows who rejected it and why', async () => {
      const response = await decide(request.id, 'reject', { reason: 'Trùng lịch dự án' }).expect(
        200,
      );

      const rejected = readData<LeaveRequest>(response);
      expect(rejected.status).toBe('REJECTED');
      expect(
        rejected.history.map(({ status, byName, note }) => ({ status, byName, note })),
      ).toEqual([
        { status: 'PENDING', byName: 'Nguyễn Văn An', note: null },
        { status: 'REJECTED', byName: 'Trần Thị Mai', note: 'Trùng lịch dự án' },
      ]);
    });

    it('when HR rejects it, then the day returns to his balance', async () => {
      await decide(request.id, 'reject', { reason: 'Trùng lịch dự án' }).expect(200);

      expect((await getBalance(an.actor)).availableDays).toBe('5');
    });

    it('when HR approves it after rejecting it, then it is refused', async () => {
      await decide(request.id, 'reject', { reason: 'Trùng lịch dự án' }).expect(200);

      const response = await decide(request.id, 'approve').expect(422);

      expect(readError(response).code).toBe('LEAVE_NOT_PENDING');
    });
  });
});

describe('AC-7.08 a request is cancelled and its days return', () => {
  describe('given An has approved leave on Monday 2027-10-11', () => {
    let an: Staff;
    let request: LeaveRequest;

    beforeEach(async () => {
      an = await addAn();
      world.setNow('2027-10-04T09:00:00+07:00');
      request = await submitOk(an.actor, { startDate: '2027-10-11', endDate: '2027-10-11' });
    });

    it('when An cancels it on the Friday before, then it is cancelled and the day returns', async () => {
      world.setNow('2027-10-08T09:00:00+07:00');

      const response = await cancelOwn(an.actor, request.id).expect(200);

      expect(readData(response)).toMatchObject({ status: 'CANCELLED' });
      expect((await getBalance(an.actor)).availableDays).toBe('5');
    });

    it('when An cancels it on the day, then it is refused', async () => {
      world.setNow('2027-10-11T09:00:00+07:00');

      const response = await cancelOwn(an.actor, request.id).expect(422);

      expect(readError(response).code).toBe('LEAVE_NOT_CANCELLABLE');
    });

    it('when HR cancels it on the day, then it is cancelled by HR', async () => {
      world.setNow('2027-10-11T09:00:00+07:00');

      const response = await decide(request.id, 'cancel').expect(200);

      expect(readData<LeaveRequest>(response).history.at(-1)).toMatchObject({
        status: 'CANCELLED',
        cancelCause: 'HR',
      });
    });
  });

  describe('given Bình has approved leave for 2027-10-11 to 2027-10-13', () => {
    let binh: Staff;

    beforeEach(async () => {
      binh = await addBinh();
      await submitOk(binh.actor, { startDate: '2027-10-11', endDate: '2027-10-13' });
    });

    it('when Admin adds a public holiday on 2027-10-12, then that day returns', async () => {
      await addHoliday('2027-10-12');

      expect((await getBalance(binh.actor)).usedDays).toBe('2');
    });
  });
});

describe('AC-7.09 the requester gets the decision in their own language', () => {
  let an: Staff;

  beforeEach(async () => {
    an = await addAn();
    await world.prisma.userAccount.update({
      where: { id: an.actor.accountId },
      data: { language: 'EN' },
    });
  });

  describe('given An asked for last Friday', () => {
    let request: LeaveRequest;

    beforeEach(async () => {
      request = await submitOk(an.actor, { startDate: '2027-07-30', endDate: '2027-07-30' });
    });

    it('when HR approves it, then he gets an email in English', async () => {
      await decide(request.id, 'approve').expect(200);

      expect(world.mail.sent.at(-1)).toMatchObject({
        to: 'an@emmaworks.store',
        subject: 'Your leave request was approved',
      });
    });
  });
});

describe('AC-7.10 HR sees the approved leave of a day', () => {
  describe('given An has approved leave on the morning of 2027-09-10', () => {
    let an: Staff;
    let request: LeaveRequest;

    beforeEach(async () => {
      an = await addAn();
      request = await submitOk(an.actor, {
        startDate: '2027-09-10',
        endDate: '2027-09-10',
        endHalf: 'MORNING',
      });
    });

    it('when HR views that day, then An is on leave in the morning', async () => {
      const response = await world
        .http()
        .get('/leave/days')
        .query({ date: '2027-09-10' })
        .set('Authorization', hr.token)
        .expect(200);

      expect(readData(response)).toEqual({
        date: '2027-09-10',
        items: [
          {
            employeeId: an.employeeId,
            leaveRequestId: request.id,
            leaveTypeName: 'Phép năm',
            part: 'MORNING',
          },
        ],
      });
    });
  });
});

describe('leave attachments', () => {
  describe('given An has sick leave for 2027-08-02 to 2027-08-03', () => {
    let an: Staff;
    let sick: LeaveRequest;

    beforeEach(async () => {
      an = await addAn();
      sick = await submitOk(an.actor, {
        leaveTypeId: typeId('SICK'),
        startDate: '2027-08-02',
        endDate: '2027-08-03',
      });
    });

    it('when An attaches a file, then it is on the request and can still be replaced', async () => {
      const result = await attach(an.actor, sick.id, 'giay-kham.pdf');

      expect(result.attachment).toMatchObject({ fileName: 'giay-kham.pdf', sizeBytes: 1024 });
      expect(result.canUploadAttachment).toBe(true);
    });

    it('when An replaces the file after approval, then only the new file is kept and the audit log records it', async () => {
      await attach(an.actor, sick.id, 'giay-kham.pdf');
      await decide(sick.id, 'approve').expect(200);

      const result = await attach(an.actor, sick.id, 'giay-ra-vien.pdf');

      expect(result.attachment).toMatchObject({ fileName: 'giay-ra-vien.pdf' });
      const keys = [...world.files.files.keys()].filter((key) => key.includes(sick.id));
      expect(keys).toEqual([`leave-requests/${sick.id}/attachment`]);
      const audit = await world.prisma.auditLogEntry.findMany({
        where: { entityId: sick.id, action: 'UPDATE' },
        select: { changes: true },
      });
      expect(audit.map(({ changes }) => changes)).toContainEqual([
        { field: 'attachmentFileName', old: 'giay-kham.pdf', new: 'giay-ra-vien.pdf' },
      ]);
    });

    it('when HR asks for the file, then the link downloads it under its file name', async () => {
      await attach(an.actor, sick.id, 'giay-ra-vien.pdf');

      const response = await world
        .http()
        .get(`/leave/requests/${sick.id}/attachment/download-url`)
        .set('Authorization', hr.token)
        .expect(200);

      const { url } = readData<{ url: string }>(response);
      expect(url).toContain(`leave-requests/${sick.id}/attachment`);
      expect(url).toContain('giay-ra-vien.pdf');
    });

    it('when An attaches a file after the last day while it is pending, then it is on the request', async () => {
      world.setNow('2027-08-04T09:00:00+07:00');

      const result = await attach(an.actor, sick.id, 'giay-kham.pdf');

      expect(result.attachment).toMatchObject({ fileName: 'giay-kham.pdf' });
      expect(result.canUploadAttachment).toBe(true);
    });

    it('when An attaches a file after the last day of approved leave, then it is refused', async () => {
      await decide(sick.id, 'approve').expect(200);
      world.setNow('2027-08-04T09:00:00+07:00');

      const response = await requestUpload(an.actor, sick.id, 'a.pdf').expect(422);

      expect(readError(response).code).toBe('LEAVE_REQUEST_ENDED');
    });
  });

  describe('given An has annual leave on 2027-08-05', () => {
    let an: Staff;
    let annual: LeaveRequest;

    beforeEach(async () => {
      an = await addAn();
      annual = await submitOk(an.actor, { startDate: '2027-08-05', endDate: '2027-08-05' });
    });

    it('when he attaches a file to it, then it is refused', async () => {
      const response = await requestUpload(an.actor, annual.id, 'a.pdf').expect(422);

      expect(readError(response).code).toBe('LEAVE_ATTACHMENTS_NOT_ALLOWED');
    });
  });
});
