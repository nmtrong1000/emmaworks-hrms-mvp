import { expect, test, type Locator, type Page } from '@playwright/test';
import { FakeApi, S3 } from './support/fake-api';
import { FakeCognito, type FakeUser, USERS, logIn } from './support/fake-cognito';
import { applyFilter, getRecord } from './support/records';

let api: FakeApi;

const PDF = {
  name: 'ban-ky.pdf',
  mimeType: 'application/pdf',
  buffer: Buffer.from('%PDF-1.4 contract'),
};

const SIGNED_COPY = {
  fileName: 'hd.pdf',
  sizeBytes: 2000,
  uploadedAt: '2027-02-01T02:00:00.000Z',
};

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2027-02-15T09:00:00+07:00') });
});

async function start(page: Page, user: FakeUser): Promise<void> {
  api = new FakeApi();
  await api.install(page);
  await new FakeCognito([user]).install(page);
  await page.goto('/login');
  await logIn(page, user);
  await expect(page).toHaveURL('/');
}

function addAn(fields: Partial<ReturnType<FakeApi['addEmployee']>> = {}) {
  return api.addEmployee({
    code: 'NV001',
    fullName: 'Nguyễn Văn An',
    workEmail: 'an@emmaworks.store',
    ...fields,
  });
}

function addOwn(user: FakeUser, role: 'HR' | 'MANAGER' | 'EMPLOYEE') {
  const own = api.addEmployee({ code: 'NV900', fullName: 'Trần Lan', workEmail: user.email });
  api.addAccount(user.email, role, own.id);
  api.ownEmployeeId = own.id;
  api.viewerRole = role;
  return own;
}

/** The list of contracts on a profile. */
function getSection(page: Page): Locator {
  return page.getByRole('region', { name: 'Hợp đồng' });
}

async function pick(page: Page, field: Locator, option: string): Promise<void> {
  await field.click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

async function pickEmployee(page: Page, name: string): Promise<void> {
  await page.getByRole('main').getByRole('link', { name }).click();
}

/** Clicks the whole field: on a phone the label can cover the middle of the empty select. */
async function openJobGroups(form: Locator): Promise<void> {
  await form.locator('mat-form-field', { hasText: 'Thời gian thử việc tối đa' }).click();
}

async function fillTerms(form: Locator): Promise<void> {
  await form.getByLabel('Lương').fill('12.000.000');
}

async function openNewContract(
  page: Page,
  employee: string,
  type: string,
  from: string,
): Promise<Locator> {
  await page.goto('/contracts/new');
  await pickEmployee(page, employee);
  const form = page.locator('form');
  await pick(page, form.getByRole('combobox', { name: 'Loại hợp đồng' }), type);
  await form.getByLabel('Ngày bắt đầu').fill(from);
  await fillTerms(form);
  return form;
}

test.describe('AC-14.01 HR creates a contract with a proposed number', () => {
  test.describe('given An has no contract', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr);
      api.addAllowanceType('Ăn trưa');
      addAn();
    });

    test('when HR adds a probation contract, then its page opens with its values', async ({
      page,
    }) => {
      const form = await openNewContract(page, 'Nguyễn Văn An', 'Thử việc', '2027-01-04');
      await expect(form.getByLabel('Số hợp đồng', { exact: true })).toHaveValue('001/2027/HĐLĐ');
      await form.getByLabel('Ngày kết thúc').fill('2027-03-04');
      await openJobGroups(form);
      await page.getByRole('option', { name: /60 ngày/ }).click();
      await form.getByRole('button', { name: 'Thêm phụ cấp' }).click();
      await pick(page, form.getByRole('combobox', { name: 'Loại phụ cấp' }), 'Ăn trưa');
      await form.getByLabel('Số tiền').fill('730000');
      await form.getByRole('button', { name: 'Lưu' }).click();

      await expect(page.getByRole('heading', { name: '001/2027/HĐLĐ' })).toBeVisible();
      await expect(page).toHaveURL(`/contracts/${api.contracts[0].id}`);
      await expect(page.getByLabel('Lương')).toHaveValue('12000000');
      expect(api.contracts[0]).toMatchObject({
        type: 'PROBATION',
        startDate: '2027-01-04',
        endDate: '2027-03-04',
        salary: '12000000',
        allowances: [{ allowanceTypeName: 'Ăn trưa', amount: '730000' }],
      });
    });

    test('when HR picks An, then the job title is the position on the profile', async ({
      page,
    }) => {
      await page.goto('/contracts/new');
      await pickEmployee(page, 'Nguyễn Văn An');

      await expect(page.getByRole('combobox', { name: 'Chức danh' })).toHaveText(
        api.employees[0].positionName,
      );
    });

    test('when HR picks another job title, then the positions of the company are offered', async ({
      page,
    }) => {
      api.addPosition('Trưởng nhóm');
      await page.goto('/contracts/new');
      await pickEmployee(page, 'Nguyễn Văn An');
      await page.getByRole('combobox', { name: 'Chức danh' }).click();

      await expect(page.getByRole('option')).toHaveText(api.positions.map(({ name }) => name));
    });

    test('when HR moves the start to 2028, then a number of 2028 is proposed', async ({ page }) => {
      const form = await openNewContract(page, 'An', 'Không xác định thời hạn', '2028-01-03');

      await expect(form.getByLabel('Số hợp đồng', { exact: true })).toHaveValue('001/2028/HĐLĐ');
    });

    test('when HR typed a number, then a new start year keeps it', async ({ page }) => {
      await page.goto('/contracts/new');
      await pickEmployee(page, 'An');
      const number = page.getByLabel('Số hợp đồng', { exact: true });
      await expect(number).toHaveValue('001/2027/HĐLĐ');
      await number.fill('A-15');
      await page.getByLabel('Ngày bắt đầu').fill('2028-01-03');
      await page.getByLabel('Lương').fill('12000000');

      await expect(number).toHaveValue('A-15');
    });
  });

  test.describe('given number 012/2027/HĐLĐ is on another contract', () => {
    test('when HR types it again, then the field says so and nothing is saved', async ({
      page,
    }) => {
      await start(page, USERS.hr);
      addAn();
      const binh = api.addEmployee({ code: 'NV002', fullName: 'Bình', workEmail: 'b@x.vn' });
      api.addContract(binh, { number: '012/2027/HĐLĐ' });
      const form = await openNewContract(page, 'An', 'Không xác định thời hạn', '2027-03-05');
      await form.getByLabel('Số hợp đồng', { exact: true }).fill('012/2027/HĐLĐ');
      await form.getByRole('button', { name: 'Lưu' }).click();

      await expect(form.locator('mat-error', { hasText: 'Số hợp đồng đã tồn tại.' })).toBeVisible();
      expect(api.contracts).toHaveLength(1);
    });
  });
});

test.describe('AC-14.02 Admin keeps the allowance types', () => {
  test.describe('given Admin opened “Loại phụ cấp” with “Xăng xe”', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.admin);
      api.addAllowanceType('Xăng xe');
      await page.goto('/allowance-types');
    });

    test('when Admin adds “Ăn trưa”, then it is listed', async ({ page, isMobile }) => {
      await page.getByRole('button', { name: 'Thêm loại phụ cấp' }).click();
      await page.getByRole('dialog').getByRole('textbox', { name: 'Tên' }).fill('Ăn trưa');
      await page.getByRole('button', { name: 'Lưu' }).click();

      await expect(getRecord(page, isMobile, 'Ăn trưa')).toBeVisible();
    });

    test('when Admin renames it, then the new name is listed', async ({ page, isMobile }) => {
      await page.getByRole('button', { name: 'Đổi tên: Xăng xe' }).click();
      await page.getByRole('dialog').getByRole('textbox', { name: 'Tên' }).fill('Đi lại');
      await page.getByRole('button', { name: 'Lưu' }).click();

      await expect(getRecord(page, isMobile, 'Đi lại')).toBeVisible();
    });

    test('when Admin stops using it, then it can be used again', async ({ page, isMobile }) => {
      const record = getRecord(page, isMobile, 'Xăng xe');
      await record.getByRole('button', { name: 'Ngừng dùng' }).click();

      await expect(record.getByRole('button', { name: 'Dùng lại' })).toBeVisible();
      expect(api.allowanceTypes[0].active).toBe(false);
    });
  });

  test.describe('given “Ăn trưa” is in use and “Xăng xe” is not', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr);
      api.addAllowanceType('Ăn trưa');
      api.addAllowanceType('Xăng xe', false);
    });

    test('when HR opens the company policies, then both are listed without buttons', async ({
      page,
      isMobile,
    }) => {
      await page.goto('/policies/allowance-types');

      await expect(page.getByRole('tab', { name: 'Loại phụ cấp' })).toBeVisible();
      await expect(getRecord(page, isMobile, 'Xăng xe')).toBeVisible();
      await expect(page.getByRole('button', { name: /Thêm loại|Ngừng dùng|Dùng lại/ })).toHaveCount(
        0,
      );
    });

    test('when HR adds an allowance to a contract, then only “Ăn trưa” is offered', async ({
      page,
    }) => {
      addAn();
      await page.goto('/contracts/new');
      await pickEmployee(page, 'An');
      await page.getByRole('button', { name: 'Thêm phụ cấp' }).click();
      await page.getByRole('combobox', { name: 'Loại phụ cấp' }).click();

      await expect(page.getByRole('option')).toHaveText(['Ăn trưa']);
    });
  });
});

test.describe('AC-14.03 the definite-term limits', () => {
  test.describe('given HR fills in a definite-term contract', () => {
    let form: Locator;

    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr);
      addAn();
      form = await openNewContract(page, 'An', 'Xác định thời hạn', '2027-03-05');
      await form.getByLabel('Ngày kết thúc').fill('2030-03-05');
    });

    for (const [code, text] of [
      ['CONTRACTS_DEFINITE_TERM_TOO_LONG', 'Hợp đồng xác định thời hạn tối đa 36 tháng.'],
      ['CONTRACTS_DEFINITE_TERM_LIMIT', 'Chỉ được ký tối đa 2 hợp đồng xác định thời hạn.'],
    ] as const) {
      test(`when it is refused with ${code}, then HR reads “${text}”`, async () => {
        api.contractError = code;
        await form.getByRole('button', { name: 'Lưu' }).click();

        await expect(form.locator('mat-error', { hasText: text })).toBeVisible();
        expect(api.contracts).toEqual([]);
      });
    }

    test('when HR marks an exception, then it is saved with the contract', async ({ page }) => {
      const field = form.getByRole('combobox', { name: 'Trường hợp ngoại lệ' });
      await pick(page, field, 'Người lao động cao tuổi');
      await form.getByRole('button', { name: 'Lưu' }).click();

      await expect(page.getByRole('heading', { name: '001/2027/HĐLĐ' })).toBeVisible();
      await expect(page.getByText('Người lao động cao tuổi')).toBeVisible();
      expect(api.contracts[0].legalException).toBe('OLDER_WORKER');
    });
  });
});

test.describe('AC-14.04 the probation limits', () => {
  test.describe('given HR fills in a probation of the 60-day group', () => {
    let form: Locator;

    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr);
      addAn();
      form = await openNewContract(page, 'An', 'Thử việc', '2027-01-04');
      await form.getByLabel('Ngày kết thúc').fill('2027-03-05');
      await openJobGroups(form);
      await page.getByRole('option', { name: /60 ngày/ }).click();
    });

    for (const [code, text] of [
      ['CONTRACTS_PROBATION_TOO_LONG', 'Thời gian thử việc tối đa 60 ngày.'],
      ['CONTRACTS_PROBATION_REPEATED', 'Nhân viên đã có hợp đồng thử việc.'],
    ] as const) {
      test(`when it is refused with ${code}, then HR reads “${text}”`, async () => {
        api.contractError = code;
        await form.getByRole('button', { name: 'Lưu' }).click();

        await expect(form.locator('mat-error', { hasText: text })).toBeVisible();
      });
    }
  });
});

test.describe('AC-14.06 the signed copy locks a contract', () => {
  test.describe('given An’s contract has no signed copy', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr);
      await page.goto(`/contracts/${api.addContract(addAn()).id}`);
    });

    test('when HR changes the salary, then it is saved', async ({ page }) => {
      await page.getByLabel('Lương').fill('13000000');
      await page.getByRole('button', { name: 'Lưu' }).click();

      await expect(page.getByText('Đã lưu hợp đồng.')).toBeVisible();
      expect(api.contracts[0].salary).toBe('13000000');
    });

    test('when HR saves a probation, then its longest length is still there', async ({ page }) => {
      const contract = api.addContract(addAn(), {
        type: 'PROBATION',
        endDate: '2027-03-04',
        probationJobGroup: 'COLLEGE_LEVEL',
      });
      await page.goto(`/contracts/${contract.id}`);
      await page.getByLabel('Lương').fill('13000000');
      await page.getByRole('button', { name: 'Lưu' }).click();

      await expect(page.getByText('Đã lưu hợp đồng.')).toBeVisible();
      await expect(page.getByRole('combobox', { name: 'Thời gian thử việc tối đa' })).toHaveText(
        /^60 ngày/,
      );
      expect(contract.probationJobGroup).toBe('COLLEGE_LEVEL');
    });

    test('when HR deletes it, then it is gone from the list', async ({ page }) => {
      await page.getByRole('button', { name: 'Xoá hợp đồng' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Xoá' }).click();

      await expect(page).toHaveURL('/contracts');
      await expect(page.getByText('Chưa có hợp đồng nào')).toBeVisible();
    });

    test('when HR uploads the signed copy, then it is signed and locked', async ({ page }) => {
      await page.getByRole('button', { name: 'Tải lên bản đã ký' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.locator('input[type=file]').setInputFiles(PDF);
      await dialog.getByRole('button', { name: 'Tải lên', exact: true }).click();

      await expect(page.getByText('Đã ký', { exact: true })).toBeVisible();
      await expect(page.getByText('12.000.000 ₫')).toBeVisible();
      await expect(page.getByRole('button', { name: /^(Lưu|Xoá hợp đồng)$/ })).toHaveCount(0);
      await expect(page.getByRole('textbox')).toHaveCount(0);
    });

    test('when HR picks a Word file, then it is refused before sending', async ({ page }) => {
      await page.getByRole('button', { name: 'Tải lên bản đã ký' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.locator('input[type=file]').setInputFiles({ ...PDF, name: 'hop-dong.docx' });
      await dialog.getByRole('button', { name: 'Tải lên', exact: true }).click();

      await expect(dialog.getByText('Chỉ nhận tệp PDF, JPG, PNG.')).toBeVisible();
      expect(api.calls).not.toContain('POST /contracts/signed-copy-uploads');
    });
  });

  test.describe('given An’s contract is signed', () => {
    test('when HR deletes the wrong signed copy, then it can be edited again', async ({ page }) => {
      await start(page, USERS.hr);
      const contract = api.addContract(addAn(), { signedCopy: SIGNED_COPY });
      await page.goto(`/contracts/${contract.id}`);
      await page.getByRole('button', { name: 'Xoá bản đã ký' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Xoá' }).click();

      await expect(page.getByRole('button', { name: 'Lưu' })).toBeVisible();
      await expect(page.getByText('Đã ký', { exact: true })).toHaveCount(0);
    });
  });
});

test.describe('AC-14.07 HR changes the terms with an appendix', () => {
  test.describe('given An’s contract has salary 12,000,000', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr);
      const contract = api.addContract(addAn(), { signedCopy: SIGNED_COPY });
      await page.goto(`/contracts/${contract.id}`);
      await page.getByRole('button', { name: 'Thêm phụ lục' }).click();
    });

    test('when HR opens the form, then it has the terms of today and no dates of the contract', async ({
      page,
    }) => {
      const dialog = page.getByRole('dialog');

      await expect(dialog.getByRole('combobox', { name: 'Chức danh' })).toHaveText(
        'Nhân viên kinh doanh',
      );
      await expect(dialog.getByLabel('Lương')).toHaveValue('12000000');
      await expect(dialog.getByLabel(/Ngày bắt đầu|Ngày kết thúc/)).toHaveCount(0);
    });

    test('when HR saves a new salary from 2027-07-01, then the appendix is listed', async ({
      page,
    }) => {
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Áp dụng từ ngày').fill('2027-07-01');
      await dialog.getByLabel('Lương').fill('17000000');
      await dialog.getByRole('button', { name: 'Lưu' }).click();

      await expect(page.getByRole('region', { name: 'Phụ lục từ 2027-07-01' })).toBeVisible();
      await expect(page.getByText('17.000.000 ₫')).toBeVisible();
      await expect(page.getByText('12.000.000 ₫')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Thêm phụ lục' })).toHaveCount(0);
    });
  });
});

test.describe('AC-15.12 only a signed contract gets an appendix, one unsigned at a time', () => {
  test.describe('given HR opens the contract of An', () => {
    test.beforeEach(({ page }) => start(page, USERS.hr));

    test('when it is not signed, then the page has no appendices', async ({ page }) => {
      await page.goto(`/contracts/${api.addContract(addAn()).id}`);

      await expect(page.getByLabel('Lương')).toBeVisible();
      await expect(page.getByText('Phụ lục', { exact: true })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Thêm phụ lục' })).toHaveCount(0);
    });

    test('when its appendix is signed, then another can be added', async ({ page }) => {
      const contract = api.addContract(addAn(), { signedCopy: SIGNED_COPY });
      api.addAppendix(contract, { signedCopy: SIGNED_COPY });
      await page.goto(`/contracts/${contract.id}`);

      await expect(page.getByRole('button', { name: 'Thêm phụ lục' })).toBeEnabled();
    });
  });
});

test.describe('AC-14.08 the profile takes the contract type and official start from the contracts', () => {
  test.describe('given HR opens profiles', () => {
    test.beforeEach(({ page }) => start(page, USERS.hr));

    test('when An has an official contract, then both are shown but cannot be edited', async ({
      page,
    }) => {
      const an = addAn({ contractType: 'DEFINITE_TERM', officialStartDate: '2027-03-05' });
      await page.goto(`/employees/${an.id}`);

      await expect(page.getByText('Xác định thời hạn', { exact: true })).toBeVisible();
      await expect(page.getByText('2027-03-05')).toBeVisible();
      await expect(page.getByRole('combobox', { name: 'Loại hợp đồng' })).toHaveCount(0);
      await expect(page.getByRole('textbox', { name: 'Ngày ký hợp đồng chính thức' })).toHaveCount(
        0,
      );
    });

    test('when An has no contract, then the profile says so', async ({ page }) => {
      const an = addAn();
      await page.goto(`/employees/${an.id}`);

      await expect(page.getByText('Chưa có hợp đồng', { exact: true })).toBeVisible();
    });

    test('when HR asks to change their own profile, then the form has neither field', async ({
      page,
    }) => {
      addOwn(USERS.hr, 'HR');
      await page.goto('/profile');
      await page.getByRole('button', { name: 'Yêu cầu thay đổi' }).first().click();
      const dialog = page.getByRole('dialog');

      await expect(dialog.getByLabel('Ngày bắt đầu')).toBeVisible();
      await expect(dialog.getByLabel(/Loại hợp đồng|hợp đồng chính thức/)).toHaveCount(0);
    });
  });
});

test.describe('AC-14.10 the first contract of an existing employee', () => {
  test.describe('given Dũng’s profile has official start 2023-06-01 and no contract', () => {
    test('when HR adds his contract with 1 earlier one, then both are saved', async ({ page }) => {
      await start(page, USERS.hr);
      const dung = addAn({
        contractType: 'DEFINITE_TERM',
        startDate: '2023-04-01',
        officialStartDate: '2023-06-01',
        needsFirstContract: true,
      });
      const form = await openNewContract(page, 'An', 'Xác định thời hạn', '2026-06-01');
      await form.getByLabel('Ngày kết thúc').fill('2028-05-31');
      await expect(form.getByLabel('Ngày ký hợp đồng chính thức')).toHaveValue('2023-06-01');
      await form.getByLabel('Số hợp đồng xác định thời hạn đã ký trước đó').fill('1');
      await form.getByRole('button', { name: 'Lưu' }).click();

      await expect(page.getByRole('heading', { name: '001/2026/HĐLĐ' })).toBeVisible();
      expect(dung).toMatchObject({ officialStartDate: '2023-06-01', priorDefiniteTerms: 1 });
      expect(dung.fullName).toBe('Nguyễn Văn An');
    });
  });
});

test.describe('AC-14.12 every employee sees only their own contracts', () => {
  test.describe('given An has a signed contract with an appendix', () => {
    let contractId: string;

    test.beforeEach(async ({ page }) => {
      await start(page, USERS.employee);
      const own = addOwn(USERS.employee, 'EMPLOYEE');
      const contract = api.addContract(own, {
        signedCopy: SIGNED_COPY,
        allowances: [{ allowanceTypeId: 'a', allowanceTypeName: 'Ăn trưa', amount: '730000' }],
      });
      api.addAppendix(contract, { salary: '17000000' });
      contractId = contract.id;
      await page.goto('/profile');
    });

    test('when An opens it from his profile, then he sees the terms without a button to change them', async ({
      page,
    }) => {
      await expect(getSection(page).getByRole('button')).toHaveCount(0);
      await getSection(page).getByRole('link', { name: '001/2027/HĐLĐ' }).click();

      await expect(page).toHaveURL(`/profile/contracts/${contractId}`);
      await expect(page.getByText('12.000.000 ₫')).toBeVisible();
      await expect(page.getByText('17.000.000 ₫')).toBeVisible();
      await expect(page.getByText('Ăn trưa: 730.000 ₫').first()).toBeVisible();
      await expect(
        page.getByRole('button', { name: /Thêm|Sửa|Xoá|Lưu|Tải lên|Yêu cầu/ }),
      ).toHaveCount(0);
    });

    test('when An opens the signed copy, then its file downloads', async ({ page }) => {
      const download = page.waitForEvent('download');
      await page.goto(`/profile/contracts/${contractId}`);
      await page.getByRole('button', { name: 'Tải xuống: hd.pdf' }).click();

      expect((await download).url()).toBe(`${S3}/${contractId}`);
    });
  });

  test.describe('given HR uploads a document on An’s profile', () => {
    test('when they open the document types, then none is for contracts', async ({ page }) => {
      await start(page, USERS.hr);
      const an = addAn();
      await page.goto(`/employees/${an.id}`);
      await page.getByRole('button', { name: 'Tải lên tài liệu' }).click();
      await page.getByRole('dialog').getByRole('combobox', { name: 'Loại tài liệu' }).click();

      await expect(page.getByRole('option')).toHaveText([
        'Bản sao CCCD',
        'Bằng cấp, chứng chỉ',
        'Khác',
      ]);
    });
  });
});

test.describe('AC-14.13 who may change whose contracts', () => {
  test.describe('given Mai is an HR user with a contract', () => {
    test('when another HR user opens it, then they can only view it', async ({ page }) => {
      await start(page, USERS.hr);
      const mai = addAn({ fullName: 'Mai' });
      api.addAccount(mai.workEmail, 'HR', mai.id);
      api.addContract(mai);
      await page.goto(`/employees/${mai.id}`);
      await getSection(page).getByRole('link', { name: '001/2027/HĐLĐ' }).click();

      await expect(page.getByText('12.000.000 ₫')).toBeVisible();
      await expect(
        page.getByRole('button', { name: /Thêm|Sửa|Xoá|Lưu|Tải lên|Yêu cầu/ }),
      ).toHaveCount(0);
    });

    test('when another HR user adds a contract, then Mai is not offered', async ({ page }) => {
      await start(page, USERS.hr);
      const mai = addAn({ fullName: 'Mai' });
      api.addAccount(mai.workEmail, 'HR', mai.id);
      api.addEmployee({ code: 'NV002', fullName: 'Bình', workEmail: 'b@x.vn' });
      await page.goto('/contracts/new');

      await expect(page.getByRole('main').getByRole('link', { name: /NV\d+/ })).toHaveText([
        /Bình/,
      ]);
    });
  });

  test.describe('given HR user Lan has a contract of her own', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr);
      api.addContract(addOwn(USERS.hr, 'HR'));
    });

    test('when she adds one for herself with a signed copy, then it waits for a Manager', async ({
      page,
    }) => {
      const form = await openNewContract(page, 'Trần Lan', 'Không xác định thời hạn', '2027-06-01');
      await form.locator('input[type=file]').setInputFiles(PDF);
      await form.getByRole('button', { name: 'Gửi yêu cầu' }).click();

      await expect(page.getByText('Đã gửi yêu cầu, đang chờ duyệt.')).toBeVisible();
      await expect(page).toHaveURL('/profile');
      await expect(page.getByText('Thêm hợp đồng: 002/2027/HĐLĐ')).toBeVisible();
      expect(api.contracts).toHaveLength(1);
      expect(api.changeRequests[0].contractChange?.signedCopy?.fileName).toBe('ban-ky.pdf');
    });

    test('when she changes her salary, then a request is sent and nothing else can be asked', async ({
      page,
    }) => {
      await page.goto(`/contracts/${api.contracts[0].id}`);
      await page.getByLabel('Lương').fill('15000000');
      await page.getByRole('button', { name: 'Gửi yêu cầu' }).click();

      await expect(page.getByText('Bạn có một yêu cầu thay đổi đang chờ duyệt.')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Gửi yêu cầu' })).toBeDisabled();
      expect(api.contracts[0].salary).toBe('12000000');
      expect(api.changeRequests[0].contractChange?.proposedContract?.salary).toBe('15000000');
    });

    test('when she asks to delete it, then the request is sent after a confirmation', async ({
      page,
    }) => {
      await page.goto('/profile');
      await getSection(page).getByRole('link', { name: '001/2027/HĐLĐ' }).click();
      await page.getByRole('button', { name: 'Xoá hợp đồng' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Gửi yêu cầu' }).click();

      await expect(page.getByText('Đã gửi yêu cầu, đang chờ duyệt.')).toBeVisible();
      expect(api.changeRequests[0].contractChange?.action).toBe('DELETE_CONTRACT');
    });
  });

  test.describe('given HR user Mai asked for a new salary with a signed copy', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.manager);
      api.viewerRole = 'MANAGER';
      const mai = addAn({ fullName: 'Mai' });
      api.addAccount(mai.workEmail, 'HR', mai.id);
      const contract = api.addContract(mai);
      api.addChangeRequest(mai, {}, [], {
        action: 'UPDATE_CONTRACT',
        contractId: contract.id,
        appendixId: null,
        contractNumber: contract.number,
        currentContract: contract,
        proposedContract: { ...contract, salary: '15000000' },
        currentAppendix: null,
        proposedAppendix: null,
        signedCopy: { fileName: 'ban-ky.pdf', sizeBytes: 2000 },
      });
      await page.goto('/approvals');
    });

    test('when the Manager opens the approvals, then only the salary is shown, old and new', async ({
      page,
      isMobile,
    }) => {
      const record = getRecord(page, isMobile, 'Mai').first();

      await expect(record).toContainText('Sửa hợp đồng: 001/2027/HĐLĐ');
      await expect(record).toContainText(/Lương:\s*12\.000\.000\s₫\s*→\s*15\.000\.000\s₫/);
      await expect(record).not.toContainText('Chức danh');
    });

    test('when the Manager opens the signed copy, then it downloads', async ({ page }) => {
      const download = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Tải xuống: ban-ky.pdf' }).click();

      expect((await download).url()).toBe(`${S3}/${api.changeRequests[0].id}`);
    });
  });
});

test.describe('AC-14.14 the audit log shows no amounts', () => {
  test.describe('given Lan changed An’s salary', () => {
    test('when Admin opens the audit log, then the entry names the salary without amounts', async ({
      page,
      isMobile,
    }) => {
      await start(page, USERS.admin);
      api.auditLog.push({
        id: 'entry-1',
        createdAt: '2027-02-15T02:00:00.000Z',
        actorAccountId: 'lan',
        actorEmail: 'lan@emmaworks.store',
        action: 'UPDATE',
        entityType: 'CONTRACT',
        entityId: 'contract-1',
        employeeId: null,
        changes: [{ field: 'salary', old: null, new: null }],
      });
      await page.goto('/audit-log');

      const record = getRecord(page, isMobile, 'lan@emmaworks.store').first();
      await expect(record).toContainText('Sửa hợp đồng');
      await expect(record).toContainText('Lương');
      await expect(record).not.toContainText('→');
    });
  });
});

test.describe('AC-14.15 HR finds the contracts of all employees in one list', () => {
  test.describe('given An has a signed contract and Bình an ended one', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr);
      api.addContract(addAn(), { signedCopy: SIGNED_COPY });
      const binh = api.addEmployee({ code: 'NV002', fullName: 'Bình', workEmail: 'b@x.vn' });
      api.addContract(binh, { number: '009/2025/HĐLĐ', status: 'ENDED' });
    });

    test('when HR opens the menu “Hợp đồng”, then both are listed without amounts', async ({
      page,
      isMobile,
    }) => {
      if (isMobile) {
        await page.getByRole('button', { name: 'Mở menu' }).click();
      }
      await page.getByRole('navigation').getByRole('link', { name: 'Hợp đồng' }).click();

      await expect(getRecord(page, isMobile, '001/2027/HĐLĐ')).toContainText('Đã ký');
      await expect(getRecord(page, isMobile, '009/2025/HĐLĐ')).toContainText('Chưa ký');
      await expect(page.getByText(/12[.,]?000[.,]?000/)).toHaveCount(0);
    });

    test('when HR searches or filters, then only what fits is listed', async ({
      page,
      isMobile,
    }) => {
      await page.goto('/contracts');
      await applyFilter(page, 'Trạng thái', ['Đã kết thúc']);

      await expect(getRecord(page, isMobile, '009/2025/HĐLĐ')).toBeVisible();
      await expect(getRecord(page, isMobile, '001/2027/HĐLĐ')).toHaveCount(0);
    });

    test('when HR opens one, then its page shows it', async ({ page }) => {
      await page.goto('/contracts');
      await page.getByRole('link', { name: '001/2027/HĐLĐ' }).click();

      await expect(page).toHaveURL(/\/contracts\/.+/);
      await expect(page.getByText('12.000.000 ₫')).toBeVisible();
    });

    test('when HR opens An’s profile, then his contract is listed without a button', async ({
      page,
    }) => {
      await page.goto(`/employees/${api.employees[0].id}`);

      await expect(getSection(page).getByRole('link', { name: '001/2027/HĐLĐ' })).toBeVisible();
      await expect(getSection(page).getByRole('button')).toHaveCount(0);
    });
  });
});

test.describe('AC-14.16 HR picks the employee of a new contract from a list', () => {
  test.describe('given An has no contract and Bình one that ends on 2027-02-28', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr);
      addAn({ startDate: '2027-02-10' });
      const binh = api.addEmployee({ code: 'NV002', fullName: 'Bình', workEmail: 'b@x.vn' });
      api.addContract(binh, { type: 'PROBATION', endDate: '2027-02-28' });
      await page.goto('/contracts/new');
    });

    test('when HR opens the page, then both are listed with their contract', async ({
      page,
      isMobile,
    }) => {
      await expect(getRecord(page, isMobile, 'Nguyễn Văn An')).toContainText('Chưa có hợp đồng');
      await expect(getRecord(page, isMobile, 'Bình')).toContainText('Thử việc');
      await expect(getRecord(page, isMobile, 'Bình')).toContainText('2027-02-28');
    });

    test('when HR searches, then only who matches is listed', async ({ page, isMobile }) => {
      await page.getByRole('searchbox').fill('bình');

      await expect(getRecord(page, isMobile, 'Nguyễn Văn An')).toHaveCount(0);
      await expect(getRecord(page, isMobile, 'Bình')).toBeVisible();
    });

    test('when HR picks Bình, then the form shows his contracts and the next day', async ({
      page,
    }) => {
      await pickEmployee(page, 'Bình');

      await expect(page.getByText('001/2027/HĐLĐ')).toBeVisible();
      await expect(page.getByLabel('Ngày bắt đầu')).toHaveValue('2027-03-01');
      await expect(page).toHaveURL(/\/contracts\/new\?employeeId=/);
    });

    test('when HR picks An, then the start is the day he joined', async ({ page }) => {
      await pickEmployee(page, 'Nguyễn Văn An');

      await expect(page.getByLabel('Ngày bắt đầu')).toHaveValue('2027-02-10');
    });

    test('when HR picked the wrong person, then they can go back to the list', async ({ page }) => {
      await pickEmployee(page, 'Bình');
      await page.getByRole('link', { name: 'Đổi nhân viên' }).click();
      await pickEmployee(page, 'Nguyễn Văn An');
      await expect(page.getByLabel('Ngày bắt đầu')).toHaveValue('2027-02-10');
      await page.goBack();

      await expect(page.getByRole('searchbox')).toBeVisible();
    });
  });

  test.describe('given a link to the form of someone HR may not change', () => {
    test('when HR opens it, then it says so and has no form', async ({ page }) => {
      await start(page, USERS.hr);
      const mai = addAn({ fullName: 'Mai' });
      api.addAccount(mai.workEmail, 'HR', mai.id);
      await page.goto(`/contracts/new?employeeId=${mai.id}`);

      await expect(page.getByText('Bạn không có quyền sửa hợp đồng của người này.')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Lưu' })).toHaveCount(0);
    });
  });
});
