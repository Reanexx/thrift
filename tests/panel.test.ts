import { describe, expect, test } from 'claude-code/testing'

import { biggest, dollars, barSvg, itemName, limitOf, LEVEL_COLORS, pillSvg, savedShare, sizeOf, tokens } from '../hooks/text'

const usage = (size: number | undefined, usd = 5.74) => ({
  startedAt: 0,
  context: { window: 400_000, ...(size === undefined ? {} : { tokens: size }) },
  rateLimits: [
    { kind: 'five_hour', percentUsed: 14 },
    { kind: 'seven_day', percentUsed: 2 },
  ],
  cost: { usd },
})

const band = (bodyColumns = 110, isWorking = false) =>
  ({
    plugin: 'thrift',
    component: 'AbovePrompt',
    requestId: 'band',
    props: {
      hasSurvey: false,
      isCollapsed: false,
      isWorking,
      maxRows: 30,
      bodyColumns,
      scroll: { offset: 0, bodyRows: 30 },
      view: {},
    },
  }) as const

const PANE = {
  plugin: 'thrift',
  component: 'Pane',
  requestId: 'thrift-details',
  props: { title: 'Thrift', isFocused: false, bodyColumns: 40, placement: 'dock', scroll: { offset: 0, bodyRows: 20 }, view: {} },
} as const

// Nothing sits beneath the plugin in a test: these stand for the engine.
async function begin($: any, on: any, size: number | undefined, stored?: unknown) {
  const store = new Map<string, unknown>(stored === undefined ? [] : [['prefs', stored]])
  on('command.register', () => ({ value: { command: 'thrift' } }))
  on('store.get', (_: unknown, e: any) => ({ value: store.get(e.key) }))
  on('store.set', (_: unknown, e: any) => {
    store.set(e.key, e.value)
    return { value: undefined }
  })
  on('session.usage', () => ({ value: usage(size) }))
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('turn.complete', () => ({}))
  await $.session.start({ cwd: 'C:/My Games/Ay Işığı', surface: 'desktop', isInteractive: true })
  return store
}

describe('words and numbers', () => {
  test('numbers read well in both languages', () => {
    expect(tokens(0, 'en')).toBe('0')
    expect(tokens(999_960, 'en')).toBe('1.0M')
    expect(tokens(785_200_000, 'tr')).toBe('785,2M')
    expect(dollars(321.1, 'tr')).toBe('$321,10')
  })

  test('chat size follows the window', () => {
    expect(sizeOf(90_000, 400_000)).toBe('small')
    expect(sizeOf(160_000, 400_000)).toBe('big')
    expect(sizeOf(260_000, 1_000_000)).toBe('huge')
    expect(sizeOf(110_000, 200_000)).toBe('big')
  })

  test('plan limits are shown only when the engine reports them', () => {
    expect(limitOf([{ kind: 'spend_limit', percent: 5 }], 'five_hour')).toBeUndefined()
    expect(limitOf([{ kind: 'five_hour', percent: 14.4 }], 'five_hour')).toBe(14.4)
  })

  test('the saved share and the bars stay within 0 and 100', () => {
    expect(savedShare(0, 0)).toBe(0)
    expect(savedShare(25, 75)).toBe(25)
    expect(barSvg(140, -5, '#fff')).toContain('width="240.0"')
    expect(barSvg(140, -5, '#fff')).toContain('width:0.0px')
  })

  test('each level has its own colour and its name fits the pill', () => {
    expect(new Set(Object.values(LEVEL_COLORS)).size).toBe(4)
    expect(pillSvg('Balanced', LEVEL_COLORS.balanced).source).toContain(LEVEL_COLORS.balanced)
    expect(pillSvg('Balanced', '#000').width).toBeGreaterThan(pillSvg('Off', '#000').width)
  })

  test('the biggest items add MCP tools up per server', () => {
    const list = biggest({
      categories: [
        { id: 'mcp_tools', name: 'MCP tools', tokens: 20, color: '', isDeferred: false, kind: 'used' },
        { id: 'free_space', name: 'Free', tokens: 999, color: '', isDeferred: false, kind: 'free' },
      ],
      messageBreakdown: {
        toolCallTokens: 5, toolResultTokens: 90, attachmentTokens: 0, assistantMessageTokens: 1, userMessageTokens: 1,
        redirectedContextTokens: 0, unattributedTokens: 0, attachmentsByType: [],
        toolCallsByType: [
          { name: 'mcp__Roblox_Studio__a', callTokens: 1, resultTokens: 30 },
          { name: 'mcp__Roblox_Studio__b', callTokens: 1, resultTokens: 40 },
          { name: 'Bash', callTokens: 1, resultTokens: 20 },
        ],
      },
    })
    expect(list[0]).toEqual({ id: 'results', name: 'Roblox Studio', tokens: 70 })
    expect(itemName(list[0]!, 'tr')).toBe('Sonuçlar: Roblox Studio')
    expect(list.length).toBe(5)
  })
})

describe('the panel', () => {
  test('shows real figures, wide and narrow, on every surface', async ($, on) => {
    await begin($, on, 168_000)
    for (const surface of ['desktop', 'terminal', 'vscode', 'mobile'] as const) {
      for (const columns of [110, 40]) {
        const ui = await $.ui.mount({ ...band(columns), surface })
        expect((await ui.find({ type: 'Text', text: /5\.74/ }))?.text).toContain('not your Pro bill')
        expect(await ui.find({ type: 'Text', text: /This week: 2%/ })).toBeDefined()
        expect(await ui.find({ type: 'Text', text: /getting big/ })).toBeDefined()
        expect((await ui.find({ type: 'Text', text: /^0 tokens \(/ }))?.text).toBe('0 tokens (0%)')
        expect(await ui.find({ key: 'compact' })).toBeUndefined()
        await ui.unmount()
      }
    }
  })

  test('levels and language switch and are remembered', async ($, on) => {
    const opened: unknown[] = []
    on('ui.open', (_, e) => {
      opened.push(e.id)
      return { value: { isPlaced: true as const } }
    })
    const store = await begin($, on, 90_000)
    const ui = await $.ui.mount({ ...band(), surface: 'desktop' })
    await ui.press({ key: 'level-max' })
    await ui.press({ key: 'details' })
    expect(opened).toEqual(['thrift-details'])
    const pane = await $.ui.mount({ ...PANE, surface: 'desktop' })
    await pane.press({ key: 'language' })
    await pane.unmount()
    expect(store.get('prefs')).toEqual({ level: 'max', lang: 'tr', minimized: false, updates: true })
    expect(await ui.find({ type: 'Text', text: /Bu sohbet/ })).toBeDefined()
    await ui.press({ key: 'help-size' })
    expect(await ui.find({ type: 'Text', text: /her adımda tüm sohbeti/ })).toBeDefined()
    await ui.unmount()
  })

  test('minimize leaves one row, is remembered, and opens again', async ($, on) => {
    const store = await begin($, on, 300_000)
    for (const surface of ['desktop', 'terminal'] as const) {
      const ui = await $.ui.mount({ ...band(40, true), surface })
      await ui.press({ key: 'minimize' })
      expect(store.get('prefs')).toEqual({ level: 'balanced', lang: 'en', minimized: true, updates: true })
      expect(await ui.find({ key: 'level-max' })).toBeUndefined()
      expect(await ui.find({ type: 'Text', text: /Saved 0 \(0%\)/ })).toBeDefined()
      await ui.press({ key: 'minimize' })
      expect(await ui.find({ key: 'level-max' })).toBeDefined()
      await ui.unmount()
    }
  })

  test('unknown saved choices fall back to the defaults', async ($, on) => {
    await begin($, on, undefined, { level: 'bogus', lang: 7 })
    const ui = await $.ui.mount({ ...band(), surface: 'desktop' })
    expect(await ui.find({ type: 'Text', text: /Shown after the next message/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /This chat/ })).toBeDefined()
    await ui.unmount()
  })
})
