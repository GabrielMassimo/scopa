import * as THREE from 'three'
import type { Spot } from '../../stage/salon/pictures.ts'
import { VALUE_NOISE } from '../../stage/salon/pictures.ts'
import type { World } from '../../stage/world.ts'

/** Brennende Lampen im Bildraum, so weit darüber beginnt der Rauch, in dieser Farbe */
export interface Smoke { lamps: Spot[]; lift: number; color: THREE.Color }
/** Die Lampe ist aus: Ein einzelner Rauchfaden steigt von ihr auf. */
export class Wisp {
  readonly group = new THREE.Group()
  readonly u = { uTime: { value: 0 }, uAmt: { value: 0 }, uRise: { value: 0 }, uC: { value: new THREE.Color() } }
  private smoke: Smoke
  constructor(smoke: Smoke) {
    this.smoke = smoke; this.u.uC.value.copy(smoke.color)
    const mat = new THREE.ShaderMaterial({
      // Wie der Gegner deckend einsortiert, damit er davor sitzt
      uniforms: this.u, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uTime, uAmt, uRise; uniform vec3 uC; varying vec2 vUv; ${VALUE_NOISE}
        void main(){ float h = vUv.y, sway = (sNoise(vec2(h * 2.6 - uTime * 0.5, 1.7)) - 0.5) * 0.75 * h + 0.06 * sin(h * 13.0 - uTime * 2.6) * h, x = vUv.x - 0.5 - sway, w = 0.018 + 0.03 * h * h;
          float d = abs(x) - w * (0.6 + 0.8 * sNoise(vec2(h * 7.0 - uTime * 0.9, 4.0))), a = fwidth(x); float k = (1.0 - smoothstep(-a, a, d)) * smoothstep(uRise, uRise - 0.12, h) * (1.0 - smoothstep(0.55, 1.0, h)); if (k < 0.01) discard;
          gl_FragColor = vec4(uC, k * uAmt * 0.8); }`,
    })
    for (let i = 0; i < Math.min(3, smoke.lamps.length); i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(110, 250).translate(0, 125, 0), mat); m.frustumCulled = false; m.renderOrder = -845; this.group.add(m) }
    this.group.visible = false
  }
  place(world: World, sheet: THREE.Quaternion) {
    const unit = world.spot(0, 0).distanceTo(world.spot(1, 0))
    this.group.children.forEach((m, i) => { const [x, y] = this.smoke.lamps[i]!; m.position.copy(world.spot(x, y - this.smoke.lift)); m.quaternion.copy(sheet); m.scale.setScalar(unit) })
  }
}
