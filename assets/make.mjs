// Draws the README banner and the panel preview: node assets/make.mjs
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const out = (name, svg) => fs.writeFileSync(fileURLToPath(new URL(name, import.meta.url)), svg)
const FONT = "font-family=\"'Segoe UI Variable Text','Segoe UI',system-ui,-apple-system,sans-serif\""

// The logo is a picture (logo.png). On its light tile it reads on dark and light pages alike.
const logo = fs.readFileSync(new URL('logo.png', import.meta.url)).toString('base64')

out('banner.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="320" viewBox="0 0 1200 320" role="img" aria-label="Thrift: smaller chats, plain numbers">
<rect width="1200" height="320" rx="24" fill="#17191d"/>
<clipPath id="tile"><rect x="80" y="56" width="208" height="208" rx="46"/></clipPath>
<rect x="80" y="56" width="208" height="208" rx="46" fill="#fff"/>
<image x="80" y="56" width="208" height="208" clip-path="url(#tile)" href="data:image/png;base64,${logo}"/>
<text x="324" y="172" ${FONT} font-size="92" font-weight="650" letter-spacing="-2" fill="#f4f5f7">Thrift</text>
<text x="328" y="222" ${FONT} font-size="30" fill="#a7adb8">See what your Claude Code chat costs, and spend less of it.</text>
</svg>\n`)

// The panel, drawn with example numbers.
const t = (x, y, s, { size = 13, fill = '#a0a6b1', weight = 400, anchor = 'start' } = {}) => `<text x="${x}" y="${y}" ${FONT} font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${s}</text>`
const bright = { size: 15, fill: '#eceef2', weight: 600 }
const bar = (x, share, color) => `<rect x="${x}" y="132" width="216" height="4" rx="2" fill="#888" opacity=".28"/><rect x="${x}" y="132" width="${216 * share}" height="4" rx="2" fill="${color}"/>`
const x = [28, 290, 552, 814]
out('panel.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="1060" height="238" viewBox="0 0 1060 238" role="img" aria-label="Drawing of the Thrift panel with example numbers">
<rect width="1060" height="238" rx="14" fill="#1d2026"/>
<circle cx="34" cy="31" r="4" fill="#2f6fd6"/>${t(48, 36, 'Thrift', bright)}
${t(116, 36, 'Off')}${t(156, 36, 'Light')}<rect x="204" y="20" width="76" height="22" rx="11" fill="#2f6fd6"/>${t(242, 35.5, 'Balanced', { size: 12, fill: '#fff', weight: 600, anchor: 'middle' })}${t(296, 36, 'Max')}
${t(960, 36, 'Details', { anchor: 'end' })}${t(1032, 36, 'Minimize', { anchor: 'end' })}
<rect x="28" y="56" width="1004" height="1" fill="#888" opacity=".28"/>
${t(x[0], 86, 'Your plan limit  ?')}${t(x[0], 112, '34% used', bright)}${bar(x[0], .34, '#2f6fd6')}${t(x[0], 160, 'Of your 5-hour limit. This week: 8%')}
${t(x[1], 86, 'This chat used  ?')}${t(x[1], 112, '1.2M tokens', bright)}${t(x[1], 160, '$0.84 · API-price estimate')}
${t(x[2], 86, 'Saved  ?')}${t(x[2], 112, '96k tokens (7%)', bright)}${bar(x[2], .07, '#2f6fd6')}${t(x[2], 160, 'Long outputs shortened: 4')}
${t(x[3], 86, 'Chat size  ?')}${t(x[3], 112, 'Getting big', { ...bright, fill: '#e0ae52' })}${bar(x[3], .41, '#d9a441')}${t(x[3], 160, 'Messages cost more · 164k of 400k')}
${t(28, 194, 'Balanced: shortens long output and keeps code and replies brief.')}
${t(28, 218, 'This chat is getting big. When you finish this task, start the next one in a new chat.', { fill: '#e0ae52' })}
</svg>\n`)
