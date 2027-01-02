// Die Nummern der Auszählung: Türme, Waage, Enthüllung, Duell, Stempel. Jede räumt über `kit.clearStage` der nächsten nach.
import * as THREE from 'three'
import type { CardView, Pose } from '../cards/card.ts'
import { pose } from '../cards/card.ts'
import { rest } from '../cards/layout.ts'
import { inCubic, inOutCubic, inOutSine, inQuad, outBack, outCubic, outQuad } from '../core/ease.ts'
import { clamp, lerp, rnd, smooth } from '../core/util.ts'
import { type Player, type ScoreLine, other, rankOf, SETTEBELLO, suitOf, SUITS } from '../game/types.ts'
import { PRIMIERA } from '../game/score.ts'
import { BOTH, DUSK, type Kit, LIT, sideOf, type Stand, tone, V } from './kit.ts'
import { Counter, word } from './letters.ts'
import { CREAM, NIGHT, OCHRE, PETROL, RED, VELVET, WINE } from './paint.ts'
import { Balance, bowlAt, Rays, Ribbon, SCALES, Spot } from './props.ts'

export type Act = (k: Kit, line: ScoreLine) => Promise<void>
type Pair<T> = [T, T]
const both = <T>(f: (p: Player) => T): Pair<T> => [f(0), f(1)]
/** Wer bekommt die Zeile? Bei Punkten auf beiden Seiten (Scope) der mit mehr */
const winnerOf = (l: ScoreLine): Player | null => (l.points[0] === l.points[1] ? null : l.points[0] > l.points[1] ? 0 : 1)
const RX = V(1, 0, 0), RY = V(0, 1, 0), RZ = V(0, 0, 1)

// ---------- CARTE: zwei Wendeltreppen ----------
/** Steht flach auf dem Tisch und neigt sich nach oben hin vom Betrachter weg. So sieht die steile Kamera die Türme trotzdem von vorn. */
class Tower {
  spin = 0
  whirl = 0.5
  wob = 0
  /** Seitliches Taumeln */
  teeter = 0
  private way: { y: number; z: number; a: number }[] = []
  readonly base: THREE.Vector3
  readonly size: number
  readonly p: Player
  constructor(p: Player, base: THREE.Vector3, gap: number, size: number) {
    this.p = p; this.base = base; this.size = size
    let y = rest, z = 0, up = 0
    // Über der 21 rücken sie enger zusammen, sonst wächst der Turm vor das Schild
    for (let i = 0; i <= 41; i++) { const a = 0.76 * smooth(0, 1.5, up), g = i < 21 ? gap : gap * 0.36; this.way.push({ y, z, a }); y += Math.cos(a) * g; z -= Math.sin(a) * g; up += g }
  }
  pose(i: number): Pose {
    const w = this.way[Math.min(41, i)]!, s = sideOf(this.p), a = this.spin + i * 0.33 * s, r = 0.3 * this.size, squash = 1 - this.wob * 0.12, bend = this.teeter * (i / 20) ** 2
    const tip = new THREE.Quaternion().setFromAxisAngle(RX, -w.a), at = V(Math.sin(a) * r, 0, Math.cos(a) * r).applyQuaternion(tip)
    const quat = new THREE.Quaternion().setFromAxisAngle(RZ, -this.teeter * (i / 20) * 0.7).multiply(tip).multiply(new THREE.Quaternion().setFromAxisAngle(RY, a))
    return { pos: at.add(V(this.base.x + bend, w.y * squash, this.base.z + w.z)), quat, scale: this.size }
  }
  tick(dt: number) { this.spin += dt * this.whirl * sideOf(this.p); this.wob *= Math.exp(-dt * 11) }
  /** Mitte über der n-ten Karte */
  top(n: number) { const w = this.way[Math.min(41, n)]!; return V(this.base.x, w.y + 0.06, this.base.z + w.z) }
}

export const carte: Act = async (k, line) => {
  const [n0, n1] = both((p) => line.cards[p].length), most = Math.max(n0, n1), { wide, ui } = k, cx = k.w / 2
  const cards = both((p) => k.cardsOf(line.cards[p])), win = winnerOf(line)
  const tall = wide ? k.h * 0.118 : Math.min(k.w * 0.195, k.h * 0.09), foot = ui.foot - tall * (wide ? 0.6 : 0.56), dx = wide ? Math.min(160, k.w * 0.15, k.h * 0.21) : k.w * 0.255, ground = both((p) => k.board.ground(cx + dx * sideOf(p), foot)), unit = k.board.px(ground[0])
  const size = tall / unit, gap = Math.min(0.2 * size, (foot - ui.top - (wide ? 22 : 8)) / (21 * 0.88 * unit)), towers = both((p) => new Tower(p, ground[p], gap, size))
  const stackAt = both((p) => k.board.ground(cx + sideOf(p) * ui.big * (wide ? 0.76 : 0.69), wide ? ui.foot - 6 : ui.name + ui.r * 2.4)), small = (wide ? ui.big * 1.24 : ui.big * 1.19) / unit
  const stack = (p: Player, i: number) => pose(stackAt[p].x, rest + i * 0.0145 * small, stackAt[p].z, { faceDown: true, yaw: sideOf(p) * -0.05, scale: small })

  // Die Stapel rücken in die Mitte
  k.sfx('cardSlide')
  const settle = Promise.all(BOTH.flatMap((p) => cards[p].map((c, i) => k.go(c, stack(p, i), { delay: i * 0.004, dur: 0.44, arc: 0.4, ease: inOutCubic, each: (t) => { c.u.uTone.value = lerp(1, LIT, t) } }))))
  await k.wait(0.12)
  void k.announce('Carte', 'Wer hat mehr Karten?', PETROL)
  k.numbers([0, 0])
  await settle

  // Takt: immer schneller. Ist es knapp, ab 18 Zeitlupe: Die 21. Karte entscheidet
  const tense = most >= 20 && Math.min(n0, n1) >= 16, land: number[] = []
  let t = 0.16
  for (let i = 1; i <= most; i++) { land.push(t); t += tense && i >= 17 && i <= 20 ? (i === 20 ? 0.54 : 0.13 + (i - 17) * 0.065) : i > 20 ? 0.055 : lerp(0.11, 0.046, clamp(i / 9)) }
  const tape = tense ? new Ribbon(wide ? (cx - ui.digit.x - 74) * 1.66 / unit : 5) : null, mark = tense ? word('21', 'creme') : null, line21 = towers[0].top(21).add(V(-towers[0].base.x, 0, 0)).addScaledVector(k.board.out, 0.12), face = k.sign.group.quaternion.clone()
  if (tape && mark) { for (const o of [tape.mesh, mark]) { o.position.copy(line21); o.quaternion.copy(face); k.set.add(o) } mark.position.addScaledVector(k.board.up, -0.33); mark.visible = false }
  const off = k.onTick((dt) => { for (const p of BOTH) towers[p].tick(dt); tape?.u('uT', k.fx.clock.time % 50) })
  if (tape && mark) k.at(land[Math.min(9, land.length - 1)]!, () => { k.sfx('whoosh', { gain: 0.4, rate: 1.4 }); mark.visible = true; void k.track(k.tween(0.32, (u) => { tape.u('uShow', outCubic(u)); mark.scale.setScalar(0.3 * outBack(u)) })) })
  if (tense) {
    void k.wait(land[15]!).then(() => k.near(wide ? 1.05 : 1.04, 1.1, 0, k.h * 0.42, inOutSine))
    k.at(land[17]! - 0.05, () => k.sfx('heartbeat', { rate: 1.15 })); k.at(land[19]! + 0.1, () => k.sfx('heartbeat', { rate: 1.05, gain: 1.2 }))
    // Beide Türme fangen an zu schwanken, bevor die Entscheidung fällt
    const t0 = land[16]!, long = land[19]! + 0.54 - t0
    k.at(t0, () => { void k.track(k.tween(long, (u) => { const s = u * long; for (const p of BOTH) towers[p].teeter = 0.13 * smooth(0, 1, u) * Math.sin(s * 9 + p * 2); tape?.u('uShake', 0.5 * u) })) })
  }

  let broken = false
  const breakThrough = async (p: Player) => {
    broken = true
    const w = towers[p], q = towers[other(p)], at = w.top(21)
    k.verdict(p, k.pointText(p, line.points[p]))
    k.pow({ pos: at.clone().addScaledVector(k.board.out, -0.5), quat: k.stand(0, foot, 0, unit).facing(0, 0).quat, scale: 1 }, wide ? 1.15 : 1)
    k.hitAt(at, 0.45, 0.3)
    if (tape && mark) {
      tape.u('uX', w.base.x); tape.u('uShake', 0)
      void k.track(k.tween(0.75, (u) => { tape.u('uOpen', Math.max(0.001, u)); mark.position.addScaledVector(k.board.up, -0.05 * u); mark.rotateZ(0.03); mark.scale.setScalar(0.3 * (1 - inCubic(u))) }).then(() => { mark.visible = tape.mesh.visible = false }))
    }
    w.whirl = 3.2; w.teeter = 0; void k.track(k.tween(0.8, (u) => { w.whirl = lerp(3.2, 0.7, u) }))
    // Der andere taumelt noch einen Moment, dann sackt er zusammen
    void k.track(k.tween(0.34, (u) => { q.teeter = Math.sin(u * 11) * 0.34 * (0.4 + u) })).then(() => crumble(k, cards[other(p)], q))
    await k.stop(0.09)
  }
  await Promise.all(BOTH.flatMap((p) => Array.from({ length: cards[p].length }, (_, i) => {
    const c = cards[p][cards[p].length - 1 - i]!, slow = tense && i >= 17 && i <= 20, dur = slow ? 0.36 : 0.24
    return k.go(c, () => towers[p].pose(i), { delay: Math.max(0, land[i]! - dur), dur, ease: slow ? inCubic : inQuad, arc: wide ? 0.9 + i * gap * 0.5 : 0.35 + i * gap * 0.3, bend: 0.5 }).then(() => {
      const w = towers[p]; k.follow(c, () => w.pose(i)); c.bend(0); c.u.uTone.value = k.lit(w.pose(i).pos); w.wob = Math.min(1, w.wob + (slow ? 0.9 : 0.35))
      k.counters[p].set(i + 1, slow ? 0.26 : 0.1)
      k.sfx('countTick', { rate: tone(Math.floor(i * 0.62)), pan: sideOf(p) * 0.4, gain: slow ? 1.2 : 0.75 })
      if (slow) k.sfx('cardLand', { gain: 0.7, pan: sideOf(p) * 0.4 })
      if (i === 20 && line.points[p] > 0) void k.track(breakThrough(p))
    })
  })))
  k.numbers(line.value)
  if (!broken) {
    if (win !== null) await breakThrough(win)
    else {
      await k.wait(0.45)
      k.verdict(null, '*Pari!* Gleich viele Karten, kein Punkt')
      for (const p of BOTH) { towers[p].wob = 1; towers[p].whirl = 0.1; towers[p].teeter = 0 }
      if (tape && mark) void k.track(k.tween(0.5, (u) => { tape.u('uShake', 0); tape.u('uShow', 1 - inCubic(u)); mark.scale.setScalar(0.3 * (1 - u)) }))
      await k.wait(0.55)
    }
  }
  for (const p of BOTH) if (line.points[p]) { await k.wait(0.1); void k.award(p, towers[p].top(line.value[p]), line.points[p]) }
  await k.wait(win === null ? 0.1 : 0.5)
  if (tense) void k.near(1, 0.5)
  off(); tape?.dispose(); mark?.removeFromParent()
}
/** Der niedrigere Turm sackt in sich zusammen. Nur die oberste Karte überschlägt sich, die anderen hätten dafür keinen Platz. Ihr Bogen ist so hoch wie sie lang ist, so bleibt sie dabei über der nächsten */
function crumble(k: Kit, cards: CardView[], w: Tower) {
  const n = cards.length
  k.sfx('wood', { gain: 0.8 }); for (let i = 0; i < 5; i++) k.at(0.1 + i * 0.07, () => k.sfx('cardLand', { gain: 0.7 - i * 0.08, rate: 0.9 + i * 0.06, pan: sideOf(w.p) * 0.5 }))
  cards.forEach((c, j) => {
    const i = n - 1 - j, a = rnd(0, Math.PI * 2), r = rnd(0.05, 0.62), y = c.root.position.y, dur = 0.16 + 0.36 * Math.sqrt(y / 3)
    const top = i === n - 1, to = pose(w.base.x + Math.cos(a) * r, rest + i * 0.017, w.base.z + Math.sin(a) * r * 0.8 - 0.1, { yaw: rnd(-3, 3), pitch: rnd(-0.03, 0.03), roll: rnd(-0.04, 0.04), scale: w.size })
    void k.track(k.go(c, to, { delay: rnd(0, 0.05) + i * 0.005, dur, ease: inQuad, arc: top ? 1.62 * w.size : 0, flip: top ? 1 : 0, bend: rnd(-0.5, 0.5), each: (t) => { c.u.uTone.value = LIT * (1 - 0.5 * t) } }).then(() => { c.bend(0) }))
  })
  k.at(0.26, () => { k.hitAt(w.base, 0.4, 0.14); k.dust(w.base, 9, 1.05, 0.3) })
}

// ---------- ORI: die Waage ----------
/** So weit lehnen sich die Karten in der Schale zurück */
const LEAN = 0.1
/** Fächer in der Waagschale, gemessen vom Haken der Schale. Jede Karte steckt ganz vor den Stangen und berührt das Blech höchstens mit einer Ecke */
export function bowlFan(n: number, size: number): { x: number; y: number; z: number; a: number }[] {
  const step = n > 1 ? Math.min(0.2, 1 / (n - 1)) : 0, half = 0.81 * size, up = half + 0.1
  const list = Array.from({ length: n }, (_, i) => { const a = (i - (n - 1) / 2) * step; return { x: Math.sin(a) * up, y: Math.cos(a) * up * Math.cos(LEAN), z: 0.16 - Math.cos(a) * up * Math.sin(LEAN) + half * Math.sin(LEAN) + i * 0.014, a } })
  // Die tiefste Ecke bestimmt, wie hoch der ganze Fächer steckt
  let low = 0
  for (const c of list) for (const s of [-0.5, 0.5]) {
    const x = c.x - Math.sin(c.a) * half + Math.cos(c.a) * s * size, v = -Math.cos(c.a) * half - Math.sin(c.a) * s * size
    low = Math.max(low, bowlAt(Math.hypot(x, c.z - v * Math.sin(LEAN))) + 0.02 - c.y - v * Math.cos(LEAN))
  }
  return list.map((c) => ({ ...c, y: c.y + low - SCALES.drop }))
}
export const ori: Act = async (k, line) => {
  const cards = both((p) => k.cardsOf(line.cards[p])), all = [...cards[0], ...cards[1]], { wide, ui } = k, win = winnerOf(line)
  const arm = wide ? 1.7 : 1.24, high = ui.foot - ui.top - (wide ? 4 : 0), view = wide ? 24 : 20, bal = new Balance(arm), size = wide ? 0.62 : 0.56, sent = new Set<CardView>()
  const stand = k.stand(0, ui.foot - (wide ? 4 : 22), view, Math.min(high / (4.15 * 0.95), (k.w - 14) / (2 * (arm + 1.02))), SCALES.foot * 1.15)
  bal.shift.copy(stand.shift)
  // Alles außer den Ori fliegt vom Tisch, bevor die Waage aufklappt
  void k.clearStage(all, { dur: 0.28, step: 0.003 }); k.sfx('whoosh', { gain: 0.7 })
  all.forEach((c, i) => {
    if (c.root.position.y < -10) k.fresh(c, pose(sideOf(i < cards[0].length ? 0 : 1) * 4, 1, 0.6))
    // Sie warten über den Schalen auf ihren Auftritt, vor dem Balken und unter dem Schild
    const p: Player = i < cards[0].length ? 0 : 1, j = p === 0 ? i : i - cards[0].length, n = cards[p].length, u = j - (n - 1) / 2, step = Math.min(0.24, 1.5 / Math.max(1, n - 1))
    void k.go(c, stand.facing(sideOf(p) * arm + u * step, 3.55 - size * 0.81 - Math.abs(u) * step * 0.1, 0.45 + j * 0.02, { scale: size, roll: -u * step * 0.3 }), { delay: i * 0.006, dur: 0.34, ease: outCubic, each: (t) => { c.u.uTone.value = lerp(c.u.uTone.value, LIT, t) } })
  })
  void k.announce('Ori', 'Wer hat mehr Münzen?', NIGHT)
  k.numbers([0, 0])
  // Die Waage schießt aus ihrem Fuß hoch wie im Aufklappbuch und setzt schwer auf. Hinter den wartenden Karten, sie streift keine
  k.set.add(bal.group); stand.put(bal.group); bal.group.visible = false
  const off = k.onTick((dt) => { bal.update(dt) })
  await k.wait(0.28)
  bal.group.visible = true
  await k.tween(0.34, (t) => { stand.put(bal.group).scale.multiplyScalar(Math.max(0.001, outBack(t))) })
  k.sfx('stamp', { gain: 0.6, rate: 1.2 }); bal.push(0.9); k.hitAt(stand.foot, 0.5, 0.22); k.dust(stand.foot, 8, 1.1, 0.2)

  const lift: Pair<number> = [0, 0], fans = both((p) => bowlFan(cards[p].length, size)), upright = view * Math.PI / 180 - LEAN
  const slot = (p: Player, i: number) => () => {
    const pan = bal.pans[p], f = fans[p][i]!, w = pan.rotation.z, y = f.y + lift[p] * (1 + 0.4 * Math.sin(i * 2.1))
    return stand.facing(pan.position.x + f.x * Math.cos(w) - y * Math.sin(w), pan.position.y + f.x * Math.sin(w) + y * Math.cos(w), f.z, { tilt: upright, roll: w - f.a + lift[p] * Math.sin(i * 5.3) * 0.5, scale: size })
  }
  // Abwechselnd in die Schalen, bei jeder Karte schwingt der Balken
  const order: [Player, number][] = []
  for (let i = 0; i < Math.max(cards[0].length, cards[1].length); i++) for (const p of [1, 0] as const) if (i < cards[p].length) order.push([p, i])
  const have: Pair<number> = [0, 0], beat = Math.min(0.1, 0.7 / Math.max(1, order.length))
  await Promise.all(order.map(([p, i], j) => {
    const last = j === order.length - 1, c = cards[p][i]!, f = slot(p, i), delay = j * beat + (last ? 0.12 : 0)
    return k.at(delay, () => { sent.add(c) }).then(() => k.go(c, f, { dur: 0.32, ease: inQuad, arc: 0.3 })).then(() => {
      k.follow(c, f); have[p]++; k.counters[p].set(have[p], 0.2)
      bal.push(sideOf(p) * 0.85); bal.tip(clamp((have[1] - have[0]) * 0.07, -0.2, 0.2))
      k.sfx('coin', { rate: 0.8 + have[p] * 0.06, pan: sideOf(p) * 0.5 }); k.sfx('countTick', { rate: tone(j), gain: 0.7 })
    })
  }))
  k.numbers(line.value)
  // Die Waage zögert: erst zur falschen Seite, dann zurück in die Mitte
  const s = win === null ? 1 : sideOf(win), at = V()
  k.sfx('drumroll', { rate: 1.5, gain: 0.8 }); void k.near(wide ? 1.05 : 1.04, 0.8, 0, k.h * 0.55)
  bal.tip(-s * 0.13); await k.wait(0.28); bal.tip(s * 0.05); await k.wait(0.24); bal.tip(-s * 0.04); await k.wait(0.18)
  if (win !== null) {
    const lose = other(win), pan = () => stand.at(bal.pans[win].position.x, bal.pans[win].position.y - SCALES.drop + 0.3, 0.3)
    bal.tip(s * 0.37); bal.push(s * 3); k.sfx('scaleTip', { rate: 1.5, pan: s * 0.4 })
    await k.wait(0.12)
    at.copy(pan()); k.pow({ ...stand.facing(0, 0), pos: at.clone().addScaledVector(k.board.out, -0.5) }, wide ? 1.5 : 1.15)
    k.verdict(win, `Schwerer: ${k.pointText(win, line.points[win])}`); k.sfx('stamp', { gain: 0.8 })
    k.hitAt(stand.foot, 0.5, 0.3)
    // Die leichte Schale schnellt hoch, ihre Karten hüpfen
    void k.track(k.tween(0.5, (t) => { lift[lose] = 0.42 * Math.sin(Math.PI * Math.min(1, t * 1.05)) }).then(() => { lift[lose] = 0 }))
    cards[lose].forEach((c) => { void k.track(k.tween(0.4, (t) => { c.u.uTone.value = LIT * (1 - 0.5 * t) })) })
    await k.wait(0.2)
    void k.award(win, pan().addScaledVector(k.board.up, 0.7), line.points[win]); await k.wait(0.42)
  } else {
    bal.tip(0); k.verdict(null, '*Pari!* Die Waage steht still, kein Punkt')
    await k.wait(0.85)
  }
  void k.near(1, 0.5)
  // Waage und Karten bleiben stehen, die nächste Nummer holt sie ab
  leftover = { bal, off, stand }
}
let leftover: { bal: Balance; off: () => void; stand: Stand } | null = null
/** Waage wieder in ihren Fuß zurückfahren, falls sie noch steht */
export function foldBalance(k: Kit) {
  if (!leftover) return
  const { bal, off, stand } = leftover; leftover = null
  void k.track(k.tween(0.26, (t) => { stand.put(bal.group).scale.multiplyScalar(Math.max(0.001, 1 - t)); bal.group.visible = t < 0.96 }, inQuad).then(() => { off(); bal.group.removeFromParent() }))
}
/** Falls die Show zwischendrin endet */
export function resetActs() { leftover?.off(); leftover?.bal.group.removeFromParent(); leftover = null }

// ---------- SETTEBELLO: verdeckt im Verfolgerlicht ----------
export const settebello: Act = async (k, line) => {
  const owner = winnerOf(line), id = line.cards[0][0] ?? line.cards[1][0] ?? SETTEBELLO, card = k.card(id)!, { wide, ui } = k
  const tall = (ui.foot - ui.top) * (wide ? 0.74 : 0.8), stand = k.stand(0, ui.foot - (wide ? 24 : 8), 0, tall / 1.62), mid = 0.98, spot = new Spot(), rays = new Rays(owner === 1 ? CREAM : RED, owner === 1 ? RED : OCHRE), bright = 2.7
  spot.mesh.position.copy(k.board.ground(k.w / 2, ui.foot - 18, 0.006)); spot.mesh.scale.set(stand.size * 1.05, 1, stand.size * 0.62); k.set.add(spot.mesh, rays.group)
  rays.group.position.copy(stand.at(0, mid, 0)); rays.group.quaternion.copy(k.sign.group.quaternion)
  void k.announce('Settebello', 'Die goldene Sieben. Wer hat sie?', WINE)
  k.numbers(null); k.fx.world.mood(0.2, 0.4)
  // Alles stürzt in einem Wirbel zusammen, übrig bleibt eine verdeckte Karte
  foldBalance(k); k.sfx('whoosh')
  // Erst hüpfen alle aus den Schalen, auch die Sieben selbst, und die Waage verschwindet unter ihnen. Die vorderen zuerst, so springt keine durch die andere
  const hop = 0.8, C = stand.at(0, mid, 0), near = (c: CardView) => c.root.position.dot(k.board.out), swirl = [...k.seen].filter((c) => c !== card && c.root.position.y > -10).sort((a, b) => near(b) - near(a))
  swirl.forEach((c, i) => {
    const a = c.pose, r0 = Math.hypot(a.pos.x - C.x, a.pos.z - C.z), a0 = Math.atan2(a.pos.z - C.z, a.pos.x - C.x); k.halt(c); const run = k.run(c)
    void k.track(k.tween(0.4 + i * 0.01, (t) => {
      const e = inQuad(t), r = r0 * (1 - e), w = a0 + e * 5
      c.root.position.set(C.x + Math.cos(w) * r, lerp(a.pos.y, C.y, e), C.z + Math.sin(w) * r).addScaledVector(k.board.out, hop * Math.sin(Math.PI * outQuad(t))); c.root.quaternion.copy(a.quat).premultiply(new THREE.Quaternion().setFromAxisAngle(RY, -e * 5)); c.root.scale.setScalar(a.scale * (1 - e * 0.9))
    }).then(() => { if (k.run(c) === run) k.park(c) }))
  })
  if (card.root.position.y < -10) k.fresh(card, stand.facing(0, 3, 0, { down: true, scale: 0.4 }))
  await k.go(card, stand.facing(0, mid, 0, { down: true, scale: 0.4 }), { dur: 0.36, ease: inQuad, spin: 1, each: (t) => { card.root.position.addScaledVector(k.board.out, hop * Math.sin(Math.PI * outQuad(t))); spot.k = smooth(0.5, 1, t); card.u.uTone.value = lerp(LIT, bright, t) } })
  k.sfx('stamp', { gain: 0.5, rate: 0.8 }); k.sfx('drumroll', { rate: 1.2 })
  void k.near(wide ? 1.08 : 1.07, 1.5, 0, k.h * 0.55, inOutSine)

  // Trommelwirbel: Die Karte wird hin und her gerissen, erst ruhig, dann immer hastiger
  const times = [0.2, 0.42, 0.61, 0.77, 0.9, 1, 1.08], all = 1.2, own = owner ?? 0
  await k.tween(all, (t) => {
    const s = t * all, n = times.filter((x) => s >= x).length, since = s - (times[n - 1] ?? 0), grow = outBack(clamp(s / 0.3))
    const side = n === 0 || n === times.length ? 0 : (n & 1 ? -sideOf(own) : sideOf(own)), kick = Math.exp(-since * 10)
    const q = stand.facing(side * 0.34 * (1 - kick), mid + Math.sin(s * 44) * 0.012 * t, 0, { down: true, roll: -side * 0.1 * (1 - kick), scale: lerp(0.4, 1, grow) * (1 - 0.06 * smooth(1.08, 1.2, s)) }), now = card.pose
    card.set({ pos: now.pos.lerp(q.pos, 0.4), quat: now.quat.slerp(q.quat, 0.4), scale: q.scale })
    spot.k = 1 - 0.35 * kick * (n ? 1 : 0)
  })

  // Aufdecken: ein Atemzug Stille, dann der Schlag
  const open = stand.facing(0, mid, 0.35, { scale: 1.06 }), from = card.pose, turn = new THREE.Quaternion()
  await k.wait(0.1)
  // Beim Wenden kommt sie dem Betrachter entgegen, sonst schnitte die hintere Kante in den Tisch
  await k.tween(0.2, (t) => { card.root.position.lerpVectors(from.pos, open.pos, t).addScaledVector(k.board.out, 0.6 * stand.size * Math.sin(Math.PI * t)); card.root.scale.setScalar(lerp(from.scale, open.scale, t)); card.root.quaternion.copy(open.quat).multiply(turn.setFromAxisAngle(RZ, Math.PI * (1 - t))) }, outQuad)
  // So groß, dass die Strahlen dem Gegner bis knapp unters Kinn reichen
  const at = stand.at(0, mid, 0), reach = (ui.foot - (wide ? 24 : 8) - tall * 0.6 - k.h * (wide ? 0.26 : 0.235)) / k.board.px(at) * 0.86, offRays = k.onTick((dt) => { rays.group.rotateZ(dt * 0.4) })
  void k.track(k.tween(0.34, (t) => { rays.group.scale.setScalar(Math.max(0.001, reach * lerp(outCubic(t), outBack(t), 0.4))); spot.k = Math.max(0, 1 - t * 5) }))
  k.sfx('settebelloHit', { gain: 0.8 }); k.hitAt(V(0, 0, 0), 0.6, 0.4); k.fx.world.mood(0.4, 0.15); void k.track(k.tween(0.15, (t) => { card.u.uTone.value = lerp(bright, LIT * 1.15, t) }))
  k.numbers(line.value)
  if (owner !== null) k.verdict(owner, `Die goldene Sieben: ${k.pointText(owner, line.points[owner])}`, true); else k.verdict(null, 'Niemand hat das Settebello')
  await k.stop(0.12)
  await k.wait(0.26)
  const s = owner === null ? 0 : sideOf(owner)
  void k.go(card, stand.facing(s * 0.2, mid + 0.03, 0.35, { roll: -s * 0.07, scale: 1 }), { dur: 0.34, ease: outCubic })
  if (owner !== null) void k.award(owner, stand.at(s * 0.3, 1.3, 0.6), line.points[owner])
  await k.wait(0.44)
  void k.near(1, 0.5); k.fx.world.mood(DUSK, 0.4)
  void k.track(k.tween(0.26, (t) => { rays.group.scale.setScalar(Math.max(0.001, reach * (1 - inCubic(t)))) }).then(() => { offRays(); rays.group.removeFromParent(); spot.dispose() }))
}

// ---------- PRIMIERA: Duell je Farbe ----------
export const primiera: Act = async (k, line) => {
  const { wide, ui } = k, win = winnerOf(line), high = ui.foot - ui.top, stand = k.stand(0, ui.foot, 0, wide ? high / 3.85 : Math.min(high / 3.72, k.w / 4.25))
  const size = wide ? 0.58 : 0.5, step = wide ? 0.68 : 0.53, rowY = size * 0.81 + 0.3, big = wide ? 1.24 : 1.22, up = wide ? 2.75 : 2.62, bigX = wide ? 1.05 : 0.95, dim = LIT * 0.5
  const bySuit = both((p) => SUITS.map((s) => line.cards[p].find((id) => suitOf(id) === s)))
  void k.announce('Primiera', 'Beste Karte je Farbe, die *7* zählt am meisten', VELVET)
  foldBalance(k); void k.clearStage([], { dur: 0.32 }); k.numbers([0, 0])
  const tags: Counter[] = [], sum: Pair<number> = [0, 0], placed: Pair<CardView[]> = [[], []]
  const offTags = k.onTick((dt) => { for (const t of tags) t.tick(dt) })
  const slotAt = (p: Player, j: number, o: { scale?: number; roll?: number; y?: number } = {}) => stand.facing(sideOf(p) * (wide ? 1.5 : 1.06) + (j - 1.5) * step, rowY + (o.y ?? 0), 0.06 + j * 0.004, { scale: o.scale ?? size, roll: o.roll })
  await k.wait(0.24)
  // Die letzte Farbe entscheidet: Sie bekommt mehr Zeit
  const starts = [0, 0.86, 1.46, 2.06]
  // Werte des vorigen Paars, solange es noch oben steht: Sie weichen, damit nie zwei Zahlen übereinander liegen
  const hangs: THREE.Group[][] = SUITS.map(() => []), landed = SUITS.map(() => false)
  await Promise.all(SUITS.map(async (_, j) => {
    if (starts[j]) await k.wait(starts[j]!)
    hangs.forEach((g, i) => { if (i < j && !landed[i]) for (const x of g) x.visible = false })
    const id = both((p) => bySuit[p][j]), val = both((p) => (id[p] === undefined ? 0 : PRIMIERA[rankOf(id[p]!)])), final = j === 3
    const pair = both((p) => (id[p] === undefined ? null : k.card(id[p]!) ?? null)), long = j === 0 ? 0.14 : final ? 0.26 : 0
    if (!pair[0] && !pair[1]) return
    k.sfx('cardFlick', { gain: 1.2 }); k.sfx('whoosh', { gain: 0.35, rate: 1.5 })
    // Beide treten an, jede mit ihrem Wert
    await Promise.all(BOTH.map(async (p) => {
      const c = pair[p]; if (!c) return
      const s = sideOf(p), tag = new Counter(p === 0 ? 'creme' : 'rot')
      tag.scaleTo(0.001); tag.set(val[p]); tag.group.visible = true; tags.push(tag)
      const hang = new THREE.Group(); hang.rotation.x = -Math.PI / 2; hang.position.set(0, 0.1, 0.86); hang.add(tag.group); hang.name = 'wert'; c.root.add(hang); hangs[j]!.push(hang)
      k.fresh(c, stand.facing(s * 3.6, up + 0.2, 0.4, { roll: -s * 0.9, scale: big }))
      await k.go(c, stand.facing(s * bigX, up, 0.25, { scale: big, roll: s * 0.04 }), { dur: 0.22, ease: outCubic })
      tag.scaleTo(0.42); tag.hit(0.7)
    }))
    k.sfx('countTick', { rate: tone(j * 2) }); if (final) k.sfx('heartbeat', { gain: 1.1 })
    await k.wait(0.1 + long)
    // Zusammenstoß
    const better: Player | null = val[0] === val[1] ? null : val[0] > val[1] ? 0 : 1
    if (pair[0] && pair[1]) {
      // Kurz ausholen, dann krachen sie aneinander
      await Promise.all(BOTH.map((p) => k.go(pair[p]!, stand.facing(sideOf(p) * (bigX + 0.14), up, 0.25, { scale: big, roll: sideOf(p) * 0.1 }), { dur: 0.09, ease: outQuad })))
      await Promise.all(BOTH.map((p) => k.go(pair[p]!, stand.facing(sideOf(p) * 0.6 * big / 1.22, up, 0.25, { scale: big, roll: -sideOf(p) * 0.12 }), { dur: 0.08, ease: inQuad })))
      k.sfx('blade', { gain: 0.45, rate: 1 + j * 0.06 }); k.sfx('cardLand', { gain: 0.9 }); k.fx.stage.rig.shake(k.fast ? 0 : 0.18)
      k.pow(stand.facing(0, up + 0.1, 0.7), stand.size * (final ? 0.95 : 0.6), 0.26, true)
      await k.stop(0.045)
    }
    await Promise.all(BOTH.map((p) => {
      const c = pair[p]; if (!c) return Promise.resolve()
      const s = sideOf(p), won = better === p, lost = better !== null && !won
      if (won) tags.find((t) => t.group.parent?.parent === c.root)?.hit(0.45)
      return k.go(c, stand.facing(s * (won ? bigX * 0.9 : bigX * 1.1), up + (won ? 0.05 : -0.1), won ? 0.45 : 0.1, { scale: big * (won ? 1.06 : 0.9), roll: lost ? -s * 0.22 : 0 }), { dur: 0.14, ease: outCubic, each: (t) => { if (lost) c.u.uTone.value = lerp(LIT, dim, t) } })
    }))
    await k.wait(0.04 + long * 0.7)
    // In die eigene Reihe, Werte zählen zusammen
    await Promise.all(BOTH.map(async (p) => {
      const c = pair[p]; if (!c) return
      placed[p].push(c)
      await k.go(c, slotAt(p, j), { dur: 0.26, ease: inOutCubic, arc: 0.2, each: (t) => { c.u.uTone.value = lerp(c.u.uTone.value, LIT, t) } })
      sum[p] += val[p]; k.counters[p].set(sum[p], 0.24); k.sfx('countTick', { rate: tone(4 + j * 2 + p), pan: sideOf(p) * 0.4 })
    }))
    landed[j] = true; for (const x of hangs[j]!) x.visible = true
  }))
  k.numbers(line.value)
  // Stille, zwei Herzschläge, dann steigt eine Reihe auf und die andere fällt um
  k.sfx('heartbeat', { gain: 1.1 }); k.fx.world.mood(0.3, 0.25); await k.wait(0.38)
  const short = both((p) => bySuit[p].some((id) => id === undefined)), of = (c: CardView) => SUITS.indexOf(suitOf(c.id))
  const rise = (p: Player) => placed[p].forEach((c, i) => { void k.track(k.go(c, stand.facing(sideOf(p) * 0.32 + (of(c) - 1.5) * step * 1.5, up - 0.2, 0.3 + i * 0.02, { scale: size * 1.7, roll: (1.5 - of(c)) * 0.07 }), { delay: i * 0.04, dur: 0.3, ease: outBack })) })
  const slump = (p: Player) => placed[p].forEach((c, i) => { void k.track(k.go(c, slotAt(p, of(c), { scale: size * 0.94, y: -0.12, roll: rnd(-0.3, 0.3) }), { delay: i * 0.04, dur: 0.28, ease: inOutCubic, each: (t) => { c.u.uTone.value = LIT * (1 - 0.55 * t) } })) })
  if (win !== null) {
    const lose = other(win); rise(win); slump(lose)
    await k.wait(0.16); k.fx.world.mood(DUSK, 0.2)
    k.verdict(win, short[lose] && !short[win] ? `${k.dative(lose)} fehlt eine Farbe: ${k.pointText(win, line.points[win])}` : `${line.value[win]} schlägt ${line.value[lose]}: ${k.pointText(win, line.points[win])}`, true)
    const at = stand.facing(sideOf(win) * 0.32, up - 0.2, -0.2); k.pow(stand.facing(sideOf(win) * 0.32, up - 0.55, -0.2), stand.size * (wide ? 1.9 : 1.55), 0.5); k.hitAt(V(sideOf(win), 0, 0), 0.5, 0.32); k.sfx('stamp', { gain: 0.8 })
    await k.wait(0.24); void k.award(win, at.pos.clone().addScaledVector(k.board.out, 1), line.points[win]); await k.wait(0.48)
  } else { k.fx.world.mood(DUSK, 0.2); k.verdict(null, short[0] && short[1] ? 'Beiden fehlt eine Farbe: kein Punkt' : '*Pari!* Gleiche Summe, kein Punkt'); await k.wait(0.85) }
  offTags()
  for (const p of BOTH) for (const c of placed[p]) stripTag(c)
}
/** Wertziffern von der Karte nehmen */
export function stripTag(c: CardView) { for (const o of [...c.root.children]) if (o.name === 'wert') c.root.remove(o) }

// ---------- SCOPE: jede knallt wie ein Stempel auf den Tisch ----------
export const scope: Act = async (k, line) => {
  const { wide, ui } = k, cards = both((p) => k.cardsOf(line.cards[p])), total = cards[0].length + cards[1].length, cx = k.w / 2, win = winnerOf(line)
  const top = k.board.ground(cx, ui.top + 34).z, low = k.board.ground(cx, ui.foot - 30).z, midZ = (top + low) / 2, unit = k.board.px(V(0, 0, midZ)), X = (wide ? Math.min(150, k.h * 0.2) : k.w * 0.25) / unit, size = (wide ? k.h * 0.13 : Math.min(k.w * 0.235, k.h * 0.108)) / unit
  foldBalance(k); void k.clearStage([], { dur: 0.32 })
  void k.announce('Scope', 'Jede Scopa ein Punkt', PETROL); k.numbers([0, 0])
  await k.wait(0.28)
  const order: [Player, number][] = []
  for (let i = 0; i < Math.max(cards[0].length, cards[1].length); i++) for (const p of [1, 0] as const) if (i < cards[p].length) order.push([p, i])
  const beat = clamp(1.7 / total, 0.18, 0.36), have: Pair<number> = [0, 0]
  await Promise.all(order.map(async ([p, i], j) => {
    const c = cards[p][i]!, n = cards[p].length, dz = n > 1 ? Math.min(0.8 * size, (low - top - size) / (n - 1)) : 0, s = sideOf(p)
    const to = pose(s * X + ((i % 2) - 0.5) * 0.07, 0.07 + i * 0.02, midZ + (i - (n - 1) / 2) * dz, { yaw: Math.PI / 2 + rnd(-0.09, 0.09), scale: size })
    if (j) await k.wait(j * beat)
    k.fresh(c, { pos: V(s * (X + 1.6), 5, to.pos.z + 3), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.9, s * 1.9, 0.5 * s)), scale: size * 1.5 })
    k.sfx('cardFlick')
    await k.go(c, to, { dur: 0.25, ease: inCubic, bend: 0.7 })
    c.bend(0)
    k.sfx('stamp', { gain: 0.85, rate: 1 + j * 0.03, pan: s * 0.3 })
    have[p]++; k.counters[p].set(have[p], 0.36)
    k.hitAt(to.pos, 0.5, 0.24)
    k.pow(pose(to.pos.x, 0.012, to.pos.z), size * 1.5, 0.4)
    // Nachfedern
    void k.track(k.tween(0.24, (t) => { c.root.position.y = to.pos.y + Math.abs(Math.sin(t * Math.PI * 2)) * 0.09 * (1 - t) }))
    void k.award(p, to.pos.clone().add(V(0, 0.3, 0)), 1)
  }))
  k.numbers(line.value)
  const [a, b] = line.points
  await k.wait(0.1)
  k.verdict(win, a && b ? `*${a}* für ${k.whom(0)}, *${b}* für ${k.whom(1)}` : k.pointText(a ? 0 : 1, a || b))
  await k.wait(0.5)
}

// ---------- Varianten ----------
/** Karten einer Seite treten in einer Reihe an, danach das Ergebnis */
async function parade(k: Kit, line: ScoreLine, title: string, sub: string, done: (p: Player) => string) {
  const { wide, ui } = k, stand = k.stand(0, ui.foot - 30, 0, (ui.foot - ui.top) / 3.2), rows = BOTH.filter((p) => line.cards[p].length), room0 = (k.w * (wide ? 0.42 : 0.94)) / (stand.size * k.board.px(stand.base))
  foldBalance(k); void k.clearStage([], { dur: 0.32 })
  void k.announce(title, sub, NIGHT); k.numbers([0, 0])
  await k.wait(0.36)
  await Promise.all(rows.map((p) => {
    const cards = k.cardsOf(line.cards[p]), n = cards.length, two = rows.length > 1, room = two ? room0 * 0.48 : room0, size = two ? (wide ? 0.9 : 0.66) : wide ? 1.4 : 1.15
    const dx = n > 1 ? Math.min(size * 1.06, (room - size) / (n - 1)) : 0, x0 = two ? sideOf(p) * room0 * 0.26 : 0
    return Promise.all(cards.map((c, i) => {
      const u = i - (n - 1) / 2, a = n > 1 ? (u / n) * 0.3 : 0
      k.fresh(c, stand.facing(x0 + sideOf(p) * 5, 2.6, 0.6, { roll: -1.2, scale: size }))
      return k.go(c, stand.facing(x0 + u * dx, 1.3 - Math.abs(u) * 0.05, i * 0.03, { roll: -a, scale: size }), { delay: i * 0.095, dur: 0.3, ease: outBack }).then(() => {
        k.sfx('countTick', { rate: tone(i + 2) }); k.sfx('coin', { rate: 0.9 + i * 0.05, gain: 0.7 }); k.counters[p].set(Math.min(i + 1, line.value[p]), 0.24)
      })
    }))
  }))
  k.numbers(line.value)
  const win = winnerOf(line), paid = BOTH.filter((p) => line.points[p])
  await k.wait(0.12); k.hitAt(V(), 0.45, 0.24)
  if (win !== null) { k.pow(stand.facing(rows.length > 1 ? sideOf(win) * room0 * 0.26 : 0, 1.3, -0.3), stand.size * 1.6); k.verdict(win, done(win)); await k.wait(0.2) } else k.verdict(null, '*Pari!* Kein Punkt')
  for (const p of paid) void k.award(p, stand.at(paid.length > 1 ? sideOf(p) * 1.1 : 0, 1.6, 0.6), line.points[p], Math.min(0.12, 0.7 / line.points[p]))
  await k.wait(paid.length ? 0.75 : 0.5)
}
export const napola: Act = (k, line) => (line.value[0] || line.value[1] ? parade(k, line, 'Napola', 'Ori in Folge ab dem Ass', (p) => `Lückenlose Folge: ${k.pointText(p, line.points[p])}`) : Promise.resolve())
export const reBello: Act = (k, line) => (line.value[0] || line.value[1] ? (k.at(0.62, () => k.sfx('royal', { gain: 0.8 })), parade(k, line, 'Re Bello', 'Der König der Ori', (p) => k.pointText(p, line.points[p]))) : Promise.resolve())
