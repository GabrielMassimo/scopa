import * as THREE from 'three'
import info from '../../assets/salon/raum.json'
import { Layout } from '../../cards/layout.ts'
import { reducedMotion, rnd } from '../../core/util.ts'
import type { RoomInfo } from '../salon/pictures.ts'
import { KEEP, picture, VALUE_NOISE } from '../salon/pictures.ts'
import { framing } from '../camera.ts'
import type { Stage } from '../stage.ts'
import { Hop, Spring } from './spring.ts'

const I = (info as unknown as RoomInfo).espresso
const FLAT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'

/** Der gemalte Espresso liegt als Bild auf dem Tisch, im Café wie am Hafen. Bebt der Tisch, wackelt die Tasse, der Löffel hüpft und der Kaffee schlägt Ringe. */
export class Espresso {
  readonly group = new THREE.Group()
  readonly ready: Promise<unknown>
  private layout = new Layout()
  private spoon: THREE.Mesh
  private cup: THREE.Mesh
  private steam: THREE.Mesh
  private turn = new Spring(26, 3.4)
  private slip = new Spring(31, 4)
  private hop = new Hop(9, 0.42)
  private spin = new Spring(17, 2.6)
  private stir = 0
  private u = { tCup: { value: null as THREE.Texture | null }, uCoffee: { value: new THREE.Vector4(...I.kaffee) }, uTime: { value: 0 }, uStir: { value: 0 }, uLevel: { value: 1 } }
  /** `shadow`: Farbe des Schattens auf diesem Tisch */
  constructor(stage: Stage, shadow = new THREE.Color(0.10, 0.045, 0.015)) {
    const cup = picture(stage.renderer, 'espresso.webp', { must: true }), spoon = picture(stage.renderer, 'espresso-loeffel.webp')
    this.ready = Promise.all([cup.ready, spoon.ready]); this.u.tCup.value = cup.tex
    const mix = { transparent: true, depthWrite: false } as const, flat = new THREE.PlaneGeometry(1, 1); flat.rotateX(-Math.PI / 2)
    const shade = new THREE.Mesh(flat, new THREE.ShaderMaterial({ ...mix, uniforms: { uLevel: this.u.uLevel, uShadow: { value: shadow } }, vertexShader: FLAT, fragmentShader: `uniform float uLevel; uniform vec3 uShadow; varying vec2 vUv;
      void main(){ float r = length((vUv - 0.5) * 2.0); gl_FragColor = vec4(uShadow, 0.62 * (1.0 - smoothstep(0.66, 1.0, r)) * (0.35 + 0.65 * uLevel)); }` }))
    shade.scale.setScalar(1.22); shade.position.set(0.045, 0.002, 0.03); shade.renderOrder = 1
    this.cup = new THREE.Mesh(flat, new THREE.ShaderMaterial({ ...mix, uniforms: this.u, vertexShader: FLAT, fragmentShader: `
      uniform sampler2D tCup; uniform vec4 uCoffee; uniform float uTime, uStir, uLevel; varying vec2 vUv; ${KEEP}
      void main(){
        vec2 uv = vUv, d = vec2(vUv.x, 1.0 - vUv.y) - uCoffee.xy; d /= uCoffee.zw; float r = length(d);
        if (r < 1.0) { float k = (1.0 - r * r) * uStir; uv += normalize(d + 1e-4) * vec2(1.0, -1.0) * uCoffee.zw * 0.16 * k * sin(r * 17.0 - uTime * 21.0) + vec2(sin(uTime * 0.7), cos(uTime * 0.9)) * 0.0012 * (1.0 - r); }
        vec4 c = texture2D(tCup, uv); if (c.a < 0.01) discard;
        gl_FragColor = vec4(keepPaint(mix(c.rgb * vec3(0.10, 0.12, 0.20), c.rgb, clamp(uLevel, 0.0, 1.0))), c.a); }` }))
    // Tasse, Löffel und Dampf bleiben unter 2: Ab dort malen die Wogen der Scopa, sie begraben alles drei miteinander
    this.cup.position.y = 0.004; this.cup.renderOrder = 1.9
    this.spoon = new THREE.Mesh(flat.clone().translate(0.5 - I.loeffel[0], 0, 0.5 - I.loeffel[1]), new THREE.ShaderMaterial({ ...mix, uniforms: { tSpoon: { value: spoon.tex }, uLevel: this.u.uLevel }, vertexShader: FLAT, fragmentShader: `
      uniform sampler2D tSpoon; uniform float uLevel; varying vec2 vUv; ${KEEP}
      void main(){ vec4 c = texture2D(tSpoon, vUv); if (c.a < 0.01) discard; gl_FragColor = vec4(keepPaint(mix(c.rgb * vec3(0.10, 0.12, 0.20), c.rgb, clamp(uLevel, 0.0, 1.0))), c.a); }` }))
    this.spoon.renderOrder = 1.92
    this.steam = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.95).translate(0, 0.42, 0), new THREE.ShaderMaterial({ ...mix, uniforms: this.u, vertexShader: FLAT, fragmentShader: `
      uniform float uTime, uLevel; varying vec2 vUv; ${VALUE_NOISE}
      void main(){
        vec2 p = vUv; float h = p.y; p.x += (sNoise(vec2(h * 2.3 - uTime * 0.32, uTime * 0.11)) - 0.5) * 0.55 * h;
        float a = 0.0; for (int i = 0; i < 2; i++) { float s = float(i), x = p.x - 0.42 - 0.17 * s - 0.07 * sin(h * 5.0 + uTime * 0.6 + s * 2.4); float w = 0.025 + 0.085 * h; a += exp(-x * x / (w * w)) * (0.55 + 0.45 * sNoise(vec2(s * 5.0, h * 3.4 - uTime * 0.7))); }
        a *= smoothstep(0.02, 0.2, h) * (1.0 - smoothstep(0.42, 0.98, h)); gl_FragColor = vec4(vec3(1.0, 0.95, 0.86) * (0.3 + 0.7 * uLevel), a * 0.34); }` }))
    this.steam.renderOrder = 1.94
    this.group.add(shade, this.cup, this.spoon, this.steam)
  }
  place(aspect: number) {
    this.layout.aspect = aspect; const e = this.layout.espresso
    this.group.position.copy(e); this.group.scale.setScalar(this.layout.espressoSize)
    const k = I.kaffee; this.steam.position.set(k[0] - 0.5, 0.02, k[1] - 0.5); this.steam.rotation.x = -framing(aspect).pitch * 0.6
  }
  jolt(at: THREE.Vector3, power: number) {
    if (reducedMotion()) return
    const near = power / (1 + 0.12 * at.distanceTo(this.group.position)), side = rnd() < 0.5 ? -1 : 1
    this.stir = Math.min(1, this.stir + near * 1.3)
    if (near < 0.12) return
    this.turn.v += side * near * 1.5; this.slip.v += -side * near * 0.7; this.spin.v += rnd(-1, 1) * near * 3.4; this.hop.kick(0.5 + near * 1.6)
  }
  update(dt: number, time: number, level: number) {
    const n = Math.max(1, Math.ceil(dt * 90)); for (let i = 0; i < n; i++) { this.turn.step(dt / n); this.slip.step(dt / n); this.spin.step(dt / n); this.hop.step(dt / n) }
    this.stir *= Math.exp(-dt * 1.5); if (this.stir < 0.003) this.stir = 0
    this.u.uTime.value = time % 600; this.u.uStir.value = this.stir; this.u.uLevel.value = level
    this.cup.rotation.y = this.turn.x * 0.5; this.cup.position.x = this.slip.x * 0.12
    const s = this.spoon; s.position.set(I.loeffel[0] - 0.5 + this.slip.x * 0.2, 0.006 + this.hop.y * 0.5, I.loeffel[1] - 0.5); s.rotation.y = this.turn.x * 0.5 + this.spin.x
  }
}
