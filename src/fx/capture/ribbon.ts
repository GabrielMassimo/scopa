import * as THREE from 'three'
import type { Fx } from '../context.ts'

// Ein Material für alle Bänder, bleibt bestehen: So wird es nur einmal übersetzt. Farbe und Stärke stecken in den Ecken.
const MAT = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: `attribute vec4 aColor; attribute float aSide; varying vec4 vC; varying float vS;
    void main(){ vC = aColor; vS = aSide; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `varying vec4 vC; varying float vS;
    void main(){ float y = abs(vS); float core = smoothstep(0.34, 0.12, y), halo = pow(max(0.0, 1.0 - y), 2.2) * 0.42;
      float a = (core * 0.85 + halo) * vC.a; if (a < 0.003) discard; gl_FragColor = vec4(mix(vC.rgb, vC.rgb * 1.5 + 0.12, core * vC.a), a); }`,
})
// Festes Goldband mit Lichtkante, für helle Kartengründe, auf denen reines Licht unsichtbar bliebe
const SATIN = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: MAT.vertexShader,
  fragmentShader: `varying vec4 vC; varying float vS;
    void main(){ float y = abs(vS); float edge = smoothstep(1.0, 0.86, y); float sheen = exp(-(vS + 0.25) * (vS + 0.25) * 8.65);
      vec3 c = vC.rgb * (0.42 + 0.75 * sheen) + vec3(1.0, 0.85, 0.5) * sheen * 0.18; c *= 1.0 - 0.45 * smoothstep(0.6, 0.72, y) * smoothstep(0.86, 0.74, y);
      gl_FragColor = vec4(c, edge * vC.a); }`,
})
const tan = new THREE.Vector3(), view = new THREE.Vector3(), side = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3()

/** Leuchtendes Band aus frei gesetzten Punkten, immer zur Kamera gedreht. Für Schweife und den Lichtfaden. */
export class Ribbon {
  readonly points: THREE.Vector3[]
  private fx: Pick<Fx, 'stage'>
  private mesh: THREE.Mesh
  private pos: THREE.BufferAttribute
  private col: THREE.BufferAttribute
  private color: THREE.Color
  constructor(fx: Pick<Fx, 'stage'>, color: THREE.Color, n = 26, satin = false) {
    this.fx = fx; this.color = color
    this.points = Array.from({ length: n }, () => new THREE.Vector3())
    const g = new THREE.BufferGeometry(), sides = new Float32Array(n * 2), idx: number[] = []
    for (let i = 0; i < n; i++) { sides[i * 2] = -1; sides[i * 2 + 1] = 1; if (i) { const q = i * 2; idx.push(q - 2, q - 1, q, q - 1, q + 1, q) } }
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 6), 3); this.col = new THREE.BufferAttribute(new Float32Array(n * 8), 4)
    this.pos.usage = this.col.usage = THREE.DynamicDrawUsage
    g.setAttribute('position', this.pos); g.setAttribute('aColor', this.col); g.setAttribute('aSide', new THREE.BufferAttribute(sides, 1)); g.setIndex(idx)
    this.mesh = new THREE.Mesh(g, satin ? SATIN : MAT); this.mesh.frustumCulled = false; this.mesh.renderOrder = 18; this.mesh.visible = false
    fx.stage.scene.add(this.mesh)
  }
  /** Nach dem Setzen von `points` aufrufen. `width`, `alpha` und Helligkeit `shine` je Stelle 0..1 entlang des Bandes */
  update(width: (k: number) => number, alpha: (k: number) => number, shine: (k: number) => number = () => 1) {
    const p = this.points, n = p.length, eye = this.fx.stage.rig.camera.position, { r, g, b: bl } = this.color
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1), at = p[i]!, w = width(k) / 2, al = alpha(k), sh = shine(k)
      tan.subVectors(p[Math.min(n - 1, i + 1)]!, p[Math.max(0, i - 1)]!); view.subVectors(eye, at)
      side.crossVectors(tan, view)
      if (side.lengthSq() < 1e-10) side.set(1, 0, 0)
      side.normalize().multiplyScalar(w)
      a.subVectors(at, side); b.addVectors(at, side)
      this.pos.setXYZ(i * 2, a.x, a.y, a.z); this.pos.setXYZ(i * 2 + 1, b.x, b.y, b.z)
      this.col.setXYZW(i * 2, r * sh, g * sh, bl * sh, al); this.col.setXYZW(i * 2 + 1, r * sh, g * sh, bl * sh, al)
    }
    this.pos.needsUpdate = this.col.needsUpdate = true; this.mesh.visible = true
  }
  hide() { this.mesh.visible = false }
  dispose() { this.fx.stage.scene.remove(this.mesh); this.mesh.geometry.dispose() }
}
