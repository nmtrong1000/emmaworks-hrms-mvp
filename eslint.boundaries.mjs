// Which folders may import which (eslint-plugin-boundaries). Every linted file must belong to one
// of the elements below; an import between elements is an error unless a policy allows it.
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
  employees: ['administration'],
  attendance: ['administration', 'employees', 'leave'],
  leave: ['administration', 'employees'],
  reports: ['attendance'],
  me: ['employees', 'attendance', 'leave'],
};

const anything = [{ element: { type: '*' } }, { file: { path: '**' } }];

const sameName = { captured: { name: '{{ from.element.captured.name }}' } };

export default {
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
                // Me takes the requests of the modules it calls, so it also uses their DTOs.
                file: {
                  path:
                    from === 'me'
                      ? ['**/*.{module,service}.ts', '**/dto/*.ts']
                      : '**/*.{module,service}.ts',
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
