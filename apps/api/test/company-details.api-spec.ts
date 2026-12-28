import { type Actor, TestWorld, readData, readError } from './support/world';

const PATH = '/administration/company-details';

const DETAILS = {
  name: 'Công ty TNHH Emmaworks',
  taxCode: '0101234567',
  address: '12 Lý Thường Kiệt, Hà Nội',
  legalRepresentative: 'Trần Văn Hùng',
  legalRepresentativeTitle: 'Giám đốc',
};

const world = new TestWorld();
let admin: Actor;
let hr: Actor;

beforeAll(() => world.start());
afterAll(() => world.stop());

beforeEach(async () => {
  await world.reset();
  admin = await world.addActor('owner@gmail.com', 'ADMIN');
  hr = await world.addActor('lan@emmaworks.store', 'HR');
});

function save(body: object) {
  return world.http().patch(PATH).set('Authorization', admin.token).send(body);
}

function read(actor: Actor) {
  return world.http().get(PATH).set('Authorization', actor.token);
}

describe('AC-15.01 Admin enters the company details and HR views them', () => {
  describe('given no details are saved', () => {
    it('when Lan reads them, then every value is empty', async () => {
      const response = await read(hr).expect(200);

      expect(readData(response)).toEqual({
        name: null,
        taxCode: null,
        address: null,
        legalRepresentative: null,
        legalRepresentativeTitle: null,
      });
    });

    it('when Admin saves all five, then they come back without the spaces around them', async () => {
      const response = await save({ ...DETAILS, name: '  Công ty TNHH Emmaworks ' }).expect(200);

      expect(readData(response)).toEqual(DETAILS);
    });

    it.each([
      ['name', ''],
      ['name', 'x'.repeat(201)],
      ['taxCode', ''],
      ['taxCode', '010123456'],
      ['taxCode', '0101234567-01'],
      ['address', '   '],
      ['address', 'x'.repeat(301)],
      ['legalRepresentative', ''],
      ['legalRepresentativeTitle', ''],
    ])('when Admin saves %s as “%s”, then it is refused', async (field, value) => {
      const response = await save({ ...DETAILS, [field]: value }).expect(400);

      expect(readError(response).details.map((detail) => detail.field)).toEqual([field]);
    });

    it('when Admin leaves one out, then it is refused', async () => {
      const response = await save({ ...DETAILS, address: undefined }).expect(400);

      expect(readError(response).details[0].field).toBe('address');
    });

    it('when Admin saves the tax code of a branch, then it is saved', async () => {
      const response = await save({ ...DETAILS, taxCode: '0101234567-001' }).expect(200);

      expect(readData(response)).toMatchObject({ taxCode: '0101234567-001' });
    });
  });

  describe('given Admin saved the details', () => {
    beforeEach(async () => {
      await save(DETAILS).expect(200);
    });

    it('when Lan reads them, then she sees the same values', async () => {
      const response = await read(hr).expect(200);

      expect(readData(response)).toEqual(DETAILS);
    });

    it('when Admin saves a new address, then there is still one set of details', async () => {
      await save({ ...DETAILS, address: '1 Tràng Tiền, Hà Nội' }).expect(200);

      const rows = await world.prisma.companyDetails.findMany();
      expect(rows.map(({ address }) => address)).toEqual(['1 Tràng Tiền, Hà Nội']);
    });
  });
});

describe('AC-15.08 the audit log records changes of the company details', () => {
  describe('given Admin saved the details once', () => {
    beforeEach(async () => {
      await save(DETAILS).expect(200);
    });

    it('when the audit log is read, then it has the first values', async () => {
      const entries = await world.prisma.auditLogEntry.findMany();

      expect(entries).toMatchObject([
        {
          actorAccountId: admin.accountId,
          action: 'CREATE',
          entityType: 'COMPANY_DETAILS',
          changes: expect.arrayContaining([
            { field: 'companyAddress', old: null, new: DETAILS.address },
          ]),
        },
      ]);
    });

    it('when Admin changes the address, then the entry has the old and the new one', async () => {
      await save({ ...DETAILS, address: '1 Tràng Tiền, Hà Nội' }).expect(200);

      const entry = await world.prisma.auditLogEntry.findFirst({ where: { action: 'UPDATE' } });
      expect(entry?.changes).toEqual([
        { field: 'companyAddress', old: DETAILS.address, new: '1 Tràng Tiền, Hà Nội' },
      ]);
    });

    it('when Admin saves the same values, then nothing more is recorded', async () => {
      await save(DETAILS).expect(200);

      expect(await world.prisma.auditLogEntry.count()).toBe(1);
    });
  });
});
