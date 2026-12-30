import { expect, test, type Page } from '@playwright/test';
import { FakeApi } from './support/fake-api';
import { FakeCognito, RESET_CODE, USERS, logIn } from './support/fake-cognito';

test.beforeEach(async ({ page }) => {
  await new FakeCognito(Object.values(USERS)).install(page);
});

test.describe('AC-2.01 a user logs in with email and password', () => {
  test.describe('given the login page is open', () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/login');
    });

    test('when the page shows, then its title says login', async ({ page }) => {
      await expect(page).toHaveTitle('Đăng nhập · Emmaworks');
    });

    test('when the user logs in, then the home page opens', async ({ page }) => {
      await logIn(page, USERS.hr);

      await expect(page).toHaveURL('/');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hello');
    });

    for (const { name, user, password } of [
      { name: 'a wrong password', user: USERS.wrongPassword, password: 'Wrong123' },
      {
        name: 'an unknown email',
        user: { email: 'nobody@emmaworks.store', groups: [] },
        password: undefined,
      },
    ]) {
      test(`when the user logs in with ${name}, then one message does not say which is wrong`, async ({
        page,
      }) => {
        await logIn(page, user, password);

        await expect(page.getByRole('alert')).toContainText('Email hoặc mật khẩu không đúng.');
        await expect(page).toHaveURL('/login');
      });
    }

    test('when a deactivated user logs in, then the page says the account is locked', async ({
      page,
    }) => {
      await logIn(page, USERS.deactivated);

      await expect(page.getByRole('alert')).toContainText(
        'Tài khoản đã bị khoá. Hãy liên hệ quản trị viên.',
      );
      await expect(page).toHaveURL('/login');
    });
  });
});

test.describe('AC-2.02 a temporary password is changed at the first login', () => {
  test.describe('given a login with a temporary password waits for a new one', () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/login');
      await logIn(page, USERS.newcomer, 'Temp1234');
      await expect(page).toHaveURL(/\/login\/new-password/);
    });

    test('when the page shows, then a password manager can tell whose password it is', async ({
      page,
    }) => {
      await expect(page.locator('form input[autocomplete=username]')).toHaveValue(
        USERS.newcomer.email,
      );
    });

    test('when the user sets a password without a capital, then the rules are shown', async ({
      page,
    }) => {
      await setNewPassword(page, 'abc12345');

      await expect(
        page.getByText('Ít nhất 8 ký tự, có chữ hoa, chữ thường và số.').last(),
      ).toBeVisible();
      await expect(page).toHaveURL(/\/login\/new-password/);
    });

    test('when the user sets a password that meets the rules, then the home page opens', async ({
      page,
    }) => {
      await setNewPassword(page, 'Abc12345');

      await expect(page).toHaveURL('/');
    });
  });
});

test.describe('AC-2.03 a user resets a forgotten password', () => {
  test.describe('given the user asked for a code', () => {
    test.beforeEach(async ({ page }) => {
      await askForResetCode(page);
    });

    test('when the page shows, then a password manager can tell whose password it is', async ({
      page,
    }) => {
      await expect(page.locator('form input[autocomplete=username]')).toHaveValue(
        USERS.employee.email,
      );
    });

    test('when the user enters a wrong code, then it is refused', async ({ page }) => {
      await resetPassword(page, '000000');

      await expect(page.getByRole('alert')).toContainText('Mã xác nhận không đúng.');
    });

    test('when the user enters the emailed code, then login opens saying the password changed', async ({
      page,
    }) => {
      await resetPassword(page, RESET_CODE);

      await expect(page).toHaveURL('/login?reason=reset');
      await expect(page.getByRole('status')).toContainText(
        'Đã đổi mật khẩu. Vui lòng đăng nhập bằng mật khẩu mới.',
      );
    });
  });

  test.describe('given the user reset the password with the emailed code', () => {
    test.beforeEach(async ({ page }) => {
      await askForResetCode(page);
      await resetPassword(page, RESET_CODE);
      await expect(page).toHaveURL('/login?reason=reset');
    });

    test('when the user logs in with the new password, then the home page opens', async ({
      page,
    }) => {
      await logIn(page, USERS.employee, 'Newpass1');

      await expect(page).toHaveURL('/');
    });
  });
});

test.describe('AC-2.04 only a logged-in user opens the app', () => {
  test.describe('given no user is logged in', () => {
    test('when they open a page, then only login shows', async ({ page }) => {
      await page.goto('/leave-calendar');

      await expect(page).toHaveURL('/login?returnUrl=%2Fleave-calendar');
      await expect(page.getByRole('navigation')).toHaveCount(0);
    });
  });

  test.describe('given a user was sent to login from a page', () => {
    test.beforeEach(async ({ page }) => {
      await new FakeApi().install(page);
      await page.goto('/leave-calendar');
      await expect(page).toHaveURL('/login?returnUrl=%2Fleave-calendar');
    });

    test('when they log in, then that page opens', async ({ page }) => {
      await logIn(page, USERS.employee);

      await expect(page).toHaveURL('/leave-calendar');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lịch nghỉ');
    });
  });
});

test.describe('AC-2.05 a user logs out', () => {
  test.describe('given the user is on a page of the app', () => {
    test.beforeEach(async ({ page }) => {
      await new FakeApi().install(page);
      await page.goto('/login');
      await logIn(page, USERS.employee);
      await expect(page).toHaveURL('/');
      await page.goto('/leave-calendar');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lịch nghỉ');
    });

    test('when they log out and press Back, then the app does not show again', async ({ page }) => {
      await page.getByRole('button', { name: 'Tài khoản của tôi' }).click();
      await page.getByRole('menuitem', { name: 'Đăng xuất' }).click();
      await expect(page).toHaveURL('/login');
      await page.goBack();

      await expect(page).toHaveURL(/\/login/);
      await expect(page.getByRole('button', { name: 'Đăng nhập' })).toBeVisible();
    });
  });
});

test.describe('AC-2.06 the session ends after 30 minutes without activity', () => {
  test.describe('given HR logged in at 09:00', () => {
    test.beforeEach(async ({ page }) => {
      await page.clock.install({ time: new Date('2026-12-02T09:00:00+07:00') });
      await page.goto('/login');
      await logIn(page, USERS.hr);
      await expect(page).toHaveURL('/');
    });

    test('when the user does nothing for 29 minutes, then the session stays', async ({ page }) => {
      await page.clock.fastForward('29:00');

      await expect(page).toHaveURL('/');
    });

    test('when the user does nothing for 30 minutes, then they are signed out and see why', async ({
      page,
    }) => {
      await page.clock.fastForward('30:30');

      await expect(page).toHaveURL('/login?reason=idle');
      await expect(page.getByRole('status')).toContainText(
        'Bạn đã được đăng xuất sau 30 phút không hoạt động. Vui lòng đăng nhập lại.',
      );
    });
  });
});

test.describe('AC-2.07 each role sees only its own screens', () => {
  test.describe('given Admin is logged in', () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/login');
      await logIn(page, USERS.admin);
      await expect(page).toHaveURL('/');
    });

    test('when Admin opens the menu, then it shows only Admin screens', async ({
      page,
      isMobile,
    }) => {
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
    });

    test('when Admin opens their account menu, then it shows their email and role', async ({
      page,
    }) => {
      await page.getByRole('button', { name: 'Tài khoản của tôi' }).click();

      await expect(page.getByText(USERS.admin.email)).toBeVisible();
      await expect(page.getByRole('menu').getByText('Quản trị', { exact: true })).toBeVisible();
    });
  });

  test.describe('given an Employee was sent to login from an Admin screen', () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/login?returnUrl=%2Faccounts');
    });

    test('when they log in, then the home page opens', async ({ page }) => {
      await logIn(page, USERS.employee);

      await expect(page).toHaveURL('/');
    });
  });
});

test.describe('AC-2.08 the app opens in Vietnamese and keeps the chosen language', () => {
  test.describe('given the user picked English', () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/login');
      await logIn(page, USERS.employee);
      // The login page has a language button too: wait for the app's top bar before using it.
      await expect(page.getByRole('button', { name: 'Tài khoản của tôi' })).toBeVisible();
      await page.getByRole('button', { name: 'Ngôn ngữ' }).click();
      await page.getByRole('menuitem', { name: 'English' }).click();
      await expect(page.getByRole('button', { name: 'My account' })).toBeVisible();
    });

    test('when they log out and in again, then the app is still in English', async ({ page }) => {
      await page.getByRole('button', { name: 'My account' }).click();
      await page.getByRole('menuitem', { name: 'Log out' }).click();
      await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible();
      await logIn(page, USERS.employee);

      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hello');
      await expect(page).toHaveTitle('Home · Emmaworks');
    });
  });
});

async function askForResetCode(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByRole('link', { name: 'Quên mật khẩu?' }).click();
  await expect(page.getByRole('heading', { name: 'Quên mật khẩu' })).toBeVisible();
  await page.getByLabel('Email').fill(USERS.employee.email);
  await page.getByRole('button', { name: 'Gửi mã' }).click();
  await expect(page.getByRole('status')).toContainText(USERS.employee.email);
}

async function setNewPassword(page: Page, password: string): Promise<void> {
  await page.getByLabel('Mật khẩu mới', { exact: true }).fill(password);
  await page.getByLabel('Nhập lại mật khẩu mới').fill(password);
  await page.getByRole('button', { name: 'Lưu mật khẩu' }).click();
}

async function resetPassword(page: Page, code: string): Promise<void> {
  await page.getByLabel('Mã xác nhận').fill(code);
  await page.getByLabel('Mật khẩu mới', { exact: true }).fill('Newpass1');
  await page.getByLabel('Nhập lại mật khẩu mới').fill('Newpass1');
  await page.getByRole('button', { name: 'Đặt lại mật khẩu' }).click();
}
