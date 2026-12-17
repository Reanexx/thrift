import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, SessionUsage } from 'claude-code'

import type { Count, Facts, Help, Lang, Level, Limit, Live, Notes, Prefs, Saving, Use } from '../types'
import { LIMIT, PREVIEW, REPEAT, RULES, SAME, WITH_PONYTAIL, canShorten, fingerprint, isCommandOutput, note, savedByClaude, shorten, tidy, toTokens } from './save'
import { LEVELS, LEVEL_COLORS, LINE, TONES, barSvg, biggest, dollars, dotSvg, itemName, limitOf, percent, pillSvg, savedShare, sizeOf, tokens, unusedServers, words } from './text'
import { HELP, checkRelease, installRelease } from './update'

const DEFAULTS: Prefs = { level: 'balanced', lang: 'en', minimized: false, updates: true }
const DETAILS = 'thrift-details'
const NOTHING: Saving = { total: 0, perStep: 0, cuts: 0 }
const FACTS: Facts = { told: '', ponytail: false, files: 0, wantsNotes: false, counted: [], unused: [] }
type ToolResult = { tool_use_id: string; is_error?: boolean; content?: string | readonly { type: string; text?: string }[] }
const WEEK = 7 * 24 * 60 * 60 * 1000
const FIVE_HOURS = 5 * 60 * 60 * 1000
const NONE: Count = { cached: 0, fresh: 0, written: 0, partial: false }

const prefs = atom({ plugin: 'thrift', key: 'prefs' } as const, DEFAULTS, { shape: 'prefs-4' })
const count = atom({ plugin: 'thrift', key: 'count' } as const, null, { shape: 'count-1' })
const live = atom({ plugin: 'thrift', key: 'live' } as const, null, { shape: 'live-2' })
const items = atom({ plugin: 'thrift', key: 'items' } as const, [], { shape: 'items-1' })
const release = atom({ plugin: 'thrift', key: 'release' } as const, null, { shape: 'release-1' })
const saving = atom({ plugin: 'thrift', key: 'saving' } as const, NOTHING, { shape: 'saving-1' })
const facts = atom({ plugin: 'thrift', key: 'facts' } as const, FACTS, { shape: 'facts-3' })
const notes = atom({ plugin: 'thrift', key: 'notes' } as const, null, { shape: 'notes-1' })
const help = atom({ plugin: 'thrift', key: 'help' } as const, null, { shape: 'help-1' })

const toLive = (u: Pick<SessionUsage, 'context' | 'cost' | 'rateLimits'>): Live => ({
  window: u.context.window,
  limits: u.rateLimits.map(l => ({ kind: l.kind, percent: l.percentUsed })),
  ...(u.context.tokens === undefined ? {} : { size: u.context.tokens }),
  ...(u.cost === undefined ? {} : { usd: u.cost.usd }),
})

async function choose($: EngineInterface, change: Partial<Prefs>) {
  const next = await update($, prefs, p => ({ ...p, ...change }))
  await $.store.set('prefs', next)
}

// The last write decides whether the facts come back with a resumed chat, so every write goes through here.
const setFacts = ($: EngineInterface, change: (f: Facts) => Facts) => update($, facts, change, { lasts: 'transcript' })

const home = async ($: EngineInterface) => (await $.env.get('USERPROFILE')) ?? (await $.env.get('HOME')) ?? ''

/** The folder of all chats, `<projects>/<project>/<chat>.jsonl`. It moves with CLAUDE_CONFIG_DIR, so the chat's own path tells. */
async function projects($: EngineInterface) {
  const { transcriptPath } = await $.session.info()
  const own = transcriptPath && /^(.+)\/[^/]+\/[^/]+$/.exec(transcriptPath.replace(/\\/g, '/'))?.[1]
  return own || `${(await home($)).replace(/\\/g, '/')}/.claude/projects`
}

/** This chat's own output folder: Claude may already read it, so no permission question comes up. */
async function outputDir($: EngineInterface) {
  const { transcriptPath } = await $.session.info()
  if (!transcriptPath) throw new Error('this chat keeps no files')
  return `${transcriptPath.replace(/\\/g, '/').replace(/\.jsonl$/, '')}/tool-results`
}

/** Every output Thrift saved, in all chats. Claude Code's own files in the same folders are left out. */
async function savedFiles($: EngineInterface) {
  const list = (path: string) => $.fs.list(path).catch(() => [])
  const inside = async (paths: string[]) =>
    (await Promise.all(paths.map(async path => (await list(path)).filter(f => f.kind === 'dir').map(f => `${path}/${f.name}`)))).flat()
  const chats = await inside(await inside([await projects($)]))
  const found = await Promise.all(
    chats.map(async chat => {
      const dir = `${chat}/tool-results`
      return (await list(dir)).filter(f => f.kind === 'file' && /^thrift-[\w-]+\.txt$/.test(f.name)).map(f => ({ path: `${dir}/${f.name}`, at: f.mtimeMs }))
    }),
  )
  return found.flat()
}

/** Deletes saved outputs older than `age` and counts the rest. */
async function clean($: EngineInterface, age: number) {
  const now = await $.clock.now()
  const files = await savedFiles($)
  let left = files.length
  for (const f of files) {
    if (now - f.at < age) continue
    await $.fs.remove(f.path).then(() => left--, () => undefined)
  }
  await setFacts($, f => ({ ...f, files: left }))
  return left
}

// Ponytail gives its own rules for code and replies: Thrift then adds only its tool habits, which Ponytail lacks.
async function seePonytail($: EngineInterface) {
  const isLoaded = (await $.command.list()).some(c => c.plugin === 'ponytail' || c.name.startsWith('ponytail'))
  const level = isLoaded ? await $.fs.read(`${await home($)}/.claude/.ponytail-active`).catch(() => 'off') : 'off'
  const ponytail = level.trim() !== 'off'
  await setFacts($, f => ({ ...f, ponytail }))
}

const rulesFor = (p: Prefs, f: Facts) => (f.ponytail && RULES[p.level] ? WITH_PONYTAIL : RULES[p.level])

/** Counts a server once per chat, as loaded or as used. */
async function countUse($: EngineInterface, kind: 'loaded' | 'used', servers: ReadonlyMap<string, number>) {
  const seen = (await read($, facts)).counted
  const fresh = [...servers].filter(([name]) => !seen.includes(`${kind}:${name}`))
  if (fresh.length === 0) return
  const use: Use = { ...(((await $.store.get('use')) as Use | undefined) ?? {}) }
  for (const [name, size] of fresh) {
    const u = use[name] ?? { loaded: 0, used: 0, tokens: 0 }
    use[name] = { ...u, [kind]: u[kind] + 1, tokens: size || u.tokens }
  }
  await $.store.set('use', use)
  await setFacts($, f => ({ ...f, counted: [...f.counted, ...fresh.map(([name]) => `${kind}:${name}`)], unused: unusedServers(use) }))
}

// A local estimate ("summary"): nothing is sent anywhere.
async function measureItems($: EngineInterface) {
  const { context } = await $.session.usage({ breakdown: 'summary' })
  const list = context.breakdown ? biggest(context.breakdown) : []
  await update($, items, () => list)
  const servers = new Map<string, number>()
  for (const tool of context.breakdown?.mcpTools ?? []) {
    const name = tool.name.split('__')[1]
    if (tool.isLoaded && name) servers.set(name, (servers.get(name) ?? 0) + tool.tokens)
  }
  await countUse($, 'loaded', servers)
}

async function start($: EngineInterface) {
  const saved = (await $.store.get('prefs')) as Partial<Prefs> | undefined
  const level = LEVELS.includes(saved?.level as Level) ? (saved?.level as Level) : DEFAULTS.level
  await update($, prefs, () => ({ level, lang: saved?.lang === 'tr' ? 'tr' : 'en', minimized: saved?.minimized === true, updates: saved?.updates !== false }))
  const usage = await $.session.usage()
  await update($, live, () => toLive(usage))
  await seeLimits($).catch(() => undefined)
  look?.cancel()
  look = $.clock.every(10_000, () => void seeLimits($).catch(() => undefined))
  const begun = (usage.cost?.usd ?? 0) > 0
  await update($, count, c => c ?? { ...NONE, partial: begun }, { lasts: 'transcript' })
  await seePonytail($).catch(() => undefined)
  // Not awaited: many chats to look through must not hold this one up.
  void clean($, WEEK).catch(() => undefined)
  await setFacts($, f => ({ ...f, wantsNotes: false }))
  await findNotes($).catch(() => undefined)
  await measureItems($).catch(() => undefined)
  // Not awaited: a slow network must not hold the chat up.
  if (saved?.updates !== false) void checkRelease($).catch(() => undefined)
}

/** Each project has its own notes, so one cannot overwrite another's. */
const notesKey = async ($: EngineInterface) => `notes:${await $.session.root()}`

/** Notes the last chat of this project left for this one. */
async function findNotes($: EngineInterface) {
  const left = (await $.store.get(await notesKey($))) as Notes | undefined
  const isMine = left && left.from !== (await $.session.id()) && (await $.clock.now()) - left.at < WEEK
  await update($, notes, () => (isMine ? left : null))
}

let timer: { cancel: () => void } | undefined

// Says so once the chat has left the cache: from then on the next message rereads it at full price.
async function watchCache($: EngineInterface) {
  const cache = (await $.session.usage()).promptCache
  timer?.cancel()
  timer = undefined
  const left = cache?.expiresAt === undefined ? 0 : cache.expiresAt - (await $.clock.now())
  const cold = cache?.recacheTokens
  const show = (value: number | undefined) => update($, live, l => (l === null || l.cold === value ? l : { ...l, cold: value }))
  if (left > 0) {
    await show(undefined)
    timer = $.clock.after(left + 1000, () => void watchCache($).catch(() => undefined))
  } else await show(cold)
}

// Claude Code tells a chat only what that chat's own last reply reported. The limit belongs to the whole
// account, so the chats share the newest reading and each looks for it every few seconds.
async function shareLimits($: EngineInterface, reported: SessionUsage['rateLimits']) {
  const now = await $.clock.now()
  const limits: Limit[] = reported.map(l => ({ kind: l.kind, percent: l.percentUsed, until: Date.parse(l.resetsAt ?? '') || now + FIVE_HOURS }))
  await $.store.set('limits', limits)
}

async function seeLimits($: EngineInterface) {
  const shared = (await $.store.get('limits')) as Limit[] | undefined
  if (!shared) return
  const now = await $.clock.now()
  const limits = shared.filter(l => (l.until ?? 0) > now)
  await update($, live, l =>
    l === null || JSON.stringify(l.limits) === JSON.stringify(limits) ? l : { ...l, limits, before: { size: l.before?.size ?? l.size ?? 0, limits: l.limits } },
  )
}

let look: { cancel: () => void } | undefined

async function askForNotes($: EngineInterface) {
  const w = words((await read($, prefs)).lang)
  // It resolves as the prompt enters, after any reply still being written: only the next reply is the notes.
  const sent = await $.prompt.submit({ text: w.notesAsk, asUser: true, consent: w.notes })
  if (sent.drop === undefined) await setFacts($, f => ({ ...f, wantsNotes: true }))
}

export const register: Register = on => {
  // The command behind each running call, so a file Claude asked to read is left whole.
  const commands = new Map<string, string>()
  // Fingerprints of the command outputs each chat (or helper) already has. Emptied by a compaction.
  const outputs = new Map<string, Set<string>>()

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'thrift',
      description: 'Set the Thrift level or language, or minimize its panel',
      argumentHint: '[off|light|balanced|max|en|tr|details|minimize|update]',
      immediate: true,
    })
    await start($)
    return next(e)
  }).catch(($, e, next) => next(e))

  on('command.run', { command: 'thrift' }, async ($, e) => {
    const arg = e.args.trim().toLowerCase()
    if (LEVELS.includes(arg as Level)) await choose($, { level: arg as Level })
    else if (arg === 'en' || arg === 'tr') await choose($, { lang: arg as Lang })
    else if (arg === 'details') await $.ui.open({ id: DETAILS, title: words((await read($, prefs)).lang).paneTitle })
    else if (arg === 'minimize') await choose($, { minimized: !(await read($, prefs)).minimized })
    else if (arg === 'update') {
      const w = words((await read($, prefs)).lang)
      const isChecked = await checkRelease($, true).then(() => true, () => false)
      if (!isChecked) return { text: `${w.checkFailed} ${HELP}`, isTextDisplayOnly: true }
      const found = await read($, release)
      if (found === null) return { text: w.upToDate, isTextDisplayOnly: true }
      const state = await installRelease($)
      return { text: `${w.release[state]} ${state === 'failed' ? HELP : found.version}`, isTextDisplayOnly: true }
    } else if (arg !== '') return { text: 'Use: /thrift off, light, balanced, max, en, tr, details, minimize or update', isTextDisplayOnly: true }
    const p = await read($, prefs)
    const w = words(p.lang)
    return { text: `Thrift. ${w.about[p.level]}`, isTextDisplayOnly: true }
  })

  on('session.measure', async ($, e, next) => {
    // Without a reply the figures are this chat's old ones: another chat may have newer ones.
    const isReply = e.changed.some(unit => unit !== 'promptCache')
    if (isReply && e.rateLimits.length > 0) await shareLimits($, e.rateLimits).catch(() => undefined)
    await update($, live, l => ({ ...toLive(e), ...(isReply || l === null ? {} : { limits: l.limits }), ...(l === null ? {} : { before: { size: l.size ?? 0, limits: l.limits } }) }))
    if (e.changed.includes('promptCache')) await watchCache($)
    return next(e)
  }).catch(($, e, next) => next(e))

  on('tool.call', async ($, e, next) => {
    const input = e as { tool: string; tool_use_id: string; command?: unknown }
    if (typeof input.command === 'string') commands.set(input.tool_use_id, input.command)
    const server = /^mcp__(.+?)__/.exec(input.tool)?.[1]
    if (server) await countUse($, 'used', new Map([[server, 0]])).catch(() => undefined)
    return next(e)
  }).catch(($, e, next) => next(e))

  // Every tool result passes here once, before Claude has seen it, so the cache stays whole.
  on('session.append', { door: 'tool-result' }, async ($, e, next) => {
    const limit = LIMIT[(await read($, prefs)).level]
    const tool = e.origin.kind === 'tool' ? e.origin.tool : ''
    let removed = 0
    let cuts = 0
    let written = 0
    const content: (typeof e.message.content)[number][] = []
    for (const one of e.message.content) {
      if (one.type !== 'tool_result') {
        content.push(one)
        continue
      }
      const block = one as unknown as ToolResult
      const id = block.tool_use_id
      const command = commands.get(id) ?? ''
      commands.delete(id)
      const parts = typeof block.content === 'string' ? [{ type: 'text', text: block.content }] : (block.content ?? [])
      const raw = parts.map(p => (p.type === 'text' ? (p.text ?? '') : '')).join('\n')
      const isCommand = isCommandOutput(tool, command) && parts.every(p => p.type === 'text')
      const text = isCommand ? tidy(raw) : raw
      const rest = parts.filter(p => p.type !== 'text')
      const swap = (shown: string) => {
        removed += toTokens(raw.length - shown.length)
        cuts += 1
        content.push({ ...one, content: [{ type: 'text', text: shown }, ...rest] })
      }
      if (isCommand && !block.is_error && text.length >= REPEAT) {
        const seenHere = outputs.get(e.agentId ?? '') ?? new Set<string>()
        outputs.set(e.agentId ?? '', seenHere)
        const print = fingerprint(text)
        if (seenHere.has(print)) {
          swap(SAME)
          continue
        }
        seenHere.add(print)
      }
      const mayShorten = limit > 0 && canShorten(tool, command, text, block.is_error)
      const after = block.is_error ? 12 : 1
      const own = mayShorten ? savedByClaude(text, await projects($)) : undefined
      const short = !mayShorten ? undefined : own ? shorten(await $.fs.read(own), PREVIEW, after) : shorten(text, limit, after)
      if (short === undefined) {
        if (raw.length - text.length >= 40) swap(text)
        else content.push(one)
        continue
      }
      const path = own ?? `${await outputDir($)}/thrift-${id.replace(/[^\w-]/g, '_')}.txt`
      if (own === undefined) {
        await $.fs.write(path, text)
        written += 1
      }
      swap(note(path) + short)
    }
    if (cuts === 0) return next(e)
    const result = await next({ ...e, message: { ...e.message, content } })
    const isMain = e.agentId === undefined
    // A helper's chat is read again too, but only the first reading is counted.
    await update($, saving, s => ({ total: s.total + (isMain ? 0 : removed), perStep: s.perStep + (isMain ? removed : 0), cuts: s.cuts + cuts }), { lasts: 'transcript' })
    await setFacts($, f => ({ ...f, files: f.files + written }))
    return result
  }).catch(($, e, next) => next(e))

  // A compaction replaces the shortened texts, so they stop saving, and the rules, so they are sent again.
  on('session.append', { door: 'compaction' }, async ($, e, next) => {
    outputs.delete(e.agentId ?? '')
    if (e.agentId === undefined) {
      await update($, saving, s => ({ ...s, perStep: 0 }), { lasts: 'transcript' })
      await setFacts($, f => ({ ...f, told: '' }))
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  // One request to the model, a subagent's too: its tokens are part of what the chat used.
  on('turn.step', async function* ($, e, next) {
    const step = yield* next(e)
    const u = step.usage
    if (u) {
      try {
        await update(
          $,
          count,
          c => {
            const b = c ?? NONE
            return {
              ...b,
              cached: b.cached + u.cache_read_input_tokens,
              fresh: b.fresh + u.input_tokens + u.cache_creation_input_tokens,
              written: b.written + u.output_tokens,
            }
          },
          { lasts: 'transcript' },
        )
        if (e.agentId === undefined) {
          const own = toTokens((await read($, facts)).told.length)
          await update($, saving, s => ({ ...s, total: s.total + s.perStep - own }), { lasts: 'transcript' })
        }
      } catch {
        // A figure that could not be written must never stop the reply.
      }
    }
    return step
  })

  // The rules go once, beside a message, and again when they change. In the system prompt they would cost
  // every first chat about 28k tokens: it would no longer match the cache all chats share.
  on('prompt.submit', async ($, e, next) => {
    await seePonytail($).catch(() => undefined)
    const f = await read($, facts)
    const text = rulesFor(await read($, prefs), f)
    if (f.told === text) return next(e)
    const now = f.told === '' ? text : text === '' ? 'Ignore the earlier Thrift rules from here on.' : `These rules replace any earlier Thrift rules.\n${text}`
    const result = await next({ ...e, context: [...(e.context ?? []), now] })
    // A message another plugin stopped never reached Claude, and neither did the rules.
    if (result.drop === undefined) await setFacts($, x => ({ ...x, told: text }))
    return result
  }).catch(($, e, next) => next(e))

  on('turn.complete', async ($, e, next) => {
    if (e.agentId !== undefined) return next(e)
    if ((await read($, facts)).wantsNotes) {
      await setFacts($, f => ({ ...f, wantsNotes: false }))
      if (!e.isAborted && e.answer.trim() !== '') {
        const left: Notes = { text: e.answer.trim(), from: await $.session.id(), at: await $.clock.now() }
        await $.store.set(await notesKey($), left)
        $.ui.toast(words((await read($, prefs)).lang).notesSaved)
      }
    }
    await measureItems($)
    return next(e)
  }).catch(($, e, next) => next(e))

  // /clear goes on as a new chat, with no session.start.
  on('session.end', async ($, e, next) => {
    if (e.reason === 'clear') {
      await update($, count, () => NONE, { lasts: 'transcript' })
      await update($, items, () => [])
      await update($, saving, () => NOTHING, { lasts: 'transcript' })
      await setFacts($, f => ({ ...FACTS, ponytail: f.ponytail, files: f.files, unused: f.unused }))
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const now = await read($, live)
    if (e.props.hasSurvey || now === null) return next(e)

    const { Box, Button, Text } = $.ui.resolve(e)
    const p = await read($, prefs)
    const c = (await read($, count)) ?? NONE
    const w = words(p.lang)
    const size = now.size === undefined ? undefined : sizeOf(now.size, now.window)
    const five = limitOf(now.limits, 'five_hour')
    const week = limitOf(now.limits, 'seven_day')
    const used = c.cached + c.fresh + c.written
    const s = await read($, saving)
    const f = await read($, facts)
    const kept = Math.max(0, s.total)
    const share = percent(savedShare(kept, used), p.lang)
    const columns = e.props.bodyColumns
    const found = await read($, release)
    const showRelease = () =>
      found === null ? null : (
        <Box flexDirection="row" flexWrap="wrap" alignItems="center" columnGap={2}>
          <Text size="footnote">
            {w.release[found.state]} {found.state === 'failed' ? HELP : found.version}
          </Text>
          {found.state === 'ready' && <Button key="update" label={w.update} variant="primary" onPress={() => installRelease($)} />}
        </Box>
      )
    const textTone = size === 'huge' ? 'error' : size === 'big' ? 'warning' : undefined

    // The terminal has no drawings: it gets a bar of characters and a plain dot.
    const bar = (to: number, from: number, color: string, alt: string) => {
      if (e.surface === 'terminal') {
        const full = Math.round(Math.min(100, Math.max(0, to)) / 5)
        return <Text color={color}>{'━'.repeat(full)}<Text dimColor>{'─'.repeat(20 - full)}</Text></Text>
      }
      const { Svg } = $.ui.resolve(e)
      return <Svg source={barSvg(to, from, color)} alt={alt} />
    }
    const dot = () => {
      if (e.surface === 'terminal') return <Text color="suggestion">●</Text>
      const { Svg } = $.ui.resolve(e)
      return <Svg source={dotSvg(e.props.isWorking, LEVEL_COLORS[p.level])} alt="" width={14} height={14} />
    }
    const limitTone = (n: number) => (n >= 90 ? TONES.huge : n >= 70 ? TONES.big : TONES.small)

    const isPlain = e.surface === 'terminal'
    // A bordered Box gets extra height on the desktop, so a quiet button is bare text.
    const quiet = (key: string, label: string, onPress: () => Promise<unknown>, name = label) => (
      <Button key={key} plain label={name} onPress={onPress}>
        <Box paddingX={1}>
          <Text size="footnote" dimColor>{label}</Text>
        </Box>
      </Button>
    )
    const levelButton = (level: Level) => {
      const label = w.level[level]
      const press = () => choose($, { level })
      if (level !== p.level) return quiet(`level-${level}`, label, press)
      if (e.surface !== 'desktop') return <Button key={`level-${level}`} variant="primary" label={label} onPress={press} />
      const { Svg } = $.ui.resolve(e)
      const { source, width } = pillSvg(label, LEVEL_COLORS[level])
      return (
        <Button key={`level-${level}`} plain label={label} onPress={press}>
          <Svg source={source} alt={label} width={width} height={22} />
        </Button>
      )
    }
    const line = () => {
      if (e.surface === 'terminal') return <Text dimColor wrap="clip">{'─'.repeat(Math.max(1, columns))}</Text>
      const { Svg } = $.ui.resolve(e)
      return <Svg source={LINE} alt="" height={1} />
    }
    const space = isPlain ? {} : ({ paddingX: 1, paddingY: 'sm' } as const)

    // No padding, body-size text and a native button: the same height as other plugins' rows.
    if (p.minimized) {
      return (
        <Box flexDirection="row" flexWrap="wrap" alignItems="center" gap={2}>
          <Box flexDirection="row" alignItems="center" gap={1}>
            {dot()}
            <Text weight="semibold">Thrift</Text>
          </Box>
          {five !== undefined && <Text dimColor>{w.limit} {percent(five, p.lang)}</Text>}
          <Text dimColor>{w.saved} {tokens(kept, p.lang)} ({share})</Text>
          {size !== undefined && (
            <Text dimColor>
              {w.size}: <Text color={textTone}>{w.sizes[size]}</Text>
            </Text>
          )}
          <Box flexGrow={1} />
          {found?.state === 'ready' && <Button key="update" plain label={w.update} onPress={() => installRelease($)} />}
          <Button key="minimize" plain label={w.open} onPress={() => choose($, { minimized: false })} />
        </Box>
      )
    }

    const open = await read($, help)
    const advice = size === undefined ? '' : w.advice[size]
    const waiting = await read($, notes)
    const isCold = now.cold !== undefined && now.cold >= 100_000
    const dropNotes = async () => {
      await update($, notes, () => null)
      await $.store.delete(await notesKey($))
    }
    const useNotes = async () => {
      if (waiting) await $.prompt.fill({ text: waiting.text })
      await dropNotes()
    }
    const ask = (id: Help) => update($, help, h => (h === id ? null : id))
    const cards = five === undefined ? 3 : 4
    const isOneColumn = columns < 48
    // Side by side when there is room, then two by two, then one under another.
    const cardWidth = isOneColumn ? '100%' : columns < 96 ? '45%' : cards === 4 ? '22%' : '30%'
    const card = (id: Help, title: string, value: string, under: string, meter?: { to: number; from: number; color: string }, color?: string) => (
      <Box key={`card-${id}`} flexDirection="column" width={cardWidth} flexGrow={1}>
        <Box flexDirection="row" alignItems="center">
          <Text dimColor size="footnote">{title}</Text>
          {quiet(`help-${id}`, '?', () => ask(id), `${w.explain} ${title}`)}
        </Box>
        <Text weight="semibold" tabular color={color}>{value}</Text>
        {meter && bar(meter.to, meter.from, meter.color, `${title}: ${value}`)}
        <Text dimColor size="footnote">{under}</Text>
      </Box>
    )
    return (
      <Box flexDirection="column" gap="sm" {...space}>
        <Box flexDirection="row" flexWrap="wrap" alignItems="center" justifyContent="space-between" columnGap={2}>
          <Box flexDirection="row" flexWrap="wrap" alignItems="center" columnGap={2}>
            <Box flexDirection="row" alignItems="center" gap={1}>
              {dot()}
              <Text weight="semibold">Thrift</Text>
            </Box>
            <Box flexDirection="row" alignItems="center">
              {LEVELS.map(levelButton)}
            </Box>
          </Box>
          <Box flexDirection="row">
            {quiet('details', w.details, () => $.ui.open({ id: DETAILS, title: w.paneTitle }))}
            {quiet('minimize', w.minimize, () => choose($, { minimized: true }))}
          </Box>
        </Box>
        {line()}

        <Box flexDirection="row" flexWrap="wrap" columnGap={3} rowGap="sm">
          {five !== undefined &&
            card(
              'limit',
              w.limit,
              `${percent(five, p.lang)} ${w.used}`,
              week === undefined ? w.five : `${w.five} ${w.week} ${percent(week, p.lang)}`,
              { to: five, from: now.before ? (limitOf(now.before.limits, 'five_hour') ?? 0) : 0, color: limitTone(five) },
            )}
          {card('chat', w.chat, `${tokens(used, p.lang)} ${w.tokens}`, now.usd === undefined ? '' : `${dollars(now.usd, p.lang)} · ${w.cost}`)}
          {card('saved', w.saved, `${tokens(kept, p.lang)} ${w.tokens} (${share})`, p.level === 'off' ? w.savingOff : s.cuts === 0 ? w.noCuts : `${w.cuts} ${s.cuts}`, { to: savedShare(kept, used), from: 0, color: TONES.small })}
          {now.size === undefined || size === undefined
            ? card('size', w.size, '…', w.noSize)
            : card(
                'size',
                w.size,
                w.sizes[size],
                `${w.sizeAbout[size]} · ${tokens(now.size, p.lang)} ${w.of} ${tokens(now.window, p.lang)}`,
                { to: (100 * now.size) / now.window, from: (100 * (now.before?.size ?? 0)) / now.window, color: TONES[size] },
                textTone,
              )}
        </Box>

        <Text dimColor size="footnote">{w.about[p.level]}</Text>
        {open !== null && <Text size="footnote">{w.help[open]}</Text>}
        {showRelease()}
        {waiting !== null && (
          <Box flexDirection="row" flexWrap="wrap" alignItems="center" columnGap={2}>
            <Text size="footnote">{w.notesReady}</Text>
            <Button key="use-notes" label={w.useNotes} variant="primary" onPress={useNotes} />
            {quiet('drop-notes', w.dropNotes, dropNotes)}
          </Box>
        )}
        {isCold ? (
          <Text color="warning" size="footnote">
            {w.cold} {tokens(now.cold ?? 0, p.lang)}. {w.coldEnd}
          </Text>
        ) : (
          advice !== '' && <Text color={textTone} size="footnote">{advice}</Text>
        )}
        {(isCold || advice !== '') && !e.props.isWorking && used > 0 && (
          <Box flexDirection="row">
            <Button key="notes" label={w.notes} onPress={() => askForNotes($)} />
          </Box>
        )}
        {f.ponytail && p.level !== 'off' && <Text dimColor size="footnote">{w.ponytail}</Text>}
      </Box>
    )
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'Pane', requestId: DETAILS }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    const p = await read($, prefs)
    const c = (await read($, count)) ?? NONE
    const f = await read($, facts)
    const list = await read($, items)
    const w = words(p.lang)
    const clear = async () => {
      $.ui.toast((await clean($, 0)) === 0 ? w.cleared : w.notCleared)
    }
    const row = (name: string, value: string) => (
      <Box flexDirection="row" justifyContent="space-between" gap={2}>
        <Text>{name}</Text>
        <Text dimColor tabular>{value}</Text>
      </Box>
    )
    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="column" gap="xs">
          <Text weight="semibold">{w.kinds}</Text>
          {row(w.cached, tokens(c.cached, p.lang))}
          {row(w.fresh, tokens(c.fresh, p.lang))}
          {row(w.written, tokens(c.written, p.lang))}
          {c.partial && <Text dimColor size="footnote">{w.since}</Text>}
        </Box>
        <Box flexDirection="column" gap="xs">
          <Text weight="semibold">{w.biggest}</Text>
          {list.length === 0 && <Text dimColor>{w.noItems}</Text>}
          {list.map(i => row(itemName(i, p.lang), tokens(i.tokens, p.lang)))}
        </Box>
        {f.unused.length > 0 && (
          <Box flexDirection="column" gap="xs">
            <Text weight="semibold">{w.unusedTitle}</Text>
            <Text dimColor size="footnote">{w.unused}</Text>
            {f.unused.map(i => row(i.id, tokens(i.tokens, p.lang)))}
          </Box>
        )}
        <Box flexDirection="row" flexWrap="wrap" gap={1}>
          <Button key="notes" label={w.notes} onPress={() => askForNotes($)} />
          {f.files > 0 && <Button key="clear" label={`${w.clear} (${f.files})`} onPress={clear} />}
          <Button key="updates" label={p.updates ? w.updatesOn : w.updatesOff} onPress={() => choose($, { updates: !p.updates })} />
          <Button key="language" label={w.other} onPress={() => choose($, { lang: p.lang === 'tr' ? 'en' : 'tr' })} />
        </Box>
      </Box>
    )
  })
}
