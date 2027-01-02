// Writes prisma/seed.sql: mock data for an empty, migrated database, with dates counted from today.
// Run by db-reset.mjs. The file is not in git. Needs COLUMN_KEY and SEED_ACCOUNTS (.env.example).
import { createCipheriv, createHash, createHmac, hkdfSync, randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const OUTPUT = fileURLToPath(new URL('../prisma/seed.sql', import.meta.url));

// --- Mock data ---------------------------------------------------------------------------------

const DEPARTMENTS = [
  'Nhân sự',
  'Kỹ thuật',
  'Kinh doanh',
  'Kế toán',
  'Marketing',
  'Chăm sóc khách hàng',
  'Ban giám đốc',
  'Hành chính',
  'Pháp chế',
  'Mua hàng',
  'Kho vận',
  'Sản xuất',
  'Kiểm soát chất lượng',
  'Nghiên cứu và phát triển',
  'Thiết kế',
  'Công nghệ thông tin',
  'An toàn lao động',
  'Đào tạo',
  'Đối ngoại',
  'Xuất nhập khẩu',
  'Bảo trì',
  'Dự án',
  'Truyền thông',
  'Kiểm toán nội bộ',
];

const POSITIONS = [
  'Nhân viên',
  'Trưởng phòng',
  'Trưởng nhóm',
  'Lập trình viên',
  'Kiểm thử viên',
  'Kế toán viên',
  'Chuyên viên kinh doanh',
  'Chuyên viên marketing',
  'Thực tập sinh',
  'Giám đốc',
  'Phó giám đốc',
  'Phó phòng',
  'Trợ lý giám đốc',
  'Chuyên viên nhân sự',
  'Chuyên viên pháp chế',
  'Nhân viên kho',
  'Nhân viên mua hàng',
  'Kỹ sư hệ thống',
  'Nhà thiết kế',
  'Quản lý dự án',
  'Phân tích nghiệp vụ',
  'Kỹ thuật viên',
  'Lễ tân',
  'Lái xe',
];

/** Name: first and last minute of the day. */
const SHIFTS = {
  'Hành chính': [480, 1020],
  'Ca sớm': [420, 960],
  'Ca muộn': [540, 1080],
  'Ca chiều': [780, 1320],
  'Bán thời gian sáng': [480, 720],
  'Ca kho sáng': [360, 840],
  'Ca kho chiều': [840, 1320],
  'Ca bảo trì sớm': [330, 810],
  'Ca bảo trì muộn': [720, 1200],
  'Ca lễ tân sáng': [450, 930],
  'Ca lễ tân chiều': [750, 1230],
  'Ca tổng đài sáng': [420, 900],
  'Ca tổng đài chiều': [780, 1260],
  'Ca sản xuất 1': [360, 870],
  'Ca sản xuất 2': [870, 1380],
  'Ca linh hoạt 09:30': [570, 1110],
  'Ca linh hoạt 10:00': [600, 1140],
  'Ca mùa hè': [450, 990],
  'Ca mùa đông': [510, 1050],
  'Ca dự án': [525, 1065],
  'Ca lái xe': [390, 930],
  'Bán thời gian chiều': [780, 1020],
};

/** Public holidays of Vietnam, with the days swapped and made up for. */
const CALENDAR = [
  ['Tết Dương lịch', 'DAY_OFF', '2025-01-01', '2025-01-01'],
  ['Tết Nguyên đán', 'DAY_OFF', '2025-01-27', '2025-01-31'],
  ['Giỗ Tổ Hùng Vương', 'DAY_OFF', '2025-04-07', '2025-04-07'],
  ['Làm bù ngày 2025-05-02', 'WORKING_DAY', '2025-04-26', '2025-04-26'],
  ['Ngày Giải phóng miền Nam', 'DAY_OFF', '2025-04-30', '2025-04-30'],
  ['Quốc tế Lao động', 'DAY_OFF', '2025-05-01', '2025-05-01'],
  ['Nghỉ hoán đổi dịp Quốc tế Lao động', 'DAY_OFF', '2025-05-02', '2025-05-02'],
  ['Quốc khánh', 'DAY_OFF', '2025-09-01', '2025-09-02'],
  ['Tết Dương lịch', 'DAY_OFF', '2026-01-01', '2026-01-01'],
  ['Nghỉ hoán đổi dịp Tết Dương lịch', 'DAY_OFF', '2026-01-02', '2026-01-02'],
  ['Làm bù ngày 2026-01-02', 'WORKING_DAY', '2026-01-10', '2026-01-10'],
  ['Tết Nguyên đán', 'DAY_OFF', '2026-02-16', '2026-02-20'],
  ['Giỗ Tổ Hùng Vương', 'DAY_OFF', '2026-04-26', '2026-04-27'],
  ['Ngày Giải phóng miền Nam', 'DAY_OFF', '2026-04-30', '2026-04-30'],
  ['Quốc tế Lao động', 'DAY_OFF', '2026-05-01', '2026-05-01'],
  ['Làm bù ngày 2026-08-31', 'WORKING_DAY', '2026-08-22', '2026-08-22'],
  ['Nghỉ hoán đổi dịp Quốc khánh', 'DAY_OFF', '2026-08-31', '2026-08-31'],
  ['Quốc khánh', 'DAY_OFF', '2026-09-01', '2026-09-02'],
  ['Ngày Văn hoá Việt Nam', 'DAY_OFF', '2026-11-24', '2026-11-24'],
  ['Tết Dương lịch', 'DAY_OFF', '2027-01-01', '2027-01-01'],
  ['Tết Nguyên đán', 'DAY_OFF', '2027-02-04', '2027-02-10'],
  ['Giỗ Tổ Hùng Vương', 'DAY_OFF', '2027-04-16', '2027-04-16'],
  ['Ngày Giải phóng miền Nam', 'DAY_OFF', '2027-04-30', '2027-04-30'],
  ['Quốc tế Lao động', 'DAY_OFF', '2027-05-01', '2027-05-01'],
  ['Nghỉ bù Quốc tế Lao động', 'DAY_OFF', '2027-05-03', '2027-05-03'],
  ['Quốc khánh', 'DAY_OFF', '2027-09-02', '2027-09-03'],
  ['Ngày Văn hoá Việt Nam', 'DAY_OFF', '2027-11-24', '2027-11-24'],
];

/** Added to those of the migrations. Name, most days per request, paid, attachments allowed, active, color. */
const LEAVE_TYPES = [
  ['Khám thai', 1, true, true, true, '#ad1457'],
  ['Vợ sinh con', 5, true, true, true, '#6a1b9a'],
  ['Chăm con ốm', 3, false, true, true, '#00838f'],
  ['Học tập, thi cử', 5, false, true, true, '#283593'],
  ['Nghỉ mát công ty', 3, true, false, true, '#2e7d32'],
  ['Hiến máu', 1, true, true, true, '#c62828'],
  ['Khám sức khoẻ định kỳ', 0.5, true, false, true, '#00695c'],
  ['Nghĩa vụ quân sự', null, false, true, true, '#4e342e'],
  ['Chuyển nhà', 1, true, false, false, '#ef6c00'],
  ['Sinh nhật', 1, true, false, false, '#d81b60'],
  ['Nghỉ dưỡng sức', 5, false, true, false, '#558b2f'],
  ['Tai nạn lao động', null, true, true, false, '#b71c1c'],
  ['Hoạt động công đoàn', 2, true, false, false, '#1565c0'],
  ['Nghỉ bù', 1, true, false, false, '#37474f'],
  ['Thiên tai, dịch bệnh', null, false, false, false, '#5d4037'],
];

/** Name, active, taxable, tax-free limit a month, part of the insurance salary, amount a month. */
const ALLOWANCE_TYPES = [
  ['Ăn trưa', true, false, 730_000, false, 800_000],
  ['Xăng xe', true, true, null, false, 500_000],
  ['Điện thoại', true, false, null, false, 300_000],
  ['Nhà ở', true, true, null, false, 3_000_000],
  ['Trách nhiệm', true, true, null, true, 2_000_000],
  ['Chuyên cần (cũ)', false, true, null, false, 200_000],
];

/** NV001 to NV060: odd numbers are men, even numbers women. */
const NAMES = [
  'Nguyễn Minh Khôi',
  'Trần Thảo Vy',
  'Lê Hoàng Nam',
  'Phạm Thu Hương',
  'Vũ Đức Thịnh',
  'Đặng Mỹ Linh',
  'Bùi Quang Hải',
  'Hoàng Gia Hân',
  'David Nguyen',
  'Lý Khánh An',
  'Trịnh Công Danh',
  'Ngô Bảo Trâm',
  'Phan Thanh Tùng',
  'Vũ Thị Hạnh',
  'Nguyễn Hoàng Sơn',
  'Lý Mỹ Duyên',
  'Đinh Công Minh',
  'Trịnh Thu Trang',
  'Mai Xuân Phong',
  'Đoàn Khánh Linh',
  'Hồ Quang Vinh',
  'Tạ Bích Ngọc',
  'Lương Gia Bảo',
  'Châu Ngọc Ánh',
  'Nguyễn Đức Anh',
  'Trần Phương Thảo',
  'Lê Văn Khoa',
  'Phạm Hồng Nhung',
  'Đào Tuấn Kiệt',
  'Cao Thị Yến',
  'Đỗ Mạnh Cường',
  'Dương Thuỳ Dung',
  'Nguyễn Văn An',
  'Võ Thị Út',
  'Hà Trung Đức',
  'Nguyễn Thị Ái',
  'Bùi Quốc Huy',
  'Quách Kim Chi',
  'Thái Hoà Bình',
  'Tô Ngọc Diệp',
  'Nguyễn Hữu Phước',
  'Lâm Thị Đào',
  'Trương Vĩnh Ân',
  'Phùng Minh Thư',
  'La Chí Thành',
  'Ông Thị Êm',
  'Kiều Anh Dũng',
  'Trần Thị Bình',
  'Nghiêm Xuân Ích',
  'Vương Tố Uyên',
  'Lê Đình Quý',
  'Huỳnh Thị Sen',
  'Đặng Hữu Ước',
  'Ngô Thanh Vân',
  'Tống Bá Lộc',
  'Phạm Thị Xuân',
  'Lưu Quang Giang',
  'Nguyễn Ngọc Ẩn',
  'Từ Công Đạt',
  'Văn Thị Ớt',
];

/** Monthly salary of NV001 to NV006; NV005 and NV006 are above the two insurance caps. */
const SALARIES = [20_000_000, 15_000_000, 45_000_000, 12_000_000, 60_000_000, 120_000_000];
const getSalary = (n) => SALARIES[n - 1] ?? 8_000_000 + ((n * 7) % 25) * 1_000_000;
/** Of the salary, in a contract that a later one replaced. */
const EARLIER_SALARY_PERCENT = 85;

const LUNCH = ['Ăn trưa'];
const probation = (length, jobGroup, more) => ({ type: 'PROBATION', length, jobGroup, ...more });
const definite = (from, length, more) => ({ type: 'DEFINITE_TERM', from, length, ...more });
const indefinite = (from, more) => ({ type: 'INDEFINITE_TERM', from, length: null, ...more });

/**
 * One person per case of the contract pages, by number; the others have an ordinary history.
 * `start` is [years, days] from today, `from` of a contract the same from the start. A length is in
 * days or years ('2y').
 */
const CONTRACT_CASES = {
  7: {
    start: [-4, 20],
    contracts: [definite([0, 0], '2y'), definite([2, 0], '2y', { allowances: LUNCH })],
  },
  8: {
    start: [-3, -60],
    contracts: [
      probation(60, 'COLLEGE_LEVEL'),
      definite([0, 60], '1y', { allowances: LUNCH }),
      indefinite([1, 60], {
        allowances: LUNCH,
        appendices: [
          { from: -90, percent: 110, allowances: ['Ăn trưa', 'Trách nhiệm'], signed: true },
          {
            from: 8,
            percent: 120,
            allowances: ['Ăn trưa', 'Trách nhiệm'],
            signed: false,
            otherTerms: 'Được làm việc từ xa mỗi thứ Sáu.\nThưởng dự án theo quy chế công ty.',
          },
        ],
      }),
    ],
  },
  9: {
    start: [0, -355],
    contracts: [
      definite([0, 0], 365, { allowances: ['Nhà ở'], exception: 'FOREIGN_WORKER' }),
      definite([0, 365], '2y', {
        allowances: ['Nhà ở'],
        exception: 'FOREIGN_WORKER',
        signed: false,
      }),
    ],
  },
  10: { start: [0, -3], contracts: [] },
  11: {
    start: [0, -700],
    contracts: [
      definite([0, 0], '3y', { allowances: ['Ăn trưa', 'Điện thoại'], exception: 'UNION_OFFICER' }),
    ],
  },
  12: { start: [0, 11], contracts: [] },
  13: {
    start: [-3, -100],
    contracts: [0, 1, 2, 3].map((years) =>
      definite([years, 0], '1y', {
        allowances: LUNCH,
        exception: years < 2 ? null : 'OLDER_WORKER',
      }),
    ),
  },
  14: { start: [0, -20], contracts: [probation(60, 'COLLEGE_LEVEL', { signed: false })] },
  // The probation is over and no contract follows.
  15: { start: [0, -70], contracts: [probation(60, 'COLLEGE_LEVEL')] },
  16: {
    start: [0, -200],
    contracts: [
      probation(30, 'INTERMEDIATE_LEVEL'),
      definite([0, 30], '1y', { allowances: ['Ăn trưa', 'Xăng xe', 'Điện thoại'] }),
    ],
  },
  17: { start: [0, -355], contracts: [definite([0, 0], 366, { allowances: LUNCH })] },
  18: {
    start: [0, -500],
    contracts: [
      indefinite([0, 0], {
        allowances: ALLOWANCE_TYPES.filter(([, active]) => active).map(([name]) => name),
        signed: false,
      }),
    ],
  },
  19: {
    start: [0, -45],
    contracts: [probation(36, 'COLLEGE_LEVEL'), definite([0, 36], '3y', { allowances: LUNCH })],
  },
  20: {
    start: [0, -30],
    contracts: [probation(180, 'ENTERPRISE_MANAGER', { allowances: LUNCH, signed: false })],
  },
  21: { start: [0, -15], contracts: [probation(30, 'INTERMEDIATE_LEVEL')] },
  22: { start: [0, -1], contracts: [probation(5, 'OTHER', { signed: false })] },
  // From before the job group was stored.
  23: { start: [0, -20], contracts: [probation(60, null, { signed: false })] },
  24: {
    start: [0, -120],
    contracts: [definite([0, 0], '1y', { allowances: LUNCH, signed: false })],
  },
  // Worked here before the contracts were kept in the system, and none is entered yet.
  50: { start: [-5, 0], contracts: [], contractType: 'INDEFINITE_TERM' },
  51: { start: [-4, 0], contracts: [], contractType: 'INDEFINITE_TERM' },
  52: { start: [-1, 0], contracts: [], contractType: 'DEFINITE_TERM' },
};

/** NV013 is an older worker. */
const BIRTHDAYS = { 13: '1963-05-10' };
/** NV009 is a foreign worker, without a Vietnamese ID card. */
const FOREIGN = 9;

/** Number, months from this one, dependants, entered insurance salary. */
const TAX_INSURANCE = [
  [2, -2, 1, null],
  [5, -2, 2, null],
  [6, -2, 1, null],
  [6, 1, 2, null],
  [8, -1, 3, null],
  [25, -2, 0, 10_000_000],
];

/** Effective day, social insurance rate of the employer; the rest is the same in both. */
const RATE_SETS = [
  ['2027-01-01', 17.5],
  ['2027-02-01', 17.3],
];
const TAX_BRACKETS = [
  { upTo: '10000000', rate: '5' },
  { upTo: '30000000', rate: '10' },
  { upTo: '60000000', rate: '20' },
  { upTo: '100000000', rate: '30' },
  { upTo: null, rate: '35' },
];
const CUT_OFF_DAY = 25;

const CORRECTION_REASONS = {
  OPEN: ['Quên check-out khi về', 'Điện thoại hết pin'],
  LATE: ['Máy chấm công lỗi', 'Gặp khách hàng ngoài văn phòng', 'Mạng văn phòng mất kết nối'],
  STAYED: ['Đi công tác về muộn'],
};
const OVERTIME_REASONS = [
  'Triển khai phiên bản mới',
  'Kiểm kê cuối tháng',
  'Xử lý sự cố khách hàng',
  'Chuẩn bị hồ sơ thầu',
  'Nhập hàng về kho',
];
const LEAVE_REASONS = {
  ANNUAL: ['Về quê có việc', 'Việc gia đình', 'Đi dự đám cưới', 'Làm giấy tờ nhà đất'],
  SICK: ['Khám bệnh', 'Sốt cao'],
  UNPAID: ['Chăm người thân nằm viện', 'Giải quyết việc cá nhân'],
  PERSONAL_MARRIAGE: ['Tổ chức đám cưới'],
};
const DOCUMENTS = [
  ['ID_CARD_COPY', 'Căn cước công dân'],
  ['DEGREE_OR_CERTIFICATE', 'Bằng tốt nghiệp'],
  ['OTHER', 'Sơ yếu lý lịch'],
];
const DECIDED = ['APPROVED', 'REJECTED', 'CANCELLED'];
const MONTHS_BACK = 3;
/** People from this number on have resigned. */
const FIRST_RESIGNED = 53;
/** New people, for Admin to invite. */
const WITHOUT_ACCOUNT = [10, 12, 22];
const MOCK_HR = [16, 24];
const DEACTIVATED = [42];
/** Requests of each kind of a person who logs in, so their lists have a second page. */
const OWN_REQUESTS = 22;

// --- Settings ----------------------------------------------------------------------------------

const ROLES = ['ADMIN', 'HR', 'MANAGER', 'EMPLOYEE'];

/** `ROLE:email:sub`, separated by commas. */
function readAccounts() {
  const accounts = (process.env.SEED_ACCOUNTS ?? '')
    .split(',')
    .filter((entry) => entry.trim() !== '')
    .map((entry) => {
      const [role, email, sub] = entry.trim().split(':');
      if (!ROLES.includes(role) || !email || !sub) {
        throw new Error('SEED_ACCOUNTS must be a list of ROLE:email:sub, separated by commas');
      }
      return { role, email: email.toLowerCase(), sub };
    });
  if (accounts.length === 0) {
    throw new Error('SEED_ACCOUNTS is empty: nobody could log in (see .env.example)');
  }
  return accounts;
}

const masterKey = Buffer.from(process.env.COLUMN_KEY ?? '', 'base64');
if (masterKey.length !== 32) {
  throw new Error('COLUMN_KEY must be 32 bytes in base64 (see .env.example)');
}
// The same format as src/common/crypto/column-cipher.ts.
const deriveKey = (label) => Buffer.from(hkdfSync('sha256', masterKey, Buffer.alloc(0), label, 32));
const encryptionKey = deriveKey('emmaworks column encryption');
const blindIndexKey = deriveKey('emmaworks blind index');

function encrypt(value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey, iv);
  const text = Buffer.concat([cipher.update(String(value), 'utf8'), cipher.final()]);
  return ['v1', ...[iv, cipher.getAuthTag(), text].map((part) => part.toString('base64'))].join(
    ':',
  );
}
const computeBlindIndex = (value) =>
  createHmac('sha256', blindIndexKey).update(value, 'utf8').digest('hex');

// --- Days and values ---------------------------------------------------------------------------

const now = new Date();
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(now);

function shiftDate(day, { years = 0, months = 0, days = 0 }) {
  const [year, month, date] = day.split('-').map(Number);
  const first = new Date(Date.UTC(year + years, month - 1 + months, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(date, last) + days);
  return first.toISOString().slice(0, 10);
}
const addDays = (day, days) => shiftDate(day, { days });
const thisMonth = `${today.slice(0, 7)}-01`;
const getMonth = (months) => shiftDate(thisMonth, { months }).slice(0, 7);

/** A moment in Vietnam; the minute may go past midnight. */
const at = (day, minute) =>
  new Date(Date.parse(`${day}T00:00:00+07:00`) + minute * 60_000).toISOString();
const ago = (hours) => new Date(now.getTime() - hours * 3_600_000).toISOString();
const earliest = (...moments) => moments.toSorted().at(0);

function isWorkingDay(day) {
  const entry = CALENDAR.find(([, , from, to]) => from <= day && day <= to);
  return entry ? entry[1] === 'WORKING_DAY' : ![0, 6].includes(new Date(day).getUTCDay());
}

/** The nth free working day from `day` on, or before it when n is negative. */
function findWorkingDay(day, n, isFree = () => true) {
  let found = 0;
  let current = n < 0 ? addDays(day, -1) : day;
  for (;;) {
    if (isWorkingDay(current) && isFree(current) && ++found === Math.abs(n)) return current;
    current = addDays(current, n < 0 ? -1 : 1);
  }
}

const hash = (text) => createHash('sha256').update(text).digest('hex');
/** 0 to 1, the same on every run. */
const pick = (key) => parseInt(hash(key).slice(0, 8), 16) / 2 ** 32;
const toId = (key) =>
  hash(key).replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12}).*$/, '$1-$2-4$3-8$4-$5');
const toAscii = (text) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').replaceAll('Đ', 'D').replaceAll('đ', 'd');

// --- SQL ---------------------------------------------------------------------------------------

const statements = [];

function toSql(value) {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (typeof value === 'object') return value.sql ?? toSql(JSON.stringify(value));
  return `'${value.replaceAll("'", "''")}'`;
}

function insert(table, rows) {
  if (rows.length === 0) return;
  const columns = [...Object.keys(rows[0]), 'updated_at'];
  const values = rows.map((row) => `  (${[...Object.values(row).map(toSql), 'now()'].join(', ')})`);
  statements.push(
    `INSERT INTO hrms.${table} (${columns.join(', ')}) VALUES\n${values.join(',\n')};`,
  );
}

/** The migrations add these types, with ids of their own. */
const findLeaveType = (code) => ({
  sql: `(SELECT id FROM hrms.leave_types WHERE code = '${code}')`,
});

// --- People ------------------------------------------------------------------------------------

const accounts = readAccounts().map((account) => ({
  ...account,
  id: toId(`account${account.sub}`),
}));
const logins = accounts.filter(({ role }) => role !== 'ADMIN');
const findAccountId = (role) => accounts.find((account) => account.role === role)?.id ?? null;
const HR = findAccountId('HR');
const MANAGER = findAccountId('MANAGER');

const LOGIN_JOBS = {
  HR: ['Nhân sự', 'Chuyên viên nhân sự'],
  MANAGER: ['Ban giám đốc', 'Giám đốc'],
  EMPLOYEE: ['Kỹ thuật', 'Lập trình viên'],
};
const JOBS = [
  ['Kinh doanh', 'Chuyên viên kinh doanh'],
  ['Kỹ thuật', 'Lập trình viên'],
  ['Kế toán', 'Kế toán viên'],
  ['Marketing', 'Chuyên viên marketing'],
  ['Kho vận', 'Nhân viên kho'],
  ['Công nghệ thông tin', 'Kỹ sư hệ thống'],
  ['Hành chính', 'Lễ tân'],
  ['Kỹ thuật', 'Trưởng nhóm'],
];

/** NV020 has the probation of a manager. */
const SPECIAL_JOBS = { 20: ['Ban giám đốc', 'Phó giám đốc'] };
/** Their probation is at most 30 days. */
const INTERMEDIATE_JOBS = ['Nhân viên kho', 'Lễ tân'];

/** Probation, a year, then no end; those of under two years are still in the second. */
function getOrdinaryCase(n, position) {
  const daysAgo = n <= logins.length ? 900 : 200 + ((n * 37) % 1500);
  const isLong = daysAgo > 600;
  const isIntermediate = INTERMEDIATE_JOBS.includes(position);
  const days = isIntermediate ? 30 : 60;
  return {
    start: [0, -daysAgo],
    contracts: [
      probation(days, isIntermediate ? 'INTERMEDIATE_LEVEL' : 'COLLEGE_LEVEL'),
      definite([0, days], isLong ? '1y' : '2y', { allowances: LUNCH }),
      ...(isLong ? [indefinite([1, days], { allowances: ['Ăn trưa', 'Xăng xe'] })] : []),
    ],
  };
}

function buildContracts(list, start, n, position) {
  return list.map((contract, index) => {
    const [years, days] = contract.from ?? [0, 0];
    const from = shiftDate(addDays(start, days), { years });
    const { length, allowances = [], signed = true, appendices = [] } = contract;
    const isReplaced = index < list.length - 1;
    const terms = { jobTitle: position, allowances, signed };
    return {
      ...contract,
      from,
      to:
        length === null
          ? null
          : typeof length === 'number'
            ? addDays(from, length - 1)
            : addDays(shiftDate(from, { years: parseInt(length, 10) }), -1),
      // The first is the contract itself; the rest are appendices.
      versions: [
        { ...terms, day: from, percent: isReplaced ? EARLIER_SALARY_PERCENT : 100 },
        ...appendices.map((appendix) => ({
          ...terms,
          ...appendix,
          day: addDays(today, appendix.from),
        })),
      ].map((version) => ({ ...version, salary: (getSalary(n) * version.percent) / 100 })),
    };
  });
}

function buildPeople() {
  return NAMES.map((name, index) => {
    const n = index + 1;
    const code = `NV${String(n).padStart(3, '0')}`;
    const login = logins[index] ?? null;
    const role = getRole(n, login);
    const [department, position] =
      login || role === 'HR' ? LOGIN_JOBS[role] : (SPECIAL_JOBS[n] ?? JOBS[n % JOBS.length]);
    const {
      start,
      contracts,
      contractType = null,
    } = (login ? null : CONTRACT_CASES[n]) ?? getOrdinaryCase(n, position);
    const startDay = shiftDate(addDays(today, start[1]), { years: start[0] });
    const built = buildContracts(contracts, startDay, n, position);
    return {
      n,
      code,
      id: toId(code),
      name,
      login,
      role,
      // The SES mailbox simulator: emails to these people never bounce.
      email: login?.email ?? `success+${code.toLowerCase()}@simulator.amazonses.com`,
      gender: n % 2 === 1 ? 'MALE' : 'FEMALE',
      birthday: BIRTHDAYS[n] ?? addDays('1980-01-15', (n * 197) % 8000),
      department,
      position,
      start: startDay,
      lastWorkingDay: n >= FIRST_RESIGNED ? addDays(today, -(n - FIRST_RESIGNED + 1) * 9) : null,
      contractType,
      contracts: built,
      official:
        contractType === null
          ? (built.find(({ type, from }) => type !== 'PROBATION' && from <= today)?.from ?? null)
          : startDay,
      shifts: buildShifts(n, startDay, login),
      leave: [],
      attendance: new Map(),
    };
  });
}

function buildShifts(n, start, login) {
  const names = ['Hành chính', 'Ca muộn', 'Ca sớm', 'Ca kho sáng', 'Ca linh hoạt 09:30'];
  const shifts = [{ from: start, name: login ? 'Hành chính' : names[n % names.length] }];
  if (n === FIRST_RESIGNED - 4) {
    // Changed shift every month.
    for (let k = 1; k <= 24 && addDays(start, k * 30) < today; k++) {
      shifts.push({ from: addDays(start, k * 30), name: names[k % names.length] });
    }
  }
  return shifts;
}

/** Without an account there is no check-in and no request. */
const hasAccount = (n) => n <= logins.length || !WITHOUT_ACCOUNT.includes(n);
const getRole = (n, login) => login?.role ?? (MOCK_HR.includes(n) ? 'HR' : 'EMPLOYEE');

/** HR, but a Manager for HR users and Managers, themselves included. */
const findDecider = ({ role, login }) =>
  role === 'MANAGER' ? login.id : role === 'HR' ? MANAGER : HR;

function decide(person, status, moment) {
  if (!['APPROVED', 'REJECTED'].includes(status)) {
    return { decided_by_account_id: null, decided_at: null, self_approved: false };
  }
  return {
    decided_by_account_id: findDecider(person),
    decided_at: earliest(moment, now.toISOString()),
    self_approved: person.role === 'MANAGER' && status === 'APPROVED',
  };
}

// --- Attendance, leave and requests ------------------------------------------------------------

const getShift = (person, day) => SHIFTS[person.shifts.findLast(({ from }) => from <= day).name];
const isEmployed = (person, day) =>
  day >= person.start && (person.lastWorkingDay === null || day <= person.lastWorkingDay);
const findLeave = (person, day) =>
  person.leave.find(
    ({ from, to, status }) => from <= day && day <= to && ['PENDING', 'APPROVED'].includes(status),
  );

/** `n` counts working days from today; negative ones are before it. */
function addLeave(person, type, n, status, halves = 'MA') {
  const isTaken = (day) => person.leave.some(({ from, to }) => from <= day && day <= to);
  const day = findWorkingDay(today, n, (each) => !isTaken(each));
  if (!isEmployed(person, day)) return;
  // No annual leave on probation or without a contract.
  const canTakeAnnual = person.official !== null && person.official <= day;
  const allowed = type === 'ANNUAL' && !canTakeAnnual ? 'UNPAID' : type;
  const reasons = LEAVE_REASONS[allowed];
  person.leave.push({
    type: allowed,
    from: day,
    to: day,
    halves,
    reason: reasons[person.leave.length % reasons.length],
    status,
  });
}

/** Annual leave from today on is approved by the system, so it never waits. */
function planLeave(people) {
  for (const person of people.filter(({ n }) => hasAccount(n))) {
    const { n } = person;
    if (person.login) {
      addLeave(person, 'UNPAID', 5, 'PENDING');
      addLeave(person, 'PERSONAL_MARRIAGE', 8, 'PENDING');
      addLeave(person, 'ANNUAL', 12, 'APPROVED');
      // Few are approved, so the annual leave is not used up.
      for (let k = 0; k < OWN_REQUESTS - 3; k++) {
        const status = k < 4 ? 'APPROVED' : DECIDED[1 + (k % 2)];
        addLeave(person, ['ANNUAL', 'SICK', 'UNPAID'][k % 3], -4 - k * 2, status);
      }
      continue;
    }
    const type = ['ANNUAL', 'SICK', 'UNPAID'][n % 3];
    addLeave(person, type, -(3 + ((n * 5) % 20)), 'APPROVED', ['MA', 'MA', 'MM', 'AA'][n % 4]);
    addLeave(person, 'UNPAID', -(25 + ((n * 7) % 30)), DECIDED[n % 3]);
    if (n % 4 === 1)
      addLeave(person, n % 8 === 1 ? 'UNPAID' : 'PERSONAL_MARRIAGE', 3 + (n % 12), 'PENDING');
    // Asked for after the day, so these wait.
    if (n % 8 === 2) addLeave(person, 'ANNUAL', -1, 'PENDING');
    // All on the same day, so the leave calendar has more than it can show.
    if (n >= 30 && n < 36) addLeave(person, 'ANNUAL', 2, 'APPROVED');
  }
}

/** About 1 day in 20 is absent and 1 in 5 late; in the last two weeks 1 in 12 has no check-out. */
function addAttendance(people) {
  const first = `${getMonth(-MONTHS_BACK)}-01`;
  for (const person of people.filter(({ n }) => hasAccount(n))) {
    for (let day = first; day <= today; day = addDays(day, 1)) {
      const key = person.code + day;
      const leave = findLeave(person, day);
      if (
        !isEmployed(person, day) ||
        !isWorkingDay(day) ||
        leave?.halves === 'MA' ||
        pick(`${key}absent`) < 0.05
      )
        continue;
      const [start, end] = getShift(person, day);
      const middle = (start + end) / 2;
      const isLate = pick(`${key}late`) < 0.2;
      const shiftIn = Math.floor(pick(`${key}in`) * 25);
      const checkIn = at(
        day,
        (leave?.halves === 'MM' ? middle : start) + (isLate ? 3 + shiftIn : -shiftIn),
      );
      if (checkIn > now.toISOString()) continue;
      const isOpen = day === today || (day > addDays(today, -14) && pick(`${key}out`) < 0.08);
      const checkOut =
        (leave?.halves === 'AA' ? middle : end) + Math.floor(pick(`${key}stay`) * 50);
      person.attendance.set(day, {
        start,
        end,
        checkIn,
        checkOut: isOpen ? null : at(day, checkOut),
      });
    }
  }
}

/** Changes the attendance of the approved ones. */
function buildCorrections(people) {
  return people.flatMap((person) => {
    const days = [...person.attendance]
      .filter(([day]) => day < today && !findLeave(person, day))
      .toReversed();
    const open = days.filter(([, { checkOut }]) => checkOut === null);
    const late = days.filter(
      ([day, { checkIn, checkOut, start }]) => checkOut !== null && checkIn > at(day, start),
    );
    const chosen = person.login
      ? days.slice(0, OWN_REQUESTS)
      : [...open, ...late].slice(0, 1 + (person.n % 3));
    return chosen.map(([day, record], index) => {
      const status =
        person.lastWorkingDay === null && index < (person.login ? 2 : person.n % 2)
          ? 'PENDING'
          : DECIDED[(person.n + index) % 3];
      const isLate = record.checkIn > at(day, record.start);
      const kind = record.checkOut === null ? 'OPEN' : isLate ? 'LATE' : 'STAYED';
      const checkIn = kind === 'LATE' ? at(day, record.start) : record.checkIn;
      const checkOut =
        kind === 'OPEN'
          ? at(day, record.end + 5)
          : kind === 'LATE'
            ? record.checkOut
            : at(day, record.end + 90);
      if (status === 'APPROVED') Object.assign(record, { checkIn, checkOut });
      record.isCorrected = true;
      const sent = earliest(at(addDays(day, 1), 510), now.toISOString());
      return {
        id: toId(`${person.code}correction${day}`),
        employee_id: person.id,
        work_date: day,
        proposed_check_in_at: checkIn,
        proposed_check_out_at: checkOut,
        reason: CORRECTION_REASONS[kind][(person.n + index) % CORRECTION_REASONS[kind].length],
        status,
        rejection_reason: status === 'REJECTED' ? 'Không khớp với lịch làm việc' : null,
        ...decide(person, status, at(addDays(day, 1), 600)),
        created_at: sent,
      };
    });
  });
}

/** Changes the attendance of the approved ones. */
function buildOvertime(people) {
  return people.flatMap((person) => {
    const { n } = person;
    const worked = [...person.attendance]
      .filter(
        ([day, { checkOut, isCorrected }]) =>
          day < today && checkOut !== null && !isCorrected && !findLeave(person, day),
      )
      .map(([day]) => day)
      .toReversed();
    const past = person.login
      ? worked.slice(0, OWN_REQUESTS - 2)
      : worked.filter((_, index) => index % 9 === n % 9).slice(0, 4);
    // From today on for those that wait.
    const waiting =
      person.login || (n % 2 === 0 && n < FIRST_RESIGNED && hasAccount(n))
        ? [1, 2]
            .slice(0, person.login ? 2 : 1)
            .map((k) => findWorkingDay(addDays(today, 1), k, (day) => !findLeave(person, day)))
            .filter((day) => isEmployed(person, day))
        : [];
    return [
      ...waiting.map((day) => [day, 'PENDING']),
      ...past.map((day, index) => [day, DECIDED[index % 2 === 0 ? 0 : 1 + (n % 2)]]),
    ].map(([day, status], index) => {
      const end = getShift(person, day)[1];
      const endAt = at(day, end + 60 + 15 * (index % 3));
      if (status === 'APPROVED') {
        const record = person.attendance.get(day);
        record.checkOut = [record.checkOut, endAt].toSorted().at(-1);
      }
      return {
        id: toId(`${person.code}overtime${day}`),
        employee_id: person.id,
        work_date: day,
        start_at: at(day, end),
        end_at: endAt,
        reason: OVERTIME_REASONS[(n + index) % OVERTIME_REASONS.length],
        status,
        rejection_reason: status === 'REJECTED' ? 'Việc này làm trong giờ được' : null,
        ...decide(person, status, at(day, 700)),
        created_at: earliest(ago(n % 24), at(day, 600)),
      };
    });
  });
}

function buildLeaveRows(people) {
  return people.flatMap((person) =>
    person.leave.map(({ type, from, to, halves, reason, status }) => {
      const isCancelled = status === 'CANCELLED';
      // Annual leave asked for after the day is the only one that a person decides.
      const isLate = type === 'ANNUAL' && ['PENDING', 'REJECTED'].includes(status);
      const isAutomatic = type === 'ANNUAL' && !isLate;
      const sent = isLate
        ? earliest(at(addDays(from, 1), 540), ago(2))
        : type === 'SICK'
          ? at(from, 420)
          : earliest(ago(24 + (person.n % 24)), at(addDays(from, -4), 540));
      const after = (hours) => new Date(Date.parse(sent) + hours * 3_600_000).toISOString();
      // HR cancels only what was approved; employees here cancel before a decision.
      const isCancelledByHr = isCancelled && !person.login;
      return {
        id: toId(`${person.code}leave${from}`),
        employee_id: person.id,
        leave_type_id: findLeaveType(type),
        start_date: from,
        start_half: halves[0] === 'M' ? 'MORNING' : 'AFTERNOON',
        end_date: to,
        end_half: halves[1] === 'M' ? 'MORNING' : 'AFTERNOON',
        reason,
        status,
        rejection_reason: status === 'REJECTED' ? 'Cần có mặt để bàn giao việc' : null,
        ...(isAutomatic
          ? { decided_by_account_id: null, decided_at: sent, self_approved: false }
          : decide(person, isCancelledByHr ? 'APPROVED' : status, after(1))),
        cancelled_by_account_id: !isCancelled ? null : (person.login?.id ?? findDecider(person)),
        cancelled_at: !isCancelled
          ? null
          : isCancelledByHr
            ? earliest(at(addDays(from, 1), 540), now.toISOString())
            : after(2),
        cancel_cause: !isCancelled ? null : isCancelledByHr ? 'HR' : 'EMPLOYEE',
        created_at: sent,
      };
    }),
  );
}

// --- Parts of the file -------------------------------------------------------------------------

function writeSettings() {
  insert(
    'departments',
    DEPARTMENTS.map((name) => ({ id: toId(`department${name}`), name })),
  );
  insert(
    'positions',
    POSITIONS.map((name) => ({ id: toId(`position${name}`), name })),
  );
  insert(
    'shifts',
    Object.entries(SHIFTS).map(([name, [start, end]]) => ({
      id: toId(`shift${name}`),
      name,
      start_minute: start,
      end_minute: end,
    })),
  );
  insert(
    'working_calendar_entries',
    CALENDAR.map(([name, type, from, to]) => ({
      id: toId(`calendar${from}`),
      name,
      type,
      start_date: from,
      end_date: to,
    })),
  );
  insert(
    'leave_types',
    LEAVE_TYPES.map(([name, days, paid, attachments, active, color], index) => ({
      id: toId(`leaveType${name}`),
      name,
      max_days_per_request: days,
      paid,
      attachments_allowed: attachments,
      active,
      sort_order: 101 + index,
      color,
    })),
  );
  insert(
    'allowance_types',
    ALLOWANCE_TYPES.map(([name, active, taxable, limit, insured]) => ({
      id: toId(`allowance${name}`),
      name,
      active,
      taxable,
      tax_free_limit: limit,
      in_insurance_salary: insured,
    })),
  );
  insert('company_details', [
    {
      id: '00000000-0000-4000-8000-000000000001',
      name: 'Công ty TNHH Emmaworks Demo',
      tax_code: '0100000001',
      address: 'Số 1 đường Mẫu, phường Mẫu, Hà Nội',
      legal_representative: 'Nguyễn Văn Mẫu',
      legal_representative_title: 'Giám đốc',
    },
  ]);
  insert('pay_period_cut_offs', [
    { id: toId('cutOff'), from_month: getMonth(-MONTHS_BACK), cut_off_day: CUT_OFF_DAY },
  ]);
  insert(
    'payroll_rate_sets',
    RATE_SETS.map(([from, employerSocialRate]) => ({
      id: toId(`rateSet${from}`),
      effective_from: from,
      employee_social_rate: 8,
      employee_health_rate: 1.5,
      employee_unemployment_rate: 1,
      employer_social_rate: employerSocialRate,
      employer_health_rate: 3,
      employer_unemployment_rate: 1,
      union_fee_rate: 2,
      social_health_cap: 50_600_000,
      unemployment_cap: 114_000_000,
      personal_deduction: 15_500_000,
      dependant_deduction: 6_200_000,
      tax_brackets: TAX_BRACKETS,
      flat_tax_rate: 10,
      flat_tax_threshold: 5_000_000,
    })),
  );
}

const PERSONAL_NUMBERS = {
  national_id_number: null,
  national_id_index: null,
  national_id_issue_date: null,
  national_id_issue_place: null,
  bank_name: null,
  bank_account_number: null,
  bank_account_holder: null,
};

function buildIdCard({ n, birthday }) {
  // Digit 4 holds the century and the gender, digits 5 and 6 the year of birth.
  const century = (birthday < '2000' ? 0 : 2) + (n % 2 === 1 ? 0 : 1);
  return {
    number: `079${century}${birthday.slice(2, 4)}${String(n * 1_234).padStart(6, '0')}`,
    issueDate: '2022-05-20',
    issuePlace: 'Cục Cảnh sát QLHC về TTXH',
  };
}

const buildBankAccount = ({ n, name }) => ({
  bankName: 'Vietcombank',
  bankAccountNumber: `10${String(n * 7_654_321).padStart(11, '0')}`,
  bankAccountHolder: toAscii(name).toUpperCase(),
});

/** Odd numbers and people who log in have an ID card and a bank account. */
function buildPersonalNumbers(person) {
  if (person.n % 2 === 0 && !person.login) return {};
  const card = buildIdCard(person);
  const bank = buildBankAccount(person);
  return {
    ...(person.n === FOREIGN
      ? {}
      : {
          national_id_number: encrypt(card.number),
          national_id_index: computeBlindIndex(card.number),
          national_id_issue_date: card.issueDate,
          national_id_issue_place: card.issuePlace,
        }),
    bank_name: bank.bankName,
    bank_account_number: encrypt(bank.bankAccountNumber),
    bank_account_holder: bank.bankAccountHolder,
  };
}

function writePeople(people) {
  insert(
    'employees',
    people.map((person) => ({
      id: person.id,
      code: person.code,
      full_name: person.name,
      work_email: person.email,
      date_of_birth: person.birthday,
      gender: person.gender,
      phone: `09${String((person.n * 7_654_321) % 100_000_000).padStart(8, '0')}`,
      address: `${person.n} ${['Nguyễn Huệ', 'Lê Duẩn', 'Pasteur'][person.n % 3]}, TP. Hồ Chí Minh`,
      department_id: toId(`department${person.department}`),
      position_id: toId(`position${person.position}`),
      start_date: person.start,
      official_start_date: person.contractType === null ? null : person.start,
      contract_type: person.contractType,
      status: person.lastWorkingDay === null ? 'ACTIVE' : 'RESIGNED',
      last_working_day: person.lastWorkingDay,
      ...PERSONAL_NUMBERS,
      ...buildPersonalNumbers(person),
    })),
  );
  insert(
    'shift_assignments',
    people.flatMap((person) =>
      person.shifts.map(({ from, name }) => ({
        id: toId(`${person.code}shift${from}`),
        employee_id: person.id,
        shift_id: toId(`shift${name}`),
        effective_from: from,
      })),
    ),
  );
  insert('user_accounts', [
    ...accounts.map(({ id, sub, email, role }) => ({
      id,
      cognito_sub: sub,
      email,
      role,
      status: 'ACTIVE',
      language: 'VI',
      employee_id: people.find(({ login }) => login?.id === id)?.id ?? null,
    })),
    // Not in Cognito, so changing the role or the status of one fails.
    ...people
      .filter(({ n, login }) => !login && hasAccount(n))
      .map(({ n, code, email, role, id }) => ({
        id: toId(`${code}account`),
        cognito_sub: `mock-${code}`,
        email,
        role,
        status: n >= FIRST_RESIGNED ? 'CLOSED' : DEACTIVATED.includes(n) ? 'DEACTIVATED' : 'ACTIVE',
        language: n % 3 === 0 ? 'EN' : 'VI',
        employee_id: id,
      })),
  ]);
  insert(
    'employee_tax_insurance',
    TAX_INSURANCE.map(([n, months, dependants, salary]) => ({
      id: toId(`tax${n}${months}`),
      employee_id: people[n - 1].id,
      from_month: getMonth(months),
      dependants,
      insurance_salary: salary === null ? null : encrypt(salary),
    })),
  );
}

function writeContracts(people) {
  const sequences = new Map();
  const contracts = people
    .flatMap((person) => person.contracts.map((contract) => ({ ...contract, person })))
    .toSorted((a, b) => a.from.localeCompare(b.from))
    .map((contract) => {
      const year = contract.from.slice(0, 4);
      const sequence = (sequences.get(year) ?? 0) + 1;
      sequences.set(year, sequence);
      return {
        ...contract,
        id: toId(`${contract.person.code}contract${contract.from}`),
        number: `${String(sequence).padStart(3, '0')}/${year}/HĐLĐ`,
      };
    });
  const versions = contracts.flatMap(({ id, versions }) =>
    versions.map((version, sequence) => ({
      ...version,
      contractId: id,
      sequence,
      id: toId(`${id}version${sequence}`),
    })),
  );
  insert(
    'contracts',
    contracts.map(({ id, person, number, type, from, to, jobGroup, exception }) => ({
      id,
      employee_id: person.id,
      number,
      type,
      start_date: from,
      end_date: to,
      probation_job_group: jobGroup,
      legal_exception: exception,
    })),
  );
  insert(
    'contract_versions',
    versions.map(({ id, contractId, sequence, day, jobTitle, salary, otherTerms, signed }) => ({
      id,
      contract_id: contractId,
      sequence,
      effective_from: day,
      job_title: jobTitle,
      salary: encrypt(salary),
      other_terms: otherTerms,
      signed_copy_file_id: signed ? toId(`${id}file`) : null,
      signed_copy_file_name: signed
        ? sequence === 0
          ? 'hop-dong-da-ky.pdf'
          : 'phu-luc-da-ky.pdf'
        : null,
      signed_copy_content_type: signed ? 'application/pdf' : null,
      signed_copy_size_bytes: signed ? 245_000 : null,
      signed_copy_uploaded_at: signed ? earliest(at(day, 540), now.toISOString()) : null,
    })),
  );
  insert(
    'contract_allowances',
    versions.flatMap(({ id, allowances }) =>
      allowances.map((name) => ({
        id: toId(id + name),
        version_id: id,
        allowance_type_id: toId(`allowance${name}`),
        amount: encrypt(ALLOWANCE_TYPES.find(([type]) => type === name)[5]),
      })),
    ),
  );
}

function writeAttendanceAndLeave(people) {
  planLeave(people);
  addAttendance(people);
  const corrections = buildCorrections(people);
  const overtime = buildOvertime(people);
  insert(
    'attendance_records',
    people.flatMap((person) =>
      [...person.attendance].map(([day, { start, end, checkIn, checkOut }]) => ({
        id: toId(`${person.code}attendance${day}`),
        employee_id: person.id,
        work_date: day,
        check_in_at: checkIn,
        check_out_at: checkOut,
        shift_start_minute: start,
        shift_end_minute: end,
      })),
    ),
  );
  insert('correction_requests', corrections);
  insert('overtime_requests', overtime);
  const leaveRows = buildLeaveRows(people);
  insert('leave_requests', leaveRows);
  insert(
    'leave_entitlements',
    [
      [25, 12.5],
      [26, 10],
      [27, 4.5],
    ].map(([n, days]) => ({
      id: toId(`entitlement${n}`),
      employee_id: people[n - 1].id,
      year: Number(today.slice(0, 4)),
      entitled_days: days,
      source: 'OPENING_BALANCE',
      carry_over_cap: 6,
      gender: people[n - 1].gender,
      official_start_date: people[n - 1].official,
    })),
  );
  return leaveRows;
}

/** The files are not in S3: the lists work, downloading one does not. */
function writeDocumentsAndChanges(people) {
  insert(
    'employee_documents',
    people
      .filter(({ login, n }) => login || n % 2 === 0)
      .flatMap((person) =>
        Array.from({ length: person.login ? OWN_REQUESTS : 2 }, (_, index) => {
          const [type, name] = DOCUMENTS[index % DOCUMENTS.length];
          const isImage = index % 5 === 2;
          return {
            id: toId(`${person.code}document${index}`),
            employee_id: person.id,
            type,
            file_name: `${name} ${index + 1}.${isImage ? 'png' : 'pdf'}`,
            content_type: isImage ? 'image/png' : 'application/pdf',
            size_bytes: 50_000 + ((index * 98_765) % 4_000_000),
            uploaded_by_account_id: findDecider(person),
            created_at: ago((index + 1) * 264),
          };
        }),
      ),
  );
  const requests = buildProfileChanges(people);
  insert(
    'profile_change_requests',
    requests.map(({ request }) => request),
  );
  insert(
    'profile_change_documents',
    requests
      .filter(({ hasIdCard }) => hasIdCard)
      .flatMap(({ request: { id } }) =>
        ['mặt trước', 'mặt sau'].map((side) => ({
          id: toId(`${id}${side}`),
          request_id: id,
          action: 'ADD',
          type: 'ID_CARD_COPY',
          file_name: `CCCD ${side}.jpg`,
          content_type: 'image/jpeg',
          size_bytes: 350_000,
        })),
      ),
  );
}

/**
 * Only what needs approval: phone and address are saved at once. An Employee asks for the bank
 * account or the ID card, an HR user also for the rest of the profile. People who log in have no
 * waiting request, so they can still send one.
 */
function buildProfileChanges(people) {
  const toBank = (person) => {
    const bank = buildBankAccount(person);
    return { ...bank, bankAccountNumber: encrypt(bank.bankAccountNumber) };
  };
  const toIdCard = (person) => {
    const card = buildIdCard(person);
    return {
      nationalIdNumber: encrypt(card.number),
      nationalIdIssueDate: card.issueDate,
      nationalIdIssuePlace: card.issuePlace,
    };
  };
  const build = (person, index, status, values, hasIdCard = false) => {
    const sentHoursAgo = (index + 1) * 200 + person.n;
    const request = {
      id: toId(`${person.code}change${index}`),
      employee_id: person.id,
      status,
      proposed_values: values,
      rejection_reason: status === 'REJECTED' ? 'Số tài khoản không đúng' : null,
      ...decide(person, status, ago(sentHoursAgo - 5)),
      created_at: ago(status === 'PENDING' ? person.n : sentHoursAgo),
    };
    return { request, hasIdCard };
  };
  // Even numbers have neither on their profile yet.
  const waiting = people
    .filter(({ n, login }) => !login && n % 2 === 0 && n >= 14 && n <= 32 && hasAccount(n))
    .map((person) => {
      if (person.role === 'HR') {
        const change =
          person.n === 16
            ? { positionId: toId('positionTrưởng nhóm') }
            : {
                taxInsuranceChange: encrypt(
                  JSON.stringify({ fromMonth: getMonth(1), dependants: 1, insuranceSalary: null }),
                ),
              };
        return build(person, 0, 'PENDING', change);
      }
      return person.n % 4 === 0
        ? build(person, 0, 'PENDING', toIdCard(person), true)
        : build(person, 0, 'PENDING', toBank(person));
    });
  // The approved one is what the profile has now.
  const closed = people
    .filter(({ n, login }) => login || (n % 2 === 1 && n >= 13 && n <= 32))
    .flatMap((person) =>
      (person.login ? DECIDED : [DECIDED[person.n % 3]]).map((status, index) =>
        build(
          person,
          index,
          status,
          toBank(status === 'APPROVED' ? person : { ...person, n: person.n + 100 }),
        ),
      ),
    );
  return [...waiting, ...closed];
}

/** What the app would have written for some of these rows. */
function writeAuditLog(people, leaveRows) {
  const rows = [
    // Entries are kept for 2 years.
    ...people
      .filter(({ start }) => start > shiftDate(today, { years: -2 }))
      .map((person) => ({
        actor_account_id: findDecider(person),
        action: 'CREATE',
        entity_type: 'EMPLOYEE',
        entity_id: person.id,
        employee_id: person.id,
        changes: [
          { field: 'code', old: null, new: person.code },
          { field: 'fullName', old: null, new: person.name },
        ],
        created_at: earliest(at(person.start, 540), now.toISOString()),
      })),
    ...leaveRows
      .filter((row) => row.decided_by_account_id !== null && row.status !== 'CANCELLED')
      .map((row) => ({
        actor_account_id: row.decided_by_account_id,
        action: 'UPDATE',
        entity_type: 'LEAVE_REQUEST',
        entity_id: row.id,
        employee_id: row.employee_id,
        changes: [{ field: 'status', old: 'PENDING', new: row.status }],
        created_at: row.decided_at,
      })),
  ];
  insert(
    'audit_log_entries',
    rows.map((row, index) => ({
      id: toId(`audit${index}`),
      ...row,
    })),
  );
}

const people = buildPeople();
writeSettings();
writePeople(people);
writeContracts(people);
const leaveRows = writeAttendanceAndLeave(people);
writeDocumentsAndChanges(people);
writeAuditLog(people, leaveRows);

const header = `-- Mock data of ${today}, written by scripts/generate-seed.mjs. Do not edit: change the script.`;
writeFileSync(OUTPUT, `${header}\nBEGIN;\n\n${statements.join('\n\n')}\n\nCOMMIT;\n`);
