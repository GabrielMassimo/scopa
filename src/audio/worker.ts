// Rechnet die Klänge im Hintergrund, damit beim Laden kein Bild ruckelt.
import { renderKey } from './keys.ts'

const queue: string[] = [], sent = new Set<string>()
let busy = false
function next() {
  const key = queue.shift()
  if (key === undefined) { busy = false; return }
  const ch = renderKey(key)
  sent.add(key)
  ;(self as unknown as Worker).postMessage({ key, ch }, ch.map((c) => c.buffer))
  // Kurz Luft lassen, damit eilige Wünsche dazwischenkommen
  setTimeout(next, 0)
}
self.onmessage = (e: MessageEvent<{ keys?: string[]; first?: string }>) => {
  // Eine neue Liste ersetzt die alte: Nach einem Ortswechsel zählt nur noch, was dort gebraucht wird
  if (e.data.keys) queue.splice(0, queue.length, ...e.data.keys.filter((k) => !sent.has(k)))
  const i = e.data.first === undefined ? -1 : queue.indexOf(e.data.first)
  if (i > 0) queue.unshift(...queue.splice(i, 1))
  if (!busy) { busy = true; next() }
}
