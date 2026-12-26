// Asse: steigen über den Tisch, holen Luft, schlagen ein – und rufen das Zeichen ihrer Farbe.
import * as THREE from 'three'
import type { CardView, Pose } from '../../cards/card.ts'
import { lerp, rnd } from '../../core/util.ts'
import type { Suit } from '../../game/types.ts'
import type { Fx } from '../context.ts'
import { burst, hot } from '../particles.ts'
import { TAU, V } from './kit.ts'
import { cut, pulse } from './marks.ts'
import { type Body, drive, facing, glow, hitStop, panOf, rattle, settle, turn, X, Y, Z } from './motion.ts'
import { crown, eagle, sword, tendrils } from './signs.ts'
import { coins, cutSparks, ease, leaves, RIM, splinters, TINT, wineSplash } from './suits.ts'

const at = (to: Pose, y = 0.05) => V(to.pos.x, y, to.pos.z)

interface Dive { height: number; rim: THREE.Color; gold?: number; rise?: (t: number, b: Body) => void; tilt?: number; flex?: number }
/** Gemeinsamer Anlauf: hoch über den Tisch zur Kamera, kurzer Atem, Sturz. 0,34 + 0,1 + 0,12 s. */
async function dive(fx: Fx, card: CardView, to: Pose, o: Dive) {
  const a = card.pose, top = V(lerp(to.pos.x, 0, 0.12), o.height, to.pos.z + o.height * 0.36), face = facing(fx, top), lean = to.quat.clone(), big = to.scale * 1.16
  if (o.tilt) turn(lean, X, o.tilt)
  const lift = Math.sin(o.tilt ?? 0) * 0.81 * to.scale, rim = card.u.uRim.value
  await drive(fx, card, 0.34, (t, b) => {
    const u = ease(t, 0, 1), y = 1 - (1 - t) ** 2.4
    b.pos.lerpVectors(a.pos, top, u); b.pos.y = lerp(a.pos.y, top.y, y); b.quat.slerpQuaternions(a.quat, face, ease(t, 0, 0.7)); b.scale = lerp(a.scale, big, u); b.bend = -0.5 * Math.sin(Math.PI * t)
    o.rise?.(t, b); rim.copy(o.rim).multiplyScalar(0.6 * u); if (o.gold) card.u.uGold.value = o.gold * 0.6 * u
  })
  await drive(fx, card, 0.1, (t, b) => { b.pos.copy(top); b.pos.y += 0.16 * Math.sin((Math.PI / 2) * t); b.quat.copy(face); turn(b.quat, X, 0.22 * t); b.scale = big; b.bend = -0.25 * t; rim.copy(o.rim).multiplyScalar(0.6 + 0.5 * t) })
  await drive(fx, card, 0.12, (t, b) => {
    const u = t ** 2.4; b.pos.lerpVectors(top, to.pos, u); b.pos.y = lerp(top.y + 0.16, to.pos.y + lift, u); b.quat.copy(face); turn(b.quat, X, 0.22 * (1 - t)); b.quat.slerp(lean, ease(t, 0.15, 1)); b.scale = lerp(big, to.scale, t); b.bend = lerp(-0.25, o.flex ?? 0.7, t)
  })
}
const VEIN: Record<Suit, number> = { ori: 0xffb53a, coppe: 0xff6a45, spade: 0xc4d2ff, bastoni: 0xf0c050 }
/** Wucht, die alle Asse teilen */
function strike(fx: Fx, card: CardView, to: Pose, suit: Suit, power: number) {
  const pan = panOf(to.pos), c = TINT[suit]
  fx.audio.play('aceHit', { pan: pan * 0.6 }); fx.audio.play('cardLand', { pan, rate: 0.84 })
  fx.stage.rig.shake(0.2 * power); fx.world.jolt(to.pos, 0.29 * power); fx.world.veins(to.pos, 0.2, 1.2, VEIN[suit])
  rattle(fx, to.pos, 0.7 * power, card, 0.3)
  void pulse(fx, to, c.clone().multiplyScalar(0.85), { reach: 1.3, dur: 0.65, dust: suit === 'coppe' ? 0 : suit === 'bastoni' ? 0.8 : 0.3 }); void fx.light(at(to, 1.3), c, 0.9 * power, 0.7, 7)
  void glow(fx, card, RIM[suit].clone().multiplyScalar(1.2), 0.3, suit === 'ori' ? 1 : 0)
}

export const ACES: Record<Suit, (fx: Fx, card: CardView, to: Pose) => Promise<void>> = {
  /** Der Adler des Asso di denari breitet einmal die Schwingen aus */
  async ori(fx, card, to) {
    await dive(fx, card, to, { height: 3, rim: RIM.ori, gold: 1.2, rise: (t, b) => { turn(b.quat, Z, TAU * ease(t, 0.05, 0.95)) } })
    strike(fx, card, to, 'ori', 1); fx.audio.play('whoosh', { gain: 0.6, rate: 0.85 })
    void eagle(fx, to, 0.8, 1.4); coins(fx, to, 3)
    burst(fx, { at: at(to), area: V(0.5, 0, 0.8), kind: 'spark', color: [hot('#ffb53a', 2.2), hot('#ffe0a0', 2)], count: 34, spread: 1, stagger: 0.04, speed: [2, 5], gravity: 8, drag: 1, size: [0.07, 0.15], life: [0.35, 0.8], floor: 0.01 })
    burst(fx, { at: at(to, 0.3), area: V(1.8, 0.1, 0.8), kind: 'glow', color: hot('#ffc860', 1.5), count: 34, spread: 0.9, speed: [0.2, 0.9], gravity: -0.35, drag: 1, size: [0.035, 0.085], life: [0.7, 1.4], stagger: 0.7 })
    await hitStop(fx, 0.06)
    await settle(fx, card, to, { dur: 0.24, flex: 0.7, hop: 0.12 })
  },
  /** Einschlag wie ein Tropfen im Glas: Weinkrone steigt um die Karte, Pfützen bleiben */
  async coppe(fx, card, to) {
    await dive(fx, card, to, { height: 2.8, rim: RIM.coppe, rise: (t, b) => { const w = Math.sin(Math.PI * t); turn(b.quat, Y, -0.6 * w); turn(b.quat, Z, 0.9 * w * Math.cos(t * 3)); b.twist = 0.8 * w } })
    strike(fx, card, to, 'coppe', 0.9); fx.audio.play('wine', { pan: panOf(to.pos) }); fx.audio.play('wine', { pan: -panOf(to.pos), delay: 0.12, rate: 0.82, gain: 0.7 })
    void crown(fx, to, 1.15, 0.72); wineSplash(fx, to, 58, [2.4, 5.4], [0.5, 2.3], [0.05, 0.115])
    await hitStop(fx, 0.05)
    await settle(fx, card, to, { dur: 0.24, flex: 0.9, hop: 0.12 })
  },
  /** Eine Klinge aus Licht fährt neben der Karte in den Marmor und singt nach */
  async spade(fx, card, to) {
    const side = to.pos.x > 0.3 ? -1 : 1, foot = V(to.pos.x + side * 0.42 * to.scale, 0, to.pos.z - 0.93 * to.scale), tilt = new THREE.Euler(-0.62, 0, -side * 0.42, 'YXZ'), angle = side * rnd(0.3, 0.5)
    await dive(fx, card, to, { height: 2.6, rim: RIM.spade, flex: 0.5, rise: (t, b) => { turn(b.quat, Y, side * TAU * ease(t, 0, 1)) } })
    strike(fx, card, to, 'spade', 0.75)
    void sword(fx, foot, tilt, 0.1, 1.25)
    await Promise.all([settle(fx, card, to, { dur: 0.24, flex: 0.5, hop: 0.05 }), (async () => {
      await fx.clock.wait(0.1)
      fx.audio.play('blade', { pan: panOf(foot) }); fx.stage.rig.shake(0.17); fx.world.jolt(foot, 0.25)
      void cut(fx, foot, angle, 3.2, hot('#6f9cff', 1.7), 0.3, true); void cut(fx, foot, angle, 3, hot('#7fa8ff', 1.8), 1.2, false); cutSparks(fx, foot, angle, 38, 7.5)
      burst(fx, { at: V(foot.x, 0.06, foot.z), kind: 'spark', color: [hot('#d6e4ff', 1.6), hot('#ffd090', 1.6)], count: 26, dir: V(0, 1, 0.2), spread: 0.75, speed: [2, 6], gravity: 9, drag: 1, size: [0.07, 0.16], life: [0.25, 0.65], floor: 0.01 })
      void fx.light(V(foot.x, 1, foot.z), 0x9fbcff, 0.8, 0.5, 6)
      await hitStop(fx, 0.06)
    })()])
  },
  /** Keulenschlag, aus dem Ranken schießen */
  async bastoni(fx, card, to) {
    await dive(fx, card, to, { height: 3.1, rim: RIM.bastoni, tilt: 0.42, rise: (t, b) => { turn(b.quat, X, 0.9 * Math.sin(Math.PI * t)) } })
    strike(fx, card, to, 'bastoni', 1.15); fx.audio.play('wood', { pan: panOf(to.pos) })
    void tendrils(fx, to, 1, 1.25); splinters(fx, to, 18, 1); leaves(fx, to, 9, 3)
    await hitStop(fx, 0.06)
    await settle(fx, card, to, { dur: 0.24, flex: 0.75, hop: 0.12, tilt: 0.42 })
  },
}
