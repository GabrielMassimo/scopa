// Grundblatt: ein Stück Papier auf dem Tisch, unten hängt der Hauptknopf als roter Abschnitt an der Perforation
import { h, sound, svg, uid, type Kid } from './dom.ts'
import { tearOff, reprint, thing, underline } from './print/things.ts'
import { stroke, type Edge, type Ink } from './print/tools.ts'

export interface SheetOptions {
  title: string
  /** Unter dem Titel: ein kurzer Satz, ein Stempel */
  sub?: Kid
  /** Kleiner Druck über oder neben dem Titel */
  art?: Kid
  cls?: string
  /** Plakat statt Zettel: oben gerissen, über die ganze Fläche mit dieser Farbe bedruckt */
  poster?: Ink
  body: Kid[]
  /** Knöpfe aus `button`. Der erste ist die Hauptsache und wird abgerissen, alle anderen sind mit dem Pinsel unterstrichen */
  foot?: HTMLButtonElement[]
  /** Kreuz oben rechts, dazu Tippen daneben */
  closable?: boolean
  /** Auch Escape schließt es nicht: Es gibt nur den einen Weg weiter */
  firm?: boolean
  /** Wird bei jedem Schließen gerufen, auch mit Escape */
  onClose?: () => void
  /** Bekommt beim Öffnen den Fokus, wenn mit der Tastatur gespielt wird. Sonst das Blatt selbst */
  focus?: HTMLElement
}
export interface Sheet { el: HTMLDialogElement; close(): void }

type EdgeList = [Edge, Edge, Edge, Edge]
/** Zu flach für Kopf, Inhalt und Knopf übereinander (Telefon quer): Dann hängt der Abschnitt rechts. Gleiche Bedingung in css/sheet.css */
const flat = matchMedia('(min-aspect-ratio: 1/1) and (max-height: 500px)')
/** Kanten von Blatt und Abschnitt, `top` ist die Oberkante */
const edges = (top: Edge) => (flat.matches ? [[top, 'seam', 'cut', 'cut'], [top, 'cut', 'cut', 'seam']] : [[top, 'cut', 'seam', 'cut'], ['seam', 'cut', 'cut', 'cut']]) as [EdgeList, EdgeList]

/** Zuletzt mit der Tastatur bedient? Nur dann gehört der Fokus samt Rahmen auf einen Knopf */
let keys = false
addEventListener('keydown', () => { keys = true }, true); addEventListener('pointerdown', () => { keys = false }, true)

/** Kreuz mit dem Rotstift */
const cross = () => svg(`<svg viewBox="0 0 24 24"><g transform="rotate(46 12 12) translate(-1 9.500)">${stroke(27, 5, 3.4)}</g><g transform="rotate(-47 12 12) translate(-1 9.500)">${stroke(26, 9, 3.4)}</g></svg>`, 'zug immer')

/** Ein Blatt Papier über dem Tisch. Natives <dialog>: Fokusfalle, Escape und Rückgabe des Fokus macht der Browser. */
export function openSheet(host: HTMLElement, o: SheetOptions): Sheet {
  // Schon geschlossene Blätter erst jetzt wegräumen, damit sie ausblenden durften
  host.querySelectorAll('dialog:not([open])').forEach((d) => d.remove())
  const id = uid('blatt'), [main, ...more] = o.foot ?? [], seed = o.title.length * 3 + 7
  let gone = false
  const close = () => { if (el.open) el.close(); done() }
  // Reißt der Abschnitt schon ab, gilt, was er sagt
  const held = () => !!main?.hasAttribute('data-ab'), leave = () => { if (!held()) close() }
  const turn = () => { const [a, b] = edges(o.poster ? 'torn' : 'saw'); reprint(paper, { edge: a }); if (main) reprint(main, { edge: b }) }
  // `inert`: Während es ausblendet, nimmt das Blatt keine Tipps mehr an
  const done = () => { if (gone) return; gone = true; el.inert = true; flat.removeEventListener('change', turn); o.onClose?.() }
  const content = h('div', { class: 'blatt-inhalt', tabindex: -1 }, ...o.body)
  const paper = thing(h('div', { class: 'blatt-papier' },
    h('header', { class: 'blatt-kopf' }, o.art, h('h2', { id }, o.title), typeof o.sub === 'string' ? h('p', null, o.sub) : o.sub),
    content,
    more.length ? h('div', { class: 'blatt-worte' }, ...more.map((b, i) => { b.className = 'blatt-wort'; underline(b.querySelector('span')!, { seed: seed + i, grow: [3, -1], thick: 5, hover: more.length > 2 }); return b })) : null,
    o.closable ? h('button', { class: 'blatt-zu', type: 'button', 'aria-label': 'Schließen', onclick: () => { sound('uiTap'); leave() } }, cross()) : null), { seed, line: 1.9, plate: o.poster, margin: 9 })
  if (main) { main.className = 'blatt-abriss'; thing(main, { seed: seed + 2, plate: 'rot', line: 1.9 }) }
  const el = h('dialog', { class: `blatt ${o.cls ?? ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': id, tabindex: -1 }, h('div', { class: 'blatt-lage' }, paper, main))
  turn(); flat.addEventListener('change', turn)
  el.addEventListener('close', done)
  const stay = (e: Event) => { if (o.firm || held()) e.preventDefault() }
  el.addEventListener('cancel', stay)
  el.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') stay(e); if (e.key === 'Enter' && e.target === el) o.focus?.click() })
  // Tippen daneben schließt erst beim Loslassen, sonst träfe der Klick, was darunter liegt. Ein Zug aus dem Blatt heraus zählt nicht
  let beside = false
  if (o.closable) { el.addEventListener('pointerdown', (e) => { beside = e.target === el }); el.addEventListener('click', (e) => { if (beside && e.target === el) leave() }) }
  host.append(el)
  if (typeof el.showModal === 'function') el.showModal(); else el.setAttribute('open', '')
  // Ist mehr da, als hinpasst, lässt es sich auch mit den Pfeiltasten schieben
  const long = content.scrollHeight > content.clientHeight + 1
  if (long) content.tabIndex = 0
  ;(keys ? o.focus ?? (long ? content : el) : el).focus({ preventScroll: true })
  sound('uiOpen')
  return { el, close }
}
/** Alle offenen Blätter ohne Rückfrage schließen */
export function closeAll(host: HTMLElement) { host.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach((d) => d.close()) }

/** Knopf für ein Blatt. Der rote Abschnitt reißt erst ab, dann geschieht, was er sagt: Das Blatt geht, während er noch fällt. Mit `data-bleibt` bleibt er dran */
export function button(text: string, onclick: () => void, cls = '', sub?: string): HTMLButtonElement {
  const el = h('button', { type: 'button', class: cls, onclick: () => {
    if (!el.classList.contains('blatt-abriss') || el.hasAttribute('data-bleibt')) { sound('uiTap'); onclick(); return }
    if (el.hasAttribute('data-ab')) return
    sound('uiTap')
    void Promise.race([tearOff(el), new Promise((ok) => setTimeout(ok, 300))]).then(() => { if (el.isConnected && el.closest('dialog')?.open !== false) onclick() })
  } }, h('span', null, text), sub ? ' ' : null, sub ? h('small', null, sub) : null)
  return el
}
