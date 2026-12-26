// Musterblatt der Druckwerkstatt: alle Teile des Baukastens in allen Zuständen, zugleich Beispiel für ihren Gebrauch.
// `data-zeige` sagt dem Bilderskript, welchen Zustand es erzwingen soll. Von Hand einfach antippen.
import { label } from '../src/ui/art.ts'
import { wordmark } from '../src/ui/print/animals.ts'
import { circle, coin, flap, matches, matchstick, reprint, stamp, striker, tally, tearOff, thing, underline, type ThingOptions } from '../src/ui/print/things.ts'
import { bubble, rule } from '../src/ui/print/tools.ts'
import { h, svg, type Kid } from '../src/ui/dom.ts'
import type { Level } from '../src/game/types.ts'

const LEVELS: Level[] = ['leicht', 'mittel', 'schwer'], NAMES: Record<Level, string> = { leicht: 'Nino', mittel: 'Zia Rosalia', schwer: 'Nonno Turi' }
const app = document.body
const row = (title: string, ...kids: Kid[]) => app.append(h('h2', null, title), h('div', { class: 'zeile' }, ...kids))
const fig = (text: string, el: HTMLElement | SVGElement) => h('figure', null, el, h('figcaption', null, text))
const STATES = [['Ruhe', ''], ['Zeiger darauf', 'hover'], ['gedrückt', 'hover active'], ['Fokus', 'focus focus-visible'], ['gesperrt', '']] as const

/** Ein Knopf in allen Zuständen */
const buttons = (text: string, o: ThingOptions, style = '') => STATES.map(([name, force], i) => fig(name, thing(h('button', { class: 'knopf', type: 'button', disabled: name === 'gesperrt', 'data-zeige': force || null, style }, text), { ...o, seed: o.seed + i })))

row('Knöpfe: geschnitten, Briefmarke, gerissen', ...buttons('Menü', { seed: 4 }, '--dreh: -1.5deg'))
row('', ...buttons('Neue Partie', { seed: 20, edge: 'perf', plate: 'petrol', margin: 7, line: 1.3 }, 'padding: 13px 22px 11px; --dreh: 2deg'))
row('', ...buttons('Hauptsache', { seed: 30, edge: ['cut', 'torn', 'cut', 'torn'], plate: 'rot' }, 'font-size: 34px'))

const ticket = (force: string, disabled = false) => {
  const piece = thing(h('span', { class: 'abschnitt' }, 'Weiterspielen', h('small', null, 'gegen Nonno Turi')), { seed: 8, edge: ['cut', 'perf', 'cut', 'seam'], plate: 'rot' })
  return h('button', { class: 'marke', type: 'button', disabled, 'data-zeige': force || null, onclick: () => void tearOff(piece) }, thing(h('span', { class: 'stand' }, '7:4'), { seed: 9, edge: ['cut', 'seam', 'cut', 'perf'] }), piece)
}
const torn = ticket('')
row('Wertmarke mit Abschnitt', ...STATES.map(([name, force]) => fig(name, ticket(force, name === 'gesperrt'))), fig('abgerissen', torn))

const radio = (group: string, checked: boolean, disabled = false) => h('input', { type: 'radio', class: 'verdeckt', name: group, checked, disabled })
const word = (group: string, text: string, seed: number, checked = false, force = '', disabled = false) => circle(h('label', { class: 'wort', 'data-zeige-innen': force || null }, radio(group, checked, disabled), text), { seed })
row('Wahl: Radio mit Rotstift', h('div', { role: 'radiogroup' }, word('a', 'gemütlich', 1), word('a', 'flott', 2, true), word('a', 'schnell', 3)), h('div', null, word('b', '11', 4, true), word('b', '16', 5), word('b', '21', 6)), h('div', null, word('c', 'ja', 7), word('c', 'nein', 8, true)),
  fig('Fokus', word('d', 'sparsam', 9, true, 'focus focus-visible')), fig('gesperrt', word('e', 'sparsam', 10, false, '', true)),
  fig('Knopf, aria-pressed', circle(thing(h('button', { class: 'knopf', type: 'button', 'aria-pressed': 'true', onclick: (e: Event) => { const b = e.currentTarget as HTMLElement; b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')) } }, 'Asso'), { seed: 12 }), { seed: 11, grow: [-4, -3] })))

const box = (level: Level, group: string, checked: boolean, k: number) => {
  const look = (on: boolean): Partial<ThingOptions> => ({ print: label(level, on), behind: on ? matches(k) : undefined })
  const input = radio(group, checked), el = thing(h('label', { class: `holz ${level}`, style: `--k: ${k}` }, input, h('b', null, NAMES[level]), h('small', null, level)), { seed: 104, depth: 10 * k, front: 'tusche', frontPrint: striker, ...look(checked) })
  // Radios melden nur die neue Wahl, deshalb hört jede Schachtel auf die ganze Gruppe
  app.addEventListener('change', () => reprint(el, look(input.checked)))
  return el
}
row('Zündholzschachteln und Kartenschachtel', ...LEVELS.map((l) => box(l, 'g', l === 'schwer', 1)), box('leicht', 'h', true, 1), box('mittel', 'i', true, 1),
  thing(h('div', { class: 'schachtel' }, h('h1', null, h('span', { class: 'nurvorlesen' }, 'Scopa'), svg(wordmark(), 'schriftzug')), h('p', null, '12 Siege, 9 Niederlagen, 31 Scope')), { seed: 21, depth: 25, plate: 'petrol', margin: 6.5, line: 2, behind: flap }))

const conto = (tear: boolean) => {
  const line = (i: number, a: string, sub: string, l: string, r: string, win: number) => h('tr', { style: `--i: ${i}` }, h('th', { scope: 'row' }, a, h('small', null, sub)), ...[l, r].map((t, q) => h('td', null, q === win ? circle(h('span', null, t), { seed: i * 2 + q, grow: [13, 4], always: true }) : t)))
  const next = thing(h('button', { type: 'button', class: 'weiter', onclick: () => void tearOff(next) }, 'Weiter'), { seed: 53, edge: ['seam', 'cut', 'cut', 'cut'], plate: 'rot' })
  const paper = thing(h('div', { class: 'blattpapier' }, h('h3', null, 'Il conto'), stamp(h('span', { style: '--dreh: 3deg' }, '5 : 2 für dich'), 60), h('table', null, h('tbody', null, line(0, 'Carte', 'meiste Karten', '21', '19', 0), line(1, 'Ori', 'meiste Münzen', '6', '4', 0), line(2, 'Primiera', 'beste Reihe', '72', '78', 1)))),
    { seed: 51, edge: ['saw', 'cut', 'seam', 'cut'], print: ({ w }) => [127, 179, 231].map((y, i) => rule(18, w - 18, y - 46, i)).join('') })
  if (tear) setTimeout(() => void tearOff(next), 60)
  return h('div', { class: 'conto' }, paper, next)
}
row('Kassenzettel mit Abriss', fig('am Stück', conto(false)), fig('Abschnitt abgerissen', conto(true)),
  h('div', { style: 'display: grid; gap: 26px; justify-items: start' },
    thing(h('div', { class: 'knopf' }, 'Tippe eine Karte an.'), { seed: 71, edge: ['cut', 'torn', 'cut', 'torn'], line: 1.2 }),
    h('div', { style: 'padding-left: 50px' }, thing(h('div', { class: 'blase' }, 'Mamma', h('br', null), 'mia!'), { seed: 72, shape: bubble([-42, -14]), line: 2.2 })),
    underline(h('button', { type: 'button', class: 'gross' }, 'Regeln'), { seed: 73, grow: [2, -4] }),
    underline(h('button', { type: 'button', class: 'gross', 'data-zeige': 'focus-visible' }, 'Einstellungen'), { seed: 75, grow: [2, -4], hover: true }),
    // Rote Schrift nur auf Papier: auf dem Marmor reicht der Kontrast nicht
    thing(h('div', { style: 'padding: 14px 20px' }, stamp(h('span', { style: 'color: var(--rot); --dreh: -3deg' }, 'Vincisti'), 62)), { seed: 76, edge: ['cut', 'cut', 'torn', 'cut'] })))

const slider = (value: number, force = '') => { const el = matchstick(h('input', { type: 'range', min: 0, max: 100, step: 5, value, 'aria-label': 'Lautstärke', 'data-zeige': force || null })); el.style.width = '230px'; return el }
row('Zündholzregler', fig('80', slider(80)), fig('45, Fokus', slider(45, 'focus focus-visible')), fig('0, abgebrannt', slider(0)), fig('100', slider(100)))
row('Zeichen', h('span', { class: 'gross' }, tally(1, 2)), h('span', { class: 'gross' }, tally(3, 3)), h('span', { class: 'gross' }, tally(5, 4)), h('span', { class: 'gross' }, tally(8, 5)), h('span', { class: 'gross' }, coin(), ' Settebello'), h('span', { style: 'font-size: 20px' }, coin(), ' klein'))
row('Fließende Größe, gleicher Startwert', ...[90, 150, 240, 420].map((w) => thing(h('div', { class: 'fliess', style: `width: ${w}px` }, `${w} px`), { seed: 5, edge: ['saw', 'cut', 'perf', 'torn'] })))
const night = h('div', { class: 'nacht zeile' }, ...buttons('Menü', { seed: 84, edge: ['cut', 'cut', 'cut', 'perf'] })); app.append(h('h2', null, 'Vor der gemalten Nacht'), night)

Object.assign(window, { tear: () => tearOff(torn.lastElementChild as HTMLElement), fertig: true })
