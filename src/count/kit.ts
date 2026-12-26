// Werkzeug der Auszählung: Anzeige an der Kamera, Karten bewegen, Einstellungen, Überspringen, Aufräumen.
import * as THREE from 'three'
import type { SoundName } from '../audio/audio.ts'
import type { CardView, Pose } from '../cards/card.ts'
import { type Ease, inBack, inCubic, inOutCubic, inQuad, linear, outBack, outCubic } from '../core/ease.ts'
import { clamp, lerp, reducedMotion, rnd } from '../core/util.ts'
import type { Fx } from '../fx/context.ts'
import { burst, ring, type BurstOptions } from '../fx/particles.ts'
import type { CardId, Player } from '../game/types.ts'
import type { Shot } from '../stage/camera.ts'
import { Counter, coinGeometry, glyph, metal, word, wordWidth } from './letters.ts'
import { Balance, Cone, Mark } from './props.ts'
import type { CountInfo } from './show.ts'

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
/** Seite im Bild: Gegner links, Mensch rechts */
export const sideOf = (p: Player) => (p === 0 ? 1 : -1)
export const BOTH: readonly Player[] = [0, 1]
export const TINT: [THREE.Color, THREE.Color] = [new THREE.Color(1, 0.62, 0.16), new THREE.Color(1, 0.2, 0.07)]
export const PALE = new THREE.Color(0.9, 0.82, 0.66)
/** Tonleiter fürs Hochzählen: Dur-Fünfton, in Halbtönen */
const SCALE = [0, 2, 4, 7, 9]
export const tone = (i: number) => 2 ** ((12 * Math.floor(i / 5) + SCALE[i % 5]!) / 12)
/** Kürzel für Karten außer Sicht */
const AWAY = -20
/** Schleier: einmal angelegt, damit die Grafik ihn nicht nach jeder Runde neu übersetzt */
const SHEET = new THREE.PlaneGeometry(1, 1), SHADE = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, fog: false, uniforms: { uK: { value: 0 }, uTop: { value: 0.3 }, uLow: { value: 0.3 }, uSide: { value: 0 } },
  vertexShader: 'varying vec2 vP; void main(){ vP = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform float uK, uTop, uLow, uSide; varying vec2 vP; void main(){
    float a = max(0.86 * smoothstep(1.0 - uTop, 1.0 - uTop * 0.45, vP.y), (1.0 - uSide) * 0.84 * smoothstep(uLow, uLow * 0.45, vP.y));
    float d = abs(vP.x - 0.5) * 2.0; a = max(a, uSide * 0.72 * smoothstep(0.42, 0.72, d));
    gl_FragColor = vec4(0.004, 0.005, 0.008, a * uK); }`,
})
/** So schnell läuft eine Nummer zu Ende, wenn der Spieler tippt */
const RUSH = 16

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
  /** Der Spieler hat getippt, die laufende Nummer rennt zu Ende */
  fast = false
  /** Karten in Bewegung oder auf der Bühne */
  readonly seen = new Set<CardView>()
  readonly points: [number, number] = [0, 0]
  private rush = RUSH
  private open = true
  private base = 1
  private boosted = 1
  private rideTo: (() => Partial<Shot>) | null = null
  private owners = new Map<CardView, symbol>()
  private ticks = new Set<(dt: number) => void>()
  private loose = new Set<Promise<unknown>>()
  private title: THREE.Group | null = null
  private layer = document.createElement('div')
  private sub = document.createElement('div')
  private plates: [HTMLElement, HTMLElement]
  private coins: Coin[] = []
  private coinMesh: [THREE.InstancedMesh, THREE.InstancedMesh]
  private off: (() => void)[] = []
  /** Schleier hinter Titel und Zählwerken, damit sie vor jedem Hintergrund stehen */
  private shade = new THREE.Mesh(SHEET, SHADE)
  private tickCount = 0
  /** Letzte Ruhelage je Karte, falls sich mittendrin das Bildformat ändert */
  private last = new Map<CardView, Pose>()

  constructor(fx: Fx, info: CountInfo) {
    this.fx = fx; this.info = info
    this.counters = [new Counter(metal('gold', 1.15), metal('messing')), new Counter(metal('rot', 1.2), metal('messing'))]
    this.hud.add(...this.counters.map((c) => c.group))
    const room = Math.max(1, info.score.total[0], info.score.total[1]) + 12
    this.coinMesh = [this.coinMeshOf(0, room), this.coinMeshOf(1, room)]
    this.hud.add(...this.coinMesh, this.shade)
    SHADE.uniforms.uK!.value = 0; this.shade.position.z = -70; this.shade.renderOrder = 5; this.shade.frustumCulled = false
    this.layer.className = 'count'; this.layer.setAttribute('aria-hidden', 'true')
    this.sub.className = 'count-sub'
    this.plates = BOTH.map((p) => { const d = document.createElement('div'), s = document.createElement('span'); d.className = `count-name p${p}`; s.textContent = info.names[p]; d.append(s); return d }) as unknown as [HTMLElement, HTMLElement]
    this.layer.append(this.sub, ...this.plates); this.layer.style.opacity = '0'
    fx.labels.el.after(this.layer)
    fx.stage.scene.add(this.set, fx.stage.rig.camera); fx.stage.rig.camera.add(this.hud)
    this.off.push(fx.clock.onTick((dt) => this.tick(dt)))
    this.fit()
    // Übersetzen, solange noch nichts davon zu sehen ist
    const cone = new Cone(), mark = new Mark(1), all = new THREE.Group(); all.add(cone.mesh, mark.mesh, this.hud)
    this.warm(all); fx.stage.rig.camera.add(this.hud); cone.dispose(); mark.dispose()
  }
  coinMeshOf(p: Player, n: number) {
    const m = new THREE.InstancedMesh(coinGeometry(), p === 0 ? [metal('messing', 1.2), metal('gold', 1.05)] : [metal('kupfer', 0.95), metal('kupfer', 1.25)], n)
    m.count = 0; m.frustumCulled = false
    return m
  }
  /** Programme schon übersetzen lassen, bevor `o` gebraucht wird */
  warm(o: THREE.Object3D) {
    const { renderer, scene, rig, post } = this.fx.stage, before = renderer.getRenderTarget()
    renderer.setRenderTarget(post.target)
    try { renderer.compile(o, rig.camera, scene) } catch { /* dann eben beim ersten Zeichnen */ }
    renderer.setRenderTarget(before)
  }

  // ---------- Bild ----------
  get w() { return this.fx.stage.width }
  get h() { return this.fx.stage.height }
  get wide() { return this.w > this.h * 0.95 }
  /** Plätze der Anzeige in CSS-Pixeln von oben links */
  get ui() {
    const { w, h, wide } = this
    if (!wide) {
      const tight = h < 740
      return { title: { y: tight ? 96 : 106, h: tight ? 34 : 42 }, sub: tight ? 136 : 152, stage: { x: 0.04 * w, y0: tight ? 172 : 200, y1: h - (tight ? 206 : 236) }, digit: { x: w * 0.25, y: h - (tight ? 152 : 172), h: tight ? 54 : 64 }, name: h - (tight ? 98 : 116), coin: h - (tight ? 56 : 70), r: 9.5 }
    }
    const k = clamp(h / 760, 0.5, 1.15), side = Math.min(0.37 * w, 0.72 * h)
    const ty = 60 + 44 * k, th = 58 * k, sub = ty + th / 2 + 13 + 8 * k
    return { title: { y: ty, h: th }, sub, stage: { x: w / 2 - side + 95 * k, y0: sub + 14 + 12 * k, y1: h - Math.max(34 * k, 46) }, digit: { x: w / 2 - side, y: h * 0.52, h: 104 * k }, name: h * 0.52 + 92 * k, coin: h * 0.52 + 134 * k, r: 12 * Math.max(0.75, k) }
  }
  /** Im Hochformat steht die Kamera etwas rechts, damit die Espressotasse vorn links nichts verdeckt (Grad) */
  get aside() { return this.wide ? 0 : 15 }
  /** x einer Seite in Pixeln */
  sideX(p: Player) { const x = this.ui.digit.x; return p === 1 ? x : this.w - x }
  /** Pixel von oben links in Einheiten der Anzeige */
  px(x: number, y: number, z = 0) { return V(x - this.w / 2, this.h / 2 - y, z) }
  private fit() {
    const cam = this.fx.stage.rig.camera, D = 5
    this.hud.position.z = -D
    this.hud.scale.setScalar((2 * D * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))) / this.h)
    const u = this.ui, su = this.shade.material.uniforms, g = this.title
    if (g) { g.scale.setScalar(Math.min(u.title.h, (Math.min(this.w, 900) - 56) / (g.userData.wide as number))); g.position.copy(this.px(this.w / 2, u.title.y)) }
    this.sub.style.transform = `translate(-50%, ${u.sub - 13 + this.subLow}px)`
    this.shade.scale.set(this.w * 1.12, this.h * 1.12, 1)
    su.uTop!.value = (u.sub + 60) / this.h; su.uLow!.value = 1 - (u.digit.y - u.digit.h) / this.h; su.uSide!.value = this.wide ? 1 : 0
    for (const p of BOTH) {
      this.counters[p].scaleTo(u.digit.h); this.counters[p].group.position.copy(this.px(this.sideX(p), u.digit.y + this.sink))
      this.plates[p].style.transform = `translate(${this.sideX(p)}px, ${u.name}px) translate(-50%, -50%)`
    }
  }
  /**
   * Kamera so stellen, dass ein Feld (Mitte, Breite, Höhe in Bildebene) genau in den Bühnenausschnitt passt.
   * `pitch` = Blick nach unten in Grad, `yaw` seitlich.
   */
  frame(c: THREE.Vector3, width: number, height: number, pitch: number, o: { yaw?: number; fov?: number; zoom?: number } = {}): Shot {
    const { w, h } = this, s = this.ui.stage, fov = o.fov ?? 36, tan = Math.tan(THREE.MathUtils.degToRad(fov / 2)), aspect = w / h
    const rw = (w - 2 * s.x) / w, rh = (s.y1 - s.y0) / h
    const d = Math.max(width / (2 * tan * aspect * rw), height / (2 * tan * rh)) / (o.zoom ?? 1)
    const a = THREE.MathUtils.degToRad(pitch), b = THREE.MathUtils.degToRad(o.yaw ?? 0)
    const f = V(-Math.sin(b) * Math.cos(a), -Math.sin(a), -Math.cos(b) * Math.cos(a)), r = V().crossVectors(f, V(0, 1, 0)).normalize(), u = V().crossVectors(r, f)
    const oy = 1 - (s.y0 + s.y1) / h
    const pos = c.clone().addScaledVector(f, -d).addScaledVector(u, -oy * d * tan)
    return { pos, look: pos.clone().addScaledVector(f, d), fov, roll: 0 }
  }
  /** Kamerafahrt. `shot` wird bei geändertem Bildformat neu berechnet. */
  ride(shot: () => Shot, dur: number, ease: Ease = inOutCubic) { this.rideTo = shot; return this.track(this.fx.stage.rig.move(shot(), dur, ease)) }
  /** Lage einer Karte, die zur Kamera einer Einstellung schaut. x nach rechts, y nach oben, z zur Kamera hin. */
  facing(shot: Shot, c: THREE.Vector3, x: number, y: number, z: number, o: { scale?: number; roll?: number; tilt?: number; down?: boolean } = {}): Pose {
    const m = new THREE.Matrix4().lookAt(shot.pos, shot.look, V(0, 1, 0)), q = new THREE.Quaternion().setFromRotationMatrix(m)
    const pos = c.clone().add(V(x, y, z).applyQuaternion(q))
    q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 + (o.tilt ?? 0), 0, 0)))
    if (o.roll) q.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), o.roll))
    if (o.down) q.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI))
    return { pos, quat: q, scale: o.scale ?? 1 }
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
    this.fit()
    for (const c of this.counters) c.tick(dt)
    for (const f of [...this.ticks]) f(dt)
    for (const [c, f] of this.held) c.set(f())
    const n: [number, number] = [0, 0], m = new THREE.Matrix4(), s = V()
    for (const c of this.coins) if (c.to) c.at.lerp(c.to, 1 - Math.exp(-dt * 14))
    for (const c of this.coins) this.coinMesh[c.p].setMatrixAt(n[c.p]++, m.compose(c.at, c.q, s.set(c.r, c.r * 0.24, c.r)))
    for (const p of BOTH) { this.coinMesh[p].count = Math.min(n[p], this.coinMesh[p].instanceMatrix.count); this.coinMesh[p].instanceMatrix.needsUpdate = true }
  }

  // ---------- Klang und Wucht (im Schnelldurchlauf still und ohne Blitze) ----------
  sfx(name: SoundName, o?: { gain?: number; rate?: number; pan?: number; delay?: number }) {
    if (this.fast && (name !== 'countTick' || this.tickCount % 3)) return
    this.fx.audio.play(name, o)
  }
  spray(o: BurstOptions) { if (!this.fast) void this.track(burst(this.fx, o)) }
  ring(at: THREE.Vector3, color: THREE.ColorRepresentation | THREE.Color, o: Parameters<typeof ring>[3] = {}) { if (!this.fast) void this.track(ring(this.fx, at, color, o)) }
  light(at: THREE.Vector3, color: THREE.ColorRepresentation, k: number, dur: number) { if (!this.fast) void this.track(this.fx.light(at, color, k, dur)) }
  hitAt(at: THREE.Vector3, power: number, o: { shock?: number; shake?: number; veins?: number; color?: THREE.ColorRepresentation } = {}) {
    if (this.fast) return
    const { world, stage } = this.fx
    world.jolt(at, power)
    if (o.veins) world.veins(at, o.veins, 1.2, o.color ?? 0xffb53a)
    if (o.shake) stage.rig.shake(o.shake)
    if (o.shock) void this.track(stage.post.shock(at, o.shock, 0.7))
  }
  flash(color: THREE.ColorRepresentation, k: number, dur = 0.4) { if (!this.fast) void this.track(this.fx.stage.post.flash(color, k, dur)) }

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
  fresh(c: CardView, at: Pose, tone = 1) { this.halt(c); c.calm(); c.set(at); c.u.uTone.value = tone }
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
      r.quaternion.copy(q); r.scale.setScalar(lerp(a.scale, b.scale, k))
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
    const far = this.wide ? 9 : 5.5
    return this.track(Promise.all(cards.map((c, i) => {
      const s = side(c), p = c.pose
      const f = this.go(c, { pos: V(s * far, p.pos.y * 0.6 + rnd(0.2, 1.4), p.pos.z + rnd(-0.6, 1)), quat: p.quat.clone(), scale: p.scale }, { delay: (o.delay ?? 0) + i * (o.step ?? 0.012), dur: o.dur ?? 0.4, ease: inCubic, spin: s * 0.6, away: true, bend: 0.5 }), n = this.run(c)
      return f.then(() => { if (this.run(c) === n) this.park(c) })
    })).then(() => {}))
  }

  // ---------- Schrift ----------
  /** Neue Nummer: alter Titel fällt weg, neuer schlägt Letter für Letter ein */
  async announce(title: string, subtitle: string) {
    const old = this.title
    if (old && reducedMotion()) this.hud.remove(old)
    else if (old) {
      void this.track(this.tween(0.17, (t) => { for (const m of old.children) { m.position.y = -t * 0.9; m.rotation.x = -t * 2.2; m.scale.setScalar(1 - t) } }, inQuad).then(() => { this.hud.remove(old) }))
    }
    const g = this.title = word(title, metal('creme'), metal('messing', 1.1), 0.05), wide = wordWidth(title, 0.05)
    g.userData.wide = wide; this.hud.add(g); this.fit()
    if (reducedMotion()) { this.say(subtitle); return }
    const n = g.children.length, order = g.children.map((_, i) => Math.abs(i - (n - 1) / 2)), step = 0.032, dur = 0.34, all = step * n * 0.5 + dur
    // Das Ergebnis der vorigen Nummer bleibt noch stehen, während der neue Titel einschlägt
    const said = this.lastSay
    if (old) this.at(0.38, () => { if (this.lastSay === said) this.say(subtitle) }); else this.say(subtitle)
    for (const m of g.children) m.visible = false
    if (old) await this.wait(0.1)
    await this.tween(all, (t) => g.children.forEach((m, i) => {
      const k = clamp((t * all - order[i]! * step) / dur), e = outBack(k)
      m.visible = k > 0; m.position.set(m.userData.x as number, (1 - e) * 1.1, (1 - outCubic(k)) * 5); m.rotation.x = (1 - e) * -1.7; m.scale.setScalar(0.4 + 0.6 * e)
    }))
  }
  /** Zeile unter dem Titel. `*so*` wird hervorgehoben, `who` färbt die Hervorhebung */
  say(text: string, who: Player | null = null) {
    const el = this.sub, own = Symbol('zeile')
    this.lastSay = own
    el.className = `count-sub ${who === 0 ? 'gold' : who === 1 ? 'rot' : ''}`
    el.replaceChildren(...text.split('*').map((s, i) => { if (!(i & 1)) return document.createTextNode(s); const b = document.createElement('b'); b.textContent = s; return b }))
    void this.track(this.tween(0.22, (t) => { if (this.lastSay !== own) return; el.style.opacity = String(t); this.subLow = (1 - t) * 10 }, outCubic))
  }
  private lastSay: symbol | null = null
  private subLow = 0
  /** Zählwerke zeigen oder verstecken */
  numbers(v: [number | string, number | string] | null) { for (const p of BOTH) { this.counters[p].group.visible = v !== null; if (v) this.counters[p].set(v[p]) } }
  veil(to: number, dur: number) { const el = this.layer, from = Number(el.style.opacity); return this.track(this.tween(dur, (t) => { const o = lerp(from, to, t); el.style.opacity = String(o); this.shade.material.uniforms.uK!.value = o })) }
  /** Name für „Punkt für …" */
  whom(p: Player) { const n = this.info.names[p]; return n.toLowerCase() === 'du' ? 'dich' : n }

  // ---------- Punkte ----------
  /** Platz der n-ten Münze unter dem Namen */
  private slot(p: Player, i: number, n: number) {
    const u = this.ui, per = n > 7 ? 10 : 7, row = Math.floor(i / per), inRow = Math.min(per, n - row * per), d = Math.min(u.r * 2.35, (this.wide ? 0.3 : 0.45) * this.w / per)
    return this.px(this.sideX(p) + ((i % per) - (inRow - 1) / 2) * d, u.coin + row * d)
  }
  /** Reihe unter dem Namen neu ausrichten, sie rückt weich nach */
  private arrange(p: Player) { const own = this.coins.filter((c) => c.p === p && c.to); own.forEach((c, i) => { c.to = this.slot(p, i, own.length) }) }
  /** Ein Punkt wird zur Münze und fliegt vom Tisch zum Besitzer */
  async award(p: Player, from: THREE.Vector3, n = 1, step = 0.12): Promise<void> {
    await this.track(Promise.all(Array.from({ length: n }, (_, i) => this.mint(p, from, i * step))).then(() => {}))
  }
  private async mint(p: Player, from: THREE.Vector3, delay: number) {
    const i = this.points[p]++
    if (delay) await this.wait(delay)
    const c: Coin = { p, at: V(), q: new THREE.Quaternion(), r: 0, to: null }, u = this.ui, big = this.wide ? 34 : 27
    this.fx.stage.rig.camera.updateMatrixWorld()
    const a = this.hud.worldToLocal(from.clone()), mid = V(), e = new THREE.Euler(), sway = rnd(-40, 40)
    this.coins.push(c)
    this.sfx('coin', { rate: 1 + i * 0.05, pan: sideOf(p) * 0.3 })
    // Aufsteigen, zeigen, stürzen
    await this.tween(0.62, (t) => {
      const b = this.slot(p, i, i + 1), up = outCubic(clamp(t / 0.45)), down = inCubic(clamp((t - 0.4) / 0.6))
      mid.copy(a).add(V(sway, 120, 60))
      c.at.lerpVectors(a, mid, up).lerp(b, down)
      c.r = lerp(lerp(0, big, clamp(t * 6)), u.r, down)
      e.set(Math.PI / 2 + Math.sin(t * 5) * 0.3, 0, 0); c.q.setFromEuler(e).premultiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), t * Math.PI * 4))
    })
    c.to = c.at.clone(); c.r = u.r; c.q.setFromEuler(e.set(Math.PI / 2, 0, 0)); this.arrange(p)
    this.sfx('countTick', { rate: tone(5 + i), pan: sideOf(p) * 0.5, gain: 1.2 })
    const at = this.hud.localToWorld(c.at.clone())
    this.spray({ at, kind: 'spark', color: p === 0 ? [new THREE.Color(3, 1.9, 0.5)] : [new THREE.Color(3, 0.8, 0.3)], count: 14, speed: [0.3, 1], spread: 1, size: [0.03, 0.07], life: [0.2, 0.4], drag: 3 })
  }
  /** Fehlende Punkte ohne Flug eintragen, z. B. nach dem Überspringen */
  fillPoints(total: readonly [number, number]) {
    for (const p of BOTH) {
      while (this.points[p] < total[p]) { const at = this.slot(p, this.points[p]++, total[p]); this.coins.push({ p, at, q: new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2), r: this.ui.r, to: at.clone() }) }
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
  /** Zeile und Zählwerk zum Ausgang einer Nummer. `null` = Pari */
  verdict(winner: Player | null, text: string) {
    this.say(text, winner)
    if (winner !== null) { this.counters[winner].hit(0.55); this.sfx('countWin', { gain: winner === 0 ? 1 : 0.75, rate: winner === 0 ? 1 : 0.84 }) } else this.sfx('stamp', { gain: 0.55 })
  }
  /** Punkte einer Zeile als Satz */
  pointText(p: Player, n: number) { return n === 1 ? `Punkt für *${this.whom(p)}*` : `${n} Punkte für *${this.whom(p)}*` }

  /** Neues Bildformat mitten in der Show */
  resized() {
    // Die Regie hat gerade alle Karten in die Stapel gelegt
    for (const c of this.fx.cards) { const p = this.last.get(c); if (p) c.set(p); else c.root.position.set(0, AWAY, 0) }
    if (this.rideTo) void this.fx.stage.rig.move(this.rideTo(), 0.01)
    for (const p of BOTH) this.arrange(p)
  }
  async drain() { while (this.loose.size) await Promise.all([...this.loose].map((p) => p.catch(() => {}))) }
  /** So weit sind die Zählwerke schon aus dem Bild gefallen, in Pixeln */
  private sink = 0
  /** Titel und Zählwerke fallen aus dem Bild */
  dropHud(dur = 0.4) {
    return this.track(this.tween(dur, (t) => {
      this.title?.children.forEach((m) => { m.position.y = t * 3; m.rotation.x = t * 1.5 })
      this.sink = inBack(t) * this.h * 0.7
    }, inQuad).then(() => { this.hud.visible = false }))
  }
  dispose() {
    this.settle()
    const { stage, clock, world } = this.fx
    for (const f of this.off) f()
    this.ticks.clear(); this.parkAll()
    stage.scene.remove(this.set, stage.rig.camera); stage.rig.camera.remove(this.hud)
    for (const m of this.coinMesh) m.dispose()
    this.layer.remove()
    clock.scale = 1; stage.post.reset(); world.mood(1, 0.5)
  }
  /** Zufälliges Goldgemisch */
  sparks(p: Player | null) { return p === 1 ? [new THREE.Color(3, 0.7, 0.25), new THREE.Color(2.6, 1.2, 0.5)] : [new THREE.Color(3, 1.8, 0.45), new THREE.Color(2.4, 1.9, 1)] }
}
/** Lettern, Münze und Waage formen. Reine Rechenarbeit, läuft beim Laden, während die Kartenbilder unterwegs sind. */
export function prepareLetters() {
  for (const ch of new Set('0123456789CARTEOISBLPMUN+')) glyph(ch)
  coinGeometry(); new Balance(1.24); new Balance(1.95)
}
/** Alle Programme der Auszählung vorab anlegen, sonst stockt ihr Auftakt */
export function prepareCount(fx: Fx) {
  new Kit(fx, { score: { lines: [], total: [0, 0] }, before: [0, 0], after: [0, 0], target: 11, names: ['', ''], skip: { level: 0 } }).dispose()
}
