// Words and pure helpers for the panel: no `$`, so the tests call them directly.
import type { SessionContextBreakdown } from 'claude-code'
import type { Item, Lang, Level, Limit, Use } from '../types'

export const LEVELS: readonly Level[] = ['off', 'light', 'balanced', 'max']

export type Size = 'small' | 'big' | 'huge'

const EN = {
  level: { off: 'Off', light: 'Light', balanced: 'Balanced', max: 'Max' } as Record<Level, string>,
  about: {
    off: 'Off: Thrift only shows the numbers.',
    light: 'Light: shortens only very long output. Almost no risk, but small savings.',
    balanced: 'Balanced: shortens long output and keeps code and replies brief. Claude may sometimes open the saved full output.',
    max: 'Max: shortens sooner and keeps replies very short. Saves the most, but Claude may miss a small detail.',
  } as Record<Level, string>,
  limit: 'Your plan limit',
  used: 'used',
  five: 'Of your 5-hour limit.',
  week: 'This week:',
  chat: 'This chat used',
  tokens: 'tokens',
  cost: 'API-price estimate, not your Pro bill',
  since: 'Tokens counted since Thrift was turned on. The cost covers the whole chat.',
  saved: 'Saved',
  cuts: 'Long outputs shortened:',
  noCuts: 'No long output to shorten yet',
  savingOff: 'Saving is off',
  cold: 'You were away for a while, so your next message costs more: Claude reads this much again at full price:',
  coldEnd: 'For a new task, a new chat is cheaper.',
  ponytail: 'Ponytail is on too. Mixed instructions can confuse Claude, so Thrift leaves out its own writing rules.',
  notes: 'Write notes for a new chat',
  notesAsk:
    'Write short handoff notes so a new chat can continue this work. Include the goal, what is done and checked, what is left, decisions I made, and the key files with their full paths. At most 250 words. Reply with the notes only, and do not use any tools.',
  notesSaved: 'Notes saved. Open a new chat in this project and Thrift will offer them.',
  notesReady: 'Notes from your last chat in this project are ready.',
  useNotes: 'Use them',
  dropNotes: 'Dismiss',
  clear: 'Delete saved outputs',
  cleared: 'Saved outputs deleted',
  notCleared: 'Some saved outputs could not be deleted. Try again in a moment.',
  unused: 'Loaded in your recent chats but never used. Turning these off in settings would make every chat cheaper:',
  update: 'Update',
  release: {
    ready: 'A new Thrift is ready: version',
    working: 'Updating Thrift to version',
    done: 'Updated. A new chat uses version',
    failed: 'The update did not work. The steps to do it by hand are at',
  },
  upToDate: 'Thrift is up to date.',
  checkFailed: 'Thrift could not check for a new version. Try again later, or follow the steps at',
  updatedElsewhere: 'This Thrift gets its updates from the marketplace you installed it from.',
  updatesOn: 'Daily update check: on',
  updatesOff: 'Daily update check: off',
  size: 'Chat size',
  sizes: { small: 'Small', big: 'Getting big', huge: 'Too big' } as Record<Size, string>,
  sizeAbout: { small: 'Messages stay cheap', big: 'Messages cost more', huge: 'Messages cost a lot' } as Record<Size, string>,
  of: 'of',
  noSize: 'Shown after the next message',
  explain: 'Explain:',
  help: {
    limit: 'How much of your Claude plan you have used, as Claude Code reports it. At 100% you wait until it resets.',
    chat: 'Tokens are small pieces of text, a bit shorter than a word. This counts everything Claude has read and written here. Most of it is the same chat being read again, which is cheap.',
    saved: 'It stays at 0 until a very long output is shortened, and that is normal. An estimate. Claude reads the whole chat again at every step, so text Thrift left out is saved again each time. Thrift’s own instructions are taken off. Shorter replies are not counted, because nobody can know how long they would have been.',
    size: 'Claude reads the whole chat again at every step. The longer the chat, the more each message costs.',
  },
  advice: {
    small: '',
    big: 'This chat is getting big. When you finish this task, start the next one in a new chat.',
    huge: 'This chat is very big, so every message costs a lot. Start a new chat for your next task.',
  } as Record<Size, string>,
  details: 'Details',
  paneTitle: 'Thrift details',
  unusedTitle: 'Loaded but not used',
  minimize: 'Minimize',
  open: 'Open',
  other: 'Türkçe',
  kinds: 'Tokens by kind',
  cached: 'Cached (read again, cheap)',
  fresh: 'New (full price)',
  written: 'Written by Claude',
  biggest: 'Biggest items in the chat now',
  noItems: 'Shown after the next message',
  item: {
    claude_code: 'Claude Code’s own instructions and tools',
    mcp: 'MCP servers, loaded at the start',
    skills: 'Skill list, loaded at the start',
    memory_files: 'CLAUDE.md and memory files',
    custom_agents: 'Agent list, loaded at the start',
    calls: 'Code and commands Claude wrote',
    replies: 'Claude’s replies',
    you: 'Your messages',
    attached: 'Reminders and attached files',
    results: 'Results from',
  } as Record<string, string>,
}

const TR: typeof EN = {
  level: { off: 'Kapalı', light: 'Hafif', balanced: 'Dengeli', max: 'En çok' },
  about: {
    off: 'Kapalı: Thrift sadece rakamları gösterir.',
    light: 'Hafif: sadece çok uzun çıktıları kısaltır. Riski çok az, tasarrufu küçük.',
    balanced: 'Dengeli: uzun çıktıları kısaltır, kodu ve yanıtları kısa tutar. Claude bazen kayıtlı tam çıktıyı açabilir.',
    max: 'En çok: daha erken kısaltır, yanıtları çok kısa tutar. En çok bunu tasarruf eder ama Claude küçük bir ayrıntıyı kaçırabilir.',
  },
  limit: 'Plan limitin',
  used: 'kullanıldı',
  five: '5 saatlik limitinden.',
  week: 'Bu hafta:',
  chat: 'Bu sohbetin kullandığı',
  tokens: 'token',
  cost: 'API fiyatıyla tahmin, Pro faturan değil',
  since: 'Token sayımı Thrift açıldığında başladı. Maliyet ise tüm sohbeti kapsar.',
  saved: 'Tasarruf',
  cuts: 'Kısaltılan uzun çıktı:',
  noCuts: 'Henüz kısaltılacak uzun çıktı olmadı',
  savingOff: 'Tasarruf kapalı',
  cold: 'Bir süre ara verdin, bu yüzden sonraki mesajın daha pahalı. Claude tam fiyattan yeniden okuyacak:',
  coldEnd: 'Yeni bir iş için yeni sohbet daha ucuz.',
  ponytail: 'Ponytail de açık. Karışık talimatlar Claude’un kafasını karıştırabilir, bu yüzden Thrift kendi yazım kurallarını eklemiyor.',
  notes: 'Yeni sohbet için not yazdır',
  notesAsk:
    'Yeni bir sohbetin bu işe devam edebilmesi için kısa devir notları yaz. Hedefi, yapılıp kontrol edilenleri, kalanları, verdiğim kararları ve önemli dosyaları tam yollarıyla yaz. En fazla 250 kelime. Sadece notları yaz ve hiçbir araç kullanma.',
  notesSaved: 'Notlar kaydedildi. Bu projede yeni sohbet aç, Thrift notları sana sunacak.',
  notesReady: 'Bu projedeki son sohbetinin notları hazır.',
  useNotes: 'Kullan',
  dropNotes: 'Kapat',
  clear: 'Kayıtlı çıktıları sil',
  cleared: 'Kayıtlı çıktılar silindi',
  notCleared: 'Bazı kayıtlı çıktılar silinemedi. Biraz sonra tekrar dene.',
  unused: 'Son sohbetlerinde yüklendi ama hiç kullanılmadı. Ayarlardan kapatırsan her sohbet ucuzlar:',
  update: 'Güncelle',
  release: {
    ready: 'Yeni Thrift hazır, sürüm',
    working: 'Thrift güncelleniyor, sürüm',
    done: 'Güncellendi. Yeni sohbette kullanılacak sürüm',
    failed: 'Güncelleme olmadı. Elle yapma adımları:',
  },
  upToDate: 'Thrift güncel.',
  checkFailed: 'Thrift yeni sürüm olup olmadığına bakamadı. Sonra tekrar dene ya da şu adımları izle:',
  updatedElsewhere: 'Bu Thrift güncellemelerini kurduğun mağazadan alıyor.',
  updatesOn: 'Günlük güncelleme kontrolü: açık',
  updatesOff: 'Günlük güncelleme kontrolü: kapalı',
  size: 'Sohbet boyutu',
  sizes: { small: 'Küçük', big: 'Büyüyor', huge: 'Çok büyük' },
  sizeAbout: { small: 'Mesajlar ucuz', big: 'Mesajlar pahalanıyor', huge: 'Mesajlar çok pahalı' },
  of: '/',
  noSize: 'Sonraki mesajdan sonra görünür',
  explain: 'Açıkla:',
  help: {
    limit: 'Claude planının ne kadarını kullandığın. Rakam Claude Code’dan gelir. %100 olunca sıfırlanmasını beklersin.',
    chat: 'Token, bir kelimeden biraz kısa metin parçasıdır. Burada Claude’un okuduğu ve yazdığı her şey sayılır. Çoğu aynı sohbetin yeniden okunmasıdır ve bu ucuzdur.',
    saved: 'Çok uzun bir çıktı kısaltılana kadar 0 kalır, bu normaldir. Bir tahmindir. Claude her adımda tüm sohbeti yeniden okur, bu yüzden Thrift’in çıkardığı metin her seferinde yeniden tasarruf olur. Thrift’in kendi talimatları düşülür. Kısalan yanıtlar sayılmaz, çünkü ne kadar uzun olacakları bilinemez.',
    size: 'Claude her adımda tüm sohbeti yeniden okur. Sohbet uzadıkça her mesaj daha pahalıya gelir.',
  },
  advice: {
    small: '',
    big: 'Sohbet büyüyor. Bu iş bitince sıradaki işe yeni sohbette başla.',
    huge: 'Sohbet çok büyük, her mesaj pahalıya geliyor. Sıradaki iş için yeni sohbet aç.',
  },
  details: 'Ayrıntılar',
  paneTitle: 'Thrift ayrıntıları',
  unusedTitle: 'Yüklenen ama kullanılmayanlar',
  minimize: 'Küçült',
  open: 'Aç',
  other: 'English',
  kinds: 'Türüne göre token',
  cached: 'Önbellekten (yeniden okunan, ucuz)',
  fresh: 'Yeni (tam fiyat)',
  written: 'Claude’un yazdığı',
  biggest: 'Sohbette şu an en çok yer tutanlar',
  noItems: 'Sonraki mesajdan sonra görünür',
  item: {
    claude_code: 'Claude Code’un kendi talimatları ve araçları',
    mcp: 'Başta yüklenen MCP sunucuları',
    skills: 'Başta yüklenen beceri listesi',
    memory_files: 'CLAUDE.md ve hafıza dosyaları',
    custom_agents: 'Başta yüklenen ajan listesi',
    calls: 'Claude’un yazdığı kod ve komutlar',
    replies: 'Claude’un yanıtları',
    you: 'Senin mesajların',
    attached: 'Hatırlatmalar ve eklenen dosyalar',
    results: 'Sonuçlar:',
  },
}

export const words = (lang: Lang) => (lang === 'tr' ? TR : EN)

const comma = (s: string, lang: Lang) => (lang === 'tr' ? s.replace('.', ',') : s)

export function tokens(n: number, lang: Lang): string {
  if (n >= 999_950) return comma((n / 1e6).toFixed(1), lang) + 'M'
  return n >= 1000 ? `${Math.round(n / 1000)}k` : String(Math.round(n))
}

export const dollars = (usd: number, lang: Lang) => '$' + comma(usd.toFixed(2), lang)

export const percent = (n: number, lang: Lang) => (lang === 'tr' ? `%${Math.round(n)}` : `${Math.round(n)}%`)

// Measured on real chats: compacting below about 150k tokens saves little or even costs more.
export function sizeOf(size: number, window: number): Size {
  if (size >= Math.min(250_000, window * 0.75)) return 'huge'
  return size >= Math.min(150_000, window * 0.5) ? 'big' : 'small'
}

/** A plan limit the engine reports, or undefined: never guessed. */
export const limitOf = (limits: readonly Limit[], kind: 'five_hour' | 'seven_day') => limits.find(l => l.kind === kind)?.percent

/** The share of what the chat would have used without Thrift. */
export const savedShare = (saved: number, used: number) => (saved > 0 ? (100 * saved) / (saved + used) : 0)

export const TONES = { small: '#2f6fd6', big: '#d9a441', huge: '#db6f5a' } as const

/** Each level's own colour; white text reads on all of them. */
export const LEVEL_COLORS: Record<Level, string> = { off: '#6b6f78', light: '#27805a', balanced: '#2f6fd6', max: '#8a4fd6' }

const FONT = "'Segoe UI Variable Text','Segoe UI',system-ui,sans-serif"

/** The chosen level as a small filled pill, 22 pixels high. */
export function pillSvg(label: string, color: string): { source: string; width: number } {
  const width = Math.round(18 + label.length * 7)
  const source =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="22" viewBox="0 0 ${width} 22">` +
    `<style>@keyframes i{from{opacity:.35}}g{animation:i .25s ease-out}${MOTION}</style>` +
    `<g><rect width="${width}" height="22" rx="11" fill="${color}"/>` +
    `<text x="${width / 2}" y="15.2" text-anchor="middle" font-family="${FONT}" font-size="12" font-weight="600" fill="#fff">${label}</text></g></svg>`
  return { source, width }
}

/** A hairline across the card. */
export const LINE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1" viewBox="0 0 1600 1" preserveAspectRatio="none"><rect width="1600" height="1" fill="#888" opacity=".28"/></svg>'

// An image, so its colours are ones that read on light and dark alike.
const MOTION = '@media (prefers-reduced-motion:reduce){*{animation:none!important}}'

/** A bar that slides from its last value to the new one. Percentages, 0 to 100. */
export function barSvg(to: number, from: number, color: string): string {
  const px = (n: number) => (Math.min(100, Math.max(0, n)) * 2.4).toFixed(1)
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="6" viewBox="0 0 240 6">' +
    `<style>@keyframes g{from{width:${px(from)}px}}.f{animation:g .9s cubic-bezier(.2,.8,.2,1)}${MOTION}</style>` +
    '<rect y="1" width="240" height="4" rx="2" fill="#888" opacity=".28"/>' +
    `<rect class="f" y="1" width="${px(to)}" height="4" rx="2" fill="${color}"/></svg>`
  )
}

/** The dot beside the name: it breathes while Claude works. */
export function dotSvg(isWorking: boolean, color: string): string {
  const pulse = '@keyframes r{from{r:3px;opacity:.7}to{r:7px;opacity:0}}.p{animation:r 1.6s ease-out infinite}'
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 14 14">' +
    (isWorking ? `<style>${pulse}${MOTION}</style><circle class="p" cx="7" cy="7" r="3" fill="${color}"/>` : '') +
    `<circle cx="7" cy="7" r="3.5" fill="${color}"/></svg>`
  )
}

export function itemName(item: Item, lang: Lang): string {
  const name = words(lang).item[item.id] ?? item.id
  return item.name ? `${name} ${item.name}` : name
}

/** The five biggest things in the chat, MCP tools added up per server. */
export function biggest(b: Pick<SessionContextBreakdown, 'categories' | 'messageBreakdown'>): Item[] {
  const sums = new Map<string, Item>()
  const add = (tokens: number, id: string, name?: string) => {
    const key = `${id}:${name ?? ''}`
    sums.set(key, { id, ...(name ? { name } : {}), tokens: (sums.get(key)?.tokens ?? 0) + tokens })
  }
  for (const c of b.categories) {
    if (c.kind !== 'used') continue
    if (c.id === 'system_prompt' || c.id === 'system_tools') add(c.tokens, 'claude_code')
    else if (c.id === 'mcp_tools' || c.id === 'mcp_instructions') add(c.tokens, 'mcp')
    else if (c.id === 'skills' || c.id === 'memory_files' || c.id === 'custom_agents') add(c.tokens, c.id)
  }
  const m = b.messageBreakdown
  if (m) {
    add(m.toolCallTokens, 'calls')
    add(m.assistantMessageTokens, 'replies')
    add(m.userMessageTokens, 'you')
    add(m.attachmentTokens, 'attached')
    for (const t of m.toolCallsByType) {
      const server = t.name.startsWith('mcp__') ? t.name.split('__')[1] : undefined
      add(t.resultTokens, 'results', (server ?? t.name).replace(/_/g, ' '))
    }
  }
  return [...sums.values()].filter(i => i.tokens > 0).sort((x, y) => y.tokens - x.tokens).slice(0, 5)
}

/** A server has to sit unused through this many chats before Thrift mentions it. */
export const ENOUGH_CHATS = 5

export const unusedServers = (use: Use): Item[] =>
  Object.entries(use)
    .filter(([, u]) => u.loaded >= ENOUGH_CHATS && u.used === 0 && u.tokens >= 500)
    .map(([id, u]) => ({ id: id.replace(/_/g, ' '), tokens: u.tokens }))
    .sort((a, b) => b.tokens - a.tokens)
