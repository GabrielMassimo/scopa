// Schluss der Auszählung: Die gewonnenen Münzen fliegen auf zwei Säulen, bis zur Ziellinie.
import * as THREE from 'three'
import { inCubic, inQuad, outCubic } from '../core/ease.ts'
import { clamp, lerp, rnd } from '../core/util.ts'
import type { Player } from '../game/types.ts'
import { BOTH, type Kit, sideOf, TINT, tone, V } from './kit.ts'
import { metal, word } from './letters.ts'
import { Mark } from './props.ts'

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
  readonly mesh: THREE.InstancedMesh
  readonly at: THREE.Vector3
  readonly unit: number
  readonly r: number
  count = 0
  wob = 0
  spin = 0
  /** 1 = steht, 0 = weggeräumt */
  size = 1
  private free: { pos: THREE.Vector3; q: THREE.Quaternion; r: number }[] = []
  private readonly jit: [number, number, number][]
  constructor(k: Kit, p: Player, at: THREE.Vector3, unit: number, r: number, max: number) {
    this.mesh = k.coinMeshOf(p, max + 1); this.mesh.castShadow = true; this.at = at; this.unit = unit; this.r = r
    this.jit = Array.from({ length: max + 1 }, () => [rnd(-0.025, 0.025), rnd(-0.025, 0.025), rnd(0, 6)])
    k.set.add(this.mesh)
  }
  top(i: number) { return V(this.at.x, (i + 0.5) * this.unit, this.at.z) }
  loose() { const f = { pos: V(0, -20, 0), q: new THREE.Quaternion(), r: this.r }; this.free.push(f); return { f, land: () => { this.free.splice(this.free.indexOf(f), 1); this.count++; this.wob = 1 } } }
  update(dt: number) {
    this.wob *= Math.exp(-dt * 12)
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V(), up = V(0, 1, 0), pos = V(); let n = 0
    for (let i = 0; i < this.count; i++) {
      const [jx, jz, jy] = this.jit[i]!, k = clamp(this.size * (1 + this.count * 0.06) - (this.count - i) * 0.06)
      m.compose(pos.set(this.at.x + jx, (i + 0.5) * this.unit * (1 - this.wob * 0.05), this.at.z + jz), q.setFromAxisAngle(up, jy + this.spin * (1 + i * 0.05)), s.set(this.r * k, this.unit * 0.96, this.r * k)); this.mesh.setMatrixAt(n++, m)
    }
    for (const f of this.free) this.mesh.setMatrixAt(n++, m.compose(f.pos, f.q, s.set(f.r, this.unit * 0.96, f.r)))
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true
  }
}

export async function result(k: Kit): Promise<void> {
  const { before, after, target } = k.info, wide = k.wide, win = matchWinner(after, target)
  const most = Math.max(target, after[0], after[1]), unit = Math.min(0.26, 3.1 / most), r = wide ? 0.72 : 0.66, X = wide ? 1.35 : 1.06
  const tall = most * unit, span = wide ? 5.2 : 4.1, over = before[0] === before[1] && before[0] >= target
  // Diese Münze entscheidet: am Ziel und über dem Endstand des Gegners. Überschreitet er das Ziel zuerst, steigt die Linie mit
  const rival = win === null ? 0 : after[win === 0 ? 1 : 0], goal = Math.max(target, rival + 1)
  const shot = (zoom = 1) => () => k.frame(V(0, tall * 0.5 + 0.1, 0), span, tall + 1, 17, { zoom, yaw: k.aside })
  k.fx.world.mood(0.5, 0.4); void k.clearStage([], { dur: 0.32 })
  void k.track(k.announce('PUNTI', over ? '*Verlängerung:* Wer jetzt vorn liegt, gewinnt' : `Spielstand, Ziel sind *${target}* Punkte`)); k.numbers(before)
  void k.ride(shot(), 0.6)
  const yaw = THREE.MathUtils.degToRad(k.aside), across = V(Math.cos(yaw), 0, -Math.sin(yaw))
  const cols = BOTH.map((p) => new Column(k, p, across.clone().multiplyScalar(sideOf(p) * X), unit, r, Math.max(after[p], before[p]))) as [Column, Column]
  const mark = new Mark(span), first = over ? before[0] + 1 : target
  let tag = word(String(first), metal('creme'), metal('messing')), bar = first
  mark.mesh.position.set(0, first * unit, 0); tag.position.set(0, first * unit + 0.27, 0.02); mark.mesh.rotation.y = tag.rotation.y = yaw; k.set.add(mark.mesh, tag); tag.scale.setScalar(0.001)
  const raise = (n: number) => {
    if (n <= bar) return
    bar = n; const y = mark.mesh.position.y, next = word(String(n), metal('creme'), metal('messing'))
    next.rotation.y = yaw; next.position.copy(tag.position); next.scale.copy(tag.scale); tag.removeFromParent(); k.set.add(next); tag = next
    void k.track(k.tween(0.22, (u) => { const at = lerp(y, n * unit, outCubic(u)); if (bar !== n) return; mark.mesh.position.y = at; next.position.y = at + 0.27; next.scale.setScalar(0.34 * (1 + 0.35 * Math.sin(Math.PI * u))) }))
  }
  const off = k.onTick((dt) => { for (const c of cols) c.update(dt); mark.u('uT', k.fx.clock.time % 50) })
  // Der alte Stand steht schnell
  const old = Math.max(before[0], before[1])
  k.at(0.4, () => { void k.track(k.tween(0.3, (t) => { mark.u('uK', t * 0.8); tag.scale.setScalar(0.34 * outCubic(t)) })) })
  await k.wait(0.2)
  await k.tween(old ? 0.38 : 0.12, (t) => { for (const p of BOTH) { const n = Math.min(before[p], Math.floor(t * old + 1e-6)); if (n > cols[p].count) { cols[p].count = n; cols[p].wob = 0.6; k.sfx('coin', { gain: 0.35, rate: 0.8 + n * 0.03 }) } } })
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
    if (big) t += 0.34
    const start = t; t += big ? 0.5 : beat
    if (start) await k.wait(start)
    if (big) { k.sfx('heartbeat', { gain: 1.2 }); void k.ride(shot(1.1), 0.5) }
    const from = k.takeCoin(p), c = cols[p], to = c.top(n - 1), { f, land } = c.loose(), e = new THREE.Euler(), dur = big ? 0.56 : 0.36
    k.sfx('cardLift', { gain: 0.5 })
    await k.tween(dur, (u) => {
      const q = inQuad(u), peak = Math.sin(Math.PI * clamp(u * 1.02)) * (big ? 1.2 : 0.8)
      f.pos.lerpVectors(from, to, lerp(outCubic(u), q, u)); f.pos.y += peak * (1 - u) * 1.6; f.r = lerp(0.18, r, clamp(u * 1.5)); f.q.setFromEuler(e.set((1 - u) * 7, u * 3, 0))
    })
    land(); k.counters[p].set(n, 0.32)
    k.sfx('coin', { rate: 0.85 + n * 0.03, pan: sideOf(p) * 0.4, gain: 1.2 }); k.sfx('countTick', { rate: tone(n % 12), gain: 0.8 })
    if (win !== null && p !== win && n >= bar) raise(n + 1)
    if (big) await triumph(k, p, c, mark, tag, goal * unit)
    else k.spray({ at: to, kind: 'spark', color: k.sparks(p), count: 14, speed: [1, 2.6], spread: 0.9, dir: V(0, 0.4, 0), gravity: 5, size: [0.04, 0.1], life: [0.25, 0.5] })
  }))
  k.numbers(after); for (const p of BOTH) cols[p].count = after[p]
  const s = standing(k); k.say(s.text, s.who)
  if (win === null && s.who !== null) k.counters[s.who].hit(0.3)
  const rushed = k.fast
  k.settle()
  await k.wait(rushed ? 0.55 : 0.75)

  // Aufräumen: Münzen lösen sich von oben auf, Kamera fährt heim
  void k.dropHud(0.4); void k.veil(0, 0.45); k.fx.world.mood(1, rushed ? 0.5 : 0.7); k.sfx('cardSlide')
  void k.track(k.tween(0.45, (u) => { for (const c of cols) c.size = 1 - u; mark.u('uK', 0.8 * (1 - u)); tag.scale.setScalar(0.34 * (1 - u)) }))
  await k.fx.stage.rig.home(rushed ? 0.5 : 0.65)
  off(); mark.dispose(); tag.removeFromParent()
  for (const c of cols) { c.mesh.removeFromParent(); c.mesh.dispose() }
}
/** Die Ziellinie fällt */
async function triumph(k: Kit, p: Player, c: Column, mark: Mark, tag: THREE.Object3D, line: number) {
  const at = V(c.at.x, line, c.at.z), s = standing(k), me = p === 0
  k.say(s.text, s.who); k.counters[p].hit(0.9)
  mark.color(TINT[p]); mark.u('uX', sideOf(p) * 0.5)
  void k.track(k.tween(0.7, (t) => { mark.u('uOpen', outCubic(t) * 1.4); mark.u('uK', 1.4 * (1 - t)); tag.scale.setScalar(0.34 * (1 + outCubic(t) * 0.5) * (1 - inCubic(t))) }))
  k.sfx('scopaHit', { gain: me ? 0.6 : 0.4 }); k.sfx('coinShower', { gain: 1 }); if (me) k.sfx('cheer')
  k.flash(me ? '#ffc65a' : '#ff5a30', 0.12, 0.45); k.light(at.clone().add(V(0, 1.2, 2)), TINT[p], 9, 1.1)
  k.hitAt(c.at, 0.85, { shake: 0.55, shock: 0.8, veins: 1, color: me ? 0xffb53a : 0xff4a20 })
  k.ring(at, TINT[p], { size: 3.4, dur: 0.8, intensity: 2.2 }); k.ring(c.at.clone().setY(0.03), TINT[p], { size: 4.6, dur: 1, delay: 0.08, intensity: 1.6 })
  k.spray({ at, kind: 'spark', color: k.sparks(p), count: 170, speed: [3, 8], dir: V(0, 1, 0.15), spread: 0.6, gravity: 8, drag: 0.6, size: [0.07, 0.2], life: [0.7, 1.4], floor: 0 })
  k.spray({ at, kind: 'chip', color: me ? [new THREE.Color('#ffcf5a'), new THREE.Color('#e2a93b'), new THREE.Color('#fff0c0')] : [new THREE.Color('#e24a2c'), new THREE.Color('#ffb07a')], count: 60, speed: [2.5, 6], dir: V(0, 1, 0.2), spread: 0.7, gravity: 6, drag: 1, size: [0.1, 0.2], life: [0.9, 1.4], floor: 0 })
  void k.track(k.tween(1, (t) => { c.spin = outCubic(t) * 6 }))
  await k.stop(0.12)
}
