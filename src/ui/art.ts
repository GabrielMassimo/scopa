// Gezeichnetes der Oberfläche: Etiketten der Gegner, Ansichtskarten der Orte, Farbzeichen der Karten. Alles eigene SVG.
import { makeRandom } from '../core/util.ts'
import type { Level, Suit } from '../game/types.ts'
import { elephant, owl, rooster } from './print/animals.ts'
import type { Print } from './print/things.ts'
import { halftone, INK, outline, place, plate, wear, type Ink } from './print/tools.ts'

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

// ---------- Ansichtskarten ----------
/** Mehrfarbendruck wie auf Reiseplakaten der 50er: Die Bilder brauchen mehr Farben als die fünf der Werkstatt */
const TINTS = { holz: '#4a2412', leiste: '#8f4f22', samt: '#7a1b22', nachtblau: '#24385f', berg: '#152340', lampe: '#f4c35a', marmor: 'var(--marmor)', ader: '#c89663', nacht: '#14203c', see: '#1f5c66', tuerkis: '#35b7ae', schaum: '#eaf6ec', koralle: '#e2553d', zitrone: '#f2c230', aprikose: '#f0a067', creme: '#fce0b5', tinte: '#0e1a2b' } as const
type Tint = keyof typeof TINTS
const T = TINTS, fill = (d: string, tint: Tint | Ink, more = '') => `<path d="${d}" fill="${tint in T ? T[tint as Tint] : INK[tint as Ink]}"${more}/>`
const line = (d: string, color: string, width: number, more = '') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${more}/>`
/** Rasterpunkte in einer Bildfarbe, für die Übergänge zwischen zwei Flächen */
const raster = (id: string, tint: Tint, pitch: number, r: number) => `<pattern id="${id}" width="${pitch}" height="${pitch}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="${pitch / 2}" cy="${pitch / 2}" r="${r}" fill="${T[tint]}"/></pattern>`
const at = (v: number) => v.toFixed(1)
/** Feuerwerk mit der Feder: spitze Strahlen, die am Ende etwas fallen, davor ein Punkt */
function burst(x: number, y: number, r: number, n: number, tints: Tint[]): string {
  let out = ''
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.2, k = r * (i % 2 ? 0.74 : 1), c = Math.cos(a), s = Math.sin(a), tint = tints[i % tints.length]!, w = r * 0.045, p = (q: number, off = 0) => `${at(x + c * k * q - s * off)} ${at(y + s * k * q + c * off + q * q * r * 0.1)}`
    out += fill(`M${p(0.26)}L${p(0.66, w)}L${p(0.86)}L${p(0.66, -w)}Z`, tint) + `<circle cx="${at(x + c * k)}" cy="${at(y + s * k + r * 0.1)}" r="${at(r * 0.055)}" fill="${T[tint]}"/>`
  }
  return out
}
/** Ein Bild hat 144 x 176 Punkte. `ink` macht die Tuschelinien auf der kleinen Karte kräftiger */
type View = (id: string, ink: number) => string
export interface Picture { view: View; /** auf der Briefmarke, 27 x 34 */ motif: string }
const SMOKE = 'M101 68C95 63 98 56 103 55C99 50 103 44 109 44C107 38 111 33 117 33C117 28 122 25 127 27V44C125 48 121 49 118 48C118 52 115 55 111 54C113 58 110 62 107 62C108 65 107 67 106 68Z'
/** Caffè: Bogenfenster mit rauchendem Ätna, Wandlampe, Espresso auf Marmor */
const caffeView: View = (id, k) => {
  const ink = (d: string, w = 1.5) => line(d, INK.tusche, w * k)
  let boards = ''; for (let x = 7; x < 144; x += 13.5) boards += `M${x} -2V116`
  return raster(`${id}h`, 'aprikose', 3.4, 1.05) + raster(`${id}l`, 'lampe', 4.2, 1.05)
    + fill('M-2 -2H146V120H-2Z', 'holz') + ink(boards, 1) + `<circle cx="25" cy="60" r="35" fill="${T.leiste}"/><circle cx="25" cy="60" r="35" fill="url(#${id}l)"/>`
    // Fenster
    + fill('M53 112V47A38 38 0 0 1 129 47V112Z', 'leiste') + ink('M53 112V47A38 38 0 0 1 129 47V112') + fill('M60 104V47A31 31 0 0 1 122 47V104Z', 'nachtblau')
    + `<clipPath id="${id}w"><path d="M60 104V47A31 31 0 0 1 122 47V104Z"/></clipPath><g clip-path="url(#${id}w)"><path d="M58 70C78 66 104 73 124 68V104H58Z" fill="url(#${id}h)"/>${fill('M58 83C78 79 104 86 124 81V104H58Z', 'aprikose')}`
    + fill('M66 38l1.3 .2-.2 1.3-1.3-.2zM74 27l1.5 .2-.2 1.4-1.4-.1zM82 34l1.2 .1-.1 1.2-1.2-.1zM70 58l1.3 .1-.2 1.2-1.2-.1zM85 55l1.3 .1-.1 1.2-1.3-.1zM97 24l1.3 .1-.1 1.2-1.3-.1zM79 65l1.2 .1-.1 1.2-1.2-.1z', 'papier')
    + fill(SMOKE, 'papier') + ink(SMOKE, 1.1) + ink('M107 55C110 55 111 52 110 50M113 45C116 45 118 42 117 39', 0.9)
    + fill('M58 100C76 95 90 85 99 68L102 70 105 67.5 109 69C113 81 118 90 124 94V106H58Z', 'berg') + fill('M99 68L102 70 105 67.5 109 69 111 74 108.5 78 107 87 104.5 78.5 102 82.5 100.5 74.5 96 76Z', 'rot') + ink('M58 100C76 95 90 85 99 68L102 70 105 67.5 109 69C113 81 118 90 124 94', 1.3)
    + fill('M64 99.5h2.5v2.5h-2.5zM69 97.5h2v2.3h-2zM74 100h3v2.4h-3zM81 98.5h2.2v2.5h-2.2zM98 99h2.5v2.4h-2.5zM106 97.5h2.2v2.2h-2.2zM112 100h2.7v2.4h-2.7zM86 100.5h2v2h-2z', 'lampe') + '</g>'
    + fill('M89.5 16H92.5V104H89.5ZM60 45.5H122V48.5H60Z', 'leiste') + ink('M89.5 16V45.5M92.5 16V45.5M89.5 48.5V104M92.5 48.5V104M60 45.5H89.5M92.5 45.5H122M60 48.5H89.5M92.5 48.5H122', 0.8) + ink('M60 104V47A31 31 0 0 1 122 47V104Z', 1.4) + fill('M49 103H133V109.5H49Z', 'leiste') + ink('M49 103H133V109.5H49Z', 1.4)
    // Wandlampe
    + fill('M3 74C-1 74-2 92 3 96C8 94 8 77 3 74Z', 'ocker') + ink('M3 74C-1 74-2 92 3 96C8 94 8 77 3 74Z', 1.3) + line('M4 86C16 92 25 88 25 74', INK.tusche, 6.4) + line('M4 86C16 92 25 88 25 74', INK.ocker, 3.4) + fill('M17 40H33L43 68C33 72.5 17 72.5 7 68Z', 'lampe') + fill('M17 40H22L17 71C13 70.5 9.5 69.5 7 68ZM26 40H29L32 71L27 71.5Z', 'papier') + ink('M17 40H33L43 68C33 72.5 17 72.5 7 68ZM21 41L16 70M25 41V71M29 41L34 70')
    // Sofa und Tisch
    + fill('M-2 124C10 109 34 105 72 105S134 109 146 124V150H-2Z', 'samt') + ink('M-2 124C10 109 34 105 72 105S134 109 146 124M20 113C17 120 16 128 17 136M44 107C42 114 41 122 42 130M72 105V128M100 107C102 114 103 122 102 130M124 113C127 120 128 128 127 136', 1.4)
    + fill('M-2 137C36 124 108 124 146 137V180H-2Z', 'marmor') + line('M-2 141C36 128 108 128 146 141', INK.papier, 2) + ink('M-2 137C36 124 108 124 146 137', 1.8) + line('M96 135C104 141 101 147 112 151M112 151C121 154 124 150 133 156M112 151C109 158 113 163 107 171', T.ader, 1.1)
    // Zwei Karten, vorn das Ass der Ori
    + `<g transform="translate(111 153) rotate(24)">${fill('M-10 -16H10V16H-10Z', 'petrol') + ink('M-10 -16H10V16H-10Z')}</g><g transform="translate(103 155) rotate(8)">${fill('M-8 -14H14V20H-8Z', 'tusche', ' fill-opacity=".27"') + fill('M-11 -17H11V17H-11Z', 'papier') + ink('M-11 -17H11V17H-11Z')}<circle r="6.6" fill="${INK.ocker}"/><circle r="6.6" fill="none" stroke="${INK.tusche}" stroke-width="${1.2 * k}"/><circle r="2.6" fill="${INK.rot}"/></g>`
    // Espresso
    + fill('M8 164C20 174 78 174 92 161C97 170 84 176 60 177H28C12 176 4 170 8 164Z', 'tusche', ' fill-opacity=".27"') + `<ellipse cx="46" cy="160" rx="41" ry="10" fill="${INK.papier}" stroke="${INK.tusche}" stroke-width="${1.7 * k}"/>` + fill('M11 162l4 2.5 1-3.3zM20 166l4.5 1.8 .5-3.3zM33 168.5l4.5 .8-.8-3.3zM56 169.3l4.5-.8-3.3-2.6zM69 167l4.3-1.8-3.7-2zM80 163l3.5-2.5-4-.8z', 'rot') + fill('M15.5 165l4 1.7 .2-3zM26.5 168l4.5 .8-.3-3zM43 169.8h5l-2.5-3zM62.5 168.5l4.5-1-3.3-2.3zM75 165.3l4-1.9-3.7-1.5z', 'petrol')
    + line('M70 134C86 128 90 147 67 149', INK.tusche, 7 + 1.7 * k) + line('M70 134C86 128 90 147 67 149', INK.papier, 5) + fill('M17 126C17 146 25 159 38 160.5H52C65 159 73 146 73 126Z', 'papier') + fill('M19 139L25 145.5 32 137 39 146 46 137.5 53 146 60 137 66 145 71 138.5 69.5 145 66 151 60 144 53 153 46 144.5 39 153 32 144 25.5 151 21 146Z', 'rot') + ink('M17 126C17 146 25 159 38 160.5H52C65 159 73 146 73 126', 1.7)
    + `<ellipse cx="45" cy="126" rx="28" ry="6.5" fill="${INK.papier}" stroke="${INK.tusche}" stroke-width="${1.7 * k}"/><ellipse cx="45" cy="126.5" rx="23" ry="4.6" fill="${INK.tusche}"/>` + line('M27 126C33 123.8 42 123.3 50 123.8', INK.ocker, 1.4) + fill('M36 117C30 110 40 106 35.5 97C44 105 34 110 39.5 117C38.5 118.5 37 118.5 36 117ZM51 116C44 108 55 103 50 93C60 102 49 108 55 116C54 117.5 52 117.5 51 116Z', 'papier')
}
/** Palermo: Monte Pellegrino zur blauen Stunde, Leuchtturm, Feuerwerk für Santa Rosalia, davor ein Lampara-Boot */
const portoView: View = (id, k) => {
  const ink = (d: string, w = 1.5) => line(d, T.tinte, w * k)
  return raster(`${id}h`, 'see', 3.6, 1.15) + raster(`${id}l`, 'aprikose', 3.6, 1.15) + raster(`${id}z`, 'zitrone', 3.2, 1.05)
    + fill('M-2 -2H146V106H-2Z', 'nacht') + `<path d="M-2 44C40 39 96 47 146 41V62H-2Z" fill="url(#${id}h)"/>` + fill('M-2 55C40 50 96 58 146 52V106H-2Z', 'see') + `<path d="M-2 68C40 64 96 71 146 66V84H-2Z" fill="url(#${id}l)"/>` + fill('M-2 79C40 75 96 82 146 77V106H-2Z', 'aprikose') + fill('M-2 92C40 89 96 94 146 91V106H-2Z', 'creme')
    + fill('M10 12l1.3 .2-.2 1.3-1.3-.2zM86 8l1.4 .1-.1 1.4-1.4-.1zM96 36l1.3 .1-.1 1.2-1.3-.1zM136 14l1.4 .1-.2 1.4-1.3-.1zM140 40l1.2 .1-.1 1.2-1.2-.1zM8 46l1.2 .1-.1 1.2-1.2-.1zM80 48l1.2 .1-.1 1.2-1.2-.1z', 'schaum')
    + burst(43, 28, 25, 18, ['zitrone', 'koralle', 'zitrone', 'schaum']) + burst(86, 19, 12, 12, ['koralle', 'creme']) + line('M46 56C46 50 45 46 43.5 42', T.creme, 1.1 * k, ' stroke-dasharray="1.5 4"')
    // Monte Pellegrino: oben flach, steile Flanken, unten die Lichter der Stadt
    + fill('M-2 103V80L7 77 13 67 21 60 34 57.5 58 58.5 70 57 77 63 81 72 90 77 97 87 110 94 116 103Z', 'berg') + fill('M58 58.5L70 57 77 63 81 72 90 77 97 87 110 94 100 96 88 92 79 83 71 79 69 68ZM21 60L34 57.5 30 66 24 74 20 86 12 84 13 67Z', 'nachtblau') + ink('M-2 80L7 77 13 67 21 60 34 57.5 58 58.5 70 57 77 63 81 72 90 77 97 87 110 94', 1.4) + ink('M42 62L38 74 42 84M56 64L59 76 54 88M71 79L66 90', 0.9)
    + fill('M4 97h2.2v3h-2.2zM10 95h2v2.5h-2zM16 98h2.5v2.5h-2.5zM24 96h2v3h-2zM31 98h2.5v2.5h-2.5zM39 95.5h2v3h-2zM47 98h2v2.5h-2zM54 96h2.5v3h-2.5zM63 98h2v2.5h-2zM70 96h2v3h-2zM78 98.5h2.5v2.2h-2.5z', 'zitrone')
    // Meer, von hinten nach vorn heller
    + fill('M-2 102.5H146V180H-2Z', 'see') + fill('M-2 128C12 125 22 131 36 128S62 125 76 128 102 131 116 128 134 125 146 128V180H-2Z', 'tuerkis') + fill('M-2 163C10 160 24 166 38 163S66 160 80 163 106 166 120 163 136 160 146 163V180H-2Z', 'see')
    + line('M36 107H56M41 112H50M34 117H58M44 122H53', T.zitrone, 1.7) + line('M59 107H64M30 112H36M62 117H66M37 122H40', T.koralle, 1.7) + line('M76 108H92M6 109H16M4 120H15M78 116H88M96 122H106', T.creme, 1.2) + line('M4 136H16M118 138H134M110 145H122M126 156H140M4 150H12M8 171H26M60 172H84M104 170H122', T.schaum, 1.4) + ink('M-2 102.5H92', 1.2)
    // Mole und Leuchtturm, seine Strahlen sind harte Keile
    + `<path d="M121 46.5L68 36 58 45 67 53.5Z" fill="url(#${id}z)"/>` + fill('M121 46.5L95 41V50ZM123 46.5L148 38V54Z', 'zitrone') + fill('M88 109C90 101 97 99 102 100L108 95H146V113H92C89 113 87 112 88 109Z', 'tinte') + fill('M97 104l6-2 4 3-5 3zM111 101l8-1 3 4-8 2zM128 100l9 0 4 5-10 1zM104 109l7-1.5 6 3h-12zM123 109l8-1 4 3h-11z', 'see')
    + fill('M114.5 57H129.5L133.5 98H110.5Z', 'schaum') + fill('M113.8 64H130.2L131.2 74H112.8ZM111.9 84H132.1L133.1 94H110.9Z', 'koralle', ' transform="translate(.8 .5)"') + fill('M126 57H129.5L133.5 98H128Z', 'tinte', ' fill-opacity=".27"') + ink('M114.5 57H129.5L133.5 98H110.5Z') + fill('M119.5 78h4.5v5h-4.5z', 'tinte')
    + fill('M111 52.5H133V57H111Z', 'tinte') + fill('M116.5 41H127.5V52.5H116.5Z', 'zitrone') + ink('M116.5 41H127.5V52.5H116.5ZM122 41V52.5', 1.3) + fill('M114 41.5C115 35 118.5 32.5 122 32.5S129 35 130 41.5Z', 'koralle') + ink('M114 41.5C115 35 118.5 32.5 122 32.5S129 35 130 41.5ZM122 32.5V27.5', 1.4)
    // Boot: vorn und hinten spitz, bunt bemalt, am Bug das Auge und die Fischerlampe
    + fill('M8 159C30 153 90 153 116 158C112 166 92 168 62 168S14 167 8 159Z', 'tinte', ' fill-opacity=".5"') + ink('M27 129V104M27 106H15', 2) + fill('M10 107H20L22.5 117H7.5Z', 'zitrone') + ink('M10 107H20L22.5 117H7.5ZM15 107V104', 1.4)
    + fill('M7 123L13 121C30 137 82 140 108 126L114 127C112 143 103 157 92 161C74 165 44 165 29 161C17 156 9 141 7 123Z', 'nachtblau') + fill('M7 123L13 121C30 137 82 140 108 126L114 127L113 133C86 148 30 145 8.3 130Z', 'zitrone') + fill('M8.3 130C30 145 86 148 113 133L111.3 139.5C84 154 34 151 10.2 137.5Z', 'koralle', ' transform="translate(.7 .6)"') + fill('M10.2 137.5C34 151 84 154 111.3 139.5L109 145C84 158 38 156 12.6 144Z', 'schaum')
    + ink('M7 123L13 121C30 137 82 140 108 126L114 127C112 143 103 157 92 161C74 165 44 165 29 161C17 156 9 141 7 123Z', 1.9) + ink('M8.3 130C30 145 86 148 113 133M10.2 137.5C34 151 84 154 111.3 139.5M12.6 144C38 156 84 158 109 145', 1.1)
    + line('M36 149.5l5 4.5 5-3.5 5 4 5-3.5 5 3.5 5-4 5 3.5 5-4.5 5 3 5-4.5', T.koralle, 1.6) + `<g transform="rotate(16 19 137)"><ellipse cx="20" cy="137.5" rx="6.2" ry="4.2" fill="${T.schaum}" stroke="${T.tinte}" stroke-width="${1.3 * k}"/><circle cx="20.5" cy="137.5" r="2.3" fill="${T.tinte}"/></g>`
    + fill('M52 135C52 127 58 125 62 126C64 120 73 119 77 124C83 121 91 124 93 131C80 136 66 137 52 135Z', 'petrol') + line('M55 134L66 122M61 135.5L74 121.5M69 136L82 123M77 135.5L88 126M85 134L91 129M58 127L70 136M65 122L80 135M74 121.5L87 133M83 123.5L92 130', T.creme, 0.7) + ink('M52 135C52 127 58 125 62 126C64 120 73 119 77 124C83 121 91 124 93 131') + `<g fill="${T.koralle}" stroke="${T.tinte}" stroke-width="1"><circle cx="58" cy="129" r="2.6"/><circle cx="72" cy="122.5" r="2.6"/><circle cx="87" cy="127" r="2.6"/></g>`
}
/** Büttenrand, wie ihn Ansichtskarten damals hatten: rundum kleine, ungleiche Wellen. Als `shape` für `thing` */
export const deckle = (seed: number, pitch = 4.6, deep = 1.1) => (w: number, h: number) => {
  const r = makeRandom(seed * 977 + 5), sides = [[0, 0, w, 0], [w, 0, w, h], [w, h, 0, h], [0, h, 0, 0]] as const; let d = 'M0 0'
  for (const [ax, ay, bx, by] of sides) {
    const len = Math.hypot(bx - ax, by - ay), n = Math.max(3, Math.round(len / pitch)), ux = (bx - ax) / len, uy = (by - ay) / len, p = (t: number, q: number) => `${at(ax + ux * t - uy * q)} ${at(ay + uy * t + ux * q)}`
    for (let i = 0; i < n; i++) d += `Q${p((len * (i + 0.5)) / n, deep * (1.4 + r()))} ${i === n - 1 ? p(len, 0) : p((len * (i + 1)) / n, (r() - 0.6) * deep * 0.8)}`
  }
  return d + 'Z'
}
/** Briefmarken, ausgespart auf Rot: Zitrone und Sardine */
const lemon = `<path d="M5 18C5 12 10 9 15 10C18 10.5 19 12.5 22.5 12C22 15 23 17 21 20.5C18 26 11 26.5 7.5 23C6 21.5 5 20 5 18Z" fill="${INK.papier}"/><path d="M14 9.5C13 6.5 15 5 20 5.5C19.5 8.5 17 10 14 9.5Z" fill="${INK.papier}"/><path d="M9 18C9.5 15.5 11 14 13 13.7" stroke="${INK.rot}" stroke-width="1.2" fill="none"/>`
const sardine = `<path d="M4 16.5C7 11 14 10.5 18.5 15L23 11.5C22 15 22 18 23 21.5L18.5 18C14 22.5 7 22 4 16.5Z" fill="${INK.papier}"/><circle cx="8" cy="15.5" r="1.1" fill="${INK.rot}"/><path d="M5 26q2-1.8 4.2 0t4.2 0 4.2 0 4.2 0M5 7.5q2-1.8 4.2 0t4.2 0 4.2 0 4.2 0" stroke="${INK.papier}" stroke-width="1.1" fill="none"/><path d="M11 13.5C12 15.5 12 17.5 11 19.5" stroke="${INK.rot}" stroke-width="1.1" fill="none"/>`
/** Ansichtskarte als `print` für `thing`: weißer Rand, Bild, unten Platz für den Namen. Gezeichnet für 160 x 226, wächst mit. Auf der gewählten klebt eine abgestempelte Marke, sonst steht dort nur das leere Feld */
export const postcard = ({ view, motif }: Picture, o: { small?: boolean; chosen?: boolean } = {}): Print => ({ w, h, id }) => {
  const edge = outline(144, 176, 'cut', 5).shape
  const mark = o.small ? '' : !o.chosen ? `<path d="M125 190H149V217H125Z" fill="none" stroke="${INK.petrol}" stroke-width="1.2" stroke-dasharray="2.5 2.3"/>`
    : `<g class="marke-klebt"><g transform="translate(121 180) rotate(4)">${fill('M2 3H29V37H2Z', 'tusche', ' fill-opacity=".27"')}<path d="${outline(27, 34, 'perf', 3).shape}" fill="${INK.papier}" stroke="${INK.tusche}" stroke-width="1"/>${plate(3, 3.2, 21, 27.5, 'rot', 4)}${motif}</g><path d="M118 183q3.5-3 7 0t7 0 7 0M117 188q3.5-3 7 0t7 0 7 0M118 193q3.5-3 7 0t7 0 7 0" fill="none" stroke="${INK.tusche}" stroke-width="1.2"/></g>`
  return `<g transform="scale(${(w / 160).toFixed(4)} ${(h / 226).toFixed(4)})"><clipPath id="${id}b"><path d="${edge}"/></clipPath><g transform="translate(8 8)"><g clip-path="url(#${id}b)">${view(id, o.small ? 1.35 : 1)}</g><path d="${edge}" fill="none" stroke="${INK.tusche}" stroke-width="${o.small ? 1.7 : 1.3}"/></g>${wear(8, 8, 144, 176, 12, 0.07)}${mark}</g>`
}
export const caffe: Picture = { view: caffeView, motif: lemon }, porto: Picture = { view: portoView, motif: sardine }

/** Farbzeichen, stark vereinfacht */
export const SUIT_ICON: Record<Suit, string> = {
  ori: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.500" fill="#e2a93b" stroke="#8a5a14" stroke-width="1.200"/><circle cx="12" cy="12" r="6" fill="none" stroke="#b93a22" stroke-width="1.400"/><path d="M12 7l1.400 3.600L17 12l-3.600 1.400L12 17l-1.400-3.600L7 12l3.600-1.400z" fill="#8a5a14"/></svg>`,
  coppe: `<svg viewBox="0 0 24 24"><path d="M4.500 3h15c0 7-3 10.500-6 11.500v3.500l4 3h-11l4-3v-3.500C7.500 13.500 4.500 10 4.500 3z" fill="#b93a22" stroke="#5c0d15" stroke-width="1.200" stroke-linejoin="round"/><path d="M5.200 6.500h13.600" stroke="#e2a93b" stroke-width="1.600"/></svg>`,
  spade: `<svg viewBox="0 0 24 24"><path d="M20.500 2.500l-1 5L9.500 17.500l-3-3L16 4z" fill="#7f97bd" stroke="#1b2f55" stroke-width="1.200" stroke-linejoin="round"/><path d="M4.500 13l6.500 6.500M7.500 16.500l-4.500 4.500" stroke="#b98a3e" stroke-width="2.400" stroke-linecap="round"/></svg>`,
  bastoni: `<svg viewBox="0 0 24 24"><path d="M19 2c3 1 3.500 4 2 6L7.500 21.500 3 21l-.5-4L15 3.500C16 2.200 17.500 1.600 19 2z" fill="#3f8152" stroke="#17402a" stroke-width="1.200" stroke-linejoin="round"/><path d="M10 11.500L7.500 9M13.500 13.500l2.500 1.500M14 7l-1-2.500" stroke="#17402a" stroke-width="1.800" stroke-linecap="round"/></svg>`,
}
