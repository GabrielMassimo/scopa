// Plastische Lettern und Ziffern im Stil des Schriftzugs: flache Vorderseite, Tiefe schräg nach rechts unten, Tuschekontur.
import * as THREE from 'three'
import { FontLoader, type Font, type FontData } from 'three/examples/jsm/loaders/FontLoader.js'
import fontData from '../assets/rakkas.json'
import { type LetterStyle, letterPaint } from './paint.ts'

const data = fontData as unknown as FontData & { cap: number; kern: Record<string, number>; glyphs: Record<string, { ha: number }> }
const CAP = data.cap / 1000, DEPTH = 0.13, SLANT = 0.62, LINE = 0.035
let font: Font | null = null
const glyphs = new Map<string, THREE.BufferGeometry>()
/** Laufweite eines Zeichens bei Versalhöhe 1 */
const advance = (ch: string) => (data.glyphs[ch]?.ha ?? 260) / 1000 / CAP
const kern = (a: string | undefined, b: string) => (a ? (data.kern[a + b] ?? 0) / 1000 / CAP : 0)

/** Ein Zeichen, mittig, Versalhöhe 1, Vorderseite bei z = 0. Fehlende Zeichen bleiben leer. */
export function glyph(ch: string): THREE.BufferGeometry | null {
  if (ch === ' ' || !data.glyphs[ch]) return null
  const old = glyphs.get(ch); if (old) return old
  font ??= new FontLoader().parse(data)
  const shapes = font.generateShapes(ch, 1 / CAP)
  const body = new THREE.ExtrudeGeometry(shapes, { depth: DEPTH, curveSegments: 6, bevelEnabled: false }).toNonIndexed()
  const hull = new THREE.ExtrudeGeometry(shapes, { depth: DEPTH, curveSegments: 4, bevelEnabled: true, bevelThickness: 0.012, bevelSize: LINE, bevelSegments: 1 }).toNonIndexed()
  const nb = body.getAttribute('position').count, nh = hull.getAttribute('position').count, n = nb + nh
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), part = new Float32Array(n), dx = -advance(ch) / 2
  const put = (g: THREE.BufferGeometry, from: number, flip: boolean) => {
    const p = g.getAttribute('position'), q = g.getAttribute('normal')
    for (let i = 0; i < p.count; i++) {
      // Umgestülpte Kontur: Dreiecke andersherum
      const j = flip && i % 3 ? i + (i % 3 === 1 ? 1 : -1) : i, back = DEPTH - p.getZ(j), to = from + i
      pos.set([p.getX(j) + dx + back * SLANT, p.getY(j) - 0.5 - back * SLANT, -back], to * 3); nor.set([q.getX(j), q.getY(j), q.getZ(j)], to * 3)
      part[to] = flip ? 2 : Math.abs(q.getZ(j)) > 0.5 ? 0 : 1
    }
  }
  put(body, 0, false); put(hull, nb, true); body.dispose(); hull.dispose()
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aPart', new THREE.BufferAttribute(part, 1))
  g.computeBoundingSphere(); glyphs.set(ch, g)
  return g
}
/** Breite eines Worts bei Versalhöhe 1 */
export const wordWidth = (text: string, gap = 0.05) => [...text].reduce((w, ch, i) => w + advance(ch) + (i ? gap + kern(text[i - 1], ch) : 0), 0)

/** Wort aus einzelnen Lettern, mittig, Versalhöhe 1. Jede Letter ist ein eigenes Kind und kann einzeln tanzen. `arch` wölbt es wie den Schriftzug. */
export function word(text: string, style: LetterStyle, o: { gap?: number; arch?: number } = {}): THREE.Group {
  const g = new THREE.Group(), gap = o.gap ?? 0.05, arch = o.arch ?? 0, wide = wordWidth(text, gap); let x = -wide / 2
  for (const [i, ch] of [...text].entries()) {
    if (i) x += gap + kern(text[i - 1], ch)
    const w = advance(ch), geo = glyph(ch), at = x + w / 2, u = (2 * at) / wide
    if (geo) {
      const m = new THREE.Mesh(geo, letterPaint(style)); m.position.set(at, arch * (0.5 - u * u), 0); m.rotation.z = -Math.atan((4 * arch * u) / wide) * 0.7
      m.userData.home = m.position.clone(); m.userData.turn = m.rotation.z; g.add(m)
    }
    x += w
  }
  g.userData.wide = wide
  return g
}

/** Zählwerk aus plastischen Ziffern, Versalhöhe 1 */
export class Counter {
  readonly group = new THREE.Group()
  private digits: THREE.Mesh[]
  private shown = ''
  /** Ausschlag nach oben, klingt in `tick` ab */
  private punch = 0
  private size = 1
  constructor(style: LetterStyle) {
    this.digits = Array.from({ length: 3 }, () => { const m = new THREE.Mesh(glyph('0')!, letterPaint(style)); this.group.add(m); return m })
    this.group.visible = false
  }
  set(n: number | string, punch = 0.16) {
    const s = String(n); if (s === this.shown) return
    this.shown = s; this.punch = Math.max(this.punch, punch)
    let x = -wordWidth(s, 0.03) / 2
    this.digits.forEach((m, i) => {
      const ch = s[i], g = ch === undefined ? null : glyph(ch)
      m.visible = !!g; if (!g || ch === undefined) return
      if (i) x += 0.03 + kern(s[i - 1], ch)
      const w = advance(ch); m.geometry = g; m.position.x = x + w / 2; x += w
    })
  }
  hit(k = 0.4) { this.punch = Math.max(this.punch, k) }
  scaleTo(size: number) { this.size = size }
  tick(dt: number) { this.punch *= Math.exp(-dt * 9); this.group.scale.setScalar(this.size * (1 + this.punch)); this.group.rotation.z = this.punch * 0.12 }
}
/** Speicher der Grafikeinheit freigeben. Beim nächsten Mal wird nur neu hochgeladen, nicht neu gebaut. */
export function releaseLetters() { for (const g of glyphs.values()) g.dispose() }
