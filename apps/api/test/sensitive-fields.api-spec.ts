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

// Needs the local PostgreSQL: docker compose up -d. Settings come from the environment (.env.example).
describe('national ID and bank account', () => {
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

  async function createProfile(fields: Record<string, unknown> = {}): Promise<Profile> {
    const response = await world
      .http()
      .post('/employees')
      .set('Authorization', hr.token)
      .send({ ...PROFILE, ...units, ...fields })
      .expect(201);
    return readData<Profile>(response);
  }

  it('AC-4.03 keeps the numbers encrypted and shows them to HR and to the employee only', async () => {
    const created = await createProfile();
    expect(created).toMatchObject({
      nationalIdNumber: '001095012345',
      nationalIdIssueDate: '2021-06-01',
      bankName: 'Vietcombank',
      bankAccountNumber: '0123456789',
    });

    const rows = await world.prisma.$queryRaw<
      { national_id_number: string; bank_account_number: string }[]
    >`
      select national_id_number, bank_account_number from hrms.employees where id = ${created.id}::uuid`;
    expect(rows[0].national_id_number).toMatch(/^v1:/);
    expect(rows[0].national_id_number).not.toContain('001095012345');
    expect(rows[0].bank_account_number).not.toContain('0123456789');

    const employee = await world.addActor('an@emmaworks.store', 'EMPLOYEE', created.id);
    const own = await world
      .http()
      .get('/me/profile')
      .set('Authorization', employee.token)
      .expect(200);
    expect(readData<Profile>(own)).toMatchObject({
      nationalIdNumber: '001095012345',
      bankAccountNumber: '0123456789',
    });

    const admin = await world.addActor('admin@emmaworks.store', 'ADMIN');
    const list = await world.http().get('/employees').set('Authorization', admin.token).expect(200);
    expect(JSON.stringify(list.body)).not.toContain('001095012345');
    await world
      .http()
      .get(`/employees/${created.id}`)
      .set('Authorization', admin.token)
      .expect(403);
    await world.http().get('/me/profile').set('Authorization', admin.token).expect(403);
  });

  it('AC-4.04 masks the numbers to their last 4 digits in the audit log', async () => {
    const created = await createProfile();
    await world
      .http()
      .patch(`/employees/${created.id}`)
      .set('Authorization', hr.token)
      .send({ bankAccountNumber: '9876543210' })
      .expect(200);

    const entries = await world.prisma.auditLogEntry.findMany({
      where: { entityType: 'EMPLOYEE', entityId: created.id },
      orderBy: { createdAt: 'asc' },
    });
    const stored = JSON.stringify(entries.map(({ changes }) => changes));
    expect(stored).toContain('********2345');
    expect(stored).toContain('******6789');
    expect(stored).toContain('******3210');
    expect(stored).not.toContain('001095012345');
    expect(stored).not.toContain('0123456789');
    expect(stored).not.toContain('9876543210');
  });

  it.each([
    ['not 12 digits', { nationalIdNumber: '00109501234' }, 400, 'VALIDATION_FAILED'],
    ['the code of another gender', { gender: 'FEMALE' }, 422, 'EMPLOYEES_NATIONAL_ID_MISMATCH'],
    ['another year of birth', { dateOfBirth: '1996-04-12' }, 422, 'EMPLOYEES_NATIONAL_ID_MISMATCH'],
    ['another century', { dateOfBirth: '2095-04-12' }, 422, 'EMPLOYEES_NATIONAL_ID_MISMATCH'],
  ])('AC-4.03 refuses a national ID number with %s', async (_case, fields, status, code) => {
    const response = await world
      .http()
      .post('/employees')
      .set('Authorization', hr.token)
      .send({ ...PROFILE, ...units, ...fields })
      .expect(status);
    expect(readError(response).code).toBe(code);
  });

  it('AC-4.03 checks the number again when HR changes the date of birth or gender', async () => {
    const created = await createProfile();

    const response = await world
      .http()
      .patch(`/employees/${created.id}`)
      .set('Authorization', hr.token)
      .send({ gender: 'FEMALE' })
      .expect(422);
    expect(readError(response).code).toBe('EMPLOYEES_NATIONAL_ID_MISMATCH');

    await world
      .http()
      .patch(`/employees/${created.id}`)
      .set('Authorization', hr.token)
      .send({ gender: 'FEMALE', nationalIdNumber: '001195012345' })
      .expect(200);
  });

  it('AC-4.03 refuses a national ID number another employee has', async () => {
    await createProfile();

    const response = await world
      .http()
      .post('/employees')
      .set('Authorization', hr.token)
      .send({ ...PROFILE, ...units, code: 'NV002', workEmail: 'binh@emmaworks.store' })
      .expect(422);
    expect(readError(response).code).toBe('EMPLOYEES_NATIONAL_ID_TAKEN');
  });
});
