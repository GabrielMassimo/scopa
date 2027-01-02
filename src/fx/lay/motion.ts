// Bewegung einer Karte aus Pappe: heben, werfen, aufkommen, nachfedern.
import * as THREE from 'three'
import type { CardView, Pose } from '../../cards/card.ts'
import { CARD_H, CARD_W } from '../../cards/geometry.ts'
import { rest } from '../../cards/layout.ts'
import { outCubic } from '../../core/ease.ts'
import { clamp, lerp, rnd, smooth } from '../../core/util.ts'
import type { Player } from '../../game/types.ts'
import type { Fx } from '../context.ts'

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
export const TAU = Math.PI * 2, X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1)
const HALF = CARD_H / 2, q1 = new THREE.Quaternion(), ray = V(), nor = V(), eye = V()

/** Weich von 0 nach 1, während t von a nach b läuft */
export const ease = (t: number, a: number, b: number) => smooth(a, b, t)
/** Buckel 0 → 1 → 0 mit Gipfel bei `peak`: steigt gebremst, fällt beschleunigt */
export const bell = (t: number, peak = 0.5) => (t < peak ? 1 - (1 - t / peak) ** 2 : 1 - ((t - peak) / (1 - peak)) ** 2)
/** Drehung um eine eigene Achse der Karte anhängen */
export const turn = (q: THREE.Quaternion, axis: THREE.Vector3, a: number) => q.multiply(q1.setFromAxisAngle(axis, a))
/** So weit reicht eine Karte in dieser Drehung unter ihre Mitte */
export const sag = (q: THREE.Quaternion, scale: number) => scale * (CARD_W * Math.abs(q.x * q.y + q.w * q.z) + CARD_H * Math.abs(q.y * q.z - q.w * q.x))
/** Ton von links oder rechts */
export const panOf = (p: THREE.Vector3) => clamp(p.x / 6, -0.7, 0.7)
/** Dieselbe Stelle, aber mit dem Rücken nach oben */
export const under = (p: Pose): Pose => ({ pos: p.pos.clone(), quat: turn(p.quat.clone(), Z, Math.PI), scale: p.scale })

/** Belichtung: Näher an der Lampe und in ihrem Spiegelwinkel würde das weiße Papier ausbrennen, dort wird gegengehalten. Flach auf dem Tisch kommt genau 1 heraus. */
export function exposure(fx: Fx, p: THREE.Vector3, q?: THREE.Quaternion) {
  const { lamp, rig } = fx.stage, air = smooth(0, 0.7, p.y)
  const tone = (y: number, n: THREE.Vector3) => { ray.set(p.x, y, p.z).sub(lamp.position); const d2 = ray.lengthSq(), e = (lamp.intensity * Math.abs(n.dot(ray))) / Math.sqrt(d2) / d2; return (0.9 - 0.05 * e) / (0.27 * e + 0.15) }
  const flat = tone(0, nor.set(0, 1, 0)); if (q) nor.applyQuaternion(q)
  const here = tone(p.y, nor), gloss = Math.abs(ray.normalize().negate().add(eye.copy(rig.camera.position).sub(p).normalize()).normalize().dot(nor)) ** 24
  return clamp(lerp(here / flat, here, air), 0.1, 1) * (1 - 0.24 * air * gloss)
}
export function expose(fx: Fx, card: CardView) { card.u.uTone.value = exposure(fx, card.root.position, card.root.quaternion) }

/** Alle Stellgrößen einer Karte während einer Bewegung. `bend` > 0 hebt die Enden, `dir` ist die Richtung der Biegung (0 = längs, π/2 = quer). */
export interface Body { pos: THREE.Vector3; quat: THREE.Quaternion; scale: number; bend: number; dir: number }
/** Karte frei führen. `step` schreibt in `b`, was die Karte in diesem Bild tun soll. */
export function drive(fx: Fx, card: CardView, dur: number, step: (t: number, b: Body) => void): Promise<void> {
  card.halt()
  const b: Body = { ...card.pose, bend: 0, dir: 0 }
  return fx.clock.tween(dur, (t) => { step(t, b); card.set(b); card.u.uBend.value.set(Math.sin(b.dir), b.bend, Math.cos(b.dir)); expose(fx, card) })
}
/** Ruhige Fassung des Wurfs für „Bewegung reduzieren": Die Karte gleitet an ihren Platz. Dreht sie sich dabei um, steigt sie so weit, dass keine Ecke in den Tisch taucht. */
export function glide(fx: Fx, card: CardView, to: Pose, arc = 0.3): Promise<void> {
  card.halt(); const a = card.pose, b = card.pose, floor = to.pos.y < 0.1 ? to.pos.y : rest
  return fx.clock.tween(0.35, (t) => {
    b.pos.lerpVectors(a.pos, to.pos, t); b.quat.slerpQuaternions(a.quat, to.quat, Math.min(1, t / 0.8)); b.scale = lerp(a.scale, to.scale, t)
    b.pos.y = Math.max(b.pos.y, floor + sag(b.quat, b.scale) + 0.12 * (1 - t)) + arc * Math.sin(Math.PI * t); card.set(b)
  }, outCubic)
}

/** Neigung beim Aufkommen: Die hintere Kante berührt den Tisch zuerst, dann klappt die Karte auf */
const TOUCH = 0.13, FLEX = 0.34
/** So lange dauern Flug und Nachgeben */
export const FLIGHT = { 0: 0.32, 1: 0.4 } as const
const SETTLE = 0.1
/**
 * Der eine Wurf für alle Karten: aus der Hand gehoben, flacher Bogen, aufgesetzt. Kommt die Karte verdeckt vom Gegner,
 * klappt sie früh im Flug zum Betrachter auf, damit man sieht, was er spielt. Endet, wenn die Karte ruhig liegt.
 */
export async function toss(fx: Fx, card: CardView, to: Pose, player: Player): Promise<void> {
  const a = card.pose, foe = player === 1, back = nor.set(0, 1, 0).applyQuaternion(a.quat).y < 0
  const from = back ? Math.PI - 0.22 : 0.32, base = turn(a.quat.clone(), X, -from)
  const swing = rnd(0.05, 0.11) * (a.pos.x > to.pos.x ? 1 : -1), dir = rnd(-0.55, 0.55), arc = foe ? 1.1 : 0.95, lift = Math.sin(TOUCH) * HALF * to.scale
  const near = V().subVectors(a.pos, to.pos).multiplyScalar(0.03).setY(0)
  // Vorn eilt sie erst voraus und senkt sich dann, umso mehr, je näher das Ziel liegt: Sonst streift ihre untere Kante die Karten, die noch in der Hand sind
  const rush = foe ? 0 : lerp(1, 0.5, smooth(1.2, 3, Math.abs(a.pos.z - to.pos.z)))
  await drive(fx, card, FLIGHT[player], (t, b) => {
    const w = clamp((t - 0.08) / 0.92), h = foe ? w ** 1.3 : lerp(w ** 1.2, 1 - (1 - w) ** 2, rush)
    b.pos.lerpVectors(a.pos, to.pos, h).addScaledVector(near, h); b.pos.y = lerp(a.pos.y, to.pos.y + lift, foe ? h : ease(t, 0.35, 1)) + arc * bell(t, foe ? 0.45 : 0.5)
    b.quat.slerpQuaternions(base, to.quat, ease(t, 0.05, 0.9)); turn(b.quat, Y, swing * Math.sin(Math.PI * t) + swing * 0.3 * t); turn(b.quat, X, back ? lerp(from, TOUCH, ease(t, 0, 0.72)) : lerp(from + 0.08 * ease(t, 0, 0.3), TOUCH, ease(t, 0.25, 0.75)))
    b.scale = lerp(a.scale, to.scale, ease(t, 0.05, 0.95)) * (1 + (foe ? 0.14 : 0.03) * Math.sin(Math.PI * t))
    // Beim Heben hängt sie durch, beim Sinken drückt die Luft die Enden hoch
    b.dir = dir; b.bend = -0.32 * Math.sin(Math.PI * clamp(t / 0.5)) + FLEX * ease(t, 0.5, 1)
  })
  fx.audio.play('cardLand', { pan: panOf(to.pos), gain: rnd(0.75, 0.95), rate: rnd(0.94, 1.04) })
  await settle(fx, card, to, { near, dir, swing: swing * 0.3 })
}
/** Sattes kleines Nachgeben: Die Karte klappt auf, rutscht einen Fingerbreit aus, die Ecken federn. Liegt danach genau in `to`. */
export async function settle(fx: Fx, card: CardView, to: Pose, o: { near?: THREE.Vector3; dir?: number; swing?: number; tilt?: number; flex?: number } = {}): Promise<void> {
  const tilt = o.tilt ?? TOUCH, flex = o.flex ?? FLEX
  await drive(fx, card, SETTLE, (t, b) => {
    const left = (1 - t) ** 2, p = tilt * Math.max(0, 1 - t / 0.4) ** 1.4
    b.pos.copy(to.pos); if (o.near) b.pos.addScaledVector(o.near, left); b.pos.y += Math.sin(p) * HALF * to.scale
    b.quat.copy(to.quat); if (o.swing) turn(b.quat, Y, o.swing * left); turn(b.quat, X, p)
    b.scale = to.scale; b.dir = o.dir ?? 0; b.bend = flex * Math.abs(Math.cos(Math.PI * 1.5 * t)) * left
  })
  card.set(to); card.calm()
}
