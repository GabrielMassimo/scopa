import * as THREE from 'three'
import { rnd } from '../../core/util.ts'
import { NOISE } from './glsl.ts'

/** Band im Blickraum quer zur Laufrichtung aufziehen, damit es aus jeder Richtung sichtbar ist */
const RIBBON = `
vec4 ribbon(vec3 a, vec3 b, float side, float w){
  vec4 p = modelViewMatrix * vec4(a, 1.0), q = modelViewMatrix * vec4(b, 1.0); vec3 d = normalize(q.xyz - p.xyz + vec3(1e-5)), n = cross(d, normalize(p.xyz)); n /= max(length(n), 1e-3);
  p.xyz += n * side * w; return projectionMatrix * p; }`

/** Goldene Windfäden: sammeln sich erst aus dem Marmor zur Karte, kreisen dann als Wirbel. Alles in einem Zeichenaufruf. */
export class Threads {
  readonly mesh: THREE.Mesh
  readonly u = {
    uTime: { value: 0 }, /** 0 = zur Karte hin, 1 = Wirbel */ uMode: { value: 0 }, uAmt: { value: 0 }, uTo: { value: new THREE.Vector3(0, 4, 0) },
    uR: { value: new THREE.Vector2(1.5, 2.4) }, uH: { value: 6 }, uC: { value: new THREE.Color(2.4, 1.3, 0.35) }, uW: { value: 0.035 },
  }
  constructor(count: number) {
    const SEG = 18, pos: number[] = [], idx: number[] = []
    for (let i = 0; i <= SEG; i++) { pos.push(i / SEG, -1, 0, i / SEG, 1, 0); if (i < SEG) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) } }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.instanceCount = count
    const s = new Float32Array(count * 4); for (let i = 0; i < count; i++) s.set([rnd(), rnd(0, 6.283), rnd(0.75, 1.15), rnd(0.7, 1.3)], i * 4)
    g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4))
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `
        attribute vec4 aS; uniform float uTime, uMode, uH, uW; uniform vec2 uR; uniform vec3 uTo; varying float vA, vSide, vK; ${RIBBON}
        vec3 way(float p, float s){
          if (uMode < 0.5) { float q = clamp(p * 1.25 - (1.0 - s) * 0.22, 0.0, 1.0), a = aS.y + q * q * 5.0, r = mix(4.4 * aS.z, 0.12, pow(q, 0.75)); return vec3(uTo.x * q + cos(a) * r, mix(0.05, uTo.y, q * q * q), uTo.z * q + sin(a) * r); }
          float h = clamp(p + s * 0.07 + s * 0.16 * aS.x, 0.0, 1.0), a = aS.y + uTime * 7.5 * aS.w + s * (1.0 + 1.3 * fract(aS.x * 7.0)), r = mix(uR.x, uR.y, h * h) * aS.z; return vec3(cos(a) * r, 0.08 + h * uH, sin(a) * r);
        }
        void main(){
          float s = position.x, p = fract(aS.x + uTime * (uMode < 0.5 ? 0.85 : 0.9) * aS.w);
          float w = uW * (0.5 + aS.w) * sin(3.1416 * s) ; vK = aS.x; vSide = position.y;
          vA = (uMode < 0.5 ? smoothstep(0.0, 0.2, p) : sin(3.1416 * p)) * smoothstep(0.0, 0.6, s) * (1.0 - smoothstep(0.92, 1.0, s));
          gl_Position = ribbon(way(p, s), way(p, s + 0.02), position.y, w);
        }`,
      fragmentShader: `uniform float uAmt; uniform vec3 uC; varying float vA, vSide, vK; void main(){ float a = clamp(vA, 0.0, 1.0) * uAmt * max(0.0, 1.0 - vSide * vSide); if (a < 0.003) discard; gl_FragColor = vec4(uC * (0.6 + 0.8 * vK), a); }`,
    }))
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 16; this.mesh.visible = false
  }
}

/** Staubmantel des Wirbels: zwei Kegel mit laufenden Schlieren */
export class Funnel {
  readonly mesh: THREE.Mesh
  readonly u = { uTime: { value: 0 }, uAmt: { value: 0 }, uC: { value: new THREE.Color(1.0, 0.62, 0.25) } }
  constructor() {
    const pts = Array.from({ length: 14 }, (_, i) => { const h = i / 13; return new THREE.Vector2(1.55 + 0.35 * h + 0.9 * h ** 3, h * 6.4 + 0.02) })
    this.mesh = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; varying float vF; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vF = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uTime, uAmt; uniform vec3 uC; varying vec2 vUv; varying float vF; ${NOISE}
        void main(){ float a = vUv.x * 6.0, h = vUv.y; vec2 p = vec2(a + h * 5.0 - uTime * 6.5, h * 9.0 + a * 0.6);
          float n = sNoise(vec2(mod(p.x, 6.0) * 1.0, p.y)) * 0.6 + sNoise(p * vec2(2.0, 3.1)) * 0.4;
          float s = smoothstep(0.52, 0.86, n) * smoothstep(0.0, 0.08, h) * smoothstep(1.0, 0.55, h) * mix(1.0, 0.25, vF);
          gl_FragColor = vec4(uC, s * uAmt); }`,
    }))
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 14; this.mesh.visible = false
  }
}

const POINTS = 22
/** Leuchtende Schweife hinter den Karten. Jede Bahn merkt sich ihre letzten Orte. */
export class Tails {
  readonly mesh: THREE.Mesh
  readonly u = { uC: { value: new THREE.Color(2.6, 1.25, 0.3) } }
  readonly max: number
  /** Stärke je Bahn */
  readonly power: Float32Array
  private hist: Float32Array
  private fresh: Uint8Array
  private pos: THREE.BufferAttribute; private nxt: THREE.BufferAttribute; private amt: THREE.BufferAttribute
  constructor(max: number) {
    this.max = max; this.power = new Float32Array(max); this.hist = new Float32Array(max * POINTS * 3); this.fresh = new Uint8Array(max).fill(1)
    const n = max * POINTS * 2, side = new Float32Array(n * 2), idx: number[] = []
    for (let k = 0; k < max; k++) for (let i = 0; i < POINTS; i++) {
      const a = (k * POINTS + i) * 2; side.set([-1, i / (POINTS - 1), 1, i / (POINTS - 1)], a * 2)
      if (i < POINTS - 1) idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
    const g = new THREE.BufferGeometry(), dyn = (s: number) => { const b = new THREE.BufferAttribute(new Float32Array(n * s), s); b.setUsage(THREE.DynamicDrawUsage); return b }
    this.pos = dyn(3); this.nxt = dyn(3); this.amt = dyn(1)
    g.setAttribute('position', this.pos); g.setAttribute('aNext', this.nxt); g.setAttribute('aAmt', this.amt); g.setAttribute('aSide', new THREE.BufferAttribute(side, 2)); g.setIndex(idx)
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `attribute vec3 aNext; attribute float aAmt; attribute vec2 aSide; varying float vA, vS; ${RIBBON}
        void main(){ vS = aSide.x; vA = aAmt * pow(1.0 - aSide.y, 1.6); gl_Position = ribbon(position, aNext, aSide.x, 0.22 * (1.0 - aSide.y * 0.85)); }`,
      fragmentShader: `uniform vec3 uC; varying float vA, vS; void main(){ float e = max(0.0, 1.0 - vS * vS), a = clamp(vA, 0.0, 1.0) * e * e; // begrenzt: an entarteten Dreiecken läuft der Wert sonst davon
         if (a < 0.003) discard; gl_FragColor = vec4(uC * (0.7 + e * e * 0.9), a); }`,
    }))
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 17; this.mesh.visible = false
  }
  reset() { this.power.fill(0); this.fresh.fill(1); this.mesh.visible = false }
  /** Einmal je Bild nach der Bewegung der Karten */
  update(at: (k: number) => THREE.Vector3 | null) {
    const h = this.hist, P = this.pos.array as Float32Array, N = this.nxt.array as Float32Array, A = this.amt.array as Float32Array
    for (let k = 0; k < this.max; k++) {
      const p = at(k), o = k * POINTS * 3, pw = this.power[k]!
      if (!p || pw <= 0) { this.fresh[k] = 1; A.fill(0, k * POINTS * 2, (k + 1) * POINTS * 2); continue }
      if (this.fresh[k]) { for (let i = 0; i < POINTS; i++) h.set([p.x, p.y, p.z], o + i * 3); this.fresh[k] = 0 }
      h.copyWithin(o + 3, o, o + (POINTS - 1) * 3); h[o] = p.x; h[o + 1] = p.y; h[o + 2] = p.z
      for (let i = 0; i < POINTS; i++) {
        const j = Math.min(i, POINTS - 2), a = o + i * 3, v = (k * POINTS + i) * 2
        const dx = h[o + j * 3]! - h[o + (j + 1) * 3]!, dy = h[o + j * 3 + 1]! - h[o + (j + 1) * 3 + 1]!, dz = h[o + j * 3 + 2]! - h[o + (j + 1) * 3 + 2]!
        for (let q = 0; q < 2; q++) {
          const w = (v + q) * 3; P[w] = h[a]!; P[w + 1] = h[a + 1]!; P[w + 2] = h[a + 2]!
          N[w] = h[a]! + dx; N[w + 1] = h[a + 1]! + dy; N[w + 2] = h[a + 2]! + dz; A[v + q] = pw
        }
      }
    }
    this.pos.needsUpdate = this.nxt.needsUpdate = this.amt.needsUpdate = true
  }
}

/** Feuerring ab der zweiten Scopa: Flammenwand, die über den Marmor nach außen läuft */
export class FireRing {
  readonly mesh: THREE.Mesh
  readonly u = { uTime: { value: 0 }, uAmt: { value: 0 }, uHot: { value: 0 } }
  constructor() {
    const g = new THREE.CylinderGeometry(1, 0.94, 1, 72, 1, true); g.translate(0, 0.5, 0)
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uTime, uAmt; varying vec2 vUv; ${NOISE}
        void main(){ float a = vUv.x * 44.0, h = vUv.y; float n = sFbm(vec2(a, h * 1.6 - uTime * 3.2)) * 0.75 + sNoise(vec2(a * 2.3, h * 3.0 - uTime * 5.0)) * 0.35;
          float f = clamp((n - h * 1.02 + 0.02) * 2.6, 0.0, 1.0) * smoothstep(0.0, 0.05, h);
          vec3 c = mix(vec3(0.55, 0.03, 0.0), vec3(0.95, 0.27, 0.02), smoothstep(0.15, 0.7, f)); c = mix(c, vec3(1.15, 0.62, 0.16), smoothstep(0.75, 1.0, f) * (1.0 - h));
          gl_FragColor = vec4(c, f * uAmt * 0.85); }`,
    }))
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 13; this.mesh.visible = false
  }
}
