// Bundles the compiled API (dist/, built by `nest build` so decorator metadata is kept)
// into one file for the Lambda function: dist/lambda-bundle/index.js.
import { build } from 'esbuild';

await build({
  entryPoints: ['dist/lambda.js'],
  outfile: 'dist/lambda-bundle/index.js',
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
    // Included in the Lambda Node.js runtime.
    '@aws-sdk/*',
  ],
  logLevel: 'warning',
});
