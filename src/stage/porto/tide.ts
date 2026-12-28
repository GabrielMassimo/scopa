import * as THREE from 'three'
import { inOutSine } from '../../core/ease.ts'
import { clamp, lerp } from '../../core/util.ts'
import { framing, STONE_R } from '../camera.ts'
import { KEEP, VALUE_NOISE } from '../salon/pictures.ts'

/** Gemalte Welle: Sie schwappt über die hintere Tischkante, läuft unter den Karten hindurch nach vorn und zieht sich hinterher. */
export class Tide {
  readonly mesh: THREE.Mesh
  private age = -1
  private life = 1
  private far = 6
  private edge = -2
  private u = { uFront: { value: 0 }, uBack: { value: 0 }, uEdge: { value: -2 }, uTime: { value: 0 }, uTone: { value: 1 } }
  constructor() {
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: `varying vec2 vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `
        uniform float uFront, uBack, uEdge, uTime, uTone; varying vec2 vP; ${KEEP}${VALUE_NOISE}
        // Zungen wie vom Plakatmaler: große Bögen nach vorn, spitze Kerben dazwischen
        float tongues(float x, float s){ return 0.46 * abs(sin(x * 1.05 + s)) + 0.20 * abs(sin(x * 2.3 + s * 2.0 + 0.6)) + 0.16 * sNoise(vec2(x * 1.7, s + uTime * 0.7)); }
        void main(){
          vec2 p = vP; if (length(p - vec2(0.0, uEdge + ${STONE_R.toFixed(1)})) > ${(STONE_R - 0.08).toFixed(2)}) discard;
          float px = 0.7 * (length(dFdx(p)) + length(dFdy(p))), front = uFront + tongues(p.x, 0.4) - p.y, back = p.y - uBack - 0.8 * tongues(p.x + 3.0, 1.7);
          float inside = min(front, back); if (inside < 0.0) discard;
          vec3 ink = vec3(0.012, 0.026, 0.055), foam = vec3(0.78, 0.90, 0.82), shade = vec3(0.36, 0.66, 0.66), sea = vec3(0.022, 0.30, 0.33), deep = vec3(0.010, 0.15, 0.21);
          // Schaumkrone mit unruhigem Innenrand, dahinter lösen sich Fetzen
          float n = sNoise(p * vec2(3.1, 4.3) + vec2(0.0, -uTime * 1.3)), crest = 0.20 + 0.34 * n - front, tail = 0.05 + 0.12 * n - back;
          float web = abs(sFbm(p * vec2(1.5, 2.1) + vec2(uTime * 0.12, -uTime * 0.55)) - 0.5), lace = 0.022 * (1.0 - smoothstep(0.5, 2.6, front)) - web;
          float run = smoothstep(0.0, 2.8, front); vec3 c = mix(sea, deep, step(0.5, run + 0.35 * (n - 0.5))); float a = mix(0.92, 0.62, run);
          float wet = max(max(crest, tail), lace); c = mix(c, ink, smoothstep(-0.034 - px, -0.034 + px, wet)); c = mix(c, foam, smoothstep(-px, px, wet)); a = mix(a, 1.0, smoothstep(-0.034 - px, -0.034 + px, wet));
          c = mix(c, shade, smoothstep(-px, px, crest) * step(0.5, fract(front * 7.0 + n * 1.5)) * smoothstep(0.10, 0.2, front) * 0.7);
          float line = 1.0 - smoothstep(0.045 - px, 0.045 + px, inside); c = mix(c, ink, line); a = mix(a, 1.0, line) * smoothstep(0.0, px, inside);
          gl_FragColor = vec4(keepPaint(c * uTone), a);
        }`,
    })
    const geo = new THREE.PlaneGeometry(26, 14); geo.rotateX(-Math.PI / 2)
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.position.y = 0.006; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = -650; this.mesh.name = 'welle'
  }
  layout(aspect: number) { this.edge = framing(aspect).edgeZ; this.u.uEdge.value = this.edge; this.far = aspect > 0.95 ? 4.4 : 5.6; this.mesh.position.z = this.edge + 5 }
  /** Einmal über den Tisch, `seconds` vom ersten Schaum bis zum letzten */
  start(seconds: number) { this.age = 0; this.life = Math.max(0.5, seconds); this.mesh.visible = true }
  update(dt: number, time: number, level: number) {
    if (this.age < 0) return
    this.age += dt / this.life; const t = this.age
    if (t >= 1) { this.age = -1; this.mesh.visible = false; return }
    this.u.uTime.value = time % 100; this.u.uTone.value = 0.34 + 0.66 * Math.min(1, level)
    this.u.uFront.value = lerp(this.edge - 0.9, this.far, Math.sin(clamp(t / 0.62) * Math.PI / 2)); this.u.uBack.value = lerp(this.edge - 0.9, this.far + 0.9, inOutSine(clamp((t - 0.36) / 0.64)))
  }
}
