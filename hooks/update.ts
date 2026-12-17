// Finds a newer Thrift on GitHub and installs it when the person presses Update.
import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'
import type { Release } from '../types'

const SOURCE = 'https://raw.githubusercontent.com/Reanexx/thrift/main/.claude-plugin/plugin.json'
export const HELP = 'github.com/Reanexx/thrift#update'
const DAY = 24 * 60 * 60 * 1000

// register.tsx names the same value: the engine wants each file to name what it reads.
const release = atom({ plugin: 'thrift', key: 'release' } as const, null, { shape: 'release-1' })

const VERSION = /^\d{1,5}\.\d{1,5}\.\d{1,5}$/

/** True when `a` is a later version than `b`. Anything that is not three numbers is never newer. */
export function isNewer(a: string, b: string): boolean {
  if (!VERSION.test(a) || !VERSION.test(b)) return false
  const [x, y] = [a.split('.').map(Number), b.split('.').map(Number)]
  const at = x.findIndex((n, i) => n !== y[i])
  return at >= 0 && x[at]! > y[at]!
}

/**
 * True when Thrift came from another marketplace, such as Anthropic's directory. That one brings its
 * own updates, so Thrift must not look on GitHub or run the updater. Installs sit in cache/<marketplace>/thrift/.
 */
export function isUpdatedElsewhere(root: string): boolean {
  const marketplace = /\/cache\/([^/]+)\/thrift(\/|$)/.exec(root.replace(/\\/g, '/'))?.[1]
  return marketplace !== undefined && marketplace !== 'thrift'
}

const versionIn =(json: string): string => {
  const version = (JSON.parse(json) as { version?: unknown }).version
  return typeof version === 'string' && VERSION.test(version) ? version : ''
}

/**
 * Asks GitHub at most once a day. The request carries nothing about the person or the chat.
 * `isAsked`: the person typed the command, so GitHub is always asked, and no clear answer throws.
 */
export async function checkRelease($: EngineInterface, isAsked = false) {
  if (!isAsked && (await $.env.get('CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC'))) return
  const mine = versionIn(await $.fs.read(`${$.plugin.root}/.claude-plugin/plugin.json`))
  const now = await $.clock.now()
  const last = (await $.store.get('release')) as { version: string; at: number } | undefined
  let version = last?.version ?? ''
  if (isAsked || !last || now - last.at >= DAY) {
    const answer = await $.http.fetch(SOURCE, { timeoutMs: 10_000 })
    if (answer.ok) {
      version = versionIn(answer.text)
      await $.store.set('release', { version, at: now })
    }
    if (isAsked && (!answer.ok || version === '')) throw new Error('GitHub gave no version')
  }
  await update($, release, () => (isNewer(version, mine) ? { version, state: 'ready' as const } : null))
}

/** Where Claude Code's own program is: the desktop app keeps it in a folder and not among the commands. */
async function program($: EngineInterface): Promise<string> {
  const own = await $.env.get('CLAUDE_CODE_EXECPATH')
  if (own) return own
  const data = await $.env.get('APPDATA')
  if (!data) return 'claude'
  const root = `${data.replace(/\\/g, '/')}/Claude/claude-code`
  const list = (path: string) => $.fs.list(path).catch(() => [])
  let best = { path: 'claude', at: 0 }
  for (const version of await list(root)) {
    const inside = `${root}/${version.name}`
    for (const entry of await list(inside)) {
      const files = entry.kind === 'dir' ? (await list(`${inside}/${entry.name}`)).map(f => ({ ...f, path: `${inside}/${entry.name}/${f.name}` })) : [{ ...entry, path: `${inside}/${entry.name}` }]
      for (const f of files) if (f.name === 'claude.exe' && f.mtimeMs > best.at) best = { path: f.path, at: f.mtimeMs }
    }
  }
  return best.path
}

/** Runs Claude Code's own updater. Only ever called from a press or a typed command. */
export async function installRelease($: EngineInterface): Promise<Release['state']> {
  const found = await read($, release)
  if (found === null || found.state === 'working') return found?.state ?? 'done'
  const set = (state: Release['state']) => update($, release, r => (r === null ? r : { ...r, state })).then(() => state)
  await set('working')
  try {
    const claude = await program($)
    for (const args of [['plugin', 'marketplace', 'update', 'thrift'], ['plugin', 'update', 'thrift@thrift']]) {
      const ran = await $.process.run([claude, ...args], { timeoutMs: 120_000 })
      if (ran.exitCode !== 0) return await set('failed')
    }
    return await set('done')
  } catch {
    return await set('failed')
  }
}
