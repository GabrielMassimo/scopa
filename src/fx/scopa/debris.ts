import * as THREE from 'three'
import { rnd } from '../../core/util.ts'
import { KEEP } from '../../stage/salon/pictures.ts'
import { INK, TAU } from './paint.ts'

export type Kind = 'puff' | 'chip' | 'ember' | 'ash'
const KIND: Record<Kind, number> = { puff: 0, chip: 1, ember: 2, ash: 3 }
interface Bit { kind: number; p: THREE.Vector3; v: THREE.Vector3; gravity: number; drag: number; size: number; grow: number; rot: number; spin: number; age: number; life: number; seed: number; a: THREE.Color; b: THREE.Color }
export interface Emit {
  at: THREE.Vector3; kind: Kind; count: number
  /** Startfläche: halbe Ausdehnung je Achse */ area?: THREE.Vector3
  /** Richtung mit Tempo, dazu Streuung je Achse */ push?: THREE.Vector3; spread?: THREE.Vector3
  size: [number, number]; life: [number, number]; gravity?: number; drag?: number; delay?: number
}
const TINT: Record<Kind, [string, string][]> = {
  puff: [['#C79468', '#8A5838'], ['#D9A878', '#9A6442']],
  chip: [['#EBC79A', '#B98B5E'], ['#F2D5AC', '#C49567']],
  ember: [['#FF5A1E', '#C5200E'], ['#FF5A1E', '#D9971F'], ['#D9971F', '#FF5A1E']],
  ash: [['#4A3A33', '#4A3A33'], ['#2A130B', '#2A130B'], ['#6B5549', '#6B5549']],
}
const COLORS = Object.fromEntries(Object.entries(TINT).map(([k, l]) => [k, l.map((p) => p.map((h) => new THREE.Color(h)))])) as Record<Kind, [THREE.Color, THREE.Color][]>

/** Gezeichnete Teilchen mit harten Kanten: Staubwolken, Marmorsplitter, Glutstücke, Ascheflocken. Alle in einem Zeichenaufruf. */
export class Debris {
  readonly mesh: THREE.Mesh
  private bits: Bit[] = []
  private max: number
  private geo = new THREE.InstancedBufferGeometry()
  private where: THREE.InstancedBufferAttribute; private look: THREE.InstancedBufferAttribute; private ca: THREE.InstancedBufferAttribute; private cb: THREE.InstancedBufferAttribute
  constructor(max: number) {
    this.max = max
    const g = this.geo, make = (n: number, name: string) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a }
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0
    this.where = make(4, 'aWhere'); this.look = make(4, 'aLook'); this.ca = make(3, 'aA'); this.cb = make(3, 'aB')
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uInk: { value: INK } }, transparent: true, depthWrite: false,
      // aWhere: Ort und Größe, aLook: Drehung, Alter 0..1, Nummer, Art
      vertexShader: `attribute vec4 aWhere, aLook; attribute vec3 aA, aB; varying vec2 vQ; varying vec3 vA, vB, vL;
        void main(){ vQ = position.xy; vA = aA; vB = aB; vL = aLook.yzw; float c = cos(aLook.x), s = sin(aLook.x); vec4 m = viewMatrix * vec4(aWhere.xyz, 1.0); m.xy += mat2(c, s, -s, c) * position.xy * aWhere.w; gl_Position = projectionMatrix * m; }`,
      fragmentShader: `uniform vec3 uInk; varying vec2 vQ; varying vec3 vA, vB, vL; ${KEEP}
        float h(float n){ return fract(sin(n * 127.1 + vL.y * 311.7) * 43758.5453); }
        void main(){
          float t = vL.x, d = 9.0, line = 0.0; vec3 c = vA;
          if (vL.z < 0.5) { // Staubwolke: Ballen, die sich von einer Seite her auflösen
            float s = 9.0; vec2 q = vQ; for (int i = 0; i < 7; i++) { float f = float(i), a = f * 0.8976 + h(f) * 0.7; vec2 k = vec2(cos(a), sin(a)) * mix(0.34, 0.5, h(f + 5.0)); float r = mix(0.22, 0.38, h(f + 9.0)); d = min(d, length(q - k) - r); s = min(s, length(q - k - vec2(-0.09, 0.13)) - r * 0.82); }
            d = min(d, length(q) - 0.42); s = min(s, length(q - vec2(-0.1, 0.14)) - 0.36);
            float e = h(20.0) * 6.283; vec2 m = vec2(cos(e), sin(e)) * 0.85; d = max(d, 2.0 * smoothstep(0.2, 1.0, t) - length(q - m) + 0.05 * sin(atan(q.y - m.y, q.x - m.x) * 9.0));
            c = s < 0.0 ? vA : vB; line = 0.075 * (1.0 - 0.75 * smoothstep(0.45, 0.85, t));
          } else if (vL.z < 1.5) { // Splitter: kantiger Brocken mit heller und dunkler Seite
            d = -1.0; for (int i = 0; i < 5; i++) { float f = float(i), a = f * 1.2566 + (h(f) - 0.5) * 0.9; d = max(d, dot(vQ, vec2(cos(a), sin(a))) - mix(0.34, 0.8, h(f + 5.0))); }
            c = vQ.y + vQ.x * (h(3.0) - 0.5) > 0.05 ? vA : vB; line = 0.17;
          } else if (vL.z < 2.5) { d = abs(vQ.x) * 0.62 + abs(vQ.y) * 1.5 - 0.6; c = d < -0.26 ? vA : vB; }
          else { d = length(vQ * vec2(0.8, 1.5)) - 0.5 - 0.16 * sin(atan(vQ.y, vQ.x) * 3.0 + h(1.0) * 6.0); }
          float a = fwidth(d), k = 1.0 - smoothstep(-a, a, d); if (k < 0.01) discard;
          if (line > 0.0) c = mix(c, uInk, smoothstep(-line - a, -line + a, d));
          gl_FragColor = vec4(keepPaint(c), k); }`,
    }))
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 20; this.mesh.visible = false
  }
  emit(o: Emit) {
    const pal = COLORS[o.kind], s = o.spread, a = o.area
    for (let i = 0; i < o.count && this.bits.length < this.max; i++) {
      const [ca, cb] = pal[Math.floor(rnd() * pal.length)]!, off = (v: number | undefined) => (v ? rnd(-v, v) : 0)
      this.bits.push({
        kind: KIND[o.kind], p: o.at.clone().add(new THREE.Vector3(off(a?.x), off(a?.y), off(a?.z))), v: (o.push ?? new THREE.Vector3()).clone().add(new THREE.Vector3(off(s?.x), off(s?.y), off(s?.z))), gravity: o.gravity ?? 0, drag: o.drag ?? 0,
        size: rnd(...o.size), grow: o.kind === 'puff' ? 0.7 : 0, rot: rnd(0, TAU), spin: o.kind === 'puff' ? rnd(-0.5, 0.5) : rnd(-7, 7), age: -rnd(0, o.delay ?? 0), life: rnd(...o.life), seed: rnd(), a: ca, b: cb,
      })
    }
  }
  tick(dt: number) {
    if (!this.bits.length) { if (this.mesh.visible) this.mesh.visible = false; return }
    for (const b of this.bits) {
      b.age += dt; if (b.age < 0) continue
      const k = Math.exp(-b.drag * dt); b.v.multiplyScalar(k); b.v.y -= b.gravity * dt; b.p.addScaledVector(b.v, dt); b.rot += b.spin * dt * (b.kind === 0 ? 1 : k)
      if (b.kind === 3) b.p.x += Math.sin(b.age * 2.6 + b.seed * 20) * 0.35 * dt
      if (b.p.y < 0.03 && b.v.y < 0) { b.p.y = 0.03; b.v.y *= -0.35; b.v.x *= 0.5; b.v.z *= 0.5; b.spin *= 0.3 }
    }
    this.bits = this.bits.filter((b) => b.age < b.life)
    // Von hinten nach vorn, sonst liegen die Tuschränder falsch übereinander
    this.bits.sort((x, y) => x.p.y * 0.89 + x.p.z * 0.45 - y.p.y * 0.89 - y.p.z * 0.45)
    let n = 0
    for (const b of this.bits) {
      if (b.age < 0) continue
      // Wolken springen in zwölf Zeichnungen je Sekunde weiter wie im Trickfilm
      const t = b.age / b.life, q = b.kind === 0 ? Math.floor(b.age * 14) / 14 / b.life : t, size = b.kind === 0 ? b.size * (0.55 + b.grow * (1 - (1 - q) ** 3)) : b.size * Math.min(1, (1 - t) * 4)
      this.where.setXYZW(n, b.p.x, b.p.y, b.p.z, size); this.look.setXYZW(n, b.rot, q, b.seed, b.kind); this.ca.setXYZ(n, b.a.r, b.a.g, b.a.b); this.cb.setXYZ(n, b.b.r, b.b.g, b.b.b); n++
    }
    for (const a of [this.where, this.look, this.ca, this.cb]) a.needsUpdate = true
    this.geo.instanceCount = n; this.mesh.visible = n > 0
  }
}
