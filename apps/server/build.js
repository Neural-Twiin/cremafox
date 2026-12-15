import { cpSync, rmSync } from 'node:fs'
import { build } from 'esbuild'
import { options } from './esbuild.options.js'

await build({ ...options(), entryPoints: ['src/main.ts', 'src/cli.ts'], outdir: 'dist' })

function copyMigrations(src, dest) {
  rmSync(dest, { recursive: true, force: true })
  cpSync(src, dest, { recursive: true })
}
copyMigrations('migrations', 'dist/migrations')
