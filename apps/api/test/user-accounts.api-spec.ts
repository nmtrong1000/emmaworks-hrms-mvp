import { type Actor, TestWorld, readData, readError } from './support/world';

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

function postInvite(actor: Actor, id: string, body: object) {
  return world.http().post(`/employees/${id}/account`).set('Authorization', actor.token).send(body);
}

async function inviteAn(language: 'VI' | 'EN' = 'VI'): Promise<string> {
  const response = await postInvite(admin, employeeId, { role: 'EMPLOYEE', language }).expect(201);
  return readData<{ account: { id: string } }>(response).account.id;
}

function inviteAdmin(email: string, language: 'VI' | 'EN') {
  return world
    .http()
    .post('/administration/user-accounts')
    .set('Authorization', admin.token)
    .send({ email, language });
}

function changeRole(accountId: string, role: string) {
  return world
    .http()
    .patch(`/administration/user-accounts/${accountId}`)
    .set('Authorization', admin.token)
    .send({ role });
}

function postAccountAction(accountId: string, action: string) {
  return world
    .http()
    .post(`/administration/user-accounts/${accountId}/${action}`)
    .set('Authorization', admin.token);
}

describe('AC-3.03 Admin invites an employee by email', () => {
  describe('given An has a profile and no account', () => {
    it('when Admin invites An in Vietnamese, then Cognito has him with a pending invitation', async () => {
      await inviteAn('VI');

      const user = world.directory.findByEmail('an@emmaworks.store');
      expect(user).toMatchObject({ role: 'EMPLOYEE', enabled: true, invitationPending: true });
    });

    it('when Admin invites An in Vietnamese, then he gets one email with the role, the login link and a temporary password', async () => {
      await inviteAn('VI');

      const user = world.directory.findByEmail('an@emmaworks.store');
      expect(world.mail.sent).toHaveLength(1);
      const [mail] = world.mail.sent;
      expect(mail.to).toBe('an@emmaworks.store');
      expect(mail.subject).toBe('Lời mời sử dụng Emmaworks HRMS');
      expect(mail.text).toContain(`Mật khẩu tạm: ${user?.temporaryPassword ?? 'missing'}`);
      expect(mail.text).toContain('Nhân viên');
      expect(mail.text).toContain('http://localhost:4200/login');
    });

    it('when Admin invites An, then the temporary password has 12 characters with upper case, lower case and a number', async () => {
      await inviteAn();

      expect(world.directory.findByEmail('an@emmaworks.store')?.temporaryPassword).toMatch(
        /^(?=.*[A-Z])(?=.*[a-z])(?=.*\d).{12}$/,
      );
    });

    it('when Admin invites An in English, then the email is in English', async () => {
      await inviteAn('EN');

      expect(world.mail.sent[0].subject).toBe('Your invitation to Emmaworks HRMS');
      expect(world.mail.sent[0].text).toContain('as Employee');
    });
  });

  describe('given An has a profile and the email will fail', () => {
    beforeEach(() => {
      world.mail.failNext = true;
    });

    it('when Admin invites An, then it is refused and the account is kept to be resent', async () => {
      const response = await postInvite(admin, employeeId, {
        role: 'EMPLOYEE',
        language: 'VI',
      }).expect(422);

      expect(readError(response).code).toBe('ADMINISTRATION_INVITATION_NOT_SENT');
      expect(await world.prisma.userAccount.count({ where: { employeeId } })).toBe(1);
    });
  });

  describe('given another account is saved for Bình at the same moment', () => {
    let binhId: string;

    beforeEach(async () => {
      binhId = await world.addEmployee({
        code: 'NV002',
        fullName: 'Lê Bình',
        workEmail: 'binh@emmaworks.store',
      });
      await world.addActor('someone@emmaworks.store', 'EMPLOYEE', binhId);
      jest.spyOn(world.prisma.userAccount, 'findMany').mockResolvedValueOnce([]);
    });

    it('when Admin invites Bình, then his Cognito user is removed again', async () => {
      await postInvite(admin, binhId, { role: 'EMPLOYEE', language: 'VI' }).expect(409);

      expect(world.directory.findByEmail('binh@emmaworks.store')).toBeUndefined();
    });
  });

  describe('given HR is signed in', () => {
    let hr: Actor;

    beforeEach(async () => {
      hr = await world.addActor('hr@emmaworks.store', 'HR');
    });

    it('when HR lists the accounts, then it is forbidden', async () => {
      await world
        .http()
        .get('/administration/user-accounts')
        .set('Authorization', hr.token)
        .expect(403);
    });
  });
});

describe('HR and Managers invite the employees they add', () => {
  function resend(actor: Actor, id: string) {
    return world
      .http()
      .post(`/employees/${id}/account/resend-invitation`)
      .set('Authorization', actor.token);
  }

  async function canResend(actor: Actor, id: string): Promise<boolean> {
    const response = await world
      .http()
      .get(`/employees/${id}`)
      .set('Authorization', actor.token)
      .expect(200);
    return readData<{ canResendInvitation: boolean }>(response).canResendInvitation;
  }

  describe.each(['HR', 'MANAGER'] as const)('given a user with the role %s', (role) => {
    let actor: Actor;

    beforeEach(async () => {
      actor = await world.addActor('lan@emmaworks.store', role);
    });

    it('when they invite An, then he gets the email and an Employee account', async () => {
      await postInvite(actor, employeeId, { role: 'EMPLOYEE', language: 'EN' }).expect(201);

      const account = await world.prisma.userAccount.findUniqueOrThrow({ where: { employeeId } });
      expect(account).toMatchObject({ role: 'EMPLOYEE', language: 'EN' });
      expect(world.mail.sent.map(({ to }) => to)).toEqual(['an@emmaworks.store']);
    });

    it.each(['HR', 'MANAGER'])(
      'when they invite An as %s, then it is forbidden and no account is made',
      async (invitedRole) => {
        await postInvite(actor, employeeId, { role: invitedRole, language: 'VI' }).expect(403);

        expect(await world.prisma.userAccount.count({ where: { employeeId } })).toBe(0);
        expect(world.mail.sent).toHaveLength(0);
      },
    );
  });

  describe('given HR invited An, who has not logged in', () => {
    let hr: Actor;

    beforeEach(async () => {
      hr = await world.addActor('lan@emmaworks.store', 'HR');
      await postInvite(hr, employeeId, { role: 'EMPLOYEE', language: 'VI' }).expect(201);
    });

    it('when HR opens the profile, then the invitation can be sent again', async () => {
      expect(await canResend(hr, employeeId)).toBe(true);
    });

    it('when HR sends it again, then An gets a second email', async () => {
      await resend(hr, employeeId).expect(200);

      expect(world.mail.sent).toHaveLength(2);
    });

    it('when Cognito fails, then HR still opens the profile', async () => {
      world.directory.failNext = new Error('Cognito is down');

      expect(await canResend(hr, employeeId)).toBe(false);
    });

    it('when An has logged in, then the invitation can no longer be sent again', async () => {
      const user = world.directory.findByEmail('an@emmaworks.store');
      if (user !== undefined) user.invitationPending = false;

      expect(await canResend(hr, employeeId)).toBe(false);
      const response = await resend(hr, employeeId).expect(422);
      expect(readError(response).code).toBe('ADMINISTRATION_INVITATION_ACCEPTED');
    });
  });

  describe('given Admin invited An as HR, who has not logged in', () => {
    beforeEach(async () => {
      await postInvite(admin, employeeId, { role: 'HR', language: 'VI' }).expect(201);
    });

    it('when another HR user sends it again, then it is refused', async () => {
      const hr = await world.addActor('lan@emmaworks.store', 'HR');

      expect(await canResend(hr, employeeId)).toBe(false);
      await resend(hr, employeeId).expect(422);
      expect(world.mail.sent).toHaveLength(1);
    });

    it('when a Manager sends it again, then a second email is sent', async () => {
      const manager = await world.addActor('hung@emmaworks.store', 'MANAGER');

      await resend(manager, employeeId).expect(200);

      expect(world.mail.sent).toHaveLength(2);
    });
  });

  describe('given An has no account', () => {
    it('when HR sends the invitation again, then it is not found', async () => {
      const hr = await world.addActor('lan@emmaworks.store', 'HR');

      await resend(hr, employeeId).expect(404);
    });
  });
});

describe('AC-3.04 each person has one account; an Admin has no profile', () => {
  describe('given no other Admin exists', () => {
    it('when Admin invites another Admin by email, then the account has no profile and a lower-case email', async () => {
      const response = await inviteAdmin('Second.Owner@gmail.com', 'EN').expect(201);

      expect(readData(response)).toMatchObject({
        email: 'second.owner@gmail.com',
        role: 'ADMIN',
        status: 'ACTIVE',
        employeeId: null,
      });
    });
  });

  describe('given An is invited', () => {
    beforeEach(async () => {
      await inviteAn();
    });

    it('when Admin invites him again as HR, then it is refused', async () => {
      await postInvite(admin, employeeId, { role: 'HR', language: 'VI' }).expect(409);
    });

    it('when Admin invites an Admin with An’s email, then it is refused', async () => {
      const response = await inviteAdmin('an@emmaworks.store', 'VI').expect(409);

      expect(readError(response).code).toBe('CONFLICT');
    });
  });
});

describe('AC-3.05 Admin changes a role between HR and Employee', () => {
  describe('given An is invited as an employee', () => {
    let accountId: string;

    beforeEach(async () => {
      accountId = await inviteAn();
    });

    it('when Admin makes An HR, then the account and Cognito both have HR', async () => {
      const response = await changeRole(accountId, 'HR').expect(200);

      expect(readData<{ role: unknown }>(response).role).toBe('HR');
      expect(world.directory.findByEmail('an@emmaworks.store')?.role).toBe('HR');
    });

    it('when Admin makes An an Admin, then it is refused', async () => {
      await changeRole(accountId, 'ADMIN').expect(400);
    });
  });

  describe('given another Admin exists', () => {
    let other: Actor;

    beforeEach(async () => {
      other = await world.addActor('other.owner@gmail.com', 'ADMIN');
    });

    it('when Admin makes them HR, then it is refused', async () => {
      const response = await changeRole(other.accountId, 'HR').expect(422);

      expect(readError(response).code).toBe('ADMINISTRATION_ROLE_CHANGE_NOT_ALLOWED');
    });
  });
});

describe('AC-3.06 Admin deactivates and activates accounts', () => {
  describe('given An is invited', () => {
    let accountId: string;

    beforeEach(async () => {
      accountId = await inviteAn();
    });

    it('when Admin deactivates An, then he is disabled and signed out', async () => {
      const response = await postAccountAction(accountId, 'deactivate').expect(200);

      expect(readData<{ status: unknown }>(response).status).toBe('DEACTIVATED');
      expect(world.directory.findByEmail('an@emmaworks.store')).toMatchObject({
        enabled: false,
        signOuts: 1,
      });
    });
  });

  describe('given An is invited and deactivated', () => {
    let accountId: string;

    beforeEach(async () => {
      accountId = await inviteAn();
      await postAccountAction(accountId, 'deactivate').expect(200);
    });

    it('when Admin activates him, then he is enabled again', async () => {
      const response = await postAccountAction(accountId, 'activate').expect(200);

      expect(readData<{ status: unknown }>(response).status).toBe('ACTIVE');
      expect(world.directory.findByEmail('an@emmaworks.store')?.enabled).toBe(true);
    });
  });

  describe('given An is invited and resigned', () => {
    let accountId: string;

    beforeEach(async () => {
      accountId = await inviteAn();
      const hr = await world.addActor('hr@emmaworks.store', 'HR');
      await world
        .http()
        .post(`/employees/${employeeId}/resign`)
        .set('Authorization', hr.token)
        .send({ lastWorkingDay: '2027-06-30' })
        .expect(200);
    });

    it('when Admin activates him, then it is refused', async () => {
      const response = await postAccountAction(accountId, 'activate').expect(422);

      expect(readError(response).code).toBe('ADMINISTRATION_ACCOUNT_CLOSED');
    });
  });

  describe('given Admin is logged in', () => {
    it('when Admin deactivates their own account, then it is refused', async () => {
      const response = await postAccountAction(admin.accountId, 'deactivate').expect(422);

      expect(readError(response).code).toBe('ADMINISTRATION_OWN_ACCOUNT');
    });

    it('when Admin changes the role of their own account, then it is refused', async () => {
      const response = await changeRole(admin.accountId, 'HR').expect(422);

      expect(readError(response).code).toBe('ADMINISTRATION_OWN_ACCOUNT');
    });
  });
});

describe('resending an invitation', () => {
  describe('given An is invited and has not logged in', () => {
    let accountId: string;

    beforeEach(async () => {
      accountId = await inviteAn();
    });

    it('when Admin resends it, then An gets a second email with a new temporary password', async () => {
      const firstPassword = world.directory.findByEmail('an@emmaworks.store')?.temporaryPassword;

      await postAccountAction(accountId, 'resend-invitation').expect(200);

      const newPassword = world.directory.findByEmail('an@emmaworks.store')?.temporaryPassword;
      expect(world.mail.sent).toHaveLength(2);
      expect(newPassword).not.toBe(firstPassword);
      expect(world.mail.sent[1].text).toContain(newPassword ?? 'missing');
    });

    it('when Admin resends it, then the audit log records it', async () => {
      await postAccountAction(accountId, 'resend-invitation').expect(200);

      const entry = await world.prisma.auditLogEntry.findFirstOrThrow({
        where: { entityId: accountId, actorAccountId: admin.accountId },
        orderBy: { createdAt: 'desc' },
      });
      expect(entry.changes).toEqual([{ field: 'invitation', old: null, new: null }]);
    });
  });

  describe('given An is invited and has logged in', () => {
    let accountId: string;

    beforeEach(async () => {
      accountId = await inviteAn();
      const user = world.directory.findByEmail('an@emmaworks.store');
      if (user !== undefined) user.invitationPending = false;
    });

    it('when Admin resends it, then it is refused', async () => {
      const response = await postAccountAction(accountId, 'resend-invitation').expect(422);

      expect(readError(response).code).toBe('ADMINISTRATION_INVITATION_ACCEPTED');
    });
  });
});
