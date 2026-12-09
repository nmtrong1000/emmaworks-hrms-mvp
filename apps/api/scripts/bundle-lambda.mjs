// Bundles the compiled API (dist/, built by `nest build` so decorator metadata is kept)
// into one file per Lambda function: dist/lambda-bundle/index.js for the API and
// dist/jobs-bundle/index.js for the Scheduled Jobs.
import { cpSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { build } from 'esbuild';

const BUNDLES = [
  { entry: 'dist/lambda.js', outfile: 'dist/lambda-bundle/index.js' },
  { entry: 'dist/jobs/jobs-lambda.js', outfile: 'dist/jobs-bundle/index.js' },
];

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
    logLevel: 'warning',
  });
}
