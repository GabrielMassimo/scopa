import * as THREE from 'three'
import { clamp, lerp, reducedMotion, rnd, smooth } from '../../core/util.ts'
import type { Stage } from '../stage.ts'
import { Spring } from './spring.ts'

/** Ort des Schirms (Unterkante). Liegt hinter der oberen Bildkante des Spielblicks und verdeckt dort nichts */
const RIM = new THREE.Vector3(0, 7.7, -4)
const PIVOT_Y = 16.5
const V2 = (x: number, y: number) => new THREE.Vector2(x, y)

/** Messinglampe mit grünem Emailschirm, Lichtkegel mit Zigarrenrauch, Pendeln und Dimmen */
export class Lamp {
  /** Hängt am Drehpunkt unter der Decke */
  readonly group = new THREE.Group()
  /** 1 = volles Licht, 0 = fast dunkel */
  level = 1
  private from = 1
  private to = 1
  private left = 0
  private dur = 1
  private stage: Stage
  private base: { lamp: number; moon: number; fill: number; env: number; pos: THREE.Vector3 }
  private swingX = new Spring(2.15, 0.3)
  private swingZ = new Spring(2.05, 0.28)
  private inner: THREE.MeshBasicMaterial
  private bulb: THREE.MeshBasicMaterial
  private cone: THREE.Mesh
  private u: Record<string, THREE.IUniform>
  private glow = new THREE.Color(1, 0.7, 0.4)

  constructor(stage: Stage, noise: THREE.Texture) {
    this.stage = stage
    const { lamp, moon, fill } = stage
    this.base = { lamp: lamp.intensity, moon: moon.intensity, fill: fill.intensity, env: stage.scene.environmentIntensity, pos: lamp.position.clone() }
    const enamel = new THREE.MeshStandardMaterial({ color: 0x174031, roughness: 0.2, envMapIntensity: 4 })
    const brass = new THREE.MeshStandardMaterial({ color: 0xb98a3e, metalness: 1, roughness: 0.3, envMapIntensity: 4 })
    this.inner = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })
    this.bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.6, 3.2, 1.75) })
    const shade = [V2(0.2, 1.02), V2(0.36, 1.0), V2(0.47, 0.9), V2(0.62, 0.76), V2(0.98, 0.5), V2(1.4, 0.22), V2(1.6, 0.05), V2(1.63, 0)]
    const hull = new THREE.LatheGeometry(new THREE.SplineCurve([...shade].reverse()).getPoints(36), 64)
    // Innen weißes Email: oben an der Birne gleißend, zum Rand hin sattes Bernstein
    const at = hull.getAttribute('position'), tone = new Float32Array(at.count * 3), near = new THREE.Color(1.0, 0.72, 0.38), far = new THREE.Color(0.34, 0.165, 0.055), c = new THREE.Color()
    for (let i = 0; i < at.count; i++) { c.lerpColors(near, far, Math.min(1, Math.hypot(at.getX(i), at.getZ(i)) / 1.63) ** 0.8); tone.set([c.r, c.g, c.b], i * 3) }
    hull.setAttribute('color', new THREE.BufferAttribute(tone, 3))
    const parts = new THREE.Group(); parts.position.set(0, RIM.y - PIVOT_Y, 0)
    const neck = new THREE.LatheGeometry([V2(0, 0.98), V2(0.27, 0.98), V2(0.28, 1.06), V2(0.2, 1.1), V2(0.17, 1.3), V2(0.21, 1.34), V2(0.21, 1.4), V2(0.12, 1.47), V2(0.06, 1.62), V2(0, 1.64)], 32)
    const ring = new THREE.TorusGeometry(1.625, 0.036, 10, 72); ring.rotateX(Math.PI / 2)
    const cord = new THREE.CylinderGeometry(0.022, 0.022, PIVOT_Y - RIM.y - 1.6, 8); cord.translate(0, 1.6 + (PIVOT_Y - RIM.y - 1.6) / 2, 0)
    const bulb = new THREE.SphereGeometry(0.23, 20, 14); bulb.translate(0, 0.3, 0)
    // Der Schirm wirft selbst keinen Schatten: Das Spiellicht sitzt höher als das Modell
    parts.add(new THREE.Mesh(hull, enamel), new THREE.Mesh(hull, this.inner), new THREE.Mesh(neck, brass), new THREE.Mesh(ring, brass), new THREE.Mesh(cord, new THREE.MeshStandardMaterial({ color: 0x15110d, roughness: 0.8 })), new THREE.Mesh(bulb, this.bulb))
    this.group.position.set(RIM.x, PIVOT_Y, RIM.z); this.group.add(parts)

    this.u = { uNoise: { value: noise }, uTime: { value: 0 }, uFade: { value: 0 }, uColor: { value: this.glow } }
    const H = RIM.y - 0.05
    this.cone = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0).scale(11.4, H, 1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.u,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D uNoise; uniform float uTime, uFade; uniform vec3 uColor; varying vec2 vUv;
        void main(){
          float h = 1.0 - vUv.y, w = mix(1.5, 5.3, h); float x = (vUv.x - 0.5) * 11.4 / w;
          float beam = pow(max(0.0, 1.0 - x * x), 1.6) * mix(1.0, 0.22, sqrt(max(h, 0.0))) * smoothstep(0.0, 0.03, h) * (1.0 - smoothstep(0.72, 1.0, h));
          if (beam < 0.002) discard;
          // Schwaden: weiche, vom Luftzug verzogene Bänder, keine Muster
          vec2 p = vec2((vUv.x - 0.5) * 1.9, h * 1.1);
          vec2 bend = texture2D(uNoise, p * 0.21 + vec2(uTime * 0.005, uTime * 0.009)).rg - 0.5;
          float a = texture2D(uNoise, p * vec2(0.30, 0.62) + bend * 0.5 + vec2(-uTime * 0.006, uTime * 0.014)).r;
          float b = texture2D(uNoise, p * vec2(0.52, 1.25) + bend * 0.8 + vec2(uTime * 0.008, uTime * 0.02) + 0.3).r;
          float smoke = smoothstep(0.48, 0.92, a * 0.62 + b * 0.38); smoke *= smoke * 1.6;
          gl_FragColor = vec4(uColor * beam * (0.022 + 0.17 * smoke) * uFade, 1.0);
        }`,
    }))
    this.cone.position.y = RIM.y - PIVOT_Y; this.cone.renderOrder = 8; this.cone.frustumCulled = false
    this.group.add(this.cone)
  }
  /** Im Hochformat reicht das Menübild weiter hinauf, dort hängt sie etwas höher */
  layout(aspect: number) { this.group.position.y = PIVOT_Y + lerp(0.45, 0, smooth(0.6, 1.35, aspect)) }
  mood(level: number, dur: number) { this.from = this.level; this.to = clamp(level, 0, 1.5); this.dur = this.left = Math.max(1e-3, dur); if (dur <= 0) { this.level = this.to; this.left = 0 } }
  jolt(at: THREE.Vector3, power: number) {
    if (reducedMotion() || power < 0.12) return
    const l = Math.hypot(at.x, at.z + 0.4), a = l > 0.4 ? Math.atan2(at.z + 0.4, at.x) : rnd(0, Math.PI * 2), k = power * power * 0.2 + power * 0.05
    this.swingX.v += Math.sin(a) * k + rnd(-0.03, 0.03) * power; this.swingZ.v -= Math.cos(a) * k + rnd(-0.03, 0.03) * power
  }
  update(dt: number, time: number) {
    if (this.left > 0) { this.left = Math.max(0, this.left - dt); const t = 1 - this.left / this.dur; this.level = lerp(this.from, this.to, t * t * (3 - 2 * t)) }
    const n = Math.max(1, Math.ceil(dt * 60)); for (let i = 0; i < n; i++) { this.swingX.step(dt / n); this.swingZ.step(dt / n) }
    const { stage, base, level } = this, calm = reducedMotion() ? 0 : 1
    const ax = clamp(this.swingX.x, -0.16, 0.16) + Math.sin(time * 0.61) * 0.003 * calm, az = clamp(this.swingZ.x, -0.16, 0.16) + Math.sin(time * 0.47 + 1.3) * 0.004 * calm
    this.group.rotation.set(ax, 0, az)
    // Das Licht wandert mit, dadurch schwingen alle Schatten
    stage.lamp.position.set(base.pos.x + Math.sin(az) * 7, base.pos.y, base.pos.z - Math.sin(ax) * 7)
    // Über 1 nur wenig heller, sonst liefe das Kartenweiß ins Glühen
    const k = level > 1 ? 1 + (level - 1) * 0.2 : level
    stage.lamp.intensity = base.lamp * lerp(0.05, 1, k); stage.scene.environmentIntensity = base.env * lerp(0.35, 1, k)
    stage.moon.intensity = base.moon * lerp(0.55, 1, k); stage.fill.intensity = base.fill * lerp(0.3, 1, k)
    this.inner.color.setScalar(lerp(0.03, 1, level)); this.bulb.color.setRGB(4.6, 3.2, 1.75).multiplyScalar(lerp(0.06, 1, level))
    // Kegel und Rauch nur aus der tiefen Kamera, im Spielblick läge sonst ein Schleier auf den Karten
    const cam = stage.rig.camera, low = 1 - smooth(4.6, 8, cam.position.y)
    this.cone.visible = low > 0.01
    this.u.uFade!.value = low * level; this.u.uTime!.value = time % 1000
    this.cone.rotation.y = Math.atan2(cam.position.x - RIM.x, cam.position.z - RIM.z)
  }
}
