// Kassenzettel der Handrunde („Il conto") und Plakat am Ende der Partie
import { OPPONENTS, type Stats } from '../app/settings.ts'
import type { HandScore, Level, Player, ScoreLine } from '../game/types.ts'
import { h, svg, type Kid } from './dom.ts'
import { elephant, owl, rooster } from './print/animals.ts'
import { espresso } from './art.ts'
import { circle, coin, stamp, tally, thing, type Print } from './print/things.ts'
import { halftone, INK, place } from './print/tools.ts'
import { button, openSheet } from './sheet.ts'

const LINES: Record<ScoreLine['key'], [string, string]> = {
  carte: ['Carte', 'meiste Karten'], ori: ['Ori', 'meiste Münzen'], settebello: ['Settebello', 'goldene Sieben'], primiera: ['Primiera', 'beste Reihe'],
  scope: ['Scope', 'Tisch leergeräumt'], napola: ['Napola', 'Ori ab dem Ass'], reBello: ['Re bello', 'König der Ori'],
}
const SIDES = [0, 1] as const
/** „Zia Rosalia" passt nicht in eine Zahlenspalte, „Rosalia" schon */
const short = (name: string) => name.split(' ').at(-1)!
const spoken = (text: string) => h('span', { class: 'nurvorlesen' }, text)
const crown = () => svg(`<svg viewBox="0 0 28 24"><path d="M3.500 20.500L1.500 6.500l6.800 5.200L13.800 2l5.700 9.500 7-5.300-2.300 14.300z" fill="${INK.tusche}"/><path d="M5.500 17.200l17-.3" stroke="${INK.papier}" stroke-width="1.800"/></svg>`, 'zeichen-klein')
/** Zeilen, bei denen man die eine Karte hat oder nicht: Zeichen statt Zahl */
const OWN: Partial<Record<ScoreLine['key'], () => SVGSVGElement>> = { settebello: coin, reBello: crown }

/** Zählstriche neben der Zahl, je Fünferbündel eine Reihe. Viele Striche werden kleiner, damit sie auf dem Zettel bleiben */
function strokes(n: number, seed: number) {
  const rows = Math.ceil(n / 5), high = n < 4 ? 0.8 : n < 5 ? 0.68 : Math.min(0.52, 1.3 / rows)
  return h('span', { class: 'konto-striche', style: `--hoch: ${high}` }, ...Array.from({ length: rows }, (_, i) => tally(Math.min(5, n - i * 5), seed + i)))
}
/** Was Punkte bringt, ist eingekringelt. Bei mehreren stehen Zählstriche daneben */
function cell(l: ScoreLine, p: Player, i: number) {
  const v = l.value[p], pts = l.points[p], sign = OWN[l.key], seed = i * 5 + p * 2 + 3
  const what: Kid[] = !sign ? [v] : v ? [sign(), spoken('ja')] : [h('span', { 'aria-hidden': 'true' }, '–'), spoken('nein')]
  const mark = h('span', { class: 'konto-wert' }, ...what)
  return h('td', null, pts ? circle(mark, { seed, grow: [14, 3], always: true }) : mark, pts > 1 ? strokes(pts, seed) : null, pts ? spoken(pts === 1 ? ', 1 Punkt' : `, ${pts} Punkte`) : null)
}

export function openHandResult(host: HTMLElement, o: { score: HandScore; total: [number, number]; target: number; names: [string, string]; again?: boolean }): Promise<void> {
  const [a, b] = o.score.total, [text, whom] = a === b ? [`${a} : ${b}`, 'unentschieden'] : a > b ? [`${a} : ${b}`, 'für dich'] : [`${b} : ${a}`, `für ${o.names[1]}`]
  return new Promise((ok) => {
    const next = button(o.again ? 'Zurück' : 'Weiter', () => s.close(), '', o.again ? undefined : 'zur nächsten Runde')
    const s = openSheet(host, {
      title: 'Il conto', cls: 'konto', focus: next, onClose: () => ok(),
      sub: stamp(h('p', { class: whom === 'für dich' ? null : 'lang' }, h('span', null, `${text} `), h('span', null, whom)), 60),
      body: [
        h('table', null,
          h('thead', null, h('tr', null, h('td', null), ...SIDES.map((p) => h('th', { scope: 'col' }, short(o.names[p]))))),
          h('tbody', null, ...o.score.lines.map((l, i) => {
            const [t, sub] = LINES[l.key] ?? [l.key, '']
            return h('tr', { style: `--i:${i}` }, h('th', { scope: 'row' }, t, h('small', null, sub)), ...SIDES.map((p) => cell(l, p, i)))
          })),
          h('tfoot', null,
            h('tr', null, h('th', { scope: 'row' }, 'Diese Runde'), ...SIDES.map((p) => h('td', null, o.score.total[p]))),
            h('tr', { class: 'konto-stand' }, h('th', { scope: 'row' }, 'Stand', h('small', null, `Ziel ${o.target}`)), ...SIDES.map((p) => h('td', { class: o.total[p] > o.total[p === 0 ? 1 : 0] ? 'vorn' : null }, o.total[p]))))),
      ],
      foot: [next],
    })
  })
}

/** Tischkante auf dem Siegerplakat: Darüber strahlt es, darunter bleibt die Platte ruhig für die Schrift */
const ledge = (w: number, h: number) => [h * 0.81, h * 0.81 - w * 0.07] as const
/** Das Bild auf dem Plakat. Gewonnen: Dein Kaffee groß im Strahlenkranz, das Wappentier des Gegners steht klein daneben und verneigt sich. Verloren: Es steht stolz vor der roten Sonne. */
const scene = (level: Level, won: boolean): Print => ({ w, h: top, id }) => {
  const opts = { body: 'papier', paper: won ? 'petrol' : 'tusche' } as const, f = (v: number) => v.toFixed(1)
  const [code, ratio] = level === 'leicht' ? [rooster({ ...opts, comb: won ? 'rot' : 'tusche' }), 136 / 138] : level === 'mittel' ? [owl(opts), 100 / 142] : [elephant({ ...opts, cloth: won ? 'rot' : 'petrol' }), 184 / 170]
  if (!won) { const tall = Math.min(top * 0.72, (w * 0.62) / ratio), wide = tall * ratio, cx = w / 2, cy = top * 0.46; return `<circle cx="${f(cx + 4)}" cy="${f(cy)}" r="${f(tall * 0.6)}" fill="${INK.rot}"/>` + place(code, cx - wide / 2, cy - tall / 2, wide, tall) }
  const [l, r] = ledge(w, top), edge = (x: number) => l + ((r - l) * x) / w, tall = Math.min(top * 0.8, w * 0.46), wide = (tall * 208) / 176, x = w * 0.43 - wide / 2, cx = x + wide * 0.46, cy = edge(cx) - tall * 0.42, far = w + top
  let rays = ''
  for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.283 + 0.1, b = a + 0.16; rays += `M${f(cx)} ${f(cy)}L${f(cx + Math.cos(a) * far)} ${f(cy + Math.sin(a) * far)}L${f(cx + Math.cos(b) * far)} ${f(cy + Math.sin(b) * far)}Z` }
  const small = tall * (level === 'mittel' ? 0.56 : 0.5), ax = x + wide * 1.02, slim = small * ratio
  return `${halftone(`${id}r`, 'papier', 5.2, 1.5)}<path d="${rays}" fill="url(#${id}r)"/><path d="M-20 ${f(edge(-20))}L${f(w + 20)} ${f(edge(w + 20))}" stroke="${INK.papier}" stroke-width="6"/>`
    + `<g transform="rotate(-3 ${f(cx)} ${f(edge(cx))})">${place(espresso('petrol'), x, edge(cx) - tall + 1, wide, tall)}</g><g transform="rotate(-9 ${f(ax + slim * 0.6)} ${f(edge(ax + slim * 0.6))})">${place(code, ax, edge(ax + slim / 2) - small, slim, small)}</g>`
}
const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`
/** Bilanz in einem Satz, ohne Nullen */
function record(s: Stats) {
  const list: [number, string, string][] = [[s.won, 'Sieg', 'Siege'], [s.lost, 'Niederlage', 'Niederlagen'], [s.scope, 'Scopa', 'Scope'], [s.settebelli, 'Settebello', 'Settebelli']]
  return `Bisher ${list.filter(([n]) => n).map((x) => many(...x)).join(', ')}.${s.bestHand ? ` Beste Runde: ${many(s.bestHand, 'Punkt', 'Punkte')}.` : ''}`
}

export function openMatchResult(host: HTMLElement, o: { winner: Player; score: HandScore; target: number; total: [number, number]; names: [string, string]; stats: Stats }): Promise<'neu' | 'menue'> {
  const won = o.winner === 0, level = (Object.keys(OPPONENTS) as Level[]).find((l) => OPPONENTS[l] === o.names[1]) ?? 'mittel'
  return new Promise((ok) => {
    let choice: 'neu' | 'menue' = 'menue'
    const again = button('Noch eine Partie', () => { choice = 'neu'; s.close() })
    const s = openSheet(host, {
      title: won ? 'Vittoria!' : 'Peccato!', cls: 'plakat', poster: won ? 'petrol' : 'tusche', focus: again, onClose: () => ok(choice),
      art: thing(h('div', { class: 'plakat-bild', 'aria-hidden': 'true' }), { seed: 31, shape: (w, top) => { const [l, r] = ledge(w, top); return won ? `M-12 -7H${w + 12}V${r + 3}L-12 ${l + 3}Z` : `M-9 -9H${w + 9}V${top + 90}H-9Z` }, paper: won ? 'petrol' : 'tusche', print: scene(level, won), line: 0 }),
      body: [
        h('p', { class: 'nurvorlesen' }, `${won ? 'Du gewinnst' : `${o.names[1]} gewinnt`} mit ${o.total[o.winner]} zu ${o.total[won ? 1 : 0]}.`),
        h('div', { class: 'plakat-stand', 'aria-hidden': 'true' }, ...SIDES.map((p) => h('p', { class: p === o.winner ? 'vorn' : null }, h('b', null, o.total[p]), h('span', null, short(o.names[p])))), h('i', null, ':')),
        h('p', { class: 'plakat-satz' }, won ? `${o.names[1]} zahlt den Kaffee.` : 'Diesmal zahlst du den Kaffee.'),
        h('p', { class: 'plakat-bilanz' }, record(o.stats)),
      ],
      foot: [again, button('Il conto', () => void openHandResult(host, { ...o, again: true })), button('Zum Menü', () => s.close())],
    })
  })
}
