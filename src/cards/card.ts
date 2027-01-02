import * as THREE from 'three'
import type { Clock } from '../core/clock.ts'
import { type Ease, inOutCubic } from '../core/ease.ts'
import { lerp } from '../core/util.ts'
import { suitOf, type CardId } from '../game/types.ts'
import { CARD_H, CARD_T, CARD_W, makeCardGeometry } from './geometry.ts'
import { makeCardMaterials, makeDepthMaterial, makeUniforms, type CardUniforms } from './material.ts'
import type { CardTextures } from './textures.ts'

/** Lage einer Karte: Ort, Drehung, Größe */
export interface Pose { pos: THREE.Vector3; quat: THREE.Quaternion; scale: number }
const E = new THREE.Euler()
/** `yaw` dreht auf dem Tisch, `pitch` richtet die Oberkante auf, `roll` kippt seitlich, `faceDown` zeigt den Rücken */
export function pose(x: number, y: number, z: number, o: { yaw?: number; pitch?: number; roll?: number; faceDown?: boolean; scale?: number } = {}): Pose {
  E.set(o.pitch ?? 0, o.yaw ?? 0, (o.roll ?? 0) + (o.faceDown ? Math.PI : 0), 'YXZ')
  return { pos: new THREE.Vector3(x, y, z), quat: new THREE.Quaternion().setFromEuler(E), scale: o.scale ?? 1 }
}

/** Hebt etwas Kartenförmiges so weit an, dass keine Ecke tiefer als `floor` liegt: Im Taumeln darf nichts durch die Tischplatte stechen */
export function keepAbove(o: THREE.Object3D, floor = CARD_T) {
  const q = o.quaternion, s = o.scale.x, low = o.position.y - s * (CARD_W * Math.abs(q.x * q.y + q.w * q.z) + CARD_H * Math.abs(q.y * q.z - q.w * q.x))
  if (low < floor) o.position.y += floor - low
}

export interface FlyOptions {
  dur?: number
  ease?: Ease
  /** Höhe des Bogens über der geraden Linie */
  arc?: number
  /** Ganze Umdrehungen zusätzlich, um die Hochachse (spin) und die Querachse (flip) */
  spin?: number
  flip?: number
  /** Biegung im Flug */
  bend?: number
  real?: boolean
}

/** Eine Karte in der Szene. `root` bewegt man, `u` sind die Stellgrößen fürs Aussehen. */
export class CardView {
  readonly id: CardId
  readonly root = new THREE.Group()
  readonly mesh: THREE.Mesh
  readonly u: CardUniforms
  private clock: Clock
  private flight = Symbol('flug')
  constructor(id: CardId, tex: CardTextures, clock: Clock, geometry: THREE.BufferGeometry, time: { value: number }) {
    this.id = id
    this.clock = clock
    this.u = makeUniforms(time)
    this.mesh = new THREE.Mesh(geometry, makeCardMaterials(tex.faces[id]!, tex.back, suitOf(id) === 'ori', this.u) as unknown as THREE.Material[])
    this.mesh.customDepthMaterial = makeDepthMaterial(this.u)
    this.mesh.castShadow = this.mesh.receiveShadow = true
    this.mesh.userData.card = this
    this.root.add(this.mesh)
  }
  get pose(): Pose { return { pos: this.root.position.clone(), quat: this.root.quaternion.clone(), scale: this.root.scale.x } }
  set(p: Pose) { this.root.position.copy(p.pos); this.root.quaternion.copy(p.quat); this.root.scale.setScalar(p.scale) }
  /** Krümmung entlang einer Achse: 'long' biegt Ober- und Unterkante, 'short' die Seiten, 'diag' über Eck */
  bend(k: number, axis: 'long' | 'short' | 'diag' = 'long') {
    const d = axis === 'long' ? [0, 1] : axis === 'short' ? [1, 0] : [0.7071, 0.7071]
    this.u.uBend.value.set(d[0]!, k, d[1]!)
  }
  /** Liegt sie flach und ruhig, ohne Biegung und ohne Hüpfer? */
  get flat() {
    const q = this.root.quaternion, m = this.mesh
    return Math.abs(1 - 2 * (q.x * q.x + q.z * q.z)) > 0.9995 && this.u.uBend.value.y === 0 && this.u.uTwist.value === 0 && m.position.y === 0 && m.rotation.x === 0 && m.rotation.z === 0
  }
  /** Verdeckt im Stapel. 1 = nur die Unterseite weglassen, 2 = genau bedeckt, nur die Kante zeichnen. Der Schatten kommt von der obersten Karte. `thick`: so viel dicker füllt sie die Lücke zur nächsten */
  hide(k: 0 | 1 | 2, thick = 1) {
    this.mesh.scale.y = thick
    const m = this.mesh.material as unknown as THREE.Material[]
    const q = this.root.quaternion, up = 1 - 2 * (q.x * q.x + q.z * q.z) > 0
    m[0]!.visible = k === 0 || (k === 1 && up); m[1]!.visible = k === 0 || (k === 1 && !up); this.mesh.castShadow = k === 0
  }
  /** Laufende Flüge abbrechen */
  halt() { this.clock.cancel(this.flight) }
  /** Flug zu einer Lage. Ein neuer Flug löst den alten ab. */
  fly(to: Pose, o: FlyOptions = {}): Promise<void> {
    this.halt()
    const a = this.pose, dur = o.dur ?? 0.45, arc = o.arc ?? 0, spin = (o.spin ?? 0) * Math.PI * 2, flip = (o.flip ?? 0) * Math.PI * 2
    const q = new THREE.Quaternion(), qs = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3(1, 0, 0)
    return this.clock.tween(dur, (t) => {
      this.root.position.lerpVectors(a.pos, to.pos, t)
      this.root.position.y += Math.sin(Math.PI * Math.min(1, Math.max(0, t))) * arc
      q.slerpQuaternions(a.quat, to.quat, Math.min(1, t))
      if (spin) q.premultiply(qs.setFromAxisAngle(up, spin * t))
      if (flip) q.multiply(qs.setFromAxisAngle(side, flip * t))
      this.root.quaternion.copy(q)
      this.root.scale.setScalar(lerp(a.scale, to.scale, t))
      if (o.bend !== undefined) this.bend(o.bend * Math.sin(Math.PI * Math.min(1, Math.max(0, t))))
    }, o.ease ?? inOutCubic, { owner: this.flight, real: o.real })
  }
  /** Aussehen auf Anfang */
  calm() {
    const u = this.u
    this.bend(0); u.uTwist.value = u.uGold.value = u.uMelt.value = u.uBurn.value = 0; u.uRim.value.setRGB(0, 0, 0); u.uTone.value = 1
    this.mesh.visible = true
  }
}

/** Alle 40 Karten, Stelle = Kennung */
export function makeCards(tex: CardTextures, clock: Clock): CardView[] {
  const geometry = makeCardGeometry(), time = { value: 0 }
  clock.onTick((_, t) => { time.value = t })
  return Array.from({ length: 40 }, (_, id) => new CardView(id, tex, clock, geometry, time))
}
export { CARD_H, CARD_W }
