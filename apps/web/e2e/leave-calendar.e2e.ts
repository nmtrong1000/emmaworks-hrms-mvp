import { expect, test, type Locator, type Page } from '@playwright/test';
import { FakeApi } from './support/fake-api';
import { FakeCognito, type FakeUser, USERS, logIn } from './support/fake-cognito';
import { getRecord } from './support/records';

let api: FakeApi;

const NOW = new Date('2027-09-08T09:00:00+07:00');

async function start(page: Page, user: FakeUser, role: 'HR' | 'EMPLOYEE'): Promise<void> {
  await page.clock.install({ time: NOW });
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

function addApprovedLeave(
  fullName: string,
  startDate: string,
  endDate: string,
  fields: { leaveTypeId?: string } = {},
): void {
  const number = String(api.employees.length).padStart(3, '0');
  const employee = api.addEmployee({
    code: `NV${number}`,
    fullName,
    workEmail: `nv${number}@emmaworks.store`,
  });
  api.addLeaveRequest(employee, {
    startDate,
    startHalf: 'MORNING',
    endDate,
    endHalf: 'AFTERNOON',
    reason: 'Việc gia đình',
    status: 'APPROVED',
    ...fields,
  });
}

function addSickLeave(fullName: string, date: string): void {
  addApprovedLeave(fullName, date, date, { leaveTypeId: api.leaveTypes[1].id });
}

async function openCalendar(page: Page): Promise<void> {
  await page.goto('/leave-calendar');
  await expect(page.getByRole('heading', { name: '2027-09', exact: true })).toBeVisible();
}

function getEvent(within: Page | Locator, kind: string, name: string): Locator {
  return within.getByTitle(`${kind} · ${name}`, { exact: true }).filter({ visible: true });
}

test.describe('AC-8.01 the calendar shows who is off', () => {
  test.skip(({ isMobile }) => isMobile, 'A phone shows dots instead of bars');

  test.describe('given Chi is off from 2027-09-08 to 2027-09-10', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.employee, 'EMPLOYEE');
      addApprovedLeave('Lê Thị Chi', '2027-09-08', '2027-09-10');
    });

    test('when an employee opens the calendar, then Chi has one bar', async ({ page }) => {
      await openCalendar(page);

      await expect(getEvent(page, 'Nghỉ phép', 'Lê Thị Chi')).toHaveCount(1);
    });
  });
});

test.describe('AC-8.02 an event shows its kind and its name', () => {
  test.skip(({ isMobile }) => isMobile, 'A phone shows dots instead of bars');

  test.describe('given a holiday, a make-up day and a birthday in September', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.employee, 'EMPLOYEE');
      api.calendarEntries.push(
        {
          id: '1',
          name: 'Quốc khánh',
          type: 'DAY_OFF',
          startDate: '2027-09-02',
          endDate: '2027-09-03',
        },
        {
          id: '2',
          name: 'Làm bù Quốc khánh',
          type: 'WORKING_DAY',
          startDate: '2027-09-11',
          endDate: '2027-09-11',
        },
      );
      api.birthdays.push({ date: '2027-09-15', employeeName: 'Phạm Văn Bình' });
    });

    test('when an employee opens the calendar, then each shows its kind and its name', async ({
      page,
    }) => {
      await openCalendar(page);

      await expect(getEvent(page, 'Ngày lễ', 'Quốc khánh')).toBeVisible();
      await expect(getEvent(page, 'Làm bù', 'Làm bù Quốc khánh')).toBeVisible();
      await expect(getEvent(page, 'Sinh nhật', 'Phạm Văn Bình')).toBeVisible();
    });
  });
});

test.describe('AC-8.03 only HR sees the leave type', () => {
  test.skip(({ isMobile }) => isMobile, 'A phone shows dots instead of bars');

  test.describe('given Bình is on sick leave and HR opened the calendar', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr, 'HR');
      addSickLeave('Phạm Văn Bình', '2027-09-06');
      await openCalendar(page);
    });

    test('when HR goes to a month without leave, then the legend still names every color', async ({
      page,
    }) => {
      await page.getByRole('button', { name: 'Tháng sau' }).click();
      await expect(page.getByRole('heading', { name: '2027-10', exact: true })).toBeVisible();

      const legend = page.getByRole('list', { name: 'Ghi chú màu' });
      await expect(legend.getByRole('listitem')).toHaveText([
        'Phép năm',
        'Nghỉ ốm',
        'Nghỉ không lương',
        'Ngày lễ',
        'Làm bù',
        'Sinh nhật',
      ]);
    });
  });

  test.describe('given Bình is on sick leave and an employee opened the calendar', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.employee, 'EMPLOYEE');
      addSickLeave('Phạm Văn Bình', '2027-09-06');
      await openCalendar(page);
    });

    test('when the employee looks at the leave, then no type shows', async ({ page }) => {
      await expect(getEvent(page, 'Nghỉ phép', 'Phạm Văn Bình')).toBeVisible();

      await expect(page.getByText('Nghỉ ốm')).toHaveCount(0);
    });

    test('when the employee reads the legend, then all leave has one color', async ({ page }) => {
      const legend = page.getByRole('list', { name: 'Ghi chú màu' });

      await expect(legend.getByRole('listitem')).toHaveText([
        'Nghỉ phép',
        'Ngày lễ',
        'Làm bù',
        'Sinh nhật',
      ]);
    });
  });
});

test.describe('AC-8.06 the user moves through the months', () => {
  test.describe('given the calendar is open on 2027-09', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.employee, 'EMPLOYEE');
      await openCalendar(page);
    });

    test('when the user goes to the next month, then October opens', async ({ page }) => {
      await page.getByRole('button', { name: 'Tháng sau' }).click();

      await expect(page.getByRole('heading', { name: '2027-10', exact: true })).toBeVisible();
    });

    test('when the user picks December 2028, then that month opens', async ({ page }) => {
      await page.getByRole('button', { name: 'Chọn tháng' }).click();
      await page.getByRole('button', { name: 'Năm sau' }).click();
      await page.getByRole('gridcell').last().click();

      await expect(page.getByRole('heading', { name: '2028-12', exact: true })).toBeVisible();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    });

    test('when the user goes back as far as possible, then January 2026 is the first month', async ({
      page,
    }) => {
      for (let month = 0; month < 20; month++) {
        await page.getByRole('button', { name: 'Tháng trước' }).click();
      }

      await expect(page.getByRole('heading', { name: '2026-01', exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Tháng trước' })).toBeDisabled();
    });
  });

  test.describe('given the user moved on to 2027-10', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.employee, 'EMPLOYEE');
      await openCalendar(page);
      await page.getByRole('button', { name: 'Tháng sau' }).click();
      await expect(page.getByRole('heading', { name: '2027-10', exact: true })).toBeVisible();
    });

    test('when the user clicks today, then September opens again', async ({ page }) => {
      await page.getByRole('button', { name: 'Hôm nay' }).click();

      await expect(page.getByRole('heading', { name: '2027-09', exact: true })).toBeVisible();
    });
  });
});

test.describe('AC-8.07 a full day opens the list of its events', () => {
  test.skip(({ isMobile }) => isMobile, 'A phone shows dots instead of "+n"');

  test.describe('given six people are off on 2027-09-08', () => {
    const names = ['An', 'Bình', 'Chi', 'Dũng', 'Hà', 'Lan'];

    test.beforeEach(async ({ page }) => {
      await start(page, USERS.employee, 'EMPLOYEE');
      for (const name of names) addApprovedLeave(name, '2027-09-08', '2027-09-08');
      await openCalendar(page);
    });

    test('when the user opens "+4", then all six are listed', async ({ page }) => {
      await page.getByRole('button', { name: 'Xem 4 sự kiện nữa ngày 2027-09-08' }).click();

      const dialog = page.getByRole('dialog', { name: '2027-09-08' });
      await expect(dialog.getByRole('listitem')).toHaveCount(6);
    });
  });
});

test.describe('AC-8.08 a phone lists the events of a day that is tapped', () => {
  test.skip(({ isMobile }) => !isMobile, 'Only a phone opens a day from its cell');

  test.describe('given Bình is off on 2027-09-15', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.employee, 'EMPLOYEE');
      addApprovedLeave('Phạm Văn Bình', '2027-09-15', '2027-09-15');
      await openCalendar(page);
    });

    test('when the user taps 2027-09-15, then its events open over the calendar', async ({
      page,
    }) => {
      await page.getByRole('button', { name: '2027-09-15, 1 sự kiện' }).click();

      const dialog = page.getByRole('dialog', { name: '2027-09-15' });
      await expect(getEvent(dialog, 'Nghỉ phép', 'Phạm Văn Bình')).toBeInViewport();
    });

    test('when the user looks at a day without events, then it cannot be tapped', async ({
      page,
    }) => {
      await expect(page.getByRole('button', { name: /^2027-09-15/ })).toBeVisible();

      await expect(page.getByRole('button', { name: /^2027-09-14/ })).toHaveCount(0);
    });
  });
});

test.describe('AC-8.10 Admin picks the color of a leave type', () => {
  test.describe('given Admin opened sick leave, which is orange', () => {
    test.beforeEach(async ({ page, isMobile }) => {
      api = new FakeApi();
      api.addAccount(USERS.admin.email, 'ADMIN');
      await api.install(page);
      await new FakeCognito([USERS.admin]).install(page);
      await page.goto('/login');
      await logIn(page, USERS.admin);
      await expect(page).toHaveURL('/');
      await page.goto('/leave-settings');
      await getRecord(page, isMobile, 'Nghỉ ốm').click();
      await expect(page.getByRole('dialog').getByRole('img', { name: 'Cam' })).toBeVisible();
    });

    test('when Admin picks green and saves, then the type is green', async ({ page }) => {
      await page.getByRole('combobox', { name: 'Màu sắc' }).click();
      await page.getByRole('option', { name: 'Xanh lá', exact: true }).click();
      await page.getByRole('button', { name: 'Lưu' }).click();

      await expect(page.getByText('Đã lưu loại nghỉ.')).toBeVisible();
      expect(api.leaveTypes[1].color).toBe('#2e7d32');
    });
  });
});
