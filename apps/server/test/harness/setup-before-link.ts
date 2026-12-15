import { existsSync, writeFileSync, unlinkSync } from 'node:fs'
import { run } from '../../src/cli/run'
import { syncPath } from '../../src/storage/files'

const { ACTION, GATE } = process.env
let installed = false
await run({
  beforeLink() {
    if (ACTION === 'kill') process.kill(process.pid, 'SIGKILL')
    if (GATE) {
      writeFileSync(GATE + '.ready', '')
      while (!existsSync(GATE)) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10)
    }
  },
  afterLink() { installed = true },
  fsyncDir(path) {
    if (installed && ACTION === 'sync') throw new Error()
    syncPath(path)
  },
  unlink(path) {
    if (installed && ACTION === 'unlink') throw new Error()
    unlinkSync(path)
  },
})
