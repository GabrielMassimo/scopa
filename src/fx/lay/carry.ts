// Mehrere Karten gemeinsam bewegen: zusammenrücken und als Päckchen auf den Stapel schieben.
import * as THREE from 'three'
import type { CardView, Pose } from '../../cards/card.ts'
import { CARD_T, CARD_W } from '../../cards/geometry.ts'
import { inOutSine } from '../../core/ease.ts'
import { clamp, lerp } from '../../core/util.ts'
import type { Fx } from '../context.ts'
import { drive, ease, panOf, turn, V, Z } from './motion.ts'

/** Karten rutschen auf dem Tisch an ihre Plätze, eine Spur nacheinander */
export function gather(fx: Fx, cards: CardView[], to: Pose[], dur: number): Promise<unknown> {
  const late = Math.min(0.12, 0.3 / cards.length)
  return Promise.all(cards.map((c, i) => {
    const a = c.pose, b = to[i]!
    return drive(fx, c, dur, (t, m) => {
      const k = ease(t, late * i, 1 - late * (cards.length - 1 - i))
      m.pos.lerpVectors(a.pos, b.pos, k); m.pos.y += 0.1 * Math.sin(Math.PI * k); m.quat.slerpQuaternions(a.quat, b.quat, k); m.scale = lerp(a.scale, b.scale, k); m.bend = 0.1 * Math.sin(Math.PI * k)
    })
  }))
}

/**
 * Eine ruhige gemeinsame Bewegung: Die Karten schließen sich zum Päckchen, gleiten zum Stapel und drehen sich
 * unterwegs um. `cards` von unten nach oben, `to` sind ihre Plätze im Stapel.
 */
export async function carry(fx: Fx, cards: CardView[], to: Pose[], dur: number): Promise<void> {
  const n = cards.length
  if (!n) return
  const a = cards.map((c) => { c.halt(); return c.pose }), top = a[n - 1]!, goal = to[n - 1]!
  // Die oberste Karte führt, die anderen schieben sich unter sie
  const from = top.pos, side = goal.pos.x >= from.x ? -1 : 1, flip = V(0, 1, 0).applyQuaternion(goal.quat).y < 0
  const flat = to.map((p) => (flip ? turn(p.quat.clone(), Z, -Math.PI) : p.quat)), mid = V(), off = V(), q = new THREE.Quaternion()
  fx.audio.play('cardSlide', { pan: panOf(from), gain: 0.8, rate: 0.95 })
  await fx.clock.tween(dur, (t) => {
    const shut = ease(t, 0, 0.42), go = inOutSine(ease(t, 0.08, 1)), roll = flip ? Math.PI * ease(t, 0.3, 0.9) : 0, size = lerp(top.scale, goal.scale, go)
    // Beim Umdrehen steht das Päckchen kurz auf der Kante und braucht Platz nach unten
    mid.lerpVectors(from, goal.pos, go); mid.y = lerp(from.y, goal.pos.y, go) + 0.12 * Math.sin(Math.PI * go) + (CARD_W / 2) * size * Math.sin(roll)
    cards.forEach((c, i) => {
      const s = a[i]!, r = c.root
      r.position.copy(mid).addScaledVector(off.subVectors(s.pos, from).setY(0), 1 - shut); r.position.y += (i - (n - 1)) * CARD_T * 1.05 * size
      r.quaternion.copy(q.slerpQuaternions(s.quat, flat[i]!, ease(t, 0, 0.7))); turn(r.quaternion, Z, side * roll)
      r.scale.setScalar(lerp(s.scale, size, shut)); c.bend(0.16 * Math.sin(Math.PI * clamp(t * 1.05)), 'short')
    })
  })
  cards.forEach((c, i) => { c.set(to[i]!); c.calm() })
  fx.audio.play('cardLand', { pan: panOf(goal.pos), gain: 0.5, rate: 0.9 })
}
