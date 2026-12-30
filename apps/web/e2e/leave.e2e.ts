import { expect, test, type Locator, type Page } from '@playwright/test';
import { FakeApi } from './support/fake-api';
import { FakeCognito, type FakeUser, USERS, logIn } from './support/fake-cognito';
import { getRecord } from './support/records';

let api: FakeApi;

const NOW = new Date('2027-03-08T09:00:00+07:00');
const TODAY = '2027-03-08';
const SATURDAY = '2027-03-13';
const MONDAY = '2027-03-15';
const TUESDAY = '2027-03-16';

async function start(page: Page, user: FakeUser, role: 'HR' | 'EMPLOYEE'): Promise<void> {
  await page.clock.install({ time: NOW });
  api = new FakeApi();
  api.companyToday = TODAY;
  const own = api.addEmployee({ code: 'NV900', fullName: 'Trần Thị Chi', workEmail: user.email });
  api.ownEmployeeId = own.id;
  api.addAccount(user.email, role, own.id);
  await api.install(page);
  await new FakeCognito([user]).install(page);
  await page.goto('/login');
  await logIn(page, user);
  await expect(page).toHaveURL('/');
}

async function pickDay(page: Page, label: string, day: string): Promise<void> {
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(label, { exact: true }).fill(day);
}

async function fillMondayAfternoonToTuesday(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Gửi yêu cầu nghỉ' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: 'Nhiều ngày' }).click();
  await pickDay(page, 'Nghỉ từ', MONDAY);
  await pickDay(page, 'Đến hết', TUESDAY);
  await dialog
    .getByRole('radiogroup', { name: 'Buổi bắt đầu' })
    .getByRole('radio', { name: 'Buổi chiều' })
    .click();
  await dialog.getByLabel('Lý do').fill('Việc gia đình');
}

const MONDAY_ONLY = {
  startDate: MONDAY,
  startHalf: 'MORNING',
  endDate: MONDAY,
  endHalf: 'AFTERNOON',
} as const;

test.describe('AC-7.05 an employee requests leave and follows it', () => {
  test.describe('given the employee opened their leave', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.employee, 'EMPLOYEE');
      await page.goto('/leave');
    });

    test('when nothing was asked yet, then the balance and an empty list show', async ({
      page,
    }) => {
      const heading = page.getByRole('heading', { name: /Phép năm/ });

      await expect(heading).toBeVisible();
      await expect(page.getByText('Bạn chưa có yêu cầu nghỉ phép nào')).toBeVisible();
    });

    test('when the employee fills Monday afternoon to Tuesday, then the form counts 1.5 days and 10.5 left', async ({
      page,
    }) => {
      await fillMondayAfternoonToTuesday(page);

      const dialog = page.getByRole('dialog');
      await expect(
        dialog.getByText(
          'Nghỉ 1,5 ngày làm việc: từ chiều T2 2027-03-15 đến hết ngày T3 2027-03-16.',
        ),
      ).toBeVisible();
      await expect(
        dialog.getByText('Đi làm lại từ sáng T4 2027-03-17. Phép năm còn lại 10,5 ngày.'),
      ).toBeVisible();
    });

    test('when the employee sends Monday afternoon to Tuesday, then it is approved automatically', async ({
      page,
      isMobile,
    }) => {
      await fillMondayAfternoonToTuesday(page);
      await page.getByRole('dialog').getByRole('button', { name: 'Gửi yêu cầu' }).click();

      await expect(page.getByText('Yêu cầu nghỉ phép đã được duyệt.')).toBeVisible();
      const record = getRecord(page, isMobile, 'Việc gia đình');
      await expect(record).toContainText('Phép năm');
      await expect(record).toContainText('1,5 ngày');
      await expect(record.getByText('Đã duyệt', { exact: true }).first()).toBeVisible();
      await expect(record).toContainText('Tự động duyệt');
      expect(api.leaveRequests[0]).toMatchObject({
        startDate: MONDAY,
        startHalf: 'AFTERNOON',
        endDate: TUESDAY,
        endHalf: 'AFTERNOON',
        reason: 'Việc gia đình',
      });
    });
  });

  test.describe('given the employee has pending leave on Monday', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.employee, 'EMPLOYEE');
      api.addLeaveRequest(api.employees[0], { ...MONDAY_ONLY, reason: 'Việc gia đình' });
      await page.goto('/leave');
    });

    test('when the employee cancels it, then it shows as cancelled', async ({ page, isMobile }) => {
      const record = getRecord(page, isMobile, 'Việc gia đình');
      await record.getByRole('button', { name: 'Thao tác' }).click();
      await page.getByRole('menuitem', { name: 'Huỷ yêu cầu' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Huỷ yêu cầu' }).click();

      await expect(record.getByText('Đã huỷ', { exact: true }).first()).toBeVisible();
      expect(api.leaveRequests[0].status).toBe('CANCELLED');
    });
  });

  test.describe('given sick leave on Monday has no file', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.employee, 'EMPLOYEE');
      api.addLeaveRequest(api.employees[0], {
        ...MONDAY_ONLY,
        leaveTypeId: api.leaveTypes[1].id,
        reason: 'Sốt cao',
      });
      await page.goto('/leave');
    });

    test('when the employee attaches one, then it shows on the request', async ({
      page,
      isMobile,
    }) => {
      const record = getRecord(page, isMobile, 'Sốt cao');
      await record.getByRole('button', { name: 'Thao tác' }).click();
      await page.getByRole('menuitem', { name: 'Thêm tệp' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.locator('input[type=file]').setInputFiles({
        name: 'giay-kham.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('%PDF-1.4 visit'),
      });
      await dialog.getByRole('button', { name: 'Tải lên', exact: true }).click();

      await expect(page.getByText('Đã lưu tệp đính kèm.')).toBeVisible();
      await expect(record.getByText('giay-kham.pdf')).toBeVisible();
      expect(api.leaveRequests[0].attachment?.fileName).toBe('giay-kham.pdf');
    });
  });

  test.describe('given sick leave on Monday has a file', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.employee, 'EMPLOYEE');
      api.addLeaveRequest(api.employees[0], {
        ...MONDAY_ONLY,
        leaveTypeId: api.leaveTypes[1].id,
        reason: 'Sốt cao',
        attachment: {
          fileName: 'giay-kham.pdf',
          contentType: 'application/pdf',
          sizeBytes: 14,
          uploadedAt: NOW.toISOString(),
        },
      });
      await page.goto('/leave');
    });

    test('when the employee replaces it, then only the new file stays', async ({
      page,
      isMobile,
    }) => {
      const record = getRecord(page, isMobile, 'Sốt cao');
      await record.getByRole('button', { name: 'Thao tác' }).click();
      await page.getByRole('menuitem', { name: 'Thay tệp' }).click();
      const dialog = page.getByRole('dialog');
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
  });
});

test.describe('AC-7.06 a leave request is refused when it breaks a rule', () => {
  test.describe('given the employee opened the leave form', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.employee, 'EMPLOYEE');
      await page.goto('/leave');
      await page.getByRole('button', { name: 'Gửi yêu cầu nghỉ' }).click();
    });

    test('when they pick a Saturday, then the form asks for a working day', async ({ page }) => {
      await pickDay(page, 'Ngày nghỉ', SATURDAY);
      await page.getByRole('dialog').getByLabel('Lý do').click();

      await expect(page.getByText('Hãy chọn một ngày làm việc.')).toBeVisible();
    });
  });
});

test.describe('the leave form fits the leave that is left', () => {
  async function openForm(page: Page, balance: Partial<FakeApi['leaveBalance']>): Promise<Locator> {
    await start(page, USERS.employee, 'EMPLOYEE');
    api.leaveBalance = { ...api.leaveBalance, ...balance };
    await page.goto('/leave');
    await page.getByRole('button', { name: 'Gửi yêu cầu nghỉ' }).click();
    return page.getByRole('dialog');
  }

  for (const { given, balance, hint } of [
    {
      given: 'no annual leave is left',
      balance: { availableDays: '0' },
      hint: 'Đã chọn sẵn vì bạn hết phép năm 2027.',
    },
    {
      given: 'annual leave is not calculated yet',
      balance: { status: 'NOT_CALCULATED', availableDays: '0' },
      hint: 'Đã chọn sẵn vì bạn chưa có phép năm.',
    },
  ] as const) {
    test.describe(`given ${given}`, () => {
      test('when the employee opens the form, then unpaid leave is chosen and says why', async ({
        page,
      }) => {
        const dialog = await openForm(page, balance);

        await expect(dialog.getByRole('radio', { name: 'Nghỉ không lương' })).toBeChecked();
        await expect(dialog.getByRole('combobox', { name: 'Loại nghỉ' })).toContainText(
          'Nghỉ không lương',
        );
        await expect(dialog.getByText(hint)).toBeVisible();
      });
    });
  }

  test.describe('given 1 day of annual leave is left', () => {
    test('when the employee asks for 2 days, then the form offers unpaid leave instead', async ({
      page,
    }) => {
      const dialog = await openForm(page, { availableDays: '1' });
      await dialog.getByRole('radio', { name: 'Nhiều ngày' }).click();
      await pickDay(page, 'Nghỉ từ', MONDAY);
      await pickDay(page, 'Đến hết', TUESDAY);
      await dialog.getByLabel('Lý do').fill('Du lịch');

      await expect(
        dialog.getByText('Bạn chỉ còn 1 ngày phép, yêu cầu này cần 2 ngày.'),
      ).toBeVisible();
      await expect(dialog.getByRole('button', { name: 'Gửi yêu cầu' })).toBeDisabled();

      await dialog.getByRole('button', { name: 'Chuyển sang nghỉ không lương' }).click();
      await dialog.getByRole('button', { name: 'Gửi yêu cầu' }).click();

      await expect(page.getByText('Đã gửi yêu cầu nghỉ phép.')).toBeVisible();
      expect(api.leaveRequests[0]).toMatchObject({
        leaveTypeName: 'Nghỉ không lương',
        reason: 'Du lịch',
      });
    });
  });

  test.describe('given the employee fills sick leave with a medical certificate', () => {
    let dialog: Locator;

    test.beforeEach(async ({ page }) => {
      dialog = await openForm(page, {});
      await dialog.getByRole('radio', { name: 'Nghỉ không lương' }).click();
      await dialog.getByRole('combobox', { name: 'Loại nghỉ' }).click();
      await page.getByRole('option', { name: 'Nghỉ ốm' }).click();
      await pickDay(page, 'Ngày nghỉ', MONDAY);
      await dialog.locator('input[type=file]').setInputFiles({
        name: 'giay-kham.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('%PDF-1.4 visit'),
      });
    });

    test('when they send it without a reason, then the request is sent with the file', async ({
      page,
    }) => {
      await expect(dialog.getByLabel('Lý do (không bắt buộc)')).toBeVisible();
      await dialog.getByRole('button', { name: 'Gửi yêu cầu' }).click();

      await expect(page.getByText('Đã gửi yêu cầu nghỉ phép.')).toBeVisible();
      expect(api.leaveRequests[0]).toMatchObject({
        leaveTypeName: 'Nghỉ ốm',
        reason: '',
        attachment: { fileName: 'giay-kham.pdf' },
      });
    });

    test('when the file cannot be saved, then the request is sent once and the page says so', async ({
      page,
    }) => {
      await page.route('**/me/leave-requests/*/attachment-uploads', (route) => route.abort());
      await dialog.getByRole('button', { name: 'Gửi yêu cầu' }).click();

      await expect(page.locator('mat-snack-bar-container')).toContainText('chưa lưu được tệp');
      await expect(dialog).toHaveCount(0);
      expect(api.leaveRequests).toHaveLength(1);
    });
  });
});

test.describe('AC-7.07 HR decides on leave requests', () => {
  test.describe('given An asked for annual leave on Monday', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr, 'HR');
      const an = api.addEmployee({
        code: 'NV001',
        fullName: 'Nguyễn Văn An',
        workEmail: 'an@emmaworks.store',
      });
      api.addLeaveRequest(an, { ...MONDAY_ONLY, reason: 'Khám bệnh' });
      await page.goto('/approvals/leave');
    });

    test('when HR approves it, then it is approved', async ({ page, isMobile }) => {
      const row = getRecord(page, isMobile, 'Nguyễn Văn An');
      await row.getByRole('button', { name: 'Duyệt' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Duyệt' }).click();

      await expect(page.getByText('Đã duyệt yêu cầu nghỉ phép.')).toBeVisible();
      expect(api.leaveRequests[0].status).toBe('APPROVED');
    });
  });
});

test.describe('AC-7.10 approved leave shows in attendance', () => {
  test.describe('given An has the morning off today', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr, 'HR');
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
        date: TODAY,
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
    });

    test('when HR opens the daily attendance list, then it shows the half', async ({
      page,
      isMobile,
    }) => {
      await page.goto('/team-attendance');

      await expect(getRecord(page, isMobile, 'Nguyễn Văn An')).toContainText(
        'Phép năm · Nghỉ sáng',
      );
    });
  });
});

test.describe('AC-7.01 Admin manages leave types and the annual balance rule', () => {
  test.beforeEach(async ({ page }) => {
    api = new FakeApi();
    api.addAccount(USERS.admin.email, 'ADMIN');
    await api.install(page);
    await new FakeCognito([USERS.admin]).install(page);
    await page.goto('/login');
    await logIn(page, USERS.admin);
    await expect(page).toHaveURL('/');
  });

  test.describe('given Admin opened annual leave', () => {
    let dialog: Locator;

    test.beforeEach(async ({ page, isMobile }) => {
      await page.goto('/leave-settings');
      await getRecord(page, isMobile, 'Phép năm').click();
      dialog = page.getByRole('dialog');
    });

    test('when Admin makes it the same for everyone with one more day from 5 years, then the rule is saved', async ({
      page,
    }) => {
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
});

test.describe('AC-14.09 an employee without a contract has no annual leave to use', () => {
  test.describe('given the employee has no contract', () => {
    test('when they request annual leave, then they read why and nothing is listed', async ({
      page,
    }) => {
      await start(page, USERS.employee, 'EMPLOYEE');
      await page.goto('/leave');
      await page.route('http://localhost:3000/me/leave-requests', (route) =>
        route.request().method() === 'POST'
          ? route.fulfill({
              status: 422,
              headers: { 'access-control-allow-origin': '*' },
              json: {
                error: { code: 'LEAVE_NO_CONTRACT', message: 'x', details: [] },
                meta: { requestId: 'r' },
              },
            })
          : route.fallback(),
      );
      await fillMondayAfternoonToTuesday(page);
      await page.getByRole('dialog').getByRole('button', { name: 'Gửi yêu cầu' }).click();

      await expect(page.locator('mat-snack-bar-container')).toContainText(
        'Bạn chưa có hợp đồng nên chưa dùng được phép năm.',
      );
      expect(api.leaveRequests).toEqual([]);
    });
  });
});
