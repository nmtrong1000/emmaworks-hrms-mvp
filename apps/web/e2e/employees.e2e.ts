import { expect, test, type Page } from '@playwright/test';
import { FakeApi, S3 } from './support/fake-api';
import { FakeCognito, USERS, logIn } from './support/fake-cognito';
import { getRecord } from './support/records';

let api: FakeApi;

const NOW = new Date('2027-02-15T09:00:00+07:00');

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: NOW });
  api = new FakeApi();
  await api.install(page);
  await new FakeCognito([USERS.hr]).install(page);
  await page.goto('/login');
  await logIn(page, USERS.hr);
  await expect(page).toHaveURL('/');
});

function buildPicture(name: string): { name: string; mimeType: string; buffer: Buffer } {
  return { name, mimeType: 'image/png', buffer: Buffer.from('png') };
}

async function fillNewProfile(page: Page, workEmail: string): Promise<void> {
  await page.getByLabel('Mã nhân viên').fill('NV001');
  await page.getByLabel('Họ và tên').fill('Nguyễn Văn An');
  await page.getByLabel('Email công việc').fill(workEmail);
  await page.getByRole('combobox', { name: 'Giới tính' }).click();
  await page.getByRole('option', { name: 'Nam', exact: true }).click();
  await page.getByRole('combobox', { name: 'Phòng ban' }).click();
  await page.getByRole('option', { name: 'Kỹ thuật' }).click();
  await page.getByRole('combobox', { name: 'Chức vụ' }).click();
  await page.getByRole('option', { name: 'Lập trình viên' }).click();
  await page.getByLabel('Ngày bắt đầu').fill('2027-03-01');
  await page.getByRole('combobox', { name: 'Ca làm việc' }).click();
  await page.getByRole('option', { name: /Hành chính/ }).click();
}

function addCompanySetup(): void {
  api.addDepartment('Kỹ thuật');
  api.addPosition('Lập trình viên');
  api.addShift('Hành chính', '08:30', '17:30');
}

test.describe('AC-3.02 HR manages employee profiles', () => {
  test.describe('given HR opened a new profile with a department, a position and a shift to pick', () => {
    test.beforeEach(async ({ page }) => {
      addCompanySetup();
      await page.goto('/employees/new');
    });

    test('when HR saves the profile, then it is created', async ({ page }) => {
      await fillNewProfile(page, 'an@emmaworks.store');
      await page.getByRole('button', { name: 'Lưu' }).click();

      await expect(page.getByRole('heading', { name: 'Nguyễn Văn An' })).toBeVisible();
      expect(api.employees[0]).toMatchObject({
        code: 'NV001',
        gender: 'MALE',
      });
    });

    test('when HR adds both sides of the ID card, then they are in the documents of the profile', async ({
      page,
    }) => {
      await fillNewProfile(page, 'an@emmaworks.store');
      const sides = page.locator('app-id-card-pictures input[type=file]');
      await sides.first().setInputFiles(buildPicture('mat-truoc.png'));
      await sides.last().setInputFiles(buildPicture('mat-sau.png'));
      await page.getByRole('button', { name: 'Lưu' }).click();

      await expect(page.getByText('Đã lưu hồ sơ và gửi email mời.')).toBeVisible();
      await expect(page.getByText('mat-truoc.png')).toBeVisible();
      await expect(page.getByText('mat-sau.png')).toBeVisible();
      expect(api.documents.map(({ type }) => type)).toEqual(['ID_CARD_COPY', 'ID_CARD_COPY']);
    });

    test('when a picture cannot be uploaded, then the profile opens and HR is told', async ({
      page,
    }) => {
      await page.route(`${S3}/**`, (route) => route.abort());
      await fillNewProfile(page, 'an@emmaworks.store');
      const sides = page.locator('app-id-card-pictures input[type=file]');
      await sides.first().setInputFiles(buildPicture('mat-truoc.png'));
      await page.getByRole('button', { name: 'Lưu' }).click();

      await expect(page.getByText(/chưa tải lên được đủ ảnh CCCD/)).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Nguyễn Văn An' })).toBeVisible();
      expect(api.employees).toHaveLength(1);
    });

    test('when HR picks a Word file as a side of the card, then nothing is saved', async ({
      page,
    }) => {
      await fillNewProfile(page, 'an@emmaworks.store');
      const sides = page.locator('app-id-card-pictures input[type=file]');
      await sides.first().setInputFiles(buildPicture('cccd.docx'));
      await page.getByRole('button', { name: 'Lưu' }).click();

      await expect(page.getByText('Chỉ nhận tệp PDF, JPG, PNG.')).toBeVisible();
      expect(api.employees).toHaveLength(0);
    });

    test('when HR saves a wrong email, then the form marks the field', async ({ page }) => {
      await fillNewProfile(page, 'an@emmaworks');
      await page.getByRole('button', { name: 'Lưu' }).click();

      await expect(page.getByText('Email không hợp lệ.')).toBeVisible();
    });

    test('when the API refuses the national ID, then the field is marked with the reason', async ({
      page,
    }) => {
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

      await fillNewProfile(page, 'an@emmaworks.store');
      await page.getByLabel('Số CCCD').fill('001195012345');
      await page.getByRole('button', { name: 'Lưu' }).click();

      await expect(page.locator('mat-snack-bar-container')).toContainText(
        'Số CCCD không khớp với ngày sinh hoặc giới tính. Vui lòng kiểm tra lại. Ô cần sửa: Số CCCD.',
      );
      await expect(page.getByLabel('Số CCCD')).toHaveAttribute('aria-invalid', 'true');
      await expect(
        page.locator('mat-form-field', { hasText: 'Số CCCD' }).locator('mat-error'),
      ).toHaveText('Số CCCD không khớp với ngày sinh hoặc giới tính. Vui lòng kiểm tra lại.');
    });
  });

  test.describe('given the API refused the national ID of a new profile', () => {
    test.beforeEach(async ({ page }) => {
      addCompanySetup();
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
      await fillNewProfile(page, 'an@emmaworks.store');
      await page.getByLabel('Số CCCD').fill('001195012345');
      await page.getByRole('button', { name: 'Lưu' }).click();
      await expect(page.locator('mat-snack-bar-container')).toBeVisible();
    });

    test('when 5 seconds pass, then the message stays', async ({ page }) => {
      await page.clock.fastForward(5000);

      await expect(page.locator('mat-snack-bar-container')).toBeVisible();
    });

    test('when HR closes the message, then it goes', async ({ page }) => {
      const toast = page.locator('mat-snack-bar-container');
      await toast.getByRole('button', { name: 'Đóng' }).click();

      await expect(toast).toHaveCount(0);
    });

    test('when HR edits the national ID, then the field is no longer marked', async ({ page }) => {
      await page.getByLabel('Số CCCD').fill('001095012345');

      await expect(page.getByLabel('Số CCCD')).toHaveAttribute('aria-invalid', 'false');
    });
  });

  test.describe('given An has a profile', () => {
    test.beforeEach(async ({ page }) => {
      addCompanySetup();
      const an = api.addEmployee({
        code: 'NV001',
        fullName: 'Nguyễn Văn An',
        workEmail: 'an@emmaworks.store',
      });
      await page.goto(`/employees/${an.id}`);
    });

    test('when HR changes his phone, then the profile is saved', async ({ page }) => {
      await page.getByLabel('Số điện thoại').fill('0901234567');
      await page.getByRole('button', { name: 'Lưu' }).click();

      await expect(page.getByText('Đã lưu hồ sơ.')).toBeVisible();
      expect(api.employees[0]).toMatchObject({ phone: '0901234567' });
    });
  });

  test.describe('given HR has their own profile', () => {
    let own: ReturnType<FakeApi['addEmployee']>;

    test.beforeEach(() => {
      own = api.addEmployee({
        code: 'NV900',
        fullName: 'Trần Thị Chi',
        workEmail: USERS.hr.email,
      });
      api.ownEmployeeId = own.id;
    });

    test('when HR opens it, then they see it but cannot edit it', async ({ page }) => {
      await page.goto(`/employees/${own.id}`);

      await expect(page.getByText('Đây là hồ sơ của bạn.', { exact: false })).toBeVisible();
      await expect(page.getByLabel('Họ và tên')).toBeDisabled();
      await expect(page.getByRole('button', { name: 'Lưu' })).toHaveCount(0);
    });
  });
});

test.describe('HR invites the employees they add', () => {
  test.describe('given HR filled in a new profile', () => {
    test.beforeEach(async ({ page }) => {
      addCompanySetup();
      await page.goto('/employees/new');
      await fillNewProfile(page, 'an@emmaworks.store');
    });

    test('when HR saves it in English, then An is invited as Employee in English', async ({
      page,
    }) => {
      await page.getByRole('combobox', { name: 'Ngôn ngữ email' }).click();
      await page.getByRole('option', { name: 'English' }).click();
      await page.getByRole('button', { name: 'Lưu' }).click();

      await expect(page.getByText('Đã lưu hồ sơ và gửi email mời.')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Gửi lại email mời' })).toBeVisible();
      expect(api.accounts).toMatchObject([
        { email: 'an@emmaworks.store', role: 'EMPLOYEE', language: 'EN' },
      ]);
    });

    test('when HR unticks the invitation and saves, then An is not invited', async ({ page }) => {
      await page.getByRole('checkbox', { name: 'Gửi email mời khi lưu' }).uncheck();
      await page.getByRole('button', { name: 'Lưu' }).click();

      await expect(page.getByRole('button', { name: 'Gửi email mời', exact: true })).toBeVisible();
      expect(api.accounts).toHaveLength(0);
    });

    test('when the email fails, then the profile opens with the invitation to send again', async ({
      page,
    }) => {
      api.failNextInvitation = true;
      await page.getByRole('button', { name: 'Lưu' }).click();

      await expect(page.getByText(/Đã lưu hồ sơ nhưng chưa gửi được email mời/)).toBeVisible();
      await expect(page.getByRole('button', { name: 'Gửi lại email mời' })).toBeVisible();
      expect(api.employees).toHaveLength(1);
    });
  });

  test.describe('given An has a profile and no account', () => {
    let anId: string;

    test.beforeEach(async ({ page }) => {
      anId = api.addEmployee({
        code: 'NV001',
        fullName: 'Nguyễn Văn An',
        workEmail: 'an@emmaworks.store',
      }).id;
      await page.goto(`/employees/${anId}`);
    });

    test('when HR invites him from the profile, then unsaved changes stay', async ({ page }) => {
      await page.getByLabel('Điện thoại').fill('0901234567');
      await page.getByRole('button', { name: 'Gửi email mời', exact: true }).click();
      await page.getByRole('button', { name: 'Gửi', exact: true }).click();

      await expect(page.getByText('Đã gửi email mời.')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Gửi lại email mời' })).toBeVisible();
      await expect(page.getByLabel('Điện thoại')).toHaveValue('0901234567');
      expect(api.accounts).toMatchObject([{ role: 'EMPLOYEE', language: 'VI' }]);
    });

    test('when HR sends the invitation again, then it is sent', async ({ page }) => {
      await page.getByRole('button', { name: 'Gửi email mời', exact: true }).click();
      await page.getByRole('button', { name: 'Gửi', exact: true }).click();
      await page.getByRole('button', { name: 'Gửi lại email mời' }).click();
      await page.getByRole('button', { name: 'Gửi lại', exact: true }).click();

      await expect(page.getByText('Đã gửi lại email mời.')).toBeVisible();
      expect(api.calls).toContain(`POST /employees/${anId}/account/resend-invitation`);
    });
  });

  test.describe('given An has logged in', () => {
    test('when HR opens his profile, then there is no invitation to send', async ({ page }) => {
      const an = api.addEmployee({
        code: 'NV001',
        fullName: 'Nguyễn Văn An',
        workEmail: 'an@emmaworks.store',
      });
      api.addAccount(an.workEmail, 'EMPLOYEE', an.id);
      await page.goto(`/employees/${an.id}`);

      await expect(page.getByRole('button', { name: 'Cho nghỉ việc' })).toBeVisible();
      await expect(page.getByRole('button', { name: /mời/i })).toHaveCount(0);
    });
  });
});

test.describe('AC-3.07 HR sets an employee to resigned', () => {
  test.describe('given An has an account', () => {
    let an: ReturnType<FakeApi['addEmployee']>;

    test.beforeEach(async ({ page }) => {
      an = api.addEmployee({
        code: 'NV001',
        fullName: 'Nguyễn Văn An',
        workEmail: 'an@emmaworks.store',
      });
      api.addAccount(an.workEmail, 'EMPLOYEE', an.id);
      await page.goto(`/employees/${an.id}`);
    });

    test('when HR sets a last working day, then the profile shows it and the account is closed', async ({
      page,
    }) => {
      await page.getByRole('button', { name: 'Cho nghỉ việc' }).click();
      await page.getByLabel('Ngày làm việc cuối').fill('2027-06-30');
      await page.getByRole('button', { name: 'Xác nhận nghỉ việc' }).click();

      await expect(page.getByText('Đã nghỉ việc, ngày làm việc cuối 2027-06-30.')).toBeVisible();
      expect(api.calls).toContain(`POST /employees/${an.id}/resign`);
      expect(api.accounts[0].status).toBe('CLOSED');
    });
  });
});

test.describe('AC-3.01 HR views the company policies Admin set', () => {
  test.describe('given Admin set a department, a shift and a public holiday', () => {
    test.beforeEach(() => {
      api.addDepartment('Kỹ thuật', 3);
      api.addShift('Hành chính', '08:30', '17:30');
      api.calendarEntries.push({
        id: 'entry-1',
        name: 'Quốc khánh',
        type: 'DAY_OFF',
        startDate: '2027-09-02',
        endDate: '2027-09-02',
      });
    });

    test('when HR opens the policies, then the company details open first', async ({ page }) => {
      await page.goto('/policies');

      await expect(page).toHaveURL('/policies/company-details');
      await expect(page.getByRole('heading', { name: 'Quy định công ty' })).toBeVisible();
      await expect(page).toHaveTitle(/Quy định công ty/);
    });

    test('when HR opens the departments, then nothing can be changed', async ({
      page,
      isMobile,
    }) => {
      await page.goto('/policies/departments');

      await expect(getRecord(page, isMobile, 'Kỹ thuật')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Thêm phòng ban' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Xoá' })).toHaveCount(0);
    });

    for (const policy of [
      { tab: 'Ca làm việc', path: 'shifts', record: 'Hành chính', add: 'Thêm ca' },
      { tab: 'Lịch nghỉ lễ & làm bù', path: 'calendar', record: 'Quốc khánh', add: 'Thêm ngày' },
      { tab: 'Loại nghỉ phép', path: 'leave-types', record: 'Phép năm', add: 'Thêm loại nghỉ' },
    ]) {
      test(`when HR opens ${policy.tab}, then it lists ${policy.record} without an add button`, async ({
        page,
        isMobile,
      }) => {
        await page.goto(`/policies/${policy.path}`);

        await expect(page.getByRole('tab', { name: policy.tab })).toBeVisible();
        await expect(getRecord(page, isMobile, policy.record)).toBeVisible();
        await expect(page.getByRole('button', { name: policy.add })).toHaveCount(0);
      });
    }
  });
});
