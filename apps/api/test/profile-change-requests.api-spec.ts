import { type Actor, TestWorld, readData, readError } from './support/world';

interface ChangeRequest {
  id: string;
  status: string;
  changes: { field: string; currentValue: string | null; proposedValue: string | null }[];
  rejectionReason: string | null;
  selfApproved: boolean;
  canDecide: boolean;
}

const world = new TestWorld();
let hr: Actor;
let hrEmployeeId: string;
let an: Actor;
let anEmployeeId: string;

beforeAll(() => world.start());
afterAll(() => world.stop());

beforeEach(async () => {
  await world.reset();
  hrEmployeeId = await world.addEmployee({
    code: 'NV100',
    fullName: 'Trần Thị Chi',
    workEmail: 'chi@emmaworks.store',
  });
  hr = await world.addActor('chi@emmaworks.store', 'HR', hrEmployeeId);
  anEmployeeId = await world.addEmployee({
    code: 'NV001',
    fullName: 'Nguyễn Văn An',
    workEmail: 'an@emmaworks.store',
  });
  an = await world.addActor('an@emmaworks.store', 'EMPLOYEE', anEmployeeId);
  await world.prisma.userAccount.update({
    where: { id: an.accountId },
    data: { language: 'EN' },
  });
});

function submit(actor: Actor, body: Record<string, unknown>) {
  return world
    .http()
    .post('/me/profile-change-requests')
    .set('Authorization', actor.token)
    .send(body);
}

async function submitted(actor: Actor, body: Record<string, unknown>): Promise<ChangeRequest> {
  return readData<ChangeRequest>(await submit(actor, body).expect(201));
}

function decide(actor: Actor, id: string, action: 'approve' | 'reject', body = {}) {
  return world
    .http()
    .post(`/employees/profile-change-requests/${id}/${action}`)
    .set('Authorization', actor.token)
    .send(body);
}

async function listPending(actor: Actor): Promise<ChangeRequest[]> {
  const response = await world
    .http()
    .get('/employees/profile-change-requests?status=PENDING')
    .set('Authorization', actor.token)
    .expect(200);
  return readData<ChangeRequest[]>(response);
}

describe('AC-4.05 an employee asks to change their profile', () => {
  describe('given An has no pending request', () => {
    it('when An asks to change his phone and bank, then the request is pending with each change', async () => {
      const request = await submitted(an, { phone: '0901234567', bankName: 'Vietcombank' });

      expect(request).toMatchObject({ status: 'PENDING', canDecide: false });
      expect(request.changes).toEqual([
        { field: 'phone', currentValue: null, proposedValue: '0901234567' },
        { field: 'bankName', currentValue: null, proposedValue: 'Vietcombank' },
      ]);
    });

    it('when An asks to change nothing, then it is refused', async () => {
      const response = await submit(an, { phone: null }).expect(422);

      expect(readError(response).code).toBe('EMPLOYEES_CHANGE_REQUEST_EMPTY');
    });

    it('when An gives a national ID that does not fit his birth year and gender, then it is refused', async () => {
      const response = await submit(an, {
        dateOfBirth: '1995-04-12',
        gender: 'MALE',
        nationalIdNumber: '001195012345',
      }).expect(422);

      expect(readError(response).code).toBe('EMPLOYEES_NATIONAL_ID_MISMATCH');
    });
  });

  describe('given An has a pending request', () => {
    let request: ChangeRequest;

    beforeEach(async () => {
      request = await submitted(an, { phone: '0901234567', bankName: 'Vietcombank' });
    });

    it('when An asks for another change, then it is refused', async () => {
      const response = await submit(an, { address: 'Hà Nội' }).expect(422);

      expect(readError(response).code).toBe('EMPLOYEES_CHANGE_REQUEST_PENDING_EXISTS');
    });

    it('when An lists his requests, then it is there as pending', async () => {
      const response = await world
        .http()
        .get('/me/profile-change-requests')
        .set('Authorization', an.token)
        .expect(200);

      expect(readData<ChangeRequest[]>(response).map(({ status }) => status)).toEqual(['PENDING']);
    });

    it('when An cancels it, then it is cancelled', async () => {
      const response = await world
        .http()
        .post(`/me/profile-change-requests/${request.id}/cancel`)
        .set('Authorization', an.token)
        .expect(200);

      expect(readData<ChangeRequest>(response).status).toBe('CANCELLED');
    });

    it('when An asks for another change after cancelling, then it is accepted', async () => {
      await world
        .http()
        .post(`/me/profile-change-requests/${request.id}/cancel`)
        .set('Authorization', an.token)
        .expect(200);

      await submit(an, { address: 'Hà Nội' }).expect(201);
    });
  });

  describe('given Admin is logged in', () => {
    it('when Admin, who has no profile, asks for a change, then it is forbidden', async () => {
      const admin = await world.addActor('admin@emmaworks.store', 'ADMIN');

      await submit(admin, { phone: '0901234567' }).expect(403);
    });
  });
});

describe('AC-4.06 HR approves or rejects a profile change', () => {
  describe('given An asked to change his birth date, national ID and bank account', () => {
    let request: ChangeRequest;

    beforeEach(async () => {
      request = await submitted(an, {
        dateOfBirth: '1995-04-12',
        gender: 'MALE',
        nationalIdNumber: '001095012345',
        bankAccountNumber: '0123456789',
      });
    });

    it('when HR lists pending requests, then HR can decide on it', async () => {
      const pending = await listPending(hr);

      expect(pending).toMatchObject([{ id: request.id, canDecide: true }]);
    });

    it('when HR approves it, then it is approved by HR', async () => {
      const response = await decide(hr, request.id, 'approve').expect(200);

      expect(readData<ChangeRequest>(response)).toMatchObject({
        status: 'APPROVED',
        selfApproved: false,
      });
    });

    it('when HR approves it, then the values are on An’s profile at once', async () => {
      await decide(hr, request.id, 'approve').expect(200);

      const response = await world
        .http()
        .get('/me/profile')
        .set('Authorization', an.token)
        .expect(200);
      expect(readData(response)).toMatchObject({
        dateOfBirth: '1995-04-12',
        nationalIdNumber: '001095012345',
        bankAccountNumber: '0123456789',
      });
    });

    it('when HR approves it, then the audit log masks the national ID', async () => {
      await decide(hr, request.id, 'approve').expect(200);

      const audit = await world.prisma.auditLogEntry.findFirstOrThrow({
        where: { entityType: 'EMPLOYEE', entityId: anEmployeeId },
      });
      expect(JSON.stringify(audit.changes)).toContain('********2345');
      expect(JSON.stringify(audit.changes)).not.toContain('001095012345');
    });

    it('when HR rejects it after approving it, then it is refused', async () => {
      await decide(hr, request.id, 'approve').expect(200);

      const response = await decide(hr, request.id, 'reject', { reason: 'late' }).expect(422);

      expect(readError(response).code).toBe('EMPLOYEES_CHANGE_REQUEST_NOT_PENDING');
    });
  });

  describe('given An asked to change his phone', () => {
    let request: ChangeRequest;

    beforeEach(async () => {
      request = await submitted(an, { phone: '0901234567' });
    });

    it.each([
      ['without a reason', {}],
      ['with a reason over 500 characters', { reason: 'x'.repeat(501) }],
    ])('when HR rejects it %s, then it is refused', async (_case, body) => {
      await decide(hr, request.id, 'reject', body).expect(400);
    });

    it('when HR rejects it with a reason, then it is rejected and the profile stays', async () => {
      const response = await decide(hr, request.id, 'reject', {
        reason: 'Số điện thoại sai',
      }).expect(200);

      expect(readData<ChangeRequest>(response)).toMatchObject({
        status: 'REJECTED',
        rejectionReason: 'Số điện thoại sai',
      });
      const employee = await world.prisma.employee.findUniqueOrThrow({
        where: { id: anEmployeeId },
      });
      expect(employee.phone).toBeNull();
    });

    it.each([
      ['Admin', () => world.addActor('admin@emmaworks.store', 'ADMIN')],
      ['An', () => Promise.resolve(an)],
    ])('when %s approves it, then it is forbidden', async (_who, actor) => {
      await decide(await actor(), request.id, 'approve').expect(403);
    });
  });
});

describe('AC-4.07 an HR request is decided by another active HR user', () => {
  describe('given Chi is the only active HR user', () => {
    it('when Chi asks to change her phone, then no email is sent', async () => {
      await submitted(hr, { phone: '0907777777' });

      expect(world.mail.sent).toEqual([]);
    });

    it('when Chi approves her own request, then it is self-approved and the audit log says so', async () => {
      const own = await submitted(hr, { phone: '0907777777' });

      const response = await decide(hr, own.id, 'approve').expect(200);

      expect(readData<ChangeRequest>(response)).toMatchObject({
        status: 'APPROVED',
        selfApproved: true,
      });
      const audit = await world.prisma.auditLogEntry.findFirstOrThrow({
        where: { entityType: 'PROFILE_CHANGE_REQUEST', entityId: own.id, action: 'UPDATE' },
      });
      expect(audit.changes).toEqual(
        expect.arrayContaining([{ field: 'selfApproved', old: false, new: true }]),
      );
    });

    it('when Chi asks to change her contract, then the request lists each change', async () => {
      const own = await submitted(hr, {
        startDate: '2027-02-01',
        contractType: 'INDEFINITE_TERM',
        officialStartDate: '2027-04-01',
      });

      expect(own.changes).toEqual([
        { field: 'startDate', currentValue: '2027-03-01', proposedValue: '2027-02-01' },
        { field: 'contractType', currentValue: 'PROBATION', proposedValue: 'INDEFINITE_TERM' },
        { field: 'officialStartDate', currentValue: null, proposedValue: '2027-04-01' },
      ]);
    });

    it('when Chi approves her contract change, then her profile has the new contract', async () => {
      const own = await submitted(hr, {
        startDate: '2027-02-01',
        contractType: 'INDEFINITE_TERM',
        officialStartDate: '2027-04-01',
      });

      await decide(hr, own.id, 'approve').expect(200);

      const profile = await world.prisma.employee.findUniqueOrThrow({
        where: { id: hrEmployeeId },
      });
      expect(profile).toMatchObject({
        startDate: new Date('2027-02-01T00:00:00.000Z'),
        contractType: 'INDEFINITE_TERM',
        officialStartDate: new Date('2027-04-01T00:00:00.000Z'),
      });
    });
  });

  describe('given Chi is the only active HR user and has an official start', () => {
    beforeEach(async () => {
      await world.prisma.employee.update({
        where: { id: hrEmployeeId },
        data: {
          contractType: 'INDEFINITE_TERM',
          officialStartDate: new Date('2027-04-01T00:00:00.000Z'),
        },
      });
    });

    it('when she asks to go back to probation, then it is refused', async () => {
      const response = await submit(hr, { contractType: 'PROBATION' }).expect(422);

      expect(readError(response).code).toBe('EMPLOYEES_OFFICIAL_START_ON_PROBATION');
    });
  });

  describe('given Dũng is another active HR user and Chi asked to change her phone', () => {
    let dung: Actor;
    let own: ChangeRequest;

    beforeEach(async () => {
      dung = await world.addActor('dung@emmaworks.store', 'HR');
      own = await submitted(hr, { phone: '0908888888' });
    });

    it('when Chi’s request is sent, then only Dũng gets an email', () => {
      expect(world.mail.sent.map(({ to }) => to)).toEqual(['dung@emmaworks.store']);
    });

    it('when Chi approves her own request, then it is refused', async () => {
      const response = await decide(hr, own.id, 'approve').expect(422);

      expect(readError(response).code).toBe('EMPLOYEES_CHANGE_REQUEST_OWN');
    });

    it('when Chi lists pending requests, then she cannot decide on her own', async () => {
      const pending = await listPending(hr);

      expect(pending[0].canDecide).toBe(false);
    });

    it('when Dũng approves it, then it is approved', async () => {
      await decide(dung, own.id, 'approve').expect(200);
    });
  });

  describe('given An has no pending request', () => {
    it('when An asks to change his contract, then it is refused', async () => {
      const response = await submit(an, { contractType: 'INDEFINITE_TERM' }).expect(422);

      expect(readError(response).code).toBe('EMPLOYEES_CHANGE_REQUEST_CONTRACT_HR_ONLY');
    });
  });
});

describe('AC-4.09 HR users and the requester get emails in their own language', () => {
  describe('given Chi reads Vietnamese and Bình, another HR user, reads English', () => {
    beforeEach(async () => {
      const binhId = await world.addEmployee({
        code: 'NV101',
        fullName: 'Lê Văn Bình',
        workEmail: 'binh@emmaworks.store',
      });
      const binh = await world.addActor('binh@emmaworks.store', 'HR', binhId);
      await world.prisma.userAccount.update({
        where: { id: binh.accountId },
        data: { language: 'EN' },
      });
    });

    it('when An asks to change his phone, then each HR user gets an email in their language', async () => {
      await submitted(an, { phone: '0901234567' });

      const byRecipient = new Map(world.mail.sent.map((mail) => [mail.to, mail]));
      expect([...byRecipient.keys()].sort()).toEqual([
        'binh@emmaworks.store',
        'chi@emmaworks.store',
      ]);
      expect(byRecipient.get('chi@emmaworks.store')).toMatchObject({
        subject: 'Yêu cầu thay đổi hồ sơ của Nguyễn Văn An',
        text: expect.stringContaining('Số điện thoại'),
      });
      expect(byRecipient.get('binh@emmaworks.store')).toMatchObject({
        subject: 'Profile change request from Nguyễn Văn An',
        text: expect.stringContaining('Phone'),
      });
    });

    it('when HR rejects An’s request, then An gets one email in English with the reason', async () => {
      const request = await submitted(an, { phone: '0901234567' });
      world.mail.reset();

      await decide(hr, request.id, 'reject', { reason: 'Wrong number' }).expect(200);

      expect(world.mail.sent).toHaveLength(1);
      expect(world.mail.sent[0]).toMatchObject({
        to: 'an@emmaworks.store',
        subject: 'Your profile change request was rejected',
      });
      expect(world.mail.sent[0].text).toContain('Reason: Wrong number');
    });
  });

  describe('given the email fails', () => {
    beforeEach(() => {
      world.mail.failNext = true;
    });

    it('when An asks for a change, then the request is kept', async () => {
      await submit(an, { phone: '0901234567' }).expect(201);

      expect(await world.prisma.profileChangeRequest.count()).toBe(1);
    });
  });
});
