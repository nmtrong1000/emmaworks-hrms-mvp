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

  await page.getByRole('button', { name: 'Mời người dùng' }).click();
  // The empty field's floating label covers the select on a narrow screen; a user clicks it too.
  await page.getByRole('dialog').getByText('Hồ sơ nhân viên').click();
  await page.getByRole('option', { name: /Nguyễn Văn An/ }).click();
  await page.getByRole('button', { name: 'Gửi lời mời' }).click();

  await expect(page.getByText('Đã gửi lời mời.')).toBeVisible();
  await expect(getRecord(page, isMobile, 'Nguyễn Văn An')).toContainText('Nhân viên');
  expect(api.calls).toContain(`POST /employees/${an.id}/account`);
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

test('AC-3.02 Admin sees only names, work emails and accounts of employees', async ({
  page,
  isMobile,
}) => {
  api.addEmployee({ code: 'NV001', fullName: 'Nguyễn Văn An', workEmail: 'an@emmaworks.store' });
  await page.goto('/employees');

  await expect(getRecord(page, isMobile, 'Nguyễn Văn An')).toContainText('an@emmaworks.store');
  if (!isMobile) {
    await expect(page.getByRole('columnheader')).toHaveText(['Nhân viên', 'Tài khoản']);
  }
  await expect(getRecord(page, isMobile, 'Nguyễn Văn An')).not.toContainText('NV001');
  await expect(page.getByRole('link', { name: 'Thêm nhân viên' })).toHaveCount(0);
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
