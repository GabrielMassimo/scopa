import * as THREE from 'three'
import { inCubic, outBack, outCubic } from '../../core/ease.ts'
import { clamp, lerp, rnd, smooth } from '../../core/util.ts'
import { KEEP } from '../../stage/salon/pictures.ts'
import type { Letter } from './letters.ts'
import { FOAM, SEA_INK, SHOAL } from './paint.ts'
import { type Extra, GAP, HIT, LAST, READ, type Scene, STOP, V, WORD } from './staging.ts'
import { Breach, Machine, Spout, Waves } from './water.ts'

const RINGS = 28
/** Schaumringe auf den Planken: laufen auseinander, werden dünn und zerreißen. Ein Zeichenaufruf. */
export class Rings {
  readonly mesh: THREE.Mesh
  private list: { x: number; z: number; r: number; age: number; life: number; seed: number }[] = []
  private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute
  private geo = new THREE.InstancedBufferGeometry()
  constructor() {
    const g = this.geo; g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(RINGS * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(RINGS), 1); for (const x of [this.a, this.b]) x.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aRing', this.a); g.setAttribute('aSeed', this.b)
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uInk: { value: SEA_INK }, uFoam: { value: FOAM }, uShoal: { value: SHOAL } }, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      // aRing: Ort (x, z), größter Halbmesser, Alter 0..1
      vertexShader: `attribute vec4 aRing; attribute float aSeed; varying vec2 vQ; varying vec3 vR; void main(){ vQ = position.xz * 1.15 * aRing.z; vR = vec3(aRing.zw, aSeed); gl_Position = projectionMatrix * viewMatrix * vec4(aRing.x + vQ.x, 0.005, aRing.y + vQ.y, 1.0); }`,
      fragmentShader: `uniform vec3 uInk, uFoam, uShoal; varying vec2 vQ; varying vec3 vR; ${KEEP}
        void main(){ float t = vR.y, go = 1.0 - (1.0 - t) * (1.0 - t) * (1.0 - t), r = length(vQ), ang = atan(vQ.y, vQ.x), big = min(vR.x, 1.0), mid = vR.x * mix(0.25, 0.92, go);
          // Wie mit dem Pinsel gezogen: hier dick, da dünn, die Kontur verliert sich, bevor der Ring vergeht
          float brush = 0.5 + 0.5 * sin(ang * 2.0 + vR.z * 40.0) * sin(ang * 3.0 - vR.z * 23.0), thick = big * (1.0 - t) * mix(0.03, 0.15, brush) * smoothstep(1.2 * t - 0.45, 1.2 * t - 0.1, brush), line = 0.03 * min(1.0, vR.x * 1.6) * (1.0 - smoothstep(0.3, 0.75, t));
          if (thick < 0.002) discard; float lobes = thick * 0.6 * abs(sin(ang * floor(3.0 + vR.x * 3.0) + 1.7 * sin(ang * 2.0 + vR.z * 9.0))), d = abs(r - mid) - thick * 0.6 - (r > mid ? lobes : 0.0), a = fwidth(r) * 0.9; if (d > line + a) discard;
          vec3 c = mix(mix(uFoam, uShoal, smoothstep(-a, a, mid - r - 0.1 * thick)), uInk, smoothstep(-a, a, d) * step(0.004, line)); gl_FragColor = vec4(keepPaint(c), (1.0 - smoothstep(line - a, line + a, d)) * min(1.0, thick / a)); }`,
    }))
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -872; this.mesh.visible = false
  }
  add(x: number, z: number, r: number, life: number, wait = 0) { if (this.list.length < RINGS) this.list.push({ x, z, r, age: -wait, life, seed: rnd() }) }
  tick(dt: number) {
    if (!this.list.length) { this.mesh.visible = false; return }
    let n = 0; for (const r of this.list) r.age += dt; this.list = this.list.filter((r) => r.age < r.life)
    for (const r of this.list) if (r.age >= 0) { this.a.setXYZW(n, r.x, r.z, r.r, r.age / r.life); this.b.setX(n++, r.seed) }
    this.a.needsUpdate = this.b.needsUpdate = true; this.geo.instanceCount = n; this.mesh.visible = n > 0
  }
}

/** Zunge der Krone um die Karte: Ort neben dem Einschlag (x, z), Größe (negativ rollt sie nach links), Neigung, Rolle, Verzug */
type Jet = [x: number, z: number, size: number, lean: number, curl: number, wait: number]
// Wie ein Brunnen, der sich zu den Seiten öffnet: in der Mitte hinten niedrig, damit der Gegner frei bleibt, vorn niedrig für die Karte. Von hinten nach vorn
const CROWN: Jet[] = [
  [0.42, -0.95, 1.25, 0.2, 0.95, 0.05], [-0.5, -0.9, -1.35, 0.18, 1, 0.02], [1.02, -0.62, 2.15, 0.3, 0.95, 0], [-1.05, -0.56, -2, 0.34, 1, 0.04],
  [1.38, -0.1, 2.4, 0.36, 1, 0.07], [-1.42, -0.05, -2.6, 0.33, 0.94, 0.03], [1.4, 0.45, 1.8, 0.5, 0.9, 0.1], [-1.42, 0.5, -1.7, 0.52, 0.95, 0.12],
]
const RIM: Jet[] = [[0.5, 1.02, 0.95, 0.5, 0.95, 0.1], [-0.42, 1.05, -1.05, 0.4, 1, 0.07], [1.1, 0.82, 1.3, 0.55, 0.92, 0.05], [-1.12, 0.84, -1.2, 0.55, 0.95, 0.09]]
/** Wogen neben und hinter dem fertigen Wort: Ort quer (-1..1 = Bildrand), Fuß über der Unterkante der Schrift, Größe (beides in Höhen des Worts), Neigung, Rolle, Verzug */
type Swell = [x: number, up: number, size: number, lean: number, curl: number, wait: number]
const SWELL: Swell[] = [[0.42, 0.1, -1.75, 0.05, 0.95, 0.1], [-0.42, 0.1, 1.7, 0.05, 0.98, 0.08], [0.98, 0.05, -2.5, 0, 0.95, 0.03], [-0.98, 0.05, 2.6, -0.02, 0.92, 0], [0.74, 0, -2, 0.02, 1, 0.07], [-0.72, 0, 1.95, 0, 0.98, 0.05]]
/** Je Buchstabe zwei Zungen dahinter, zwei kleine davor */
const PER = 4, ALIVE = 3

/** Was der Hafen zusätzlich auf die Bühne bringt: Die Planken bersten, das Meer steigt als Krone um die Karte, wird zur Wasserhose, trägt die Lettern und nimmt sie wieder mit. */
export class Sea implements Extra {
  readonly group = new THREE.Group()
  readonly rings = new Rings()
  private breach = new Breach()
  private back = new Waves(CROWN.length, 11, 2)
  private front = new Waves(RIM.length, 211, 5)
  private splash = new Waves(PER * ALIVE, 401, 6, { line: 0.03, rich: false })
  private spout = new Spout(3)
  private woge = new Waves(SWELL.length, 611, 3.5, { line: 0.0105 })
  private machine = new Machine(4)
  private lie = [0.1, 0.12, 0.8].map((h, i) => new THREE.Vector4(0, h, i < 2 ? 0.15 : 0.2, 1))
  private scene!: Scene
  /** Die Schrift auf ihrer Ebene: Mitte der Unterkante und Höhe, halbe Breite des Bildes */
  private word = { foot: V(), high: 1, half: 1 }
  /** Bis hierhin lief der Sturm. Mit Settebello länger als READ, der Heimweg macht dort weiter */
  private till = READ
  constructor() { this.group.add(this.rings.mesh, this.breach.group, this.back.mesh, this.front.mesh, this.splash.mesh, this.spout.mesh, this.woge.mesh, this.machine.group); this.reset() }

  begin(scene: Scene) {
    this.scene = scene; for (const w of [this.back, this.front, this.splash, this.woge]) w.face(scene.view)
    const { view, letters } = scene, up = (l: Letter, k: number) => l.home.dot(view.up) + k * l.half[1], low = Math.min(...letters.map((l) => up(l, -1))), w = this.word; w.high = Math.max(...letters.map((l) => up(l, 1))) - low
    w.foot.copy(letters[2]!.home); w.foot.addScaledVector(view.up, low - w.foot.dot(view.up)).setX(view.eye.x); w.half = (view.tall(w.foot) * view.aspect) / 2
    for (const l of this.lie) l.x = w.foot.dot(view.up); this.woge.u.uLie.value.copy(this.lie[0]!)
    SWELL.forEach(([x, y, size], i) => this.woge.put(i, w.foot.clone().addScaledVector(view.right, x * w.half * lerp(1, 0.94, scene.wide)).addScaledVector(view.up, y * w.high), size * w.high))
    const { at, wide } = scene; this.breach.put(at)
    for (const [g, l] of [[this.back, CROWN], [this.front, RIM]] as const) l.forEach(([x, z, size], i) => g.put(i, V(at.x + x * lerp(1, 1.3, wide), 0.01, at.z + z), size * lerp(0.86, 1.02, wide)))
  }
  hit() { const { at } = this.scene; this.rings.add(at.x, at.z, 2.7, 0.4) }
  /** Buchstabe setzt auf */
  land(l: Letter, i: number) {
    const { view } = this.scene, foot = l.home.clone().addScaledVector(view.up, -l.half[1]), g = this.splash, o = (i % ALIVE) * PER, k = l.half[1] * (i === 4 ? 1.25 : 1)
    const at = (x: number, down: number, out: number) => foot.clone().addScaledVector(view.right, x * l.half[0]).addScaledVector(view.up, -down * k).addScaledVector(view.out, out)
    g.put(o, at(0.55, 0.05, -0.5), 1.9 * k); g.put(o + 1, at(-0.55, 0.05, -0.5), -1.75 * k); g.put(o + 2, at(0.85, 0.3, 0.25), 0.6 * k); g.put(o + 3, at(-0.9, 0.3, 0.25), -0.7 * k)
    this.rings.add(foot.x, foot.z + 0.12, l.half[0] * 2.2, 0.5)
  }
  private jet(w: Waves, i: number, t: number, lean: number, curl: number, s: number, gone: number, foam = 1) {
    if (t < 0) { w.hide(i); return }
    // Erst ein gestreckter Strahl, der überschwingt, dann kippt die Spitze und rollt sich ein
    const up = 1 - Math.exp(-t * 11) * Math.cos(t * 10), slim = Math.exp(-t * 6)
    w.pose(i, up * (1 + 0.28 * slim), up * (1 - 0.35 * slim), curl * lerp(0.12, 1, smooth(0.04, 0.6, t)) + 0.05 * Math.sin(s * 3.1 + i * 1.9), lean + 0.05 * Math.sin(s * 2.3 + i * 2.7), 1.1 * inCubic(gone), foam * Math.min(1, t * 7) * (1 - smooth(0.5, 1, gone)))
  }
  private time(s: number) { for (const w of [this.back, this.front, this.splash, this.woge, this.spout]) w.u.uTime.value = s; this.machine.rows.forEach((r, i) => { r.u.uTime.value = s; r.u.uShift.value = [0.35, -0.5, 0.6][i]! * (s - LAST) + [0.2, 0.55, 0][i]! }) }
  storm(s: number) {
    this.till = s; const f = s - HIT - STOP, crown = f >= 0 && s < WORD + 0.4; for (const m of [this.back.mesh, this.front.mesh]) m.visible = crown; if (f < 0) return
    this.time(s)
    this.breach.frame(s, outBack(clamp(f / 0.24)), 1 + 0.35 * Math.exp(-f * 5) * Math.cos(f * 22) - 0.35 * smooth(1.2, 2.2, f), 1, 0)
    if (crown) {
      // Fällt zusammen, sobald die Wasserhose steht
      const end = WORD - HIT - STOP - 0.42
      for (const [w, l] of [[this.back, CROWN], [this.front, RIM]] as const) l.forEach(([, , , lean, curl, wait], i) => this.jet(w, i, f - wait, lean, curl, s, clamp((f - end - i * 0.02) / 0.36)))
    }
    if (s >= LAST) this.swell(s, s - LAST, 0, 0)
    // Innen bleibt Platz, bis die gespielte Karte aufsteht
    this.whirl(f, 0.45 * (1 - smooth(WORD - HIT - STOP, WORD - HIT - STOP + 0.4, f)), 1.08 * outCubic(clamp((f - 0.12) / 0.8)), 1)
    // Spritzer der Lettern
    this.splash.mesh.visible = s >= WORD
    for (let k = 0; k < ALIVE; k++) { let i = -1; for (let n = k; n < this.scene.letters.length; n += ALIVE) if (s >= WORD + n * GAP) i = n
      for (let j = 0; j < PER; j++) { if (i < 0) { this.splash.hide(k * PER + j); continue } const t = s - WORD - i * GAP; this.jet(this.splash, k * PER + j, t - j * 0.012, j < 2 ? 0.35 : 0.6, 0.9, s, clamp((t - (j < 2 ? 0.24 : 0.1)) / 0.3)) } }
  }
  /** Mit dem letzten Buchstaben hebt sich das Meer um das ganze Wort, `t` Sekunden danach. `sunk`: Wogen wieder versunken, `gone`: das ganze Wasser abgelaufen, `over`: die vordere Reihe schlägt über der Schrift zusammen, 0..1 */
  private swell(s: number, t: number, sunk: number, gone: number, over = 0) {
    const { view, wide } = this.scene, { foot, high, half } = this.word; this.woge.mesh.visible = sunk < 1
    SWELL.forEach(([, , , lean, curl, wait], i) => this.jet(this.woge, i, t - wait, lean, curl, s, clamp(sunk * 1.15 - i * 0.03), 0))
    this.lie[2]!.y = lerp(0.8, 1.8, over)
    // Drei Reihen: Kämme hinter dem oberen Rand der Schrift, ruhiges tiefes Wasser hinter ihrer Mitte, vorn steht sie in der Brandung. Höhe der Kämme, Verzug, Wellenlänge, Hub, Anstieg zum Rand, Tiefe nach unten, alles in Höhen des Worts
    ;([[0.8, 0.02, 1.5, 0.2, 0.3, 2.2], [0.56, 0.05, 1.9, 0.17, 0.2, 2.2], [lerp(0.05, 0.1, wide), 0.1, 1.25, 0.14, 0.05, 2.4]] as const).forEach(([up, wait, long, tall, rise, deep], i) => {
      const e = (i === 2 ? outCubic : outBack)(clamp((t - wait) / 0.32)), y = lerp(-1.8, up + 0.02 * Math.sin(s * 3.2 + i * 2), e) + (i === 2 ? 0.7 * over : 0) - 2.8 * inCubic(clamp(gone * 1.2 - (i === 2 ? 0.2 : 0)))
      this.machine.put(i, view, this.edge.copy(foot).addScaledVector(view.up, y * high), this.lie[i]!, half * 2.6, deep * high, long * high * lerp(0.62, 0.8, wide), tall * high, rise * high * lerp(1, 0.8, wide))
    }); if (gone >= 1) this.machine.reset()
  }
  /** Dreht sich mit den Karten */
  private whirl(f: number, from: number, to: number, size: number, extra = 0) { const { path, view, at, wide } = this.scene; this.spout.update(path, this.pit.copy(at).setY(0.05), view, 1.5 * smooth(0.05, 1, f) + 0.62 * f + extra, from, to, lerp(0.3, 0.32, wide) * size) }
  private pit = V(); private edge = V()
  home(s: number) {
    const f = this.till + s - HIT - STOP, close = 1 - smooth(0.36, 0.8, s); this.time(this.till + s)
    this.breach.frame(this.till + s, close, 0.65 * (1 - smooth(0.1, 0.45, s)), 1 - smooth(0.2, 0.6, s), smooth(0.35, 1.1, s)); this.splash.mesh.visible = false
    this.swell(this.till + s, this.till - LAST + s, clamp((s - 0.02) / 0.4), clamp((s - 0.3) / 0.52), smooth(0.05, 0.3, s))
    // Die Wasserhose läuft ins Loch ab
    this.whirl(f, 0, 1.08 * (1 - smooth(0.05, 0.6, s)), 1 - smooth(0.2, 0.6, s), 3 * s * s)
  }
  sunk(l: Letter) { const { view } = this.scene, foot = l.home.clone().addScaledVector(view.up, -l.half[1] * 0.5); this.rings.add(foot.x + rnd(-0.1, 0.1), foot.z + rnd(-0.1, 0.25), l.half[0] * rnd(1, 1.35), 0.6, rnd(0.22, 0.34)) }
  tick(dt: number) { this.rings.tick(dt) }
  reset() { this.breach.reset(); this.spout.mesh.visible = false; this.machine.reset(); for (const w of [this.back, this.front, this.splash, this.woge]) w.reset() }
}
