import { type Actor, TestWorld, readData, readError, readMeta } from './support/world';

const DAY = '2027-03-10';

const world = new TestWorld();
let hr: Actor;
let admin: Actor;
let an: Actor;
let anId: string;
let dungId: string;
let binhId: string;
let accountingId: string;
let salesId: string;
let developerId: string;
let officeShiftId: string;

type Row = Readonly<Record<string, unknown>>;

beforeAll(() => world.start());
afterAll(() => world.stop());

beforeEach(async () => {
  await world.reset();
  world.setNow('2027-03-20T09:00:00+07:00');
  hr = await world.addActor('hr@emmaworks.store', 'HR');
  admin = await world.addActor('owner@emmaworks.store', 'ADMIN');
  accountingId = await world.addDepartment('Kế toán');
  salesId = await world.addDepartment('Kinh doanh');
  await world.addDepartment('Đào tạo');
  developerId = await world.addPosition('Lập trình viên');
  const clerkId = await world.addPosition('Nhân viên');
  anId = await world.addEmployee(
    { code: 'NV01', fullName: 'Nguyễn Văn An', workEmail: 'an@emmaworks.store' },
    { departmentId: accountingId, positionId: clerkId },
  );
  dungId = await world.addEmployee(
    { code: 'NV02', fullName: 'Đỗ Dũng', workEmail: 'dung@emmaworks.store' },
    { departmentId: salesId, positionId: developerId },
  );
  binhId = await world.addEmployee(
    { code: 'NV03', fullName: 'Lê Bình', workEmail: 'binh@emmaworks.store' },
    { departmentId: salesId, positionId: clerkId },
  );
  an = await world.addActor('an@emmaworks.store', 'EMPLOYEE', anId);
  officeShiftId = await world.addShift('Ca hành chính', '08:00', '17:00');
  const lateShiftId = await world.addShift('Ca chiều', '13:00', '21:00');
  const effectiveFrom = new Date('2027-03-01');
  await world.prisma.shiftAssignment.createMany({
    data: [
      { employeeId: anId, shiftId: officeShiftId, effectiveFrom },
      { employeeId: dungId, shiftId: lateShiftId, effectiveFrom },
      { employeeId: binhId, shiftId: officeShiftId, effectiveFrom },
    ],
  });
});

function get(path: string, actor: Actor = hr) {
  return world.http().get(encodeURI(path)).set('Authorization', actor.token);
}

async function list(path: string, field: string, actor: Actor = hr): Promise<unknown[]> {
  const rows = readData<Row[]>(await get(path, actor).expect(200));
  return rows.map((row) => row[field]);
}

async function addLeave(
  employeeId: string,
  code: string,
  day: string,
  reason: string,
  status: 'PENDING' | 'APPROVED' = 'PENDING',
): Promise<void> {
  const leaveType = await world.prisma.leaveType.findUniqueOrThrow({ where: { code } });
  await world.prisma.leaveRequest.create({
    data: {
      employeeId,
      leaveTypeId: leaveType.id,
      startDate: new Date(day),
      startHalf: 'MORNING',
      endDate: new Date(day),
      endHalf: 'AFTERNOON',
      reason,
      status,
    },
  });
}

async function addCorrection(employeeId: string, day: string, reason: string): Promise<void> {
  await world.prisma.correctionRequest.create({
    data: {
      employeeId,
      workDate: new Date(day),
      proposedCheckInAt: new Date(`${day}T01:00:00Z`),
      reason,
    },
  });
}

async function addOvertime(employeeId: string, day: string, reason: string): Promise<void> {
  await world.prisma.overtimeRequest.create({
    data: {
      employeeId,
      workDate: new Date(day),
      startAt: new Date(`${day}T11:00:00Z`),
      endAt: new Date(`${day}T13:00:00Z`),
      reason,
    },
  });
}

async function addAttendance(employeeId: string, checkIn: string): Promise<void> {
  await world.prisma.attendanceRecord.create({
    data: {
      employeeId,
      workDate: new Date(DAY),
      checkInAt: new Date(`${DAY}T${checkIn}:00+07:00`),
      checkOutAt: new Date(`${DAY}T21:30:00+07:00`),
      shiftStartMinute: 480,
      shiftEndMinute: 1020,
    },
  });
}

describe('AC-12.01 a list is searched in all its search fields at once', () => {
  describe('given An has the code NV01 and no other field contains it', () => {
    it('when HR searches “NV01”, then An is found by the code', async () => {
      expect(await list('/employees?q=NV01', 'code')).toEqual(['NV01']);
    });

    it.each(['/employees?sort=phone', '/administration/audit-log?q=a'])(
      'when Admin sends %s, which the list does not offer, then it is refused',
      async (path) => {
        const response = await get(path, admin).expect(400);

        expect(readError(response).code).toBe('VALIDATION_FAILED');
      },
    );

    it.each([
      '/employees?sort=departmentName',
      '/employees?sort=code',
      '/employees?sort=positionName',
      '/employees?sort=status',
      '/employees?departmentId=00000000-0000-4000-8000-000000000001',
      '/employees?positionId=00000000-0000-4000-8000-000000000001',
    ])('when Admin sends %s, a field Admin does not see, then it is forbidden', async (path) => {
      await get(path, admin).expect(403);
    });

    it('when Admin searches “NV01”, a code Admin does not see, then nothing is found', async () => {
      expect(await list('/employees?q=NV01', 'id', admin)).toEqual([]);
    });
  });

  describe('given An and Bình asked for leave, a correction and overtime', () => {
    beforeEach(async () => {
      await addLeave(anId, 'ANNUAL', '2027-03-24', 'Về quê cưới em gái');
      await addLeave(binhId, 'UNPAID', '2027-03-25', 'Đi khám bệnh');
      await addCorrection(anId, DAY, 'Quên chấm công');
      await addCorrection(binhId, DAY, 'Máy hỏng');
      await addOvertime(anId, DAY, 'Chốt sổ');
      await addOvertime(binhId, DAY, 'Giao hàng');
    });

    it.each([
      ['/leave/requests?q=cưới', ['Nguyễn Văn An']],
      ['/leave/requests?q=bình', ['Lê Bình']],
      ['/leave/requests?q=NV03', ['Lê Bình']],
      ['/attendance/correction-requests?q=hong', ['Lê Bình']],
      ['/attendance/correction-requests?q=NV01', ['Nguyễn Văn An']],
      ['/attendance/overtime-requests?q=chot', ['Nguyễn Văn An']],
      ['/attendance/overtime-requests?q=le', ['Lê Bình']],
    ])('when HR gets %s, then the requests of %j are listed', async (path, names) => {
      expect(await list(path, 'employeeName')).toEqual(names);
    });

    it.each([
      ['/me/leave-requests?q=cuoi', ['Về quê cưới em gái']],
      ['/me/leave-requests?q=benh', []],
      ['/me/correction-requests?q=quen', ['Quên chấm công']],
      ['/me/overtime-requests?q=giao', []],
    ])('when An gets %s, then only own requests match: %j', async (path, reasons) => {
      expect(await list(path, 'reason', an)).toEqual(reasons);
    });
  });
});

describe('AC-12.02 the whole list is sorted by a column', () => {
  describe('given An, Dũng and Bình, two rows a page', () => {
    it('when HR sorts by name descending, then page 1 starts with the last name', async () => {
      const response = await get('/employees?sort=-fullName&pageSize=2').expect(200);

      expect(readData<Row[]>(response).map(({ code }) => code)).toEqual(['NV01', 'NV03']);
      expect(readMeta(response).pagination).toEqual({ page: 1, pageSize: 2, total: 3 });
    });

    it.each([
      ['/employees', 'fullName', ['Đỗ Dũng', 'Lê Bình', 'Nguyễn Văn An']],
      ['/employees?sort=code', 'code', ['NV01', 'NV02', 'NV03']],
      ['/employees?sort=-workEmail', 'code', ['NV02', 'NV03', 'NV01']],
      ['/employees?sort=departmentName', 'code', ['NV01', 'NV02', 'NV03']],
      ['/employees?sort=-departmentName', 'code', ['NV02', 'NV03', 'NV01']],
      ['/employees?sort=positionName', 'code', ['NV02', 'NV03', 'NV01']],
      ['/employees?sort=accountStatus', 'code', ['NV01', 'NV02', 'NV03']],
      ['/administration/departments?sort=name', 'name', ['Đào tạo', 'Kế toán', 'Kinh doanh']],
      [
        '/administration/departments?sort=-employeeCount',
        'name',
        ['Kinh doanh', 'Kế toán', 'Đào tạo'],
      ],
      ['/administration/positions?sort=employeeCount', 'name', ['Lập trình viên', 'Nhân viên']],
      ['/administration/shifts?sort=startTime', 'name', ['Ca hành chính', 'Ca chiều']],
      ['/administration/shifts?sort=-employeeCount', 'name', ['Ca hành chính', 'Ca chiều']],
      ['/leave/types?sort=maxDaysPerRequest&pageSize=1', 'name', ['Con kết hôn']],
      ['/leave/types?sort=-maxDaysPerRequest&pageSize=3', 'maxDaysPerRequest', ['3', '3', '1']],
    ])('when HR gets %s, then each %s is %j', async (path, field, values) => {
      expect(await list(path, field)).toEqual(values);
    });

    it.each(['/employees?sort=phone', '/employees?sort=code&sort=fullName'])(
      'when HR gets %s, then it is refused',
      async (path) => {
        const response = await get(path).expect(400);

        expect(readError(response).details[0].field).toBe('sort');
      },
    );

    it.each([
      ['/administration/user-accounts?sort=-email', ['owner@…', 'hr@…', 'an@…']],
      ['/administration/user-accounts?sort=role', ['owner@…', 'hr@…', 'an@…']],
    ])('when Admin gets %s, then the accounts are %j', async (path, emails) => {
      expect(await list(path, 'email', admin)).toEqual(
        emails.map((email) => email.replace('…', 'emmaworks.store')),
      );
    });
  });

  describe('given An checked in at 08:30, Bình at 08:00 and Dũng did not', () => {
    beforeEach(async () => {
      await addAttendance(anId, '08:30');
      await addAttendance(binhId, '08:00');
    });

    it.each([
      ['sort=checkInAt', ['NV03', 'NV01', 'NV02']],
      ['sort=-checkInAt', ['NV01', 'NV03', 'NV02']],
      ['sort=-shiftStartTime', ['NV02', 'NV03', 'NV01']],
      ['sort=departmentName', ['NV01', 'NV02', 'NV03']],
      ['sort=-fullName&pageSize=1', ['NV01']],
    ])('when HR gets the day with %s, then the employees are %j', async (query, codes) => {
      expect(await list(`/attendance/days?date=${DAY}&${query}`, 'employeeCode')).toEqual(codes);
    });

    it.each([
      ['sort=-workedDays&pageSize=2', ['NV03', 'NV01']],
      ['sort=workedDays&pageSize=1', ['NV02']],
      ['sort=-fullName', ['NV01', 'NV03', 'NV02']],
      ['sort=lateArrivals', ['NV02', 'NV03', 'NV01']],
    ])('when HR gets the timesheets with %s, then they are %j', async (query, codes) => {
      expect(await list(`/attendance/timesheets?month=2027-03&${query}`, 'employeeCode')).toEqual(
        codes,
      );
    });
  });

  describe('given requests of An and Bình', () => {
    beforeEach(async () => {
      await addLeave(anId, 'ANNUAL', '2027-03-26', 'B');
      await addLeave(binhId, 'UNPAID', '2027-03-25', 'A', 'APPROVED');
      await addCorrection(anId, '2027-03-11', 'B');
      await addCorrection(binhId, '2027-03-12', 'A');
      await addOvertime(anId, '2027-03-11', 'B');
      await addOvertime(binhId, '2027-03-12', 'A');
      await world.prisma.profileChangeRequest.createMany({
        data: [
          { employeeId: anId, proposedValues: { phone: '0901' }, status: 'APPROVED' },
          { employeeId: binhId, proposedValues: { phone: '0902' } },
        ],
      });
    });

    it.each([
      ['/leave/requests', ['Nguyễn Văn An', 'Lê Bình']],
      ['/leave/requests?sort=startDate', ['Lê Bình', 'Nguyễn Văn An']],
      ['/leave/requests?sort=reason', ['Lê Bình', 'Nguyễn Văn An']],
      ['/leave/requests?sort=-status', ['Lê Bình', 'Nguyễn Văn An']],
      ['/leave/requests?sort=employeeName', ['Lê Bình', 'Nguyễn Văn An']],
      ['/attendance/correction-requests?sort=-workDate', ['Lê Bình', 'Nguyễn Văn An']],
      ['/attendance/correction-requests?sort=-reason', ['Nguyễn Văn An', 'Lê Bình']],
      ['/attendance/overtime-requests?sort=workDate', ['Nguyễn Văn An', 'Lê Bình']],
      ['/attendance/overtime-requests?sort=employeeName', ['Lê Bình', 'Nguyễn Văn An']],
      ['/employees/profile-change-requests?sort=-employeeName', ['Nguyễn Văn An', 'Lê Bình']],
      ['/employees/profile-change-requests', ['Lê Bình', 'Nguyễn Văn An']],
    ])('when HR gets %s, then the requests are of %j', async (path, names) => {
      expect(await list(path, 'employeeName')).toEqual(names);
    });
  });
});

describe('AC-12.10 search finds text typed with or without accents', () => {
  describe('given Nguyễn Văn An and Đỗ Dũng', () => {
    it.each([
      ['nguyen', ['NV01']],
      ['NGUYỄN', ['NV01']],
      ['do dung', ['NV02']],
      ['đỗ', ['NV02']],
      ['%', []],
    ])('when HR searches employees for “%s”, then %j is found', async (text, codes) => {
      const path = `/employees?q=${encodeURIComponent(text)}`;

      const response = await world.http().get(path).set('Authorization', hr.token).expect(200);

      expect(readData<Row[]>(response).map(({ code }) => code)).toEqual(codes);
    });

    it.each([
      ['/administration/departments?q=ke toan', 'name', ['Kế toán']],
      ['/administration/positions?q=lap trinh', 'name', ['Lập trình viên']],
      ['/administration/shifts?q=chieu', 'name', ['Ca chiều']],
      ['/leave/types?q=om', 'name', ['Nghỉ ốm']],
      ['/attendance/days?date=2027-03-10&q=dung', 'employeeCode', ['NV02']],
      ['/attendance/timesheets?month=2027-03&q=nguyen', 'employeeCode', ['NV01']],
    ])('when HR gets %s, then each %s is %j', async (path, field, values) => {
      expect(await list(path, field)).toEqual(values);
    });

    it.each([
      ['nguyen van', ['an@emmaworks.store']],
      ['Đỗ', ['dung@emmaworks.store']],
      ['dung@', ['dung@emmaworks.store']],
      ['owner', ['owner@emmaworks.store']],
      ['NV01', []],
    ])('when Admin searches the accounts for “%s”, then %j is found', async (text, emails) => {
      await world.addActor('dung@emmaworks.store', 'EMPLOYEE', dungId);

      expect(await list(`/administration/user-accounts?q=${text}`, 'email', admin)).toEqual(emails);
    });

    it('when HR searches the calendar for “tet”, then Tết is found', async () => {
      await world.prisma.workingCalendarEntry.createMany({
        data: [
          {
            name: 'Tết Nguyên đán',
            type: 'DAY_OFF',
            startDate: new Date('2027-02-05'),
            endDate: new Date('2027-02-11'),
          },
          {
            name: 'Giỗ Tổ',
            type: 'DAY_OFF',
            startDate: new Date('2027-04-16'),
            endDate: new Date('2027-04-16'),
          },
        ],
      });

      expect(await list('/administration/working-calendar-entries?q=tet', 'name')).toEqual([
        'Tết Nguyên đán',
      ]);
    });
  });
});

describe('AC-12.11 fixed values and dates are filtered, several values at once', () => {
  describe('given An in accounting with an account, Dũng and Bình in sales without', () => {
    it.each([
      ['both departments', () => `departmentId=${accountingId}&departmentId=${salesId}`, 3],
      ['sales only', () => `departmentId=${salesId}`, 2],
      ['developers in sales', () => `departmentId=${salesId}&positionId=${developerId}`, 1],
      ['active and resigned', () => 'status=ACTIVE&status=RESIGNED', 3],
      ['resigned', () => 'status=RESIGNED', 0],
      ['no account', () => 'accountStatus=NONE', 2],
      ['an active account', () => 'accountStatus=ACTIVE', 1],
      ['any of both', () => 'accountStatus=ACTIVE&accountStatus=NONE', 3],
    ])('when HR filters %s, then the number of employees is right', async (_name, build, total) => {
      const response = await get(`/employees?${build()}`).expect(200);

      expect(readMeta(response).pagination?.total).toBe(total);
    });

    it('when HR filters by a status that does not exist, then it is refused', async () => {
      await get('/employees?status=ACTIVE&status=GONE').expect(400);
    });

    it('when Admin filters the accounts by two roles, then both are listed', async () => {
      expect(await list('/administration/user-accounts?role=HR&role=ADMIN', 'role', admin)).toEqual(
        ['HR', 'ADMIN'],
      );
    });

    it('when HR filters the day by shift, then only its employees are listed', async () => {
      const path = `/attendance/days?date=${DAY}&shiftId=${officeShiftId}`;

      expect(await list(path, 'employeeCode')).toEqual(['NV03', 'NV01']);
    });

    it('when HR filters the day by two statuses, then both are listed', async () => {
      await addAttendance(anId, '08:30');

      const path = `/attendance/days?date=${DAY}&status=ABSENT&status=PRESENT`;

      expect(await list(path, 'employeeCode')).toEqual(['NV02', 'NV03', 'NV01']);
    });
  });

  describe('given annual leave on 2027-12-15 and unpaid leave on 2027-11-30', () => {
    beforeEach(async () => {
      await addLeave(anId, 'ANNUAL', '2027-12-15', 'A');
      await addLeave(binhId, 'UNPAID', '2027-11-30', 'B', 'APPROVED');
    });

    it('when HR filters annual leave in December 2027, then one request is listed', async () => {
      const annual = await world.prisma.leaveType.findUniqueOrThrow({ where: { code: 'ANNUAL' } });
      const path = `/leave/requests?leaveTypeId=${annual.id}&from=2027-12-01&to=2027-12-31`;

      expect(await list(path, 'employeeName')).toEqual(['Nguyễn Văn An']);
    });

    it('when HR filters two statuses, then both requests are listed', async () => {
      const path = '/leave/requests?status=PENDING&status=APPROVED';

      expect(await list(path, 'status')).toEqual(['PENDING', 'APPROVED']);
    });
  });

  describe('given Admin added one department and renamed another', () => {
    beforeEach(async () => {
      const send = (method: 'post' | 'patch', path: string, name: string) =>
        world.http()[method](path).set('Authorization', admin.token).send({ name });
      await send('post', '/administration/departments', 'Kho');
      world.setNow('2027-03-20T09:05:00+07:00');
      await send('patch', `/administration/departments/${salesId}`, 'Bán hàng');
    });

    it.each([
      ['action=CREATE', ['CREATE']],
      ['action=CREATE&action=UPDATE', ['UPDATE', 'CREATE']],
      ['action=CREATE&action=UPDATE&sort=createdAt', ['CREATE', 'UPDATE']],
      ['entityType=POSITION', []],
      ['from=2027-03-20&to=2027-03-20&sort=action', ['CREATE', 'UPDATE']],
      ['to=2027-03-19', []],
    ])('when Admin filters the audit log by %s, then it shows %j', async (query, actions) => {
      expect(await list(`/administration/audit-log?${query}`, 'action', admin)).toEqual(actions);
    });
  });
});
