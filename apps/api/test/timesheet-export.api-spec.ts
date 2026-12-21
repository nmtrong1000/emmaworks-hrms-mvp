import { type Actor, TestWorld, readData, readError } from './support/world';

interface ExportLink {
  fileName: string;
  url: string;
  expiresAt: string;
}

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const world = new TestWorld();
let hr: Actor;
let anId: string;

beforeAll(() => world.start());
afterAll(() => world.stop());

beforeEach(async () => {
  await world.reset();
  world.setNow('2027-04-01T09:00:00+07:00');
  const hrId = await world.addEmployee({
    code: 'HR01',
    fullName: 'Trần Thị Mai',
    workEmail: 'mai@emmaworks.store',
  });
  hr = await world.addActor('mai@emmaworks.store', 'HR', hrId);
  anId = await world.addEmployee({
    code: 'NV001',
    fullName: 'Nguyễn Văn An',
    workEmail: 'an@emmaworks.store',
  });
});

async function addAttendance(date: string, checkOut: string | null): Promise<void> {
  await world.prisma.attendanceRecord.create({
    data: {
      employeeId: anId,
      workDate: new Date(`${date}T00:00:00.000Z`),
      checkInAt: new Date(`${date}T07:55:00+07:00`),
      checkOutAt: checkOut === null ? null : new Date(`${date}T${checkOut}:00+07:00`),
      shiftStartMinute: 480,
      shiftEndMinute: 1020,
    },
  });
}

async function addPendingOvertime(date: string): Promise<void> {
  await world.prisma.overtimeRequest.create({
    data: {
      employeeId: anId,
      workDate: new Date(`${date}T00:00:00.000Z`),
      startAt: new Date(`${date}T17:00:00+07:00`),
      endAt: new Date(`${date}T19:00:00+07:00`),
      reason: 'Kịp tiến độ',
    },
  });
}

function exportMonth(month = '2027-03') {
  return world
    .http()
    .post(`/reports/timesheet-months/${month}/export`)
    .set('Authorization', hr.token);
}

describe('AC-10.06 HR exports a month to one Excel file', () => {
  describe('given An worked on 2027-03-10 and Mai had no attendance in March 2027', () => {
    let link: ExportLink;

    beforeEach(async () => {
      await addAttendance('2027-03-10', '17:20');
      link = readData<ExportLink>(await exportMonth().expect(200));
    });

    it('when HR exports it, then the link has the name of the month and lasts 5 minutes', () => {
      expect(link.fileName).toBe('bang-cong-2027-03.xlsx');
      expect(link.expiresAt).toBe('2027-04-01T02:05:00.000Z');
    });

    it('when HR exports it, then the file is an Excel file among the exports', async () => {
      const key = new URL(link.url).pathname.slice(1);

      expect(key).toMatch(/^exports\/[0-9a-f-]{36}$/);
      expect((await world.files.findFile(key))?.contentType).toBe(XLSX);
    });
  });
});

describe('AC-10.09 the export of the current month is provisional', () => {
  describe('given today is 2027-03-17', () => {
    beforeEach(() => {
      world.setNow('2027-03-17T09:00:00+07:00');
    });

    it('when HR exports March, then the file name says so', async () => {
      const link = readData<ExportLink>(await exportMonth().expect(200));

      expect(link.fileName).toBe('bang-cong-2027-03-tam-tinh.xlsx');
    });
  });
});

describe('AC-10.12 a month that is not settled cannot be exported', () => {
  describe('given March 2027', () => {
    it.each([
      ['an overtime request is pending', () => addPendingOvertime('2027-03-10')],
      ['An has no check-out on 2027-03-11', () => addAttendance('2027-03-11', null)],
    ])('when %s, then the export is refused and no file is kept', async (_case, add) => {
      await add();

      const response = await exportMonth().expect(422);

      expect(readError(response).code).toBe('ATTENDANCE_TIMESHEET_NOT_READY');
      expect(world.files.files.size).toBe(0);
    });

    it('when it is the first day of the month, then the export is refused', async () => {
      world.setNow('2027-03-01T09:00:00+07:00');

      const response = await exportMonth().expect(422);

      expect(readError(response).code).toBe('ATTENDANCE_TIMESHEET_NOT_READY');
    });
  });
});
