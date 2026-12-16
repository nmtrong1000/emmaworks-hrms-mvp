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

const world = new TestWorld();
let hr: Actor;
let hrEmployeeId: string;
let employeeId: string;

beforeAll(() => world.start());
afterAll(() => world.stop());

beforeEach(async () => {
  await world.reset();
  world.setNow('2027-03-10T09:00:00+07:00');
  hrEmployeeId = await world.addEmployee({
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

function saveDocument(actor: Actor, id: string, uploadKey: string, fileName: string) {
  return world
    .http()
    .post(`/employees/${id}/documents`)
    .set('Authorization', actor.token)
    .send({ uploadKey, type: 'LABOUR_CONTRACT', fileName });
}

async function uploadDocument(
  actor: Actor,
  id: string,
  fileName = 'hop-dong.pdf',
  sizeBytes = 2 * MB,
): Promise<Document> {
  const form = await requestUpload(actor, id, fileName, 'application/pdf').expect(201);
  const { uploadKey } = readData<Upload>(form);
  world.files.upload(uploadKey, { sizeBytes, contentType: 'application/pdf' });
  return readData<Document>(await saveDocument(actor, id, uploadKey, fileName).expect(201));
}

function deleteDocument(actor: Actor, documentId: string) {
  return world
    .http()
    .delete(`/employees/${employeeId}/documents/${documentId}`)
    .set('Authorization', actor.token);
}

describe('AC-4.01 HR keeps documents on a profile', () => {
  describe('given An has no documents', () => {
    it('when HR uploads a 2 MB contract for An, then it is stored under his profile', async () => {
      const document = await uploadDocument(hr, employeeId);

      expect(document).toMatchObject({ fileName: 'hop-dong.pdf', sizeBytes: 2 * MB });
      expect([...world.files.files.keys()]).toEqual([`employees/${employeeId}/${document.id}`]);
    });

    it('when HR uploads a file of exactly 10 MB, then it is accepted', async () => {
      const document = await uploadDocument(hr, employeeId, 'scan.pdf', 10 * MB);

      expect(document.sizeBytes).toBe(10 * MB);
    });

    it('when HR uploads a 12 MB PDF, then S3 refuses it and it is not saved', async () => {
      const form = await requestUpload(hr, employeeId, 'big.pdf', 'application/pdf').expect(201);
      const { uploadKey } = readData<Upload>(form);

      const stored = world.files.upload(uploadKey, {
        sizeBytes: 12 * MB,
        contentType: 'application/pdf',
      });

      expect(stored).toBe(false);
      const response = await saveDocument(hr, employeeId, uploadKey, 'big.pdf').expect(422);
      expect(readError(response).code).toBe('EMPLOYEES_DOCUMENT_INVALID');
    });

    it.each([
      ['a .zip file', 'tai-lieu.zip', 'application/zip', 400],
      ['a PNG name with a PDF type', 'anh.png', 'application/pdf', 422],
    ])('when HR uploads %s, then it is refused', async (_case, fileName, contentType, status) => {
      await requestUpload(hr, employeeId, fileName, contentType).expect(status);
    });
  });

  describe('given a stored file is 1 byte over 10 MB', () => {
    let uploadKey: string;

    beforeEach(async () => {
      const form = await requestUpload(hr, employeeId, 'big.pdf', 'application/pdf').expect(201);
      ({ uploadKey } = readData<Upload>(form));
      world.files.files.set(uploadKey, { sizeBytes: 10 * MB + 1, contentType: 'application/pdf' });
    });

    it('when HR saves it, then it is refused and the file is removed', async () => {
      await saveDocument(hr, employeeId, uploadKey, 'big.pdf').expect(422);

      expect(world.files.files.size).toBe(0);
    });
  });

  describe('given An has a contract on his profile', () => {
    let document: Document;
    let an: Actor;

    beforeEach(async () => {
      document = await uploadDocument(hr, employeeId);
      an = await world.addActor('an@emmaworks.store', 'EMPLOYEE', employeeId);
    });

    it('when An lists his documents, then he sees it', async () => {
      const response = await world
        .http()
        .get('/me/documents')
        .set('Authorization', an.token)
        .expect(200);

      expect(readData<Document[]>(response).map(({ id }) => id)).toEqual([document.id]);
    });

    it('when An downloads it, then the link points to its file', async () => {
      const response = await world
        .http()
        .get(`/me/documents/${document.id}/download-url`)
        .set('Authorization', an.token)
        .expect(200);

      expect(readData<{ url: string }>(response).url).toContain(
        `employees/${employeeId}/${document.id}`,
      );
    });

    it('when An uploads a document, then it is forbidden', async () => {
      await requestUpload(an, employeeId, 'cv.pdf', 'application/pdf').expect(403);
    });

    it('when An deletes it, then it is forbidden', async () => {
      await deleteDocument(an, document.id).expect(403);
    });

    it('when HR deletes it, then the record and the file are gone and the audit log has both steps', async () => {
      await deleteDocument(hr, document.id).expect(204);

      expect(world.files.files.size).toBe(0);
      expect(await world.prisma.employeeDocument.count()).toBe(0);
      const audit = await world.prisma.auditLogEntry.findMany({
        where: { entityType: 'EMPLOYEE_DOCUMENT' },
        select: { action: true },
        orderBy: { createdAt: 'asc' },
      });
      expect(audit.map(({ action }) => action)).toEqual(['CREATE', 'DELETE']);
    });
  });

  describe('given An has a contract and S3 will fail to delete it', () => {
    let document: Document;

    beforeEach(async () => {
      document = await uploadDocument(hr, employeeId);
      world.files.failNextDelete = true;
    });

    it('when HR deletes it, then the document and file stay', async () => {
      await deleteDocument(hr, document.id).expect(500);

      expect(await world.prisma.employeeDocument.count()).toBe(1);
      expect(world.files.files.size).toBe(1);
    });
  });

  describe('given a delete of An’s contract failed once', () => {
    let document: Document;

    beforeEach(async () => {
      document = await uploadDocument(hr, employeeId);
      world.files.failNextDelete = true;
      await deleteDocument(hr, document.id).expect(500);
    });

    it('when HR deletes it again, then both are gone', async () => {
      await deleteDocument(hr, document.id).expect(204);

      expect(await world.prisma.employeeDocument.count()).toBe(0);
      expect(world.files.files.size).toBe(0);
    });
  });

  describe('given An has a contract and no account', () => {
    beforeEach(async () => {
      await uploadDocument(hr, employeeId);
    });

    it('when HR deletes his profile, then his files are deleted', async () => {
      await world
        .http()
        .delete(`/employees/${employeeId}`)
        .set('Authorization', hr.token)
        .expect(204);

      expect(world.files.files.size).toBe(0);
    });
  });

  describe('given Chi is the only active HR user', () => {
    it('when Chi opens her profile, then she can manage her own documents', async () => {
      const response = await world
        .http()
        .get('/me/profile')
        .set('Authorization', hr.token)
        .expect(200);

      expect(readData<{ canManageDocuments: boolean }>(response).canManageDocuments).toBe(true);
    });

    it('when Chi uploads her own document, then it is saved', async () => {
      const document = await uploadDocument(hr, hrEmployeeId);

      expect(document.fileName).toBe('hop-dong.pdf');
    });
  });

  describe('given Dũng is another active HR user', () => {
    beforeEach(async () => {
      await world.addActor('dung@emmaworks.store', 'HR');
    });

    it('when Chi uploads her own document, then it is refused', async () => {
      const response = await requestUpload(hr, hrEmployeeId, 'cv.pdf', 'application/pdf').expect(
        422,
      );

      expect(readError(response).code).toBe('EMPLOYEES_OWN_DOCUMENTS');
    });
  });
});

describe('AC-4.02 document links expire after 5 minutes', () => {
  describe('given An has no documents', () => {
    it('when HR asks for an upload form, then it expires in 5 minutes', async () => {
      const response = await requestUpload(
        hr,
        employeeId,
        'hop-dong.pdf',
        'application/pdf',
      ).expect(201);

      expect(Date.parse(readData<Upload>(response).expiresAt) - Date.now()).toBe(300_000);
    });
  });

  describe('given An has a contract', () => {
    let document: Document;

    beforeEach(async () => {
      document = await uploadDocument(hr, employeeId);
    });

    it('when HR asks for a download link, then it expires in 5 minutes', async () => {
      const response = await world
        .http()
        .get(`/employees/${employeeId}/documents/${document.id}/download-url`)
        .set('Authorization', hr.token)
        .expect(200);

      expect(Date.parse(readData<{ expiresAt: string }>(response).expiresAt) - Date.now()).toBe(
        300_000,
      );
    });
  });
});
