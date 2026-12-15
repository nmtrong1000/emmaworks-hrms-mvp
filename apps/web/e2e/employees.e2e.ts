import { expect, test } from '@playwright/test';
import { FakeApi } from './support/fake-api';
import { FakeCognito, USERS, logIn } from './support/fake-cognito';
import { getRecord } from './support/records';

let api: FakeApi;

test.beforeEach(async ({ page }) => {
  api = new FakeApi();
  await api.install(page);
  await new FakeCognito([USERS.hr]).install(page);
  await page.goto('/login');
  await logIn(page, USERS.hr);
  await expect(page).toHaveURL('/');
});

test('AC-3.01 HR adds a department and cannot delete one that employees belong to', async ({
  page,
  isMobile,
}) => {
  api.addDepartment('Kỹ thuật', 3);
  await page.goto('/departments');

  await page.getByRole('button', { name: 'Thêm phòng ban' }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'Tên' }).fill('Kế toán');
  await page.getByRole('button', { name: 'Lưu' }).click();
  await expect(getRecord(page, isMobile, 'Kế toán')).toBeVisible();

  await getRecord(page, isMobile, 'Kỹ thuật').getByRole('button', { name: 'Xoá Kỹ thuật' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Xoá' }).click();
  await expect(
    page.getByText('Không xoá được: vẫn còn nhân viên thuộc phòng ban này.'),
  ).toBeVisible();
});

test('AC-3.01 a refused name keeps the dialog open with the reason, to fix and save', async ({
  page,
  isMobile,
}) => {
  api.addDepartment('Kỹ thuật');
  await page.goto('/departments');

  await page.getByRole('button', { name: 'Thêm phòng ban' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Tên' }).fill('Kỹ thuật');
  await dialog.getByRole('button', { name: 'Lưu' }).click();
  await expect(page.locator('mat-snack-bar-container')).toContainText(
    'Giá trị này đã được dùng. Vui lòng kiểm tra lại.',
  );
  await page.getByRole('button', { name: 'Đóng' }).click();
  await expect(page.locator('mat-snack-bar-container')).toHaveCount(0);

  await dialog.getByRole('textbox', { name: 'Tên' }).fill('Kế toán');
  await dialog.getByRole('button', { name: 'Lưu' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(getRecord(page, isMobile, 'Kế toán')).toBeVisible();
});

test('a save button shows that it is busy until the API answers', async ({ page }) => {
  let answer: () => void = () => undefined;
  const answered = new Promise<void>((resolve) => {
    answer = resolve;
  });
  await page.route('http://localhost:3000/departments', async (route) => {
    if (route.request().method() === 'POST') {
      await answered;
    }
    await route.fallback();
  });
  await page.goto('/departments');

  await page.getByRole('button', { name: 'Thêm phòng ban' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Tên' }).fill('Kế toán');
  const save = dialog.getByRole('button', { name: 'Lưu' });
  await save.click();
  await expect(save).toHaveAttribute('aria-busy', 'true');
  await expect(save).toBeDisabled();
  await expect(save.locator('mat-progress-spinner')).toBeVisible();

  answer();
  await expect(dialog).toHaveCount(0);
});

test('AC-3.02 HR creates an employee profile and edits it later', async ({ page }) => {
  api.addDepartment('Kỹ thuật');
  api.addPosition('Lập trình viên');
  api.addShift('Hành chính', '08:30', '17:30');
  await page.goto('/employees');

  await page.getByRole('link', { name: 'Thêm nhân viên' }).click();
  await page.getByLabel('Mã nhân viên').fill('NV001');
  await page.getByLabel('Họ và tên').fill('Nguyễn Văn An');
  await page.getByLabel('Email công việc').fill('an@emmaworks.store');
  await page.getByRole('combobox', { name: 'Giới tính' }).click();
  await page.getByRole('option', { name: 'Nam', exact: true }).click();
  await page.getByRole('combobox', { name: 'Phòng ban' }).click();
  await page.getByRole('option', { name: 'Kỹ thuật' }).click();
  await page.getByRole('combobox', { name: 'Chức vụ' }).click();
  await page.getByRole('option', { name: 'Lập trình viên' }).click();
  await page.getByLabel('Ngày bắt đầu').fill('2027-03-01');
  await page.getByRole('combobox', { name: 'Loại hợp đồng' }).click();
  await page.getByRole('option', { name: 'Thử việc', exact: true }).click();
  await page.getByRole('combobox', { name: 'Ca làm việc' }).click();
  await page.getByRole('option', { name: /Hành chính/ }).click();
  await page.getByRole('button', { name: 'Lưu' }).click();

  // The profile page loads the saved profile; edit only once it is shown.
  await expect(page.getByRole('heading', { name: 'Nguyễn Văn An' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Loại hợp đồng' }).click();
  await page.getByRole('option', { name: 'Xác định thời hạn', exact: true }).click();
  await page.getByLabel('Ngày ký hợp đồng chính thức').fill('2027-05-01');
  await page.getByRole('button', { name: 'Lưu' }).click();

  // The snack bar of the first save may still be closing: check the newest one.
  await expect(page.getByText('Đã lưu hồ sơ.').last()).toBeVisible();
  await expect.poll(() => api.employees[0]?.contractType).toBe('DEFINITE_TERM');
  expect(api.employees[0]).toMatchObject({
    code: 'NV001',
    gender: 'MALE',
    officialStartDate: '2027-05-01',
  });
});

test('AC-3.02 HR sees which fields are wrong, from the form or from the API', async ({ page }) => {
  api.addDepartment('Kỹ thuật');
  api.addPosition('Lập trình viên');
  api.addShift('Hành chính', '08:30', '17:30');
  await page.route('http://localhost:3000/employees', (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({
          status: 422,
          json: {
            error: { code: 'EMPLOYEES_NATIONAL_ID_MISMATCH', message: 'x', details: [] },
            meta: { requestId: 'r' },
          },
        })
      : route.fallback(),
  );
  await page.goto('/employees/new');

  await page.getByLabel('Mã nhân viên').fill('NV001');
  await page.getByLabel('Họ và tên').fill('Nguyễn Văn An');
  await page.getByLabel('Email công việc').fill('an@emmaworks');
  await page.getByRole('combobox', { name: 'Giới tính' }).click();
  await page.getByRole('option', { name: 'Nam', exact: true }).click();
  await page.getByRole('combobox', { name: 'Phòng ban' }).click();
  await page.getByRole('option', { name: 'Kỹ thuật' }).click();
  await page.getByRole('combobox', { name: 'Chức vụ' }).click();
  await page.getByRole('option', { name: 'Lập trình viên' }).click();
  await page.getByLabel('Ngày bắt đầu').fill('2027-03-01');
  await page.getByRole('combobox', { name: 'Loại hợp đồng' }).click();
  await page.getByRole('option', { name: 'Thử việc', exact: true }).click();
  await page.getByRole('combobox', { name: 'Ca làm việc' }).click();
  await page.getByRole('option', { name: /Hành chính/ }).click();
  await page.getByLabel('Số CCCD').fill('001195012345');
  await page.getByRole('button', { name: 'Lưu' }).click();
  await expect(page.getByText('Email không hợp lệ.')).toBeVisible();

  await page.getByLabel('Email công việc').fill('an@emmaworks.store');
  await page.getByRole('button', { name: 'Lưu' }).click();
  const toast = page.locator('mat-snack-bar-container');
  await expect(toast).toContainText(
    'Số CCCD không khớp với ngày sinh hoặc giới tính. Vui lòng kiểm tra lại. Ô cần sửa: Số CCCD.',
  );
  await expect(page.getByLabel('Số CCCD')).toHaveAttribute('aria-invalid', 'true');
  await expect(
    page.locator('mat-form-field', { hasText: 'Số CCCD' }).locator('mat-error'),
  ).toHaveText('Số CCCD không khớp với ngày sinh hoặc giới tính. Vui lòng kiểm tra lại.');
  // The toast stays until it is closed.
  await page.waitForTimeout(5000);
  await expect(toast).toBeVisible();
  await toast.getByRole('button', { name: 'Đóng' }).click();
  await expect(toast).toHaveCount(0);

  // Editing the field clears its error.
  await page.getByLabel('Số CCCD').fill('001095012345');
  await expect(page.getByLabel('Số CCCD')).toHaveAttribute('aria-invalid', 'false');
});

test('AC-3.02 HR sees their own profile but cannot edit it', async ({ page }) => {
  const own = api.addEmployee({
    code: 'NV900',
    fullName: 'Trần Thị Chi',
    workEmail: USERS.hr.email,
  });
  api.ownEmployeeId = own.id;

  await page.goto(`/employees/${own.id}`);

  await expect(page.getByText('Đây là hồ sơ của bạn.', { exact: false })).toBeVisible();
  await expect(page.getByLabel('Họ và tên')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Lưu' })).toHaveCount(0);
});

test('AC-3.07 HR sets an employee to resigned with a last working day', async ({ page }) => {
  const an = api.addEmployee({
    code: 'NV001',
    fullName: 'Nguyễn Văn An',
    workEmail: 'an@emmaworks.store',
  });
  api.addAccount(an.workEmail, 'EMPLOYEE', an.id);
  await page.goto(`/employees/${an.id}`);

  await page.getByRole('button', { name: 'Cho nghỉ việc' }).click();
  await page.getByLabel('Ngày làm việc cuối').fill('2027-06-30');
  await page.getByRole('button', { name: 'Xác nhận nghỉ việc' }).click();

  await expect(page.getByText('Đã nghỉ việc, ngày làm việc cuối 2027-06-30.')).toBeVisible();
  expect(api.calls).toContain(`POST /employees/${an.id}/resign`);
  expect(api.accounts[0].status).toBe('CLOSED');
});

test('AC-3.01 HR renames a position on its own page', async ({ page, isMobile }) => {
  api.addPosition('Lập trình viên', 2);
  await page.goto('/positions');

  await getRecord(page, isMobile, 'Lập trình viên')
    .getByRole('button', { name: 'Đổi tên Lập trình viên' })
    .click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'Tên' }).fill('Kỹ sư phần mềm');
  await page.getByRole('button', { name: 'Lưu' }).click();

  await expect(getRecord(page, isMobile, 'Kỹ sư phần mềm')).toBeVisible();
  expect(api.positions[0].name).toBe('Kỹ sư phần mềm');
});
