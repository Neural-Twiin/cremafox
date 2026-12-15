import { build } from 'esbuild'
import manifest from './package.json' with { type: 'json' }

await build({
  entryPoints: ['src/main.ts'],
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  external: Object.keys(manifest.dependencies).filter(name => !name.startsWith('@crema/')),
  outfile: 'dist/main.js',
})
