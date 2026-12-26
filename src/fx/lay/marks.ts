// Spuren auf dem Marmor: kartenförmiger Stoß, Schnitt, Königsrad, Lichtkegel, Weinpfützen.
import * as THREE from 'three'
import type { Pose } from '../../cards/card.ts'
import { rnd } from '../../core/util.ts'
import type { Fx } from '../context.ts'
import { BLEND, CAFE, NOISE, Pool, show, V } from './kit.ts'

const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
const FLAT_VERT = `varying vec2 vP; varying vec3 vW; uniform vec2 uSpan; void main(){ vP = position.xz * uSpan; vec4 w = modelMatrix * vec4(position.x * uSpan.x, 0.0, position.z * uSpan.y, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`
type Mark = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
const mark = (uniforms: Record<string, THREE.IUniform>, frag: string, geometry: THREE.BufferGeometry = flat, vert = FLAT_VERT, side: THREE.Side = THREE.FrontSide) => () => {
  const u = Object.fromEntries(Object.entries(uniforms).map(([k, v]) => [k, { value: (v.value as { clone?: () => unknown } | null)?.clone?.() ?? v.value }]))
  const m = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ ...BLEND, side, uniforms: { uT: { value: 0 }, uSpan: { value: new THREE.Vector2(1, 1) }, ...u }, vertexShader: vert, fragmentShader: frag }))
  m.frustumCulled = false; m.renderOrder = 12
  return m as Mark
}
/** Winkel der Karte auf dem Tisch */
const yawOf = (q: THREE.Quaternion) => new THREE.Euler().setFromQuaternion(q, 'YXZ').y

// ---------- Stoß in Kartenform ----------
const pulses = new Pool(mark({ uC: { value: new THREE.Color() }, uDustC: { value: new THREE.Color() }, uReach: { value: 1 }, uDust: { value: 0 }, uHalf: { value: new THREE.Vector2(0.5, 0.81) }, uSeed: { value: 0 } }, `
  uniform float uT, uReach, uDust, uSeed; uniform vec3 uC, uDustC; uniform vec2 uHalf; varying vec2 vP; ${NOISE}
  float box(vec2 p, vec2 h, float r){ vec2 q = abs(p) - h + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
  void main(){
    float d = box(vP, uHalf, 0.075), e = 1.0 - pow(1.0 - uT, 2.8), front = e * uReach, a = atan(vP.y, vP.x);
    float ray = vnoise(vec2(a * 9.0 + uSeed, 3.0)) * 0.6 + vnoise(vec2(a * 27.0 - uSeed, 9.0)) * 0.4;
    float x = (d - front * mix(0.97, 0.86, uDust) * (1.0 + 0.22 * uDust * (ray - 0.5))) / mix(0.018, 0.055 + 0.05 * uDust, e), line = exp(-x * x) * pow(1.0 - uT, 2.0);
    float halo = exp(-max(d, 0.0) * 6.0) * pow(1.0 - uT, 3.5) * 0.4;
    float n = vnoise(vP * 5.0 + uSeed) * 0.6 + vnoise(vP * 13.0 - uSeed) * 0.4;
    float dust = smoothstep(front * 1.1 + 0.08, front * 0.4, d) * smoothstep(-0.05, 0.15, d) * (0.25 + 0.75 * smoothstep(0.1, 0.8, n)) * (0.35 + 0.9 * ray) * pow(1.0 - uT, 1.8) * uDust * 0.42;
    gl_FragColor = vec4(uC * (line * mix(0.9, 0.35 + ray, min(1.0, uDust * 1.3)) + halo) + uDustC * dust, dust);
  }`))
export function pulse(fx: Fx, to: Pose, color: THREE.Color, o: { reach?: number; dur?: number; dust?: number; dustColor?: THREE.Color } = {}) {
  const reach = o.reach ?? 0.7
  return show(fx, pulses, o.dur ?? 0.5, (m) => {
    const u = m.material.uniforms
    m.position.set(to.pos.x, 0.0035, to.pos.z); m.rotation.y = yawOf(to.quat); u.uHalf!.value.set(0.5, 0.81).multiplyScalar(to.scale)
    u.uSpan!.value.set(0.5 * to.scale + reach * 1.25, 0.81 * to.scale + reach * 1.25)
    u.uC!.value.copy(color); u.uDustC!.value.copy(o.dustColor ?? DUST); u.uReach!.value = reach; u.uDust!.value = o.dust ?? 0.35; u.uSeed!.value = rnd(0, 50)
  }, (m, t) => { m.material.uniforms.uT!.value = t })
}
const DUST = new THREE.Color(0.46, 0.38, 0.3)

// ---------- Schnitt ----------
const cuts = new Pool(mark({ uC: { value: new THREE.Color() }, uLen: { value: 1 }, uAir: { value: 0 } }, `
  uniform float uT, uLen, uAir; uniform vec3 uC; varying vec2 vP; ${NOISE}
  void main(){
    float s = vP.x / uLen, head = mix(-1.1, 1.25, 1.0 - pow(1.0 - min(1.0, uT * mix(3.4, 1.9, uAir)), 2.0));
    float curve = uAir * 0.2 * (1.0 - s * s), y = vP.y - curve + 0.1 * uAir, body = sqrt(max(0.0, 1.0 - s * s));
    float on = smoothstep(head + 0.02, head - 0.05, s), back = uAir * smoothstep(head - 1.3, head - 0.15, s) + (1.0 - uAir);
    float fade = uAir > 0.5 ? pow(1.0 - uT, 1.2) : pow(1.0 - uT, 1.8);
    float w = body * mix(0.011, 0.075, uAir) * (0.4 + 0.6 * fade), e = y / max(w, 1e-4);
    float core = uAir > 0.5 ? smoothstep(1.0, 0.75, abs(e)) * smoothstep(-1.0, 0.7, e) : exp(-e * e);
    float veil = exp(-abs(y) * mix(9.0, 15.0, uAir)) * body * 0.22 * smoothstep(0.65, 0.1, abs(y));
    float grain = 0.75 + 0.25 * vnoise(vec2(s * 60.0, 1.0));
    float a = on * back * fade; vec3 c = mix(uC, vec3(1.7, 1.85, 2.1), core * 0.7) * core * grain + uC * veil;
    gl_FragColor = vec4(c * a, core * a * 0.6 * uAir);
  }`))
/** Heller Schnitt quer über den Tisch: `air` blitzt kurz über den Karten auf, sonst bleibt ein glühender Kratzer im Marmor */
export function cut(fx: Fx, at: THREE.Vector3, angle: number, len: number, color: THREE.Color, dur: number, air: boolean) {
  return show(fx, cuts, dur, (m) => {
    m.position.set(at.x, air ? 0.12 : 0.003, at.z); m.rotation.y = angle; m.renderOrder = air ? 18 : 12
    const u = m.material.uniforms; u.uSpan!.value.set(len, 0.75); u.uLen!.value = len; u.uC!.value.copy(color); u.uAir!.value = air ? 1 : 0
  }, (m, t) => { m.material.uniforms.uT!.value = t })
}

// ---------- Rad des bemalten Karrens (Re) ----------
const wheels = new Pool(mark({ uC: { value: new THREE.Color() } }, `
  uniform float uT; uniform vec3 uC; varying vec2 vP;
  float band(float r, float at, float w, float aa){ return smoothstep(w + aa, w, abs(r - at)); }
  void main(){
    float e = 1.0 - pow(1.0 - min(1.0, uT * 1.5), 3.0), k = mix(0.35, 1.0, e), r = length(vP) / k, a = atan(vP.y, vP.x) + (1.0 - e) * 0.9, aa = fwidth(r) * 1.2;
    float n = 24.0, seg = abs(fract(a / 6.28318 * n) - 0.5) * 2.0;
    float rh = smoothstep(0.06, 0.0, abs(r - 1.56) / 0.13 + seg - 0.86), hole = smoothstep(0.06, 0.0, abs(r - 1.56) / 0.13 + seg - 0.46);
    float tri = step(1.78, r) * smoothstep(0.05, 0.0, (r - 1.78) / 0.17 + seg - 0.98);
    float p = (rh - hole * 0.65) * 0.8 + tri * 0.6 + band(r, 1.375, 0.012, aa) + band(r, 1.745, 0.012, aa);
    float light = pow(1.0 - uT, 1.6) * smoothstep(0.0, 0.05, uT);
    gl_FragColor = vec4(uC * p * light, p * light * 0.35);
  }`))
/** Ornamentring vom sizilianischen Karren leuchtet im Marmor auf */
export function wheel(fx: Fx, at: THREE.Vector3, color: THREE.Color, size: number, dur: number) {
  return show(fx, wheels, dur, (m) => { m.position.set(at.x, 0.0045, at.z); m.scale.setScalar(size); m.material.uniforms.uSpan!.value.set(2.05, 2.05); m.material.uniforms.uC!.value.copy(color) }, (m, t) => { m.material.uniforms.uT!.value = t; m.rotation.y = t * 0.25 })
}

// ---------- Lichtkegel ----------
const cones = new Pool(mark({ uC: { value: new THREE.Color() }, uOn: { value: 0 }, uTime: { value: 0 } }, `
  uniform float uOn, uTime; uniform vec3 uC; varying vec3 vN, vV; varying vec2 vQ; ${NOISE}
  void main(){
    float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.7), smoke = 0.62 + 0.38 * vnoise(vec2(vQ.x * 14.0, vQ.y * 3.0 - uTime * 0.8));
    float a = edge * smoothstep(1.0, 0.72, vQ.y) * (0.3 + 0.7 * pow(1.0 - vQ.y, 0.8)) * smoothstep(0.0, 0.06, vQ.y) * smoke * uOn;
    gl_FragColor = vec4(uC * a, a * 0.12);
  }`, new THREE.CylinderGeometry(0.42, 1.32, 1, 56, 1, true).translate(0, 0.5, 0), `
  varying vec3 vN, vV; varying vec2 vQ; void main(){ vQ = uv; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`, THREE.BackSide))
/** Kegel aus Licht über einer Stelle. `on` gibt je Bild die Stärke vor. */
export function cone(fx: Fx, at: THREE.Vector3, color: THREE.Color, dur: number, on: (t: number) => number, height = 6.5) {
  return show(fx, cones, dur, (m) => { m.position.set(at.x, 0.01, at.z); m.scale.set(1, height, 1); m.renderOrder = 16; m.material.uniforms.uC!.value.copy(color) }, (m, t) => { m.material.uniforms.uOn!.value = on(t); m.material.uniforms.uTime!.value = t * dur })
}

// ---------- Weinpfützen ----------
const MAX_POOLS = 72
const poolGeo = () => {
  const g = new THREE.InstancedBufferGeometry(); g.setIndex(flat.index); g.setAttribute('position', flat.attributes.position!)
  g.setAttribute('aSpot', new THREE.InstancedBufferAttribute(new Float32Array(MAX_POOLS * 4), 4)); g.setAttribute('aDry', new THREE.InstancedBufferAttribute(new Float32Array(MAX_POOLS * 2), 2))
  return g
}
const puddles = new Pool(() => mark({ uC: { value: new THREE.Color() } }, `
  uniform vec3 uC; varying vec2 vP; varying vec3 vW; varying vec3 vL; ${CAFE}${NOISE}
  float hgt(vec2 p){ float a = atan(p.y, p.x), r = length(p); float edge = 0.84 + 0.09 * sin(a * 2.0 + vL.y * 40.0) * vL.x + 0.035 * sin(a * 3.0 + vL.y * 90.0) + 0.01 * sin(a * 5.0 + vL.y * 30.0); return sqrt(smoothstep(edge, edge - 0.5, r)); }
  void main(){
    float h = hgt(vP) - vL.z; if (h < 0.02) discard;
    vec2 e = vec2(0.05, 0.0); vec2 g = vec2(hgt(vP + e.xy) - hgt(vP - e.xy), hgt(vP + e.yx) - hgt(vP - e.yx)) * 5.0;
    vec3 n = normalize(vec3(-g.x * 0.13, 1.0, -g.y * 0.13)), v = normalize(cameraPosition - vW);
    float a = smoothstep(0.02, 0.22, h) * 0.94; vec3 c = cafe(n, v, vW, uC * mix(1.25, 0.42, smoothstep(0.25, 0.95, h)), 0.72);
    c += vec3(0.85, 0.5, 0.36) * smoothstep(0.1, 0.4, h) * smoothstep(0.8, 0.45, h) * pow(max(0.0, dot(normalize(vP + 1e-4), normalize(vec2(0.45, 0.9)))), 3.0) * 0.5;
    vec2 s = vP - vec2(-0.2, -0.32); c += vec3(1.0, 0.78, 0.55) * smoothstep(0.15, 0.03, length(s * vec2(0.6, 1.5))) * 0.3 * smoothstep(0.5, 0.9, h);
    gl_FragColor = vec4(c * a, a);
  }`, poolGeo(), `
  attribute vec4 aSpot; attribute vec2 aDry; uniform float uT; varying vec2 vP; varying vec3 vW, vL;
  void main(){
    float t = uT - aSpot.w, on = 1.0 - pow(1.0 - clamp(t / 0.14, 0.0, 1.0), 3.0), dry = smoothstep(aDry.x, aDry.x + 0.5, t);
    vP = position.xz; vL = vec3(0.4 + 0.6 * fract(aDry.y * 7.0), aDry.y, dry);
    vec3 p = vec3(aSpot.x + position.x * aSpot.z * on, 0.0025 + aDry.y * 0.0012, aSpot.y + position.z * aSpot.z * on); vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`)())
export interface Spot { x: number; z: number; r: number; at: number; dry: number }
/** Flecken, die zu ihrer Zeit entstehen, glänzen und wieder verschwinden */
export function spots(fx: Fx, list: Spot[], color: THREE.Color) {
  const n = Math.min(MAX_POOLS, list.length), end = Math.max(...list.map((s) => s.at + s.dry + 0.5))
  return show(fx, puddles, end, (m) => {
    const g = m.geometry as THREE.InstancedBufferGeometry, a = g.attributes.aSpot as THREE.InstancedBufferAttribute, b = g.attributes.aDry as THREE.InstancedBufferAttribute
    for (let i = 0; i < n; i++) { const s = list[i]!; a.setXYZW(i, s.x, s.z, s.r, s.at); b.setXY(i, s.dry, rnd()) }
    a.needsUpdate = b.needsUpdate = true; g.instanceCount = n; m.renderOrder = 11; m.material.uniforms.uC!.value.copy(color)
  }, (m, t) => { m.material.uniforms.uT!.value = t * end })
}
export const spot = (p: THREE.Vector3) => V(p.x, 0.004, p.z)
