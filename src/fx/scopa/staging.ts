import * as THREE from 'three'
import type { CardView } from '../../cards/card.ts'
import { clamp, smooth } from '../../core/util.ts'
import type { Shot } from '../../stage/camera.ts'
import type { Stage } from '../../stage/stage.ts'
import type { Letter } from './letters.ts'

/**
 * Zeiten in echten Sekunden, ausgerichtet an den Klängen: scopaCharge gipfelt am Schlag, scopaHit schlägt 1,06 s später noch einmal zu,
 * dort steht der erste Buchstabe. Die Stöße von eruption (0,77 / 1,3 / 1,85) liegen auf S, O und A. Gilt an jedem Ort.
 */
export const HIT = 1.15, STOP = 0.13, WORD = HIT + 1.06, GAP = 0.27, LAST = WORD + 4 * GAP, READ = LAST + 0.98, HOME = 1.3, FLY = 0.15

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)

/** Rechnet Bildstellen (0..1, v nach unten) einer Einstellung in Orte der Welt um. Die Blickrichtung ist im ganzen Spiel dieselbe. */
export class View {
  readonly right = V(1, 0, 0); readonly up = V(); /** zum Betrachter */ readonly out = V()
  /** Lage für gemalte Flächen: x rechts, y hoch, z zum Betrachter */ readonly sheet = new THREE.Quaternion()
  /** Karte frontal: Bildseite zum Betrachter, Oberkante hoch */ readonly card = new THREE.Quaternion()
  readonly eye: THREE.Vector3
  readonly aspect: number
  private half: number
  constructor(shot: Shot, aspect: number) {
    this.eye = shot.pos.clone(); this.aspect = aspect; this.half = Math.tan(THREE.MathUtils.degToRad(shot.fov / 2))
    this.out.copy(shot.pos).sub(shot.look).normalize(); this.up.crossVectors(this.out, this.right).normalize()
    this.sheet.setFromRotationMatrix(new THREE.Matrix4().makeBasis(this.right, this.up, this.out)); this.card.setFromRotationMatrix(new THREE.Matrix4().makeBasis(this.right, this.out, this.up.clone().negate()))
  }
  private ray(u: number, v: number, out: THREE.Vector3) { return out.copy(this.out).negate().addScaledVector(this.right, (2 * u - 1) * this.half * this.aspect).addScaledVector(this.up, (1 - 2 * v) * this.half) }
  /** Ort an der Bildstelle in der Höhe `y` über dem Tisch */
  over(u: number, v: number, y: number, out = V()) { this.ray(u, v, out); return out.multiplyScalar((y - this.eye.y) / out.y).add(this.eye) }
  /** Ort an der Bildstelle, so weit vor der Kamera */
  near(u: number, v: number, dist: number, out = V()) { return this.ray(u, v, out).multiplyScalar(dist).add(this.eye) }
  /** Entfernung entlang der Blickrichtung */
  dist(p: THREE.Vector3) { return this.eye.clone().sub(p).dot(this.out) }
  /** Bildhöhe in Einheiten der Welt auf Höhe dieses Orts */
  tall(p: THREE.Vector3) { return 2 * this.half * this.dist(p) }
  /** Größe einer Karte, die an diesem Ort höchstens so breit und so hoch wie diese Anteile des Bildes ist */
  fit(p: THREE.Vector3, wide: number, high: number) { return this.tall(p) * Math.min(wide * this.aspect, high / 1.62) }
}

/** Aufstellung einer Vorstellung für das, was ein Ort dazugibt */
export interface Scene {
  view: View; /** Breitbild 0..1 */ wide: number; /** Einschlag auf dem Tisch */ at: THREE.Vector3; letters: readonly Letter[]
  /** Ort auf der Kreisbahn der Karten: Winkel, Abstand von der Mitte (1 = auf der Bahn) */
  path: (a: number, spread: number, out: THREE.Vector3) => THREE.Vector3
}
/** Was ein Ort zusätzlich auf die Bühne bringt. `storm` und `home` bekommen dieselben Sekunden wie der Rest */
export interface Extra {
  readonly group: THREE.Object3D
  begin(scene: Scene): void
  hit(): void
  storm(s: number): void
  land(l: Letter, i: number): void
  home(s: number): void
  sunk(l: Letter): void
  /** Läuft immer mit, auch nach der Vorstellung */
  tick(dt: number): void
  reset(): void
}
/** Nichts dazu */
export const NOTHING = (): Extra => ({ group: new THREE.Group(), begin() {}, hit() {}, storm() {}, land() {}, home() {}, sunk() {}, tick() {}, reset() {} })

const qa = new THREE.Quaternion(), AY = V(0, 1, 0), AX = V(1, 0, 0), AZ = V(0, 0, 1)
/** Zusätzliche Drehungen in Kartenachsen: in der Ebene, um die Querachse, um die Längsachse */
export const turned = (q: THREE.Quaternion, inPlane: number, tip = 0, roll = 0) => {
  if (inPlane) q.multiply(qa.setFromAxisAngle(AY, inPlane)); if (tip) q.multiply(qa.setFromAxisAngle(AX, tip)); if (roll) q.multiply(qa.setFromAxisAngle(AZ, roll)); return q
}

const n = V(), l = V(), d = V()
/** Belichtung: Die Karte sieht aus wie auf dem hell beleuchteten Tisch (`want` = 1), egal wie dunkel es ist und wie nah sie der Lampe kommt. */
export function expose(c: CardView, stage: Stage, want: number) {
  const { lamp, moon, fill, rig } = stage, p = c.root.position
  n.set(0, 1, 0).applyQuaternion(c.root.quaternion); if (n.dot(d.copy(rig.camera.position).sub(p)) < 0) n.negate()
  l.copy(lamp.position).sub(p); const far = l.length(); l.divideScalar(far)
  d.copy(lamp.position).sub(lamp.target.position).normalize()
  const cone = smooth(Math.cos(lamp.angle), Math.cos(lamp.angle * (1 - lamp.penumbra)), d.dot(l))
  const light = (lamp.intensity * cone * Math.max(0, n.dot(l))) / (far * far) + fill.intensity * (0.7 + 0.3 * n.y) + 0.8 * moon.intensity * Math.max(0, n.dot(d.copy(moon.position).normalize()))
  return clamp((1.95 * want) / light, 0.1, 24)
}
/** Nachschwingen nach einem Schlag vor `t` Sekunden */
export const ringing = (t: number, speed = 26, decay = 7) => (t < 0 ? 0 : Math.exp(-t * decay) * Math.sin(t * speed))
/** Stoß, der sofort da ist und verklingt */
export const punch = (t: number, decay = 9) => (t < 0 ? 0 : Math.exp(-t * decay))
