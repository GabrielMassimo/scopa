// Anzeige während der Partie: Gegner oben, der Mensch unten, Auswahl und Hinweis über der Hand.
import { OPPONENTS } from '../app/settings.ts'
import type { Level, Player } from '../game/types.ts'
import { ICON, PORTRAIT } from './art.ts'
import { h, sound, svg, swapText } from './dom.ts'
import { rankOf, suitOf } from '../game/types.ts'
import { cardPic } from './cardpic.ts'
import type { HandCardInfo, OptionInfo } from './ui.ts'

const LEARNED = 'scopa-hinweise'
/** So viele eigene Züge lang steht der Hinweis sofort da, danach erst nach einer Denkpause */
const LEARN_TURNS = 7
const readCount = () => { try { return Number(localStorage.getItem(LEARNED) ?? 0) || 0 } catch { return 0 } }

export class Hud {
  readonly el: HTMLElement
  private sides: { root: HTMLElement; name: HTMLElement; points: HTMLElement; cards: HTMLElement; scope: HTMLElement }[]
  private face = h('span', { class: 'bild' })
  private target = h('span', { class: 'ziel' })
  private hintEl = h('p', { class: 'hinweis' })
  private chips = h('div', { class: 'wahl', role: 'group', 'aria-label': 'Welche Karten nimmst du?', hidden: true })
  private handEl = h('div', { class: 'handtasten', role: 'group', 'aria-label': 'Deine Karten' })
  private live = h('div', { class: 'nurvorlesen', 'aria-live': 'polite' })
  private names: [string, string] = ['Du', '']
  private state = { score: [0, 0] as [number, number], cards: [0, 0] as [number, number], scope: [0, 0] as [number, number], target: 11 }
  private turns = readCount()
  private chosen = false
  private hadFocus = false

  constructor(onMenu: () => void) {
    const side = (cls: string, extra: HTMLElement | null, end: HTMLElement | null) => {
      const name = h('span', { class: 'name' }), points = h('span', { class: 'punkte' }, '0'), cards = h('span', null, '0'), scope = h('span', null, '0')
      const root = h('div', { class: `seite ${cls}`, role: 'group' }, extra, points,
        h('div', { class: 'angaben', 'aria-hidden': 'true' }, h('div', { class: 'wer' }, name, h('i', { class: 'raute' })),
          h('div', { class: 'zaehler' }, h('span', null, svg(ICON.karten), cards), h('span', null, svg(ICON.scopa), scope))), end)
      points.setAttribute('aria-hidden', 'true')
      return { root, name, points, cards, scope }
    }
    this.sides = [side('ich', null, this.target), side('gegner', this.face, null)]
    this.el = h('section', { class: 'tafel', 'aria-label': 'Spielstand', inert: true },
      this.handEl, h('div', { class: 'mitte' }, this.hintEl, this.chips), this.sides[0]!.root, this.sides[1]!.root,
      h('button', { type: 'button', class: 'menueknopf', onclick: () => { sound('uiTap'); onMenu() } }, 'Menü'), this.live)
    this.el.addEventListener('keydown', this.forward)
  }
  /** Ziffern, Pfeile und Escape versteht das Spiel selbst (input.ts), es hört aber nicht auf Tasten, die einem Knopf gelten */
  private forward = (e: KeyboardEvent) => {
    if (!/^([1-3]|Arrow.*|Escape)$/.test(e.key) || e.altKey || e.ctrlKey || e.metaKey) return
    e.preventDefault(); e.stopPropagation(); dispatchEvent(new KeyboardEvent('keydown', { key: e.key }))
  }
  show(on: boolean) { this.el.toggleAttribute('data-da', on); this.el.inert = !on; if (!on) { this.turn(null); this.hint(null); this.options([], () => {}) } }
  /** Wer das Menü mit der Tastatur bedient hat, bekommt den Fokus gleich auf die erste Handkarte */
  focusHand() { this.hadFocus = true }
  /** Während der Auszählung treten die Zahlen zurück, die Show erzählt sie selbst */
  counting(on: boolean) { this.el.toggleAttribute('data-zaehlt', on) }
  spot(on: boolean) { this.el.toggleAttribute('data-auftritt', on) }
  setNames(me: string, opponent: string) {
    this.names = [me, opponent]
    this.sides.forEach((s, i) => { s.name.textContent = this.names[i]! })
    const level = (Object.keys(OPPONENTS) as Level[]).find((l) => OPPONENTS[l] === opponent)
    this.face.replaceChildren(...(level ? [svg(PORTRAIT[level])] : []))
    this.label()
  }
  score(score: [number, number], target: number) {
    this.state.score = [...score]; this.state.target = target
    this.sides.forEach((s, i) => swapText(s.points, String(score[i])))
    this.target.textContent = `bis ${target}`
    this.label()
  }
  piles(cards: [number, number], scope: [number, number]) {
    this.state = { ...this.state, cards: [...cards], scope: [...scope] }
    this.sides.forEach((s, i) => { swapText(s.cards, String(cards[i])); swapText(s.scope, String(scope[i])) })
    this.label()
  }
  private label() {
    const s = this.state
    this.sides.forEach((x, i) => x.root.setAttribute('aria-label', `${this.names[i]}: ${s.score[i]} von ${s.target} Punkten, ${s.cards[i]} Karten genommen, ${s.scope[i]} Scope in dieser Runde`))
  }
  /** `table`: was auf dem Tisch liegt, nur zum Vorlesen */
  turn(p: Player | null, table = '') {
    this.sides.forEach((s, i) => s.root.toggleAttribute('data-dran', i === p))
    if (p === 0) this.say(`Du bist dran. ${table}`)
  }
  say(text: string) { this.live.append(h('p', null, text)); while (this.live.childElementCount > 3) this.live.firstElementChild!.remove() }
  /** `now`: sofort zeigen, auch wenn man die Bedienung schon kennt */
  hint(text: string | null, now = false) {
    if (text === null) {
      // Zug gemacht: Nach einigen Zügen kennt man die Bedienung
      if (this.chosen) { this.turns++; this.chosen = false; try { localStorage.setItem(LEARNED, String(this.turns)) } catch { /* ohne Speicher */ } }
      this.hintEl.replaceChildren(); return
    }
    const learning = this.turns < LEARN_TURNS
    if (text !== 'Du bist dran') this.chosen = true
    else if (learning) text = 'Du bist dran. Tippe eine Karte an.'
    this.hintEl.replaceChildren(h('span', { class: now || learning ? null : 'spaeter' }, text))
  }
  options(list: OptionInfo[], onPick: (i: number) => void) {
    const kept = this.chips.contains(document.activeElement)
    this.chips.hidden = !list.length
    this.chips.replaceChildren(...list.map((o, i) => h('button', { type: 'button', class: 'chip', 'aria-label': o.label, 'aria-pressed': String(o.selected), onclick: () => onPick(i) }, ...o.cards.map((c) => { const p = cardPic(suitOf(c), rankOf(c)); p.setAttribute('loading', 'eager'); p.setAttribute('decoding', 'sync'); return p }))))
    if (kept) (this.chips.querySelector<HTMLElement>('[aria-pressed=true]') ?? this.handEl.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true })
  }
  /** Unsichtbare Knöpfe, werden erst mit Tastaturfokus sichtbar. Vorhandene bleiben stehen, damit der Fokus nicht verloren geht. */
  hand(cards: HandCardInfo[], onPick: (i: number) => void) {
    const had = this.handEl.contains(document.activeElement)
    if (had) this.hadFocus = true
    const old = [...this.handEl.children] as HTMLButtonElement[]
    cards.forEach((c, i) => {
      const b = old[i] ?? this.handEl.appendChild(h('button', { type: 'button' }))
      b.textContent = c.selected ? `${c.label}. Nochmal: spielen` : c.label
      b.setAttribute('aria-pressed', String(c.selected)); b.onclick = () => onPick(i)
    })
    old.slice(cards.length).forEach((b) => b.remove())
    if (had) (this.handEl.querySelector<HTMLElement>('[aria-pressed=true]') ?? (document.activeElement === document.body ? this.handEl.querySelector<HTMLElement>('button') : null))?.focus({ preventScroll: true })
    if (cards.length && this.hadFocus && (document.activeElement === document.body || !document.activeElement)) { (this.handEl.firstElementChild as HTMLElement).focus({ preventScroll: true }); this.hadFocus = false }
  }
}
