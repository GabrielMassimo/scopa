// Zahlenkarten: jede Farbe wirft, schlägt und klingt anders. `p` 0..1 wächst mit dem Wert.
import * as THREE from 'three'
import type { CardView, Pose } from '../../cards/card.ts'
import { pick, rnd } from '../../core/util.ts'
import type { Suit } from '../../game/types.ts'
import type { Fx } from '../context.ts'
import { burst, hot } from '../particles.ts'
import { spinCoins, type CoinPath } from './coins.ts'
import { around, debris } from './debris.ts'
import { TAU, V } from './kit.ts'
import { cut, pulse, spots } from './marks.ts'
import { glow, hitStop, panOf, rattle, settle, throwCard, turn, X, Z, Y } from './motion.ts'

export const TINT: Record<Suit, THREE.Color> = { ori: hot('#ffae35', 1.0), coppe: hot('#a3101f', 0.7), spade: hot('#7fa8ff', 0.7), bastoni: hot('#c9a06a', 0.35) }
export const RIM: Record<Suit, THREE.Color> = { ori: hot('#ffae35', 0.8), coppe: hot('#c01830', 0.7), spade: hot('#8fb4ff', 0.6), bastoni: hot('#8fc060', 0.4) }
export const WINE = new THREE.Color(0.24, 0.006, 0.02)
export const WOOD = [new THREE.Color(0.62, 0.38, 0.18), new THREE.Color(0.48, 0.27, 0.12), new THREE.Color(0.78, 0.54, 0.29)]
export const GREEN = [new THREE.Color(0.2, 0.42, 0.13), new THREE.Color(0.32, 0.5, 0.15), new THREE.Color(0.13, 0.31, 0.12)]

/** Punkt auf dem Rand der liegenden Karte */
export function edge(to: Pose, a: number, y = 0.03) {
  const c = Math.cos(a), s = Math.sin(a), k = Math.min(0.5 / Math.max(1e-3, Math.abs(c)), 0.81 / Math.max(1e-3, Math.abs(s))) * to.scale
  return V(c * k, 0, s * k).applyQuaternion(to.quat).add(to.pos).setY(y)
}
/** Zwei, drei Münzen springen unter der Karte hervor, bevorzugt nach vorn und hinten, wo Platz ist */
export function coins(fx: Fx, to: Pose, n: number, r = 0.145) {
  const list: CoinPath[] = Array.from({ length: n }, (_, i) => {
    const a = (i % 2 ? -1 : 1) * rnd(0.9, 2.2), from = edge(to, a, 0.06), far = rnd(0.45, 0.95)
    return { from, to: V(from.x + Math.cos(a) * far + rnd(-0.2, 0.2), 0, from.z + Math.sin(a) * far), r: r * rnd(0.88, 1.1), hop: rnd(0.4, 0.85), delay: i * 0.035, dur: rnd(1.05, 1.4) }
  })
  void spinCoins(fx, list, (at, i) => { if (i < 3) fx.audio.play('coin', { gain: 0.8 - i * 0.18, pan: panOf(at), rate: 1 + i * 0.05 }) })
}
/** Weinspritzer mit Pfützen, wo die Tropfen landen */
export function wineSplash(fx: Fx, to: Pose, n: number, up: [number, number], out: [number, number], size: [number, number]) {
  const { landings } = debris(fx, {
    kind: 'drop', count: n, tint: [WINE, WINE.clone().multiplyScalar(1.5)], gravity: 11, drag: 0.4, gloss: 1, start: () => rnd(0, 0.05),
    at: (i) => edge(to, ((i + 0.5) / n) * TAU), vel: (i) => around(i, n, out, up), size: () => { const s = rnd(...size) * (rnd() < 0.2 ? 1.5 : 1); return [s, s, s] },
  })
  void spots(fx, landings.map((l) => ({ x: l.x, z: l.z, r: l.size * rnd(1.7, 3), at: l.at, dry: rnd(0.35, 0.8) })), WINE)
}
export function splinters(fx: Fx, to: Pose, n: number, power: number) {
  debris(fx, { kind: 'splinter', count: n, tint: WOOD, gravity: 12, drag: 0.5, bounce: 0.09, spin: [10, 26], life: [0.25, 0.6], at: (i) => edge(to, ((i + 0.5) / n) * TAU), vel: (i) => around(i, n, [1.0, 2.3 + power], [1.6, 3.4 + power]), size: () => { const l = rnd(0.16, 0.42); return [l * rnd(0.14, 0.22), l * rnd(0.12, 0.2), l] } })
}
export function leaves(fx: Fx, to: Pose, n: number, up = 2.6) {
  debris(fx, { kind: 'leaf', count: n, tint: GREEN, gravity: 7, drag: 2.6, flutter: 0.14, thin: 0.5, gloss: 0.35, spin: [4, 8], life: [0.35, 0.8], at: (i) => edge(to, ((i + 0.5) / n) * TAU + rnd(-0.3, 0.3)), vel: (i) => around(i, n, [1.4, 2.6], [up, up * 1.6]), size: () => { const l = rnd(0.26, 0.4); return [l, l, l] } })
}
/** Funkenstrahl entlang des Schnitts */
export function cutSparks(fx: Fx, at: THREE.Vector3, angle: number, n: number, speed = 6) {
  const d = V(Math.cos(angle), 0.28, -Math.sin(angle))
  for (const s of [1, -1]) burst(fx, { at: V(at.x + d.x * s * 0.6, 0.05, at.z + d.z * s * 0.6), kind: 'spark', color: [hot('#cfe0ff', 1.5), hot('#8fb0ff', 1.4), hot('#ffd9a0', 1.4)], count: s > 0 ? n : n * 0.5, dir: V(d.x * s, d.y, d.z * s), spread: 0.28, speed: [1.5, speed], gravity: 7, drag: 1.4, size: [0.07, 0.17], life: [0.22, 0.6], stagger: 0.05, floor: 0.01 })
}

type Play = (fx: Fx, card: CardView, to: Pose, p: number) => Promise<void>
const at = (to: Pose, y = 0.05) => V(to.pos.x, y, to.pos.z)

export const NUMBERS: Record<Suit, Play> = {
  /** Wie eine geworfene Münze: eine Drehung um die lange Achse */
  async ori(fx, card, to, p) {
    await throwCard(fx, card, to, { dur: 0.4, arc: 1.5 + 0.4 * p, peak: 0.45, flex: 0.8, style: (t, b) => { turn(b.quat, Z, TAU * ease(t, 0.14, 0.82)) } })
    const pan = panOf(to.pos)
    fx.audio.play('cardLand', { pan }); coins(fx, to, p > 0.55 ? 3 : 2)
    void pulse(fx, to, TINT.ori, { reach: 0.6 + 0.3 * p, dur: 0.5, dust: 0.25 })
    burst(fx, { at: at(to), area: V(0.45, 0, 0.75), kind: 'spark', color: [hot('#ffb53a', 2), hot('#ffd880', 1.8)], count: 14 + 16 * p, spread: 1, speed: [1.6, 3.6], gravity: 9, drag: 0.6, size: [0.06, 0.13], life: [0.3, 0.7], floor: 0.01 })
    fx.world.jolt(to.pos, 0.12 + 0.1 * p)
    void glow(fx, card, RIM.ori, 0.22, 0.6)
    await hitStop(fx, 0.03)
    await settle(fx, card, to, { dur: 0.23, flex: 0.8 })
  },
  /** Kippt wie ein Becher beim Ausschenken */
  async coppe(fx, card, to, p) {
    await throwCard(fx, card, to, { dur: 0.42, arc: 1.35 + 0.4 * p, peak: 0.48, flex: 0.9, style: (t, b) => { const w = Math.sin(Math.PI * Math.min(1, t * 1.04)); turn(b.quat, Y, -0.55 * w); turn(b.quat, Z, 0.75 * w * Math.sin(t * 4.2)); b.twist = 0.7 * w * (1 - t) } })
    const pan = panOf(to.pos)
    fx.audio.play('cardLand', { pan, gain: 0.85 }); fx.audio.play('wine', { pan, gain: 0.7 + 0.3 * p })
    wineSplash(fx, to, 18 + 14 * p, [1.4, 2.9 + 0.8 * p], [0.5, 1.7 + 0.4 * p], [0.045, 0.085])
    void pulse(fx, to, TINT.coppe, { reach: 0.55 + 0.25 * p, dur: 0.55, dust: 0 })
    fx.world.jolt(to.pos, 0.1 + 0.1 * p)
    void glow(fx, card, RIM.coppe, 0.22)
    await hitStop(fx, 0.025)
    await settle(fx, card, to, { dur: 0.25, flex: 0.95, hop: 0.07 })
  },
  /** Flach geworfen wie ein Messer, einmal um sich selbst */
  async spade(fx, card, to, p) {
    const dir = pick([1, -1]), angle = dir * rnd(0.35, 0.62)
    await throwCard(fx, card, to, { dur: 0.35, arc: 0.75, peak: 0.36, pull: 0.09, rush: 1.25, flex: 0.45, style: (t, b) => { turn(b.quat, Y, dir * TAU * ease(t, 0.16, 0.98)) } })
    const pan = panOf(to.pos)
    fx.audio.play('cardLand', { pan, gain: 0.8, rate: 1.12 }); fx.audio.play('blade', { pan, gain: 0.65 + 0.35 * p })
    void cut(fx, to.pos, angle, 2.5 + 0.7 * p, hot('#6f9cff', 1.5), 0.3, true); void cut(fx, to.pos, angle, 2.3 + 0.6 * p, hot('#7fa8ff', 1.6), 0.95, false)
    cutSparks(fx, to.pos, angle, 16 + 18 * p)
    void pulse(fx, to, TINT.spade, { reach: 0.4, dur: 0.35, dust: 0.12 })
    fx.world.jolt(to.pos, 0.12 + 0.12 * p)
    void glow(fx, card, RIM.spade, 0.2)
    await hitStop(fx, 0.04)
    await settle(fx, card, to, { dur: 0.2, flex: 0.55, hop: 0.03 })
  },
  /** Ausgeholt und zugeschlagen wie mit der Keule: erst die Unterkante, dann knallt die Karte hin */
  async bastoni(fx, card, to, p) {
    await throwCard(fx, card, to, { dur: 0.42, arc: 2.0 + 0.7 * p, peak: 0.56, pull: 0.06, rush: 1.7, flex: 0.5, tilt: 0.42, style: (t, b) => { turn(b.quat, X, 0.75 * Math.sin(Math.PI * ease(t, 0.2, 0.95))) } })
    const pan = panOf(to.pos)
    fx.audio.play('wood', { pan, gain: 0.75 + 0.25 * p }); fx.audio.play('cardLand', { pan, gain: 0.7, rate: 0.88 })
    splinters(fx, to, 11 + 9 * p, p); leaves(fx, to, 2 + 2.4 * p)
    void pulse(fx, to, TINT.bastoni, { reach: 0.95 + 0.35 * p, dur: 0.6, dust: 0.85 })
    fx.stage.rig.shake(0.2 + 0.14 * p); fx.world.jolt(to.pos, 0.32 + 0.24 * p); rattle(fx, to.pos, 0.45 + 0.4 * p, card, 0.24)
    void glow(fx, card, RIM.bastoni, 0.2)
    await hitStop(fx, 0.045)
    await settle(fx, card, to, { dur: 0.25, flex: 0.7, hop: 0.08, tilt: 0.42 })
  },
}
/** Weicher Übergang zwischen zwei Zeitpunkten */
export function ease(t: number, a: number, b: number) { const u = Math.min(1, Math.max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u) }
