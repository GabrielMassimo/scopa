// Startbildschirm: Kartenschachtel, Zündholzschachteln und Wertmarken liegen auf dem Marmortisch, der Gewählte sitzt gegenüber
import { loadGame, type Stats } from '../app/settings.ts'
import type { Level } from '../game/types.ts'
import { hasServer } from '../net/address.ts'
import { loadTable } from '../net/remote.ts'
import { airmail, crest, label } from './art.ts'
import { h, sound, svg } from './dom.ts'
import { placeCard } from './place.ts'
import { wordmark } from './print/animals.ts'
import { flap, matches, reprint, striker, tearOff, thing, underline, type Print, type ThingOptions } from './print/things.ts'
import type { SettingsAccess } from './settings.ts'
import { button, openSheet } from './sheet.ts'

const LEVELS: Level[] = ['leicht', 'mittel', 'schwer']
const NAMES: Record<Level, string> = { leicht: 'Nino', mittel: 'Zia Rosalia', schwer: 'Nonno Turi' }
const WORDS: Record<Level, string> = {
  leicht: 'Spielt drauflos und vergisst gern was.',
  mittel: 'Passt auf und verschenkt selten etwas.',
  schwer: 'Merkt sich jede Karte und rechnet mit.',
}
const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`

/** Lade mit Zündhölzern: Bei der liegenden Schachtel schaut sie rechts heraus, bei der stehenden oben */
const tray = (level: Level): Print => (f) => `<g class="lade${level === 'mittel' ? ' hoch' : ''}">${level === 'mittel' ? `<g transform="rotate(-90)">${matches(f.w / 118)({ ...f, w: 0, h: f.w })}</g>` : matches(f.w / 150)(f)}</g>`
const look = (level: Level, chosen: boolean): Partial<ThingOptions> => ({ print: label(level, chosen), behind: chosen ? tray(level) : undefined })

export class Menu {
  readonly el = h('section', { class: 'start', 'aria-label': 'Startbildschirm', inert: true })
  /** Letzte Wahl kam von der Tastatur */
  byKeyboard = false
  private host: HTMLElement
  private a: SettingsAccess
  private open: { rules(): void; settings(): void; about(): void }
  private card: HTMLElement
  constructor(host: HTMLElement, a: SettingsAccess, open: Menu['open']) { this.host = host; this.a = a; this.open = open; this.card = placeCard(host, a) }

  ask(o: { resume: boolean; stats: Stats }): Promise<'neu' | 'weiter' | 'zuzweit'> {
    return new Promise((ok) => {
      const { level, rules } = this.a.get(), saved = o.resume ? loadGame() : null, at = saved?.match.score.join('\u00a0:\u00a0')
      const go = async (v: 'neu' | 'weiter' | 'zuzweit', piece?: HTMLElement) => {
        if (this.el.inert) return
        this.byKeyboard = !!document.querySelector('button:focus-visible'); this.el.inert = true
        if (piece) await tearOff(piece)
        this.hide(); ok(v)
      }
      const fresh = () => {
        if (!saved) return
        const s = openSheet(this.host, {
          title: 'Neu anfangen?', cls: 'klein', closable: true,
          body: [h('p', null, `Dein Spiel gegen ${NAMES[saved.level]} steht ${at}. Es geht dann verloren.`)],
          foot: [button('Neu anfangen', () => { s.close(); void go('neu') }), button('Abbrechen', () => s.close())],
        })
      }

      // Kartenschachtel, auf der Seite die Bilanz
      const st = o.stats, played = st.won + st.lost > 0
      const facts = played ? [many(st.won, 'Sieg', 'Siege'), many(st.lost, 'Niederlage', 'Niederlagen'), many(st.scope, 'Scopa', 'Scope')].join(', ') : '40 carte siciliane'
      const pack = thing(h('header', { class: 'schachtel' }, h('h1', null, h('span', { class: 'nurvorlesen' }, 'Scopa'), svg(wordmark())), h('p', null, facts)), { seed: 21, depth: 0.2, plate: 'petrol', margin: 6, line: 2, behind: flap })

      // Hauptmarke: links der Stand oder das Ziel, rechts der rote Abschnitt. Im Aufbau steht der Abschnitt vorn, damit er zuerst vorgelesen wird
      const against = h('small', null, ''), first = saved ? 'Weiterspielen' : played ? 'Neue Partie' : 'Spielen'
      const piece = thing(h('span', { class: 'abschnitt' }, h('b', null, first), ' ', against), { seed: 8, edge: ['cut', 'perf', 'cut', 'seam'], plate: 'rot', ...(saved ? {} : { print: crest(level) }) })
      const stub = thing(h('span', { class: 'stand', 'data-ziffern': saved?.match.score.join('').length }, ...(at ? [at] : [h('small', null, 'bis'), ' ', String(rules.target)])), { seed: 9, edge: ['cut', 'seam', 'cut', 'perf'] })
      const main = h('button', { type: 'button', class: 'marke', onclick: () => { sound('uiTap'); stub.toggleAttribute('data-los', true); void go(saved ? 'weiter' : 'neu', piece) } }, piece, stub)
      const next = h('small', null, '')
      const extra = saved ? thing(h('button', { type: 'button', class: 'steuer', onclick: () => { sound('uiTap'); fresh() } }, h('b', null, 'Neue Partie'), ' ', next), { seed: 15, edge: 'perf', plate: 'petrol', margin: 6, line: 1.3 }) : null

      // Umschlag für das Spiel zu zweit. Steht noch ein Tisch, steht dort, mit wem
      const table = hasServer ? loadTable() : null, note = !table ? 'Link oder Code' : table.them ? `mit ${table.them}` : 'Dein Tisch wartet'
      const letter = hasServer ? thing(h('button', { type: 'button', class: 'brief', onclick: () => { sound('uiTap'); void go('zuzweit') } }, h('b', null, 'Zu zweit'), ' ', h('small', null, note)), { seed: 47, line: 1.5, print: airmail }) : null

      // Die Schachteln gelten für die nächste neue Partie, eine offene geht gegen ihren eigenen Gegner weiter
      const saying = h('p', { class: 'satz', 'aria-live': 'polite' }, '')
      const boxes = LEVELS.map((l, i) => thing(h('label', { class: `holz ${l}` },
        h('input', { type: 'radio', class: 'verdeckt', name: 'gegner', value: l, checked: level === l, onchange: () => { sound('uiTap'); this.a.set({ level: l }); choose(l, true) } }),
        h('b', null, NAMES[l]), ' ', h('small', null, l)), { seed: 31 + i * 3, depth: l === 'mittel' ? 0.1 : 0.125, front: 'tusche', frontPrint: striker, ...look(l, level === l) }))
      const choose = (l: Level, again: boolean) => {
        saying.textContent = WORDS[l]; next.textContent = `gegen ${NAMES[l].split(' ').pop()}`
        against.textContent = `gegen ${NAMES[saved?.level ?? l]}`
        main.setAttribute('aria-label', `${first}, ${against.textContent}, ${at ?? `bis ${rules.target}`}`)
        if (!again) return
        LEVELS.forEach((x, i) => reprint(boxes[i]!, look(x, x === l)))
        if (!saved) reprint(piece, { print: crest(l) })
      }
      choose(level, false)

      this.el.replaceChildren(h('div', { class: 'auslage' }, h('div', { class: 'oben' }, pack, this.card),
        h('fieldset', { class: 'gegner' }, h('legend', { class: 'nurvorlesen' }, saved ? 'Gegner für eine neue Partie' : 'Gegner'), ...boxes), saying,
        h('div', { class: 'haupt' }, main, extra),
        h('div', { class: 'unten' }, letter, h('nav', { class: 'verweise', 'aria-label': 'Mehr' }, ...([['Regeln', this.open.rules], ['Einstellungen', this.open.settings], ['Über', this.open.about]] as const)
          .map(([t, f], i) => underline(h('button', { type: 'button', onclick: () => { sound('uiTap'); f() } }, t), { seed: 73 + i * 2, grow: [-7, -11], thick: 4 }))))))
      this.el.toggleAttribute('data-da', true); this.el.inert = false
    })
  }
  hide() { this.el.toggleAttribute('data-da', false); this.el.inert = true }
}
