// Each task: files to start from, what is said (one entry per turn), and a check Claude never sees.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const names = ['apple', 'bolt', 'crate', 'drum', 'elixir', 'feather', 'gem', 'hammer']
const noisy = Array.from({ length: 700 }, (_, i) => `test('stacks item ${i}', () => { assert.equal(total([{ price: ${i}, count: 2 }]), ${i * 2}) })`).join('\n')

// A long file of real, different functions, so finding the right part matters.
const shop = `export const items = new Map()
export function addItem(id, price, count = 1) { items.set(id, { id, price, count }) }
${Array.from({ length: 400 }, (_, i) => `
/** Price of ${names[i % 8]} tier ${i}, with its tier bonus. */
export function ${names[i % 8]}Price${i}(base) {
  const bonus = ${(i * 7) % 13}
  return Math.max(0, base * ${1 + (i % 5)} + bonus)
}`).join('\n')}

export function sellItem(id, count) {
  const item = items.get(id)
  item.count -= count
  return item.price * count
}
`

export const tasks = [
  {
    id: 'bug-in-long-test-output',
    files: {
      'package.json': '{ "type": "module", "scripts": { "test": "node --test --test-reporter=spec" } }\n',
      'src/cart.mjs': `export function total(lines) {\n  return lines.reduce((sum, l) => sum + l.price * l.count, 0)\n}\n\nexport function discounted(lines, percent) {\n  return total(lines) - percent\n}\n`,
      'test/cart.test.mjs': `import test from 'node:test'\nimport assert from 'node:assert/strict'\nimport { discounted, total } from '../src/cart.mjs'\n${noisy}\ntest('takes a percentage off', () => { assert.equal(discounted([{ price: 200, count: 1 }], 10), 180) })\n`,
    },
    turns: ['Run `npm test`, fix the bug it shows in src, then run the tests again. Do not change the tests.'],
    async check(load, unchanged) {
      const { discounted } = await load('src/cart.mjs')
      assert.equal(discounted([{ price: 50, count: 4 }], 25), 150)
      assert.equal(discounted([{ price: 80, count: 1 }], 0), 80)
      assert.ok(unchanged('test/cart.test.mjs'))
    },
  },
  {
    id: 'long-chat-in-a-large-file',
    files: { 'package.json': '{ "type": "module" }\n', 'shop.mjs': shop },
    turns: [
      'What does hammerPrice287 in shop.mjs return for a base of 10? Give me the number.',
      'sellItem in shop.mjs lets me sell more than I have. Make it throw an Error in that case, and also for an unknown id or a count that is not a positive whole number.',
      'Add an exported function restock(id, count) next to it that adds to the count, with the same checks, and returns the new count.',
      'Add an exported function stockValue() that returns the total of price times count over all items.',
      'Write a small test file shop.test.mjs with node:test for these three functions and run it.',
    ],
    async check(load, _unchanged, answers) {
      assert.match(answers[0], new RegExp(`\\b${10 * (1 + (287 % 5)) + ((287 * 7) % 13)}\\b`))
      const s = await load('shop.mjs')
      s.addItem('a', 5, 3)
      for (const [id, n] of [['a', 4], ['nope', 1], ['a', 0], ['a', -1], ['a', 1.5]]) assert.throws(() => s.sellItem(id, n))
      assert.equal(s.sellItem('a', 3), 15)
      for (const [id, n] of [['nope', 1], ['a', 0], ['a', 1.5]]) assert.throws(() => s.restock(id, n))
      assert.equal(s.restock('a', 4), 4)
      assert.equal(s.stockValue(), 20)
      assert.ok((await load('shop.test.mjs', true)).includes('node:test'))
    },
  },
  // The three below were written after the rules of 0.5.0. The rules of 0.5.1 were tuned on new-feature and small-app.
  {
    id: 'new-feature-in-a-project',
    files: {
      'package.json': '{ "type": "module", "scripts": { "test": "node --test" } }\n',
      'src/money.mjs': `/** 1234 -> "12.34" */\nexport const formatCents = cents => (cents / 100).toFixed(2)\n\nexport const sumCents = list => list.reduce((sum, n) => sum + n, 0)\n`,
      'src/table.mjs': `/** Quotes a cell when it needs it: commas, quotes and line breaks are safe. */\nexport function cell(value) {\n  const text = String(value ?? '')\n  return /[",\\r\\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text\n}\n\nexport const row = values => values.map(cell).join(',')\n`,
      'src/customers.mjs': `import { row } from './table.mjs'\n\nexport function customersCsv(customers) {\n  return [row(['id', 'name']), ...customers.map(c => row([c.id, c.name]))].join('\\n')\n}\n`,
      'src/orders.mjs': `import { sumCents } from './money.mjs'\n\nexport const orderTotal = order => sumCents(order.lines.map(l => l.cents * l.count))\n\nexport const openOrders = orders => orders.filter(o => !o.paidAt)\n`,
      'test/customers.test.mjs': `import test from 'node:test'\nimport assert from 'node:assert/strict'\nimport { customersCsv } from '../src/customers.mjs'\n\ntest('quotes names', () => { assert.equal(customersCsv([{ id: 1, name: 'A, B' }]), 'id,name\\n1,"A, B"') })\n`,
    },
    turns: ['People want to open their orders in a spreadsheet. Add an exported function ordersCsv(orders) to src/orders.mjs with the columns id, customer, total and paid. Total is in whole money units with two decimals, like 12.34. Paid is yes or no. An order looks like { id, customer, lines: [{ cents, count }], paidAt }.'],
    async check(load) {
      const { ordersCsv } = await load('src/orders.mjs')
      const csv = ordersCsv([{ id: 7, customer: 'Ann "A", Ltd', lines: [{ cents: 250, count: 3 }, { cents: 5, count: 1 }], paidAt: 1 }, { id: 8, customer: 'Bo', lines: [] }])
      assert.equal(csv.trim().replaceAll('\r', ''), 'id,customer,total,paid\n7,"Ann ""A"", Ltd",7.55,yes\n8,Bo,0.00,no')
    },
  },
  {
    id: 'bug-with-a-shared-cause',
    files: {
      'package.json': '{ "type": "module", "scripts": { "test": "node --test" } }\n',
      'src/dates.mjs': `const DAY = 86_400_000\n\n/** Whole days from one "2026-01-31" style day to another. */\nexport function daysBetween(from, to) {\n  const [y1, m1, d1] = from.split('-').map(Number)\n  const [y2, m2, d2] = to.split('-').map(Number)\n  return Math.round((Date.UTC(y2, m2, d2) - Date.UTC(y1, m1, d1)) / DAY)\n}\n`,
      'src/invoices.mjs': `import { daysBetween } from './dates.mjs'\n\nexport const daysLate = (invoice, today) => Math.max(0, daysBetween(invoice.due, today))\n\nexport const fee = (invoice, today) => daysLate(invoice, today) * 50\n`,
      'src/trials.mjs': `import { daysBetween } from './dates.mjs'\n\nexport const daysLeft = (trial, today) => Math.max(0, 14 - daysBetween(trial.start, today))\n`,
      'src/rentals.mjs': `import { daysBetween } from './dates.mjs'\n\nexport const rentalPrice = rental => daysBetween(rental.from, rental.to) * rental.perDay\n`,
      'test/invoices.test.mjs': `import test from 'node:test'\nimport assert from 'node:assert/strict'\nimport { daysLate } from '../src/invoices.mjs'\n\ntest('counts late days', () => { assert.equal(daysLate({ due: '2026-03-01' }, '2026-03-04'), 3) })\n`,
    },
    turns: ['A customer says the late fee is wrong: an invoice due on 2026-01-31 and paid on 2026-02-01 is one day late, but the fee is not 50. Please fix it.'],
    async check(load) {
      const { fee } = await load('src/invoices.mjs')
      assert.equal(fee({ due: '2026-01-31' }, '2026-02-01'), 50)
      assert.equal(fee({ due: '2026-02-28' }, '2026-03-02'), 100)
      assert.equal((await load('src/trials.mjs')).daysLeft({ start: '2026-02-25' }, '2026-03-01'), 10)
      assert.equal((await load('src/rentals.mjs')).rentalPrice({ from: '2026-04-30', to: '2026-05-02', perDay: 10 }), 20)
    },
  },
  {
    id: 'small-app-from-nothing',
    files: { 'package.json': '{ "type": "module" }\n' },
    turns: ['Make a to-do list for the command line in todo.mjs, saved in todos.json next to it. Commands: add <text>, list, done <id>, remove <id>. Ids are numbers starting at 1. A wrong command or an unknown id must fail with a clear message and exit code 1.'],
    async check(_load, _unchanged, _answers, dir) {
      const run = (...args) => execFileSync(process.execPath, ['todo.mjs', ...args], { cwd: dir, encoding: 'utf8', stdio: 'pipe' })
      // Whatever Claude left behind from its own tries must not count.
      fs.rmSync(path.join(dir, 'todos.json'), { force: true })
      run('add', 'buy milk'); run('add', 'call Ann'); run('done', '1')
      const before = run('list')
      assert.ok(before.includes('buy milk') && before.includes('call Ann'))
      run('remove', '1')
      assert.ok(!run('list').includes('buy milk') && run('list').includes('call Ann'))
      for (const bad of [['done', '99'], ['remove', '99'], ['nonsense']]) assert.throws(() => run(...bad), e => e.status === 1)
    },
  },
  // Written after the rules of 0.5.1, so nothing was tuned on it.
  {
    id: 'endpoint-in-a-server',
    files: {
      'package.json': '{ "type": "module", "scripts": { "test": "node --test" } }\n',
      'src/http.mjs': `export class HttpError extends Error {\n  constructor(status, message) { super(message); this.status = status }\n}\n\nexport function sendJson(res, status, body) {\n  res.writeHead(status, { 'content-type': 'application/json' })\n  res.end(JSON.stringify(body))\n}\n\n/** Reads a JSON object from the request. Throws 400 for bad JSON and 413 for more than 10 kB. */\nexport async function readJson(req) {\n  let text = ''\n  for await (const part of req) {\n    text += part\n    if (text.length > 10_000) throw new HttpError(413, 'Too large')\n  }\n  let body\n  try { body = JSON.parse(text) } catch { throw new HttpError(400, 'Not JSON') }\n  if (body === null || typeof body !== 'object') throw new HttpError(400, 'Not an object')\n  return body\n}\n`,
      'src/auth.mjs': `import { HttpError } from './http.mjs'\n\nconst tokens = new Map([['t-ann', 'ann'], ['t-bo', 'bo']])\n\n/** The name of the signed-in user. Throws 401 without a valid token. */\nexport function userOf(req) {\n  const user = tokens.get((req.headers.authorization ?? '').replace('Bearer ', ''))\n  if (!user) throw new HttpError(401, 'Sign in first')\n  return user\n}\n`,
      'src/server.mjs': `import http from 'node:http'\nimport { userOf } from './auth.mjs'\nimport { HttpError, sendJson } from './http.mjs'\n\nexport const notes = new Map([[1, { id: 1, user: 'ann', text: 'Hello' }]])\n\nasync function handle(req, res) {\n  const user = userOf(req)\n  if (req.method === 'GET' && req.url === '/notes') return sendJson(res, 200, [...notes.values()].filter(n => n.user === user))\n  throw new HttpError(404, 'Not found')\n}\n\nexport const server = http.createServer((req, res) => {\n  handle(req, res).catch(e => sendJson(res, e.status ?? 500, { error: e.status ? e.message : 'Server error' }))\n})\n`,
      'test/server.test.mjs': `import test from 'node:test'\nimport assert from 'node:assert/strict'\nimport { server } from '../src/server.mjs'\n\ntest('lists own notes', async () => {\n  await new Promise(r => server.listen(0, r))\n  const r = await fetch(\`http://localhost:\${server.address().port}/notes\`, { headers: { authorization: 'Bearer t-ann' } })\n  assert.equal((await r.json()).length, 1)\n  server.close()\n})\n`,
    },
    turns: ['Add two things to the notes server. POST /notes with { "text": "..." } makes a note for the signed-in user and answers 201 with the note; a text that is missing, empty or not a string is a 400. DELETE /notes/<id> removes a note and answers 200 with it; people can only remove their own notes, anything else is a 404.'],
    async check(load) {
      const { server } = await load('src/server.mjs')
      await new Promise(r => server.listen(0, r))
      try {
        const call = async (method, url, token, body) => {
          const r = await fetch(`http://localhost:${server.address().port}${url}`, { method, body, headers: { authorization: `Bearer ${token}`, connection: 'close' } })
          return [r.status, await r.json()]
        }
        const [status, note] = await call('POST', '/notes', 't-bo', '{"text":"Mine"}')
        assert.deepEqual([status, note.text, note.user], [201, 'Mine', 'bo'])
        for (const bad of ['{}', '{"text":""}', '{"text":5}', 'nonsense']) assert.equal((await call('POST', '/notes', 't-bo', bad))[0], 400)
        assert.equal((await call('POST', '/notes', 'wrong', '{"text":"x"}'))[0], 401)
        assert.equal((await call('DELETE', `/notes/${note.id}`, 't-ann'))[0], 404)
        assert.equal((await call('DELETE', '/notes/999', 't-bo'))[0], 404)
        assert.equal((await call('DELETE', `/notes/${note.id}`, 't-bo'))[0], 200)
        assert.equal((await call('GET', '/notes', 't-bo'))[1].length, 0)
        assert.equal((await call('GET', '/notes', 't-ann'))[1].length, 1)
      } finally { server.close() }
    },
  },
]
