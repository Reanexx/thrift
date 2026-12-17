// What gets shortened, and how. No `$`, so the tests call it directly.
import type { Level } from '../types'

/** Output longer than this many characters is shortened to about this size. 0: never. */
export const LIMIT: Record<Level, number> = { off: 0, light: 16_000, balanced: 8_000, max: 4_000 }

/** Claude's tokens are about this many characters each, measured on real chats. An estimate. */
export const toTokens = (characters: number) => Math.round(characters / 3.6)

const COMMANDS = new Set(['Bash', 'PowerShell', 'BashOutput', 'TaskOutput'])
// Claude asked for these words themselves: a hole in the middle would only make it ask again.
const READS_FILE =
  /(^|[|;&(\s])(cat(?!\s*(?:>|<<))|sed\s+-n|awk|e?grep|rg|head|tail|less|more|bat|nl|type|Get-Content|gc|Select-String|git\s+(diff|show|blame)|git\s+log\s[^|;&]*?(-p|--patch)|gh\s+pr\s+diff)(\s|$)/i
const SOURCE_TOOL = /read|file|fetch|grep|search|skill|guide|docs|practices|page_text|http_get|instructions/i
// RTK leaves one of these when it has already left something out.
const ALREADY_SHORT = /rtk recall|\[\+\d+ hidden|\[Thrift:/

/** Output of a command, not a file Claude asked to read. */
export const isCommandOutput = (tool: string, command: string) => COMMANDS.has(tool) && !READS_FILE.test(command)

/**
 * What a terminal shows, without what only a terminal needs: colour codes, the earlier states of a
 * progress bar that redraws itself, spaces at line ends and long runs of empty lines.
 */
export const tidy = (text: string) =>
  text
    .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '')
    .replace(/[^\n]*\r(?=[^\n])/g, '')
    .replace(/[ \t]+(?=\r?\n|$)/g, '')
    .replace(/(\r?\n){4,}/g, '\n\n\n')

/** Shown instead of output that is the same as one Claude already has. */
export const SAME = '[Thrift: exactly the same output as an earlier one in this chat, so it is not repeated.]'

/** Only output at least this long is worth a note in its place. */
export const REPEAT = 1_500

/** A short fingerprint of a text, to know a repeat without keeping every output. */
export function fingerprint(text: string) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return `${text.length}:${h >>> 0}`
}

export function canShorten(tool: string, command: string, text: string, isFailed = false): boolean {
  if (ALREADY_SHORT.test(text)) return false
  if (COMMANDS.has(tool)) return !READS_FILE.test(command)
  const name = /^mcp__.+?__(.+)$/.exec(tool)?.[1]
  return !isFailed && name !== undefined && !SOURCE_TOOL.test(name)
}

/** Room for output Claude Code saved itself: it shows only the first lines then, so an error further down is hidden. */
export const PREVIEW = 3_000

/**
 * The file Claude Code saved huge output to. Any command can print this marker, so only a file
 * in Claude Code's own tool-results folder is accepted: no output can make Thrift open another file.
 * `projects`: the folder that holds every project's chats.
 */
export function savedByClaude(text: string, projects: string): string | undefined {
  if (!text.startsWith('<persisted-output>')) return undefined
  const path = /Full output saved to: ([^\r\n]+)/.exec(text)?.[1]?.trim().replace(/\\/g, '/')
  const root = `${projects.replace(/\\/g, '/')}/`
  if (!path || path.includes('..') || !path.toLowerCase().startsWith(root.toLowerCase())) return undefined
  return /\/tool-results\/[^/]+\.txt$/.test(path) ? path : undefined
}

const TROUBLE =
  /error|fail|exception|traceback|fatal|panic|warn|denied|refused|timed? ?out|not found|cannot|can't|unable|invalid|assert|critical|✗|✘|×|❌|hata|uyarı|başarısız|bulunamadı|reddedildi|geçersiz/i
const PIECE = 400

// Lines, with very long ones cut into pieces, so one giant line of JSON can be shortened too.
function pieces(text: string): string[] {
  const out: string[] = []
  for (const line of text.match(/[^\n]*\n|[^\n]+$/g) ?? []) {
    let at = 0
    while (line.length - at > PIECE) {
      // Never cut an emoji or another two-part character in half.
      const code = line.charCodeAt(at + PIECE)
      const end = at + PIECE - (code >= 0xdc00 && code <= 0xdfff ? 1 : 0)
      out.push(line.slice(at, end))
      at = end
    }
    out.push(line.slice(at))
  }
  return out
}

/**
 * Keeps the start, the end, and every line in between that looks like trouble (an identical line at most three times).
 * `after`: how many lines following such a line stay too, for the stack trace of a failure.
 * Undefined when that would not make the text clearly shorter: then the original stays.
 */
export function shorten(text: string, limit: number, after = 1): string | undefined {
  if (limit <= 0 || text.length <= limit * 1.25) return undefined
  const all = pieces(text)
  const keep = new Set<number>()
  let head = 0
  for (let room = limit * 0.4; head < all.length && room >= all[head]!.length; head++) {
    room -= all[head]!.length
    keep.add(head)
  }
  let tail = all.length - 1
  for (let room = limit * 0.6; tail >= head && room >= all[tail]!.length; tail--) {
    room -= all[tail]!.length
    keep.add(tail)
  }
  const seen = new Map<string, number>()
  for (let i = head; i <= tail; i++) {
    if (!TROUBLE.test(all[i]!)) continue
    const same = all[i]!.trim()
    const times = (seen.get(same) ?? 0) + 1
    seen.set(same, times)
    if (times > 3) continue
    for (let j = Math.max(0, i - 1); j <= Math.min(all.length - 1, i + after); j++) keep.add(j)
  }
  let out = ''
  let gap = 0
  const close = () => {
    if (gap > 0) out += `${out === '' || out.endsWith('\n') ? '' : '\n'}[... ${gap} characters left out ...]\n`
    gap = 0
  }
  for (let i = 0; i < all.length; i++) {
    if (!keep.has(i)) {
      gap += all[i]!.length
      continue
    }
    close()
    out += all[i]
  }
  close()
  return out.length <= text.length * 0.7 ? out : undefined
}

export const note = (path: string) =>
  `[Thrift: long output shortened; errors and warnings are kept, identical lines at most three times. Full output: ${path} - search it or read only the part you need.]\n`

// Each line answers a waste seen in real runs: a second search for code next to the first hit, files written
// through the shell (blocked, then written again), the start of a long log read before its end, and a helper
// written again because the file that had it was never opened. Every step reads the whole chat again, so the
// step lines save most.
const TOOLS = `# Thrift
Use few tokens, without lowering quality.
- Before you change a function, search once with one pattern that finds it, the shared data declared in its file and the functions that fill that data, like \`name|^(export )?(const|let) |addName\`. You will need them for the tests too. Do not search again for what you already read or wrote here.
- Make reads, searches and edits that do not depend on each other in one step. Do not reread a file to check an edit that succeeded.
- Write files with the file tools, not the shell.
- For long command output, read its end or errors first.
- Take a new screenshot only after something visible changed, no larger than you need.`

const BALANCED = `${TOOLS}
- Write the smallest change that does the whole job, callers and tests included. Add no feature, option, layer or dependency nobody asked for. Take the first that fully works: the project's own code, the standard library or platform, an installed dependency, new code.
- Before you write a helper (formatting, escaping, parsing), list the project's files and look in those whose names fit. Use what is there.
- Write new code in its shortest clear form. Skip needless conversions and checks that another covers.
- Fix a bug at its cause, in the shared code, not in one caller.
- Risky new logic gets one small test; simple changes need none.
- Mark a shortcut with a known limit: \`shortcut: <limit>, <when to fix it>\`.
- Reply briefly: the result first, then what you left out or did not check, and any risk.
Never save by cutting input checks, error handling, security, accessibility, tests, or anything the user asked for.`

/** What Claude is told, per level. Fixed text, sent once. Light only shortens output. */
export const RULES: Record<Level, string> = {
  off: '',
  light: '',
  balanced: BALANCED,
  max: `${BALANCED}\nFor a big build the need does not justify, suggest a smaller version; build it all if the user insists.\nSay nothing between tool calls unless needed. Keep the final reply to a few sentences.`,
}

/** With Ponytail on: only the tool habits. Ponytail already gives rules for code and replies. */
export const WITH_PONYTAIL = `${TOOLS}\nNever save by cutting anything the user asked for.`
