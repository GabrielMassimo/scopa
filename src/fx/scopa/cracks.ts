import * as THREE from 'three'
import { makeRandom } from '../../core/util.ts'
import { KEEP } from '../../stage/salon/pictures.ts'
import { STONE_R } from '../../stage/table/marble.ts'
import { INK, LAVA, OCHRE, TAU } from './paint.ts'

/** Lage (z) der fernen Tischkante. Dahinter ist kein Marmor, der reißen könnte */
export const rim = { value: 0 }

/** Netz verzweigter Zickzack-Bänder vom Aufschlag nach außen. aD: Weg vom Aufschlag, Seite -1..1, Verlauf 0..1 im Ast */
function web(seed: number, arms: number, length: number, width: number, depth: number) {
  const r = makeRandom(seed), pos: number[] = [], data: number[] = [], idx: number[] = [], rr = (a: number, b: number) => a + (b - a) * r()
  const branch = (x: number, z: number, dir: number, len: number, w: number, d0: number, left: number) => {
    const steps = Math.max(3, Math.round(len / (0.09 * length))); let base = -1, d = d0, ang = dir + rr(-0.3, 0.3), kink = r() < 0.5 ? 1 : -1
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, ww = i === steps ? 0 : w * (1 - t) ** 0.7 * rr(0.6, 1.25), nx = -Math.sin(ang), nz = Math.cos(ang), here = pos.length / 3
      pos.push(x + nx * ww, 0, z + nz * ww, x - nx * ww, 0, z - nz * ww); data.push(d, 1, d, -1)
      if (base >= 0) idx.push(base, base + 1, here, base + 1, here + 1, here)
      base = here; if (i === steps) break
      if (left > 0 && i > 0 && r() < 0.42) branch(x, z, ang + kink * rr(0.5, 1.0), len * rr(0.25, 0.5), w * 0.6 * (1 - t) ** 0.6, d, left - 1)
      // Kantig wie mit der Feder gezogen: abwechselnd nach links und rechts
      kink = -kink; ang = dir + kink * rr(0.12, 0.62)
      const st = (len / steps) * rr(0.55, 1.45); x += Math.cos(ang) * st; z += Math.sin(ang) * st; d += st
    }
  }
  for (let i = 0; i < arms; i++) branch(0, 0, (i / arms) * TAU + rr(-0.22, 0.22), length * rr(0.55, 1), width * rr(0.6, 1), 0, depth)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(data, 2)); g.setIndex(idx)
  return g
}

/** Gezeichnete Risse im Marmor: Tuscherand, darin Lava, in der Mitte Ocker. Sie reißen auf, kühlen ab und schließen sich. */
export class Crack {
  readonly mesh: THREE.Mesh
  readonly u = { /** wie weit gerissen, Welt */ uOpen: { value: 0 }, /** Breite 0..1 */ uWide: { value: 1 }, /** Glut 0..1 */ uGlow: { value: 1 }, uInk: { value: INK }, uLava: { value: LAVA }, uCore: { value: OCHRE }, uRim: rim }
  constructor(geometry: THREE.BufferGeometry) {
    this.mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      // Deckend einsortiert, gleich nach dem Marmor: Tasse, Gegner und Karten liegen darüber
      uniforms: this.u, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec2 aD; varying vec2 vD, vAt; void main(){ vD = aD; vec4 w = modelMatrix * vec4(position, 1.0); vAt = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float uOpen, uWide, uGlow, uRim; uniform vec3 uInk, uLava, uCore; varying vec2 vD, vAt; ${KEEP}
        void main(){ if (length(vAt - vec2(0.0, uRim + ${STONE_R.toFixed(1)})) > ${(STONE_R - 0.05).toFixed(2)}) discard;
          float w = uWide * clamp((uOpen - vD.x) / 0.7, 0.0, 1.0); if (w <= 0.02) discard;
          float e = abs(vD.y) / w, a = fwidth(e) * 0.75, heat = uGlow * (1.0 - smoothstep(0.55, 1.0, vD.x / max(uOpen, 0.01)) * (1.0 - uGlow));
          vec3 c = mix(uInk, uLava * mix(0.35, 1.0, heat), (1.0 - smoothstep(0.62 - a, 0.62 + a, e)) * step(0.04, heat)); c = mix(c, uCore * 1.15, 1.0 - smoothstep(0.30 * heat - a, 0.30 * heat + a, e));
          gl_FragColor = vec4(keepPaint(c), 1.0 - smoothstep(1.0 - a, 1.0 + a, e)); }`,
    }))
    this.mesh.position.y = 0.0035; this.mesh.frustumCulled = false; this.mesh.renderOrder = -880; this.mesh.visible = false
  }
  put(x: number, z: number, turn: number, size = 1) { const m = this.mesh; m.position.set(x, 0.0035, z); m.rotation.y = turn; m.scale.set(size, 1, size); m.visible = true; this.u.uWide.value = 1; this.u.uGlow.value = 1; this.u.uOpen.value = 0 }
  reset() { this.mesh.visible = false; this.u.uOpen.value = 0 }
}
export const bigWeb = () => web(1893, 11, 4.6, 0.085, 2)
export const smallWeb = () => web(77, 5, 1.05, 0.06, 1)
