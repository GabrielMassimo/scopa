// Schluss der Auszählung: Die gewonnenen Münzen fliegen auf zwei Säulen, bis zum Zielband.
import * as THREE from 'three'
import { inCubic, inOutSine, inQuad, outBack, outCubic } from '../core/ease.ts'
import { clamp, lerp, rnd } from '../core/util.ts'
import type { Player } from '../game/types.ts'
import { BOTH, type Kit, sideOf, type Stand, tone, V } from './kit.ts'
import { word } from './letters.ts'
import { PETROL } from './paint.ts'
import { Coins, Ribbon } from './props.ts'

/** Sieger der Partie nach diesem Stand, sonst null */
export function matchWinner(after: readonly [number, number], target: number): Player | null {
  if (Math.max(after[0], after[1]) < target || after[0] === after[1]) return null
  return after[0] > after[1] ? 0 : 1
}
/** Satz zum Endstand */
export function standing(k: Pick<Kit, 'info'>): { text: string; who: Player | null } {
  const { after, target, names } = k.info, win = matchWinner(after, target), du = (p: Player) => names[p].toLowerCase() === 'du'
  if (win !== null) return { text: `*${names[win]}* ${du(win) ? 'gewinnst' : 'gewinnt'} die Partie!`, who: win }
  if (after[0] === after[1]) return { text: after[0] >= target ? '*Gleichstand!* Es geht weiter' : '*Gleichstand*', who: null }
  const lead: Player = after[0] > after[1] ? 0 : 1
  return { text: `*${names[lead]}* ${du(lead) ? 'führst' : 'führt'}, gespielt wird bis ${target}`, who: lead }
}

class Column {
  readonly coins: Coins
  readonly stand: Stand
  readonly unit: number
  readonly r: number
  count = 0
  wob = 0
  spin = 0
  /** 1 = steht, 0 = flach in den Tisch geklappt */
  size = 1
  private free: { pos: THREE.Vector3; q: THREE.Quaternion; r: number }[] = []
  private readonly jit: [number, number, number][]
  constructor(k: Kit, p: Player, stand: Stand, unit: number, r: number, max: number) {
    this.coins = new Coins(p, max + 2, 0.022); this.coins.shift.copy(stand.shift); this.stand = stand; this.unit = unit; this.r = r
    this.jit = Array.from({ length: max + 1 }, () => [rnd(-0.035, 0.035), rnd(-0.02, 0.02), rnd(0, 6)])
    k.set.add(this.coins.group)
  }
  top(i: number) { return this.stand.at(0, (i + 0.5) * this.unit, 0) }
  loose() { const f = { pos: V(0, -20, 0), q: new THREE.Quaternion(), r: this.r }; this.free.push(f); return { f, land: () => { this.free.splice(this.free.indexOf(f), 1); this.count++; this.wob = 1 } } }
  update(dt: number) {
    this.wob *= Math.exp(-dt * 12)
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V(), up = V(0, 1, 0), z = this.stand.size; let n = 0
    for (let i = 0; i < this.count; i++) {
      const [jx, jz, jy] = this.jit[i]!, k = clamp(this.size * 5)
      m.compose(this.stand.at(jx, (i + 0.5) * this.unit * this.size * (1 - this.wob * 0.05), jz), q.setFromAxisAngle(up, jy + this.spin * (1 + i * 0.05)).premultiply(this.stand.quat), s.set(this.r * k * z, this.unit * this.size * z + 1e-4, this.r * k * z)); this.coins.set(n++, m)
    }
    for (const f of this.free) this.coins.set(n++, m.compose(f.pos, f.q, s.set(f.r * z, this.unit * z, f.r * z)))
    this.coins.show(n)
  }
}

export async function result(k: Kit): Promise<void> {
  const { before, after, target } = k.info, { wide, ui } = k, win = matchWinner(after, target), over = before[0] === before[1] && before[0] >= target
  // Diese Münze entscheidet: am Ziel und über dem Endstand des Gegners. Überschreitet er das Ziel zuerst, steigt das Band mit
  const rival = win === null ? 0 : after[win === 0 ? 1 : 0], goal = Math.max(target, rival + 1), first = over ? before[0] + 1 : target
  const most = Math.max(target, first, after[0], after[1]), px = wide ? k.h * 0.115 : Math.min(k.w * 0.205, k.h * 0.094), foot = ui.foot - px * 0.41, dx = wide ? Math.min(150, k.w * 0.14, k.h * 0.2) : k.w * 0.255
  const r = 0.74, stands = BOTH.map((p) => k.stand(dx * sideOf(p), foot, 26, px, r + 0.06)), unit = Math.min(0.3, (foot - ui.top - 34) / (most * 0.9 * px))
  void k.announce('Punti', over ? '*Verlängerung:* Wer jetzt vorn liegt, gewinnt' : `Spielstand, Ziel sind *${target}* Punkte`, PETROL); k.numbers(before)
  void k.clearStage([], { dur: 0.32 })
  const cols = BOTH.map((p) => new Column(k, p, stands[p]!, unit, r, Math.max(after[p], before[p]))) as [Column, Column]
  // Das Band spannt sich auf Höhe der entscheidenden Münze, an ihm hängt die Zahl
  const face = k.sign.group.quaternion, z = stands[0]!.size, tape = new Ribbon((wide ? (k.w / 2 - ui.digit.x - 74) * 1.74 : k.w * 1.1) / k.board.px(stands[0]!.base), 0.15), level = (n: number) => stands[0]!.at(0, n * unit, -0.1).setX(0)
  let tag = word(String(first), 'creme'), bar = first; const size = 0.44 * z
  const place = (n: number, s: number) => { const at = level(n); tape.mesh.position.copy(at); tag.position.copy(at).addScaledVector(k.board.up, -0.42 * z).addScaledVector(k.board.out, 0.3); tag.scale.setScalar(Math.max(0.001, s)); tag.visible = s > 0.02 * size }
  tape.mesh.quaternion.copy(face); tag.quaternion.copy(face); k.set.add(tape.mesh, tag); place(first, 0)
  const raise = (n: number) => {
    if (n <= bar) return
    const y = bar; bar = n; tag.removeFromParent(); tag = word(String(n), 'creme'); tag.quaternion.copy(face); k.set.add(tag)
    void k.track(k.tween(0.22, (u) => { if (bar === n) place(lerp(y, n, outCubic(u)), size * (1 + 0.35 * Math.sin(Math.PI * u))) }))
  }
  const off = k.onTick((dt) => { for (const c of cols) c.update(dt); tape.u('uT', k.fx.clock.time % 50) })
  k.at(0.36, () => { void k.track(k.tween(0.3, (t) => { tape.u('uShow', outCubic(t)); place(bar, size * outBack(t)) })) })
  // Der alte Stand steht schnell
  const old = Math.max(before[0], before[1])
  await k.wait(0.2)
  await k.tween(old ? 0.34 : 0.12, (t) => { for (const p of BOTH) { const n = Math.min(before[p], Math.floor(t * old + 1e-6)); if (n > cols[p].count) { cols[p].count = n; cols[p].wob = 0.6; k.sfx('coin', { gain: 0.35, rate: 0.8 + n * 0.03 }) } } })
  for (const p of BOTH) cols[p].count = before[p]
  await k.wait(0.12)

  // Reihenfolge: abwechselnd. Fällt die Entscheidung, wirft erst der Verlierer alles, dann der Sieger
  const left = BOTH.map((p) => Math.max(0, after[p] - before[p])) as [number, number], order: Player[] = []
  if (win !== null) { const o: Player = win === 0 ? 1 : 0; while (left[o] > 0) { order.push(o); left[o]-- } while (left[win] > 0) { order.push(win); left[win]-- } }
  else while (left[0] || left[1]) for (const p of [1, 0] as const) if (left[p]) { order.push(p); left[p]-- }
  const now: [number, number] = [before[0], before[1]], beat = clamp(1.05 / Math.max(1, order.length), 0.09, 0.18)
  let t = 0
  await Promise.all(order.map(async (p) => {
    const n = ++now[p], big = p === win && n === goal
    if (big) t += 0.2
    const start = t; t += big ? 0.6 : beat
    if (start) await k.wait(start)
    if (big) { k.sfx('heartbeat', { gain: 1.2 }); k.sfx('drumroll', { rate: 2 }); void k.near(wide ? 1.08 : 1.06, 0.6, 0, k.h * 0.45, inOutSine); k.fx.world.mood(0.3, 0.3); void k.track(k.tween(0.6, (u) => tape.u('uShake', u))) }
    const from = k.takeCoin(p), c = cols[p], to = c.top(n - 1), { f, land } = c.loose(), dur = big ? 0.68 : 0.36, lie = c.stand.quat
    k.sfx('cardLift', { gain: 0.5 })
    const turn = new THREE.Quaternion(), axis = V(1, 0, 0)
    await k.tween(dur, (u) => {
      const q = big ? inCubic(u) : inQuad(u), peak = Math.sin(Math.PI * clamp(u * 1.02)) * (big ? 1.1 : 0.7)
      // Vor den Säulen her, damit sie nichts durchstößt, und zur Mitte hin, damit sie im Bild bleibt
      f.pos.lerpVectors(from, to, lerp(outCubic(u), q, u)).addScaledVector(k.board.up, peak * (1 - u) * 1.7).addScaledVector(k.board.out, Math.sin(Math.PI * u) * 1.2); f.pos.x -= sideOf(p) * 0.35 * Math.sin(Math.PI * u); f.r = lerp(0.2, r, clamp(u * 1.5)); f.q.copy(lie).multiply(turn.setFromAxisAngle(axis, (1 - Math.min(1, u * 1.2)) * (big ? 12 : 7)))
    })
    land(); k.counters[p].set(n, 0.24)
    k.sfx('coin', { rate: 0.85 + n * 0.03, pan: sideOf(p) * 0.4, gain: 1.2 }); k.sfx('countTick', { rate: tone(n % 12), gain: 0.8 })
    if (win !== null && p !== win && n >= bar) raise(n + 1)
    if (big) await reached(k, p, c, tape, () => tag, goal * unit)
  }))
  k.numbers(after); for (const p of BOTH) cols[p].count = after[p]
  const s = standing(k); if (win === null) { k.say(s.text, s.who); k.mind(s.who); if (s.who !== null) k.counters[s.who].hit(0.3) } else k.say(s.text, s.who)
  const rushed = k.fast
  k.settle()
  await k.wait(rushed ? 0.5 : 0.6)

  // Aufräumen: Die Säulen klappen zusammen, das Schild kippt weg
  void k.dropHud(0.36); void k.names(0, 0.3); k.sfx('cardSlide')
  if (win === null) k.fx.world.mood(1, 0.5)
  void k.near(1, 0.45)
  await k.track(k.tween(0.42, (u) => { for (const c of cols) c.size = 1 - inCubic(u); if (win === null) { tape.u('uShow', 1 - inCubic(u)); tag.scale.setScalar(Math.max(0.001, size * (1 - u))); tag.visible = u < 0.95 } }))
  await k.fx.stage.rig.home(0.12)
  off(); tape.dispose(); tag.removeFromParent()
  for (const c of cols) c.coins.dispose()
}
/** Das Zielband reißt */
async function reached(k: Kit, p: Player, c: Column, tape: Ribbon, tag: () => THREE.Object3D, line: number) {
  const at = c.stand.at(0, line, 0), s = standing(k), t0 = tag().scale.x, y0 = tag().position.y
  k.sign.say(s.text, s.who, true); k.mind(p, true); k.counters[p].hit(0.7); k.fx.world.mood(0.6, 0.12)
  tape.u('uShake', 0); tape.u('uX', c.stand.base.x)
  void k.track(k.tween(0.8, (t) => { tape.u('uOpen', Math.max(0.001, t)); tag().position.y = y0 - inQuad(t) * 1.6; tag().rotateZ(0.03); tag().scale.setScalar(t0 * (1 - inCubic(t)) + 1e-3) }))
  k.sfx('scopaHit', { gain: p === 0 ? 0.6 : 0.4 }); k.sfx('coinShower', { gain: 0.8 })
  k.pow({ ...c.stand.facing(0, 0), pos: at.clone().addScaledVector(k.board.out, -0.9) }, c.stand.size * 1.9, 0.6)
  k.hitAt(V(at.x, 0, 0), 0.8, 0.5); if (p === 0) k.snips(at, 70)
  void k.track(k.tween(1, (t) => { c.spin = outCubic(t) * 6 }))
  await k.stop(0.12)
}
