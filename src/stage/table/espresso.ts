import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Layout } from '../../cards/layout.ts'
import { clamp, damp, lerp, makeRandom, reducedMotion, rnd } from '../../core/util.ts'
import type { Stage } from '../stage.ts'
import { MIRROR_LAYER } from './mirror.ts'
import { capSheen } from './sheen.ts'
import { Hop, Spring } from './spring.ts'

const V2 = (x: number, y: number) => new THREE.Vector2(x, y)
/** Drehkörper aus weichem Profil, uv.y = Weg entlang des Profils 0..1 */
function lathe(points: THREE.Vector2[], steps: number, around: number) {
  const curve = new THREE.SplineCurve(points), g = new THREE.LatheGeometry(curve.getPoints(steps), around)
  return g
}
const COFFEE_Y = 0.79, CUP_Y = 0.052

function cupGeometry() {
  const body = lathe([V2(0.001, 0.02), V2(0.27, 0.022), V2(0.3, 0), V2(0.335, 0.004), V2(0.335, 0.05), V2(0.36, 0.09), V2(0.44, 0.19), V2(0.505, 0.36), V2(0.54, 0.58), V2(0.562, 0.8), V2(0.578, 0.95), V2(0.574, 0.985), V2(0.553, 1), V2(0.53, 0.985), V2(0.517, 0.94), V2(0.5, 0.78), V2(0.47, 0.55), V2(0.4, 0.33), V2(0.25, 0.2), V2(0.001, 0.17)], 72, 56)
  // Henkel: Ohr aus einem flachen Band
  const ear = new THREE.CatmullRomCurve3([[0.5, 0.79], [0.66, 0.85], [0.82, 0.79], [0.865, 0.62], [0.79, 0.42], [0.64, 0.29], [0.46, 0.24]].map(([x, y]) => new THREE.Vector3(x!, y!, 0)))
  const handle = new THREE.TubeGeometry(ear, 28, 0.047, 10); handle.scale(1, 1, 1.55); handle.computeVertexNormals()
  const uv = handle.getAttribute('uv') as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5, 0.3)
  const out = mergeGeometries([body, handle])!
  body.dispose(); handle.dispose()
  return out
}
function saucerGeometry() {
  const g = lathe([V2(0.001, 0.045), V2(0.3, 0.045), V2(0.36, 0.05), V2(0.385, 0.068), V2(0.42, 0.066), V2(0.5, 0.06), V2(0.66, 0.075), V2(0.82, 0.108), V2(0.98, 0.156), V2(1.06, 0.185), V2(1.085, 0.186), V2(1.092, 0.172), V2(1.06, 0.15), V2(0.9, 0.1), V2(0.7, 0.05), V2(0.56, 0.028), V2(0.54, 0), V2(0.5, 0), V2(0.48, 0.02), V2(0.001, 0.02)].reverse(), 84, 72)
  // Muster nach dem Halbmesser auflegen, die Unterseite bleibt einfarbig
  const p = g.getAttribute('position'), uv = g.getAttribute('uv') as THREE.BufferAttribute, rows = 85
  for (let i = 0; i < p.count; i++) uv.setY(i, i % rows < 40 ? 0.02 : clamp(Math.hypot(p.getX(i), p.getZ(i)) / 1.092))
  return g
}
/** Löffel: Laffe, Hals und Stiel als ein Netz. Liegt entlang x, Laffe bei -x */
function spoonGeometry() {
  const rows = 54, cols = 10, L = 1.92, pos: number[] = [], idx: number[] = []
  const wide = (s: number) => {
    const bowl = s < 0.31 ? 0.19 * Math.sqrt(Math.max(0, 1 - ((s - 0.155) / 0.155) ** 2)) * (1.06 - s * 0.7) : 0
    const stem = s > 0.26 ? lerp(0.03, 0.074, THREE.MathUtils.smoothstep(s, 0.45, 0.93)) * Math.sqrt(clamp((1.0004 - s) / 0.035)) : 0
    return Math.max(bowl, stem, 0.0015)
  }
  const lift = (s: number) => 0.13 * THREE.MathUtils.smoothstep(s, 0.18, 0.5) + 0.05 * Math.sin(Math.PI * clamp((s - 0.4) / 0.6)) + 0.05 * (1 - THREE.MathUtils.smoothstep(s, 0, 0.13))
  for (const side of [1, -1]) for (let i = 0; i <= rows; i++) {
    const s = i / rows, w = wide(s), cup = 0.085 * Math.max(0, 1 - ((s - 0.155) / 0.17) ** 2)
    for (let k = 0; k <= cols; k++) {
      const q = (k / cols) * 2 - 1, crown = s > 0.33 ? 0.016 * (1 - q * q) : 0
      pos.push((s - 0.5) * L, lift(s) + cup * (q * q) * 0.9 + (side > 0 ? 0.013 * (1 - q * q) + crown : -0.013 * (1 - q * q)), q * w)
    }
  }
  const row = cols + 1, half = (rows + 1) * row
  for (let i = 0; i < rows; i++) for (let k = 0; k < cols; k++) {
    const a = i * row + k, b = a + 1, c = a + row, d = c + 1
    idx.push(a, b, c, b, d, c, half + a, half + c, half + b, half + b, half + c, half + d)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals()
  return g
}
function sugarGeometry() {
  const g = new THREE.BoxGeometry(0.27, 0.27, 0.27, 6, 6, 6), p = g.getAttribute('position') as THREE.BufferAttribute, v = new THREE.Vector3(), r = makeRandom(5)
  for (let i = 0; i < p.count; i++) { // Ecken runden und körnig anrauen
    v.fromBufferAttribute(p, i); const c = v.clone().clampScalar(-0.115, 0.115), d = v.sub(c); if (d.lengthSq() > 1e-9) d.setLength(0.02)
    const k = Math.sin(c.x * 91 + c.y * 57 + c.z * 73) * 0.004 + r() * 0.0008; p.setXYZ(i, c.x + d.x + k, c.y + d.y + k, c.z + d.z - k)
  }
  g.computeVertexNormals(); return g
}
const PAINT = { cream: '#e9dcc0', red: '#a32d1f', yellow: '#c98f34', blue: '#264679', green: '#2f5f40', ink: '#33231a' }
/** Zierband des bemalten Karrens: Rauten zwischen Dreiecken, von Hand gemalt, deshalb leicht unregelmäßig */
function saucerTexture() {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('2d', { willReadFrequently: true })!, r = makeRandom(9), j = (k = 2.2) => (r() - 0.5) * k, Y = (v: number) => H * (1 - v)
  g.fillStyle = PAINT.cream; g.fillRect(0, 0, W, H)
  const poly = (color: string, pts: [number, number][]) => { g.fillStyle = color; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x + j(), y + j()) : g.moveTo(x + j(), y + j()))); g.closePath(); g.fill() }
  const band = (v0: number, v1: number, color: string) => { g.fillStyle = color; g.fillRect(0, Y(v1), W, Y(v0) - Y(v1)) }
  const lo = 0.8, hi = 0.94, n = 9, step = W / n, top = Y(hi), bot = Y(lo), mid = (top + bot) / 2, a = [PAINT.red, PAINT.blue, PAINT.red, PAINT.green]
  for (let i = -1; i <= n; i++) {
    const x = (i + 0.5) * step, k = ((i % 4) + 4) % 4, half = step * 0.5
    poly(PAINT.yellow, [[x - half, top], [x, top], [x - half, mid - 5]]); poly(PAINT.yellow, [[x, top], [x + half, top], [x + half, mid - 5]])
    poly(k % 2 ? PAINT.red : PAINT.green, [[x - half, bot], [x, bot], [x - half, mid + 5]]); poly(k % 2 ? PAINT.green : PAINT.red, [[x, bot], [x + half, bot], [x + half, mid + 5]])
    poly(PAINT.cream, [[x - half * 0.98, mid], [x, top - 1], [x + half * 0.98, mid], [x, bot + 1]])
    poly(a[k]!, [[x - half * 0.76, mid], [x, top + 11], [x + half * 0.76, mid], [x, bot - 11]])
    poly(PAINT.cream, [[x - half * 0.38, mid], [x, mid - 21], [x + half * 0.38, mid], [x, mid + 21]])
    poly(k % 2 ? PAINT.yellow : PAINT.blue, [[x - half * 0.2, mid], [x, mid - 11], [x + half * 0.2, mid], [x, mid + 11]])
  }
  band(0.953, 0.967, PAINT.red); band(0.774, 0.783, PAINT.blue); band(0.978, 1, '#c79a4a')
  g.globalAlpha = 0.06 // feine Pinselspuren
  for (let i = 0; i < 240; i++) { g.fillStyle = r() < 0.5 ? '#fff' : PAINT.ink; g.fillRect(r() * W, top + r() * (bot - top), 20 + r() * 90, 1) }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(2, 1); t.anisotropy = 8
  return t
}
function cupTexture() {
  const c = document.createElement('canvas'); c.width = 8; c.height = 512
  const g = c.getContext('2d', { willReadFrequently: true })!; g.fillStyle = PAINT.cream; g.fillRect(0, 0, 8, 512)
  const line = (v: number, w: number, color: string) => { g.fillStyle = color; g.fillRect(0, 512 * (1 - v) - w / 2, 8, w) }
  line(0.645, 13, '#b98a3e'); line(0.485, 5, PAINT.red); line(0.462, 5, PAINT.green)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
  return t
}
/** Schattenwerfer und Spiegelbild einschalten */
const solid = (m: THREE.Mesh, mirror = true) => { m.castShadow = m.receiveShadow = true; if (mirror) m.layers.enable(MIRROR_LAYER); return m }
const DROPS = 72
interface Drop { p: THREE.Vector3; v: THREE.Vector3; size: number; state: 0 | 1 | 2; left: number }

/** Der Espresso am Rand des Spielfelds. Reagiert auf jeden Schlag auf den Tisch. */
export class Espresso {
  readonly group = new THREE.Group()
  private stage: Stage
  private layout = new Layout()
  private home = new THREE.Vector3()
  private aside = 0
  private cup = new THREE.Group()
  private saucer: THREE.Mesh
  private spoon: THREE.Mesh
  private sugar: THREE.Mesh
  private coffee: THREE.Mesh
  private steam: THREE.Mesh
  private drops: THREE.InstancedMesh
  private jet: THREE.Mesh
  /** Zeit seit dem Hochspritzen, unter 0 = ruht */
  private jetAt = -1
  private jetTall = 1
  private pool: Drop[]
  private wet = false
  /** In den ersten Bildern unsichtbar klein mitzeichnen, damit beim ersten Spritzer nichts übersetzt werden muss */
  private warm = 3
  private spoonRest = { p: new THREE.Vector3(0.78, 0.128, -0.07), yaw: -0.985, roll: 0.02 }
  private sugarRest = { p: new THREE.Vector3(-0.34, 0.225, 0.72), yaw: 0.5 }
  // Federn: Tasse kippelt, Untertasse klirrt schneller, Kaffee schwappt langsam
  private cupHop = new Hop(34, 0.42); private cupX = new Spring(27, 4.2); private cupZ = new Spring(24, 3.8); private cupYaw = new Spring(16, 5)
  private plateHop = new Hop(44, 0.38); private plateX = new Spring(41, 6); private plateZ = new Spring(37, 6)
  private spoonHop = new Hop(30, 0.46); private spoonX = new Spring(33, 4.4); private spoonZ = new Spring(21, 3.4); private spoonYaw = new Spring(9, 3.4)
  private cubeHop = new Hop(30, 0.4); private cubeSpin = new Spring(8, 4)
  private sloshX = new Spring(13, 1.5); private sloshZ = new Spring(12.2, 1.5)
  private uCoffee = { uRipple: { value: 0 }, uTime: { value: 0 }, uNoise: { value: null as THREE.Texture | null } }
  private uSteam: Record<string, THREE.IUniform>
  private glaze: THREE.MeshStandardMaterial

  constructor(stage: Stage, noise: THREE.Texture) {
    this.stage = stage
    const china = { roughness: 0.16, metalness: 0, envMapIntensity: 2.2 }
    this.saucer = solid(new THREE.Mesh(saucerGeometry(), capSheen(new THREE.MeshStandardMaterial({ ...china, map: saucerTexture() }), 1.05)), false)
    const skin = cupTexture()
    // Porzellan lässt etwas Licht durch, sonst wäre die Schattenseite schwarz
    this.glaze = capSheen(new THREE.MeshStandardMaterial({ ...china, map: skin, emissive: 0xffe6c4, emissiveMap: skin, emissiveIntensity: 0.1 }), 1.1)
    const cup = solid(new THREE.Mesh(cupGeometry(), this.glaze))
    this.cup.position.y = CUP_Y; this.cup.add(cup)
    this.spoon = solid(new THREE.Mesh(spoonGeometry(), capSheen(new THREE.MeshStandardMaterial({ color: 0xa9a49b, metalness: 1, roughness: 0.33, envMapIntensity: 2.8, side: THREE.DoubleSide }), 1.25)), false)
    this.sugar = solid(new THREE.Mesh(sugarGeometry(), new THREE.MeshStandardMaterial({ color: 0xf4ece0, roughness: 0.85 })), false)
    this.uCoffee.uNoise.value = noise
    this.coffee = new THREE.Mesh(new THREE.CircleGeometry(0.506, 40).rotateX(-Math.PI / 2), this.crema())
    this.coffee.position.y = COFFEE_Y; this.coffee.receiveShadow = true; this.cup.add(this.coffee)
    this.drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshStandardMaterial({ color: 0x4a1f0a, roughness: 0.14, envMapIntensity: 1.6 }), DROPS)
    this.drops.frustumCulled = false; this.drops.castShadow = true
    for (let i = 0; i < DROPS; i++) this.drops.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0))
    this.pool = Array.from({ length: DROPS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), size: 0, state: 0, left: 0 }))
    this.jet = this.fountain(); this.cup.add(this.jet)
    this.uSteam = { uNoise: { value: noise }, uTime: { value: 0 }, uLight: { value: 1 }, uGust: { value: 0 } }
    this.steam = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.9, 1, 1).translate(0, 0.95, 0), this.vapour())
    this.steam.renderOrder = 6; this.steam.position.y = COFFEE_Y + CUP_Y
    this.group.add(this.saucer, this.cup, this.spoon, this.sugar, this.steam)
    this.group.rotation.y = 0
    this.cup.children[0]!.rotation.y = -1.0 // Henkel nach vorn rechts
    this.pose()
  }
  private fountain() {
    const g = lathe([V2(0.001, 1), V2(0.05, 0.985), V2(0.075, 0.93), V2(0.062, 0.86), V2(0.036, 0.78), V2(0.04, 0.6), V2(0.06, 0.38), V2(0.1, 0.17), V2(0.18, 0.05), V2(0.3, 0)].reverse(), 40, 20)
    const m = new THREE.Mesh(g, this.drops.material as THREE.Material); m.position.y = COFFEE_Y; m.scale.setScalar(1e-4); m.castShadow = true
    return m
  }
  /** Tropfen leben in Weltkoordinaten, deshalb getrennt */
  get loose() { return this.drops }

  private crema() {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.42, envMapIntensity: 0.15 })
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.uCoffee)
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vC;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvC = position.xz / 0.506;')
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vC; uniform float uRipple, uTime; uniform sampler2D uNoise;')
        .replace('#include <map_fragment>', `
          float cr = length(vC); vec2 cq = vC * 0.16 + 0.5;
          vec2 cw = texture2D(uNoise, cq + vec2(uTime * 0.0016, 0.0)).ra - 0.5; float a0 = atan(vC.y, vC.x);
          float swirl = texture2D(uNoise, cq * 2.1 + cw * 0.42 + 0.05 * vec2(cos(a0 + cr * 3.0), sin(a0 + cr * 3.0))).a;
          float foam = texture2D(uNoise, vC * 0.9 + cw * 0.3).b;
          vec3 cc = mix(vec3(0.105, 0.034, 0.006), vec3(0.285, 0.118, 0.026), smoothstep(0.3, 0.75, swirl));
          cc = mix(cc, vec3(0.028, 0.008, 0.003), smoothstep(0.62, 0.9, texture2D(uNoise, cq * 2.6 + cw * 0.7 + 0.3).r) * 0.6); // dunkle Tigerstreifen
          cc *= 0.82 + 0.36 * foam; cc = mix(cc, vec3(0.36, 0.17, 0.045), smoothstep(0.86, 0.95, cr) * (0.4 + 0.6 * foam)); cc *= 1.0 - 0.6 * smoothstep(0.95, 1.0, cr);
          diffuseColor.rgb = cc;`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { float k = cos(cr * 17.0 - uTime * 21.0) * (1.0 - 0.5 * cr) * uRipple; vec2 g = (cr > 0.01 ? vC / cr : vec2(0.0)) * k + (texture2D(uNoise, vC * 0.35).rg - 0.5) * 0.05 + vC * pow(cr, 9.0) * -0.5;
            normal = normalize(normal + (viewMatrix * vec4(g.x, 0.0, g.y, 0.0)).xyz); }`)
    }
    m.customProgramCacheKey = () => 'crema'
    return m
  }
  private vapour() {
    return new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.uSteam,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D uNoise; uniform float uTime, uLight, uGust; varying vec2 vUv;
        void main(){
          float h = vUv.y; vec2 p = vec2(vUv.x - 0.5, h);
          float sway = (texture2D(uNoise, vec2(h * 0.16 - uTime * 0.045, 0.37)).r - 0.5) * 0.75 * h; p.x += sway;
          vec2 q = vec2(p.x * 0.42, h * 0.2 - uTime * 0.075); vec2 w = texture2D(uNoise, q).rg - 0.5;
          float a = texture2D(uNoise, q * vec2(1.7, 0.9) + w * 0.4 + 0.4).r, b = texture2D(uNoise, q * 0.6 + w * 0.2 + vec2(0.7, uTime * -0.02)).r;
          float strand = smoothstep(0.42, 0.85, a) * smoothstep(0.3, 0.65, b);
          float width = 0.17 + 0.2 * h, body = exp(-p.x * p.x / (width * width) * 1.6);
          float fade = smoothstep(0.03, 0.3, h) * pow(max(0.0, 1.0 - h), 1.5);
          float al = strand * body * fade * (0.34 + 0.3 * uGust); if (al < 0.003) discard;
          gl_FragColor = vec4(vec3(0.95, 0.9, 0.83) * uLight * 0.8, al);
        }`,
    })
  }

  place(aspect: number) { this.layout.aspect = aspect; this.home.copy(this.layout.espresso); const tall = 1 - this.layout.wide; this.home.x -= 0.06 * tall; this.home.z += 0.09 * tall; this.aside = 0; this.group.position.copy(this.home) }
  /** Alles in Ruhelage */
  private pose() {
    const s = this.spoonRest, z = this.sugarRest
    this.spoon.position.copy(s.p); this.spoon.rotation.set(0, s.yaw, s.roll, 'YXZ')
    this.sugar.position.copy(z.p); this.sugar.rotation.set(0.05, z.yaw, 0.12, 'YXZ')
  }
  get center() { return this.group.position }

  jolt(at: THREE.Vector3, power: number) {
    if (reducedMotion()) return
    const c = this.group.position, d = Math.hypot(at.x - c.x, at.z - c.z), near = 1 / (1 + (d / 3.2) ** 2), s = clamp(power, 0, 1.2) * (0.62 + 0.55 * near)
    if (s < 0.04) return
    // Kippt vom Schlag weg
    const dx = d > 0.01 ? (c.x - at.x) / d : 0, dz = d > 0.01 ? (c.z - at.z) / d : 1, k = s * s * 0.55 + s * 0.45
    this.plateHop.kick(2.6 * k); this.plateX.v += dz * 2.6 * k + rnd(-1, 1) * k; this.plateZ.v -= dx * 2.6 * k + rnd(-1, 1) * k
    this.cupHop.kick(4.7 * k); this.cupX.v += dz * 5.2 * k + rnd(-1.4, 1.4) * k; this.cupZ.v -= dx * 5.2 * k + rnd(-1.4, 1.4) * k; this.cupYaw.v += rnd(2, 4) * k * (rnd() < 0.5 ? -1 : 1)
    this.spoonHop.kick(rnd(7.2, 8.4) * k); this.spoonX.v += rnd(7, 13) * k * (rnd() < 0.5 ? -1 : 1); this.spoonZ.v += rnd(5, 8) * k; this.spoonYaw.v += rnd(1.6, 3.4) * k * (rnd() < 0.5 ? -1 : 1)
    this.cubeHop.kick(rnd(5.4, 6.6) * k); this.cubeSpin.v += rnd(4, 8) * k * (rnd() < 0.5 ? -1 : 1)
    this.sloshX.v += dz * 3.1 * k; this.sloshZ.v -= dx * 3.1 * k
    this.uCoffee.uRipple.value = Math.min(0.34, this.uCoffee.uRipple.value + 0.3 * k)
    this.uSteam.uGust!.value = Math.min(1, this.uSteam.uGust!.value + s)
    if (power > 0.85) this.splash(clamp(power, 0.85, 1.2), dx, dz)
  }
  private splash(power: number, dx: number, dz: number) {
    const n = Math.max(16, Math.round(DROPS * this.stage.q.particles)), c = this.group.position
    for (let i = 0; i < n; i++) {
      const o = this.pool[i]!, a = rnd(0, Math.PI * 2), core = i < n * 0.3, r = core ? rnd(0, 0.07) : rnd(0.3, 0.45), out = core ? rnd(0.05, 0.5) : rnd(0.55, 1.3)
      o.p.set(c.x + Math.cos(a) * r, COFFEE_Y + 0.08 + (core ? rnd(0, 0.5) : 0), c.z + Math.sin(a) * r)
      o.v.set(Math.cos(a) * out + dx * 0.3, (core ? rnd(6.4, 9.6) : rnd(3.4, 6.8)) * (0.55 + 0.45 * power), Math.sin(a) * out + dz * 0.3)
      o.size = rnd() ** 2 * (core ? 0.034 : 0.026) + 0.013; o.state = 1; o.left = rnd(0.8, 1.7)
    }
    this.jetAt = 0; this.jetTall = 1.05 + 0.75 * power; this.jet.visible = true
    this.wet = true; this.drops.visible = true
  }
  private dropsStep(dt: number) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(), c = this.group.position
    let on = false
    this.pool.forEach((o, i) => {
      if (o.state === 1) {
        o.v.y -= 19 * dt; o.p.addScaledVector(o.v, dt); on = true
        const r = Math.hypot(o.p.x - c.x, o.p.z - c.z), floor = r < 1.05 ? 0.06 + 0.12 * r * r : 0.004
        if (o.v.y < 0 && r < 0.5 && o.p.y < COFFEE_Y + 0.05) { o.state = 0; this.uCoffee.uRipple.value = Math.min(0.34, this.uCoffee.uRipple.value + 0.015) }
        else if (o.p.y < floor) { o.p.y = floor; o.state = 2 }
        const l = o.v.length(); q.setFromUnitVectors(up, d.copy(o.v).divideScalar(Math.max(l, 1e-3))); const k = 1 + Math.min(2.2, l * 0.24)
        s.set(o.size / Math.sqrt(k), o.size * k, o.size / Math.sqrt(k))
      } else if (o.state === 2) { // Spritzer trocknet weg
        o.left -= dt; on = true; const k = clamp(o.left / 0.8), w = o.size * (1.75 - 0.35 * k) * Math.sqrt(k); q.identity(); s.set(w, 0.008, w); if (o.left <= 0) o.state = 0
      }
      if (o.state === 0) s.set(0, 0, 0)
      this.drops.setMatrixAt(i, m.compose(o.p, q, s))
    })
    this.drops.instanceMatrix.needsUpdate = true
    if (!on) { this.wet = false; this.drops.visible = false }
  }
  /** Liegt eine Tischkarte zu nah (sehr voller Tisch im Hochformat), rückt die Tasse zur Seite */
  private crowded() {
    if (this.layout.wide > 0.5) return 0
    let need = 0
    for (const root of this.stage.scene.children) {
      if (!root.children[0]?.userData.card || root.position.y > 0.12 || root.position.y < 0 || root.scale.x < 0.75) continue
      const p = root.position, h = root.scale.x
      if (p.z + 0.81 * h < this.home.z - 1.02 || p.z > this.home.z + 1) continue
      const over = this.home.x + 0.95 - (p.x - 0.5 * h); if (over > 0 && p.x < 0) need = Math.max(need, over)
    }
    return Math.min(1.15, need)
  }
  update(dt: number, time: number, light: number) {
    const n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n
    for (let i = 0; i < n; i++) {
      this.plateHop.step(h); this.cupHop.step(h); this.spoonHop.step(h); this.cubeHop.step(h)
      // Jeder Aufprall gibt einen kleinen Stoß weiter: Das Klirren
      if (this.cupHop.hit > 0.6) { this.cupX.v += this.cupHop.hit * 0.14 * (i % 2 ? 1 : -1); this.plateZ.v += this.cupHop.hit * 0.2 }
      if (this.spoonHop.hit > 0.6) { this.spoonZ.v -= this.spoonHop.hit * 0.45; this.spoonX.v *= -0.7 }
    }
    for (const s of [this.cupX, this.cupZ, this.cupYaw, this.plateX, this.plateZ, this.spoonX, this.spoonZ, this.spoonYaw, this.cubeSpin, this.sloshX, this.sloshZ]) s.step(dt)
    this.aside = damp(this.aside, this.crowded(), 5, dt); if (this.aside < 1e-3) this.aside = 0
    this.group.position.set(this.home.x - this.aside, 0, this.home.z + this.aside * 0.15)
    // Kippen hebt die Mitte, sonst taucht der Rand in den Tisch
    const tilt = (a: number, b: number, r: number) => (Math.abs(Math.sin(a)) + Math.abs(Math.sin(b))) * r
    const py = this.plateHop.y + tilt(this.plateX.x, this.plateZ.x, 0.5)
    this.saucer.position.y = py; this.saucer.rotation.set(this.plateX.x, 0, this.plateZ.x)
    this.cup.position.y = CUP_Y + py + this.cupHop.y + tilt(this.cupX.x, this.cupZ.x, 0.32); this.cup.rotation.set(this.cupX.x, this.cupYaw.x, this.cupZ.x)
    const s = this.spoonRest, z = this.sugarRest
    this.spoon.position.set(s.p.x, s.p.y + py + this.spoonHop.y + Math.abs(this.spoonZ.x) * 0.5, s.p.z); this.spoon.rotation.set(this.spoonX.x, s.yaw + this.spoonYaw.x, s.roll + this.spoonZ.x, 'YXZ')
    this.sugar.position.set(z.p.x, z.p.y + py + this.cubeHop.y, z.p.z); this.sugar.rotation.set(0.05 + this.cubeHop.y * 1.6, z.yaw + this.cubeSpin.x, 0.12, 'YXZ')
    this.coffee.rotation.set(clamp(this.sloshX.x, -0.24, 0.24) - this.cupX.x, 0, clamp(this.sloshZ.x, -0.24, 0.24) - this.cupZ.x)
    const u = this.uCoffee; u.uTime.value = time % 600; u.uRipple.value = u.uRipple.value < 1e-3 ? 0 : damp(u.uRipple.value, 0, 1.9, dt)
    this.glaze.emissiveIntensity = 0.1 * light
    const v = this.uSteam; v.uTime!.value = time % 600; v.uLight!.value = light; v.uGust!.value = damp(v.uGust!.value as number, 0, 1.2, dt)
    if (this.warm > 0 && --this.warm === 0 && !this.wet) this.drops.visible = this.jet.visible = false
    if (this.wet) this.dropsStep(dt)
    if (this.jetAt >= 0) { // Säule schießt hoch, schnürt sich ein und fällt zurück
      this.jetAt += dt; const t = this.jetAt / 0.52, up = Math.sin(Math.PI * Math.min(1, t) ** 0.72), thin = 1.25 - 0.55 * Math.min(1, t)
      this.jet.scale.set(thin, Math.max(0.01, up * this.jetTall), thin)
      if (t >= 1) { this.jetAt = -1; this.jet.visible = false; u.uRipple.value = Math.max(u.uRipple.value, 0.3) }
    }
    // Dampf steht zur Kamera, neigt sich im steilen Spielblick aber mit nach hinten
    const cam = this.stage.rig.camera, dir = new THREE.Vector3().subVectors(cam.position, this.group.position).normalize()
    this.steam.rotation.set(-Math.asin(clamp(dir.y)) * 0.62, Math.atan2(dir.x, dir.z), 0, 'YXZ')
  }
}
