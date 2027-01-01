// Which folders may import which (eslint-plugin-boundaries), and which API files may read or
// write which Prisma models. Every linted file must belong to one of the elements below; an import
// between elements is an error unless a policy allows it.
import boundaries from 'eslint-plugin-boundaries';

function defineElement(type, pattern, options = {}) {
  return { type, pattern, partialMatch: false, ...options };
}

function defineFileGroup(category, pattern) {
  return { category, pattern };
}

function select(name) {
  return fileGroups.some((group) => group.category === name)
    ? { file: { categories: name } }
    : { element: { type: name } };
}

function allow(from, to) {
  return { from: select(from), allow: { to: select(to) } };
}

const fileGroups = [
  defineFileGroup('tooling', 'eslint.{config,boundaries}.mjs'),
  defineFileGroup('tooling', '{apps/*,infra}/jest.config.js'),
  defineFileGroup('tooling', 'apps/web/{playwright.config,setup-jest}.ts'),
  defineFileGroup('tooling', 'apps/api/prisma.config.ts'),
  defineFileGroup('web-app', 'apps/web/src/{main,app/app*}.ts'),
  defineFileGroup('api-app', 'apps/api/src/*.ts'),
];

const elements = [
  defineElement('tooling-scripts', 'apps/api/scripts'),

  defineElement('web-environments', 'apps/web/src/environments'),
  defineElement('web-core', 'apps/web/src/app/core'),
  defineElement('web-shared', 'apps/web/src/app/shared'),
  defineElement('web-shell', 'apps/web/src/app/shell'),
  defineElement('web-feature', 'apps/web/src/app/features/*', { capture: ['name'] }),
  defineElement('web-e2e', 'apps/web/e2e'),

  defineElement('api-generated', 'apps/api/src/generated'),
  defineElement('api-common', 'apps/api/src/common'),
  defineElement('api-module', 'apps/api/src/modules/*', { capture: ['name'] }),
  defineElement('api-jobs', 'apps/api/src/jobs'),
  defineElement('api-test', 'apps/api/test'),

  defineElement('infra-bin', 'infra/bin'),
  defineElement('infra-lib', 'infra/lib'),
  defineElement('infra-test', 'infra/test'),
];

const moduleArrows = {
  employees: ['administration', 'contracts', 'payroll'],
  leave: ['administration'],
  reports: ['attendance'],
  me: ['employees', 'attendance', 'leave', 'contracts', 'payroll'],
};

// The module that writes each Prisma model; only its services do. Queries of any module read any.
const modelOwners = {
  administration: [
    'companyDetails',
    'department',
    'position',
    'shift',
    'userAccount',
    'workingCalendarEntry',
  ],
  employees: [
    'employee',
    'employeeDocument',
    'profileChangeDocument',
    'profileChangeRequest',
    'shiftAssignment',
  ],
  attendance: ['attendanceRecord', 'correctionRequest', 'overtimeRequest'],
  leave: ['leaveType', 'leaveEntitlement', 'leaveRequest'],
  contracts: [
    'allowanceType',
    'contract',
    'contractVersion',
    'contractAllowance',
    'contractTemplate',
  ],
  payroll: ['payPeriodCutOff', 'payrollRateSet', 'employeeTaxInsurance'],
  common: ['auditLogEntry'],
};

const writeMethods = [
  'create',
  'createMany',
  'update',
  'updateMany',
  'updateManyAndReturn',
  'upsert',
  'delete',
  'deleteMany',
];

function oneOf(names) {
  return `/^(${names.join('|')})$/`;
}

// `<client>.<model>.<method>(...)`, as in `this.prisma.employee.update(...)` or `client.shift.delete(...)`.
function callOn(models, methods) {
  const method = methods === undefined ? '' : `[callee.property.name=${oneOf(methods)}]`;
  return `CallExpression[callee.object.property.name=${oneOf(models)}]${method}`;
}

const rawWrite = [
  'TaggedTemplateExpression[tag.property.name=/^\\$executeRaw/]',
  'CallExpression[callee.property.name=/^\\$executeRaw/]',
];

function refuse(selector, message) {
  return { selector, message };
}

function othersOf(name) {
  return Object.entries(modelOwners).flatMap(([owner, models]) => (owner === name ? [] : models));
}

const allModels = Object.values(modelOwners).flat();
const apiModules = [
  'administration',
  'employees',
  'attendance',
  'leave',
  'contracts',
  'payroll',
  'reports',
  'me',
];

const prismaChecks = [
  ...apiModules.flatMap((name) => {
    const folder = `apps/api/src/modules/${name}`;
    const others = othersOf(name);
    const noForeignWrite = refuse(
      callOn(others, writeMethods),
      `A module writes only its own tables; call the owner's service.`,
    );
    return [
      {
        files: [`${folder}/**/*.ts`],
        rules: { 'no-restricted-syntax': ['error', noForeignWrite] },
      },
      {
        files: [`${folder}/**/*.service.ts`],
        rules: {
          'no-restricted-syntax': [
            'error',
            refuse(
              callOn(others),
              `A service reads only its own tables; read others through their queries.`,
            ),
          ],
        },
      },
    ];
  }),
  {
    files: ['apps/api/src/modules/**/*.queries.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...[callOn(allModels, writeMethods), ...rawWrite].map((selector) =>
          refuse(selector, 'Queries only read; a change goes through a service.'),
        ),
        refuse(
          'ImportDeclaration[source.value=/^@api\\/modules\\/.+\\.(queries|service)$/]',
          "Queries read another module's tables with Prisma, not through its code.",
        ),
      ],
    },
  },
  {
    files: ['apps/api/src/jobs/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        refuse(callOn(allModels), 'A job reads through queries and writes through services.'),
      ],
    },
  },
].map((config) => ({ ...config, ignores: ['**/*.spec.ts'] }));

const anything = [{ element: { type: '*' } }, { file: { path: '**' } }];

const sameName = { captured: { name: '{{ from.element.captured.name }}' } };

const importChecks = {
  files: ['**/*.{ts,mjs,js}'],
  plugins: { boundaries },
  settings: {
    'boundaries/elements': elements,
    'boundaries/files': fileGroups,
    'boundaries/include': ['**/*.{ts,mjs,js}'],
    'import/resolver': {
      typescript: {
        project: ['apps/*/tsconfig.json', 'infra/tsconfig.json'],
        noWarnOnMultipleProjects: true,
      },
    },
  },
  rules: {
    'boundaries/no-unknown-files': 'error',
    'boundaries/dependencies': [
      'error',
      {
        default: 'disallow',
        policies: [
          // Tool settings may use anything; entry points and tests, anything in their own app.
          { from: select('tooling'), allow: { to: anything } },
          { from: select('tooling-scripts'), allow: { to: anything } },
          { from: select('web-app'), allow: { to: [select('web-*'), select('web-app')] } },
          { from: select('web-e2e'), allow: { to: select('web-e2e') } },
          {
            from: select('web-e2e'),
            allow: {
              to: { element: { type: 'web-core' }, file: { path: '**/core/api/schema.d.ts' } },
            },
          },
          { from: select('api-app'), allow: { to: [select('api-*'), select('api-app')] } },
          { from: select('api-test'), allow: { to: [select('api-*'), select('api-app')] } },
          { from: select('infra-test'), allow: { to: select('infra-*') } },

          // Web app: features never import each other.
          allow('web-core', 'web-core'),
          allow('web-core', 'web-environments'),
          allow('web-shared', 'web-shared'),
          allow('web-shared', 'web-core'),
          allow('web-shell', 'web-shell'),
          allow('web-shell', 'web-shared'),
          allow('web-shell', 'web-core'),
          allow('web-feature', 'web-shared'),
          allow('web-feature', 'web-core'),
          {
            from: select('web-feature'),
            allow: { to: { element: { type: 'web-feature', ...sameName } } },
          },

          // API: a module uses another module only as moduleArrows allows, through its service.
          allow('api-common', 'api-common'),
          allow('api-common', 'api-generated'),
          allow('api-generated', 'api-generated'),
          allow('api-module', 'api-common'),
          allow('api-module', 'api-generated'),
          {
            from: select('api-module'),
            allow: { to: { element: { type: 'api-module', ...sameName } } },
          },
          ...Object.entries(moduleArrows).map(([from, targets]) => ({
            from: { element: { type: 'api-module', captured: { name: from } } },
            allow: {
              to: {
                element: { type: 'api-module', captured: targets.map((name) => ({ name })) },
                // Me takes the requests of the modules it calls, and Employees takes changes of
                // contracts, tax and insurance inside its own, so they also use the DTOs.
                file: {
                  path:
                    from === 'me' || from === 'employees'
                      ? ['**/*.{module,service,queries}.ts', '**/dto/*.ts']
                      : '**/*.{module,service,queries}.ts',
                },
              },
            },
          })),
          allow('api-jobs', 'api-jobs'),
          allow('api-jobs', 'api-common'),
          allow('api-jobs', 'api-generated'),
          allow('api-jobs', 'api-module'),

          allow('infra-bin', 'infra-lib'),
          allow('infra-lib', 'infra-lib'),
        ],
      },
    ],
  },
};

const transactionCheck = {
  files: ['apps/api/**/*.ts'],
  ignores: ['apps/api/src/common/database/prisma.service.ts'],
  rules: {
    'no-restricted-properties': [
      'error',
      {
        property: '$transaction',
        message:
          'Call `prisma.transaction`: queries inside it then find the transaction themselves.',
      },
    ],
  },
};

export default [importChecks, ...prismaChecks, transactionCheck];
