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

// Needs the local PostgreSQL: docker compose up -d. Settings come from the environment (.env.example).
describe('working calendar', () => {
  const world = new TestWorld();
  let admin: Actor;

  beforeAll(() => world.start());
  afterAll(() => world.stop());

  beforeEach(async () => {
    await world.reset();
    admin = await world.addActor('admin@emmaworks.store', 'ADMIN');
  });

  async function addEntry(body: object): Promise<Entry> {
    const response = await world
      .http()
      .post('/working-calendar-entries')
      .set('Authorization', admin.token)
      .send(body)
      .expect(201);
    return readData<Entry>(response);
  }

  it('AC-5.01 Admin enters public holidays and make-up working days and lists them by date range', async () => {
    await addEntry(TET);
    await addEntry(MAKE_UP);
    await addEntry({ ...TET, name: 'Quốc khánh', startDate: '2027-09-01', endDate: '2027-09-02' });

    const response = await world
      .http()
      .get('/working-calendar-entries?from=2027-01-01&to=2027-02-28')
      .set('Authorization', admin.token)
      .expect(200);

    expect(readData<Entry[]>(response).map(({ name }) => name)).toEqual([
      'Làm bù Tết',
      'Tết Nguyên đán',
    ]);
    expect(readMeta(response).pagination?.total).toBe(2);
  });

  it('AC-5.01 Admin changes and deletes an entry, also in the past, and each change is in the audit log', async () => {
    const entry = await addEntry({ ...TET, startDate: '2020-01-24', endDate: '2020-01-29' });

    const changed = await world
      .http()
      .patch(`/working-calendar-entries/${entry.id}`)
      .set('Authorization', admin.token)
      .send({ ...TET, startDate: '2020-01-23', endDate: '2020-01-29' })
      .expect(200);
    expect(readData<Entry>(changed).startDate).toBe('2020-01-23');

    await world
      .http()
      .delete(`/working-calendar-entries/${entry.id}`)
      .set('Authorization', admin.token)
      .expect(204);

    const entries = await world.prisma.auditLogEntry.findMany({
      where: { entityId: entry.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(entries.map(({ action }) => action)).toEqual(['CREATE', 'UPDATE', 'DELETE']);
    expect(entries[1].changes).toEqual([
      { field: 'startDate', old: '2020-01-24', new: '2020-01-23' },
    ]);
  });

  it.each([
    [
      'overlaps another entry',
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
  ])('AC-5.01 refuses an entry that %s', async (_case, body, code) => {
    await addEntry(TET);

    const response = await world
      .http()
      .post('/working-calendar-entries')
      .set('Authorization', admin.token)
      .send(body)
      .expect(422);

    expect(readError(response).code).toBe(code);
  });

  it('lets only Admin manage the working calendar; HR reads it', async () => {
    const hr = await world.addActor('hr@emmaworks.store', 'HR');
    await addEntry(TET);

    const list = await world
      .http()
      .get('/working-calendar-entries?from=2027-01-01&to=2027-12-31')
      .set('Authorization', hr.token)
      .expect(200);
    expect(readData<Entry[]>(list).map(({ name }) => name)).toEqual(['Tết Nguyên đán']);
    await world
      .http()
      .post('/working-calendar-entries')
      .set('Authorization', hr.token)
      .send(TET)
      .expect(403);
  });
});
