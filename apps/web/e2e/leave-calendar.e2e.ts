import { expect, test, type Locator, type Page } from '@playwright/test';
import { FakeApi } from './support/fake-api';
import { FakeCognito, type FakeUser, USERS, logIn } from './support/fake-cognito';
import { getRecord } from './support/records';

let api: FakeApi;

const NOW = new Date('2027-09-08T09:00:00+07:00');

async function start(page: Page, user: FakeUser, role: 'HR' | 'EMPLOYEE'): Promise<void> {
  await page.clock.install({ time: NOW });
  api = new FakeApi();
  api.companyToday = '2027-09-08';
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

/** On the calendar: a kind, or a leave type for HR, and a name. */
function getEvent(page: Page, kind: string, name: string): Locator {
  return page
    .locator('app-calendar-event-label')
    .filter({ has: page.getByText(kind, { exact: true }) })
    .filter({ has: page.getByText(name, { exact: true }) })
    .filter({ visible: true });
}

function getTag(page: Page, name: string): Locator {
  return page.getByRole('group', { name: 'Lọc theo loại sự kiện' }).getByRole('button', { name });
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
      api.birthdays.push({
        date: '2027-09-15',
        employeeName: 'Phạm Văn Bình',
        departmentId: null,
        positionId: null,
      });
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

    test('when HR looks at the leave, then it shows its type', async ({ page }) => {
      await expect(getEvent(page, 'Nghỉ ốm', 'Phạm Văn Bình')).toBeVisible();
      await expect(getTag(page, 'Nghỉ ốm 1')).toBeVisible();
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

    test('when the employee looks at the filters, then all leave has one tag', async ({ page }) => {
      const tags = page.getByRole('group', { name: 'Lọc theo loại sự kiện' });

      await expect(tags.getByRole('button')).toHaveCount(2);
      await expect(getTag(page, 'Nghỉ phép 1')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Bộ lọc' })).toHaveCount(0);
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

    test('when the user clicks "+4", then all six are listed', async ({ page }) => {
      const more = await page.getByText('+4 sự kiện').boundingBox();
      if (more === null) throw new Error('"+4" is not on the calendar');
      // The day under the text takes the click.
      await page.mouse.click(more.x + 10, more.y + 5);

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
      await expect(dialog.getByText('Phạm Văn Bình')).toBeInViewport();
    });

    test('when the user taps a past day without events, then leave can be requested', async ({
      page,
    }) => {
      await page.getByRole('button', { name: '2027-09-07, 0 sự kiện' }).click();

      const dialog = page.getByRole('dialog', { name: '2027-09-07' });
      await expect(dialog.getByText('Không có sự kiện nào trong ngày')).toBeVisible();
      await expect(dialog.getByRole('button', { name: 'Gửi yêu cầu nghỉ' })).toBeVisible();
    });
  });
});

test.describe('the calendar is filtered', () => {
  test.skip(({ isMobile }) => isMobile, 'A phone shows dots instead of names');

  test.describe('given Bình is on sick leave, Chi on annual leave and a holiday', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr, 'HR');
      addSickLeave('Phạm Văn Bình', '2027-09-06');
      addApprovedLeave('Lê Thị Chi', '2027-09-08', '2027-09-10');
      const sales = api.addDepartment('Kinh doanh');
      const chi = api.employees.find(({ fullName }) => fullName === 'Lê Thị Chi');
      Object.assign(chi ?? {}, { departmentId: sales.id, departmentName: sales.name });
      api.calendarEntries.push({
        id: '1',
        name: 'Quốc khánh',
        type: 'DAY_OFF',
        startDate: '2027-09-02',
        endDate: '2027-09-03',
      });
      await openCalendar(page);
    });

    test('when HR picks sick leave, then only Bình and the holiday show', async ({ page }) => {
      await getTag(page, 'Nghỉ ốm 1').click();

      await expect(getEvent(page, 'Phép năm', 'Lê Thị Chi')).toHaveCount(0);
      await expect(getEvent(page, 'Nghỉ ốm', 'Phạm Văn Bình')).toBeVisible();
      await expect(getEvent(page, 'Ngày lễ', 'Quốc khánh')).toBeVisible();
    });

    test('when HR picks all again, then Chi is back', async ({ page }) => {
      await getTag(page, 'Nghỉ ốm 1').click();
      await getTag(page, 'Tất cả').click();

      await expect(getEvent(page, 'Phép năm', 'Lê Thị Chi')).toBeVisible();
    });

    test('when HR filters by the department of Chi, then only Chi and the holiday show', async ({
      page,
    }) => {
      await page.getByRole('button', { name: 'Bộ lọc' }).click();
      await page.getByRole('combobox', { name: 'Phòng ban' }).click();
      await page.getByRole('option', { name: 'Kinh doanh' }).click();
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Áp dụng' }).click();

      await expect(getEvent(page, 'Nghỉ ốm', 'Phạm Văn Bình')).toHaveCount(0);
      await expect(getEvent(page, 'Phép năm', 'Lê Thị Chi')).toBeVisible();
      await expect(getEvent(page, 'Ngày lễ', 'Quốc khánh')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Bộ lọc 1' })).toBeVisible();
    });
  });
});

test.describe('a month with many leave types keeps its tags in one row', () => {
  test.describe('given leave of five types', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr, 'HR');
      const [annual] = api.leaveTypes;
      for (const name of ['Kết hôn', 'Tang']) {
        api.leaveTypes.push({ ...annual, id: `type-${name}`, code: null, name });
      }
      for (const { id, name } of api.leaveTypes) {
        addApprovedLeave(`Người ${name}`, '2027-09-08', '2027-09-08', { leaveTypeId: id });
      }
      await openCalendar(page);
    });

    test('when HR picks a type of the others, then only it is on that day', async ({ page }) => {
      await getTag(page, '+2 loại khác').click();
      await page.getByRole('checkbox').first().click();
      await page.keyboard.press('Escape');

      await expect(getTag(page, 'Loại khác (1)')).toBeVisible();
      await expect(page.getByRole('button', { name: '2027-09-08, 1 sự kiện' })).toBeVisible();
    });
  });
});

test.describe('an event fits the width of the window', () => {
  test.skip(({ isMobile }) => isMobile, 'The width of the window is set here');

  test.describe('given Chi is off on 2027-09-08', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.employee, 'EMPLOYEE');
      addApprovedLeave('Lê Thị Chi', '2027-09-08', '2027-09-08');
    });

    for (const { width, names, avatars } of [
      { width: 1100, names: 1, avatars: 1 },
      { width: 1099, names: 1, avatars: 0 },
      { width: 600, names: 1, avatars: 0 },
      { width: 599, names: 0, avatars: 0 },
    ]) {
      test(`when the window is ${String(width)}px wide, then it has ${String(names)} name and ${String(avatars)} avatar`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: 800 });
        await openCalendar(page);

        await expect(page.getByRole('button', { name: '2027-09-08, 1 sự kiện' })).toBeVisible();
        await expect(getEvent(page, 'Nghỉ phép', 'Lê Thị Chi')).toHaveCount(names);
        await expect(
          page.locator('app-calendar-event-label app-avatar').filter({ visible: true }),
        ).toHaveCount(avatars);
      });
    }
  });

  test.describe('given someone with a long name is off on 2027-09-08', () => {
    const LONG_NAME = 'Nguyễn Hoàng Phương Thảo Nguyên';

    test.beforeEach(async ({ page }) => {
      await start(page, USERS.employee, 'EMPLOYEE');
      addApprovedLeave(LONG_NAME, '2027-09-08', '2027-09-08');
      await page.setViewportSize({ width: 950, height: 800 });
      await openCalendar(page);
    });

    test('when the user looks at the day, then the name is cut on one line', async ({ page }) => {
      const name = page.locator('.bar').getByText(LONG_NAME);

      const { isCut, lines } = await name.evaluate((element) => ({
        isCut: element.scrollWidth > element.clientWidth,
        lines: element.clientHeight / parseFloat(getComputedStyle(element).lineHeight),
      }));

      expect(isCut).toBe(true);
      expect(lines).toBeCloseTo(1);
    });

    test('when the user opens the day, then the whole name shows', async ({ page }) => {
      await page.getByRole('button', { name: '2027-09-08, 1 sự kiện' }).click();

      const name = page.getByRole('dialog').getByText(LONG_NAME);
      await expect(name).toBeVisible();
      expect(await name.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
        true,
      );
    });
  });
});

test.describe('the card of a day', () => {
  test.describe('given Chi is off from 2027-09-08 to 2027-09-10 and HR opened 2027-09-08', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr, 'HR');
      addApprovedLeave('Lê Thị Chi', '2027-09-08', '2027-09-10');
      await openCalendar(page);
      await page.getByRole('button', { name: '2027-09-08, 1 sự kiện' }).click();
      await expect(page.getByRole('dialog', { name: 'Thứ Tư, 2027-09-08' })).toBeVisible();
    });

    test('when HR goes to the next day, then the card shows the second day of the leave', async ({
      page,
    }) => {
      await page.getByRole('button', { name: 'Ngày sau' }).click();

      const card = page.getByRole('dialog', { name: 'Thứ Năm, 2027-09-09' });
      await expect(card.getByText('Phép năm')).toBeVisible();
      await expect(card.getByText('2027-09-08 đến 2027-09-10')).toBeVisible();
      await expect(card.getByText('Ngày 2/3')).toBeVisible();
    });

    test('when HR presses Escape, then the card closes and the day has the focus', async ({
      page,
    }) => {
      await page.keyboard.press('Escape');

      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.getByRole('button', { name: '2027-09-08, 1 sự kiện' })).toBeFocused();
    });

    test('when HR clicks another day, then the card moves to it', async ({ page, isMobile }) => {
      test.skip(isMobile, 'A sheet covers the calendar of a phone');
      await page.getByRole('button', { name: '2027-09-06, 0 sự kiện' }).click();

      await expect(page.getByRole('dialog', { name: 'Thứ Hai, 2027-09-06' })).toBeVisible();
      await expect(page.getByRole('dialog')).toHaveCount(1);
    });
  });

  test.describe('given HR shows only sick leave', () => {
    test('when HR opens a day of annual leave, then it does not say that nobody is off', async ({
      page,
    }) => {
      await start(page, USERS.hr, 'HR');
      addApprovedLeave('Lê Thị Chi', '2027-09-08', '2027-09-08');
      addSickLeave('Phạm Văn Bình', '2027-09-06');
      await openCalendar(page);
      await getTag(page, 'Nghỉ ốm 1').click();
      await page.getByRole('button', { name: '2027-09-08, 0 sự kiện' }).click();

      const card = page.getByRole('dialog', { name: '2027-09-08' });
      await expect(card.getByText('Không có sự kiện nào theo bộ lọc')).toBeVisible();
    });
  });
});

test.describe('leave is requested from a day', () => {
  test.describe('given an employee opened the calendar on 2027-09-08', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.employee, 'EMPLOYEE');
      addApprovedLeave('Phạm Văn Bình', '2027-09-06', '2027-09-06');
      await openCalendar(page);
    });

    test('when the user asks for leave on 2027-09-14, then the form starts on that day', async ({
      page,
    }) => {
      await page.getByRole('button', { name: '2027-09-14, 0 sự kiện' }).click();
      await page.getByRole('button', { name: 'Gửi yêu cầu nghỉ' }).click();

      const form = page.getByRole('dialog', { name: 'Gửi yêu cầu nghỉ' });
      await expect(form.getByRole('textbox', { name: /^Ngày/ })).toHaveValue('2027-09-14');
    });

    test('when the user asks for annual leave on 2027-09-14, then the calendar shows it and does not offer the day again', async ({
      page,
    }) => {
      await page.getByRole('button', { name: '2027-09-14, 0 sự kiện' }).click();
      await page.getByRole('button', { name: 'Gửi yêu cầu nghỉ' }).click();
      const form = page.getByRole('dialog', { name: 'Gửi yêu cầu nghỉ' });
      await form.getByLabel('Lý do').fill('Việc gia đình');
      await form.getByRole('button', { name: 'Gửi yêu cầu' }).click();

      await expect(page.getByText('Yêu cầu nghỉ phép đã được duyệt.')).toBeVisible();
      await page.getByRole('button', { name: '2027-09-14, 1 sự kiện' }).click();
      const card = page.getByRole('dialog', { name: '2027-09-14' });
      await expect(card.getByText('Trần Thị Mai')).toBeVisible();
      await expect(card.getByRole('button', { name: 'Gửi yêu cầu nghỉ' })).toHaveCount(0);
    });

    test('when the user asks for leave on a past day, then the request is sent', async ({
      page,
    }) => {
      await page.getByRole('button', { name: '2027-09-07, 0 sự kiện' }).click();
      await page.getByRole('button', { name: 'Gửi yêu cầu nghỉ' }).click();
      const form = page.getByRole('dialog', { name: 'Gửi yêu cầu nghỉ' });
      await expect(form.getByRole('textbox', { name: /^Ngày/ })).toHaveValue('2027-09-07');
      await form.getByLabel('Lý do').fill('Việc gia đình');
      await form.getByRole('button', { name: 'Gửi yêu cầu' }).click();

      await expect(page.getByText('Đã gửi yêu cầu nghỉ phép.')).toBeVisible();
    });

    for (const { what, date, reason } of [
      {
        what: 'a Saturday',
        date: '2027-09-11',
        reason: 'Ngày nghỉ cuối tuần',
      },
      {
        what: 'a day before last month',
        date: '2027-07-30',
        reason: 'Chỉ xin nghỉ được từ ngày 2027-08-01 trở đi.',
      },
    ]) {
      test(`when the user opens ${what}, then it says why leave cannot be requested`, async ({
        page,
      }) => {
        if (date < '2027-08-30') {
          await page.getByRole('button', { name: 'Tháng trước' }).click();
        }
        await page.getByRole('button', { name: `${date}, 0 sự kiện` }).click();

        const dialog = page.getByRole('dialog', { name: date });
        await expect(dialog.getByText(reason)).toBeVisible();
        await expect(dialog.getByRole('button', { name: 'Gửi yêu cầu nghỉ' })).toHaveCount(0);
      });
    }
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
