import { expect, test, type Page } from '@playwright/test';
import { FakeApi } from './support/fake-api';
import { FakeCognito, type FakeUser, USERS, logIn } from './support/fake-cognito';
import { getRecord } from './support/records';

let api: FakeApi;

/** Today and tomorrow in Asia/Ho_Chi_Minh, as the app shows them. */
const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
const TODAY = DAY.format(new Date());
const TOMORROW = DAY.format(new Date(Date.now() + 24 * 60 * 60 * 1000));

function at(day: string, time: string): string {
  return new Date(`${day}T${time}:00+07:00`).toISOString();
}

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

/** One request under "Yêu cầu của tôi" on "Chấm công", a list on every screen size. */
function getOwnRequest(page: Page, text: string) {
  return page.getByRole('listitem').filter({ hasText: text });
}

function addAn() {
  return api.addEmployee({
    code: 'NV001',
    fullName: 'Nguyễn Văn An',
    workEmail: 'an@emmaworks.store',
  });
}

test.describe('Employee', () => {
  test.beforeEach(({ page }) => start(page, USERS.employee, 'EMPLOYEE'));

  test('AC-6.01 an employee asks for a correction, sees it pending and cancels it', async ({
    page,
  }) => {
    await page.goto('/attendance');
    await expect(page.getByText('Bạn chưa gửi yêu cầu nào.')).toBeVisible();

    await page.getByRole('button', { name: 'Đề nghị sửa công' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Giờ vào').fill('08:00');
    await dialog.getByLabel('Giờ ra').fill('17:00');
    await dialog.getByLabel('Lý do').fill('Quên chấm công');
    await dialog.getByRole('button', { name: 'Lưu' }).click();

    await expect(page.getByText('Đã gửi yêu cầu.')).toBeVisible();
    const record = getOwnRequest(page, 'Quên chấm công');
    await expect(record).toContainText('Sửa công');
    await expect(record).toContainText(`${TODAY} · 08:00–17:00`);
    await expect(record.getByText('Chờ duyệt', { exact: true })).toBeVisible();
    expect(api.correctionRequests[0]).toMatchObject({
      workDate: TODAY,
      proposedCheckInAt: at(TODAY, '08:00'),
      proposedCheckOutAt: at(TODAY, '17:00'),
      reason: 'Quên chấm công',
    });

    await record.getByRole('button', { name: 'Huỷ yêu cầu' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Huỷ yêu cầu' }).click();
    await expect(record.getByText('Đã huỷ', { exact: true })).toBeVisible();
    await expect(record.getByRole('button', { name: 'Huỷ yêu cầu' })).toHaveCount(0);
  });

  test('AC-6.04 an employee registers overtime in advance and sees the counted minutes', async ({
    page,
  }) => {
    const own = api.employees[0];
    const approved = api.addOvertimeRequest(own, {
      workDate: TODAY,
      startAt: at(TODAY, '17:00'),
      endAt: at(TODAY, '18:30'),
      reason: 'Chốt số liệu',
    });
    Object.assign(approved, { status: 'APPROVED', countedMinutes: 60 });
    await page.goto('/attendance');
    const approvedRecord = getOwnRequest(page, 'Chốt số liệu');
    await expect(approvedRecord).toContainText('Tăng ca');
    await expect(approvedRecord).toContainText('Đã duyệt');
    await expect(approvedRecord).toContainText('Tính 60 phút');

    await page.getByRole('button', { name: 'Đăng ký tăng ca' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Ngày').fill(TOMORROW);
    await dialog.getByLabel('Từ giờ').fill('17:30');
    await dialog.getByLabel('Đến giờ').fill('17:00');
    await dialog.getByLabel('Lý do').fill('Triển khai hệ thống');
    await dialog.getByRole('button', { name: 'Lưu' }).click();
    await expect(dialog.getByText('Giờ kết thúc phải sau giờ bắt đầu.')).toBeVisible();
    await dialog.getByLabel('Đến giờ').fill('19:30');
    await dialog.getByRole('button', { name: 'Lưu' }).click();

    await expect(page.getByText('Đã gửi yêu cầu.')).toBeVisible();
    await expect(getOwnRequest(page, 'Triển khai hệ thống')).toContainText('Chờ duyệt');
    expect(api.overtimeRequests[0]).toMatchObject({
      workDate: TOMORROW,
      startAt: at(TOMORROW, '17:30'),
      endAt: at(TOMORROW, '19:30'),
    });
  });
});

test.describe('HR', () => {
  test.beforeEach(({ page }) => start(page, USERS.hr, 'HR'));

  test('AC-6.02 HR approves one correction and rejects another with a reason', async ({
    page,
    isMobile,
  }) => {
    const an = addAn();
    const binh = api.addEmployee({
      code: 'NV002',
      fullName: 'Lê Văn Bình',
      workEmail: 'binh@emmaworks.store',
    });
    const times = {
      workDate: TODAY,
      proposedCheckInAt: at(TODAY, '08:00'),
      proposedCheckOutAt: at(TODAY, '17:00'),
    };
    api.addCorrectionRequest(an, { ...times, reason: 'Quên chấm công' });
    api.addCorrectionRequest(binh, { ...times, reason: 'Máy chấm công lỗi' });
    await page.goto('/approvals');
    await page.getByRole('tab', { name: 'Sửa công' }).click();
    await expect(page).toHaveURL('/approvals/corrections');

    await getRecord(page, isMobile, 'Nguyễn Văn An').getByRole('button', { name: 'Duyệt' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Duyệt' }).click();
    await expect(page.getByText('Đã duyệt yêu cầu.')).toBeVisible();

    await getRecord(page, isMobile, 'Lê Văn Bình').getByRole('button', { name: 'Từ chối' }).click();
    await page.getByRole('dialog').getByLabel('Lý do từ chối').fill('Không có xác nhận');
    await page.getByRole('dialog').getByRole('button', { name: 'Từ chối' }).click();
    await expect(page.getByText('Đã từ chối yêu cầu.')).toBeVisible();

    expect(api.correctionRequests.map(({ status }) => status).sort()).toEqual([
      'APPROVED',
      'REJECTED',
    ]);
    expect(api.correctionRequests.find((item) => item.employeeId === binh.id)).toMatchObject({
      rejectionReason: 'Không có xác nhận',
    });
    await expect(page.getByText('Không còn yêu cầu nào chờ duyệt.')).toBeVisible();
  });

  test('AC-6.06 HR waits for another HR user on their own overtime', async ({ page, isMobile }) => {
    api.addOvertimeRequest(api.employees[0], {
      workDate: TODAY,
      startAt: at(TODAY, '17:00'),
      endAt: at(TODAY, '19:00'),
      reason: 'Chốt bảng lương',
    });
    await page.goto('/approvals/overtime');

    const record = getRecord(page, isMobile, 'Trần Thị Chi');
    await expect(record.getByText('Chờ nhân sự khác duyệt')).toBeVisible();
    await expect(record.getByRole('button', { name: 'Duyệt' })).toHaveCount(0);
  });

  test('AC-6.06 the only active HR user approves their own overtime as self-approved', async ({
    page,
    isMobile,
  }) => {
    api.isOnlyActiveHr = true;
    api.addOvertimeRequest(api.employees[0], {
      workDate: TODAY,
      startAt: at(TODAY, '17:00'),
      endAt: at(TODAY, '19:00'),
      reason: 'Chốt bảng lương',
    });
    await page.goto('/approvals/overtime');

    await getRecord(page, isMobile, 'Trần Thị Chi').getByRole('button', { name: 'Duyệt' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Duyệt' }).click();
    await expect(page.getByText('Đã duyệt yêu cầu.')).toBeVisible();

    await page.getByRole('combobox', { name: 'Trạng thái' }).click();
    await page.getByRole('option', { name: 'Đã duyệt' }).click();
    await expect(
      getRecord(page, isMobile, 'Trần Thị Chi').getByText('Tự duyệt (nhân sự duy nhất)'),
    ).toBeVisible();
  });

  test('AC-6.03 HR corrects another employee’s day directly with a note', async ({
    page,
    isMobile,
  }) => {
    const an = addAn();
    const day = {
      date: TODAY,
      dayType: 'WORKING_DAY' as const,
      dayName: null,
      shiftName: 'Hành chính',
      shiftStartTime: '08:00',
      shiftEndTime: '17:00',
      checkOutAt: null,
      status: 'INCOMPLETE' as const,
      late: true,
      departmentName: 'Kế toán',
    };
    api.attendanceDays.push(
      {
        ...day,
        employeeId: an.id,
        employeeCode: an.code,
        fullName: an.fullName,
        checkInAt: at(TODAY, '08:10'),
        canCorrect: true,
      },
      {
        ...day,
        employeeId: api.employees[0].id,
        employeeCode: 'NV900',
        fullName: 'Trần Thị Chi',
        checkInAt: at(TODAY, '08:05'),
        canCorrect: false,
      },
    );
    await page.goto('/team-attendance');

    await expect(
      getRecord(page, isMobile, 'Trần Thị Chi').getByRole('button', { name: 'Sửa công' }),
    ).toHaveCount(0);
    await getRecord(page, isMobile, 'Nguyễn Văn An')
      .getByRole('button', { name: 'Sửa công' })
      .click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel('Giờ vào')).toHaveValue('08:10');
    await dialog.getByLabel('Giờ vào').fill('08:00');
    await dialog.getByLabel('Giờ ra').fill('17:00');
    await dialog.getByLabel('Ghi chú sửa công').fill('Máy chấm công lỗi');
    await dialog.getByRole('button', { name: 'Lưu' }).click();

    await expect(page.getByText('Đã cập nhật giờ công.')).toBeVisible();
    expect(api.correctedDays).toEqual([
      {
        employeeId: an.id,
        date: TODAY,
        checkInAt: at(TODAY, '08:00'),
        checkOutAt: at(TODAY, '17:00'),
        note: 'Máy chấm công lỗi',
      },
    ]);
  });
});
