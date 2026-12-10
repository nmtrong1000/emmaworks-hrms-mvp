import { type Actor, TestWorld, readData, readError } from './support/world';

interface CorrectionRequest {
  id: string;
  status: string;
  canDecide: boolean;
  selfApproved: boolean;
  rejectionReason: string | null;
}

interface OvertimeRequest extends CorrectionRequest {
  countedMinutes: number;
  group: string;
}

describe('attendance correction and overtime requests', () => {
  const world = new TestWorld();
  let hr: Actor;
  let admin: Actor;
  let an: Actor;
  let anId: string;
  let hrId: string;
  let shiftId: string;

  beforeAll(() => world.start());
  afterAll(() => world.stop());

  beforeEach(async () => {
    await world.reset();
    world.setNow('2027-03-10T20:00:00+07:00');
    hrId = await world.addEmployee({
      code: 'HR01',
      fullName: 'Nhân sự',
      workEmail: 'hr@emmaworks.store',
    });
    hr = await world.addActor('hr@emmaworks.store', 'HR', hrId);
    admin = await world.addActor('admin@emmaworks.store', 'ADMIN');
    anId = await world.addEmployee({
      code: 'NV001',
      fullName: 'Nguyễn Văn An',
      workEmail: 'an@emmaworks.store',
    });
    an = await world.addActor('an@emmaworks.store', 'EMPLOYEE', anId);
    shiftId = await world.addShift();
    for (const employeeId of [hrId, anId]) {
      await world.prisma.shiftAssignment.create({
        data: { employeeId, shiftId, effectiveFrom: new Date('2027-03-01T00:00:00.000Z') },
      });
    }
  });

  function request(actor: Actor, path: string) {
    return world.http().post(path).set('Authorization', actor.token);
  }

  function correctDay(actor: Actor, employeeId: string, date = '2027-03-10') {
    return world
      .http()
      .put(`/employees/${employeeId}/attendance-days/${date}`)
      .set('Authorization', actor.token);
  }

  async function submitCorrection(
    actor: Actor,
    workDate = '2027-03-10',
  ): Promise<CorrectionRequest> {
    return readData<CorrectionRequest>(
      await request(actor, '/me/correction-requests')
        .send({
          workDate,
          proposedCheckInAt: `${workDate}T01:00:00.000Z`,
          proposedCheckOutAt: `${workDate}T10:00:00.000Z`,
          reason: 'Quên chấm công',
        })
        .expect(201),
    );
  }

  async function addAttendance(): Promise<void> {
    await world.prisma.attendanceRecord.create({
      data: {
        employeeId: anId,
        workDate: new Date('2027-03-10T00:00:00.000Z'),
        checkInAt: new Date('2027-03-10T01:10:00.000Z'),
        checkOutAt: new Date('2027-03-10T11:00:00.000Z'),
        shiftStartMinute: 480,
        shiftEndMinute: 1020,
      },
    });
  }

  it('AC-6.01 lets an employee submit, list and cancel a correction request', async () => {
    const created = await submitCorrection(an);
    expect(created).toMatchObject({ status: 'PENDING', canDecide: false });
    const duplicate = await request(an, '/me/correction-requests')
      .send({
        workDate: '2027-03-10',
        proposedCheckInAt: '2027-03-10T01:05:00.000Z',
        reason: 'Thêm một lần nữa',
      })
      .expect(422);
    expect(readError(duplicate).code).toBe('ATTENDANCE_CORRECTION_PENDING_EXISTS');

    const own = await world
      .http()
      .get('/me/correction-requests')
      .set('Authorization', an.token)
      .expect(200);
    expect(readData<CorrectionRequest[]>(own).map(({ status }) => status)).toEqual(['PENDING']);
    const cancelled = await request(an, `/me/correction-requests/${created.id}/cancel`)
      .send({})
      .expect(200);
    expect(readData<CorrectionRequest>(cancelled).status).toBe('CANCELLED');
  });

  it('AC-6.02 approves a correction and retains the original attendance values in the audit log', async () => {
    await addAttendance();
    const created = await submitCorrection(an);
    const approved = await request(hr, `/correction-requests/${created.id}/approve`)
      .send({})
      .expect(200);
    expect(readData<CorrectionRequest>(approved)).toMatchObject({
      status: 'APPROVED',
      selfApproved: false,
    });
    const record = await world.prisma.attendanceRecord.findUniqueOrThrow({
      where: {
        employeeId_workDate: { employeeId: anId, workDate: new Date('2027-03-10T00:00:00.000Z') },
      },
    });
    expect(record.checkInAt.toISOString()).toBe('2027-03-10T01:00:00.000Z');
    const audit = await world.prisma.auditLogEntry.findFirstOrThrow({
      where: { entityType: 'ATTENDANCE_RECORD' },
    });
    expect(JSON.stringify(audit.changes)).toContain('2027-03-10T01:10:00.000Z');
    expect(JSON.stringify(audit.changes)).toContain('Quên chấm công');
  });

  it('AC-6.02 requires a reason to reject and refuses decisions by non-HR roles', async () => {
    const created = await submitCorrection(an);
    await request(hr, `/correction-requests/${created.id}/reject`).send({}).expect(400);
    const rejected = await request(hr, `/correction-requests/${created.id}/reject`)
      .send({ reason: 'Không có xác nhận' })
      .expect(200);
    expect(readData<CorrectionRequest>(rejected)).toMatchObject({
      status: 'REJECTED',
      rejectionReason: 'Không có xác nhận',
    });
    await world.http().get('/correction-requests').set('Authorization', admin.token).expect(403);
  });

  it('AC-6.03 lets HR correct a record directly and audits the note', async () => {
    await addAttendance();
    const response = await correctDay(hr, anId)
      .send({
        checkInAt: '2027-03-10T01:00:00.000Z',
        checkOutAt: '2027-03-10T10:30:00.000Z',
        note: 'Máy chấm công lỗi',
      })
      .expect(200);
    expect(readData(response)).toMatchObject({
      date: '2027-03-10',
      checkInAt: '2027-03-10T01:00:00.000Z',
      checkOutAt: '2027-03-10T10:30:00.000Z',
      status: 'PRESENT',
    });
    const audit = await world.prisma.auditLogEntry.findFirstOrThrow({
      where: { entityType: 'ATTENDANCE_RECORD' },
    });
    expect(JSON.stringify(audit.changes)).toContain('Máy chấm công lỗi');
  });

  it('AC-6.04–AC-6.05 calculates approved overtime from actual attendance and refuses overlap', async () => {
    await addAttendance();
    const body = {
      workDate: '2027-03-10',
      startAt: '2027-03-10T10:00:00.000Z',
      endAt: '2027-03-10T12:00:00.000Z',
      reason: 'Hoàn thành công việc',
    };
    const created = readData<OvertimeRequest>(
      await request(an, '/me/overtime-requests').send(body).expect(201),
    );
    expect(created.status).toBe('PENDING');
    const overlap = await request(an, '/me/overtime-requests')
      .send({ ...body, startAt: '2027-03-10T11:00:00.000Z' })
      .expect(422);
    expect(readError(overlap).code).toBe('ATTENDANCE_REQUEST_OVERLAP');
    const approved = await request(hr, `/overtime-requests/${created.id}/approve`)
      .send({})
      .expect(200);
    expect(readData<OvertimeRequest>(approved)).toMatchObject({
      status: 'APPROVED',
      countedMinutes: 60,
      group: 'WEEKDAY',
    });
  });

  it('AC-6.05 counts whole minutes only once approved, grouped by the day, and accepts OT in advance', async () => {
    await world.prisma.attendanceRecord.create({
      data: {
        employeeId: anId,
        workDate: new Date('2027-03-06T00:00:00.000Z'),
        checkInAt: new Date('2027-03-06T02:00:00.000Z'),
        checkOutAt: new Date('2027-03-06T05:30:40.000Z'),
        shiftStartMinute: 480,
        shiftEndMinute: 1020,
      },
    });
    const saturday = readData<OvertimeRequest>(
      await request(an, '/me/overtime-requests')
        .send({
          workDate: '2027-03-06',
          startAt: '2027-03-06T02:00:00.000Z',
          endAt: '2027-03-06T06:00:00.000Z',
          reason: 'Kiểm kê kho',
        })
        .expect(201),
    );
    expect(saturday).toMatchObject({ countedMinutes: 0, group: 'REST_DAY' });
    const approved = await request(hr, `/overtime-requests/${saturday.id}/approve`)
      .send({})
      .expect(200);
    expect(readData<OvertimeRequest>(approved).countedMinutes).toBe(210);

    const nextWeek = await request(an, '/me/overtime-requests')
      .send({
        workDate: '2027-03-15',
        startAt: '2027-03-15T10:00:00.000Z',
        endAt: '2027-03-15T12:00:00.000Z',
        reason: 'Triển khai hệ thống',
      })
      .expect(201);
    expect(readData<OvertimeRequest>(nextWeek)).toMatchObject({
      status: 'PENDING',
      group: 'WEEKDAY',
    });
  });

  it('AC-6.06 another active HR user decides on an HR request; the only one self-approves', async () => {
    const hrRequest = await submitCorrection(hr);
    const mai = await world.addActor('mai@emmaworks.store', 'HR');
    const own = await world
      .http()
      .get('/correction-requests')
      .set('Authorization', hr.token)
      .expect(200);
    expect(readData<CorrectionRequest[]>(own)[0].canDecide).toBe(false);
    const refused = await request(hr, `/correction-requests/${hrRequest.id}/approve`)
      .send({})
      .expect(422);
    expect(readError(refused).code).toBe('ATTENDANCE_REQUEST_OWN');
    await request(mai, `/correction-requests/${hrRequest.id}/reject`)
      .send({ reason: 'Sai giờ' })
      .expect(200);

    await world.prisma.userAccount.update({
      where: { id: mai.accountId },
      data: { status: 'DEACTIVATED' },
    });
    const overtime = readData<OvertimeRequest>(
      await request(hr, '/me/overtime-requests')
        .send({
          workDate: '2027-03-10',
          startAt: '2027-03-10T10:00:00.000Z',
          endAt: '2027-03-10T11:00:00.000Z',
          reason: 'Chốt bảng lương',
        })
        .expect(201),
    );
    expect(overtime.canDecide).toBe(true);
    const approved = await request(hr, `/overtime-requests/${overtime.id}/approve`)
      .send({})
      .expect(200);
    expect(readData<OvertimeRequest>(approved)).toMatchObject({
      status: 'APPROVED',
      selfApproved: true,
    });
    const audit = await world.prisma.auditLogEntry.findFirstOrThrow({
      where: { entityType: 'OVERTIME_REQUEST', entityId: overtime.id, action: 'UPDATE' },
    });
    expect(audit.changes).toContainEqual({ field: 'selfApproved', old: false, new: true });
  });

  it('AC-6.03 HR corrects their own day only as the only active HR user, marked self-approved', async () => {
    const body = {
      checkInAt: '2027-03-10T01:00:00.000Z',
      checkOutAt: '2027-03-10T10:00:00.000Z',
      note: 'Quên chấm công',
    };
    const mai = await world.addActor('mai@emmaworks.store', 'HR');
    const list = await world
      .http()
      .get('/attendance-days?date=2027-03-10')
      .set('Authorization', hr.token)
      .expect(200);
    expect(
      readData<{ employeeId: string; canCorrect: boolean }[]>(list).map((row) => [
        row.employeeId,
        row.canCorrect,
      ]),
    ).toEqual(
      expect.arrayContaining([
        [hrId, false],
        [anId, true],
      ]),
    );
    const refused = await correctDay(hr, hrId).send(body).expect(422);
    expect(readError(refused).code).toBe('ATTENDANCE_REQUEST_OWN');

    await world.prisma.userAccount.update({
      where: { id: mai.accountId },
      data: { status: 'DEACTIVATED' },
    });
    await correctDay(hr, hrId).send(body).expect(200);
    const audit = await world.prisma.auditLogEntry.findFirstOrThrow({
      where: { entityType: 'ATTENDANCE_RECORD', employeeId: hrId },
    });
    expect(audit.changes).toContainEqual({ field: 'selfApproved', old: false, new: true });
  });

  it('refuses times off the work date, in the future, outside employment or with no shift', async () => {
    async function expectCode(body: object, code: string): Promise<void> {
      const response = await request(an, '/me/correction-requests')
        .send({ reason: 'Quên chấm công', ...body })
        .expect(422);
      expect(readError(response).code).toBe(code);
    }
    // 23:59 on 9 March in Vietnam.
    await expectCode(
      { workDate: '2027-03-10', proposedCheckInAt: '2027-03-09T16:59:00.000Z' },
      'ATTENDANCE_REQUEST_INVALID_DATE',
    );
    // 21:00 today, after the 20:00 now.
    await expectCode(
      { workDate: '2027-03-10', proposedCheckInAt: '2027-03-10T14:00:00.000Z' },
      'ATTENDANCE_REQUEST_INVALID_TIME',
    );
    await world.prisma.employee.update({
      where: { id: anId },
      data: { startDate: new Date('2027-03-08T00:00:00.000Z') },
    });
    await expectCode(
      { workDate: '2027-03-05', proposedCheckInAt: '2027-03-05T01:00:00.000Z' },
      'ATTENDANCE_NOT_EMPLOYED',
    );

    await world.prisma.shiftAssignment.deleteMany({ where: { employeeId: anId } });
    const created = await submitCorrection(an);
    const noShift = await request(hr, `/correction-requests/${created.id}/approve`)
      .send({})
      .expect(422);
    expect(readError(noShift).code).toBe('ATTENDANCE_REQUEST_NO_SHIFT');
  });
});
