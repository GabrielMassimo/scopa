import * as THREE from 'three'
import type { Shot } from '../../stage/camera.ts'
import type { Stage } from '../../stage/stage.ts'
import type { CardView } from '../../cards/card.ts'
import { clamp, lerp, smooth } from '../../core/util.ts'

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
export const TAU = Math.PI * 2
export const UP = V(0, 1, 0)

const m4 = new THREE.Matrix4(), ax = V(), ay = V(), az = V(), qa = new THREE.Quaternion(), AY = V(0, 1, 0), AX = V(1, 0, 0), AZ = V(0, 0, 1)
/** Karte so drehen, dass die Bildseite zu `eye` schaut und die Oberkante nach oben zeigt */
export function facing(at: THREE.Vector3, eye: THREE.Vector3, out = new THREE.Quaternion()) {
  ay.copy(eye).sub(at).normalize(); ax.crossVectors(UP, ay); if (ax.lengthSq() < 1e-5) ax.set(1, 0, 0); ax.normalize(); az.crossVectors(ax, ay)
  return out.setFromRotationMatrix(m4.makeBasis(ax, ay, az))
}
/** Karte nach Bildseite `n` und ungefährer Richtung der Oberkante `top` ausrichten */
export function orient(n: THREE.Vector3, top: THREE.Vector3, out: THREE.Quaternion) {
  ay.copy(n).normalize(); az.copy(top).negate().addScaledVector(ay, top.dot(ay)).normalize(); ax.crossVectors(ay, az)
  return out.setFromRotationMatrix(m4.makeBasis(ax, ay, az))
}
/** Zusätzliche Drehungen in Kartenachsen: in der Ebene, um die Querachse, um die Längsachse */
export const turned = (q: THREE.Quaternion, inPlane: number, tip = 0, roll = 0) => {
  if (inPlane) q.multiply(qa.setFromAxisAngle(AY, inPlane)); if (tip) q.multiply(qa.setFromAxisAngle(AX, tip)); if (roll) q.multiply(qa.setFromAxisAngle(AZ, roll)); return q
}

export const mixShot = (a: Shot, b: Shot, t: number): Shot => ({ pos: a.pos.clone().lerp(b.pos, t), look: a.look.clone().lerp(b.look, t), fov: lerp(a.fov, b.fov, t), roll: lerp(a.roll, b.roll, t) })

const n = V(), l = V(), d = V()
/**
 * Belichtung für schwebende Karten: Nah an der Lampe wären sie ausgebrannt, mit der Bildseite zur Kamera stumpf grau.
 * Liefert den Helligkeitsfaktor, mit dem sie so aussehen wie auf dem Tisch.
 */
export function exposure(c: CardView, stage: Stage) {
  const { lamp, fill, rig } = stage, p = c.root.position
  n.set(0, 1, 0).applyQuaternion(c.root.quaternion); if (n.dot(d.copy(rig.camera.position).sub(p)) < 0) n.negate()
  l.copy(lamp.position).sub(p); const far = l.length(); l.divideScalar(far)
  d.copy(lamp.position).sub(lamp.target.position).normalize()
  const cone = smooth(Math.cos(lamp.angle), Math.cos(lamp.angle * (1 - lamp.penumbra)), d.dot(l))
  const light = (lamp.intensity * cone * Math.max(0, n.dot(l))) / (far * far) + fill.intensity * (0.7 + 0.3 * n.y)
  return clamp(1.95 / light, 0.38, 1.65)
}

/** Hält eine Karte ganz im Bild: schiebt sie quer zum Blick zurück, wenn sie über den Rand ragt */
export function keepIn(p: THREE.Vector3, camera: THREE.PerspectiveCamera, halfWidth: number, halfHeight: number, amount = 1) {
  const v = p.clone().applyMatrix4(camera.matrixWorldInverse), h = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * -v.z, w = h * camera.aspect
  if (v.z > -0.5) return
  const x = clamp(v.x, -Math.max(0, w - halfWidth), Math.max(0, w - halfWidth)), y = clamp(v.y, -Math.max(0, h - halfHeight), Math.max(0, h - halfHeight))
  v.x += (x - v.x) * amount; v.y += (y - v.y) * amount
  p.copy(v.applyMatrix4(camera.matrixWorld))
}

/** Bildebene vor einer Einstellung: rechnet Bildanteile (-1..1) in Weltpunkte um */
export class Frame {
  readonly right = V(); readonly up = V(); readonly out = V()
  readonly center = V()
  readonly halfW: number; readonly halfH: number
  readonly quat = new THREE.Quaternion()
  readonly shot: Shot
  constructor(shot: Shot, aspect: number, dist: number) {
    this.shot = shot
    this.out.copy(shot.pos).sub(shot.look).normalize(); this.right.crossVectors(UP, this.out).normalize(); this.up.crossVectors(this.out, this.right)
    this.center.copy(shot.pos).addScaledVector(this.out, -dist)
    this.halfH = Math.tan(THREE.MathUtils.degToRad(shot.fov / 2)) * dist; this.halfW = this.halfH * aspect
    this.quat.setFromRotationMatrix(new THREE.Matrix4().makeBasis(this.right, this.up, this.out))
  }
  at(x: number, y: number, z = 0) { return this.center.clone().addScaledVector(this.right, x * this.halfW).addScaledVector(this.up, y * this.halfH).addScaledVector(this.out, z) }
}
