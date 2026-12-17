import { describe, expect, test } from 'claude-code/testing'

import { isNewer, isUpdatedElsewhere } from '../hooks/update'

const PANEL = { plugin: 'thrift', component: 'AbovePrompt', props: { hasSurvey: false, isWorking: false, bodyColumns: 120 } }

async function begin($: any, on: any, opts: { latest?: string; exitCode?: number; updates?: boolean; checkedAt?: number; isOffline?: boolean } = {}) {
  const asked: string[] = []
  const ran: string[][] = []
  const store = new Map<string, unknown>([['prefs', { updates: opts.updates ?? true }]])
  if (opts.checkedAt !== undefined) store.set('release', { version: '0.0.1', at: opts.checkedAt })
  const now = 1_000_000_000_000
  on('command.register', () => ({ value: { command: 'thrift' } }))
  on('command.list', () => ({ value: [] }))
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'CLAUDE_CODE_EXECPATH' ? 'C:/My Apps/claude.exe' : undefined }))
  on('store.get', (_: unknown, e: any) => ({ value: store.get(e.key) }))
  on('store.set', (_: unknown, e: any) => (store.set(e.key, e.value), { value: undefined }))
  on('clock.now', () => ({ value: now }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 400_000, tokens: 1000 }, rateLimits: [], cost: { usd: 1 } } }))
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('fs.read', () => ({ value: '{"version":"0.3.0"}' }))
  on('http.fetch', (_: unknown, e: any) => (asked.push(e.url), { value: { status: opts.isOffline ? 503 : 200, ok: !opts.isOffline, headers: {}, text: JSON.stringify({ version: opts.latest ?? '0.10.0' }) } }))
  on('process.run', (_: unknown, e: any) => (ran.push([...e.argv]), { value: { exitCode: opts.exitCode ?? 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  await $.session.start({ cwd: 'C:/x', surface: 'desktop', isInteractive: true })
  // The check is not awaited by the chat: give it a moment to finish.
  for (let i = 0; i < 200; i++) await Promise.resolve()
  return { asked, ran, ui: await $.ui.mount({ ...PANEL, surface: 'desktop' }) }
}

describe('updates', () => {
  test('versions compare as numbers, and nonsense is never newer', () => {
    expect(isNewer('0.10.0', '0.9.9')).toBe(true)
    expect(isNewer('1.0.0', '1.0.0')).toBe(false)
    expect(isNewer('0.2.9', '0.3.0')).toBe(false)
    expect(isNewer('9.9.9; rm -rf', '0.3.0')).toBe(false)
  })

  test('only an install from another marketplace is updated elsewhere', () => {
    expect(isUpdatedElsewhere('C:\\Users\\a\\.claude\\plugins\\cache\\thrift\\thrift\\0.4.3')).toBe(false)
    expect(isUpdatedElsewhere('C:\\Users\\a\\.claude\\plugins\\cache\\claude-plugins-official\\thrift\\0.4.3')).toBe(true)
    expect(isUpdatedElsewhere('/home/a/.claude/plugins/cache/other/thrift/0.4.3')).toBe(true)
    expect(isUpdatedElsewhere('/home/a/code/thrift')).toBe(false)
  })

  test('a newer version shows a button that runs the updater', async ($: any, on: any) => {
    const { asked, ran, ui } = await begin($, on)
    expect(asked.length).toBe(1)
    expect(ran).toEqual([])
    await ui.press({ key: 'update' })
    expect(ran).toEqual([
      ['C:/My Apps/claude.exe', 'plugin', 'marketplace', 'update', 'thrift'],
      ['C:/My Apps/claude.exe', 'plugin', 'update', 'thrift@thrift'],
    ])
    expect((await $.command.run({ command: 'thrift', args: 'minimize' })).text).toContain('Thrift')
  })

  test('an update that fails says so', async ($: any, on: any) => {
    await begin($, on, { exitCode: 1 })
    expect((await $.command.run({ command: 'thrift', args: 'update' })).text).toContain('github.com/Reanexx/thrift#update')
  })

  test('no button for the same version, and GitHub is asked at most once a day, or never when off', async ($: any, on: any) => {
    const { asked, ui } = await begin($, on, { checkedAt: 1_000_000_000_000 - 60_000 })
    expect(asked).toEqual([])
    expect(await ui.find({ key: 'update' })).toBeFalsy()
  })

  test('switched off, GitHub is never asked', async ($: any, on: any) => {
    expect((await begin($, on, { updates: false })).asked).toEqual([])
  })

  test('a typed command always asks GitHub, and says when that failed', async ($: any, on: any) => {
    const { asked, ran } = await begin($, on, { checkedAt: 1_000_000_000_000 - 60_000 })
    expect((await $.command.run({ command: 'thrift', args: 'update' })).text).toContain('0.10.0')
    expect(asked.length).toBe(1)
    expect(ran.length).toBe(2)
  })

  test('a typed check that fails never says up to date', async ($: any, on: any) => {
    await begin($, on, { checkedAt: 1_000_000_000_000 - 60_000, isOffline: true })
    const { text } = await $.command.run({ command: 'thrift', args: 'update' })
    expect(text).toContain('could not check')
    await $.command.run({ command: 'thrift', args: 'tr' })
    expect((await $.command.run({ command: 'thrift', args: 'update' })).text).toContain('bakamadı')
  })
})
