import { type Actor, TestWorld, readData, readError, readMeta } from './support/world';

interface Entry {
  id: string;
  name: string;
  type: string;
  startDate: string;
  endDate: string;
}

const TET = {
  name: 'Tết Nguyên đán',
  type: 'DAY_OFF',
  startDate: '2027-02-05',
  endDate: '2027-02-11',
};
const MAKE_UP = {
  name: 'Làm bù Tết',
  type: 'WORKING_DAY',
  startDate: '2027-01-30',
  endDate: '2027-01-30',
};

const world = new TestWorld();
let admin: Actor;

beforeAll(() => world.start());
afterAll(() => world.stop());

beforeEach(async () => {
  await world.reset();
  admin = await world.addActor('admin@emmaworks.store', 'ADMIN');
});

function postEntry(actor: Actor, body: object) {
  return world
    .http()
    .post('/administration/working-calendar-entries')
    .set('Authorization', actor.token)
    .send(body);
}

async function addEntry(body: object): Promise<Entry> {
  return readData<Entry>(await postEntry(admin, body).expect(201));
}

function listEntries(actor: Actor, from: string, to: string) {
  return world
    .http()
    .get(`/administration/working-calendar-entries?from=${from}&to=${to}`)
    .set('Authorization', actor.token);
}

describe('AC-5.01 Admin enters public holidays and make-up working days', () => {
  describe('given Tết, a make-up day and Quốc khánh are entered', () => {
    beforeEach(async () => {
      await addEntry(TET);
      await addEntry(MAKE_UP);
      await addEntry({
        ...TET,
        name: 'Quốc khánh',
        startDate: '2027-09-01',
        endDate: '2027-09-02',
      });
    });

    it('when Admin lists January to February, then only the first two are listed', async () => {
      const response = await listEntries(admin, '2027-01-01', '2027-02-28').expect(200);

      expect(readData<Entry[]>(response).map(({ name }) => name)).toEqual([
        'Làm bù Tết',
        'Tết Nguyên đán',
      ]);
      expect(readMeta(response).pagination?.total).toBe(2);
    });
  });

  describe('given Tết 2020 was entered from 2020-01-24', () => {
    let entry: Entry;

    beforeEach(async () => {
      entry = await addEntry({ ...TET, startDate: '2020-01-24', endDate: '2020-01-29' });
    });

    it('when Admin moves its start to 2020-01-23, then it is saved and the audit log has the change', async () => {
      const response = await world
        .http()
        .patch(`/administration/working-calendar-entries/${entry.id}`)
        .set('Authorization', admin.token)
        .send({ ...TET, startDate: '2020-01-23', endDate: '2020-01-29' })
        .expect(200);

      expect(readData<Entry>(response).startDate).toBe('2020-01-23');
      const audit = await world.prisma.auditLogEntry.findFirstOrThrow({
        where: { entityId: entry.id, action: 'UPDATE' },
      });
      expect(audit.changes).toEqual([{ field: 'startDate', old: '2020-01-24', new: '2020-01-23' }]);
    });

    it('when Admin deletes it, then the audit log has its creation and deletion', async () => {
      await world
        .http()
        .delete(`/administration/working-calendar-entries/${entry.id}`)
        .set('Authorization', admin.token)
        .expect(204);

      const audit = await world.prisma.auditLogEntry.findMany({
        where: { entityId: entry.id },
        orderBy: { createdAt: 'asc' },
      });
      expect(audit.map(({ action }) => action)).toEqual(['CREATE', 'DELETE']);
    });
  });

  describe('given Tết 2027 is entered', () => {
    beforeEach(async () => {
      await addEntry(TET);
    });

    it.each([
      [
        'overlaps Tết',
        { ...TET, name: 'Nghỉ thêm', startDate: '2027-02-11', endDate: '2027-02-12' },
        'ADMINISTRATION_CALENDAR_ENTRY_OVERLAP',
      ],
      [
        'ends before it starts',
        { ...TET, startDate: '2027-04-30', endDate: '2027-04-29' },
        'ADMINISTRATION_CALENDAR_ENTRY_ENDS_BEFORE_START',
      ],
      [
        'is a make-up working day on a Monday',
        { ...MAKE_UP, startDate: '2027-02-01', endDate: '2027-02-01' },
        'ADMINISTRATION_WORKING_DAY_NOT_WEEKEND',
      ],
      [
        'is a make-up working day of two days',
        { ...MAKE_UP, startDate: '2027-01-30', endDate: '2027-01-31' },
        'ADMINISTRATION_WORKING_DAY_NOT_WEEKEND',
      ],
    ])('when Admin adds an entry that %s, then it is refused', async (_case, body, code) => {
      const response = await postEntry(admin, body).expect(422);

      expect(readError(response).code).toBe(code);
    });

    it('when HR lists the year, then HR sees Tết', async () => {
      const hr = await world.addActor('hr@emmaworks.store', 'HR');

      const response = await listEntries(hr, '2027-01-01', '2027-12-31').expect(200);

      expect(readData<Entry[]>(response).map(({ name }) => name)).toEqual(['Tết Nguyên đán']);
    });
  });

  describe('given HR is logged in', () => {
    let hr: Actor;

    beforeEach(async () => {
      hr = await world.addActor('hr@emmaworks.store', 'HR');
    });

    it('when HR adds an entry, then it is forbidden', async () => {
      await postEntry(hr, TET).expect(403);
    });
  });
});
