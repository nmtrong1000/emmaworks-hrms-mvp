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

function postShift(actor: Actor, body: object) {
  return world.http().post('/administration/shifts').set('Authorization', actor.token).send(body);
}

async function createShift(name: string, startTime: string, endTime: string): Promise<Shift> {
  return readData<Shift>(await postShift(admin, { name, startTime, endTime }).expect(201));
}

function addAn(): Promise<string> {
  return world.addEmployee({
    code: 'NV001',
    fullName: 'Nguyễn Văn An',
    workEmail: 'an@emmaworks.store',
  });
}

/** Gives a shift as HR did when the employee was created. */
async function giveShift(employeeId: string, shiftId: string): Promise<void> {
  await world.prisma.shiftAssignment.create({
    data: { employeeId, shiftId, effectiveFrom: new Date('2027-03-01T00:00:00.000Z') },
  });
}

function assignShift(actor: Actor, employeeId: string, shiftId: string, effectiveFrom: string) {
  return world
    .http()
    .post(`/employees/${employeeId}/shift-assignments`)
    .set('Authorization', actor.token)
    .send({ shiftId, effectiveFrom });
}

function deleteAssignment(employeeId: string, assignmentId: string) {
  return world
    .http()
    .delete(`/employees/${employeeId}/shift-assignments/${assignmentId}`)
    .set('Authorization', hr.token);
}

async function listAssignments(employeeId: string): Promise<Assignment[]> {
  const response = await world
    .http()
    .get(`/employees/${employeeId}/shift-assignments`)
    .set('Authorization', hr.token)
    .expect(200);
  return readData<Assignment[]>(response);
}

describe('AC-5.02 Admin manages shifts', () => {
  describe('given no shift exists', () => {
    it('when Admin creates a shift, then HR sees it with its times', async () => {
      const shift = await createShift('Ca hành chính', '08:00', '17:00');

      expect(shift).toMatchObject({ name: 'Ca hành chính', startTime: '08:00', endTime: '17:00' });
      const response = await world
        .http()
        .get('/administration/shifts')
        .set('Authorization', hr.token)
        .expect(200);
      expect(readData<Shift[]>(response).map(({ name }) => name)).toEqual(['Ca hành chính']);
    });

    it.each([
      [
        'ends before it starts',
        { startTime: '18:00', endTime: '08:00' },
        422,
        'ADMINISTRATION_SHIFT_ENDS_BEFORE_START',
      ],
      [
        'ends when it starts',
        { startTime: '08:00', endTime: '08:00' },
        422,
        'ADMINISTRATION_SHIFT_ENDS_BEFORE_START',
      ],
      [
        'has a time that is not HH:mm',
        { startTime: '8:00', endTime: '17:00' },
        400,
        'VALIDATION_FAILED',
      ],
    ])(
      'when Admin creates a shift that %s, then it is refused',
      async (_case, times, status, code) => {
        const response = await postShift(admin, { name: 'Ca lỗi', ...times }).expect(status);

        expect(readError(response).code).toBe(code);
      },
    );

    it.each([
      ['HR', 'HR' as const],
      ['an employee', 'EMPLOYEE' as const],
    ])('when %s creates a shift, then it is forbidden', async (_who, role) => {
      const actor = await world.addActor('an@emmaworks.store', role);

      await postShift(actor, {
        name: 'Ca hành chính',
        startTime: '08:00',
        endTime: '17:00',
      }).expect(403);
    });
  });

  describe('given “Ca hành chính” exists', () => {
    beforeEach(async () => {
      await createShift('Ca hành chính', '08:00', '17:00');
    });

    it('when Admin creates another shift with that name, then it is refused', async () => {
      await postShift(admin, {
        name: 'Ca hành chính',
        startTime: '09:00',
        endTime: '18:00',
      }).expect(409);
    });
  });

  describe('given An has “Ca hành chính” and nobody has “Ca chiều”', () => {
    let used: Shift;
    let unused: Shift;

    beforeEach(async () => {
      const anId = await addAn();
      used = await createShift('Ca hành chính', '08:00', '17:00');
      unused = await createShift('Ca chiều', '13:00', '22:00');
      await giveShift(anId, used.id);
    });

    it('when Admin changes the times of “Ca hành chính”, then it keeps its employee', async () => {
      const response = await world
        .http()
        .patch(`/administration/shifts/${used.id}`)
        .set('Authorization', admin.token)
        .send({ name: 'Ca hành chính', startTime: '08:30', endTime: '17:30' })
        .expect(200);

      expect(readData<Shift>(response)).toMatchObject({ startTime: '08:30', employeeCount: 1 });
    });

    it('when Admin deletes “Ca hành chính”, then it is refused', async () => {
      const response = await world
        .http()
        .delete(`/administration/shifts/${used.id}`)
        .set('Authorization', admin.token)
        .expect(422);

      expect(readError(response).code).toBe('ADMINISTRATION_SHIFT_IN_USE');
    });

    it('when Admin deletes “Ca chiều”, then it is deleted', async () => {
      await world
        .http()
        .delete(`/administration/shifts/${unused.id}`)
        .set('Authorization', admin.token)
        .expect(204);
    });
  });
});

describe('AC-5.03 HR assigns shifts by date', () => {
  describe('given An has had “Ca hành chính” since 2027-03-01 and today is 2027-03-10', () => {
    let anId: string;
    let office: Shift;
    let late: Shift;

    beforeEach(async () => {
      anId = await addAn();
      office = await createShift('Ca hành chính', '08:00', '17:00');
      late = await createShift('Ca muộn', '09:00', '18:00');
      await giveShift(anId, office.id);
    });

    it('when HR assigns “Ca muộn” from 2027-03-15, then earlier days keep the old shift', async () => {
      await assignShift(hr, anId, late.id, '2027-03-15').expect(201);

      const assignments = await listAssignments(anId);
      expect(assignments.map(({ effectiveFrom, shiftName }) => [effectiveFrom, shiftName])).toEqual(
        [
          ['2027-03-15', 'Ca muộn'],
          ['2027-03-01', 'Ca hành chính'],
        ],
      );
    });

    it('when HR assigns a shift from yesterday, then it is refused', async () => {
      const response = await assignShift(hr, anId, office.id, '2027-03-09').expect(422);

      expect(readError(response).code).toBe('EMPLOYEES_SHIFT_DATE_IN_PAST');
    });

    it('when HR deletes a shift that starts on 2027-04-01, then it is deleted', async () => {
      const future = readData<Assignment>(
        await assignShift(hr, anId, late.id, '2027-04-01').expect(201),
      );

      await deleteAssignment(anId, future.id).expect(204);
    });

    it('when HR deletes the shift that started on 2027-03-01, then it is refused', async () => {
      const [started] = await listAssignments(anId);

      const response = await deleteAssignment(anId, started.id).expect(422);

      expect(readError(response).code).toBe('EMPLOYEES_SHIFT_ASSIGNMENT_STARTED');
    });
  });
});

describe('AC-5.03 an HR user changes their own shift only as the only active HR user', () => {
  let chi: Actor;
  let chiId: string;
  let office: Shift;

  beforeEach(async () => {
    office = await createShift('Ca hành chính', '08:00', '17:00');
    chiId = await world.addEmployee({
      code: 'HR01',
      fullName: 'Trần Thị Chi',
      workEmail: 'chi@emmaworks.store',
    });
    chi = await world.addActor('chi@emmaworks.store', 'HR', chiId);
  });

  async function canChangeShift(): Promise<unknown> {
    const response = await world
      .http()
      .get(`/employees/${chiId}`)
      .set('Authorization', chi.token)
      .expect(200);
    return readData<{ canChangeShift: unknown }>(response).canChangeShift;
  }

  describe('given Chi is the only active HR user', () => {
    beforeEach(async () => {
      await world.prisma.userAccount.updateMany({
        where: { email: 'hr@emmaworks.store' },
        data: { status: 'DEACTIVATED' },
      });
    });

    it('when Chi opens her profile, then she can change her shift', async () => {
      const canChange = await canChangeShift();

      expect(canChange).toBe(true);
    });

    it('when Chi assigns herself a shift, then it is saved', async () => {
      await assignShift(chi, chiId, office.id, '2027-03-10').expect(201);
    });
  });

  describe('given another HR user is active', () => {
    it('when Chi opens her profile, then she cannot change her shift', async () => {
      const canChange = await canChangeShift();

      expect(canChange).toBe(false);
    });

    it('when Chi assigns herself a shift, then it is refused', async () => {
      const response = await assignShift(chi, chiId, office.id, '2027-03-11').expect(422);

      expect(readError(response).code).toBe('EMPLOYEES_OWN_PROFILE');
    });
  });
});

describe('AC-13.05 creating a shift gives it to nobody', () => {
  describe('given An has no shift', () => {
    let anId: string;

    beforeEach(async () => {
      anId = await addAn();
    });

    it('when Admin adds “Ca tối”, then An still has no shift', async () => {
      const created = await createShift('Ca tối', '14:00', '22:00');

      expect(created.employeeCount).toBe(0);
      expect(await listAssignments(anId)).toEqual([]);
    });
  });
});
