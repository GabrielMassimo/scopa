// Rechnet die Klänge im Hintergrund, damit beim Laden kein Bild ruckelt.
import { renderKey } from './keys.ts'

const queue: string[] = []
let busy = false
function next() {
  const key = queue.shift()
  if (key === undefined) { busy = false; return }
  const ch = renderKey(key)
  ;(self as unknown as Worker).postMessage({ key, ch }, ch.map((c) => c.buffer))
  // Kurz Luft lassen, damit eilige Wünsche dazwischenkommen
  setTimeout(next, 0)
}
self.onmessage = (e: MessageEvent<{ keys?: string[]; first?: string }>) => {
  if (e.data.keys) queue.push(...e.data.keys)
  const i = e.data.first === undefined ? -1 : queue.indexOf(e.data.first)
  if (i > 0) queue.unshift(...queue.splice(i, 1))
  if (!busy) { busy = true; next() }
}
