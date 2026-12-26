/** Kleine Helfer, um DOM zu bauen. Kein Framework. */
export type Kid = Node | string | number | null | false | undefined
type Props = Record<string, string | number | boolean | null | undefined | ((e: never) => void)>

/** Element mit Attributen, `on…` hängt einen Zuhörer an, `false`/`null` lässt ein Attribut weg */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props | null, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(props ?? {})) {
    if (typeof v === 'function') el.addEventListener(k.slice(2), v as unknown as EventListener)
    else if (v === true) el.setAttribute(k, '')
    else if (v !== false && v !== null && v !== undefined) el.setAttribute(k, String(v))
  }
  el.append(...kids.filter((x): x is Node | string | number => x !== null && x !== false && x !== undefined).map((x) => (typeof x === 'number' ? String(x) : x)))
  return el
}
/** Festes SVG aus dem eigenen Code (nie mit fremdem Text füllen) */
export function svg(code: string, cls = ''): SVGSVGElement {
  const t = document.createElement('template'); t.innerHTML = code.trim()
  const el = t.content.firstElementChild as SVGSVGElement
  if (cls) el.setAttribute('class', cls)
  el.setAttribute('aria-hidden', 'true'); el.setAttribute('focusable', 'false')
  return el
}
let count = 0
export const uid = (name: string) => `${name}-${++count}`
/** Text ersetzen und dabei die Auftritts-Animation neu anstoßen */
export function swapText(el: HTMLElement, text: string) {
  if (el.textContent === text) return
  const first = !el.textContent
  const s = h('span', first ? null : { class: 'frisch' }, text); el.replaceChildren(s)
}
/** Kurzer Bedienklang. Die Oberfläche kennt den Klang nicht, sie meldet ihn nur. */
export const sound = (name: 'uiTap' | 'uiOpen') => { dispatchEvent(new CustomEvent('ui-ton', { detail: name })) }
