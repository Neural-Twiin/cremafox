import { stdin, stderr } from 'node:process'
import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { say, StartupError } from '../i18n'
import { validatePassword } from '../auth/credentials'

async function prompt(code: 'prompt.household' | 'prompt.username' | 'prompt.password') {
  if (!stdin.isTTY) throw new StartupError('cli.usage')
  const hidden = code === 'prompt.password'
  const output = hidden ? new Writable({ write(_chunk, _encoding, done) { done() } }) : stderr
  const rl = createInterface({ input: stdin, output, terminal: true, historySize: 0 })
  const controller = new AbortController()
  rl.once('SIGINT', () => controller.abort())
  rl.once('close', () => controller.abort())
  try {
    stderr.write(say(code) + '\n')
    return await rl.question('', { signal: controller.signal })
  } finally {
    rl.close()
    if (hidden) stderr.write('\n')
  }
}

export async function password(fromStdin: boolean) {
  if (!fromStdin) return validatePassword(await prompt('prompt.password'))
  let input = ''
  stdin.setEncoding('utf8')
  for await (const part of stdin) input += part
  return validatePassword(input.replace(/\r?\n$/, ''))
}

export async function setupInput(household: string | undefined, username: string | undefined, piped: boolean) {
  if (piped && (household === undefined || username === undefined)) throw new StartupError('cli.usage')
  return {
    household: household ?? await prompt('prompt.household'),
    username: username ?? await prompt('prompt.username'),
    password: await password(piped),
  }
}
