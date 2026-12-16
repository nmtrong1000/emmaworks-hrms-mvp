import { expect, test, type Page } from '@playwright/test';
import { FakeApi } from './support/fake-api';
import { FakeCognito, type FakeUser, USERS, logIn } from './support/fake-cognito';
import { getRecord } from './support/records';

let api: FakeApi;

const NOW = new Date('2027-03-08T09:00:00+07:00');
const TODAY = '2027-03-08';
const TOMORROW = '2027-03-09';

function at(day: string, time: string): string {
  return new Date(`${day}T${time}:00+07:00`).toISOString();
}

async function start(page: Page, user: FakeUser, role: 'HR' | 'EMPLOYEE'): Promise<void> {
  await page.clock.install({ time: NOW });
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

test.describe('AC-6.01 an employee asks for a correction of a day', () => {
  test.describe('given the employee opened attendance', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.employee, 'EMPLOYEE');
      await page.goto('/attendance');
    });

    test('when nothing was asked yet, then the list says so', async ({ page }) => {
      const empty = page.getByText('Bạn chưa gửi yêu cầu nào.');

      await expect(empty).toBeVisible();
    });

    test('when the employee asks to correct today to 08:00–17:00, then it shows as pending', async ({
      page,
    }) => {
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
    });
  });

  test.describe('given the employee has a pending correction for today', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.employee, 'EMPLOYEE');
      api.addCorrectionRequest(api.employees[0], {
        workDate: TODAY,
        proposedCheckInAt: at(TODAY, '08:00'),
        proposedCheckOutAt: at(TODAY, '17:00'),
        reason: 'Quên chấm công',
      });
      await page.goto('/attendance');
    });

    test('when the employee cancels it, then it shows as cancelled', async ({ page }) => {
      const record = getOwnRequest(page, 'Quên chấm công');
      await record.getByRole('button', { name: 'Huỷ yêu cầu' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Huỷ yêu cầu' }).click();

      await expect(record.getByText('Đã huỷ', { exact: true })).toBeVisible();
      await expect(record.getByRole('button', { name: 'Huỷ yêu cầu' })).toHaveCount(0);
    });
  });
});

test.describe('AC-6.04 an employee registers overtime in advance', () => {
  test.describe('given overtime today was approved', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.employee, 'EMPLOYEE');
      const approved = api.addOvertimeRequest(api.employees[0], {
        workDate: TODAY,
        startAt: at(TODAY, '17:00'),
        endAt: at(TODAY, '18:30'),
        reason: 'Chốt số liệu',
      });
      Object.assign(approved, { status: 'APPROVED', countedMinutes: 60 });
    });

    test('when the employee opens attendance, then it shows the counted minutes', async ({
      page,
    }) => {
      await page.goto('/attendance');

      const record = getOwnRequest(page, 'Chốt số liệu');
      await expect(record).toContainText('Tăng ca');
      await expect(record).toContainText('Đã duyệt');
      await expect(record).toContainText('Tính 60 phút');
    });
  });

  test.describe('given the employee opened the overtime dialog for tomorrow', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.employee, 'EMPLOYEE');
      await page.goto('/attendance');
      await page.getByRole('button', { name: 'Đăng ký tăng ca' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Ngày').fill(TOMORROW);
      await dialog.getByLabel('Lý do').fill('Triển khai hệ thống');
    });

    test('when the end is before the start, then the form asks for a later end', async ({
      page,
    }) => {
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Từ giờ').fill('17:30');
      await dialog.getByLabel('Đến giờ').fill('17:00');
      await dialog.getByRole('button', { name: 'Lưu' }).click();

      await expect(dialog.getByText('Giờ kết thúc phải sau giờ bắt đầu.')).toBeVisible();
      expect(api.overtimeRequests).toEqual([]);
    });

    test('when the employee registers 17:30 to 19:30, then the request is pending', async ({
      page,
    }) => {
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Từ giờ').fill('17:30');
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
});

test.describe('AC-6.02 HR decides on corrections', () => {
  test.describe('given An and Bình asked to correct today', () => {
    let binhId: string;

    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr, 'HR');
      const an = addAn();
      const binh = api.addEmployee({
        code: 'NV002',
        fullName: 'Lê Văn Bình',
        workEmail: 'binh@emmaworks.store',
      });
      binhId = binh.id;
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
    });

    test('when HR approves An’s request, then it is approved', async ({ page, isMobile }) => {
      await getRecord(page, isMobile, 'Nguyễn Văn An')
        .getByRole('button', { name: 'Duyệt' })
        .click();
      await page.getByRole('dialog').getByRole('button', { name: 'Duyệt' }).click();

      await expect(page.getByText('Đã duyệt yêu cầu.')).toBeVisible();
      expect(api.correctionRequests.find((item) => item.employeeId !== binhId)?.status).toBe(
        'APPROVED',
      );
    });

    test('when HR rejects Bình’s request with a reason, then it is rejected with that reason', async ({
      page,
      isMobile,
    }) => {
      await getRecord(page, isMobile, 'Lê Văn Bình')
        .getByRole('button', { name: 'Từ chối' })
        .click();
      await page.getByRole('dialog').getByLabel('Lý do từ chối').fill('Không có xác nhận');
      await page.getByRole('dialog').getByRole('button', { name: 'Từ chối' }).click();

      await expect(page.getByText('Đã từ chối yêu cầu.')).toBeVisible();
      expect(api.correctionRequests.find((item) => item.employeeId === binhId)).toMatchObject({
        status: 'REJECTED',
        rejectionReason: 'Không có xác nhận',
      });
    });
  });
});

test.describe('AC-6.06 HR does not approve their own overtime', () => {
  const OVERTIME = {
    workDate: TODAY,
    startAt: at(TODAY, '17:00'),
    endAt: at(TODAY, '19:00'),
    reason: 'Chốt bảng lương',
  };

  test.describe('given another HR user is active and HR registered overtime for today', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr, 'HR');
      api.addOvertimeRequest(api.employees[0], OVERTIME);
    });

    test('when HR opens their overtime, then it waits for that user', async ({
      page,
      isMobile,
    }) => {
      await page.goto('/approvals/overtime');

      const record = getRecord(page, isMobile, 'Trần Thị Chi');
      await expect(record.getByText('Chờ nhân sự khác duyệt')).toBeVisible();
      await expect(record.getByRole('button', { name: 'Duyệt' })).toHaveCount(0);
    });
  });

  test.describe('given HR is the only active HR user and registered overtime for today', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr, 'HR');
      api.isOnlyActiveHr = true;
      api.addOvertimeRequest(api.employees[0], OVERTIME);
      await page.goto('/approvals/overtime');
    });

    test('when HR approves it, then it shows as self-approved', async ({ page, isMobile }) => {
      await getRecord(page, isMobile, 'Trần Thị Chi')
        .getByRole('button', { name: 'Duyệt' })
        .click();
      await page.getByRole('dialog').getByRole('button', { name: 'Duyệt' }).click();
      await expect(page.getByText('Đã duyệt yêu cầu.')).toBeVisible();
      await page.getByRole('combobox', { name: 'Trạng thái' }).click();
      await page.getByRole('option', { name: 'Đã duyệt' }).click();

      await expect(
        getRecord(page, isMobile, 'Trần Thị Chi').getByText('Tự duyệt (nhân sự duy nhất)'),
      ).toBeVisible();
    });
  });
});

test.describe('AC-6.03 HR corrects a day directly', () => {
  test.describe('given An checked in at 08:10 and HR at 08:05 today', () => {
    let anId: string;

    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr, 'HR');
      const an = addAn();
      anId = an.id;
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
    });

    test('when HR opens the daily list, then their own day has no correct button', async ({
      page,
      isMobile,
    }) => {
      await page.goto('/team-attendance');

      await expect(
        getRecord(page, isMobile, 'Trần Thị Chi').getByRole('button', { name: /^Sửa công/ }),
      ).toHaveCount(0);
    });

    test('when HR opens An’s day, then the dialog shows his check-in', async ({
      page,
      isMobile,
    }) => {
      await page.goto('/team-attendance');

      await getRecord(page, isMobile, 'Nguyễn Văn An').click();

      await expect(page.getByRole('dialog').getByLabel('Giờ vào')).toHaveValue('08:10');
    });

    test('when HR corrects An’s day to 08:00–17:00 with a note, then it is saved', async ({
      page,
      isMobile,
    }) => {
      await page.goto('/team-attendance');

      await getRecord(page, isMobile, 'Nguyễn Văn An').click();
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Giờ vào').fill('08:00');
      await dialog.getByLabel('Giờ ra').fill('17:00');
      await dialog.getByLabel('Ghi chú sửa công').fill('Máy chấm công lỗi');
      await dialog.getByRole('button', { name: 'Lưu' }).click();

      await expect(page.getByText('Đã cập nhật giờ công.')).toBeVisible();
      expect(api.correctedDays).toEqual([
        {
          employeeId: anId,
          date: TODAY,
          checkInAt: at(TODAY, '08:00'),
          checkOutAt: at(TODAY, '17:00'),
          note: 'Máy chấm công lỗi',
        },
      ]);
    });
  });
});
