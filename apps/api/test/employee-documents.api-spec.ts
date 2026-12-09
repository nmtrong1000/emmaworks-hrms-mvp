import { type Actor, TestWorld, readData, readError } from './support/world';

const MB = 1024 * 1024;

interface Upload {
  uploadKey: string;
  expiresAt: string;
}

interface Document {
  id: string;
  fileName: string;
  sizeBytes: number;
}

// Needs the local PostgreSQL: docker compose up -d. Settings come from the environment (.env.example).
describe('employee documents', () => {
  const world = new TestWorld();
  let hr: Actor;
  let employeeId: string;

  beforeAll(() => world.start());
  afterAll(() => world.stop());

  beforeEach(async () => {
    await world.reset();
    const hrEmployeeId = await world.addEmployee({
      code: 'NV100',
      fullName: 'Trần Thị Chi',
      workEmail: 'chi@emmaworks.store',
    });
    hr = await world.addActor('chi@emmaworks.store', 'HR', hrEmployeeId);
    employeeId = await world.addEmployee({
      code: 'NV001',
      fullName: 'Nguyễn Văn An',
      workEmail: 'an@emmaworks.store',
    });
  });

  function requestUpload(actor: Actor, id: string, fileName: string, contentType: string) {
    return world
      .http()
      .post(`/employees/${id}/document-uploads`)
      .set('Authorization', actor.token)
      .send({ fileName, contentType });
  }

  /** The three steps of an upload: form, file to S3, document on the profile. */
  async function uploadDocument(
    actor: Actor,
    id: string,
    fileName = 'hop-dong.pdf',
    sizeBytes = 2 * MB,
  ): Promise<Document> {
    const form = await requestUpload(actor, id, fileName, 'application/pdf').expect(201);
    const { uploadKey } = readData<Upload>(form);
    expect(world.files.upload(uploadKey, { sizeBytes, contentType: 'application/pdf' })).toBe(true);
    const response = await world
      .http()
      .post(`/employees/${id}/documents`)
      .set('Authorization', actor.token)
      .send({ uploadKey, type: 'LABOUR_CONTRACT', fileName })
      .expect(201);
    return readData<Document>(response);
  }

  it('AC-4.01 HR uploads a document and the employee downloads it', async () => {
    const document = await uploadDocument(hr, employeeId);
    expect(document).toMatchObject({ fileName: 'hop-dong.pdf', sizeBytes: 2 * MB });
    expect([...world.files.files.keys()]).toEqual([`employees/${employeeId}/${document.id}`]);

    const an = await world.addActor('an@emmaworks.store', 'EMPLOYEE', employeeId);
    const list = await world.http().get('/me/documents').set('Authorization', an.token).expect(200);
    expect(readData<Document[]>(list).map(({ id }) => id)).toEqual([document.id]);
    const link = await world
      .http()
      .get(`/me/documents/${document.id}/download-url`)
      .set('Authorization', an.token)
      .expect(200);
    expect(readData<{ url: string }>(link).url).toContain(`employees/${employeeId}/${document.id}`);

    await requestUpload(an, employeeId, 'cv.pdf', 'application/pdf').expect(403);
    await world
      .http()
      .delete(`/employees/${employeeId}/documents/${document.id}`)
      .set('Authorization', an.token)
      .expect(403);
  });

  it('AC-4.01 HR deletes a document and its file', async () => {
    const document = await uploadDocument(hr, employeeId);

    await world
      .http()
      .delete(`/employees/${employeeId}/documents/${document.id}`)
      .set('Authorization', hr.token)
      .expect(204);

    expect(world.files.files.size).toBe(0);
    expect(await world.prisma.employeeDocument.count()).toBe(0);
    const audit = await world.prisma.auditLogEntry.findMany({
      where: { entityType: 'EMPLOYEE_DOCUMENT' },
      select: { action: true },
      orderBy: { createdAt: 'asc' },
    });
    expect(audit.map(({ action }) => action)).toEqual(['CREATE', 'DELETE']);
  });

  it('AC-4.01 keeps the document when its file cannot be deleted, to try again', async () => {
    const document = await uploadDocument(hr, employeeId);
    world.files.failNextDelete = true;

    await world
      .http()
      .delete(`/employees/${employeeId}/documents/${document.id}`)
      .set('Authorization', hr.token)
      .expect(500);
    expect(await world.prisma.employeeDocument.count()).toBe(1);
    expect(world.files.files.size).toBe(1);

    await world
      .http()
      .delete(`/employees/${employeeId}/documents/${document.id}`)
      .set('Authorization', hr.token)
      .expect(204);
    expect(await world.prisma.employeeDocument.count()).toBe(0);
    expect(world.files.files.size).toBe(0);
  });

  it('AC-4.01 refuses a 12 MB PDF', async () => {
    const form = await requestUpload(hr, employeeId, 'big.pdf', 'application/pdf').expect(201);
    const { uploadKey } = readData<Upload>(form);

    // S3 refuses the file, by the form's content-length-range.
    expect(
      world.files.upload(uploadKey, { sizeBytes: 12 * MB, contentType: 'application/pdf' }),
    ).toBe(false);
    const response = await world
      .http()
      .post(`/employees/${employeeId}/documents`)
      .set('Authorization', hr.token)
      .send({ uploadKey, type: 'OTHER', fileName: 'big.pdf' })
      .expect(422);
    expect(readError(response).code).toBe('EMPLOYEES_DOCUMENT_INVALID');
  });

  it('AC-4.01 accepts a file of exactly 10 MB', async () => {
    const document = await uploadDocument(hr, employeeId, 'scan.pdf', 10 * MB);

    expect(document.sizeBytes).toBe(10 * MB);
  });

  it('AC-4.01 checks the stored file again before it goes on the profile', async () => {
    const form = await requestUpload(hr, employeeId, 'big.pdf', 'application/pdf').expect(201);
    const { uploadKey } = readData<Upload>(form);
    world.files.files.set(uploadKey, { sizeBytes: 10 * MB + 1, contentType: 'application/pdf' });

    await world
      .http()
      .post(`/employees/${employeeId}/documents`)
      .set('Authorization', hr.token)
      .send({ uploadKey, type: 'OTHER', fileName: 'big.pdf' })
      .expect(422);
    expect(world.files.files.size).toBe(0);
  });

  it.each([
    ['a .zip file', 'tai-lieu.zip', 'application/zip', 400],
    ['a name that does not fit the type', 'anh.png', 'application/pdf', 422],
  ])('AC-4.01 refuses %s', async (_case, fileName, contentType, status) => {
    await requestUpload(hr, employeeId, fileName, contentType).expect(status);
  });

  it('AC-4.02 gives links that work for 5 minutes', async () => {
    const before = Date.now();
    const form = await requestUpload(hr, employeeId, 'hop-dong.pdf', 'application/pdf').expect(201);
    const document = await uploadDocument(hr, employeeId);
    const link = await world
      .http()
      .get(`/employees/${employeeId}/documents/${document.id}/download-url`)
      .set('Authorization', hr.token)
      .expect(200);

    for (const { expiresAt } of [readData<Upload>(form), readData<{ expiresAt: string }>(link)]) {
      const validFor = Date.parse(expiresAt) - before;
      expect(validFor).toBeGreaterThan(290_000);
      expect(validFor).toBeLessThanOrEqual(305_000);
    }
  });

  it('AC-4.01 HR manages their own documents only as the only active HR user', async () => {
    const ownId =
      (await world.prisma.userAccount.findUniqueOrThrow({ where: { id: hr.accountId } }))
        .employeeId ?? '';

    const own = await world.http().get('/me/profile').set('Authorization', hr.token).expect(200);
    expect(readData<{ canManageDocuments: boolean }>(own).canManageDocuments).toBe(true);
    await uploadDocument(hr, ownId);

    await world.addActor('dung@emmaworks.store', 'HR');
    const response = await requestUpload(hr, ownId, 'cv.pdf', 'application/pdf').expect(422);
    expect(readError(response).code).toBe('EMPLOYEES_OWN_DOCUMENTS');
  });

  it('AC-4.01 deleting a profile deletes its files', async () => {
    await uploadDocument(hr, employeeId);

    await world
      .http()
      .delete(`/employees/${employeeId}`)
      .set('Authorization', hr.token)
      .expect(204);

    expect(world.files.files.size).toBe(0);
  });
});
