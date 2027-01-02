// Requisiten der Auszählung, alle wie gemalt: Waage, Münzen, Zielband, Zackenstern, Strahlen, Lichtfleck, Staub.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { KEEP } from '../stage/salon/pictures.ts'
import type { Player } from '../game/types.ts'
import { BRASS, CREAM, INK, ink, OCHRE, paint, RED, WINE } from './paint.ts'

/** Gedrehter Körper. Auf der Achse hat three je Streifen einen eigenen Punkt: Zeigen sie nicht alle gleich, reißt die Tuschekontur dort zu Splittern auf, am Boden der Schale sah das aus wie Dreck */
const lathe = (points: [number, number][], seg = 40) => {
  const g = new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), seg), p = g.getAttribute('position'), n = g.getAttribute('normal')
  for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i), p.getZ(i)) < 1e-6 && Math.abs(n.getY(i)) > 0.9) n.setXYZ(i, 0, Math.sign(n.getY(i)), 0)
  return g
}
const rod = (a: THREE.Vector3, b: THREE.Vector3, r: number, seg = 8) => {
  const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r, r, d.length(), seg)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
  return g
}
const merge = (list: THREE.BufferGeometry[]) => { const g = mergeGeometries(list.map((x) => (x.index ? x.toNonIndexed() : x)))!; for (const x of list) x.dispose(); return g }

/** Schatten, die versetzt fallen: Was auf einer schrägen Bühne knapp über dem Tisch schwebt, wirft ihn so, als stünde es auf der Platte */
const shades = new Map<string, { material: THREE.MeshDepthMaterial; shift: THREE.Vector3 }>()
function shade(name: string) {
  const old = shades.get(name); if (old) return old
  const material = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), shift = new THREE.Vector3(), made = { material, shift }
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uShift = { value: shift }
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uShift;').replace('#include <project_vertex>', '#include <project_vertex>\nmvPosition.xyz += mat3(viewMatrix) * uShift; gl_Position = projectionMatrix * mvPosition;')
  }
  material.customProgramCacheKey = () => 'versetzter-schatten'
  shades.set(name, made); return made
}

// ---------- Waage ----------
/** Maße der Waage */
export const SCALES = { pivot: 3.05, drop: 1.72, pan: 0.84, foot: 0.91 }
/** Blech der Schale innen: Abstand von der Mitte, Höhe über ihrem tiefsten Punkt */
const BOWL: readonly (readonly [number, number])[] = [[0, 0.03], [0.34, 0.05], [0.66, 0.17], [0.83, 0.38]]
/** Höhe des Blechs in diesem Abstand von der Mitte */
export function bowlAt(r: number) {
  for (let i = 1; i < BOWL.length; i++) { const [r0, y0] = BOWL[i - 1]!, [r1, y1] = BOWL[i]!; if (r <= r1) return y0 + (y1 - y0) * (r - r0) / (r1 - r0) }
  return Infinity
}
interface Part { body: THREE.BufferGeometry; /** Tuschestriche auf Stufen und Rändern */ line: THREE.BufferGeometry }
let parts: { stand: Part; beam: Map<number, Part>; pan: Part } | null = null
const hoop = (r: number, y: number, w = 0.014) => new THREE.TorusGeometry(r, w, 6, 48).rotateX(Math.PI / 2).translate(0, y, 0)

function standGeometry() {
  const P = SCALES.pivot, line = merge([hoop(0.83, 0.15), hoop(0.62, 0.195), hoop(0.33, 0.33), hoop(0.245, 0.68), hoop(0.2, 1.9), hoop(0.2, P + 0.28)])
  return { line, body: merge([
    // Gestufter Fuß, gedrechselte Säule, Knauf
    lathe([[0, 0], [0.86, 0], [0.88, 0.08], [0.82, 0.15], [0.62, 0.19], [0.58, 0.27], [0.32, 0.33], [0.19, 0.44], [0.15, 0.56], [0.24, 0.64], [0.24, 0.72], [0.15, 0.8], [0.11, 0.95], [0.1, 1.75], [0.18, 1.83], [0.2, 1.92], [0.12, 2.02], [0.09, 2.1], [0.085, P - 0.34], [0.14, P - 0.26], [0.14, P - 0.18], [0.09, P - 0.1], [0.09, P + 0.12], [0.18, P + 0.18], [0.2, P + 0.3], [0.14, P + 0.41], [0.05, P + 0.46], [0.06, P + 0.52], [0, P + 0.62]]),
  ]) }
}
function beamGeometry(arm: number) {
  const half = (s: number) => lathe([[0, 0], [0.11, 0], [0.1, arm * 0.2], [0.075, arm * 0.45], [0.11, arm * 0.5], [0.075, arm * 0.55], [0.06, arm * 0.88], [0.11, arm * 0.95], [0.1, arm + 0.02], [0, arm + 0.08]], 16).rotateZ(-s * Math.PI / 2)
  const knot = (x: number, r: number) => new THREE.TorusGeometry(r, 0.014, 6, 24).rotateY(Math.PI / 2).translate(x, 0, 0), line = merge([1, -1].flatMap((s) => [knot(s * arm * 0.5, 0.115), knot(s * arm * 0.93, 0.115)]))
  return { line, body: merge([
    half(1), half(-1), new THREE.SphereGeometry(0.19, 20, 14),
    // Geschwungene Zierstreben unter dem Balken
    ...[1, -1].map((s) => new THREE.TorusGeometry(arm * 0.23, 0.035, 8, 22, Math.PI).rotateZ(Math.PI).translate(s * arm * 0.27, -0.05, 0)),
  ]) }
}
function panGeometry() {
  const { drop: D, pan: R } = SCALES, y = -D
  const bow = [-1, 1].map((s) => rod(new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(s * R * 0.99, y + 0.33, 0), 0.02))
  return { line: merge([hoop(R + 0.02, y + 0.39), hoop(0.42, y + 0.088, 0.01)]), body: merge([
    lathe([[0, y - 0.03], [R * 0.45, y - 0.01], [R * 0.82, y + 0.1], [R, y + 0.32], [R + 0.05, y + 0.34], [R + 0.05, y + 0.39], ...[...BOWL].reverse().map(([r, h]): [number, number] => [r, y + h])], 40),
    ...bow, rod(new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(0, y + 0.33, -R * 0.99), 0.02), new THREE.SphereGeometry(0.075, 12, 8).translate(0, -0.06, 0),
  ]) }
}

/** Balkenwaage mit schwingendem Balken. Neigung über 0 zieht nach rechts. */
export class Balance {
  readonly group = new THREE.Group()
  /** Aufhängungen der Schalen, Ursprung am Balkenende */
  readonly pans: [THREE.Group, THREE.Group]
  readonly arm: number
  /** Versatz des Schattens */
  readonly shift: THREE.Vector3
  private angle = 0
  private speed = 0
  private sway = 0
  private swaySpeed = 0
  private beam: THREE.Group
  private target = 0
  constructor(arm: number) {
    this.arm = arm
    parts ??= { stand: standGeometry(), beam: new Map(), pan: panGeometry() }
    let b = parts.beam.get(arm); if (!b) parts.beam.set(arm, (b = beamGeometry(arm)))
    const { material, shift } = shade('waage'); this.shift = shift.set(0, 0, 0)
    const drawn = (g: Part) => { const o = new THREE.Group(), m = new THREE.Mesh(g.body, paint(OCHRE, { dark: BRASS, cut: 0.3 }, 'messing')); m.castShadow = true; m.customDepthMaterial = material; o.add(m, new THREE.Mesh(g.body, ink(0.026)), new THREE.Mesh(g.line, paint(INK, {}, 'strich'))); return o }
    this.beam = drawn(b); this.beam.position.y = SCALES.pivot
    // Stelle 0 = Mensch (links), 1 = Gegner (rechts)
    this.pans = [drawn(parts.pan), drawn(parts.pan)]
    this.group.add(drawn(parts.stand), this.beam, ...this.pans)
    this.pose()
  }
  tip(angle: number) { this.target = angle }
  /** Stoß durch eine landende Karte */
  push(v: number) { this.speed += v; this.swaySpeed += v * 1.6 }
  update(dt: number) {
    let left = Math.min(dt, 0.6)
    while (left > 0) {
      const h = Math.min(left, 1 / 120); left -= h
      this.speed += (70 * (this.target - this.angle) - 5.2 * this.speed) * h; this.angle += this.speed * h
      this.swaySpeed += (-46 * this.sway - 2.6 * this.swaySpeed) * h; this.sway += this.swaySpeed * h
    }
    this.pose()
  }
  private pose() {
    const a = -this.angle
    this.beam.rotation.z = a
    // Zur Säule hin pendelt eine Schale nur so weit, wie ihr Rand Platz hat, sonst ginge er hindurch
    const w = this.sway * 0.35, free = Math.max(0.005, (Math.cos(a) * this.arm - SCALES.pan - 0.2) / 1.33)
    for (const i of [0, 1] as const) { const s = i === 0 ? -1 : 1, p = this.pans[i]; p.position.set(Math.cos(a) * this.arm * s, SCALES.pivot + Math.sin(a) * this.arm * s, 0); p.rotation.z = w * s < 0 ? -s * free * Math.tanh(Math.abs(w) / free) : w }
  }
}

// ---------- Münzen ----------
let coinGeo: THREE.BufferGeometry | null = null
/** Münze mit Radius 1 und Dicke 1, Achse y. Bildraum der Textur: links die Fläche, rechts der Rand. */
export function coinGeometry(): THREE.BufferGeometry {
  if (coinGeo) return coinGeo
  const g = coinGeo = new THREE.CylinderGeometry(1, 1, 1, 44).toNonIndexed(), uv = g.getAttribute('uv') as THREE.BufferAttribute, n = g.getAttribute('normal')
  for (let i = 0; i < uv.count; i++) { const cap = Math.abs(n.getY(i)) > 0.5; uv.setXY(i, cap ? uv.getX(i) * 0.5 : 0.52 + uv.getX(i) * 0.46, uv.getY(i)) }
  g.clearGroups()
  return g
}
/** Münzbild: die Blüte der Ori als Tuschezeichnung, daneben der geriffelte Rand */
function coinPicture(light: string, dark: string, line: string) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256
  const g = c.getContext('2d')!, disc = (r: number, f: string) => { g.fillStyle = f; g.beginPath(); g.arc(128, 128, r, 0, 7); g.fill() }
  g.fillStyle = INK; g.fillRect(0, 0, 512, 256)
  disc(118, light); disc(97, line); disc(90, light)
  g.save(); g.translate(128, 128); g.fillStyle = line
  for (let i = 0; i < 24; i++) { g.rotate(Math.PI / 12); g.beginPath(); g.arc(0, 107.5, 5, 0, 7); g.fill() }
  for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.beginPath(); g.ellipse(0, 52, 13, 30, 0, 0, 7); g.fill() }
  g.restore(); disc(22, line); disc(12, light)
  // Rand: Fläche, Riffelung, Tuschekanten
  g.fillStyle = light; g.fillRect(256, 0, 256, 256); g.fillStyle = dark
  for (let i = 0; i < 40; i++) g.fillRect(258 + i * 6.25, 0, 2.6, 256)
  g.fillStyle = INK; g.fillRect(256, 0, 256, 26); g.fillRect(256, 230, 256, 26)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  return t
}
const coinPaint = (p: Player) => paint('#ffffff', { dark: '#d9b48c', cut: -0.45, tone: 1.08, map: p === 0 ? coinTex(0) : coinTex(1) }, `muenze-${p}`)
const coinTexs: THREE.Texture[] = []
const coinTex = (p: Player) => (coinTexs[p] ??= p === 0 ? coinPicture(OCHRE, BRASS, INK) : coinPicture(RED, WINE, CREAM))
/** Viele Münzen auf einmal, mit Tuschekontur */
export class Coins {
  readonly group = new THREE.Group()
  /** Versatz des Schattens */
  readonly shift: THREE.Vector3
  private mesh: THREE.InstancedMesh
  private line: THREE.InstancedMesh
  constructor(p: Player, n: number, hull: number) {
    this.mesh = new THREE.InstancedMesh(coinGeometry(), coinPaint(p), n); this.line = new THREE.InstancedMesh(coinGeometry(), ink(hull), n)
    this.line.instanceMatrix = this.mesh.instanceMatrix; this.mesh.castShadow = true
    const { material, shift } = shade(`muenze-${p}-${hull}`); this.mesh.customDepthMaterial = material; this.shift = shift.set(0, 0, 0)
    for (const m of [this.mesh, this.line]) { m.frustumCulled = false; m.count = 0 }
    this.group.add(this.mesh, this.line)
  }
  get room() { return this.mesh.instanceMatrix.count }
  set(i: number, m: THREE.Matrix4) { if (i < this.room) this.mesh.setMatrixAt(i, m) }
  show(n: number) { this.mesh.count = this.line.count = Math.min(n, this.room); this.mesh.instanceMatrix.needsUpdate = true }
  dispose() { this.group.removeFromParent(); this.mesh.dispose(); this.line.dispose() }
}

// ---------- gezeichnete Zeichen ----------
const shaders = new Map<string, THREE.ShaderMaterial>()
/** Eigene Programme bleiben übersetzt, damit die nächste Auszählung nicht ruckelt */
const shared = (name: string, make: () => THREE.ShaderMaterialParameters) => { let m = shaders.get(name); if (!m) shaders.set(name, (m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, ...make() }))); return m }
const lin = (c: THREE.ColorRepresentation) => { const v = new THREE.Color(c); return `vec3(${v.r.toFixed(4)}, ${v.g.toFixed(4)}, ${v.b.toFixed(4)})` }
const PLAIN = 'varying vec2 vP; void main(){ vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'

/** Zielband quer über beide Seiten: rot-creme gestreift. Reißt an einer Stelle, beide Hälften fallen herab. */
export class Ribbon {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  /** Abgeräumt. Alle Bänder teilen sich ein Material, ein altes darf dem nächsten nicht mehr dazwischenreden */
  private gone = false
  constructor(width: number, height = 0.17) {
    const m = shared('band', () => ({
      side: THREE.DoubleSide, uniforms: { uOpen: { value: 0 }, uX: { value: 0 }, uT: { value: 0 }, uShow: { value: 0 }, uShake: { value: 0 }, uW: { value: 1 } },
      vertexShader: `uniform float uOpen, uX, uT, uShow, uShake, uW; varying vec2 vP; void main(){
        vP = vec2(position.x, uv.y * 2.0 - 1.0); vec3 p = position; p.y += uShake * 0.09 * sin(p.x * 5.0 + uT * 46.0) + 0.012 * sin(p.x * 2.2 + uT * 3.0);
        if (uOpen > 0.0) { float s = p.x < uX ? -1.0 : 1.0, end = s * uW * 0.5, d = abs(end - p.x), a = -1.45 * min(1.0, uOpen * uOpen * 1.5) ;
          vec2 dir = vec2(-s * cos(a), sin(a)), nor = vec2(s * sin(a), cos(a)); float wave = 0.16 * sin(d * 5.0 - uOpen * 13.0) * uOpen * smoothstep(0.0, 1.0, d);
          p.xy = vec2(end, 0.0) + dir * d + nor * (p.y + wave); }
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform float uOpen, uX, uShow, uW; varying vec2 vP; ${KEEP} void main(){
        if (abs(vP.x) > uShow * uW * 0.5) discard; if (uOpen > 0.0 && abs(vP.x - uX) < 0.05 + 0.05 * abs(fract(vP.y * 1.5) - 0.5)) discard;
        float s = fract((vP.x + vP.y * 0.07) * 2.6), w = fwidth(vP.x) * 2.6; vec3 c = mix(${lin(RED)}, ${lin(CREAM)}, smoothstep(0.5 - w, 0.5 + w, s) * smoothstep(1.0, 1.0 - 2.0 * w, s));
        c = mix(c, ${lin(INK)}, smoothstep(0.66, 0.74, abs(vP.y))); gl_FragColor = vec4(keepPaint(c), 1.0 - smoothstep(0.75, 1.0, uOpen)); }`,
    }))
    for (const k of ['uOpen', 'uX', 'uShow', 'uShake']) m.uniforms[k]!.value = 0
    m.uniforms.uW!.value = width
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height, 90, 1), m); this.mesh.frustumCulled = false; this.mesh.visible = false
  }
  u(name: 'uOpen' | 'uX' | 'uT' | 'uShow' | 'uShake', v: number) { if (this.gone) return; this.mesh.material.uniforms[name]!.value = v; if (name === 'uShow') this.mesh.visible = v > 0.002 }
  dispose() { this.gone = true; this.mesh.removeFromParent(); this.mesh.geometry.dispose() }
}

/** Zackenstern aus dem Comic: Tusche, Rot, Creme. Radius 1. */
export function star(front = false, colors: readonly [string, string, string] = [INK, RED, CREAM]): THREE.Group {
  const g = new THREE.Group()
  starGeo ??= [1, 0.88, 0.6].map((k, j) => {
    const s = new THREE.Shape(), n = 13
    for (let i = 0; i < n * 2; i++) { const a = (i / n) * Math.PI, r = k * (i & 1 ? 0.56 - 0.05 * j : 0.8 + 0.2 * Math.abs(Math.sin(i * 2.7))); s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r) }
    return new THREE.ShapeGeometry(s)
  })
  for (const [i, c] of colors.entries()) { const m = new THREE.Mesh(starGeo[i]!, front ? paint(c, {}, `flach-${c}`) : paint(c, { flat: true }, `strahl-${c}`)); m.position.z = i * 0.02; if (!front) m.renderOrder = -690 + i; g.add(m) }
  return g
}
let starGeo: THREE.BufferGeometry[] | null = null

/** Plakatstrahlen hinter einem Auftritt, Radius 1. Gemalt über Tisch und Gegner, aber hinter Karten, Tasse und Schild. */
export class Rays {
  readonly group = new THREE.Group()
  constructor(beam: THREE.ColorRepresentation, disc: THREE.ColorRepresentation) {
    const N = 16, wedge = (r0: number, r1: number, grow: number) => {
      const s: THREE.Shape[] = []
      for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, h = Math.PI / N / 2, at = (r: number, side: number) => { const q = a + side * (h + grow / r); return new THREE.Vector2(Math.cos(q) * r, Math.sin(q) * r) }; s.push(new THREE.Shape([at(r0, -1), at(r1 * (i & 1 ? 0.93 : 1), -1), at(r1 * (i & 1 ? 0.93 : 1), 1), at(r0, 1)])) }
      return new THREE.ShapeGeometry(s)
    }
    rayGeo ??= [wedge(0.1, 1, 0.012), new THREE.CircleGeometry(0.812, 64), new THREE.CircleGeometry(0.8, 64), wedge(0.1, 0.988, 0.004), wedge(0.1, 0.988, 0)]
    for (const [i, c] of [INK, INK, disc, INK, beam].entries()) {
      const m = new THREE.Mesh(rayGeo[i]!, paint(c, { flat: true }, `strahl-${c}`)); m.renderOrder = -700 + i; m.frustumCulled = false; this.group.add(m)
    }
    this.group.scale.setScalar(0.001)
  }
}
let rayGeo: THREE.BufferGeometry[] | null = null

/** Harter Lichtfleck eines Verfolgers auf dem Tisch */
export class Spot {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  constructor() {
    const m = shared('fleck', () => ({
      blending: THREE.AdditiveBlending, uniforms: { uK: { value: 0 } }, vertexShader: PLAIN,
      fragmentShader: `uniform float uK; varying vec2 vP; void main(){ float r = length(vP), e = fwidth(r); float a = smoothstep(1.0, 1.0 - e * 1.5, r) * 0.55 + smoothstep(0.8, 0.8 - e * 1.5, r) * 0.45; gl_FragColor = vec4(vec3(0.62, 0.36, 0.16), a * uK); }`,
    }))
    m.uniforms.uK!.value = 0
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), m); this.mesh.renderOrder = 2; this.mesh.position.y = 0.006
  }
  set k(v: number) { this.mesh.material.uniforms.uK!.value = v }
  get k() { return this.mesh.material.uniforms.uK!.value as number }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose() }
}

/** Gezeichnete Staubwolken: Kreise mit Tuscherand, die auseinanderfahren und zusammenschrumpfen */
export class Puffs {
  readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  constructor(n: number) {
    const m = shared('staub', () => ({
      uniforms: {}, vertexShader: 'varying vec2 vP; void main(){ vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vP; ${KEEP} float cloud(vec2 p){ return min(min(length(p - vec2(-0.46, -0.24)) - 0.5, length(p - vec2(0.5, -0.3)) - 0.44), length(p - vec2(0.04, 0.18)) - 0.62); }
        void main(){ float e = fwidth(vP.x), d = cloud(vP); if (d > 0.0) discard; vec3 c = mix(${lin('#E9CFA0')}, ${lin('#B98F5E')}, smoothstep(-e, e, cloud(vP + vec2(-0.1, 0.16)) + 0.12)); c = mix(c, ${lin(INK)}, smoothstep(-0.1 - e, -0.1 + e, d)); gl_FragColor = vec4(keepPaint(c), smoothstep(0.0, -e, d)); }`,
    }))
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), m, n); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.dispose() }
}

/** Speicher freigeben, die Formen bleiben für die nächste Runde erhalten */
export function releaseProps() {
  for (const p of parts ? [parts.stand, parts.pan, ...parts.beam.values()] : []) { p.body.dispose(); p.line.dispose() }
  coinGeo?.dispose(); for (const g of [...(starGeo ?? []), ...(rayGeo ?? [])]) g.dispose(); for (const t of coinTexs) t.dispose()
}
