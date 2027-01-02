// Mehrere Karten gemeinsam bewegen: zusammenrücken und als Päckchen auf den Stapel schieben.
import * as THREE from 'three'
import type { CardView, Pose } from '../../cards/card.ts'
import { CARD_H, CARD_T, CARD_W } from '../../cards/geometry.ts'
import { inOutSine } from '../../core/ease.ts'
import { clamp, lerp } from '../../core/util.ts'
import type { Fx } from '../context.ts'
import { drive, ease, panOf, turn, V, Z } from './motion.ts'

const ax = V(), az = V(), nor = V(), tip = V(), EDGE = [-0.5, -0.25, 0, 0.25, 0.5]
/** So weit ragt die ruhende Karte `c` in ein Päckchen hinein (Lage seiner Unterseite p, q, s, Dicke `thick`). 0, wenn sie daneben oder darunter liegt oder wie die Handkarten so schräg steht, dass es unter ihr durchpasst */
function bump(c: CardView, p: THREE.Vector3, q: THREE.Quaternion, s: number, thick: number) {
  const o = c.root.position, k = c.root.scale.x; if (Math.hypot(o.x - p.x, o.z - p.z) > 0.96 * (k + s)) return 0
  ax.set(1, 0, 0).applyQuaternion(c.root.quaternion); az.set(0, 0, 1).applyQuaternion(c.root.quaternion); nor.set(0, 1, 0).applyQuaternion(c.root.quaternion); let hi = 0, lo = 9
  for (const u of EDGE) for (const v of EDGE) {
    tip.set(u * CARD_W * s, 0, v * CARD_H * s).applyQuaternion(q).add(p).sub(o); const over = -(tip.x * nor.x + tip.z * nor.z) / nor.y, d = over - tip.y; tip.y = over
    if (Math.abs(tip.dot(ax)) < 0.51 * CARD_W * k && Math.abs(tip.dot(az)) < 0.51 * CARD_H * k) { hi = Math.max(hi, d); lo = Math.min(lo, d) }
  }
  return lo > thick + 0.04 ? 0 : hi
}

/** Karten rutschen auf dem Tisch an ihre Plätze, eine Spur nacheinander. Wer am Ende weiter oben liegt, zieht auch unterwegs über die anderen hinweg. */
export function gather(fx: Fx, cards: CardView[], to: Pose[], dur: number): Promise<unknown> {
  const n = cards.length, late = Math.min(0.12, 0.3 / n), layer = Math.min(0.04, 0.3 / n)
  return Promise.all(cards.map((c, i) => {
    const a = c.pose, b = to[i]!
    return drive(fx, c, dur, (t, m) => {
      const k = ease(t, late * i, 1 - late * (n - 1 - i)), up = Math.sin(Math.PI * t)
      m.pos.lerpVectors(a.pos, b.pos, k); m.pos.y += (0.1 + layer * i) * up; m.quat.slerpQuaternions(a.quat, b.quat, k); m.scale = lerp(a.scale, b.scale, k); m.bend = 0.07 * up
    })
  }))
}

/**
 * Eine ruhige gemeinsame Bewegung: Die Karten schließen sich zum Päckchen, gleiten zum Stapel und drehen sich
 * unterwegs um. `cards` von unten nach oben, `to` sind ihre Plätze im Stapel. Liegt etwas im Weg, etwa der
 * Reststapel auf dem Weg zum Gegner, geht es in einem höheren Bogen darüber hinweg.
 */
export async function carry(fx: Fx, cards: CardView[], to: Pose[], dur: number): Promise<void> {
  const n = cards.length
  if (!n) return
  const a = cards.map((c) => { c.halt(); return c.pose }), top = a[n - 1]!, flip = V(0, 1, 0).applyQuaternion(to[n - 1]!.quat).y < 0
  // Umgedreht liegt das Päckchen andersherum, die oberste Karte kommt zuunterst. Am Ende nimmt jede ihren Platz ein, das sieht niemand: Alle Rücken sind gleich
  const seats = flip ? [...to].reverse() : to, goal = seats[n - 1]!, GAP = CARD_T * 1.05
  // Die oberste Karte führt, die anderen schieben sich unter sie. Gedreht wird erst, wenn alle genau übereinander liegen, sonst schneiden sie sich auf der Kante
  const from = top.pos, side = goal.pos.x >= from.x ? -1 : 1, flat = flip ? turn(goal.quat.clone(), Z, -Math.PI) : goal.quat, mid = V(), off = V(), up = V(), q = new THREE.Quaternion()
  /** Lage der führenden Karte zum Zeitpunkt t, `up` zeigt aus dem Päckchen. Rückgabe: ihre Größe */
  const pack = (t: number, hill: number) => {
    const go = inOutSine(ease(t, 0.08, 1)), roll = flip ? Math.PI * ease(t, 0.32, 0.9) : 0, size = lerp(top.scale, goal.scale, go)
    // Erst zur Seite, dann in die Tiefe: So zieht es vor dem Reststapel und neben der Hand vorbei. Beim Umdrehen steht es kurz auf der Kante und braucht Platz nach unten
    mid.set(lerp(from.x, goal.pos.x, go), 0, lerp(from.z, goal.pos.z, go * go)); mid.y = lerp(from.y, goal.pos.y, 1 - (1 - go) ** 3) + 0.12 * Math.sin(Math.PI * go) + ((CARD_W / 2) * size + 0.02) * Math.sin(roll) + hill * Math.sin(Math.PI * go ** 1.6)
    turn(q.copy(flat), Z, side * roll); up.set(0, 1, 0).applyQuaternion(q)
    return size
  }
  // Der Weg wird vorab abgeschritten und der Bogen so hoch gewählt wie nötig, von der untersten Karte im Weg zur obersten. Mehr als eine Kartenbreite steigt er nie, es soll ein Gleiten bleiben
  const others = fx.cards.filter((c) => c.root.position.y > -9 && !cards.includes(c)).sort((a, b) => a.root.position.y - b.root.position.y), low = V(); let hill = 0
  for (const c of others) for (let k = 8; k < 38; k++) {
    const size = pack(k / 40, hill), thick = (n - 1) * GAP * size, d = bump(c, low.copy(mid).addScaledVector(up, up.y > 0 ? -thick : 0), q, size, thick)
    if (d > 0.01) hill = Math.min(1, hill + (d + 0.03) / Math.max(0.2, Math.sin(Math.PI * inOutSine(ease(k / 40, 0.08, 1)) ** 1.6)))
  }
  fx.audio.play('cardSlide', { pan: panOf(from), gain: 0.8, rate: 0.95 })
  await fx.clock.tween(dur, (t) => {
    const size = pack(t, hill), shut = ease(t, 0, 0.36), down = ease(t, 0.9, 1)
    cards.forEach((c, i) => {
      const s = a[i]!, r = c.root, under = (i - (n - 1)) * GAP
      r.position.copy(mid).addScaledVector(up, under * size).addScaledVector(off.subVectors(s.pos, from).setY(s.pos.y - from.y - under * top.scale), 1 - shut)
      r.quaternion.slerpQuaternions(s.quat, q, shut)
      if (down) { r.position.lerp(seats[i]!.pos, down); r.quaternion.slerp(seats[i]!.quat, down) }
      r.scale.setScalar(lerp(s.scale, size, shut)); c.bend(0.16 * Math.sin(Math.PI * clamp((t - 0.3) / 0.65)), 'short')
    })
  })
  cards.forEach((c, i) => { c.set(to[i]!); c.calm() })
  fx.audio.play('cardLand', { pan: panOf(goal.pos), gain: 0.5, rate: 0.9 })
}
