import { expect, test } from '@playwright/test';
import { FakeCognito, RESET_CODE, USERS, logIn } from './support/fake-cognito';

test.beforeEach(async ({ page }) => {
  await new FakeCognito(Object.values(USERS)).install(page);
});

test('AC-2.01 a user logs in with email and password and lands on the home page', async ({
  page,
}) => {
  await page.goto('/login');
  await expect(page).toHaveTitle('Đăng nhập · Emmaworks');

  await logIn(page, USERS.hr);

  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hello');
});

test('AC-2.01 a wrong email or password shows one message that does not say which', async ({
  page,
}) => {
  await page.goto('/login');

  await logIn(page, USERS.wrongPassword, 'Wrong123');

  await expect(page.getByRole('alert')).toContainText('Email hoặc mật khẩu không đúng.');
  await expect(page).toHaveURL('/login');

  await logIn(page, { email: 'nobody@emmaworks.store', groups: [] });
  await expect(page.getByRole('alert')).toContainText('Email hoặc mật khẩu không đúng.');
});

test('AC-2.02 a first login with a temporary password must set a password that meets the rules', async ({
  page,
}) => {
  await page.goto('/login');
  await logIn(page, USERS.newcomer, 'Temp1234');
  await expect(page).toHaveURL(/\/login\/new-password/);

  await page.getByLabel('Mật khẩu mới', { exact: true }).fill('abc12345');
  await page.getByLabel('Nhập lại mật khẩu mới').fill('abc12345');
  await page.getByRole('button', { name: 'Lưu mật khẩu' }).click();
  await expect(
    page.getByText('Ít nhất 8 ký tự, có chữ hoa, chữ thường và số.').last(),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/login\/new-password/);

  await page.getByLabel('Mật khẩu mới', { exact: true }).fill('Abc12345');
  await page.getByLabel('Nhập lại mật khẩu mới').fill('Abc12345');
  await page.getByRole('button', { name: 'Lưu mật khẩu' }).click();

  await expect(page).toHaveURL('/');
});

test('AC-2.03 a user who forgot the password sets a new one with the emailed code', async ({
  page,
}) => {
  await page.goto('/login');
  await page.getByRole('link', { name: 'Quên mật khẩu?' }).click();
  await expect(page.getByRole('heading', { name: 'Quên mật khẩu' })).toBeVisible();

  await page.getByLabel('Email').fill(USERS.employee.email);
  await page.getByRole('button', { name: 'Gửi mã' }).click();
  await expect(page.getByRole('status')).toContainText(USERS.employee.email);

  await page.getByLabel('Mã xác nhận').fill('000000');
  await page.getByLabel('Mật khẩu mới', { exact: true }).fill('Newpass1');
  await page.getByLabel('Nhập lại mật khẩu mới').fill('Newpass1');
  await page.getByRole('button', { name: 'Đặt lại mật khẩu' }).click();
  await expect(page.getByRole('alert')).toContainText('Mã xác nhận không đúng.');

  await page.getByLabel('Mã xác nhận').fill(RESET_CODE);
  await page.getByRole('button', { name: 'Đặt lại mật khẩu' }).click();

  await expect(page).toHaveURL('/login?reason=reset');
  await expect(page.getByRole('status')).toContainText(
    'Đã đổi mật khẩu. Vui lòng đăng nhập bằng mật khẩu mới.',
  );
  await logIn(page, USERS.employee, 'Newpass1');
  await expect(page).toHaveURL('/');
});

test('AC-2.04 a user who is not logged in sees only the login page, then returns to the page they opened', async ({
  page,
}) => {
  await page.goto('/leave-calendar');

  await expect(page).toHaveURL('/login?returnUrl=%2Fleave-calendar');
  await expect(page.getByRole('navigation')).toHaveCount(0);

  await logIn(page, USERS.employee);

  await expect(page).toHaveURL('/leave-calendar');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Đang xây dựng');
});

test('AC-2.05 a user logs out and Back does not show the app again', async ({ page }) => {
  await page.goto('/login');
  await logIn(page, USERS.employee);
  await expect(page).toHaveURL('/');
  await page.goto('/leave-calendar');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Đang xây dựng');

  await page.getByRole('button', { name: 'Tài khoản của tôi' }).click();
  await page.getByRole('menuitem', { name: 'Đăng xuất' }).click();
  await expect(page).toHaveURL('/login');

  await page.goBack();
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole('button', { name: 'Đăng nhập' })).toBeVisible();
});

test('AC-2.06 a user who does nothing for 30 minutes is signed out and sees why', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-12-02T02:00:00Z') });
  await page.goto('/login');
  await logIn(page, USERS.hr);
  await expect(page).toHaveURL('/');

  await page.clock.fastForward('29:00');
  await expect(page).toHaveURL('/');

  await page.clock.fastForward('01:30');

  await expect(page).toHaveURL('/login?reason=idle');
  await expect(page.getByRole('status')).toContainText(
    'Bạn đã được đăng xuất sau 30 phút không hoạt động. Vui lòng đăng nhập lại.',
  );
});

test('AC-2.07 the menu shows only the screens of the role, with the email and role', async ({
  page,
  isMobile,
}) => {
  await page.goto('/login');
  await logIn(page, USERS.admin);
  if (isMobile) {
    await page.getByRole('button', { name: 'Mở menu' }).click();
  }

  const menu = page.getByRole('navigation');
  await expect(menu.getByRole('link', { name: 'Tài khoản' })).toBeVisible();
  await expect(menu.getByRole('link', { name: 'Phòng ban' })).toBeVisible();
  await expect(menu.getByRole('link', { name: 'Loại nghỉ phép' })).toBeVisible();
  await expect(menu.getByRole('link', { name: 'Nhật ký' })).toBeVisible();
  await expect(menu.getByRole('link', { name: 'Chấm công' })).toHaveCount(0);
  await expect(menu.getByRole('link', { name: 'Nghỉ phép', exact: true })).toHaveCount(0);

  if (isMobile) {
    // The drawer takes focus once it has opened; Escape closes it from there.
    await expect(page.getByRole('link', { name: 'Emmaworks' })).toBeFocused();
  }
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Tài khoản của tôi' }).click();
  await expect(page.getByText(USERS.admin.email)).toBeVisible();
  await expect(page.getByRole('menu').getByText('Quản trị', { exact: true })).toBeVisible();
});

test('AC-2.07 an Employee cannot open an Admin screen by its address', async ({ page }) => {
  await page.goto('/login?returnUrl=%2Faccounts');
  await logIn(page, USERS.employee);

  await expect(page).toHaveURL('/');
});

test('AC-2.08 the app opens in Vietnamese; English stays after logging out and in again', async ({
  page,
}) => {
  await page.goto('/login');
  await expect(page.getByRole('button', { name: 'Đăng nhập' })).toBeVisible();
  await logIn(page, USERS.employee);
  // The login page has a language button too: wait for the app's top bar before using it.
  await expect(page.getByRole('button', { name: 'Tài khoản của tôi' })).toBeVisible();

  await page.getByRole('button', { name: 'Ngôn ngữ' }).click();
  await page.getByRole('menuitem', { name: 'English' }).click();
  await expect(page.getByRole('button', { name: 'My account' })).toBeVisible();

  await page.getByRole('button', { name: 'My account' }).click();
  await page.getByRole('menuitem', { name: 'Log out' }).click();
  await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible();

  await logIn(page, USERS.employee);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hello');
  await expect(page).toHaveTitle('Home · Emmaworks');
});
