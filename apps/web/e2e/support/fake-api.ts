import { randomUUID } from 'node:crypto';
import type { Page, Request, Route } from '@playwright/test';
import type { components } from '@app/core/api/schema';

type Schemas = components['schemas'];
type Employee = Schemas['EmployeeDto'];
type Department = Schemas['DepartmentDto'];
type Position = Schemas['PositionDto'];
type Account = Schemas['UserAccountDto'];
type AuditEntry = Schemas['AuditLogEntryDto'];

const API = 'http://localhost:3000';

/**
 * Stands in for the API routes of phase 3 in end-to-end tests (phase 3 decision: the API's own
 * rules are covered by its API tests). It keeps its data in memory and checks only the rules a
 * screen must show. The health check still reaches the real API.
 */
export class FakeApi {
  readonly departments: Department[] = [];
  readonly positions: Position[] = [];
  readonly employees: Employee[] = [];
  readonly accounts: Account[] = [];
  readonly auditLog: AuditEntry[] = [];
  /** Requests the screens sent, as `<METHOD> <path>`. */
  readonly calls: string[] = [];
  /** Employee id of the logged-in HR user, for "own profile". */
  ownEmployeeId: string | null = null;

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

  addEmployee(
    fields: Partial<Employee> & Pick<Employee, 'code' | 'fullName' | 'workEmail'>,
  ): Employee {
    const department = this.departments[0] ?? this.addDepartment('Kỹ thuật');
    const position = this.positions[0] ?? this.addPosition('Lập trình viên');
    const employee: Employee = {
      id: randomUUID(),
      dateOfBirth: null,
      gender: null,
      phone: null,
      address: null,
      departmentId: department.id,
      departmentName: department.name,
      positionId: position.id,
      positionName: position.name,
      startDate: '2027-03-01',
      contractType: 'PROBATION',
      status: 'ACTIVE',
      lastWorkingDay: null,
      account: null,
      isOwnProfile: false,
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

  async install(page: Page): Promise<void> {
    await page.route(`${API}/**`, (route) => this.handle(route));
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
    const [resource, id, action] = parts;
    const body = readBody(request);

    switch (resource) {
      case 'departments':
        return this.handleDepartments(route, method, id, body);
      case 'positions':
        return this.handlePositions(route, method, id, body);
      case 'employees':
        return this.handleEmployees(route, method, url, id, action, body);
      case 'user-accounts':
        return this.handleAccounts(route, method, id, action, body);
      case 'audit-log':
        return page(route, this.auditLog);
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
      return fail(route, 422, 'EMPLOYEES_DEPARTMENT_IN_USE');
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
      return fail(route, 422, 'EMPLOYEES_POSITION_IN_USE');
    }
    this.positions.splice(this.positions.indexOf(position), 1);
    return route.fulfill({ status: 204, headers: CORS });
  }

  private handleEmployees(
    route: Route,
    method: string,
    url: URL,
    id: string | undefined,
    action: string | undefined,
    body: Record<string, unknown>,
  ): Promise<void> {
    if (method === 'GET' && id === undefined) {
      const hasAccount = url.searchParams.get('hasAccount');
      const status = url.searchParams.get('status');
      const items = this.employees
        .filter(
          (item) => hasAccount === null || (item.account !== null) === (hasAccount === 'true'),
        )
        .filter((item) => status === null || item.status === status)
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
    if (method === 'GET') {
      return ok(route, { ...employee, isOwnProfile: employee.id === this.ownEmployeeId });
    }
    if (method === 'PATCH') {
      Object.assign(employee, this.toEmployeeFields(body));
      return ok(route, employee);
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
      return ok(route, employee);
    }
    if (action === 'account') {
      const role = body['role'] === 'HR' ? 'HR' : 'EMPLOYEE';
      this.addAccount(employee.workEmail, role, employee.id);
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
    id: string | undefined,
    action: string | undefined,
    body: Record<string, unknown>,
  ): Promise<void> {
    if (method === 'GET') {
      return page(route, this.accounts);
    }
    if (method === 'POST' && id === undefined) {
      return ok(route, this.addAccount(String(body['email']), 'ADMIN'), 201);
    }
    const account = this.accounts.find((item) => item.id === id);
    if (account === undefined) {
      return fail(route, 404, 'NOT_FOUND');
    }
    if (method === 'PATCH') {
      account.role = body['role'] === 'HR' ? 'HR' : 'EMPLOYEE';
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

function page(route: Route, items: readonly unknown[]): Promise<void> {
  return route.fulfill({
    status: 200,
    headers: CORS,
    contentType: 'application/json',
    body: JSON.stringify({
      data: items,
      meta: { requestId: randomUUID(), pagination: { page: 1, pageSize: 20, total: items.length } },
    }),
  });
}

function fail(route: Route, status: number, code: string): Promise<void> {
  return route.fulfill({
    status,
    headers: CORS,
    contentType: 'application/json',
    body: JSON.stringify({
      error: { code, message: code, details: [] },
      meta: { requestId: randomUUID() },
    }),
  });
}
