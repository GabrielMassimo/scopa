import * as THREE from 'three'
import type { CardView, Pose } from '../../cards/card.ts'
import { clamp } from '../../core/util.ts'
import type { Shot } from '../../stage/camera.ts'
import type { Fx } from '../context.ts'

/** Bildebene einer Einstellung: rechnet Stellen im Bild (0..1, v nach unten) in Orte der Welt um. Die Blickrichtung ist immer dieselbe. */
export class View {
  readonly right = new THREE.Vector3(1, 0, 0)
  readonly up = new THREE.Vector3()
  /** zum Betrachter */
  readonly out = new THREE.Vector3()
  /** Karte frontal: Bildseite +y zum Betrachter, Oberkante -z nach oben */
  readonly quat = new THREE.Quaternion()
  private shot: Shot
  private half: number
  private aspect: number
  constructor(shot: Shot, aspect: number) {
    this.shot = shot; this.aspect = aspect; this.half = Math.tan(THREE.MathUtils.degToRad(shot.fov / 2))
    this.out.copy(shot.pos).sub(shot.look).normalize(); this.up.crossVectors(this.out, this.right).normalize()
    this.quat.setFromRotationMatrix(new THREE.Matrix4().makeBasis(this.right, this.out, this.up.clone().negate()))
  }
  /** Ort an der Bildstelle u, v in der Höhe y über dem Tisch */
  over(u: number, v: number, y: number) {
    const d = this.out.clone().negate().addScaledVector(this.right, (2 * u - 1) * this.half * this.aspect).addScaledVector(this.up, (1 - 2 * v) * this.half)
    return this.shot.pos.clone().addScaledVector(d, (y - this.shot.pos.y) / d.y)
  }
  /** Ort in der Höhe y über dem Tisch, der im Bild genau hinter `p` liegt */
  behind(p: THREE.Vector3, y: number, out = new THREE.Vector3()) { const eye = this.shot.pos; return out.copy(p).sub(eye).multiplyScalar((y - eye.y) / (p.y - eye.y)).add(eye) }
  /** Bildhöhe in Einheiten der Welt, auf Höhe dieses Orts */
  tall(at: THREE.Vector3) { return 2 * this.half * this.shot.pos.clone().sub(at).dot(this.out) }
  /** Karte frontal an der Bildstelle: höchstens so breit und so hoch wie diese Anteile des Bildes */
  card(u: number, v: number, y: number, wide: number, high: number): Pose {
    const pos = this.over(u, v, y), H = this.tall(pos)
    return { pos, quat: this.quat.clone(), scale: H * Math.min(wide * this.aspect, high / 1.62) }
  }
}

const n = new THREE.Vector3(), ray = new THREE.Vector3()
/** Lampenlicht, das auf der Karte ankommt */
function onto(fx: Fx, c: CardView) {
  const { lamp } = fx.stage, root = c.root
  ray.subVectors(lamp.position, root.position); const d2 = ray.lengthSq()
  return (lamp.intensity * Math.abs(n.set(0, 1, 0).applyQuaternion(root.quaternion).dot(ray))) / Math.sqrt(d2) / d2
}
const PAPER = 0.9
/** Belichtung: Nah an der Lampe brennt das Papier nicht aus, und bis `max` bleibt die Karte auch im dunklen Café hell, als hielte jemand das Licht nur auf sie. */
export function expose(fx: Fx, c: CardView, max = 1) { const e = onto(fx, c); c.u.uTone.value = clamp((PAPER - 0.05 * e) / (0.27 * e + 0.15), 0.1, max) }
/** Wie hell das Papier gerade ist, 1 = voll beleuchtet */
export function brightness(fx: Fx, c: CardView) { const e = onto(fx, c); return clamp((c.u.uTone.value * (0.27 * e + 0.15) + 0.05 * e) / PAPER, 0, 1.1) }
