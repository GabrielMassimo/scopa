import * as THREE from 'three'
import { makeRandom } from '../../core/util.ts'
import { NOISE } from './glsl.ts'

/** Risse im Marmor, aus denen Gold glüht: verzweigte Bänder vom Aufschlag nach außen, wachsen und erlöschen. */
export class Cracks {
  readonly mesh: THREE.Mesh
  readonly u = {
    uTime: { value: 0 }, /** Wie weit offen, 0..1 */ uOpen: { value: 0 }, /** Leuchtkraft */ uGlow: { value: 0 },
    uCore: { value: new THREE.Color() }, uEdge: { value: new THREE.Color() },
  }
  constructor() {
    const r = makeRandom(1893), pos: number[] = [], data: number[] = [], idx: number[] = [], rr = (a: number, b: number) => a + (b - a) * r()
    const branch = (x: number, z: number, a: number, len: number, w: number, d0: number, depth: number) => {
      let base = -1, d = d0, ang = a
      const steps = Math.max(3, Math.round(len / 0.24))
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, ww = w * (1 - t) ** 0.8 * (0.65 + 0.7 * r()) + 0.004, nx = -Math.sin(ang), nz = Math.cos(ang), here = pos.length / 3
        pos.push(x + nx * ww * 2.6, 0, z + nz * ww * 2.6, x - nx * ww * 2.6, 0, z - nz * ww * 2.6); data.push(d, 1, d, -1)
        if (base >= 0) idx.push(base, base + 1, here, base + 1, here + 1, here)
        base = here
        if (i === steps) break
        if (depth > 0 && i > 1 && r() < 0.34) branch(x, z, ang + (r() < 0.5 ? -1 : 1) * rr(0.45, 0.95), len * rr(0.22, 0.45), w * 0.55 * (1 - t), d, depth - 1)
        // Zickzack mit Zug nach außen
        ang += rr(-0.55, 0.55); ang += (a - ang) * 0.35
        const st = len / steps * rr(0.7, 1.3); x += Math.cos(ang) * st; z += Math.sin(ang) * st; d += st
      }
    }
    const N = 9
    for (let i = 0; i < N; i++) branch(0, 0, (i / N) * 6.283 + rr(-0.25, 0.25), rr(3.0, 5.2), rr(0.045, 0.075), 0, 2)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(data, 2)); g.setIndex(idx)
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec2 aD; varying vec2 vD; varying vec2 vP; void main(){ vD = aD; vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uTime, uOpen, uGlow; uniform vec3 uCore, uEdge; varying vec2 vD; varying vec2 vP; ${NOISE}
        void main(){ float front = uOpen * 6.4, open = smoothstep(front, front - 0.7, vD.x); if (open <= 0.0) discard;
          float e = min(1.0, abs(vD.y)), core = smoothstep(0.42, 0.10, e), halo = (1.0 - e) * (1.0 - e) * 0.4, n = sFbm(vP * 1.7 + vec2(0.0, uTime * 0.5));
          float pulse = 0.55 + 0.9 * n, k = (vD.x - front + 0.5) * 1.6, tip = exp(-k * k);
          // Beim Erlöschen bleibt zuerst die Mitte, dann nur noch vereinzelte Glut
          float ember = mix(smoothstep(0.35, 0.75, n), 1.0, smoothstep(0.1, 0.7, uGlow));
          vec3 c = uEdge * halo + uCore * core * (0.7 + tip * 0.8); gl_FragColor = vec4(c * pulse * uGlow * ember, open * max(core, halo)); }`,
    }))
    this.mesh.position.y = 0.0035; this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.mesh.visible = false
  }
  tint(lava: boolean) { if (lava) { this.u.uCore.value.setRGB(2.1, 0.62, 0.14); this.u.uEdge.value.setRGB(0.8, 0.07, 0.01) } else { this.u.uCore.value.setRGB(2.0, 1.2, 0.42); this.u.uEdge.value.setRGB(0.75, 0.27, 0.04) } }
  reset() { this.mesh.visible = false; this.u.uOpen.value = this.u.uGlow.value = 0 }
}
