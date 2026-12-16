import { type Actor, TestWorld, readData, readError } from './support/world';

const PROFILE = {
  code: 'NV001',
  fullName: 'Nguyễn Văn An',
  workEmail: 'an@emmaworks.store',
  dateOfBirth: '1995-04-12',
  gender: 'MALE',
  startDate: '2027-03-01',
  contractType: 'PROBATION',
  // 4th digit 0: male, 20th century; 5th and 6th: 95.
  nationalIdNumber: '001095012345',
  nationalIdIssueDate: '2021-06-01',
  nationalIdIssuePlace: 'Cục Cảnh sát QLHC về TTXH',
  bankName: 'Vietcombank',
  bankAccountNumber: '0123456789',
  bankAccountHolder: 'NGUYEN VAN AN',
};

interface Profile {
  id: string;
  nationalIdNumber: string | null;
  bankAccountNumber: string | null;
}

const world = new TestWorld();
let hr: Actor;
let units: { departmentId: string; positionId: string; shiftId: string };

beforeAll(() => world.start());
afterAll(() => world.stop());

beforeEach(async () => {
  await world.reset();
  hr = await world.addActor('hr@emmaworks.store', 'HR');
  units = {
    departmentId: await world.addDepartment('Kỹ thuật'),
    positionId: await world.addPosition('Lập trình viên'),
    shiftId: await world.addShift(),
  };
});

function postProfile(fields: Record<string, unknown> = {}) {
  return world
    .http()
    .post('/employees')
    .set('Authorization', hr.token)
    .send({ ...PROFILE, ...units, ...fields });
}

async function createProfile(): Promise<Profile> {
  return readData<Profile>(await postProfile().expect(201));
}

function patchProfile(id: string, fields: Record<string, unknown>) {
  return world.http().patch(`/employees/${id}`).set('Authorization', hr.token).send(fields);
}

describe('AC-4.03 the national ID and bank account are encrypted and shown to HR and the employee only', () => {
  describe('given the company has a department, a position and a shift', () => {
    it('when HR creates An’s profile, then HR sees the numbers', async () => {
      const created = await createProfile();

      expect(created).toMatchObject({
        nationalIdNumber: '001095012345',
        nationalIdIssueDate: '2021-06-01',
        bankName: 'Vietcombank',
        bankAccountNumber: '0123456789',
      });
    });

    it.each([
      ['not 12 digits', { nationalIdNumber: '00109501234' }, 400, 'VALIDATION_FAILED'],
      ['the code of another gender', { gender: 'FEMALE' }, 422, 'EMPLOYEES_NATIONAL_ID_MISMATCH'],
      [
        'another year of birth',
        { dateOfBirth: '1996-04-12' },
        422,
        'EMPLOYEES_NATIONAL_ID_MISMATCH',
      ],
      ['another century', { dateOfBirth: '2095-04-12' }, 422, 'EMPLOYEES_NATIONAL_ID_MISMATCH'],
    ])(
      'when HR gives a national ID with %s, then it is refused',
      async (_case, fields, status, code) => {
        const response = await postProfile(fields).expect(status);

        expect(readError(response).code).toBe(code);
      },
    );
  });

  describe('given An’s profile has both numbers', () => {
    let created: Profile;

    beforeEach(async () => {
      created = await createProfile();
    });

    it('when the row is read from the database, then both numbers are encrypted', async () => {
      const rows = await world.prisma.$queryRaw<
        { national_id_number: string; bank_account_number: string }[]
      >`
        select national_id_number, bank_account_number from hrms.employees where id = ${created.id}::uuid`;

      expect(rows[0].national_id_number).toMatch(/^v1:/);
      expect(rows[0].national_id_number).not.toContain('001095012345');
      expect(rows[0].bank_account_number).not.toContain('0123456789');
    });

    it('when An views his profile, then he sees both numbers', async () => {
      const an = await world.addActor('an@emmaworks.store', 'EMPLOYEE', created.id);

      const response = await world
        .http()
        .get('/me/profile')
        .set('Authorization', an.token)
        .expect(200);

      expect(readData<Profile>(response)).toMatchObject({
        nationalIdNumber: '001095012345',
        bankAccountNumber: '0123456789',
      });
    });

    it('when Admin lists employees, then the national ID is not there', async () => {
      const admin = await world.addActor('admin@emmaworks.store', 'ADMIN');

      const response = await world
        .http()
        .get('/employees')
        .set('Authorization', admin.token)
        .expect(200);

      expect(JSON.stringify(response.body)).not.toContain('001095012345');
    });

    it.each([
      ['An’s profile', () => `/employees/${created.id}`],
      ['their own profile', () => '/me/profile'],
    ])('when Admin opens %s, then it is forbidden', async (_page, path) => {
      const admin = await world.addActor('admin@emmaworks.store', 'ADMIN');

      await world.http().get(path()).set('Authorization', admin.token).expect(403);
    });

    it('when HR changes the gender alone, then the national ID no longer fits and it is refused', async () => {
      const response = await patchProfile(created.id, { gender: 'FEMALE' }).expect(422);

      expect(readError(response).code).toBe('EMPLOYEES_NATIONAL_ID_MISMATCH');
    });

    it('when HR changes the gender with a matching national ID, then it is saved', async () => {
      await patchProfile(created.id, { gender: 'FEMALE', nationalIdNumber: '001195012345' }).expect(
        200,
      );
    });

    it('when HR creates Bình with An’s national ID, then it is refused', async () => {
      const response = await postProfile({
        code: 'NV002',
        workEmail: 'binh@emmaworks.store',
      }).expect(422);

      expect(readError(response).code).toBe('EMPLOYEES_NATIONAL_ID_TAKEN');
    });
  });
});

describe('AC-4.04 the audit log shows only the last 4 digits', () => {
  describe('given An’s profile has both numbers', () => {
    let created: Profile;

    beforeEach(async () => {
      created = await createProfile();
    });

    it('when HR changes the bank account, then the audit log masks every number', async () => {
      await patchProfile(created.id, { bankAccountNumber: '9876543210' }).expect(200);

      const entries = await world.prisma.auditLogEntry.findMany({
        where: { entityType: 'EMPLOYEE', entityId: created.id },
      });
      const stored = JSON.stringify(entries.map(({ changes }) => changes));
      expect(stored).toContain('********2345');
      expect(stored).toContain('******6789');
      expect(stored).toContain('******3210');
      expect(stored).not.toContain('001095012345');
      expect(stored).not.toContain('0123456789');
      expect(stored).not.toContain('9876543210');
    });
  });
});
