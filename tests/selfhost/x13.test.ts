import { expect, test } from 'vitest'
import { signIn } from './support/api'
import { docker, project } from './support/project'

// Mirrors both operator guides. B1 uses Install (setup via stdin). B2–B4 use
// Upgrade and Troubleshooting. B5 follows Manual restore 1–5 in order.
// shortcut: commands are mirrored by hand, revisit if M3 replaces manual restore
function schema(image: string) {
  const version = docker('run', '--rm', image, 'crema', '--version')
  console.log(image, version)
  expect(version).toMatch(/ schema \d+$/)
  return Number(version.split(' ').at(-1))
}

test('X13 B1–B5 rollback, refusal and manual recovery on one named volume', async () => {
  const { X13_PREVIOUS_IMAGE: previous, X13_PR_IMAGE: current, X13_FAIL_IMAGE: fail, X13_PASS_IMAGE: pass } = process.env
  if (!previous || !current || !fail || !pass) throw new Error('Set all four X13 image tags (AGENTS.md §4)')
  const prev = schema(previous)
  const next = schema(pass)
  expect(schema(current)).toBe(prev)
  expect(next).toBe(prev + 1)
  expect(schema(fail)).toBe(next)
  const p = await project(previous, 'x13')
  const { compose, selectImage } = p
  const run = (...args: string[]) => compose('run', '--rm', 'crema', ...args)
  const checksum = () => run('sha256sum', '/data/crema.sqlite')
  function inspect(path: string) {
    return JSON.parse(run('node', '-e', `
      const db = require('/app/server/node_modules/better-sqlite3')(process.argv[1], { readonly: true })
      console.log(JSON.stringify({
        integrity: db.pragma('integrity_check', { simple: true }),
        schema: db.prepare('SELECT max(version) FROM schema_migrations').pluck().get(),
        shots: db.prepare('SELECT id FROM shots ORDER BY seq').pluck().all()
      }))
      db.close()
    `, path))
  }
  function refused(code: string) {
    compose('up', '-d')
    const id = compose('ps', '-a', '-q', 'crema')
    expect(docker('wait', id)).toMatch(/^[1-9]\d*$/)
    const logs = compose('logs', 'crema')
    expect(logs).toContain('[' + code + ']')
    console.log(logs)
    return logs
  }
  function backup(logs: string, code: string) {
    const line = logs.split('\n').find(line => line.includes('[' + code + ']'))
    const path = line?.match(/\/data\/backups\/crema-schema\d+-before-[\w.+-]+\.sqlite/)?.[0]
    if (!path?.includes('crema-schema' + prev + '-before-')) throw new Error('Missing backup path in ' + logs)
    run('test', '-f', path)
    return path
  }
  async function start(personId?: string) {
    compose('up', '-d')
    await expect.poll(() => compose('ps', 'crema'), { timeout: 90_000, interval: 1000 }).toContain('(healthy)')
    const health = compose('exec', 'crema', 'node', '-e',
      "fetch('http://127.0.0.1:3000/healthz').then(r=>r.text()).then(console.log)")
    expect(JSON.parse(health)).toEqual({ status: 'ok' })
    return signIn(p, personId)
  }
  try {
    // B1
    p.setup()
    const initial = await start()
    const { personId } = initial
    const gear = await initial.equipment()
    const s1 = await initial.record(gear, 'S1')
    await initial.promote(s1)
    await initial.verify(gear.bagId, s1)
    compose('stop')

    // B2
    selectImage(fail)
    const failed = backup(refused('migration.failed'), 'migration.failed')
    selectImage(previous)
    const rolledBack = await start(personId)
    await rolledBack.verify(gear.bagId, s1)
    const s2 = await rolledBack.record(gear, 'S2')
    compose('stop')

    // B3
    selectImage(pass)
    const upgraded = await start(personId)
    const saved = backup(compose('logs', 'crema'), 'backup.saved')
    expect(inspect(saved)).toEqual({ integrity: 'ok', schema: prev, shots: [s1, s2] })
    await upgraded.verify(gear.bagId, s1, s2)
    const s3 = await upgraded.record(gear, 'S3')
    compose('stop')

    // B4
    const before = checksum()
    selectImage(previous)
    const logs = refused('db.schema_newer')
    expect(logs).toContain(`Database schema ${next} exceeds image schema ${prev}`)
    expect(logs).toContain('docs/architecture.md §3 Manual restore')
    expect(checksum()).toBe(before)

    // B5.1 Stop.
    compose('stop')
    // B5.2 Choose by the UTC timestamp suffix, independent of app version.
    const target = schema(previous)
    const chosen = run('ls', '-1', '/data/backups').split('\n')
      .filter(file => file.startsWith('crema-schema' + target + '-before-') && /-\d{8}T\d{9}Z\.sqlite$/.test(file))
      .sort((a, b) => a.split('-').at(-1)!.localeCompare(b.split('-').at(-1)!)).at(-1)
    const path = '/data/backups/' + chosen
    console.log('B5 selected', path, 'B3', saved, 'B2', failed)
    expect(path).toBe(saved)
    expect(path).not.toBe(failed)
    // B5.3 Move all existing files aside.
    run('sh', '-ec', 'd="/data/replaced-$(date -u +%Y%m%dT%H%M%SZ)"; mkdir "$d"; for f in crema.sqlite crema.sqlite-wal crema.sqlite-shm crema.sqlite-journal; do if [ -e "/data/$f" ]; then mv "/data/$f" "$d/"; fi; done')
    // B5.4 Copy the selected backup.
    run('cp', path, '/data/crema.sqlite')
    // B5.5 Select the matching image, start and check health.
    selectImage(previous)
    const restored = await start(personId)
    await restored.verify(gear.bagId, s1, s2)
    const folders = run('ls', '-1', '/data').split('\n').filter(name => name.startsWith('replaced-'))
    expect(folders).toHaveLength(1)
    expect(inspect('/data/' + folders[0] + '/crema.sqlite')).toEqual({
      integrity: 'ok', schema: next, shots: [s1, s2, s3],
    })
  } finally { p.close() }
})
