import * as THREE from 'three'
import { damp, reducedMotion, rnd } from '../../core/util.ts'
import { SHEET_VERTEX, sheet } from './backdrop.ts'
import { FACES, guestInfo, KEEP, picture, type Face, type GuestId, type GuestInfo } from './pictures.ts'

type Loaded = { info: GuestInfo; figure: THREE.Texture; faces: Record<Face, THREE.Texture>; ready: Promise<unknown>; full: Promise<unknown> | null; loadFaces: () => Promise<unknown> }
/** Wie der Gegner gerade gestimmt ist. `ruhe` und `denkt` sind Haltungen, die übrigen gehen von selbst vorbei. */
export type Mood = 'ruhe' | Exclude<Face, 'blinzel'>

/** Der Gegner am Tisch: atmet, blinzelt, schaut in seine Karten und reagiert. */
export class Guest {
  readonly mesh: THREE.Mesh
  id: GuestId | null = null
  private all = new Map<GuestId, Loaded>()
  private renderer: THREE.WebGLRenderer
  private now: Loaded | null = null
  private base: Mood = 'ruhe'
  private mood: Mood = 'ruhe'
  private left = 0
  /** Gesichter: a wird von b überblendet */
  private a: Face | null = null
  private b: Face | null = null
  private mix = 1
  private speed = 10
  private wink = 2.4
  private lid = 0
  private head = { turn: 0, x: 0, y: 0, lean: 0 }
  private to = { turn: 0, x: 0, y: 0, lean: 0 }
  private kick = { turn: 0, x: 0, y: 0, lean: 0 }
  private drift = 0
  readonly u = {
    tFig: { value: null as THREE.Texture | null }, tA: { value: null as THREE.Texture | null }, tB: { value: null as THREE.Texture | null }, tLid: { value: null as THREE.Texture | null },
    uFig: { value: new THREE.Vector4(0, 0, 1, 1) }, uFace: { value: new THREE.Vector4(0, 0, 1, 1) }, uA: { value: 0 }, uB: { value: 0 }, uLid: { value: 0 },
    uNeck: { value: new THREE.Vector2(505, 330) }, uHead: { value: new THREE.Vector4(500, 200, 120, 130) }, uRest: { value: 580 },
    /** Kopf: Drehung, Versatz x/y, Vorbeugen */
    uPose: { value: new THREE.Vector4() }, uBreath: { value: 0 }, uLevel: { value: 1 }, uHeat: { value: 0 }, uGlow: { value: new THREE.Color(1, 0.24, 0.05) }, uShow: { value: 0 },
  }
  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, depthTest: false, depthWrite: false, vertexShader: SHEET_VERTEX,
      // Deckend einsortiert, damit Karten und Tasse davor liegen, aber mit weichem Rand gemischt
      transparent: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      fragmentShader: `
        uniform sampler2D tFig, tA, tB, tLid; uniform vec4 uFig, uFace, uHead, uPose; uniform vec2 uNeck; uniform vec3 uGlow; uniform float uA, uB, uLid, uRest, uBreath, uLevel, uHeat, uShow; varying vec2 vP; ${KEEP}
        vec4 at(sampler2D t, vec4 b, vec2 p){ vec2 q = (p - b.xy) / b.zw; return any(lessThan(q, vec2(0.0))) || any(greaterThan(q, vec2(1.0))) ? vec4(0.0) : texture2D(t, vec2(q.x, 1.0 - q.y)); }
        vec3 over(vec3 c, vec4 f, float k){ return mix(c, f.rgb, f.a * k); }
        void main(){
          vec2 p = vP, c0 = vec2(${'512.0'}, uRest); float up = clamp((uRest - p.y) / 260.0, 0.0, 1.0);
          // Vorbeugen und Atmen bewegen den Oberkörper, die Unterarme bleiben liegen
          p = c0 + (p - c0) / (1.0 + uPose.w * smoothstep(0.1, 0.8, up));
          float chest = smoothstep(0.22, 0.75, up); p.y += uBreath * 2.6 * chest; p.x = c0.x + (p.x - c0.x) / (1.0 + 0.0045 * uBreath * chest);
          vec2 e = (p - uHead.xy) / uHead.zw; float w = 1.0 - smoothstep(0.92, 1.62, length(e));
          float a = uPose.x * w, s = sin(a), c = cos(a); vec2 q = p - uNeck; p = uNeck + vec2(c * q.x + s * q.y, -s * q.x + c * q.y) - uPose.yz * w;
          vec4 f = at(tFig, uFig, p); if (f.a < 0.004) discard;
          vec3 col = f.rgb;
          if (uA > 0.0) col = over(col, at(tA, uFace, p), uA);
          if (uB > 0.0) col = over(col, at(tB, uFace, p), uB);
          if (uLid > 0.0) col = over(col, at(tLid, uFace, p), uLid);
          col = mix(col * vec3(0.10, 0.12, 0.20), col, clamp(uLevel, 0.0, 1.0)) * (1.0 + 0.3 * max(uLevel - 1.0, 0.0)); col = keepPaint(col);
          // Schein des großen Ereignisses von rechts: Lava im Fenster, Feuerwerk über dem Hafen
          col += (col * 2.2 + 0.01) * uGlow * uHeat * smoothstep(430.0, 760.0, p.x + (300.0 - p.y) * 0.2);
          gl_FragColor = vec4(col, f.a * uShow);
        }`,
    })
    this.mesh = new THREE.Mesh(sheet(40, -10, 944, 640), mat)
    this.mesh.name = 'gast'; this.mesh.frustumCulled = false; this.mesh.renderOrder = -800; this.mesh.visible = false
  }
  get info(): GuestInfo | null { return this.now?.info ?? null }
  /** Bilder vorab holen. `faces` lädt auch die Mienen. */
  load(id: GuestId, faces = false) {
    let g = this.all.get(id)
    if (!g) {
      const fig = picture(this.renderer, `${id}/figur.webp`), empty = new THREE.Texture()
      const own: Loaded = {
        info: guestInfo(id), figure: fig.tex, ready: fig.ready, full: null, faces: Object.fromEntries(FACES.map((f) => [f, empty])) as Record<Face, THREE.Texture>,
        loadFaces: () => own.full ??= Promise.all(FACES.map((f) => { const p = picture(this.renderer, `${id}/miene-${f}.webp`); return p.ready.then(() => { own.faces[f] = p.tex }) })),
      }
      this.all.set(id, g = own)
    }
    return faces ? Promise.all([g.ready, g.loadFaces()]) : g.ready
  }
  /** Setzt jemanden an den Tisch (oder niemanden). Ohne Übergang, den macht das Licht. */
  seat(id: GuestId | null) {
    if (id === this.id) return
    this.id = id; this.a = this.b = null; this.mix = 1; this.mood = this.base = 'ruhe'; this.left = 0
    if (!id) { this.now = null; this.mesh.visible = false; return }
    void this.load(id, true)
    const g = this.now = this.all.get(id)!, i = g.info, u = this.u
    u.tFig.value = g.figure; u.uFig.value.set(i.figur.x, i.figur.y, i.figur.w, i.figur.h); u.uFace.value.set(i.miene.x, i.miene.y, i.miene.w, i.miene.h)
    u.uNeck.value.set(...i.hals); u.uRest.value = i.tisch
    const h = (i.kinn[1] - i.scheitel[1]) / 2; u.uHead.value.set((i.kinn[0] + i.scheitel[0]) / 2, (i.kinn[1] + i.scheitel[1]) / 2, h * 0.95, h * 1.02)
    this.mesh.visible = true; u.uShow.value = 1
  }
  /** Grundhaltung: ruhig oder in die Karten vertieft */
  think(on: boolean) { this.base = on ? 'denkt' : 'ruhe'; if (this.left <= 0) this.face(this.base) }
  /** Kurze Regung, danach zurück zur Grundhaltung */
  react(m: Mood, hold = 1.6) {
    this.left = hold; this.face(m)
    const k = this.kick
    if (m === 'schock') { k.y = -9; k.lean = -0.03; k.turn = 0.03 }
    else if (m === 'freut') { k.y = -5; k.lean = 0.022; k.turn = -0.045 }
    else if (m === 'aerger') { k.y = 5; k.lean = 0.014; k.turn = 0.02 }
  }
  /** Kleine Bewegung beim Ausspielen */
  reach() { this.kick.lean = 0.02; this.kick.y = 4 }
  private face(m: Mood) {
    if (m === this.mood) return
    this.mood = m; this.a = this.mix > 0.5 ? this.b : this.a; this.b = m === 'ruhe' ? null : m; this.mix = 0; this.speed = m === 'schock' ? 16 : 9
    const t = this.to
    t.turn = m === 'denkt' ? 0.025 : m === 'freut' ? -0.03 : 0; t.y = m === 'denkt' ? 5 : 0; t.x = 0; t.lean = m === 'denkt' ? 0.006 : m === 'schock' ? -0.012 : 0
  }
  /** `heat`, `glow`: Stärke und Farbe des Scheins von rechts hinten */
  update(dt: number, time: number, level: number, heat: number, glow: THREE.Color) {
    const g = this.now, u = this.u; if (!g) return
    if (this.left > 0 && (this.left -= dt) <= 0) this.face(this.base)
    this.mix = Math.min(1, this.mix + dt * this.speed)
    u.tA.value = this.a ? g.faces[this.a] : null; u.tB.value = this.b ? g.faces[this.b] : null
    // Das alte Gesicht bleibt darunter stehen, bis das neue ganz da ist. Zur Ruhe hin wird das alte ausgeblendet
    u.uA.value = this.a && g.faces[this.a].image ? (this.b ? (this.mix < 1 ? 1 : 0) : 1 - this.mix) : 0; u.uB.value = this.b && g.faces[this.b].image ? this.mix : 0
    // Blinzeln
    if ((this.wink -= dt) <= 0) { this.lid = 1; this.wink = rnd() < 0.18 ? 0.28 : rnd(2.2, 6) }
    this.lid = Math.max(0, this.lid - dt * 7)
    const open = this.mood === 'ruhe' || this.mood === 'aerger'
    u.tLid.value = g.faces.blinzel; u.uLid.value = open && g.faces.blinzel.image && !reducedMotion() ? Math.min(1, this.lid * 2.2) : 0
    const calm = reducedMotion() ? 0 : 1, h = this.head, k = this.kick
    this.drift += dt * 0.5
    const idle = { turn: Math.sin(this.drift * 0.71) * 0.012 + Math.sin(this.drift * 1.63 + 1) * 0.006, x: Math.sin(this.drift * 0.53 + 2) * 2.2, y: Math.sin(this.drift * 0.9) * 1.1, lean: 0 }
    for (const n of ['turn', 'x', 'y', 'lean'] as const) { h[n] = damp(h[n], this.to[n] + k[n], k[n] ? 16 : 5, dt); k[n] = damp(k[n], 0, 3.2, dt); if (Math.abs(k[n]) < 1e-4) k[n] = 0 }
    u.uPose.value.set(h.turn + idle.turn * calm, h.x + idle.x * calm, h.y + idle.y * calm, h.lean)
    u.uBreath.value = calm * (0.5 + 0.5 * Math.sin(time * 1.55)); u.uLevel.value = level; u.uHeat.value = heat; u.uGlow.value.copy(glow)
  }
}
