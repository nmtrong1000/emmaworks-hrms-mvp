import { expect, test, type Locator, type Page } from '@playwright/test';
import { FakeApi } from './support/fake-api';
import { FakeCognito, USERS, logIn } from './support/fake-cognito';
import { getRecord } from './support/records';

let api: FakeApi;

async function start(page: Page, role: 'HR' | 'MANAGER' | 'ADMIN' | 'EMPLOYEE'): Promise<void> {
  const user = {
    HR: USERS.hr,
    MANAGER: USERS.manager,
    ADMIN: USERS.admin,
    EMPLOYEE: USERS.employee,
  }[role];
  await page.clock.install({ time: new Date('2027-04-10T09:00:00+07:00') });
  api = new FakeApi();
  api.viewerRole = role;
  if (role !== 'ADMIN') {
    api.ownEmployeeId = addPerson('NV900', 'Lê Thị Lan', user.email, role).id;
  }
  await api.install(page);
  await new FakeCognito([user]).install(page);
  await page.goto('/login');
  await logIn(page, user);
  await expect(page).toHaveURL('/');
}

function addPerson(
  code: string,
  fullName: string,
  workEmail: string,
  role: 'EMPLOYEE' | 'HR' | 'MANAGER',
) {
  const employee = api.addEmployee({ code, fullName, workEmail });
  api.addAccount(workEmail, role, employee.id);
  return employee;
}

function addAn() {
  const an = addPerson('NV001', 'Nguyễn Văn An', 'an@emmaworks.store', 'EMPLOYEE');
  api.taxInsurance.set(an.id, {
    dependants: 0,
    insuranceSalary: '25000000',
    enteredInsuranceSalary: null,
    contractInsuranceSalary: '25000000',
    entries: [],
    firstMonth: '2027-01',
    canEdit: true,
  });
  return an;
}

async function pick(page: Page, field: Locator, option: string): Promise<void> {
  await field.click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

function getTaxSection(page: Page): Locator {
  return page.getByRole('region', { name: 'Thuế và bảo hiểm' });
}

test.describe('AC-16.01 HR sets the cut-off day', () => {
  test.describe('given today is 2027-04-10 and the cut-off day is the end of the month', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, 'HR');
    });

    test('when HR sets day 25 from April, then the dates show first and the setting changes', async ({
      page,
      isMobile,
    }) => {
      if (isMobile) await page.getByRole('button', { name: 'Mở menu' }).click();
      await page.getByRole('link', { name: 'Quy định công ty' }).click();
      const tab = page.getByRole('tab', { name: 'Cài đặt lương' });
      // The last tab is past the edge: focus brings it in first.
      await tab.focus();
      await tab.click();
      const section = page.getByRole('region', { name: 'Ngày chốt công' });
      await expect(section.getByRole('heading')).toHaveText('Ngày chốt công: cuối tháng');
      await expect(section).toContainText('2027-04-01 đến 2027-04-30');

      await page.getByRole('button', { name: 'Đổi ngày chốt công' }).click();
      const dialog = page.getByRole('dialog');
      await pick(page, dialog.getByRole('combobox', { name: 'Ngày chốt công' }), 'Ngày 25');
      await expect(dialog).toContainText(
        'Lương tháng 2027-04 tính công từ 2027-04-01 đến 2027-04-25 (25 ngày). Từ 2027-04-26 tính vào lương tháng 2027-05.',
      );
      await dialog.getByRole('button', { name: 'Lưu' }).click();

      await expect(section.getByRole('heading')).toHaveText('Ngày chốt công: ngày 25');
      const periods = section.getByRole('list').first().getByRole('listitem');
      await expect(periods.nth(0)).toContainText('2027-03-01 đến 2027-03-31');
      await expect(periods.nth(1)).toContainText('2027-04-01 đến 2027-04-25');
      await expect(periods.nth(1)).toContainText('Còn 15 ngày đến ngày chốt');
      await expect(periods.nth(2)).toContainText('2027-04-26 đến 2027-05-25');
      await expect(section).toContainText('Đang áp dụng');
    });

    test('when HR picks the first period, then March is not offered', async ({ page }) => {
      await page.goto('/policies/payroll-settings');
      await page.getByRole('button', { name: 'Đổi ngày chốt công' }).click();
      await page.getByRole('combobox', { name: 'Áp dụng từ kỳ' }).click();

      await expect(page.getByRole('option').first()).toHaveText('2027-04');
    });
  });

  test.describe('given the cut-off day is 25 and day 20 is planned from September', () => {
    test('when HR goes back to the end of the month from April, then the longer period and the warning show', async ({
      page,
    }) => {
      await start(page, 'HR');
      api.cutOffDays = [
        { id: 'later', fromMonth: '2027-09', cutOffDay: 20 },
        { id: 'first', fromMonth: '2027-01', cutOffDay: 25 },
      ];
      await page.goto('/policies/payroll-settings');
      await page.getByRole('button', { name: 'Đổi ngày chốt công' }).click();
      const dialog = page.getByRole('dialog');
      await pick(page, dialog.getByRole('combobox', { name: 'Ngày chốt công' }), 'Cuối tháng');

      await expect(dialog).toContainText(
        'Lương tháng 2027-04 tính công từ 2027-03-26 đến 2027-04-30 (36 ngày)',
      );
      await expect(dialog).toContainText('Thay đổi đã đặt từ kỳ 2027-09 sẽ bị bỏ');
    });
  });
});

test.describe('AC-16.03 HR sets rates and limits', () => {
  test.describe('given one set from 2027-01-01', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, 'HR');
      await page.goto('/policies/payroll-settings');
    });

    test('when HR adds one from 2027-07-01 with a new cap, then it is listed with its first period', async ({
      page,
      isMobile,
    }) => {
      await page.getByRole('button', { name: 'Thêm mức mới' }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog.getByRole('textbox', { name: 'BHXH, BHYT' })).toHaveValue('50600000');
      await dialog.getByRole('textbox', { name: 'Áp dụng từ ngày' }).fill('2027-07-01');
      await dialog.getByRole('textbox', { name: 'BHXH, BHYT' }).fill('52.000.000');
      await dialog.getByRole('button', { name: 'Lưu' }).click();

      const record = getRecord(page, isMobile, '2027-07-01');
      await expect(record).toContainText('2027-07');
      await expect(record).toContainText('52.000.000');
      expect(api.rateSets[0]).toMatchObject({ socialHealthCap: '52000000', unionFeeRate: '2' });
    });

    test('when HR adds one from a date that has one, then the dialog stays open and says why', async ({
      page,
    }) => {
      await page.getByRole('button', { name: 'Thêm mức mới' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('textbox', { name: 'Áp dụng từ ngày' }).fill('2027-01-01');
      await dialog.getByRole('button', { name: 'Lưu' }).click();

      await expect(page.getByText('Giá trị này đã được dùng.')).toBeVisible();
      await expect(dialog).toBeVisible();
    });

    test('when HR makes the tax brackets go down, then nothing is sent', async ({ page }) => {
      await page.getByRole('button', { name: 'Thêm mức mới' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('textbox', { name: 'Áp dụng từ ngày' }).fill('2027-07-01');
      await dialog.getByRole('textbox', { name: 'Đến mức' }).nth(1).fill('9000000');
      await dialog.getByRole('button', { name: 'Lưu' }).click();

      await expect(dialog.getByText('Mức của bậc sau phải cao hơn bậc trước.')).toBeVisible();
      expect(api.calls).not.toContain('POST /payroll/rate-sets');
    });

    test('when HR deletes the only one, then it stays and a message says why', async ({ page }) => {
      await page.getByRole('button', { name: 'Xoá', exact: true }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Xoá' }).click();

      await expect(page.getByText('Không xoá hoặc dời được bộ mức đầu tiên')).toBeVisible();
      expect(api.rateSets).toHaveLength(1);
    });
  });
});

test.describe('AC-16.04 Admin marks each allowance type', () => {
  test.describe('given “Ăn trưa” is taxable', () => {
    test('when Admin makes it tax-free up to 730,000, then the list shows it', async ({
      page,
      isMobile,
    }) => {
      await start(page, 'ADMIN');
      api.addAllowanceType('Ăn trưa');
      await page.goto('/allowance-types');
      await page.getByRole('button', { name: 'Sửa: Ăn trưa' }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog.getByRole('textbox', { name: 'Miễn thuế tối đa' })).toBeHidden();
      await dialog.getByRole('checkbox', { name: 'Chịu thuế' }).uncheck();
      await dialog.getByRole('textbox', { name: 'Miễn thuế tối đa' }).fill('730.000');
      await dialog.getByRole('checkbox', { name: 'Tính vào lương đóng bảo hiểm' }).check();
      await dialog.getByRole('button', { name: 'Lưu' }).click();

      await expect(getRecord(page, isMobile, 'Ăn trưa')).toContainText('Miễn thuế đến 730.000');
      expect(api.allowanceTypes[0]).toMatchObject({
        taxable: false,
        taxFreeLimit: '730000',
        inInsuranceSalary: true,
      });
    });

    test('when HR opens the list, then the marks show without a button to edit', async ({
      page,
      isMobile,
    }) => {
      await start(page, 'HR');
      api.addAllowanceType('Ăn trưa');
      await page.goto('/policies/allowance-types');

      await expect(getRecord(page, isMobile, 'Ăn trưa')).toContainText('Chịu thuế');
      await expect(page.getByRole('button', { name: 'Sửa: Ăn trưa' })).toHaveCount(0);
    });
  });
});

test.describe('AC-16.05 HR enters dependants and the insurance salary', () => {
  test.describe('given An has an insurance salary of 25,000,000 from the contract', () => {
    test('when HR enters 1 dependant from March and 20,000,000, then both amounts show', async ({
      page,
    }) => {
      await start(page, 'HR');
      const an = addAn();
      await page.goto(`/employees/${an.id}`);
      const section = getTaxSection(page);
      await expect(section).toContainText('25.000.000');
      await section.getByRole('button', { name: 'Sửa' }).click();
      const dialog = page.getByRole('dialog');
      await pick(page, dialog.getByRole('combobox', { name: 'Áp dụng từ kỳ' }), '2027-03');
      await dialog.getByRole('spinbutton', { name: 'Số người phụ thuộc' }).fill('1');
      await dialog.getByRole('textbox', { name: 'Lương đóng bảo hiểm' }).fill('20.000.000');
      await dialog.getByRole('button', { name: 'Lưu' }).click();

      await expect(section).toContainText('20.000.000');
      await expect(section).toContainText('Theo hợp đồng: 25.000.000');
      expect(api.getTaxInsurance(an.id).entries).toEqual([
        { fromMonth: '2027-03', dependants: 1, insuranceSalary: '20000000' },
      ]);
    });

    test('when An opens “Hồ sơ của tôi”, then their own shows without a button to edit', async ({
      page,
    }) => {
      await start(page, 'EMPLOYEE');
      api.taxInsurance.set(api.employees[0].id, {
        ...api.getTaxInsurance(''),
        dependants: 2,
      });
      await page.goto('/profile');
      const section = getTaxSection(page);

      await expect(section.getByRole('definition').first()).toHaveText('2');
      await expect(section.getByRole('button')).toHaveCount(0);
    });
  });
});

test.describe('AC-16.06 HR users and Managers change their own through a request', () => {
  test.describe('given Lan is an HR user', () => {
    test('when Lan sends 2 dependants, then the profile shows the request and the old number', async ({
      page,
    }) => {
      await start(page, 'HR');
      await page.goto('/profile');
      const section = getTaxSection(page);
      await section.getByRole('button', { name: 'Sửa' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('spinbutton', { name: 'Số người phụ thuộc' }).fill('2');
      await dialog.getByRole('button', { name: 'Gửi yêu cầu' }).click();

      await expect(page.getByRole('region', { name: 'Thay đổi thuế và bảo hiểm' })).toContainText(
        /Số người phụ thuộc:\s*0\s*→\s*2/,
      );
      await expect(section.getByRole('definition').first()).toHaveText('0');
      await expect(section.getByRole('button', { name: 'Sửa' })).toHaveCount(0);
      expect(api.changeRequests[0].taxInsuranceChange).toMatchObject({
        fromMonth: '2027-04',
        dependants: 2,
        insuranceSalary: null,
      });
    });

    test('when Lan opens another HR user, then there is no button to edit', async ({ page }) => {
      await start(page, 'HR');
      const mai = addPerson('NV002', 'Trần Thị Mai', 'mai@emmaworks.store', 'HR');
      await page.goto(`/employees/${mai.id}`);
      const section = getTaxSection(page);

      await expect(section).toContainText('Số người phụ thuộc');
      await expect(section.getByRole('button')).toHaveCount(0);
    });
  });

  test.describe('given Mai asked for 2 dependants and 20,000,000', () => {
    test('when the Manager approves it, then the old and new values showed and the new ones count', async ({
      page,
      isMobile,
    }) => {
      await start(page, 'MANAGER');
      const mai = addPerson('NV002', 'Trần Thị Mai', 'mai@emmaworks.store', 'HR');
      api.addChangeRequest(mai, {}, [], null, {
        fromMonth: '2027-04',
        dependants: 2,
        insuranceSalary: '20000000',
      });
      await page.goto('/approvals');
      const record = getRecord(page, isMobile, 'Trần Thị Mai');
      await expect(record).toContainText(/Số người phụ thuộc:\s*0\s*→\s*2/);
      await expect(record).toContainText(/Lương đóng bảo hiểm:\s*Theo hợp đồng\s*→\s*20\.000\.000/);
      await record.getByRole('button', { name: 'Duyệt', exact: true }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Duyệt', exact: true }).click();

      await expect(page.getByText('Đã duyệt. Hồ sơ đã được cập nhật.')).toBeVisible();
      expect(api.getTaxInsurance(mai.id).dependants).toBe(2);
    });
  });
});
