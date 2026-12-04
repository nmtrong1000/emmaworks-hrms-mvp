import { type Actor, TestWorld, readData, readError } from './support/world';

// Needs the local PostgreSQL: docker compose up -d. Settings come from the environment (.env.example).
describe('user accounts', () => {
  const world = new TestWorld();
  let admin: Actor;
  let employeeId: string;

  beforeAll(() => world.start());
  afterAll(() => world.stop());

  beforeEach(async () => {
    await world.reset();
    admin = await world.addActor('owner@gmail.com', 'ADMIN');
    employeeId = await world.addEmployee({
      code: 'NV001',
      fullName: 'Nguyễn Văn An',
      workEmail: 'an@emmaworks.store',
    });
  });

  async function inviteAn(language: 'VI' | 'EN' = 'VI'): Promise<string> {
    const response = await world
      .http()
      .post(`/employees/${employeeId}/account`)
      .set('Authorization', admin.token)
      .send({ role: 'EMPLOYEE', language })
      .expect(201);
    return readData<{ account: { id: string } }>(response).account.id;
  }

  it('AC-3.03 Admin invites an employee, who gets an email in the chosen language with a temporary password', async () => {
    await inviteAn('VI');

    const user = world.directory.findByEmail('an@emmaworks.store');
    expect(user).toMatchObject({ role: 'EMPLOYEE', enabled: true, invitationPending: true });
    expect(world.mail.sent).toHaveLength(1);
    const [mail] = world.mail.sent;
    expect(mail.to).toBe('an@emmaworks.store');
    expect(mail.subject).toBe('Lời mời sử dụng Emmaworks HRMS');
    expect(mail.text).toContain(`Mật khẩu tạm: ${user?.temporaryPassword ?? 'missing'}`);
    expect(mail.text).toContain('Nhân viên');
    expect(mail.text).toContain('http://localhost:4200/login');
    expect(user?.temporaryPassword).toMatch(/^(?=.*[A-Z])(?=.*[a-z])(?=.*\d).{12}$/);
  });

  it('AC-3.03 the invitation is in English when Admin picks English', async () => {
    await inviteAn('EN');

    expect(world.mail.sent[0].subject).toBe('Your invitation to Emmaworks HRMS');
    expect(world.mail.sent[0].text).toContain('as Employee');
  });

  it('AC-3.04 an employee is invited only once, and an Admin is invited without a profile', async () => {
    await inviteAn();

    await world
      .http()
      .post(`/employees/${employeeId}/account`)
      .set('Authorization', admin.token)
      .send({ role: 'HR', language: 'VI' })
      .expect(409);

    const adminInvite = await world
      .http()
      .post('/user-accounts')
      .set('Authorization', admin.token)
      .send({ email: 'Second.Owner@gmail.com', language: 'EN' })
      .expect(201);
    expect(readData(adminInvite)).toMatchObject({
      email: 'second.owner@gmail.com',
      role: 'ADMIN',
      status: 'ACTIVE',
      employeeId: null,
    });

    const again = await world
      .http()
      .post('/user-accounts')
      .set('Authorization', admin.token)
      .send({ email: 'an@emmaworks.store', language: 'VI' })
      .expect(409);
    expect(readError(again).code).toBe('CONFLICT');
  });

  it('AC-3.05 Admin changes a role between HR and Employee, but not to or from Admin', async () => {
    const accountId = await inviteAn();

    const changed = await world
      .http()
      .patch(`/user-accounts/${accountId}`)
      .set('Authorization', admin.token)
      .send({ role: 'HR' })
      .expect(200);
    expect(readData<{ role: unknown }>(changed).role).toBe('HR');
    expect(world.directory.findByEmail('an@emmaworks.store')?.role).toBe('HR');

    await world
      .http()
      .patch(`/user-accounts/${accountId}`)
      .set('Authorization', admin.token)
      .send({ role: 'ADMIN' })
      .expect(400);

    const other = await world.addActor('other.owner@gmail.com', 'ADMIN');
    const refused = await world
      .http()
      .patch(`/user-accounts/${other.accountId}`)
      .set('Authorization', admin.token)
      .send({ role: 'HR' })
      .expect(422);
    expect(readError(refused).code).toBe('ADMINISTRATION_ROLE_CHANGE_NOT_ALLOWED');
  });

  it('AC-3.06 Admin deactivates an account and activates it again', async () => {
    const accountId = await inviteAn();
    const user = world.directory.findByEmail('an@emmaworks.store');

    const deactivated = await world
      .http()
      .post(`/user-accounts/${accountId}/deactivate`)
      .set('Authorization', admin.token)
      .expect(200);
    expect(readData<{ status: unknown }>(deactivated).status).toBe('DEACTIVATED');
    expect(user).toMatchObject({ enabled: false, signOuts: 1 });

    const activated = await world
      .http()
      .post(`/user-accounts/${accountId}/activate`)
      .set('Authorization', admin.token)
      .expect(200);
    expect(readData<{ status: unknown }>(activated).status).toBe('ACTIVE');
    expect(user?.enabled).toBe(true);
  });

  it('AC-3.06 the account of a resigned employee cannot be activated again', async () => {
    const accountId = await inviteAn();
    const hr = await world.addActor('hr@emmaworks.store', 'HR');
    await world
      .http()
      .post(`/employees/${employeeId}/resign`)
      .set('Authorization', hr.token)
      .send({ lastWorkingDay: '2027-06-30' })
      .expect(200);

    const response = await world
      .http()
      .post(`/user-accounts/${accountId}/activate`)
      .set('Authorization', admin.token)
      .expect(422);
    expect(readError(response).code).toBe('ADMINISTRATION_ACCOUNT_CLOSED');
  });

  it('AC-3.06 Admin cannot deactivate or change their own account', async () => {
    const deactivate = await world
      .http()
      .post(`/user-accounts/${admin.accountId}/deactivate`)
      .set('Authorization', admin.token)
      .expect(422);
    expect(readError(deactivate).code).toBe('ADMINISTRATION_OWN_ACCOUNT');

    const change = await world
      .http()
      .patch(`/user-accounts/${admin.accountId}`)
      .set('Authorization', admin.token)
      .send({ role: 'HR' })
      .expect(422);
    expect(readError(change).code).toBe('ADMINISTRATION_OWN_ACCOUNT');
  });

  it('T-3.18 Admin resends an invitation with a new temporary password until the user logs in', async () => {
    const accountId = await inviteAn();
    const user = world.directory.findByEmail('an@emmaworks.store');
    const firstPassword = user?.temporaryPassword;

    await world
      .http()
      .post(`/user-accounts/${accountId}/resend-invitation`)
      .set('Authorization', admin.token)
      .expect(200);
    expect(world.mail.sent).toHaveLength(2);
    expect(user?.temporaryPassword).not.toBe(firstPassword);
    expect(world.mail.sent[1].text).toContain(user?.temporaryPassword ?? '');
    const entry = await world.prisma.auditLogEntry.findFirstOrThrow({
      where: { entityId: accountId, actorAccountId: admin.accountId },
      orderBy: { createdAt: 'desc' },
    });
    expect(entry.changes).toEqual([{ field: 'invitation', old: null, new: null }]);

    if (user !== undefined) {
      user.invitationPending = false;
    }
    const refused = await world
      .http()
      .post(`/user-accounts/${accountId}/resend-invitation`)
      .set('Authorization', admin.token)
      .expect(422);
    expect(readError(refused).code).toBe('ADMINISTRATION_INVITATION_ACCEPTED');
  });

  it('T-3.09 an invitation email that fails leaves the account, to be resent', async () => {
    world.mail.failNext = true;

    const response = await world
      .http()
      .post(`/employees/${employeeId}/account`)
      .set('Authorization', admin.token)
      .send({ role: 'EMPLOYEE', language: 'VI' })
      .expect(422);

    expect(readError(response).code).toBe('ADMINISTRATION_INVITATION_NOT_SENT');
    expect(await world.prisma.userAccount.count({ where: { employeeId } })).toBe(1);
  });

  it('T-3.09 a Cognito user is removed again when the account cannot be saved', async () => {
    const taken = await world.addEmployee({
      code: 'NV002',
      fullName: 'Lê Bình',
      workEmail: 'binh@emmaworks.store',
    });
    await world.addActor('someone@emmaworks.store', 'EMPLOYEE', taken);
    // A race: the account row for this employee appears between the check and the insert.
    jest.spyOn(world.prisma.userAccount, 'findMany').mockResolvedValueOnce([]);

    await world
      .http()
      .post(`/employees/${taken}/account`)
      .set('Authorization', admin.token)
      .send({ role: 'EMPLOYEE', language: 'VI' })
      .expect(409);

    expect(world.directory.findByEmail('binh@emmaworks.store')).toBeUndefined();
  });

  it('BRD 4.5 refuses HR and Employee', async () => {
    const hr = await world.addActor('hr@emmaworks.store', 'HR');

    await world.http().get('/user-accounts').set('Authorization', hr.token).expect(403);
    await world
      .http()
      .post(`/employees/${employeeId}/account`)
      .set('Authorization', hr.token)
      .send({ role: 'EMPLOYEE', language: 'VI' })
      .expect(403);
  });
});
