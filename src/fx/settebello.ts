import * as THREE from 'three'
import { inCubic, inOutCubic, inOutSine, inQuart, outCubic, outExpo } from '../core/ease.ts'
import { clamp, lerp, reducedMotion, smooth } from '../core/util.ts'
import { pose, type CardView, type Pose } from '../cards/card.ts'
import { SETTEBELLO, type Player } from '../game/types.ts'
import type { Fx, Take } from './context.ts'
import { burst, hot, ring } from './particles.ts'
import { GOLD as TRAIL, swarm } from './capture/flight.ts'
import { hop } from './capture/parts.ts'
import { kitOf } from './settebello/kit.ts'
import { playSeven } from './settebello/seven.ts'

const GOLD = '#ffb038', FLOOR = 0.02
const floorAt = (p: THREE.Vector3) => new THREE.Vector3(p.x, FLOOR, p.z)

/** Alle anderen Karten treten zurück, solange die eine leuchtet. Liefert den Rückweg */
function hush(fx: Fx, star: CardView, dur = 0.45, low = 0.28) {
  const rest = fx.cards.filter((c) => c !== star).map((c) => ({ c, tone: c.u.uTone.value })), set = (k: number) => { for (const { c, tone } of rest) c.u.uTone.value = tone * k }
  void fx.clock.tween(dur, (t) => set(1 - (1 - low) * t), undefined, { real: true })
  return (back = 0.5) => fx.clock.tween(back, (t) => set(low + (1 - low) * t), undefined, { real: true }).then(() => set(1))
}

/** Nahe an der Lampe würde das Weiß der Karten ausbrennen: Ton nach Höhe zurücknehmen, solange sie fliegen */
function shade(fx: Fx, cards: CardView[], power = 2.4, blend = 0) {
  const top = fx.stage.lamp.position.y, start = fx.clock.time
  const off = fx.clock.onTick((_, now) => { const w = blend ? clamp((now - start) / blend) : 1; for (const c of cards) c.u.uTone.value = lerp(1, Math.min(1, ((top - Math.max(0, c.root.position.y)) / top) ** power), w) })
  return () => { off(); for (const c of cards) c.u.uTone.value = 1 }
}

/** Vorab bauen und übersetzen, am besten beim Laden (warmUp), sonst geschieht es beim ersten Settebello */
export function prepareSettebello(fx: Fx): void { kitOf(fx) }

/** Große Einstellung: Karte schwebt frontal vor der Kamera über dem Tisch */
function heroShot(fx: Fx, x: number, z: number) {
  const wide = fx.layout.wide, pitch = THREE.MathUtils.degToRad(lerp(43, 36, wide)), fov = lerp(42, 34, wide), scale = lerp(1.25, 1.3, wide)
  const dir = new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch)), up = new THREE.Vector3(0, Math.cos(pitch), -Math.sin(pitch))
  const half = Math.tan(THREE.MathUtils.degToRad(fov / 2)), dist = Math.max(scale / 0.6 / (2 * half * fx.stage.rig.aspect), (scale * 1.62) / 0.6 / (2 * half))
  const at = new THREE.Vector3(x, 2.35, z), look = at.clone().addScaledVector(up, lerp(-0.1, 0.2, wide))
  const shot = (k = 1, side = 0) => ({ pos: look.clone().addScaledVector(dir, dist * k).add(new THREE.Vector3(side, 0, 0)), look: look.clone(), fov, roll: 0 })
  return { card: { pos: at, quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - pitch, 0, 0)), scale } as Pose, shot, up, dir }
}

/** Nur der Auftritt einer schon schwebenden goldenen 7: Münzen lösen sich, kreisen, stürzen zurück, Goldexplosion. Kurz etwa 1,6 s. Kamera, Raumlicht und Uhr bleiben unberührt. */
export async function goldenSeven(fx: Fx, card: CardView, o: { short?: boolean } = {}): Promise<void> {
  if (reducedMotion()) {
    fx.audio.play('settebelloHit', { gain: 0.6 })
    await fx.clock.tween(0.9, (t) => { card.u.uGold.value = 1.1 * Math.sin(Math.PI * t) }); card.u.uGold.value = 0
    return
  }
  const show = playSeven(fx, card, { short: o.short, onBurst: () => {
    const at = card.root.position.clone()
    fx.audio.play('settebelloHit', { gain: o.short ? 0.8 : 1 })
    fx.world.veins(floorAt(at), 0.8, 1.6)
    void fx.light(at.add(new THREE.Vector3(0, 3, 1.6)), GOLD, 8, 0.65)
  } })
  // Die Münzen am Boden verschwinden schon, während die Karte zur Ruhe kommt
  await Promise.all([show.clear, fx.clock.wait(o.short ? 1.32 : 1.95).then(() => kitOf(fx).rain.leave(null, 0.36))])
}

/** Die goldene 7 ungeschützt auf den Tisch legen: Licht dimmt, Herzschlag, sie schwebt schwer in die Mitte und setzt auf wie ein Tresor. */
export async function laySettebello(fx: Fx, card: CardView, to: Pose, player: Player): Promise<void> {
  const { clock, audio, world, stage } = fx, { rig, post } = stage
  if (reducedMotion()) {
    audio.play('settebelloRisk', { gain: 0.7 }); card.u.uGold.value = 0.5
    await card.fly(to, { dur: 0.7, arc: 0.8, ease: inOutCubic }); audio.play('cardLand')
    await clock.tween(0.5, (t) => { card.u.uGold.value = 0.5 * (1 - t) }); card.u.uGold.value = 0
    return
  }
  const kit = kitOf(fx), { skin } = kit, side = player === 0 ? 1 : -1, wide = fx.layout.wide
  card.halt()
  const from = card.pose, home = rig.shot, tilt = 0.5
  const high: Pose = { pos: new THREE.Vector3(to.pos.x * 0.75, 2.5, to.pos.z + 0.55), quat: pose(0, 0, 0, { pitch: tilt }).quat, scale: to.scale * 1.32 }
  const way = new THREE.CatmullRomCurve3([from.pos, from.pos.clone().lerp(high.pos, 0.1).add(new THREE.Vector3(0, 0.75, 0.2 * side)), high.pos.clone().lerp(from.pos, 0.4).add(new THREE.Vector3(0, 0.6, 0)), high.pos])
  skin.u.uMap.value = (card.mesh.material as unknown as THREE.MeshStandardMaterial[])[0]!.map; skin.u.uBend.value = card.u.uBend.value
  skin.u.uHole.value.fill(0); skin.u.uLit.value.fill(0); skin.u.uHeat.value = 0; card.mesh.add(skin.mesh)

  audio.play('settebelloRisk'); audio.play('heartbeat', { gain: 0.9, delay: 0.1 }); audio.play('heartbeat', { gain: 1.15, delay: 0.86, rate: 1.06 })
  world.mood(0.2, 0.45); void post.dim(0.74, 0.5, to.pos, lerp(0.3, 0.44, wide)); const wake = hush(fx, card, 0.5, 0.5)
  void fx.light(new THREE.Vector3(to.pos.x - 2.8, 4, to.pos.z + 0.4), '#ffdfb0', 9, 1.7, 9)
  // Kamera beugt sich langsam vor, als hielte der ganze Tisch den Atem an
  void rig.move({ pos: home.pos.clone().lerp(to.pos, 0.2), look: home.look.clone().lerp(to.pos, 0.45), fov: home.fov, roll: 0.012 * side }, 1.5, inOutSine)
  const beat = (s: number, at: number) => { const k = s - at; return k < 0 ? 0 : Math.exp(-k * 7) * Math.min(1, k * 25) + 0.7 * (k > 0.25 ? Math.exp(-(k - 0.25) * 6) : 0) }
  const q = new THREE.Quaternion(), qr = new THREE.Quaternion(), axis = new THREE.Vector3(0, 0, 1), T = 1.32
  await clock.tween(T, (t) => {
    const s = t * T, e = inOutSine(clamp(s / 1.15)), glow = Math.max(beat(s, 0.1), beat(s, 0.86))
    way.getPoint(e, card.root.position)
    card.root.position.y += 0.06 * smooth(1.08, 1.3, s) + Math.sin(s * 4) * 0.02
    q.slerpQuaternions(from.quat, high.quat, smooth(0, 0.55, t)); card.root.quaternion.copy(q).multiply(qr.setFromAxisAngle(axis, Math.sin(s * 2.6) * 0.1 * (1 - t)))
    card.root.scale.setScalar(lerp(from.scale, high.scale, e))
    card.bend(-0.09 * Math.sin(Math.PI * t), 'long')
    card.u.uGold.value = 0.18 * smooth(0, 0.3, s) + 0.8 * glow; const rim = 0.08 + 0.55 * glow; card.u.uRim.value.setRGB(rim, rim * 0.55, rim * 0.13)
    // Glanz läuft über die Karte, danach glimmt Münze um Münze auf
    skin.u.uSweep.value = -0.2 + 1.45 * clamp((s - 0.38) / 0.62); skin.u.uSheen.value = 1.1
    for (let i = 0; i < 7; i++) { const k = s - 0.5 - i * 0.075; skin.u.uLit.value[i] = k < 0 ? 0 : 0.95 * Math.exp(-k * 3.6) * Math.min(1, k * 14) }
  })
  // Der Fall: kurz, schwer, ohne Federn
  const top = card.pose
  await clock.tween(0.15, (t) => { card.root.position.lerpVectors(top.pos, to.pos, t); card.root.quaternion.slerpQuaternions(top.quat, to.quat, Math.min(1, t * 1.15)); card.root.scale.setScalar(lerp(top.scale, to.scale, t)); card.bend(-0.3 * Math.sin(Math.PI * t)) }, inQuart)
  card.set(to); card.bend(0)
  const at = floorAt(to.pos)
  audio.play('cardLand', { gain: 1.3, rate: 0.72 }); audio.play('stamp', { gain: 0.75, rate: 0.7 }); audio.play('coin', { gain: 0.5, rate: 0.6, delay: 0.03 })
  world.jolt(at, 0.55); world.veins(at, 0.42, 1.4); rig.shake(0.34); void post.shock(at, 0.28, 0.5, 0.8)
  const glowOff = fx.light(at.clone().add(new THREE.Vector3(-0.3 * side, 1.5, -2)), GOLD, 7, 0.75)
  const dust = [
    burst(fx, { at: at.clone().setY(0.05), kind: 'smoke', count: 34, color: '#b9a88c', intensity: 0.55, speed: [0.9, 2.3], dir: new THREE.Vector3(0, 0.12, 0), spread: 1, drag: 3.4, size: [0.25, 0.6], life: [0.45, 0.8], area: new THREE.Vector3(0.45, 0.01, 0.75) }),
    burst(fx, { at: at.clone().setY(0.06), kind: 'spark', count: 26, color: [hot(GOLD, 1.8)], speed: [1.4, 3.4], dir: new THREE.Vector3(0, 0.35, 0), spread: 1, gravity: 7, drag: 1.5, size: [0.04, 0.09], life: [0.25, 0.5], area: new THREE.Vector3(0.45, 0.01, 0.75) }),
    ring(fx, at, hot(GOLD, 1), { size: 1.9, dur: 0.5, width: 0.09, intensity: 0.8 }),
  ]
  // Hit-Stop, danach glimmt sie nach und das Café atmet auf
  clock.scale = 0.06; await clock.wait(0.07, { real: true }); clock.scale = 1
  world.mood(1, 0.6); void post.dim(0, 0.55); const back = Promise.all([rig.home(0.62), wake(0.55)])
  await clock.tween(0.58, (t) => {
    const k = (1 - t) ** 1.7; card.u.uGold.value = 0.85 * k; card.u.uRim.value.setRGB(0.6 * k, 0.33 * k, 0.08 * k)
    skin.u.uSheen.value = 0; for (let i = 0; i < 7; i++) skin.u.uLit.value[i] = 0.5 * k
  })
  card.mesh.remove(skin.mesh); skin.u.uMap.value = null; card.calm(); card.set(to)
  await Promise.all([back, glowOff, ...dust])
}

/** Die goldene 7 nehmen, sie ist die gespielte Karte oder liegt unter den genommenen. */
export async function takeSettebello(fx: Fx, take: Take): Promise<void> {
  const { clock, audio, world, stage } = fx, { rig, post } = stage
  const mine = take.card.id === SETTEBELLO, seven = mine ? take.card : take.taken.find((c) => c.id === SETTEBELLO)!, striker = take.card
  if (reducedMotion()) return calmTake(fx, take, seven)
  kitOf(fx)
  const target = (mine ? take.taken[0]! : seven).pose, side = take.player === 0 ? 1 : -1, loose: Promise<unknown>[] = []

  // 1. Ausholen und zuschlagen
  const hit: Pose = { pos: target.pos.clone().add(new THREE.Vector3(0.1, 0.03, 0.12)), quat: pose(0, 0, 0, { yaw: -0.13 * side }).quat, scale: target.scale }
  const high: Pose = { pos: target.pos.clone().add(new THREE.Vector3(0.05, 2.1, 0.9 * side)), quat: pose(0, 0, 0, { pitch: -0.3, yaw: -0.1 * side }).quat, scale: target.scale * 1.12 }
  audio.play('whoosh', { gain: 0.8, delay: 0.1 }); const bright = shade(fx, [striker])
  await striker.fly(high, { dur: 0.27, ease: outCubic, bend: 0.25 })
  await striker.fly(hit, { dur: 0.12, ease: inCubic, bend: -0.45 }); bright()

  // 2. Einschlag: Halt, dann Zeitlupe. Unter der Karte dringt Gold hervor
  const at = floorAt(target.pos), hero = heroShot(fx, target.pos.x * 0.3, lerp(-0.1, -0.2, fx.layout.wide))
  audio.play('cardLand', { gain: 1.2, rate: 0.85 }); audio.play('settebelloMelt')
  world.jolt(at, 0.6); world.veins(at, 0.45, 1.3); rig.shake(0.42)
  loose.push(post.shock(at, 0.42, 0.6, 0.9), ring(fx, at, hot(GOLD, 1), { size: 2.2, dur: 0.5, width: 0.1, intensity: 1.1 }),
    burst(fx, { at: at.clone().setY(0.08), kind: 'spark', count: 46, color: [hot(GOLD, 0.8), hot('#ffc060', 0.7)], speed: [1.6, 4.6], dir: new THREE.Vector3(0, 0.5, 0), spread: 1, gravity: 7, drag: 1.2, size: [0.05, 0.12], life: [0.3, 0.7], area: new THREE.Vector3(0.5, 0.02, 0.8) }))
  seven.u.uGold.value = 0.8; seven.u.uRim.value.setRGB(0.8, 0.43, 0.11); hop(fx, at, 1, [seven, striker])
  clock.scale = 0.05; await clock.wait(0.09, { real: true }); clock.scale = 0.3
  world.mood(0.12, 0.45); post.u.uDimAt.value.set(0.5, 0.53, lerp(0.42, 0.62, fx.layout.wide)); void post.dim(0.72, 0.5); const wake = hush(fx, seven)
  void rig.move(hero.shot(1, -0.42 * side), 0.78, inOutCubic).then(() => rig.move(hero.shot(0.98, 0.3 * side), 1.5, inOutSine))

  // 3. Aufsteigen: die goldene 7 schraubt sich empor, die andere Karte wird beiseite gestoßen
  const low = seven.pose, turn = new THREE.Quaternion(), axis = new THREE.Vector3(0, 0, -1), bow = new THREE.Vector3()
  seven.halt()
  if (!mine) {
    const s0 = striker.pose, rest: Pose = { ...low, quat: hit.quat }, kick = new THREE.Quaternion(), roll = new THREE.Vector3(0.35, 0, -1).normalize()
    loose.push(clock.tween(0.62, (t) => {
      striker.root.position.lerpVectors(s0.pos, rest.pos, t); striker.root.position.y += Math.sin(Math.PI * t) * 0.75; striker.root.position.x += Math.sin(Math.PI * t) * 0.9 * side
      striker.root.quaternion.copy(rest.quat).multiply(kick.setFromAxisAngle(roll, Math.sin(Math.PI * t) * 0.9 * side))
    }, outCubic, { real: true }).then(() => { striker.set(rest); audio.play('cardLand', { gain: 0.35, rate: 1.2 }) }))
  }
  loose.push(clock.wait(0.34, { real: true }).then(() => clock.slowTo(1, 0.35)))
  // Lichter stehen hoch über der Karte, sonst spiegeln sie sich als Fleck im Blattgold
  void fx.light(hero.card.pos.clone().addScaledVector(hero.dir, 2.2).addScaledVector(hero.up, 3.4), '#ffe4bc', 17, 2.4, 14)
  await clock.tween(0.62, (t) => {
    const e = inOutCubic(t)
    seven.root.position.lerpVectors(low.pos, hero.card.pos, e).add(bow.set(0, 0, -Math.sin(Math.PI * t) * 0.35))
    seven.root.quaternion.slerpQuaternions(low.quat, hero.card.quat, smooth(0.1, 0.85, t)).multiply(turn.setFromAxisAngle(axis, -Math.PI * 2 * (1 - outCubic(t))))
    seven.root.scale.setScalar(lerp(low.scale, hero.card.scale, e))
    const k = 1 - smooth(0.4, 1, t); seven.u.uGold.value = 0.3 + 0.4 * k; seven.u.uRim.value.setRGB(0.12 + 0.4 * k, 0.07 + 0.21 * k, 0.02 + 0.05 * k); seven.u.uTone.value = 1 - 0.25 * Math.sin(Math.PI * Math.min(1, t * 1.15))
    seven.bend(0.35 * Math.sin(Math.PI * t))
  }, undefined, { real: true })
  seven.set(hero.card); seven.bend(0)

  // 4. Der Auftritt mit den sieben Münzen, mittendrin die Explosion
  const show = playSeven(fx, seven, { onBurst: () => {
    const p = seven.root.position.clone(), under = floorAt(p)
    audio.play('settebelloHit'); audio.play('coinShower', { gain: 0.7, delay: 0.32 })
    void post.flash('#ff8a1a', 0.05, 0.25); void post.zoomBlur(p, 0.55, 0.42); void post.shock(p, 1.1, 0.85, 1.25); void post.aberration(0.7, 0.5)
    world.veins(under, 1, 2.6); world.jolt(under, 0.95); rig.shake(0.6)
    void fx.light(p.clone().addScaledVector(hero.dir, 2.3).addScaledVector(hero.up, 3.6), '#ffe6c2', 18, 1.15, 14)
    // Während die Karte wieder sie selbst wird, geht das Licht im Café auf
    loose.push(clock.wait(0.34).then(() => { world.mood(1, 0.8) }))
    loose.push(ring(fx, under, hot(GOLD, 1), { size: 5.4, dur: 0.9, width: 0.1, intensity: 1.3, delay: 0.04 }),
      fx.labels.pop('Settebello!', p.clone().addScaledVector(hero.up, seven.root.scale.x * lerp(1.06, 0.98, fx.layout.wide)).addScaledVector(hero.dir, 0.3), { kind: 'gold', dur: 0.62, rise: 0.12 }))
    void rig.move(hero.shot(0.9, 0.1 * side), 0.4, outExpo)
    clock.scale = 0.07
    loose.push(clock.wait(0.08, { real: true }).then(() => { clock.scale = 0.45; return clock.slowTo(1, 0.4) }))
  } })
  loose.push(show.clear)
  await show.settled

  // 5. Alles in den Stapel, die Münzen strömen hinterher, Kamera heim
  void post.dim(0, 0.6); loose.push(wake()); const home = rig.home(0.85)
  const pile = take.toPile.at(-1)!.pos.clone()
  loose.push(clock.wait(0.12).then(() => kitOf(fx).rain.leave(pile, 0.62)))
  const all = [...take.taken, take.card], flown = shade(fx, all, 1.6, 0.2)
  await swarm(fx, all, take.toPile, { color: TRAIL, dur: 0.5 }); flown()
  audio.play('coin', { gain: 0.7, rate: 0.8 })
  await Promise.all([home, ...loose])
  clock.scale = 1; post.u.uDimAt.value.set(0.5, 0.5, 0.35)
}

/** Ruhige Fassung: aufnehmen, kurz zeigen, in den Stapel */
async function calmTake(fx: Fx, take: Take, seven: CardView) {
  const { clock, audio } = fx, up: Pose = { pos: new THREE.Vector3(0, 1.6, 0.3), quat: pose(0, 0, 0, { pitch: 0.12 }).quat, scale: 1.6 }, flown = shade(fx, [seven])
  if (take.card !== seven) { const p = seven.pose; p.pos.y += 0.05; p.pos.z += 0.3; await take.card.fly(p, { dur: 0.4, arc: 0.5, ease: inOutCubic }); audio.play('cardLand') }
  await seven.fly(up, { dur: 0.5, ease: inOutCubic })
  audio.play('settebelloHit', { gain: 0.6 })
  void fx.labels.pop('Settebello!', up.pos.clone().add(new THREE.Vector3(0, 0.4, -2)), { kind: 'gold', dur: 0.6, rise: 0 })
  await clock.tween(0.9, (t) => { seven.u.uGold.value = 0.9 * Math.sin(Math.PI * t) }); seven.u.uGold.value = 0
  await swarm(fx, [...take.taken, take.card], take.toPile, { dur: 0.5, turns: 0, radius: [0, 0], lift: 0.6, trail: false }); flown()
}
