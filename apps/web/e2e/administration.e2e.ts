import { expect, test } from '@playwright/test';
import { FakeApi } from './support/fake-api';
import { FakeCognito, USERS, logIn } from './support/fake-cognito';
import { getRecord } from './support/records';

let api: FakeApi;

test.beforeEach(async ({ page }) => {
  api = new FakeApi();
  api.addAccount(USERS.admin.email, 'ADMIN');
  await api.install(page);
  await new FakeCognito([USERS.admin]).install(page);
  await page.goto('/login');
  await logIn(page, USERS.admin);
  await expect(page).toHaveURL('/');
});

test('AC-3.03 Admin invites an employee whose profile has no account, as Employee in Vietnamese', async ({
  page,
  isMobile,
}) => {
  const an = api.addEmployee({
    code: 'NV001',
    fullName: 'Nguyễn Văn An',
    workEmail: 'an@emmaworks.store',
  });
  await page.goto('/accounts');
  const row = getRecord(page, isMobile, 'Nguyễn Văn An');
  await expect(row).toContainText('Chưa mời');

  await row.getByRole('button', { name: 'Mời', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('an@emmaworks.store');
  await page.getByRole('button', { name: 'Gửi lời mời' }).click();

  await expect(page.getByText('Đã gửi lời mời.')).toBeVisible();
  await expect(row).toContainText('Nhân viên');
  await expect(row).toContainText('Đang hoạt động');
  expect(api.calls).toContain(`POST /employees/${an.id}/account`);
});

test('AC-3.03 Admin invites another Admin by email', async ({ page, isMobile }) => {
  await page.goto('/accounts');

  await page.getByRole('button', { name: 'Mời quản trị' }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'Email' }).fill('Partner@Gmail.com');
  await page.getByRole('button', { name: 'Gửi lời mời' }).click();

  await expect(getRecord(page, isMobile, 'partner@gmail.com')).toContainText('Quản trị');
  expect(api.calls).toContain('POST /user-accounts');
});

test('AC-3.02 Admin finds profiles not invited yet, without resigned ones or HR fields', async ({
  page,
  isMobile,
}) => {
  api.addEmployee({ code: 'NV001', fullName: 'Nguyễn Văn An', workEmail: 'an@emmaworks.store' });
  const binh = api.addEmployee({
    code: 'NV002',
    fullName: 'Lê Bình',
    workEmail: 'binh@emmaworks.store',
  });
  api.addAccount(binh.workEmail, 'EMPLOYEE', binh.id);
  api.addEmployee({
    code: 'NV003',
    fullName: 'Trần Chi',
    workEmail: 'chi@emmaworks.store',
    status: 'RESIGNED',
  });
  await page.goto('/accounts');

  await expect(getRecord(page, isMobile, 'Nguyễn Văn An')).not.toContainText('NV001');
  await expect(page.getByText('Trần Chi')).toHaveCount(0);

  await page.getByRole('searchbox').fill('binh@');
  await expect(getRecord(page, isMobile, 'Lê Bình')).toBeVisible();
  await expect(page.getByText('Nguyễn Văn An')).toHaveCount(0);

  await page.getByRole('searchbox').fill('');
  await page.getByRole('combobox', { name: 'Trạng thái' }).click();
  await page.getByRole('option', { name: 'Chưa mời' }).click();
  await expect(getRecord(page, isMobile, 'Nguyễn Văn An')).toBeVisible();
  await expect(page.getByText('Lê Bình')).toHaveCount(0);
});

test('AC-3.02 Admin has no employee list', async ({ page }) => {
  await page.goto('/employees');

  await expect(page).toHaveURL('/');
});

test('AC-3.06 Admin deactivates an account and activates it again', async ({ page, isMobile }) => {
  const binh = api.addEmployee({
    code: 'NV002',
    fullName: 'Lê Bình',
    workEmail: 'binh@emmaworks.store',
  });
  api.addAccount(binh.workEmail, 'EMPLOYEE', binh.id);
  await page.goto('/accounts');
  const row = getRecord(page, isMobile, 'Lê Bình');

  await row.getByRole('button', { name: 'Thao tác' }).click();
  await page.getByRole('menuitem', { name: 'Khoá tài khoản' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Khoá' }).click();
  await expect(row).toContainText('Đã khoá');

  await row.getByRole('button', { name: 'Thao tác' }).click();
  await page.getByRole('menuitem', { name: 'Mở lại tài khoản' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Mở lại' }).click();
  await expect(row).toContainText('Đang hoạt động');
});

test('AC-3.06 Admin has no actions on their own account', async ({ page, isMobile }) => {
  await page.goto('/accounts');

  const own = getRecord(page, isMobile, USERS.admin.email);
  await expect(own).toBeVisible();
  await expect(own.getByRole('button', { name: 'Thao tác' })).toHaveCount(0);
});

test('AC-3.01 Admin adds a department and cannot delete one that employees belong to', async ({
  page,
  isMobile,
}) => {
  api.addDepartment('Kỹ thuật', 3);
  await page.goto('/departments');

  await page.getByRole('button', { name: 'Thêm phòng ban' }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'Tên' }).fill('Kế toán');
  await page.getByRole('button', { name: 'Lưu' }).click();
  await expect(getRecord(page, isMobile, 'Kế toán')).toBeVisible();

  await getRecord(page, isMobile, 'Kỹ thuật').getByRole('button', { name: 'Xoá' }).click();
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

test('AC-3.01 Admin renames a position on its own page', async ({ page, isMobile }) => {
  api.addPosition('Lập trình viên', 2);
  await page.goto('/positions');

  await getRecord(page, isMobile, 'Lập trình viên').click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'Tên' }).fill('Kỹ sư phần mềm');
  await page.getByRole('button', { name: 'Lưu' }).click();

  await expect(getRecord(page, isMobile, 'Kỹ sư phần mềm')).toBeVisible();
  expect(api.positions[0].name).toBe('Kỹ sư phần mềm');
});

test('AC-3.08 Admin sees who changed an employee profile and which fields, without the values', async ({
  page,
  isMobile,
}) => {
  const hr = api.addAccount(USERS.hr.email, 'HR');
  const an = api.addEmployee({
    code: 'NV001',
    fullName: 'Nguyễn Văn An',
    workEmail: 'an@emmaworks.store',
  });
  api.auditLog.push({
    id: 'entry-1',
    createdAt: '2027-03-05T01:00:00.000Z',
    actorAccountId: hr.id,
    actorEmail: hr.email,
    action: 'UPDATE',
    entityType: 'EMPLOYEE',
    entityId: an.id,
    employeeId: an.id,
    changes: [{ field: 'positionId', old: null, new: null }],
  });
  api.auditLog.push({
    id: 'entry-2',
    createdAt: '2027-03-05T02:00:00.000Z',
    actorAccountId: hr.id,
    actorEmail: hr.email,
    action: 'UPDATE',
    entityType: 'ATTENDANCE_RECORD',
    entityId: 'record-1',
    employeeId: an.id,
    changes: [
      { field: 'checkOutAt', old: null, new: '2027-03-04T10:00:00.000Z' },
      { field: 'note', old: null, new: 'Quên check-out' },
    ],
  });
  await page.goto('/audit-log');

  const row = getRecord(page, isMobile, '2027-03-05 08:00:00');
  await expect(row).toContainText(USERS.hr.email);
  await expect(row).toContainText('Sửa hồ sơ nhân viên');
  await expect(row).toContainText('Nguyễn Văn An');
  await expect(row).toContainText('Chức vụ');
  await expect(row).not.toContainText('→');

  const correction = getRecord(page, isMobile, '2027-03-05 09:00:00');
  await expect(correction).toContainText('Giờ ra: Không có → 2027-03-04 17:00:00');
  await expect(correction).toContainText('Ghi chú: Không có → Quên check-out');
});
