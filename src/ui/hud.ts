// Anzeige während der Partie: Spielstand als Blatt vom Kellnerblock, Hinweis und Auswahl bei der Hand, Sprechblase des Gegners.
import type { Player } from '../game/types.ts'
import { rankOf, suitOf } from '../game/types.ts'
import { cardPic } from './cardpic.ts'
import { h, sound, swapText } from './dom.ts'
import { circle, reprint, thing, underline, type Print } from './print/things.ts'
import { plate, rule } from './print/tools.ts'
import { places, type Places } from './places.ts'
import { narrow, phrases, Speech } from './speech.ts'
import type { HandCardInfo, OptionInfo } from './ui.ts'

const LEARNED = 'scopa-hinweise'
/** So viele eigene Züge lang steht der Hinweis sofort da, danach erst nach einer Denkpause */
const LEARN_TURNS = 7
const readCount = () => { try { return Number(localStorage.getItem(LEARNED) ?? 0) || 0 } catch { return 0 } }
/** Kellnerblock bei Maßstab 1, in px */
const PAD = { w: 108, h: 114 } as const
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const put = (el: HTMLElement, s: Record<string, string | number>) => { for (const [k, v] of Object.entries(s)) el.style.setProperty(k, typeof v === 'number' ? `${Math.round(v * 10) / 10}px` : v) }

export class Hud {
  readonly el: HTMLElement
  private sides: { name: HTMLElement; points: HTMLElement; cards: HTMLElement; scope: HTMLElement }[]
  private target = h('small', { class: 'ziel' })
  private pad: HTMLElement
  private menu: HTMLElement
  private hintEl = h('p', { class: 'hinweis' })
  /** Auswahl: ein Zettel, darauf die Möglichkeiten als Kartenbilder. `advice` ist der Hinweis dazu */
  private choices = h('div', { class: 'wahl-reihe' })
  private advice = h('small', null, '')
  private slip = thing(h('div', { class: 'wahl', role: 'group', 'aria-label': 'Was nimmst du?', hidden: true }, h('p', null, h('b', null, 'Was nimmst du?'), ' ', this.advice), this.choices), { seed: 88, line: 1.8, edge: ['torn', 'cut', 'cut', 'cut'] })
  private handEl = h('div', { class: 'handtasten', role: 'group', 'aria-label': 'Deine Karten' })
  private live = h('div', { class: 'nurvorlesen', 'aria-live': 'polite' })
  private speech = new Speech()
  private names: [string, string] = ['Du', '']
  private state = { score: [0, 0] as [number, number], cards: [0, 0] as [number, number], scope: [0, 0] as [number, number], deck: 0, target: 11 }
  private now: Player | null = null
  /** Karten auf dem Tisch, in der Hand, und welche davon angehoben ist: davon hängt ab, wo Platz ist */
  private lying = 0
  private held = 0
  private picked: number | null = null
  private spots: { key: string; at: Places } | null = null
  /** Linker Rand einer vollen Hand */
  private full: { key: string; l: number } | null = null
  private text: { words: string; late: boolean } | null = null
  /** So steht der Hinweis gerade da, damit er nicht bei jeder Meldung neu gemalt wird. `fitted`: dasselbe für die Auswahl */
  private shown = ''
  private fitted = ''
  private turns = readCount()
  private chosen = false
  private hadFocus = false

  constructor(onMenu: () => void) {
    const side = () => ({ name: h('span', { class: 'wer' }), points: h('b', null, '0'), cards: h('span', null, '0'), scope: h('span', null, '0') }), me = side(), you = side()
    this.sides = [me, you]
    // Unter dem, der dran ist, liegt eine rote Platte
    const print: Print = ({ w }) => {
      const k = w / PAD.w
      return (this.now === null ? '' : plate((this.now ? 55 : 6) * k, 7 * k, 47 * k, 50 * k, 'rot', 5 + this.now)) + rule(7 * k, w - 7 * k, 60 * k, 3) + rule(7 * k, w - 7 * k, 78 * k, 4) + rule(7 * k, w - 7 * k, 96.5 * k, 6)
    }
    this.pad = thing(h('div', { class: 'block', role: 'img' }, me.name, you.name, me.points, you.points,
      h('p', null, me.cards, 'Karten', you.cards), h('p', null, me.scope, 'Scope', you.scope), this.target), { seed: 40, edge: ['perf', 'cut', 'cut', 'cut'], line: 1.6, print })
    this.menu = thing(h('button', { type: 'button', class: 'menueknopf', onclick: () => { sound('uiTap'); onMenu() } }, 'Menü'), { seed: 61, edge: ['cut', 'cut', 'cut', 'perf'], line: 1.5 })
    this.el = h('section', { class: 'tafel', 'aria-label': 'Spielstand', inert: true }, this.handEl, this.pad, this.hintEl, this.slip, this.menu, this.speech.el, this.live)
    this.el.addEventListener('keydown', this.forward)
    new ResizeObserver(() => { this.speech.moved(); this.arrange() }).observe(this.el)
    void document.fonts?.ready.then(() => { this.shown = this.fitted = ''; this.arrange() })
  }
  /** Ziffern, Pfeile und Escape versteht das Spiel selbst (input.ts), es hört aber nicht auf Tasten, die einem Knopf gelten */
  private forward = (e: KeyboardEvent) => {
    if (!/^([1-3]|Arrow.*|Escape)$/.test(e.key) || e.altKey || e.ctrlKey || e.metaKey) return
    e.preventDefault(); e.stopPropagation(); dispatchEvent(new KeyboardEvent('keydown', { key: e.key }))
  }
  show(on: boolean) { this.el.toggleAttribute('data-da', on); this.el.inert = !on; if (!on) { this.turn(null); this.hint(null); this.options([], () => {}); this.speech.clear() } else this.arrange() }
  /** Wer das Menü mit der Tastatur bedient hat, bekommt den Fokus gleich auf die erste Handkarte */
  focusHand() { this.hadFocus = true }
  /** Während der Auszählung treten die Zahlen zurück, die Show erzählt sie selbst. Hochkant weicht das Menü nach oben aus, sonst läge es auf ihrem Schild */
  counting(on: boolean) { this.el.toggleAttribute('data-zaehlt', on); this.arrange() }
  spot(on: boolean) { this.el.toggleAttribute('data-auftritt', on); this.menu.inert = on; if (on) this.speech.clear() }
  setNames(me: string, opponent: string) {
    this.names = [me, opponent]
    // Auf dem Block steht nur der Rufname: Nino, Rosalia, Turi
    this.sides.forEach((s, i) => { s.name.textContent = this.names[i]!.split(' ').pop()! })
    this.label(); this.arrange()
  }
  score(score: [number, number], target: number) {
    this.state.score = [...score]; this.state.target = target
    this.sides.forEach((s, i) => swapText(s.points, String(score[i])))
    this.target.textContent = `bis ${target}`
    this.label()
  }
  piles(cards: [number, number], scope: [number, number], deck: number) {
    this.state = { ...this.state, cards: [...cards], scope: [...scope], deck }
    this.sides.forEach((s, i) => { swapText(s.cards, String(cards[i])); swapText(s.scope, String(scope[i])) })
    this.label()
  }
  private label() {
    const s = this.state
    this.pad.setAttribute('aria-label', `Gespielt wird bis ${s.target}. ${this.names.map((n, i) => `${n}: ${s.score[i]} ${s.score[i] === 1 ? 'Punkt' : 'Punkte'}, in dieser Runde ${s.cards[i]} Karten und ${s.scope[i]} ${s.scope[i] === 1 ? 'Scopa' : 'Scope'}`).join('. ')}. ${s.deck ? `Im Stapel liegen noch ${s.deck} Karten.` : 'Der Stapel ist leer.'}${this.now === null ? '' : this.now ? ` ${this.names[1]} ist dran.` : ' Du bist dran.'}`)
  }
  /** `table`: was auf dem Tisch liegt, zum Vorlesen. `lying`: wie viele Karten das sind */
  turn(p: Player | null, table = '', lying = 0) {
    this.now = p; reprint(this.pad, {}); this.sides.forEach((s, i) => { for (const e of [s.name, s.points]) e.toggleAttribute('data-dran', i === p) }); this.label()
    if (p !== null) this.lying = lying
    if (p === 0) this.say(`Du bist dran. ${table}`)
  }
  say(text: string, lang?: string) { this.live.append(h('p', { lang }, text)); while (this.live.childElementCount > 3) this.live.firstElementChild!.remove() }
  /** Der Gegner sagt etwas. `at`: Ort seines Mundes. Der Platz wird erst gesucht, wenn die Blase erscheint: Oft kommt im selben Moment der Zettel auf den Tisch, dann bleibt sie darüber */
  speak(text: string, at: () => { x: number; y: number }, dur: number) {
    if (this.el.inert) return
    // Zum Schluss fährt die Kamera nah heran, dann ist der Kopf größer. Das Menü liegt dann oben und ist nicht im Weg
    const near = this.el.hasAttribute('data-zaehlt')
    this.speech.say(text, at, dur, near ? 900 : 0, () => {
      const p = this.where(), sheet = this.el.parentElement?.querySelector<HTMLElement>('dialog[open] > .blatt-lage')
      return { p, head: (near ? 156 : 118) * p.unit, floor: sheet ? sheet.offsetTop - 8 - sheet.offsetWidth * 0.02 : p.wide < 0.5 && !near ? this.menu.offsetTop - 7 : p.edge - 6, sides: this.safe() }
    }); this.say(text, 'it')
  }
  pause(on: boolean) { this.el.toggleAttribute('data-pause', on); this.speech.pause(on) }
  /** `now`: sofort zeigen, auch wenn man die Bedienung schon kennt */
  hint(text: string | null, now = false) {
    if (text === null) {
      // Zug gemacht: Nach einigen Zügen kennt man die Bedienung
      if (this.chosen) { this.turns++; this.chosen = false; try { localStorage.setItem(LEARNED, String(this.turns)) } catch { /* ohne Speicher */ } }
      this.text = null; this.arrange(); return
    }
    const learning = this.turns < LEARN_TURNS
    if (text !== 'Du bist dran') this.chosen = true
    else if (learning) text = 'Du bist dran. Tippe eine Karte an.'
    this.text = { words: text, late: !now && !learning }; this.arrange()
  }
  options(list: OptionInfo[], onPick: (i: number) => void) {
    const { slip, choices } = this, kept = choices.contains(document.activeElement), key = list.map((o) => o.cards.join()).join(' '), same = !!key && key === choices.dataset.karten
    slip.hidden = !list.length; choices.dataset.karten = key
    // Dieselbe Auswahl bleibt liegen, so zeichnet sich der Kringel und der Fokus geht nicht verloren
    if (!same) choices.replaceChildren(...list.map((o, i) => circle(h('button', { type: 'button', class: 'moeglich', 'aria-label': o.label }, ...o.cards.map((c) => { const p = cardPic(suitOf(c), rankOf(c)); p.setAttribute('loading', 'eager'); p.setAttribute('decoding', 'sync'); return p })), { seed: 31 + i, grow: [3, 3] })))
    ;[...choices.children].forEach((b, i) => { b.setAttribute('aria-pressed', String(list[i]!.selected)); (b as HTMLElement).onclick = () => onPick(i) })
    if (kept && !choices.contains(document.activeElement)) (choices.querySelector<HTMLElement>('[aria-pressed=true]') ?? this.handEl.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true })
  }
  /** Unsichtbare Knöpfe, werden erst mit Tastaturfokus sichtbar. Vorhandene bleiben stehen, damit der Fokus nicht verloren geht. */
  hand(cards: HandCardInfo[], onPick: (i: number) => void) {
    const had = this.handEl.contains(document.activeElement)
    if (had) this.hadFocus = true
    const old = [...this.handEl.children] as HTMLButtonElement[], at = cards.findIndex((c) => c.selected)
    this.held = cards.length; this.picked = at < 0 ? null : at
    cards.forEach((c, i) => {
      const b = old[i] ?? this.handEl.appendChild(thing(h('button', { type: 'button' }, h('span', null)), { seed: 101 + i, line: 1.4, edge: ['cut', 'torn', 'cut', 'torn'] }))
      b.lastElementChild!.textContent = c.selected ? `${c.label}. Nochmal: spielen` : c.label
      b.setAttribute('aria-pressed', String(c.selected)); b.onclick = () => onPick(i)
    })
    old.slice(cards.length).forEach((b) => b.remove())
    if (had) (this.handEl.querySelector<HTMLElement>('[aria-pressed=true]') ?? (document.activeElement === document.body ? this.handEl.querySelector<HTMLElement>('button') : null))?.focus({ preventScroll: true })
    if (cards.length && this.hadFocus && (document.activeElement === document.body || !document.activeElement)) { (this.handEl.firstElementChild as HTMLElement).focus({ preventScroll: true }); this.hadFocus = false }
  }

  // ---------- Platz suchen ----------
  private where(): Places {
    const w = this.el.clientWidth || innerWidth, tall = this.el.clientHeight || innerHeight, key = [w, tall, this.lying, this.held, this.picked].join()
    if (this.spots?.key !== key) this.spots = { key, at: places(w, tall, this.lying, this.held, this.picked) }
    return this.spots.at
  }
  /** Sichere Ränder in px, der Rahmen der Tafel trägt sie als Innenabstand */
  private safe() { const s = getComputedStyle(this.el), v = (k: string) => parseFloat(s.getPropertyValue(k)) || 0; return { t: v('padding-top'), r: v('padding-right'), b: v('padding-bottom'), l: v('padding-left') } }
  private arrange() {
    if (!this.el.hasAttribute('data-da')) return
    const p = this.where(), s = this.safe()
    this.placePad(p, s); this.placeChoice(p, s); this.placeHint(p, s)
  }
  /** Namen von Mitspielern können länger sein als die Spalte, dann wird die Schrift kleiner */
  private fitNames(k: number) {
    for (const { name } of this.sides) { name.style.fontSize = ''; const f = (47 * k) / name.offsetWidth; if (f < 1) name.style.fontSize = `${(19 * k * f).toFixed(1)}px` }
  }
  private placePad(p: Places, s: { t: number; r: number; b: number; l: number }) {
    const { pad, menu } = this
    if (p.wide < 0.5) {
      // Hochformat: Der Block lehnt links am Ärmel des Gegners über der Tischkante, das Menü ragt rechts ins Bild
      const k = clamp((0.6 * p.edge) / 315 + (0.4 * p.w) / 402, 0.9, 1.6)
      put(pad, { '--k': k.toFixed(3), left: 5 + s.l, top: p.edge - PAD.h * k - 2, '--dreh': '-2deg', '--kipp': '0deg' })
      this.fitNames(k)
      put(menu, { '--k': clamp(k, 1, 1.4).toFixed(3), left: 'auto', right: s.r - 5, ...(this.el.hasAttribute('data-zaehlt') ? { top: s.t + 8, bottom: 'auto' } : { top: 'auto', bottom: p.h - Math.min(p.edge - 5, p.deck.t - 4) }), '--dreh': '1.5deg', '--kipp': '0deg' })
      return
    }
    // Querformat: Der Block liegt zwischen Espresso und Hand, alles neigt sich zur Bildmitte wie die Karten
    // Auf niedrigen Bildschirmen rückt er tiefer, damit er keine Tischkarte berührt
    // Gemessen wird an drei Handkarten: Ist der andere dran, meldet niemand, wie viele es gerade sind
    if (this.full?.key !== this.spots!.key) this.full = { key: this.spots!.key, l: places(p.w, p.h, this.lying, 3, null).hand.l }
    const room = this.full.l - p.cup.r, foot = Math.min(Math.max(s.b + 4, p.h * 0.05), Math.max(4, s.b - 8, p.h - p.below - PAD.h * 0.88 - 6)), k = clamp(Math.min(p.h / 460, (room - 12) / PAD.w, (p.h - foot - p.below - 4) / PAD.h), 0.8, 2.5), left = p.cup.r + (room - PAD.w * k) / 2, lean = (x: number) => `${(((x - p.w / 2) / p.w) * 24).toFixed(1)}deg`
    put(pad, { '--k': k.toFixed(3), left, top: p.h - foot - PAD.h * k, '--dreh': '-2deg', '--kipp': lean(left + (PAD.w * k) / 2) })
    this.fitNames(k)
    // Das Menü liegt am rechten Rand auf dem Tisch, zwischen dem Reststapel und deinen genommenen Karten
    const m = clamp(p.h / 620, 1, 1.7)
    put(menu, { '--k': m.toFixed(3), left: 'auto', bottom: 'auto', right: s.r + p.w * 0.012, top: p.h < 560 ? p.deck.b + 4 : (p.deck.b + p.pile.t) / 2 - 17 * m, '--dreh': '2deg', '--kipp': lean(p.w * 0.95) })
  }
  /** Der Zettel mit der Auswahl liegt nie auf Tischkarten: hochkant ragt er unten ins Bild und lässt die Handkarten hervorschauen, quer liegt er rechts daneben auf dem Marmor */
  private placeChoice(p: Places, s: { t: number; r: number; b: number; l: number }) {
    const { slip, choices } = this, title = slip.querySelector('p')!, high = p.wide < 0.5, key = `${this.spots?.key} ${choices.dataset.karten}`
    if (slip.hidden) { this.fitted = ''; return }
    if (key === this.fitted) return
    this.fitted = key
    const foot = high ? -9 : Math.max(s.b + 3, 12), big = Math.round(clamp(high ? p.w * 0.1 : p.h * 0.064, 30, 60))
    /** Kartenbilder so groß wie möglich. Reicht das nicht, fällt der Hinweis weg */
    const fits = (left: number, right: number, top: number, least = 30) => {
      put(slip, { left, right, bottom: foot, '--fuss': `${high ? s.b + 19 : 10}px`, '--hoch': `${Math.round(Math.max(150, p.h - foot - top))}px` }); slip.removeAttribute('data-rollt')
      for (const bare of [false, true]) for (let k = big; k >= least; k -= 3) { slip.toggleAttribute('data-knapp', bare); slip.style.setProperty('--karte', `${k}px`); if (choices.scrollWidth <= choices.clientWidth + 1 && title.scrollWidth <= title.clientWidth + 1 && slip.offsetHeight <= p.h - foot - top) return true }
      return false
    }
    /** Der letzte Ausweg: Was nicht passt, lässt sich im Zettel schieben */
    const last = (left: number, right: number, top: number) => { if (!fits(left, right, top, 24)) slip.toggleAttribute('data-rollt', true) }
    if (high) { slip.removeAttribute('data-eng'); if (!fits(7, 7, p.hand.t + 50) && !fits(7, 7, p.hand.t + 50, 26)) last(7, 7, p.below + 8); return }
    // Rechts neben der Hand bis zu deinem Stapel, wenn nötig über ihn, dann auch über das Menü (es wartet so lange), zuletzt unten über die Hand
    const left = p.hand.r + 18, top = p.right + 12 < left ? p.edge + p.h * 0.06 : p.below + 8, menu = p.w - this.menu.offsetLeft + 8
    const low = p.below + 4, spare = fits(left, p.w - p.pile.l + 12, top) || fits(left, menu, top), wide = !spare && fits(left - 6, s.r + 8, top)
    const over = !spare && !wide && fits(p.hand.l, menu, low); if (!spare && !wide && !over) last(p.hand.l, s.r + 8, low)
    slip.toggleAttribute('data-eng', !spare && !over)
  }
  private placeHint(p: Places, s: { t: number; r: number; b: number; l: number }) {
    const { hintEl: el } = this, high = p.wide < 0.5, foot = Math.max(s.b + 3, 11), choice = !this.slip.hidden
    if (choice && this.text) this.advice.textContent = this.text.words
    // Bei einer Auswahl steht der Hinweis auf ihrem Zettel
    const text = choice ? null : this.text
    if (!text) { if (this.shown) { el.replaceChildren(); this.shown = '' } return }
    const show = (kind: 'gemalt' | 'streifen') => {
      const key = `${kind} ${text.late} ${text.words}`; if (key === this.shown) return
      this.shown = key; el.dataset.art = kind; el.toggleAttribute('data-spaet', text.late)
      // Wer dran ist, ist rot unterstrichen
      const words = h('span', { class: 'schrift' }, ...phrases(text.words, (part) => (part.textContent!.startsWith('Du bist dran') ? underline(part, { seed: 7, grow: [3, -5], thick: 4.5 }) : part)))
      el.replaceChildren(kind === 'gemalt' ? words : thing(h('span', { class: 'papier-streifen' }, words), { seed: 71, line: 1.3, edge: ['cut', 'torn', 'cut', 'torn'] }))
    }
    const strip = () => {
      // Quer liegt er rechts neben der Hand, ist dort wenig Platz, in zwei Zeilen
      const edge = p.w - s.r - 8
      show('streifen'); narrow(el.querySelector<HTMLElement>('.schrift')!, high ? p.w - 60 : Math.max(130, edge - p.hand.r - 48))
      put(el, { left: high ? (p.w - el.offsetWidth) / 2 : Math.min(p.hand.r + 18, edge - el.offsetWidth), top: 'auto', bottom: foot })
    }
    /** Malt den Hinweis so groß wie möglich in eine freie Fläche, `false`: zu eng */
    const paint = (a: { l: number; t: number; r: number; b: number }, max: number, centre: boolean) => {
      show('gemalt'); const words = el.firstElementChild as HTMLElement
      // Neben der Hand lieber etwas kleiner als in vielen kurzen Zeilen
      for (const lines of centre ? [9] : [3, 9]) for (let size = max; size >= (lines === 3 ? 23 : 19); size -= 1) {
        el.style.fontSize = `${size}px`; narrow(words, a.r - a.l)
        if (words.scrollWidth > a.r - a.l + 1 || words.offsetHeight > Math.min(a.b - a.t, size * 1.3 * lines)) continue
        put(el, { left: centre ? (a.l + a.r - words.offsetWidth) / 2 : a.l, top: (a.t + a.b - words.offsetHeight) / 2, bottom: 'auto' }); return true
      }
      el.style.removeProperty('font-size'); return false
    }
    if (high) {
      const k = clamp(p.w / 402, 0.9, 1.5), t = p.below + 5, b = p.hand.t - 2, up = p.raised, left = { l: 9 + s.l, t, r: up ? up.l - 9 : p.w - 9, b }, right = up && { l: up.r + 9, t, r: Math.min(p.w - 9, p.pile.t < b ? p.pile.l - 6 : p.w), b }
      const free = right && right.r - right.l > left.r - left.l + 4 ? right : left
      if (this.lying > 4 || b - t < 36 || !paint(free, Math.round(27 * k), true)) strip()
      return
    }
    const area = { l: p.hand.r + 22, t: p.hand.t + (p.h > 560 ? 14 : 2), r: p.pile.l - 10, b: p.h - foot }
    if (!paint({ ...area, b: Math.min(area.b, area.t + p.h * 0.19) }, Math.round(clamp(p.h / 24, 21, 42)), false)) strip()
  }
}
