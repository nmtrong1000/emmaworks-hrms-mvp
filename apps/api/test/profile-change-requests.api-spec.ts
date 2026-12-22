import { randomUUID } from 'node:crypto';
import { type Actor, TestWorld, readData, readError } from './support/world';

interface ChangeRequest {
  id: string;
  status: string;
  changes: { field: string; currentValue: string | null; proposedValue: string | null }[];
  rejectionReason: string | null;
  selfApproved: boolean;
  canDecide: boolean;
  documents: { id: string; action: string; type: string; fileName: string; sizeBytes: number }[];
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

describe('AC-4.07 an HR request is decided by a Manager', () => {
  describe('given Hùng is the Manager', () => {
    let hung: Actor;

    beforeEach(async () => {
      hung = await world.addActor('hung@emmaworks.store', 'MANAGER');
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

    it('when Hùng approves her contract change, then her profile has the new contract', async () => {
      const own = await submitted(hr, {
        startDate: '2027-02-01',
        contractType: 'INDEFINITE_TERM',
        officialStartDate: '2027-04-01',
      });

      await decide(hung, own.id, 'approve').expect(200);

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

  describe('given Chi has an official start', () => {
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

  describe('given An has no pending request', () => {
    it('when An asks to change his contract, then it is refused', async () => {
      const response = await submit(an, { contractType: 'INDEFINITE_TERM' }).expect(422);

      expect(readError(response).code).toBe('EMPLOYEES_CHANGE_REQUEST_FIELD_NOT_ALLOWED');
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

describe('AC-18.10 an HR user or a Manager changes their own profile and shift by a request', () => {
  let hung: Actor;
  let departmentId: string;
  let lateShiftId: string;

  beforeEach(async () => {
    world.setNow('2027-02-01T09:00:00+07:00');
    hung = await world.addActor('hung@emmaworks.store', 'MANAGER');
    departmentId = await world.addDepartment('Hành chính');
    const shiftId = await world.addShift('Ca sáng');
    lateShiftId = await world.addShift('Ca 9 giờ', '09:00', '18:00');
    await world.prisma.shiftAssignment.create({
      data: {
        employeeId: hrEmployeeId,
        shiftId,
        effectiveFrom: new Date('2026-01-05T00:00:00.000Z'),
      },
    });
  });

  function readProfile() {
    return world.prisma.employee.findUniqueOrThrow({
      where: { id: hrEmployeeId },
      include: { shiftAssignments: { orderBy: { effectiveFrom: 'asc' } } },
    });
  }

  describe('given Chi has no pending request', () => {
    it('when she asks for a department and a shift, then the request names the old and new ones', async () => {
      const own = await submitted(hr, {
        departmentId,
        shift: { shiftId: lateShiftId, effectiveFrom: '2027-03-01' },
      });

      expect(own.changes).toEqual([
        { field: 'departmentId', currentValue: 'D-NV100', proposedValue: 'Hành chính' },
        { field: 'shiftId', currentValue: 'Ca sáng', proposedValue: 'Ca 9 giờ' },
        { field: 'shiftEffectiveFrom', currentValue: null, proposedValue: '2027-03-01' },
      ]);
    });

    it('when she asks for a department and a shift, then her profile stays the same', async () => {
      const before = await readProfile();

      await submitted(hr, {
        departmentId,
        shift: { shiftId: lateShiftId, effectiveFrom: '2027-03-01' },
      });

      expect(await readProfile()).toEqual(before);
    });

    it('when she asks for the shift she has, then the request is empty', async () => {
      const shift = (await readProfile()).shiftAssignments[0];

      const response = await submit(hr, {
        shift: { shiftId: shift.shiftId, effectiveFrom: '2027-03-01' },
      }).expect(422);

      expect(readError(response).code).toBe('EMPLOYEES_CHANGE_REQUEST_EMPTY');
    });

    it('when she asks for a shift from yesterday, then it is refused', async () => {
      const response = await submit(hr, {
        shift: { shiftId: lateShiftId, effectiveFrom: '2027-01-31' },
      }).expect(422);

      expect(readError(response).code).toBe('EMPLOYEES_SHIFT_DATE_IN_PAST');
    });

    it.each([
      ['the code of An', { code: 'NV001' }, 409],
      ['the email of An', { workEmail: 'an@emmaworks.store' }, 409],
      ['a department that does not exist', { departmentId: randomUUID() }, 404],
      ['a position that does not exist', { positionId: randomUUID() }, 404],
      [
        'a shift that does not exist',
        { shift: { shiftId: randomUUID(), effectiveFrom: '2027-03-01' } },
        404,
      ],
      ['no name', { fullName: null }, 400],
    ])('when she asks for %s, then it is refused', async (_case, body, status) => {
      await submit(hr, body).expect(status);

      expect(await world.prisma.profileChangeRequest.count()).toBe(0);
    });

    it('when she asks for a new name, then Hùng gets an email that says so', async () => {
      await submitted(hr, { fullName: 'Trần Thị Kim Chi' });

      expect(world.mail.sent.map(({ to }) => to)).toEqual(['hung@emmaworks.store']);
      expect(world.mail.sent[0].text).toContain('Họ và tên');
    });
  });

  describe('given Chi asked for a department and the 09:00 shift from 2027-03-01', () => {
    let own: ChangeRequest;

    beforeEach(async () => {
      own = await submitted(hr, {
        departmentId,
        shift: { shiftId: lateShiftId, effectiveFrom: '2027-03-01' },
      });
    });

    it('when Hùng approves, then she has the department and the shift from 2027-03-01', async () => {
      await decide(hung, own.id, 'approve').expect(200);

      const profile = await readProfile();
      expect(profile.departmentId).toBe(departmentId);
      expect(profile.shiftAssignments.at(-1)).toMatchObject({
        shiftId: lateShiftId,
        effectiveFrom: new Date('2027-03-01T00:00:00.000Z'),
      });
    });

    it('when Hùng approves on 2027-03-04, then the shift starts on that day', async () => {
      world.setNow('2027-03-04T09:00:00+07:00');

      await decide(hung, own.id, 'approve').expect(200);

      expect((await readProfile()).shiftAssignments.at(-1)).toMatchObject({
        shiftId: lateShiftId,
        effectiveFrom: new Date('2027-03-04T00:00:00.000Z'),
      });
    });

    it('when Hùng rejects, then her profile stays the same', async () => {
      const before = await readProfile();

      await decide(hung, own.id, 'reject', { reason: 'Chưa có chỗ' }).expect(200);

      expect(await readProfile()).toEqual(before);
    });
  });

  describe('given Chi asked for a new code and work email', () => {
    let own: ChangeRequest;

    beforeEach(async () => {
      own = await submitted(hr, { code: 'NV200', workEmail: 'kimchi@emmaworks.store' });
    });

    it('when Hùng approves, then she logs in with the new email', async () => {
      await decide(hung, own.id, 'approve').expect(200);

      expect(await readProfile()).toMatchObject({
        code: 'NV200',
        workEmail: 'kimchi@emmaworks.store',
      });
      expect(world.directory.findByEmail('kimchi@emmaworks.store')?.role).toBe('HR');
    });

    it('when the code was taken since, then the approval is refused and nothing changes', async () => {
      await world.addEmployee({
        code: 'NV200',
        fullName: 'Lê Bình',
        workEmail: 'b@emmaworks.store',
      });

      await decide(hung, own.id, 'approve').expect(409);

      expect((await readProfile()).workEmail).toBe('chi@emmaworks.store');
      expect(world.directory.findByEmail('chi@emmaworks.store')?.role).toBe('HR');
    });
  });

  describe('given Chi asked for a new work email and a contract from 2027-03-01', () => {
    it('when her start date is later since, then the approval is refused and her login stays', async () => {
      const own = await submitted(hr, {
        workEmail: 'kimchi@emmaworks.store',
        contractType: 'INDEFINITE_TERM',
        officialStartDate: '2027-03-01',
      });
      await world.prisma.employee.update({
        where: { id: hrEmployeeId },
        data: { startDate: new Date('2027-04-01T00:00:00.000Z') },
      });

      const response = await decide(hung, own.id, 'approve').expect(422);

      expect(readError(response).code).toBe('EMPLOYEES_OFFICIAL_START_BEFORE_START');
      expect(world.directory.findByEmail('chi@emmaworks.store')?.role).toBe('HR');
    });
  });

  describe('given An is an Employee', () => {
    it('when An asks for a new department, then it is refused', async () => {
      const response = await submit(an, { departmentId }).expect(422);

      expect(readError(response).code).toBe('EMPLOYEES_CHANGE_REQUEST_FIELD_NOT_ALLOWED');
    });
  });
});

describe('AC-18.11 an HR user or a Manager changes their own documents by a request', () => {
  const PDF = 'application/pdf';
  let hung: Actor;
  let oldCopyId: string;

  beforeEach(async () => {
    hung = await world.addActor('hung@emmaworks.store', 'MANAGER');
    const oldCopy = await world.prisma.employeeDocument.create({
      data: {
        employeeId: hrEmployeeId,
        type: 'ID_CARD_COPY',
        fileName: 'cccd-cu.pdf',
        contentType: PDF,
        sizeBytes: 1000,
      },
    });
    oldCopyId = oldCopy.id;
    world.files.files.set(`employees/${hrEmployeeId}/${oldCopyId}`, {
      sizeBytes: 1000,
      contentType: PDF,
    });
  });

  function requestUpload(actor: Actor) {
    return world
      .http()
      .post('/me/document-uploads')
      .set('Authorization', actor.token)
      .send({ fileName: 'cccd-moi.pdf', contentType: PDF });
  }

  async function uploadFile(): Promise<string> {
    const { uploadKey } = readData<{ uploadKey: string }>(await requestUpload(hr).expect(201));
    world.files.upload(uploadKey, { sizeBytes: 2000, contentType: PDF });
    return uploadKey;
  }

  async function listDocumentNames(): Promise<string[]> {
    const documents = await world.prisma.employeeDocument.findMany({
      where: { employeeId: hrEmployeeId },
    });
    return documents.map(({ fileName }) => fileName);
  }

  async function replaceCopy(): Promise<ChangeRequest> {
    return submitted(hr, {
      addDocuments: [
        { uploadKey: await uploadFile(), type: 'ID_CARD_COPY', fileName: 'cccd-moi.pdf' },
      ],
      deleteDocumentIds: [oldCopyId],
    });
  }

  function getLink(actor: Actor, base: string, request: ChangeRequest, index = 0) {
    return world
      .http()
      .get(`${base}/${request.id}/documents/${request.documents[index].id}/download-url`)
      .set('Authorization', actor.token);
  }

  describe('given Chi has an old ID copy and no pending request', () => {
    it('when she asks to replace it, then the request lists both and her profile keeps the old one', async () => {
      const own = await replaceCopy();

      expect(own.documents.map(({ action, fileName }) => [action, fileName])).toEqual([
        ['ADD', 'cccd-moi.pdf'],
        ['DELETE', 'cccd-cu.pdf'],
      ]);
      expect(await listDocumentNames()).toEqual(['cccd-cu.pdf']);
    });

    it('when she sends a key without a file, then it is refused', async () => {
      const response = await submit(hr, {
        addDocuments: [
          { uploadKey: `uploads/${randomUUID()}`, type: 'OTHER', fileName: 'khac.pdf' },
        ],
      }).expect(422);

      expect(readError(response).code).toBe('EMPLOYEES_DOCUMENT_INVALID');
    });

    it('when the second file is missing, then the first is not kept', async () => {
      await submit(hr, {
        addDocuments: [
          { uploadKey: await uploadFile(), type: 'OTHER', fileName: 'mot.pdf' },
          { uploadKey: `uploads/${randomUUID()}`, type: 'OTHER', fileName: 'hai.pdf' },
        ],
      }).expect(422);

      expect([...world.files.files.keys()]).toEqual([`employees/${hrEmployeeId}/${oldCopyId}`]);
    });

    it('when she asks to delete a document of An, then it is not found', async () => {
      const other = await world.prisma.employeeDocument.create({
        data: {
          employeeId: anEmployeeId,
          type: 'OTHER',
          fileName: 'an.pdf',
          contentType: PDF,
          sizeBytes: 1000,
        },
      });

      await submit(hr, { deleteDocumentIds: [other.id] }).expect(404);
    });
  });

  describe('given Chi asked to replace her ID copy', () => {
    let own: ChangeRequest;

    beforeEach(async () => {
      own = await replaceCopy();
    });

    it('when Hùng approves, then her profile has only the new copy and its file', async () => {
      await decide(hung, own.id, 'approve').expect(200);

      expect(await listDocumentNames()).toEqual(['cccd-moi.pdf']);
      const document = await world.prisma.employeeDocument.findFirstOrThrow();
      expect([...world.files.files.keys()]).toEqual([`employees/${hrEmployeeId}/${document.id}`]);
    });

    it('when Hùng approves, then the audit log has the added and the deleted document', async () => {
      await decide(hung, own.id, 'approve').expect(200);

      const entries = await world.prisma.auditLogEntry.findMany({
        where: { entityType: 'EMPLOYEE_DOCUMENT', actorAccountId: hung.accountId },
      });
      expect(entries.map(({ action }) => action).sort()).toEqual(['CREATE', 'DELETE']);
    });

    it('when Hùng rejects, then her profile and the files have only the old copy', async () => {
      await decide(hung, own.id, 'reject', { reason: 'Ảnh mờ' }).expect(200);

      expect(await listDocumentNames()).toEqual(['cccd-cu.pdf']);
      expect([...world.files.files.keys()]).toEqual([`employees/${hrEmployeeId}/${oldCopyId}`]);
    });

    it('when Chi cancels it, then the new file is deleted', async () => {
      await world
        .http()
        .post(`/me/profile-change-requests/${own.id}/cancel`)
        .set('Authorization', hr.token)
        .expect(200);

      expect([...world.files.files.keys()]).toEqual([`employees/${hrEmployeeId}/${oldCopyId}`]);
    });

    it('when the old copy was deleted since, then the approval is refused', async () => {
      await world.prisma.employeeDocument.delete({ where: { id: oldCopyId } });

      const response = await decide(hung, own.id, 'approve').expect(422);

      expect(readError(response).code).toBe('EMPLOYEES_CHANGE_REQUEST_DOCUMENT_GONE');
      expect(await listDocumentNames()).toEqual([]);
    });

    it.each([
      ['the new file', 0],
      ['the old file', 1],
    ])('when Hùng opens %s, then the link points to it', async (_case, index) => {
      const response = await getLink(hung, '/employees/profile-change-requests', own, index).expect(
        200,
      );

      const key = index === 0 ? own.documents[0].id : oldCopyId;
      expect(readData<{ url: string }>(response).url).toContain(`employees/${hrEmployeeId}/${key}`);
    });

    it('when Chi opens the new file, then the link points to it', async () => {
      const response = await getLink(hr, '/me/profile-change-requests', own).expect(200);

      expect(readData<{ url: string }>(response).url).toContain(own.documents[0].id);
    });

    it('when another HR user opens it as their own, then it is not found', async () => {
      const lanId = await world.addEmployee({
        code: 'NV102',
        fullName: 'Lê Thị Lan',
        workEmail: 'lan@emmaworks.store',
      });
      const lan = await world.addActor('lan@emmaworks.store', 'HR', lanId);

      await getLink(lan, '/me/profile-change-requests', own).expect(404);
    });

    it('when the request was rejected, then the new file has no link', async () => {
      await decide(hung, own.id, 'reject', { reason: 'Ảnh mờ' }).expect(200);

      await getLink(hung, '/employees/profile-change-requests', own).expect(404);
    });
  });

  describe('given An is an Employee', () => {
    it('when An asks to add a document, then it is refused', async () => {
      const response = await submit(an, {
        addDocuments: [
          { uploadKey: `uploads/${randomUUID()}`, type: 'OTHER', fileName: 'khac.pdf' },
        ],
      }).expect(422);

      expect(readError(response).code).toBe('EMPLOYEES_CHANGE_REQUEST_FIELD_NOT_ALLOWED');
    });

    it('when An asks for an upload form, then it is forbidden', async () => {
      await requestUpload(an).expect(403);
    });
  });
});
