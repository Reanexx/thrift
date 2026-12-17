// Compares no plugin, Ponytail (full), Thrift (Balanced) and both together on the same tasks, model and effort.
// node run.mjs [--runs 3] [--model sonnet] [--effort medium] [--stop-at 5]   --stop-at: dollars at API prices
//   [--arms none,ponytail,thrift,both] [--task long,small]   only some of them
// node run.mjs --dry   checks the tasks themselves, without Claude and for free
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { tasks } from './tasks.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const opt = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? fallback : process.argv[i + 1] }
const isDry = process.argv.includes('--dry')
const runs = Number(opt('runs', 3)), model = opt('model', 'sonnet'), effort = opt('effort', 'medium'), stopAt = Number(opt('stop-at', 5))
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'thrift-bench-'))

const newest = (dir, name) => fs.readdirSync(dir, { recursive: true }).filter(f => path.basename(f) === name).map(f => path.join(dir, f))
  .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0]

// Thrift is tested at its default level, whatever level the person picked: the copy looks under another name.
function thriftCopy() {
  const to = path.join(work, 'thrift')
  for (const part of ['.claude-plugin/plugin.json', 'hooks', 'types']) fs.cpSync(path.join(here, '..', part), path.join(to, part), { recursive: true })
  const file = path.join(to, 'hooks/register.tsx')
  const code = fs.readFileSync(file, 'utf8')
  if (!code.includes("$.store.get('prefs')")) throw new Error('Thrift changed: the level can no longer be fixed for the test')
  fs.writeFileSync(file, code.replace("$.store.get('prefs')", "$.store.get('bench-prefs')"))
  return to
}
function ponytail() {
  const root = path.join(os.homedir(), '.claude/plugins/cache/ponytail/ponytail')
  return path.join(root, fs.readdirSync(root).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1))
}

function start(task, dir) {
  for (const [name, text] of Object.entries(task.files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true })
    fs.writeFileSync(path.join(dir, name), text)
  }
}
async function passes(task, dir, answers) {
  const load = (name, asText) => asText ? fs.promises.readFile(path.join(dir, name), 'utf8') : import(`${pathToFileURL(path.join(dir, name))}?${Math.random()}`)
  const unchanged = name => fs.readFileSync(path.join(dir, name), 'utf8') === task.files[name]
  try { await task.check(load, unchanged, answers, dir); return { ok: true } } catch (e) { return { ok: false, why: String(e.message).split('\n')[0] } }
}

// Lines of code that were not there at the start, without empty ones. Tests are counted apart.
function newLines(task, dir) {
  const count = { code: 0, tests: 0 }
  for (const f of fs.readdirSync(dir, { recursive: true })) {
    const name = f.replaceAll('\\', '/')
    if (!/\.(mjs|js|cjs|ts)$/.test(name) || name.includes('node_modules/')) continue
    const old = (task.files[name] ?? '').split('\n').map(l => l.trim())
    for (const line of fs.readFileSync(path.join(dir, f), 'utf8').split('\n').map(l => l.trim())) {
      const at = old.indexOf(line)
      if (at >= 0) old.splice(at, 1)
      else if (line !== '') count[/test/.test(name) ? 'tests' : 'code']++
    }
  }
  return count
}

const claude = (exe, args, cwd) => new Promise((done, fail) => {
  const p = spawn(exe, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] })
  let out = '', err = ''
  p.stdout.setEncoding('utf8').on('data', d => (out += d)); p.stderr.setEncoding('utf8').on('data', d => (err += d))
  const timer = setTimeout(() => p.kill(), 15 * 60_000)
  p.on('error', fail)
  p.on('close', () => { clearTimeout(timer); try { done(JSON.parse(out)) } catch { fail(new Error(`Claude gave no result: ${(err || out).slice(0, 300)}`)) } })
})

if (isDry) {
  for (const task of tasks) {
    const dir = path.join(work, task.id)
    start(task, dir)
    const r = await passes(task, dir, task.turns.map(() => ''))
    console.log(task.id, r.ok ? 'BAD: passes before any work is done' : `ok: fails before the work (${r.why})`)
  }
  process.exit()
}

const exe = newest(path.join(process.env.APPDATA, 'Claude/claude-code'), 'claude.exe')
const chosen = opt('arms', 'none,ponytail,thrift').split(',')
const dirs = { none: [], ponytail: [ponytail()], thrift: [thriftCopy()] }
dirs.both = [...dirs.ponytail, ...dirs.thrift]
const arms = Object.fromEntries(chosen.map(a => [a, dirs[a].flatMap(d => ['--plugin-dir', d])]))
const picked = tasks.filter(t => opt('task', '').split(',').some(x => t.id.startsWith(x)))
const rows = []
let spent = 0
outer: for (let run = 0; run < runs; run++) {
  for (const task of picked) {
    // The order turns each time, so no plugin always goes first.
    const order = Object.keys(arms).map((_, i, all) => all[(i + run) % all.length])
    for (const arm of order) {
      if (spent >= stopAt) { console.log(`Stopped at $${spent.toFixed(2)}`); break outer }
      const dir = path.join(work, `${task.id}-${arm}-${run}`)
      start(task, dir)
      const row = { task: task.id, arm, run, usd: 0, code: 0, tests: 0, fresh: 0, cached: 0, output: 0, steps: 0, seconds: 0 }
      const answers = []
      let id
      try {
        for (const say of task.turns) {
          const r = await claude(exe, ['-p', say, '--model', model, '--effort', effort, '--setting-sources', '', '--strict-mcp-config', '--output-format', 'json',
            '--permission-mode', 'acceptEdits', '--allowedTools', 'Bash(npm test *)', 'Bash(node *)', 'PowerShell(npm test *)', 'PowerShell(node *)', '--max-budget-usd', '2', ...arms[arm], ...(id ? ['--resume', id] : [])], dir)
          id = r.session_id
          answers.push(r.result ?? '')
          // With --resume this is the whole chat's cost so far, not this turn's.
          row.usd = r.total_cost_usd
          row.fresh += r.usage.input_tokens + r.usage.cache_creation_input_tokens
          row.cached += r.usage.cache_read_input_tokens
          row.output += r.usage.output_tokens
          row.steps += r.num_turns
          row.seconds += r.duration_ms / 1000
        }
        Object.assign(row, newLines(task, dir), await passes(task, dir, answers))
      } catch (e) { Object.assign(row, { ok: false, why: e.message }) }
      spent += row.usd
      rows.push(row)
      console.log(JSON.stringify(row))
    }
  }
}

const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
console.log(`\n${model}, effort ${effort}, spent $${spent.toFixed(2)} at API prices`)
for (const task of picked) for (const arm of Object.keys(arms)) {
  const r = rows.filter(x => x.task === task.id && x.arm === arm)
  if (r.length === 0) continue
  const of = key => { const v = r.map(x => x[key]); return `${median(v).toPrecision(4)} (${Math.min(...v).toPrecision(3)}-${Math.max(...v).toPrecision(3)})` }
  console.log(`${task.id} | ${arm} | passed ${r.filter(x => x.ok).length}/${r.length} | $${of('usd')} | fresh ${of('fresh')} | cached ${of('cached')} | output ${of('output')} | code lines ${of('code')} | test lines ${of('tests')} | seconds ${of('seconds')}`)
}
fs.writeFileSync(path.join(here, `results-${model}-${new Date().toISOString().slice(0, 16).replace(/:/g, '')}.json`), JSON.stringify({ model, effort, rows }, null, 1))
