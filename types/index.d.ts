export type Level = 'off' | 'light' | 'balanced' | 'max'
export type Lang = 'en' | 'tr'
export type Help = 'limit' | 'chat' | 'saved' | 'size'

/** What the person chose. Kept across chats in the store. */
export type Prefs = { level: Level; lang: Lang; minimized: boolean; updates: boolean }

/** Tokens counted in this chat. `partial`: Thrift was turned on after the chat had begun. */
export type Count = { cached: number; fresh: number; written: number; partial: boolean }

/** `until`: when the window resets, in milliseconds. After that the figure says nothing. */
export type Limit = { kind: string; percent: number; until?: number }

/** The engine's own figures, as last measured. `before`: the previous ones, where the bars start moving from. */
export type Live = { size?: number; window: number; usd?: number; limits: Limit[]; cold?: number; before?: { size: number; limits: Limit[] } }

/** What shortening saved here. `perStep`: tokens Claude no longer reads again at each step. */
export type Saving = { total: number; perStep: number; cuts: number }

/** A newer Thrift, and how far installing it has come. */
export type Release = { version: string; state: 'ready' | 'working' | 'done' | 'failed' }

/** Notes written for the next chat of the same project. */
export type Notes = { text: string; from: string; at: number }

/** How often each MCP server was loaded and used, counted once per chat. Kept across chats. */
export type Use = Record<string, { loaded: number; used: number; tokens: number }>

/** Small facts about this chat. `told`: the rules Claude was last given. */
export type Facts = { told: string; ponytail: boolean; files: number; wantsNotes: boolean; counted: string[]; unused: Item[] }

/** One thing that takes room in the chat. `name` fills in a tool or server name. */
export type Item = { id: string; name?: string; tokens: number }

declare module 'claude-code' {
  interface PluginState {
    thrift: {
      prefs: Shaped<Prefs>
      count: Shaped<Count | null>
      live: Shaped<Live | null>
      items: Shaped<Item[]>
      help: Shaped<Help | null>
      release: Shaped<Release | null>
      saving: Shaped<Saving>
      facts: Shaped<Facts>
      notes: Shaped<Notes | null>
    }
  }
}
