// Die Nummern der Auszählung: Türme, Waage, Lichtkegel, Duell, Stempel. Jede räumt über `kit.clearStage` der nächsten nach.
import * as THREE from 'three'
import type { CardView, Pose } from '../cards/card.ts'
import { pose } from '../cards/card.ts'
import { rest } from '../cards/layout.ts'
import { inCubic, inOutCubic, inOutSine, inQuad, outBack, outCubic, outQuad } from '../core/ease.ts'
import { clamp, lerp, rnd, smooth } from '../core/util.ts'
import { type Player, type ScoreLine, other, rankOf, SETTEBELLO, suitOf, SUITS } from '../game/types.ts'
import { PRIMIERA } from '../game/score.ts'
import { BOTH, type Kit, PALE, sideOf, TINT, tone, V } from './kit.ts'
import { Counter, metal, word } from './letters.ts'
import { Balance, Cone, Mark, SCALES } from './props.ts'

export type Act = (k: Kit, line: ScoreLine) => Promise<void>
type Pair<T> = [T, T]
/** Aufgerichtete Karten bekommen wenig Lampenlicht, das gleicht dieser Faktor aus. Oben unter der Lampe braucht es weniger. */
const UP = 2.6
const toneAt = (y: number) => lerp(UP, 1.4, smooth(2, 4.2, y))
const both = <T>(f: (p: Player) => T): Pair<T> => [f(0), f(1)]
/** Wer bekommt die Zeile? Bei Punkten auf beiden Seiten (Scope) der mit mehr */
const winnerOf = (l: ScoreLine): Player | null => (l.points[0] === l.points[1] ? null : l.points[0] > l.points[1] ? 0 : 1)

// ---------- CARTE: zwei Wendeltreppen ----------
class Tower {
  spin = 0
  whirl = 0.5
  wob = 0
  glow = 0
  /** Lage der Leuchtwelle, 0 = Fuß, 1 = Spitze */
  wave = -1
  readonly x: number
  readonly gap: number
  readonly size: number
  readonly p: Player
  constructor(p: Player, x: number, gap: number, size: number) { this.p = p; this.x = x; this.gap = gap; this.size = size }
  pose(i: number): Pose {
    const a = this.spin + i * 0.33 * sideOf(this.p), r = 0.3 * this.size
    const y = rest + i * this.gap * (1 - this.wob * 0.14)
    return pose(this.x + Math.sin(a) * r, y, Math.cos(a) * r, { yaw: a, pitch: 0.05, scale: this.size })
  }
  tick(dt: number) { this.spin += dt * this.whirl * sideOf(this.p); this.wob *= Math.exp(-dt * 11) }
  top(n: number) { return V(this.x, rest + n * this.gap + 0.1, 0) }
}

export const carte: Act = async (k, line) => {
  const [n0, n1] = both((p) => line.cards[p].length), most = Math.max(n0, n1), wide = k.wide
  const cards = both((p) => k.cardsOf(line.cards[p])), win = winnerOf(line)
  const X = wide ? 1.7 : 1.13, size = wide ? 0.95 : 0.82, gap = Math.min(wide ? 0.125 : 0.158, (wide ? 3.1 : 4) / Math.max(22, most))
  const towers = both((p) => new Tower(p, X * sideOf(p), gap, size)), high = 21 * gap
  const stack = (p: Player, i: number) => (wide ? pose(sideOf(p) * (X + 1.75), rest + i * 0.0145, 0.6, { faceDown: true, yaw: sideOf(p) * -0.12, scale: 0.85 }) : pose(sideOf(p) * 0.42, rest + i * 0.0145, 1.75, { faceDown: true, yaw: sideOf(p) * -0.05, scale: 0.72 }))
  const shot = (zoom = 1, up = 0) => () => k.frame(V(0, high * 0.5 + up, wide ? 0 : 0.55), wide ? 2 * (X + 1.75) : 2 * (X + 0.86), wide ? high + 1.4 : high + 1.7, 26, { zoom })

  // Bühne frei: Licht geht zurück, Kamera senkt sich, die Stapel rücken vor
  k.fx.world.mood(0.55, 0.9); void k.veil(1, 0.5)
  void k.ride(shot(), 1)
  k.sfx('cardSlide')
  const settle = Promise.all(BOTH.flatMap((p) => cards[p].map((c, i) => k.go(c, stack(p, i), { delay: i * 0.004, dur: 0.6, arc: 0.7, ease: inOutCubic }))))
  k.at(0.32, () => k.sfx('uiOpen'))
  await k.wait(0.2)
  void k.track(k.announce('CARTE', 'Wer hat mehr Karten?'))
  k.numbers([0, 0])
  await settle
  k.sfx('cardLand', { gain: 0.8 })

  // Takt: immer schneller. Ist es knapp, ab 18 Zeitlupe: Die 21. Karte entscheidet
  const tense = most >= 20 && Math.min(n0, n1) >= 16, land: number[] = []
  let t = 0.24
  for (let i = 1; i <= most; i++) { land.push(t); t += tense && i >= 17 && i <= 20 ? (i === 20 ? 0.5 : 0.13 + (i - 17) * 0.055) : i > 20 ? 0.055 : lerp(0.115, 0.05, clamp(i / 9)) }
  const mark = tense ? new Mark(wide ? 6.6 : 4.3) : null, label = mark ? word('21', metal('creme'), metal('messing')) : null
  if (mark && label) { mark.mesh.position.set(0, high + 0.02, 0); k.set.add(mark.mesh, label); label.position.set(0, high + 0.2, 0.02); label.scale.setScalar(0.001) }
  const off = k.onTick((dt) => {
    for (const p of BOTH) {
      const w = towers[p]; w.tick(dt)
      cards[p].forEach((c, j) => { const i = cards[p].length - 1 - j, g = w.glow * (0.06 + 0.55 * Math.exp(-(((i / Math.max(1, cards[p].length) - w.wave) / 0.16) ** 2))); c.u.uRim.value.copy(TINT[p]).multiplyScalar(g) })
    }
    mark?.u('uT', k.fx.clock.time % 50)
  })
  if (mark && label) k.at(land[Math.min(11, land.length - 1)]!, () => { k.track(k.tween(0.35, (u) => { mark.u('uK', u); label.scale.setScalar(0.26 * outBack(u)) })) })
  if (tense) k.at(land[15]!, () => { void k.ride(shot(wide ? 1.2 : 1.07, high * (wide ? 0.16 : 0.08)), 0.9, inOutSine) })
  if (tense) { k.at(land[17]! - 0.05, () => k.sfx('heartbeat', { rate: 1.15 })); k.at(land[19]! + 0.08, () => k.sfx('heartbeat', { rate: 1.05, gain: 1.2 })) }

  let broken = false
  const breakThrough = async (p: Player) => {
    broken = true
    const w = towers[p], at = w.top(21)
    k.verdict(p, `Mehr als die Hälfte: ${k.pointText(p, line.points[p])}`)
    k.spray({ at, kind: 'spark', color: k.sparks(p), count: 70, speed: [2, 6], spread: 0.95, gravity: 5, drag: 1.2, size: [0.07, 0.17], life: [0.4, 0.95] })
    k.ring(at, TINT[p], { size: 2.1, dur: 0.6, intensity: 1.3 }); k.light(at.clone().add(V(0, 1.2, 1.2)), TINT[p], 5, 0.7)
    k.hitAt(at, 0.45, { shake: 0.32, shock: 0.5, veins: 0.6, color: p === 0 ? 0xffb53a : 0xff5a2a })
    if (mark && label) {
      mark.color(TINT[p]); mark.u('uX', (w.x * 2) / (wide ? 6.6 : 4.3))
      void k.track(k.tween(0.55, (u) => { mark.u('uOpen', outCubic(u) * 1.3); mark.u('uK', 1 - u * u); label.position.y = high + 0.2 + u * 0.5; label.scale.setScalar(0.26 * (1 - inCubic(u))) }).then(() => { label.visible = false }))
    }
    w.glow = 1; w.whirl = 3.2
    // Sehr hohe Türme: Kamera zurück, sonst wächst die Spitze in die Schrift
    if (most > 24) { const top = most * gap; void k.ride(() => k.frame(V(0, top * 0.5 + 0.1, wide ? 0 : 0.55), wide ? 2 * (X + 1.75) : 2 * (X + 0.86), top + 1.5, 24), 0.6, inOutSine) }
    void k.track(k.tween(0.75, (u) => { w.wave = lerp(-0.2, 1.3, u); w.glow = 1 - inQuad(u) * 0.75; w.whirl = lerp(3.4, 0.7, u) }))
    k.at(0.12, () => crumble(k, cards[other(p)], towers[other(p)]))
    await k.stop(0.09)
  }
  void k.ride(shot(1.03), (land[15] ?? 1) + 0.2, inOutSine)
  await Promise.all(BOTH.flatMap((p) => Array.from({ length: cards[p].length }, (_, i) => {
    const c = cards[p][cards[p].length - 1 - i]!, slow = tense && i >= 17 && i <= 20, dur = slow ? 0.36 : 0.24
    return k.go(c, () => towers[p].pose(i), { delay: Math.max(0, land[i]! - dur), dur, ease: slow ? inCubic : inQuad, arc: 0.5 + i * gap * 0.35, bend: 0.5 }).then(() => {
      const w = towers[p]; k.follow(c, () => w.pose(i)); c.bend(0); w.wob = Math.min(1, w.wob + (slow ? 0.9 : 0.35))
      k.counters[p].set(i + 1, slow ? 0.34 : 0.14)
      k.sfx('countTick', { rate: tone(Math.floor(i * 0.62)), pan: sideOf(p) * 0.4, gain: slow ? 1.2 : 0.75 })
      if (slow) k.sfx('cardLand', { gain: 0.7, pan: sideOf(p) * 0.4 })
      if (i === 20 && line.points[p] > 0) void k.track(breakThrough(p))
    })
  })))
  k.numbers(line.value)
  if (!broken) {
    if (win !== null) await breakThrough(win)
    else {
      await k.wait(0.25)
      k.verdict(null, `*Pari!* Gleich viele Karten, kein Punkt`)
      if (mark && label) { mark.color(PALE); void k.track(k.tween(0.8, (u) => { mark.u('uK', (1 - u) * (0.7 + 0.3 * Math.sin(u * 40))); label.scale.setScalar(0.26 * (1 - u)) })) }
      for (const p of BOTH) { towers[p].wob = 1; towers[p].whirl = 0.1 }
      await k.wait(0.55)
    }
  }
  for (const p of BOTH) if (line.points[p]) { await k.wait(0.12); void k.award(p, towers[p].top(line.value[p]), line.points[p]) }
  await k.wait(win === null ? 0.1 : 0.55)
  off(); mark?.dispose(); label?.removeFromParent()
  for (const c of [...cards[0], ...cards[1]]) c.u.uRim.value.setRGB(0, 0, 0)
}
/** Der niedrigere Turm sackt in sich zusammen */
function crumble(k: Kit, cards: CardView[], w: Tower) {
  const n = cards.length
  k.sfx('wood', { gain: 0.8 }); for (let i = 0; i < 5; i++) k.at(0.1 + i * 0.07, () => k.sfx('cardLand', { gain: 0.7 - i * 0.08, rate: 0.9 + i * 0.06, pan: sideOf(w.p) * 0.5 }))
  cards.forEach((c, j) => {
    const i = n - 1 - j, a = rnd(0, Math.PI * 2), r = rnd(0.05, 0.62), y = c.root.position.y, dur = 0.16 + 0.42 * Math.sqrt(y / 3.4)
    const to = pose(w.x + Math.cos(a) * r, rest + i * 0.017, 0.15 + Math.sin(a) * r * 0.9, { yaw: rnd(-3, 3), pitch: rnd(-0.03, 0.03), roll: rnd(-0.04, 0.04), scale: w.size })
    void k.track(k.go(c, to, { delay: rnd(0, 0.06) + i * 0.006, dur, ease: inQuad, flip: i % 4 === 0 ? 1 : 0, bend: rnd(-0.5, 0.5), each: (t) => { c.u.uTone.value = 1 - 0.45 * t } }).then(() => { c.bend(0) }))
  })
  k.at(0.32, () => { k.hitAt(V(w.x, 0, 0), 0.4, { shake: 0.14 }); k.spray({ at: V(w.x, 0.08, 0.1), kind: 'smoke', color: 0x9a8c78, count: 16, speed: [0.5, 1.5], dir: V(0, 0.25, 0), spread: 0.95, drag: 2.4, size: [0.6, 1.2], life: [0.5, 1] }) })
}

// ---------- ORI: die Messingwaage ----------
export const ori: Act = async (k, line) => {
  const cards = both((p) => k.cardsOf(line.cards[p])), all = [...cards[0], ...cards[1]], wide = k.wide, win = winnerOf(line)
  const bal = new Balance(wide ? 1.95 : 1.24), size = wide ? 0.72 : 0.56
  const shot = () => k.frame(V(0, wide ? 2.36 : 2.12, 0), wide ? 6.6 : 4.35, wide ? 5.1 : 4.6, 13)
  const target = shot(), sent = new Set<CardView>()
  void k.track(k.announce('ORI', 'Wer hat mehr Münzen?'))
  k.numbers([0, 0])
  void k.clearStage(all, { dur: 0.38, step: 0.01 }); k.sfx('whoosh', { gain: 0.7 })
  // Die Münzkarten bleiben und kreisen als Karussell über der Waage
  let round = 0
  const orbit = (i: number) => () => { const a = (i / all.length) * Math.PI * 2 + round; return k.facing(target, V(Math.sin(a) * (wide ? 2.6 : 1.5), 4.08 + Math.cos(a) * 0.16, Math.cos(a) * 1.1), 0, 0, 0, { roll: -Math.sin(a) * 0.16, scale: size }) }
  all.forEach((c, i) => {
    if (c.root.position.y < -10) c.set(pose(sideOf(i < cards[0].length ? 0 : 1) * 4, 1, 0.6))
    const f = orbit(i)
    void k.go(c, f, { delay: i * 0.012, dur: 0.46, ease: outCubic, spin: c.root.position.x < 0 ? -1 : 1, each: (t) => { c.u.uGold.value = 0.8 * t; c.u.uTone.value = lerp(c.u.uTone.value, toneAt(4), t); c.u.uRim.value.setRGB(0, 0, 0) } }).then(() => { if (!sent.has(c)) k.follow(c, f) })
  })
  void k.ride(shot, 0.75)
  // Die Waage kommt von oben und setzt schwer auf
  k.set.add(bal.group); bal.group.position.set(0, 7, -0.1)
  const off = k.onTick((dt) => { bal.update(dt); round += dt * 2.1 })
  await k.wait(0.16)
  await k.tween(0.34, (t) => { bal.group.position.y = 7 * (1 - t) }, inCubic)
  k.sfx('stamp', { gain: 0.6, rate: 1.2 }); bal.push(1.1)
  k.hitAt(V(0, 0, 0), 0.65, { shake: 0.3, veins: 0.5 }); k.ring(V(0, 0.02, 0), TINT[0], { size: 1.9, dur: 0.5, intensity: 1.4 })
  await k.stop(0.05)

  const slot = (p: Player, i: number) => () => {
    const n = cards[p].length, step = n > 1 ? Math.min(0.2, 1.08 / (n - 1)) : 0, a = (i - (n - 1) / 2) * step, R = 1.55 * size / 0.56 * 0.8, pan = bal.pans[p]
    const c = V(bal.group.position.x + pan.position.x + Math.sin(pan.rotation.z) * 1.4, bal.group.position.y + pan.position.y - SCALES.drop + 0.1 + size * 0.79 - R, 0.1 + i * 0.016)
    return k.facing(target, c.add(V(Math.sin(a) * R, Math.cos(a) * R, 0)), 0, 0, 0, { roll: -a, scale: size })
  }
  // Abwechselnd in die Schalen, bei jeder Karte schwingt der Balken
  const order: [Player, number][] = []
  for (let i = 0; i < Math.max(cards[0].length, cards[1].length); i++) for (const p of [1, 0] as const) if (i < cards[p].length) order.push([p, i])
  const have: Pair<number> = [0, 0], beat = Math.min(0.1, 0.85 / Math.max(1, order.length))
  await Promise.all(order.map(([p, i], j) => {
    const last = j === order.length - 1, c = cards[p][i]!, f = slot(p, i), delay = j * beat + (last ? 0.16 : 0)
    return k.at(delay, () => { sent.add(c) }).then(() => k.go(c, f, { dur: 0.32, ease: inQuad, arc: 0.3, spin: p === 0 ? 1 : -1, each: () => { c.u.uTone.value = toneAt(c.root.position.y) } })).then(() => {
      k.follow(c, f); have[p]++; k.counters[p].set(have[p], 0.3)
      bal.push(sideOf(p) * 0.85); bal.tip(clamp((have[0] - have[1]) * 0.07, -0.28, 0.28))
      k.sfx('coin', { rate: 0.8 + have[p] * 0.06, pan: sideOf(p) * 0.5 }); k.sfx('countTick', { rate: tone(j), gain: 0.7 })
      c.u.uGold.value = 1.8; void k.track(k.tween(0.3, (t) => { c.u.uGold.value = lerp(1.8, 0.35, t) }))
      k.spray({ at: f().pos.add(V(0, -0.3, 0.1)), kind: 'spark', color: k.sparks(0), count: 12, speed: [0.8, 2.2], gravity: 6, spread: 0.8, size: [0.04, 0.1], life: [0.25, 0.55] })
    })
  }))
  k.numbers(line.value)
  k.sfx('scaleTip', { rate: 1.4, pan: win === null ? 0 : sideOf(win) * 0.4 })
  await k.wait(0.2)
  if (win !== null) {
    const pan = () => V(bal.pans[win].position.x, bal.pans[win].position.y - SCALES.drop + 0.2, 0.2)
    bal.tip(sideOf(win) * 0.42); bal.push(sideOf(win) * 2.6)
    k.verdict(win, `Schwerer: ${k.pointText(win, line.points[win])}`)
    k.sfx('coinShower', { gain: 0.8 }); k.hitAt(pan(), 0.5, { shake: 0.22 }); k.light(pan().add(V(0, 1.4, 1.6)), 0xffc060, 1.4, 0.8)
    k.spray({ at: pan().add(V(0, 0.5, -0.05)), area: V(0.7, 0.05, 0), kind: 'spark', color: k.sparks(0), count: 80, speed: [2, 5], dir: V(0, 1, 0.2), spread: 0.45, gravity: 7, size: [0.06, 0.15], life: [0.5, 1.1], floor: 0 })
    cards[win].forEach((c) => { void k.track(k.tween(0.5, (t) => { c.u.uGold.value = 0.35 + 0.8 * Math.sin(Math.PI * t) })) })
    cards[other(win)].forEach((c) => { void k.track(k.tween(0.3, (t) => { c.u.uTone.value = UP * (1 - 0.6 * t); c.u.uGold.value = 0.35 * (1 - t) })) })
    await k.wait(0.16)
    void k.award(win, pan().add(V(0, 0.8, 0)), line.points[win]); await k.wait(0.46)
  } else {
    bal.tip(0); k.verdict(null, '*Pari!* Die Waage steht still, kein Punkt')
    await k.wait(0.85)
  }
  // Waage und Karten bleiben stehen, die nächste Nummer holt sie ab
  leftover = { bal, off }
}
let leftover: { bal: Balance; off: () => void } | null = null
/** Waage nach oben aus dem Bild ziehen, falls sie noch steht */
export function liftBalance(k: Kit) {
  if (!leftover) return
  const { bal, off } = leftover; leftover = null
  bal.push(1.5)
  void k.track(k.tween(0.42, (t) => { bal.group.position.y = 7 * t }, inCubic).then(() => { off(); bal.group.removeFromParent() }))
}
/** Falls die Show zwischendrin endet */
export function resetActs() { leftover?.off(); leftover?.bal.group.removeFromParent(); leftover = null }

// ---------- SETTEBELLO: verdeckt im Lichtkegel ----------
export const settebello: Act = async (k, line) => {
  const owner = winnerOf(line), id = line.cards[0][0] ?? line.cards[1][0] ?? SETTEBELLO
  const card = k.card(id)!, C = V(0, 1.95, 0), wide = k.wide, big = wide ? 1.55 : 1.5
  const shot = () => k.frame(C, 3.5, wide ? 3 : 3.3, 9), target = shot(), cone = new Cone(9, 0.35, 2.1)
  cone.mesh.position.set(0, -0.02, -0.25); k.set.add(cone.mesh)
  void k.track(k.announce('SETTEBELLO', 'Die goldene Sieben. Wer hat sie?'))
  k.numbers(null)
  void k.ride(shot, 0.7); void k.track(k.fx.stage.post.dim(0.5, 0.4, C, 0.5)); k.fx.world.mood(0.32, 0.4)
  // Alles Gold stürzt in einem Wirbel zusammen, übrig bleibt eine verdeckte Karte
  liftBalance(k); k.sfx('whoosh')
  const swirl = [...k.seen].filter((c) => c !== card && c.root.position.y > -10)
  swirl.forEach((c, i) => {
    const a = c.pose, d = a.pos.clone().sub(C), r0 = Math.hypot(d.x, d.y), a0 = Math.atan2(d.y, d.x)
    k.halt(c); const run = k.run(c)
    void k.track(k.tween(0.44 + i * 0.01, (t) => {
      const e = inQuad(t), r = r0 * (1 - e), w = a0 + e * 5.5
      c.root.position.set(C.x + Math.cos(w) * r, C.y + Math.sin(w) * r, a.pos.z * (1 - e) - 0.15 * e); c.root.quaternion.copy(a.quat).premultiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), e * 5.5)); c.root.scale.setScalar(a.scale * (1 - e * 0.85))
      c.u.uGold.value = 0.4 + e * 1.6; c.u.uTone.value = UP
    }).then(() => { if (k.run(c) === run) k.park(c) }))
  })
  if (card.root.position.y < -10) card.set({ ...k.facing(target, C, 0, 3, 0, { down: true }), scale: 0.4 })
  await k.go(card, k.facing(target, C, 0, 0, 0, { down: true, scale: 0.35 }), { dur: 0.42, ease: inQuad, spin: 2, each: (t) => { cone.k = t } })
  k.ring(C, TINT[0], { size: 2, dur: 0.5, facing: true, intensity: 1.6 }); k.sfx('drumroll', { rate: 1.26 })

  // Trommelwirbel: Das Licht springt zwischen beiden Seiten hin und her
  const times = [0.22, 0.44, 0.63, 0.78, 0.9, 1, 1.08], all = 1.16, start = both((p) => sideOf(p)), own = owner ?? 0
  const col = new THREE.Color()
  await k.tween(all, (t) => {
    const s = t * all, n = times.filter((x) => s >= x).length, since = s - (times[n - 1] ?? 0), grow = outBack(clamp(s / 0.3))
    const side = n === 0 || n === times.length ? 0 : (n & 1 ? start[own]! * -1 : start[own]!), kick = Math.exp(-since * 9)
    const p: Player = side > 0 ? 0 : 1
    col.copy(side === 0 ? PALE : TINT[p])
    const q = k.facing(target, C, side * 0.55 * (1 - kick), Math.sin(s * 40) * 0.012 * (s / all), 0, { down: true, roll: -side * 0.13 * (1 - kick), scale: big * lerp(0.23, 1, grow) * (1 + 0.05 * (s / all)) })
    if (side !== 0 || n === 0) card.set(q); else { const now = card.pose; card.set({ pos: now.pos.lerp(q.pos, 0.35), quat: now.quat.slerp(q.quat, 0.35), scale: q.scale }) }
    card.u.uTone.value = UP; card.u.uRim.value.copy(col).multiplyScalar(side === 0 ? 0.25 : 0.4 + 0.7 * kick); cone.color(col); cone.k = 0.9 + 0.8 * kick
  })

  // Aufdecken
  const w = owner ?? 0, open = k.facing(target, C, 0, 0, 0.35, { scale: big * 1.12 }), from = card.pose, turn = new THREE.Quaternion(), axis = V(0, 0, 1)
  card.u.uRim.value.setRGB(0, 0, 0)
  await k.tween(0.2, (t) => { card.root.position.lerpVectors(from.pos, open.pos, t); card.root.scale.setScalar(lerp(from.scale, open.scale, t)); card.root.quaternion.copy(open.quat).multiply(turn.setFromAxisAngle(axis, Math.PI * 3 * (1 - t))) }, outQuad)
  const gold = [new THREE.Color(3.2, 1.9, 0.45), new THREE.Color(2.6, 2, 1)]
  card.u.uGold.value = 1.5; card.u.uTone.value = UP * 1.15
  k.sfx('settebelloHit', { gain: 0.8 }); k.flash('#ffc65a', 0.09, 0.35); k.light(C.clone().add(V(-0.4, 2.4, 3)), 0xffc060, 1.1, 0.8); cone.color(TINT[w]); cone.k = 1.5
  k.ring(C.clone().add(V(0, 0, -0.1)), TINT[0], { size: 3, dur: 0.7, facing: true, intensity: 1.8 })
  k.spray({ at: C.clone().add(V(0, 0, -0.12)), kind: 'spark', color: gold, count: 120, speed: [2.5, 6.5], spread: 1, drag: 2, gravity: 2.5, size: [0.06, 0.18], life: [0.5, 1.15], area: V(0.6, 1, 0) })
  k.hitAt(V(0, 0, 0), 0.5, { shake: 0.3, shock: 0.5, veins: 0.8 })
  k.numbers(line.value)
  if (owner !== null) k.verdict(owner, `Die goldene Sieben! ${k.pointText(owner, line.points[owner])}`); else k.verdict(null, 'Niemand hat das Settebello')
  await k.stop(0.1)
  void k.track(k.tween(0.8, (t) => { card.u.uGold.value = lerp(1.5, 0.4, t); cone.k = lerp(1.5, 0.8, t) }))
  const s = owner === null ? 0 : sideOf(owner)
  await k.go(card, k.facing(target, C, s * 0.28, 0, 0.35, { roll: -s * 0.07, scale: big }), { dur: 0.34, ease: outCubic })
  if (owner !== null) void k.award(owner, C.clone().add(V(s * 0.3, 0.2, 0.6)), line.points[owner])
  await k.wait(0.45)
  void k.track(k.fx.stage.post.dim(0, 0.4)); k.fx.world.mood(0.55, 0.4)
  void k.track(k.tween(0.35, (t) => { cone.k = 0.8 * (1 - t) }).then(() => cone.dispose()))
}

// ---------- PRIMIERA: Duell je Farbe ----------
export const primiera: Act = async (k, line) => {
  const wide = k.wide, C = V(0, 2.62, 0), win = winnerOf(line), size = wide ? 0.62 : 0.5, step = wide ? 0.72 : 0.53
  const shot = () => k.frame(C.clone().add(V(0, -0.12, 0)), wide ? 5.9 : 4.3, 4.45, 8, { yaw: k.aside }), target = shot()
  const bySuit = both((p) => SUITS.map((s) => line.cards[p].find((id) => suitOf(id) === s)))
  void k.track(k.announce('PRIMIERA', 'Beste Karte je Farbe, die *7* zählt am meisten'))
  liftBalance(k); void k.clearStage([], { dur: 0.36 })
  void k.ride(shot, 0.6); k.numbers([0, 0])
  const tags: Counter[] = [], sum: Pair<number> = [0, 0], placed: Pair<CardView[]> = [[], []]
  const offTags = k.onTick((dt) => { for (const t of tags) t.tick(dt) })
  const slotAt = (p: Player, j: number, o: { scale?: number; roll?: number; y?: number } = {}) => k.facing(target, C, sideOf(p) * (wide ? 1.55 : 1.1) + (j - 1.5) * step, (wide ? -1.5 : -1.48) + (o.y ?? 0), j * 0.004, { scale: o.scale ?? size, roll: o.roll })
  await k.wait(0.22)
  const bigX = wide ? 1.2 : 0.98, big = wide ? 1.2 : 1.24, high = wide ? 0.9 : 0.98, near = toneAt(C.y + high)
  const starts = [0, 0.74, 1.22, 1.64]
  // Werte des vorigen Paars, solange es noch oben steht: Sie weichen, damit nie zwei Zahlen übereinander liegen
  const hangs: THREE.Group[][] = SUITS.map(() => []), landed = SUITS.map(() => false)
  await Promise.all(SUITS.map(async (suit, j) => {
    if (starts[j]) await k.wait(starts[j]!)
    hangs.forEach((g, i) => { if (i < j && !landed[i]) for (const x of g) x.visible = false })
    const id = both((p) => bySuit[p][j]), val = both((p) => (id[p] === undefined ? 0 : PRIMIERA[rankOf(id[p]!)]))
    const pair = both((p) => (id[p] === undefined ? null : k.card(id[p]!) ?? null)), long = j === 0 ? 0.24 : 0
    if (!pair[0] && !pair[1]) return
    k.sfx('cardFlick', { gain: 1.2 }); k.sfx('whoosh', { gain: 0.35, rate: 1.5 })
    // Beide treten an, jede mit ihrem Wert
    await Promise.all(BOTH.map(async (p) => {
      const c = pair[p]; if (!c) return
      const s = sideOf(p), tag = new Counter(metal(p === 0 ? 'gold' : 'rot', 1.15), metal('messing'))
      tag.scaleTo(0.001); tag.set(val[p]); tag.group.visible = true; tags.push(tag)
      const hang = new THREE.Group(); hang.rotation.x = -Math.PI / 2; hang.position.set(0, 0.06, 1.13); hang.add(tag.group); hang.name = 'wert'; c.root.add(hang); hangs[j]!.push(hang)
      k.fresh(c, k.facing(target, C, s * 4.4, high + 0.3, 0.4, { roll: -s * 0.9, scale: big }), near)
      if (suit === 'ori') c.u.uGold.value = 0.5
      await k.go(c, k.facing(target, C, s * bigX, high, 0.25, { scale: big, roll: s * 0.04 }), { dur: 0.26, ease: outCubic, spin: s })
      tag.scaleTo(0.36); tag.hit(0.9)
    }))
    k.sfx('countTick', { rate: tone(j * 2) })
    await k.wait(0.15 + long)
    // Zusammenstoß
    const better: Player | null = val[0] === val[1] ? null : val[0] > val[1] ? 0 : 1, at = k.facing(target, C, 0, high, 0.3).pos
    if (pair[0] && pair[1]) {
      await Promise.all(BOTH.map((p) => k.go(pair[p]!, k.facing(target, C, sideOf(p) * 0.6 * (big / 1.24), high, 0.25, { scale: big, roll: -sideOf(p) * 0.13 }), { dur: 0.09, ease: inQuad })))
      k.sfx('blade', { gain: 0.55, rate: 1 + j * 0.06 }); k.sfx('cardLand', { gain: 0.9 }); k.fx.stage.rig.shake(k.fast ? 0 : 0.17)
      k.spray({ at, kind: 'spark', color: better === null ? [new THREE.Color(2, 1.8, 1.4)] : k.sparks(better), area: V(0.03, 0.55, 0.05), count: 46, speed: [1.8, 5], dir: V(0, 1, 0.3), spread: 0.85, gravity: 6, drag: 1, size: [0.05, 0.14], life: [0.25, 0.6] })
      await k.stop(0.045)
    }
    await Promise.all(BOTH.map((p) => {
      const c = pair[p]; if (!c) return Promise.resolve()
      const s = sideOf(p), won = better === p, lost = better !== null && !won
      if (won) tags.find((t) => t.group.parent?.parent === c.root)?.hit(0.45)
      return k.go(c, k.facing(target, C, s * (won ? bigX * 0.86 : bigX * 1.12), high + (won ? 0.06 : -0.1), won ? 0.45 : 0.1, { scale: big * (won ? 1.1 : 0.92), roll: lost ? -s * 0.2 : 0 }), { dur: 0.16, ease: outCubic, each: (t) => { c.u.uRim.value.copy(TINT[p]).multiplyScalar(won ? 0.9 * t : 0); if (lost) c.u.uTone.value = near * (1 - 0.5 * t) } })
    }))
    await k.wait(0.05 + long * 0.6)
    // In die eigene Reihe, Werte zählen zusammen
    await Promise.all(BOTH.map(async (p) => {
      const c = pair[p]; if (!c) return
      placed[p].push(c)
      await k.go(c, slotAt(p, j), { dur: 0.27, ease: inOutCubic, arc: 0.25, each: (t) => { c.u.uRim.value.multiplyScalar(1 - t * 0.4); c.u.uTone.value = lerp(c.u.uTone.value, UP, t) } })
      c.u.uRim.value.setRGB(0, 0, 0); sum[p] += val[p]; k.counters[p].set(sum[p], 0.35); k.sfx('countTick', { rate: tone(4 + j * 2 + p), pan: sideOf(p) * 0.4 })
    }))
    landed[j] = true; for (const x of hangs[j]!) x.visible = true
  }))
  k.numbers(line.value)
  k.sfx('heartbeat', { gain: 0.9 }); await k.wait(0.26)
  const short = both((p) => bySuit[p].some((id) => id === undefined))
  const rise = (p: Player) => placed[p].forEach((c, i) => { const j = SUITS.indexOf(suitOf(c.id)); void k.track(k.go(c, slotAt(p, j, { scale: size * 1.16, y: 0.32 }), { delay: i * 0.05, dur: 0.3, ease: outBack, each: (t) => { c.u.uRim.value.copy(TINT[p]).multiplyScalar(0.38 * t) } })) })
  const slump = (p: Player) => placed[p].forEach((c, i) => { const j = SUITS.indexOf(suitOf(c.id)); void k.track(k.go(c, slotAt(p, j, { scale: size * 0.94, y: -0.1, roll: rnd(-0.24, 0.24) }), { delay: i * 0.04, dur: 0.28, ease: inOutCubic, each: (t) => { c.u.uTone.value = UP * (1 - 0.6 * t) } })) })
  if (win !== null) {
    rise(win); slump(other(win))
    const dat = k.info.names[other(win)].toLowerCase() === 'du' ? 'Dir' : k.info.names[other(win)]
    k.verdict(win, short[other(win)] && !short[win] ? `${dat} fehlt eine Farbe: ${k.pointText(win, line.points[win])}` : `${line.value[win]} schlägt ${line.value[other(win)]}: ${k.pointText(win, line.points[win])}`)
    const at = k.facing(target, C, sideOf(win) * 1.1, -1.3, 0.3).pos
    k.spray({ at, kind: 'spark', color: k.sparks(win), count: 70, speed: [1.5, 4.5], spread: 0.6, gravity: 5, size: [0.05, 0.14], life: [0.4, 0.9], area: V(0.9, 0.2, 0) }); k.hitAt(V(sideOf(win), 0, 0), 0.4, { shake: 0.2, veins: 0.5, color: win === 0 ? 0xffb53a : 0xff5a2a }); k.light(at.clone().add(V(0, 1, 2)), TINT[win], 4, 0.7)
    await k.wait(0.22); void k.award(win, at.clone().add(V(0, 0.3, 0.2)), line.points[win]); await k.wait(0.65)
  } else { k.verdict(null, short[0] && short[1] ? 'Beiden fehlt eine Farbe: kein Punkt' : '*Pari!* Gleiche Summe, kein Punkt'); await k.wait(0.85) }
  offTags()
  for (const p of BOTH) for (const c of placed[p]) stripTag(c)
}
/** Wertziffern von der Karte nehmen */
export function stripTag(c: CardView) { for (const o of [...c.root.children]) if (o.name === 'wert') c.root.remove(o) }

// ---------- SCOPE: jede knallt mit Stempel auf den Tisch ----------
export const scope: Act = async (k, line) => {
  const wide = k.wide, cards = both((p) => k.cardsOf(line.cards[p])), total = cards[0].length + cards[1].length, X = wide ? 1.6 : 0.99, size = wide ? 1.05 : 0.95
  const shot = () => k.frame(V(0, 0, 0.05), wide ? 5.6 : 3.9, 3.7, 52)
  liftBalance(k); void k.clearStage([], { dur: 0.34 })
  void k.track(k.announce('SCOPE', 'Jede Scopa ein Punkt'))
  void k.ride(shot, 0.55); k.numbers([0, 0])
  await k.wait(0.36)
  const order: [Player, number][] = []
  for (let i = 0; i < Math.max(cards[0].length, cards[1].length); i++) for (const p of [1, 0] as const) if (i < cards[p].length) order.push([p, i])
  const beat = clamp(1.9 / total, 0.2, 0.37), have: Pair<number> = [0, 0], target = shot()
  await Promise.all(order.map(async ([p, i], j) => {
    const c = cards[p][i]!, n = cards[p].length, dz = n > 1 ? Math.min(0.66, 2.3 / (n - 1)) : 0, s = sideOf(p)
    const to = pose(s * X + ((i % 2) - 0.5) * 0.07, rest + i * 0.02, (i - (n - 1) / 2) * dz, { yaw: Math.PI / 2 + rnd(-0.09, 0.09), scale: size })
    if (j) await k.wait(j * beat)
    k.fresh(c, { pos: V(s * X * 0.8, 6.5, to.pos.z + 1.2), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.9, s * 1.9, 0.5 * s)), scale: size * 1.5 }, 1.25)
    k.sfx('cardFlick'); if (suitOf(c.id) === 'ori') c.u.uGold.value = 0.8
    await k.go(c, to, { dur: 0.25, ease: inCubic, bend: 0.7 })
    c.bend(0)
    k.sfx('stamp', { gain: 0.85, rate: 1 + j * 0.03, pan: s * 0.3 })
    have[p]++; k.counters[p].set(have[p], 0.5)
    k.hitAt(to.pos, 0.55, { shake: 0.24, veins: 0.42, color: p === 0 ? 0xffb53a : 0xff5a2a, shock: j % 2 ? 0 : 0.3 })
    k.ring(to.pos.clone().setY(0.03), TINT[p], { size: 1.9, dur: 0.5, intensity: 1.7 })
    k.spray({ at: to.pos.clone().setY(0.06), kind: 'spark', color: k.sparks(p), count: 34, speed: [2, 5], dir: V(0, 0.4, 0), spread: 0.9, gravity: 6, drag: 1.5, size: [0.05, 0.13], life: [0.3, 0.7], floor: 0, area: V(0.6, 0, 0.35) })
    void k.track(k.tween(0.35, (t) => { c.u.uRim.value.copy(TINT[p]).multiplyScalar(0.6 * (1 - t)) }))
    // Nachfedern
    void k.track(k.tween(0.24, (t) => { c.root.position.y = to.pos.y + Math.abs(Math.sin(t * Math.PI * 2)) * 0.09 * (1 - t) }))
    plusOne(k, p, to.pos, target, Math.min(0.6, beat * 1.9))
    k.at(0.2, () => { void k.award(p, to.pos.clone().add(V(0, 0.3, 0)), 1) })
  }))
  k.numbers(line.value)
  const win = winnerOf(line), [a, b] = line.points
  await k.wait(0.1)
  k.verdict(win, a && b ? `*${a}* für ${k.whom(0)}, *${b}* für ${k.whom(1)}` : k.pointText(a ? 0 : 1, a || b))
  await k.wait(0.55)
}
function plusOne(k: Kit, p: Player, at: THREE.Vector3, target: Parameters<Kit['facing']>[0], dur: number) {
  if (k.fast) return
  const g = word('+1', metal(p === 0 ? 'gold' : 'rot', 1.25), metal('messing')); k.set.add(g)
  const m = new THREE.Matrix4().lookAt(target.pos, target.look, V(0, 1, 0)); g.quaternion.setFromRotationMatrix(m)
  void k.track(k.tween(dur, (t) => { const up = outCubic(t); g.position.copy(at).add(V(0, 0.55 + up * 0.75, -0.35)); g.scale.setScalar(0.62 * outBack(clamp(t * 4)) * (1 - inCubic(clamp((t - 0.6) / 0.4)))) }).then(() => { g.removeFromParent() }))
}

// ---------- Varianten ----------
/** Karten einer Seite treten in einer Reihe an, danach das Ergebnis */
async function parade(k: Kit, line: ScoreLine, title: string, sub: string, done: (p: Player) => string) {
  const wide = k.wide, C = V(0, 1.9, 0), shot = () => k.frame(C, wide ? 5.6 : 4.2, 3.2, 10), target = shot(), rows = BOTH.filter((p) => line.cards[p].length)
  liftBalance(k); void k.clearStage([], { dur: 0.34 })
  void k.track(k.announce(title, sub)); void k.ride(shot, 0.55); k.numbers([0, 0])
  await k.wait(0.36)
  await Promise.all(rows.map((p) => {
    const cards = k.cardsOf(line.cards[p]), n = cards.length, two = rows.length > 1, room = two ? (wide ? 2.4 : 1.7) : wide ? 4.8 : 3.4, size = two ? (wide ? 0.8 : 0.6) : wide ? 1.25 : 1.05
    const dx = n > 1 ? Math.min(size * 1.06, (room - size) / (n - 1)) : 0, x0 = two ? sideOf(p) * (wide ? 1.5 : 1.08) : 0
    return Promise.all(cards.map((c, i) => {
      const u = i - (n - 1) / 2, a = n > 1 ? (u / n) * 0.3 : 0
      k.fresh(c, k.facing(target, C, x0 + sideOf(p) * 5, 1.5, 0.6, { roll: -1.2, scale: size }), UP)
      return k.go(c, k.facing(target, C, x0 + u * dx, -Math.abs(u) * 0.05, i * 0.02, { roll: -a, scale: size }), { delay: i * 0.095, dur: 0.3, ease: outBack, spin: sideOf(p) }).then(() => {
        k.sfx('countTick', { rate: tone(i + 2) }); k.sfx('coin', { rate: 0.9 + i * 0.05, gain: 0.7 }); k.counters[p].set(Math.min(i + 1, line.value[p]), 0.3)
        void k.track(k.tween(0.4, (t) => { c.u.uGold.value = lerp(1.8, 0.4, t) }))
      })
    }))
  }))
  k.numbers(line.value)
  const win = winnerOf(line), w = win ?? rows[0] ?? 0
  k.spray({ at: C.clone().add(V(0, -0.2, -0.1)), kind: 'spark', color: k.sparks(w), count: 70, speed: [2, 5], spread: 0.95, gravity: 4, size: [0.05, 0.15], life: [0.4, 0.9], area: V(1, 0.5, 0) })
  k.hitAt(V(), 0.45, { shake: 0.24, veins: 0.6 }); k.light(C.clone().add(V(0, 1.5, 2.6)), TINT[w], 4, 0.8)
  if (win !== null) { k.verdict(win, done(win)); await k.wait(0.2) } else k.verdict(null, '*Pari!* Kein Punkt')
  const paid = BOTH.filter((p) => line.points[p])
  for (const p of paid) void k.award(p, C.clone().add(V(paid.length > 1 ? sideOf(p) * 1.1 : 0, 0.4, 0.4)), line.points[p], Math.min(0.12, 0.7 / line.points[p]))
  await k.wait(paid.length ? 0.6 : 0.5)
}
export const napola: Act = (k, line) => (line.value[0] || line.value[1] ? parade(k, line, 'NAPOLA', 'Ori in Folge ab dem Ass', (p) => `Lückenlose Folge: ${k.pointText(p, line.points[p])}`) : Promise.resolve())
export const reBello: Act = (k, line) => (line.value[0] || line.value[1] ? (k.at(0.62, () => k.sfx('royal', { gain: 0.8 })), parade(k, line, 'RE BELLO', 'Der König der Ori', (p) => k.pointText(p, line.points[p]))) : Promise.resolve())
/** Unbekannte Zeile: Name und Zahlen genügen */
export const anyLine: Act = (k, line) => parade(k, line, String(line.key).replace(/([A-Z])/g, ' $1').toUpperCase().slice(0, 14), '', (p) => k.pointText(p, line.points[p]))
