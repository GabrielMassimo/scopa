// Feste Kleinteile in 3D: Holzsplitter, Blätter, Orangenblüten, Federn, Weintropfen. Flugbahn rechnet die Grafikeinheit.
import * as THREE from 'three'
import { pick, rnd } from '../../core/util.ts'
import type { Fx } from '../context.ts'
import { CAFE, Pool, show, TAU, V } from './kit.ts'

export type DebrisKind = 'splinter' | 'leaf' | 'petal' | 'blossom' | 'feather' | 'drop'
const MAX = 96

/** Gewölbtes Blättchen aus einem Streifen: Breite, Höhe und Farbe je Stelle. Länge 1 entlang z. */
function vane(nu: number, nv: number, width: (u: number) => number, lift: (u: number, v: number) => number, tint: (u: number, v: number) => THREE.Color) {
  const g = new THREE.PlaneGeometry(1, 1, nv, nu), p = g.attributes.position!, col = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) { const v = p.getX(i) * 2, u = Math.min(1, Math.max(0, p.getY(i) + 0.5)), c = tint(u, v); p.setXYZ(i, v * width(u) * 0.5, lift(u, v), 0.5 - u); col.set([c.r, c.g, c.b], i * 3) }
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv'); g.computeVertexNormals()
  return g
}
function merge(list: THREE.BufferGeometry[]) {
  const g = new THREE.BufferGeometry(), idx: number[] = []; let base = 0
  for (const e of list) { const n = e.attributes.position!.count; for (let i = 0; i < e.index!.count; i++) idx.push(e.index!.getX(i) + base); base += n }
  for (const k of ['position', 'normal', 'aCol']) { const a = new Float32Array(base * 3); let o = 0; for (const e of list) { const s = e.attributes[k]!.array as Float32Array; a.set(s, o); o += s.length } g.setAttribute(k, new THREE.BufferAttribute(a, 3)) }
  g.setIndex(idx); return g
}
const C = (r: number, g: number, b: number) => new THREE.Color(r, g, b)
function paint(g: THREE.BufferGeometry, tint: (x: number, y: number, z: number) => THREE.Color) {
  const p = g.attributes.position!, col = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) { const c = tint(p.getX(i), p.getY(i), p.getZ(i)); col.set([c.r, c.g, c.b], i * 3) }
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv'); return g
}
const petal = () => vane(5, 2, (u) => 0.62 * Math.max(0, Math.sin(Math.PI * Math.min(1, 0.1 + u * 0.92))) ** 0.7, (u, v) => 0.3 * u * u + 0.1 * v * v * Math.sin(u * 3), (u) => C(1, 0.96 - 0.04 * (1 - u), 0.86 + 0.1 * u))
const SHAPES: Record<DebrisKind, () => THREE.BufferGeometry> = {
  splinter: () => {
    const g = new THREE.CylinderGeometry(0.5, 0.18, 1, 5, 2, false).rotateX(Math.PI / 2), p = g.attributes.position!
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + 0.5 * Math.sin(p.getZ(i) * 5) * 0.4)
    g.computeVertexNormals(); return paint(g, (_x, y, z) => (Math.abs(z) > 0.49 ? C(1.35, 1.1, 0.75) : y > 0 ? C(1, 1, 1) : C(0.62, 0.55, 0.5)))
  },
  leaf: () => vane(7, 4, (u) => 0.46 * Math.max(0, Math.sin(Math.PI * u ** 0.8)) ** 0.9 + 0.012, (u, v) => 0.16 * Math.sin(Math.PI * u) + 0.12 * Math.abs(v) - 0.16 * u * u, (u, v) => (Math.abs(v) < 0.1 ? C(1.7, 1.6, 1.2) : C(0.85 + 0.3 * u, 1, 0.8))),
  petal,
  blossom: () => merge([
    ...Array.from({ length: 5 }, (_, i) => petal().translate(0, 0, -0.54).scale(0.52, 0.52, 0.52).rotateY((i / 5) * TAU)),
    paint(new THREE.SphereGeometry(0.1, 7, 5).scale(1, 0.8, 1).translate(0, 0.05, 0), () => C(1, 0.66, 0.12)),
    ...Array.from({ length: 6 }, (_, i) => paint(new THREE.SphereGeometry(0.035, 5, 4).translate(Math.cos(i * 1.047) * 0.13, 0.14, Math.sin(i * 1.047) * 0.13), () => C(1, 0.8, 0.25))),
  ]),
  feather: () => vane(9, 4, (u) => 0.24 * Math.min(1, u * 7) * Math.max(0, 1 - u ** 4) ** 0.6 + 0.012, (u, v) => 0.22 * u * u - 0.05 * Math.abs(v), (u, v) => (Math.abs(v) < 0.1 ? C(1.6, 1.35, 0.9) : C(1, 0.82 + 0.15 * u, 0.45 + 0.35 * u))),
  drop: () => paint(new THREE.IcosahedronGeometry(0.5, 2).toNonIndexed(), () => C(1, 1, 1)),
}
const VERT = `
attribute vec3 aCol, aPos, aVel, aAxis, aTint, aSize; attribute vec4 aLife, aMove;
uniform float uT, uGravity, uDrag, uFlutter, uBounce, uLiquid; varying vec3 vN, vW, vC; varying float vRim;
vec3 rot(vec3 v, vec3 k, float a){ float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }
void main(){
  float t = uT - aLife.x, land = aLife.z, tt = clamp(t, 0.0, land), k = (1.0 - exp(-uDrag * tt)) / uDrag;
  vec3 c = aPos + aVel * k; c.y += uGravity / uDrag * (k - tt);
  float wave = uFlutter * min(tt * 1.5, 1.0); c.x += sin(tt * 3.1 + aLife.w * 40.0) * wave; c.z += cos(tt * 2.3 + aLife.w * 23.0) * wave * 0.7;
  float after = max(0.0, t - land), hop = uBounce * abs(sin(after * 15.0)) * exp(-after * 7.0); c.y += hop;
  c.xz += aVel.xz * exp(-uDrag * land) * 0.35 * (1.0 - exp(-after * 6.0)) * step(0.001, uBounce);
  float size = smoothstep(0.0, 0.05, t) * (1.0 - smoothstep(aLife.y - 0.35, aLife.y, t)) * step(0.0, t);
  vec3 p = position * aSize, n = normal / max(aSize, vec3(1e-3));
  if (uLiquid > 0.5) {
    vec3 v = aVel * exp(-uDrag * tt); v.y -= uGravity / uDrag * (1.0 - exp(-uDrag * tt)); float sp = length(v); vec3 d = v / max(sp, 1e-3); float st = min(1.6, sp * 0.2);
    n = normal; p = position * aSize.x * (1.0 - 0.22 * st); float along = dot(p, d); p += d * along * st * (along < 0.0 ? 1.5 : 0.5); size *= step(t, land) ;
  } else { float a = aMove.x * tt + sin(after * 11.0) * exp(-after * 8.0) * aMove.z; p = rot(rot(p, aAxis, a), vec3(0, 1, 0), aMove.y); n = rot(rot(n, aAxis, a), vec3(0, 1, 0), aMove.y); }
  p *= size; c.y += aMove.w; vec4 w = vec4(p + c, 1.0); vW = w.xyz; vN = normalize(n); vC = aCol * aTint; vRim = uLiquid; gl_Position = projectionMatrix * viewMatrix * w;
}`
const FRAG = `
uniform float uGloss, uGlow, uThin; varying vec3 vN, vW, vC; varying float vRim; ${CAFE}
void main(){
  vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0), v = normalize(cameraPosition - vW), c = cafe(n, v, vW, vC, uGloss);
  c += vC * uThin * max(0.0, 0.35 - 0.5 * n.y) + vC * uGlow;
  if (vRim > 0.5) { float f = 1.0 - max(dot(n, v), 0.0); c += vC * (0.25 + 1.5 * f * f); }
  gl_FragColor = vec4(c, 1.0);
}`
type Swarm = THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>
const ATTR = { aPos: 3, aVel: 3, aAxis: 3, aTint: 3, aSize: 3, aLife: 4, aMove: 4 } as const
const pool = (kind: DebrisKind) => {
  let shape: THREE.BufferGeometry | null = null
  return new Pool<Swarm>(() => {
    shape ??= SHAPES[kind]()
    const g = new THREE.InstancedBufferGeometry(); g.setIndex(shape.index)
    for (const k of ['position', 'normal', 'aCol']) g.setAttribute(k, shape.attributes[k]!)
    for (const [k, n] of Object.entries(ATTR)) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n))
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: VERT, fragmentShader: FRAG, uniforms: { uT: { value: 0 }, uGravity: { value: 9 }, uDrag: { value: 0.3 }, uFlutter: { value: 0 }, uBounce: { value: 0 }, uLiquid: { value: kind === 'drop' ? 1 : 0 }, uGloss: { value: 0.2 }, uGlow: { value: 0 }, uThin: { value: 0 } } }))
    m.frustumCulled = false
    return m
  })
}
const POOLS: Record<DebrisKind, Pool<Swarm>> = { splinter: pool('splinter'), leaf: pool('leaf'), petal: pool('petal'), blossom: pool('blossom'), feather: pool('feather'), drop: pool('drop') }

export interface DebrisOptions {
  kind: DebrisKind
  count: number
  /** Startpunkt je Teil */
  at: (i: number) => THREE.Vector3
  vel: (i: number) => THREE.Vector3
  size: () => [number, number, number]
  tint: THREE.Color[]
  /** Startverzögerung je Teil */
  start?: (i: number) => number
  life?: [number, number]
  gravity?: number
  drag?: number
  flutter?: number
  bounce?: number
  spin?: [number, number]
  gloss?: number
  glow?: number
  /** Durchscheinen dünner Blätter */
  thin?: number
}
export interface Landing { x: number; z: number; at: number; size: number }
/** Streut Teile aus. Gibt zurück, wo und wann jedes auf dem Marmor landet (für Pfützen und Töne). */
export function debris(fx: Fx, o: DebrisOptions): { landings: Landing[]; done: Promise<void> } {
  const n = Math.min(MAX, Math.max(1, Math.round(o.count * Math.max(0.5, fx.stage.q.particles)))), g = o.gravity ?? 9, d = Math.max(0.05, o.drag ?? 0.3)
  const [l0, l1] = o.life ?? [0.5, 0.9], [s0, s1] = o.spin ?? [6, 16], axis = V(), liquid = o.kind === 'drop', landings: Landing[] = [], rows: number[][] = []
  let end = 0
  for (let i = 0; i < n; i++) {
    const p = o.at(i), v = o.vel(i), size = o.size(), start = o.start?.(i) ?? 0, tint = pick(o.tint), lay = size[1] * (liquid || o.kind === 'splinter' ? 0.5 : 0.08) + 0.004
    p.y = Math.max(p.y, lay + 0.01)
    const y = (t: number) => { const k = (1 - Math.exp(-d * t)) / d; return p.y + v.y * k + (g / d) * (k - t) }
    let lo = 0, hi = 6
    for (let s = 0; s < 22; s++) { const m = (lo + hi) / 2; if (y(m) > lay) lo = m; else hi = m }
    // Ganze Umdrehungen bis zur Landung, damit jedes Teil flach zu liegen kommt
    const land = Math.max(0.02, hi), k = (1 - Math.exp(-d * land)) / d, life = liquid ? land + 0.4 : land + rnd(l0, l1), spin = (Math.round((rnd(s0, s1) * land) / TAU) * TAU * pick([1, -1])) / land
    axis.set(rnd(-1, 1), rnd(-0.3, 0.3), rnd(-1, 1)).normalize(); landings.push({ x: p.x + v.x * k, z: p.z + v.z * k, at: start + land, size: size[0] }); end = Math.max(end, start + (liquid ? land : life))
    rows.push([p.x, p.y, p.z, v.x, v.y, v.z, axis.x, axis.y, axis.z, tint.r, tint.g, tint.b, ...size, start, life, land, rnd(), spin, rnd(0, TAU), rnd(-0.5, 0.5), 0])
  }
  const done = show(fx, POOLS[o.kind], end, (m) => {
    let from = 0
    for (const [k, w] of Object.entries(ATTR)) { const a = m.geometry.attributes[k] as THREE.InstancedBufferAttribute; rows.forEach((r, i) => { for (let c = 0; c < w; c++) a.array[i * w + c] = r[from + c]! }); a.needsUpdate = true; from += w }
    m.geometry.instanceCount = n
    const u = m.material.uniforms; u.uGravity!.value = g; u.uDrag!.value = d; u.uFlutter!.value = o.flutter ?? 0; u.uBounce!.value = o.bounce ?? 0; u.uGloss!.value = o.gloss ?? 0.2; u.uGlow!.value = o.glow ?? 0; u.uThin!.value = o.thin ?? 0
  }, (m, t) => { m.material.uniforms.uT!.value = t * end })
  return { landings, done }
}
/** Richtung rundum: waagerecht zufällig, Höhe und Weite aus Bereichen */
export function around(i: number, n: number, out: [number, number], up: [number, number], from = 0, arc = TAU) {
  const a = from + ((i + rnd(0, 0.9)) / n) * arc, r = rnd(...out); return V(Math.cos(a) * r, rnd(...up), Math.sin(a) * r)
}
