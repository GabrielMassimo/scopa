import * as THREE from 'three'
import type { CardView } from '../cards/card.ts'
import { rest } from '../cards/layout.ts'
import { inCubic, inOutCubic, inOutSine, outBack, outCubic, outQuad } from '../core/ease.ts'
import { clamp, lerp, reducedMotion, rnd, smooth } from '../core/util.ts'
import { cardId, type Player } from '../game/types.ts'
import type { Fx } from './context.ts'
import { expose } from './capture/flight.ts'
import { HandShadow } from './capture/hand.ts'
import { seat, UP, vec } from './capture/parts.ts'
import { Shower } from './capture/shower.ts'
import { burst, COL, hot, ring } from './particles.ts'

const TAU = Math.PI * 2, X = vec(1, 0, 0), Z = vec(0, 0, 1)
/** Karte unter den Tisch, Aussehen auf Anfang */
function stow(c: CardView) { c.halt(); c.calm(); seat(c); c.root.position.set(0, -20, 0); c.root.quaternion.identity(); c.root.scale.setScalar(1) }

/** Ende der Partie. `winner` 0 = Mensch hat gewonnen. Danach liegt keine Karte mehr auf dem Tisch und die Oberfläche zeigt das Ergebnis. */
export async function finale(fx: Fx, winner: Player): Promise<void> {
  fx.clock.scale = 1
  try { await (reducedMotion() ? calmEnd(fx, winner) : winner === 0 ? triumph(fx) : defeat(fx)) } finally {
    for (const c of fx.cards) stow(c)
    fx.clock.scale = 1; fx.stage.post.reset(); fx.world.mood(1, 0.4)
  }
}

/** Sieg: Beide Stapel brechen als Fontäne auf, die Karten kreisen als Windhose unter der Lampe, Gold regnet, zuletzt rauscht alles am Betrachter vorbei. */
async function triumph(fx: Fx) {
  const { clock, stage, world, audio, layout, cards } = fx, { rig, post } = stage, wide = layout.wide
  const T = { burst: 0.55, leave: 2.85, home: 3.05 }, count = cards.length, eye = vec(0, 0, -0.2)
  // Karten stehen in zwei Stapeln bereit. Was noch irgendwo liegt, startet von dort
  const seats = cards.map((c, i) => {
    c.halt(); seat(c); c.calm()
    const hidden = c.root.position.y < -1, home = hidden ? layout.pile((i % 2) as Player, i >> 1) : c.pose
    if (hidden) { const from = { ...home, pos: home.pos.clone().multiply(vec(1.7, 1, 1.5)) }; c.set(from); void c.fly(home, { dur: 0.3, ease: outCubic }) }
    return home
  })
  audio.play('cardSlide', { gain: 0.6 }); audio.play('scopaCharge', { gain: 0.45, rate: 1.5 })
  world.mood(0.35, 0.35)
  void rig.move({ pos: vec(-1.9, 2.9, lerp(12.6, 12.2, wide)), look: vec(0, lerp(3.3, 2.7, wide), -2), fov: lerp(56, 40, wide), roll: -0.03 }, 0.8, inOutCubic).then(() => rig.move({ pos: vec(1.7, 6.6, lerp(12.8, 12, wide)), look: vec(0, lerp(3.1, 2.8, wide), -1.2), roll: 0.03 }, T.home - 0.85, inOutSine))

  // Reihenfolge: oben liegende Karten zuerst, sie fliegen am höchsten
  const order = cards.map((_, i) => i).sort((a, b) => seats[b]!.pos.y - seats[a]!.pos.y || a - b), slot = new Array<number>(count)
  order.forEach((i, k) => { slot[i] = k })
  const turn = 3.1, perRound = 8.6, low = 1.15, high = lerp(6.1, 5.4, wide)
  const paths = cards.map((c, i) => {
    const k = slot[i]!, s = seats[i]!, start = T.burst + k * 0.014, h = lerp(high, low, k / (count - 1)), phase = Math.atan2(s.pos.z - eye.z, s.pos.x - eye.x)
    let shift = (k * TAU) / perRound - (phase - turn * start); shift = ((((shift + Math.PI) % TAU) + TAU) % TAU) - Math.PI
    return { c, s, start, h, r: lerp(1.2, lerp(2.1, 4.2, wide), smooth(low, high, h)), r0: Math.hypot(s.pos.x - eye.x, s.pos.z - eye.z), phase, shift, wob: rnd(0, TAU), flips: 1 + (i % 2), out: T.leave + rnd(0, 0.32), alpha: (k * 2.399) % TAU, gone: false }
  })
  const out = vec(0, 0, 0), along = vec(0, 0, 0), top = vec(0, 0, 0), side = vec(0, 0, 0), basis = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), cam = rig.camera, aim = vec(0, 0, 0), right = vec(0, 0, 0), over = vec(0, 0, 0), ahead = vec(0, 0, 0)
  let now = 0, shower: Shower | null = null
  const fly = clock.onTick((dt) => {
    now += dt
    right.set(1, 0, 0).applyQuaternion(cam.quaternion); over.set(0, 1, 0).applyQuaternion(cam.quaternion); ahead.set(0, 0, -1).applyQuaternion(cam.quaternion)
    for (const p of paths) {
      const { c } = p, t = now - p.start, root = c.root
      if (p.gone) continue
      if (t < 0) { // Stapel zittern vor dem Ausbruch
        const k = smooth(0.3, T.burst, now) * 0.05; c.mesh.position.set(rnd(-k, k), 0, rnd(-k, k)); continue
      }
      c.mesh.position.set(0, 0, 0)
      const u = outCubic(clamp(t / 1.15)), faster = 1 + 0.5 * smooth(T.leave - 0.5, T.leave + 0.3, now) * (now - T.leave + 0.5)
      const phi = p.phase + p.shift * smooth(0, 1, u) + turn * t * faster, r = lerp(p.r0, p.r, smooth(0, 0.9, u)) + 0.12 * Math.sin(now * 2.6 + p.wob)
      out.set(Math.cos(phi), 0, Math.sin(phi)); along.set(-out.z, 0, out.x)
      root.position.set(eye.x + out.x * r, lerp(p.s.pos.y, p.h, clamp(t / 1.15) < 1 ? outBack(clamp(t / 1.15)) : 1) + 0.14 * Math.sin(now * 3.1 + p.wob) * u, eye.z + out.z * r)
      // Aufrecht im Kreis, Bild nach außen, in die Kurve gelegt
      top.copy(UP).addScaledVector(along, 0.42 + 0.12 * Math.sin(now * 2.2 + p.wob)).addScaledVector(out, -0.22).normalize()
      side.crossVectors(top, out).normalize(); aim.crossVectors(side, top).normalize()
      basis.makeBasis(side, aim, top.negate()); q.setFromRotationMatrix(basis)
      if (u < 1) { q2.copy(p.s.quat); q2.slerp(q, smooth(0, 0.75, u)); q.copy(q2).multiply(q2.setFromAxisAngle(X, p.flips * TAU * (1 - (1 - u) ** 1.2))) }
      root.quaternion.copy(q); root.scale.setScalar(lerp(p.s.scale, lerp(0.92, 1.05, wide), u)); c.bend(-0.45 * (1 - 0.5 * u), 'short'); expose(fx, c)
      // Abgang: an der Kamera vorbei
      const v = clamp((now - p.out) / 0.62)
      if (v > 0) {
        const e = inCubic(v)
        aim.copy(cam.position).addScaledVector(right, Math.cos(p.alpha) * lerp(1.7, 2.6, wide)).addScaledVector(over, Math.sin(p.alpha) * lerp(2.3, 1.9, wide)).addScaledVector(ahead, -1.4)
        root.position.lerp(aim, e); root.quaternion.premultiply(q2.setFromAxisAngle(ahead, v * v * 3.2))
        if (v >= 1) { p.gone = true; stow(c) }
      }
    }
  })

  await clock.wait(T.burst)
  // Ausbruch
  const L = layout.pile(0, 0).pos, R = layout.pile(1, 0).pos
  audio.play('winFanfare'); audio.play('cheer', { delay: 0.25, gain: 0.8 }); audio.play('whoosh', { gain: 0.8, rate: 0.8 })
  world.mood(1.3, 0.6); world.veins(vec(0, 0, 0), 0.7, 2.4); world.jolt(vec(0, 0, 0), 0.75)
  rig.shake(0.5); void post.flash('#ff9a4a', 0.07, 0.35); void post.shock(vec(0, 0.4, 0), 0.5, 0.8, 1.3)
  // Licht von vorn, damit die kreisenden Bilder leuchten statt gegen die Lampe zu versinken
  void fx.light(vec(-1.8, 8.5, 13), '#ffe0b4', 190, 2.6, 30)
  for (const at of [L, R]) {
    void ring(fx, at.clone().setY(0.04), COL.gold, { size: 3, dur: 0.7, width: 0.12, intensity: 0.7 })
    void burst(fx, { at: at.clone().setY(0.15), kind: 'spark', count: 80, color: [COL.gold, COL.goldPale], intensity: 0.8, dir: UP, spread: 0.34, speed: [5, 11.5], gravity: 11, size: [0.09, 0.2], life: [0.5, 1.15], stagger: 0.55, area: vec(0.3, 0, 0.4), floor: 0.02 })
  }
  await clock.wait(0.3)
  audio.play('coinShower', { gain: 0.7 })
  shower = new Shower(fx, 120, 1.7, [lerp(2.5, 5.2, wide), 3.6], lerp(10.5, 8.5, wide))
  void burst(fx, { at: vec(0, 7.6, 0.3), kind: 'chip', count: 170, color: [hot('#ffb53a', 1.5), hot('#ffe09a', 1.4), hot('#c98316', 1.1)], dir: vec(0, -1, 0), spread: 0.8, speed: [0.3, 1.4], gravity: 1.9, drag: 0.5, size: [0.05, 0.11], life: [1.3, 2.2], stagger: 1.3, area: vec(lerp(2.6, 5.5, wide), 1.2, 3.2), floor: 0.02 })
  await clock.wait(0.3)
  void fx.labels.pop('Vincisti!', vec(0, lerp(1.1, 0.9, wide), 3.2), { kind: 'zuruf', dur: 1.75, rise: 0.25 })
  audio.play('stamp', { gain: 0.5 }); world.jolt(vec(0, 0, 2), 0.4); rig.shake(0.22)
  await clock.wait(T.leave - T.burst - 0.6)
  audio.play('whoosh', { gain: 0.8, rate: 0.9, delay: 0.1 }); audio.play('scopaWind', { gain: 0.4, rate: 1.4 })
  world.mood(0.55, 0.3)
  await clock.wait(T.home - T.leave)
  void clock.wait(0.35).then(() => world.mood(1, 0.7))
  await Promise.all([rig.home(1.05, 'spiel', inOutCubic), clock.wait(0.6).then(() => shower!.leave(0.45))])
  fly()
}

/** Niederlage: Das Licht sinkt, der Gegner streicht die Karten ein. Nur die Zwei der Coppe bleibt, kreiselt aus, steht kurz stolz da und fällt aufs Gesicht. */
async function defeat(fx: Fx) {
  const { clock, stage, world, audio, layout, cards } = fx, { rig, post } = stage, wide = layout.wide
  const hero = cards[cardId('coppe', 2)]!, cup = layout.espresso, spot = cup.clone().add(vec(lerp(1.66, 1.9, wide), 0, lerp(-0.95, -0.6, wide))), mid = cup.clone().lerp(spot, lerp(0.49, 0.56, wide))
  audio.play('loseCadence'); world.mood(0.34, 1)
  // Der Gegner zieht alles zu sich über die Tischkante
  const left = cards.filter((c) => c !== hero && c.root.position.y > -1), hand = new HandShadow(fx, 1)
  for (const c of cards) { c.halt(); seat(c); c.calm(); if (c !== hero && !left.includes(c)) stow(c) }
  if (left.length) audio.play('cardSlide', { gain: 0.8, rate: 0.8, delay: 0.2 })
  left.forEach((c) => void clock.wait(0.2 + 0.18 * clamp((c.root.position.z + 4) / 8) + rnd(0, 0.06)).then(() => c.fly({ pos: vec(c.root.position.x * 0.3 + rnd(-0.3, 0.3), c.root.position.y, -7.6), quat: new THREE.Quaternion().setFromAxisAngle(UP, rnd(-0.6, 0.6)).multiply(c.root.quaternion), scale: c.root.scale.x }, { dur: 0.5, ease: inOutCubic })).then(() => stow(c)))
  void clock.tween(0.85, (t) => { const go = smooth(0, 0.28, t), back = smooth(0.3, 1, t); hand.set(lerp(-1, 0.3, go), lerp(lerp(-6, 0.6, go), -9, back), 0.1, 0.8 * go * (1 - smooth(0.85, 1, t)), 0.2 + 0.8 * back) }).then(() => hand.dispose())
  void rig.move({ pos: mid.clone().add(vec(lerp(0.9, 1.2, wide), lerp(2.7, 2.3, wide), lerp(8, 7.6, wide))), look: mid.clone().add(vec(0.1, lerp(1, 0.72, wide), 0)), fov: lerp(52, 32, wide), roll: 0 }, 1, inOutCubic).then(() => post.dim(0.55, 0.4, mid.clone().setY(0.8), 0.4))
  // Ein letzter Lichtkegel für die Heldin, er verglimmt mit der Hoffnung
  void fx.light(mid.clone().add(vec(0.2, 2.6, 3.6)), '#ffc98a', 30, 3, 10)
  // Zigarrenrauch zieht durch das Bild
  void burst(fx, { at: mid.clone().add(vec(0.6, 0.5, -1.6)), kind: 'smoke', count: 22, color: '#a89d90', intensity: 0.3, dir: vec(0.7, 1, 0), spread: 0.5, speed: [0.35, 0.9], drag: 0.3, size: [0.7, 1.7], life: [1.4, 2.4], stagger: 1.2, area: vec(3, 0.3, 0.8) })

  // Die Zwei der Coppe kreiselt auf der Kante herein
  if (hero.root.position.y < -1) hero.set({ pos: vec(spot.x + 1.6, rest, -5.4), quat: new THREE.Quaternion().setFromAxisAngle(Z, Math.PI), scale: 1 })
  const a = hero.pose, yaw = new THREE.Quaternion(), lean = new THREE.Quaternion(), stand = new THREE.Quaternion().setFromAxisAngle(X, Math.PI / 2), pose = new THREE.Quaternion(), face = 0.16
  const S = 1.12, half = 0.81 * S
  await clock.wait(0.12)
  audio.play('cardFlick', { gain: 0.7 }); audio.play('coin', { gain: 0.25, rate: 0.7, delay: 0.5 })
  await clock.tween(0.92, (t) => {
    const go = outCubic(t), up = smooth(0, 0.3, t), spin = face + TAU * 4 * (1 - t) ** 1.9, tilt = 0.2 * (1 - smooth(0.55, 1, t)) * up
    hero.root.position.set(lerp(a.pos.x, spot.x, go) + 0.4 * Math.sin(Math.PI * go), lerp(a.pos.y, half * Math.cos(tilt), up) + 0.5 * Math.sin(Math.PI * clamp(t / 0.35)), lerp(a.pos.z, spot.z, go))
    pose.copy(yaw.setFromAxisAngle(UP, spin)).multiply(lean.setFromAxisAngle(Z, tilt)).multiply(stand)
    hero.root.quaternion.slerpQuaternions(a.quat, pose, up); hero.root.scale.setScalar(lerp(a.scale, S, up))
  })
  // Steht. Ein Moment Hoffnung, dann ein Wackeln
  await clock.wait(0.16)
  const tip = (angle: number, y = 0) => {
    pose.copy(yaw.setFromAxisAngle(UP, face)).multiply(lean.setFromAxisAngle(X, angle)).multiply(stand)
    hero.root.quaternion.copy(pose); hero.root.position.set(spot.x + Math.sin(face) * Math.sin(angle) * half, Math.cos(angle) * half + y, spot.z + Math.cos(face) * Math.sin(angle) * half)
  }
  audio.play('uiTap', { gain: 0.4, rate: 0.6 })
  await clock.tween(0.26, (t) => tip(-0.07 * Math.sin(TAU * t) * (1 - 0.3 * t)))
  await clock.tween(0.25, (t) => tip((Math.PI / 2) * (0.04 * t + 0.96 * t ** 3), 0.012 * t))
  const flat = spot.clone().add(vec(Math.sin(face) * half, 0, Math.cos(face) * half))
  audio.play('cardLand', { gain: 1, rate: 0.75 }); world.jolt(flat, 0.3); rig.shake(0.12)
  void clock.tween(0.22, (t) => tip(Math.PI / 2 - 0.09 * Math.abs(Math.sin(Math.PI * 1.6 * t)) * (1 - t), 0.012))
  void burst(fx, { at: flat.clone().setY(0.05), kind: 'smoke', count: 22, color: '#b9ad99', intensity: 0.5, dir: UP, spread: 1, speed: [0.9, 2.2], drag: 3.6, size: [0.3, 0.7], life: [0.4, 0.9], area: vec(0.5, 0.01, 0.7), floor: 0.02 })
  await clock.wait(0.1)
  // Letztes Wölkchen über der Tasse: aus
  void burst(fx, { at: cup.clone().setY(1.05), kind: 'smoke', count: 9, color: '#cfc8c0', intensity: 0.6, dir: UP, spread: 0.3, speed: [0.5, 1.1], drag: 1.6, size: [0.25, 0.5], life: [0.6, 1.1], area: vec(0.15, 0, 0.15) })
  audio.play('petals', { gain: 0.3, rate: 0.8 })
  void fx.labels.pop('Pazienza…', mid.clone().setY(lerp(2.7, 2.15, wide)), { kind: 'zuruf', dur: 0.6, rise: 0.05 })
  await clock.wait(0.24)
  void fx.labels.pop('Il caffè è freddo.', cup.clone().add(vec(0.45, 1.5, 0)), { kind: 'klein', dur: 0.36, rise: 0.1 })
  await clock.wait(0.75)
  // Auch die letzte Karte holt er sich noch
  const again = new HandShadow(fx, 1); world.mood(1, 0.9); void post.dim(0, 0.5)
  audio.play('cardSlide', { gain: 0.6, rate: 0.85, delay: 0.12 })
  const lie = hero.pose
  await Promise.all([rig.home(0.85), clock.tween(0.82, (t) => {
    const go = smooth(0, 0.35, t), back = smooth(0.38, 1, t)
    again.set(lerp(0, flat.x, go) * (1 - 0.6 * back), lerp(lerp(-7, flat.z + 0.5, go), -8.6, back), 0.15, 0.8 * go * (1 - smooth(0.85, 1, t)), 0.2 + 0.8 * back)
    hero.root.position.set(lerp(lie.pos.x, lie.pos.x * 0.4, back), rest, lerp(lie.pos.z, -8.8, back)); hero.root.quaternion.copy(lie.quat).premultiply(yaw.setFromAxisAngle(UP, -0.5 * back))
  })])
  again.dispose()
}

/** Ruhige Fassung: Licht, Klang und Zuruf, keine Fahrt */
async function calmEnd(fx: Fx, winner: Player) {
  const { world } = fx, won = winner === 0, shown = fx.cards.filter((c) => c.root.position.y > -1)
  fx.audio.play(won ? 'winFanfare' : 'loseCadence')
  world.mood(won ? 1.4 : 0.4, 0.8)
  await Promise.all(shown.map((c) => c.fly({ ...c.pose, pos: vec(c.root.position.x * 0.4, c.root.position.y, won ? 8 : -8) }, { dur: 0.7, ease: outQuad })))
  await fx.labels.pop(won ? 'Vincisti!' : 'Pazienza…', vec(0, 0.5, 0), { kind: 'zuruf', dur: 1.2, rise: 0 })
}
