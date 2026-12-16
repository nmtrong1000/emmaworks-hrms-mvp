import { type Actor, TestWorld, readData, readError } from './support/world';

interface Shift {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  employeeCount: number;
}

interface Assignment {
  id: string;
  effectiveFrom: string;
  shiftId: string;
  shiftName: string;
}

// Needs the local PostgreSQL: docker compose up -d. Settings come from the environment (.env.example).
describe('shifts', () => {
  const world = new TestWorld();
  let admin: Actor;
  let hr: Actor;

  beforeAll(() => world.start());
  afterAll(() => world.stop());

  beforeEach(async () => {
    await world.reset();
    world.setNow('2027-03-10T09:00:00+07:00');
    admin = await world.addActor('owner@gmail.com', 'ADMIN');
    hr = await world.addActor('hr@emmaworks.store', 'HR');
  });

  async function createShift(name: string, startTime: string, endTime: string): Promise<Shift> {
    const response = await world
      .http()
      .post('/shifts')
      .set('Authorization', admin.token)
      .send({ name, startTime, endTime })
      .expect(201);
    return readData<Shift>(response);
  }

  async function listAssignments(employeeId: string): Promise<Assignment[]> {
    const response = await world
      .http()
      .get(`/employees/${employeeId}/shift-assignments`)
      .set('Authorization', hr.token)
      .expect(200);
    return readData<Assignment[]>(response);
  }

  it('AC-5.02 Admin creates a shift with a name, start time and end time', async () => {
    const shift = await createShift('Ca hành chính', '08:00', '17:00');

    expect(shift).toMatchObject({ name: 'Ca hành chính', startTime: '08:00', endTime: '17:00' });
    const response = await world.http().get('/shifts').set('Authorization', hr.token).expect(200);
    expect(readData<Shift[]>(response).map(({ name }) => name)).toEqual(['Ca hành chính']);
  });

  it.each([
    [
      'ends before it starts',
      { startTime: '18:00', endTime: '08:00' },
      422,
      'EMPLOYEES_SHIFT_ENDS_BEFORE_START',
    ],
    [
      'ends when it starts',
      { startTime: '08:00', endTime: '08:00' },
      422,
      'EMPLOYEES_SHIFT_ENDS_BEFORE_START',
    ],
    [
      'has a time that is not HH:mm',
      { startTime: '8:00', endTime: '17:00' },
      400,
      'VALIDATION_FAILED',
    ],
  ])('AC-5.02 refuses a shift that %s', async (_case, times, status, code) => {
    const response = await world
      .http()
      .post('/shifts')
      .set('Authorization', admin.token)
      .send({ name: 'Ca lỗi', ...times })
      .expect(status);

    expect(readError(response).code).toBe(code);
  });

  it('AC-5.02 refuses a second shift with the same name', async () => {
    await createShift('Ca hành chính', '08:00', '17:00');

    await world
      .http()
      .post('/shifts')
      .set('Authorization', admin.token)
      .send({ name: 'Ca hành chính', startTime: '09:00', endTime: '18:00' })
      .expect(409);
  });

  it('AC-5.03 gives the first shift to employees who have none, from their start date', async () => {
    const anId = await world.addEmployee({
      code: 'NV001',
      fullName: 'Nguyễn Văn An',
      workEmail: 'an@emmaworks.store',
    });

    const first = await createShift('Ca hành chính', '08:00', '17:00');
    await createShift('Ca chiều', '13:00', '22:00');

    expect(first.employeeCount).toBe(1);
    expect(await listAssignments(anId)).toEqual([
      expect.objectContaining({ effectiveFrom: '2027-03-01', shiftName: 'Ca hành chính' }),
    ]);
  });

  it('AC-5.03 HR assigns a shift from today or later; earlier days keep the old shift', async () => {
    await createShift('Ca hành chính', '08:00', '17:00');
    const late = await createShift('Ca muộn', '09:00', '18:00');
    const anId = await world.addEmployee({
      code: 'NV001',
      fullName: 'Nguyễn Văn An',
      workEmail: 'an@emmaworks.store',
    });
    await world.prisma.shiftAssignment.create({
      data: {
        employeeId: anId,
        shiftId: (await world.prisma.shift.findFirstOrThrow({ where: { name: 'Ca hành chính' } }))
          .id,
        effectiveFrom: new Date('2027-03-01T00:00:00.000Z'),
      },
    });

    await world
      .http()
      .post(`/employees/${anId}/shift-assignments`)
      .set('Authorization', hr.token)
      .send({ shiftId: late.id, effectiveFrom: '2027-03-15' })
      .expect(201);

    expect(
      (await listAssignments(anId)).map(({ effectiveFrom, shiftName }) => [
        effectiveFrom,
        shiftName,
      ]),
    ).toEqual([
      ['2027-03-15', 'Ca muộn'],
      ['2027-03-01', 'Ca hành chính'],
    ]);
  });

  it('AC-5.03 the only active HR user changes their own shift; with another HR user they cannot', async () => {
    const office = await createShift('Ca hành chính', '08:00', '17:00');
    const ownId = await world.addEmployee({
      code: 'HR01',
      fullName: 'Trần Thị Chi',
      workEmail: 'chi@emmaworks.store',
    });
    const chi = await world.addActor('chi@emmaworks.store', 'HR', ownId);
    // The HR user of beforeEach has no profile; deactivate it so Chi is the only active HR user.
    await world.prisma.userAccount.updateMany({
      where: { email: 'hr@emmaworks.store' },
      data: { status: 'DEACTIVATED' },
    });

    async function canChangeShift(): Promise<unknown> {
      const response = await world
        .http()
        .get(`/employees/${ownId}`)
        .set('Authorization', chi.token)
        .expect(200);
      return readData<{ canChangeShift: unknown }>(response).canChangeShift;
    }
    const assign = (effectiveFrom: string) =>
      world
        .http()
        .post(`/employees/${ownId}/shift-assignments`)
        .set('Authorization', chi.token)
        .send({ shiftId: office.id, effectiveFrom });

    expect(await canChangeShift()).toBe(true);
    await assign('2027-03-10').expect(201);

    await world.prisma.userAccount.updateMany({
      where: { email: 'hr@emmaworks.store' },
      data: { status: 'ACTIVE' },
    });
    expect(await canChangeShift()).toBe(false);
    expect(readError(await assign('2027-03-11').expect(422)).code).toBe('EMPLOYEES_OWN_PROFILE');
  });

  it('AC-5.03 refuses a new shift from a past date', async () => {
    const shift = await createShift('Ca hành chính', '08:00', '17:00');
    const anId = await world.addEmployee({
      code: 'NV001',
      fullName: 'Nguyễn Văn An',
      workEmail: 'an@emmaworks.store',
    });

    const response = await world
      .http()
      .post(`/employees/${anId}/shift-assignments`)
      .set('Authorization', hr.token)
      .send({ shiftId: shift.id, effectiveFrom: '2027-03-09' })
      .expect(422);

    expect(readError(response).code).toBe('EMPLOYEES_SHIFT_DATE_IN_PAST');
  });

  it('AC-5.03 deletes a shift that has not started, but not one that has', async () => {
    const anId = await world.addEmployee({
      code: 'NV001',
      fullName: 'Nguyễn Văn An',
      workEmail: 'an@emmaworks.store',
    });
    // An gets it from the start date, 2027-03-01: it has started.
    const shift = await createShift('Ca hành chính', '08:00', '17:00');
    const future = readData<Assignment>(
      await world
        .http()
        .post(`/employees/${anId}/shift-assignments`)
        .set('Authorization', hr.token)
        .send({ shiftId: shift.id, effectiveFrom: '2027-04-01' })
        .expect(201),
    );
    const [started] = (await listAssignments(anId)).filter(({ id }) => id !== future.id);

    await world
      .http()
      .delete(`/employees/${anId}/shift-assignments/${future.id}`)
      .set('Authorization', hr.token)
      .expect(204);
    const refused = await world
      .http()
      .delete(`/employees/${anId}/shift-assignments/${started.id}`)
      .set('Authorization', hr.token)
      .expect(422);

    expect(readError(refused).code).toBe('EMPLOYEES_SHIFT_ASSIGNMENT_STARTED');
  });

  it('AC-5.02 Admin changes a shift, and deletes it only when no employee has or had it', async () => {
    await world.addEmployee({
      code: 'NV001',
      fullName: 'Nguyễn Văn An',
      workEmail: 'an@emmaworks.store',
    });
    const used = await createShift('Ca hành chính', '08:00', '17:00');
    const unused = await createShift('Ca chiều', '13:00', '22:00');

    const changed = await world
      .http()
      .patch(`/shifts/${used.id}`)
      .set('Authorization', admin.token)
      .send({ name: 'Ca hành chính', startTime: '08:30', endTime: '17:30' })
      .expect(200);
    const refused = await world
      .http()
      .delete(`/shifts/${used.id}`)
      .set('Authorization', admin.token)
      .expect(422);

    expect(readData<Shift>(changed)).toMatchObject({ startTime: '08:30', employeeCount: 1 });
    expect(readError(refused).code).toBe('EMPLOYEES_SHIFT_IN_USE');
    await world.http().delete(`/shifts/${unused.id}`).set('Authorization', admin.token).expect(204);
  });

  it('lets only Admin manage shifts', async () => {
    const employee = await world.addActor('an@emmaworks.store', 'EMPLOYEE');

    for (const token of [hr.token, employee.token]) {
      await world
        .http()
        .post('/shifts')
        .set('Authorization', token)
        .send({ name: 'Ca hành chính', startTime: '08:00', endTime: '17:00' })
        .expect(403);
    }
  });
});
