import * as THREE from 'three'
import type { CardView, Pose } from '../cards/card.ts'
import { rest } from '../cards/layout.ts'
import { inCubic, inOutCubic, outBack, outCubic, outElastic, outQuad } from '../core/ease.ts'
import { clamp, lerp, reducedMotion, rnd, smooth } from '../core/util.ts'
import { rankOf, suitOf, type Player } from '../game/types.ts'
import type { Fx, Take } from './context.ts'
import { GOLD, keepExposed, swarm, TINT, toPile } from './capture/flight.ts'
import { blink, hitStop, hop, Pane, seat, slam, UP, vec } from './capture/parts.ts'
import { HandShadow } from './capture/hand.ts'
import { Ribbon } from './capture/ribbon.ts'
import { warmCapture } from './capture/warm.ts'
import { ring } from './particles.ts'

export { toPile, warmCapture }

const flatten = (p: Pose, yaw = 0): Pose => ({ pos: p.pos.clone(), quat: new THREE.Quaternion().setFromAxisAngle(UP, yaw), scale: p.scale })

/** Gespielte Karte holt aus, steigt und schlägt mit voller Wucht auf `to`. Der Computer zeigt seine Karte dabei früh und kurz ruhig her. */
async function strike(fx: Fx, card: CardView, to: Pose, player: Player, power: number) {
  const { clock } = fx, from = card.pose, foe = player === 1, up = from.pos.clone()
  card.halt(); fx.audio.play('cardLift', { gain: 0.5 })
  if (foe) {
    // Aufdecken: Karte steigt aus der Hand, dreht sich zum Betrachter und steht einen Moment still
    const pane = new Pane(fx, vec(lerp(from.pos.x, to.pos.x, 0.45), 1.5, Math.max(lerp(-2.2, -9, fx.layout.wide), lerp(from.pos.z, to.pos.z, lerp(0.52, 0.66, fx.layout.wide))))), show = pane.pose(0, 0, 0, { turn: 0.05, lean: -0.1, scale: 1.1 }), near = pane.pose(0, 0.06, 0.15, { turn: -0.02, lean: -0.2, scale: 1.17 })
    await card.fly(show, { dur: 0.23, ease: outCubic, bend: -0.5 })
    await card.fly(near, { dur: 0.13, ease: outQuad })
    up.copy(near.pos)
  } else {
    // Anlauf: kurz zurück zum Spieler, Oberkante hoch
    const back: Pose = { pos: from.pos.clone().add(vec(0, 0.3, 0.3)), quat: from.quat.clone().multiply(new THREE.Quaternion().setFromAxisAngle(vec(1, 0, 0), 0.16)), scale: from.scale * 1.03 }
    await card.fly(back, { dur: 0.1, ease: outQuad })
    up.copy(back.pos)
  }
  const a = card.pose, way = to.pos.clone().sub(up), high = 1.5 + 0.8 * power
  const curve = new THREE.CubicBezierCurve3(up, up.clone().addScaledVector(way, 0.25).addScaledVector(UP, foe ? 0.9 : high), to.pos.clone().addScaledVector(way, -0.12).setY(to.pos.y + high + 0.7), to.pos)
  const tip = new THREE.Quaternion(), side = vec(1, 0, 0)
  fx.audio.play('cardFlick', { gain: 0.55, delay: 0.05 })
  await clock.tween(foe ? 0.2 : 0.27, (t) => {
    const e = 0.35 * t + 0.65 * t * t * t
    curve.getPoint(e, card.root.position)
    card.root.quaternion.slerpQuaternions(a.quat, to.quat, smooth(0.15, 0.95, e)).multiply(tip.setFromAxisAngle(side, -0.3 * Math.sin(Math.PI * clamp(e * 1.02))))
    card.root.scale.setScalar(lerp(a.scale, to.scale, smooth(0.5, 1, e)) * (1 + 0.22 * Math.sin(Math.PI * e)))
    card.bend(-0.7 * Math.sin(Math.PI * smooth(0.1, 1, e)))
  })
  card.set(to)
  // Nachzittern der Karte
  void clock.tween(0.32, (t) => card.bend(0.55 * power * (1 - outElastic(t)))).then(() => card.bend(0))
}

/** Alles, was nicht zum Stich gehört, tritt zurück, damit Fächer und Summe frei stehen */
function hush(fx: Fx, except: CardView[]) {
  // Offene Tischkarten liegen genau unter der Summe und gehen fast aus, Hand und Stapel nur halb
  const flat = vec(0, 0, 0), open = (c: CardView) => c.root.position.y < 0.4 && flat.set(0, 1, 0).applyQuaternion(c.root.quaternion).y > 0.95
  const others = fx.cards.filter((c) => !except.includes(c) && c.root.position.y > -1).map((c) => ({ u: c.u.uTone, was: c.u.uTone.value, low: open(c) ? 0.16 : 0.42 }))
  const to = (dur: number, dark: (t: number) => number) => fx.clock.tween(dur, (t) => { for (const o of others) o.u.value = o.was * lerp(1, o.low, dark(t)) })
  void to(0.25, (t) => t)
  return (dur = 0.3) => { void to(dur, (t) => 1 - t) }
}
/** Rand leuchtet auf und klingt auf einen Rest ab */
const glimmer = (fx: Fx, c: CardView, color: THREE.Color, peak: number, restAt: number, dur = 0.4) => fx.clock.tween(dur, (t) => { const k = lerp(peak, restAt, outCubic(t)); c.u.uRim.value.copy(color).multiplyScalar(k) })

/** Stich (Stufe 3): Karte schlägt ein, alles steigt zum Fächer, zählt sich zusammen, klappt zum Päckchen und fliegt in den Stapel. */
export async function capture(fx: Fx, take: Take): Promise<void> {
  if (!take.taken.length) return toPile(fx, take)
  if (reducedMotion()) return calmCapture(fx, take)
  warmCapture(fx)
  const all = [...take.taken, take.card], unexpose = keepExposed(fx, all)
  try { await (take.taken.length === 1 ? twins(fx, take) : fan(fx, take)) } finally {
    fx.clock.scale = 1; unexpose()
    all.forEach((c, i) => { seat(c); c.u.uRim.value.setRGB(0, 0, 0); c.u.uGold.value = 0; c.bend(0); c.set(take.toPile[i]!) })
  }
}

/** Paar: Karte klatscht auf ihren Zwilling, beide steigen auf, drehen sich umeinander und verschwinden im Stapel */
async function twins(fx: Fx, take: Take) {
  const { clock } = fx, { card, player } = take, mate = take.taken[0]!, suit = suitOf(card.id), foe = player === 1, rank = rankOf(card.id)
  const power = clamp(0.42 + rank * 0.03), base = flatten(mate.pose), at = mate.root.position.clone()
  void clock.wait(foe ? 0.32 : 0.06).then(() => glimmer(fx, mate, GOLD, 0.25, 0.08, 0.3))
  await strike(fx, card, { pos: base.pos.clone().add(vec(0.05, 0.02, 0.06)), quat: new THREE.Quaternion().setFromAxisAngle(UP, -0.14), scale: base.scale }, player, power)
  slam(fx, at, suit, power); hop(fx, at, 0.7 + power, take.taken.concat(card))
  await hitStop(fx, 0.055, 0.08)
  // Aufsteigen: nebeneinander, leicht zueinander geneigt
  const spot = vec(clamp(at.x, -0.9, 0.9) * 0.6, 1.9, lerp(at.z, 0.7, 0.7)), pane = new Pane(fx, spot), s = lerp(1.18, 1.3, fx.layout.wide), half = 0.55 * s
  fx.audio.play('whoosh', { gain: 0.3, rate: 1.3 })
  const warm = TINT[suit]
  void glimmer(fx, card, warm, 0.3, 0.07); void glimmer(fx, mate, warm, 0.3, 0.07)
  const unhush = hush(fx, [card, mate])
  await Promise.all([
    mate.fly(pane.pose(-half, 0, 0, { turn: 0.07, swing: 0.14, lean: -0.17, scale: s }), { dur: 0.24, ease: outBack, bend: 0.4 }),
    card.fly(pane.pose(half, 0, 0.05, { turn: -0.07, swing: -0.14, lean: -0.17, scale: s }), { dur: 0.21, ease: outBack, bend: 0.4 }),
  ])
  for (const c of [mate, card]) if (suitOf(c.id) === 'ori') blink(fx, c, 0.5, 0.5, 10)
  fx.audio.play('sum', { gain: 0.5, rate: 1.25 })
  void ring(fx, pane.at(0, 0, 0.2), GOLD, { size: 1.5 * s, dur: 0.4, width: 0.08, intensity: 0.55, facing: true })
  await clock.wait(foe ? 0.3 : 0.15)
  fx.audio.play('whoosh', { gain: 0.5, rate: 1.05, delay: 0.05 }); unhush()
  await swarm(fx, [mate, card], take.toPile, { from: spot, radius: [half, 0], turns: 1, dur: 0.5, stagger: 0.05, lift: 0.9, color: warm })
}

/** Mehrere Karten: Fächer mit sichtbarer Summe */
async function fan(fx: Fx, take: Take) {
  const { clock, layout } = fx, { card, taken, player } = take, suit = suitOf(card.id), foe = player === 1, n = taken.length, wide = layout.wide
  const sum = taken.reduce((s, c) => s + rankOf(c.id), 0), rank = rankOf(card.id), adds = sum === rank
  const power = clamp(0.3 + 0.08 * n + 0.025 * Math.min(sum, 10))
  // Einschlag auf der Karte, die der Mitte aller genommenen am nächsten liegt
  const mid = taken.reduce((v, c) => v.add(c.root.position), vec(0, 0, 0)).divideScalar(n)
  const goal = [...taken].sort((a, b) => a.root.position.distanceToSquared(mid) - b.root.position.distanceToSquared(mid))[0]!, at = goal.root.position.clone().lerp(mid, 0.35)
  taken.forEach((c, i) => void clock.wait((foe ? 0.3 : 0.06) + i * 0.05).then(() => glimmer(fx, c, GOLD, 0.25, 0.08, 0.25)))
  await strike(fx, card, { pos: at.clone().setY(rest + 0.05), quat: new THREE.Quaternion().setFromAxisAngle(UP, rnd(-0.16, 0.16)), scale: 1.04 }, player, power)
  slam(fx, at, suit, power); hop(fx, at, 0.6 + power, [...taken, card])
  await hitStop(fx, 0.05 + 0.03 * power, 0.09)

  // Fächer: genommene Karten in Leserichtung, die gespielte als Ergebnis rechts außen
  const pane = new Pane(fx, vec(0, 2, lerp(0.45, 0.5, wide))), s = lerp(1, 1.22, wide) * (n > 5 ? 0.9 : 1), room = Math.min(pane.width * 0.93, 9) - 1.2 * s
  const last = n + 0.1, step = Math.min(s * 1.06, room / last), span = step * last
  const slots = [...taken, card].map((_, i) => {
    const x = (i === n ? last : i) * step - span / 2, k = x / Math.max(1, span / 2)
    return { x, y: -0.16 * k * k * Math.min(1.6, span / 3), turn: -0.085 * k * Math.min(1.5, span / 3), z: i * 0.03, scale: i === n ? s * 1.1 : s }
  })
  const all = [...taken, card], unhush = hush(fx, all)
  fx.audio.play('cardLift', { gain: 0.6 }); fx.audio.play('whoosh', { gain: 0.35, rate: 1.2 })
  const ups = all.map(async (c, i) => {
    const q = slots[i]!
    await clock.wait(i * 0.03)
    await c.fly(pane.pose(q.x, q.y, q.z, { turn: q.turn, lean: -0.17, scale: q.scale }), { dur: 0.3, ease: outBack, bend: 0.55 })
  })

  // Lichtfaden läuft mit dem Zählen von Karte zu Karte und zieht sich später mit dem Päckchen zusammen
  const thread = new Ribbon(fx, new THREE.Color('#e0a036'), 48, true), draw = { v: 0, a: 1 }, knots = all.map(() => vec(0, 0, 0)), curve = new THREE.CatmullRomCurve3(knots, false, 'centripetal'), local = vec(0, 0, 0)
  const stop = clock.onTick(() => {
    all.forEach((c, i) => { local.set(0, 0.05, 0.86); c.mesh.updateWorldMatrix(true, false); knots[i]!.copy(local).applyMatrix4(c.mesh.matrixWorld) })
    thread.points.forEach((p, i) => curve.getPoint(Math.min(draw.v, i / 47), p))
    thread.update(() => 0.085 * s, (k) => draw.a * smooth(0, 0.02, draw.v) * smooth(0, 0.03, k), (k) => 1 + 3.2 * Math.exp(-(((Math.min(draw.v, 1) * 1.25 - k) / 0.07) ** 2)))
  })
  await clock.wait(0.17)

  // Zählen
  const beat = clamp(0.34 / n, 0.045, 0.12), hold = foe ? 0.3 : 0.22, tail = beat * n
  if (!adds) void fx.labels.pop(rank === 1 ? 'Asso piglia tutto!' : `${rank}`, pane.at(0, -1.25 * s, 0.2), { kind: 'gold', dur: tail + hold - 0.24, rise: 0.05 })
  void clock.tween(tail + 0.04, (t) => { draw.v = t }, inOutCubic)
  for (let i = 0; i <= n; i++) {
    const c = all[i]!, q = slots[i]!, end = i === n
    if (adds && (n <= 5 || end)) void fx.labels.pop(end ? `= ${sum}` : i ? `+ ${rankOf(c.id)}` : `${rankOf(c.id)}`, pane.at(q.x, q.y - 0.81 * q.scale - 0.36, 0.1), { kind: end ? 'gold' : 'summe', dur: Math.max(0.1, (n - i) * beat + hold - 0.26), rise: 0 })
    fx.audio.play('sum', { gain: end ? 0.8 : 0.45, rate: end ? 1.5 : 1 + i * 0.09 })
    void glimmer(fx, c, end ? TINT[suit] : GOLD, end ? 0.5 : 0.3, 0.06, 0.35)
    void clock.tween(end ? 0.3 : 0.2, (t) => { const k = Math.sin(Math.PI * outCubic(t)); c.mesh.position.y = 0.2 * k; c.mesh.scale.setScalar(1 + (end ? 0.12 : 0.07) * k) })
    if (suitOf(c.id) === 'ori') blink(fx, c, 0.5, 0.55, 9)
    if (!end) await clock.wait(beat)
  }
  void ring(fx, pane.at(slots[n]!.x, slots[n]!.y, 0.1), TINT[suit], { size: 1.7 * s, dur: 0.42, width: 0.09, intensity: 0.6, facing: true })
  await Promise.all([clock.wait(hold), ...ups])

  // Päckchen: kurzer Zug nach außen, dann schnappt alles zusammen
  const shut = pane.pose(0, -0.05, 0, { turn: 0.04, lean: -0.17 })
  fx.audio.play('cardFlick', { gain: 0.6, rate: 0.95, delay: 0.09 })
  void clock.tween(0.14, (t) => { draw.a = 1 - smooth(0.6, 1, t) })
  await Promise.all(all.map((c, i) => c.fly({ pos: shut.pos.clone().addScaledVector(pane.out, i * 0.022), quat: shut.quat.clone().multiply(new THREE.Quaternion().setFromAxisAngle(UP, (i - n / 2) * 0.035)), scale: s * 0.95 }, { dur: 0.14, ease: inCubic, bend: -0.2 })))
  unhush(); stop(); thread.dispose()
  fx.audio.play('whoosh', { gain: 0.5, rate: 1.1 })
  await swarm(fx, all, take.toPile, { dur: 0.35, stagger: Math.min(0.022, 0.1 / n), turns: 1, radius: [0, 0.2], lift: 1, color: TINT[suit] })
}

/** Ruhige Fassung ohne Wucht und Drehung */
async function calmCapture(fx: Fx, take: Take) {
  const { card, taken } = take, pane = new Pane(fx, vec(0, 1.4, -0.2)), all = [...taken, card], n = all.length, sum = taken.reduce((s, c) => s + rankOf(c.id), 0)
  const step = Math.min(1.08, (Math.min(pane.width * 0.95, 9) - 1) / (n - 1))
  await Promise.all(all.map((c, i) => c.fly(pane.pose((i - (n - 1) / 2) * step, 0, i * 0.02), { dur: 0.45, ease: inOutCubic })))
  fx.audio.play('cardLand', { gain: 0.6 })
  if (n > 2 && sum === rankOf(card.id)) void fx.labels.pop(`${taken.map((c) => rankOf(c.id)).join(' + ')} = ${sum}`, pane.at(0, -1.2, 0.1), { dur: 0.35, rise: 0 })
  await fx.clock.wait(0.6)
  await toPile(fx, take)
}

/** Am Ende der Handrunde gehen die Restkarten an den letzten Nehmer: Eine Hand greift herüber, schiebt alles zusammen und zieht es in den Stapel. */
export async function sweepRest(fx: Fx, cards: CardView[], player: Player, poses: Pose[]): Promise<void> {
  const n = cards.length
  if (!n) return
  const { clock } = fx, side = player === 0 ? 1 : -1
  if (reducedMotion()) { await Promise.all(cards.map((c, i) => c.fly(poses[i]!, { dur: 0.5 }))); cards.forEach((c, i) => c.set(poses[i]!)); return }
  const mid = cards.reduce((v, c) => v.add(c.root.position), vec(0, 0, 0)).divideScalar(n), goal = poses[0]!.pos
  // Haufen liegt ein Stück näher beim Nehmer, auf halbem Weg zu seinem Stapel
  const heap = vec(lerp(mid.x, goal.x, 0.22), rest, lerp(mid.z, goal.z, 0.4)), far = Math.max(...cards.map((c) => (heap.z - c.root.position.z) * side), 0.6)
  const hand = new HandShadow(fx, player), from = { x: heap.x + side * 0.7, z: side * 5.2 }, over = { x: mid.x, z: heap.z - side * (far + 0.35) }
  const reach = 0.24, pull = 0.36, shut = 0.1, away = 0.33, twist = -0.16 * side
  const a = cards.map((c) => { c.halt(); return c.pose }), order = cards.map((_, i) => i)
  const heapPose = (i: number): Pose => ({ pos: heap.clone().add(vec(rnd(-0.16, 0.16), (n - 1 - i) * 0.016, rnd(-0.14, 0.14))), quat: new THREE.Quaternion().setFromAxisAngle(UP, rnd(-0.5, 0.5)), scale: a[i]!.scale })
  const pushed = order.map(heapPose), neat = order.map((i): Pose => ({ pos: heap.clone().add(vec(0, (n - 1 - i) * 0.016, 0)), quat: new THREE.Quaternion().setFromAxisAngle(UP, twist * 0.5 + i * 0.012), scale: a[i]!.scale }))
  // Karten rutschen, sobald die Hand sie erreicht: die hinteren zuerst
  const start = a.map((p) => 0.5 * clamp(1 - ((heap.z - p.pos.z) * side + 0.4) / (far + 0.8)))
  fx.audio.play('cardSlide', { gain: 0.8, rate: 0.9, delay: reach * 0.8 }); fx.audio.play('cardSlide', { gain: 0.6, rate: 1.1, delay: reach + 0.16 })
  const total = reach + pull + shut
  await clock.tween(total, (t) => {
    const now = t * total, r = smooth(0, reach, now), q = clamp((now - reach) / pull), p = q * q * (3 - 2 * q), g = clamp((now - reach - pull) / shut)
    hand.set(lerp(lerp(from.x, over.x, r), heap.x, p), lerp(lerp(from.z, over.z, r), heap.z - side * 0.55, p), twist * (1 + p), 0.8 * r, 0.25 + 0.75 * p)
    cards.forEach((c, i) => {
      const k = smooth(start[i]!, 1, p), m = pushed[i]!, e = neat[i]!
      c.root.position.lerpVectors(a[i]!.pos, m.pos, k).lerp(e.pos, outCubic(g)); c.root.position.y += 0.05 * Math.sin(Math.PI * k)
      c.root.quaternion.slerpQuaternions(a[i]!.quat, m.quat, k).slerp(e.quat, outCubic(g))
      c.bend(0.22 * Math.sin(Math.PI * k), 'short')
    })
  })
  fx.audio.play('cardLand', { gain: 0.45, rate: 1.15 })
  void clock.tween(0.3, (t) => hand.set(lerp(heap.x, goal.x, outCubic(t)), lerp(heap.z - side * 0.55, goal.z + side * 0.8, outCubic(t)), twist * 2 - 0.5 * side * t, 0.8 * (1 - smooth(0.3, 1, t)), 1)).then(() => hand.dispose())
  await swarm(fx, cards, poses, { dur: away, stagger: Math.min(0.02, 0.1 / n), turns: 0, radius: [0, 0], lift: 0.75, trail: false })
  cards.forEach((c, i) => { c.bend(0); c.set(poses[i]!) })
}
