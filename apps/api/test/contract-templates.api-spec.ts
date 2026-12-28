import PizZip from 'pizzip';
import { DOCX, buildDocx, buildTemplate, readDocx } from './support/word-files';
import { type Actor, TestWorld, readData, readError } from './support/world';

interface Template {
  readonly kind: string;
  readonly file: { fileName: string; uploadedAt: string } | null;
}

interface UploadForm {
  readonly uploadKey: string;
  readonly fields: Record<string, string>;
}

const PATH = '/contracts/templates';
const MEGABYTE = 1024 * 1024;

const world = new TestWorld();
let admin: Actor;

beforeAll(() => world.start());
afterAll(() => world.stop());

beforeEach(async () => {
  await world.reset();
  admin = await world.addActor('owner@gmail.com', 'ADMIN');
});

function post(path: string, body: object = {}) {
  return world.http().post(path).set('Authorization', admin.token).send(body);
}

function get(path: string) {
  return world.http().get(path).set('Authorization', admin.token);
}

async function upload(content: Buffer, sizeBytes = content.length): Promise<string> {
  const response = await post('/contracts/template-uploads', { fileName: 'mau.docx' }).expect(201);
  const { uploadKey } = readData<UploadForm>(response);
  world.files.files.set(uploadKey, { sizeBytes, contentType: DOCX });
  world.files.contents.set(uploadKey, content);
  return uploadKey;
}

async function replace(
  { content, tagMap }: { content: Buffer; tagMap: object },
  fileName = 'thu-viec.docx',
  kind = 'PROBATION',
) {
  const uploadKey = await upload(content);
  return post(`${PATH}/${kind}/replace`, { uploadKey, fileName, tagMap });
}

async function list(): Promise<Template[]> {
  return readData<Template[]>(await get(PATH).expect(200));
}

async function findProbation(): Promise<Template | undefined> {
  return (await list()).find(({ kind }) => kind === 'PROBATION');
}

function addMacros(content: Buffer): Buffer {
  const zip = new PizZip(content);
  zip.file('word/vbaProject.bin', 'macros');
  return zip.generate({ type: 'nodebuffer' });
}

function readFileOf(url: string): Buffer {
  const key = new URL(url).pathname.slice(1);
  return world.files.contents.get(key) ?? Buffer.alloc(0);
}

describe('AC-15.02 Admin uploads and replaces the templates', () => {
  describe('given no template exists', () => {
    it('when Admin lists them, then the four kinds are there without a file', async () => {
      const templates = await list();

      expect(templates.map(({ kind, file }) => [kind, file])).toEqual([
        ['PROBATION', null],
        ['DEFINITE_TERM', null],
        ['INDEFINITE_TERM', null],
        ['APPENDIX', null],
      ]);
    });

    it('when Admin asks for an upload, then the form takes a Word file of 5 MB', async () => {
      const response = await post('/contracts/template-uploads', { fileName: 'a.docx' });

      const { uploadKey } = readData<UploadForm>(response);
      expect(world.files.forms.get(uploadKey)).toMatchObject({
        contentType: DOCX,
        maxBytes: 5 * MEGABYTE,
      });
    });

    it.each(['thu-viec.pdf', 'thu-viec.doc', 'docx', ''])(
      'when Admin asks for an upload of “%s”, then it is refused',
      async (fileName) => {
        const response = await post('/contracts/template-uploads', { fileName }).expect(400);

        expect(readError(response).details[0].field).toBe('fileName');
      },
    );

    it('when Admin uploads one for probation, then only that kind has a file', async () => {
      await replace(buildTemplate(['[employee.full_name]']));

      expect((await list()).map(({ file }) => file?.fileName ?? null)).toEqual([
        'thu-viec.docx',
        null,
        null,
        null,
      ]);
    });

    it('when Admin downloads one, then it is not found', async () => {
      await post(`${PATH}/PROBATION/make-zip`).expect(404);
    });

    it('when nothing was uploaded with the key, then it is refused', async () => {
      const uploadKey = 'uploads/00000000-0000-4000-8000-000000000001';

      const response = await post(`${PATH}/PROBATION/replace`, {
        uploadKey,
        fileName: 'a.docx',
        tagMap: buildTemplate([]).tagMap,
      });

      expect(readError(response).code).toBe('CONTRACTS_TEMPLATE_INVALID');
    });

    it('when Admin sends only the Word file, then the tag map is asked for', async () => {
      const uploadKey = await upload(buildTemplate(['[contract.number]']).content);

      const response = await post(`${PATH}/PROBATION/replace`, { uploadKey, fileName: 'a.docx' });

      expect(readError(response).details[0].field).toBe('tagMap');
    });

    it('when the kind does not exist, then it is refused', async () => {
      await post(`${PATH}/OTHER/make-zip`).expect(400);
    });
  });

  describe('given probation has “thu-viec.docx”', () => {
    beforeEach(async () => {
      await replace(buildTemplate(['Tên: [employee.full_name]']));
    });

    it('when Admin replaces it, then only the new file is left', async () => {
      const response = await replace(buildTemplate(['[contract.number]']), 'thu-viec-2.docx');

      expect(readData<Template>(response).file?.fileName).toBe('thu-viec-2.docx');
      expect([...world.files.files.keys()]).toEqual([
        expect.stringMatching(/^contract-templates\/[0-9a-f-]{36}$/),
      ]);
    });

    it.each([
      ['thu-viec.docx', 'thu-viec'],
      ['Thử việc.template.docx', 'Thử việc'],
    ])('when Admin downloads %s, then one zip has both files as uploaded', async (...names) => {
      const [fileName, name] = names;
      const uploaded = buildTemplate(['Tên: [employee.full_name]']);
      await replace(uploaded, fileName);

      const response = await post(`${PATH}/PROBATION/make-zip`).expect(200);

      const { url } = readData<{ url: string }>(response);
      expect(new URL(url).searchParams.get('response-content-disposition')).toContain(
        `${name}.zip`,
      );
      const zip = new PizZip(readFileOf(url));
      expect(Object.keys(zip.files)).toEqual([fileName, `${name}.map.json`]);
      expect(zip.file(fileName)?.asNodeBuffer()).toEqual(uploaded.content);
      expect(JSON.parse(zip.file(`${name}.map.json`)?.asText() ?? '')).toEqual(uploaded.tagMap);
    });

    it.each([
      ['a PDF', Buffer.from('%PDF-1.7'), undefined],
      ['over 5 MB', buildTemplate(['[contract.number]']).content, 5 * MEGABYTE + 1],
      ['a template with an open tag', buildDocx(['Số @{{contract__number']), undefined],
      ['a file with macros', addMacros(buildDocx(['Số'])), undefined],
    ])('when the new file is %s, then it is refused and the old one stays', async (...file) => {
      const [, content, sizeBytes] = file;
      const uploadKey = await upload(content, sizeBytes);

      const response = await post(`${PATH}/PROBATION/replace`, {
        uploadKey,
        fileName: 'a.docx',
        tagMap: buildTemplate(['[contract.number]']).tagMap,
      });

      expect([response.status, readError(response).code]).toEqual([
        422,
        'CONTRACTS_TEMPLATE_INVALID',
      ]);
      expect((await findProbation())?.file?.fileName).toBe('thu-viec.docx');
      expect(world.files.files.has(uploadKey)).toBe(false);
    });

    it('when S3 fails while the old file is deleted, then the old one stays', async () => {
      const { content, tagMap } = buildTemplate(['[contract.number]']);
      const uploadKey = await upload(content);
      world.files.failNextDelete = true;

      await post(`${PATH}/PROBATION/replace`, { uploadKey, fileName: 'moi.docx', tagMap }).expect(
        500,
      );

      expect((await findProbation())?.file?.fileName).toBe('thu-viec.docx');
      expect(world.files.files.size).toBe(1);
    });
  });
});

describe('AC-15.03 a template whose files do not match or with an unknown field is refused', () => {
  describe('given probation has “thu-viec.docx”', () => {
    beforeEach(async () => {
      await replace(buildTemplate(['[employee.full_name]']));
    });

    it.each([
      ['misses a tag of the file', ['[contract.number]', '[employee.code]'], ['[contract.number]']],
      ['has a tag more', ['[contract.number]'], ['[contract.number]', '[employee.code]']],
      ['has a tag fewer times', ['[employee.code] [employee.code]'], ['[employee.code]']],
      ['is of an appendix', ['[contract.number]'], ['[contract.number]', '[appendix.date_day]']],
    ])('when the tag map %s, then it is refused and the old one stays', async (...row) => {
      const [, ofFile, ofMap] = row;
      const { content } = buildTemplate(ofFile);

      const response = await replace({ content, tagMap: buildTemplate(ofMap).tagMap }, 'moi.docx');

      expect([response.status, readError(response).code]).toEqual([
        422,
        'CONTRACTS_TEMPLATE_MISMATCH',
      ]);
      expect((await findProbation())?.file?.fileName).toBe('thu-viec.docx');
    });

    it('when a JSON file of something else is sent, then it is refused', async () => {
      const { content } = buildTemplate(['[contract.number]']);

      const response = await replace({ content, tagMap: { fields: [] } }, 'moi.docx');

      expect(readError(response).code).toBe('CONTRACTS_TEMPLATE_INVALID');
    });

    it.each([
      ['the system has no data for', '[employee.hometown]', 'employee.hometown'],
      ['the catalog does not have', '[employee.nickname]', 'employee.nickname'],
      ['only an appendix has', '[appendix.date_day]', 'appendix.date_day'],
    ])('when it has a field %s, then it is named and the old one stays', async (...row) => {
      const [, tag, field] = row;

      const response = await replace(buildTemplate(['[contract.number]', tag]), 'moi.docx');

      expect([response.status, readError(response)]).toEqual([
        422,
        expect.objectContaining({
          code: 'CONTRACTS_TEMPLATE_FIELD_UNKNOWN',
          details: [{ field, code: 'unknownField' }],
        }),
      ]);
      expect((await findProbation())?.file?.fileName).toBe('thu-viec.docx');
      expect(world.files.files.size).toBe(1);
    });

    it('when Admin uploads the two right files, then they are saved', async () => {
      const response = await replace(
        buildTemplate(['[employee.salutation] [contract.start_date_year]'], '[company.name]'),
        'moi.docx',
      );

      expect(readData<Template>(response).file?.fileName).toBe('moi.docx');
    });
  });

  describe('given appendices have no template', () => {
    it('when one has the salary, which could stay the same, then it is refused', async () => {
      const template = buildTemplate(['[contract.base_salary]']);

      const response = await replace(template, 'phu-luc.docx', 'APPENDIX');

      expect(readError(response).details.map(({ field }) => field)).toEqual([
        'contract.base_salary',
      ]);
    });
  });
});

describe('AC-15.08 the audit log records changes of the templates', () => {
  describe('given probation has “thu-viec.docx”', () => {
    beforeEach(async () => {
      await replace(buildTemplate(['[employee.full_name]']));
    });

    it('when the audit log is read, then it has the kind and the file', async () => {
      const entries = await world.prisma.auditLogEntry.findMany();

      expect(entries).toMatchObject([
        {
          actorAccountId: admin.accountId,
          action: 'CREATE',
          entityType: 'CONTRACT_TEMPLATE',
          changes: [
            { field: 'templateKind', old: null, new: 'PROBATION' },
            { field: 'templateFile', old: null, new: 'thu-viec.docx' },
          ],
        },
      ]);
    });

    it('when Admin replaces it, then the entry has the kind and both files', async () => {
      await replace(buildTemplate(['[contract.number]']), 'thu-viec-2.docx');

      const entry = await world.prisma.auditLogEntry.findFirst({ where: { action: 'UPDATE' } });
      expect(entry).toMatchObject({
        actorAccountId: admin.accountId,
        changes: [
          { field: 'templateKind', old: 'PROBATION', new: 'PROBATION' },
          { field: 'templateFile', old: 'thu-viec.docx', new: 'thu-viec-2.docx' },
        ],
      });
    });
  });
});

describe('AC-15.11 Admin checks a template', () => {
  describe('given a probation template', () => {
    beforeEach(async () => {
      await replace(
        buildTemplate(['[employee.full_name]', '[contract.number]', '[employee.phone]']),
      );
    });

    it('when Admin tries it, then a made-up employee and contract are filled in', async () => {
      const response = await post(`${PATH}/PROBATION/try`).expect(200);

      const { url } = readData<{ url: string }>(response);
      const [, name, number, phone] = readDocx(readFileOf(url));
      expect([name, number, phone]).toEqual(['Nguyễn Văn An', '001/2027/HĐLĐ', '0901234567']);
      expect(new URL(url).pathname).toMatch(/^\/exports\//);
    });
  });

  describe('given an appendix template and the company details', () => {
    beforeEach(async () => {
      await world.prisma.companyDetails.create({
        data: {
          id: '00000000-0000-4000-8000-000000000001',
          name: 'Công ty TNHH Emmaworks',
          taxCode: '0101234567',
          address: '12 Lý Thường Kiệt, Hà Nội',
          legalRepresentative: 'Trần Văn Hùng',
          legalRepresentativeTitle: 'Giám đốc',
        },
      });
      await replace(
        buildTemplate(['[company.name]', '[appendix.changed_terms]']),
        'phu-luc.docx',
        'APPENDIX',
      );
    });

    it('when Admin tries it, then it has the company and made-up changes', async () => {
      const response = await post(`${PATH}/APPENDIX/try`).expect(200);

      const [, company, terms] = readDocx(readFileOf(readData<{ url: string }>(response).url));
      expect(company).toBe('Công ty TNHH Emmaworks');
      expect(terms).toContain('Mức lương: 17.000.000 đồng/tháng (Mười bảy triệu đồng)');
    });
  });

  describe('given no template exists', () => {
    it('when Admin tries one, then it is refused as missing', async () => {
      const response = await post(`${PATH}/PROBATION/try`).expect(422);

      expect(readError(response).code).toBe('CONTRACTS_TEMPLATE_MISSING');
    });
  });
});
