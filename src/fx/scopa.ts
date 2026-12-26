import * as THREE from 'three'
import type { CardView, Pose } from '../cards/card.ts'
import { inCubic, inOutCubic, inOutSine, inQuad, outBack, outCubic, outExpo, outQuad } from '../core/ease.ts'
import { clamp, lerp, reducedMotion, rnd, smooth } from '../core/util.ts'
import { SETTEBELLO } from '../game/types.ts'
import type { Shot } from '../stage/camera.ts'
import type { Fx, Take } from './context.ts'
import { burst, hot, ring } from './particles.ts'
import { getKit, type Kit } from './scopa/kit.ts'
import { exposure, facing, Frame, keepIn, mixShot, orient, TAU, turned, V } from './scopa/staging.ts'
import type { Letter } from './scopa/title.ts'
import { goldenSeven } from './settebello.ts'

export interface ScopaInfo {
  /** Settebello ist mit dabei */
  settebello: boolean
  /** Die wievielte Scopa dieses Spielers in dieser Handrunde, ab 1 */
  nth: number
}

/** Baut Buchstaben, Besen und Wirbel vorab, damit die erste Scopa nicht ruckelt. Beim Laden aufrufen. */
export function prepareScopa(fx: Fx): void { getKit(fx) }

/** Scopa (Stufe 5): Karte schlägt ein, der Marmor reißt, ein goldener Besen fegt den Tisch leer, der Ätna bricht aus, SCOPA! */
export async function scopa(fx: Fx, take: Take, info: ScopaInfo): Promise<void> {
  if (reducedMotion()) return calmScopa(fx, take)
  const show = new Show(fx, take, info)
  try { await show.run() } finally { show.end() }
}

/** Zeiten nach den Klängen: scopaCharge reißt nach 1,56 s ab, scopaHit hat seinen Schlussschlag 1,04 s nach dem Einschlag */
const CHARGE = 1.56, STOP = 0.1, RAMP = 0.12, SWEEP = 0.885
const HIT = V(0, 0, -0.3)
/** Schlussbild: tief über dem Marmor, zwischen Lampe und Tisch hindurch auf das Fenster */
const EYE = 3

class Show {
  private fx: Fx; private take: Take; private info: ScopaInfo; private k: Kit
  private lava: boolean
  private accent: THREE.Color; private pale: THREE.Color
  private wide: number
  /** Laufende Nebenbewegungen, auf die am Ende gewartet wird */
  private side: Promise<unknown>[] = []
  private stop: () => void
  /** Schlussbild und seine Bildebenen für Schrift und Karten */
  private far: Shot; private near: Shot; private word: Frame; private fan: Frame
  private order: CardView[]
  /** Die goldene 7, wenn sie dabei ist, und die Karte, die im Schlussbild vorn steht */
  private seven: CardView | null; private front: CardView
  /** Wie stark die Belichtung der Karten nachgeregelt wird */
  private meter = 0
  private landed = new Set<Letter>()
  /** Handkarten im Vordergrund, sie weichen aus dem Bild */
  private hands: CardView[]

  constructor(fx: Fx, take: Take, info: ScopaInfo) {
    this.fx = fx; this.take = take; this.info = info; this.k = getKit(fx)
    this.lava = take.player === 1; this.wide = fx.layout.wide
    this.accent = this.lava ? hot('#ff4a14', 1.7) : hot('#ffb53a', 1.6); this.pale = this.lava ? hot('#ff9a5a', 1.5) : hot('#ffe2a0', 1.5)
    this.order = [...take.taken, take.card]
    this.seven = info.settebello ? this.order.find((c) => c.id === SETTEBELLO) ?? null : null; this.front = this.seven ?? take.card
    this.hands = fx.cards.filter((c) => !this.order.includes(c) && c.root.position.z > 3 && c.root.position.y > 0.4)
    this.far = { pos: V(0, EYE, 12), look: V(0, EYE, -20), fov: 50, roll: 0 }; this.near = { pos: V(0, EYE, 10.9), look: V(0, EYE, -20), fov: 50, roll: 0 }
    const a = fx.stage.rig.aspect
    this.word = new Frame(this.near, a, 8.4); this.fan = new Frame(this.near, a, 7.2)
    const k = this.k; k.reset(); k.root.visible = true
    k.title.tint(this.lava); k.cracks.tint(this.lava)
    k.tails.u.uC.value.copy(this.accent); k.threads.u.uC.value.copy(this.accent).multiplyScalar(0.55); k.funnel.u.uC.value.set(this.lava ? 0xff5a20 : 0xffb050).multiplyScalar(0.5)
    k.broom.u.uHotC.value.copy(this.accent)
    this.stop = fx.clock.onTick((_, t) => {
      k.time.value = t % 600
      for (const c of this.order) c.u.uTone.value = lerp(1, exposure(c, fx.stage), this.meter)
      if (k.tails.mesh.visible) k.tails.update((i) => this.order[i]?.root.position ?? null)
    })
    for (const c of this.order) c.halt()
  }
  private go(p: Promise<unknown>) { this.side.push(p) }
  private play(...a: Parameters<Fx['audio']['play']>) { this.fx.audio.play(...a) }
  private cam(s: Shot) { void this.fx.stage.rig.move(s, 0) }

  /** Handkarten zum Spieler hin aus dem Bild ziehen, 0 = am Platz */
  private duck(k: number) { for (const c of this.hands) c.mesh.position.set(0, -0.3 * k, 3.6 * k) }

  async run() {
    if (this.seven) { const u = this.seven.u.uGold; this.go(this.fx.clock.tween(1.2, (t) => { u.value = 0.7 * t })) }
    await this.charge()
    await this.strike()
    await this.sweep()
    await this.word3d()
    await this.homeward()
    await Promise.all(this.side)
  }
  /** Alles auf Anfang, auch nach einem Abbruch */
  end() {
    const { fx, k } = this
    this.stop(); k.reset(); fx.clock.scale = 1
    fx.stage.post.u.uDim.value = 0; fx.stage.post.u.uExposure.value = 1; fx.stage.post.u.uSaturation.value = 1; fx.stage.post.glow(0.55)
    this.duck(0)
    this.order.forEach((c, i) => { c.halt(); c.calm(); c.set(this.take.toPile[i]!) })
  }

  // ---------- 1 Atem anhalten ----------
  private async charge() {
    const { fx, k, take, wide } = this, { clock, world, stage } = fx, card = take.card, from = card.pose, rig = stage.rig
    this.play('cardLift'); this.play('scopaCharge')
    world.mood(0.3, 0.9); void stage.post.dim(0.45, 0.9, V(0, 3, 0), 0.5)
    const start = rig.shot, high: Shot = { pos: V(-1.7, 5.4, lerp(9.4, 8.2, wide)), look: V(0, 3.0, 0), fov: lerp(50, 46, wide), roll: -0.05 }, low: Shot = { pos: V(-1.6, lerp(6.6, 5.4, wide), lerp(6.6, 6.0, wide)), look: V(0, 0.4, -0.1), fov: 52, roll: 0.05 }
    const hover = V(0, 4.0, 0.4), top = V(0, 4.75, 0.2), mid = from.pos.clone().lerp(hover, 0.5).add(V(0, 1.2, take.player === 0 ? 0.8 : 0))
    const curve = new THREE.QuadraticBezierCurve3(from.pos, mid, hover), q = new THREE.Quaternion(), land = this.flat(), base = take.taken.map((c) => c.pose), phase = take.taken.map(() => rnd(0, 9))
    k.threads.mesh.visible = true; k.threads.u.uMode.value = 0; k.threads.u.uW.value = 0.028
    const cam = stage.rig.camera, eye = V()
    // Adern pulsieren wie ein Herzschlag, immer schneller
    for (const [at, p] of [[0.35, 0.25], [0.75, 0.35], [1.05, 0.45], [1.28, 0.6]] as const) this.go(clock.wait(at).then(() => world.veins(HIT, p, 0.5, this.accent)))
    await clock.tween(CHARGE, (t) => {
      const s = t * CHARGE, up = outCubic(clamp(s / 0.62)), wait = smooth(0.5, 1.22, s), back = smooth(1.12, 1.32, s), fall = clamp((s - 1.3) / (CHARGE - 1.3)), drop = fall ** 3.2
      // Karte: steigt, schwebt, holt aus, stürzt
      const p = card.root.position
      curve.getPoint(up, p); p.lerp(top, back); p.y += 0.12 * wait; p.lerp(land.pos, drop)
      const shiver = 0.018 * wait * (1 - fall); p.x += Math.sin(s * 71) * shiver; p.y += Math.sin(s * 83 + 1) * shiver
      const z = lerp(from.scale, 1.35, up); keepIn(p, cam, 0.56 * z, 0.86 * z, smooth(0.15, 0.6, up) * (1 - smooth(0, 0.3, fall)))
      facing(p, cam.position, q); turned(q, Math.sin(s * 2.2) * 0.12 * wait - 0.1 * back, -0.75 * back)
      card.root.quaternion.copy(from.quat).slerp(q, smooth(0, 0.85, up)).slerp(land.quat, smooth(0.35, 1, drop))
      card.root.scale.setScalar(lerp(from.scale, 1.35, up) * (1 + 0.12 * wait - 0.02 * fall)); card.bend(0.35 * Math.sin(Math.PI * up) - 0.5 * back + 0.5 * drop)
      card.u.uRim.value.copy(this.accent).multiplyScalar(0.32 * wait + 0.16 * back)
      // Tischkarten zittern, die Kanten heben sich zur Karte hin
      take.taken.forEach((c, i) => {
        const b = base[i]!, press = 1 - smooth(0.6, 0.95, fall), a = wait * wait * press, w = s * 46 + phase[i]!
        c.root.position.set(b.pos.x + Math.sin(w * 1.3) * 0.022 * a, b.pos.y + (0.05 + 0.03 * Math.sin(w * 2.1)) * a + 0.1 * back * press, b.pos.z + Math.cos(w * 1.7) * 0.022 * a)
        c.root.quaternion.copy(b.quat); turned(c.root.quaternion, Math.sin(w) * 0.035 * a, Math.sin(w * 1.9) * 0.05 * a, Math.cos(w * 1.5) * 0.05 * a); c.bend(0.3 * a, i % 2 ? 'diag' : 'short')
        c.u.uRim.value.copy(this.accent).multiplyScalar(0.4 * a * (0.6 + 0.4 * Math.sin(s * 14 + i)))
      })
      this.duck(inOutCubic(clamp((s - 0.3) / 0.7))); this.meter = smooth(0, 0.15, s)
      // Die Fäden enden hinter der Karte, ihr Bild bleibt frei
      k.threads.u.uTo.value.copy(p).addScaledVector(eye.copy(p).sub(cam.position).normalize(), 0.4); k.threads.u.uAmt.value = smooth(0.15, 0.8, s) * (1 - smooth(1.2, 1.4, s)) * 0.9
      this.cam(s < 1.25 ? mixShot(start, high, inOutSine(clamp(s / 1.25))) : mixShot(high, low, inQuad(clamp((s - 1.25) / (CHARGE - 1.25)))))
    })
    k.threads.u.uAmt.value = 0
  }
  /** Lichtstoß: hebt nur, was schon leuchtet, die Schatten bleiben schwarz */
  private punch(k: number, dur: number) { const u = this.fx.stage.post.u.uExposure; this.go(this.fx.clock.tween(dur, (t) => { u.value = 1 + (k - 1) * (1 - t) ** 2 }, undefined, { real: true })) }
  /** Lage der gespielten Karte nach dem Einschlag */
  private flat(): Pose { return { pos: V(HIT.x, 0.05 + 0.012 * this.take.taken.length, HIT.z + 0.25), quat: new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), 0.06), scale: 1.35 } }

  // ---------- 2 Einschlag ----------
  private async strike() {
    const { fx, k, take } = this, { clock, world, stage } = fx, post = stage.post, card = take.card, at = HIT.clone()
    this.play('scopaHit')
    card.set(this.flat()); card.bend(0); card.u.uRim.value.copy(this.accent).multiplyScalar(0.3)
    world.jolt(at, 1); world.veins(at, 0.8, 3, this.accent); world.mood(0.7, 0.25)
    stage.rig.shake(0.95); post.glow(0.4)
    void post.flash(this.lava ? 0xff5a20 : 0xffa040, 0.05, 0.25); this.punch(1.4, 0.4); void post.shock(at, 0.75, 0.8, 1.5); void post.aberration(0.7, 0.5); void post.dim(0, 0.3)
    k.cracks.mesh.visible = true; k.cracks.mesh.position.x = at.x; k.cracks.mesh.position.z = at.z; k.cracks.u.uGlow.value = 1.1
    this.go(clock.wait(0.25).then(() => clock.tween(0.5, (t) => { k.cracks.u.uGlow.value = lerp(1.1, 0.32, t) })))
    this.go(clock.tween(0.5, (t) => { k.cracks.u.uOpen.value = 0.12 + 0.88 * t }, outCubic))
    void fx.light(V(at.x + 0.5, 3.6, at.z + 3.6), this.lava ? 0xff5a20 : 0xffb040, 18, 0.7, 14)
    this.go(ring(fx, V(at.x, 0.02, at.z), this.accent, { size: 5.5, dur: 0.6, width: 0.1, intensity: 0.8 }))
    // Funken an den vier Kanten, die Karte selbst bleibt frei
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) this.go(burst(fx, { at: V(at.x + x * 0.78, 0.08, at.z + 0.25 + z * 1.18), kind: 'spark', count: 40, color: [this.accent, this.pale], intensity: 0.55, speed: [3.5, 10.5], dir: V(x, 0.45, z), spread: 0.62, gravity: 9, drag: 1.1, size: [0.08, 0.2], life: [0.4, 1.1], floor: 0.01, area: V(z ? 0.6 : 0.03, 0.02, x ? 1 : 0.03) }))
    this.go(burst(fx, { at: at.clone().setY(0.06), kind: 'smoke', count: 26, color: [new THREE.Color(0.32, 0.25, 0.18)], speed: [1.5, 4], dir: V(0, 0.15, 0), spread: 1, drag: 2.4, size: [0.7, 1.5], life: [0.5, 1.0], area: V(0.4, 0, 0.5) }))
    if (this.info.nth >= 2) this.flames()
    // Hit-Stop: Ein Wimpernschlag Stillstand, dann bricht alles los
    clock.scale = 0.03
    await clock.wait(STOP, { real: true })
    void clock.slowTo(1, RAMP)
  }
  /** Feuerring ab der zweiten Scopa */
  private flames() {
    const { fx, k } = this, m = k.fire.mesh, big = this.info.nth >= 3
    m.visible = true; m.position.set(HIT.x, 0, HIT.z)
    this.go(fx.clock.tween(big ? 1.5 : 1.2, (t) => { const r = lerp(0.7, big ? 4.6 : 3.9, outCubic(t)); m.scale.set(r, (big ? 2.1 : 1.5) * smooth(0, 0.12, t) * (1 - 0.6 * t), r); k.fire.u.uAmt.value = smooth(0, 0.06, t) * (1 - smooth(0.6, 1, t)) }).then(() => { m.visible = false }))
  }

  // ---------- 3 Der Besen fegt ----------
  private async sweep() {
    const { fx, k, take, wide } = this, { clock, stage } = fx, { broom, funnel, threads, tails } = k, n = take.taken.length, hero = take.card
    this.play('scopaWind', { gain: 0.9 })
    broom.group.visible = funnel.mesh.visible = threads.mesh.visible = tails.mesh.visible = true
    threads.u.uMode.value = 1; threads.u.uW.value = 0.03; threads.u.uR.value.set(lerp(1.25, 1.7, wide), lerp(1.9, 2.7, wide)); threads.u.uH.value = 6
    const from = this.order.map((c) => c.pose), q = new THREE.Quaternion(), nrm = V(), top = V(), dir = V()
    const begin = stage.rig.shot, R = lerp(1.35, 2.0, wide)
    this.go(burst(fx, { at: V(0, 0.4, 0), kind: 'chip', count: 90, color: [new THREE.Color('#e0a640'), new THREE.Color('#b97a26'), new THREE.Color('#f3cf7a')], speed: [1.5, 5], dir: V(0, 1, 0), spread: 0.6, drag: 0.8, size: [0.08, 0.2], life: [0.6, 1.2], swirl: 4.5, area: V(1.3, 0.3, 1.3), stagger: 0.35 }))
    this.go(burst(fx, { at: V(0, 0.4, 0), kind: 'ember', count: 130, color: [this.accent, this.pale], speed: [2, 6], dir: V(0, 1, 0), spread: 0.35, drag: 0.5, size: [0.05, 0.12], life: [0.6, 1.3], swirl: 5, area: V(1.5, 0.3, 1.5), stagger: 0.5 }))
    await clock.tween(SWEEP, (t) => {
      const s = t * SWEEP, off = smooth(0.6, SWEEP, s), launch = clamp((s - 0.62) / (SWEEP - 0.62)) ** 2.2
      // Besen fährt aus dem Riss, dreht sich wie ein Kreisel und schießt dann zum Fenster hinaus
      const b = broom.group
      b.position.set(Math.sin(s * 9) * 0.12, lerp(-5.2, 0, outBack(clamp((s - 0.01) / 0.24))) + launch * 5.5, -0.1 - launch * 18)
      b.rotation.set(Math.cos(s * 11) * 0.1 - 1.25 * smooth(0, 0.5, launch), 0, Math.sin(s * 11) * 0.1)
      broom.spin(s * 15 + s * s * 9); broom.u.uFlare.value = smooth(0.12, 0.36, s) * (1 - smooth(0, 0.35, launch)); broom.u.uLag.value = 1.1 * smooth(0.05, 0.4, s) * (1 - launch); broom.u.uHot.value = 0.35 + 0.6 * launch + 0.6 * (1 - smooth(0, 0.3, s))
      const wind = smooth(0.05, 0.25, s) * (1 - off)
      funnel.u.uAmt.value = wind * 0.2; threads.u.uAmt.value = wind * 0.75
      // Genommene Karten: hochgeschleudert, dann in einer Schraube um den Besen
      take.taken.forEach((c, i) => {
        const a = from[i]!, lag = i * 0.035, u = Math.max(0, s - lag), grab = outCubic(clamp(u / 0.3)), ang0 = Math.atan2(a.pos.z, a.pos.x + 0.001) + i * (TAU / Math.max(2, n)) * grab, ang = ang0 + 2.2 * u + 8.2 * u * u
        const rad = lerp(Math.hypot(a.pos.x, a.pos.z), R * (0.94 + 0.12 * Math.sin(i * 2.4)), grab), y = lerp(a.pos.y, 0.9 + (3.9 * u / SWEEP) * lerp(0.62, 1.05, n < 2 ? 0.7 : i / (n - 1)), grab) + 0.9 * Math.sin(Math.PI * clamp(u / 0.34))
        c.root.position.set(Math.cos(ang) * rad, y, Math.sin(ang) * rad)
        nrm.set(Math.cos(ang), 0.25 + 0.3 * Math.sin(u * 13 + i), Math.sin(ang)); dir.set(-Math.sin(ang), 0, Math.cos(ang)); top.set(0, 1, 0).addScaledVector(dir, 0.75)
        orient(nrm, top, q); turned(q, Math.sin(u * 9 + i * 2) * 0.35, 0.3 * Math.sin(u * 17 + i), 0.5 * Math.sin(u * 14 + i * 1.7))
        c.root.quaternion.copy(a.quat).slerp(q, smooth(0, 0.85, grab)); c.root.scale.setScalar(lerp(a.scale, 1.02, grab))
        c.bend(0.75 * Math.sin(u * 15 + i) * grab, i % 2 ? 'diag' : 'long'); c.u.uTwist.value = 0.55 * Math.sin(u * 12 + i * 2) * grab
        c.u.uRim.value.copy(this.accent).multiplyScalar(0.25); tails.power[i] = 0.3 * grab
      })
      // Gespielte Karte tanzt auf der Spitze des Besens
      const h = from[n]!, lift = outCubic(clamp((s - 0.03) / 0.3)), y = Math.max(lerp(h.pos.y, 5.35, lift) + 0.1 * Math.sin(s * 20), launch > 0 ? 0 : b.position.y + 4.98 + 0.6 * smooth(0.1, 0.3, s))
      hero.root.position.set(lerp(h.pos.x, 0, lift), y, lerp(h.pos.z, 0.15, lift) + off * 1.4)
      facing(hero.root.position, stage.rig.camera.position, q); turned(q, 0, -0.25, (1 - smooth(0.05, 0.5, s)) * TAU)
      hero.root.quaternion.copy(h.quat).slerp(q, smooth(0, 0.8, lift)); hero.root.scale.setScalar(lerp(h.scale, 1.25, lift)); hero.bend(-0.3 * Math.sin(Math.PI * lift)); hero.u.uRim.value.copy(this.accent).multiplyScalar(0.6); tails.power[n] = 0
      // Kamera kreist mit und reißt dann hoch zum Fenster
      const az = lerp(-0.26, 0.55, inOutSine(clamp(s / 0.52))) - 0.5 * smooth(0.42, 0.78, s), dist = lerp(lerp(8.9, 7.6, wide), lerp(10.4, 8.3, wide), smooth(0, 0.4, s)), up = smooth(0, 0.34, s)
      const orbit: Shot = { pos: V(Math.sin(az) * dist, lerp(3.1, 3.4, up), Math.cos(az) * dist), look: V(0, lerp(1.0, 2.75, up), 0), fov: 54, roll: lerp(0.03, -0.1, smooth(0, 0.5, s)) }
      this.cam(mixShot(mixShot(begin, orbit, smooth(0, 0.12, s)), this.far, inOutSine(clamp((s - 0.56) / (SWEEP - 0.56)))))
    })
    broom.group.visible = funnel.mesh.visible = threads.mesh.visible = false
  }

  // ---------- 4 Ausbruch und Schriftzug ----------
  private async word3d() {
    const { fx, k } = this, { clock, world, stage } = fx, post = stage.post, { title, tails } = k, F = this.word
    this.play('eruption'); world.erupt(1); world.mood(0.55, 0.3); post.glow(0.32)
    stage.rig.shake(0.7); void post.flash(0xff6a1f, 0.12, 0.35); this.punch(1.4, 0.5); void post.shock(V(0, 6, -40), 0.5, 0.8, 1.4)
    void fx.light(V(0, 3.5, -7), 0xff5a18, 26, 3.4, 26); void fx.light(V(1.5, 5.2, 13.5), 0xffd9a8, 60, 3.8, 22)
    // Glut treibt aus dem Fenster in den Raum
    this.go(burst(fx, { at: V(0, 5.5, -13), kind: 'ember', count: 150, color: [hot('#ff6a1f', 2.4), hot('#ffb53a', 2), hot('#ff3a10', 2.6)], speed: [6, 17], dir: V(0, 0.12, 1), spread: 0.4, drag: 0.6, gravity: 0.6, size: [0.06, 0.15], life: [0.9, 2.2], area: V(3, 1.5, 0.5), stagger: 0.8 }))
    title.group.position.copy(F.center); title.group.quaternion.copy(F.quat)
    const fit = title.arrange(Math.min(F.halfW * 2 * lerp(0.9, 0.84, this.wide), F.halfH * lerp(0.98, 2.9, this.wide)), 1 - this.wide), base = F.up.clone().multiplyScalar(F.halfH * lerp(-0.1, -0.06, this.wide)); title.group.position.add(base)
    // Karten sammeln sich als Fächer unter dem Wort
    tails.power.fill(0.35); tails.power[this.order.length - 1] = 0
    this.go(clock.wait(0.35).then(() => clock.tween(0.3, (t) => { tails.power.fill(0.35 * (1 - t)) })).then(() => { tails.mesh.visible = false }))
    const spots = this.fanPoses()
    this.order.forEach((c, i) => { c.u.uTwist.value = 0; void c.fly(spots[i]!, { dur: 0.4 + 0.03 * i, ease: outCubic, bend: 0.6 }) })
    let golden = false
    const held = clock.onTick((_, t) => { for (const c of this.order) if (!golden || c !== this.seven) c.u.uRim.value.copy(this.accent).multiplyScalar(c === this.front ? 0.3 + 0.1 * Math.sin(t * 5) : 0.1) })
    // Kamera schiebt sich langsam heran
    void stage.rig.move(this.near, 2.1, outQuad, { real: false })
    const live = clock.onTick((_, t) => title.letters.forEach((l, i) => { 
      // Spiegelungen wandern, die Lettern beben mit dem Berg
      l.m.envMapRotation.set(0.05 * Math.sin(t * 1.3), 0.5 * Math.sin(t * 0.9 + i * 0.12), 0)
      if (l.u.uHeat.value < 0.9 && this.landed.has(l)) { const a = 0.006 + 0.012 * l.u.uHeat.value; l.mesh.rotation.set(Math.sin(t * 2.1 + i) * 0.03, Math.sin(t * 1.7 + i * 0.7) * 0.07, Math.sin(t * 37 + i * 2.3) * a); l.mesh.position.x = l.home.x + Math.sin(t * 41 + i * 1.9) * a * fit.k; l.mesh.position.y = l.home.y + Math.sin(t * 47 + i * 2.7) * a * fit.k }
    }))
    // Buchstabe für Buchstabe
    const GAP = 0.105
    await Promise.all(title.letters.map((l, i) => clock.wait(0.02 + i * GAP + (i === 5 ? 0.05 : 0)).then(() => this.slam(l, i, fit.k))))
    this.play('cheer')
    if (this.info.nth >= 2) void this.shout(title.extra[this.info.nth === 2 ? 'DOPPIA!' : 'TRIPLA!'], fit.k)
    // Lichtstreif läuft durch das Wort
    void clock.wait(0.12).then(() => clock.tween(0.55, (t) => { for (const l of title.letters) l.u.uShine.value = lerp(-2.6, 2.8, t) }, inOutSine)).then(() => { for (const l of title.letters) l.u.uShine.value = -9 })
    if (this.seven) {
      // Obendrauf das Settebello: sieben Münzen lösen sich, stürzen zurück, alles Gold glüht noch einmal auf
      await clock.wait(0.12)
      golden = true; post.glow(0.24)
      this.go(goldenSeven(fx, this.seven, { short: true }))
      await clock.wait(0.94)
      stage.rig.shake(0.7); this.punch(1.12, 0.4); void post.shock(this.seven.root.position, 0.5, 0.7, 1.4); world.erupt(1); world.jolt(V(0, 0, 1), 0.9)
      for (const l of title.letters) this.go(clock.tween(0.8, (t) => { l.u.uHeat.value = lerp(0.45, 0.08, outQuad(t)); const w = Math.exp(-t * 5) * Math.sin(t * 24); l.mesh.scale.copy(l.scale).multiplyScalar(1 + 0.07 * w); l.mesh.position.z = 0.3 * fit.k * w }))
      await clock.wait(0.7)
      golden = false; post.glow(0.32)
    } else await clock.wait(1.0)
    live(); held()
  }
  /** Ein Buchstabe schießt an der Kamera vorbei und schlägt in seine Stelle ein */
  private async slam(l: Letter, i: number, k: number) {
    const { fx } = this, { clock, stage } = fx, last = i === 5, m = l.mesh, from = l.home.clone().add(V(l.home.x * lerp(0.4, 0.1, this.wide), lerp(1.2, 0.7, this.wide) * (i % 2 ? 1 : -0.6), lerp(5.8, 4.8, this.wide))), tilt = [rnd(-1, 1) * 0.9, rnd(-1, 1) * 0.9, (i % 2 ? 1 : -1) * 0.8]
    m.visible = true; l.u.uHeat.value = 0.25
    await clock.tween(0.15, (t) => { m.position.lerpVectors(from, l.home, t); m.rotation.set(tilt[0]! * (1 - t), tilt[1]! * (1 - t), tilt[2]! * (1 - t)); m.scale.copy(l.scale).multiplyScalar(1 + 0.25 * (1 - t)) }, inQuad)
    m.position.copy(l.home); m.rotation.set(0, 0, 0); l.u.uHeat.value = 1; this.landed.add(l)
    this.play('stamp', { gain: last ? 1 : 0.55, rate: last ? 0.8 : 0.95 + i * 0.05, pan: clamp(l.home.x / 4, -0.6, 0.6) })
    const at = m.getWorldPosition(V()), F = this.word
    stage.rig.shake(last ? 0.6 : 0.26)
    this.go(burst(fx, { at: at.clone().addScaledVector(F.out, -0.1), kind: 'spark', count: last ? 70 : 26, color: [this.accent, this.pale], speed: [2.5, last ? 9 : 6], dir: F.out, spread: 0.97, gravity: 5, drag: 1.5, size: [0.06, 0.15], life: [0.3, 0.8] }))
    if (last) {
      void stage.post.shock(at, 0.45, 0.6, 1.2); void stage.post.flash(this.lava ? 0xff5a20 : 0xffa850, 0.05, 0.25); this.punch(1.3, 0.35); fx.world.jolt(V(0, 0, 0), 0.8)
      clock.scale = 0.05; void clock.wait(0.07, { real: true }).then(() => clock.slowTo(1, 0.1))
    }
    // Nachschwingen und Abkühlen
    this.go(clock.tween(0.42, (t) => { const w = Math.exp(-t * 5) * Math.sin(t * 26); m.scale.set(l.scale.x * (1 + 0.10 * w), l.scale.y * (1 + 0.10 * w), l.scale.z * (1 - 0.35 * w)); m.position.z = -0.35 * k * w }))
    this.go(clock.tween(0.85, (t) => { l.u.uHeat.value = lerp(1, 0.08, outQuad(t)) }))
  }
  private async shout(l: Letter, k: number) {
    const m = l.mesh, { clock } = this.fx
    await clock.wait(0.1)
    m.visible = true; l.u.uHeat.value = 0.5; m.position.copy(l.home); m.rotation.set(0, 0, 0.05)
    this.play('stamp', { gain: 0.7, rate: 1.25 }); this.fx.stage.rig.shake(0.3)
    this.go(clock.tween(0.3, (t) => { m.scale.copy(l.scale).multiplyScalar(t); m.position.z = l.home.z + (1 - t) * 0.8 * k }, outBack))
    this.go(clock.tween(0.8, (t) => { l.u.uHeat.value = 0.5 * (1 - t) }))
  }
  /** Fächer unter dem Wort, gespielte Karte vorn in der Mitte */
  private fanPoses(): Pose[] {
    const F = this.fan, n = this.take.taken.length, s = lerp(0.9, 1.05, this.wide), y = lerp(-0.62, -0.57, this.wide), eye = this.near.pos
    const pair = n === 1 ? -0.36 * s : 0, pivot = F.at(0, y).addScaledVector(F.up, -2.6 * s).addScaledVector(F.right, pair), spread = Math.min(0.33, (1.2 * Math.asin(clamp((F.halfW - 0.5 * s) / (2.75 * s), 0, 0.75))) / Math.ceil(n / 2))
    let i = -1
    return this.order.map((c) => {
      if (c !== this.front) i++
      else { const p = F.at(0, y - 0.02, 0.5).addScaledVector(F.right, pair); return { pos: p, quat: turned(facing(p, eye), 0.04, 0.05), scale: s * 1.12 } }
      const side = i % 2 ? 1 : -1, a = n === 1 ? 0.3 : side * (Math.floor(i / 2) + 1) * spread
      const p = pivot.clone().addScaledVector(F.up, Math.cos(a) * 2.75 * s).addScaledVector(F.right, Math.sin(a) * 2.75 * s).addScaledVector(F.out, -0.06 * (i + 1))
      return { pos: p, quat: turned(facing(p, eye), -a), scale: s }
    })
  }

  // ---------- 5 Weggefegt, heim in den Stapel ----------
  private async homeward() {
    const { fx, k, take } = this, { clock, world, stage } = fx, { title, tails } = k, n = take.taken.length, F = this.word
    // Der Wind nimmt das Wort von links nach rechts mit
    this.play('whoosh', { gain: 1, rate: 0.75 })
    const all = [...title.letters, ...Object.values(title.extra).filter((l) => l.mesh.visible)]
    all.forEach((l) => {
      const d = 0.05 + 0.24 * clamp(l.home.x / (F.halfW * 1.7) + 0.5), p0 = l.mesh.position.clone(), r = rnd(-0.6, 0.6)
      this.go(clock.wait(d).then(() => {
        const at = l.mesh.getWorldPosition(V())
        this.go(burst(fx, { at, kind: 'ember', count: 34, color: [this.accent, this.pale], speed: [2, 6], dir: F.right.clone().addScaledVector(F.up, 0.35), spread: 0.45, drag: 0.8, size: [0.05, 0.13], life: [0.4, 1.0], area: V(0.35, 0.45, 0.1), stagger: 0.2 }))
        return clock.tween(0.4, (t) => { const e = inCubic(t); l.u.uDis.value = smooth(0, 0.9, t); l.mesh.position.set(p0.x + e * 2.2, p0.y + e * 0.7, p0.z + e * 0.4); l.mesh.rotation.set(r * e, 0.8 * e, -0.35 * e) })
      }).then(() => { l.mesh.visible = false }))
    })
    await clock.wait(0.12)
    world.mood(1, 1.1); this.go(clock.tween(0.8, (t) => { stage.post.glow(lerp(0.32, 0.55, t)) }))
    const trip = stage.rig.home(1.05, 'spiel', inOutCubic)
    this.go(clock.wait(0.55).then(() => clock.tween(0.5, (t) => this.duck(1 - t), outCubic)))
    // Genommene Karten schießen als Schweif in den Stapel
    tails.mesh.visible = true; tails.reset(); tails.mesh.visible = true
    const jobs = take.taken.map(async (c, i) => {
      await clock.wait(0.05 + i * Math.min(0.07, 0.35 / n))
      const a = c.pose, to = take.toPile[i]!, mid1 = a.pos.clone().add(V(-0.6 + 0.3 * i, 1.6, 0.4)), mid2 = to.pos.clone().add(V(0, 3.4, 0)), curve = new THREE.CubicBezierCurve3(a.pos, mid1, mid2, to.pos), q = new THREE.Quaternion()
      this.play('cardFlick', { gain: 0.5, rate: 1 + i * 0.05 })
      await clock.tween(0.52, (t) => {
        const e = t * t * (2.2 - 1.2 * t); curve.getPoint(clamp(e), c.root.position); q.copy(a.quat).slerp(to.quat, smooth(0.1, 0.95, e)); turned(q, TAU * smooth(0, 1, e)); c.root.quaternion.copy(q); c.root.scale.setScalar(lerp(a.scale, to.scale, e)); c.bend(-0.6 * Math.sin(Math.PI * t))
        tails.power[i] = 0.9 * smooth(0, 0.15, t)
      })
      c.set(to); c.bend(0); c.u.uRim.value.setRGB(0, 0, 0)
      this.play('cardLand', { gain: 0.45, rate: 1.1 + i * 0.05 })
      this.go(clock.tween(0.2, (t) => { tails.power[i] = 0.9 * (1 - t) }))
    })
    // Die Scopa-Karte zuletzt: steigt noch einmal, dreht sich und klatscht quer oben drauf
    const card = take.card, a = card.pose, to = take.toPile[n]!, q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), above = to.pos.clone().add(V(this.lava ? 0.8 : -0.8, 3.6, 0.3))
    await clock.tween(0.78, (t) => {
      const e = inOutCubic(t); card.root.position.lerpVectors(a.pos, above, e); card.root.position.y += Math.sin(Math.PI * e) * 0.7
      facing(card.root.position, stage.rig.camera.position, q2); q.copy(a.quat).slerp(q2, smooth(0, 0.3, e)); turned(q, 0, 0, TAU * smooth(0.2, 0.95, e)); card.root.quaternion.copy(q)
      const s = lerp(a.scale, to.scale * 1.7, e); card.root.scale.setScalar(s); card.bend(0.3 * Math.sin(Math.PI * e))
      keepIn(card.root.position, stage.rig.camera, 0.6 * s, 0.92 * s)
    })
    const b = card.pose
    await clock.tween(0.17, (t) => { const e = inCubic(t); card.root.position.lerpVectors(b.pos, to.pos, e); card.root.quaternion.copy(b.quat).slerp(to.quat, smooth(0, 0.9, e)); card.root.scale.setScalar(lerp(b.scale, to.scale, e)); card.bend(-0.5 * (1 - e)); this.meter = 1 - t })
    card.set(to); card.bend(0)
    this.play('stamp'); world.jolt(to.pos, 0.55); stage.rig.shake(0.35)
    this.go(ring(fx, to.pos.clone().setY(to.pos.y + 0.03), this.accent, { size: 1.7, dur: 0.5, width: 0.12, intensity: 0.9 }))
    this.go(burst(fx, { at: to.pos.clone().setY(to.pos.y + 0.05), kind: 'spark', count: 34, color: [this.accent, this.pale], speed: [1.5, 4.5], spread: 0.9, gravity: 7, size: [0.05, 0.13], life: [0.25, 0.6], area: V(0.4, 0, 0.3) }))
    const glow = card.u.uRim.value
    this.go(clock.tween(0.5, (t) => { glow.copy(this.accent).multiplyScalar(1.1 * (1 - outExpo(t))) }))
    // Der leere Marmor glimmt nach
    world.veins(HIT, 0.5, 1.6, this.accent)
    this.go(clock.tween(0.55, (t) => { k.cracks.u.uGlow.value = 0.32 * (1 - t) }, outQuad))
    await Promise.all([...jobs, trip, clock.wait(0.45)])
  }
}

/** Ruhige Fassung: Karte zur Mitte, Wort erscheint, alles in den Stapel. Ohne Fahrt, Blitz und Beben. */
async function calmScopa(fx: Fx, take: Take): Promise<void> {
  const { clock, stage } = fx, k = getKit(fx), all = [...take.taken, take.card], lava = take.player === 1
  k.reset(); k.root.visible = true; k.title.tint(lava)
  const shot = stage.rig.shot, dist = shot.pos.distanceTo(shot.look) * 0.88, F = new Frame(shot, stage.rig.aspect, dist), wide = fx.layout.wide
  const tick = clock.onTick((_, t) => { k.time.value = t % 600; for (const c of all) c.u.uTone.value = Math.min(1, exposure(c, stage)) })
  try {
    fx.audio.play('scopaHit', { gain: 0.6 }); fx.world.veins(HIT, 0.6, 2.4, lava ? 0xff4a14 : 0xffb53a); fx.world.erupt(0.5)
    const step = Math.min(1.1, 4.2 / all.length)
    all.forEach((c, i) => { c.halt(); const p = V((i - (all.length - 1) / 2) * step, 1.2 + i * 0.02, lerp(1.0, 1.3, wide)); void c.fly({ pos: p, quat: facing(p, shot.pos), scale: 1 }, { dur: 0.5 }) })
    k.title.group.position.copy(F.at(0, lerp(0.42, 0.4, wide))); k.title.group.quaternion.copy(F.quat); k.title.arrange(F.halfW * 2 * lerp(0.62, 0.42, wide), 1 - wide)
    for (const l of k.title.letters) { l.mesh.position.copy(l.home); l.mesh.scale.copy(l.scale); l.mesh.rotation.set(0, 0, 0); l.mesh.visible = true; l.u.uDis.value = 1; l.m.roughness = 0.72; l.u.uGoldC.value.multiplyScalar(0.6) } // matt, sonst spiegelt sich die Lampe darin
    await clock.tween(0.6, (t) => { for (const l of k.title.letters) l.u.uDis.value = 1 - t }, outQuad)
    fx.audio.play('cheer', { gain: 0.6 })
    await clock.wait(1.0)
    await clock.tween(0.4, (t) => { for (const l of k.title.letters) l.u.uDis.value = t }, inQuad)
    await Promise.all(all.map((c, i) => c.fly(take.toPile[i]!, { dur: 0.5, arc: 0.4 })))
    fx.audio.play('cardLand')
  } finally { tick(); k.reset(); all.forEach((c, i) => { c.halt(); c.calm(); c.set(take.toPile[i]!) }) }
}
