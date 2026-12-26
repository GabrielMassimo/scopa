// Erzeugt src/assets/ui/korn.webp: eine nahtlose Kachel mit Fehlstellen im Farbauftrag (Papier kommt durch) und Fasern im Papier.
// Sie liegt in src/ui/css/base.css über allem Gedruckten, unter der Schrift. Aufruf: node scripts/make-grain.mjs
import { statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const TILE = 240, SCALE = 2.5, PAPER = '#fbf1da', out = fileURLToPath(new URL('../src/assets/ui/korn.webp', import.meta.url))
let a = 20 // Startwert, gleiche Kachel bei jedem Lauf
const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const n = (v) => +v.toFixed(2)
/** Was über den Rand ragt, kommt gegenüber wieder herein */
const wrapped = (x, y, reach, draw) => { let s = ''; for (const dx of [0, -TILE, TILE]) for (const dy of [0, -TILE, TILE]) { const X = x + dx, Y = y + dy; if (X > -reach && X < TILE + reach && Y > -reach && Y < TILE + reach) s += draw(X, Y) } return s }

let gaps = '', fibres = '', dust = ''
for (let i = 0; i < 300; i++) {
  const size = Math.pow(r(), 5) * 0.75 + 0.22, m = 4 + Math.floor(r() * 3), turn = r() * 6.28, pts = Array.from({ length: m }, (_, q) => { const w = turn + (q / m) * 6.283, l = size * (0.5 + r() * 0.8); return [Math.cos(w) * l * 1.3, Math.sin(w) * l] })
  gaps += wrapped(r() * TILE, r() * TILE, 3, (x, y) => pts.map((p, q) => (q ? 'L' : 'M') + n(x + p[0]) + ' ' + n(y + p[1])).join('') + 'Z')
}
for (let i = 0; i < 26; i++) { const w = r() * 6.28, l = 2 + r() * 6, b = [r() * 2 - 1, r() * 2 - 1]; fibres += wrapped(r() * TILE, r() * TILE, 9, (x, y) => `M${n(x)} ${n(y)}q${n(Math.cos(w) * l * 0.5 + b[0])} ${n(Math.sin(w) * l * 0.5 + b[1])} ${n(Math.cos(w) * l)} ${n(Math.sin(w) * l)}`) }
for (let i = 0; i < 90; i++) dust += `M${n(1 + r() * (TILE - 3))} ${n(r() * TILE)}h${n(0.5 + r() * 0.8)}`

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE * SCALE}" height="${TILE * SCALE}" viewBox="0 0 ${TILE} ${TILE}"><path d="${fibres}" fill="none" stroke="#7a4a1e" stroke-width=".6" opacity=".22"/><path d="${dust}" stroke="#4a2412" stroke-width=".9" opacity=".26"/><path d="${gaps}" fill="${PAPER}"/></svg>`
await sharp(Buffer.from(svg)).webp({ quality: 60, alphaQuality: 70, effort: 6, smartSubsample: true }).toFile(out)
console.log(`korn.webp ${statSync(out).size} Byte, im Bild ${TILE} px breit`)
