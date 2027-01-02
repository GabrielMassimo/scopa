import * as THREE from 'three'
import { inCubic, inOutCubic, inOutSine, inQuart, linear, outCubic, outExpo, outQuad } from '../core/ease.ts'
import { clamp, lerp, reducedMotion, smooth } from '../core/util.ts'
import { pose, type CardView, type Pose } from '../cards/card.ts'
import { SETTEBELLO, type Player } from '../game/types.ts'
import type { Fx, Take } from './context.ts'
import { kitOf } from './settebello/kit.ts'
import { dress, MELT_RATE, wind } from './settebello/seven.ts'
import { expose, View } from './settebello/view.ts'
import type { PlaceId } from '../stage/places.ts'
import { HARBOUR } from '../stage/porto/spots.ts'
import type { Beam, Rings } from './settebello/sea.ts'

// Das Settebello, die goldene Sieben. Nehmen: Stille, Erwartung, Schlag, Nachhall. Legen: ein einziger langer Atemzug.

const TAU = Math.PI * 2, REAL = { real: true }
const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const floorAt = (p: THREE.Vector3) => vec(p.x, 0.02, p.z)

/** Vorab bauen und übersetzen, am besten beim Laden (warmUp), sonst geschieht es beim ersten Settebello */
export function prepareSettebello(fx: Fx, place: PlaceId = fx.world.place): void { kitOf(fx, place) }

/** Hält Karten in jedem Bild richtig belichtet. `cap.max` über 1: Sie bleiben auch im dunklen Café hell */
function lit(fx: Fx, cards: CardView[], cap = { max: 1 }) {
  const off = fx.clock.onTick(() => { for (const c of cards) expose(fx, c, cap.max) })
  return () => { off(); for (const c of cards) c.u.uTone.value = 1 }
}

/**
 * Der Leuchtturm sucht die Karte: Sein Kegel schwenkt aus dem Himmel über das Gesicht des Gegners, fängt sie nach `found` Sekunden und geht mit ihr mit.
 * Bis `hit` zieht er sich zusammen, ab `leave` dreht er weiter. Erst in seinem Licht wird die Karte hell (`cap`). Die Rückgabe löscht ihn.
 */
function hunt(fx: Fx, beam: Beam, view: View, card: CardView, at: THREE.Vector3, cap: { max: number }, o: { found: number; close: number; hit: number; leave: number }) {
  const { clock, world, stage } = fx, owner = Symbol('Leuchtturm'), dur = o.leave + 0.35, dim = cap.max
  beam.place(stage.scene, view, world.spot(...HARBOUR.beacon), at, card)
  let caught = false
  const run = clock.tween(dur, (t) => {
    // Schwingt nach dem Fang noch einmal nach
    const s = t * dur, k = clamp(s / o.found), late = Math.max(0, s - o.found), off = clamp((s - o.leave) / 0.35), miss = -1.25 * (1 - inOutSine(k)) + 0.09 * Math.exp(-6 * late) * Math.sin(late * 15) + 1.1 * off * off, tight = smooth(o.close, o.hit, s)
    beam.aim(stage.rig.camera.position, miss, lerp(2.4, 1, smooth(0.45, 1, k)) + 0.8 * off, lerp(lerp(0.62, 1, smooth(0.6, 1, k)), 0.82, tight), smooth(0, 0.06, s) * (1 + 0.3 * tight) * (1 - smooth(0.5, 1, off)))
    if (!caught) { cap.max = lerp(dim, 6, smooth(o.found * 0.8, o.found, s)); caught = k >= 1 }
  }, linear, { real: true, owner }).then(() => beam.hide())
  return () => { clock.cancel(owner); beam.hide(); return run }
}

/** Die goldene 7 nehmen, sie ist die gespielte Karte oder liegt unter den genommenen. Der Schlag kommt 2,05 s nach Beginn, das Ende nach 3,6 s. */
export async function takeSettebello(fx: Fx, take: Take): Promise<void> {
  const { clock, audio, world, stage, layout } = fx, { rig, post } = stage, { guest } = world, wide = layout.wide
  const played = take.card.id === SETTEBELLO, seven = played ? take.card : take.taken.find((c) => c.id === SETTEBELLO)!, striker = take.card, all = [...take.taken, take.card]
  if (reducedMotion()) return calmTake(fx, take, seven)
  const kit = kitOf(fx), { sea } = kit, side = take.player === 0 ? 1 : -1, target = (played ? take.taken[0]! : seven).pose, loose: Promise<unknown>[] = []
  // Die Karte schwebt unter dem Gesicht des Gegners vor dem Tisch
  const start = rig.shotFor('spiel'), near = rig.closer(start, lerp(1.12, 1.06, wide), lerp(0.36, 0.405, wide)), close = rig.closer(start, lerp(1.2, 1.09, wide), lerp(0.365, 0.43, wide))
  const view = new View(near, rig.aspect), hero = view.card(0.5, lerp(0.6, 0.655, wide), 2.7, 0.5, lerp(0.42, 0.48, wide))
  let bright = lit(fx, all)
  const undress = dress(fx, seven)

  // Der Stich: kurz und trocken
  const beside = played ? vec(0.08, 0.03, 0.1) : vec(0.3, 0.03, 0.42 * side).multiplyScalar(target.scale)
  const hit: Pose = { pos: target.pos.clone().add(beside), quat: pose(0, 0, 0, { yaw: -0.1 * side }).quat, scale: target.scale }
  const high: Pose = { pos: hit.pos.clone().add(vec(0, 1.7, 0.7 * side)), quat: pose(0, 0, 0, { pitch: -0.3 * side, yaw: -0.05 * side }).quat, scale: target.scale * 1.08 }
  clock.sync(); audio.play('sevenOpen'); audio.play('cardSlide', { gain: 0.8 })
  await striker.fly(high, { dur: 0.22, ease: outCubic, bend: 0.2, real: true })
  await striker.fly(hit, { dur: 0.09, ease: inCubic, bend: -0.4, real: true })
  audio.play('cardLand', { gain: 1.2, rate: 0.85 }); world.jolt(floorAt(hit.pos), 0.4); rig.shake(0.22)

  // a) Stille: Das Licht geht aus, alles hält an. Nur auf der Sieben bleibt eine Lampe
  world.mood(kit.look.hush, 0.05); post.glow(0.1); guest.react('denkt', 1.9); audio.play('heartbeat', { gain: 1, delay: 0.1 })
  // Am Hafen steigt sie im Dunkeln auf, bis der Leuchtturm sie findet
  const cap = { max: sea ? 1.6 : 3.4 }
  bright(); bright = lit(fx, [seven], cap)
  const dark = sea ? hunt(fx, sea.beam, view, seven, hero.pos, cap, { found: 0.62, close: 1.5, hit: 1.735, leave: 9 }) : null
  await clock.wait(0.06, REAL); clock.scale = 0.08
  await clock.wait(0.14, REAL); loose.push(clock.slowTo(1, 0.4))
  audio.play('settebelloMelt', { rate: MELT_RATE })

  // Sie hebt sich langsam, die andere Karte gleitet beiseite
  void rig.move(near, 1.5, inOutSine)
  if (!played) void striker.fly({ ...low(target, side), quat: hit.quat }, { dur: 0.45, ease: outCubic, real: true })
  const from = seven.pose; seven.halt()
  loose.push(clock.tween(0.85, (t) => {
    const e = inOutSine(t)
    seven.root.position.lerpVectors(from.pos, hero.pos, e); seven.root.quaternion.slerpQuaternions(from.quat, hero.quat, smooth(0, 1, t)); seven.root.scale.setScalar(lerp(from.scale, hero.scale, e))
  }, linear, REAL))

  // b) Erwartung: Münze um Münze löst sich. Am Hafen läuft dazu Licht in den Fugen von den Rändern her zusammen, im Café wirft jede Münze einen Lichtfleck auf den Marmor
  const { flecks, look: { veins } } = kit, rim = !veins ? [] : wide > 0.5 ? [vec(-4.4, 0, 1.6), vec(4.2, 0, -0.9), vec(3.2, 0, 2.6)] : [vec(-1.95, 0, 3), vec(1.95, 0, -1.5), vec(0, 0, 3.6)]
  rim.forEach((p, i) => { loose.push(clock.wait(0.45 + i * 0.2, REAL).then(() => world.veins(p, 0.85, 1.5, veins))) })
  flecks?.show(stage.scene, view, hero.pos, hero.scale)
  const beat = await wind(fx, seven, { flecks }); flecks?.hide()

  // c) Schlag: Standbild wie ein Plakat, der Gegner sitzt vor den Strahlen
  const size = hero.scale, at = hero.pos, px = view.tall(at) / size / (stage.height * stage.renderer.getPixelRatio()), { skin, poster, title, seven: coins } = kit
  void dark?.(); if (sea) post.glow(0) // sonst glühen die flach liegenden Münzen
  seven.set(hero); poster.place(view, at, size, rig.aspect, guest); poster.show(stage.scene)
  clock.sync(); audio.play('sevenTheme'); audio.play('settebelloHit'); audio.reprise(2.4); clock.scale = 1; world.mood(1, 0.02); guest.react(take.player === 0 ? 'schock' : 'freut', take.player === 0 ? 1.05 : 2.8)
  title.place(stage.scene, new View(close, rig.aspect), lerp(0.84, 0.865, wide), lerp(0.9, 0.4, wide), rig.aspect); void post.shock(at, 0.35, 0.5, 1.3); rig.shake(0.62); void rig.move(close, 0.16, outExpo); world.jolt(floorAt(at), 1)
  loose.push(clock.wait(0.03, REAL).then(() => { clock.scale = 0.05; return clock.wait(beat.stop, REAL) }).then(() => { clock.scale = 1 }))
  sea?.rings.start(stage.scene); coins.blast(at, size, view.right, view.up, view.out, wide, sea?.rings)
  const last = 1.55, gather = 1.12
  let held = false
  const after = clock.tween(last, (t) => {
    const s = t * last, k = Math.max(0, s - beat.stop), swing = Math.exp(-5 * k) * Math.cos(k * 19)
    if (poster.shown) { const open = clamp((s - 0.5) / 0.3); poster.frame(s, px, open); if (open >= 1) poster.hide() }
    title.frame(s, 0.98)
    if (s < gather) coins.fall(s, beat.stop)
    else { if (!held) { held = true; coins.hold() } coins.leave((s - gather) / (last - gather), pile, [s, beat.stop]) }
    sea?.rings.frame(s)
    seven.mesh.scale.setScalar(1 + 0.13 * swing); seven.mesh.rotation.set(0.1 * swing, 0.03 * swing, 0); seven.mesh.position.y = 0; seven.bend(0.3 * swing)
    skin.u.uSheen.value = -0.2 + 1.5 * clamp((s - 0.14) / 0.5)
  }, linear, REAL)
  const pile = take.toPile.at(-1)!.pos.clone()

  // d) Nachhall: Die Blende geht auf, das Licht ist wieder da, sieben Münzen fallen auf den Tisch
  await clock.wait(0.5, REAL); bright(); bright = lit(fx, all)
  const back = rig.home(0.85)
  await clock.wait(0.32, REAL)
  seven.u.uMelt.value = 0
  if (take.player === 0) guest.react('aerger', 1.5)
  // Zum Stapel des Gegners fliegen alle in dieselbe Richtung: Dort bleibt die Sieben oben, sonst schlügen die Karten ineinander
  const [gold, rest] = take.player ? [1.8, 1.2] : [0.9, 1.9]
  await Promise.all(all.map(async (c, i) => {
    const wait = 0.05 * (i / all.length)
    await clock.wait(wait, REAL); await c.fly(take.toPile[i]!, { dur: 0.41 - wait, arc: c === seven ? gold : rest, ease: inOutCubic, bend: -0.4, real: true })
  }))
  undress(); bright(); audio.play('cardLand', { gain: 0.9, rate: 0.9 }); world.jolt(pile, 0.2)
  await after; seven.calm(); seven.mesh.rotation.set(0, 0, 0); seven.mesh.scale.setScalar(1); coins.hide(); title.hide(); sea?.rings.hide(); post.glow(0.55)
  await Promise.all([back, ...loose]); clock.scale = 1
}
/** Platz der schlagenden Karte, solange die Sieben schwebt: wo diese lag */
const low = (target: Pose, side: number): Pose => ({ ...target, pos: target.pos.clone().add(vec(0.05, 0.01, 0.1 * side)) })

/** Die goldene 7 ungeschützt auf den Tisch legen: Zeitlupe, sie dreht sich über dem Tisch, Herzschlag, eine Münze blitzt, sie liegt. Höchstens 2,2 s. */
export async function laySettebello(fx: Fx, card: CardView, to: Pose, player: Player): Promise<void> {
  const { clock, audio, world, stage, layout } = fx, { rig, post } = stage, { guest } = world, wide = layout.wide
  if (reducedMotion()) {
    audio.play('settebelloRisk', { gain: 0.7 }); await card.fly(to, { dur: 0.7, arc: 0.8, ease: inOutCubic }); audio.play('cardLand'); guest.react(player === 0 ? 'freut' : 'aerger', 1.6)
    return
  }
  card.halt()
  const { skin, seven, glint, ticks, sea } = kitOf(fx), start = rig.shotFor('spiel'), near = rig.closer(start, lerp(1.15, 1.08, wide), lerp(0.355, 0.405, wide), to.pos.x * lerp(0.4, 0.15, wide)), view = new View(near, rig.aspect)
  const from = card.pose, over = view.card(0.5 + to.pos.x * lerp(0.04, 0.03, wide), lerp(0.56, 0.62, wide), 2.4, 0.36, lerp(0.3, 0.4, wide)), axis = vec(0, 0, 1), q = new THREE.Quaternion(), spin = new THREE.Quaternion()
  const cap = { max: sea ? 1.6 : 3.4 }, bright = lit(fx, [card], cap), undress = dress(fx, card), one = 2, HANG = 1.42
  // Am Hafen streift der Leuchtturm die Karte genau dann, wenn die Münze blitzt, folgt ihr auf den Tisch und dreht weiter
  if (sea) void hunt(fx, sea.beam, view, card, over.pos, cap, { found: 0.84, close: 1.2, hit: 1.5, leave: 1.68 })
  audio.play('settebelloRisk'); post.glow(0); guest.react('denkt', HANG + 0.3); audio.play('cardLift', { gain: 0.7 })
  void rig.move(near, HANG, inOutSine)
  // Herzschlag: Mit jedem Schlag sackt das Licht weg
  const pulse = [0.08, 0.62, 1.16]
  for (const [i, t] of pulse.entries()) void clock.wait(t, REAL).then(() => {
    audio.play('heartbeat', { gain: 0.8 + i * 0.2 }); rig.shake(0.1); world.mood(0.04, 0.06); return clock.wait(0.1, REAL)
  }).then(() => world.mood((0.2 - i * 0.03) * (sea ? 0.5 : 1), 0.3))
  glint.visible = false; stage.scene.add(glint)
  let rung = false
  await clock.tween(HANG, (t) => {
    const s = t * HANG, e = outCubic(clamp(s / 0.95)), turn = 1 - outQuad(clamp(s / 1.08)), beat = pulse.reduce((a, p) => a + (s > p ? Math.exp(-(s - p) * 9) * Math.min(1, (s - p) * 40) : 0), 0)
    card.root.position.lerpVectors(from.pos, over.pos, e); card.root.position.y += 0.35 * Math.sin(Math.PI * clamp(s / 0.95)) + 0.05 * smooth(1.1, HANG, s)
    // Erst ein Stück auf den Betrachter zu, sonst dreht sie sich durch ihre Nachbarin in der Hand
    card.root.position.addScaledVector(view.out, 0.5 * Math.sin(Math.PI * clamp(s / 0.4)))
    // Eine ganze Drehung um die lange Achse, immer langsamer: Bild, Rücken, Bild
    q.slerpQuaternions(from.quat, over.quat, smooth(0, 0.4, t)).multiply(spin.setFromAxisAngle(axis, turn * TAU * (player === 0 ? 1 : 1.5)))
    card.root.quaternion.copy(q); card.root.scale.setScalar(lerp(from.scale, over.scale, e) * (1 + 0.035 * beat)); card.bend(-0.12 * Math.sin(Math.PI * t))
    // Eine einzige Münze springt an und dreht sich einmal
    const k = clamp((s - 0.88) / 0.42), up = Math.sin(Math.PI * k); skin.u.uHole.value[one] = k > 0 && k < 1 ? 1 : 0
    card.mesh.updateMatrix(); seven.hover(card, one, { rise: k > 0 && k < 1 ? 0.15 + 1.4 * up : 0, free: 0, turn: inOutSine(k), shiver: 0, orbit: 0, last: 0, radius: 1, gather: 0, time: s }); seven.apply()
    if (!rung && k > 0) { rung = true; audio.play('coin', { gain: 0.9, rate: 0.84 }) }
    const g = clamp((s - 1.02) / 0.32); glint.visible = g > 0 && g < 1
    if (glint.visible) { glint.position.copy(seven.place(one)).addScaledVector(view.out, 0.4).addScaledVector(view.right, 0.15 * over.scale).addScaledVector(view.up, 0.13 * over.scale); glint.quaternion.copy(rig.camera.quaternion).multiply(spin.setFromAxisAngle(axis, 0.5 * g)); glint.scale.setScalar(over.scale * 0.4 * Math.sin(Math.PI * Math.sqrt(g))) }
  }, linear, REAL)
  glint.removeFromParent(); seven.hide()
  // Der Fall: kurz und schwer
  const top = card.pose
  await clock.tween(0.13, (t) => { card.root.position.lerpVectors(top.pos, to.pos, t); card.root.quaternion.slerpQuaternions(top.quat, to.quat, Math.min(1, t * 1.15)); card.root.scale.setScalar(lerp(top.scale, to.scale, t)); card.bend(-0.3 * Math.sin(Math.PI * t)) }, inQuart, REAL)
  card.set(to); card.bend(0)
  const at = floorAt(to.pos); audio.play('cardLand', { gain: 1.3, rate: 0.72 }); audio.play('stamp', { gain: 0.6, rate: 0.7 })
  world.jolt(at, 0.5); rig.shake(0.3); void strokes(fx, ticks, to); if (sea) void splash(fx, sea.rings, to); guest.react(player === 0 ? 'freut' : 'aerger', 1.9)
  // Sein Gesicht steht noch einen Moment im Halbdunkel, dann kommt das Licht zurück
  const top0 = cap.max
  void rig.home(0.55)
  await clock.wait(0.14, REAL); world.mood(1, 0.36)
  await clock.tween(0.42, (t) => { cap.max = lerp(top0, 1, outQuad(t)); skin.u.uPrint.value = 1 - smooth(0.4, 1, t); post.glow(0.55 * t) }, linear, REAL)
  undress(); bright()
}

/** Schlagstriche schießen rund um die aufgesetzte Karte heraus */
async function strokes(fx: Fx, ticks: THREE.Mesh, to: Pose) {
  const u = (ticks.material as THREE.ShaderMaterial).uniforms.uT!
  ticks.position.copy(to.pos); ticks.quaternion.copy(to.quat); ticks.scale.setScalar(to.scale); fx.stage.scene.add(ticks)
  await fx.clock.tween(0.3, (t) => { u.value = t }, linear, REAL); ticks.removeFromParent()
}

/** Am Hafen läuft unter der Karte ein Ring heraus, als wäre sie ins Wasser gefallen */
async function splash(fx: Fx, rings: Rings, to: Pose) {
  rings.start(fx.stage.scene); for (const [born, size] of [[0, 1.5], [0.07, 2.1]] as const) rings.add(to.pos.x, to.pos.z, born, size * to.scale)
  await fx.clock.tween(0.64, (t) => { rings.frame(t * 0.64) }, linear, REAL); rings.hide()
}

/** Nur der Auftritt einer schon schwebenden goldenen 7, für die Scopa: Münzen lösen sich, fahren zusammen, Schlag nach 0,94 s, Ende nach 1,6 s. Kamera, Raumlicht und Uhr bleiben unberührt. */
export async function goldenSeven(fx: Fx, card: CardView, o: { short?: boolean } = {}): Promise<void> {
  const { clock, audio, layout } = fx
  if (reducedMotion()) { clock.sync(); audio.play('sevenTheme', { gain: 0.7 }); audio.play('settebelloHit', { gain: 0.6 }); await clock.wait(0.9); return }
  const { skin, seven, sea } = kitOf(fx), undress = dress(fx, card, 1), beat = await wind(fx, card, o), q = card.root.quaternion, dur = 0.7
  clock.sync(); audio.play('sevenTheme', { gain: 0.8 }); audio.play('settebelloHit', { gain: 0.8 })
  const at = card.root.position, size = card.root.scale.x, right = vec(1, 0, 0).applyQuaternion(q), up = vec(0, 0, -1).applyQuaternion(q), out = vec(0, 1, 0).applyQuaternion(q)
  seven.blast(at, size, right, up, out, layout.wide); sea?.rose.show(fx.stage.scene, at, size, right, up, out)
  let bare = false
  await clock.tween(dur, (t) => {
    const s = t * dur, k = Math.max(0, s - beat.stop), swing = Math.exp(-6 * k) * Math.cos(k * 19), turn = outCubic(clamp((k - 0.1) / 0.45))
    if (s < 0.45) seven.fall(s, beat.stop); else { if (!bare) seven.hold(); seven.leave((s - 0.45) / (dur - 0.45), null) }
    // Eine Umdrehung: Gold geht weg, das Kartenbild kommt zurück
    card.mesh.rotation.set(0, 0, turn * TAU); card.mesh.scale.setScalar(1 + 0.12 * swing); card.mesh.position.y = 0; card.bend(0.3 * swing); skin.u.uSheen.value = -0.2 + 3.4 * s; sea?.rose.frame(s)
    if (!bare && turn > 0.3) { bare = true; undress(); card.u.uMelt.value = 0 }
  }, linear, REAL)
  seven.hide(); sea?.rose.hide(); card.mesh.rotation.set(0, 0, 0); card.mesh.scale.setScalar(1); card.bend(0)
}

/** Ruhige Fassung: aufnehmen, kurz zeigen, in den Stapel */
async function calmTake(fx: Fx, take: Take, seven: CardView) {
  const { clock, audio, world, stage, layout } = fx, all = [...take.taken, take.card], bright = lit(fx, all), undress = dress(fx, seven), view = new View(stage.rig.shotFor('spiel'), stage.rig.aspect), { title } = kitOf(fx)
  if (take.card !== seven) { const p = seven.pose; p.pos.y += 0.05; p.pos.z += 0.3; await take.card.fly(p, { dur: 0.4, arc: 0.5, ease: inOutCubic }); audio.play('cardLand') }
  await seven.fly(view.card(0.5, 0.58, 1.6, 0.42, lerp(0.34, 0.42, layout.wide)), { dur: 0.5, ease: inOutCubic })
  clock.sync(); audio.play('sevenTheme', { gain: 0.7 }); audio.play('settebelloHit', { gain: 0.6 }); audio.reprise(2.4); world.guest.react(take.player === 0 ? 'aerger' : 'freut', 2)
  title.place(stage.scene, view, lerp(0.84, 0.865, layout.wide), lerp(0.8, 0.36, layout.wide), stage.rig.aspect); title.frame(0.5, 9)
  await clock.wait(1.1); title.hide()
  await Promise.all(all.map((c, i) => c.fly(take.toPile[i]!, { dur: 0.5, arc: 0.4, ease: inOutCubic }))); undress(); kitOf(fx).seven.hide(); bright(); audio.play('cardLand')
}
