// Each task: files to start from, what is said (one entry per turn), and a check Claude never sees.
import assert from 'node:assert/strict'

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
]
