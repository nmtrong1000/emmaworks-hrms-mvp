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

function postEmployee(body: object) {
  return world.http().post('/employees').set('Authorization', hr.token).send(body);
}

async function createEmployee(): Promise<string> {
  const response = await postEmployee({
    ...NEW_EMPLOYEE,
    departmentId,
    positionId,
    shiftId,
  }).expect(201);
  return readData<{ id: string }>(response).id;
}

async function addBinhWithAccount(): Promise<{ id: string; binh: Actor }> {
  const id = await world.addEmployee({
    code: 'NV002',
    fullName: 'Lê Bình',
    workEmail: 'binh@emmaworks.store',
  });
  return { id, binh: await world.addActor('binh@emmaworks.store', 'EMPLOYEE', id) };
}

describe('AC-3.02 HR manages employee profiles', () => {
  describe('given An’s profile exists', () => {
    let id: string;

    beforeEach(async () => {
      id = await createEmployee();
    });

    it('when HR changes his contract and clears his phone, then the profile shows every field', async () => {
      const response = await world
        .http()
        .patch(`/employees/${id}`)
        .set('Authorization', hr.token)
        .send({ contractType: 'DEFINITE_TERM', officialStartDate: '2027-05-01', phone: null })
        .expect(200);

      expect(readData(response)).toEqual({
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
        canEdit: true,
        canResign: true,
      });
    });

    it('when HR creates another with code NV001, then it is refused', async () => {
      const response = await postEmployee({
        ...NEW_EMPLOYEE,
        workEmail: 'binh@emmaworks.store',
        departmentId,
        positionId,
        shiftId,
      }).expect(409);

      expect(readError(response).code).toBe('CONFLICT');
    });

    it('when HR deletes his profile while he has no account or documents, then it is deleted without calling S3', async () => {
      await world.http().delete(`/employees/${id}`).set('Authorization', hr.token).expect(204);

      expect(world.files.deletedFolders).toEqual([]);
    });

    it('when Admin lists employees, then only names, work emails and accounts are shown', async () => {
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
    });

    it('when Admin opens An’s profile, then it is forbidden', async () => {
      const admin = await world.addActor('owner@gmail.com', 'ADMIN');

      await world.http().get(`/employees/${id}`).set('Authorization', admin.token).expect(403);
    });
  });

  describe('given no profile exists', () => {
    it('when HR creates a profile with only a name, then each missing required field is listed', async () => {
      const response = await postEmployee({ fullName: 'Nguyễn Văn An' }).expect(400);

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

    it('when an employee lists employees, then it is forbidden', async () => {
      const employee = await world.addActor('emp@emmaworks.store', 'EMPLOYEE');

      await world.http().get('/employees').set('Authorization', employee.token).expect(403);
    });
  });

  describe('given Chi is an HR user with a profile', () => {
    let chi: Actor;
    let chiId: string;

    beforeEach(async () => {
      chiId = await world.addEmployee({
        code: 'NV900',
        fullName: 'Trần Thị Chi',
        workEmail: 'chi@emmaworks.store',
      });
      chi = await world.addActor('chi@emmaworks.store', 'HR', chiId);
    });

    it('when Chi opens her profile, then it is marked as her own', async () => {
      const response = await world
        .http()
        .get(`/employees/${chiId}`)
        .set('Authorization', chi.token)
        .expect(200);

      expect(readData<{ isOwnProfile: unknown }>(response).isOwnProfile).toBe(true);
    });

    it('when Chi edits her own profile, then it is refused', async () => {
      const response = await world
        .http()
        .patch(`/employees/${chiId}`)
        .set('Authorization', chi.token)
        .send({ phone: '0909999999' })
        .expect(422);

      expect(readError(response).code).toBe('EMPLOYEES_OWN_PROFILE');
    });
  });

  describe('given Bình has an account', () => {
    let id: string;

    beforeEach(async () => {
      ({ id } = await addBinhWithAccount());
    });

    it('when HR deletes his profile, then it is refused', async () => {
      const response = await world
        .http()
        .delete(`/employees/${id}`)
        .set('Authorization', hr.token)
        .expect(422);

      expect(readError(response).code).toBe('EMPLOYEES_HAS_ACCOUNT');
    });
  });
});

describe('AC-3.04 the work email is the login email', () => {
  describe('given Bình has an account', () => {
    let id: string;
    let binh: Actor;

    beforeEach(async () => {
      ({ id, binh } = await addBinhWithAccount());
    });

    it('when HR changes his work email, then Cognito and the account use the new email', async () => {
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
  });
});

describe('AC-3.07 HR sets an employee to resigned', () => {
  describe('given Bình has an account', () => {
    let id: string;
    let binh: Actor;

    beforeEach(async () => {
      ({ id, binh } = await addBinhWithAccount());
    });

    it('when HR sets him to resigned, then his account is closed and he is signed out at once', async () => {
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
      expect(world.directory.users.get(binh.sub)).toMatchObject({ enabled: false, signOuts: 1 });
    });
  });
});
