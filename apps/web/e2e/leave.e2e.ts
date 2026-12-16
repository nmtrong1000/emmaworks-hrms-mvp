import { expect, test, type Page } from '@playwright/test';
import { FakeApi } from './support/fake-api';
import { FakeCognito, type FakeUser, USERS, logIn } from './support/fake-cognito';
import { getRecord } from './support/records';

let api: FakeApi;

/** The next Monday after today in Asia/Ho_Chi_Minh, and that week's Tuesday. */
const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
function getNextWeekday(weekday: number): string {
  const date = new Date(`${DAY.format(new Date())}T00:00:00Z`);
  do {
    date.setUTCDate(date.getUTCDate() + 1);
  } while (date.getUTCDay() !== weekday);
  return date.toISOString().slice(0, 10);
}
const MONDAY = getNextWeekday(1);
const TUESDAY = new Date(Date.parse(`${MONDAY}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

async function start(page: Page, user: FakeUser, role: 'HR' | 'EMPLOYEE'): Promise<void> {
  api = new FakeApi();
  const own = api.addEmployee({ code: 'NV900', fullName: 'Trần Thị Chi', workEmail: user.email });
  api.ownEmployeeId = own.id;
  api.addAccount(user.email, role, own.id);
  await api.install(page);
  await new FakeCognito([user]).install(page);
  await page.goto('/login');
  await logIn(page, user);
  await expect(page).toHaveURL('/');
}

/** Picks a day in the date picker of a field, as a user does. */
async function pickDay(page: Page, label: string, day: string): Promise<void> {
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(label, { exact: true }).fill(day);
}

test.describe('Employee', () => {
  test.beforeEach(({ page }) => start(page, USERS.employee, 'EMPLOYEE'));

  test('AC-7.05 an employee sees the balance, requests leave and sees it pending', async ({
    page,
  }) => {
    await page.goto('/leave');
    await expect(page.getByRole('heading', { name: /Phép năm/ })).toBeVisible();
    await expect(page.getByText('Bạn chưa có yêu cầu nghỉ phép nào')).toBeVisible();

    await page.getByRole('button', { name: 'Gửi yêu cầu nghỉ' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('radio', { name: 'Nhiều ngày' }).click();
    await pickDay(page, 'Từ ngày', MONDAY);
    await pickDay(page, 'Đến ngày', TUESDAY);
    await dialog.getByLabel('Ngày đầu chỉ nghỉ buổi chiều').check();
    await dialog.getByLabel('Lý do').fill('Việc gia đình');
    await expect(dialog.getByText(/Nghỉ 1,5 ngày làm việc: /)).toBeVisible();
    await expect(dialog.getByText('Phép năm còn lại sau yêu cầu: 10,5 ngày.')).toBeVisible();
    await dialog.getByRole('button', { name: 'Gửi yêu cầu' }).click();

    await expect(page.getByText('Đã gửi yêu cầu nghỉ phép.')).toBeVisible();
    const record = page.getByRole('listitem').filter({ hasText: 'Việc gia đình' });
    await expect(record).toContainText('Phép năm');
    await expect(record).toContainText('1,5 ngày');
    await expect(record.getByText('Chờ duyệt', { exact: true }).first()).toBeVisible();
    expect(api.leaveRequests[0]).toMatchObject({
      startDate: MONDAY,
      startHalf: 'AFTERNOON',
      endDate: TUESDAY,
      endHalf: 'AFTERNOON',
      reason: 'Việc gia đình',
    });

    await record.getByRole('button', { name: 'Thao tác' }).click();
    await page.getByRole('menuitem', { name: 'Huỷ yêu cầu' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Huỷ yêu cầu' }).click();
    await expect(record.getByText('Đã huỷ', { exact: true }).first()).toBeVisible();
  });

  test('AC-7.05 an employee attaches one file to a sick leave request, then replaces it', async ({
    page,
  }) => {
    const own = api.employees[0];
    api.addLeaveRequest(own, {
      leaveTypeId: api.leaveTypes[1].id,
      startDate: MONDAY,
      startHalf: 'MORNING',
      endDate: MONDAY,
      endHalf: 'AFTERNOON',
      reason: 'Sốt cao',
    });
    await page.goto('/leave');
    const record = page.getByRole('listitem').filter({ hasText: 'Sốt cao' });

    const dialog = page.getByRole('dialog');
    await record.getByRole('button', { name: 'Thao tác' }).click();
    await page.getByRole('menuitem', { name: 'Thêm tệp' }).click();
    await dialog.locator('input[type=file]').setInputFiles({
      name: 'giay-kham.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4 visit'),
    });
    await dialog.getByRole('button', { name: 'Tải lên', exact: true }).click();
    await expect(page.getByText('Đã lưu tệp đính kèm.')).toBeVisible();
    await expect(record.getByText('giay-kham.pdf')).toBeVisible();

    await record.getByRole('button', { name: 'Thao tác' }).click();
    await page.getByRole('menuitem', { name: 'Thay tệp' }).click();
    await dialog.locator('input[type=file]').setInputFiles({
      name: 'giay-ra-vien.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4 discharge'),
    });
    await dialog.getByRole('button', { name: 'Tải lên', exact: true }).click();
    await expect(record.getByText('giay-ra-vien.pdf')).toBeVisible();
    await expect(record.getByText('giay-kham.pdf')).toHaveCount(0);
    expect(api.leaveRequests[0].attachment?.fileName).toBe('giay-ra-vien.pdf');
  });

  test('AC-7.06 weekends cannot be picked as the start of a request', async ({ page }) => {
    const saturday = getNextWeekday(6);
    await page.goto('/leave');
    await page.getByRole('button', { name: 'Gửi yêu cầu nghỉ' }).click();
    await pickDay(page, 'Ngày', saturday);
    await page.getByRole('dialog').getByLabel('Lý do').click();
    await expect(page.getByText('Hãy chọn một ngày làm việc.')).toBeVisible();
  });
});

test.describe('HR', () => {
  test.beforeEach(({ page }) => start(page, USERS.hr, 'HR'));

  test('AC-7.07 HR approves a pending leave request on "Duyệt yêu cầu"', async ({
    page,
    isMobile,
  }) => {
    const an = api.addEmployee({
      code: 'NV001',
      fullName: 'Nguyễn Văn An',
      workEmail: 'an@emmaworks.store',
    });
    api.addLeaveRequest(an, {
      startDate: MONDAY,
      startHalf: 'MORNING',
      endDate: MONDAY,
      endHalf: 'AFTERNOON',
      reason: 'Khám bệnh',
    });

    await page.goto('/approvals/leave');
    const row = getRecord(page, isMobile, 'Nguyễn Văn An');
    await expect(row).toContainText('Phép năm');
    await row.getByRole('button', { name: 'Duyệt' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Duyệt' }).click();
    await expect(page.getByText('Đã duyệt yêu cầu nghỉ phép.')).toBeVisible();
    expect(api.leaveRequests[0].status).toBe('APPROVED');
  });

  test('AC-7.10 the daily attendance list shows approved leave with the half', async ({
    page,
    isMobile,
  }) => {
    const an = api.addEmployee({
      code: 'NV001',
      fullName: 'Nguyễn Văn An',
      workEmail: 'an@emmaworks.store',
    });
    api.attendanceDays.push({
      employeeId: an.id,
      employeeCode: an.code,
      fullName: an.fullName,
      departmentName: an.departmentName,
      date: DAY.format(new Date()),
      dayName: null,
      shiftName: 'Ca hành chính',
      shiftStartTime: '08:00',
      shiftEndTime: '17:00',
      checkInAt: null,
      checkOutAt: null,
      status: 'NOT_CHECKED_IN',
      late: false,
      dayType: 'WORKING_DAY',
      canCorrect: true,
    });
    api.leaveDays.push({
      employeeId: an.id,
      leaveRequestId: 'r1',
      leaveTypeName: 'Phép năm',
      part: 'MORNING',
    });

    await page.goto('/team-attendance');
    const row = getRecord(page, isMobile, 'Nguyễn Văn An');
    await expect(row).toContainText('Phép năm · Nghỉ sáng');
  });
});

test.describe('Admin', () => {
  test.beforeEach(async ({ page }) => {
    api = new FakeApi();
    api.addAccount(USERS.admin.email, 'ADMIN');
    await api.install(page);
    await new FakeCognito([USERS.admin]).install(page);
    await page.goto('/login');
    await logIn(page, USERS.admin);
    await expect(page).toHaveURL('/');
  });

  test('AC-7.01 Admin makes annual leave the same for everyone, with one more day from 5 years', async ({
    page,
    isMobile,
  }) => {
    await page.goto('/leave-settings');
    await getRecord(page, isMobile, 'Phép năm').click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Cách tính phép năm' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Xoá mức' }).nth(1).click();
    await expect(dialog.getByRole('combobox', { name: 'Áp dụng cho' })).toHaveCount(1);
    await dialog.getByRole('combobox', { name: 'Áp dụng cho' }).click();
    await page.getByRole('option', { name: 'Tất cả' }).click();
    await dialog.getByLabel('Ngày phép năm').fill('15');
    await dialog.getByRole('button', { name: 'Thêm mức' }).click();
    await dialog.getByLabel('Từ năm thâm niên').nth(1).fill('5');
    await dialog.getByLabel('Ngày phép năm').nth(1).fill('16');
    await dialog.getByRole('button', { name: 'Lưu' }).click();

    await expect(page.getByText('Đã lưu loại nghỉ.')).toBeVisible();
    expect(api.leaveTypes[0].balanceRule).toEqual({
      daysPerMonth: '1',
      carryOverCap: '6',
      yearlyRules: [
        { gender: null, minServiceYears: 1, yearlyDays: '15' },
        { gender: null, minServiceYears: 5, yearlyDays: '16' },
      ],
    });
  });
});
