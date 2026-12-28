import * as THREE from 'three'
import { lerp, makeRandom, smooth } from '../../core/util.ts'
import { KEEP } from '../../stage/salon/pictures.ts'
import { grow } from './letters.ts'
import { BARK, FOAM, GRAIN, PETROL, PLANK, PLANK_DARK, SEA, SEA_INK, SHOAL, TAU, WOOD, type V2 } from './paint.ts'
import { V, type View } from './staging.ts'

// Wasser wie auf einem Plakat: Tuschekontur, zwei Blautöne, Flusslinien, Schaum aus Ballen. Alles Flächen aus Dreiecken, kein Schleier.

/** Eine Zunge rollt sich ein: Richtung der Mittellinie = Neigung + Rolle · CURL · s^ROLL, s läuft vom Fuß (0) zur Spitze (1) */
const CURL = 5, ROLL = 2.3, STEPS = 14

/** Sammelt die Zeichnungen aller Zungen in einem Netz. Reihenfolge = Malreihenfolge */
class Brush {
  bend: number[] = []; fix: number[] = []; flow: number[] = []; col: number[] = []; idx: number[] = []
  private n: number
  constructor(n = 0) { this.n = n }
  next() { this.n++ }
  put(s: number, across: number, x: number, y: number, foot: number, c: THREE.Color, fx = 0, fy = 0, water = 0) { this.bend.push(s, across, this.n, foot); this.fix.push(x, y); this.flow.push(fx, fy, water); this.col.push(c.r, c.g, c.b); return this.bend.length / 4 - 1 }
  /** Streifen entlang der Mittellinie zwischen zwei Abständen quer dazu */
  strip(a: (s: number) => number, b: (s: number) => number, from: number, to: number, c: THREE.Color, water = 0, n = 26) {
    let last = -1
    for (let i = 0; i <= n; i++) { const s = lerp(from, to, i / n), l = this.put(s, a(s), 0, 0, 0, c, s, -1, water); this.put(s, b(s), 0, 0, 0, c, s, 1, water); if (last >= 0) this.idx.push(last, last + 1, l, last + 1, l + 1, l); last = l }
  }
  /** Ballen an der Mittellinie, um (x, y) im Bild versetzt. `foot`: liegt am Fuß der Zunge statt an ihr */
  disc(s: number, across: number, r: number, c: THREE.Color, x = 0, y = 0, foot = 0) {
    const n = r > 0.03 ? 16 : 10, o = this.put(s, across, x, y, foot, c)
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; this.put(s, across, x + Math.cos(a) * r, y + Math.sin(a) * r, foot, c); this.idx.push(o, o + 1 + i, o + 1 + ((i + 1) % n)) }
  }
}
/** Zeichnet eine Zunge: Kontur, Körper mit Schattenseite, Flusslinien, Schaum auf dem Rücken, vorn eine Faust mit Fingern, unten Gischt */
function tongue(b: Brush, seed: number, line: number, rich: boolean) {
  const r = makeRandom(seed), wide = (s: number) => 0.2 * (1 - s) ** 0.62 * (1 + 0.5 * (1 - s) ** 6) + 0.004, foam: [number, number, number, number, number, number][] = []
  b.strip((s) => -wide(s) - line, (s) => wide(s) + line, 0, 1, SEA_INK); b.strip((s) => -wide(s), (s) => wide(s), 0, 1, SEA, 1); b.strip((s) => wide(s) * 0.4, (s) => wide(s), 0, 1, PETROL)
  for (const [at, from, to, c, w] of [[-0.5, 0.05, 0.78, FOAM, 0.013], [0.04, 0.1, 0.9, PETROL, 0.012], [-0.78, 0, 0.5, PETROL, 0.012]] as const) { const h = (s: number) => w * Math.sin((Math.PI * (s - from)) / (to - from)); b.strip((s) => wide(s) * at - h(s), (s) => wide(s) * at + h(s), from, to, c, 0, 18) }
  const far = rich ? 0.3 : 0.45
  for (let s = far, n = 0; s < 0.97; n++) {
    const k = (s - far) / (0.97 - far), q = lerp(0.028, 0.046, Math.sin(Math.PI * Math.min(1, k * 0.62 + 0.12))) * (n % 3 === 0 ? 1.3 : n % 3 === 1 ? 0.72 : 1) * (0.85 + 0.35 * r()) * (rich ? 1 : 1.35)
    foam.push([s, -wide(s) - q * lerp(-0.1, 0.35, r()), q, 0, 0, 0]); if (r() < 0.5) foam.push([s + 0.02, -wide(s) + q * 0.8, q * 0.55, 0, 0, 0]); s += q * 1.25
  }
  for (const [s, n, q] of [[1, 0, 0.046], [0.985, 0.03, 0.036], [0.97, -0.035, 0.038], [1, 0.045, 0.026], [0.93, 0.045, 0.022], [0.885, 0.05, 0.017], [1, 0.105, 0.014], [0.95, 0.1, 0.01], [0.62, -0.25, 0.013], [0.76, -0.2, 0.01]] as const) foam.push([s, n, q * (0.9 + 0.25 * r()) * (rich ? 1 : 1.25), 0, 0, 0])
  for (let i = 0, n = rich ? 11 : 7; i < n; i++) { const x = lerp(-0.33, 0.33, i / (n - 1)) + 0.03 * (r() - 0.5), low = 1 - Math.abs(x) * 1.6; foam.push([0, 0, (0.045 + 0.05 * r()) * low, x, 0.045 * low * r() - 0.01, 1]) }
  for (const [s, n, q, x, y, f] of foam) b.disc(s, n, q + Math.min(line, q * 0.5 + 0.003), SEA_INK, x, y, f)
  for (const [s, n, q, x, y, f] of foam) b.disc(s, n, q, SHOAL, x, y, f)
  for (const [s, n, q, x, y, f] of foam) b.disc(s, n, q * 0.8, FOAM, x - q * 0.16, y + q * 0.2, f)
  b.next()
}

/**
 * Legt Gemaltes flach über den Tisch: Jeder Punkt rutscht auf seinem Sehstrahl so weit nach vorn oder hinten, bis er so hoch über den Planken liegt wie in uLie.
 * Im Bild ändert sich fast nichts, aber der Tisch schneidet nichts mehr ab, und Karten und Lettern bleiben davor. uLie: Ort der Bezugslinie (Höhe entlang uUp), Höhe über dem Tisch dort, Zuwachs nach oben, 1 = an
 */
export const LIE = `uniform vec4 uLie; uniform vec3 uOut; vec3 lie(vec3 q, vec3 up){ return uLie.w < 0.5 ? q : q + uOut * ((uLie.y + uLie.z * max(dot(q, up) - uLie.x, 0.0) - q.y) / uOut.y); }`

/** Zungen aus Wasser, wie Kulissen aus Pappe hintereinander gestellt: Sie schießen hoch, rollen sich ein, sinken zurück. Ein Zeichenaufruf. */
export class Waves {
  readonly mesh: THREE.Mesh
  readonly count: number
  /** Fuß in der Welt, dazu Größe (negativ = gespiegelt) */
  readonly spot: THREE.Vector4[]
  /** Höhe, Breite, Rolle, Neigung */
  private form: THREE.Vector4[]
  /** Versunken 0..1, Gischt am Fuß */
  private dip: THREE.Vector2[]
  readonly u
  constructor(count: number, seed: number, order: number, { line = 0.017, rich = true } = {}) {
    const b = new Brush(), g = new THREE.BufferGeometry(), set = (name: string, l: number[], n: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(l, n)), fill = <T>(f: () => T) => Array.from({ length: count }, f)
    this.count = count; for (let i = 0; i < count; i++) tongue(b, seed + i * 7, line, rich)
    set('position', new Array((b.bend.length / 4) * 3).fill(0) as number[], 3); set('aBend', b.bend, 4); set('aFix', b.fix, 2); set('aFlow', b.flow, 3); set('color', b.col, 3); g.setIndex(b.idx)
    this.spot = fill(() => new THREE.Vector4(0, -50, 0, 1)); this.form = fill(() => new THREE.Vector4()); this.dip = fill(() => new THREE.Vector2(2, 0))
    this.u = { uSpot: { value: this.spot }, uForm: { value: this.form }, uDip: { value: this.dip }, uRight: { value: V(1, 0, 0) }, uUp: { value: V(0, 1, 0) }, uOut: { value: V(0, 0, 1) }, uLie: { value: new THREE.Vector4(0, 0, 0, 0) }, uTime: { value: 0 }, uFoam: { value: FOAM }, uPetrol: { value: PETROL } }
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      // aBend: Stelle auf der Mittellinie, Abstand quer dazu, Nummer der Zunge, 1 = liegt am Fuß. aFix: Versatz im Bild
      vertexShader: `attribute vec4 aBend; attribute vec2 aFix; attribute vec3 aFlow; uniform vec4 uSpot[${count}], uForm[${count}]; uniform vec2 uDip[${count}]; uniform vec3 uRight, uUp; varying vec3 vC, vFlow; varying float vCut; varying vec2 vP; ${LIE}
        void main(){ int n = int(aBend.z + 0.5); vec4 spot = uSpot[n], form = uForm[n]; vec2 dip = uDip[n], p, f = vec2(aFix.x * sign(spot.w), aFix.y); vC = color; vFlow = aFlow; vCut = 1.0;
          if (aBend.w > 0.5) p = f * dip.y;
          else { p = vec2(0.0, -0.07); float h = aBend.x / ${STEPS.toFixed(1)}, t; for (int k = 0; k < ${STEPS}; k++) { t = form.w + form.z * ${CURL.toFixed(1)} * pow((float(k) + 0.5) * h, ${ROLL}); p += h * vec2(sin(t), cos(t)); }
            t = form.w + form.z * ${CURL.toFixed(1)} * pow(aBend.x, ${ROLL}); p += aBend.y * vec2(cos(t), -sin(t)); p = p * form.yx + f * min(form.x, form.y); p.y -= dip.x; vCut = p.y; }
          // Die Gischt am Fuß liegt vor dem Tisch, sonst schnitte er sie ab
          vP = p * spot.w; gl_Position = projectionMatrix * viewMatrix * vec4(lie(spot.xyz + uRight * p.x * spot.w + uUp * p.y * abs(spot.w) + uOut * aBend.w * 0.16 * abs(spot.w), uUp), 1.0); }`,
      fragmentShader: `uniform float uTime; uniform vec3 uFoam, uPetrol; varying vec3 vC, vFlow; varying float vCut; varying vec2 vP; ${KEEP}${GRAIN}
        void main(){ if (vCut < 0.0) discard; vec3 c = vC;
          // Kurze Striche laufen mit dem Wasser hoch
          if (vFlow.z > 0.5) { float q = (vFlow.y * 0.5 + 0.5) * 6.0, k = floor(q), w = 0.34 * smoothstep(0.35, 1.0, sin(vFlow.x * 8.0 - uTime * 9.0 + k * 2.4)), a = fwidth(q); c = mix(c, mod(k, 2.0) < 0.5 ? uFoam : uPetrol, step(0.01, w) * (1.0 - smoothstep(w - a, w + a, abs(q - k - 0.5)))); }
          gl_FragColor = vec4(keepPaint(c * grain(vP)), 1.0); }`,
    }))
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false
  }
  face(view: View) { this.u.uRight.value.copy(view.right); this.u.uUp.value.copy(view.up); this.u.uOut.value.copy(view.out) }
  put(i: number, at: THREE.Vector3, size: number) { this.spot[i]!.set(at.x, at.y, at.z, size) }
  pose(i: number, high: number, wide: number, curl: number, lean: number, sink: number, foam: number) { this.form[i]!.set(high, wide, curl, lean); this.dip[i]!.set(sink, foam) }
  /** Unsichtbar, bis `pose` sie wieder hochholt */
  hide(i: number) { this.form[i]!.set(0, 0, 0, 0); this.dip[i]!.set(2, 0) }
  reset() { this.mesh.visible = false; for (let i = 0; i < this.count; i++) this.hide(i) }
}

const SEG = 110, ARMS = 2
/** Wasserhose: zwei Arme winden sich vom Loch im Tisch hinauf bis auf die Bahn der Karten, außen Schaum, innen Flusslinien */
export class Spout {
  readonly mesh: THREE.Mesh
  private at: THREE.BufferAttribute
  /** Bogenlänge, Abstand von der Mitte des Bandes, halbe Breite, Arm */
  private data: THREE.BufferAttribute
  readonly u = { uTime: { value: 0 }, uInk: { value: SEA_INK }, uSea: { value: SEA }, uPetrol: { value: PETROL }, uFoam: { value: FOAM }, uShoal: { value: SHOAL } }
  constructor(order: number) {
    const g = new THREE.BufferGeometry(), n = ARMS * (SEG + 1) * 2, idx: number[] = []
    for (let j = 0; j < ARMS; j++) for (let i = 0; i < SEG; i++) { const o = (j * (SEG + 1) + i) * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2) }
    this.at = new THREE.BufferAttribute(new Float32Array(n * 3), 3); this.data = new THREE.BufferAttribute(new Float32Array(n * 4), 4); for (const a of [this.at, this.data]) a.setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('position', this.at); g.setAttribute('aBand', this.data); g.setIndex(idx)
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 aBand; varying vec4 vB; void main(){ vB = aBand; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uTime; uniform vec3 uInk, uSea, uPetrol, uFoam, uShoal; varying vec4 vB; ${KEEP}
        float h(float n){ return fract(sin(n * 127.1 + vB.w * 31.7) * 43758.5453); }
        // Schaumbogen am Rand: Ballen verschiedener Größe nebeneinander
        float lobe(float u){ float i = floor(u), f = (u - i - 0.5) * 0.27, r = 0.135 * (0.8 + 0.5 * h(i)); return sqrt(max(r * r - f * f, 0.0)); }
        void main(){ float w = vB.z, x = vB.y, a = fwidth(x) * 0.8, k = clamp(w / 0.16, 0.0, 1.0), u = vB.x / 0.27 - uTime * 5.0, line = 0.036 * k;
          float top = w - 0.05 * k + lobe(u) * k * 0.72, low = w * (0.62 + 0.22 * sin(vB.x * 1.1 - uTime * 2.6 + vB.w * 2.0)) - lobe(u * 0.8 + 7.0) * k * 0.55, d = max(x - top, -w - x); if (d > line + a) discard;
          vec3 c = uSea; float q = (x / w * 0.5 + 0.5) * 5.0, n = floor(q), dash = 0.36 * smoothstep(0.1, 1.0, sin(vB.x * 2.3 - uTime * 8.0 + n * 2.1)), b = fwidth(q);
          c = mix(c, uPetrol, 1.0 - smoothstep(-0.5 * w - a, -0.5 * w + a, x)); c = mix(c, mod(n, 2.0) < 0.5 ? uFoam : uPetrol, step(0.01, dash) * (1.0 - smoothstep(dash - b, dash + b, abs(q - n - 0.5))));
          c = mix(c, uInk, smoothstep(low - line - a, low - line + a, x)); c = mix(c, uShoal, smoothstep(low - a, low + a, x)); c = mix(c, uFoam, smoothstep(low + 0.05 * k - a, low + 0.05 * k + a, x)); c = mix(c, uInk, smoothstep(-a, a, d));
          gl_FragColor = vec4(keepPaint(c), 1.0 - smoothstep(line - a, line + a, d)); }`,
    }))
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false
  }
  /** `path`: Ort zu Winkel und Abstand von der Mitte, `hole`: dort kommt sie aus dem Tisch. `turn`: Drehung, `from`..`to`: sichtbares Stück der Arme (0 Mitte, 1 außen), `size`: halbe Breite */
  update(path: (a: number, spread: number, out: THREE.Vector3) => THREE.Vector3, hole: THREE.Vector3, view: View, turn: number, from: number, to: number, size: number) {
    const pts = this.pts, mid = path(0, 0, this.mid)
    for (let j = 0; j < ARMS; j++) {
      let len = 0
      for (let i = 0; i <= SEG; i++) { const q = i / SEG; path(turn + j * Math.PI - TAU * 1.05 * q, lerp(0.16, 1.14, q ** 0.8), pts[i]!).lerp(hole, 0.75 * (1 - q) ** 1.6).addScaledVector(view.out, -0.32) }
      for (let i = 0; i <= SEG; i++) {
        const q = i / SEG, p = pts[i]!, n = this.n.copy(pts[Math.min(SEG, i + 1)]!).sub(pts[Math.max(0, i - 1)]!).cross(view.out).normalize(); if (n.dot(this.t.copy(p).sub(mid)) < 0) n.negate(); if (i) len += p.distanceTo(pts[i - 1]!)
        // Vorn nah und breit, hinten fern und schmal, die Enden laufen spitz aus
        const w = size * (1 - 0.32 * Math.sin(turn + j * Math.PI - TAU * 1.05 * q)) * (0.4 + 0.6 * Math.sin(Math.PI * Math.min(1, q * 0.62 + 0.1))) * smooth(from, from + 0.2, q) * (1 - smooth(to - 0.42, to, q)), o = (j * (SEG + 1) + i) * 2, out = w > 0.002 ? 0.16 : 0, inn = w > 0.002 ? 0.05 : 0
        this.at.setXYZ(o, p.x - n.x * (w + inn), p.y - n.y * (w + inn), p.z - n.z * (w + inn)); this.at.setXYZ(o + 1, p.x + n.x * (w + out), p.y + n.y * (w + out), p.z + n.z * (w + out))
        this.data.setXYZW(o, len, -w - inn, Math.max(w, 1e-3), j); this.data.setXYZW(o + 1, len, w + out, Math.max(w, 1e-3), j)
      }
    }
    this.at.needsUpdate = this.data.needsUpdate = true; this.mesh.visible = to > from
  }
  private pts = Array.from({ length: SEG + 1 }, () => V())
  private mid = V(); private n = V(); private t = V()
}

/** Die Planken bersten: ein Loch mit Zähnen längs der Maserung, darin kreist das Meer, ringsum stehen abgebrochene Brettenden hoch. Die Fugen liegen wie in stage/porto/planks.ts */
const SEAM = 0.66
export class Breach {
  readonly group = new THREE.Group()
  private hole: THREE.Mesh
  private boards: THREE.Mesh[]
  private u = { uTime: { value: 0 }, uLift: { value: 0 }, uShrink: { value: 1 }, uInk: { value: SEA_INK }, uSea: { value: SEA }, uPetrol: { value: PETROL }, uFoam: { value: FOAM }, uShoal: { value: SHOAL }, uBark: { value: BARK }, uLight: { value: 1 }, uPaint: { value: new THREE.Color() } }
  constructor() {
    this.hole = new THREE.Mesh(gap(), new THREE.ShaderMaterial({
      // Wie die Risse gleich nach dem Tisch, unter Karten und Gedeck
      uniforms: this.u, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute float aIn; varying float vIn; varying vec2 vP; void main(){ vIn = aIn; vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uTime; uniform vec3 uInk, uSea, uPetrol, uFoam, uShoal, uBark; varying float vIn; varying vec2 vP; ${KEEP}
        void main(){ float a = fwidth(vIn), ang = atan(vP.y, vP.x) / ${TAU.toFixed(5)}, r = length(vP), lobes = 0.045 * abs(sin(ang * 69.0 + uTime * 2.0)) + 0.03 * sin(ang * 25.0 - uTime * 3.0);
          // Strudel: Spiralen, die sich ins Loch drehen
          float q = ang * 6.0 + r * 1.9 - uTime * 1.5, k = floor(q), f = abs(q - k - 0.5), w = 0.17 + 0.09 * sin(r * 6.0 + k * 2.0 - uTime * 4.0), b = max(fwidth(r) * 2.4, 0.01);
          vec3 c = mix(uSea, uPetrol, 1.0 - smoothstep(w - b, w + b, f)); c = mix(c, uFoam, 1.0 - smoothstep(0.05 - b, 0.05 + b, abs(q - k - 0.86) + 0.04 * sin(r * 9.0 + k)));
          c = mix(c, uShoal, 1.0 - smoothstep(0.26 + lobes - a, 0.26 + lobes + a, vIn)); c = mix(c, uFoam, 1.0 - smoothstep(0.22 + lobes - a, 0.22 + lobes + a, vIn));
          c = mix(c, uInk, 1.0 - smoothstep(0.17 - a, 0.17 + a, vIn)); c = mix(c, uBark, 1.0 - smoothstep(0.13 - a, 0.13 + a, vIn)); c = mix(c, uInk, 1.0 - smoothstep(0.045 - a, 0.045 + a, vIn));
          gl_FragColor = vec4(keepPaint(c), smoothstep(0.0, a, vIn)); }`,
    }))
    this.hole.renderOrder = -878
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      // aHinge: Scharnier (z), Richtung zum Loch, größter Winkel, 1 = gestrichen. position: quer, längs ab Scharnier, Dicke
      vertexShader: `attribute vec4 aHinge; uniform float uLift, uShrink, uLight; uniform vec3 uPaint; varying vec3 vC; varying vec2 vP; void main(){ vC = aHinge.w > 0.5 ? uPaint : color * uLight; vP = position.xy; float a = aHinge.z * uLift, l = position.y * uShrink; vec3 up = vec3(0.0, cos(a), -aHinge.y * sin(a));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(vec3(position.x, sin(a) * l + 0.02, aHinge.x + aHinge.y * cos(a) * l) + up * position.z * uShrink, 1.0); }`,
      // Am Fuß ist das Brett geknickt: fasrige Tuschekante, darüber noch im Schatten
      fragmentShader: `uniform vec3 uInk; varying vec3 vC; varying vec2 vP; ${KEEP}${GRAIN} void main(){ float f = vP.y - 0.022 - 0.03 * abs(sin(vP.x * 19.0 + 1.3 * sin(vP.x * 7.0))), a = fwidth(f); vec3 c = vC * mix(0.6, 1.0, smoothstep(0.05 - a, 0.05 + a, f)) * grain(vP * vec2(3.0, 0.7)); gl_FragColor = vec4(keepPaint(mix(uInk, c, smoothstep(-a, a, f))), 1.0); }`,
    })
    // Die hinteren Bretter kommen vor den Karten dran, sonst stechen sie durch die Hand des Gegners
    const behind = mat.clone(); behind.uniforms = this.u; behind.transparent = false
    this.boards = [new THREE.Mesh(planks(-1), behind), new THREE.Mesh(planks(1), mat)]; this.boards[0]!.renderOrder = -870; this.boards[1]!.renderOrder = 4
    for (const m of [this.hole, ...this.boards]) { m.frustumCulled = false; this.group.add(m) }
    this.group.visible = false
  }
  put(at: THREE.Vector3) { this.group.position.set(at.x, 0, at.z) }
  /** `open`: Größe des Lochs, `lift`: wie weit die Bretter hochstehen, 1 = ganz, `shrink`: ihre Länge, `light`: wie hell es am Tisch ist, 0 = Sturm, 1 = Alltag */
  frame(time: number, open: number, lift: number, shrink: number, light: number) { this.group.visible = true; this.u.uLight.value = lerp(0.62, 1, light); this.u.uPaint.value.lerpColors(PLANK_DARK, PLANK, light); const h = this.hole; h.visible = open > 0.01; h.scale.set(open, 1, open); h.position.y = 0.0042; this.u.uTime.value = time; this.u.uLift.value = lift; this.u.uShrink.value = shrink; for (const b of this.boards) b.visible = shrink > 0.02 }
  reset() { this.group.visible = false }
}
/** Umriss des Lochs: die mittlere Planke bricht weiter weg als ihre Nachbarn. aIn: Weg vom Rand nach innen */
function gap() {
  const r = makeRandom(311), pos: number[] = [], inn: number[] = [], ring: V2[] = [], teeth = (x0: number, x1: number, z: number, way: number) => { const n = Math.max(2, Math.round(Math.abs(x1 - x0) / 0.15)); for (let i = 0; i <= n; i++) ring.push([lerp(x0, x1, (i + (i % n ? (r() - 0.5) * 0.5 : 0)) / n), z + way * (i % 2 ? 0.16 + 0.26 * r() : 0.05 * r())]) }
  teeth(-1.5, -SEAM, 0.82, 1); teeth(-SEAM, SEAM, 1.22, 1); teeth(SEAM, 1.46, 0.86, 1); ring.push([1.56, 0.3], [1.44, 0.1], [1.52, -0.5]); teeth(1.46, SEAM, -0.86, -1); teeth(SEAM, -SEAM, -1.26, -1); teeth(-SEAM, -1.5, -0.9, -1); ring.push([-1.56, -0.4], [-1.43, -0.15], [-1.54, 0.4])
  ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]!; pos.push(0, 0, 0, p[0], 0, p[1], q[0], 0, q[1]); inn.push((Math.hypot(...p) + Math.hypot(...q)) / 2, 0, 0) })
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aIn', new THREE.Float32BufferAttribute(inn, 1)); return g
}
/** Abgebrochene Brettenden vor (1) oder hinter (-1) dem Loch: Unterseite und Kante dunkel, oben alte Farbe, am Bruch rohes Holz */
function planks(side: 1 | -1) {
  const r = makeRandom(side > 0 ? 71 : 53), pos: number[] = [], hinge: number[] = [], col: number[] = [], idx: number[] = []
  const board = (x0: number, x1: number, z: number, long: number, tilt: number) => {
    const n = Math.max(3, Math.round((x1 - x0) / 0.12)), end: V2[] = Array.from({ length: n + 1 }, (_, i) => [lerp(x1, x0, i / n), long * (i % 2 ? 0.62 + 0.16 * r() : 0.88 + 0.3 * r())]), outline: V2[] = [[x0, 0], [x1, 0], ...end], mid: V2 = [(x0 + x1) / 2, long * 0.18]
    const fan = (ring: V2[], h: number, c: THREE.Color) => { const o = pos.length / 3; for (const p of [mid, ...ring]) { pos.push(p[0], p[1], h); hinge.push(z, -side, tilt, c === PLANK ? 1 : 0); col.push(c.r, c.g, c.b) } ring.forEach((_, i) => idx.push(o, o + 1 + i, o + 1 + ((i + 1) % ring.length))) }
    const strip = (a: V2, b: V2, w: number, h: number, c: THREE.Color) => { const o = pos.length / 3; for (const p of [[a[0] - w, a[1]], [a[0] + w, a[1]], [b[0], b[1]]]) { pos.push(p[0]!, p[1]!, h); hinge.push(z, -side, tilt, 0); col.push(c.r, c.g, c.b) } idx.push(o, o + 1, o + 2) }
    const fat = grow(outline, 0.03).map((p, i): V2 => (i < 2 ? [p[0], 0] : p))
    fan(fat, -0.09, SEA_INK); fan(outline, -0.09, BARK); fan(fat, 0, SEA_INK); fan(outline, 0, WOOD)
    // Die Farbe ist kurz vor dem Bruch abgeplatzt
    fan([[x0, 0], [x1, 0], ...end.map((p, i): V2 => [p[0], p[1] - long * (0.2 + 0.14 * (i % 3 === 1 ? 1 : 0.3) * (0.6 + r()))])], 0, PLANK)
    for (let i = 1; i < n; i += 1 + Math.floor(r() * 2)) strip([end[i]![0], 0.05 + 0.2 * r()], [end[i]![0] + (r() - 0.5) * 0.05, end[i]![1] * 0.94], 0.011, 0, SEA_INK)
  }
  // Schmale und breite Stücke, manche steil, manche kaum angehoben: x von, x bis, Scharnier, Länge, Winkel
  const rows: [number, number, number, number, number][] = side > 0
    ? [[SEAM + 0.04, 1.2, 1.06, 0.72, 0.7], [1.24, 1.44, 0.98, 0.4, 1.25], [-1.46, -1.28, 0.95, 0.46, 1.2], [-1.24, -SEAM - 0.04, 1.04, 0.8, 0.62], [-SEAM + 0.03, -0.3, 1.48, 0.5, 1.15], [-0.26, 0.3, 1.5, 0.72, 0.6], [0.34, SEAM - 0.03, 1.44, 0.46, 1.3],
      // Lange Späne, die sich an den Fugen aufstellen
      [0.54, 0.65, 2.15, 0.5, 0.5], [-0.65, -0.52, 2.0, 0.62, 0.42], [-0.64, -0.55, 2.75, 0.45, 0.6], [1.86, 1.97, 1.5, 0.6, 0.5], [-1.97, -1.86, 1.25, 0.55, 0.45], [0.67, 0.78, 2.6, 0.5, 0.45]]
    : [[-SEAM + 0.03, -0.34, -1.43, 0.7, 1.35], [-0.3, 0.26, -1.48, 1.05, 1.02], [0.3, SEAM - 0.03, -1.42, 0.62, 1.4], [SEAM + 0.04, 1.18, -1.06, 0.95, 1.0], [1.22, 1.46, -0.98, 0.55, 1.35], [-1.46, -1.26, -0.98, 0.5, 1.4], [-1.22, -SEAM - 0.04, -1.07, 1.02, 0.98]]
  for (const b of rows) board(...b)
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aHinge', new THREE.Float32BufferAttribute(hinge, 4)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g
}

/** Wellenreihen wie in der Theatermaschine: gemalte Bretter, die sich gegeneinander verschieben, zwei hinter dem Wort, eine davor */
export interface Row { mesh: THREE.Mesh; u: { uTime: { value: number }; uShift: { value: number }; uSize: { value: THREE.Vector3 }; uUp: { value: THREE.Vector3 }; uOut: { value: THREE.Vector3 }; uLie: { value: THREE.Vector4 }; uShape: { value: THREE.Vector4 }; uBody: { value: THREE.Color }; uMark: { value: THREE.Color } } }
export class Machine {
  readonly group = new THREE.Group()
  readonly rows: Row[]
  constructor(order: number) {
    const geo = new THREE.PlaneGeometry(1, 1, 1, 12), ink = { value: SEA_INK }, foam = { value: FOAM }, shoal = { value: SHOAL }
    this.rows = ([[SEA, PETROL], [HOLLOW, PETROL], [SEA, PETROL]] as const).map(([body, mark], i) => {
      const u: Row['u'] = { uTime: { value: 0 }, uShift: { value: 0 }, uSize: { value: new THREE.Vector3(1, 1, 0) }, uUp: { value: V() }, uOut: { value: V() }, uLie: { value: new THREE.Vector4(0, 0, 0, 0) }, uShape: { value: new THREE.Vector4(1, 0.2, 0, 1) }, uBody: { value: body }, uMark: { value: mark } }
      const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
        uniforms: { ...u, uInk: ink, uFoam: foam, uShoal: shoal }, transparent: true, depthWrite: false,
        // uSize: Breite, Tiefe, Abstand der Kämme in der Mitte vom oberen Rand. uShape: Wellenlänge, Höhe, Anstieg zu den Seiten, Strichstärke
        vertexShader: `uniform vec3 uSize, uUp; varying vec2 vP; ${LIE} void main(){ vP = vec2(position.x * uSize.x, (position.y - 0.5) * uSize.y + uSize.z); gl_Position = projectionMatrix * viewMatrix * vec4(lie((modelMatrix * vec4(position, 1.0)).xyz, uUp), 1.0); }`,
        fragmentShader: `uniform float uTime, uShift; uniform vec4 uShape; uniform vec3 uInk, uFoam, uShoal, uBody, uMark; varying vec2 vP; ${KEEP}${GRAIN}
          void main(){
            // Runde Täler, spitze Kämme, die sich nach einer Seite lehnen. d: Abstand unter der Kante
            float x = vP.x / uShape.x + uShift, i = floor(x), c = x - i; c = pow(c, 1.35); float t = 2.0 * c - 1.0, line = uShape.w, d = uShape.y * (t * t - 1.0) + uShape.z * vP.x * vP.x - vP.y;
            float g = uShape.y * 4.0 * t / uShape.x; d /= sqrt(1.0 + g * g); // kein pow: Auf dem iPhone ist das Ergebnis bei negativer Basis ungültig
             float a = fwidth(d) * 0.8; if (d < -line - a) discard;
            float bud = abs(sin(x * 25.13 + sin(i * 3.0) * 2.0)) * 0.05 + 0.03 * sin(x * 9.0 + i), foam = uShape.y * (0.16 + 0.34 * t * t) + bud * uShape.y * 2.0;
            vec3 k = uBody;
            // Flusslinien laufen der Kante nach und werden in den Tälern dick wie im Holzschnitt, weiter unten zerfallen sie in kurze Striche
            float q = max(0.0, floor((d / uShape.y - 0.95) / 0.62 + 0.5)), at = uShape.y * (0.95 + q * 0.62), broken = min(1.0, q * 0.34), w = uShape.y * 0.13 * mix(1.0 - t * t, 0.55 * smoothstep(0.1, 1.0, sin(x * 5.2 + q * 2.4 + 0.7 * sin(q * 5.0) + uTime * 0.8)), broken) * (1.0 - 0.5 * broken);
            k = mix(k, uMark, step(0.004, w) * (1.0 - smoothstep(w - a, w + a, abs(d - at))));
            k = mix(k, uInk, 1.0 - smoothstep(foam + line * 0.7 - a, foam + line * 0.7 + a, d)); k = mix(k, uShoal, 1.0 - smoothstep(foam - a, foam + a, d)); k = mix(k, uFoam, 1.0 - smoothstep(foam * 0.68 - a, foam * 0.68 + a, d)); k = mix(k, uInk, 1.0 - smoothstep(-a, a, d));
            gl_FragColor = vec4(keepPaint(k * grain(vP)), smoothstep(-line - a, -line + a, d)); }`,
      }))
      mesh.frustumCulled = false; mesh.renderOrder = order + i * 0.1; mesh.visible = false; this.group.add(mesh); return { mesh, u }
    })
  }
  /** Kämme einer Reihe an diesen Ort (Mitte des Bildes): so breit, so weit nach unten, Wellenlänge, Höhe, so viel höher am Rand. `lie` siehe LIE */
  put(i: number, view: View, at: THREE.Vector3, lie: THREE.Vector4, wide: number, deep: number, long: number, high: number, rise: number) {
    const { mesh, u } = this.rows[i]!, line = 0.04, top = rise + line * 2; u.uSize.value.set(wide, deep + top, top); u.uUp.value.copy(view.up); u.uOut.value.copy(view.out); u.uLie.value.copy(lie); u.uShape.value.set(long, high, rise / (wide / 2) ** 2, line)
    mesh.position.copy(at).addScaledVector(view.up, (top - deep) / 2); mesh.quaternion.copy(view.sheet); mesh.scale.set(wide, deep + top, 1); mesh.visible = true
  }
  reset() { for (const r of this.rows) r.mesh.visible = false }
}
/** Tiefes Wasser hinter den Lettern, ruhig genug zum Lesen */
const HOLLOW = new THREE.Color('#123E4C')
