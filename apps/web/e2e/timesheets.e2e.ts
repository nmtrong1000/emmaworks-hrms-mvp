import { expect, test, type Page } from '@playwright/test';
import { FakeApi, S3 } from './support/fake-api';
import { FakeCognito, type FakeUser, USERS, logIn } from './support/fake-cognito';
import { getRecord } from './support/records';

let api: FakeApi;
let anId: string;

async function start(
  page: Page,
  user: FakeUser,
  role: 'HR' | 'EMPLOYEE',
  now = '2027-04-01T09:00:00+07:00',
): Promise<void> {
  await page.clock.install({ time: new Date(now) });
  api = new FakeApi();
  const own = api.addEmployee({ code: 'NV900', fullName: 'Trần Thị Mai', workEmail: user.email });
  api.ownEmployeeId = own.id;
  api.addAccount(user.email, role, own.id);
  await api.install(page);
  await new FakeCognito([user]).install(page);
  await page.goto('/login');
  await logIn(page, user);
  await expect(page).toHaveURL('/');
}

function addAn(fields: Parameters<FakeApi['addTimesheet']>[1] = {}) {
  const an = api.addEmployee({
    code: 'NV001',
    fullName: 'Nguyễn Văn An',
    workEmail: 'an@emmaworks.store',
  });
  anId = an.id;
  api.addTimesheet(an, fields);
  return an;
}

function addDay(date: string, fields: Partial<FakeApi['timesheetDays'][number]>): void {
  api.timesheetDays.push({
    date,
    dayType: 'WORKING_DAY',
    dayName: null,
    shiftName: 'Hành chính',
    shiftStartTime: '08:00',
    shiftEndTime: '17:00',
    checkInAt: null,
    checkOutAt: null,
    status: 'ABSENT',
    late: false,
    leaves: [],
    overtimeMinutes: 0,
    ...fields,
  });
}

function getTotal(page: Page, label: string) {
  return page
    .getByRole('term')
    .filter({ hasText: new RegExp(`^\\s*${label}\\s*$`) })
    .locator('xpath=following-sibling::dd[1]');
}

test.describe('AC-10.01 HR sees the totals of each employee of a month', () => {
  test.describe('given An worked 20 of 23 days in March 2027', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr, 'HR');
      addAn({ workedDays: '20', lateArrivals: 2, absentDays: '1', incompleteDays: '1' });
    });

    test('when HR opens March from the menu, then the totals of An are listed', async ({
      page,
      isMobile,
    }) => {
      if (isMobile) await page.getByRole('button', { name: 'Mở menu' }).click();
      await page.getByRole('link', { name: 'Bảng công tháng' }).click();
      await page.getByRole('button', { name: 'Tháng trước' }).click();

      await expect(page).toHaveURL('/timesheets?month=2027-03');
      await expect(page.getByText('Cả kỳ: 23 ngày công')).toBeVisible();
      await expect(getRecord(page, isMobile, 'Nguyễn Văn An')).toContainText('20 / 23');
    });

    test('when HR searches a name that no one has, then the list says so', async ({ page }) => {
      await page.goto('/timesheets?month=2027-03');
      await page.getByRole('searchbox', { name: 'Tìm họ tên, mã nhân viên' }).fill('Zed');

      await expect(page.getByText('Thử tìm hoặc lọc theo cách khác.')).toBeVisible();
    });
  });
});

test.describe('AC-10.06 HR exports a month', () => {
  test.describe('given nothing is left to settle in March 2027', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr, 'HR');
      addAn();
      await page.goto('/timesheets?month=2027-03');
    });

    test('when HR exports it, then the file downloads', async ({ page }) => {
      const download = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Xuất Excel' }).click();

      expect((await download).url()).toBe(`${S3}/exports/2027-03`);
      expect(api.calls).toContain('POST /reports/timesheet-months/2027-03/export');
    });
  });
});

test.describe('AC-10.09 the current month is provisional', () => {
  test.describe('given today is 2027-03-17', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr, 'HR', '2027-03-17T09:00:00+07:00');
      Object.assign(api.timesheetMonth, { countedTo: '2027-03-16', provisional: true });
      addAn();
    });

    test('when HR opens the timesheet, then it is March and says the numbers are provisional', async ({
      page,
    }) => {
      await page.goto('/timesheets');

      await expect(page.getByText('Tạm tính đến hết 2027-03-16')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Tháng sau' })).toBeDisabled();
    });
  });
});

test.describe('AC-10.12 the page lists what stops the export', () => {
  test.describe('given one overtime request is pending and An did not check out on 2027-03-11', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr, 'HR');
      addAn({ incompleteDays: '1' });
      Object.assign(api.timesheetMonth, {
        pendingOvertime: 1,
        missingCheckOuts: [{ employeeId: anId, fullName: 'Nguyễn Văn An', date: '2027-03-11' }],
        canExport: false,
      });
      await page.goto('/timesheets?month=2027-03');
    });

    test('when HR opens the month, then both are listed and the export is disabled', async ({
      page,
    }) => {
      await expect(page.getByText('Còn 2 việc cần xử lý trước khi xuất Excel')).toBeVisible();
      await expect(page.getByRole('link', { name: 'Yêu cầu tăng ca 1' })).toHaveAttribute(
        'href',
        '/approvals/overtime',
      );
      await expect(page.getByRole('button', { name: 'Ngày thiếu giờ ra 1' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Xuất Excel' })).toBeDisabled();
    });

    test('when HR follows the missing check-out, then the days of An open', async ({ page }) => {
      await page.getByRole('button', { name: 'Ngày thiếu giờ ra 1' }).click();
      await page.getByRole('link', { name: 'Nguyễn Văn An 2027-03-11' }).click();

      await expect(page).toHaveURL(`/timesheets/${anId}?month=2027-03`);
      await expect(page.getByRole('heading', { name: 'Nguyễn Văn An' })).toBeVisible();
    });
  });
});

test.describe('AC-10.12 a request that arrives after the page loaded stops the export', () => {
  test.describe('given HR opened March 2027 with nothing to settle', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr, 'HR');
      addAn();
      await page.goto('/timesheets?month=2027-03');
      await expect(page.getByRole('button', { name: 'Xuất Excel' })).toBeEnabled();
    });

    test('when a leave request comes in and HR exports, then the page says why not', async ({
      page,
    }) => {
      Object.assign(api.timesheetMonth, { pendingLeave: 1, canExport: false });
      await page.getByRole('button', { name: 'Xuất Excel' }).click();

      await expect(page.getByText('Chưa xuất được: tháng này còn yêu cầu')).toBeVisible();
      await expect(page.getByRole('link', { name: 'Yêu cầu nghỉ phép 1' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Xuất Excel' })).toBeDisabled();
    });
  });
});

test.describe('AC-10.15 HR sees and corrects the days of an employee', () => {
  test.describe('given An was absent on 2027-03-09 and did not check out on 2027-03-11', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr, 'HR');
      addAn({
        absentDays: '1',
        incompleteDays: '1',
        paidLeaveDays: '1',
      });
      addDay('2027-03-09', {});
      addDay('2027-03-10', {
        status: 'OFF',
        leaves: [{ leaveTypeName: 'Phép năm', paid: true, part: 'FULL_DAY' }],
      });
      addDay('2027-03-11', { checkInAt: '2027-03-11T00:55:00.000Z', status: 'INCOMPLETE' });
      addDay('2027-03-14', { dayType: 'REST_DAY', status: 'OFF' });
      await page.goto('/timesheets?month=2027-03');
      await page.getByRole('link', { name: 'Nguyễn Văn An' }).filter({ visible: true }).click();
    });

    test('when HR opens An, then each day has its status and the leave its type', async ({
      page,
      isMobile,
    }) => {
      await expect(getRecord(page, isMobile, '2027-03-09')).toContainText('Vắng');
      await expect(getRecord(page, isMobile, '2027-03-11')).toContainText('Thiếu check-out');
      await expect(page.getByText('2027-03-14')).toHaveCount(0);
      await expect(getRecord(page, isMobile, '2027-03-10')).toContainText('Phép năm');
    });

    test('when HR corrects 2027-03-11, then the day is complete', async ({ page, isMobile }) => {
      await page
        .getByRole('button', { name: 'Sửa công: 2027-03-11' })
        .filter({ visible: true })
        .click();
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Giờ ra').fill('1720');
      await dialog.getByLabel('Ghi chú sửa công').fill('Quên check-out');
      await dialog.getByRole('button', { name: 'Lưu' }).click();

      await expect(page.getByText('Đã cập nhật giờ công.')).toBeVisible();
      await expect(getRecord(page, isMobile, '2027-03-11')).toContainText('Có mặt');
      expect(api.correctedDays).toEqual([
        {
          employeeId: anId,
          date: '2027-03-11',
          checkInAt: '2027-03-11T00:55:00.000Z',
          checkOutAt: '2027-03-11T10:20:00.000Z',
          note: 'Quên check-out',
        },
      ]);
    });

    test('when HR enters an end before the start, then the start says so', async ({ page }) => {
      await page
        .getByRole('button', { name: 'Sửa công: 2027-03-11' })
        .filter({ visible: true })
        .click();
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Giờ ra').fill('00:12');
      await dialog.getByLabel('Ghi chú sửa công').click();

      await expect(dialog.getByLabel('Giờ vào')).toHaveAccessibleDescription(
        'Giờ kết thúc phải sau giờ bắt đầu.',
      );
      await expect(dialog.getByLabel('Giờ ra')).toHaveAttribute('aria-invalid', 'true');
      await expect(dialog.getByLabel('Giờ ra')).toHaveValue('00:12');
    });

    test('when HR goes back, then the list still shows March', async ({ page }) => {
      await page
        .getByRole('navigation', { name: 'Đường dẫn trang' })
        .getByRole('link', { name: 'Bảng công tháng' })
        .click();

      await expect(page).toHaveURL('/timesheets?month=2027-03');
    });
  });
});

test.describe('AC-10.10 leave with a check-in is flagged for HR', () => {
  test.describe('given An was on annual leave on 2027-03-10 and checked in', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr, 'HR');
      const an = addAn({ paidLeaveDays: '1', checkedInOnLeaveDates: ['2027-03-10'] });
      for (const [day, reason] of [
        ['2027-03-10', 'Khám bệnh'],
        ['2027-03-22', 'Về quê'],
      ]) {
        api.addLeaveRequest(an, {
          startDate: day,
          startHalf: 'MORNING',
          endDate: day,
          endHalf: 'AFTERNOON',
          reason,
          status: 'APPROVED',
          canDecide: false,
          canCancel: true,
        });
      }
      addDay('2027-03-10', {
        checkInAt: '2027-03-10T01:00:00.000Z',
        checkOutAt: '2027-03-10T10:00:00.000Z',
        status: 'PRESENT',
        leaves: [{ leaveTypeName: 'Phép năm', paid: true, part: 'FULL_DAY' }],
      });
    });

    test('when HR opens the month and then An, then both pages say so', async ({
      page,
      isMobile,
    }) => {
      await page.goto('/timesheets?month=2027-03');
      const flag = getRecord(page, isMobile, 'Nguyễn Văn An').getByRole('img', {
        name: 'Chấm công khi nghỉ phép: 2027-03-10',
      });
      await expect(flag).toBeVisible();

      await page.getByRole('link', { name: 'Nguyễn Văn An' }).filter({ visible: true }).click();
      await expect(page.getByRole('button', { name: 'Chấm công khi nghỉ phép 1' })).toBeVisible();
      await expect(getRecord(page, isMobile, '2027-03-10')).toContainText(
        'Chấm công khi nghỉ phép',
      );
    });

    test('when HR opens the day in the card, then only the leave request of that day is listed', async ({
      page,
      isMobile,
    }) => {
      await page.goto(`/timesheets/${anId}?month=2027-03`);
      await page.getByRole('button', { name: 'Chấm công khi nghỉ phép 1' }).click();
      await page.getByRole('link', { name: '2027-03-10 Phép năm' }).click();

      const request = getRecord(page, isMobile, 'Nguyễn Văn An');
      await expect(request).toHaveCount(1);
      await expect(request).toContainText('Khám bệnh');
      await expect(page.getByRole('tab', { name: 'Nghỉ phép' })).toHaveAttribute(
        'aria-selected',
        'true',
      );

      await request.getByRole('button', { name: 'Thao tác' }).click();
      await page.getByRole('menuitem', { name: 'Huỷ yêu cầu' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Huỷ yêu cầu' }).click();
      await expect(request).toContainText('Đã huỷ');

      await page.getByRole('button', { name: /^Bộ lọc/ }).click();
      const filters = page.getByRole('dialog', { name: 'Bộ lọc' });
      await filters.getByRole('textbox', { name: 'Từ ngày' }).fill('');
      await filters.getByRole('textbox', { name: 'Đến ngày' }).fill('');
      await filters.getByRole('button', { name: 'Áp dụng' }).click();
      await expect(request).toHaveCount(2);
    });
  });
});

test.describe('HR reloads the days of an employee', () => {
  test.describe('given HR opened March 2027 of An and a day was added since', () => {
    test('when HR reloads, then the new day is listed', async ({ page, isMobile }) => {
      await start(page, USERS.hr, 'HR');
      addAn();
      addDay('2027-03-01', {});
      await page.goto(`/timesheets/${anId}?month=2027-03`);
      await expect(getRecord(page, isMobile, '2027-03-01')).toBeVisible();
      addDay('2027-03-02', {});

      await page.getByRole('button', { name: 'Tải lại' }).click();

      await expect(getRecord(page, isMobile, '2027-03-02')).toBeVisible();
    });
  });
});

test.describe('AC-10.05 an employee sees their own timesheet', () => {
  test.describe('given Mai worked 19.5 days in March 2027', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.employee, 'EMPLOYEE');
      api.addTimesheet(api.employees[0], { workedDays: '19.5', weekdayOvertimeHours: '6.83' });
      await page.goto('/attendance');
    });

    test('when Mai moves to March, then the totals are above the days', async ({ page }) => {
      await page.getByRole('button', { name: 'Tháng trước' }).click();

      await expect.poll(() => api.calls).toContain('GET /me/timesheets/2027-03');
      await expect(getTotal(page, 'Ngày đi làm')).toBeVisible();
      await expect(getTotal(page, 'Ngày đi làm')).toHaveText('19.5 / 23 ngày công');
      await expect(getTotal(page, 'Ngày thường')).toHaveText('6.83 giờ');
      await expect(page.getByRole('term').filter({ hasText: 'Không lương' })).toHaveCount(0);
    });

    test('when Mai opens the timesheet of HR, then it does not open', async ({ page }) => {
      await page.goto('/timesheets');

      await expect(page).toHaveURL('/');
      expect(api.calls).not.toContain('GET /attendance/timesheets');
    });
  });
});

test.describe('AC-16.02 the monthly timesheet covers the pay period', () => {
  test.describe('given the cut-off day is 25 and today is 2027-03-26', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr, 'HR', '2027-03-26T09:00:00+07:00');
      api.cutOffDays = [{ id: 'cut-off', fromMonth: '2027-01', cutOffDay: 25 }];
      Object.assign(api.timesheetMonth, { monthWorkingDays: 20 });
      addAn();
    });

    test('when HR opens the page, then it is the period of April, the last one', async ({
      page,
    }) => {
      await page.goto('/timesheets');

      await expect(page.getByText('Kỳ 2027-03-26 đến 2027-04-25')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Tháng sau' })).toBeDisabled();
    });

    test('when HR opens March, then it shows 2027-02-26 to 2027-03-25 with 20 days', async ({
      page,
    }) => {
      await page.goto('/timesheets?month=2027-03');

      await expect(page.getByText('Kỳ 2027-02-26 đến 2027-03-25')).toBeVisible();
      await expect(page.getByText('Cả kỳ: 20 ngày công')).toBeVisible();
    });

    test('when HR opens An without a month, then the dates of the current period show', async ({
      page,
    }) => {
      await page.goto(`/timesheets/${anId}`);

      await expect(page.getByText('Kỳ 2027-03-26 đến 2027-04-25')).toBeVisible();
    });

    test('when they open their own attendance, then it is the current period', async ({ page }) => {
      await page.goto('/attendance');

      await expect(page.getByRole('heading', { name: '2027-04' })).toBeVisible();
      await expect(page.getByText('Kỳ 2027-03-26 đến 2027-04-25')).toBeVisible();
    });
  });
});
