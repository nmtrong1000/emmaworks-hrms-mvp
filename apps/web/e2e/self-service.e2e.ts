import { expect, test, type Page } from '@playwright/test';
import { FakeApi } from './support/fake-api';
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

test.describe('HR', () => {
  test.beforeEach(({ page }) => start(page, USERS.hr));

  test('AC-4.03 HR enters the national ID and bank account on a profile', async ({ page }) => {
    const an = api.addEmployee({
      code: 'NV001',
      fullName: 'Nguyễn Văn An',
      workEmail: 'an@emmaworks.store',
    });
    await page.goto(`/employees/${an.id}`);

    await page.getByLabel('Số CCCD').fill('00109501234');
    await page.getByLabel('Số tài khoản').fill('0123456789');
    await page.getByRole('button', { name: 'Lưu' }).click();
    await expect(page.getByText('Số CCCD gồm đúng 12 chữ số.')).toBeVisible();

    await page.getByLabel('Số CCCD').fill('001095012345');
    await page.getByLabel('Ngân hàng').fill('Vietcombank');
    await page.getByRole('button', { name: 'Lưu' }).click();

    await expect(page.getByText('Đã lưu hồ sơ.')).toBeVisible();
    expect(api.employees[0]).toMatchObject({
      nationalIdNumber: '001095012345',
      bankName: 'Vietcombank',
      bankAccountNumber: '0123456789',
    });
  });

  test('AC-4.01 HR uploads a document, downloads it and deletes it', async ({ page }) => {
    const an = api.addEmployee({
      code: 'NV001',
      fullName: 'Nguyễn Văn An',
      workEmail: 'an@emmaworks.store',
    });
    await page.goto(`/employees/${an.id}`);

    await page.getByRole('button', { name: 'Tải lên tài liệu' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('combobox', { name: 'Loại tài liệu' }).click();
    await page.getByRole('option', { name: 'Hợp đồng lao động' }).click();
    await dialog.locator('input[type=file]').setInputFiles({
      name: 'hop-dong.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4 contract'),
    });
    await dialog.getByRole('button', { name: 'Tải lên', exact: true }).click();

    await expect(page.getByText('Đã tải lên tài liệu.')).toBeVisible();
    await expect(page.getByText('hop-dong.pdf')).toBeVisible();
    expect(api.uploadedFiles.size).toBe(1);

    const download = page.waitForEvent('download');
    const document = page.getByRole('listitem').filter({ hasText: 'hop-dong.pdf' });
    await document.click();
    await download;

    await document.getByRole('button', { name: 'Xoá' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Xoá' }).click();
    await expect(page.getByText('Chưa có tài liệu nào')).toBeVisible();
    expect(api.documents).toEqual([]);
  });

  test('AC-4.01 refuses a .zip and a file over 10 MB before sending it', async ({ page }) => {
    const an = api.addEmployee({
      code: 'NV001',
      fullName: 'Nguyễn Văn An',
      workEmail: 'an@emmaworks.store',
    });
    await page.goto(`/employees/${an.id}`);
    await page.getByRole('button', { name: 'Tải lên tài liệu' }).click();
    const picker = page.getByRole('dialog').locator('input[type=file]');

    await picker.setInputFiles({
      name: 'tai-lieu.zip',
      mimeType: 'application/zip',
      buffer: Buffer.from('PK'),
    });
    await expect(page.getByText('Chỉ nhận tệp PDF, DOC, DOCX, JPG, PNG.')).toBeVisible();

    await picker.setInputFiles({
      name: 'lon.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.alloc(12 * 1024 * 1024),
    });
    await expect(page.getByText('Tệp lớn hơn 10 MB.')).toBeVisible();
    expect(api.calls.filter((call) => call.endsWith('/document-uploads'))).toEqual([]);
  });

  test('AC-4.06 HR approves one request and rejects another with a reason', async ({ page }) => {
    const an = api.addEmployee({
      code: 'NV001',
      fullName: 'Nguyễn Văn An',
      workEmail: 'an@emmaworks.store',
    });
    const binh = api.addEmployee({
      code: 'NV002',
      fullName: 'Lê Văn Bình',
      workEmail: 'binh@emmaworks.store',
    });
    api.addChangeRequest(an, { phone: '0901234567' });
    api.addChangeRequest(binh, { bankName: 'ACB' });
    await page.goto('/approvals');

    const anRequest = page.getByRole('listitem').filter({ hasText: 'Nguyễn Văn An' });
    await expect(anRequest.getByText('0901234567')).toBeVisible();
    await anRequest.getByRole('button', { name: 'Duyệt' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Duyệt' }).click();
    await expect(page.getByText('Đã duyệt. Hồ sơ đã được cập nhật.')).toBeVisible();
    expect(api.employees[0].phone).toBe('0901234567');

    const binhRequest = page.getByRole('listitem').filter({ hasText: 'Lê Văn Bình' });
    await binhRequest.getByRole('button', { name: 'Từ chối' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Từ chối' }).click();
    await expect(page.getByRole('dialog').getByText('Vui lòng nhập thông tin này.')).toBeVisible();
    await page.getByLabel('Lý do từ chối').fill('Sai tên ngân hàng');
    await page.getByRole('dialog').getByRole('button', { name: 'Từ chối' }).click();

    await expect(page.getByText('Đã từ chối yêu cầu.')).toBeVisible();
    expect(api.changeRequests.find((item) => item.employeeId === binh.id)).toMatchObject({
      status: 'REJECTED',
      rejectionReason: 'Sai tên ngân hàng',
    });
    await expect(page.getByText('Không còn yêu cầu nào chờ duyệt.')).toBeVisible();
  });

  test('AC-4.07 HR waits for another HR user to decide on their own request', async ({ page }) => {
    const own = api.addEmployee({
      code: 'NV900',
      fullName: 'Trần Thị Chi',
      workEmail: USERS.hr.email,
    });
    api.ownEmployeeId = own.id;
    api.addChangeRequest(own, { phone: '0907777777' });
    await page.goto('/approvals');

    const request = page.getByRole('listitem').filter({ hasText: 'Trần Thị Chi' });
    await expect(request.getByText('Chờ nhân sự khác duyệt')).toBeVisible();
    await expect(request.getByRole('button', { name: 'Duyệt' })).toHaveCount(0);
  });

  test('AC-4.07 HR asks to change the contract of their own profile', async ({ page }) => {
    const own = api.addEmployee({
      code: 'NV900',
      fullName: 'Trần Thị Chi',
      workEmail: USERS.hr.email,
    });
    api.ownEmployeeId = own.id;
    await page.goto('/profile');

    await page.getByRole('button', { name: 'Yêu cầu thay đổi' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Hợp đồng' })).toBeVisible();
    await dialog.getByLabel('Loại hợp đồng').click();
    await page.getByRole('option', { name: 'Không xác định thời hạn' }).click();
    await dialog.getByLabel('Ngày ký hợp đồng chính thức').fill(own.startDate);
    await dialog.getByRole('button', { name: 'Gửi yêu cầu' }).click();

    await expect(page.getByText('Đã gửi yêu cầu. Nhân sự sẽ duyệt sớm.')).toBeVisible();
    expect(api.changeRequests[0].changes).toEqual([
      { field: 'contractType', currentValue: own.contractType, proposedValue: 'INDEFINITE_TERM' },
      { field: 'officialStartDate', currentValue: null, proposedValue: own.startDate },
    ]);
  });
});

test.describe('Employee', () => {
  test.beforeEach(({ page }) => start(page, USERS.employee));

  test('AC-4.05 an employee asks for a change, sees it pending and cancels it', async ({
    page,
  }) => {
    const own = api.addEmployee({
      code: 'NV001',
      fullName: 'Nguyễn Văn An',
      workEmail: USERS.employee.email,
      phone: '0900000000',
    });
    api.ownEmployeeId = own.id;
    api.addDocument(own.id, 'hop-dong.pdf');
    await page.goto('/profile');

    await expect(page.getByRole('heading', { name: 'Nguyễn Văn An' })).toBeVisible();
    await expect(page.getByText('hop-dong.pdf')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tải lên tài liệu' })).toHaveCount(0);

    // Closing the dialog with "Huỷ" sends nothing.
    await page.getByRole('button', { name: 'Yêu cầu thay đổi' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Huỷ', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('Đã gửi yêu cầu. Nhân sự sẽ duyệt sớm.')).toHaveCount(0);

    await page.getByRole('button', { name: 'Yêu cầu thay đổi' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Hợp đồng' })).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Gửi yêu cầu' }).click();
    const toast = page.locator('mat-snack-bar-container');
    await expect(toast).toContainText('Yêu cầu chưa thay đổi thông tin nào.');
    await toast.getByRole('button', { name: 'Đóng' }).click();
    await dialog.getByLabel('Số điện thoại').fill('0901234567');
    await dialog.getByRole('button', { name: 'Gửi yêu cầu' }).click();

    await expect(page.getByText('Đã gửi yêu cầu. Nhân sự sẽ duyệt sớm.')).toBeVisible();
    expect(api.changeRequests[0].changes).toEqual([
      { field: 'phone', currentValue: '0900000000', proposedValue: '0901234567' },
    ]);
    await expect(page.getByText('Bạn có một yêu cầu thay đổi đang chờ duyệt.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Yêu cầu thay đổi' })).toBeDisabled();
    // The value now is struck out, followed by the proposed one.
    const phone = page.getByRole('definition').filter({ hasText: '0901234567' });
    await expect(phone.getByRole('deletion')).toHaveText('0900000000');
    await expect(phone.getByRole('insertion')).toHaveText('0901234567 (Chờ duyệt)');

    await page.getByRole('button', { name: 'Huỷ yêu cầu' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Huỷ yêu cầu' }).click();
    await expect(page.getByText('Đã huỷ yêu cầu.')).toBeVisible();
    await expect(page.getByText('Bạn có một yêu cầu thay đổi đang chờ duyệt.')).toHaveCount(0);
    await expect(page.getByRole('definition').filter({ hasText: '0900000000' })).toHaveText(
      '0900000000',
    );
    await expect(page.getByRole('button', { name: 'Yêu cầu thay đổi' })).toBeEnabled();
  });
});
