import { h, sound, svg, uid, type Kid } from './dom.ts'
import { ICON } from './art.ts'

export interface SheetOptions {
  title: string
  /** Kleine Zeile unter dem Titel */
  sub?: string
  cls?: string
  /** Schmuckband unter dem Titel */
  band?: boolean
  body: Kid[]
  /** Fester Fuß mit Knöpfen */
  foot?: Kid[]
  /** Knopf zum Schließen oben rechts, dazu Tippen daneben */
  closable?: boolean
  /** Wird bei jedem Schließen gerufen, auch mit Escape */
  onClose?: () => void
  /** Bekommt beim Öffnen den Fokus, sonst das Blatt selbst */
  focus?: HTMLElement
}
export interface Sheet { el: HTMLDialogElement; close(): void }

/** Ein Blatt Papier über dem Tisch. Natives <dialog>: Fokusfalle, Escape und Rückgabe des Fokus macht der Browser. */
export function openSheet(host: HTMLElement, o: SheetOptions): Sheet {
  // Schon geschlossene Blätter erst jetzt wegräumen, damit sie ausblenden durften
  host.querySelectorAll('dialog:not([open])').forEach((d) => d.remove())
  const id = uid('blatt')
  let gone = false
  const close = () => { if (el.open) el.close(); done() }
  // `inert`: Während es ausblendet, nimmt das Blatt keine Tipps mehr an
  const done = () => { if (gone) return; gone = true; el.inert = true; o.onClose?.() }
  const paper = h('div', { class: 'papier' },
    h('header', { class: 'kopf' },
      h('h2', { id }, o.title), o.sub ? h('p', { class: 'unterzeile' }, o.sub) : null,
      o.closable ? h('button', { class: 'zu', type: 'button', 'aria-label': 'Schließen', onclick: () => { sound('uiTap'); close() } }, svg(ICON.zu)) : null,
      o.band ? h('div', { class: 'band' }) : null),
    h('div', { class: 'inhalt', tabindex: -1 }, ...o.body),
    o.foot ? h('footer', { class: 'fuss' }, ...o.foot) : null)
  const el = h('dialog', { class: `blatt ${o.cls ?? ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': id, tabindex: -1 }, paper)
  el.addEventListener('close', done)
  el.addEventListener('keydown', (e) => e.stopPropagation())
  if (o.closable) el.addEventListener('pointerdown', (e) => { if (e.target === el) { e.preventDefault(); close() } })
  host.append(el)
  if (typeof el.showModal === 'function') el.showModal(); else el.setAttribute('open', '')
  ;(o.focus ?? el).focus({ preventScroll: true })
  sound('uiOpen')
  return { el, close }
}
/** Alle offenen Blätter ohne Rückfrage schließen */
export function closeAll(host: HTMLElement) { host.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach((d) => d.close()) }

export function button(text: string, onclick: () => void, cls = 'plakette', sub?: string): HTMLButtonElement {
  return h('button', { type: 'button', class: cls, onclick: () => { sound('uiTap'); onclick() } }, h('span', null, text), sub ? h('small', null, sub) : null)
}
