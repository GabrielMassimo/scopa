import * as THREE from 'three'
import type { CardView } from '../../cards/card.ts'
import { CARD_T } from '../../cards/geometry.ts'
import { inOutSine, inQuad, outCubic } from '../../core/ease.ts'
import { clamp, lerp, smooth } from '../../core/util.ts'
import { GLOSS } from './coin.ts'
import { COIN_R, COINS, PLACES } from './places.ts'
import type { Rings } from './sea.ts'
import type { View } from './view.ts'

/** Halbe Dicke einer Münze, Halbmesser = 1 */
export const HALF = 0.15
const TAU = Math.PI * 2
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), UP = new THREE.Vector3(0, 0, -1)
const v = () => new THREE.Vector3(), q = () => new THREE.Quaternion()
const rad = THREE.MathUtils.degToRad

/** Wohin jede Münze nach dem Schlag springt: Winkel um die Karte, Landeplatz auf dem Tisch (Hoch- und Querformat), Reihenfolge der Landung */
const FALL: { a: number; tall: [number, number]; wide: [number, number]; nth: number }[] = [
  { a: 146, tall: [-1.55, -0.55], wide: [-3.0, -0.75], nth: 4 }, { a: 36, tall: [1.35, -0.75], wide: [2.9, -0.8], nth: 5 }, { a: 88, tall: [0.15, -0.7], wide: [0.35, 0.55], nth: 6 },
  { a: 197, tall: [-1.7, 1.15], wide: [-3.7, 0.7], nth: 2 }, { a: 344, tall: [1.6, 0.75], wide: [3.6, 0.45], nth: 3 },
  { a: 248, tall: [-0.85, 2.05], wide: [-1.9, 1.75], nth: 0 }, { a: 296, tall: [0.9, 1.75], wide: [2.1, 1.6], nth: 1 },
]
/** Landungen im Takt der sieben Töne von settebelloHit: ab 0,34 s alle 0,128 s */
const landing = (i: number) => 0.34 + 0.128 * FALL[i]!.nth
const PULL = 13
/** Am Hafen hüpft jede Münze nach der Landung wie ein flacher Stein übers Wasser: Dauer, Höhe und Weite der Sprünge. `NEAR` holt den ersten Aufschlag zur Mitte hin, damit sie im Bild bleibt */
const SKIPS = [[0.2, 0.42, 0.52], [0.15, 0.22, 0.34], [0.1, 0.08, 0.2]] as const, NEAR = 0.7, MIDDLE = [0, 0.55] as const

interface Coin { p: THREE.Vector3; q: THREE.Quaternion; r: number; full: number; thick: number; from: THREE.Vector3; fromQ: THREE.Quaternion; axis: THREE.Vector3; to: THREE.Vector3 }

/** Die sieben Münzen: erst im Raum der Karte (zittern, herausspringen, kreisen, zusammenfahren), nach dem Schlag körperlich auf dem Tisch. */
export class Seven {
  readonly mesh: THREE.InstancedMesh
  /** Tuschekontur: dieselben Münzen, etwas größer, nur die Rückseiten */
  readonly edge: THREE.InstancedMesh
  private list: Coin[] = Array.from({ length: COINS }, (_, i) => ({ p: v(), q: q(), r: 0, full: 0, thick: 1, from: v(), fromQ: q(), axis: v().set(Math.sin(i * 2.4), 0.25, Math.cos(i * 2.4)).normalize(), to: v() }))
  private rings: Rings | null = null
  private reach = 1
  constructor(geometry: THREE.BufferGeometry, gold: THREE.Material, ink: THREE.Material) {
    this.mesh = new THREE.InstancedMesh(geometry, gold, COINS); this.edge = new THREE.InstancedMesh(geometry, ink, COINS)
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.edge.instanceMatrix = this.mesh.instanceMatrix
    this.mesh.frustumCulled = this.edge.frustumCulled = false; this.mesh.castShadow = true; this.mesh.renderOrder = 11; this.edge.renderOrder = 10
  }
  show(scene: THREE.Scene, gloss: number) { this.shine(gloss); for (const c of this.list) c.r = 0; this.write(); scene.add(this.mesh, this.edge) }
  hide() { this.shine(1); this.mesh.removeFromParent(); this.edge.removeFromParent() }
  /** Glanz des Metalls, 1 = wie bei vollem Licht */
  private shine(k: number) { (this.mesh.material as THREE.MeshStandardMaterial).envMapIntensity = GLOSS * k }
  private write() {
    this.list.forEach((c, i) => this.mesh.setMatrixAt(i, m4.compose(c.p, c.q, s3.set(c.r, c.r * c.thick, c.r))))
    this.mesh.instanceMatrix.needsUpdate = true
  }

  /**
   * Münze i in der Karte: `rise` 0..1 hebt sie aus dem Loch, `free` 0..1 trägt sie auf ihre Kreisbahn, `turn` Umdrehungen um die Hochachse der Karte,
   * `orbit` Winkel der Bahn, `gather` 0..1 fährt alle vor der Karte zu einem Stapel zusammen, `last` ist der Winkel, bei dem das beginnt.
   */
  hover(card: CardView, i: number, o: { rise: number; free: number; turn: number; shiver: number; orbit: number; last: number; radius: number; gather: number; time: number }) {
    const c = this.list[i]!, root = card.root, S = root.scale.x, place = PLACES[i]!, e = inOutSine(clamp(o.free)), g = inQuad(clamp(o.gather))
    if (o.rise <= 0) { c.r = 0; return }
    const r = COIN_R * (1 - 0.06 * e), a = o.orbit + (i / COINS) * TAU, jig = o.shiver * (1 - e)
    // Bahn: schräger Ring um die Karte, vorn tiefer, hinten höher. Wer beim Zusammenfahren noch hinten wäre, nimmt den Weg vorn herum und muss so nicht durch die Karte
    const sin = Math.sin(a), front = sin < 0 && o.last + (i / COINS) * TAU < (Math.floor(a / TAU) + 1) * TAU
    ring.set(Math.cos(a) * o.radius, sin * o.radius * (front ? -0.6 : 0.82), sin * o.radius * 0.62 + 0.05)
    const lift = CARD_T / 2 + COIN_R * HALF * (0.25 + 0.9 * o.rise) + 0.05 * o.rise + 0.03 * jig * Math.abs(Math.sin(o.time * 43 + i))
    p0.copy(place).applyMatrix4(card.mesh.matrix); p0.y += lift; p1.copy(p0); p1.y += 0.55; p1.x *= 1.5
    c.p.set(0, 0, 0).addScaledVector(p0, (1 - e) ** 2).addScaledVector(p1, 2 * e * (1 - e)).addScaledVector(ring, e * e)
    // Stapel: bündig übereinander vor der Karte
    p1.set(0, 0.34 + (i - 3) * r * HALF * 2.05, 0); c.p.lerp(p1, g)
    qa.setFromAxisAngle(UP, o.turn * TAU); qb.setFromAxisAngle(X, 0.28 * e + jig * 0.16 * Math.sin(o.time * 61 + i * 2.1)); qc.setFromAxisAngle(UP, jig * 0.2 * Math.sin(o.time * 53 + i))
    c.q.copy(card.mesh.quaternion).multiply(qc).multiply(qa).multiply(qb)
    if (g > 0) c.q.slerp(card.mesh.quaternion, g)
    c.q.premultiply(root.quaternion); root.localToWorld(c.p); c.r = r * S; c.thick = lerp(0.35, 1.1, o.rise)
  }
  apply() { this.write() }
  /** Ort einer Münze in der Welt */
  place(i: number) { return this.list[i]!.p }

  /** Schlag: Münzen stehen im Kranz um die Karte. `right`, `up`, `out` sind die Achsen des Bildes. Mit `rings` hüpfen sie nachher übers Wasser */
  blast(at: THREE.Vector3, size: number, right: THREE.Vector3, up: THREE.Vector3, out: THREE.Vector3, wide: number, rings: Rings | null = null) {
    this.shine(1); this.rings = rings; this.reach = lerp(0.6, 1, wide); this.list.forEach((c, i) => {
      const f = FALL[i]!, a = rad(f.a), [x0, z0] = f.tall, [x1, z1] = f.wide
      c.from.copy(at).addScaledVector(right, Math.cos(a) * lerp(0.78, 0.98, wide) * size).addScaledVector(up, Math.sin(a) * 1.08 * size).addScaledVector(out, 0.35 * size)
      c.r = COIN_R * size; c.thick = 1.1; c.to.set(lerp(x0, x1, wide), 0, lerp(z0, z1, wide))
      // Im Standbild zeigt jede Münze ihr Gesicht, leicht nach außen gekippt
      axis.copy(up).multiplyScalar(Math.cos(a)).addScaledVector(right, -Math.sin(a)); c.fromQ.setFromUnitVectors(Y, out); basis(c.fromQ, right, out, up); c.fromQ.premultiply(qa.setFromAxisAngle(axis, 0.55))
      c.p.copy(c.from); c.q.copy(c.fromQ)
      // Auf dem Marmor rollt sie nach der Landung noch weiter nach außen. Im Hochformat bliebe sie nicht im Bild: Die vorderen landen dafür näher beim Betrachter, neben den Tischkarten
      if (!rings) { const most = lerp(1.25, 9, wide), off = Math.max(0, Math.abs(c.to.x) - most); c.to.x -= Math.sign(c.to.x) * off; if (c.to.z > 0) c.to.z += 0.9 * off; return }
      c.to.x = lerp(MIDDLE[0], c.to.x, NEAR); c.to.z = lerp(MIDDLE[1], c.to.z, NEAR); skipWay(c)
      let born = landing(i), far = 0
      ;[...SKIPS, [0, 0, 0] as const].forEach(([dur, , wide], n) => { rings.add(c.to.x + heading.x * far, c.to.z + heading.z * far, born, c.r * (2.3 - 0.4 * n)); born += dur; far += wide * this.reach })
    })
    this.write()
  }
  /** `t` Sekunden seit dem Schlag (ohne das Standbild von `stop` Sekunden): Wurfbahn, Aufprall, Rollen auf der Kante, Umkippen */
  fall(t: number, stop: number) {
    this.list.forEach((c, i) => { this.state(c, i, t, stop) }); this.write()
  }
  private state(c: Coin, i: number, t: number, stop: number) {
    if (this.rings) return this.skip(c, i, t, stop)
    const T = landing(i) - stop, s = t - stop, r = c.r, way = heading.set(c.to.x - c.from.x, 0, c.to.z - c.from.z).normalize()
    if (s <= 0) { c.p.copy(c.from); c.q.copy(c.fromQ); return }
    const spinRoll = i % 2 ? 1 : -1, edgeH = r * 0.98
    // Kippwinkel 0 = auf der Kante, 1 = flach
    const u = s - T, tip = u < 0 ? 0.12 : lerp(0.12, 1, smooth(0.16, 0.56 + (i % 3) * 0.07, u)), wob = u > 0.4 ? 0.16 * Math.exp(-7 * (u - 0.4)) * Math.abs(Math.sin(u * 26)) : 0
    const lean = (tip - wob) * Math.PI / 2, dist = u < 0 ? 0 : (0.62 + 0.16 * (i % 3)) * (1 - Math.exp(-3.2 * u)), bend = spinRoll * 1.5 * dist
    dir.copy(way).applyAxisAngle(Y, bend * 0.5)
    const floor = r * Math.cos(lean) + r * HALF * c.thick * Math.sin(lean) + 0.016
    // Lage auf dem Tisch: Achse quer zur Rollrichtung, beim Umkippen kreist sie
    side.copy(way).applyAxisAngle(Y, bend + Math.PI / 2 + (u > 0 ? 2.2 * smooth(0.3, 0.7, u) * spinRoll : 0)); axis.copy(Y).multiplyScalar(Math.sin(lean)).addScaledVector(side, Math.cos(lean) * spinRoll)
    qa.setFromUnitVectors(Y, axis).multiply(qb.setFromAxisAngle(Y, -dist / r))
    if (u < 0) {
      const y1 = edgeH + 0.016, vy = (y1 - c.from.y) / T + (PULL * T) / 2
      c.p.set(lerp(c.from.x, c.to.x, s / T), c.from.y + vy * s - (PULL * s * s) / 2, lerp(c.from.z, c.to.z, s / T))
      // Taumelt im Flug und kommt auf der Kante an
      c.q.copy(c.fromQ).premultiply(qb.setFromAxisAngle(c.axis, s * (9 + i))); c.q.slerp(qa, smooth(0.55, 1, s / T))
    } else {
      const hop = u < 0.2 ? 0.34 * 4 * (u / 0.2) * (1 - u / 0.2) : u < 0.32 ? 0.1 * 4 * ((u - 0.2) / 0.12) * (1 - (u - 0.2) / 0.12) : 0
      c.p.copy(c.to).addScaledVector(dir, dist); c.p.y = floor + hop; c.q.copy(qa)
    }
  }
  /** Wie `state`, aber flach geworfen: drei Hüpfer nach außen, dreht sich dabei um sich selbst und bleibt liegen */
  private skip(c: Coin, i: number, t: number, stop: number) {
    const T = landing(i) - stop, s = t - stop, u = s - T, r = c.r, turn = i % 2 ? 1 : -1
    if (s <= 0) { c.p.copy(c.from); c.q.copy(c.fromQ); return }
    skipWay(c)
    let left = Math.max(0, u), far = 0, hop = 0, tip = 0.3
    for (const [dur, high, wide] of SKIPS) { const k = Math.min(1, left / dur); far += wide * k; if (left < dur) { hop = high * 4 * k * (1 - k); break } left -= dur; tip *= 0.5; if (wide === SKIPS[2][2]) tip = 0.05 * Math.exp(-8 * left) * Math.abs(Math.cos(left * 30)) }
    // Vorderkante leicht angehoben
    side.set(heading.z, 0, -heading.x); axis.copy(Y).applyAxisAngle(side, -tip); qa.setFromUnitVectors(Y, axis).multiply(qb.setFromAxisAngle(Y, turn * (1.2 + i + 13 * (1 - Math.exp(-2.6 * s)))))
    const floor = r * Math.sin(tip) + r * HALF * c.thick * Math.cos(tip) + 0.016
    if (u < 0) {
      const vy = (floor - c.from.y) / T + (PULL * T) / 2
      c.p.set(lerp(c.from.x, c.to.x, s / T), c.from.y + vy * s - (PULL * s * s) / 2, lerp(c.from.z, c.to.z, s / T))
      c.q.copy(c.fromQ).premultiply(qb.setFromAxisAngle(c.axis, s * (9 + i))); c.q.slerp(qa, smooth(0.35, 0.95, s / T))
    } else { c.p.copy(c.to).addScaledVector(heading, far * this.reach); c.p.y = floor + hop; c.q.copy(qa) }
  }
  /** Vor dem Einsammeln: Lage festhalten */
  hold() { for (const c of this.list) { c.from.copy(c.p); c.fromQ.copy(c.q); c.full = c.r } }
  /** `t` 0..1: Münzen hüpfen nacheinander zum Ziel und verschwinden darin (ohne Ziel klappen sie weg). Mit `since` (Sekunden seit dem Schlag, Dauer des Standbilds) springt am Hafen weiter, wer noch nicht dran ist */
  leave(t: number, to: THREE.Vector3 | null, since?: [number, number]) {
    this.list.forEach((c, i) => {
      const d = FALL[i]!.nth / 6 * 0.42, k = clamp((t - d) / 0.58), e = k * k * (2.2 - 1.2 * k)
      if (k >= 1) { c.r = 0; return }
      if (k <= 0 && since && this.rings) { this.skip(c, i, ...since); c.from.copy(c.p); c.fromQ.copy(c.q); return }
      if (to) { c.p.lerpVectors(c.from, to, e); c.p.y = lerp(c.from.y, to.y, e) + Math.sin(Math.PI * e) * 0.75 }
      c.q.copy(c.fromQ).premultiply(qb.setFromAxisAngle(c.axis, k * 7)); c.thick = 1.1
      c.r = c.full * (to ? 1 - 0.55 * outCubic(clamp((k - 0.6) / 0.4)) : 1 - k)
    })
    this.write()
  }
}
/**
 * Nur im Café: Poliertes Gold unter einer Lampe wirft das Licht zurück. Jede Münze, die sich löst, legt einen scharf begrenzten, länglichen Lichtfleck auf den Marmor.
 * Er liegt von der Karte aus gesehen hinter seiner Münze, wandert mit ihr, rückt mit jeder Drehung vor und zurück und wird schmal, wenn sie auf der Kante steht.
 */
export class Flecks {
  readonly mesh: THREE.InstancedMesh
  private view: View | null = null
  /** Mitte der Karte, im Raum und auf dem Tisch dahinter */
  private at = v(); private mid = v(); private size = 1
  constructor(color: string) {
    const geometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
    // Vervielfacht, was schon da ist: Im Fleck liegt derselbe Marmor, nur beleuchtet. Wo zwei sich treffen, zählt nur der obere, sonst brennt es aus
    this.mesh = new THREE.InstancedMesh(geometry, new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color).multiplyScalar(LIT) } }, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor,
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 uColor; varying vec2 vP; void main(){ float d = length(vP), a = 1.0 - smoothstep(1.0 - 1.5 * fwidth(d), 1.0, d); if (a <= 0.0) discard; gl_FragColor = vec4(uColor * a, 1.0); }',
    }), COINS)
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1
  }
  /** `view`: Einstellung, in der die Karte bei `at` schwebt, `size` ihre Breite */
  show(scene: THREE.Scene, view: View, at: THREE.Vector3, size: number) { this.view = view; this.at.copy(at); view.behind(at, ON, this.mid); this.size = size; for (let i = 0; i < COINS; i++) this.mesh.setMatrixAt(i, m4.makeScale(0, 0, 0)); scene.add(this.mesh) }
  hide() { this.mesh.removeFromParent() }
  /** Fleck der Münze i am Ort `p`: `free` 0..1 seit dem Absprung, `turn` ihre Umdrehungen, `gather` 0..1 läuft alles unter der Karte zusammen */
  cast(i: number, p: THREE.Vector3, free: number, turn: number, gather: number) {
    const { view } = this, e = outCubic(clamp(free / 0.6)), face = Math.cos(turn * TAU), slide = Math.sin(turn * TAU); if (!view) return
    const x = axis.subVectors(p, this.at).dot(view.right), y = axis.dot(view.up), k = lerp(1, 1.62 + 0.22 * slide, e)
    p0.copy(this.at).addScaledVector(view.right, x * k).addScaledVector(view.up, Math.min(y * k, 0.72 * this.size)); view.behind(p0, ON, p1).lerp(this.mid, inQuad(gather)); p1.y = ON - 0.002 * i
    const a = Math.atan2(-(p1.z - this.mid.z), p1.x - this.mid.x), r = COIN_R * this.size * e
    this.mesh.setMatrixAt(i, m4.compose(p1, qa.setFromAxisAngle(Y, a), s3.set(r * 1.75, 1, r * lerp(0.45, 1.15, Math.abs(face))))); this.mesh.instanceMatrix.needsUpdate = true
  }
}
/** Höhe der Flecke, knapp über der Platte und den Karten, die dort liegen. So viel heller wird es darin */
const ON = 0.04, LIT = 1.3
/** Richtung, in die eine Münze davonhüpft: von der Tischmitte weg, landet in `heading` */
const skipWay = (c: Coin) => heading.set(c.to.x - MIDDLE[0], 0, c.to.z - MIDDLE[1]).normalize()
const m4 = new THREE.Matrix4(), s3 = v(), p0 = v(), p1 = v(), ring = v(), axis = v(), heading = v(), dir = v(), side = v(), qa = q(), qb = q(), qc = q(), mb = new THREE.Matrix4(), zz = v()
/** Drehung: Bildseite +y nach `out`, Oberkante -z nach `up` */
const basis = (to: THREE.Quaternion, right: THREE.Vector3, out: THREE.Vector3, up: THREE.Vector3) => to.setFromRotationMatrix(mb.makeBasis(right, out, zz.copy(up).negate()))
