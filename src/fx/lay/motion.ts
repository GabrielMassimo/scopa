// Bewegung der Karte: ziehen, fliegen, aufschlagen, nachfedern.
import * as THREE from 'three'
import type { CardView, Pose } from '../../cards/card.ts'
import { CARD_H, CARD_W } from '../../cards/geometry.ts'
import { clamp, lerp, reducedMotion, smooth } from '../../core/util.ts'
import type { Fx } from '../context.ts'
import { V } from './kit.ts'

export const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1)
const HALF = CARD_H / 2
const m4 = new THREE.Matrix4(), q1 = new THREE.Quaternion(), va = V(), vb = V(), vc = V()

/** Lage, in der die Karte an dieser Stelle genau zur Kamera schaut */
export function facing(fx: Fx, at: THREE.Vector3): THREE.Quaternion {
  const cam = fx.stage.rig.camera
  va.copy(cam.position).sub(at).normalize(); vb.set(1, 0, 0).applyQuaternion(cam.quaternion); vb.addScaledVector(va, -vb.dot(va)).normalize(); vc.crossVectors(vb, va)
  return new THREE.Quaternion().setFromRotationMatrix(m4.makeBasis(vb, va, vc))
}
/** Buckel 0 → 1 → 0 mit Gipfel bei `peak`: steigt gebremst, fällt beschleunigt */
export const bell = (t: number, peak = 0.5) => (t < peak ? 1 - (1 - t / peak) ** 2 : 1 - ((t - peak) / (1 - peak)) ** 2)
/** Drehung um eine eigene Achse der Karte anhängen */
export const turn = (q: THREE.Quaternion, axis: THREE.Vector3, a: number) => q.multiply(q1.setFromAxisAngle(axis, a))

/** Belichtung: Nah an der Lampe oder genau in ihrem Spiegelwinkel würde das Papier weiß überstrahlen, dort wird es etwas zurückgenommen */
export function expose(fx: Fx, card: CardView) {
  const lamp = fx.stage.lamp.position, p = card.root.position
  va.copy(lamp).sub(p).normalize(); vb.copy(fx.stage.rig.camera.position).sub(p).normalize(); va.add(vb).normalize(); vc.set(0, 1, 0).applyQuaternion(card.root.quaternion)
  card.u.uTone.value = clamp(1 - Math.max(0, p.y) / lamp.y, 0.5, 1) ** 1.2 * (1 - 0.26 * Math.abs(va.dot(vc)) ** 24)
}
/** Alle Stellgrößen einer Karte während einer Bewegung */
export interface Body { pos: THREE.Vector3; quat: THREE.Quaternion; scale: number; bend: number; axis: 'long' | 'short' | 'diag'; twist: number }
/** Karte frei führen. `step` schreibt in `b`, was die Karte in diesem Bild tun soll. */
export function drive(fx: Fx, card: CardView, dur: number, step: (t: number, b: Body) => void): Promise<void> {
  card.halt()
  const p = card.pose, b: Body = { ...p, bend: 0, axis: 'long', twist: 0 }
  return fx.clock.tween(dur, (t) => { step(t, b); card.set(b); card.bend(b.bend, b.axis); card.u.uTwist.value = b.twist; expose(fx, card) })
}

export interface Throw {
  dur: number
  /** Höhe des Bogens und Zeitpunkt des Gipfels */
  arc: number
  peak?: number
  /** Biegung beim Aufprall (Enden stehen hoch) */
  flex?: number
  /** Wie weit die Karte zum Anlauf zurückgezogen wird */
  pull?: number
  /** Beschleunigung über den Tisch, größer = später und schneller */
  rush?: number
  /** Restneigung im Moment des Aufpralls, federt in `settle` aus */
  tilt?: number
  /** Eigene Drehung, muss am Ende 0 oder ganze Umdrehungen ergeben */
  style?: (t: number, b: Body) => void
}
/** Wurf aus der Hand auf den Tisch. Von verdeckt nach offen dreht sich die Karte in der ersten Hälfte. */
export function throwCard(fx: Fx, card: CardView, to: Pose, o: Throw): Promise<void> {
  const a = card.pose, peak = o.peak ?? 0.42, pull = o.pull ?? 0.05, rush = o.rush ?? 1.5
  // Von oben her flacher, sonst fliegt die Karte im Hochformat aus dem Bild
  const arc = o.arc * (a.pos.z < to.pos.z ? 0.6 : 1), mid = a.pos.clone().lerp(to.pos, 0.45); mid.y += arc
  const face = facing(fx, mid), lean = new THREE.Quaternion().copy(to.quat); if (o.tilt) turn(lean, X, o.tilt)
  const lift = o.tilt ? Math.sin(Math.abs(o.tilt)) * HALF * to.scale : 0
  return drive(fx, card, o.dur, (t, b) => {
    const w = clamp((t - 0.16) / 0.84), h = w ** rush - pull * Math.sin(Math.PI * clamp(t / 0.3)) * (1 - w)
    b.pos.lerpVectors(a.pos, to.pos, h); b.pos.y = lerp(a.pos.y, to.pos.y + lift, clamp(h)) + arc * bell(t, peak)
    b.quat.slerpQuaternions(a.quat, face, smooth(0, 0.42, t)).slerp(lean, smooth(0.5, 1, t))
    b.scale = lerp(a.scale, to.scale, smooth(0.25, 1, t))
    // Erst hängt die Karte beim Ziehen durch, dann drückt die Luft die Enden hoch
    b.bend = -0.55 * Math.sin(Math.PI * clamp(t / 0.4)) + (o.flex ?? 0.8) * smooth(0.45, 1, t)
    o.style?.(t, b)
  })
}
/** Nachfedern: Die Enden klatschen nach, die Karte hüpft einmal kaum sichtbar. Liegt danach genau in `to`. */
export async function settle(fx: Fx, card: CardView, to: Pose, o: { dur?: number; flex?: number; hop?: number; tilt?: number } = {}): Promise<void> {
  const flex = o.flex ?? 0.8, hop = o.hop ?? 0.05, tilt = o.tilt ?? 0
  await drive(fx, card, o.dur ?? 0.2, (t, b) => {
    const left = (1 - t) ** 2, p = tilt * Math.max(0, 1 - t / 0.22) ** 1.5
    b.pos.copy(to.pos); b.pos.y += hop * Math.abs(Math.sin(Math.PI * 1.6 * t)) * left + Math.sin(Math.abs(p)) * HALF * to.scale
    b.quat.copy(to.quat); if (p) turn(b.quat, X, p)
    b.scale = to.scale
    b.bend = flex * Math.abs(Math.cos(Math.PI * 2.5 * t)) * left
  })
  card.set(to); card.bend(0); card.u.uTwist.value = 0
}
/** Kurzer Halt im Aufprall */
export async function hitStop(fx: Fx, sec: number) {
  if (reducedMotion()) return
  fx.clock.scale = 0.04
  await fx.clock.wait(sec, { real: true })
  fx.clock.scale = 1
}
/** Andere Tischkarten hüpfen vom Schlag. Bewegt nur das Netz in der Karte, nie ihre Lage. Dauert höchstens `dur`. */
export function rattle(fx: Fx, at: THREE.Vector3, power: number, self: CardView, dur = 0.2) {
  if (reducedMotion()) return
  const near = fx.cards.filter((c) => c !== self && c.root.position.y > 0 && c.root.position.y < 0.09 && Math.abs(c.root.position.x) < 4 && Math.abs(c.root.position.z) < 2.4 && c.root.scale.x > 0.79)
  if (!near.length) return
  const list = near.map((c) => { const d = Math.hypot(c.root.position.x - at.x, c.root.position.z - at.z); return { m: c.mesh, k: power / (0.7 + d * 0.55), late: Math.min(0.3, d * 0.06), side: Math.sign(c.root.position.x - at.x) || 1 } })
  void fx.clock.tween(dur, (t) => {
    for (const e of list) {
      const u = clamp((t - e.late) / (1 - e.late)), s = u > 0 && u < 1 ? Math.abs(Math.sin(Math.PI * 1.5 * u)) * (1 - u) : 0
      e.m.position.y = s * e.k * 0.34; e.m.rotation.z = -e.side * s * e.k * 0.2
    }
  })
}
/** Farbiger Schein der Karte, klingt von selbst aus */
export function glow(fx: Fx, card: CardView, color: THREE.Color, dur: number, gold = 0) {
  return fx.clock.tween(dur, (t) => { const k = (1 - t) ** 2; card.u.uRim.value.copy(color).multiplyScalar(t >= 1 ? 0 : k); if (gold) card.u.uGold.value = gold * k })
}
/** Ton von links oder rechts */
export const panOf = (p: THREE.Vector3) => clamp(p.x / 6, -0.7, 0.7)
export { CARD_H, CARD_W, HALF }
