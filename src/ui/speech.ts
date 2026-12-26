// Sprechblase des Gegners: Papier mit Tuschekontur, die Spitze zeigt auf seinen Mund.
import { h } from './dom.ts'
import { reprint, thing } from './print/things.ts'
import { bubble } from './print/tools.ts'
import type { Places } from './places.ts'

/** So oft wird nachgesehen, ob der Mund noch da ist und die Zeit um, in ms */
const TICK = 80

/** Macht ein Element so schmal, wie es bei gleicher Zeilenzahl geht: ausgewogene Zeilen in jedem Browser. Höchstens `max` breit, breiter nur für ein einzelnes langes Wort. */
export function narrow(el: HTMLElement, max: number) {
  el.style.width = 'max-content'
  let hi = Math.ceil(el.getBoundingClientRect().width), lo = 0
  if (hi > max) { el.style.width = `${Math.floor(max)}px`; hi = Math.max(Math.floor(max), el.scrollWidth); el.style.width = `${hi}px` }
  const tall = el.offsetHeight
  while (hi - lo > 2) { const mid = (hi + lo) >> 1; el.style.width = `${mid}px`; if (el.offsetHeight > tall || el.scrollWidth > mid + 1) lo = mid; else hi = mid }
  el.style.width = `${hi}px`
}

/** Text in Stücke bis zum nächsten Satzzeichen, dort wird am liebsten umbrochen (css: inline-block) */
export const phrases = (text: string, dress = (part: HTMLElement) => part) => (text.match(/[^.:,!?…]+[.:,!?…]*/g) ?? [text]).flatMap((t, i) => [i ? ' ' : null, dress(h('span', { class: 'satzteil' }, t.trim()))])

interface Point { x: number; y: number }
/** Platz für die Blase: `head` hält sie vom Mund Abstand, tiefer als `floor` reicht sie nicht */
export interface Room { p: Places; head: number; floor: number; sides: { l: number; r: number } }

export class Speech {
  readonly el = h('div', { class: 'rede', 'aria-hidden': 'true' })
  private timer = 0
  /** Noch zu stehen, in ms */
  private left = 0
  private seed = 0
  private paused = false
  private step: (() => void) | null = null
  private again: (() => void) | null = null

  /** Steht `dur` Sekunden, `wait` ms lässt sie eine Kamerafahrt vorbei. Eine neue Blase löst die alte ab */
  say(text: string, at: () => Point, dur: number, wait: number, room: () => Room) {
    this.clear(); this.left = dur * 1000
    let mouth = at(), late = 0, el: HTMLElement | null = null, corner = mouth
    let unit = 1
    // Die Spitze endet kurz vor dem Mund
    const tip = (el: HTMLElement) => { const dx = mouth.x - corner.x, dy = mouth.y - corner.y, k = Math.max(0, 1 - (26 * unit) / (Math.hypot(dx, dy) || 1)); return bubble([corner.x + dx * k - el.offsetLeft, corner.y + dy * k - el.offsetTop]) }
    // Fährt die Kamera gerade, wartet die Blase kurz, bis der Mund still steht. Danach richtet sich nur noch die Spitze nach
    this.step = () => {
      const m = at(), far = Math.hypot(m.x - mouth.x, m.y - mouth.y)
      if (!el) {
        late += TICK; mouth = m; if (late < wait || (far > 2 && late < wait + 900)) return
        const r = room(), spot = this.place(text, mouth, r); if (!spot) { this.clear(); return }
        unit = r.p.unit; [el, corner] = spot; thing(el, { seed: 70 + (this.seed++ % 7), shape: tip(el), line: 2.2 }); return
      }
      if (far > 5) { mouth = m; reprint(el, { shape: tip(el) }) }
      this.left -= TICK
      if (this.left <= 0) this.clear(); else if (this.left <= 2 * TICK) el.setAttribute('data-weg', '')
    }
    this.again = () => { this.el.replaceChildren(); el = null; late = 0; wait = 160 }
    this.run()
  }
  /** Bild gedreht oder anders groß: Die Blase sucht sich einen neuen Platz */
  moved() { this.again?.() }
  /** `null`: Über dem Zettel ist kein Platz mehr, dann sagt er lieber nichts */
  private place(text: string, mouth: Point, { p, head, floor, sides }: Room): [HTMLElement, Point] | null {
    const k = Math.max(1, Math.min(1.9, p.h / (p.wide < 0.5 ? 874 : 570))), words = h('span', null, ...phrases(text)), el = h('p', { class: 'blase', style: `--k: ${k.toFixed(2)}` }, words), gap = 9
    this.el.replaceChildren(el)
    // Lieber zwei kurze Zeilen als eine lange: Die Blase bleibt neben dem Kopf und verdeckt wenig
    const long = words.offsetWidth / k, lines = long < 78 ? 1 : long < 260 ? 2 : 3, parts = words.childElementCount > 1 ? Math.max(...[...words.children].map((c) => (c as HTMLElement).offsetWidth + 1)) / k : 0
    narrow(words, Math.min(152, Math.max(parts, (long / lines) * 1.5)) * k)
    const w = el.offsetWidth, tall = el.offsetHeight; if (floor - tall < 6) return null
    const roomR = p.w - sides.r - gap - mouth.x, roomL = mouth.x - sides.l - gap, side = roomR >= Math.min(head + w * 0.6, roomL) ? 1 : -1
    // Neben dem Kopf, und wo es eng ist, so tief, dass Kinn und Gesicht frei bleiben
    const beside = mouth.x + side * head + (side < 0 ? -w : 0), x = Math.max(sides.l + gap, Math.min(p.w - sides.r - gap - w, beside)), tight = side > 0 ? x < beside - 2 : x > beside + 2
    const y = Math.max(8, Math.min(floor - tall, mouth.y + (tight ? 64 : 34) * p.unit))
    el.style.left = `${x}px`; el.style.top = `${y}px`; el.dataset.seite = side > 0 ? 'rechts' : 'links'
    return [el, { x: side > 0 ? x + 6 : x + w - 6, y: y + tall * 0.3 }]
  }
  private run() { clearInterval(this.timer); if (this.step && !this.paused) this.timer = window.setInterval(this.step, TICK) }
  /** In der Pause bleibt sie stehen */
  pause(on: boolean) { this.paused = on; this.run() }
  clear() { clearInterval(this.timer); this.step = this.again = null; this.el.replaceChildren() }
}
