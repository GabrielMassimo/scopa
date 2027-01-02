// Der unterste Rand am Handy. Liegt Scopa als App auf dem Homescreen, endet die Seite auf manchen iPhones um die Höhe der Statusleiste zu früh (WebKit-Fehler 301994).
// In den Streifen darunter kommt kein Bild, nur die Hintergrundfarbe der Seite. Deshalb trägt sie die Farbe des Tisches und wird mit dem Raumlicht heller und dunkler.
// Ob es den Streifen gibt (data-luecke) und dass die Seite nachwächst, wo das iPhone es zulässt, erledigt das kleine Skript in index.html. Ohne ihn bleibt der Grund dunkel.
import { clamp } from '../core/util.ts'
import type { PlaceId } from '../stage/places.ts'

type Rgb = readonly [number, number, number]
/** Tischfarbe an der unteren Bildkante bei vollem Licht und bei Raumlicht 0.2, im fertigen Bild gemessen */
const TABLE: Record<PlaceId, readonly [Rgb, Rgb]> = { caffe: [[208, 157, 110], [120, 83, 46]], porto: [[89, 124, 114], [32, 64, 60]] }

let place: PlaceId = 'caffe', level = 1, on = false
export const rimColor = (at: PlaceId, light: number) => {
  const [full, dim] = TABLE[at], k = clamp((light - 0.2) / 0.8, -0.25, 1)
  return `rgb(${full.map((v, i) => Math.round(dim[i]! + (v - dim[i]!) * k)).join(' ')})`
}
function paint(sec: number) {
  if (!on) return
  const { style, dataset } = document.documentElement
  style.setProperty('--rand-zeit', `${sec}s`); style.setProperty('--rand', rimColor(place, level))
  // Für den nächsten Start, siehe index.html. Vergessen, falls das Symbol neu abgelegt wurde und der Streifen weg ist
  if (level === 1) try { if ('luecke' in dataset) localStorage.setItem('scopa-rand', rimColor(place, 1)); else if (innerHeight > innerWidth) localStorage.removeItem('scopa-rand') } catch { /* voll oder gesperrt */ }
}
/**
 * Am iPhone liegt unten der Strich zum Wischen über dem Bild. So viele Einheiten rücken die Handkarten hochkant nach oben, damit er sie kaum verdeckt.
 * `h`: Höhe des Bildes. Endet die Seite schon über dem Streifen, liegt dort auch der Strich.
 */
export function handLift(h: number) {
  const root = document.documentElement, bar = parseFloat(getComputedStyle(root).getPropertyValue('--u')) || 0
  return 'luecke' in root.dataset && screen.height - h > 20 ? 0 : (Math.min(20, bar) / h) * 8.6
}
export const rim = {
  /** Erst wenn das Spiel zu sehen ist. Beim Laden ist der Streifen dunkel oder hat die Farbe vom letzten Mal */
  start() {
    on = true; paint(0.7)
  },
  place(at: PlaceId) { place = at; paint(0) },
  mood(to: number, sec: number) { level = to; paint(sec) },
}
