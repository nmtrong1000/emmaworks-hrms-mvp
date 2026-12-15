import { type Actor, TestWorld, readData, readError } from './support/world';

interface ChangeRequest {
  id: string;
  status: string;
  changes: { field: string; currentValue: string | null; proposedValue: string | null }[];
  rejectionReason: string | null;
  selfApproved: boolean;
  canDecide: boolean;
}

// Needs the local PostgreSQL: docker compose up -d. Settings come from the environment (.env.example).
describe('profile change requests', () => {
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
      .post(`/profile-change-requests/${id}/${action}`)
      .set('Authorization', actor.token)
      .send(body);
  }

  it('AC-4.05 an employee submits a request, sees it pending and cancels it', async () => {
    const request = await submitted(an, { phone: '0901234567', bankName: 'Vietcombank' });
    expect(request).toMatchObject({ status: 'PENDING', canDecide: false });
    expect(request.changes).toEqual([
      { field: 'phone', currentValue: null, proposedValue: '0901234567' },
      { field: 'bankName', currentValue: null, proposedValue: 'Vietcombank' },
    ]);

    const second = await submit(an, { address: 'Hà Nội' }).expect(422);
    expect(readError(second).code).toBe('EMPLOYEES_CHANGE_REQUEST_PENDING_EXISTS');

    const own = await world
      .http()
      .get('/me/profile-change-requests')
      .set('Authorization', an.token)
      .expect(200);
    expect(readData<ChangeRequest[]>(own).map(({ status }) => status)).toEqual(['PENDING']);

    const cancelled = await world
      .http()
      .post(`/me/profile-change-requests/${request.id}/cancel`)
      .set('Authorization', an.token)
      .expect(200);
    expect(readData<ChangeRequest>(cancelled).status).toBe('CANCELLED');
    await submit(an, { address: 'Hà Nội' }).expect(201);
  });

  it('AC-4.05 refuses a request that changes nothing, or a national ID that does not fit', async () => {
    const empty = await submit(an, { phone: null }).expect(422);
    expect(readError(empty).code).toBe('EMPLOYEES_CHANGE_REQUEST_EMPTY');

    const mismatch = await submit(an, {
      dateOfBirth: '1995-04-12',
      gender: 'MALE',
      nationalIdNumber: '001195012345',
    }).expect(422);
    expect(readError(mismatch).code).toBe('EMPLOYEES_NATIONAL_ID_MISMATCH');
  });

  it('AC-4.06 HR approves and the values go on the profile at once', async () => {
    const request = await submitted(an, {
      dateOfBirth: '1995-04-12',
      gender: 'MALE',
      nationalIdNumber: '001095012345',
      bankAccountNumber: '0123456789',
    });
    const list = await world
      .http()
      .get('/profile-change-requests?status=PENDING')
      .set('Authorization', hr.token)
      .expect(200);
    expect(readData<ChangeRequest[]>(list)).toMatchObject([{ id: request.id, canDecide: true }]);

    const approved = await decide(hr, request.id, 'approve').expect(200);
    expect(readData<ChangeRequest>(approved)).toMatchObject({
      status: 'APPROVED',
      selfApproved: false,
    });

    const profile = await world
      .http()
      .get('/me/profile')
      .set('Authorization', an.token)
      .expect(200);
    expect(readData(profile)).toMatchObject({
      dateOfBirth: '1995-04-12',
      nationalIdNumber: '001095012345',
      bankAccountNumber: '0123456789',
    });
    const audit = await world.prisma.auditLogEntry.findFirstOrThrow({
      where: { entityType: 'EMPLOYEE', entityId: anEmployeeId },
    });
    expect(JSON.stringify(audit.changes)).toContain('********2345');
    expect(JSON.stringify(audit.changes)).not.toContain('001095012345');

    const again = await decide(hr, request.id, 'reject', { reason: 'late' }).expect(422);
    expect(readError(again).code).toBe('EMPLOYEES_CHANGE_REQUEST_NOT_PENDING');
  });

  it('AC-4.06 HR rejects with a reason and the profile stays', async () => {
    const request = await submitted(an, { phone: '0901234567' });

    await decide(hr, request.id, 'reject', {}).expect(400);
    await decide(hr, request.id, 'reject', { reason: 'x'.repeat(501) }).expect(400);
    const rejected = await decide(hr, request.id, 'reject', { reason: 'Số điện thoại sai' }).expect(
      200,
    );
    expect(readData<ChangeRequest>(rejected)).toMatchObject({
      status: 'REJECTED',
      rejectionReason: 'Số điện thoại sai',
    });
    const employee = await world.prisma.employee.findUniqueOrThrow({ where: { id: anEmployeeId } });
    expect(employee.phone).toBeNull();
  });

  it('AC-4.07 HR approves their own request only as the only active HR user', async () => {
    const own = await submitted(hr, { phone: '0907777777' });
    expect(world.mail.sent).toEqual([]);

    const approved = await decide(hr, own.id, 'approve').expect(200);
    expect(readData<ChangeRequest>(approved)).toMatchObject({
      status: 'APPROVED',
      selfApproved: true,
    });
    const audit = await world.prisma.auditLogEntry.findFirstOrThrow({
      where: { entityType: 'PROFILE_CHANGE_REQUEST', entityId: own.id, action: 'UPDATE' },
    });
    expect(audit.changes).toEqual(
      expect.arrayContaining([{ field: 'selfApproved', old: false, new: true }]),
    );

    const dung = await world.addActor('dung@emmaworks.store', 'HR');
    const next = await submitted(hr, { phone: '0908888888' });
    expect(world.mail.sent.map(({ to }) => to)).toEqual(['dung@emmaworks.store']);
    const refused = await decide(hr, next.id, 'approve').expect(422);
    expect(readError(refused).code).toBe('EMPLOYEES_CHANGE_REQUEST_OWN');
    const list = await world
      .http()
      .get('/profile-change-requests?status=PENDING')
      .set('Authorization', hr.token)
      .expect(200);
    expect(readData<ChangeRequest[]>(list)[0].canDecide).toBe(false);
    await decide(dung, next.id, 'approve').expect(200);
  });

  it('AC-4.07 HR asks to change their own contract and, as the only active HR user, approves it', async () => {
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

    await decide(hr, own.id, 'approve').expect(200);
    const profile = await world.prisma.employee.findUniqueOrThrow({ where: { id: hrEmployeeId } });
    expect(profile).toMatchObject({
      startDate: new Date('2027-02-01T00:00:00.000Z'),
      contractType: 'INDEFINITE_TERM',
      officialStartDate: new Date('2027-04-01T00:00:00.000Z'),
    });

    const ending = await world
      .http()
      .post('/me/profile-change-requests')
      .set('Authorization', an.token)
      .send({ contractType: 'INDEFINITE_TERM' })
      .expect(422);
    expect(readError(ending).code).toBe('EMPLOYEES_CHANGE_REQUEST_CONTRACT_HR_ONLY');
    const noOfficialStart = await world
      .http()
      .post('/me/profile-change-requests')
      .set('Authorization', hr.token)
      .send({ contractType: 'PROBATION' })
      .expect(422);
    expect(readError(noOfficialStart).code).toBe('EMPLOYEES_OFFICIAL_START_ON_PROBATION');
  });

  it('AC-4.09 emails the approving HR users on submit and the requester on the decision', async () => {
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

    const request = await submitted(an, { phone: '0901234567' });
    const byRecipient = new Map(world.mail.sent.map((mail) => [mail.to, mail]));
    expect([...byRecipient.keys()].sort()).toEqual(['binh@emmaworks.store', 'chi@emmaworks.store']);
    expect(byRecipient.get('chi@emmaworks.store')).toMatchObject({
      subject: 'Yêu cầu thay đổi hồ sơ của Nguyễn Văn An',
      text: expect.stringContaining('Số điện thoại'),
    });
    expect(byRecipient.get('binh@emmaworks.store')).toMatchObject({
      subject: 'Profile change request from Nguyễn Văn An',
      text: expect.stringContaining('Phone'),
    });

    world.mail.reset();
    await decide(hr, request.id, 'reject', { reason: 'Wrong number' }).expect(200);
    expect(world.mail.sent).toHaveLength(1);
    expect(world.mail.sent[0]).toMatchObject({
      to: 'an@emmaworks.store',
      subject: 'Your profile change request was rejected',
    });
    expect(world.mail.sent[0].text).toContain('Reason: Wrong number');
  });

  it('AC-4.09 a failed email leaves the request', async () => {
    world.mail.failNext = true;

    await submit(an, { phone: '0901234567' }).expect(201);

    expect(await world.prisma.profileChangeRequest.count()).toBe(1);
  });

  it('Admin has no profile and does not decide', async () => {
    const admin = await world.addActor('admin@emmaworks.store', 'ADMIN');
    const request = await submitted(an, { phone: '0901234567' });

    await submit(admin, { phone: '0901234567' }).expect(403);
    await decide(admin, request.id, 'approve').expect(403);
    await decide(an, request.id, 'approve').expect(403);
  });
});
