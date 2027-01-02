// Werkzeug der Auszählung: feste Kamera als Zeichenbrett, Karten bewegen, Zählwerke, Schild, Überspringen, Aufräumen.
import * as THREE from 'three'
import type { SoundName } from '../audio/audio.ts'
import { type CardView, keepAbove, type Pose } from '../cards/card.ts'
import { rest } from '../cards/layout.ts'
import { type Ease, inBack, inCubic, inOutCubic, inQuad, linear, outBack, outCubic } from '../core/ease.ts'
import { clamp, lerp, rnd } from '../core/util.ts'
import type { Fx } from '../fx/context.ts'
import { burst } from '../fx/particles.ts'
import type { CardId, Player } from '../game/types.ts'
import type { Shot } from '../stage/camera.ts'
import { warmFireworks } from './fireworks.ts'
import { Counter, glyph, word } from './letters.ts'
import { CREAM, OCHRE, PETROL, RED } from './paint.ts'
import { Balance, coinGeometry, Coins, Puffs, Rays, Ribbon, Spot, star } from './props.ts'
import type { CountInfo } from './show.ts'
import { Sign, warmPlate } from './sign.ts'

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
/** Seite im Bild: Mensch links, Gegner rechts, wie auf Kellnerblock und Kassenzettel */
export const sideOf = (p: Player) => (p === 0 ? -1 : 1)
export const BOTH: readonly Player[] = [0, 1]
/** Tonleiter fürs Hochzählen: Dur-Fünfton, in Halbtönen */
const SCALE = [0, 2, 4, 7, 9]
export const tone = (i: number) => 2 ** ((12 * Math.floor(i / 5) + SCALE[i % 5]!) / 12)
/** Papierschnipsel in Plakatfarben */
export const SNIPS = [CREAM, RED, OCHRE, PETROL].map((c) => new THREE.Color(c))
/** Karten auf der Bühne sind heller als der gedimmte Raum, als läge ein Verfolger auf ihnen */
export const LIT = 1.65
/** Raumlicht während der Show */
export const DUSK = 0.5
/** Kürzel für Karten außer Sicht */
const AWAY = -20
/** So schnell läuft eine Nummer zu Ende, wenn der Spieler tippt */
const RUSH = 16
/** Tuschekontur der Münzen in der Anzeige, die nah vor der Kamera hängt */
const HUD_LINE = 0.0062
const X = V(1, 0, 0), RAD = Math.PI / 180

/** Die feste Kamera als Zeichenbrett: Bildpunkte werden zu Orten auf dem Tisch. Die Dinge richten sich nach dem Blick, nie umgekehrt, sonst reißt die Kulisse. */
export class Board {
  readonly out: THREE.Vector3
  readonly up: THREE.Vector3
  /** Blick nach unten in Grad */
  readonly pitch: number
  private shot: Shot
  private w: number
  private h: number
  private tan: number
  constructor(shot: Shot, w: number, h: number) {
    this.shot = shot; this.w = w; this.h = h; this.tan = Math.tan(shot.fov * RAD / 2)
    this.out = shot.pos.clone().sub(shot.look).normalize(); this.up = V(0, 1, 0).addScaledVector(this.out, -this.out.y).normalize(); this.pitch = Math.asin(this.out.y) / RAD
  }
  /** Ort in Höhe `lift` über dem Tisch, der unter diesem Bildpunkt liegt */
  ground(x: number, y: number, lift = 0) {
    const d = this.out.clone().negate().addScaledVector(X, ((2 * x) / this.w - 1) * this.tan * (this.w / this.h)).addScaledVector(this.up, (1 - (2 * y) / this.h) * this.tan)
    return this.shot.pos.clone().addScaledVector(d, (lift - this.shot.pos.y) / d.y)
  }
  /** Bildpunkte je Einheit an diesem Ort */
  px(at: THREE.Vector3) { return this.h / (2 * this.tan * this.shot.pos.clone().sub(at).dot(this.out)) }
}

export interface FaceOptions { scale?: number; roll?: number; tilt?: number; down?: boolean }
/** Schräge Bühne auf dem Tisch wie in einem Aufklappbuch: Was darauf steht, sieht die Kamera im Winkel `view` statt steil von oben. */
export class Stand {
  readonly quat: THREE.Quaternion
  readonly base: THREE.Vector3
  readonly size: number
  /** Die Stelle auf der Tischplatte, auf der die Bühne im Bild steht */
  readonly foot: THREE.Vector3
  private face: THREE.Quaternion
  constructor(board: Board, base: THREE.Vector3, view: number, size = 1, foot = base) {
    this.base = base; this.size = size; this.foot = foot
    this.quat = new THREE.Quaternion().setFromAxisAngle(X, -(board.pitch - view) * RAD)
    this.face = new THREE.Quaternion().setFromAxisAngle(X, (90 - board.pitch) * RAD)
  }
  /** Weg des Schattens zurück zum Tisch: Er fällt, als stünde alles auf der Platte */
  get shift() { return this.foot.clone().sub(this.base) }
  at(x: number, y: number, z = 0) { return V(x, y, z).multiplyScalar(this.size).applyQuaternion(this.quat).add(this.base) }
  /** Lage einer Karte, die gerade in die Kamera schaut */
  facing(x: number, y: number, z = 0, o: FaceOptions = {}): Pose {
    const q = this.face.clone()
    if (o.tilt) q.multiply(new THREE.Quaternion().setFromAxisAngle(X, o.tilt))
    if (o.roll) q.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), o.roll))
    if (o.down) q.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI))
    return { pos: this.at(x, y, z), quat: q, scale: (o.scale ?? 1) * this.size }
  }
  /** Ding auf die Schräge stellen. `lie` 1 = zum Betrachter umgelegt, 0 = aufgeklappt */
  put(o: THREE.Object3D, lie = 0) { o.position.copy(this.base); o.quaternion.setFromAxisAngle(X, lie * 1.5).multiply(this.quat); o.scale.setScalar(this.size); return o }
}

export interface GoOptions {
  delay?: number; dur?: number; ease?: Ease; arc?: number; spin?: number; flip?: number; bend?: number
  /** Drehung zählt vom Start weg statt zum Ziel hin (Abgang) */
  away?: boolean
  /** Läuft jedes Bild des Flugs, t von 0 bis 1 */
  each?: (t: number) => void
}
interface Coin { p: Player; at: THREE.Vector3; q: THREE.Quaternion; r: number; /** Platz unter dem Namen, null solange sie fliegt */ to: THREE.Vector3 | null }

export class Kit {
  readonly fx: Fx
  readonly info: CountInfo
  /** Eigene Dinge auf dem Tisch */
  readonly set = new THREE.Group()
  /** Hängt an der Kamera: 1 Einheit = 1 CSS-Pixel, Mitte = Bildmitte, y nach oben */
  readonly hud = new THREE.Group()
  readonly counters: [Counter, Counter]
  readonly sign: Sign
  board!: Board
  /** Der Spieler hat getippt, die laufende Nummer rennt zu Ende */
  fast = false
  /** Karten in Bewegung oder auf der Bühne */
  readonly seen = new Set<CardView>()
  readonly points: [number, number] = [0, 0]
  private rush = RUSH
  private open = true
  private base = 1
  private boosted = 1
  private owners = new Map<CardView, symbol>()
  private ticks = new Set<(dt: number) => void>()
  private loose = new Set<Promise<unknown>>()
  private layer = document.createElement('div')
  private plates: [HTMLElement, HTMLElement]
  private coins: Coin[] = []
  private coinMesh: [Coins, Coins]
  private off: (() => void)[] = []
  private tickCount = 0
  /** Letzte Ruhelage je Karte, falls sich mittendrin das Bildformat ändert */
  private last = new Map<CardView, Pose>()

  constructor(fx: Fx, info: CountInfo) {
    this.fx = fx; this.info = info
    this.counters = [new Counter('creme'), new Counter('rot')]
    const room = Math.max(1, info.score.total[0], info.score.total[1]) + 12
    this.coinMesh = [new Coins(0, room, HUD_LINE), new Coins(1, room, HUD_LINE)]
    this.hud.add(...this.counters.map((c) => c.group), ...this.coinMesh.map((c) => c.group))
    this.layer.className = 'count'; this.layer.setAttribute('aria-hidden', 'true')
    this.plates = BOTH.map((p) => { const d = document.createElement('div'), s = document.createElement('span'); d.className = `count-name p${p}`; s.textContent = info.names[p]; d.append(s); return d }) as unknown as [HTMLElement, HTMLElement]
    this.layer.append(...this.plates); this.layer.style.opacity = '0'
    fx.labels.el.after(this.layer)
    this.sign = new Sign(this)
    fx.stage.scene.add(this.set, this.sign.group, fx.stage.rig.camera); fx.stage.rig.camera.add(this.hud)
    this.off.push(fx.clock.onTick((dt) => this.tick(dt)))
    this.fit()
  }
  /** Programme schon übersetzen und Schriften laden lassen, bevor sie gebraucht werden */
  warm() {
    // Auf der Leinwand des Schilds lädt der Browser sie nicht von selbst
    void document.fonts.load(`700 20px ${this.face}`).catch(() => {})
    const { renderer, scene, rig, post } = this.fx.stage, before = renderer.getRenderTarget(), all = new THREE.Group()
    const ribbon = new Ribbon(1), rays = new Rays(RED, OCHRE), spot = new Spot(), puffs = new Puffs(1)
    all.add(ribbon.mesh, rays.group, spot.mesh, puffs.mesh, star(), star(true), new Balance(1.24).group, word('1', 'creme'), word('1', 'rot'), warmPlate(), this.hud, warmFireworks())
    renderer.setRenderTarget(post.target)
    try { renderer.compile(all, rig.camera, scene) } catch { /* dann eben beim ersten Zeichnen */ }
    renderer.setRenderTarget(before)
    rig.camera.add(this.hud); for (const o of [ribbon, spot, puffs]) o.dispose()
  }

  // ---------- Bild ----------
  get w() { return this.fx.stage.width }
  get h() { return this.fx.stage.height }
  get wide() { return this.w > this.h * 0.95 }
  /** Schrift der Sätze */
  get face() { return getComputedStyle(this.layer).fontFamily || 'serif' }
  /** Plätze der Anzeige in CSS-Pixeln von oben links */
  get ui() {
    const { w, h, wide } = this
    if (!wide) {
      const f = clamp(Math.min(w / 402, h / 874), 0.78, 1.6)
      return { top: h * 0.36 + 16, foot: h - 236 * f, digit: { x: w * 0.25, y: h - 176 * f, h: 68 * f }, name: h - 116 * f, coin: h - 72 * f, r: 11 * f, big: 42 * f, font: 21 * f }
    }
    const k = clamp(h / 760, 0.5, 1.15), side = Math.min(0.31 * w, 0.53 * h)
    return { top: h * 0.41 + 16 * k, foot: h - 62 * k, digit: { x: w / 2 - side, y: h * 0.545, h: 104 * k }, name: h * 0.545 + 88 * k, coin: h * 0.545 + 134 * k, r: 14 * k, big: 50 * k, font: 27 * k }
  }
  /** x einer Seite in Pixeln */
  sideX(p: Player) { const x = this.ui.digit.x; return p === 0 ? x : this.w - x }
  /** Pixel von oben links in Einheiten der Anzeige */
  px(x: number, y: number, z = 0) { return V(x - this.w / 2, this.h / 2 - y, z) }
  /** Schräge Bühne, deren Fuß bei diesem Bildpunkt steht (x ab Bildmitte). `size` in Bildpunkten je Einheit. `deep`: Halbmesser des Fußes in Einheiten der Bühne.
   *  Seine hintere Hälfte läge wegen der Schräge in der Tischplatte. Deshalb rückt die Bühne genau so weit auf die Kamera zu, dass er frei steht, im Bild ändert sich dadurch nichts */
  stand(x: number, y: number, view: number, size: number, deep = 0) {
    const foot = this.board.ground(this.w / 2 + x, y), lift = deep * size / this.board.px(foot) * Math.sin(Math.abs(this.board.pitch - view) * RAD), at = this.board.ground(this.w / 2 + x, y, lift)
    return new Stand(this.board, at, view, size / this.board.px(at), foot)
  }
  private fit() {
    const rig = this.fx.stage.rig, D = 5, u = this.ui
    this.board = new Board(rig.shotFor('spiel'), this.w, this.h)
    this.hud.position.z = -D
    this.hud.scale.setScalar((2 * D * Math.tan(THREE.MathUtils.degToRad(rig.camera.fov / 2))) / this.h)
    // Das Schild steht knapp vor der Tischkante
    const at = this.board.ground(this.w / 2, this.h * (this.wide ? 0.41 : 0.36) + (this.wide ? 12 : 9)), g = this.sign.group
    g.position.copy(at); g.quaternion.setFromAxisAngle(X, -this.board.pitch * RAD); g.scale.setScalar(1 / this.board.px(at))
    this.layer.style.setProperty('--name', `${u.font.toFixed(1)}px`)
    for (const p of BOTH) {
      this.counters[p].scaleTo(u.digit.h); this.counters[p].group.position.copy(this.px(this.sideX(p), u.digit.y + this.sink))
      this.plates[p].style.transform = `translate(${this.sideX(p)}px, ${u.name}px) translate(-50%, -50%)`
    }
  }
  /** Kamera rückt parallel an einen Bildpunkt heran (x ab Bildmitte). `zoom` 1 = Grundhaltung */
  near(zoom: number, dur: number, x = 0, y = this.h * 0.6, ease: Ease = inOutCubic) {
    const { rig } = this.fx.stage, home = rig.shotFor('spiel'), edge = this.wide ? 0.41 : 0.36, f = y / this.h
    return this.track(rig.move(rig.closer(home, zoom, f + (edge - f) * zoom, (x / this.board.px(V(0, 0, -2))) * (1 - 1 / zoom)), dur, ease))
  }

  // ---------- Zeit ----------
  onTick(f: (dt: number) => void) { this.ticks.add(f); return () => { this.ticks.delete(f) } }
  wait(sec: number) { return this.fx.clock.wait(sec) }
  tween(dur: number, step: (t: number) => void, ease: Ease = linear) { return this.fx.clock.tween(dur, step, ease) }
  /** Läuft nebenher. Vor dem Ende der Show wird darauf gewartet. */
  track<T>(p: Promise<T>): Promise<T> { this.loose.add(p); void p.finally(() => this.loose.delete(p)).catch(() => {}); return p }
  at(sec: number, f: () => void) { return this.track(this.wait(sec).then(f)) }
  /** Kurzer Halt im Aufprall */
  async stop(sec = 0.07) {
    if (this.fast) return
    const c = this.fx.clock
    c.scale = 0.04; await c.wait(sec, { real: true }); c.scale = 1
  }
  private hurry(on: boolean) {
    if (on === this.fast) return
    const c = this.fx.clock
    if (on) { this.base = c.speed; c.speed = this.boosted = this.base * this.rush; c.scale = 1 } else if (c.speed === this.boosted) c.speed = this.base
    this.fast = on
  }
  /** Zwischen zwei Nummern: normales Tempo. Liefert true, wenn weiter übersprungen werden soll. */
  gate(): boolean { this.hurry(false); const s = this.info.skip; if (s.level === 2) return true; s.level = 0; return false }
  /** Ab hier höchstens leicht beschleunigen, damit man den Endstand sieht */
  easeRush(k: number) { this.hurry(false); this.rush = k }
  /** Überspringen nicht mehr beachten */
  settle() { this.open = false; this.hurry(false) }

  private tick(dt: number) {
    if (this.open && !this.fast && this.info.skip.level) this.hurry(true)
    this.tickCount++
    this.fit(); this.sign.tick(dt)
    for (const c of this.counters) c.tick(dt)
    for (const f of [...this.ticks]) f(dt)
    for (const [c, f] of this.held) c.set(f())
    const n: [number, number] = [0, 0], m = new THREE.Matrix4(), s = V()
    for (const c of this.coins) if (c.to) c.at.lerp(c.to, 1 - Math.exp(-dt * 14))
    for (const c of this.coins) this.coinMesh[c.p].set(n[c.p]++, m.compose(c.at, c.q, s.set(c.r, c.r * 0.3, c.r)))
    for (const p of BOTH) this.coinMesh[p].show(n[p])
  }

  // ---------- Klang und Wucht (im Schnelldurchlauf still) ----------
  sfx(name: SoundName, o?: { gain?: number; rate?: number; pan?: number; delay?: number }) {
    if (this.fast && (name !== 'countTick' || this.tickCount % 3)) return
    this.fx.audio.play(name, o)
  }
  hitAt(at: THREE.Vector3, power: number, shake = 0) { if (this.fast) return; this.fx.world.jolt(at, power); this.fx.stage.rig.shake(shake) }
  /** Helligkeit einer Karte an diesem Ort. Hoch oben ist sie der Lampe näher und würde sonst überstrahlen */
  lit(at: THREE.Vector3) { const { lamp } = this.fx.stage; return LIT * clamp(lamp.position.distanceToSquared(at) / lamp.position.lengthSq(), 0.3, 1) }
  /** Zackenstern schlägt auf und ist gleich wieder weg. Lage wie bei einer Karte: flach auf dem Tisch oder zur Kamera gedreht. Liegt hinter Karten und Schild, mit `front` davor */
  pow(at: Pose, size: number, dur = 0.42, front = false) {
    if (this.fast) return
    const g = star(front), turn = rnd(-0.4, 0.4), q = at.quat.clone().multiply(new THREE.Quaternion().setFromAxisAngle(X, -Math.PI / 2)); this.set.add(g); g.position.copy(at.pos)
    void this.track(this.tween(dur, (t) => {
      const k = t < 0.3 ? outBack(t / 0.3) : 1 - inCubic((t - 0.3) / 0.7) ** 1.5
      const s = Math.max(0.001, size * k); g.scale.set(s, s, 1); g.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), turn + t * 0.35))
    }).then(() => { g.removeFromParent() }))
  }
  /** Staubwolken fahren am Boden auseinander */
  dust(at: THREE.Vector3, n: number, reach: number, size: number) {
    if (this.fast) return
    const p = new Puffs(n), m = new THREE.Matrix4(), s = V(), q = this.fx.stage.rig.camera.quaternion.clone(), way = Array.from({ length: n }, (_, i) => ({ a: (i / n) * 6.283 + rnd(-0.2, 0.2), r: rnd(0.7, 1.1), s: rnd(0.6, 1.1), y: rnd(0.1, 0.5) }))
    this.set.add(p.mesh)
    void this.track(this.tween(0.6, (t) => {
      const go = outCubic(t), k = t < 0.25 ? outCubic(t / 0.25) : 1 - inQuad((t - 0.25) / 0.75)
      way.forEach((w, i) => p.mesh.setMatrixAt(i, m.compose(V(at.x + Math.cos(w.a) * w.r * reach * go, at.y + size * w.s * 0.6 + w.y * go, at.z + Math.sin(w.a) * w.r * reach * 0.7 * go), q, s.setScalar(Math.max(0.001, size * w.s * k))))); p.mesh.instanceMatrix.needsUpdate = true
    }).then(() => p.dispose()))
  }
  /** Papierschnipsel, nur für echte Triumphe */
  snips(at: THREE.Vector3, count: number, speed: [number, number] = [2.5, 6]) { if (!this.fast) void this.track(burst(this.fx, { at, kind: 'chip', color: SNIPS, count, speed, dir: V(0, 1, 0.1), spread: 0.75, gravity: 5, drag: 0.9, size: [0.1, 0.2], life: [0.9, 1.5], floor: 0.02 })) }
  /** Der Gegner fiebert mit: `win` = wer den Punkt bekommt */
  mind(win: Player | null, big = false) {
    if (this.fast) return
    const g = this.fx.world.guest; g.think(false)
    if (win === 1) g.react('freut', big ? 2.4 : 1.7); else if (win === 0) g.react(big ? 'schock' : 'aerger', big ? 1.6 : 1.5); else g.react('ruhe', 0.6)
  }

  // ---------- Karten ----------
  card(id: CardId): CardView | undefined { const c = this.fx.cards[id]; if (c) this.seen.add(c); return c }
  cardsOf(ids: readonly CardId[]): CardView[] { return ids.flatMap((id) => this.card(id) ?? []) }
  private own(c: CardView) { let s = this.owners.get(c); if (!s) this.owners.set(c, (s = Symbol('zählflug'))); return s }
  halt(c: CardView) { c.halt(); this.fx.clock.cancel(this.own(c)); this.held.delete(c); this.runs.set(c, (this.runs.get(c) ?? 0) + 1) }
  /** Nummer des laufenden Flugs: Abgebrochene Flüge erfüllen ihr Versprechen auch, dürfen danach aber nichts mehr anrichten */
  private runs = new Map<CardView, number>()
  run(c: CardView) { return this.runs.get(c) ?? 0 }
  private held = new Map<CardView, () => Pose>()
  /** Karte hängt ab jetzt an einer wandernden Lage (Turm, Waagschale), bis sie wieder fliegt */
  follow(c: CardView, f: () => Pose) { this.held.set(c, f) }
  /** Karte frisch für einen Auftritt */
  fresh(c: CardView, at: Pose, tone = LIT) { this.halt(c); c.calm(); c.set(at); c.u.uTone.value = tone }
  /** Auf der Bühne liegende Karten außer `keep` zu ihrer Seite hinausfegen */
  clearStage(keep: readonly CardView[] = [], o: { dur?: number; step?: number } = {}) {
    const k = new Set(keep), out = [...this.seen].filter((c) => !k.has(c) && c.root.position.y > -10)
    return this.sweep(out, (c) => (c.root.position.x < 0 ? -1 : 1), o)
  }
  /** Flug zu einem festen oder mitwandernden Ziel, wahlweise verzögert */
  go(c: CardView, to: Pose | (() => Pose), o: GoOptions = {}): Promise<void> {
    this.halt(c)
    const delay = o.delay ?? 0, dur = o.dur ?? 0.4, total = delay + dur, ease = o.ease ?? inOutCubic
    let a: Pose | null = null
    const q = new THREE.Quaternion(), turn = new THREE.Quaternion(), up = V(0, 1, 0), side = V(1, 0, 0)
    return this.fx.clock.tween(total, (t) => {
      const raw = (t * total - delay) / dur; if (raw < 0) return
      a ??= c.pose
      const k = ease(clamp(raw)), b = typeof to === 'function' ? to() : to, r = c.root, hump = Math.sin(Math.PI * clamp(k))
      r.position.lerpVectors(a.pos, b.pos, k); r.position.y += hump * (o.arc ?? 0)
      q.slerpQuaternions(a.quat, b.quat, clamp(k))
      if (o.spin) q.premultiply(turn.setFromAxisAngle(up, o.spin * Math.PI * 2 * (o.away ? k : k - 1)))
      if (o.flip) q.multiply(turn.setFromAxisAngle(side, o.flip * Math.PI * 2 * k))
      r.quaternion.copy(q); r.scale.setScalar(lerp(a.scale, b.scale, k)); keepAbove(r, rest)
      if (o.bend !== undefined) c.bend(o.bend * hump)
      o.each?.(clamp(raw))
      if (raw > 0.9999) this.last.set(c, b)
    }, linear, { owner: this.own(c) })
  }
  /** Karte ohne Flug hinlegen */
  put(c: CardView, at: Pose) { c.set(at); this.last.set(c, at) }
  /** Karte außer Sicht legen */
  park(c: CardView) { this.halt(c); this.last.delete(c); c.calm(); c.root.position.set(0, AWAY, 0); c.root.quaternion.identity(); c.root.scale.setScalar(1) }
  parkAll() { for (const c of this.seen) this.park(c); this.seen.clear() }
  /** Karten zur Seite aus dem Bild fegen und wegräumen */
  sweep(cards: readonly CardView[], side: (c: CardView) => number, o: { dur?: number; step?: number; delay?: number } = {}): Promise<void> {
    const far = this.wide ? 9 : 4.6
    return this.track(Promise.all(cards.map((c, i) => {
      const s = side(c), p = c.pose, tone = c.u.uTone.value
      const f = this.go(c, { pos: V(s * far, p.pos.y * 0.6 + rnd(0.2, 1), p.pos.z + rnd(-0.4, 1)), quat: p.quat.clone(), scale: p.scale }, { delay: (o.delay ?? 0) + i * (o.step ?? 0.01), dur: o.dur ?? 0.36, ease: inCubic, spin: s * 0.6, away: true, bend: 0.5, each: (t) => { c.u.uTone.value = lerp(tone, Math.min(tone, 1), clamp(t * 2)) } }), n = this.run(c)
      return f.then(() => { if (this.run(c) === n) this.park(c) })
    })).then(() => {}))
  }

  // ---------- Schild und Zahlen ----------
  /** Neue Nummer: Schild klappt hoch, der Gegner schaut gespannt */
  announce(title: string, text: string, field: string) { this.fx.world.guest.think(true); return this.track(this.sign.show(title, text, field)) }
  say(text: string, who: Player | null = null) { this.sign.say(text, who) }
  /** Zählwerke zeigen oder verstecken */
  numbers(v: [number | string, number | string] | null) { for (const p of BOTH) { this.counters[p].group.visible = v !== null; if (v) this.counters[p].set(v[p]) } }
  /** Namen ein- und ausblenden */
  names(to: number, dur: number) { const el = this.layer, from = Number(el.style.opacity); return this.track(this.tween(dur, (t) => { el.style.opacity = String(lerp(from, to, t)) })) }
  /** Name für „Punkt für …" */
  whom(p: Player) { const n = this.info.names[p]; return n.toLowerCase() === 'du' ? 'dich' : n }

  // ---------- Punkte ----------
  /** Platz der n-ten Münze unter dem Namen */
  private slot(p: Player, i: number, n: number) {
    const u = this.ui, per = n > 7 ? 10 : 7, row = Math.floor(i / per), inRow = Math.min(per, n - row * per), d = Math.min(u.r * 2.3, (this.wide ? 0.3 : 0.45) * this.w / per)
    return this.px(this.sideX(p) + ((i % per) - (inRow - 1) / 2) * d, u.coin + row * d)
  }
  /** Reihe unter dem Namen neu ausrichten, sie rückt weich nach */
  private arrange(p: Player) { const own = this.coins.filter((c) => c.p === p && c.to); own.forEach((c, i) => { c.to = this.slot(p, i, own.length) }) }
  /** Ein Punkt wird zur Münze und fliegt vom Tisch zum Besitzer */
  async award(p: Player, from: THREE.Vector3, n = 1, step = 0.12): Promise<void> {
    // Mehrere auf einmal stehen in Reihen zu fünft nebeneinander. Am selben Fleck drehten sie sich durcheinander hindurch
    const per = Math.min(n, 5), big = Math.min(this.ui.big, (this.w - 24) / (2.1 * per)), gap = 2.1 * big
    await this.track(Promise.all(Array.from({ length: n }, (_, i) => this.mint(p, from, i * step, big, V(((i % per) - (per - 1) / 2) * gap, n > 1 ? -(Math.floor(i / per) + 0.5) * gap : 0), ((per - 1) * gap) / 2))).then(() => {}))
  }
  /** `aside`: Platz in der Reihe, `half`: halbe Breite der Reihe zwischen den äußeren Münzmitten */
  private async mint(p: Player, from: THREE.Vector3, delay: number, big: number, aside: THREE.Vector3, half: number) {
    const i = this.points[p]++
    if (delay) await this.wait(delay)
    const c: Coin = { p, at: V(), q: new THREE.Quaternion(), r: 0, to: null }, u = this.ui, edge = Math.max(0, this.w / 2 - big - 12 - half)
    this.fx.stage.rig.camera.updateMatrixWorld()
    // Die Anzeige hängt viel näher vor der Kamera als der Tisch: Erst auf ihre Ebene geholt, liegt der Ort im Bild dort, wo der Punkt gefallen ist
    const a = this.hud.worldToLocal(from.clone()), mid = V(), e = new THREE.Euler(), { position, scale } = this.hud; a.multiplyScalar(position.z / (position.z + a.z * scale.z)).setZ(30); a.x = clamp(a.x, -edge, edge); a.add(aside)
    this.coins.push(c)
    this.sfx('coin', { rate: 1 + i * 0.05, pan: sideOf(p) * 0.3 })
    // Aufspringen, groß zeigen, stürzen
    await this.tween(0.74, (t) => {
      const b = this.slot(p, i, i + 1), up = outCubic(clamp(t / 0.4)), down = inCubic(clamp((t - 0.5) / 0.5))
      mid.copy(a).add(V(-sideOf(p) * 8, 58, 30)); mid.x = clamp(mid.x, aside.x - edge, aside.x + edge)
      // Unter dem Schild bleiben, sonst verdeckt sie den Satz, der gerade dasteht
      mid.y = Math.min(mid.y, Math.max(a.y, this.h / 2 - u.top - big))
      c.at.lerpVectors(a, mid, up).lerp(b, down)
      // Vor dem Zählwerk vorbei, nicht hindurch
      c.at.z += u.digit.h * 1.5 * Math.sin(Math.PI * down)
      c.r = lerp(lerp(0, big, outBack(clamp(t * 3.4))), u.r, down)
      e.set(Math.PI / 2, 0, 0); c.q.setFromEuler(e).premultiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), (1 - outCubic(clamp(t / 0.55))) * Math.PI * 4 + down * Math.PI * 2))
    })
    c.to = c.at.clone(); c.r = u.r; c.q.setFromEuler(e.set(Math.PI / 2, 0, 0)); this.arrange(p)
    this.sfx('countTick', { rate: tone(5 + i), pan: sideOf(p) * 0.5, gain: 1.2 })
  }
  /** Fehlende Punkte ohne Flug eintragen, z. B. nach dem Überspringen */
  fillPoints(total: readonly [number, number]) {
    for (const p of BOTH) {
      while (this.points[p] < total[p]) { const at = this.slot(p, this.points[p]++, total[p]); this.coins.push({ p, at, q: new THREE.Quaternion().setFromAxisAngle(X, Math.PI / 2), r: this.ui.r, to: at.clone() }) }
      this.arrange(p)
    }
  }
  /** Münze vom Namen lösen (für die Säulen), liefert ihren Ort in der Welt */
  takeCoin(p: Player): THREE.Vector3 {
    const own = this.coins.filter((c) => c.p === p), c = own[own.length - 1], at = c ? c.at.clone() : this.slot(p, 0, 1)
    if (c) { this.coins.splice(this.coins.indexOf(c), 1); this.arrange(p) }
    return this.hud.localToWorld(at)
  }

  // ---------- Ergebnis ----------
  /** Schlag einer Entscheidung: Satz, Zählwerk, Miene. `null` = Pari */
  verdict(winner: Player | null, text: string, big = false) {
    this.sign.say(text, winner, winner !== null); this.mind(winner, big)
    if (winner !== null) { this.counters[winner].hit(0.45); this.sfx('countWin', { gain: winner === 0 ? 1 : 0.75, rate: winner === 0 ? 1 : 0.84 }) } else this.sfx('stamp', { gain: 0.55 })
  }
  /** Punkte einer Zeile als Satz */
  pointText(p: Player, n: number) { return n === 1 ? `Punkt für *${this.whom(p)}*` : `${n} Punkte für *${this.whom(p)}*` }
  /** Name im Satzanfang bei „fehlt" */
  dative(p: Player) { const n = this.info.names[p]; return n.toLowerCase() === 'du' ? 'Dir' : n }

  /** Neues Bildformat mitten in der Show */
  resized() {
    // Die Regie hat gerade alle Karten in die Stapel gelegt
    for (const c of this.fx.cards) { const p = this.last.get(c); if (p) c.set(p); else c.root.position.set(0, AWAY, 0) }
    void this.fx.stage.rig.home(0.01); this.fit(); for (const c of this.coins) if (c.to) c.r = this.ui.r
    for (const p of BOTH) this.arrange(p)
  }
  async drain() { while (this.loose.size) await Promise.all([...this.loose].map((p) => p.catch(() => {}))) }
  /** So weit sind die Zählwerke schon aus dem Bild gefallen, in Pixeln */
  private sink = 0
  /** Zählwerke fallen aus dem Bild, das Schild kippt weg */
  dropHud(dur = 0.4) { void this.track(this.sign.drop(dur * 0.7)); return this.track(this.tween(dur, (t) => { this.sink = inBack(t) * this.h * 0.7 }, inQuad).then(() => { this.hud.visible = false })) }
  /** `over`: Die Partie ist entschieden, es bleibt dunkel für das Finale */
  dispose(over = false) {
    this.settle()
    const { stage, clock, world } = this.fx
    for (const f of this.off) f()
    this.ticks.clear(); this.parkAll(); this.sign.dispose()
    stage.scene.remove(this.set, stage.rig.camera); stage.rig.camera.remove(this.hud)
    for (const m of this.coinMesh) m.dispose()
    this.layer.remove()
    clock.scale = 1; stage.post.reset(); world.guest.think(false); world.mood(over ? DUSK : 1, 0.5)
  }
}
/** Lettern, Münze und Waage formen. Reine Rechenarbeit, läuft beim Laden, während die Kartenbilder unterwegs sind. */
export function prepareLetters() {
  for (const ch of new Set('0123456789CarteOiSbloPmcpunVB!+')) glyph(ch)
  coinGeometry(); new Balance(1.24); new Balance(1.7)
}
/** Je ein Stück, das einen Schatten wirft: einmal beim Laden mitzeichnen, denn Schattenprogramme übersetzt three erst beim Zeichnen */
export function countShadows() {
  const all = new THREE.Group(), coins = [new Coins(0, 1, 0.02), new Coins(1, 1, 0.02)]
  for (const c of coins) { c.set(0, new THREE.Matrix4()); c.show(1); all.add(c.group) }
  all.add(new Balance(1.24).group); return all
}
/** Alle Programme der Auszählung vorab anlegen, sonst stockt ihr Auftakt */
export function prepareCount(fx: Fx) {
  const k = new Kit(fx, { score: { lines: [], total: [0, 0] }, before: [0, 0], after: [0, 0], target: 11, names: ['', ''], skip: { level: 0 } })
  k.warm(); k.dispose()
}
