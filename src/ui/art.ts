// Gezeichnetes der Oberfläche: Etiketten der Gegner, Farbzeichen der Karten. Alles eigene SVG.
import type { Level, Suit } from '../game/types.ts'
import { elephant, owl, rooster } from './print/animals.ts'
import type { Print } from './print/things.ts'
import { halftone, INK, place, plate, type Ink } from './print/tools.ts'

/** Etiketten der drei Zündholzschachteln im Menü, gezeichnet für `size`. Die Eule steht hochkant. Beim Gewählten druckt Rot mit, die anderen liegen in Petrol und Tusche da. */
const LABELS: Record<Level, { size: readonly [number, number]; art: (id: string, hot: Ink) => string }> = {
  leicht: { size: [112, 70], art: (id, hot) => halftone(id, 'petrol', 4.4, 1.35) + `<circle class="platte" cx="80" cy="32" r="29" fill="url(#${id})"/>` + plate(-3, 62, 118, 12, hot, 3) + place(rooster({ comb: hot === 'rot' ? 'rot' : 'tusche' }), 50, 2, 60, 62) },
  mittel: { size: [86, 89], art: (_, hot) => plate(4.5, 4.5, 77, 50, hot, 8) + place(owl({ body: 'papier', paper: hot, eyes: hot }), 23, 6, 40, 47.5) },
  schwer: { size: [112, 70], art: (_, hot) => `<circle class="platte" cx="30" cy="31" r="25" fill="${INK[hot]}"/>` + plate(-3, 62, 118, 12, 'petrol', 3) + place(elephant({ cloth: 'papier' }), -1, 8, 59, 56) },
}
/** Wappentier in Papierfarbe, rechts auf dem roten Abschnitt der Hauptmarke */
export const crest = (level: Level): Print => ({ w, h }) => {
  const code = { leicht: rooster({ body: 'papier', paper: 'rot', comb: 'tusche' }), mittel: owl({ body: 'papier', paper: 'rot' }), schwer: elephant({ body: 'papier', paper: 'rot', cloth: 'tusche' }) }[level], size = h * 0.84
  return place(code, w - size - h * 0.16, (h - size) / 2, size, size)
}
/** Rand eines Luftpost-Umschlags: schräge Streifen in Rot und Petrol, in der Mitte bleibt das Papier frei */
export const airmail: Print = ({ w, h }) => {
  const rim = 5.5, step = 27; let red = '', green = ''
  for (let x = -h * 0.6, i = 0; x < w + h * 0.6; x += step / 2, i++) { const d = `M${x.toFixed(1)} ${h}h7.5L${(x + 7.5 + h * 0.6).toFixed(1)} 0h-7.5Z`; if (i % 2) green += d; else red += d }
  return `<path class="platte" d="${red}" fill="${INK.rot}"/><path class="platte" d="${green}" fill="${INK.petrol}"/><path d="M${rim} ${rim + 0.6}L${w - rim} ${rim - 0.4}L${w - rim - 0.5} ${h - rim}L${rim - 0.4} ${h - rim - 0.5}Z" fill="${INK.papier}"/>`
}
/** Der Kaffee, um den gespielt wurde: ausgespart auf dunkler Platte, `ground` ist deren Farbe */
export const espresso = (ground: Ink) => { const G = INK[ground], W = INK.papier; return `<svg viewBox="0 0 208 176" aria-hidden="true">
<path d="M10 142c34-4 140-4 172 0-3 15-34 26-86 26S13 157 10 142z" fill="${W}"/><path d="M36 152c30 8 92 8 122-1" fill="none" stroke="${G}" stroke-width="2.6" stroke-linecap="round"/>
<path d="M150 88c26-9 40 5 34 23-5 15-25 21-45 15" fill="none" stroke="${W}" stroke-width="9" stroke-linecap="round"/>
<path d="M35 74c0 42 14 72 43 74h36c29-2 43-32 43-74z" fill="${W}" stroke="${G}" stroke-width="3.4" stroke-linejoin="round"/>
<path d="M39 97l10 13 11-14 11 15 12-15 12 15 12-15 12 15 11-14 11 14 10-13-2 13-9 13-10-13-11 14-12-15-12 15-12-15-12 15-11-14-10 13-9-12z" fill="${INK.rot}"/>
<path d="M34 74c0-8 28-13 62-13s62 5 62 13-28 14-62 14-62-6-62-14z" fill="${W}" stroke="${G}" stroke-width="3.4"/><path d="M44 75c4-6 26-8 52-8s48 3 52 8c-5 6-26 8-52 8s-47-3-52-8z" fill="${INK.tusche}"/><path d="M58 76c12-4 27-5 41-4" fill="none" stroke="${INK.ocker}" stroke-width="2.6" stroke-linecap="round"/>
<g fill="${W}"><path d="M74 50c-13-13 8-20-1-36 17 14-2 22 8 36-2 3-5 3-7 0z"/><path d="M102 48c-15-15 11-23 0-42 20 17-1 26 9 42-2 3-6 3-9 0z"/></g>
</svg>` }
/** Etikett einer Zündholzschachtel als `print` für `thing`, wächst mit der Schachtel */
export const label = (level: Level, chosen: boolean): Print => ({ w, h, id }) => {
  const { size, art } = LABELS[level]
  return `<g transform="scale(${(w / size[0]).toFixed(4)} ${(h / size[1]).toFixed(4)})">${art(`${id}r`, chosen ? 'rot' : 'petrol')}</g>`
}

/** Farbzeichen, stark vereinfacht */
export const SUIT_ICON: Record<Suit, string> = {
  ori: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.500" fill="#e2a93b" stroke="#8a5a14" stroke-width="1.200"/><circle cx="12" cy="12" r="6" fill="none" stroke="#b93a22" stroke-width="1.400"/><path d="M12 7l1.400 3.600L17 12l-3.600 1.400L12 17l-1.400-3.600L7 12l3.600-1.400z" fill="#8a5a14"/></svg>`,
  coppe: `<svg viewBox="0 0 24 24"><path d="M4.500 3h15c0 7-3 10.500-6 11.500v3.500l4 3h-11l4-3v-3.500C7.500 13.500 4.500 10 4.500 3z" fill="#b93a22" stroke="#5c0d15" stroke-width="1.200" stroke-linejoin="round"/><path d="M5.200 6.500h13.600" stroke="#e2a93b" stroke-width="1.600"/></svg>`,
  spade: `<svg viewBox="0 0 24 24"><path d="M20.500 2.500l-1 5L9.500 17.500l-3-3L16 4z" fill="#7f97bd" stroke="#1b2f55" stroke-width="1.200" stroke-linejoin="round"/><path d="M4.500 13l6.500 6.500M7.500 16.500l-4.500 4.500" stroke="#b98a3e" stroke-width="2.400" stroke-linecap="round"/></svg>`,
  bastoni: `<svg viewBox="0 0 24 24"><path d="M19 2c3 1 3.500 4 2 6L7.500 21.500 3 21l-.5-4L15 3.500C16 2.200 17.500 1.600 19 2z" fill="#3f8152" stroke="#17402a" stroke-width="1.200" stroke-linejoin="round"/><path d="M10 11.500L7.500 9M13.500 13.500l2.500 1.500M14 7l-1-2.500" stroke="#17402a" stroke-width="1.800" stroke-linecap="round"/></svg>`,
}
