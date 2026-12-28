import { expect, test, type Locator, type Page } from '@playwright/test';
import { FakeApi, S3 } from './support/fake-api';
import { FakeCognito, type FakeUser, USERS, logIn } from './support/fake-cognito';
import { getRecord } from './support/records';

const DETAILS = {
  name: 'Công ty TNHH Emmaworks',
  taxCode: '0101234567',
  address: '12 Lý Thường Kiệt, Hà Nội',
  legalRepresentative: 'Trần Văn Hùng',
  legalRepresentativeTitle: 'Giám đốc',
};

const LABELS = {
  name: 'Tên công ty',
  taxCode: 'Mã số thuế',
  address: 'Địa chỉ',
  legalRepresentative: 'Người đại diện theo pháp luật',
  legalRepresentativeTitle: 'Chức vụ người đại diện',
};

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

test.describe('AC-15.01 the company details', () => {
  test.describe('given no details are saved', () => {
    test('when Admin enters all five and saves, then they are saved', async ({ page }) => {
      await start(page, USERS.admin);
      await page.goto('/company-details');
      for (const [field, label] of Object.entries(LABELS)) {
        await page.getByLabel(label, { exact: true }).fill(DETAILS[field as keyof typeof DETAILS]);
      }
      await page.getByRole('button', { name: 'Lưu' }).click();

      await expect(page.getByText('Đã lưu thông tin công ty.')).toBeVisible();
      expect(api.companyDetails).toEqual(DETAILS);
    });

    test('when HR opens them, then each one is shown as not set', async ({ page }) => {
      await start(page, USERS.hr);
      await page.goto('/policies/company-details');

      await expect(page.getByText('Chưa nhập')).toHaveCount(5);
    });
  });

  test.describe('given the details are saved', () => {
    test('when Admin clears the tax code and saves, then the field asks for it', async ({
      page,
    }) => {
      await start(page, USERS.admin);
      api.companyDetails = { ...DETAILS };
      await page.goto('/company-details');
      await page.getByLabel('Mã số thuế').fill(' ');
      await page.getByRole('button', { name: 'Lưu' }).click();

      await expect(page.getByText('Vui lòng nhập thông tin này.')).toBeVisible();
      expect(api.calls).not.toContain('PATCH /administration/company-details');
    });

    test('when Admin enters a tax code of 9 digits, then the field says what is right', async ({
      page,
    }) => {
      await start(page, USERS.admin);
      api.companyDetails = { ...DETAILS };
      await page.goto('/company-details');
      await page.getByLabel('Mã số thuế').fill('010123456');
      await page.getByRole('button', { name: 'Lưu' }).click();

      await expect(
        page.getByText('Mã số thuế gồm 10 chữ số, hoặc 10 chữ số, dấu - và 3 chữ số.'),
      ).toBeVisible();
      expect(api.calls).not.toContain('PATCH /administration/company-details');
    });

    for (const user of [USERS.hr, USERS.manager]) {
      test(`when ${user.groups[0]} opens the company policies, then they are shown without a save button`, async ({
        page,
      }) => {
        await start(page, user);
        api.companyDetails = { ...DETAILS };
        await page.goto('/policies');

        await expect(page.getByRole('tab', { name: 'Thông tin công ty' })).toBeVisible();
        for (const value of Object.values(DETAILS)) {
          await expect(page.getByText(value, { exact: true })).toBeVisible();
        }
        await expect(page.getByRole('button', { name: 'Lưu' })).toHaveCount(0);
        await expect(page.getByRole('main').getByRole('textbox')).toHaveCount(0);
      });
    }
  });
});

test.describe('The Word templates', () => {
  const TAG_MAP = { version: 1, tags: {} };
  let probation: Locator;
  let dialog: Locator;

  async function pick(page: Page, label: RegExp, name: string, content: string): Promise<void> {
    const chooser = page.waitForEvent('filechooser');
    await dialog.getByRole('button', { name: label }).click();
    await (await chooser).setFiles({ name, mimeType: '', buffer: Buffer.from(content) });
  }

  async function upload(page: Page, name: string, tagMap = JSON.stringify(TAG_MAP)): Promise<void> {
    await probation.getByRole('button', { name: /^(Tải mẫu lên|Thay mẫu): Thử việc/ }).click();
    await pick(page, /^Tệp Word/, name, 'PK');
    await pick(page, /^Tệp \.map\.json/, 'thu-viec.map.json', tagMap);
    await dialog.getByRole('button', { name: 'Lưu' }).click();
  }

  test.beforeEach(async ({ page, isMobile }) => {
    await start(page, USERS.admin);
    probation = getRecord(page, isMobile, 'Thử việc');
    dialog = page.getByRole('dialog');
  });

  test.describe('AC-15.02 given no template exists', () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/contract-templates');
      await expect(page.getByText('Chưa có mẫu', { exact: true })).toHaveCount(4);
    });

    test('when Admin uploads the two files, then only that row has a file', async ({ page }) => {
      await upload(page, 'thu-viec.docx');

      await expect(probation).toContainText('thu-viec.docx');
      await expect(page.getByText('Chưa có mẫu', { exact: true })).toHaveCount(3);
      expect(api.sentTagMap).toEqual(TAG_MAP);
    });

    test('when Admin saves without choosing files, then each one is asked for', async () => {
      await probation.getByRole('button', { name: 'Tải mẫu lên: Thử việc' }).click();
      await dialog.getByRole('button', { name: 'Lưu' }).click();

      await expect(dialog.getByText('Vui lòng nhập thông tin này.')).toHaveCount(2);
    });

    test('when Admin looks at the row, then there is nothing to download or try', async () => {
      await expect(probation.getByRole('button', { name: 'Thao tác' })).toHaveCount(0);
    });
  });

  test.describe('AC-15.02 given thu-viec.docx is in use', () => {
    test.beforeEach(async ({ page }) => {
      api.addTemplate('PROBATION', 'thu-viec.docx');
      await page.goto('/contract-templates');
    });

    test('when Admin uploads another template, then it takes its place', async ({ page }) => {
      await upload(page, 'thu-viec-2.docx');

      await expect(probation).toContainText('thu-viec-2.docx');
      await expect(probation).not.toContainText('thu-viec.docx');
    });

    test('when Admin picks a PDF, then it is refused and nothing is sent', async ({ page }) => {
      await upload(page, 'thu-viec.pdf');

      await expect(dialog.getByRole('alert')).toHaveText('Chỉ nhận tệp Word (.docx).');
      expect(api.calls).not.toContain('POST /contracts/template-uploads');
    });

    test('when the tag map is not JSON, then it is refused and nothing is sent', async ({
      page,
    }) => {
      await upload(page, 'thu-viec-2.docx', 'PK');

      await expect(dialog.getByRole('alert')).toHaveText(
        'Không đọc được tệp này. Hãy chọn tệp .map.json đi cùng tệp Word.',
      );
      expect(api.calls).not.toContain('POST /contracts/template-uploads');
    });

    test('when Admin downloads it, then one zip downloads', async ({ page }) => {
      const download = page.waitForEvent('download');
      await probation.getByRole('button', { name: 'Thao tác' }).click();
      await page.getByRole('menuitem', { name: 'Tải về' }).click();

      expect((await download).url()).toBe(`${S3}/exports/PROBATION-make-zip`);
    });

    test('AC-15.11 when Admin tries it, then the trial file downloads', async ({ page }) => {
      const download = page.waitForEvent('download');
      await probation.getByRole('button', { name: 'Thao tác' }).click();
      await page.getByRole('menuitem', { name: 'Xem thử' }).click();

      expect((await download).url()).toBe(`${S3}/exports/PROBATION-try`);
    });
  });

  test.describe('AC-15.03 given thu-viec.docx is in use and the API refuses the new template', () => {
    test.beforeEach(async ({ page }) => {
      api.addTemplate('PROBATION', 'thu-viec.docx');
      await page.goto('/contract-templates');
    });

    test('when the two files do not match, then the dialog says so and the old one stays', async ({
      page,
    }) => {
      api.templateRefusal = { code: 'CONTRACTS_TEMPLATE_MISMATCH', fields: [] };
      await upload(page, 'thu-viec-2.docx');

      await expect(dialog.getByRole('alert')).toHaveText(
        'Hai tệp không khớp nhau. Hãy chọn tệp .map.json được tạo cùng lúc với tệp Word này.',
      );
      await dialog.getByRole('button', { name: 'Huỷ' }).click();
      await expect(probation).toContainText('thu-viec.docx');
    });

    test('when it has employee.hometown, then that name is shown, and the right files are saved', async ({
      page,
    }) => {
      api.templateRefusal = {
        code: 'CONTRACTS_TEMPLATE_FIELD_UNKNOWN',
        fields: ['employee.hometown'],
      };
      await upload(page, 'thu-viec-2.docx');

      await expect(dialog.getByRole('alert')).toHaveText(
        'Mẫu có trường hệ thống không có dữ liệu: employee.hometown',
      );

      api.templateRefusal = null;
      await dialog.getByRole('button', { name: 'Lưu' }).click();

      await expect(probation).toContainText('thu-viec-2.docx');
    });
  });
});

test.describe('AC-15.04 to AC-15.06, AC-15.10 the Word file of a contract', () => {
  test.describe('given An has a definite-term contract with an appendix, both unsigned', () => {
    let contractId: string;
    let appendixId: string;
    let files: Locator;

    test.beforeEach(async ({ page }) => {
      await start(page, USERS.hr);
      const contract = api.addContract(addAn());
      appendixId = api.addAppendix(contract, { salary: '17000000' }).id;
      contractId = contract.id;
      files = page.getByRole('button', { name: /^Tải (hợp đồng|phụ lục) \(\.docx\)/ });
      await page.goto(`/contracts/${contractId}`);
    });

    test('when HR clicks it on the contract, then the filled file downloads', async ({ page }) => {
      api.addTemplate('DEFINITE_TERM', 'hd.docx');
      const download = page.waitForEvent('download');
      await files.first().click();

      expect((await download).url()).toBe(`${S3}/exports/${contractId}`);
    });

    test('when HR double-clicks it, then only one file is made', async ({ page }) => {
      api.addTemplate('DEFINITE_TERM', 'hd.docx');
      const download = page.waitForEvent('download');
      await files.first().dblclick();
      await download;

      expect(api.calls.filter((call) => call.endsWith('/make-file'))).toHaveLength(1);
    });

    test('when HR clicks it on the appendix, then its own file downloads', async ({ page }) => {
      api.addTemplate('APPENDIX', 'pl.docx');
      const download = page.waitForEvent('download');
      await page
        .getByRole('region', { name: 'Phụ lục từ 2027-02-01' })
        .getByRole('button', { name: /^Tải (hợp đồng|phụ lục) \(\.docx\)/ })
        .click();

      expect((await download).url()).toBe(`${S3}/exports/${appendixId}`);
    });

    test('when there is no template, then HR reads which one is missing', async ({ page }) => {
      await files.first().click();

      await expect(
        page.getByText('Chưa có mẫu cho loại hợp đồng này. Hãy nhờ Quản trị tải mẫu lên.'),
      ).toBeVisible();

      await files.last().click();

      await expect(
        page.getByText('Chưa có mẫu phụ lục. Hãy nhờ Quản trị tải mẫu lên.'),
      ).toBeVisible();
    });

    test('when both are signed, then only the signed copies download', async ({ page }) => {
      await expect(files).toHaveCount(2);
      const signedCopy = {
        fileName: 'hd.pdf',
        sizeBytes: 1,
        uploadedAt: '2027-02-01T02:00:00.000Z',
      };
      const [contract] = api.contracts;
      Object.assign(contract, { signedCopy });
      Object.assign(contract.appendices[0], { signedCopy });
      await page.reload();

      await expect(page.getByRole('button', { name: 'Tải xuống: hd.pdf' })).toHaveCount(2);
      await expect(files).toHaveCount(0);
    });
  });

  test.describe('given the contract is one HR may only view', () => {
    test('when HR opens it, then the file can still be downloaded', async ({ page }) => {
      await start(page, USERS.hr);
      const contract = api.addContract(addAn(), { canEdit: false });
      await page.goto(`/contracts/${contract.id}`);

      await expect(
        page.getByRole('button', { name: /^Tải (hợp đồng|phụ lục) \(\.docx\)/ }),
      ).toBeVisible();
      await expect(page.getByRole('button', { name: 'Lưu' })).toHaveCount(0);
    });
  });

  test.describe('given An opens his own contract', () => {
    test('when it is not signed, then there is no Word file', async ({ page }) => {
      await start(page, USERS.employee);
      const own = addAn();
      api.ownEmployeeId = own.id;
      api.viewerRole = 'EMPLOYEE';
      const contract = api.addContract(own);
      await page.goto(`/profile/contracts/${contract.id}`);

      await expect(page.getByText('Chưa có bản đã ký.')).toBeVisible();
      await expect(
        page.getByRole('button', { name: /^Tải (hợp đồng|phụ lục) \(\.docx\)/ }),
      ).toHaveCount(0);
    });
  });
});

test.describe('AC-15.08 the audit log of the company details and the templates', () => {
  test.describe('given Admin changed the address and replaced the probation template', () => {
    test('when Admin opens the log, then both changes can be read', async ({ page, isMobile }) => {
      await start(page, USERS.admin);
      const entry = {
        createdAt: '2027-02-15T02:00:00.000Z',
        actorAccountId: 'admin',
        actorEmail: USERS.admin.email,
        action: 'UPDATE',
        employeeId: null,
      } as const;
      api.auditLog.push(
        {
          ...entry,
          id: 'entry-1',
          entityId: 'details',
          entityType: 'COMPANY_DETAILS',
          changes: [{ field: 'companyAddress', old: '1 Hàng Bài', new: DETAILS.address }],
        },
        {
          ...entry,
          id: 'entry-2',
          entityId: 'template',
          entityType: 'CONTRACT_TEMPLATE',
          changes: [
            { field: 'templateKind', old: 'PROBATION', new: 'PROBATION' },
            { field: 'templateFile', old: 'thu-viec.docx', new: 'thu-viec-2.docx' },
          ],
        },
        {
          ...entry,
          id: 'entry-3',
          entityId: 'contract',
          entityType: 'CONTRACT',
          changes: [{ field: 'contractType', old: null, new: 'DEFINITE_TERM' }],
        },
      );
      await page.goto('/audit-log');

      await expect(getRecord(page, isMobile, 'thông tin công ty')).toContainText(
        `Địa chỉ công ty: 1 Hàng Bài → ${DETAILS.address}`,
      );
      const template = getRecord(page, isMobile, 'mẫu hợp đồng');
      await expect(template).toContainText(USERS.admin.email);
      await expect(template).toContainText('Loại mẫu: Thử việc');
      await expect(template).toContainText('Tệp mẫu: thu-viec.docx → thu-viec-2.docx');
      await expect(getRecord(page, isMobile, 'Sửa hợp đồng')).toContainText(
        'Loại hợp đồng: Không có → Xác định thời hạn',
      );
    });
  });
});
