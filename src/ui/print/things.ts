// Gedruckte Dinge: macht aus gewöhnlichen Elementen (Knopf, Label, Blatt) Papier auf dem Tisch.
// Jedes Ding misst seine Box und schneidet seine Kante passend zu. Gezeichnet wird nur, wenn sich Größe oder Druck ändern.
// Farben, Schatten, Drehung und Zustände stehen in css/base.css unter „Baukasten".
import { reducedMotion } from '../../core/util.ts'
import { h, svg, uid } from '../dom.ts'
import { dots, INK, loop, outline, plate, stroke, tallyMarks, tallyWidth, wear, type Edge, type Edges, type Ink } from './tools.ts'

// ---------- Messen ----------
type Draw = (w: number, h: number) => void
interface Seen { w: number; h: number; draws: Draw[] }
const seen = new WeakMap<Element, Seen>()
let watcher: ResizeObserver | null = null
/** Ruft `draw` mit der ungedrehten Größe des Elements, sobald sie feststeht, und wieder bei jeder Änderung. Ein Beobachter für alle. */
function measured(el: Element, draw: Draw) {
  const known = seen.get(el)
  if (known) { known.draws.push(draw); if (known.w) draw(known.w, known.h); return }
  seen.set(el, { w: 0, h: 0, draws: [draw] })
  watcher ??= new ResizeObserver((list) => {
    for (const { target, borderBoxSize } of list) {
      const s = seen.get(target), box = borderBoxSize[0]
      if (!s || !box?.inlineSize || !box.blockSize || (Math.abs(box.inlineSize - s.w) < 0.5 && Math.abs(box.blockSize - s.h) < 0.5)) continue
      s.w = box.inlineSize; s.h = box.blockSize; for (const f of s.draws) f(s.w, s.h)
    }
  })
  watcher.observe(el, { box: 'border-box' })
}
const layer = (cls: string) => svg('<svg></svg>', cls)

// ---------- Papier ----------
/** Oberseite eines Dings. `id` ist auf der Seite einmalig, für Muster. `depth` steht nur bei Schachteln. */
export interface Face { w: number; h: number; depth: number; id: string }
/** Liefert SVG für eine Fläche in Bildpunkten, 0/0 ist links oben */
export type Print = (f: Face) => string
export interface ThingOptions {
  /** Startwert der Form. Gleicher Wert, gleiche Kante. Nebeneinander verschiedene nehmen. */
  seed: number
  /** Kantenart, sonst rundum geschnitten */
  edge?: Edges
  /** Eigener Umriss statt `edge`, z. B. `bubble(…)` */
  shape?: (w: number, h: number) => string
  /** Farbplatte über die ganze Fläche. Schrift darauf ist ausgespart, also papierfarben. */
  plate?: Ink
  /** Papierrand um die Farbplatte, sonst läuft sie über die Kante */
  margin?: number
  /** Weiterer Druck über der Platte, auf das Papier beschnitten */
  print?: Print
  paper?: Ink
  /** Sichtbare Vorderseite einer Schachtel in px, unter 1 als Anteil der Höhe (für Schachteln, die mitwachsen). Sie zählt zur Höhe des Elements, `h` in `print` ist nur die Oberseite. */
  depth?: number
  front?: Ink
  frontPrint?: Print
  /** Was hinter dem Ding hervorschaut (Lade, Lasche) */
  behind?: Print
  /** Stärke der Tuschelinie, 0 lässt sie weg */
  line?: number
}
const things = new WeakMap<Element, { o: ThingOptions; sheet: SVGSVGElement; id: string }>()
const edgesOf = (o: ThingOptions): readonly Edge[] => (typeof o.edge === 'object' ? o.edge : Array<Edge>(4).fill(o.edge ?? 'cut'))

function cutOut({ o, sheet, id }: { o: ThingOptions; sheet: SVGSVGElement; id: string }, w: number, full: number) {
  const { seed, line = 1.7, margin = 0 } = o, depth = o.depth && o.depth < 1 ? full * o.depth : o.depth ?? 0, top = full - depth, face: Face = { w, h: top, depth, id }, f = (v: number) => v.toFixed(1)
  const own = o.shape?.(w, top), e = own ? { shape: own, ink: own, again: '', seams: '', flat: own, ring: own } : outline(w, top, o.edge ?? 'cut', seed)
  const front = depth ? `M.5 ${f(top - 3)}L${f(w - 0.5)} ${f(top - 3)}L${f(w - 2)} ${f(full)}L1.5 ${f(full)}Z` : '', kinds = edgesOf(o), corners = [[0, 0], [w, 0], [w, top], [0, top]] as const
  const ink = (d: string, k = 1) => (line && d ? `<path d="${d}" stroke="${INK.tusche}" stroke-width="${(line * k).toFixed(2)}" fill="none"/>` : '')
  const x = o.plate ? (margin ? [margin, margin, w - margin * 2, top - margin * 2] as const : [-4, -4, w + 8, top + 8] as const) : null
  sheet.innerHTML = `<defs><clipPath id="${id}"><path d="${e.shape}"/></clipPath></defs><path class="schatten" d="${e.flat}${front}"/><g class="fokus"><path d="${e.ring}${front}"/><path d="${e.ring}${front}"/></g>`
    + kinds.map((k, i) => (k === 'seam' && !own ? `<g class="naht">${dots(corners[i]!, corners[(i + 1) % 4]!)}</g>` : '')).join('')
    + (o.behind?.(face) ?? '') + (front ? `<path d="${front}" fill="${INK[o.front ?? 'papier']}"/>${o.frontPrint?.(face) ?? ''}` : '')
    + `<path d="${e.shape}" fill="${INK[o.paper ?? 'papier']}"/><g clip-path="url(#${id})">${x ? plate(...x, o.plate!, seed + 5) + (margin ? wear(...x, seed) : wear(0, 0, w, top, seed)) : ''}${o.print?.(face) ?? ''}</g>`
    + (front ? ink(`M.5 ${f(top - 2)}L1.5 ${f(full)}L${f(w - 2)} ${f(full)}L${f(w - 0.5)} ${f(top - 2)}`) : '') + ink(e.ink) + ink(e.again, 0.65) + (e.seams ? `<g class="risskante">${ink(e.seams, 0.65)}</g>` : '')
}
/** Macht ein Element zum Ding aus Papier und gibt es zurück. Der Inhalt bleibt gewöhnliches HTML. Seinen Inhalt danach nicht mit `replaceChildren` austauschen, das Papier ist das erste Kind. */
export function thing<T extends HTMLElement>(el: T, o: ThingOptions): T {
  const t = { o, sheet: layer('bogen'), id: uid('ding') }
  things.set(el, t); el.classList.add('ding'); el.toggleAttribute('data-platte', !!o.plate); el.prepend(t.sheet)
  el.style.setProperty('--korn-ort', `${(o.seed * 97) % 240}px ${(o.seed * 61) % 240}px`)
  measured(el, (w, full) => cutOut(t, w, full))
  return el
}
/** Druck oder Form eines Dings ändern, z. B. die rote Platte unter den, der dran ist */
export function reprint(el: HTMLElement, o: Partial<ThingOptions>) {
  const t = things.get(el), s = seen.get(el); if (!t) return
  t.o = { ...t.o, ...o }; el.toggleAttribute('data-platte', !!t.o.plate)
  if (s?.w) cutOut(t, s.w, s.h)
}
/** Reißt ein Stück an seiner Kante `seam` ab und lässt es fallen. Erfüllt sich, wenn es weg ist, bei „Bewegung reduzieren" sofort. */
export async function tearOff(el: HTMLElement): Promise<void> {
  const t = things.get(el); if (!t || el.hasAttribute('data-ab')) return
  el.toggleAttribute('data-ab', true); el.previousElementSibling?.toggleAttribute('data-los', true)
  const gone = () => { el.style.visibility = 'hidden' }
  if (reducedMotion()) { gone(); return }
  // Oben abgerissen hängt es zuletzt an der rechten Ecke, seitlich abgerissen an der unteren
  const side = edgesOf(t.o).indexOf('seam') === 3, turn = parseFloat(getComputedStyle(el).rotate) || 0, k = side ? 1 : -1
  el.style.transformOrigin = side ? '0 100%' : '100% 0'
  const fall = el.animate([
    { rotate: `${turn}deg`, translate: '0 0', opacity: 1, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' },
    { rotate: `${turn + k * (side ? 7 : 4)}deg`, translate: side ? '3px 0' : '0 2px', opacity: 1, offset: 0.42, easing: 'cubic-bezier(0.4, 0, 0.9, 0.7)' },
    { rotate: `${turn + k * 13}deg`, translate: side ? '46px 120px' : '-14px 130px', opacity: 1, offset: 0.9 },
    { rotate: `${turn + k * 14}deg`, translate: side ? '52px 142px' : '-16px 152px', opacity: 0 },
  ], { duration: 460, fill: 'forwards' })
  await fall.finished.catch(() => {}); gone(); fall.cancel()
}

// ---------- Rotstift, Pinsel, Stempel ----------
const sized = (el: SVGElement, w: number, h: number) => { el.style.width = `${w}px`; el.style.height = `${h}px` }
interface MarkOptions { seed: number; /** Bildpunkte über die Box des Elements hinaus, negativ nach innen */ grow?: readonly [x: number, y: number] }
/**
 * Kringel mit dem Rotstift um ein Element. Er erscheint, sobald es gewählt ist (Radio oder Kästchen darin, aria-pressed, aria-current).
 * `always`: steht immer da und zeichnet sich beim Erscheinen, verzögert um `--i` Zeilen (css).
 */
export function circle<T extends HTMLElement>(el: T, { seed, grow: [gx, gy] = [-1, -3], always = false }: MarkOptions & { always?: boolean }): T {
  const mark = layer(`zug kringel${always ? ' immer' : ''}`)
  mark.style.cssText = `left:${-gx}px;top:${-gy}px`; el.classList.add('markiert'); el.append(mark)
  measured(el, (w, full) => { sized(mark, w + gx * 2, full + gy * 2); mark.innerHTML = loop(w + gx * 2, full + gy * 2, seed) })
  return el
}
/** Unterstreichung mit dem Pinsel. `thick`: Strichstärke, `hover`: nur wenn man darauf zeigt oder den Fokus hat */
export function underline<T extends HTMLElement>(el: T, { seed, grow: [gx, gy] = [2, 0], thick = 5, hover = false }: MarkOptions & { thick?: number; hover?: boolean }): T {
  const mark = layer(`zug strich${hover ? ' zeigen' : ''}`)
  mark.style.cssText = `left:${-gx}px;top:calc(100% + ${gy}px);--haar:${(thick * 0.36).toFixed(2)}px`; el.classList.add('markiert'); el.append(mark)
  measured(el, (w) => { sized(mark, w + gx * 2, thick + 4); mark.innerHTML = stroke(w + gx * 2, seed, thick) })
  return el
}
/** Gummistempel: doppelter Rahmen, ungleich eingefärbt. Farbe über `color`, sonst Petrol. */
export function stamp<T extends HTMLElement>(el: T, seed: number): T {
  const mark = layer('bogen'); el.classList.add('stempel'); el.prepend(mark)
  measured(el, (w, full) => { mark.innerHTML = `<g fill="none" stroke="currentColor"><path d="${outline(w - 4, full - 4, 'cut', seed).shape}" transform="translate(2 2)" stroke-width="3"/><path d="${outline(w - 13, full - 13, 'cut', seed + 1).shape}" transform="translate(6.5 6.5)" stroke-width="1.3"/></g>` })
  return el
}

// ---------- Kleine Zeichen, so hoch wie die Schrift ----------
/** Zählstriche mit dem Rotstift, der fünfte quer. Nur Schmuck, die Zahl muss daneben oder als `aria-label` stehen. */
export const tally = (count: number, seed = 1) => svg(`<svg viewBox="0 0 ${tallyWidth(count).toFixed(1)} 20">${tallyMarks(count, seed)}</svg>`, 'zug immer zeichen-klein')
/** Münze der Ori: das Zeichen für den Settebello */
export const coin = () => svg(`<svg viewBox="-13 -13 26 26"><g transform="rotate(-8)"><circle r="11.6" fill="${INK.papier}" stroke="${INK.tusche}" stroke-width="2.1"/>${Array.from({ length: 8 }, (_, i) => `<circle cx="${(Math.cos(i * 0.785) * 7.7).toFixed(2)}" cy="${(Math.sin(i * 0.785) * 7.7).toFixed(2)}" r="1.5" fill="${INK.tusche}"/>`).join('')}<circle r="4.4" fill="${INK.rot}"/></g></svg>`, 'zeichen-klein')

// ---------- Teile für Schachteln ----------
/** Zündhölzer in der halb offenen Lade, schaut rechts heraus. Als `behind`. `k`: Maßstab */
export const matches = (k = 1): Print => ({ w, h: top }) => {
  const x = w - 8, s = (v: number) => (v * k).toFixed(1), step = 9.6 * k, d = `M${x} 5L${(w + 19 * k).toFixed(1)} 6.5L${(w + 19.5 * k).toFixed(1)} ${top - 5}L${x} ${top - 3}Z`
  let out = `<path class="schatten" d="${d}"/><path d="${d}" fill="${INK.papier}" stroke="${INK.tusche}" stroke-width="1.7"/>`
  for (let i = 0; i < Math.floor((top - 14) / step); i++) {
    const y = (13 * k + i * step + (i % 3) * 0.6).toFixed(1), end = (w + 11 * k - ((i * 7) % 4)).toFixed(1)
    out += `<path d="M${w - 6} ${y}H${end}" stroke="${INK.tusche}" stroke-width="${s(5.6)}"/><path d="M${w - 6} ${y}H${end}" stroke="${INK.papier}" stroke-width="${s(3.4)}"/><ellipse cx="${end}" cy="${y}" rx="${s(4.8)}" ry="${s(4)}" fill="${INK.rot}" stroke="${INK.tusche}" stroke-width="1.2"/>`
  }
  return out
}
/** Reibefläche auf der Vorderseite einer geschlossenen Zündholzschachtel. Als `frontPrint`, dazu `front: 'tusche'` */
export const striker: Print = ({ w, h: top, depth }) => { let d = ''; for (let x = 7; x < w - 7; x += 4) d += `M${x} ${(top + 2.5).toFixed(1)}v${depth - 5}`; return `<path d="${d}" stroke="#7a3a22" stroke-width="1.3"/>` }
/** Offene Lasche der Kartenschachtel, schaut rechts heraus. Als `behind` */
export const flap: Print = ({ w, h: top }) => {
  const y = (v: number) => (top * v).toFixed(1), d = `M${w - 4} ${y(0.12)}L${w + 20} ${y(0.2)}C${w + 27} ${y(0.4)} ${w + 26} ${y(0.68)} ${w + 19} ${y(0.84)}L${w - 4} ${y(0.94)}Z`
  return `<path class="schatten" d="${d}"/><path d="${d}" fill="${INK.papier}" stroke="${INK.tusche}" stroke-width="1.9"/><path d="M${w + 6} ${y(0.18)}V${y(0.9)}" stroke="${INK.tusche}" stroke-width="1.2" stroke-dasharray="5 4"/>`
}

/**
 * Regler als Zündholz: Die Länge ist der Wert, der Kopf ist der Griff, bei null ist es abgebrannt.
 * Bedient wird das echte `<input type="range">`, es liegt unsichtbar darüber.
 */
export function matchstick(input: HTMLInputElement): HTMLElement {
  const mark = layer('bogen'), el = h('div', { class: 'zuendholz' }, mark, input); let w = 0
  const draw = () => {
    if (!w) return
    const lo = Number(input.min || 0), v = (Number(input.value) - lo) / (Number(input.max || 100) - lo || 1), x = 22 + (w - 44) * v, f = (a: number) => a.toFixed(1); let ticks = ''
    for (let i = 0; i <= 10; i++) ticks += `M${f(22 + ((w - 44) * i) / 10)} ${i % 5 ? 30.5 : 27}V36.5`
    const head = (g: number) => `M${f(x - 9 - g)} ${f(12.6 - g)}C${f(x - 2)} ${f(10 - g)} ${f(x + 9 + g)} ${f(11.5 - g)} ${f(x + 9.5 + g)} 17.6S${f(x - 1)} ${f(25.6 + g)} ${f(x - 9 - g)} ${f(23 + g)}C${f(x - 11.5 - g)} 19 ${f(x - 11 - g)} 16 ${f(x - 9 - g)} ${f(12.6 - g)}Z`, stick = `M8 15.2L${f(x - 6)} 14.4V21L7.5 20.8Z`
    mark.innerHTML = `<path d="${ticks}M18 37H${f(w - 18)}" stroke="${INK.petrol}" stroke-width="1.8"/><path class="schatten" d="${stick}${head(0)}"/><g class="fokus"><path d="${head(1)}"/><path d="${head(1)}"/></g><path d="${stick}" fill="#e9c98f" stroke="${INK.tusche}" stroke-width="1.6"/><path d="${head(0)}" fill="${v > 0 ? INK.rot : INK.tusche}" stroke="${INK.tusche}" stroke-width="1.8"/><path d="M${f(x - 3)} 14.6C${f(x)} 13.6 ${f(x + 3)} 14 ${f(x + 4.5)} 15.2" stroke="${v > 0 ? INK.papier : '#7a5a48'}" stroke-width="1.6" fill="none"/>`
  }
  input.addEventListener('input', draw)
  measured(el, (width) => { w = width; draw() })
  return el
}
