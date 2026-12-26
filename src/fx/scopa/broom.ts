import * as THREE from 'three'
import { rnd } from '../../core/util.ts'

const TIE = 2.05

/**
 * Der Besen („scopa"): goldenes Reisig, bemalter Stiel wie ein Carretto-Rad. Steht aufrecht, Borsten am Boden (y = 0).
 * Dreht er sich, fliegen die Borsten auseinander und fegen den Tisch.
 */
export class Broom {
  readonly group = new THREE.Group()
  readonly u = {
    uSpin: { value: 0 }, /** Borsten gespreizt 0..1 */ uFlare: { value: 0 }, /** Nachziehen der Spitzen */ uLag: { value: 0 },
    /** Glut in den Spitzen */ uHot: { value: 0 }, uHotC: { value: new THREE.Color(3, 1.3, 0.25) },
  }
  private spinner = new THREE.Group()
  constructor(count: number) {
    const straw = new THREE.CylinderGeometry(0.5, 0.5, 1, 4, 7, true); straw.translate(0, 0.5, 0)
    const g = new THREE.InstancedBufferGeometry(); g.index = straw.index; g.setAttribute('position', straw.getAttribute('position')); g.instanceCount = count
    const s = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) s.set([i * 2.39996 + rnd(-0.1, 0.1), Math.sqrt((i + 0.5) / count), rnd(0.88, 1.08), rnd()], i * 4)
    g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4))
    const m = new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: `
        attribute vec4 aS; uniform float uSpin, uFlare, uLag; varying vec3 vN, vV; varying float vS, vR, vU;
        vec3 way(float s){
          float R = mix(0.62, 1.9, uFlare), rad = aS.y * mix(0.19, R, pow(s, mix(1.15, 1.7, uFlare)));
          float a = aS.x + uSpin - uLag * s * s * (0.6 + 0.8 * aS.w);
          float y = ${TIE.toFixed(2)} - ${TIE.toFixed(2)} * aS.z * (s * mix(1.0, 0.98, uFlare) - 0.12 * uFlare * aS.y * s * s * s);
          return vec3(cos(a) * rad, y, sin(a) * rad);
        }
        void main(){
          float s = position.y; vec3 c = way(s), t = normalize(way(s + 0.04) - c), r = normalize(vec3(c.x, 0.001, c.z)), b = normalize(cross(t, r)); r = cross(b, t);
          vec2 q = position.xz * 2.0; float w = mix(0.03, 0.011, s) * (0.8 + 0.5 * aS.w);
          vec3 n = r * q.x + b * q.y; vec4 mv = modelViewMatrix * vec4(c + n * w, 1.0);
          vN = normalize(normalMatrix * n); vV = -mv.xyz; vS = s; vR = aS.w; vU = aS.y; gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uHot; uniform vec3 uHotC; varying vec3 vN, vV; varying float vS, vR, vU;
        void main(){
          vec3 n = normalize(vN), v = normalize(vV); float l = max(0.0, dot(n, normalize(vec3(-0.35, 0.8, 0.5)))), rim = 1.0 - min(1.0, abs(dot(n, v))); rim *= rim;
          vec3 c = mix(vec3(0.50, 0.24, 0.055), vec3(0.95, 0.62, 0.20), vR * 0.7 + vS * 0.3);
          c *= (0.16 + 1.15 * l + 0.5 * rim) * mix(0.45, 1.0, smoothstep(0.1, 0.8, vU)) * mix(0.55, 1.0, smoothstep(0.0, 0.3, vS));
          c += uHotC * uHot * pow(max(vS, 0.0), 5.0) * (0.35 + 0.9 * vR);
          gl_FragColor = vec4(c, 1.0);
        }`,
    })
    const straws = new THREE.Mesh(g, m); straws.frustumCulled = false
    // Bindung und Stiel als eine gedrechselte Form, Farben nach Art der bemalten Karren
    const RED = 0xa81c12, YEL = 0xf0b32c, BLU = 0x1d4fa0, GRN = 0x24703c, CRM = 0xf4e6c6, WOOD = 0x6d3f1c
    const rows: [number, number, number][] = [
      [0.30, 1.72, RED], [0.33, 1.78, RED], [0.30, 1.86, RED], [0.27, 1.88, YEL], [0.31, 1.94, YEL], [0.27, 2.0, YEL], [0.25, 2.02, RED], [0.27, 2.08, RED], [0.2, 2.16, RED],
      [0.105, 2.24, CRM], [0.105, 2.42, CRM], [0.14, 2.44, BLU], [0.14, 2.52, BLU], [0.105, 2.54, YEL], [0.1, 2.8, YEL], [0.13, 2.82, GRN], [0.13, 2.9, GRN], [0.1, 2.92, CRM], [0.095, 3.2, CRM],
      [0.12, 3.22, RED], [0.12, 3.3, RED], [0.09, 3.32, WOOD], [0.085, 4.5, WOOD], [0.12, 4.52, RED], [0.12, 4.6, RED], [0.085, 4.62, YEL], [0.13, 4.72, YEL], [0.12, 4.82, YEL], [0.001, 4.88, YEL],
    ]
    const lathe = new THREE.LatheGeometry(rows.map(([r, y]) => new THREE.Vector2(r, y)), 14), n = lathe.getAttribute('position').count, col = new Float32Array(n * 3), c = new THREE.Color()
    for (let i = 0; i < n; i++) { c.set(rows[i % rows.length]![2]); col.set([c.r, c.g, c.b], i * 3) }
    lathe.setAttribute('color', new THREE.BufferAttribute(col, 3))
    const stick = new THREE.Mesh(lathe, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0 })); stick.frustumCulled = false
    this.spinner.add(stick); this.group.add(straws, this.spinner); this.group.visible = false
    straw.dispose()
  }
  /** Drehwinkel um die eigene Achse */
  spin(a: number) { this.u.uSpin.value = a; this.spinner.rotation.y = -a }
  reset() { this.group.visible = false; this.group.position.set(0, 0, 0); this.group.rotation.set(0, 0, 0); this.group.scale.setScalar(1); this.u.uFlare.value = this.u.uLag.value = this.u.uHot.value = 0; this.spin(0) }
}
