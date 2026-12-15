import { run } from '../../src/cli/run'
import { readMigrations } from '../../src/persistence/migrations'
import { startup } from '../../src/persistence/startup'
import { writeFileSync } from 'node:fs'
import { logicalDump } from './snapshot'

await run({
  timeout: 200,
  afterInspect() {
    if (!process.env.WINNER) return
    const db = startup(process.env.DATA_DIR!, readMigrations(process.env.WINNER))!
    writeFileSync(process.env.SNAPSHOT!, JSON.stringify(logicalDump(db.$client)))
    db.$client.close()
  },
})
