import * as THREE from 'three'
import type { CardView, Pose } from '../cards/card.ts'
import { CARD_H } from '../cards/geometry.ts'
import { outCubic } from '../core/ease.ts'
import { clamp, lerp, reducedMotion, rnd } from '../core/util.ts'
import type { Player } from '../game/types.ts'
import type { Fx } from './context.ts'
import { TAU, V, warm } from './lay/kit.ts'
import { pulse } from './lay/marks.ts'
import { bell, drive, expose, panOf, settle, turn, X, Y, Z } from './lay/motion.ts'
import { ease } from './lay/suits.ts'

export interface DealStep { card: CardView; to: Pose; target: Player | 'tisch' }

// ---------- Mischen ----------
/** Abstand der Karten im Stapel, Versatz der Hälften, halbe Kartenlänge */
const GAP = 0.0165, OFF = 0.6, L = CARD_H / 2
/** Zeitplan in Sekunden, passend zum Klang `shuffle` (startet bei SOUND): Blättern, Brücke, zweimal Klopfen */
const SOUND = 0.24, RIFFLE = SOUND + 0.02, ARCH = SOUND + 0.62, FALL = SOUND + 0.78, KNOCK = SOUND + 1.22, HOME = SOUND + 1.4, END = HOME + 0.07
const axisZ = Z, q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion()
/** Karte verdeckt, lange Seite quer */
const ACROSS = new THREE.Quaternion().setFromAxisAngle(Y, Math.PI / 2).multiply(new THREE.Quaternion().setFromAxisAngle(Z, Math.PI))

/**
 * Neuer Stapel erscheint und wird gemischt (Beginn einer Handrunde). `poses` gehört zu `deck`.
 * Zwei Hälften strömen herbei (0,3 s), blättern ineinander (0,6 s), Brücke und Kaskade (0,45 s), bündig klopfen, ab an den Platz. Gesamt 1,7 s.
 */
export async function shuffle(fx: Fx, deck: CardView[], poses: Pose[]): Promise<void> {
  warm(fx)
  for (const c of deck) c.halt()
  if (reducedMotion()) {
    fx.audio.play('shuffle', { gain: 0.7 })
    deck.forEach((c, i) => { if (c.root.position.y < -5) c.set({ ...poses[i]!, pos: poses[i]!.pos.clone().add(V(1.5, 0, -1)) }) })
    await Promise.all(deck.map((c, i) => c.fly(poses[i]!, { dur: 0.5, ease: outCubic })))
    return
  }
  const n = deck.length, G = { pos: V(), quat: new THREE.Quaternion() }, middle = V(0, 1.75, 0.6), S = lerp(1.12, 1.32, fx.layout.wide)
  let left = 0, right = 0
  const list = deck.map((card, j) => {
    // Meist abwechselnd, manchmal rutschen zwei von einer Seite – wie bei echten Händen
    const side = (j % 2 === 0) !== rnd() < 0.12 ? -1 : 1, u = j / n
    const from = card.pose, off = from.pos.y < -5
    if (off) { from.pos.set(side * rnd(4.6, 6.4), rnd(1.6, 3.2), rnd(-0.5, 2.6)); from.quat.setFromEuler(new THREE.Euler(rnd(-0.5, 0.5), rnd(-1.5, 1.5), Math.PI + rnd(-0.7, 0.7), 'YXZ')); from.scale = 0.8 }
    return { card, j, side, from, held: side < 0 ? left++ : right++, late: 0.09 * u + rnd(0, 0.02), drop: RIFFLE + 0.6 * (u + 0.05 * Math.sin(u * TAU)), fall: FALL + 0.24 * u ** 0.8, dx: rnd(-0.05, 0.05), dz: rnd(-0.035, 0.035), pos: V(), quat: new THREE.Quaternion() }
  })
  const p = V(), up = V()
  /** Lage im Stapelraum: x quer, y Stapelhöhe. Rückgabe: Krümmung, + heißt Enden hoch */
  const riffle = (e: (typeof list)[number], t: number, q: THREE.Quaternion) => {
    if (t < ARCH) {
      const f = clamp((t - e.drop) / 0.08), down = f * f, a = 0.4 * (1 - down), hold = 1 - down
      p.set(-(OFF + L) + Math.cos(a) * L, lerp(e.held * GAP * 1.15 + 0.03, e.j * GAP, down) + Math.sin(a) * L + 0.12 * hold, 0); p.x *= -e.side
      q.setFromAxisAngle(axisZ, -e.side * a).multiply(q0.setFromAxisAngle(Y, e.side * 0.1)).multiply(ACROSS)
      return 0.6 * hold - 0.25 * Math.sin(Math.PI * f) * hold
    }
    // Brücke: alle Karten auf einem Bogen, dann fallen sie von unten nach oben flach ineinander
    const f = clamp((t - e.fall) / 0.085), k = 0.66 * ease(t, ARCH, FALL + 0.02) * (1 - f * f) + 1e-4, s = e.side * OFF * (1 - ease(t, ARCH + 0.06, e.fall + 0.09)), ends = (1 - Math.cos(k * (Math.abs(s) + L))) / k
    p.set(Math.sin(k * s) / k + e.dx * f, (Math.cos(k * s) - 1) / k + ends, e.dz * f); up.set(Math.sin(k * s), Math.cos(k * s), 0); p.addScaledVector(up, e.j * GAP)
    q.setFromAxisAngle(axisZ, -k * s).multiply(q0.setFromAxisAngle(Y, e.side * 0.1 * (1 - ease(t, ARCH, FALL)))).multiply(ACROSS)
    return -k
  }
  // Der Klang bringt Blättern und Klopfen in einem Stück mit
  void fx.clock.wait(SOUND).then(() => fx.audio.play('shuffle'))
  void fx.clock.wait(KNOCK).then(() => { fx.world.jolt(V(0, 0, 0.6), 0.16) })
  void fx.clock.wait(HOME).then(() => { fx.world.jolt(poses[0]!.pos, 0.2); void pulse(fx, poses[0]!, new THREE.Color(0.2, 0.12, 0.04), { reach: 0.35, dur: 0.35, dust: 0.3 }) })
  await fx.clock.tween(END, (all) => {
    const t = all * END
    // Der ganze Stapel: geneigt, damit man das Blättern von der Seite sieht, dann aufgerichtet auf den Marmor geklopft
    const stand = ease(t, KNOCK - 0.17, KNOCK), tip = t < KNOCK ? stand * stand : 1
    G.pos.copy(middle); G.pos.y = lerp(middle.y + 0.06 * Math.sin(t * 5), 0.5 * S + 0.01, tip); G.pos.y += 0.22 * bell(clamp((t - KNOCK + 0.17) / 0.17), 0.4) * (t < KNOCK ? 1 : 0)
    G.quat.setFromAxisAngle(X, lerp(-0.62, Math.PI / 2, stand)).multiply(q1.setFromAxisAngle(Y, 0.16 - 0.22 * ease(t, 0.2, KNOCK)))
    for (const e of list) {
      let bend: number, scale = S
      bend = riffle(e, Math.min(t, KNOCK), e.quat)
      if (t >= KNOCK - 0.17) { p.y -= n * GAP * 0.5 * stand; if (t >= KNOCK) { p.x = p.z = 0 } }
      e.pos.copy(p).multiplyScalar(S).applyQuaternion(G.quat).add(G.pos); e.quat.premultiply(G.quat)
      const into = clamp((t - e.late) / 0.27)
      if (into < 1) {
        const h = 1 - (1 - into) ** 2.4; e.pos.lerpVectors(e.from.pos, e.pos, h); e.pos.y += 0.9 * Math.sin(Math.PI * into) ; q1.copy(e.from.quat).slerp(e.quat, ease(into, 0.1, 1)); e.quat.copy(q1); scale = lerp(e.from.scale, S, h); bend = lerp(0.7 * Math.sin(Math.PI * into), bend, h)
      }
      if (t > KNOCK) {
        // Ab an den Platz: obere Karten eilen etwas voraus, darum zieht sich der Stapel wie ein Tuch
        const to = poses[e.j]!, u = clamp((t - KNOCK - 0.03 * (1 - e.j / n)) / (HOME - KNOCK - 0.03)), h = u * u * (2.2 - 1.2 * u)
        e.pos.lerp(to.pos, h); e.pos.y += 0.75 * Math.sin(Math.PI * u) * (1 - 0.15 * u); e.quat.slerp(to.quat, ease(u, 0, 0.92)); scale = lerp(S, to.scale, h); bend = -0.35 * Math.sin(Math.PI * u)
        if (t > HOME) { const w = (t - HOME) / (END - HOME); e.pos.copy(to.pos); e.pos.y += 0.035 * (e.j / n) * Math.sin(Math.PI * clamp(w)); e.quat.copy(to.quat); bend = 0; scale = to.scale }
      }
      e.card.root.position.copy(e.pos); e.card.root.quaternion.copy(e.quat); e.card.root.scale.setScalar(scale); e.card.bend(-bend); expose(fx, e.card)
    }
  })
  deck.forEach((c, i) => { c.set(poses[i]!); c.calm() })
}

// ---------- Geben ----------
const under = (p: Pose): Pose => ({ pos: p.pos.clone(), quat: p.quat.clone().multiply(new THREE.Quaternion().setFromAxisAngle(Z, Math.PI)), scale: p.scale })
/** Eine Karte schnalzt vom Stapel und segelt flach drehend an ihren Platz */
function sail(fx: Fx, card: CardView, to: Pose, dur: number, o: { arc: number; side: number; turns: number }) {
  const a = card.pose, along = to.pos.clone().sub(a.pos), cross = V(-along.z, 0, along.x).normalize()
  return drive(fx, card, dur, (t, b) => {
    // Erst abgestreift und gebogen, dann schießt sie los und gleitet aus
    const u = clamp((t - 0.1) / 0.9), h = 0.05 * ease(t, 0, 0.12) + 0.95 * (1 - (1 - u) ** 2.3)
    b.pos.lerpVectors(a.pos, to.pos, h); b.pos.addScaledVector(cross, o.side * Math.sin(Math.PI * h)); b.pos.y = lerp(a.pos.y, to.pos.y, h) + o.arc * Math.sin(Math.PI * h ** 0.85) + 0.1 * Math.sin(Math.PI * clamp(t / 0.2))
    b.quat.copy(a.quat).slerp(to.quat, ease(t, 0.12, 0.85)); if (o.turns) turn(b.quat, Y, o.turns * TAU * (1 - (1 - u) ** 2)); b.scale = lerp(a.scale, to.scale, ease(t, 0.1, 0.8))
    b.bend = -0.95 * Math.sin(Math.PI * clamp(t / 0.32)) + 0.45 * Math.sin(Math.PI * clamp((t - 0.3) / 0.7))
  })
}
/** Karte dreht sich auf dem Tisch um: hochgeschnippt, gebogen, sattes Klatschen */
async function flip(fx: Fx, card: CardView, to: Pose, i: number) {
  const a = card.pose
  await drive(fx, card, 0.27, (t, b) => {
    b.pos.lerpVectors(a.pos, to.pos, t); b.pos.y = to.pos.y + 0.95 * bell(t, 0.46); b.quat.copy(to.quat); turn(b.quat, Z, Math.PI * (1 - ease(t, 0.06, 0.9))); turn(b.quat, X, 0.35 * Math.sin(Math.PI * t))
    b.scale = to.scale; b.axis = 'short'; b.bend = 1.1 * Math.sin(Math.PI * t) * (t < 0.5 ? 1 : 0.6) + 0.5 * t
  })
  fx.audio.play('cardLand', { pan: panOf(to.pos), gain: 0.62, rate: 1 + i * 0.045 }); fx.world.jolt(to.pos, 0.1)
  void pulse(fx, to, new THREE.Color(0.16, 0.1, 0.045), { reach: 0.42, dur: 0.38, dust: 0.35 })
  await settle(fx, card, to, { dur: 0.15, flex: 0.45, hop: 0.03 })
}
/** Karten geben, eine nach der anderen in dieser Reihenfolge. Erstes Geben rund 1,95 s, später 1,15 s. */
export async function deal(fx: Fx, steps: DealStep[]): Promise<void> {
  warm(fx)
  for (const s of steps) s.card.halt()
  if (reducedMotion()) {
    await Promise.all(steps.map(async (s, i) => { await fx.clock.wait(i * 0.07); fx.audio.play('deal', { pan: panOf(s.to.pos), gain: 0.7 }); await s.card.fly(s.to, { dur: 0.35, arc: 0.3, ease: outCubic }); s.card.calm() }))
    return
  }
  const table = steps.filter((s) => s.target === 'tisch'), mine = steps.filter((s) => s.target === 0), STEP = 0.1, FLY = 0.38
  const center = mine.reduce((v, s) => v.addScaledVector(s.to.pos, 1 / mine.length), V())
  const lastMine = Math.max(0, ...mine.map((s) => steps.indexOf(s))) * STEP + FLY, firstFlip = steps.length * STEP + FLY - 0.17
  await Promise.all(steps.map(async (s, i) => {
    const { card, to, target } = s, start = i * STEP
    await fx.clock.wait(start)
    void fx.clock.wait(FLY - 0.15).then(() => fx.audio.play('deal', { pan: panOf(to.pos), gain: target === 1 ? 0.7 : 1 }))
    if (target === 1) {
      await sail(fx, card, to, FLY, { arc: 0.55, side: -0.25, turns: 1 })
      await drive(fx, card, 0.14, (t, b) => { b.pos.copy(to.pos); b.pos.y += 0.05 * Math.sin(Math.PI * t); b.quat.copy(to.quat); b.scale = to.scale; b.bend = -0.35 * (1 - t) * Math.cos(t * 6) })
    } else if (target === 'tisch') {
      const k = table.indexOf(s)
      await sail(fx, card, under(to), FLY, { arc: 0.7, side: 0.35 - k * 0.2, turns: 1 })
      await fx.clock.wait(firstFlip + k * 0.085 - start - FLY)
      await flip(fx, card, to, k)
    } else {
      // Erst verdeckt auf einen Haufen vor dem Spieler, dann fächert die Hand auf
      const k = mine.indexOf(s), heap = under(mine[mine.length >> 1]!.to), out = V(0, -1, 0).applyQuaternion(heap.quat); heap.pos.copy(center).addScaledVector(out, k * 0.05); heap.pos.y -= 0.12; turn(heap.quat, Y, (k - 1) * 0.07)
      const over: Pose = { ...heap, pos: heap.pos.clone().addScaledVector(out, 0.55) }, DROP = 0.07
      await sail(fx, card, over, FLY - DROP, { arc: 1.1, side: -0.5 + k * 0.18, turns: 1 })
      await drive(fx, card, DROP, (t, b) => { b.pos.lerpVectors(over.pos, heap.pos, t * t); b.quat.copy(heap.quat); b.scale = heap.scale })
      await fx.clock.wait(lastMine + 0.02 + k * 0.045 - start - FLY)
      if (k === 0) fx.audio.play('cardSlide', { gain: 0.9 })
      const a = card.pose
      await drive(fx, card, 0.32, (t, b) => {
        const h = 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2
        b.pos.lerpVectors(a.pos, to.pos, h); b.pos.y += 0.6 * Math.sin(Math.PI * t); b.quat.copy(to.quat); turn(b.quat, Z, Math.PI * (1 - ease(t, 0.02, 0.8))); b.scale = to.scale
        b.axis = 'short'; b.bend = 0.85 * Math.sin(Math.PI * t)
      })
    }
    card.set(to); card.calm()
  }))
}
