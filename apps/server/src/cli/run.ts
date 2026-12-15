import { parseArgs } from 'node:util'
import { report, say, StartupError } from '../i18n'
import { readMigrations } from '../persistence/migrations'
import { runStorageChecks } from '../storage/checks'
import { APP_VERSION } from '../version'
import { setup, type SetupHooks } from './setup'
import { resetPassword, type ResetHooks } from './reset-password'

export async function run(hooks: SetupHooks & ResetHooks = {}) {
  try {
    const [command, ...args] = process.argv.slice(2)
    if (!args.length && command === '--help') return console.log(say('cli.usage'))
    if (!args.length && command === '--version') {
      return console.log(`crema-fox ${APP_VERSION} schema ${readMigrations().length}`)
    }
    if (command !== 'setup' && command !== 'reset-password') throw new StartupError('cli.usage')
    let flags
    try {
      flags = parseArgs({ args, options: {
        household: { type: 'string' }, username: { type: 'string' }, 'password-stdin': { type: 'boolean' },
      } }).values
    } catch { throw new StartupError('cli.usage') }
    const piped = flags['password-stdin'] ?? false
    if (command === 'reset-password' && (flags.household !== undefined || flags.username !== undefined)) {
      throw new StartupError('cli.usage')
    }
    const dir = runStorageChecks()
    const set = readMigrations()
    if (command === 'setup') await setup(dir, set, [flags.household, flags.username, piped], hooks)
    else await resetPassword(dir, set, piped, hooks)
  } catch (error) {
    report(error, 'cli.failed')
  }
}
