// Plastische Lettern, Ziffern und Münzen der Auszählung. Geometrien und Lichtbilder entstehen einmal und werden wiederverwendet.
import * as THREE from 'three'
import { FontLoader, type Font, type FontData } from 'three/examples/jsm/loaders/FontLoader.js'
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import fontData from '../assets/bodoni-900.json'

export type Metal = 'gold' | 'rot' | 'kupfer' | 'creme' | 'messing'

/** Gemalte Lichtkugel: Metall sieht damit in jeder Raumstimmung gleich edel aus */
function sphereLight(stops: [number, string][], glints: [number, number, number, string][]) {
  const c = document.createElement('canvas'); c.width = c.height = 128
  const g = c.getContext('2d')!
  // Himmel, Horizont, Tisch: der dunkle Streifen in der Mitte macht daraus Metall
  const v = g.createLinearGradient(0, 0, 0, 128)
  for (const [s, col] of stops) v.addColorStop(s, col)
  g.fillStyle = v; g.fillRect(0, 0, 128, 128)
  for (const [x, y, r, col] of glints) {
    const b = g.createRadialGradient(x, y, 0, x, y, r); b.addColorStop(0, col); b.addColorStop(1, col.replace(/[\d.]+\)$/, '0)'))
    g.fillStyle = b; g.fillRect(0, 0, 128, 128)
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  return t
}

const FACE: Record<Metal, () => THREE.Texture> = {
  gold: () => sphereLight([[0, '#fff1b8'], [0.3, '#f6c653'], [0.5, '#e2a02c'], [0.6, '#b06d14'], [0.72, '#d9962a'], [1, '#7a4508']], [[44, 34, 46, 'rgba(255,250,222,0.95)'], [96, 92, 30, 'rgba(255,176,70,0.55)']]),
  rot: () => sphereLight([[0, '#ffc0a4'], [0.3, '#ec5a38'], [0.5, '#d63a22'], [0.6, '#9c1c12'], [0.72, '#c22f1c'], [1, '#5a0d0a']], [[44, 34, 44, 'rgba(255,226,208,0.92)'], [96, 92, 30, 'rgba(255,110,60,0.5)']]),
  kupfer: () => sphereLight([[0, '#ffd9bd'], [0.28, '#dd7350'], [0.48, '#b23a20'], [0.6, '#5e160c'], [0.72, '#a83a20'], [1, '#2c0805']], [[44, 32, 34, 'rgba(255,238,220,0.95)'], [94, 94, 26, 'rgba(255,120,70,0.5)']]),
  creme: () => sphereLight([[0, '#fffdf4'], [0.4, '#faf0da'], [0.62, '#ddc9a2'], [1, '#93774b']], [[46, 36, 50, 'rgba(255,255,255,0.8)']]),
  messing: () => sphereLight([[0, '#ffe3a0'], [0.34, '#cf9a42'], [0.52, '#a5732a'], [0.62, '#5b390f'], [0.74, '#b07c2e'], [1, '#3a2208']], [[44, 32, 34, 'rgba(255,246,214,0.95)'], [92, 96, 26, 'rgba(255,170,80,0.5)']]),
}
const metals = new Map<string, THREE.MeshMatcapMaterial>()
const pictures = new Map<Metal, THREE.Texture>()
/** `boost` über 1 lässt das Metall leicht glühen */
export function metal(kind: Metal, boost = 1): THREE.MeshMatcapMaterial {
  const key = `${kind}-${boost}`
  let m = metals.get(key)
  if (!m) {
    let t = pictures.get(kind); if (!t) pictures.set(kind, (t = FACE[kind]()))
    metals.set(key, (m = new THREE.MeshMatcapMaterial({ matcap: t, fog: false, color: new THREE.Color(boost, boost, boost) })))
  }
  return m
}

let font: Font | null = null
const glyphs = new Map<string, THREE.BufferGeometry>()
const CAP = 0.7
const data = fontData as unknown as FontData & { glyphs: Record<string, { ha: number }> }
/** Laufweite eines Zeichens bei Versalhöhe 1 */
const advance = (ch: string) => ((data.glyphs[ch]?.ha ?? 300) / 1000) / CAP
/** Ein Zeichen, mittig, Versalhöhe 1. Fehlende Zeichen bleiben leer. */
export function glyph(ch: string): THREE.BufferGeometry | null {
  if (ch === ' ' || !data.glyphs[ch]) return null
  let g = glyphs.get(ch)
  if (!g) {
    font ??= new FontLoader().parse(data)
    g = new TextGeometry(ch, { font, size: 1 / CAP, depth: 0.2, curveSegments: 5, bevelEnabled: true, bevelThickness: 0.045, bevelSize: 0.022, bevelSegments: 2 })
    g.translate(-advance(ch) / 2, -0.5, -0.1)
    glyphs.set(ch, g)
  }
  return g
}
export const wordWidth = (text: string, gap = 0.04) => [...text].reduce((w, ch) => w + advance(ch) + gap, -gap)

/** Wort aus einzelnen Lettern, mittig, Versalhöhe 1. Jede Letter ist ein eigenes Kind und kann einzeln tanzen. */
export function word(text: string, face: THREE.Material, side: THREE.Material, gap = 0.04): THREE.Group {
  const g = new THREE.Group(); let x = -wordWidth(text, gap) / 2
  for (const ch of text) {
    const w = advance(ch), geo = glyph(ch)
    if (geo) { const m = new THREE.Mesh(geo, [face, side]); m.position.x = m.userData.x = x + w / 2; g.add(m) }
    x += w + gap
  }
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
  constructor(face: THREE.Material, side: THREE.Material) {
    this.digits = Array.from({ length: 3 }, () => { const m = new THREE.Mesh(glyph('0')!, [face, side]); this.group.add(m); return m })
    this.group.visible = false
  }
  get text() { return this.shown }
  set(n: number | string, punch = 0.22) {
    const s = String(n); if (s === this.shown) return
    this.shown = this.group.userData.text = s; this.punch = Math.max(this.punch, punch)
    let x = -wordWidth(s, 0.02) / 2
    this.digits.forEach((m, i) => {
      const ch = s[i], g = ch === undefined ? null : glyph(ch)
      m.visible = !!g; if (!g || ch === undefined) return
      const w = advance(ch); m.geometry = g; m.position.x = x + w / 2; x += w + 0.02
    })
  }
  hit(k = 0.4) { this.punch = Math.max(this.punch, k) }
  scaleTo(size: number) { this.size = size }
  tick(dt: number) { this.punch *= Math.exp(-dt * 9); this.group.scale.setScalar(this.size * (1 + this.punch)); this.group.rotation.x = -this.punch * 0.5 }
}

let coinGeo: THREE.BufferGeometry | null = null
/** Münze mit Radius 1 und Dicke 1, Achse y. Gruppe 0 = Rand, 1 = Flächen. */
export function coinGeometry(): THREE.BufferGeometry {
  if (coinGeo) return coinGeo
  const ring = (points: [number, number][]) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 48).toNonIndexed()
  const top = ring([[1, 0.4], [0.965, 0.5], [0.87, 0.5], [0.83, 0.38], [0.6, 0.36], [0.56, 0.42], [0.52, 0.36], [0.0001, 0.36]])
  const bottom = ring([[0.0001, -0.36], [0.52, -0.36], [0.56, -0.42], [0.6, -0.36], [0.83, -0.38], [0.87, -0.5], [0.965, -0.5], [1, -0.4]])
  // Geriffelter Rand
  const rim = new THREE.CylinderGeometry(1, 1, 0.8, 96, 1, true).toNonIndexed(), p = rim.attributes.position as THREE.BufferAttribute, n = rim.attributes.normal as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i)), k = Math.round((a / (Math.PI * 2)) * 96), odd = k & 1 ? 1 : -1
    n.setXYZ(i, Math.cos(a + odd * 0.55), 0, Math.sin(a + odd * 0.55))
  }
  // Prägung: die Blüte der Ori
  const leaves = [1, -1].flatMap((s) => [new THREE.SphereGeometry(0.13, 10, 6).scale(1, 0.75, 1).translate(0, s * 0.36, 0), ...Array.from({ length: 8 }, (_, i) => new THREE.SphereGeometry(0.115, 7, 5).scale(1.35, 0.6, 0.62).translate(0.32, s * 0.36, 0).rotateY((i * Math.PI) / 4))]).map((g) => g.toNonIndexed())
  const dots = [1, -1].flatMap((s) => Array.from({ length: 20 }, (_, i) => new THREE.OctahedronGeometry(0.035).translate(0.71, s * 0.39, 0).rotateY((i * Math.PI) / 10)))
  coinGeo = mergeGeometries([rim, mergeGeometries([bottom, top, ...leaves, ...dots])!], true)!
  for (const g of [top, bottom, rim, ...leaves, ...dots]) g.dispose()
  return coinGeo
}

/** Speicher der Grafikeinheit freigeben. Beim nächsten Mal wird nur neu hochgeladen, nicht neu gebaut. */
export function releaseLetters() {
  for (const g of glyphs.values()) g.dispose()
  coinGeo?.dispose()
  for (const t of pictures.values()) t.dispose()
}
