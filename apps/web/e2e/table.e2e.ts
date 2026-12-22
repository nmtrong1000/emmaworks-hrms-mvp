import { expect, test, type Locator, type Page } from '@playwright/test';
import { FakeApi } from './support/fake-api';
import { FakeCognito, USERS, logIn } from './support/fake-cognito';
import { applyFilter, getRecord } from './support/records';

let api: FakeApi;

const NOW = new Date('2027-02-15T09:00:00+07:00');

/** 21 employees of Kỹ thuật, then Trần Yến of Kế toán, who is last by name. */
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: NOW });
  api = new FakeApi();
  const technical = api.addDepartment('Kỹ thuật');
  const accounting = api.addDepartment('Kế toán');
  for (let number = 1; number <= 21; number++) {
    const code = `NV${String(number).padStart(3, '0')}`;
    api.addEmployee({
      code,
      fullName: `Nhân viên ${code}`,
      workEmail: `${code.toLowerCase()}@emmaworks.store`,
      departmentId: technical.id,
      departmentName: technical.name,
    });
  }
  api.addEmployee({
    code: 'KT001',
    fullName: 'Trần Yến',
    workEmail: 'yen@emmaworks.store',
    departmentId: accounting.id,
    departmentName: accounting.name,
  });
  api.addEmployee({
    code: 'KT002',
    fullName: 'Lê Cũ',
    workEmail: 'cu@emmaworks.store',
    departmentId: accounting.id,
    departmentName: accounting.name,
    status: 'RESIGNED',
  });
  await api.install(page);
  await new FakeCognito([USERS.hr]).install(page);
  await page.goto('/login');
  await logIn(page, USERS.hr);
  await expect(page).toHaveURL('/');
});

function getRows(page: Page, isMobile: boolean): Locator {
  return page.getByRole('main').getByRole(isMobile ? 'listitem' : 'row');
}

/** The filter button, which shows how many filters are active. */
function getFilterButton(page: Page, count: number): Locator {
  const name = count === 0 ? 'Bộ lọc' : `Bộ lọc ${String(count)}`;
  return page.getByRole('button', { name, exact: true });
}

async function sortByName(page: Page, isMobile: boolean): Promise<void> {
  if (isMobile) {
    await page.getByRole('button', { name: 'Sắp xếp' }).click();
    await page.getByRole('menuitem', { name: 'Nhân viên' }).click();
    await page.keyboard.press('Escape');
  } else {
    await page.getByRole('button', { name: 'Nhân viên', exact: true }).click();
  }
}

test.describe('AC-12.01 a user searches all the fields the box names', () => {
  test.describe('given HR opened the employees', () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/employees');
    });

    test('when HR types the code KT001, then Trần Yến is listed', async ({ page, isMobile }) => {
      await page.getByPlaceholder('Tìm họ tên, mã nhân viên, email').fill('KT001');

      await expect(getRecord(page, isMobile, 'Trần Yến')).toBeVisible();

      await expect(getRecord(page, isMobile, 'NV001')).toHaveCount(0);
    });

    test('when nothing matches, then the list is empty and can be cleared', async ({
      page,
      isMobile,
    }) => {
      await page.getByRole('searchbox').fill('Zed');
      await expect(page.getByText('Thử tìm hoặc lọc theo cách khác.')).toBeVisible();

      await page.getByRole('button', { name: 'Xoá bộ lọc' }).click();
      await expect(getRecord(page, isMobile, 'NV001')).toBeVisible();
    });
  });
});

test.describe('AC-12.02 a user sorts the whole list', () => {
  test.describe('given 22 employees, 20 a page', () => {
    test('when HR sorts twice by name, then the last name is first and the third time undoes it', async ({
      page,
      isMobile,
    }) => {
      await page.goto('/employees');
      await sortByName(page, isMobile);
      await expect(page).toHaveURL('/employees?sort=fullName');
      await sortByName(page, isMobile);

      await expect(page).toHaveURL('/employees?sort=-fullName');
      await expect(getRows(page, isMobile).nth(isMobile ? 0 : 1)).toContainText('Trần Yến');
      await sortByName(page, isMobile);
      await expect(page).toHaveURL('/employees');
    });
  });
});

test.describe('AC-12.03 filters apply together', () => {
  test.describe('given HR opened the filters of the employees', () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/employees');
      await page.getByRole('button', { name: /^Bộ lọc/ }).click();
      await page.getByRole('combobox', { name: 'Phòng ban' }).click();
      await page.getByRole('option', { name: 'Kế toán' }).click();
      await page.keyboard.press('Escape');
    });

    test('when HR closes them without applying, then the list does not change', async ({
      page,
      isMobile,
    }) => {
      await page.getByRole('dialog').getByRole('button', { name: 'Đóng' }).click();

      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(getRecord(page, isMobile, 'NV001')).toBeVisible();
      await expect(getFilterButton(page, 0)).toBeVisible();
    });

    test('when HR applies them, then only accounting is listed, without who has resigned', async ({
      page,
      isMobile,
    }) => {
      await page.getByRole('dialog').getByRole('button', { name: 'Áp dụng' }).click();

      await expect(getRecord(page, isMobile, 'NV001')).toHaveCount(0);
      await expect(getRecord(page, isMobile, 'Trần Yến')).toBeVisible();
      await expect(page.getByText('Lê Cũ')).toHaveCount(0);
    });

    test('when HR applies and then clears them, then everyone at work is listed', async ({
      page,
      isMobile,
    }) => {
      await page.getByRole('dialog').getByRole('button', { name: 'Áp dụng' }).click();
      await expect(getFilterButton(page, 1)).toBeVisible();
      await page.getByRole('button', { name: /^Bộ lọc/ }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Xoá' }).click();

      await expect(getRecord(page, isMobile, 'NV001')).toBeVisible();
      await expect(getFilterButton(page, 0)).toBeVisible();
    });
  });
});

test.describe('AC-12.04 active filters are counted', () => {
  test.describe('given HR filtered accounting and both statuses', () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/employees');
      await applyFilter(page, 'Phòng ban', ['Kế toán']);
      await applyFilter(page, 'Trạng thái', ['Đang làm việc', 'Đã nghỉ việc']);
    });

    test('when the list loads, then the button counts 2 and both apply', async ({ page }) => {
      await expect(getFilterButton(page, 2)).toBeVisible();

      await expect(page.getByText('Trần Yến')).toBeVisible();
      await expect(page.getByText('Lê Cũ')).toBeVisible();
    });

    test('when HR empties the status, then one is left', async ({ page }) => {
      await applyFilter(page, 'Trạng thái', []);

      await expect(getFilterButton(page, 1)).toBeVisible();
      await expect(page.getByText('Lê Cũ')).toHaveCount(0);
    });
  });

  test.describe('given the approvals show pending requests by default', () => {
    test('when HR removes that filter, then the address keeps it removed', async ({ page }) => {
      await page.goto('/approvals/leave');
      await expect(getFilterButton(page, 1)).toBeVisible();
      await applyFilter(page, 'Trạng thái', []);
      await expect(page).toHaveURL('/approvals/leave?status=');
      await page.reload();

      await expect(getFilterButton(page, 0)).toBeVisible();
    });
  });
});

test.describe('AC-12.05 a user chooses the columns', () => {
  test.describe('given HR opened the settings of the employee table', () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/employees');
      await page.getByRole('button', { name: 'Cài đặt bảng' }).click();
    });

    test('when HR hides the position, moves the status up and resets, then each shows at once', async ({
      page,
      isMobile,
    }) => {
      test.skip(isMobile, 'A phone does not move columns.');
      const headers = page.getByRole('columnheader');
      await page.getByRole('checkbox', { name: 'Chức vụ' }).click();
      const handle = page.getByRole('button', { name: 'Di chuyển cột Trạng thái' });
      await handle.press('ArrowUp');
      await handle.press('ArrowUp');

      await expect(headers).toHaveText(['Nhân viên', 'Trạng thái', 'Phòng ban', 'Tài khoản']);
      await page.getByRole('button', { name: 'Đặt lại' }).click();
      await expect(headers).toHaveText([
        'Nhân viên',
        'Phòng ban',
        'Chức vụ',
        'Trạng thái',
        'Tài khoản',
      ]);
    });

    test('when HR drags the account above the department, then it is the second column', async ({
      page,
      isMobile,
    }) => {
      test.skip(isMobile, 'A phone does not move columns.');
      const handle = page.getByRole('button', { name: 'Di chuyển cột Tài khoản' });
      const target = page.getByRole('button', { name: 'Di chuyển cột Phòng ban' });
      const [from, to] = [await handle.boundingBox(), await target.boundingBox()];
      if (from === null || to === null) throw new Error('The handles are not on screen');
      await page.mouse.move(from.x + 20, from.y + 20);
      await page.mouse.down();
      await page.mouse.move(from.x + 20, from.y - 10, { steps: 5 });
      await page.mouse.move(to.x + 20, to.y + 5, { steps: 10 });
      await page.mouse.up();

      await expect(page.getByRole('columnheader').nth(1)).toHaveText('Tài khoản');
    });
  });
});

test.describe('AC-12.06 the browser keeps the settings, not the filters', () => {
  test.describe('given HR hid the position, sorted by name, chose 50 rows and filtered accounting', () => {
    test('when HR opens the list again, then only the filter is gone', async ({
      page,
      isMobile,
    }) => {
      await page.goto('/employees');
      await page.getByRole('button', { name: 'Cài đặt bảng' }).click();
      await page.getByRole('checkbox', { name: 'Chức vụ' }).click();
      await page.keyboard.press('Escape');
      await sortByName(page, isMobile);
      await page.getByRole('combobox', { name: 'Số dòng:' }).press('Enter');
      await page.getByRole('option', { name: '50' }).click();
      await applyFilter(page, 'Phòng ban', ['Kế toán']);
      await expect(getFilterButton(page, 1)).toBeVisible();
      await page.goto('/employees');

      await expect(page).toHaveURL('/employees?sort=fullName&pageSize=50');
      await expect(getFilterButton(page, 0)).toBeVisible();
      await expect(getRecord(page, isMobile, 'Trần Yến')).toBeVisible();
      await expect(page.getByRole('main').getByText('Chức vụ')).toHaveCount(0);
    });
  });
});

test.describe('AC-12.07 the address shows the same list', () => {
  test.describe('given HR is on page 2 sorted by name', () => {
    test.beforeEach(async ({ page, isMobile }) => {
      await page.goto('/employees');
      await sortByName(page, isMobile);
      await page.getByRole('button', { name: 'Trang sau' }).click();
      await expect(page).toHaveURL('/employees?sort=fullName&page=2');
    });

    test('when HR opens an employee and goes back, then page 2 is shown', async ({
      page,
      isMobile,
    }) => {
      await page.getByRole('link', { name: 'Trần Yến' }).click();
      await expect(page.getByRole('heading', { name: 'Trần Yến' })).toBeVisible();
      await page.goBack();

      await expect(page).toHaveURL('/employees?sort=fullName&page=2');
      await expect(getRecord(page, isMobile, 'Trần Yến')).toBeVisible();
    });

    test('when the link opens in a browser with other settings, then it shows the same page', async ({
      page,
      isMobile,
    }) => {
      const link = page.url();
      await page.evaluate(() => {
        localStorage.setItem('table.employees', '{"sort":"-fullName","pageSize":100}');
      });
      await page.goto(link);

      await expect(getRecord(page, isMobile, 'Trần Yến')).toBeVisible();
      await expect(getRecord(page, isMobile, 'NV001')).toHaveCount(0);
    });
  });
});

test.describe('AC-12.08 a phone has the same functions', () => {
  test.describe('given HR opened the settings on a phone', () => {
    test('when HR hides the position, then the cards lose it and no column can be moved', async ({
      page,
      isMobile,
    }) => {
      test.skip(!isMobile, 'Only on a phone.');
      await page.goto('/employees');
      await page.getByRole('button', { name: 'Cài đặt bảng' }).click();
      await expect(page.getByRole('button', { name: /^Di chuyển cột/ })).toHaveCount(0);
      await page.getByRole('checkbox', { name: 'Chức vụ' }).click();
      await page.keyboard.press('Escape');

      await expect(getRecord(page, isMobile, 'NV001')).toContainText('Phòng ban');
      await expect(getRecord(page, isMobile, 'NV001')).not.toContainText('Chức vụ');
      const width = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(width).toBeLessThanOrEqual(360);
    });
  });
});

test.describe('AC-12.09 a screen switches functions off', () => {
  test.describe('given the timesheet of one employee has no search and no paging', () => {
    test('when HR opens it, then it has only the filter and the settings', async ({ page }) => {
      api.addTimesheet(api.employees[0], {});
      await page.goto(`/timesheets/${api.employees[0].id}?month=2027-01`);
      await expect(page.getByRole('button', { name: 'Bộ lọc' })).toBeVisible();

      await expect(page.getByRole('searchbox')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Trang sau' })).toHaveCount(0);
    });
  });
});

test.describe('AC-12.11 columns with fixed values and dates have a filter', () => {
  test.describe('given HR opened the leave requests', () => {
    test('when HR filters annual leave in December, then the list asks for both and the status cannot be sorted', async ({
      page,
      isMobile,
    }) => {
      await page.goto('/approvals/leave');
      await page.getByRole('button', { name: /^Bộ lọc/ }).click();
      const panel = page.getByRole('dialog');
      await panel.getByRole('combobox', { name: 'Loại nghỉ' }).click();
      await page.getByRole('option', { name: 'Phép năm' }).click();
      await page.keyboard.press('Escape');
      await panel.getByRole('textbox', { name: 'Từ ngày' }).fill('2026-12-01');
      await panel.getByRole('textbox', { name: 'Đến ngày' }).fill('2026-12-31');
      await panel.getByRole('button', { name: 'Áp dụng' }).click();

      const type = api.leaveTypes[0].id;
      await expect(page).toHaveURL(
        new RegExp(
          `leaveTypeId=${type}&from=2026-12-01&to=2026-12-31|from=2026-12-01&to=2026-12-31&leaveTypeId=${type}`,
        ),
      );
      await expect(getFilterButton(page, 3)).toBeVisible();
      if (!isMobile) {
        await expect(
          page.getByRole('columnheader', { name: 'Trạng thái' }).getByRole('button'),
        ).toHaveCount(0);
      }
    });
  });

  test.describe('given HR opened the attendance of today', () => {
    test('when HR picks the day before, then the list asks for that day, and "Clear" goes back to today', async ({
      page,
    }) => {
      await page.goto('/team-attendance');
      await page.getByRole('button', { name: /^Bộ lọc/ }).click();
      const day = page.getByRole('dialog').getByRole('textbox', { name: 'Ngày' });
      await expect(day).toHaveValue('2027-02-15');
      await day.fill('2027-02-14');
      await page.getByRole('dialog').getByRole('button', { name: 'Áp dụng' }).click();
      await expect(page).toHaveURL('/team-attendance?date=2027-02-14');
      await expect(page.getByRole('main').getByText('2027-02-14', { exact: true })).toBeVisible();

      await page.getByRole('button', { name: /^Bộ lọc/ }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Xoá' }).click();
      await expect(page).toHaveURL('/team-attendance?date=2027-02-15');
    });
  });
});

test.describe('a user reloads a list', () => {
  test.describe('given HR searched the employees for “Trần” and Trần Mới was added since', () => {
    test('when HR reloads, then Trần Mới is listed and the search stays', async ({
      page,
      isMobile,
    }) => {
      await page.goto('/employees?q=Tr%E1%BA%A7n');
      await expect(getRecord(page, isMobile, 'Trần Yến')).toBeVisible();
      api.addEmployee({
        code: 'KT003',
        fullName: 'Trần Mới',
        workEmail: 'moi@emmaworks.store',
      });

      await page.getByRole('button', { name: 'Tải lại' }).click();

      await expect(getRecord(page, isMobile, 'Trần Mới')).toBeVisible();
      await expect(getRecord(page, isMobile, 'NV001')).toHaveCount(0);
      await expect(page.getByRole('searchbox')).toHaveValue('Trần');
    });
  });

  test.describe('given the employees could not be loaded', () => {
    test('when HR reloads and the API answers, then they are listed', async ({
      page,
      isMobile,
    }) => {
      await page.route('**/employees?*', (route) => route.abort(), { times: 1 });
      await page.goto('/employees');
      await expect(page.getByRole('alert')).toBeVisible();

      await page.getByRole('button', { name: 'Tải lại' }).click();

      await expect(getRecord(page, isMobile, 'NV001')).toBeVisible();
      await expect(page.getByRole('alert')).toHaveCount(0);
    });
  });
});
