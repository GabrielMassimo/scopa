import * as THREE from 'three'
import { makeRandom } from '../../core/util.ts'
import { flatPaint, Sheet, TAU, type V2 } from './paint.ts'

/** Unregelmäßiger Zackenstern von Hand: abwechselnd Spitze und Kerbe */
function jag(seed: number, spikes: number, tip: number, dent: number, turn = 0): (k: number, thin?: number) => V2[] {
  const r = makeRandom(seed), pts = Array.from({ length: spikes * 2 }, (_, i) => ({ a: ((i + (r() - 0.5) * 0.55) / (spikes * 2)) * TAU + turn, r: i % 2 ? dent * (0.88 + 0.24 * r()) : tip * (i % 4 ? 0.7 + 0.2 * r() : 0.9 + 0.25 * r()), dent: i % 2 }))
  // Innere Lagen: Spitzen laufen schneller zu als die Kerben, so bleibt der Tuscherand überall etwa gleich breit
  return (k, thin = 0.14) => pts.map((p) => { const q = p.dent ? p.r * (1 - (1 - k) * 0.7) - thin * (1 - k) : p.r * k; return [Math.cos(p.a) * q, Math.sin(p.a) * q] })
}
/** Farben des Sterns: Kontur, heller Kern, kräftiger Ton, Beiton. Im Wort liegt `back` hinter den Lettern */
export interface StarPaint { ink: THREE.Color; core: THREE.Color; loud: THREE.Color; side: THREE.Color; back: THREE.Color }
const layers = (ring: ReturnType<typeof jag>, list: [number, THREE.Color][]) => { const s = new Sheet(); for (const [k, c] of list) s.fan(ring(k), c); return s.build() }

/** Der Schlag als Comic: drei verschiedene Zeichnungen hintereinander, dazu Keile, die auf den Einschlag zielen. Radius 1 = Spitze. */
export class Star {
  readonly group = new THREE.Group()
  readonly frames: THREE.Mesh[]
  readonly rays: THREE.Mesh
  /** Breiter Stern hinter dem fertigen Schriftzug */
  readonly word: THREE.Mesh
  constructor({ ink: INK, core: CREAM, loud: RED, side: OCHRE, back }: StarPaint) {
    // Zeichenreihenfolge statt Tiefe: über Marmor und Raum, hinter Gegner und Karten
    const mat = flatPaint({ depthTest: false, depthWrite: false, side: THREE.DoubleSide }), mesh = (g: THREE.BufferGeometry, order: number) => { const m = new THREE.Mesh(g, mat); m.renderOrder = order; m.frustumCulled = false; m.visible = false; this.group.add(m); return m }
    this.frames = [
      mesh(layers(jag(5, 13, 0.95, 0.52), [[1, INK], [0.9, CREAM]]), -850),
      mesh(layers(jag(11, 15, 1.12, 0.6, 0.2), [[1, INK], [0.92, RED], [0.74, OCHRE], [0.6, CREAM]]), -850),
      mesh(layers(jag(23, 14, 1.2, 0.5, 0.08), [[1, INK], [0.9, CREAM], [0.72, RED]]), -850),
    ]
    this.word = mesh(layers(jag(37, 17, 1.05, 0.66, 0.1), [[1, INK], [0.93, OCHRE], [0.82, back]]), -850)
    this.rays = mesh(wedges([CREAM, RED, OCHRE]), -855)
  }
  /** `t` Sekunden seit dem Schlag, `size` Halbmesser in der Welt. Gibt an, ob noch etwas zu sehen ist */
  frame(t: number, size: number, hold: number) {
    const step = hold / 3, i = t < 0 ? -1 : t < step ? 0 : t < step * 2 ? 1 : t < hold + 0.05 ? 2 : -1
    this.frames.forEach((m, k) => { m.visible = k === i })
    const out = Math.max(0, t - hold)
    for (const m of this.frames) m.scale.setScalar(size * (i === 0 ? 0.8 : 1) * (1 - out * 9))
    // Die Linien schießen nach außen davon
    this.rays.visible = t >= 0 && t < hold + 0.13; this.rays.scale.setScalar(size * (1 + out * 14)); this.rays.rotation.z = Math.max(0, i) * 0.11
  }
  /** Dasselbe hinter dem ganzen Wort, halbe Maße `w` und `h`. Die zweite Zeichnung ist die gespiegelte erste */
  behind(t: number, w: number, h: number) {
    const on = t >= 0 && t < 0.15, flip = t > 0.07 ? -1 : 1; for (const m of this.frames) m.visible = false
    this.word.visible = on; this.word.scale.set(w * flip * (flip < 0 ? 1.06 : 0.92), h * (flip < 0 ? 1.06 : 0.92), 1)
    this.rays.visible = on; this.rays.scale.setScalar(Math.max(w, h) * (1 + Math.max(0, t - 0.09) * 14)); this.rays.rotation.z = flip * 0.08
  }
  hide() { for (const m of [...this.frames, this.rays, this.word]) m.visible = false }
}
/** Geschwindigkeitslinien: spitze Keile von außen auf die Mitte zu */
function wedges([CREAM, RED, OCHRE]: [THREE.Color, THREE.Color, THREE.Color]) {
  const r = makeRandom(41), s = new Sheet(), N = 58
  for (let i = 0; i < N; i++) {
    const a = ((i + (r() - 0.5) * 0.9) / N) * TAU, from = 1.25 + 0.9 * r(), w = 0.006 + 0.03 * r() ** 2, far = 6, at = (q: number, side: number): V2 => [Math.cos(a) * q - Math.sin(a) * side, Math.sin(a) * q + Math.cos(a) * side]
    s.tri(at(from, 0), at(far, w * far * 0.75), at(far, -w * far * 0.75), i % 7 === 3 ? RED : i % 5 === 1 ? OCHRE : CREAM)
  }
  return s.build()
}
