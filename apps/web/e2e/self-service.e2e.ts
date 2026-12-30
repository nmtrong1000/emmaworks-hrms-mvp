import { expect, test, type Page } from '@playwright/test';
import { FakeApi, S3 } from './support/fake-api';
import { getRecord } from './support/records';
import { FakeCognito, type FakeUser, USERS, logIn } from './support/fake-cognito';

let api: FakeApi;

async function start(page: Page, user: FakeUser): Promise<void> {
  api = new FakeApi();
  await api.install(page);
  await new FakeCognito([user]).install(page);
  await page.goto('/login');
  await logIn(page, user);
  await expect(page).toHaveURL('/');
}

function addAn() {
  return api.addEmployee({
    code: 'NV001',
    fullName: 'Nguyễn Văn An',
    workEmail: 'an@emmaworks.store',
  });
}

test.describe('AC-4.03 HR enters the national ID and bank account', () => {
  test.describe('given HR has An’s profile open', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr);
      const an = addAn();
      await page.goto(`/employees/${an.id}`);
    });

    test('when HR saves a national ID of 11 digits, then the form asks for 12', async ({
      page,
    }) => {
      await page.getByLabel('Số CCCD').fill('00109501234');
      await page.getByRole('button', { name: 'Lưu' }).click();

      await expect(page.getByText('Số CCCD gồm đúng 12 chữ số.')).toBeVisible();
    });

    test('when HR saves a national ID and a bank account, then they are saved', async ({
      page,
    }) => {
      await page.getByLabel('Số CCCD').fill('001095012345');
      await page.getByLabel('Ngân hàng').fill('Vietcombank');
      await page.getByLabel('Số tài khoản').fill('0123456789');
      await page.getByRole('button', { name: 'Lưu' }).click();

      await expect(page.getByText('Đã lưu hồ sơ.')).toBeVisible();
      expect(api.employees[0]).toMatchObject({
        nationalIdNumber: '001095012345',
        bankName: 'Vietcombank',
        bankAccountNumber: '0123456789',
      });
    });
  });
});

test.describe('AC-4.01 HR keeps documents on a profile', () => {
  test.describe('given HR has An’s profile open', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr);
      const an = addAn();
      await page.goto(`/employees/${an.id}`);
    });

    test('when HR uploads an ID card copy, then it is listed', async ({ page }) => {
      await page.getByRole('button', { name: 'Tải lên tài liệu' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('combobox', { name: 'Loại tài liệu' }).click();
      await page.getByRole('option', { name: 'Bản sao CCCD' }).click();
      await dialog.locator('input[type=file]').setInputFiles({
        name: 'hop-dong.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('%PDF-1.4 contract'),
      });
      await dialog.getByRole('button', { name: 'Tải lên', exact: true }).click();

      await expect(page.getByText('Đã tải lên tài liệu.')).toBeVisible();
      await expect(page.getByText('hop-dong.pdf')).toBeVisible();
      expect(api.uploadedFiles.size).toBe(1);
    });

    test('when HR uploads two files of different types, then both are listed', async ({ page }) => {
      await page.getByRole('button', { name: 'Tải lên tài liệu' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('combobox', { name: 'Loại tài liệu' }).click();
      await page.getByRole('option', { name: 'Bản sao CCCD' }).click();
      await dialog
        .locator('input[type=file]')
        .setInputFiles([buildPicture('cccd.png'), buildPicture('bang.png')]);
      await dialog.getByRole('combobox', { name: 'Loại tài liệu: bang.png' }).click();
      await page.getByRole('option', { name: 'Bằng cấp' }).click();
      await dialog.getByRole('button', { name: 'Tải lên', exact: true }).click();

      await expect(page.getByText('Đã tải lên tài liệu.')).toBeVisible();
      expect(
        Object.fromEntries(api.documents.map(({ fileName, type }) => [fileName, type])),
      ).toEqual({ 'cccd.png': 'ID_CARD_COPY', 'bang.png': 'DEGREE_OR_CERTIFICATE' });
    });

    for (const file of [
      {
        name: 'tai-lieu.zip',
        mimeType: 'application/zip',
        buffer: Buffer.from('PK'),
        error: 'Chỉ nhận tệp PDF, DOC, DOCX, JPG, PNG.',
      },
      {
        name: 'lon.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.alloc(12 * 1024 * 1024),
        error: 'Tệp lớn hơn 10 MB.',
      },
    ]) {
      test(`when HR picks ${file.name}, then it is refused before sending`, async ({ page }) => {
        await page.getByRole('button', { name: 'Tải lên tài liệu' }).click();
        await page.getByRole('dialog').locator('input[type=file]').setInputFiles(file);

        await expect(page.getByText(file.error)).toBeVisible();
        expect(api.calls.filter((call) => call.endsWith('/document-uploads'))).toEqual([]);
      });
    }
  });

  test.describe('given HR has An’s profile open with a contract on it', () => {
    let contractId: string;

    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr);
      const an = addAn();
      contractId = api.addDocument(an.id, 'hop-dong.pdf').id;
      await page.goto(`/employees/${an.id}`);
    });

    test('when HR opens the contract, then its file downloads', async ({ page }) => {
      const download = page.waitForEvent('download');
      await page.getByRole('listitem').filter({ hasText: 'hop-dong.pdf' }).click();

      expect((await download).url()).toBe(`${S3}/${contractId}`);
    });

    test('when HR deletes the contract, then no document is left', async ({ page }) => {
      const contract = page.getByRole('listitem').filter({ hasText: 'hop-dong.pdf' });
      await contract.getByRole('checkbox').check();
      await page.getByRole('button', { name: 'Xoá (1)' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Xoá' }).click();

      await expect(page.getByText('Chưa có tài liệu nào')).toBeVisible();
      expect(api.documents).toEqual([]);
    });
  });
});

test.describe('AC-4.06 HR decides on profile change requests', () => {
  test.describe('given An asked for a new phone and Bình for a new bank', () => {
    let binhId: string;

    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr);
      const an = addAn();
      const binh = api.addEmployee({
        code: 'NV002',
        fullName: 'Lê Văn Bình',
        workEmail: 'binh@emmaworks.store',
      });
      binhId = binh.id;
      api.addChangeRequest(an, { phone: '0901234567' });
      api.addChangeRequest(binh, { bankName: 'ACB' });
      await page.goto('/approvals');
    });

    test('when HR approves An’s request, then his profile has the new phone', async ({
      page,
      isMobile,
    }) => {
      const request = getRecord(page, isMobile, 'Nguyễn Văn An');
      await request.getByRole('button', { name: 'Duyệt' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Duyệt' }).click();

      await expect(page.getByText('Đã duyệt. Hồ sơ đã được cập nhật.')).toBeVisible();
      expect(api.employees[0].phone).toBe('0901234567');
    });

    test('when HR rejects Bình’s request without a reason, then the reason is asked for', async ({
      page,
      isMobile,
    }) => {
      const request = getRecord(page, isMobile, 'Lê Văn Bình');
      await request.getByRole('button', { name: 'Từ chối' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Từ chối' }).click();

      await expect(
        page.getByRole('dialog').getByText('Vui lòng nhập thông tin này.'),
      ).toBeVisible();
    });

    test('when HR rejects Bình’s request with a reason, then it is rejected with that reason', async ({
      page,
      isMobile,
    }) => {
      const request = getRecord(page, isMobile, 'Lê Văn Bình');
      await request.getByRole('button', { name: 'Từ chối' }).click();
      await page.getByLabel('Lý do từ chối').fill('Sai tên ngân hàng');
      await page.getByRole('dialog').getByRole('button', { name: 'Từ chối' }).click();

      await expect(page.getByText('Đã từ chối yêu cầu.')).toBeVisible();
      expect(api.changeRequests.find((item) => item.employeeId === binhId)).toMatchObject({
        status: 'REJECTED',
        rejectionReason: 'Sai tên ngân hàng',
      });
    });
  });
});

test.describe('AC-4.07 HR changes their own profile through a request', () => {
  test.describe('given HR has their own profile', () => {
    let own: ReturnType<FakeApi['addEmployee']>;

    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr);
      own = api.addEmployee({ code: 'NV900', fullName: 'Trần Thị Chi', workEmail: USERS.hr.email });
      api.ownEmployeeId = own.id;
    });

    test('when HR asks to change the start date of their own profile, then the request is sent', async ({
      page,
    }) => {
      await page.goto('/profile');

      await page.getByRole('button', { name: 'Yêu cầu thay đổi' }).first().click();
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Ngày bắt đầu').fill('2027-02-01');
      await dialog.getByRole('button', { name: 'Gửi yêu cầu' }).click();

      await expect(page.getByText('Đã gửi yêu cầu, đang chờ duyệt.')).toBeVisible();
      expect(api.changeRequests[0].changes).toEqual([
        { field: 'startDate', currentValue: own.startDate, proposedValue: '2027-02-01' },
      ]);
    });
  });
  test.describe('given HR has their own profile and asked for a change', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr);
      const own = api.addEmployee({
        code: 'NV900',
        fullName: 'Trần Thị Chi',
        workEmail: USERS.hr.email,
      });
      api.ownEmployeeId = own.id;
      api.addChangeRequest(own, { phone: '0907777777' });
    });

    test('when they open the approvals, then it waits for a Manager', async ({
      page,
      isMobile,
    }) => {
      await page.goto('/approvals');

      const request = getRecord(page, isMobile, 'Trần Thị Chi');
      await expect(request.getByText('Chờ Quản lý duyệt')).toBeVisible();
      await expect(request.getByRole('button', { name: 'Duyệt' })).toHaveCount(0);
    });
  });
});

function buildPicture(name: string): { name: string; mimeType: string; buffer: Buffer } {
  return { name, mimeType: 'image/png', buffer: Buffer.from('png') };
}

test.describe('AC-4.05 an employee asks for changes to their profile', () => {
  test.describe('given the employee has their own profile with the phone 0900000000', () => {
    let own: ReturnType<FakeApi['addEmployee']>;

    test.beforeEach(async ({ page }) => {
      await start(page, USERS.employee);
      own = api.addEmployee({
        code: 'NV001',
        fullName: 'Nguyễn Văn An',
        workEmail: USERS.employee.email,
        phone: '0900000000',
      });
      api.ownEmployeeId = own.id;
    });

    test('when the employee opens their profile, then they see their documents without an upload button', async ({
      page,
    }) => {
      api.addDocument(own.id, 'hop-dong.pdf');

      await page.goto('/profile');

      await expect(page.getByRole('heading', { name: 'Nguyễn Văn An' })).toBeVisible();
      await expect(page.getByText('hop-dong.pdf')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Tải lên tài liệu' })).toHaveCount(0);
    });

    test('when the employee opens the request dialog, then it has no work section and no documents', async ({
      page,
    }) => {
      await page.goto('/profile');

      await page.getByRole('button', { name: 'Yêu cầu thay đổi' }).click();

      await expect(
        page.getByRole('dialog').getByRole('heading', { name: /^(Công việc|Tài liệu)$/ }),
      ).toHaveCount(0);
    });

    test('when the employee closes the request dialog, then nothing is sent', async ({ page }) => {
      await page.goto('/profile');

      await page.getByRole('button', { name: 'Yêu cầu thay đổi' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Huỷ', exact: true }).click();

      await expect(page.getByRole('dialog')).toHaveCount(0);
      expect(api.changeRequests).toEqual([]);
    });

    test('when the employee sends a request that changes nothing, then it is refused', async ({
      page,
    }) => {
      await page.goto('/profile');

      await page.getByRole('button', { name: 'Yêu cầu thay đổi' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Gửi yêu cầu' }).click();

      await expect(page.locator('mat-snack-bar-container')).toContainText(
        'Yêu cầu chưa thay đổi thông tin nào.',
      );
      expect(api.changeRequests).toEqual([]);
    });

    test('when the employee changes the phone, then it is saved without a request', async ({
      page,
    }) => {
      await page.goto('/profile');

      await page.getByRole('button', { name: 'Yêu cầu thay đổi' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Số điện thoại').fill('0901234567');
      await dialog.getByRole('button', { name: 'Lưu' }).click();

      await expect(page.getByText('Đã lưu hồ sơ.')).toBeVisible();
      await expect(page.getByRole('definition').filter({ hasText: '0901234567' })).toBeVisible();
      expect(api.changeRequests).toEqual([]);
    });

    test('when the employee changes the bank, then it waits for approval without a file', async ({
      page,
    }) => {
      await page.goto('/profile');

      await page.getByRole('button', { name: 'Yêu cầu thay đổi' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Ngân hàng').fill('Vietcombank');
      await dialog.getByRole('button', { name: 'Gửi yêu cầu' }).click();

      await expect(page.getByText('Đã gửi yêu cầu, đang chờ duyệt.')).toBeVisible();
      expect(api.changeRequests[0]).toMatchObject({
        changes: [{ field: 'bankName', proposedValue: 'Vietcombank' }],
        documents: [],
      });
      const bank = page.getByRole('definition').filter({ hasText: 'Vietcombank' });
      await expect(bank.getByRole('insertion')).toHaveText('Vietcombank (Chờ duyệt)');
    });

    test('when the employee changes the ID number without pictures, then both sides are asked for', async ({
      page,
    }) => {
      await page.goto('/profile');

      await page.getByRole('button', { name: 'Yêu cầu thay đổi' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Số CCCD').fill('001095012345');
      await dialog.getByRole('button', { name: 'Gửi yêu cầu' }).click();

      await expect(dialog.getByText('Vui lòng nhập thông tin này.')).toHaveCount(2);
      expect(api.changeRequests).toEqual([]);
    });

    test('when the employee changes the phone and the ID number with pictures, then only the ID number waits', async ({
      page,
    }) => {
      await page.goto('/profile');

      await page.getByRole('button', { name: 'Yêu cầu thay đổi' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Số điện thoại').fill('0901234567');
      await dialog.getByLabel('Số CCCD').fill('001095012345');
      const sides = dialog.locator('input[type=file]');
      await sides.first().setInputFiles(buildPicture('mat-truoc.png'));
      await sides.last().setInputFiles(buildPicture('mat-sau.png'));
      await dialog.getByRole('button', { name: 'Gửi yêu cầu' }).click();

      await expect(
        page.getByText('Đã lưu hồ sơ. Các thay đổi còn lại đang chờ duyệt.'),
      ).toBeVisible();
      expect(api.changeRequests[0]).toMatchObject({
        changes: [{ field: 'nationalIdNumber', proposedValue: '001095012345' }],
        documents: [
          { action: 'ADD', type: 'ID_CARD_COPY', fileName: 'mat-truoc.png' },
          { action: 'ADD', type: 'ID_CARD_COPY', fileName: 'mat-sau.png' },
        ],
      });
      await expect(page.getByRole('definition').filter({ hasText: '0901234567' })).toBeVisible();
    });
  });

  test.describe('given the employee has the phone 0900000000 and a pending change of the ID number', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.employee);
      const own = api.addEmployee({
        code: 'NV001',
        fullName: 'Nguyễn Văn An',
        workEmail: USERS.employee.email,
        phone: '0900000000',
      });
      api.ownEmployeeId = own.id;
      api.addChangeRequest(own, { nationalIdNumber: '001095012345' });
      await page.goto('/profile');
    });

    test('when the employee cancels it, then no change waits', async ({ page }) => {
      await page.getByRole('button', { name: 'Huỷ yêu cầu' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Huỷ yêu cầu' }).click();

      await expect(page.getByText('Đã huỷ yêu cầu.')).toBeVisible();
      await expect(page.getByText('Bạn có một yêu cầu thay đổi đang chờ duyệt.')).toHaveCount(0);
      await expect(page.getByRole('insertion')).toHaveCount(0);
    });

    test('when the employee opens the form, then only what is saved at once can change', async ({
      page,
    }) => {
      await page.getByRole('button', { name: 'Yêu cầu thay đổi' }).click();
      const dialog = page.getByRole('dialog');

      await expect(dialog.getByLabel('Số điện thoại')).toBeEnabled();
      await expect(dialog.getByLabel('Ngân hàng')).toBeDisabled();
      await expect(dialog.getByLabel('Số CCCD')).toBeDisabled();
    });
  });
});
