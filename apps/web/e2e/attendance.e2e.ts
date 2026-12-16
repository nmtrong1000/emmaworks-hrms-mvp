import { expect, test, type Page } from '@playwright/test';
import { FakeApi } from './support/fake-api';
import { FakeCognito, type FakeUser, USERS, logIn } from './support/fake-cognito';
import { getRecord } from './support/records';

let api: FakeApi;

async function start(page: Page, user: FakeUser, role: 'ADMIN' | 'HR' | 'EMPLOYEE'): Promise<void> {
  api = new FakeApi();
  api.addAccount(user.email, role);
  await api.install(page);
  await new FakeCognito([user]).install(page);
  await page.goto('/login');
  await logIn(page, user);
  await expect(page).toHaveURL('/');
}

test.describe('HR', () => {
  test.beforeEach(({ page }) => start(page, USERS.hr, 'HR'));

  test('AC-5.03 HR changes the shift of an employee from a later date', async ({ page }) => {
    const office = api.addShift('Hành chính', '08:30', '17:30');
    api.addShift('Ca sớm', '07:00', '16:00');
    const an = api.addEmployee({
      code: 'NV001',
      fullName: 'Nguyễn Văn An',
      workEmail: 'an@emmaworks.store',
    });
    api.addShiftAssignment(an.id, office, '2026-01-05');
    await page.goto(`/employees/${an.id}`);

    await expect(page.getByText('đang áp dụng')).toBeVisible();
    await page.getByRole('button', { name: 'Đổi ca' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('combobox', { name: 'Ca làm việc' }).click();
    await page.getByRole('option', { name: /Ca sớm/ }).click();
    await dialog.getByRole('button', { name: 'Lưu' }).click();

    await expect(page.getByText('Đã đổi ca.')).toBeVisible();
    await expect(page.getByText('Ca sớm')).toBeVisible();
    expect(api.shiftAssignments[0]).toMatchObject({ employeeId: an.id, shiftName: 'Ca sớm' });
  });

  test('AC-5.03 the only active HR user changes their own shift', async ({ page }) => {
    const office = api.addShift('Hành chính', '08:30', '17:30');
    const own = api.addEmployee({
      code: 'NV900',
      fullName: 'Trần Thị Chi',
      workEmail: USERS.hr.email,
    });
    api.ownEmployeeId = own.id;
    await page.goto(`/employees/${own.id}`);
    await expect(page.getByText('Chưa có ca.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Đổi ca' })).toHaveCount(0);

    api.isOnlyActiveHr = true;
    await page.reload();
    await page.getByRole('button', { name: 'Đổi ca' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('combobox', { name: 'Ca làm việc' }).click();
    await page.getByRole('option', { name: /Hành chính/ }).click();
    await dialog.getByRole('button', { name: 'Lưu' }).click();

    await expect(page.getByText('Đã đổi ca.')).toBeVisible();
    expect(api.shiftAssignments[0]).toMatchObject({ employeeId: own.id, shiftId: office.id });
  });

  test('AC-5.08 HR opens the daily attendance list', async ({ page }) => {
    await page.goto('/team-attendance');

    await expect(page.getByRole('heading', { name: 'Chấm công nhân viên' })).toBeVisible();
    await expect(
      page.getByText('Không có nhân viên nào đang làm việc vào ngày này.'),
    ).toBeVisible();
    expect(api.calls).toContain('GET /attendance-days');
  });
});

test.describe('Employee', () => {
  test.beforeEach(({ page }) => start(page, USERS.employee, 'EMPLOYEE'));

  test('AC-5.04 an employee checks in and out', async ({ page }) => {
    const own = api.addEmployee({
      code: 'NV001',
      fullName: 'Nguyễn Văn An',
      workEmail: USERS.employee.email,
    });
    api.ownEmployeeId = own.id;
    api.today = {
      date: '2026-12-10',
      dayType: 'WORKING_DAY',
      dayName: null,
      shiftName: 'Hành chính',
      shiftStartTime: '08:30',
      shiftEndTime: '17:30',
      checkInAt: null,
      checkOutAt: null,
      status: 'NOT_CHECKED_IN',
      late: false,
    };
    await page.goto('/attendance');

    await expect(page.getByText('Chưa vào').first()).toBeVisible();
    await page.getByRole('button', { name: 'Check-in' }).click();
    await expect(page.getByText('Đã check-in.')).toBeVisible();
    await expect(page.getByText('Đang làm').first()).toBeVisible();

    await page.getByRole('button', { name: 'Check-out', exact: true }).click();
    await expect(page.getByText('Đã check-out.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Check-out lại' })).toBeVisible();
    expect(api.calls).toContain('POST /me/attendance/check-in');
    expect(api.calls).toContain('POST /me/attendance/check-out');
  });
});

test.describe('Admin', () => {
  test.beforeEach(({ page }) => start(page, USERS.admin, 'ADMIN'));

  test('AC-5.02 Admin adds a shift', async ({ page, isMobile }) => {
    await page.goto('/shifts');

    await page.getByRole('button', { name: 'Thêm ca' }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Tên ca').fill('Hành chính');
    await dialog.getByLabel('Giờ vào').fill('17:30');
    await dialog.getByLabel('Giờ ra').fill('08:30');
    await dialog.getByRole('button', { name: 'Lưu' }).click();
    await expect(dialog.getByText('Giờ ra phải sau giờ vào.')).toBeVisible();

    await dialog.getByLabel('Giờ vào').fill('08:30');
    await dialog.getByLabel('Giờ ra').fill('17:30');
    await dialog.getByRole('button', { name: 'Lưu' }).click();

    await expect(getRecord(page, isMobile, 'Hành chính')).toContainText('08:30');
    expect(api.shifts[0]).toMatchObject({ startTime: '08:30', endTime: '17:30' });
  });

  test('AC-5.01 Admin adds a public holiday of several days', async ({ page, isMobile }) => {
    await page.goto('/calendar');

    await page.getByRole('button', { name: 'Thêm ngày' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Tên').fill('Tết Nguyên đán');
    await dialog.getByLabel('Từ ngày').fill('2026-02-16');
    await dialog.getByLabel('Đến ngày').fill('2026-02-20');
    await dialog.getByRole('button', { name: 'Lưu' }).click();

    await expect(page.getByText('Đã lưu.')).toBeVisible();
    expect(api.calendarEntries[0]).toMatchObject({
      name: 'Tết Nguyên đán',
      type: 'DAY_OFF',
      startDate: '2026-02-16',
      endDate: '2026-02-20',
    });
    // The year shown is the current one; the entry list comes from the fake API as is.
    await expect(getRecord(page, isMobile, 'Tết Nguyên đán')).toContainText('2026-02-20');
  });
});
