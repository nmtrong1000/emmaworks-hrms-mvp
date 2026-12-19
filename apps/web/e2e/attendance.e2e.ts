import { expect, test, type Page } from '@playwright/test';
import { FakeApi } from './support/fake-api';
import { FakeCognito, type FakeUser, USERS, logIn } from './support/fake-cognito';
import { getRecord } from './support/records';

let api: FakeApi;

const NOW = new Date('2026-12-10T09:00:00+07:00');

async function start(page: Page, user: FakeUser, role: 'ADMIN' | 'HR' | 'EMPLOYEE'): Promise<void> {
  await page.clock.install({ time: NOW });
  api = new FakeApi();
  api.addAccount(user.email, role);
  await api.install(page);
  await new FakeCognito([user]).install(page);
  await page.goto('/login');
  await logIn(page, user);
  await expect(page).toHaveURL('/');
}

test.describe('AC-5.03 HR assigns shifts', () => {
  test.describe('given An has had the office shift since 2026-01-05 and “Ca sớm” exists', () => {
    let anId: string;

    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr, 'HR');
      const office = api.addShift('Hành chính', '08:30', '17:30');
      api.addShift('Ca sớm', '07:00', '16:00');
      anId = api.addEmployee({
        code: 'NV001',
        fullName: 'Nguyễn Văn An',
        workEmail: 'an@emmaworks.store',
      }).id;
      api.addShiftAssignment(anId, office, '2026-01-05');
      await page.goto(`/employees/${anId}`);
    });

    test('when HR changes his shift to “Ca sớm”, then the new shift is saved', async ({ page }) => {
      await page.getByRole('button', { name: 'Đổi ca' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('combobox', { name: 'Ca làm việc' }).click();
      await page.getByRole('option', { name: /Ca sớm/ }).click();
      await dialog.getByRole('button', { name: 'Lưu' }).click();

      await expect(page.getByText('Đã đổi ca.')).toBeVisible();
      await expect(page.getByText('Ca sớm')).toBeVisible();
      expect(api.shiftAssignments[0]).toMatchObject({ employeeId: anId, shiftName: 'Ca sớm' });
    });
  });

  test.describe('given HR has their own profile and another HR user is active', () => {
    let ownId: string;

    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr, 'HR');
      api.addShift('Hành chính', '08:30', '17:30');
      ownId = api.addEmployee({
        code: 'NV900',
        fullName: 'Trần Thị Chi',
        workEmail: USERS.hr.email,
      }).id;
      api.ownEmployeeId = ownId;
    });

    test('when HR opens their own profile, then they cannot change their shift', async ({
      page,
    }) => {
      await page.goto(`/employees/${ownId}`);

      await expect(page.getByText('Chưa có ca.')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Đổi ca' })).toHaveCount(0);
    });
  });

  test.describe('given HR has their own profile and is the only active HR user', () => {
    let ownId: string;
    let officeId: string;

    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr, 'HR');
      officeId = api.addShift('Hành chính', '08:30', '17:30').id;
      ownId = api.addEmployee({
        code: 'NV900',
        fullName: 'Trần Thị Chi',
        workEmail: USERS.hr.email,
      }).id;
      api.ownEmployeeId = ownId;
      api.isOnlyActiveHr = true;
      await page.goto(`/employees/${ownId}`);
    });

    test('when they change their own shift, then it is saved', async ({ page }) => {
      await page.getByRole('button', { name: 'Đổi ca' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('combobox', { name: 'Ca làm việc' }).click();
      await page.getByRole('option', { name: /Hành chính/ }).click();
      await dialog.getByRole('button', { name: 'Lưu' }).click();

      await expect(page.getByText('Đã đổi ca.')).toBeVisible();
      expect(api.shiftAssignments[0]).toMatchObject({ employeeId: ownId, shiftId: officeId });
    });
  });
});

test.describe('AC-5.08 HR views the daily attendance list', () => {
  test.describe('given no one works today', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr, 'HR');
    });

    test('when HR opens the list, then it says so', async ({ page }) => {
      await page.goto('/team-attendance');

      await expect(page.getByRole('heading', { name: 'Chấm công nhân viên' })).toBeVisible();
      await expect(
        page.getByText('Không có nhân viên nào đang làm việc vào ngày này.'),
      ).toBeVisible();
      expect(api.calls).toContain('GET /attendance-days');
    });
  });
});

test.describe('AC-5.04 an employee checks in and out', () => {
  const WORKING_DAY = {
    date: '2026-12-10',
    dayType: 'WORKING_DAY',
    dayName: null,
    shiftName: 'Hành chính',
    shiftStartTime: '08:30',
    shiftEndTime: '17:30',
    late: false,
  } as const;

  test.beforeEach(async ({ page }) => {
    await start(page, USERS.employee, 'EMPLOYEE');
    api.ownEmployeeId = api.addEmployee({
      code: 'NV001',
      fullName: 'Nguyễn Văn An',
      workEmail: USERS.employee.email,
    }).id;
  });

  test.describe('given the employee has not checked in today', () => {
    test.beforeEach(async ({ page }) => {
      api.today = { ...WORKING_DAY, checkInAt: null, checkOutAt: null, status: 'NOT_CHECKED_IN' };
      await page.goto('/attendance');
    });

    test('when they check in, then they are working', async ({ page }) => {
      await page.getByRole('button', { name: 'Check-in' }).click();

      await expect(page.getByText('Đã check-in.')).toBeVisible();
      await expect(page.getByText('Đang làm').first()).toBeVisible();
      expect(api.calls).toContain('POST /me/attendance/check-in');
    });
  });

  test.describe('given the employee checked in at 08:25', () => {
    test.beforeEach(async ({ page }) => {
      api.today = {
        ...WORKING_DAY,
        checkInAt: '2026-12-10T01:25:00.000Z',
        checkOutAt: null,
        status: 'WORKING',
      };
      await page.goto('/attendance');
    });

    test('when they check out, then they can check out again later', async ({ page }) => {
      await page.getByRole('button', { name: 'Check-out', exact: true }).click();

      await expect(page.getByText('Đã check-out.')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Check-out lại' })).toBeVisible();
      expect(api.calls).toContain('POST /me/attendance/check-out');
    });
  });
});

test.describe('AC-5.02 Admin manages shifts', () => {
  test.describe('given Admin opened the dialog to add a shift', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.admin, 'ADMIN');
      await page.goto('/shifts');
      await page.getByRole('button', { name: 'Thêm ca' }).first().click();
    });

    test('when Admin saves a shift that ends before it starts, then the form asks for a later end', async ({
      page,
    }) => {
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Tên ca').fill('Hành chính');
      await dialog.getByLabel('Giờ vào').fill('17:30');
      await dialog.getByLabel('Giờ ra').fill('08:30');
      await dialog.getByRole('button', { name: 'Lưu' }).click();

      await expect(dialog.getByLabel('Giờ vào')).toHaveAccessibleDescription(
        'Giờ ra phải sau giờ vào.',
      );
      await expect(dialog.getByLabel('Giờ ra')).toHaveAttribute('aria-invalid', 'true');
      expect(api.shifts).toEqual([]);
    });

    test('when Admin saves a shift from 08:30 to 17:30, then it is listed', async ({
      page,
      isMobile,
    }) => {
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Tên ca').fill('Hành chính');
      await dialog.getByLabel('Giờ vào').fill('08:30');
      await dialog.getByLabel('Giờ ra').click();
      await page.getByRole('listbox', { name: 'Giờ' }).getByRole('option', { name: '17' }).click();
      await page.getByRole('listbox', { name: 'Phút' }).getByRole('option', { name: '30' }).click();
      await dialog.getByRole('button', { name: 'Lưu' }).click();

      await expect(getRecord(page, isMobile, 'Hành chính')).toContainText('08:30');
      expect(api.shifts[0]).toMatchObject({ startTime: '08:30', endTime: '17:30' });
    });
  });
});

test.describe('AC-5.01 Admin manages the working calendar', () => {
  test.describe('given Admin opened the calendar', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.admin, 'ADMIN');
      await page.goto('/calendar');
    });

    test('when Admin adds a public holiday of several days, then it is listed', async ({
      page,
      isMobile,
    }) => {
      await page.getByRole('button', { name: 'Thêm ngày' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Tên').fill('Tết Nguyên đán');
      await dialog.getByLabel('Từ ngày').fill('2026-02-16');
      await dialog.getByLabel('Đến ngày').fill('2026-02-20');
      await dialog.getByRole('button', { name: 'Lưu' }).click();

      await expect(page.getByText('Đã lưu.')).toBeVisible();
      await expect(getRecord(page, isMobile, 'Tết Nguyên đán')).toContainText('2026-02-20');
      expect(api.calendarEntries[0]).toMatchObject({
        name: 'Tết Nguyên đán',
        type: 'DAY_OFF',
        startDate: '2026-02-16',
        endDate: '2026-02-20',
      });
    });
  });
});
