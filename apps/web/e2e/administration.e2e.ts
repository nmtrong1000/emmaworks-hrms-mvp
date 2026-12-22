import { expect, test, type Locator } from '@playwright/test';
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

test.describe('AC-3.01 Admin manages departments and positions', () => {
  test.describe('given “Kỹ thuật” has 3 employees', () => {
    test.beforeEach(async ({ page }) => {
      api.addDepartment('Kỹ thuật', 3);
      await page.goto('/departments');
    });

    test('when Admin adds “Kế toán”, then it is listed', async ({ page, isMobile }) => {
      await page.getByRole('button', { name: 'Thêm phòng ban' }).click();
      await page.getByRole('dialog').getByRole('textbox', { name: 'Tên' }).fill('Kế toán');
      await page.getByRole('button', { name: 'Lưu' }).click();

      await expect(getRecord(page, isMobile, 'Kế toán')).toBeVisible();
    });

    test('when Admin deletes “Kỹ thuật”, then it is refused with the reason', async ({
      page,
      isMobile,
    }) => {
      await getRecord(page, isMobile, 'Kỹ thuật').getByRole('button', { name: 'Xoá' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Xoá' }).click();

      await expect(
        page.getByText('Không xoá được: vẫn còn nhân viên thuộc phòng ban này.'),
      ).toBeVisible();
    });

    test('when Admin adds another “Kỹ thuật”, then the dialog stays open with the reason', async ({
      page,
    }) => {
      await page.getByRole('button', { name: 'Thêm phòng ban' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('textbox', { name: 'Tên' }).fill('Kỹ thuật');
      await dialog.getByRole('button', { name: 'Lưu' }).click();

      await expect(page.locator('mat-snack-bar-container')).toContainText(
        'Giá trị này đã được dùng. Vui lòng kiểm tra lại.',
      );
      await expect(dialog).toBeVisible();
    });
  });

  test.describe('given a new “Kỹ thuật” was refused as a duplicate', () => {
    test.beforeEach(async ({ page }) => {
      api.addDepartment('Kỹ thuật');
      await page.goto('/departments');
      await page.getByRole('button', { name: 'Thêm phòng ban' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('textbox', { name: 'Tên' }).fill('Kỹ thuật');
      await dialog.getByRole('button', { name: 'Lưu' }).click();
      await expect(page.locator('mat-snack-bar-container')).toBeVisible();
    });

    test('when Admin closes the message, then it goes', async ({ page }) => {
      await page.getByRole('button', { name: 'Đóng' }).click();

      await expect(page.locator('mat-snack-bar-container')).toHaveCount(0);
    });

    test('when Admin changes the name to “Kế toán” and saves, then it is listed', async ({
      page,
      isMobile,
    }) => {
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('textbox', { name: 'Tên' }).fill('Kế toán');
      await dialog.getByRole('button', { name: 'Lưu' }).click();

      await expect(dialog).toHaveCount(0);
      await expect(getRecord(page, isMobile, 'Kế toán')).toBeVisible();
    });
  });

  test.describe('given “Lập trình viên” exists', () => {
    test.beforeEach(async ({ page }) => {
      api.addPosition('Lập trình viên', 2);
      await page.goto('/positions');
    });

    test('when Admin renames it, then the new name is listed', async ({ page, isMobile }) => {
      await getRecord(page, isMobile, 'Lập trình viên').click();
      await page.getByRole('dialog').getByRole('textbox', { name: 'Tên' }).fill('Kỹ sư phần mềm');
      await page.getByRole('button', { name: 'Lưu' }).click();

      await expect(getRecord(page, isMobile, 'Kỹ sư phần mềm')).toBeVisible();
      expect(api.positions[0].name).toBe('Kỹ sư phần mềm');
    });
  });
});

test.describe('AC-3.02 Admin finds profiles to invite, without HR data', () => {
  test.describe('given An is not invited, Bình is invited and Chi has resigned', () => {
    test.beforeEach(() => {
      api.addEmployee({
        code: 'NV001',
        fullName: 'Nguyễn Văn An',
        workEmail: 'an@emmaworks.store',
      });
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
    });

    test('when Admin opens who is not invited, then Chi and the employee codes are not shown', async ({
      page,
      isMobile,
    }) => {
      await page.goto('/accounts/not-invited');

      await expect(getRecord(page, isMobile, 'Nguyễn Văn An')).not.toContainText('NV001');
      await expect(page.getByText('Trần Chi')).toHaveCount(0);
    });

    test('when Admin searches by email, then only Bình is listed', async ({ page, isMobile }) => {
      await page.goto('/accounts');

      await page.getByPlaceholder('Tìm họ tên, email').fill('binh@');

      await expect(getRecord(page, isMobile, 'Lê Bình')).toBeVisible();
      await expect(page.getByText('Nguyễn Văn An')).toHaveCount(0);
    });

    test('when Admin opens the tab of those not invited, then only An is listed', async ({
      page,
      isMobile,
    }) => {
      await page.goto('/accounts');

      await page.getByRole('tab', { name: 'Chưa mời' }).click();

      await expect(getRecord(page, isMobile, 'Nguyễn Văn An')).toBeVisible();
      await expect(page.getByText('Lê Bình')).toHaveCount(0);
    });
  });

  test.describe('given Admin is logged in', () => {
    test('when Admin opens the employee list, then the home page opens', async ({ page }) => {
      await page.goto('/employees');

      await expect(page).toHaveURL('/');
    });
  });
});

test.describe('AC-3.03 Admin invites users', () => {
  test.describe('given An has no account', () => {
    let anId: string;

    test.beforeEach(async ({ page }) => {
      anId = api.addEmployee({
        code: 'NV001',
        fullName: 'Nguyễn Văn An',
        workEmail: 'an@emmaworks.store',
      }).id;
      await page.goto('/accounts/not-invited');
    });

    test('when Admin opens his invitation, then it shows his work email', async ({
      page,
      isMobile,
    }) => {
      const row = getRecord(page, isMobile, 'Nguyễn Văn An');
      await row.getByRole('button', { name: 'Mời', exact: true }).click();

      await expect(page.getByRole('dialog')).toContainText('an@emmaworks.store');
    });

    test('when Admin sends his invitation, then his account is active as Employee', async ({
      page,
      isMobile,
    }) => {
      const row = getRecord(page, isMobile, 'Nguyễn Văn An');
      await row.getByRole('button', { name: 'Mời', exact: true }).click();
      await page.getByRole('button', { name: 'Gửi lời mời' }).click();

      await expect(page.getByText('Đã gửi lời mời.')).toBeVisible();
      await expect(row).toHaveCount(0);
      await page.getByRole('tab', { name: 'Tài khoản' }).click();
      await expect(row).toContainText('Nhân viên');
      await expect(row).toContainText('Đang hoạt động');
      expect(api.calls).toContain(`POST /employees/${anId}/account`);
    });
  });

  test.describe('given Admin opened the accounts', () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/accounts');
    });

    test('when Admin invites another Admin by email, then the email is listed in lower case as Admin', async ({
      page,
      isMobile,
    }) => {
      await page.getByRole('button', { name: 'Mời quản trị' }).click();
      await page
        .getByRole('dialog')
        .getByRole('textbox', { name: 'Email' })
        .fill('Partner@Gmail.com');
      await page.getByRole('button', { name: 'Gửi lời mời' }).click();

      await expect(getRecord(page, isMobile, 'partner@gmail.com')).toContainText('Quản trị');
      expect(api.calls).toContain('POST /administration/user-accounts');
    });
  });
});

test.describe('AC-3.06 Admin deactivates and activates accounts', () => {
  function addBinhWithAccount() {
    const binh = api.addEmployee({
      code: 'NV002',
      fullName: 'Lê Bình',
      workEmail: 'binh@emmaworks.store',
    });
    const account = api.addAccount(binh.workEmail, 'EMPLOYEE', binh.id);
    return { binh, account };
  }

  test.describe('given Bình’s account is active', () => {
    test.beforeEach(async ({ page }) => {
      addBinhWithAccount();
      await page.goto('/accounts');
    });

    test('when Admin deactivates it, then it is locked', async ({ page, isMobile }) => {
      const row = getRecord(page, isMobile, 'Lê Bình');
      await row.getByRole('button', { name: 'Thao tác' }).click();
      await page.getByRole('menuitem', { name: 'Khoá tài khoản' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Khoá' }).click();

      await expect(row).toContainText('Đã khoá');
    });
  });

  test.describe('given Bình’s account is deactivated', () => {
    test.beforeEach(async ({ page }) => {
      const { binh, account } = addBinhWithAccount();
      account.status = 'DEACTIVATED';
      binh.account = { id: account.id, role: account.role, status: 'DEACTIVATED' };
      await page.goto('/accounts');
    });

    test('when Admin activates it, then it is active', async ({ page, isMobile }) => {
      const row = getRecord(page, isMobile, 'Lê Bình');
      await row.getByRole('button', { name: 'Thao tác' }).click();
      await page.getByRole('menuitem', { name: 'Mở lại tài khoản' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Mở lại' }).click();

      await expect(row).toContainText('Đang hoạt động');
    });
  });

  test.describe('given Admin is logged in', () => {
    test('when Admin opens the accounts, then their own has no actions', async ({
      page,
      isMobile,
    }) => {
      await page.goto('/accounts');

      const own = getRecord(page, isMobile, USERS.admin.email);
      await expect(own).toBeVisible();
      await expect(own.getByRole('button', { name: 'Thao tác' })).toHaveCount(0);
    });
  });
});

test.describe('AC-3.08 Admin reads the audit log', () => {
  test.describe('given HR changed a profile and a day', () => {
    test.beforeEach(() => {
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
    });

    test('when Admin opens the log, then it shows who and which fields, with values only for attendance', async ({
      page,
      isMobile,
    }) => {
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
  });
});

test.describe('Busy button', () => {
  test.describe('given Admin is adding “Kế toán” and the API holds the save', () => {
    let answer: () => void;
    let dialog: Locator;

    test.beforeEach(async ({ page }) => {
      const answered = new Promise<void>((resolve) => {
        answer = resolve;
      });
      await page.route('http://localhost:3000/administration/departments', async (route) => {
        if (route.request().method() === 'POST') {
          await answered;
        }
        await route.fallback();
      });
      await page.goto('/departments');
      await page.getByRole('button', { name: 'Thêm phòng ban' }).click();
      dialog = page.getByRole('dialog');
      await dialog.getByRole('textbox', { name: 'Tên' }).fill('Kế toán');
    });

    test.afterEach(() => {
      answer();
    });

    test('when Admin saves, then the button shows that it is busy', async () => {
      const save = dialog.getByRole('button', { name: 'Lưu' });
      await save.click();

      await expect(save).toHaveAttribute('aria-busy', 'true');
      await expect(save).toBeDisabled();
      await expect(save.locator('mat-progress-spinner')).toBeVisible();
    });
  });
});
