import { readMigrations } from '../../src/persistence/migrations'
import { startup } from '../../src/persistence/startup'

startup(process.env.DATA_DIR!, readMigrations(), {
  onOpenReadWrite(db) {
    db.function('crema_test_kill', () => process.kill(process.pid, 'SIGKILL'))
  },
})
