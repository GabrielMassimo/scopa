import * as THREE from 'three'
import type { CardView, Pose } from '../../cards/card.ts'
import { clamp, reducedMotion } from '../../core/util.ts'
import type { SoundName } from '../../audio/audio.ts'
import type { Suit } from '../../game/types.ts'
import type { Fx } from '../context.ts'
import { burst, COL, hot, ring } from '../particles.ts'
import { TINT } from './flight.ts'

export const UP = new THREE.Vector3(0, 1, 0)
export const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** Kurzer Halt genau im Aufprall, danach weich zurück auf normales Tempo */
export async function hitStop(fx: Fx, sec = 0.06, back = 0.1) {
  if (reducedMotion()) return
  fx.clock.scale = 0.04
  await fx.clock.wait(sec, { real: true })
  void fx.clock.slowTo(1, back).then(() => { fx.clock.scale = 1 })
}

/** Bildebene über dem Tisch: rechnet Bildkoordinaten (rechts, oben, zum Betrachter) in Orte und Kartenlagen um */
export class Pane {
  readonly right: THREE.Vector3
  readonly up: THREE.Vector3
  readonly out: THREE.Vector3
  readonly quat: THREE.Quaternion
  readonly origin: THREE.Vector3
  /** Breite des sichtbaren Bildes in dieser Ebene */
  readonly width: number
  constructor(fx: Fx, origin: THREE.Vector3) {
    const cam = fx.stage.rig.camera, q = cam.quaternion
    this.origin = origin
    this.right = vec(1, 0, 0).applyQuaternion(q); this.up = vec(0, 1, 0).applyQuaternion(q); this.out = vec(0, 0, 1).applyQuaternion(q)
    // Karte: Bildseite +y zum Betrachter, Oberkante -z nach oben
    this.quat = q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(vec(1, 0, 0), Math.PI / 2))
    const dist = cam.position.clone().sub(origin).dot(this.out)
    this.width = 2 * dist * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * cam.aspect
  }
  at(x: number, y: number, z = 0, out = new THREE.Vector3()) { return out.copy(this.origin).addScaledVector(this.right, x).addScaledVector(this.up, y).addScaledVector(this.out, z) }
  /** `turn` dreht im Bild (Bogenmaß, + gegen den Uhrzeiger), `lean` kippt die Oberkante nach hinten, negativ nach vorn (dann spiegelt sich die Lampe nicht im Papier), `swing` dreht um die lange Achse */
  pose(x: number, y: number, z = 0, o: { turn?: number; lean?: number; swing?: number; scale?: number } = {}): Pose {
    const quat = this.quat.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-(o.lean ?? 0), o.turn ?? 0, o.swing ?? 0, 'YXZ')))
    return { pos: this.at(x, y, z), quat, scale: o.scale ?? 1 }
  }
}

const HIT: Record<Suit, SoundName> = { ori: 'coin', coppe: 'wine', spade: 'blade', bastoni: 'wood' }
/** Aufschlag einer Karte auf dem Tisch, power 0..1. Jede Farbe hat ihre Note */
export function slam(fx: Fx, at: THREE.Vector3, suit: Suit, power: number) {
  const pan = clamp(at.x / 6, -0.5, 0.5), p = at.clone().setY(at.y + 0.05)
  fx.audio.play('cardLand', { gain: 0.7 + 0.5 * power, rate: 1.02 - 0.22 * power, pan })
  fx.audio.play(HIT[suit], { gain: 0.25 + 0.35 * power, pan })
  fx.world.jolt(at, 0.12 + 0.42 * power)
  if (reducedMotion()) return
  fx.stage.rig.shake(0.14 + 0.24 * power)
  if (power > 0.45) void fx.stage.post.shock(at, 0.08 + 0.14 * power, 0.5, 0.8)
  if (power > 0.6) fx.world.veins(at, 0.35 * power, 1.1)
  void ring(fx, p.clone().setY(0.03), TINT[suit], { size: 1.7 + 1.3 * power, dur: 0.5, width: 0.13, intensity: 0.75 })
  void fx.light(at.clone().add(vec(0, 3.6, 1.2)), TINT[suit], 2 + 4 * power, 0.4, 8)
  const n = 0.5 + power, frame = vec(0.5, 0.01, 0.8)
  // Staub, den der Luftstoß unter der Karte wegdrückt
  void burst(fx, { at: p, kind: 'smoke', count: 10 * n, color: '#b5a382', intensity: 0.4, speed: [1.2, 3], dir: UP, spread: 1, gravity: -0.1, drag: 4.5, size: [0.28, 0.6], life: [0.35, 0.8], area: frame, floor: 0.02 })
  if (suit === 'ori') void burst(fx, { at: p, kind: 'chip', count: 22 * n, color: [hot('#ffb53a', 1.3), hot('#ffd77a', 1.2), hot('#c98316', 1)], speed: [2, 4.6], spread: 0.62, gravity: 11, size: [0.07, 0.13], life: [0.45, 0.95], area: frame, floor: 0.02 })
  else if (suit === 'coppe') void burst(fx, { at: p, kind: 'drop', count: 26 * n, color: [COL.wine, COL.wineDeep, new THREE.Color('#a3182b')], speed: [1.8, 4.2], spread: 0.6, gravity: 11, size: [0.06, 0.17], life: [0.4, 0.8], area: frame, floor: 0.015 })
  else if (suit === 'spade') void burst(fx, { at: p, kind: 'spark', count: 24 * n, color: [hot('#a9c6ff', 1.5), hot('#ffffff', 1.2)], speed: [3, 7], spread: 0.95, gravity: 9, drag: 1.5, size: [0.07, 0.17], life: [0.18, 0.42], area: frame, floor: 0.02 })
  else void burst(fx, { at: p, kind: 'chip', count: 22 * n, color: [new THREE.Color('#8a5a30'), new THREE.Color('#c08a4c'), new THREE.Color('#5b8f43')], speed: [1.6, 4], spread: 0.7, gravity: 10, size: [0.06, 0.13], life: [0.45, 0.9], area: frame, floor: 0.02 })
}

const inv = new THREE.Quaternion()
/** Liegende Karten in der Nähe hüpfen vom Luftstoß, ohne ihre Lage zu verlieren (nur das Netz bewegt sich) */
export function hop(fx: Fx, at: THREE.Vector3, power: number, skip: CardView[]) {
  if (reducedMotion()) return
  for (const c of fx.cards) {
    const r = c.root, d = Math.hypot(r.position.x - at.x, r.position.z - at.z)
    if (skip.includes(c) || r.position.y < 0 || r.position.y > 0.12 || d > 3.6 || r.scale.x < 0.78) continue
    inv.copy(r.quaternion).invert()
    if (vec(0, 1, 0).applyQuaternion(r.quaternion).y < 0.95) continue
    const h = (0.16 * power) / (0.6 + d * 0.5), tilt = (r.position.z - at.z) * 0.05 * power, roll = -(r.position.x - at.x) * 0.05 * power
    void fx.clock.wait(d * 0.035).then(() => fx.clock.tween(0.26, (t) => { const k = Math.sin(Math.PI * t); c.mesh.position.y = h * k * (1 - 0.3 * t); c.mesh.rotation.set(tilt * k, 0, roll * k) })).then(() => { c.mesh.position.set(0, 0, 0); c.mesh.rotation.set(0, 0, 0) })
  }
}
/** Netz einer Karte wieder genau in ihre Mitte */
export const seat = (c: CardView) => { c.mesh.position.set(0, 0, 0); c.mesh.rotation.set(0, 0, 0); c.mesh.scale.setScalar(1) }

/** Goldflächen einer Ori-Karte blinken auf, Münzfunken fallen heraus */
export function blink(fx: Fx, c: CardView, peak = 2.6, dur = 0.5, coins = 12) {
  fx.audio.play('coin', { gain: 0.35, rate: 1.15 })
  void fx.clock.tween(dur, (t) => { c.u.uGold.value = peak * (t < 0.2 ? t / 0.2 : (1 - (t - 0.2) / 0.8) ** 1.4) })
  if (reducedMotion()) return
  const q = c.root.quaternion, area = vec(0.4, 0, 0.62).applyQuaternion(q); area.set(Math.abs(area.x), Math.abs(area.y), Math.abs(area.z))
  void burst(fx, { at: () => c.root.position, kind: 'chip', count: coins, color: [hot('#ffb53a', 1.7), hot('#ffe09a', 1.5)], speed: [0.4, 1.6], spread: 0.8, gravity: 8, size: [0.07, 0.12], life: [0.6, 1.1], area, stagger: 0.15, floor: 0.02 })
  void burst(fx, { at: () => c.root.position, kind: 'glow', count: coins * 0.8, color: [COL.gold], intensity: 0.45, speed: [0.1, 0.5], spread: 1, gravity: 0.6, size: [0.06, 0.14], life: [0.3, 0.8], area, stagger: 0.3 })
}
