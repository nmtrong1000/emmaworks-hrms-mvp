import { expect, test, type Page } from '@playwright/test';
import { FakeApi, S3 } from './support/fake-api';
import { FakeCognito, USERS, logIn } from './support/fake-cognito';
import { applyFilter, getRecord } from './support/records';

let api: FakeApi;

const NOW = new Date('2027-01-19T09:00:00+07:00');
const NAMES = { HR: 'Lê Thị Lan', MANAGER: 'Phạm Văn Hùng' } as const;

async function start(page: Page, role: 'HR' | 'MANAGER' | 'ADMIN'): Promise<void> {
  const user = { HR: USERS.hr, MANAGER: USERS.manager, ADMIN: USERS.admin }[role];
  await page.clock.install({ time: NOW });
  api = new FakeApi();
  api.viewerRole = role;
  if (role !== 'ADMIN') {
    const own = addPerson('NV900', NAMES[role], user.email, role);
    api.ownEmployeeId = own.id;
  }
  await api.install(page);
  await new FakeCognito([user]).install(page);
  await page.goto('/login');
  await logIn(page, user);
  await expect(page).toHaveURL('/');
}

function addPerson(
  code: string,
  fullName: string,
  workEmail: string,
  role: 'EMPLOYEE' | 'HR' | 'MANAGER',
) {
  const employee = api.addEmployee({ code, fullName, workEmail });
  api.addAccount(workEmail, role, employee.id);
  return employee;
}

const addAn = () => addPerson('NV001', 'Nguyễn Văn An', 'an@emmaworks.store', 'EMPLOYEE');
const addMai = () => addPerson('NV002', 'Trần Thị Mai', 'mai@emmaworks.store', 'HR');
const addHoa = () => addPerson('NV003', 'Đỗ Thị Hoa', 'hoa@emmaworks.store', 'MANAGER');

const LEAVE = {
  startDate: '2027-01-18',
  startHalf: 'MORNING',
  endDate: '2027-01-20',
  endHalf: 'AFTERNOON',
  reason: 'Việc gia đình',
} as const;

function getOwn() {
  return api.employees[0];
}

test.describe('AC-18.01 Admin gives the Manager role', () => {
  test.describe('given An has no account', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, 'ADMIN');
      api.addEmployee({
        code: 'NV001',
        fullName: 'Nguyễn Văn An',
        workEmail: 'an@emmaworks.store',
      });
      await page.goto('/accounts/not-invited');
    });

    test('when Admin invites him as Manager, then his account is a Manager', async ({
      page,
      isMobile,
    }) => {
      await getRecord(page, isMobile, 'Nguyễn Văn An')
        .getByRole('button', { name: 'Mời', exact: true })
        .click();
      await page.getByRole('dialog').getByRole('combobox', { name: 'Vai trò' }).click();
      await page.getByRole('option', { name: 'Quản lý' }).click();
      await page.getByRole('button', { name: 'Gửi lời mời' }).click();

      await expect(page.getByText('Đã gửi lời mời.')).toBeVisible();
      expect(api.accounts[0].role).toBe('MANAGER');
    });
  });

  test.describe('given An is an Employee, Mai an HR user and Hoa a Manager', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, 'ADMIN');
      addAn();
      addMai();
      addHoa();
      await page.goto('/accounts');
    });

    for (const { name, choices } of [
      { name: 'Nguyễn Văn An', choices: ['Đổi thành Nhân sự', 'Đổi thành Quản lý'] },
      { name: 'Trần Thị Mai', choices: ['Đổi thành Nhân viên', 'Đổi thành Quản lý'] },
      { name: 'Đỗ Thị Hoa', choices: ['Đổi thành Nhân viên', 'Đổi thành Nhân sự'] },
    ]) {
      test(`when Admin opens the actions of ${name}, then the two other roles are offered`, async ({
        page,
        isMobile,
      }) => {
        await getRecord(page, isMobile, name).getByRole('button', { name: 'Thao tác' }).click();

        await expect(page.getByRole('menuitem', { name: /^.*Đổi thành/ })).toHaveText(
          choices.map((choice) => new RegExp(`${choice}$`)),
        );
      });
    }

    test('when Admin makes An a Manager, then the list shows him as Quản lý', async ({
      page,
      isMobile,
    }) => {
      const record = getRecord(page, isMobile, 'Nguyễn Văn An');
      await record.getByRole('button', { name: 'Thao tác' }).click();
      await page.getByRole('menuitem', { name: 'Đổi thành Quản lý' }).click();

      await expect(record).toContainText('Quản lý');
    });

    test('when Admin filters by Quản lý, then only Hoa is listed', async ({ page, isMobile }) => {
      await applyFilter(page, 'Vai trò', ['Quản lý']);

      await expect(page).toHaveURL('/accounts?role=MANAGER');
      await expect(getRecord(page, isMobile, 'Đỗ Thị Hoa')).toBeVisible();
      await expect(getRecord(page, isMobile, 'Nguyễn Văn An')).toHaveCount(0);
    });
  });
});

test.describe('AC-18.03 the company keeps one active Manager', () => {
  test.describe('given Hoa is the only Manager', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, 'ADMIN');
      addHoa();
      await page.goto('/accounts');
    });

    test('when Admin changes her to HR, then the page says to appoint another Manager first', async ({
      page,
      isMobile,
    }) => {
      await getRecord(page, isMobile, 'Đỗ Thị Hoa')
        .getByRole('button', { name: 'Thao tác' })
        .click();
      await page.getByRole('menuitem', { name: 'Đổi thành Nhân sự' }).click();

      await expect(page.locator('mat-snack-bar-container')).toContainText(
        'Đây là Quản lý duy nhất. Hãy giao vai trò Quản lý cho người khác trước.',
      );
    });
  });
});

test.describe('AC-18.02 a Manager uses the screens of HR', () => {
  test.describe('given Manager Hùng is logged in', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, 'MANAGER');
    });

    for (const { path, heading } of [
      { path: '/employees', heading: 'Nhân viên' },
      { path: '/approvals', heading: 'Duyệt yêu cầu' },
      { path: '/approvals/leave', heading: 'Duyệt yêu cầu' },
      { path: '/timesheets', heading: 'Bảng công' },
      { path: '/team-attendance', heading: 'Chấm công nhân viên' },
      { path: '/profile', heading: 'Hồ sơ của tôi' },
      { path: '/leave', heading: 'Nghỉ phép' },
    ]) {
      test(`when he opens ${path}, then it opens`, async ({ page }) => {
        await page.goto(path);

        await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
      });
    }

    for (const path of ['/accounts', '/audit-log']) {
      test(`when he opens ${path}, then the home page opens`, async ({ page }) => {
        await page.goto(path);

        await expect(page).toHaveURL('/');
      });
    }
  });
});

test.describe('AC-18.07 HR sees the requests a Manager decides on, without buttons', () => {
  test.describe('given Employee An and HR user Mai asked for leave and HR user Lan is logged in', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, 'HR');
      api.addLeaveRequest(addAn(), LEAVE);
      api.addLeaveRequest(addMai(), LEAVE);
      await page.goto('/approvals/leave');
    });

    test('when Lan opens the leave requests, then Mai’s waits for a Manager', async ({
      page,
      isMobile,
    }) => {
      const mai = getRecord(page, isMobile, 'Trần Thị Mai');

      await expect(mai.getByText('Chờ Quản lý duyệt')).toBeVisible();
      await expect(mai.getByRole('button', { name: 'Duyệt' })).toHaveCount(0);
      await expect(
        getRecord(page, isMobile, 'Nguyễn Văn An').getByRole('button', { name: 'Duyệt' }),
      ).toBeVisible();
    });
  });
});

test.describe('AC-18.05 a Manager approves their own request', () => {
  test.describe('given Manager Hùng asked for leave', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, 'MANAGER');
      api.addLeaveRequest(getOwn(), LEAVE);
      await page.goto('/approvals/leave');
    });

    test('when he approves it, then it shows as self-approved', async ({ page, isMobile }) => {
      await getRecord(page, isMobile, NAMES.MANAGER).getByRole('button', { name: 'Duyệt' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Duyệt' }).click();
      await expect(page.getByText('Đã duyệt yêu cầu nghỉ phép.')).toBeVisible();
      await page.goto('/approvals/leave?status=APPROVED');

      await expect(getRecord(page, isMobile, NAMES.MANAGER).getByText('Tự duyệt')).toBeVisible();
    });
  });
});

test.describe('AC-18.08 the profile page is read-only for whom the user may not edit', () => {
  test.describe('given HR user Lan is logged in', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, 'HR');
    });

    for (const { who, add, notice } of [
      {
        who: 'HR user Mai',
        add: addMai,
        notice: 'Đây là hồ sơ của nhân sự. Chỉ Quản lý sửa được.',
      },
      {
        who: 'Manager Hoa',
        add: addHoa,
        notice: 'Đây là hồ sơ của Quản lý. Chỉ người này gửi yêu cầu thay đổi được.',
      },
    ]) {
      test(`when Lan opens ${who}, then nothing can be changed and the page says why`, async ({
        page,
      }) => {
        const employee = add();
        api.addDocument(employee.id, 'hop-dong.pdf');

        await page.goto(`/employees/${employee.id}`);

        await expect(page.getByText(notice)).toBeVisible();
        await expect(page.getByText('hop-dong.pdf')).toBeVisible();
        await expect(page.getByLabel('Họ và tên')).toBeDisabled();
        await expect(
          page.getByRole('button', { name: /^(Lưu|Đổi ca|.*Tải lên tài liệu|Xoá|Cho nghỉ việc)$/ }),
        ).toHaveCount(0);
      });
    }

    test('when Lan opens Employee An, then she can edit and set him to resigned', async ({
      page,
    }) => {
      await page.goto(`/employees/${addAn().id}`);

      await expect(page.getByLabel('Họ và tên')).toBeEnabled();
      await expect(page.getByRole('button', { name: 'Cho nghỉ việc' })).toBeVisible();
    });
  });

  test.describe('given Manager Hùng is logged in', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, 'MANAGER');
    });

    test('when he opens HR user Mai, then he can edit her profile', async ({ page }) => {
      await page.goto(`/employees/${addMai().id}`);

      await expect(page.getByLabel('Họ và tên')).toBeEnabled();
      await expect(page.getByRole('button', { name: 'Đổi ca' })).toBeVisible();
    });
  });
});

test.describe('AC-18.09 a Manager sets another Manager to resigned', () => {
  test.describe('given Manager Hùng opened Manager Hoa', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, 'MANAGER');
      await page.goto(`/employees/${addHoa().id}`);
    });

    test('when he sets her to resigned, then it is saved although he cannot edit her', async ({
      page,
    }) => {
      await expect(page.getByRole('button', { name: 'Lưu' })).toHaveCount(0);
      await page.getByRole('button', { name: 'Cho nghỉ việc' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Ngày làm việc cuối').fill('2027-03-31');
      await dialog.getByRole('button', { name: 'Xác nhận nghỉ việc' }).click();

      await expect(page.getByText('Đã cập nhật nghỉ việc và khoá tài khoản.')).toBeVisible();
      expect(api.employees[1].lastWorkingDay).toBe('2027-03-31');
    });
  });
});

test.describe('AC-18.10 HR asks to change every field and the shift of their own profile', () => {
  test.describe('given HR user Lan opened the request on her profile', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, 'HR');
      api.addDepartment('Hành chính');
      api.addShift('Ca 09:00', '09:00', '18:00');
      await page.goto('/profile');
      await page.getByRole('button', { name: 'Yêu cầu thay đổi' }).first().click();
    });

    test('when she asks for another department and shift, then the profile shows both as pending', async ({
      page,
    }) => {
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('combobox', { name: 'Phòng ban' }).click();
      await page.getByRole('option', { name: 'Hành chính' }).click();
      await dialog.getByRole('combobox', { name: 'Ca làm việc' }).click();
      await page.getByRole('option', { name: /Ca 09:00/ }).click();
      await dialog.getByLabel('Áp dụng từ ngày').fill('2027-03-01');
      await dialog.getByRole('button', { name: 'Gửi yêu cầu' }).click();

      await expect(page.getByText('Đã gửi yêu cầu, đang chờ duyệt.')).toBeVisible();
      expect(api.changeRequests[0].changes).toEqual([
        { field: 'departmentId', currentValue: 'Kỹ thuật', proposedValue: 'Hành chính' },
        { field: 'shiftId', currentValue: null, proposedValue: 'Ca 09:00' },
        { field: 'shiftEffectiveFrom', currentValue: null, proposedValue: '2027-03-01' },
      ]);
      await expect(page.getByRole('insertion').filter({ hasText: 'Hành chính' })).toBeVisible();
      await expect(page.getByRole('insertion').filter({ hasText: 'Ca 09:00' })).toBeVisible();
    });

    test('when she picks a shift without a start date, then the form asks for the date', async ({
      page,
    }) => {
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('combobox', { name: 'Ca làm việc' }).click();
      await page.getByRole('option', { name: /Ca 09:00/ }).click();
      await dialog.getByLabel('Áp dụng từ ngày').fill('');
      await dialog.getByRole('button', { name: 'Gửi yêu cầu' }).click();

      await expect(dialog.getByText('Vui lòng nhập thông tin này.')).toBeVisible();
      expect(api.changeRequests).toEqual([]);
    });

    test('when she empties her name, then the form asks for it', async ({ page }) => {
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Họ và tên').fill('');
      await dialog.getByRole('button', { name: 'Gửi yêu cầu' }).click();

      await expect(dialog.getByText('Vui lòng nhập thông tin này.')).toBeVisible();
    });
  });
});

test.describe('AC-18.11 documents of HR and Managers change through a request', () => {
  test.describe('given HR user Lan has an old ID copy on her profile', () => {
    test.beforeEach(async ({ page }) => {
      await start(page, 'HR');
      api.addDocument(getOwn().id, 'cccd-cu.pdf');
      await page.goto('/profile');
    });

    test('when she uploads a new copy, then it waits for approval', async ({ page }) => {
      await page.getByRole('button', { name: 'Tải lên tài liệu' }).click();
      const upload = page.getByRole('dialog');
      await upload.getByRole('combobox', { name: 'Loại tài liệu' }).click();
      await page.getByRole('option', { name: 'Bản sao CCCD' }).click();
      await upload.locator('input[type=file]').setInputFiles({
        name: 'cccd-moi.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('%PDF-1.4 id'),
      });
      await upload.getByRole('button', { name: 'Gửi yêu cầu' }).click();

      await expect(page.getByText('Đã gửi yêu cầu, đang chờ duyệt.')).toBeVisible();
      const pending = page.getByRole('region', { name: 'Tài liệu chờ duyệt' });
      await expect(pending.getByRole('listitem')).toHaveText([/cccd-moi\.pdf/]);
      expect(api.documents.map(({ fileName }) => fileName)).toEqual(['cccd-cu.pdf']);
      await expect(page.getByRole('button', { name: 'Tải lên tài liệu' })).toHaveCount(0);
    });

    test('when she deletes the old copy, then it stays until the approval', async ({ page }) => {
      await page.getByRole('checkbox', { name: 'Chọn cccd-cu.pdf' }).check();
      await page.getByRole('button', { name: 'Xoá (1)' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Gửi yêu cầu' }).click();

      await expect(page.getByText('Đã gửi yêu cầu, đang chờ duyệt.')).toBeVisible();
      expect(api.changeRequests[0].documents).toMatchObject([
        { action: 'DELETE', fileName: 'cccd-cu.pdf' },
      ]);
      expect(api.documents.map(({ fileName }) => fileName)).toEqual(['cccd-cu.pdf']);
    });

    test('when she replaces the old copy, then one request adds and deletes', async ({ page }) => {
      await page.getByRole('checkbox', { name: 'Chọn cccd-cu.pdf' }).check();
      await page.getByRole('button', { name: 'Tải lên tài liệu' }).click();
      const upload = page.getByRole('dialog');
      await expect(upload.getByText('Xoá 1 tài liệu đã chọn.')).toBeVisible();
      await upload.getByRole('combobox', { name: 'Loại tài liệu' }).click();
      await page.getByRole('option', { name: 'Bản sao CCCD' }).click();
      await upload.locator('input[type=file]').setInputFiles({
        name: 'cccd-moi.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('%PDF-1.4 id'),
      });
      await upload.getByRole('button', { name: 'Gửi yêu cầu' }).click();

      await expect(page.getByText('Đã gửi yêu cầu, đang chờ duyệt.')).toBeVisible();
      expect(api.changeRequests).toHaveLength(1);
      expect(api.changeRequests[0].documents).toMatchObject([
        { action: 'ADD', fileName: 'cccd-moi.pdf' },
        { action: 'DELETE', fileName: 'cccd-cu.pdf' },
      ]);
    });
  });

  test.describe('given HR user Mai asked to add an ID copy and Manager Hùng is logged in', () => {
    let requestId: string;

    test.beforeEach(async ({ page }) => {
      await start(page, 'MANAGER');
      requestId = api.addChangeRequest(addMai(), {}, [
        {
          id: 'document-1',
          action: 'ADD',
          type: 'ID_CARD_COPY',
          fileName: 'cccd-moi.pdf',
          sizeBytes: 250_000,
        },
      ]).id;
      await page.goto('/approvals');
    });

    test('when he opens the file from the approvals, then it downloads', async ({
      page,
      isMobile,
    }) => {
      const download = page.waitForEvent('download');
      await getRecord(page, isMobile, 'Trần Thị Mai')
        .getByRole('button', { name: 'Tải xuống: cccd-moi.pdf' })
        .click();

      expect((await download).url()).toBe(`${S3}/${requestId}`);
    });
  });
});

test.describe('AC-18.12 a Manager enters every opening balance, HR only those of Employees', () => {
  for (const role of ['HR', 'MANAGER'] as const) {
    test.describe(`given ${NAMES[role]} opens their own profile and may still enter the balance`, () => {
      test.beforeEach(async ({ page }) => {
        await start(page, role);
        api.leaveBalance = { ...api.leaveBalance, openingBalanceEditable: true };
        await page.goto(`/employees/${getOwn().id}`);
        await expect(page.getByRole('heading', { name: 'Phép năm 2027' })).toBeVisible();
      });

      if (role === 'HR') {
        test('when Lan looks at her leave, then she cannot enter it', async ({ page }) => {
          await expect(page.getByRole('button', { name: 'Nhập số dư đầu kỳ' })).toHaveCount(0);
        });
      } else {
        test('when Hùng enters 7.5 days, then it is saved', async ({ page }) => {
          await page.getByRole('button', { name: 'Nhập số dư đầu kỳ' }).click();
          await page.getByLabel('Số dư đầu kỳ').fill('7,5');
          await page.getByRole('button', { name: 'Lưu', exact: true }).last().click();

          await expect(page.getByText('Đã lưu số dư')).toBeVisible();
        });
      }
    });
  }
});
