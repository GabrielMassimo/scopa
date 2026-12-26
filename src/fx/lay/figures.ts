// Bildkarten: Donna tanzt herein, Cavallo galoppiert, Re schreitet und schlägt zu.
import * as THREE from 'three'
import type { CardView, Pose } from '../../cards/card.ts'
import { clamp, lerp, rnd } from '../../core/util.ts'
import type { Player, Suit } from '../../game/types.ts'
import type { Fx } from '../context.ts'
import { burst, hot } from '../particles.ts'
import { debris } from './debris.ts'
import { TAU, V } from './kit.ts'
import { cone, pulse, wheel } from './marks.ts'
import { drive, facing, glow, HALF, hitStop, panOf, rattle, settle, turn, X, Y, Z } from './motion.ts'
import { ease, RIM, TINT } from './suits.ts'

type Play = (fx: Fx, card: CardView, to: Pose, suit: Suit, player: Player) => Promise<void>
const at = (to: Pose, y = 0.05) => V(to.pos.x, y, to.pos.z)
const PETALS = [new THREE.Color(0.74, 0.7, 0.63), new THREE.Color(0.8, 0.77, 0.7)]
/** Königsfarben, kräftiger als der Schein der Zahlenkarten */
const ROYAL: Record<Suit, THREE.Color> = { ori: hot('#ffae35', 1.6), coppe: hot('#d81f3a', 1.8), spade: hot('#5f8dff', 1.4), bastoni: hot('#7cc04a', 1.1) }

/** Orangenblüten rieseln, ein paar bleiben kurz auf dem Marmor liegen */
export function zagara(fx: Fx, path: (i: number) => THREE.Vector3, blossoms: number, petals: number, over: number) {
  const vel = () => V(rnd(-0.7, 0.7), rnd(0.1, 0.9), rnd(-0.6, 0.6)), soft = { tint: PETALS, drag: 3.4, thin: 0.35, gloss: 0.1, glow: 0.03, life: [0.35, 0.9] as [number, number], at: path, vel }
  debris(fx, { ...soft, kind: 'blossom', count: blossoms, gravity: 7.5, flutter: 0.1, spin: [2, 5], start: (i) => (i / blossoms) * over, size: () => { const s = rnd(0.3, 0.42); return [s, s, s] } })
  debris(fx, { ...soft, kind: 'petal', count: petals, gravity: 5.5, flutter: 0.24, spin: [3, 7], start: (i) => (i / petals) * over, size: () => { const s = rnd(0.13, 0.21); return [s, s, s] } })
}

export const FIGURES: Record<8 | 9 | 10, Play> = {
  /** Weiter Bogen mit Pirouette, landet weich wie ein Kleid, das sich legt */
  async 8(fx, card, to, _suit, player) {
    const a = card.pose, dir = player === 0 ? 1 : -1, side = a.pos.x + to.pos.x >= 0 ? -1 : 1
    const curve = new THREE.CubicBezierCurve3(a.pos, V(a.pos.x + side * lerp(0.8, 1.5, fx.layout.wide), 2.0, a.pos.z - 1.1 * dir), V(to.pos.x + side * 1.9, 2.0, to.pos.z - 0.3 * dir), V(to.pos.x, to.pos.y + 0.16, to.pos.z))
    const face = facing(fx, V(to.pos.x + side, 1.8, to.pos.z + 0.8 * dir)), dance = face.clone(), trail: THREE.Vector3[] = []; turn(dance, X, 0.22)
    fx.audio.play('petals', { pan: panOf(to.pos), gain: 0.9 })
    for (let i = 0; i <= 12; i++) trail.push(curve.getPoint(0.5 + 0.5 * (i / 12) ** 0.8))
    zagara(fx, (i) => trail[i % 13]!.clone().add(V(rnd(-0.3, 0.3), rnd(0.1, 0.5), rnd(-0.3, 0.3))), 8, 20, 0.72)
    void fx.light(V(to.pos.x, 1.8, to.pos.z + 0.3), 0xffe2c0, 0.6, 1.4, 6)
    const p = V()
    await drive(fx, card, 0.84, (t, b) => {
      const u = t < 0.5 ? 0.5 * (t / 0.5) ** 1.35 : 1 - 0.5 * ((1 - t) / 0.5) ** 1.7
      curve.getPoint(clamp(u), p); b.pos.copy(p)
      b.quat.slerpQuaternions(a.quat, dance, ease(t, 0, 0.3)).slerp(to.quat, ease(t, 0.62, 1))
      turn(b.quat, Z, side * TAU * ease(t, 0.18, 0.8)); turn(b.quat, Y, side * 0.32 * Math.sin(Math.PI * t))
      const whirl = Math.sin(Math.PI * clamp((t - 0.12) / 0.76))
      b.twist = -side * 0.85 * whirl * Math.cos(t * 3); b.axis = 'short'; b.bend = 0.75 * whirl + 0.25 * t
      b.scale = lerp(a.scale, to.scale, ease(t, 0.2, 1)) * (1 + 0.1 * whirl)
      card.u.uRim.value.setRGB(1, 0.86, 0.62).multiplyScalar(0.3 * whirl)
    })
    // Luftkissen: sinkt das letzte Stück und legt sich
    await drive(fx, card, 0.2, (t, b) => { const e = 1 - (1 - t) ** 2; b.pos.copy(to.pos); b.pos.y += 0.16 * (1 - e); b.quat.copy(to.quat); b.scale = to.scale; b.axis = 'short'; b.bend = 0.25 * (1 - e) })
    fx.audio.play('cardLand', { pan: panOf(to.pos), gain: 0.42, rate: 1.1 })
    await fx.clock.wait(0.04)
  },

  /** Drei Galoppsprünge quer über den Tisch, dann aufbäumen und niederschlagen */
  async 9(fx, card, to, _suit, player) {
    const a = card.pose, dir = player === 0 ? 1 : -1, sway = a.pos.x > to.pos.x ? 1 : -1, JUMP = [0.19, 0.178, 0.165]
    const spots = [0, 1, 2, 3].map((i) => { const u = i / 3; return i === 0 ? a.pos.clone() : V(lerp(a.pos.x, to.pos.x, u ** 1.15) + (i === 3 ? 0 : sway * (i === 1 ? 0.55 : -0.42)), 0.05, lerp(a.pos.z, to.pos.z, u)) })
    const flat = to.quat, seen = facing(fx, spots[2]!)
    const land = (p: THREE.Vector3, k: number, last = false) => {
      const foot = V(p.x, 0.04, p.z - 0.55 * dir)
      const dust = { kind: 'smoke' as const, color: [new THREE.Color(0.5, 0.41, 0.32), new THREE.Color(0.36, 0.3, 0.24)], count: 13, spread: 0.75, speed: [0.5, 2] as [number, number], drag: 2.6, size: [0.1, 0.21] as [number, number], life: [0.3, 0.7] as [number, number] }
      if (last) for (const s of [1, -1]) burst(fx, { ...dust, at: V(p.x, 0.36, p.z + s * 1.0 * to.scale), area: V(0.4, 0.05, 0.05), dir: V(0, 0.25, s) })
      else burst(fx, { ...dust, at: V(foot.x, 0.36, foot.z), area: V(0.32, 0.05, 0.1), dir: V(0, 0.4, dir) })
      burst(fx, { at: foot, area: V(0.3, 0, 0.05), kind: 'spark', color: [hot('#ff9a3c', 2), hot('#ffd08a', 2)], count: 8 * k, stagger: 0.04, dir: V(0, 0.45, dir), spread: 0.55, speed: [1.5, 4.2], gravity: 9, drag: 0.8, size: [0.06, 0.13], life: [0.2, 0.5], floor: 0.01 })
      fx.stage.rig.shake(last ? 0.2 : 0.1); fx.world.jolt(p, last ? 0.3 : 0.14)
    }
    for (let i = 0; i < 3; i++) {
      const from = spots[i]!, next = spots[i + 1]!, yaw = Math.atan2(-(next.x - from.x), Math.abs(next.z - from.z)) * dir * 0.55
      // Der Klang hat drei Hufe, der letzte und lauteste sitzt auf der Landung
      if (i) fx.audio.play('hoof', { pan: panOf(next), rate: 1.05 + i * 0.05, gain: 0.7 + i * 0.12 })
      await drive(fx, card, JUMP[i]!, (t, b) => {
        b.pos.lerpVectors(from, next, t); const h = (i === 0 ? 1.25 : 0.95) * 4 * t * (1 - t); b.pos.y += h + 0.32 * (i ? 1 : t)
        if (i === 0) b.quat.slerpQuaternions(a.quat, seen, ease(t, 0, 0.75)); else b.quat.copy(seen)
        // Vorhand hoch beim Absprung, Vorhand zuerst auf den Boden
        const rock = lerp(0.62, -0.5, ease(t, 0.05, 1)) * (i === 0 ? ease(t, 0, 0.4) : 1); turn(b.quat, X, rock * dir)
        turn(b.quat, Y, yaw * Math.sin(Math.PI * t)); b.bend = -0.75 * Math.cos(Math.PI * t) * (i ? 1 : t); b.scale = lerp(a.scale, to.scale, (i + t) / 3) * 1.04
      })
      land(next, 1)
      if (i < 2) await hitStop(fx, 0.016)
    }
    // Aufbäumen um die Hinterhand, dann nieder
    const rear = 1.22, back = V(0, 0, HALF * to.scale).applyQuaternion(flat), lean = (b: { pos: THREE.Vector3; quat: THREE.Quaternion; bend: number; scale: number }, p: number, roll: number) => {
      b.quat.copy(flat); turn(b.quat, X, p); turn(b.quat, Z, roll); b.scale = to.scale
      const c = Math.cos(p); b.pos.copy(to.pos).add(back).addScaledVector(back, -c); b.pos.y = to.pos.y + Math.sin(Math.max(0, p)) * HALF * to.scale
    }
    await drive(fx, card, 0.245, (t, b) => { const r = 1 - (1 - t) ** 2.6; lean(b, rear * r, 0.1 * Math.sin(t * 16) * (1 - t)); b.pos.y += 0.32 * (1 - ease(t, 0, 0.3)); b.bend = 0.6 * Math.sin(Math.PI * t) - 0.2; card.u.uRim.value.setRGB(1, 0.7, 0.35).multiplyScalar(0.35 * r) })
    await drive(fx, card, 0.095, (t, b) => { lean(b, rear * (1 - t ** 2.2), 0); b.bend = -0.2 + 0.85 * t })
    fx.audio.play('hoof', { pan: panOf(to.pos), rate: 1.7, gain: 0.9 }); fx.audio.play('cardLand', { pan: panOf(to.pos), rate: 0.86 })
    land(to.pos, 1.7, true); rattle(fx, to.pos, 0.5, card, 0.18)
    void pulse(fx, to, hot('#ffb060', 0.55), { reach: 1.1, dur: 0.6, dust: 0.9 }); void fx.light(at(to, 0.9), 0xffa050, 0.6, 0.4, 5)
    void glow(fx, card, hot('#ffb060', 0.8), 0.16)
    await hitStop(fx, 0.045)
    await settle(fx, card, to, { dur: 0.19, flex: 0.7, hop: 0.06 })
  },

  /** Schreitet hoch über den Tisch, hält im Lichtkegel, fällt mit Wucht */
  async 10(fx, card, to, suit) {
    const a = card.pose, top = V(to.pos.x * 0.8, 2.5, to.pos.z + 0.75), face = facing(fx, top), color = ROYAL[suit], pan = panOf(to.pos)
    fx.audio.play('whoosh', { pan, gain: 0.5, rate: 0.8 })
    void cone(fx, to.pos, color.clone().lerp(hot('#ffe0b0', 1.2), 0.6).multiplyScalar(0.36), 1.5, (t) => ease(t, 0.1, 0.36) * (t < 0.42 ? 1 : 1 + 1.6 * Math.exp(-(t - 0.42) * 16)) * (1 - ease(t, 0.5, 1)))
    await drive(fx, card, 0.42, (t, b) => {
      // Zwei Schritte: Die Last wechselt von einer Seite zur anderen
      const step = Math.sin(t * TAU) * (1 - t), u = ease(t, 0, 1)
      b.pos.lerpVectors(a.pos, top, u); b.pos.y = lerp(a.pos.y, top.y, 1 - (1 - t) ** 2.2) + 0.1 * Math.abs(Math.sin(t * TAU)); b.pos.x += step * 0.16
      b.quat.slerpQuaternions(a.quat, face, ease(t, 0, 0.62)); turn(b.quat, Y, step * 0.13); turn(b.quat, X, -0.1 * Math.sin(Math.PI * t))
      b.scale = lerp(a.scale, to.scale * 1.12, u); b.bend = -0.3 * Math.sin(Math.PI * t); card.u.uRim.value.copy(RIM[suit]).multiplyScalar(0.7 * u)
    })
    await drive(fx, card, 0.13, (t, b) => { b.pos.copy(top); b.pos.y += 0.12 * Math.sin(Math.PI * 0.5 * t); b.quat.copy(face); turn(b.quat, X, 0.16 * t); b.scale = to.scale * 1.12; b.bend = 0.12 * t; card.u.uRim.value.copy(RIM[suit]).multiplyScalar(0.7) })
    await drive(fx, card, 0.125, (t, b) => { const u = t ** 2.3; b.pos.lerpVectors(top, to.pos, u); b.pos.y = lerp(top.y + 0.12, to.pos.y, u); b.quat.copy(face); turn(b.quat, X, 0.16 * (1 - t)); b.quat.slerp(to.quat, ease(t, 0.2, 1)); b.scale = lerp(to.scale * 1.12, to.scale, t); b.bend = 0.12 + 0.5 * u })
    fx.audio.play('royal', { pan: pan * 0.5 }); fx.audio.play('cardLand', { pan, rate: 0.8 })
    fx.stage.rig.shake(0.22); fx.world.jolt(to.pos, 0.31); rattle(fx, to.pos, 0.85, card, 0.3);
    void wheel(fx, to.pos, color, 1, 1.25); void pulse(fx, to, color.clone().multiplyScalar(0.45), { reach: 1.5, dur: 0.75, dust: 1 }); void fx.light(at(to, 1.4), color, 0.8, 0.7, 7)
    burst(fx, { at: at(to, 1.7), area: V(0.75, 1.1, 0.75), kind: 'glow', color: [hot('#ffcf70', 1.6), hot('#ffe9b8', 1.4)], count: 46, dir: V(0, -1, 0), spread: 0.5, speed: [0.1, 0.5], gravity: 0.5, drag: 1, size: [0.035, 0.08], life: [0.8, 1.7], stagger: 0.25, floor: 0.02 })
    burst(fx, { at: at(to), area: V(0.45, 0, 0.75), kind: 'spark', color: [color, hot('#ffe0a0', 1.8)], count: 30, spread: 1, speed: [2, 5], gravity: 9, drag: 1, size: [0.07, 0.15], life: [0.3, 0.7], floor: 0.01 })
    void glow(fx, card, TINT[suit], 0.3, suit === 'ori' ? 1.6 : 0)
    await hitStop(fx, 0.065)
    await settle(fx, card, to, { dur: 0.32, flex: 0.75, hop: 0.09 })
  },
}
