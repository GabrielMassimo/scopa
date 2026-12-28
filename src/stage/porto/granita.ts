import * as THREE from 'three'
import { Layout } from '../../cards/layout.ts'
import { reducedMotion, rnd } from '../../core/util.ts'
import { KEEP, picture } from '../salon/pictures.ts'
import type { Stage } from '../stage.ts'
import { Hop, Spring } from '../table/spring.ts'
import { HARBOUR } from './spots.ts'

const FLAT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
const PAINT = `uniform sampler2D tPic; uniform float uLevel; varying vec2 vUv; ${KEEP}
  void main(){ vec4 c = texture2D(tPic, vUv); if (c.a < 0.01) discard; gl_FragColor = vec4(keepPaint(mix(c.rgb * vec3(0.10, 0.13, 0.22), c.rgb, clamp(uLevel, 0.0, 1.0))), c.a); }`

/** Majolikateller mit Zitronengranita. Bebt der Tisch, wackelt der Teller, der Löffel hüpft. */
export class Granita {
  readonly group = new THREE.Group()
  readonly ready: Promise<unknown>
  private layout = new Layout()
  private plate: THREE.Mesh
  private spoon: THREE.Mesh
  private turn = new Spring(24, 3.2)
  private slip = new Spring(30, 4)
  private hop = new Hop(9, 0.42)
  private spin = new Spring(17, 2.6)
  private uLevel = { value: 1 }
  constructor(stage: Stage) {
    const plate = picture(stage.renderer, 'porto/gedeck.webp', { must: true }), spoon = picture(stage.renderer, 'espresso-loeffel.webp'), S = HARBOUR.spoon
    this.ready = Promise.all([plate.ready, spoon.ready])
    const mix = { transparent: true, depthWrite: false } as const, flat = new THREE.PlaneGeometry(1, 1); flat.rotateX(-Math.PI / 2)
    const paint = (t: THREE.Texture) => new THREE.ShaderMaterial({ ...mix, uniforms: { tPic: { value: t }, uLevel: this.uLevel }, vertexShader: FLAT, fragmentShader: PAINT })
    const shade = new THREE.Mesh(flat, new THREE.ShaderMaterial({ ...mix, uniforms: { uLevel: this.uLevel }, vertexShader: FLAT, fragmentShader: `uniform float uLevel; varying vec2 vUv;
      void main(){ float r = length((vUv - 0.5) * 2.0); gl_FragColor = vec4(0.012, 0.03, 0.04, 0.60 * (1.0 - smoothstep(0.76, 1.0, r)) * (0.35 + 0.65 * uLevel)); }` }))
    shade.scale.setScalar(1.12); shade.position.set(0.04, 0.002, 0.035); shade.renderOrder = 1
    this.plate = new THREE.Mesh(flat, paint(plate.tex)); this.plate.position.y = 0.004; this.plate.renderOrder = 2
    this.spoon = new THREE.Mesh(flat.clone().translate(0.5 - S.pivot[0], 0, 0.5 - S.pivot[1]), paint(spoon.tex)); this.spoon.scale.setScalar(S.size); this.spoon.renderOrder = 3
    this.group.add(shade, this.plate, this.spoon)
  }
  place(aspect: number) { this.layout.aspect = aspect; this.group.position.copy(this.layout.espresso); this.group.scale.setScalar(this.layout.espressoSize) }
  jolt(at: THREE.Vector3, power: number) {
    if (reducedMotion()) return
    const near = power / (1 + 0.12 * at.distanceTo(this.group.position)), side = rnd() < 0.5 ? -1 : 1
    if (near < 0.12) return
    this.turn.v += side * near * 1.3; this.slip.v += -side * near * 0.7; this.spin.v += rnd(-1, 1) * near * 3.4; this.hop.kick(0.5 + near * 1.6)
  }
  update(dt: number, level: number) {
    const n = Math.max(1, Math.ceil(dt * 90)), S = HARBOUR.spoon; for (let i = 0; i < n; i++) { this.turn.step(dt / n); this.slip.step(dt / n); this.spin.step(dt / n); this.hop.step(dt / n) }
    this.uLevel.value = level; this.plate.rotation.y = this.turn.x * 0.5; this.plate.position.x = this.slip.x * 0.12
    this.spoon.position.set(S.at[0] - 0.5 + this.slip.x * 0.2, 0.006 + this.hop.y * 0.5, S.at[1] - 0.5); this.spoon.rotation.y = S.turn + this.turn.x * 0.5 + this.spin.x
  }
}
