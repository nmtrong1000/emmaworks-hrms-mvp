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

const world = new TestWorld();
let hr: Actor;
let admin: Actor;
let an: Actor;
let anId: string;
let hrId: string;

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
  const shiftId = await world.addShift();
  for (const employeeId of [hrId, anId]) {
    await world.prisma.shiftAssignment.create({
      data: { employeeId, shiftId, effectiveFrom: new Date('2027-03-01T00:00:00.000Z') },
    });
  }
});

const OVERTIME_17_TO_19 = {
  workDate: '2027-03-10',
  startAt: '2027-03-10T10:00:00.000Z',
  endAt: '2027-03-10T12:00:00.000Z',
  reason: 'Hoàn thành công việc',
};

const OWN_DAY_CORRECTION = {
  checkInAt: '2027-03-10T01:00:00.000Z',
  checkOutAt: '2027-03-10T10:00:00.000Z',
  note: 'Quên chấm công',
};

function post(actor: Actor, path: string) {
  return world.http().post(path).set('Authorization', actor.token);
}

function correctDay(actor: Actor, employeeId: string, date = '2027-03-10') {
  return world
    .http()
    .patch(`/attendance/days/${employeeId}/${date}`)
    .set('Authorization', actor.token);
}

function submitCorrectionBody(actor: Actor, body: object) {
  return post(actor, '/me/correction-requests').send({ reason: 'Quên chấm công', ...body });
}

async function submitCorrection(actor: Actor, workDate = '2027-03-10'): Promise<CorrectionRequest> {
  const response = await submitCorrectionBody(actor, {
    workDate,
    proposedCheckInAt: `${workDate}T01:00:00.000Z`,
    proposedCheckOutAt: `${workDate}T10:00:00.000Z`,
  }).expect(201);
  return readData<CorrectionRequest>(response);
}

async function submitOvertime(actor: Actor, body: object): Promise<OvertimeRequest> {
  return readData<OvertimeRequest>(
    await post(actor, '/me/overtime-requests').send(body).expect(201),
  );
}

async function addAttendance(
  workDate: string,
  checkInAt: string,
  checkOutAt: string,
): Promise<void> {
  await world.prisma.attendanceRecord.create({
    data: {
      employeeId: anId,
      workDate: new Date(`${workDate}T00:00:00.000Z`),
      checkInAt: new Date(checkInAt),
      checkOutAt: new Date(checkOutAt),
      shiftStartMinute: 480,
      shiftEndMinute: 1020,
    },
  });
}

function addAnAt0810To1800(): Promise<void> {
  return addAttendance('2027-03-10', '2027-03-10T01:10:00.000Z', '2027-03-10T11:00:00.000Z');
}

async function addMai(): Promise<Actor> {
  return world.addActor('mai@emmaworks.store', 'HR');
}

async function deactivate(actor: Actor): Promise<void> {
  await world.prisma.userAccount.update({
    where: { id: actor.accountId },
    data: { status: 'DEACTIVATED' },
  });
}

async function findAuditChanges(where: object) {
  const audit = await world.prisma.auditLogEntry.findFirstOrThrow({ where });
  return audit.changes;
}

describe('AC-6.01 an employee submits a correction request and sees its status', () => {
  describe('given it is 20:00 on 2027-03-10 and An has no request', () => {
    it('when An asks to correct 2027-03-10, then the request is pending', async () => {
      const created = await submitCorrection(an);

      expect(created).toMatchObject({ status: 'PENDING', canDecide: false });
    });
  });

  describe('given An has a pending correction for 2027-03-10', () => {
    let created: CorrectionRequest;

    beforeEach(async () => {
      created = await submitCorrection(an);
    });

    it('when An asks again for the same day, then it is refused', async () => {
      const response = await submitCorrectionBody(an, {
        workDate: '2027-03-10',
        proposedCheckInAt: '2027-03-10T01:05:00.000Z',
        reason: 'Thêm một lần nữa',
      }).expect(422);

      expect(readError(response).code).toBe('ATTENDANCE_CORRECTION_PENDING_EXISTS');
    });

    it('when An lists his requests, then it is there as pending', async () => {
      const response = await world
        .http()
        .get('/me/correction-requests')
        .set('Authorization', an.token)
        .expect(200);

      expect(readData<CorrectionRequest[]>(response).map(({ status }) => status)).toEqual([
        'PENDING',
      ]);
    });

    it('when An cancels it, then it is cancelled', async () => {
      const response = await post(an, `/me/correction-requests/${created.id}/cancel`)
        .send({})
        .expect(200);

      expect(readData<CorrectionRequest>(response).status).toBe('CANCELLED');
    });
  });
});

describe('AC-6.02 HR approves or rejects a correction request', () => {
  describe('given An worked 08:10 to 18:00 and asks to correct it to 08:00 to 17:00', () => {
    let created: CorrectionRequest;

    beforeEach(async () => {
      await addAnAt0810To1800();
      created = await submitCorrection(an);
    });

    it('when HR approves it, then it is approved by HR', async () => {
      const response = await post(hr, `/attendance/correction-requests/${created.id}/approve`)
        .send({})
        .expect(200);

      expect(readData<CorrectionRequest>(response)).toMatchObject({
        status: 'APPROVED',
        selfApproved: false,
      });
    });

    it('when HR approves it, then the day uses the corrected check-in', async () => {
      await post(hr, `/attendance/correction-requests/${created.id}/approve`).send({}).expect(200);

      const record = await world.prisma.attendanceRecord.findUniqueOrThrow({
        where: {
          employeeId_workDate: { employeeId: anId, workDate: new Date('2027-03-10T00:00:00.000Z') },
        },
      });
      expect(record.checkInAt.toISOString()).toBe('2027-03-10T01:00:00.000Z');
    });

    it('when HR approves it, then the audit log keeps the original check-in and the reason', async () => {
      await post(hr, `/attendance/correction-requests/${created.id}/approve`).send({}).expect(200);

      const changes = JSON.stringify(await findAuditChanges({ entityType: 'ATTENDANCE_RECORD' }));
      expect(changes).toContain('2027-03-10T01:10:00.000Z');
      expect(changes).toContain('Quên chấm công');
    });

    it('when HR rejects it without a reason, then it is refused', async () => {
      await post(hr, `/attendance/correction-requests/${created.id}/reject`).send({}).expect(400);
    });

    it('when HR rejects it with a reason, then it is rejected with that reason', async () => {
      const response = await post(hr, `/attendance/correction-requests/${created.id}/reject`)
        .send({ reason: 'Không có xác nhận' })
        .expect(200);

      expect(readData<CorrectionRequest>(response)).toMatchObject({
        status: 'REJECTED',
        rejectionReason: 'Không có xác nhận',
      });
    });
  });

  describe('given Admin is logged in', () => {
    it('when Admin lists the correction requests, then it is forbidden', async () => {
      await world
        .http()
        .get('/attendance/correction-requests')
        .set('Authorization', admin.token)
        .expect(403);
    });
  });
});

describe('AC-6.03 HR corrects attendance directly with a note', () => {
  describe('given An worked 08:10 to 18:00 on 2027-03-10', () => {
    const correction = {
      checkInAt: '2027-03-10T01:00:00.000Z',
      checkOutAt: '2027-03-10T10:30:00.000Z',
      note: 'Máy chấm công lỗi',
    };

    beforeEach(async () => {
      await addAnAt0810To1800();
    });

    it('when HR changes the check-in to 08:00, then the day shows the new times', async () => {
      const response = await correctDay(hr, anId).send(correction).expect(200);

      expect(readData(response)).toMatchObject({
        date: '2027-03-10',
        checkInAt: '2027-03-10T01:00:00.000Z',
        checkOutAt: '2027-03-10T10:30:00.000Z',
        status: 'PRESENT',
      });
    });

    it('when HR changes the check-in to 08:00, then the audit log keeps the note', async () => {
      await correctDay(hr, anId).send(correction).expect(200);

      const changes = await findAuditChanges({ entityType: 'ATTENDANCE_RECORD' });
      expect(JSON.stringify(changes)).toContain('Máy chấm công lỗi');
    });
  });

  describe('given Mai is another active HR user', () => {
    beforeEach(async () => {
      await addMai();
    });

    it('when HR views the daily list, then they can correct An’s day but not their own', async () => {
      const response = await world
        .http()
        .get('/attendance/days?date=2027-03-10')
        .set('Authorization', hr.token)
        .expect(200);

      const rows = readData<{ employeeId: string; canCorrect: boolean }[]>(response);
      expect(rows.map((row) => [row.employeeId, row.canCorrect])).toEqual(
        expect.arrayContaining([
          [hrId, false],
          [anId, true],
        ]),
      );
    });

    it('when HR corrects their own day, then it is refused', async () => {
      const response = await correctDay(hr, hrId).send(OWN_DAY_CORRECTION).expect(422);

      expect(readError(response).code).toBe('ATTENDANCE_REQUEST_OWN');
    });
  });

  describe('given Mai, the other HR user, is deactivated', () => {
    beforeEach(async () => {
      await deactivate(await addMai());
    });

    it('when HR corrects their own day, then the audit log marks it self-approved', async () => {
      await correctDay(hr, hrId).send(OWN_DAY_CORRECTION).expect(200);

      const changes = await findAuditChanges({
        entityType: 'ATTENDANCE_RECORD',
        employeeId: hrId,
      });
      expect(changes).toContainEqual({ field: 'selfApproved', old: false, new: true });
    });
  });
});

describe('AC-6.04 an employee registers overtime and sees the decision', () => {
  describe('given it is 20:00 on 2027-03-10 and An has no request', () => {
    it('when An registers 17:00 to 19:00, then the request is pending', async () => {
      const created = await submitOvertime(an, OVERTIME_17_TO_19);

      expect(created.status).toBe('PENDING');
    });

    it('when An registers overtime for next week, then it is pending as a weekday', async () => {
      const created = await submitOvertime(an, {
        workDate: '2027-03-15',
        startAt: '2027-03-15T10:00:00.000Z',
        endAt: '2027-03-15T12:00:00.000Z',
        reason: 'Triển khai hệ thống',
      });

      expect(created).toMatchObject({ status: 'PENDING', group: 'WEEKDAY' });
    });
  });

  describe('given An registered 17:00 to 19:00', () => {
    beforeEach(async () => {
      await submitOvertime(an, OVERTIME_17_TO_19);
    });

    it('when he registers 18:00 to 19:00, then it is refused', async () => {
      const response = await post(an, '/me/overtime-requests')
        .send({ ...OVERTIME_17_TO_19, startAt: '2027-03-10T11:00:00.000Z' })
        .expect(422);

      expect(readError(response).code).toBe('ATTENDANCE_REQUEST_OVERLAP');
    });
  });
});

describe('AC-6.05 only approved overtime that overlaps attendance counts', () => {
  describe('given An checked out at 18:00 and registered 17:00 to 19:00', () => {
    let created: OvertimeRequest;

    beforeEach(async () => {
      await addAnAt0810To1800();
      created = await submitOvertime(an, OVERTIME_17_TO_19);
    });

    it('when HR approves it, then 1 weekday hour counts', async () => {
      const response = await post(hr, `/attendance/overtime-requests/${created.id}/approve`)
        .send({})
        .expect(200);

      expect(readData<OvertimeRequest>(response)).toMatchObject({
        status: 'APPROVED',
        countedMinutes: 60,
        group: 'WEEKDAY',
      });
    });
  });

  describe('given An worked 09:00 to 12:30:40 on Saturday 2027-03-06', () => {
    const saturday = {
      workDate: '2027-03-06',
      startAt: '2027-03-06T02:00:00.000Z',
      endAt: '2027-03-06T06:00:00.000Z',
      reason: 'Kiểm kê kho',
    };

    beforeEach(async () => {
      await addAttendance('2027-03-06', '2027-03-06T02:00:00.000Z', '2027-03-06T05:30:40.000Z');
    });

    it('when An registers 09:00 to 13:00, then nothing counts before approval and it is a rest day', async () => {
      const created = await submitOvertime(an, saturday);

      expect(created).toMatchObject({ countedMinutes: 0, group: 'REST_DAY' });
    });

    it('when HR approves 09:00 to 13:00, then 210 whole minutes count', async () => {
      const created = await submitOvertime(an, saturday);

      const response = await post(hr, `/attendance/overtime-requests/${created.id}/approve`)
        .send({})
        .expect(200);

      expect(readData<OvertimeRequest>(response).countedMinutes).toBe(210);
    });
  });
});

describe('AC-6.06 an HR request is decided by another active HR user', () => {
  describe('given Mai is another active HR user and HR asked for a correction', () => {
    let mai: Actor;
    let created: CorrectionRequest;

    beforeEach(async () => {
      created = await submitCorrection(hr);
      mai = await addMai();
    });

    it('when HR lists the correction requests, then they cannot decide on their own', async () => {
      const response = await world
        .http()
        .get('/attendance/correction-requests')
        .set('Authorization', hr.token)
        .expect(200);

      expect(readData<CorrectionRequest[]>(response)[0].canDecide).toBe(false);
    });

    it('when HR approves their own request, then it is refused', async () => {
      const response = await post(hr, `/attendance/correction-requests/${created.id}/approve`)
        .send({})
        .expect(422);

      expect(readError(response).code).toBe('ATTENDANCE_REQUEST_OWN');
    });

    it('when Mai rejects it, then it is rejected', async () => {
      const response = await post(mai, `/attendance/correction-requests/${created.id}/reject`)
        .send({ reason: 'Sai giờ' })
        .expect(200);

      expect(readData<CorrectionRequest>(response).status).toBe('REJECTED');
    });
  });

  describe('given Mai, the other HR user, is deactivated', () => {
    const overtime = {
      workDate: '2027-03-10',
      startAt: '2027-03-10T10:00:00.000Z',
      endAt: '2027-03-10T11:00:00.000Z',
      reason: 'Chốt bảng lương',
    };

    beforeEach(async () => {
      await deactivate(await addMai());
    });

    it('when HR registers overtime, then they can decide on it', async () => {
      const created = await submitOvertime(hr, overtime);

      expect(created.canDecide).toBe(true);
    });

    it('when HR approves their own overtime, then it is self-approved and the audit log says so', async () => {
      const created = await submitOvertime(hr, overtime);

      const response = await post(hr, `/attendance/overtime-requests/${created.id}/approve`)
        .send({})
        .expect(200);

      expect(readData<OvertimeRequest>(response)).toMatchObject({
        status: 'APPROVED',
        selfApproved: true,
      });
      const changes = await findAuditChanges({
        entityType: 'OVERTIME_REQUEST',
        entityId: created.id,
        action: 'UPDATE',
      });
      expect(changes).toContainEqual({ field: 'selfApproved', old: false, new: true });
    });
  });
});

describe('correction request times', () => {
  describe('given it is 20:00 on 2027-03-10 and An has no request', () => {
    it('when An proposes 23:59 on the day before the work date, then it is refused', async () => {
      const response = await submitCorrectionBody(an, {
        workDate: '2027-03-10',
        proposedCheckInAt: '2027-03-09T16:59:00.000Z',
      }).expect(422);

      expect(readError(response).code).toBe('ATTENDANCE_REQUEST_INVALID_DATE');
    });

    it('when An proposes 21:00 today at 20:00, then it is refused', async () => {
      const response = await submitCorrectionBody(an, {
        workDate: '2027-03-10',
        proposedCheckInAt: '2027-03-10T14:00:00.000Z',
      }).expect(422);

      expect(readError(response).code).toBe('ATTENDANCE_REQUEST_INVALID_TIME');
    });
  });

  describe('given An started on 2027-03-08', () => {
    beforeEach(async () => {
      await world.prisma.employee.update({
        where: { id: anId },
        data: { startDate: new Date('2027-03-08T00:00:00.000Z') },
      });
    });

    it('when he asks to correct 2027-03-05, then it is refused', async () => {
      const response = await submitCorrectionBody(an, {
        workDate: '2027-03-05',
        proposedCheckInAt: '2027-03-05T01:00:00.000Z',
      }).expect(422);

      expect(readError(response).code).toBe('ATTENDANCE_NOT_EMPLOYED');
    });
  });

  describe('given An has no shift', () => {
    let created: CorrectionRequest;

    beforeEach(async () => {
      await world.prisma.shiftAssignment.deleteMany({ where: { employeeId: anId } });
      created = await submitCorrection(an);
    });

    it('when HR approves his correction, then it is refused', async () => {
      const response = await post(hr, `/attendance/correction-requests/${created.id}/approve`)
        .send({})
        .expect(422);

      expect(readError(response).code).toBe('ATTENDANCE_REQUEST_NO_SHIFT');
    });
  });
});
