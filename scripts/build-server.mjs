// Bundel server TypeScript menjadi satu berkas ESM. Dependensi tetap dari node_modules.
import { build } from 'esbuild';
await build({
  entryPoints: ['src/server/main.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  outfile: 'dist/server.mjs',
  packages: 'external',
  sourcemap: false,
  logLevel: 'warning',
});
console.log('server -> dist/server.mjs');
