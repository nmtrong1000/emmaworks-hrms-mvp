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

const PERIOD = { startHalf: 'MORNING', endHalf: 'AFTERNOON' };

// Needs the local PostgreSQL: docker compose up -d. Settings come from the environment (.env.example).
describe('leave', () => {
  const world = new TestWorld();
  let admin: Actor;
  let hr: Actor;
  let hrEmployeeId: string;
  let types: Map<string, LeaveType>;

  beforeAll(() => world.start());
  afterAll(() => world.stop());

  beforeEach(async () => {
    await world.reset();
    world.setNow('2027-08-02T09:00:00+07:00');
    admin = await world.addActor('admin@emmaworks.store', 'ADMIN');
    hrEmployeeId = await addEmployee('NV100', 'Trần Thị Mai', 'mai@emmaworks.store', {
      gender: 'FEMALE',
      officialStartDate: '2024-03-01',
    });
    hr = await world.addActor('mai@emmaworks.store', 'HR', hrEmployeeId);
    const response = await world.http().get('/leave-types').set('Authorization', admin.token);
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

  async function addStaff(code: string, name: string, email: string, fields: EmployeeFields) {
    const employeeId = await addEmployee(code, name, email, fields);
    const actor = await world.addActor(email, 'EMPLOYEE', employeeId);
    return { employeeId, actor };
  }

  function typeId(code: string): string {
    const type = types.get(code);
    if (type === undefined) throw new Error(`No leave type ${code}`);
    return type.id;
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
      .post(`/leave-requests/${id}/${action}`)
      .set('Authorization', by.token)
      .send(body);
  }

  async function addHoliday(date: string): Promise<void> {
    await world
      .http()
      .post('/working-calendar-entries')
      .set('Authorization', admin.token)
      .send({ name: 'Nghỉ lễ', type: 'DAY_OFF', startDate: date, endDate: date })
      .expect(201);
  }

  it('AC-7.01 Admin adds a leave type, and a balance rule change applies only to later entitlements', async () => {
    const created = await world
      .http()
      .post('/leave-types')
      .set('Authorization', admin.token)
      .send({
        name: 'Nghỉ hiếu hỷ',
        maxDaysPerRequest: '3',
        paid: true,
        attachmentsAllowed: true,
      })
      .expect(201);
    expect(readData(created)).toMatchObject({ name: 'Nghỉ hiếu hỷ', balanceRule: null });

    // Mai's 2027 entitlement is calculated before the change.
    world.setNow('2027-02-01T09:00:00+07:00');
    expect((await getBalance(hr)).entitledDays).toBe('16.5');
    world.setNow('2027-03-01T09:00:00+07:00');
    // The days stop depending on gender: one rule for everyone, and one more day from 5 years.
    const changeRule = (id: string, yearlyRules: readonly Record<string, unknown>[]) =>
      world
        .http()
        .patch(`/leave-types/${id}`)
        .set('Authorization', admin.token)
        .send({ balanceRule: { daysPerMonth: '1', carryOverCap: '6', yearlyRules } });
    const changed = await changeRule(typeId('ANNUAL'), [
      { gender: null, minServiceYears: 1, yearlyDays: '15' },
      { gender: null, minServiceYears: 5, yearlyDays: '16.0' },
    ]).expect(200);
    expect(readData<LeaveType>(changed).balanceRule).toEqual({
      daysPerMonth: '1',
      carryOverCap: '6',
      yearlyRules: [
        { gender: null, minServiceYears: 1, yearlyDays: '15' },
        { gender: null, minServiceYears: 5, yearlyDays: '16' },
      ],
    });
    expect((await getBalance(hr)).entitledDays).toBe('16.5');
    expect((await getBalance(hr, 2028)).entitledDays).toBe('15');

    const uncovered = await changeRule(typeId('ANNUAL'), [
      { gender: 'MALE', minServiceYears: 1, yearlyDays: '14' },
    ]).expect(422);
    expect(readError(uncovered).code).toBe('LEAVE_TYPE_BALANCE_RULE_INVALID');
    const notAnnual = await changeRule(typeId('SICK'), [
      { gender: null, minServiceYears: 1, yearlyDays: '5' },
    ]).expect(422);
    expect(readError(notAnnual).code).toBe('LEAVE_TYPE_BALANCE_RULE_NOT_ALLOWED');

    const refused = await world
      .http()
      .post(`/leave-types/${typeId('ANNUAL')}/deactivate`)
      .set('Authorization', admin.token)
      .expect(422);
    expect(readError(refused).code).toBe('LEAVE_TYPE_ANNUAL_ALWAYS_ACTIVE');
  });

  it('AC-7.02 the entitlement follows the official start and gender, and is recalculated at once', async () => {
    const an = await addStaff('NV001', 'Nguyễn Văn An', 'an@emmaworks.store', {
      gender: 'MALE',
      officialStartDate: '2027-07-15',
      startDate: '2027-05-15',
    });
    expect(await getBalance(an.actor)).toMatchObject({
      status: 'CALCULATED',
      entitledDays: '5',
      availableDays: '5',
    });
    expect((await getBalance(hr)).entitledDays).toBe('16.5');

    // HR moves the official start to 1 July: July counts too.
    await world
      .http()
      .patch(`/employees/${an.employeeId}`)
      .set('Authorization', hr.token)
      .send({ officialStartDate: '2027-07-01' })
      .expect(200);
    expect((await getBalance(an.actor)).entitledDays).toBe('6');
  });

  it('AC-7.02 a profile without a gender or an official start has no annual leave', async () => {
    const lan = await addStaff('NV002', 'Lê Thị Lan', 'lan@emmaworks.store', {
      gender: 'FEMALE',
      officialStartDate: null,
    });
    expect(await getBalance(lan.actor)).toMatchObject({
      status: 'NOT_CALCULATED',
      entitledDays: '0',
    });
    const response = await submit(lan.actor, {
      startDate: '2027-08-10',
      endDate: '2027-08-10',
    }).expect(422);
    expect(readError(response).code).toBe('LEAVE_ENTITLEMENT_NOT_CALCULATED');
  });

  it('AC-7.02 a resigned employee keeps the days of the full months worked', async () => {
    world.setNow('2027-01-04T09:00:00+07:00');
    const binh = await addStaff('NV003', 'Phạm Văn Bình', 'binh@emmaworks.store', {
      gender: 'MALE',
      officialStartDate: '2024-05-01',
    });
    const request = await submitOk(binh.actor, { startDate: '2027-02-01', endDate: '2027-02-03' });
    await decide(request.id, 'approve').expect(200);
    await world
      .http()
      .post(`/employees/${binh.employeeId}/resign`)
      .set('Authorization', hr.token)
      .send({ lastWorkingDay: '2027-04-20' })
      .expect(200);

    const response = await world
      .http()
      .get(`/employees/${binh.employeeId}/leave-balances/2027`)
      .set('Authorization', hr.token)
      .expect(200);
    // 14 × 3 / 12 − 3 = 0.5.
    expect(readData(response)).toMatchObject({
      entitledDays: '3.5',
      usedDays: '3',
      availableDays: '0.5',
      asOf: '2027-04-20',
    });
  });

  it('AC-7.03 on 1 January the entitlement is recalculated and up to 6 unused days carry over', async () => {
    world.setNow('2027-08-02T09:00:00+07:00');
    const an = await addStaff('NV001', 'Nguyễn Văn An', 'an@emmaworks.store', {
      gender: 'MALE',
      officialStartDate: '2027-07-15',
    });
    const used = await submitOk(an.actor, { startDate: '2027-08-10', endDate: '2027-08-11' });
    await decide(used.id, 'approve').expect(200);
    const maiUsed = await submitOk(hr, { startDate: '2027-08-16', endDate: '2027-08-31' });
    // Mai is the only HR user, so she approves her own request.
    await decide(maiUsed.id, 'approve').expect(200);
    expect((await getBalance(hr)).availableDays).toBe('4.5');

    world.setNow('2028-01-01T00:05:00+07:00');
    const anBalance = await getBalance(an.actor, 2028);
    expect(anBalance).toMatchObject({
      entitledDays: '12',
      carriedOverDays: '3',
      availableDays: '15',
    });
    const maiBalance = await getBalance(hr, 2028);
    expect(maiBalance).toMatchObject({
      entitledDays: '16.5',
      carriedOverDays: '4.5',
      availableDays: '21',
    });
  });

  it('AC-7.03 carry-over stops at 6 days', async () => {
    world.setNow('2027-08-02T09:00:00+07:00');
    expect((await getBalance(hr)).availableDays).toBe('16.5');
    world.setNow('2028-01-03T09:00:00+07:00');
    expect(await getBalance(hr, 2028)).toMatchObject({
      carriedOverDays: '6',
      availableDays: '22.5',
    });
  });

  it('AC-7.04 HR enters an opening balance, editable until the first request', async () => {
    world.setNow('2027-02-01T09:00:00+07:00');
    const an = await addStaff('NV001', 'Nguyễn Văn An', 'an@emmaworks.store', {
      gender: 'MALE',
      officialStartDate: '2025-01-01',
    });
    const set = (days: string) =>
      world
        .http()
        .patch(`/employees/${an.employeeId}/leave-balances/2027`)
        .set('Authorization', hr.token)
        .send({ openingDays: days });

    expect(readData(await set('7.5').expect(200))).toMatchObject({
      openingBalance: true,
      openingBalanceEditable: true,
      entitledDays: '7.5',
      availableDays: '7.5',
    });
    await submitOk(an.actor, { startDate: '2027-02-02', endDate: '2027-02-02' });
    expect((await getBalance(an.actor)).availableDays).toBe('6.5');
    expect(readError(await set('8').expect(422)).code).toBe('LEAVE_OPENING_BALANCE_LOCKED');

    const lan = await addStaff('NV002', 'Lê Thị Lan', 'lan@emmaworks.store', {
      gender: 'FEMALE',
      officialStartDate: null,
      contractType: 'PROBATION',
    });
    const lanBalance = world
      .http()
      .get(`/employees/${lan.employeeId}/leave-balances/2027`)
      .set('Authorization', hr.token);
    expect(readData(await lanBalance.expect(200))).toMatchObject({ openingBalanceEditable: false });
    const refused = await world
      .http()
      .patch(`/employees/${lan.employeeId}/leave-balances/2027`)
      .set('Authorization', hr.token)
      .send({ openingDays: '3' })
      .expect(422);
    expect(readError(refused).code).toBe('LEAVE_OPENING_BALANCE_ON_PROBATION');
  });

  it('AC-7.05 counts only working days, from the afternoon, and pending requests hold the days', async () => {
    const an = await addStaff('NV001', 'Nguyễn Văn An', 'an@emmaworks.store', {
      gender: 'MALE',
      officialStartDate: '2027-07-15',
    });
    world.setNow('2027-09-06T09:00:00+07:00');
    const count = await world
      .http()
      .post('/me/leave-day-count')
      .set('Authorization', an.actor.token)
      .send({
        leaveTypeId: typeId('ANNUAL'),
        startDate: '2027-09-10',
        startHalf: 'AFTERNOON',
        endDate: '2027-09-13',
        endHalf: 'AFTERNOON',
      })
      .expect(200);
    expect(readData(count)).toEqual({ days: '1.5', availableAfterDays: '3.5' });

    const request = await submitOk(an.actor, {
      startDate: '2027-09-10',
      startHalf: 'AFTERNOON',
      endDate: '2027-09-13',
    });
    expect(request).toMatchObject({ status: 'PENDING', days: '1.5', canCancel: true });
    expect(await getBalance(an.actor)).toMatchObject({ pendingDays: '1.5', availableDays: '3.5' });

    // Another employee's request is not visible.
    const list = await world
      .http()
      .get('/me/leave-requests')
      .set('Authorization', hr.token)
      .expect(200);
    expect(readData<LeaveRequest[]>(list)).toEqual([]);
  });

  it('AC-7.06 refuses a request over the balance, on probation, too late, overlapping or across years', async () => {
    const an = await addStaff('NV001', 'Nguyễn Văn An', 'an@emmaworks.store', {
      gender: 'MALE',
      officialStartDate: '2027-07-15',
    });
    const lan = await addStaff('NV002', 'Lê Thị Lan', 'lan@emmaworks.store', {
      gender: 'FEMALE',
      officialStartDate: null,
      contractType: 'PROBATION',
    });
    world.setNow('2027-09-09T09:00:00+07:00');
    const refuse = async (actor: Actor, body: Record<string, unknown>, code: string) => {
      expect(readError(await submit(actor, body).expect(422)).code).toBe(code);
    };

    await refuse(
      an.actor,
      { startDate: '2027-09-13', endDate: '2027-09-20' },
      'LEAVE_BALANCE_INSUFFICIENT',
    );
    await submitOk(an.actor, {
      leaveTypeId: typeId('UNPAID'),
      startDate: '2027-09-13',
      endDate: '2027-09-20',
    });
    await refuse(
      lan.actor,
      { startDate: '2027-09-14', endDate: '2027-09-14' },
      'LEAVE_PROBATION_ANNUAL',
    );
    await refuse(
      an.actor,
      { startDate: '2027-09-08', endDate: '2027-09-08' },
      'LEAVE_SUBMITTED_TOO_LATE',
    );
    await refuse(an.actor, { startDate: '2027-09-14', endDate: '2027-09-14' }, 'LEAVE_OVERLAP');
    await refuse(
      an.actor,
      { startDate: '2027-12-31', endDate: '2028-01-03' },
      'LEAVE_CROSSES_YEAR',
    );
    await refuse(
      an.actor,
      { startDate: '2027-09-11', endDate: '2027-09-13' },
      'LEAVE_NOT_WORKING_DAY',
    );
    await refuse(
      an.actor,
      {
        leaveTypeId: typeId('PERSONAL_CHILD_MARRIAGE'),
        startDate: '2027-09-23',
        endDate: '2027-09-24',
      },
      'LEAVE_MAX_DAYS_EXCEEDED',
    );

    // A request sent on its start date is accepted.
    await submitOk(an.actor, {
      startDate: '2027-09-09',
      endDate: '2027-09-09',
      endHalf: 'MORNING',
    });
    // The afternoon of the same day does not overlap the morning.
    await submitOk(an.actor, {
      leaveTypeId: typeId('UNPAID'),
      startDate: '2027-09-09',
      startHalf: 'AFTERNOON',
      endDate: '2027-09-09',
    });
  });

  it('AC-7.06 a request of exactly the available days is accepted, half a day more is not', async () => {
    const an = await addStaff('NV001', 'Nguyễn Văn An', 'an@emmaworks.store', {
      gender: 'MALE',
      officialStartDate: '2027-07-15',
    });
    // 5 days: Monday 2027-08-16 to the morning of Monday 2027-08-23 is 5.5.
    const tooMany = await submit(an.actor, {
      startDate: '2027-08-16',
      endDate: '2027-08-23',
      endHalf: 'MORNING',
    }).expect(422);
    expect(readError(tooMany).code).toBe('LEAVE_BALANCE_INSUFFICIENT');
    await submitOk(an.actor, { startDate: '2027-08-16', endDate: '2027-08-20' });
    expect((await getBalance(an.actor)).availableDays).toBe('0');
  });

  it('AC-7.07 HR rejects with a reason, the history shows who and when, and the days return', async () => {
    const an = await addStaff('NV001', 'Nguyễn Văn An', 'an@emmaworks.store', {
      gender: 'MALE',
      officialStartDate: '2027-07-15',
    });
    const request = await submitOk(an.actor, { startDate: '2027-09-13', endDate: '2027-09-13' });

    expect(readError(await decide(request.id, 'reject', {}).expect(400)).code).toBeDefined();
    await world
      .http()
      .post(`/leave-requests/${request.id}/approve`)
      .set('Authorization', an.actor.token)
      .expect(403);

    const rejected = readData<LeaveRequest>(
      await decide(request.id, 'reject', { reason: 'Trùng lịch dự án' }).expect(200),
    );
    expect(rejected.status).toBe('REJECTED');
    expect(rejected.history.map(({ status, byName, note }) => ({ status, byName, note }))).toEqual([
      { status: 'PENDING', byName: 'Nguyễn Văn An', note: null },
      { status: 'REJECTED', byName: 'Trần Thị Mai', note: 'Trùng lịch dự án' },
    ]);
    expect((await getBalance(an.actor)).availableDays).toBe('5');
    expect(readError(await decide(request.id, 'approve').expect(422)).code).toBe(
      'LEAVE_NOT_PENDING',
    );
  });

  it('AC-7.07 another active HR user decides on an HR request; the only one self-approves', async () => {
    const own = await submitOk(hr, { startDate: '2027-09-13', endDate: '2027-09-13' });
    const approved = readData<LeaveRequest & { selfApproved: boolean }>(
      await decide(own.id, 'approve').expect(200),
    );
    expect(approved.selfApproved).toBe(true);

    const secondId = await addEmployee('NV101', 'Đỗ Minh Dũng', 'dung@emmaworks.store', {
      gender: 'MALE',
      officialStartDate: '2024-01-01',
    });
    await world.addActor('dung@emmaworks.store', 'HR', secondId);
    const next = await submitOk(hr, { startDate: '2027-09-14', endDate: '2027-09-14' });
    expect(next.canDecide).toBe(false);
    expect(readError(await decide(next.id, 'approve').expect(422)).code).toBe('LEAVE_OWN_REQUEST');
  });

  it('AC-7.08 the employee cancels before the start; then only HR cancels the whole request', async () => {
    const an = await addStaff('NV001', 'Nguyễn Văn An', 'an@emmaworks.store', {
      gender: 'MALE',
      officialStartDate: '2027-07-15',
    });
    world.setNow('2027-10-04T09:00:00+07:00');
    const first = await submitOk(an.actor, { startDate: '2027-10-11', endDate: '2027-10-11' });
    await decide(first.id, 'approve').expect(200);
    world.setNow('2027-10-08T09:00:00+07:00');
    const cancelled = await world
      .http()
      .post(`/me/leave-requests/${first.id}/cancel`)
      .set('Authorization', an.actor.token)
      .expect(200);
    expect(readData(cancelled)).toMatchObject({ status: 'CANCELLED' });
    expect((await getBalance(an.actor)).availableDays).toBe('5');

    const second = await submitOk(an.actor, { startDate: '2027-10-11', endDate: '2027-10-11' });
    await decide(second.id, 'approve').expect(200);
    world.setNow('2027-10-11T09:00:00+07:00');
    const late = await world
      .http()
      .post(`/me/leave-requests/${second.id}/cancel`)
      .set('Authorization', an.actor.token)
      .expect(422);
    expect(readError(late).code).toBe('LEAVE_NOT_CANCELLABLE');
    const byHr = readData<LeaveRequest>(await decide(second.id, 'cancel').expect(200));
    expect(byHr.history.at(-1)).toMatchObject({ status: 'CANCELLED', cancelCause: 'HR' });
  });

  it('AC-7.08 a public holiday added inside a request returns to the balance', async () => {
    const binh = await addStaff('NV003', 'Phạm Văn Bình', 'binh@emmaworks.store', {
      gender: 'MALE',
      officialStartDate: '2024-05-01',
    });
    const request = await submitOk(binh.actor, { startDate: '2027-10-11', endDate: '2027-10-13' });
    await decide(request.id, 'approve').expect(200);
    expect((await getBalance(binh.actor)).usedDays).toBe('3');
    await addHoliday('2027-10-12');
    expect((await getBalance(binh.actor)).usedDays).toBe('2');
  });

  it('AC-7.09 the approver and the requester get emails in their own language', async () => {
    const an = await addStaff('NV001', 'Nguyễn Văn An', 'an@emmaworks.store', {
      gender: 'MALE',
      officialStartDate: '2027-07-15',
    });
    await world.prisma.userAccount.update({
      where: { id: an.actor.accountId },
      data: { language: 'EN' },
    });
    const request = await submitOk(an.actor, { startDate: '2027-09-13', endDate: '2027-09-13' });
    expect(world.mail.sent.map(({ to, subject }) => ({ to, subject }))).toEqual([
      { to: 'mai@emmaworks.store', subject: 'Yêu cầu nghỉ phép của Nguyễn Văn An' },
    ]);
    expect(world.mail.sent[0].text).toContain('Phép năm, 13/09/2027 (1 ngày)');

    await decide(request.id, 'approve').expect(200);
    expect(world.mail.sent[1]).toMatchObject({
      to: 'an@emmaworks.store',
      subject: 'Your leave request was approved',
    });
  });

  it('AC-7.10 HR sees approved leave of a day, with the half', async () => {
    const an = await addStaff('NV001', 'Nguyễn Văn An', 'an@emmaworks.store', {
      gender: 'MALE',
      officialStartDate: '2027-07-15',
    });
    const request = await submitOk(an.actor, {
      startDate: '2027-09-10',
      endDate: '2027-09-10',
      endHalf: 'MORNING',
    });
    await decide(request.id, 'approve').expect(200);

    const response = await world
      .http()
      .get('/leave-days')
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

  it('attaches one file to a type that accepts it, replaces it, until the last day', async () => {
    const an = await addStaff('NV001', 'Nguyễn Văn An', 'an@emmaworks.store', {
      gender: 'MALE',
      officialStartDate: '2027-07-15',
    });
    const sick = await submitOk(an.actor, {
      leaveTypeId: typeId('SICK'),
      startDate: '2027-08-02',
      endDate: '2027-08-03',
    });
    const attach = async (id: string, fileName: string, status: number) => {
      const form = await world
        .http()
        .post(`/me/leave-requests/${id}/attachment-uploads`)
        .set('Authorization', an.actor.token)
        .send({ fileName, contentType: 'application/pdf' })
        .expect(201);
      const { uploadKey } = readData<{ uploadKey: string }>(form);
      world.files.upload(uploadKey, { sizeBytes: 1024, contentType: 'application/pdf' });
      return world
        .http()
        .post(`/me/leave-requests/${id}/attach`)
        .set('Authorization', an.actor.token)
        .send({ uploadKey, fileName })
        .expect(status);
    };
    type WithAttachment = { attachment: { fileName: string } | null; canUploadAttachment: boolean };
    const first = readData<WithAttachment>(await attach(sick.id, 'giay-kham.pdf', 200));
    expect(first.attachment).toMatchObject({ fileName: 'giay-kham.pdf', sizeBytes: 1024 });
    expect(first.canUploadAttachment).toBe(true);

    // A second file replaces the first, in S3 and on the request.
    await decide(sick.id, 'approve').expect(200);
    const second = readData<WithAttachment>(await attach(sick.id, 'giay-ra-vien.pdf', 200));
    expect(second.attachment).toMatchObject({ fileName: 'giay-ra-vien.pdf' });
    const keys = [...world.files.files.keys()].filter((key) => key.includes(sick.id));
    expect(keys).toEqual([`leave-requests/${sick.id}/attachment`]);
    const audit = await world.prisma.auditLogEntry.findMany({
      where: { entityId: sick.id, action: 'UPDATE' },
      orderBy: { createdAt: 'asc' },
      select: { changes: true },
    });
    expect(audit.map(({ changes }) => changes)).toContainEqual([
      { field: 'attachmentFileName', old: 'giay-kham.pdf', new: 'giay-ra-vien.pdf' },
    ]);

    const link = await world
      .http()
      .get(`/leave-requests/${sick.id}/attachment/download-url`)
      .set('Authorization', hr.token)
      .expect(200);
    expect(readData<{ url: string }>(link).url).toContain(`leave-requests/${sick.id}/attachment`);
    expect(readData<{ url: string }>(link).url).toContain('giay-ra-vien.pdf');

    // After the last day of the request, no more uploads.
    world.setNow('2027-08-04T09:00:00+07:00');
    const late = await world
      .http()
      .post(`/me/leave-requests/${sick.id}/attachment-uploads`)
      .set('Authorization', an.actor.token)
      .send({ fileName: 'a.pdf', contentType: 'application/pdf' })
      .expect(422);
    expect(readError(late).code).toBe('LEAVE_REQUEST_ENDED');

    const annual = await submitOk(an.actor, { startDate: '2027-08-05', endDate: '2027-08-05' });
    const refused = await world
      .http()
      .post(`/me/leave-requests/${annual.id}/attachment-uploads`)
      .set('Authorization', an.actor.token)
      .send({ fileName: 'a.pdf', contentType: 'application/pdf' })
      .expect(422);
    expect(readError(refused).code).toBe('LEAVE_ATTACHMENTS_NOT_ALLOWED');
  });
});
