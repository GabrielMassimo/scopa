import * as THREE from 'three'
import type { CardView, Pose } from '../cards/card.ts'
import { CARD_H, CARD_T } from '../cards/geometry.ts'
import { rest } from '../cards/layout.ts'
import { clamp, lerp, reducedMotion, rnd } from '../core/util.ts'
import { rankOf, type Player } from '../game/types.ts'
import type { Fx, Take } from './context.ts'
import { carry, gather } from './lay/carry.ts'
import { FLIGHT, glide, toss, V, Y } from './lay/motion.ts'

const flat = (x: number, y: number, z: number, scale: number, yaw = 0): Pose => ({ pos: V(x, y, z), quat: new THREE.Quaternion().setFromAxisAngle(Y, yaw), scale })
const normal = V()

/** Wer nicht zum Stich gehört, tritt zurück. Rückgabe holt die Karten wieder nach vorn. */
function quiet(fx: Fx, except: CardView[]) {
  const others = fx.cards.filter((c) => { const p = c.root.position; return !except.includes(c) && p.y > 0 && p.y < 0.3 && normal.set(0, 1, 0).applyQuaternion(c.root.quaternion).y > 0.95 }).map((c) => c.u.uTone)
  const to = (goal: number, dur: number) => { const was = others.map((u) => u.value); return fx.clock.tween(dur, (t) => others.forEach((u, i) => { u.value = lerp(was[i]!, goal, t) })) }
  void to(0.6, 0.22)
  return () => void to(1, 0.3)
}

/**
 * Stich (Stufe 2): Mehrere genommene Karten rücken erst zusammen, die gespielte legt sich an, die Rechnung erscheint,
 * dann gleitet alles in einer Bewegung auf den Stapel. Höchstens 1,1 s, ab drei genommenen Karten 1,4 s.
 */
export async function capture(fx: Fx, take: Take): Promise<void> {
  const { card, taken, player, toPile } = take, { clock, layout } = fx, n = taken.length, all = [...taken, card], wide = layout.wide
  card.halt(); card.calm()
  if (!n) return carry(fx, all, toPile, 0.4)
  // Breit ist zwischen den Händen nur ein schmaler Streifen frei: Die Reihe wird dort etwas kleiner, sonst steckte sie unter den Karten des Gegners
  const spots = taken.map((c) => c.pose), s = Math.min(spots[0]!.scale, n > 1 ? lerp(9, 0.98, wide) : 9), mid = spots.reduce((v, p) => v.addScaledVector(p.pos, 1 / n), V()), calm = reducedMotion()
  const back = quiet(fx, all), base = rest + 0.02, edge = lerp(2.12, 5, wide) - s / 2
  // Genommene Karten nebeneinander in Leserichtung, die gespielte liegt am rechten Ende wie das Ergebnis einer Rechnung.
  // Eine einzelne bleibt liegen, die gespielte legt sich zur Tischmitte hin versetzt darauf. Breit kaum nach unten, dort verschwände sie unter den Handkarten, hochkant aus der vorderen Reihe ebenso.
  const last = 0.88 * s, step = Math.min(1.03 * s, (2 * edge - last) / Math.max(1, n - 1)), long = (n - 1) * step + last, side = n > 1 || mid.x < 0.3 ? 1 : -1
  const x0 = n === 1 ? mid.x : clamp(mid.x * 0.45 - long / 2, -edge, edge - long), z0 = n === 1 ? mid.z : Math.min(mid.z, lerp(-0.12, -0.14, wide))
  // Ab drei Karten leicht aufgefächert, und mit etwas Luft übereinander, damit jede ihren eigenen Schatten und Rand zeigt
  const fan = n > 2 ? 0.03 : 0.012, gap = step < s ? 0.035 : CARD_T * 1.2, at = (i: number) => i - n / 2
  const row = taken.map((_, i) => flat(x0 + i * step, base + i * gap, z0 + (n > 2 ? 0.014 * at(i) ** 2 * s : 0), s, n > 1 ? -fan * at(i) : 0))
  const spot = flat(n === 1 ? x0 + side * 0.52 * s : x0 + long, base + n * gap + 0.01, n === 1 ? Math.min(z0 + lerp(0.4, 0.08, wide) * s, lerp(1.26, 9, wide)) : z0 + lerp(0.2, 0.1, wide) * s, s * 1.04, n === 1 ? -0.05 * side : -fan * n * 0.6)
  const sum = taken.reduce((v, c) => v + rankOf(c.id), 0), rank = rankOf(card.id), hold = n >= 3 ? 0.98 : 0.69, wait = n === 1 ? 0 : 0.06
  void gather(fx, taken, row, n === 1 ? 0.2 : 0.3)
  const laid = clock.wait(wait).then(() => calm ? glide(fx, card, spot) : toss(fx, card, spot, player))
  // Ein Ass nimmt nach Hausregel den ganzen Tisch, da gibt es nichts zu rechnen
  const text = n === 1 ? '' : sum === rank ? `${taken.map((c) => rankOf(c.id)).join(' + ')} = ${sum}` : rank === 1 ? 'Asso piglia tutto!' : ''
  if (text) {
    const below = V(x0 + long / 2, 0.1, spot.pos.z + (CARD_H / 2) * s + 0.3), start = wait + FLIGHT[player] - 0.12
    void clock.wait(start).then(() => { fx.audio.play('sum', { gain: 0.4 }); return fx.labels.pop(text, below, { kind: 'summe', dur: hold - start - 0.16, rise: 0 }) })
  }
  await Promise.all([laid, clock.wait(calm ? hold + 0.1 : hold)])
  back()
  await carry(fx, all, toPile, n >= 3 ? 0.41 : 0.4)
}

/** Am Ende der Handrunde gehen die Restkarten an den letzten Nehmer: zusammenschieben, ab auf den Stapel. */
export async function sweepRest(fx: Fx, cards: CardView[], player: Player, poses: Pose[]): Promise<void> {
  const n = cards.length
  if (!n) return
  const at = cards.map((c) => c.pose), mid = at.reduce((v, p) => v.addScaledVector(p.pos, 1 / n), V()).lerp(poses[0]!.pos, 0.12), lean = player === 0 ? -0.03 : 0.03
  if (n > 1) {
    fx.audio.play('cardSlide', { gain: 0.7 })
    await gather(fx, cards, at.map((p, i) => flat(mid.x + (i - (n - 1) / 2) * 0.16, rest + i * CARD_T * 1.1, mid.z + rnd(-0.05, 0.05), p.scale, rnd(-0.09, 0.09) + lean)), 0.42)
  }
  await carry(fx, cards, poses, 0.44)
}
