import { RATES_OF_2027 } from './support/test-app';
import { type Actor, TestWorld, readData, readError } from './support/world';

interface CutOffDay {
  readonly id: string;
  readonly fromMonth: string;
  readonly cutOffDay: number | null;
}

interface RateSet {
  readonly id: string;
  readonly effectiveFrom: string;
  readonly employerSocialRate: string;
  readonly socialHealthCap: string;
  readonly firstPeriod: { month: string; from: string; to: string } | null;
}

const CUT_OFF_DAYS = '/payroll/cut-off-days';
const RATE_SETS = '/payroll/rate-sets';
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000001';
const FROM_JULY = { ...RATES_OF_2027, employerSocialRate: '17.3', effectiveFrom: '2027-07-01' };

const world = new TestWorld();
let hr: Actor;
let an: Actor;

beforeAll(() => world.start());
afterAll(() => world.stop());

beforeEach(async () => {
  await world.reset();
  world.setNow('2027-04-10T09:00:00+07:00');
  hr = await world.addActor('hr@emmaworks.store', 'HR');
  an = await world.addActor('an@emmaworks.store', 'EMPLOYEE');
});

function get(path: string, actor: Actor = hr) {
  return world.http().get(path).set('Authorization', actor.token);
}

function post(path: string, body: object, actor: Actor = hr) {
  return world.http().post(path).set('Authorization', actor.token).send(body);
}

async function listCutOffDays(): Promise<Pick<CutOffDay, 'fromMonth' | 'cutOffDay'>[]> {
  const items = readData<CutOffDay[]>(await get(CUT_OFF_DAYS).expect(200));
  return items.map(({ fromMonth, cutOffDay }) => ({ fromMonth, cutOffDay }));
}

async function listRateSets(): Promise<RateSet[]> {
  return readData<RateSet[]>(await get(RATE_SETS).expect(200));
}

async function setCutOffDay(fromMonth: string, cutOffDay: number | null): Promise<void> {
  await world.prisma.payPeriodCutOff.create({ data: { fromMonth, cutOffDay } });
}

describe('AC-16.01 HR sets the cut-off day', () => {
  describe('given today is 2027-04-10 and no cut-off day was ever set', () => {
    it('when An asks for the current period, then it is the calendar month', async () => {
      const response = await get('/payroll/pay-periods/current', an).expect(200);

      expect(readData(response)).toEqual({
        month: '2027-04',
        from: '2027-04-01',
        to: '2027-04-30',
      });
    });

    it('when HR previews day 25 from April, then April is shorter and May starts on 26 April', async () => {
      const body = { fromMonth: '2027-04', cutOffDay: 25 };
      const response = await post(`${CUT_OFF_DAYS}/preview`, body).expect(200);

      expect(readData(response)).toEqual({
        firstPeriod: { month: '2027-04', from: '2027-04-01', to: '2027-04-25' },
        nextPeriod: { month: '2027-05', from: '2027-04-26', to: '2027-05-25' },
        firstPeriodLength: 'SHORTER',
      });
      expect(await listCutOffDays()).toEqual([]);
    });

    it('when HR sets day 25 from April, then it is listed and the audit log records it', async () => {
      const response = await post(CUT_OFF_DAYS, { fromMonth: '2027-04', cutOffDay: 25 });

      expect(response.status).toBe(201);
      expect(await listCutOffDays()).toEqual([{ fromMonth: '2027-04', cutOffDay: 25 }]);
      expect(await world.prisma.auditLogEntry.findMany()).toMatchObject([
        {
          actorAccountId: hr.accountId,
          action: 'CREATE',
          entityType: 'PAY_PERIOD_CUT_OFF',
          changes: [
            { field: 'fromMonth', old: null, new: '2027-04' },
            { field: 'cutOffDay', old: null, new: 25 },
          ],
        },
      ]);
    });

    it.each([CUT_OFF_DAYS, `${CUT_OFF_DAYS}/preview`])(
      'when HR sends March 2027 to %s, then it is refused, as that period is over',
      async (path) => {
        const response = await post(path, { fromMonth: '2027-03', cutOffDay: 25 }).expect(422);

        expect(readError(response).code).toBe('PAYROLL_CUT_OFF_IN_PAST');
        expect(await listCutOffDays()).toEqual([]);
      },
    );

    it.each([0, 29, 1.5, '25'])('when HR sets day %s, then it is refused', async (cutOffDay) => {
      await post(CUT_OFF_DAYS, { fromMonth: '2027-04', cutOffDay }).expect(400);
    });
  });

  describe('given day 25 applies from January 2027', () => {
    beforeEach(() => setCutOffDay('2027-01', 25));

    it('when HR previews the end of the month from April, then April is longer', async () => {
      const body = { fromMonth: '2027-04', cutOffDay: null };
      const response = await post(`${CUT_OFF_DAYS}/preview`, body).expect(200);

      expect(readData(response)).toMatchObject({
        firstPeriod: { from: '2027-03-26', to: '2027-04-30' },
        firstPeriodLength: 'LONGER',
      });
    });

    it('when HR previews the same day again, then the length is the same', async () => {
      const body = { fromMonth: '2027-06', cutOffDay: 25 };
      const response = await post(`${CUT_OFF_DAYS}/preview`, body).expect(200);

      expect(readData(response)).toMatchObject({ firstPeriodLength: 'SAME' });
    });

    it.each([
      ['2027-04', 422],
      ['2027-05', 201],
    ])(
      'when HR sets a day from %s on 2027-04-26, after April is over, then the answer is %s',
      async (fromMonth, status) => {
        world.setNow('2027-04-26T09:00:00+07:00');

        await post(CUT_OFF_DAYS, { fromMonth, cutOffDay: 20 }).expect(status);
      },
    );
  });

  describe('given day 25 applies from January and day 20 is planned from September', () => {
    beforeEach(async () => {
      await setCutOffDay('2027-01', 25);
      await setCutOffDay('2027-09', 20);
    });

    it('when HR sets day 15 from June, then the planned change is replaced and logged', async () => {
      await post(CUT_OFF_DAYS, { fromMonth: '2027-06', cutOffDay: 15 }).expect(201);

      expect(await listCutOffDays()).toEqual([
        { fromMonth: '2027-06', cutOffDay: 15 },
        { fromMonth: '2027-01', cutOffDay: 25 },
      ]);
      const entries = await world.prisma.auditLogEntry.findMany({ orderBy: { action: 'asc' } });
      expect(entries.map(({ action }) => action).sort()).toEqual(['CREATE', 'DELETE']);
    });
  });
});

describe('AC-16.03 HR sets rates and limits with the date they apply from', () => {
  describe('given no set', () => {
    it('when HR adds the first one, then it is the only one', async () => {
      await post(RATE_SETS, FROM_JULY).expect(201);

      expect(await listRateSets()).toMatchObject([{ effectiveFrom: '2027-07-01' }]);
    });
  });

  describe('given one set from January and one from February 2027', () => {
    beforeEach(async () => {
      await world.prisma.payrollRateSet.createMany({
        data: [
          { ...RATES_OF_2027, effectiveFrom: new Date('2027-01-01'), employerSocialRate: '17.5' },
          { ...RATES_OF_2027, effectiveFrom: new Date('2027-02-01'), employerSocialRate: '17.3' },
        ],
      });
    });

    it('when HR lists them, then the newest is first, each with its first period', async () => {
      expect(await listRateSets()).toMatchObject([
        {
          effectiveFrom: '2027-02-01',
          employerSocialRate: '17.3',
          firstPeriod: { month: '2027-02' },
        },
        {
          effectiveFrom: '2027-01-01',
          employerSocialRate: '17.5',
          firstPeriod: { month: '2027-01' },
        },
      ]);
    });

    it('when HR adds one from 2027-07-01 with cut-off day 25, then July 2027 is its first period', async () => {
      await setCutOffDay('2027-01', 25);

      const response = await post(RATE_SETS, FROM_JULY).expect(201);

      expect(readData(response)).toMatchObject({
        ...FROM_JULY,
        firstPeriod: { month: '2027-07', from: '2027-06-26', to: '2027-07-25' },
      });
    });

    it('when HR adds a second one in the same period, then no period uses the earlier one', async () => {
      await post(RATE_SETS, FROM_JULY).expect(201);
      await post(RATE_SETS, { ...FROM_JULY, effectiveFrom: '2027-07-15' }).expect(201);

      const sets = await listRateSets();
      expect(sets[0].firstPeriod?.month).toBe('2027-07');
      expect(sets[1].firstPeriod).toBeNull();
    });

    it('when HR adds one from a date that has one, then it is a conflict', async () => {
      await post(RATE_SETS, { ...FROM_JULY, effectiveFrom: '2027-02-01' }).expect(409);
    });

    it.each([
      ['a rate above 100', { employeeSocialRate: '100.5' }],
      ['a rate with 3 decimals', { employeeSocialRate: '1.555' }],
      ['a negative cap', { socialHealthCap: '-1' }],
      ['no bracket', { taxBrackets: [] }],
      [
        'brackets that go down',
        {
          taxBrackets: [
            { upTo: '30000000', rate: '5' },
            { upTo: '10000000', rate: '10' },
            { upTo: null, rate: '20' },
          ],
        },
      ],
      ['a last bracket with an end', { taxBrackets: [{ upTo: '30000000', rate: '5' }] }],
      [
        'an open bracket before the last',
        {
          taxBrackets: [
            { upTo: null, rate: '5' },
            { upTo: null, rate: '10' },
          ],
        },
      ],
    ])('when HR sends %s, then it is refused', async (_case, wrong) => {
      await post(RATE_SETS, { ...FROM_JULY, ...wrong }).expect(400);
      expect(await listRateSets()).toHaveLength(2);
    });

    it('when HR changes the cap of a set, then it is saved and only the cap is in the audit log', async () => {
      const { id } = (await listRateSets())[0];
      const body = {
        ...FROM_JULY,
        effectiveFrom: '2027-02-01',
        socialHealthCap: '52000000',
      };
      const response = await world
        .http()
        .patch(`${RATE_SETS}/${id}`)
        .set('Authorization', hr.token)
        .send(body)
        .expect(200);

      expect(readData(response)).toMatchObject({ id, socialHealthCap: '52000000' });
      expect(await world.prisma.auditLogEntry.findMany()).toMatchObject([
        {
          action: 'UPDATE',
          entityType: 'PAYROLL_RATE_SET',
          entityId: id,
          changes: [{ field: 'socialHealthCap', old: '50600000', new: '52000000' }],
        },
      ]);
    });

    it('when HR moves the earliest one to a later date, then it is refused', async () => {
      const { id } = (await listRateSets())[1];
      const response = await world
        .http()
        .patch(`${RATE_SETS}/${id}`)
        .set('Authorization', hr.token)
        .send({ ...FROM_JULY, effectiveFrom: '2027-01-15' })
        .expect(422);

      expect(readError(response).code).toBe('PAYROLL_LAST_RATE_SET');
    });

    it('when HR changes one that does not exist, then it is not found', async () => {
      await world
        .http()
        .patch(`${RATE_SETS}/${UNKNOWN_ID}`)
        .set('Authorization', hr.token)
        .send(FROM_JULY)
        .expect(404);
    });

    it('when HR deletes one that does not exist, then it is not found', async () => {
      await world
        .http()
        .delete(`${RATE_SETS}/${UNKNOWN_ID}`)
        .set('Authorization', hr.token)
        .expect(404);
    });

    it('when HR deletes the later one, then the earlier one stays', async () => {
      const { id } = (await listRateSets())[0];

      await world.http().delete(`${RATE_SETS}/${id}`).set('Authorization', hr.token).expect(204);

      expect(await listRateSets()).toHaveLength(1);
      expect(await world.prisma.auditLogEntry.findMany()).toMatchObject([{ action: 'DELETE' }]);
    });

    it('when HR deletes the earliest one, then it is refused', async () => {
      const { id } = (await listRateSets())[1];
      const response = await world
        .http()
        .delete(`${RATE_SETS}/${id}`)
        .set('Authorization', hr.token)
        .expect(422);

      expect(readError(response).code).toBe('PAYROLL_LAST_RATE_SET');
      expect(await listRateSets()).toHaveLength(2);
    });
  });
});
