// Bundles the compiled API (dist/, built by `nest build` so decorator metadata is kept)
// into one file per Lambda function: dist/lambda-bundle/index.js for the API and
// dist/jobs-bundle/index.js for the Scheduled Jobs.
import { cpSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { build } from 'esbuild';

const BUNDLES = [
  { entry: 'dist/lambda.js', outfile: 'dist/lambda-bundle/index.js' },
  { entry: 'dist/jobs/jobs-lambda.js', outfile: 'dist/jobs-bundle/index.js' },
];

const CREATE_REQUIRE_LINE = 'const require = createRequire(import.meta.url);';

// @nestjs/mapped-types loads class-validator and class-transformer through
// createRequire(import.meta.url), which esbuild leaves out of the bundle without a warning.
// On Lambda there is no node_modules, so PartialType and the other mapped types lose every
// validation rule and the API rejects each field. Dropping that line makes the calls plain
// `require`s, which esbuild bundles.
const bundleMappedTypesDependencies = {
  name: 'bundle-mapped-types-dependencies',
  setup(pluginBuild) {
    pluginBuild.onLoad({ filter: /[\\/]@nestjs[\\/]mapped-types[\\/]dist[\\/].*\.js$/ }, (args) => {
      const source = readFileSync(args.path, 'utf8');
      if (!source.includes('createRequire')) {
        return undefined;
      }
      if (!source.includes(CREATE_REQUIRE_LINE)) {
        throw new Error(`${args.path} calls createRequire in a way this plugin does not handle`);
      }
      return { contents: source.replace(CREATE_REQUIRE_LINE, ''), loader: 'js' };
    });
  },
};

for (const bundle of BUNDLES) {
  await buildBundle(bundle);
  // Email templates are read from disk next to the code (src/common/mail/mail-templates.ts).
  cpSync('dist/common/mail/templates', join(dirname(bundle.outfile), 'templates'), {
    recursive: true,
  });
}

async function buildBundle({ entry, outfile }) {
  await build({
    entryPoints: [entry],
    outfile,
    bundle: true,
    platform: 'node',
    target: 'node24',
    format: 'cjs',
    minify: true,
    sourcemap: true,
    legalComments: 'none',
    // Some dependencies are ES modules that call createRequire(import.meta.url); give them a value in CommonJS.
    banner: { js: "const __importMetaUrl = require('node:url').pathToFileURL(__filename).href;" },
    define: { 'import.meta.url': '__importMetaUrl' },
    // Optional Nest packages that this API does not use.
    external: [
      '@nestjs/microservices',
      '@nestjs/websockets',
      '@nestjs/websockets/*',
      '@nestjs/microservices/*',
      'class-transformer/storage',
      '@fastify/static',
      'pg-native',
      // The service clients are included in the Lambda Node.js runtime; helpers such as the
      // S3 pre-signers may not be, so they are bundled.
      '@aws-sdk/client-*',
    ],
    plugins: [bundleMappedTypesDependencies],
    logLevel: 'warning',
  });
}
