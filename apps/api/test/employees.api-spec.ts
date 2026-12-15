import { type Actor, TestWorld, readData, readError } from './support/world';

const NEW_EMPLOYEE = {
  code: 'NV001',
  fullName: 'Nguyễn Văn An',
  workEmail: 'An@Emmaworks.store',
  dateOfBirth: '1995-04-12',
  gender: 'MALE',
  phone: '0901234567',
  address: '12 Lê Lợi, Quận 1, TP.HCM',
  startDate: '2027-03-01',
  contractType: 'PROBATION',
};

// Needs the local PostgreSQL: docker compose up -d. Settings come from the environment (.env.example).
describe('employee profiles', () => {
  const world = new TestWorld();
  let hr: Actor;
  let departmentId: string;
  let positionId: string;
  let shiftId: string;

  beforeAll(() => world.start());
  afterAll(() => world.stop());

  beforeEach(async () => {
    await world.reset();
    hr = await world.addActor('hr@emmaworks.store', 'HR');
    departmentId = await world.addDepartment('Kỹ thuật');
    positionId = await world.addPosition('Lập trình viên');
    shiftId = await world.addShift();
  });

  async function createEmployee(): Promise<string> {
    const response = await world
      .http()
      .post('/employees')
      .set('Authorization', hr.token)
      .send({ ...NEW_EMPLOYEE, departmentId, positionId, shiftId })
      .expect(201);
    return readData<{ id: string }>(response).id;
  }

  it('AC-3.02 HR creates a profile and edits it later', async () => {
    const id = await createEmployee();

    const updated = await world
      .http()
      .patch(`/employees/${id}`)
      .set('Authorization', hr.token)
      .send({ contractType: 'DEFINITE_TERM', officialStartDate: '2027-05-01', phone: null })
      .expect(200);

    expect(readData(updated)).toEqual({
      id,
      code: 'NV001',
      fullName: 'Nguyễn Văn An',
      workEmail: 'an@emmaworks.store',
      dateOfBirth: '1995-04-12',
      gender: 'MALE',
      phone: null,
      address: '12 Lê Lợi, Quận 1, TP.HCM',
      departmentId,
      departmentName: 'Kỹ thuật',
      positionId,
      positionName: 'Lập trình viên',
      startDate: '2027-03-01',
      officialStartDate: '2027-05-01',
      contractType: 'DEFINITE_TERM',
      status: 'ACTIVE',
      lastWorkingDay: null,
      nationalIdNumber: null,
      nationalIdIssueDate: null,
      nationalIdIssuePlace: null,
      bankName: null,
      bankAccountNumber: null,
      bankAccountHolder: null,
      account: null,
      isOwnProfile: false,
      canChangeShift: true,
    });
  });

  it('AC-3.02 refuses a second profile with the same employee code', async () => {
    await createEmployee();

    const response = await world
      .http()
      .post('/employees')
      .set('Authorization', hr.token)
      .send({
        ...NEW_EMPLOYEE,
        workEmail: 'binh@emmaworks.store',
        departmentId,
        positionId,
        shiftId,
      })
      .expect(409);
    expect(readError(response).code).toBe('CONFLICT');
  });

  it('AC-3.02 refuses a profile without the required fields', async () => {
    const response = await world
      .http()
      .post('/employees')
      .set('Authorization', hr.token)
      .send({ fullName: 'Nguyễn Văn An' })
      .expect(400);
    expect(readError(response).details.map(({ field }) => field)).toEqual(
      expect.arrayContaining([
        'code',
        'workEmail',
        'departmentId',
        'positionId',
        'startDate',
        'contractType',
      ]),
    );
  });

  it('AC-3.02 HR cannot edit their own profile', async () => {
    const ownId = await world.addEmployee({
      code: 'NV900',
      fullName: 'Trần Thị Chi',
      workEmail: 'chi@emmaworks.store',
    });
    const chi = await world.addActor('chi@emmaworks.store', 'HR', ownId);

    const own = await world
      .http()
      .get(`/employees/${ownId}`)
      .set('Authorization', chi.token)
      .expect(200);
    expect(readData<{ isOwnProfile: unknown }>(own).isOwnProfile).toBe(true);

    const response = await world
      .http()
      .patch(`/employees/${ownId}`)
      .set('Authorization', chi.token)
      .send({ phone: '0909999999' })
      .expect(422);
    expect(readError(response).code).toBe('EMPLOYEES_OWN_PROFILE');
  });

  it('AC-3.02 Admin sees only names, work emails and accounts', async () => {
    await createEmployee();
    const admin = await world.addActor('owner@gmail.com', 'ADMIN');

    const response = await world
      .http()
      .get('/employees')
      .set('Authorization', admin.token)
      .expect(200);

    expect(readData(response)).toEqual([
      {
        id: expect.any(String),
        fullName: 'Nguyễn Văn An',
        workEmail: 'an@emmaworks.store',
        account: null,
        code: null,
        departmentName: null,
        positionName: null,
        status: null,
      },
    ]);
    await world
      .http()
      .get(`/employees/${readData<{ id: string }[]>(response)[0].id}`)
      .set('Authorization', admin.token)
      .expect(403);
  });

  it('AC-3.02 HR deletes a profile without an account, but not one with an account', async () => {
    const id = await createEmployee();
    const linked = await world.addEmployee({
      code: 'NV002',
      fullName: 'Lê Bình',
      workEmail: 'binh@emmaworks.store',
    });
    await world.addActor('binh@emmaworks.store', 'EMPLOYEE', linked);

    await world.http().delete(`/employees/${id}`).set('Authorization', hr.token).expect(204);
    // No documents, so no call to S3: the delete works without access to S3.
    expect(world.files.deletedFolders).toEqual([]);
    const refused = await world
      .http()
      .delete(`/employees/${linked}`)
      .set('Authorization', hr.token)
      .expect(422);
    expect(readError(refused).code).toBe('EMPLOYEES_HAS_ACCOUNT');
  });

  it('AC-3.07 HR sets an employee to resigned and the account is deactivated at once', async () => {
    const id = await world.addEmployee({
      code: 'NV002',
      fullName: 'Lê Bình',
      workEmail: 'binh@emmaworks.store',
    });
    const binh = await world.addActor('binh@emmaworks.store', 'EMPLOYEE', id);

    const response = await world
      .http()
      .post(`/employees/${id}/resign`)
      .set('Authorization', hr.token)
      .send({ lastWorkingDay: '2027-06-30' })
      .expect(200);

    expect(readData(response)).toMatchObject({
      status: 'RESIGNED',
      lastWorkingDay: '2027-06-30',
      account: { id: binh.accountId, role: 'EMPLOYEE', status: 'CLOSED' },
    });
    const user = world.directory.users.get(binh.sub);
    expect(user).toMatchObject({ enabled: false, signOuts: 1 });
  });

  it('AC-3.04 a new work email becomes the login email', async () => {
    const id = await world.addEmployee({
      code: 'NV002',
      fullName: 'Lê Bình',
      workEmail: 'binh@emmaworks.store',
    });
    const binh = await world.addActor('binh@emmaworks.store', 'EMPLOYEE', id);

    await world
      .http()
      .patch(`/employees/${id}`)
      .set('Authorization', hr.token)
      .send({ workEmail: 'binh.le@gmail.com' })
      .expect(200);

    expect(world.directory.users.get(binh.sub)?.email).toBe('binh.le@gmail.com');
    const account = await world.prisma.userAccount.findUniqueOrThrow({
      where: { id: binh.accountId },
    });
    expect(account.email).toBe('binh.le@gmail.com');
  });

  it('refuses an Employee', async () => {
    const employee = await world.addActor('emp@emmaworks.store', 'EMPLOYEE');

    await world.http().get('/employees').set('Authorization', employee.token).expect(403);
  });
});
