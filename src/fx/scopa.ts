import * as THREE from 'three'
import { isPart } from '../audio/moments.ts'
import type { CardView, Pose } from '../cards/card.ts'
import { CARD_T } from '../cards/geometry.ts'
import { inCubic, inOutCubic, inOutSine, outBack, outCubic, outQuart } from '../core/ease.ts'
import { clamp, lerp, reducedMotion, rnd, smooth } from '../core/util.ts'
import { SETTEBELLO } from '../game/types.ts'
import { framing } from '../stage/camera.ts'
import type { Fx, Take } from './context.ts'
import { rim } from './scopa/cracks.ts'
import { getKit, type Kit } from './scopa/kit.ts'
import type { Letter } from './scopa/letters.ts'
import { TAU } from './scopa/paint.ts'
import { afloat, Crowd, expose, FLY, GAP, HIT, HOME, LAST, punch, READ, ringing, STOP, swing, turned, V, View, WORD } from './scopa/staging.ts'
import { goldenSeven } from './settebello.ts'
import type { PlaceId } from '../stage/places.ts'

export interface ScopaInfo {
  /** Settebello ist mit dabei */
  settebello: boolean
  /** Die wievielte Scopa dieses Spielers in dieser Handrunde, ab 1 */
  nth: number
}

/** Baut Lettern, Risse und Sterne vorab, damit die erste Scopa nicht ruckelt. Beim Laden aufrufen. */
export function prepareScopa(fx: Fx, place: PlaceId = fx.world.place): void { getKit(fx, place) }

/** Scopa: Stille. Die Karte schlägt ein, der Tisch fliegt leer, der Ätna bricht aus, S-C-O-P-A donnert auf den Marmor, kippt nach hinten weg und ist fort. */
export async function scopa(fx: Fx, take: Take, info: ScopaInfo): Promise<void> {
  if (reducedMotion()) return calmScopa(fx, take, info)
  const show = new Show(fx, take, info)
  try { await show.run() } finally { show.end() }
}

interface Cue { at: number; go: () => void }
/** Karte im Wirbel */
interface Flier { c: CardView; from: Pose; /** Platz im Kreis */ slot: number; lag: number; /** Umdrehungen beim Hochreißen */ turns: number; /** Schräglage und Takt des Schaukelns */ lean: number; sway: number; /** zeigt am Ende den Rücken */ under: boolean; back: Pose }

class Show {
  private fx: Fx; private take: Take; private info: ScopaInfo; private k: Kit
  private wide: number
  /** Schlussbild, nach ihm richtet sich alles aus */
  private view: View
  private shot
  private zoom: number; private horizon: number; private homeHorizon: number
  private hero: CardView; private flat: Pose; private hover: Pose; /** Schwebt über dem Schriftzug */ private float: Pose
  private fliers: Flier[]
  private crowd: Crowd
  /** Sekunden beim letzten Bild, für `crowd` */
  private seen = 0
  private hands: { c: CardView; mine: boolean; k: number }[]
  /** Eigenes Licht für den Gegner im Dunkeln, 0..1 */
  private face = 0
  private tones = new Map<CardView, number>()
  private stop: () => void
  private at: THREE.Vector3
  /** Belichtung des ganzen Bildes und zusätzliche Verdunklung der Lampen über dem Tisch */
  private light = 1
  private dark = 1
  /** Kreisbahn der Karten im Bild: Mitte, Halbachsen, Höhe über dem Tisch */
  private orbit = { v: 0, u: 0, h: 0, y: 0 }

  constructor(fx: Fx, take: Take, info: ScopaInfo) {
    this.fx = fx; this.take = take; this.info = info; const k = this.k = getKit(fx), w = this.wide = fx.layout.wide, { rig } = fx.stage
    this.shot = rig.shotFor('spiel'); const quiet = framing(rig.aspect); this.homeHorizon = quiet.horizon; rim.value = quiet.edgeZ; this.zoom = lerp(1.12, 1.05, w); this.horizon = lerp(0.385, 0.42, w)
    const view = this.view = new View(rig.closer(this.shot, this.zoom, this.horizon), rig.aspect)
    this.crowd = new Crowd(k.look.recede); k.reset(); if (info.nth > 1) k.title.badge(info.nth); k.title.arrange(view, lerp(0.86, 0.95, w), lerp(0.93, 0.56, w), lerp(1.3, 1, w))
    this.hero = take.card
    const all = [...take.taken, take.card]; for (const c of all) c.halt()
    this.at = view.over(0.5, lerp(0.565, 0.61, w), 0)
    this.flat = { pos: this.at.clone().setY(0.16), quat: new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), 0.05), scale: lerp(1.18, 1.06, w) }
    const mid = view.over(0.5, lerp(0.51, 0.475, w), 1.75); this.float = { pos: mid, quat: view.card.clone(), scale: view.fit(mid, 0.3, lerp(0.17, 0.215, w)) }
    const home = new View(this.shot, rig.aspect), high = home.over(0.5, lerp(0.53, 0.57, w), lerp(3, 2.6, w)); this.hover = { pos: high, quat: view.card.clone(), scale: home.fit(high, 0.36, 0.3) }

    // Der Wirbel: genommene Karten, dazu die obersten aus dem eigenen Stapel, notfalls dem anderen, damit es immer ein Sturm wird
    const top = (who: 0 | 1) => { const p = fx.layout.pile(who, 0).pos; return fx.cards.filter((c) => !all.includes(c) && c.flat && Math.abs(c.root.position.x - p.x) < 0.25 && Math.abs(c.root.position.z - p.z) < 0.25 && c.root.position.y > 0).sort((a, b) => b.root.position.y - a.root.position.y) }
    const extra = [...top(take.player), ...top(take.player === 0 ? 1 : 0)].slice(0, Math.max(0, 7 - take.taken.length))
    const list = [...take.taken, ...extra], side = (c: CardView) => Math.atan2(-(c.root.position.z - this.at.z), c.root.position.x - this.at.x + 0.01), sorted = [...list].sort((a, b) => side(a) - side(b)), turn = list.length ? side(sorted[0]!) : 0
    this.fliers = list.map((c, i) => ({ c, from: c.pose, slot: turn + (sorted.indexOf(c) / list.length) * TAU, lag: i * 0.018, turns: (i % 2 ? 1 : -1) * (1 + (i % 2)), lean: rnd(-0.45, 0.45), sway: rnd(0, TAU), under: i % 3 === 2, back: i < take.taken.length ? take.toPile[i]! : c.pose }))
    const rest = fx.cards.filter((c) => !all.includes(c) && !extra.includes(c) && c.flat && c.root.position.y > 0), over = (a: THREE.Vector3, b: THREE.Vector3) => a.y > b.y && Math.hypot(a.x - b.x, a.z - b.z) < 0.25
    this.crowd.lying = rest.filter((c) => !rest.some((o) => over(o.root.position, c.root.position))).map((c) => c.root)
    this.hands = fx.cards.filter((c) => !all.includes(c) && !c.flat && c.root.position.y > 0).map((c) => ({ c, mine: c.root.position.z > 0, k: rnd(-1, 1) }))
    k.wisp.place(fx.world, view.sheet)
    k.extra.begin({ view, wide: w, at: this.at, letters: k.title.letters, path: (a, spread, out) => this.ring(a, spread, out) })
    // Läuft nach dem Raumlicht der Welt: Das Gesicht bleibt im Dunkeln sichtbar
    this.stop = fx.clock.onTick((_, t) => {
      const g = fx.world.guest.u.uLevel, { lamp, fill, moon, post } = fx.stage; g.value = Math.max(g.value, this.face); k.wisp.u.uTime.value = t % 600
      lamp.intensity *= this.dark; fill.intensity *= this.dark; moon.intensity *= this.dark ** 1.6; post.u.uExposure.value = this.light
      for (const [c, want] of this.tones) c.u.uTone.value = want > 0 ? lerp(1, expose(c, fx.stage, 1 / this.light), want) : 1
    })
  }
  /** So viele Sekunden nach seinem Einsatz kommt der laufende dran, das Bild springt ja in Schritten */
  private over = 0
  private play(...a: Parameters<Fx['audio']['play']>) { if (isPart(a[0])) this.fx.clock.sync(this.over); this.fx.audio.play(...a) }
  /** Ein Akt: `frame` bekommt die Sekunden seit Beginn, die Einsätze kommen je einmal dran */
  private act(dur: number, frame: (s: number) => void, cues: Cue[]) {
    const left = [...cues].sort((a, b) => a.at - b.at)
    return this.fx.clock.tween(dur, (t) => { const s = t * dur; while (left.length && s >= left[0]!.at) { const c = left.shift()!; this.over = s - c.at; c.go() } frame(s) }, undefined, { real: true })
  }
  private cam(zoom: number, horizon: number, x: number, roll: number) { const { rig } = this.fx.stage, s = rig.closer(this.shot, zoom, horizon, x); s.roll = roll; void rig.move(s, 0) }

  async run() {
    await this.act(READ, (s) => this.storm(s), this.stormCues())
    if (this.info.settebello) await this.golden()
    await this.act(HOME, this.homeward(), this.homeCues())
  }
  /** Alles auf Anfang, auch nach einem Abbruch */
  end() {
    const { fx, k } = this
    this.stop(); k.reset(); void fx.stage.rig.home(0); fx.clock.scale = 1; fx.stage.post.u.uExposure.value = 1; fx.stage.post.glow(0.55)
    this.fliers.forEach((f) => { f.c.halt(); f.c.calm(); f.c.set(f.back) }); this.hero.halt(); this.hero.calm(); this.hero.set(this.take.toPile.at(-1)!)
    for (const h of this.hands) { h.c.mesh.position.set(0, 0, 0); h.c.mesh.rotation.set(0, 0, 0) }
  }

  // ---------- Stille, Schlag, Sturm, Schrift ----------
  private stormCues(): Cue[] {
    const { fx, k, take } = this, { world, clock, stage } = fx, mine = take.player === 0, cue = (at: number, go: () => void): Cue => ({ at, go })
    return [
      // Die Lampe flackert und geht aus, nur ein Rauchfaden bleibt
      cue(0, () => { this.play('scopaOpen'); this.play('cardLift'); this.play('scopaCharge', { rate: 1.5 / 1.1, delay: 0.05, gain: 0.9 }); world.mood(0.5, 0.07) }),
      cue(0.09, () => world.mood(0.85, 0.05)), cue(0.17, () => world.mood(0.3, 0.05)), cue(0.24, () => world.mood(0.6, 0.05)), cue(0.31, () => { world.mood(0, 0.22); stage.post.glow(0); k.wisp.group.visible = true }),
      cue(0.34, () => this.play('heartbeat', { gain: 0.9 })), cue(0.8, () => this.play('heartbeat', { gain: 1.1, rate: 1.05 })),
      // Er schaut auf, das Lachen vergeht ihm, dann sieht er sie fallen
      cue(0.36, () => world.guest.react('denkt', 1)),
      cue(HIT - 0.09, () => world.guest.react(mine ? 'schock' : 'freut', this.info.settebello ? 6.4 : 4.4)),
      cue(HIT, () => {
        this.play('scopaTheme'); this.play('scopaHit'); this.play('cardStorm', { delay: STOP })
        clock.scale = 0.02; stage.rig.shake(0.75); k.crack.put(this.at.x, this.at.z, 0.3 * k.look.crack.turn, lerp(1, k.look.crack.wide, this.wide)); k.star.group.position.copy(this.flat.pos); k.star.group.quaternion.copy(this.view.sheet)
        world.jolt(this.at, 1)
      }),
      cue(HIT + STOP, () => {
        clock.scale = 0.55; world.mood(0.1, 0.1); stage.post.glow(0.16); this.seams(1, 2.4)
        k.look.burst(k.debris, this.at.clone().setY(0.1)); k.extra.hit()
      }),
      // Der Berg antwortet
      cue(HIT + 0.29, () => { world.erupt(1); this.play('eruption') }),
      cue(HIT + 0.5, () => this.play('whoosh', { gain: 0.8, rate: 1.15, pan: 0.4 })),
      cue(WORD - 0.02, () => { clock.scale = 1 }),
      ...k.title.letters.map((l, i) => cue(WORD + i * GAP, () => this.land(l, i))),
      ...(this.info.nth > 1 ? [cue(LAST + 0.32, () => this.land(k.title.badge(this.info.nth), 5))] : []),
    ]
  }
  /** Licht durch die Fugen des Tisches, wo der Ort welche hat */
  private seams(power: number, dur: number) { const { veins } = this.k.look; if (veins) this.fx.world.veins(this.at, power, dur, veins) }
  /** Ein Buchstabe schlägt auf: Beben, Riss, Staub, Splitter */
  private land(l: Letter, i: number) {
    const { fx, k, view } = this, { stage, world } = fx, last = i === 4, foot = l.home.clone().addScaledVector(view.up, -l.half[1])
    this.play('letterSlam', { gain: last ? 1.15 : i === 5 ? 0.55 : 0.8, rate: last ? 0.8 : i === 5 ? 1.25 : 0.92 + i * 0.05, pan: clamp(l.home.x / 4, -0.6, 0.6) })
    stage.rig.shake(last ? 0.62 : i === 5 ? 0.2 : 0.34)
    if (i < 5) { k.small[i]!.put(foot.x, foot.z - 0.12, i * 1.9 * k.look.crack.turn, lerp(0.8, 1, this.wide)); world.jolt(foot, last ? 0.9 : 0.4) }
    if (last) { this.play('scopaClose'); this.seams(0.7, 2.2) }
    k.look.land(k.debris, l, V(l.home.x, 0.12, foot.z), last); if (i < 5) k.extra.land(l, i)
  }
  private storm(s: number) {
    const { k, wide } = this, t = s - HIT, f = t - STOP
    // Kamera: Atem anhalten, beim Schlag ins Bild gerissen, dann langsam auf den Schriftzug zu
    let zoom = t < 0 ? lerp(1, 1.075, inOutSine(clamp(s / HIT))) : t < STOP ? 1.13 : lerp(0.985, this.zoom, inOutSine(clamp(f / (LAST - HIT - STOP)))) + 0.14 * punch(f, 14)
    let roll = t < 0 ? 0.012 * smooth(0.3, HIT, s) : t < STOP ? -0.03 : 0.018 * Math.cos(f * 1.5) * (1 - smooth(1.4, 2.4, f)) - 0.045 * punch(f, 9)
    k.title.letters.forEach((_, i) => { const d = s - WORD - i * GAP, big = i === 4 ? 2.2 : 1; zoom += 0.018 * big * punch(d, 11); roll += (i % 2 ? 0.009 : -0.009) * big * punch(d, 8) })
    this.cam(zoom, lerp(this.homeHorizon, this.horizon, smooth(0, LAST, s)), t < 0 ? 0 : 0.16 * Math.sin(f * 1.9) * (1 - smooth(1.2, 2.2, f)), roll)
    // Im Dunkeln leuchten nur die Karte und der Gegner, danach Lava, Lettern und Karten
    this.face = t < 0 ? smooth(0.05, 0.5, s) : lerp(1, 0.8, smooth(0, 0.5, f)); this.light = t < 0 ? lerp(1, 0.42, smooth(0.12, 0.55, s)) : 1; this.dark = t < 0 ? 1 : 0.38
    const late = smooth(WORD - 0.35, WORD + 0.2, s), o = this.orbit; o.v = lerp(lerp(0.62, 0.62, wide), lerp(0.5, 0.52, wide), late); o.u = lerp(lerp(0.42, 0.34, wide), lerp(0.36, 0.3, wide), late); o.h = lerp(lerp(0.24, 0.24, wide), lerp(0.135, 0.12, wide), late); o.y = lerp(3.4, 0.35, late)

    this.liftHero(s); this.tones.set(this.hero, smooth(0, 0.3, s))
    // Tischkarten zittern im Dunkeln, dann reißt es sie hoch
    this.fliers.forEach((l, i) => { if (t < STOP) this.shiver(l, i, s); else this.whirl(l, i, f, s); this.tones.set(l.c, t < 0 ? 0 : t < STOP ? 0.45 : 0.92) })
    if (t > STOP) this.apart(s, this.flying, this.hero, s < WORD + 0.15)
    this.throwHands(s)

    k.wisp.u.uAmt.value = smooth(0.35, 0.6, s) * (1 - smooth(HIT, HIT + 0.3, s)); k.wisp.u.uRise.value = 1.15 * smooth(0.3, HIT + 0.2, s)
    // Zackenstern hinter der Karte, beim letzten Buchstaben noch einmal hinter dem ganzen Wort
    if (s < LAST) k.star.frame(t, lerp(2.15, 2.6, wide), STOP); else { k.star.group.position.copy(k.title.letters[2]!.home); const e = k.title.letters[4]!, half = e.home.x + e.half[0]; k.star.behind(s - LAST, half * lerp(1.12, 1.28, wide), e.half[1] * lerp(2.1, 2.2, wide)) }
    const c = k.crack.u; c.uOpen.value = t < 0 ? 0 : t < STOP ? 1.7 : lerp(1.7, 5.6, outQuart(clamp(f / 0.5))); c.uGlow.value = Math.min(1, 1 - 0.55 * smooth(0.9, 2.6, f) + k.look.crack.flare * punch(s - LAST, 1.8))
    k.title.letters.forEach((l, i) => { const d = s - WORD - i * GAP, u = k.small[i]!.u; this.slam(l, i, s, WORD + i * GAP); if (d >= 0) { u.uOpen.value = 2 * outQuart(clamp(d / 0.3)); u.uGlow.value = 1 - 0.6 * smooth(0.2, 1.4, d) } })
    if (this.info.nth > 1) this.slam(k.title.badge(this.info.nth), 5, s, LAST + 0.32)
    k.extra.storm(s)
  }
  private get signs() { const { title } = this.k; return this.info.nth > 1 ? [...title.letters, title.badge(this.info.nth)] : title.letters }
  private get flying() { return [...this.fliers.map((l) => l.c), this.hero] }
  /** Was in der Luft ist, schneidet einander nicht. `hero` schwebt vor allen, mit `under` liegt sie noch unter allen. `falling`: Die Lettern gehen gerade ab */
  private apart(s: number, cards: CardView[], hero?: CardView, under = false, falling = false) { this.crowd.part(cards.map((c) => c.root), falling ? [] : this.signs, falling ? this.signs : [], this.view, Math.max(0, s - this.seen), hero?.root, under); this.seen = s }
  /** Gespielte Karte: steigt, schwebt, holt aus, schlägt ein */
  private liftHero(s: number) {
    const c = this.hero, r = c.root, from = (this.heroFrom ??= c.pose), h = this.hover, e = inOutSine(clamp(s / 0.9)), back = smooth(0.84, 1.04, s), fall = clamp((s - 1.05) / (HIT - 1.05)) ** 2.6, own = this.take.player === 1
    if (s >= HIT) { const b = ringing(s - HIT - STOP, 22, 6); r.position.copy(this.flat.pos); r.position.y += 0.05 * Math.abs(b); r.quaternion.copy(this.flat.quat); turned(r.quaternion, 0.03 * b, 0.05 * b); r.scale.setScalar(this.flat.scale); c.bend(0.12 * b)
      // Mit dem ersten Buchstaben löst sie sich vom Tisch und schwebt über dem Schriftzug
      const g = outCubic(clamp((s - WORD) / 0.5)), o = this.float; if (g > 0) { r.position.lerp(o.pos, g); r.position.y += 0.05 * Math.sin(s * 2.2) * g; r.quaternion.slerp(q.copy(o.quat), g); turned(r.quaternion, 0.03 * Math.sin(s * 1.7) * g, 0, 0.1 * Math.sin(s * 1.3) * g); r.scale.setScalar(lerp(this.flat.scale, o.scale, g)) }
      return }
    r.position.lerpVectors(from.pos, h.pos, e); r.position.y += Math.sin(Math.PI * e) * (own ? 1.1 : 0.5) + 0.05 * Math.sin(s * 3.1) * e
    r.position.addScaledVector(this.view.out, 0.55 * back); const shiver = 0.012 * smooth(0.55, 1, s) * (1 - fall); r.position.x += Math.sin(s * 71) * shiver; r.position.y += Math.sin(s * 83 + 1) * shiver
    r.position.lerp(this.flat.pos, fall)
    r.quaternion.copy(from.quat).slerp(h.quat, smooth(0, 0.8, e)); turned(r.quaternion, 0.05 * Math.sin(s * 2.2) * e, -0.55 * back * (1 - fall), own ? 0 : 0.1 * Math.sin(Math.PI * e)); r.quaternion.slerp(this.flat.quat, fall)
    r.scale.setScalar(lerp(lerp(from.scale, h.scale, e), this.flat.scale, fall)); c.bend(0.22 * Math.sin(Math.PI * e) - 0.4 * back * (1 - fall))
  }
  private heroFrom: Pose | null = null
  private shiver(l: Flier, i: number, s: number) {
    const a = smooth(0.45, 1.05, s) * (i < this.take.taken.length ? 1 : 0), r = l.c.root, w = s * 52 + l.sway; if (!a) return
    r.position.set(l.from.pos.x + 0.014 * a * Math.sin(w * 1.3), l.from.pos.y + 0.035 * a * (1 + Math.sin(w * 2.1)), l.from.pos.z + 0.014 * a * Math.cos(w * 1.7)); r.quaternion.copy(l.from.quat); turned(r.quaternion, 0.016 * a * Math.sin(w), 0.03 * a * Math.sin(w * 1.9), 0.03 * a * Math.cos(w * 1.5))
  }
  /** Ort im Kreis um Karte und Schriftzug: oben fern hinter der Karte und hoch genug über Tisch und Stapeln, unten nah an der Kamera */
  private ring(a: number, spread: number, out = V()) {
    const o = this.orbit, low = Math.max(0, -Math.sin(a))
    return this.view.over(0.5 + Math.cos(a) * o.u * spread, o.v - Math.sin(a) * o.h * spread, 1.05 - 0.7 * low + o.y * low ** 1.4, out)
  }
  private whirl(l: Flier, i: number, f: number, s: number) {
    const r = l.c.root, u = Math.max(0, f - l.lag), up = outCubic(clamp(u / 0.55)), a = l.slot + 1.5 * smooth(0.05, 1, u) + 0.62 * u; let bump = 0
    for (let n = 0; n < 5; n++) bump += punch(s - WORD - n * GAP, 9)
    this.ring(a, 1 + 0.04 * bump, r.position); r.position.y += 0.18 * Math.sin(u * 2.3 + l.sway) + 0.12 * bump
    r.position.lerpVectors(l.from.pos, r.position.clone(), up); r.position.addScaledVector(this.view.out, 2.6 * Math.sin(Math.PI * clamp(u / 0.6)) * (0.7 + 0.3 * Math.sin(i * 2.4)))
    // Eine Karte zieht dicht an der Linse vorbei
    if (i === 0) { const p = clamp((u - 0.12) / 0.95); if (p > 0 && p < 1) { const w = Math.sin(Math.PI * p) ** 1.5; r.position.lerp(this.view.near(lerp(-0.35, 1.3, p), lerp(0.92, 0.66, p), 4.4), w) } }
    r.quaternion.copy(l.from.quat).slerp(turned(q.copy(this.view.card), l.lean + 0.25 * Math.sin(u * 0.9 + l.sway) - 0.5 * Math.cos(a), 0.5 * Math.sin(u * 1.5 + l.sway * 2), (l.under ? Math.PI : 0) + 0.55 * Math.sin(u * 1.9 + l.sway) + l.turns * TAU * outCubic(clamp(u / 2.6))), smooth(0, 0.7, up))
    r.scale.setScalar(lerp(l.from.scale, lerp(0.82, 0.95, this.wide), up)); afloat(r, this.view.eye, lerp(CARD_T, FLOAT, up)); l.c.bend(0.3 * Math.sin(u * 5 + i) * (1 - 0.6 * smooth(0.5, 1.5, u)) * up, i % 2 ? 'diag' : 'long')
  }
  /** Handkarten hüpfen mit, die eigenen fallen nach vorn aus dem Bild und geben die Bühne frei */
  private throwHands(s: number, back = 0) {
    const t = s - HIT - STOP
    for (const { c, mine, k } of this.hands) {
      const hop = Math.max(0, Math.sin(Math.PI * clamp(t / 0.5))), away = (0.35 * smooth(0.25, 0.9, s) + 0.65 * smooth(0.05, 0.42, t)) * (1 - back)
      if (mine) swing(c, off.set(k * 0.5 * hop, 0.9 * hop * (1 - back), 3.4 * away).multiplyScalar(c.root.scale.x).applyQuaternion(c.root.quaternion), [-0.5 * hop, 0, k * 0.9 * hop]); else swing(c, off.set(k * 0.07 * hop, 0.42 * hop, 0), [0.35 * hop, 0, k * 0.4 * hop])
    }
  }
  /** Buchstabe schießt von der Kamera her auf seinen Platz und schwingt nach */
  private slam(l: Letter, i: number, s: number, at: number) {
    const d = s - at, r = l.root, { view } = this; r.visible = d > -FLY; if (!r.visible) return
    const e = clamp(1 + d / FLY) ** 2.2, side = [-1, 1, -1, 1, 1, 1][i]!
    r.position.copy(l.home); r.quaternion.copy(view.sheet); r.scale.copy(l.scale)
    if (d < 0) { r.position.lerp(view.near([-0.1, 0.3, 0.5, 0.75, 1.15, 0.95][i]!, [1.1, 1.35, 1.4, 1.35, 1.1, 0.9][i]!, 3.6), 1 - e); turned(r.quaternion, 0.9 * side * (1 - e), -0.8 * (1 - e), 0.5 * side * (1 - e)); return }
    // Jeder weitere Schlag lässt die schon stehenden Lettern hüpfen
    const w = ringing(d, 30, 9); let hop = 0; for (let n = i + 1; n < 5; n++) hop += Math.max(0, ringing(s - WORD - n * GAP, 14, 9)) * (n === 4 ? 0.3 : 0.12)
    r.position.addScaledVector(view.out, -0.22 * w + hop); r.scale.multiplyScalar(1 + 0.12 * w); turned(r.quaternion, 0.05 * side * ringing(d, 21, 7) + 0.05 * hop * side)
  }

  // ---------- Settebello als Herzstück ----------
  private async golden() {
    const { fx, view } = this, seven = [...this.take.taken, this.take.card].find((c) => c.id === SETTEBELLO)!, a = seven.pose, pos = view.over(0.5, lerp(0.5, 0.47, this.wide), 2.4), to: Pose = { pos, quat: view.card.clone(), scale: view.fit(pos, 0.34, 0.24) }
    // Der Wirbel dreht sich derweil weiter
    const more = 9, storm = Symbol('Wirbel'); this.crowd.ahead = seven.root
    void fx.clock.tween(more, (t) => { const s = READ + t * more; this.fliers.forEach((l, i) => { if (l.c !== seven) this.whirl(l, i, s - HIT - STOP, s) }); if (this.hero !== seven) this.liftHero(s); this.apart(s, this.flying.filter((c) => c !== seven), this.hero); this.k.extra.storm(s) }, undefined, { real: true, owner: storm })
    await fx.clock.tween(0.28, (t) => { seven.root.position.lerpVectors(a.pos, to.pos, t); seven.root.quaternion.slerpQuaternions(a.quat, to.quat, t); seven.root.scale.setScalar(lerp(a.scale, to.scale, t)); seven.bend(0) }, outBack, { real: true })
    try { await goldenSeven(fx, seven, { short: true }) } finally { fx.clock.cancel(storm); this.crowd.ahead = null }
  }

  // ---------- Nachhall ----------
  private homeCues(): Cue[] {
    const { fx, k, take, view } = this, { world, stage } = fx, letters = [...k.title.letters, ...(this.info.nth > 1 ? [k.title.badge(this.info.nth)] : [])], n = this.fliers.length, end = take.toPile.at(-1)!
    return [
      { at: 0, go: () => { this.play('whoosh', { gain: 0.9, rate: 0.7 }); k.look.after(k.debris, view, this.wide) } },
      { at: 0.3, go: () => world.mood(0.62, 0.06) }, { at: 0.38, go: () => world.mood(0.35, 0.06) }, { at: 0.5, go: () => world.mood(0.8, 0.07) }, { at: 0.59, go: () => world.mood(0.62, 0.05) }, { at: 0.68, go: () => world.mood(1, 0.5) },
      ...letters.map((l, i) => ({ at: this.sink(i) + 0.16, go: () => { this.play('stamp', { gain: 0.35, rate: 0.55 + 0.04 * i }); stage.rig.shake(0.16); k.look.sunk(k.debris, l, l.home.clone().addScaledVector(view.up, -l.half[1] * 0.4).setY(0.1)); if (i < 5) k.extra.sunk(l) } })),
      ...this.fliers.map((_, i) => ({ at: this.leave(i, n) + 0.38, go: () => this.play('cardLand', { gain: 0.4, rate: 1.05 + i * 0.04 }) })),
      { at: HOME - 0.6, go: () => fx.audio.reprise(0.6) },
      { at: HOME - 0.2, go: () => { this.play('stamp', { gain: 0.8 }); world.jolt(end.pos, 0.42); stage.rig.shake(0.3); k.look.stacked(k.debris, end.pos); if (take.player === 0) world.guest.react('aerger', 1.3) } },
    ]
  }
  /** Von der Mitte nach außen, sonst bliebe kurz „OPA" stehen */
  private sink(i: number) { return 0.1 + (i === 5 ? 0.02 : Math.abs(i - 2) * 0.09) }
  private leave(i: number, n: number) { return 0.02 + (0.42 * i) / Math.max(1, n - 1) }
  private homeward() {
    const { k, view, take } = this, start = this.fliers.map((l) => l.c.pose), hero = this.hero, h0 = hero.pose, end = take.toPile.at(-1)!, n = this.fliers.length, letters = [...k.title.letters, ...(this.info.nth > 1 ? [k.title.badge(this.info.nth)] : [])], glow = k.crack.u.uGlow.value
    const above = view.over(0.5, lerp(0.52, 0.5, this.wide), 2.2), p = V(), pull = this.at.clone().setY(1.6), air: CardView[] = []
    this.crowd.calm(); this.seen = 0
    return (s: number) => {
      const e = inOutCubic(clamp((s - 0.12) / (HOME - 0.2)))
      this.cam(lerp(this.zoom, 1, e), lerp(this.horizon, this.homeHorizon, e), 0, 0); this.face = 0.8 * (1 - smooth(0.3, 1, s)); this.dark = lerp(0.38, 1, smooth(0.3, 1.1, s))
      // Der Wirbel zieht sich zur Mitte zusammen und schießt in den Stapel. Wer fast da ist, sucht sich dort seinen Platz
      air.length = 0
      this.fliers.forEach((l, i) => {
        const t = clamp((s - this.leave(i, n)) / 0.4), a = start[i]!, r = l.c.root, g = inCubic(t) * 0.45 + 0.55 * t * t
        p.lerpVectors(a.pos, pull, Math.sin(Math.PI * clamp(t * 0.9)) * 0.55); r.position.lerpVectors(p, l.back.pos, g); r.position.y += 0.9 * Math.sin(Math.PI * t) * (1 - t)
        turned(r.quaternion.copy(a.quat).slerp(l.back.quat, smooth(0.05, 0.92, t)), TAU * smooth(0, 1, t) * (i % 2 ? 1 : -1)); r.scale.setScalar(lerp(a.scale, l.back.scale, smooth(0.1, 1, t))); afloat(r, view.eye, lerp(FLOAT, CARD_T / 2, t)); l.c.bend(-0.5 * Math.sin(Math.PI * t)); this.tones.set(l.c, 0.9 * (1 - smooth(0.6, 1, t))); if (t < 0.85) air.push(l.c)
      })
      // Die Scopa-Karte geht als letzte, dreht sich und klatscht quer obendrauf
      const up = outCubic(clamp((s - 0.3) / 0.35)), go = clamp((s - 0.72) / (HOME - 0.92)), r = hero.root
      r.position.lerpVectors(h0.pos, above, up); r.position.lerp(end.pos, go * go); r.position.y += 1.1 * Math.sin(Math.PI * go) * (1 - go)
      r.quaternion.copy(h0.quat).slerp(view.card, up).slerp(end.quat, smooth(0.1, 0.95, go)); turned(r.quaternion, 0, 0, TAU * smooth(0.32, 0.98, s)); r.scale.setScalar(lerp(lerp(h0.scale, h0.scale * 1.05, up), end.scale, go)); hero.bend(-0.3 * Math.sin(Math.PI * go)); this.tones.set(hero, 1 - go)
      // Die Lettern gehen ab, jede an ihrem Riss. Die Plakette hat keinen, sie fällt, wo sie steht
      letters.forEach((l, i) => k.look.exit(l, s - this.sink(i), i % 2 ? 1 : -1, view, k.small[i]?.mesh.position ?? p.copy(l.home).setY(0)))
      if (go < 0.85) air.push(hero); this.apart(s, air, go > 0 ? undefined : hero, false, true)
      const close = 1 - smooth(0.35, 1.15, s); k.crack.u.uWide.value = close; k.crack.u.uGlow.value = glow * close; for (const c of k.small) { c.u.uWide.value = close; c.u.uGlow.value = Math.min(c.u.uGlow.value, close) }
      this.throwHands(9, outCubic(clamp((s - 0.7) / 0.5))); k.extra.home(s)
    }
  }
}
const q = new THREE.Quaternion(), off = V()
/** So hoch über der Platte bleibt im Wirbel jede Ecke, genug auch für eine gebogene Karte */
const FLOAT = 0.08

/** Handkarte nach vorn aus dem Bild, `t` = 1 ganz */
const aside = (c: CardView, t: number) => swing(c, off.set(0, 0, 3.4 * t).multiplyScalar(c.root.scale.x).applyQuaternion(c.root.quaternion), [0, 0, 0])
/** Ruhige Fassung: Karte in die Mitte, der Schriftzug wird gemalt, alles in den Stapel. Ohne Fahrt, Blitz und Beben. */
async function calmScopa(fx: Fx, take: Take, info: ScopaInfo): Promise<void> {
  const { clock, stage, world } = fx, k = getKit(fx), all = [...take.taken, take.card], w = fx.layout.wide, view = new View(stage.rig.shotFor('spiel'), stage.rig.aspect), hands = fx.cards.filter((c) => !all.includes(c) && !c.flat && c.root.position.z > 0)
  k.reset(); const letters = [...k.title.letters, ...(info.nth > 1 ? [k.title.badge(info.nth)] : [])]
  k.title.arrange(view, lerp(0.88, 0.96, w), lerp(0.9, 0.5, w), lerp(1.3, 1, w))
  try {
    clock.sync(); fx.audio.play('scopaTheme', { gain: 0.7 }); fx.audio.play('scopaHit', { gain: 0.6 }); world.mood(0.5, 0.5); world.erupt(0.5); world.guest.react(take.player === 0 ? 'schock' : 'freut', 2.6)
    all.forEach((c, i) => { c.halt(); void c.fly({ pos: view.over(0.5 + (i - (all.length - 1) / 2) * Math.min(0.2, 0.7 / all.length), lerp(0.53, 0.52, w), 0.05 + i * 0.02), quat: new THREE.Quaternion(), scale: 0.95 }, { dur: 0.5 }) })
    await clock.tween(0.5, (t) => { for (const c of hands) aside(c, t) })
    for (const l of letters) { l.root.position.copy(l.home); l.root.quaternion.copy(view.sheet); l.root.visible = true; l.u.uWipe.value = -2 }
    await clock.tween(0.9, (t) => letters.forEach((l, i) => { l.u.uWipe.value = lerp(-1.2, 1.2, clamp(t * 2 - i * 0.2)) }))
    await clock.wait(0.7); clock.sync(); fx.audio.play('scopaClose', { gain: 0.7 }); await clock.wait(0.3)
    await clock.tween(0.4, (t) => { for (const l of letters) l.u.uWipe.value = lerp(1.2, -1.2, t) })
    world.mood(1, 0.6)
    await Promise.all([...all.map((c, i) => c.fly(take.toPile[i]!, { dur: 0.5, arc: 0.4 })), clock.tween(0.5, (t) => { for (const c of hands) aside(c, 1 - t) })]); fx.audio.play('cardLand'); fx.audio.reprise(1)
  } finally { k.reset(); for (const c of hands) c.mesh.position.set(0, 0, 0); all.forEach((c, i) => { c.halt(); c.calm(); c.set(take.toPile[i]!) }) }
}
