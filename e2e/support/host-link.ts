import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'

const LINK_TIMEOUT_MS = 10_000
const SETTLE_MS = 100
const IFA_F_TENTATIVE = 0x40
const IFA_F_DADFAILED = 0x08

export type LinkResult = { waitedMs: number } & (
  | { link: string, reason: null }
  | { link: null, reason: 'not-visible' | 'ipv6-off' }
)

function findPeer(ifindex: string, iflink: string) {
  let names: string[]
  try {
    names = readdirSync('/sys/class/net')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
  // Indexes are namespace-local. Check both directions in the runner's namespace.
  for (const name of names) {
    const path = '/sys/class/net/' + name
    try {
      if (readFileSync(path + '/ifindex', 'utf8').trim() === iflink &&
          readFileSync(path + '/iflink', 'utf8').trim() === ifindex) return name
    } catch (error) {
      // A sibling container can disappear during the scan.
      const code = (error as NodeJS.ErrnoException).code
      if (code !== 'ENOENT' && code !== 'ENODEV') throw error
    }
  }
  return null
}

export async function waitForHostLinkLocal(container: string): Promise<LinkResult> {
  const start = performance.now()
  let link: string | null = null
  let rows: string[] = []
  function remaining() {
    const ms = Math.floor(LINK_TIMEOUT_MS - (performance.now() - start))
    if (ms <= 0) throw new Error(`No ready link-local address within ${LINK_TIMEOUT_MS}ms`)
    return ms
  }
  function skip(reason: 'not-visible' | 'ipv6-off'): LinkResult {
    remaining()
    return { link: null, reason, waitedMs: Math.round(performance.now() - start) }
  }

  try {
    const args = ['exec', container, 'cat', '/sys/class/net/eth0/ifindex', '/sys/class/net/eth0/iflink']
    const output = execFileSync('docker', args, {
      encoding: 'utf8', timeout: remaining(), killSignal: 'SIGKILL',
    })
    const [ifindex, iflink, extra] = output.trim().split(/\s+/)
    const valid = (value: string) => /^[1-9]\d*$/.test(value) && Number(value) <= 0x7fffffff
    if (!ifindex || !iflink || extra || !valid(ifindex) || !valid(iflink)) {
      throw new Error('Invalid eth0 ifindex and iflink: ' + JSON.stringify(output))
    }
    link = findPeer(ifindex, iflink)
    if (!link) return skip('not-visible')

    const table = '/proc/net/if_inet6'
    let addresses: string
    try {
      addresses = readFileSync(table, 'utf8')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return skip('ipv6-off')
      throw error
    }
    const conf = '/proc/sys/net/ipv6/conf/' + link
    if (readFileSync(conf + '/disable_ipv6', 'utf8').trim() === '1' ||
        readFileSync(conf + '/addr_gen_mode', 'utf8').trim() === '1') return skip('ipv6-off')

    while (true) {
      rows = []
      let ready = false
      for (const line of addresses.split('\n')) {
        const [address, index, , , flags, name] = line.trim().split(/\s+/)
        if (name !== link || !address?.startsWith('fe80') || !index || parseInt(index, 16) !== Number(iflink)) continue
        rows.push(line)
        if (!flags || !/^[a-f0-9]+$/i.test(flags)) throw new Error('Invalid IPv6 flags')
        const bits = parseInt(flags, 16)
        if (bits & IFA_F_DADFAILED) throw new Error('IPv6 duplicate address detection failed')
        if (!(bits & IFA_F_TENTATIVE)) ready = true
      }
      const left = remaining()
      if (ready) break
      await delay(Math.min(20, left))
      addresses = readFileSync(table, 'utf8')
    }
    // Give Chromium time to process the address change before the first CSS request.
    await delay(SETTLE_MS)
    return { link, reason: null, waitedMs: Math.round(performance.now() - start) }
  } catch (error) {
    throw new Error(`Container ${container.slice(0, 12)}, veth ${link ?? 'unavailable'}, ` +
      `last matching rows: ${rows.join(', ') || 'none'}: ${error}`, { cause: error })
  }
}
