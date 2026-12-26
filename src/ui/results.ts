// Protokoll der Handrunde („Il conto") und Ergebnis der Partie
import type { Stats } from '../app/settings.ts'
import type { HandScore, Player, ScoreLine } from '../game/types.ts'
import { h } from './dom.ts'
import { button, openSheet } from './sheet.ts'

const LINES: Record<ScoreLine['key'], [string, string]> = {
  carte: ['Carte', 'meiste Karten'], ori: ['Ori', 'meiste Münzen'], settebello: ['Settebello', 'goldene Sieben'], primiera: ['Primiera', 'beste Reihe'],
  scope: ['Scope', 'Tisch leergeräumt'], napola: ['Napola', 'Ori ab dem Ass'], reBello: ['Re bello', 'König der Ori'],
}
/** Links der Gegner, rechts du, wie in der Auszählung */
const SIDES = [1, 0] as const
/** Zeilen, bei denen man die Karte hat oder nicht */
const OWN = new Set<string>(['settebello', 'reBello'])

function cell(l: ScoreLine, p: Player) {
  const v = l.value[p], pts = l.points[p]
  return h('td', { class: pts > 0 ? 'punkt' : null }, h('span', { class: 'wert' }, OWN.has(l.key) ? (v ? 'ja' : '–') : String(v)), h('span', { class: 'plus' }, pts > 0 ? `+${pts}` : ''))
}

export function openHandResult(host: HTMLElement, o: { score: HandScore; total: [number, number]; target: number; names: [string, string]; again?: boolean }): Promise<void> {
  const [a, b] = o.score.total, lead = a === b ? `${a} : ${b}, niemand gewinnt die Runde` : a > b ? `${a} : ${b} für dich` : `${b} : ${a} für ${o.names[1]}`
  return new Promise((ok) => {
    const next = button(o.again ? 'Zurück' : 'Weiter', () => s.close())
    const s = openSheet(host, {
      title: 'Il conto', sub: lead, band: true, cls: 'konto', focus: next, onClose: () => ok(),
      body: [
        h('table', null,
          h('thead', null, h('tr', null, h('td', null), ...SIDES.map((p) => h('th', { scope: 'col' }, o.names[p])))),
          h('tbody', null, ...o.score.lines.map((l, i) => {
            const [t, sub] = LINES[l.key] ?? [l.key, '']
            return h('tr', { style: `--i:${i}` }, h('th', { scope: 'row' }, t, h('small', null, sub)), ...SIDES.map((p) => cell(l, p)))
          })),
          h('tfoot', { style: `--i:${o.score.lines.length}` },
            h('tr', null, h('th', { scope: 'row' }, 'Diese Runde'), ...SIDES.map((p) => h('td', null, `+${o.score.total[p]}`))),
            h('tr', { class: 'stand' }, h('th', { scope: 'row' }, 'Spielstand', h('small', null, `Ziel ${o.target}`)), ...SIDES.map((p) => h('td', { class: o.total[p] > o.total[p === 0 ? 1 : 0] ? 'vorn' : null }, String(o.total[p])))))),
      ],
      foot: [next],
    })
  })
}

export function openMatchResult(host: HTMLElement, o: { winner: Player; score: HandScore; target: number; total: [number, number]; names: [string, string]; stats: Stats }): Promise<'neu' | 'menue'> {
  const won = o.winner === 0, st = o.stats
  return new Promise((ok) => {
    let choice: 'neu' | 'menue' = 'menue'
    const again = button('Neue Partie', () => { choice = 'neu'; s.close() })
    const s = openSheet(host, {
      title: won ? 'Vittoria!' : 'Peccato.', cls: `ende ${won ? 'gewonnen' : 'verloren'}`, focus: again, onClose: () => ok(choice),
      sub: won ? `Du schlägst ${o.names[1]}.` : `${o.names[1]} gewinnt diese Partie.`,
      body: [
        h('div', { class: 'endstand' }, ...SIDES.map((p) => h('p', { class: p === o.winner ? 'vorn' : null }, h('b', null, o.total[p]), h('span', null, o.names[p])))),
        h('p', { class: 'letzte' }, `Letzte Runde\u2002${o.score.total[1]} : ${o.score.total[0]}`, button('Il conto', () => void openHandResult(host, { ...o, again: true }), 'textlink')),
        h('dl', { class: 'bilanzliste' }, ...([['Siege', st.won], ['Niederlagen', st.lost], ['Scope', st.scope], ['Settebelli', st.settebelli], ['Beste Runde', st.bestHand]] as const).map(([t, n]) => h('div', null, h('dt', null, t), h('dd', null, n)))),
      ],
      foot: [again, button('Zum Menü', () => s.close(), 'plakette leise')],
    })
  })
}
