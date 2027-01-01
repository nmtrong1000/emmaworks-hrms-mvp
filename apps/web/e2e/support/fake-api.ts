import { randomUUID } from 'node:crypto';
import type { Page, Request, Route } from '@playwright/test';
import type { components } from '@app/core/api/schema';

type Schemas = components['schemas'];
type Employee = Schemas['EmployeeDto'];
type Department = Schemas['DepartmentDto'];
type Position = Schemas['PositionDto'];
type Account = Schemas['UserAccountDto'];
type AuditEntry = Schemas['AuditLogEntryDto'];
type Document = Schemas['EmployeeDocumentDto'];
type ChangeRequest = Schemas['ProfileChangeRequestDto'];
type ProfileChangeField = Schemas['ProfileChangeField'];
type Shift = Schemas['ShiftDto'];
type ShiftAssignment = Schemas['ShiftAssignmentDto'] & { employeeId: string };
type AttendanceDay = Schemas['AttendanceDayDto'];
type CalendarEntry = Schemas['WorkingCalendarEntryDto'];
type CorrectionRequest = Schemas['CorrectionRequestDto'];
type OvertimeRequest = Schemas['OvertimeRequestDto'];
type DailyAttendanceItem = Schemas['DailyAttendanceItemDto'];
type AttendanceRequest = CorrectionRequest | OvertimeRequest;
type LeaveType = Schemas['LeaveTypeDto'];
type LeaveBalance = Schemas['LeaveBalanceDto'];
type LeaveRequest = Schemas['LeaveRequestDto'];
type Role = Schemas['Role'];
type AllowanceType = Schemas['AllowanceTypeDto'];
type CompanyDetails = Schemas['CompanyDetailsDto'];
type ContractTemplate = Schemas['ContractTemplateDto'];
type TemplateKind = ContractTemplate['kind'];
type Contract = Schemas['ContractDto'];
type Appendix = Schemas['ContractAppendixDto'];
type ContractForm = Schemas['ContractFormDto'];
type AppendixForm = Schemas['SaveAppendixDto'];
type ContractChange = NonNullable<ChangeRequest['contractChange']>;
type LeaveDay = Schemas['LeaveDayDto'];
type LeaveCalendarMonth = Schemas['LeaveCalendarMonthDto'];
type Timesheet = Schemas['TimesheetDto'];
type TimesheetDay = Schemas['TimesheetDayDto'];
type TimesheetMonth = Schemas['TimesheetMonthDto'];
type PayPeriod = Schemas['PayPeriodDto'];
type CutOffDay = Schemas['CutOffDayDto'];
type RateSet = Schemas['RateSetDto'];
type TaxInsurance = Schemas['EmployeeTaxInsuranceDto'];
type SaveTaxInsurance = Schemas['SaveTaxInsuranceDto'];

function addDays(date: string, days: number): string {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

function getPeriodEnd(month: string, cutOffs: readonly Omit<CutOffDay, 'id'>[]): string {
  const latest = cutOffs
    .filter(({ fromMonth }) => fromMonth <= month)
    .sort((a, b) => b.fromMonth.localeCompare(a.fromMonth))
    .at(0);
  const [year, number] = month.split('-').map(Number);
  const day = latest?.cutOffDay ?? new Date(Date.UTC(year, number, 0)).getUTCDate();
  return `${month}-${String(day).padStart(2, '0')}`;
}

function getPayPeriod(month: string, cutOffs: readonly Omit<CutOffDay, 'id'>[]): PayPeriod {
  const before = addDays(`${month}-01`, -1).slice(0, 7);
  return {
    month,
    from: addDays(getPeriodEnd(before, cutOffs), 1),
    to: getPeriodEnd(month, cutOffs),
  };
}

function getMonthAfter(month: string): string {
  return addDays(`${month}-28`, 4).slice(0, 7);
}

function getCalendarMonth(month: string) {
  const [year, number] = month.split('-').map(Number);
  const days = [];
  for (let day = 1; day <= new Date(Date.UTC(year, number, 0)).getUTCDate(); day++) {
    const date = `${month}-${String(day).padStart(2, '0')}`;
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    days.push({ date, working: weekday !== 0 && weekday !== 6 });
  }
  return { month, days };
}

function countLeaveDays(
  request: Pick<LeaveRequest, 'startDate' | 'startHalf' | 'endDate' | 'endHalf'>,
): string {
  let halves = 0;
  for (
    let date = new Date(`${request.startDate}T00:00:00Z`);
    date <= new Date(`${request.endDate}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + 1)
  ) {
    const weekday = date.getUTCDay();
    if (weekday === 0 || weekday === 6) continue;
    halves += 2;
  }
  if (request.startHalf === 'AFTERNOON') halves -= 1;
  if (request.endHalf === 'MORNING') halves -= 1;
  return String(halves / 2);
}

const API = 'http://localhost:3000';
export const S3 = 'https://documents.s3.test';

const CORS = { 'access-control-allow-origin': '*' };

function readBody(request: Request): Record<string, unknown> {
  const value: unknown = request.postDataJSON();
  return typeof value === 'object' && value !== null
    ? Object.fromEntries(Object.entries(value))
    : {};
}

function ok(route: Route, data: unknown, status = 200): Promise<void> {
  return route.fulfill({
    status,
    headers: CORS,
    contentType: 'application/json',
    body: JSON.stringify({ data, meta: { requestId: randomUUID() } }),
  });
}

function read(item: unknown, field: string): unknown {
  return typeof item === 'object' && item !== null ? Reflect.get(item, field) : undefined;
}

/** Search, sorting and paging as the API does them; its own tests cover the details. */
function pickRows(params: URLSearchParams, items: readonly unknown[]): readonly unknown[] {
  const q = params.get('q')?.toLowerCase() ?? '';
  const found = items.filter((item) => {
    const values: unknown[] = typeof item === 'object' && item !== null ? Object.values(item) : [];
    return values.some((value) => typeof value === 'string' && value.toLowerCase().includes(q));
  });
  const sort = params.get('sort');
  if (sort === null) {
    return found;
  }
  const field = sort.replace(/^-/, '');
  const direction = sort.startsWith('-') ? -1 : 1;
  return found.sort(
    (a, b) => direction * String(read(a, field)).localeCompare(String(read(b, field)), 'vi'),
  );
}

function page(route: Route, items: readonly unknown[]): Promise<void> {
  const params = new URL(route.request().url()).searchParams;
  const rows = pickRows(params, items);
  const number = Number(params.get('page') ?? 1);
  const pageSize = Number(params.get('pageSize') ?? 20);
  return route.fulfill({
    status: 200,
    headers: CORS,
    contentType: 'application/json',
    body: JSON.stringify({
      data: rows.slice((number - 1) * pageSize, number * pageSize),
      meta: {
        requestId: randomUUID(),
        pagination: { page: number, pageSize, total: rows.length },
      },
    }),
  });
}

function fail(
  route: Route,
  status: number,
  code: string,
  details: readonly { field: string; code: string }[] = [],
): Promise<void> {
  return route.fulfill({
    status,
    headers: CORS,
    contentType: 'application/json',
    body: JSON.stringify({
      error: { code, message: code, details },
      meta: { requestId: randomUUID() },
    }),
  });
}

/**
 * Checks only the rules a screen must show; the API tests cover the rest. The health check still
 * reaches the real API.
 */
export class FakeApi {
  readonly departments: Department[] = [];
  readonly positions: Position[] = [];
  readonly employees: Employee[] = [];
  readonly accounts: Account[] = [];
  readonly auditLog: AuditEntry[] = [];
  readonly calls: string[] = [];
  readonly documents: Document[] = [];
  readonly changeRequests: ChangeRequest[] = [];
  readonly shifts: Shift[] = [];
  readonly allowanceTypes: AllowanceType[] = [];
  readonly contracts: Contract[] = [];
  companyDetails: CompanyDetails = {
    name: null,
    taxCode: null,
    address: null,
    legalRepresentative: null,
    legalRepresentativeTitle: null,
  };
  readonly templates: ContractTemplate[] = (
    ['PROBATION', 'DEFINITE_TERM', 'INDEFINITE_TERM', 'APPENDIX'] as const
  ).map((kind) => ({
    kind,
    file: null,
  }));
  /** Why the API refuses the next templates, and the fields it names. */
  templateRefusal: { readonly code: string; readonly fields: readonly string[] } | null = null;
  /** What Admin sent as the tag map of the last template. */
  sentTagMap: unknown = null;
  /** The code with which the API refuses the next contract. */
  contractError: string | null = null;
  readonly shiftAssignments: ShiftAssignment[] = [];
  readonly calendarEntries: CalendarEntry[] = [];
  readonly correctionRequests: CorrectionRequest[] = [];
  readonly overtimeRequests: OvertimeRequest[] = [];
  readonly attendanceDays: DailyAttendanceItem[] = [];
  readonly correctedDays: Record<string, unknown>[] = [];
  readonly leaveTypes: LeaveType[] = [
    {
      id: randomUUID(),
      code: 'ANNUAL',
      name: 'Phép năm',
      maxDaysPerRequest: null,
      paid: true,
      attachmentsAllowed: false,
      active: true,
      sortOrder: 1,
      color: '#0b6bcb',
      reasonRequired: true,
      balanceRule: {
        daysPerMonth: '1',
        carryOverCap: '6',
        yearlyRules: [
          { gender: 'MALE', minServiceYears: 1, yearlyDays: '14' },
          { gender: 'FEMALE', minServiceYears: 1, yearlyDays: '16.5' },
        ],
      },
    },
    {
      id: randomUUID(),
      code: 'SICK',
      name: 'Nghỉ ốm',
      maxDaysPerRequest: null,
      paid: false,
      attachmentsAllowed: true,
      active: true,
      sortOrder: 5,
      color: '#c25700',
      reasonRequired: false,
      balanceRule: null,
    },
    {
      id: randomUUID(),
      code: 'UNPAID',
      name: 'Nghỉ không lương',
      maxDaysPerRequest: null,
      paid: false,
      attachmentsAllowed: false,
      active: true,
      sortOrder: 7,
      color: '#5f6368',
      reasonRequired: true,
      balanceRule: null,
    },
  ];
  readonly leaveRequests: LeaveRequest[] = [];
  readonly leaveDays: LeaveDay[] = [];
  readonly birthdays: LeaveCalendarMonth['birthdays'] = [];
  readonly timesheets: Timesheet[] = [];
  readonly timesheetDays: TimesheetDay[] = [];
  /** The day in the browser when the test began. */
  private browserToday = '2027-04-01';
  cutOffDays: CutOffDay[] = [];
  readonly rateSets: RateSet[] = [
    {
      id: randomUUID(),
      effectiveFrom: '2027-01-01',
      employeeSocialRate: '8',
      employeeHealthRate: '1.5',
      employeeUnemploymentRate: '1',
      employerSocialRate: '17.5',
      employerHealthRate: '3',
      employerUnemploymentRate: '1',
      unionFeeRate: '2',
      socialHealthCap: '50600000',
      unemploymentCap: '114000000',
      personalDeduction: '15500000',
      dependantDeduction: '6200000',
      taxBrackets: [
        { upTo: '10000000', rate: '5' },
        { upTo: '30000000', rate: '10' },
        { upTo: null, rate: '20' },
      ],
      flatTaxRate: '10',
      flatTaxThreshold: '5000000',
      firstPeriod: { month: '2027-01', from: '2027-01-01', to: '2027-01-31' },
    },
  ];
  /** By employee id; one without a contract and without entries when missing. */
  readonly taxInsurance = new Map<string, TaxInsurance>();
  readonly timesheetMonth: Omit<TimesheetMonth, 'month' | 'from' | 'to'> = {
    countedTo: '2027-03-31',
    provisional: false,
    monthWorkingDays: 23,
    pendingCorrections: 0,
    pendingOvertime: 0,
    pendingLeave: 0,
    missingCheckOuts: [],
    canExport: true,
  };
  leaveBalance: LeaveBalance = {
    year: 2027,
    status: 'CALCULATED',
    openingBalance: false,
    openingBalanceEditable: false,
    entitledDays: '12',
    carriedOverDays: '0',
    usedDays: '0',
    pendingDays: '0',
    availableDays: '12',
    asOf: null,
  };
  today: AttendanceDay | null = null;
  /** The day of the page clock. From it on, annual leave is approved as it is sent. */
  companyToday: string | null = null;
  readonly uploadedFiles = new Map<string, number>();
  ownEmployeeId: string | null = null;
  viewerRole: Role = 'HR';
  /** The next invitation is refused after the account is made, as when the email fails. */
  failNextInvitation = false;
  readonly pendingInvitations = new Set<string>();

  private canApprove(employeeId: string): boolean {
    return (
      this.viewerRole === 'MANAGER' ||
      (employeeId !== this.ownEmployeeId && this.getRoleOf(employeeId) === 'EMPLOYEE')
    );
  }

  private canResign(employeeId: string): boolean {
    return employeeId !== this.ownEmployeeId && this.canApprove(employeeId);
  }

  private canEdit(employeeId: string): boolean {
    return this.canResign(employeeId) && this.getRoleOf(employeeId) !== 'MANAGER';
  }

  /** A profile without an account counts as an Employee's. */
  private getRoleOf(employeeId: string): Role {
    return this.employees.find(({ id }) => id === employeeId)?.account?.role ?? 'EMPLOYEE';
  }

  private withRights(employee: Employee): Employee {
    return {
      ...employee,
      isOwnProfile: employee.id === this.ownEmployeeId,
      canEdit: this.canEdit(employee.id),
      canResign: employee.status === 'ACTIVE' && this.canResign(employee.id),
      canResendInvitation: this.canEdit(employee.id) && this.pendingInvitations.has(employee.id),
    };
  }

  addDepartment(name: string, employeeCount = 0): Department {
    const department = { id: randomUUID(), name, employeeCount };
    this.departments.push(department);
    return department;
  }

  addPosition(name: string, employeeCount = 0): Position {
    const position = { id: randomUUID(), name, employeeCount };
    this.positions.push(position);
    return position;
  }

  addShift(name: string, startTime: string, endTime: string): Shift {
    const shift = { id: randomUUID(), name, startTime, endTime, employeeCount: 0 };
    this.shifts.push(shift);
    return shift;
  }

  addShiftAssignment(employeeId: string, shift: Shift, effectiveFrom: string): ShiftAssignment {
    const assignment: ShiftAssignment = {
      id: randomUUID(),
      employeeId,
      effectiveFrom,
      shiftId: shift.id,
      shiftName: shift.name,
      startTime: shift.startTime,
      endTime: shift.endTime,
    };
    this.shiftAssignments.unshift(assignment);
    return assignment;
  }

  addEmployee(
    fields: Partial<Employee> & Pick<Employee, 'code' | 'fullName' | 'workEmail'>,
  ): Employee {
    const department = this.departments[0] ?? this.addDepartment('Kỹ thuật');
    const position = this.positions[0] ?? this.addPosition('Lập trình viên');
    const employee: Employee = {
      id: randomUUID(),
      dateOfBirth: null,
      gender: 'MALE',
      officialStartDate: null,
      phone: null,
      address: null,
      departmentId: department.id,
      departmentName: department.name,
      positionId: position.id,
      positionName: position.name,
      startDate: '2027-03-01',
      contractType: null,
      priorDefiniteTerms: 0,
      needsFirstContract: false,
      status: 'ACTIVE',
      lastWorkingDay: null,
      nationalIdNumber: null,
      nationalIdIssueDate: null,
      nationalIdIssuePlace: null,
      bankName: null,
      bankAccountNumber: null,
      bankAccountHolder: null,
      account: null,
      isOwnProfile: false,
      canEdit: true,
      canResign: true,
      canResendInvitation: false,
      ...fields,
    };
    this.employees.push(employee);
    return employee;
  }

  addAccount(email: string, role: Account['role'], employeeId: string | null = null): Account {
    const account: Account = {
      id: randomUUID(),
      email,
      role,
      status: 'ACTIVE',
      language: 'VI',
      employeeId,
      createdAt: new Date().toISOString(),
    };
    this.accounts.push(account);
    const employee = this.employees.find((item) => item.id === employeeId);
    if (employee !== undefined) {
      employee.account = { id: account.id, role, status: 'ACTIVE' };
    }
    return account;
  }

  addDocument(employeeId: string, fileName: string): Document {
    const document: Document = {
      id: randomUUID(),
      employeeId,
      type: 'OTHER',
      fileName,
      contentType: 'application/pdf',
      sizeBytes: 250_000,
      createdAt: new Date().toISOString(),
    };
    this.documents.push(document);
    return document;
  }

  addAllowanceType(
    name: string,
    active = true,
    marks: Partial<Pick<AllowanceType, 'taxable' | 'taxFreeLimit' | 'inInsuranceSalary'>> = {},
  ): AllowanceType {
    const type = {
      id: randomUUID(),
      name,
      active,
      taxable: true,
      taxFreeLimit: null,
      inInsuranceSalary: false,
      ...marks,
    };
    this.allowanceTypes.push(type);
    return type;
  }

  addTemplate(kind: TemplateKind, fileName: string): void {
    Object.assign(this.getTemplate(kind), {
      file: { fileName, uploadedAt: new Date().toISOString() },
    });
  }

  private getTemplate(kind: string): ContractTemplate {
    const template = this.templates.find((item) => item.kind === kind);
    if (template === undefined) throw new Error(`No template kind ${kind}`);
    return template;
  }

  addContract(employee: Employee, fields: Partial<Contract> = {}): Contract {
    const terms = {
      jobTitle: 'Nhân viên kinh doanh',
      salary: '12000000',
      allowances: [],
    };
    const contract: Contract = {
      id: randomUUID(),
      employeeId: employee.id,
      employeeCode: employee.code,
      employeeName: employee.fullName,
      number: '001/2027/HĐLĐ',
      type: 'DEFINITE_TERM',
      startDate: '2027-01-04',
      endDate: '2028-01-03',
      effectiveEndDate: fields.endDate === undefined ? '2028-01-03' : fields.endDate,
      probationJobGroup: null,
      legalException: null,
      status: 'IN_EFFECT',
      ...terms,
      currentTerms: terms,
      signedCopy: null,
      appendices: [],
      canEdit: this.canEdit(employee.id),
      isOwn: employee.id === this.ownEmployeeId,
      ...fields,
    };
    this.contracts.unshift(contract);
    return contract;
  }

  addAppendix(contract: Contract, fields: Partial<Appendix> = {}): Appendix {
    const { jobTitle, salary, allowances } = contract;
    const appendix: Appendix = {
      id: randomUUID(),
      effectiveFrom: '2027-02-01',
      otherTerms: null,
      signedCopy: null,
      ...{ jobTitle, salary, allowances },
      ...fields,
    };
    contract.appendices.unshift(appendix);
    return appendix;
  }

  private nameAllowances(allowances: ContractForm['allowances']): Contract['allowances'] {
    return allowances.map(({ allowanceTypeId, amount }) => ({
      allowanceTypeId,
      allowanceTypeName: this.allowanceTypes.find(({ id }) => id === allowanceTypeId)?.name ?? '',
      amount,
    }));
  }

  private handleContracts(
    route: Route,
    method: string,
    url: URL,
    parts: (string | undefined)[],
    body: Record<string, unknown>,
  ): Promise<void> {
    const [id, resource, subId] = parts;
    if (id === 'allowance-types') {
      return this.handleAllowanceTypes(route, method, resource, subId, body);
    }
    if (id === 'templates' || id === 'template-uploads') {
      return this.handleTemplates(route, method, resource, subId, body);
    }
    if (id === 'next-number') {
      const year = url.searchParams.get('year') ?? '';
      const count = this.contracts.filter(({ number }) => number.includes(`/${year}/`)).length;
      return ok(route, { number: `${String(count + 1).padStart(3, '0')}/${year}/HĐLĐ` });
    }
    if (id === 'employees') {
      const q = (url.searchParams.get('q') ?? '').toLowerCase();
      return page(
        route,
        this.employees
          .map((employee) => this.withRights(employee))
          .filter(({ status }) => status === 'ACTIVE')
          .filter(({ canEdit, isOwnProfile }) => canEdit || isOwnProfile)
          .filter(({ code, fullName }) => `${code} ${fullName}`.toLowerCase().includes(q))
          .map((employee): Schemas['ContractEmployeeDto'] => ({
            id: employee.id,
            code: employee.code,
            fullName: employee.fullName,
            departmentName: employee.departmentName,
            positionName: employee.positionName,
            isOwn: employee.isOwnProfile,
            latestContract:
              this.contracts.find(({ employeeId }) => employeeId === employee.id) ?? null,
          })),
      );
    }
    if (id === 'signed-copy-uploads') {
      return this.createUpload(route, body);
    }
    if (method === 'GET' && id === undefined) {
      const employeeId = url.searchParams.get('employeeId');
      const statuses = url.searchParams.getAll('status');
      return page(
        route,
        this.contracts
          .filter((item) => employeeId === null || item.employeeId === employeeId)
          .filter(({ status }) => statuses.length === 0 || statuses.includes(status))
          .map((item): Schemas['ContractListItemDto'] => ({
            id: item.id,
            employeeId: item.employeeId,
            employeeCode: item.employeeCode,
            employeeName: item.employeeName,
            number: item.number,
            type: item.type,
            startDate: item.startDate,
            effectiveEndDate: item.effectiveEndDate,
            status: item.status,
            isSigned: item.signedCopy !== null,
          })),
      );
    }
    if (method === 'POST' && id === undefined) {
      const { employeeId, ...form } = body as Schemas['CreateContractDto'];
      const error = this.contracts.some(({ number }) => number === form.number)
        ? 'CONTRACTS_NUMBER_TAKEN'
        : this.contractError;
      if (error !== null) {
        return fail(route, 422, error);
      }
      const employee = this.employees.find((item) => item.id === employeeId);
      if (employee === undefined) {
        return fail(route, 404, 'NOT_FOUND');
      }
      employee.contractType = form.type;
      employee.needsFirstContract = false;
      const allowances = this.nameAllowances(form.allowances);
      return ok(route, this.addContract(employee, { ...form, allowances }), 201);
    }
    const contract = this.contracts.find((item) => item.id === id);
    if (contract === undefined) {
      return fail(route, 404, 'NOT_FOUND');
    }
    if (resource === 'make-file') {
      return this.makeFile(route, contract.type, contract);
    }
    if (resource === 'appendices') {
      return this.handleAppendices(route, method, contract, parts.slice(2), body);
    }
    if (resource === 'attach-signed-copy' || resource === 'signed-copy') {
      return this.handleSignedCopy(route, method, contract, body);
    }
    if (method === 'GET') {
      return ok(route, contract);
    }
    if (method === 'PATCH') {
      const form = body as ContractForm;
      Object.assign(contract, form, { allowances: this.nameAllowances(form.allowances) });
      return ok(route, contract);
    }
    this.contracts.splice(this.contracts.indexOf(contract), 1);
    return route.fulfill({ status: 204, headers: CORS });
  }

  private handleAppendices(
    route: Route,
    method: string,
    contract: Contract,
    [appendixId, resource]: (string | undefined)[],
    body: Record<string, unknown>,
  ): Promise<void> {
    const form = body as AppendixForm;
    if (method === 'POST' && appendixId === undefined) {
      const allowances = this.nameAllowances(form.allowances);
      this.addAppendix(contract, { ...form, allowances });
      return ok(route, contract, 201);
    }
    const appendix = contract.appendices.find(({ id }) => id === appendixId);
    if (appendix === undefined) {
      return fail(route, 404, 'NOT_FOUND');
    }
    if (resource === 'make-file') {
      return this.makeFile(route, 'APPENDIX', appendix);
    }
    if (resource === 'attach-signed-copy' || resource === 'signed-copy') {
      return this.handleSignedCopy(route, method, appendix, body, contract);
    }
    if (method === 'PATCH') {
      Object.assign(appendix, form, { allowances: this.nameAllowances(form.allowances) });
      return ok(route, contract);
    }
    contract.appendices.splice(contract.appendices.indexOf(appendix), 1);
    return ok(route, contract);
  }

  private handleSignedCopy(
    route: Route,
    method: string,
    paper: Contract | Appendix,
    body: Record<string, unknown>,
    contract: Contract | Appendix = paper,
  ): Promise<void> {
    if (method === 'GET') {
      return ok(route, { url: `${S3}/${paper.id}`, expiresAt: new Date().toISOString() });
    }
    paper.signedCopy =
      method === 'DELETE'
        ? null
        : {
            fileName: String(body['fileName']),
            sizeBytes: this.uploadedFiles.get(String(body['uploadKey'])) ?? 0,
            uploadedAt: new Date().toISOString(),
          };
    return ok(route, contract);
  }

  private makeFile(route: Route, kind: TemplateKind, paper: Contract | Appendix): Promise<void> {
    return this.getTemplate(kind).file === null
      ? fail(route, 422, 'CONTRACTS_TEMPLATE_MISSING')
      : ok(route, { url: `${S3}/exports/${paper.id}`, expiresAt: new Date().toISOString() });
  }

  private handleTemplates(
    route: Route,
    method: string,
    kind: string | undefined,
    action: string | undefined,
    body: Record<string, unknown>,
  ): Promise<void> {
    if (kind === undefined) {
      return method === 'GET' ? page(route, this.templates) : this.createUpload(route, body);
    }
    const template = this.getTemplate(kind);
    if (action !== 'replace') {
      return ok(route, {
        url: `${S3}/exports/${kind}-${String(action)}`,
        expiresAt: new Date().toISOString(),
      });
    }
    if (!this.uploadedFiles.has(String(body['uploadKey']))) {
      return fail(route, 422, 'CONTRACTS_TEMPLATE_INVALID');
    }
    if (this.templateRefusal !== null) {
      const { code, fields } = this.templateRefusal;
      return fail(
        route,
        422,
        code,
        fields.map((field) => ({ field, code: 'unknownField' })),
      );
    }
    this.sentTagMap = body['tagMap'];
    this.addTemplate(template.kind, String(body['fileName']));
    return ok(route, template);
  }

  private handleOwnContracts(route: Route, parts: string[]): Promise<void> {
    if (parts.length === 0) {
      return page(
        route,
        this.contracts.filter(({ employeeId }) => employeeId === this.ownEmployeeId),
      );
    }
    if (parts.length === 1) {
      const contract = this.contracts.find(({ id }) => id === parts[0]);
      return contract === undefined || contract.employeeId !== this.ownEmployeeId
        ? fail(route, 404, 'NOT_FOUND')
        : ok(route, contract);
    }
    const paperId = parts[1] === 'appendices' ? parts[2] : parts[0];
    return ok(route, { url: `${S3}/${paperId}`, expiresAt: new Date().toISOString() });
  }

  private handleAllowanceTypes(
    route: Route,
    method: string,
    id: string | undefined,
    action: string | undefined,
    body: Record<string, unknown>,
  ): Promise<void> {
    if (method === 'GET') {
      return page(route, this.allowanceTypes);
    }
    const name = String(body['name']);
    if (
      action === undefined &&
      this.allowanceTypes.some((item) => item.id !== id && item.name === name)
    ) {
      return fail(route, 409, 'CONFLICT');
    }
    if (id === undefined) {
      return ok(route, this.addAllowanceType(name, true, body), 201);
    }
    const type = this.allowanceTypes.find((item) => item.id === id);
    if (type === undefined) {
      return fail(route, 404, 'NOT_FOUND');
    }
    Object.assign(type, action === undefined ? body : { active: action === 'activate' });
    return ok(route, type);
  }

  private toContractChange({
    action,
    contractId,
    appendixId,
    contract: form,
    appendix,
    signedCopy,
  }: Schemas['ContractChangeInputDto']): ContractChange {
    const contract = this.contracts.find(({ id }) => id === contractId);
    return {
      action,
      contractId: contractId ?? null,
      appendixId: appendixId ?? null,
      contractNumber: contract?.number ?? form?.number ?? null,
      currentContract:
        action === 'UPDATE_CONTRACT' || action === 'DELETE_CONTRACT' ? (contract ?? null) : null,
      proposedContract:
        form === undefined ? null : { ...form, allowances: this.nameAllowances(form.allowances) },
      currentAppendix: contract?.appendices.find(({ id }) => id === appendixId) ?? null,
      proposedAppendix:
        appendix === undefined
          ? null
          : { ...appendix, allowances: this.nameAllowances(appendix.allowances) },
      signedCopy:
        signedCopy === undefined
          ? null
          : {
              fileName: signedCopy.fileName,
              sizeBytes: this.uploadedFiles.get(signedCopy.uploadKey) ?? 0,
            },
    };
  }

  addChangeRequest(
    employee: Employee,
    changes: Partial<Record<ProfileChangeField, string | null>>,
    documents: ChangeRequest['documents'] = [],
    contractChange: ChangeRequest['contractChange'] = null,
    taxInsuranceChange: SaveTaxInsurance | null = null,
  ): ChangeRequest {
    const request: ChangeRequest = {
      id: randomUUID(),
      employeeId: employee.id,
      employeeCode: employee.code,
      employeeName: employee.fullName,
      status: 'PENDING',
      changes: Object.entries(changes).map(([field, value]) => ({
        field: field as ProfileChangeField,
        currentValue: this.nameValue(field, read(employee, field)),
        proposedValue: this.nameValue(field, value),
      })),
      documents,
      contractChange,
      taxInsuranceChange:
        taxInsuranceChange === null
          ? null
          : {
              ...taxInsuranceChange,
              currentDependants: this.getTaxInsurance(employee.id).dependants,
              currentInsuranceSalary: this.getTaxInsurance(employee.id).enteredInsuranceSalary,
            },
      rejectionReason: null,
      createdAt: new Date().toISOString(),
      decidedAt: null,
      selfApproved: false,
      canDecide: this.canApprove(employee.id),
    };
    this.changeRequests.unshift(request);
    return request;
  }

  /** A department, a position and a shift are shown by name. */
  private nameValue(field: string, value: unknown): string | null {
    const lists: Partial<Record<string, readonly { id: string; name: string }[]>> = {
      departmentId: this.departments,
      positionId: this.positions,
      shiftId: this.shifts,
    };
    const text = typeof value === 'string' ? value : null;
    return lists[field]?.find(({ id }) => id === text)?.name ?? text;
  }

  private createChangeRequest(own: Employee, body: Record<string, unknown>): ChangeRequest {
    const {
      shift,
      addDocuments = [],
      deleteDocumentIds = [],
      contractChange,
      taxInsuranceChange,
      priorDefiniteTerms,
      ...fields
    } = body as Schemas['CreateProfileChangeRequestDto'];
    return this.addChangeRequest(
      own,
      {
        ...fields,
        ...(priorDefiniteTerms === undefined
          ? {}
          : { priorDefiniteTerms: String(priorDefiniteTerms) }),
        ...(shift === undefined
          ? {}
          : { shiftId: shift.shiftId, shiftEffectiveFrom: shift.effectiveFrom }),
      },
      [
        ...addDocuments.map(({ uploadKey, type, fileName }) => ({
          id: randomUUID(),
          action: 'ADD' as const,
          type,
          fileName,
          sizeBytes: this.uploadedFiles.get(uploadKey) ?? 0,
        })),
        ...this.documents
          .filter(({ id }) => deleteDocumentIds.includes(id))
          .map(({ id, type, fileName, sizeBytes }) => ({
            id,
            action: 'DELETE' as const,
            type,
            fileName,
            sizeBytes,
          })),
      ],
      contractChange === undefined ? null : this.toContractChange(contractChange),
      taxInsuranceChange,
    );
  }

  addCorrectionRequest(
    employee: Employee,
    fields: Pick<
      CorrectionRequest,
      'workDate' | 'proposedCheckInAt' | 'proposedCheckOutAt' | 'reason'
    >,
  ): CorrectionRequest {
    const request: CorrectionRequest = { ...this.newRequest(employee), ...fields };
    this.correctionRequests.unshift(request);
    return request;
  }

  addOvertimeRequest(
    employee: Employee,
    fields: Pick<OvertimeRequest, 'workDate' | 'startAt' | 'endAt' | 'reason'>,
  ): OvertimeRequest {
    const request: OvertimeRequest = {
      ...this.newRequest(employee),
      ...fields,
      countedMinutes: 0,
      group: 'WEEKDAY',
    };
    this.overtimeRequests.unshift(request);
    return request;
  }

  addTimesheet(employee: Employee, fields: Partial<Timesheet> = {}): Timesheet {
    const timesheet: Timesheet = {
      ...getPayPeriod('2027-03', this.cutOffDays),
      countedTo: this.timesheetMonth.countedTo,
      provisional: this.timesheetMonth.provisional,
      monthWorkingDays: this.timesheetMonth.monthWorkingDays,
      employeeId: employee.id,
      employeeCode: employee.code,
      fullName: employee.fullName,
      departmentName: employee.departmentName,
      workingDays: 23,
      publicHolidays: 0,
      workedDays: '23',
      absentDays: '0',
      incompleteDays: '0',
      lateArrivals: 0,
      paidLeaveDays: '0',
      unpaidLeaveDays: '0',
      leaveDays: [],
      weekdayOvertimeHours: '0.00',
      restDayOvertimeHours: '0.00',
      publicHolidayOvertimeHours: '0.00',
      checkedInOnLeaveDates: [],
      ...fields,
    };
    this.timesheets.push(timesheet);
    return timesheet;
  }

  async install(page: Page): Promise<void> {
    this.browserToday = await page.evaluate(() =>
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()),
    );
    await page.route(`${API}/**`, (route) => this.handle(route));
    await page.route(`${S3}/**`, (route) => this.handleS3(route));
  }

  private async handleS3(route: Route): Promise<void> {
    const request = route.request();
    if (request.method() === 'OPTIONS') {
      return route.fulfill({
        status: 200,
        headers: { ...CORS, 'access-control-allow-methods': 'GET, POST' },
      });
    }
    if (request.method() === 'POST') {
      const body = request.postDataBuffer() ?? Buffer.alloc(0);
      const key = /name="key"\r\n\r\n([^\r]+)/.exec(body.toString('latin1'))?.[1] ?? '';
      this.uploadedFiles.set(key, body.length);
      return route.fulfill({ status: 204, headers: CORS });
    }
    return route.fulfill({
      status: 200,
      headers: { ...CORS, 'content-disposition': 'attachment; filename="file.pdf"' },
      contentType: 'application/pdf',
      body: '%PDF-1.4',
    });
  }

  private async handle(route: Route): Promise<void> {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    if (url.pathname === '/health') {
      return route.fallback();
    }
    if (method === 'OPTIONS') {
      return route.fulfill({
        status: 204,
        headers: {
          ...CORS,
          'access-control-allow-headers': 'authorization, content-type',
          'access-control-allow-methods': 'GET, POST, PATCH, DELETE',
        },
      });
    }
    this.calls.push(`${method} ${url.pathname}`);
    const parts = url.pathname.split('/').filter((part) => part !== '');
    const [module, ...rest] = parts;
    const body = readBody(request);

    switch (module) {
      case 'contracts':
        return this.handleContracts(route, method, url, rest, body);
      case 'me':
        if (rest[0] === 'contracts') {
          return this.handleOwnContracts(route, rest.slice(1));
        }
        return this.handleMe(route, method, url, rest[0], rest[1], rest[2], body);
      case 'employees':
        return this.handleEmployeesModule(route, method, url, rest, body);
      case 'administration':
        return this.handleAdministration(route, method, url, rest, body);
      case 'attendance':
        return this.handleAttendance(route, method, url, rest, body);
      case 'payroll':
        return this.handlePayroll(route, method, rest, body);
      case 'leave':
        return this.handleLeave(route, method, url, rest, body);
      case 'reports':
        return rest[0] === 'timesheet-months' && rest[2] === 'export'
          ? this.handleTimesheetMonth(route, method, rest[1])
          : fail(route, 404, 'NOT_FOUND');
      default:
        return fail(route, 404, 'NOT_FOUND');
    }
  }

  private handleEmployeesModule(
    route: Route,
    method: string,
    url: URL,
    [id, action, subId, subAction]: string[],
    body: Record<string, unknown>,
  ): Promise<void> {
    if (id === 'profile-change-requests') {
      return this.handleDecision(route, method, url, action, subId, body);
    }
    return this.handleEmployees(route, method, url, [id, action, subId, subAction], body);
  }

  private handleAdministration(
    route: Route,
    method: string,
    url: URL,
    [resource, id, action]: string[],
    body: Record<string, unknown>,
  ): Promise<void> {
    switch (resource) {
      case 'company-details':
        if (method === 'PATCH') {
          Object.assign(this.companyDetails, body);
        }
        return ok(route, this.companyDetails);
      case 'departments':
        return this.handleDepartments(route, method, id, body);
      case 'positions':
        return this.handlePositions(route, method, id, body);
      case 'shifts':
        return this.handleShifts(route, method, id, body);
      case 'working-calendar-entries':
        return this.handleCalendar(route, method, id, body);
      case 'calendar-months':
        return ok(route, getCalendarMonth(id));
      case 'user-accounts':
        return this.handleAccounts(route, method, url, id, action, body);
      case 'audit-log':
        return page(route, this.auditLog);
      default:
        return fail(route, 404, 'NOT_FOUND');
    }
  }

  private handleAttendance(
    route: Route,
    method: string,
    url: URL,
    parts: string[],
    body: Record<string, unknown>,
  ): Promise<void> {
    const [resource, id, action] = parts;
    switch (resource) {
      case 'days':
        if (method === 'PATCH') {
          this.correctedDays.push({ employeeId: id, date: action, ...body });
          const corrected = this.timesheetDays.find(({ date }) => date === action);
          if (corrected !== undefined) {
            Object.assign(corrected, body, { status: 'PRESENT' });
          }
          return ok(route, { date: action, ...body });
        }
        return page(route, this.attendanceDays);
      case 'correction-requests':
        return this.handleRequests(route, method, url, this.correctionRequests, id, action, body);
      case 'overtime-requests':
        return this.handleRequests(route, method, url, this.overtimeRequests, id, action, body);
      case 'timesheets':
        // timesheets/:employeeId/:month
        if (parts.length === 3) {
          return ok(route, {
            timesheet: { ...this.findTimesheet(id), ...getPayPeriod(action, this.cutOffDays) },
            canCorrect: this.canEdit(id),
            days: this.timesheetDays,
          });
        }
        return page(route, this.timesheets);
      case 'timesheet-months':
        return this.handleTimesheetMonth(route, method, id);
      default:
        return fail(route, 404, 'NOT_FOUND');
    }
  }

  getTaxInsurance(employeeId: string): TaxInsurance {
    return (
      this.taxInsurance.get(employeeId) ?? {
        dependants: 0,
        insuranceSalary: null,
        enteredInsuranceSalary: null,
        contractInsuranceSalary: null,
        entries: [],
        firstMonth: '2027-01',
        canEdit: true,
      }
    );
  }

  private saveTaxInsurance(employeeId: string, change: SaveTaxInsurance): void {
    const before = this.getTaxInsurance(employeeId);
    this.taxInsurance.set(employeeId, {
      ...before,
      dependants: change.dependants,
      enteredInsuranceSalary: change.insuranceSalary,
      insuranceSalary: change.insuranceSalary ?? before.contractInsuranceSalary,
      entries: [
        change,
        ...before.entries.filter(({ fromMonth }) => fromMonth !== change.fromMonth),
      ],
    });
  }

  private getCurrentPeriod(): PayPeriod {
    const period = getPayPeriod(this.browserToday.slice(0, 7), this.cutOffDays);
    return this.browserToday <= period.to
      ? period
      : getPayPeriod(getMonthAfter(period.month), this.cutOffDays);
  }

  private handlePayroll(
    route: Route,
    method: string,
    [resource, id]: string[],
    body: Record<string, unknown>,
  ): Promise<void> {
    switch (resource) {
      case 'pay-periods':
        return ok(route, this.getCurrentPeriod());
      case 'cut-off-days':
        return this.handleCutOffDays(route, method, id, body as Schemas['SaveCutOffDayDto']);
      case 'rate-sets':
        return this.handleRateSets(route, method, id, body as Schemas['SaveRateSetDto']);
      case 'tax-insurance':
        if (method === 'PATCH') {
          this.saveTaxInsurance(id, body as SaveTaxInsurance);
        }
        return ok(route, { ...this.getTaxInsurance(id), canEdit: this.canEdit(id) });
      default:
        return fail(route, 404, 'NOT_FOUND');
    }
  }

  private handleCutOffDays(
    route: Route,
    method: string,
    action: string | undefined,
    change: Schemas['SaveCutOffDayDto'],
  ): Promise<void> {
    if (method === 'GET') {
      return page(route, this.cutOffDays);
    }
    const kept = this.cutOffDays.filter(({ fromMonth }) => fromMonth < change.fromMonth);
    const saved: CutOffDay = { id: randomUUID(), ...change };
    if (action !== 'preview') {
      this.cutOffDays = [saved, ...kept];
      return ok(route, saved, 201);
    }
    const firstPeriod = getPayPeriod(change.fromMonth, [saved, ...kept]);
    const usual = getPayPeriod(change.fromMonth, [{ ...change, fromMonth: '2000-01' }]);
    return ok(route, {
      firstPeriod,
      nextPeriod: getPayPeriod(getMonthAfter(change.fromMonth), [saved, ...kept]),
      firstPeriodLength:
        firstPeriod.from === usual.from
          ? 'SAME'
          : firstPeriod.from > usual.from
            ? 'SHORTER'
            : 'LONGER',
    });
  }

  private handleRateSets(
    route: Route,
    method: string,
    id: string | undefined,
    values: Schemas['SaveRateSetDto'],
  ): Promise<void> {
    if (method === 'GET') {
      return page(route, this.rateSets);
    }
    const index = this.rateSets.findIndex((item) => item.id === id);
    if (method === 'DELETE') {
      if (index === this.rateSets.length - 1) {
        return fail(route, 422, 'PAYROLL_LAST_RATE_SET');
      }
      this.rateSets.splice(index, 1);
      return route.fulfill({ status: 204, headers: CORS });
    }
    if (
      this.rateSets.some((item) => item.id !== id && item.effectiveFrom === values.effectiveFrom)
    ) {
      return fail(route, 409, 'CONFLICT');
    }
    const saved: RateSet = {
      id: id ?? randomUUID(),
      ...values,
      firstPeriod: getPayPeriod(values.effectiveFrom.slice(0, 7), this.cutOffDays),
    };
    if (index === -1) {
      this.rateSets.unshift(saved);
    } else {
      this.rateSets[index] = saved;
    }
    return ok(route, saved, index === -1 ? 201 : 200);
  }

  private handleLeave(
    route: Route,
    method: string,
    url: URL,
    [resource, id, action]: string[],
    body: Record<string, unknown>,
  ): Promise<void> {
    switch (resource) {
      case 'types':
        return this.handleLeaveTypes(route, method, id, body);
      case 'requests':
        return this.handleLeaveRequests(route, method, url, id, action, body);
      case 'days':
        return ok(route, { date: url.searchParams.get('date'), items: this.leaveDays });
      case 'calendar-months':
        return ok(route, this.getLeaveCalendarMonth(id));
      case 'balances':
        return ok(route, {
          ...this.leaveBalance,
          year: Number(action),
          openingBalanceEditable: this.leaveBalance.openingBalanceEditable && this.canApprove(id),
        });
      default:
        return fail(route, 404, 'NOT_FOUND');
    }
  }

  private handleDepartments(
    route: Route,
    method: string,
    id: string | undefined,
    body: Record<string, unknown>,
  ): Promise<void> {
    if (method === 'GET') {
      return page(route, this.departments);
    }
    if (method === 'POST') {
      const name = String(body['name']);
      if (this.departments.some((item) => item.name === name)) {
        return fail(route, 409, 'CONFLICT');
      }
      return ok(route, this.addDepartment(name), 201);
    }
    const department = this.departments.find((item) => item.id === id);
    if (department === undefined) {
      return fail(route, 404, 'NOT_FOUND');
    }
    if (method === 'PATCH') {
      department.name = String(body['name']);
      return ok(route, department);
    }
    if (department.employeeCount > 0) {
      return fail(route, 422, 'ADMINISTRATION_DEPARTMENT_IN_USE');
    }
    this.departments.splice(this.departments.indexOf(department), 1);
    return route.fulfill({ status: 204, headers: CORS });
  }

  private handlePositions(
    route: Route,
    method: string,
    id: string | undefined,
    body: Record<string, unknown>,
  ): Promise<void> {
    if (method === 'GET') {
      return page(route, this.positions);
    }
    if (method === 'POST') {
      const name = String(body['name']);
      if (this.positions.some((item) => item.name === name)) {
        return fail(route, 409, 'CONFLICT');
      }
      return ok(route, this.addPosition(name), 201);
    }
    const position = this.positions.find((item) => item.id === id);
    if (position === undefined) {
      return fail(route, 404, 'NOT_FOUND');
    }
    if (method === 'PATCH') {
      position.name = String(body['name']);
      return ok(route, position);
    }
    if (position.employeeCount > 0) {
      return fail(route, 422, 'ADMINISTRATION_POSITION_IN_USE');
    }
    this.positions.splice(this.positions.indexOf(position), 1);
    return route.fulfill({ status: 204, headers: CORS });
  }

  private handleEmployees(
    route: Route,
    method: string,
    url: URL,
    [id, action, subId, subAction]: readonly (string | undefined)[],
    body: Record<string, unknown>,
  ): Promise<void> {
    if (method === 'GET' && id === undefined) {
      const hasAccount = url.searchParams.get('hasAccount');
      const statuses = url.searchParams.getAll('status');
      const departments = this.departments
        .filter((item) => url.searchParams.getAll('departmentId').includes(item.id))
        .map((item) => item.name);
      const items = this.employees
        .filter(
          (item) => hasAccount === null || (item.account !== null) === (hasAccount === 'true'),
        )
        .filter((item) => statuses.length === 0 || statuses.includes(item.status))
        .filter((item) => departments.length === 0 || departments.includes(item.departmentName))
        .map((item) => ({
          id: item.id,
          fullName: item.fullName,
          workEmail: item.workEmail,
          account: item.account,
          code: item.code,
          departmentName: item.departmentName,
          positionName: item.positionName,
          status: item.status,
        }));
      return page(route, items);
    }
    if (method === 'POST' && id === undefined) {
      return ok(route, this.addEmployee(this.toEmployeeFields(body)), 201);
    }
    const employee = this.employees.find((item) => item.id === id);
    if (employee === undefined) {
      return fail(route, 404, 'NOT_FOUND');
    }
    if (action === 'document-uploads') {
      return this.createUpload(route, body);
    }
    if (action === 'shift-assignments') {
      return this.handleShiftAssignments(route, method, employee.id, subId, body);
    }
    if (action === 'documents') {
      return this.handleDocuments(route, method, employee.id, subId, subAction, body);
    }
    if (method === 'GET') {
      return ok(route, this.withRights(employee));
    }
    if (method === 'PATCH') {
      Object.assign(employee, this.toEmployeeFields(body));
      return ok(route, this.withRights(employee));
    }
    if (method === 'DELETE') {
      this.employees.splice(this.employees.indexOf(employee), 1);
      return route.fulfill({ status: 204, headers: CORS });
    }
    if (action === 'resign') {
      employee.status = 'RESIGNED';
      employee.lastWorkingDay = String(body['lastWorkingDay']);
      if (employee.account !== null) {
        employee.account = { ...employee.account, status: 'CLOSED' };
        const account = this.accounts.find((item) => item.employeeId === employee.id);
        if (account !== undefined) {
          account.status = 'CLOSED';
        }
      }
      return ok(route, this.withRights(employee));
    }
    if (action === 'account' && subId === 'resend-invitation') {
      return ok(
        route,
        this.accounts.find((account) => account.employeeId === employee.id),
      );
    }
    if (action === 'account') {
      const account = this.addAccount(employee.workEmail, body['role'] as Role, employee.id);
      account.language = body['language'] as Account['language'];
      this.pendingInvitations.add(employee.id);
      if (this.failNextInvitation) {
        this.failNextInvitation = false;
        return fail(route, 422, 'ADMINISTRATION_INVITATION_NOT_SENT');
      }
      return ok(
        route,
        { ...employee, code: null, departmentName: null, positionName: null, status: null },
        201,
      );
    }
    return fail(route, 404, 'NOT_FOUND');
  }

  private handleAccounts(
    route: Route,
    method: string,
    url: URL,
    id: string | undefined,
    action: string | undefined,
    body: Record<string, unknown>,
  ): Promise<void> {
    if (method === 'GET') {
      const roles = url.searchParams.getAll('role');
      return page(
        route,
        this.accounts.filter(({ role }) => roles.length === 0 || roles.includes(role)),
      );
    }
    if (method === 'POST' && id === undefined) {
      return ok(route, this.addAccount(String(body['email']), 'ADMIN'), 201);
    }
    const account = this.accounts.find((item) => item.id === id);
    if (account === undefined) {
      return fail(route, 404, 'NOT_FOUND');
    }
    if (method === 'PATCH') {
      const managers = this.accounts.filter(
        ({ role, status }) => role === 'MANAGER' && status === 'ACTIVE',
      );
      if (account.role === 'MANAGER' && managers.length === 1) {
        return fail(route, 422, 'ADMINISTRATION_LAST_MANAGER');
      }
      account.role = body['role'] as Role;
    } else if (action === 'deactivate') {
      account.status = 'DEACTIVATED';
    } else if (action === 'activate') {
      if (account.status === 'CLOSED') {
        return fail(route, 422, 'ADMINISTRATION_ACCOUNT_CLOSED');
      }
      account.status = 'ACTIVE';
    }
    const employee = this.employees.find((item) => item.id === account.employeeId);
    if (employee !== undefined) {
      employee.account = { id: account.id, role: account.role, status: account.status };
    }
    return ok(route, account);
  }

  private handleDocuments(
    route: Route,
    method: string,
    employeeId: string,
    documentId: string | undefined,
    action: string | undefined,
    body: Record<string, unknown>,
  ): Promise<void> {
    if (method === 'GET' && documentId === undefined) {
      return page(
        route,
        this.documents.filter((item) => item.employeeId === employeeId),
      );
    }
    if (method === 'POST') {
      if (!this.uploadedFiles.has(String(body['uploadKey']))) {
        return fail(route, 422, 'EMPLOYEES_DOCUMENT_INVALID');
      }
      const document = this.addDocument(employeeId, String(body['fileName']));
      document.type = body['type'] as Document['type'];
      return ok(route, document, 201);
    }
    const document = this.documents.find(
      (item) => item.id === documentId && item.employeeId === employeeId,
    );
    if (document === undefined) {
      return fail(route, 404, 'NOT_FOUND');
    }
    if (action === 'download-url') {
      return ok(route, { url: `${S3}/${document.id}`, expiresAt: new Date().toISOString() });
    }
    this.documents.splice(this.documents.indexOf(document), 1);
    return route.fulfill({ status: 204, headers: CORS });
  }

  private handleMe(
    route: Route,
    method: string,
    url: URL,
    resource: string | undefined,
    id: string | undefined,
    action: string | undefined,
    body: Record<string, unknown>,
  ): Promise<void> {
    const own = this.employees.find((item) => item.id === this.ownEmployeeId);
    if (own === undefined) {
      return fail(route, 404, 'NOT_FOUND');
    }
    if (resource === 'profile') {
      return ok(route, this.withRights(own));
    }
    if (resource === 'documents') {
      return this.handleDocuments(route, method, own.id, id, action, body);
    }
    if (resource === 'attendance') {
      return this.handleOwnAttendance(route, method, id);
    }
    if (resource === 'correction-requests') {
      return this.handleRequests(
        route,
        method,
        url,
        this.correctionRequests,
        id,
        action,
        body,
        own,
      );
    }
    if (resource === 'overtime-requests') {
      return this.handleRequests(route, method, url, this.overtimeRequests, id, action, body, own);
    }
    if (resource === 'leave-balance') {
      return ok(route, this.leaveBalance);
    }
    if (resource === 'leave-day-count') {
      const days = countLeaveDays(body as Parameters<typeof countLeaveDays>[0]);
      return ok(route, {
        days,
        availableAfterDays:
          body['leaveTypeId'] === this.leaveTypes[0].id && this.leaveBalance.status === 'CALCULATED'
            ? String(Number(this.leaveBalance.availableDays) - Number(days))
            : null,
      });
    }
    if (resource === 'leave-requests') {
      return this.handleLeaveRequests(route, method, url, id, action, body, own);
    }
    if (resource === 'tax-insurance') {
      return ok(route, { ...this.getTaxInsurance(own.id), canEdit: false });
    }
    if (resource === 'timesheets') {
      return ok(route, {
        ...this.findTimesheet(own.id),
        ...getPayPeriod(id ?? '', this.cutOffDays),
      });
    }
    if (resource === 'attendance-months') {
      return ok(route, {
        ...getPayPeriod(id ?? '', this.cutOffDays),
        days: this.today === null ? [] : [this.today],
      });
    }
    if (resource === 'document-uploads') {
      return this.createUpload(route, body);
    }
    if (action === 'documents' || action === 'contract-signed-copy') {
      return ok(route, { url: `${S3}/${String(id)}`, expiresAt: new Date().toISOString() });
    }
    if (method === 'GET') {
      const status = url.searchParams.get('status');
      return page(
        route,
        this.changeRequests.filter(
          (item) => item.employeeId === own.id && (status === null || item.status === status),
        ),
      );
    }
    if (id === undefined) {
      const { phone = own.phone, address = own.address, ...toApprove } = body as Partial<Employee>;
      if (Object.keys(toApprove).length === 0) {
        Object.assign(own, { phone, address });
        return ok(route, { request: null }, 201);
      }
      if (
        this.changeRequests.some((item) => item.employeeId === own.id && item.status === 'PENDING')
      ) {
        return fail(route, 422, 'EMPLOYEES_CHANGE_REQUEST_PENDING_EXISTS');
      }
      Object.assign(own, { phone, address });
      return ok(route, { request: this.createChangeRequest(own, toApprove) }, 201);
    }
    const request = this.changeRequests.find((item) => item.id === id);
    if (request === undefined) {
      return fail(route, 404, 'NOT_FOUND');
    }
    request.status = 'CANCELLED';
    return ok(route, request);
  }

  private createUpload(route: Route, body: Record<string, unknown>): Promise<void> {
    const uploadKey = `uploads/${randomUUID()}`;
    return ok(
      route,
      {
        uploadKey,
        url: `${S3}/`,
        fields: { key: uploadKey, 'Content-Type': String(body['contentType']) },
        expiresAt: new Date(Date.now() + 300_000).toISOString(),
      },
      201,
    );
  }

  private findTimesheet(employeeId: string): Timesheet {
    const timesheet = this.timesheets.find((item) => item.employeeId === employeeId);
    if (timesheet !== undefined) return timesheet;
    const employee = this.employees.find((item) => item.id === employeeId);
    if (employee === undefined) throw new Error(`No employee ${employeeId}`);
    return this.addTimesheet(employee);
  }

  private handleTimesheetMonth(route: Route, method: string, month: string): Promise<void> {
    if (method === 'GET') {
      return ok(route, { ...this.timesheetMonth, ...getPayPeriod(month, this.cutOffDays) });
    }
    if (!this.timesheetMonth.canExport) {
      return fail(route, 422, 'ATTENDANCE_TIMESHEET_NOT_READY');
    }
    return ok(route, {
      fileName: `bang-cong-${month}.xlsx`,
      url: `${S3}/exports/${month}`,
      expiresAt: new Date(Date.now() + 300_000).toISOString(),
    });
  }

  private getLeaveCalendarMonth(month: string): LeaveCalendarMonth {
    const isHr = this.accounts.some(
      ({ employeeId, role }) => employeeId === this.ownEmployeeId && role !== 'EMPLOYEE',
    );
    const day = new Date(`${month}-01T00:00:00Z`);
    const next = new Date(day);
    next.setUTCMonth(next.getUTCMonth() + 1);
    day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
    const days: LeaveCalendarMonth['days'] = [];
    while (day < next || days.length % 7 !== 0) {
      const date = day.toISOString().slice(0, 10);
      const entry = this.calendarEntries.find(
        ({ startDate, endDate }) => startDate <= date && date <= endDate,
      );
      const isWeekend = day.getUTCDay() === 0 || day.getUTCDay() === 6;
      days.push({
        date,
        type: entry?.type ?? (isWeekend ? 'REST_DAY' : 'WORKING_DAY'),
        name: entry?.name ?? null,
      });
      day.setUTCDate(day.getUTCDate() + 1);
    }
    const isShown = (from: string, to: string) =>
      from <= days[days.length - 1].date && days[0].date <= to;
    const getUnit = (name: string) => {
      const employee = isHr ? this.employees.find(({ fullName }) => fullName === name) : undefined;
      return {
        departmentId: employee?.departmentId ?? null,
        positionId: employee?.positionId ?? null,
      };
    };
    return {
      month,
      days,
      leaves: this.leaveRequests
        .filter(
          ({ status, startDate, endDate }) => status === 'APPROVED' && isShown(startDate, endDate),
        )
        .map((request) => ({
          leaveRequestId: request.id,
          employeeName: request.employeeName,
          ...getUnit(request.employeeName),
          startDate: request.startDate,
          endDate: request.endDate,
          leaveType: isHr
            ? {
                name: request.leaveTypeName,
                color:
                  this.leaveTypes.find(({ id }) => id === request.leaveTypeId)?.color ?? '#5f6368',
              }
            : null,
        })),
      birthdays: this.birthdays.filter(({ date }) => isShown(date, date)),
    };
  }

  addLeaveRequest(
    employee: Employee,
    fields: Pick<LeaveRequest, 'startDate' | 'startHalf' | 'endDate' | 'endHalf' | 'reason'> &
      Partial<LeaveRequest>,
  ): LeaveRequest {
    const type =
      this.leaveTypes.find((item) => item.id === fields.leaveTypeId) ?? this.leaveTypes[0];
    const own = employee.id === this.ownEmployeeId;
    const createdAt = new Date().toISOString();
    const request: LeaveRequest = {
      id: randomUUID(),
      employeeId: employee.id,
      employeeCode: employee.code,
      employeeName: employee.fullName,
      leaveTypeId: type.id,
      leaveTypeName: type.name,
      paid: type.paid,
      days: countLeaveDays(fields),
      status: 'PENDING',
      rejectionReason: null,
      selfApproved: false,
      history: [
        {
          status: 'PENDING',
          at: createdAt,
          byName: employee.fullName,
          note: null,
          cancelCause: null,
        },
      ],
      attachment: null,
      createdAt,
      canDecide: this.canApprove(employee.id),
      canCancel: own,
      canUploadAttachment: own && type.attachmentsAllowed,
      ...fields,
    };
    this.leaveRequests.unshift(request);
    return request;
  }

  private handleLeaveRequests(
    route: Route,
    method: string,
    url: URL,
    id: string | undefined,
    action: string | undefined,
    body: Record<string, unknown>,
    own?: Employee,
  ): Promise<void> {
    if (method === 'GET') {
      const statuses = url.searchParams.getAll('status');
      const employeeId = url.searchParams.get('employeeId');
      const from = url.searchParams.get('from');
      const to = url.searchParams.get('to');
      return page(
        route,
        this.leaveRequests.filter(
          (item) =>
            (statuses.length === 0 || statuses.includes(item.status)) &&
            (employeeId === null || item.employeeId === employeeId) &&
            (from === null || item.endDate >= from) &&
            (to === null || item.startDate <= to) &&
            (own === undefined || item.employeeId === own.id),
        ),
      );
    }
    if (id === undefined && own !== undefined) {
      const fields = body as Omit<Parameters<FakeApi['addLeaveRequest']>[1], 'reason'> & {
        reason?: string;
      };
      const request = this.addLeaveRequest(own, { ...fields, reason: fields.reason ?? '' });
      if (
        request.leaveTypeId === this.leaveTypes[0].id &&
        this.companyToday !== null &&
        request.startDate >= this.companyToday
      ) {
        request.status = 'APPROVED';
        request.canDecide = false;
        request.history.splice(0, 1, { ...request.history[0], status: 'APPROVED', byName: null });
      }
      return ok(route, request, 201);
    }
    const request = this.leaveRequests.find((item) => item.id === id);
    if (request === undefined) {
      return fail(route, 404, 'NOT_FOUND');
    }
    const at = new Date().toISOString();
    if (action === 'attachment-uploads') {
      return this.createUpload(route, body);
    }
    if (action === 'attach') {
      const size = this.uploadedFiles.get(String(body['uploadKey']));
      if (size === undefined) {
        return fail(route, 422, 'LEAVE_ATTACHMENT_INVALID');
      }
      request.attachment = {
        fileName: String(body['fileName']),
        contentType: 'application/pdf',
        sizeBytes: size,
        uploadedAt: at,
      };
      return ok(route, request);
    }
    if (action === 'cancel') {
      request.status = 'CANCELLED';
      request.history.push({
        status: 'CANCELLED',
        at,
        byName: null,
        note: null,
        cancelCause: own === undefined ? 'HR' : 'EMPLOYEE',
      });
    } else if (request.status !== 'PENDING') {
      return fail(route, 422, 'LEAVE_NOT_PENDING');
    } else if (action === 'approve') {
      request.status = 'APPROVED';
      request.selfApproved = request.employeeId === this.ownEmployeeId;
      request.history.push({ status: 'APPROVED', at, byName: 'HR', note: null, cancelCause: null });
    } else {
      request.status = 'REJECTED';
      request.rejectionReason = String(body['reason']);
      request.history.push({
        status: 'REJECTED',
        at,
        byName: 'HR',
        note: request.rejectionReason,
        cancelCause: null,
      });
    }
    request.canDecide = false;
    request.canCancel = request.status === 'APPROVED' && own === undefined;
    return ok(route, request);
  }

  private handleDecision(
    route: Route,
    method: string,
    url: URL,
    id: string | undefined,
    action: string | undefined,
    body: Record<string, unknown>,
  ): Promise<void> {
    if (method === 'GET' && id === undefined) {
      const status = url.searchParams.get('status');
      return page(
        route,
        this.changeRequests.filter((item) => status === null || item.status === status),
      );
    }
    const request = this.changeRequests.find((item) => item.id === id);
    if (request === undefined) {
      return fail(route, 404, 'NOT_FOUND');
    }
    if (action === 'documents' || action === 'contract-signed-copy') {
      return ok(route, { url: `${S3}/${request.id}`, expiresAt: new Date().toISOString() });
    }
    if (request.status !== 'PENDING') {
      return fail(route, 422, 'EMPLOYEES_CHANGE_REQUEST_NOT_PENDING');
    }
    request.decidedAt = new Date().toISOString();
    request.canDecide = false;
    if (action === 'approve') {
      request.status = 'APPROVED';
      const employee = this.employees.find((item) => item.id === request.employeeId);
      for (const change of request.changes) {
        if (employee !== undefined) {
          Object.assign(employee, { [change.field]: change.proposedValue });
        }
      }
      if (request.taxInsuranceChange !== null) {
        const { fromMonth, dependants, insuranceSalary } = request.taxInsuranceChange;
        this.saveTaxInsurance(request.employeeId, { fromMonth, dependants, insuranceSalary });
      }
    } else {
      request.status = 'REJECTED';
      request.rejectionReason = String(body['reason']);
    }
    return ok(route, request);
  }

  private handleRequests(
    route: Route,
    method: string,
    url: URL,
    requests: AttendanceRequest[],
    id: string | undefined,
    action: string | undefined,
    body: Record<string, unknown>,
    own?: Employee,
  ): Promise<void> {
    if (method === 'GET') {
      const status = url.searchParams.get('status');
      return page(
        route,
        requests.filter(
          (item) =>
            (status === null || item.status === status) &&
            (own === undefined || item.employeeId === own.id),
        ),
      );
    }
    if (id === undefined && own !== undefined) {
      const fields = body as Parameters<FakeApi['addCorrectionRequest']>[1] &
        Parameters<FakeApi['addOvertimeRequest']>[1];
      const created =
        requests === this.overtimeRequests
          ? this.addOvertimeRequest(own, fields)
          : this.addCorrectionRequest(own, fields);
      return ok(route, created, 201);
    }
    const request = requests.find((item) => item.id === id);
    if (request === undefined) {
      return fail(route, 404, 'NOT_FOUND');
    }
    if (request.status !== 'PENDING') {
      return fail(route, 422, 'ATTENDANCE_REQUEST_NOT_PENDING');
    }
    request.canDecide = false;
    if (action === 'cancel') {
      request.status = 'CANCELLED';
    } else if (action === 'approve') {
      request.status = 'APPROVED';
      request.selfApproved = request.employeeId === this.ownEmployeeId;
      request.decidedAt = new Date().toISOString();
      if ('countedMinutes' in request) {
        // As if the employee worked the whole window.
        request.countedMinutes = (Date.parse(request.endAt) - Date.parse(request.startAt)) / 60_000;
      }
    } else {
      request.status = 'REJECTED';
      request.rejectionReason = String(body['reason']);
      request.decidedAt = new Date().toISOString();
    }
    return ok(route, request);
  }

  private newRequest(employee: Employee) {
    return {
      id: randomUUID(),
      employeeId: employee.id,
      employeeCode: employee.code,
      employeeName: employee.fullName,
      status: 'PENDING' as const,
      rejectionReason: null,
      createdAt: new Date().toISOString(),
      decidedAt: null,
      selfApproved: false,
      canDecide: this.canApprove(employee.id),
    };
  }

  private handleShifts(
    route: Route,
    method: string,
    id: string | undefined,
    body: Record<string, unknown>,
  ): Promise<void> {
    if (method === 'GET') {
      return page(route, this.shifts);
    }
    const name = String(body['name']);
    const startTime = String(body['startTime']);
    const endTime = String(body['endTime']);
    if (method === 'POST') {
      return ok(route, this.addShift(name, startTime, endTime), 201);
    }
    const shift = this.shifts.find((item) => item.id === id);
    if (shift === undefined) {
      return fail(route, 404, 'NOT_FOUND');
    }
    if (method === 'PATCH') {
      Object.assign(shift, { name, startTime, endTime });
      return ok(route, shift);
    }
    if (this.shiftAssignments.some((item) => item.shiftId === shift.id)) {
      return fail(route, 422, 'ADMINISTRATION_SHIFT_IN_USE');
    }
    this.shifts.splice(this.shifts.indexOf(shift), 1);
    return route.fulfill({ status: 204, headers: CORS });
  }

  private handleShiftAssignments(
    route: Route,
    method: string,
    employeeId: string,
    assignmentId: string | undefined,
    body: Record<string, unknown>,
  ): Promise<void> {
    if (method === 'GET') {
      return page(
        route,
        this.shiftAssignments.filter((item) => item.employeeId === employeeId),
      );
    }
    if (method === 'POST') {
      const shift = this.shifts.find((item) => item.id === body['shiftId']);
      if (shift === undefined) {
        return fail(route, 404, 'NOT_FOUND');
      }
      return ok(
        route,
        this.addShiftAssignment(employeeId, shift, String(body['effectiveFrom'])),
        201,
      );
    }
    const index = this.shiftAssignments.findIndex((item) => item.id === assignmentId);
    this.shiftAssignments.splice(index, 1);
    return route.fulfill({ status: 204, headers: CORS });
  }

  private handleOwnAttendance(
    route: Route,
    method: string,
    action: string | undefined,
  ): Promise<void> {
    const today = this.today;
    if (today === null) {
      return fail(route, 422, 'ATTENDANCE_NO_SHIFT');
    }
    if (method === 'GET') {
      return ok(route, today);
    }
    const now = new Date().toISOString();
    if (action === 'check-in') {
      if (today.checkInAt !== null) {
        return fail(route, 422, 'ATTENDANCE_ALREADY_CHECKED_IN');
      }
      Object.assign(today, { checkInAt: now, status: 'WORKING' });
    } else {
      Object.assign(today, { checkOutAt: now, status: 'PRESENT' });
    }
    return ok(route, today);
  }

  private handleCalendar(
    route: Route,
    method: string,
    id: string | undefined,
    body: Record<string, unknown>,
  ): Promise<void> {
    if (method === 'GET') {
      return page(route, this.calendarEntries);
    }
    const fields = {
      name: String(body['name']),
      type: body['type'] as CalendarEntry['type'],
      startDate: String(body['startDate']),
      endDate: String(body['endDate']),
    };
    if (method === 'POST') {
      const entry = { id: randomUUID(), ...fields };
      this.calendarEntries.push(entry);
      return ok(route, entry, 201);
    }
    const entry = this.calendarEntries.find((item) => item.id === id);
    if (entry === undefined) {
      return fail(route, 404, 'NOT_FOUND');
    }
    if (method === 'PATCH') {
      Object.assign(entry, fields);
      return ok(route, entry);
    }
    this.calendarEntries.splice(this.calendarEntries.indexOf(entry), 1);
    return route.fulfill({ status: 204, headers: CORS });
  }

  private handleLeaveTypes(
    route: Route,
    method: string,
    id: string | undefined,
    body: Record<string, unknown>,
  ): Promise<void> {
    const type = this.leaveTypes.find((item) => item.id === id);
    if (method === 'PATCH' && type !== undefined) {
      Object.assign(type, body);
      return ok(route, type);
    }
    return page(route, this.leaveTypes);
  }

  private toEmployeeFields(body: Record<string, unknown>): Employee {
    const department = this.departments.find((item) => item.id === body['departmentId']);
    const position = this.positions.find((item) => item.id === body['positionId']);
    return {
      ...(body as unknown as Employee),
      departmentName: department?.name ?? '',
      positionName: position?.name ?? '',
    };
  }
}
