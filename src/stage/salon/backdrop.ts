import * as THREE from 'three'
import info from '../../assets/salon/raum.json'
import { reducedMotion } from '../../core/util.ts'
import { EDGE, KEEP, MIDDLE, picture, VALUE_NOISE, type RoomInfo } from './pictures.ts'

const I = info as unknown as RoomInfo
const box = (b: { x: number; y: number; w: number; h: number }) => new THREE.Vector4(b.x, b.y, b.w, b.h)
/** Netz im Bildraum: x nach rechts ab der Bildmitte, y nach oben ab der Tischkante */
export function sheet(x: number, y: number, w: number, h: number) {
  const g = new THREE.PlaneGeometry(w, h); g.translate(x + w / 2 - MIDDLE, EDGE - y - h / 2, 0); return g
}
export const SHEET_VERTEX = `varying vec2 vP; void main(){ vP = vec2(position.x + ${MIDDLE.toFixed(1)}, ${EDGE.toFixed(1)} - position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`

/** Das gemalte Café: Lampen flackern, Rauch zieht, der Ätna kann ausbrechen. */
export class Backdrop {
  readonly mesh: THREE.Mesh
  readonly ready: Promise<unknown>
  /** Stärke des Ausbruchs 0..1 und Schein im Raum */
  heat = 0
  private rise = 0
  private hold = 0
  readonly u
  constructor(renderer: THREE.WebGLRenderer) {
    const room = picture(renderer, 'raum.webp', { must: true }), glass = picture(renderer, 'scheiben.png', { data: true, must: true })
    this.ready = Promise.all([room.ready, glass.ready])
    this.u = {
      tRoom: { value: room.tex }, tGlass: { value: glass.tex }, uRoom: { value: box(I.raum) }, uGlass: { value: box(I.scheiben) }, uCrater: { value: new THREE.Vector2(...I.krater) },
      uLamps: { value: Array.from({ length: 3 }, (_, i) => new THREE.Vector2(...(I.lampen[i] ?? [-9999, -9999]))) }, uTime: { value: 0 }, uLevel: { value: 1 }, uHeat: { value: 0 },
    }
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, depthTest: false, depthWrite: false, vertexShader: SHEET_VERTEX,
      fragmentShader: `
        uniform sampler2D tRoom, tGlass; uniform vec4 uRoom, uGlass; uniform vec2 uCrater, uLamps[3]; uniform float uTime, uLevel, uHeat; varying vec2 vP; ${KEEP}${VALUE_NOISE}
        // pow() ist für negative Werte nicht festgelegt, auf manchen Geräten würde die Wand schwarz
        float sq(float x){ return x * x; }
        void main(){
          vec2 p = vP, g = (vP - uGlass.xy) / uGlass.zw; float glass = all(greaterThan(g, vec2(0.0))) && all(lessThan(g, vec2(1.0))) ? texture2D(tGlass, vec2(g.x, 1.0 - g.y)).r : 0.0;
          vec2 k = vP - uCrater; k.y = -k.y;
          // Rauchfahne zieht langsam
          float plume = glass * smoothstep(-2.0, 24.0, k.y) * smoothstep(-26.0, 0.0, k.x) * (1.0 - smoothstep(90.0, 130.0, k.x));
          if (plume > 0.0) p += plume * 5.0 * (vec2(sNoise(vP * 0.045 + vec2(-uTime * 0.16, uTime * 0.12)), sNoise(vP * 0.045 + vec2(7.0 - uTime * 0.13, uTime * 0.15))) - 0.5);
          vec2 uv = (p - uRoom.xy) / uRoom.zw; vec3 c = texture2D(tRoom, vec2(uv.x, 1.0 - uv.y)).rgb;
          c *= smoothstep(-0.002, 0.06, min(uv.x, 1.0 - uv.x)) * smoothstep(-0.002, 0.05, uv.y);
          // Lampen: Beim Dimmen erlischt zuerst ihr Schein, das Fenster bleibt
          float glow = 0.0; for (int i = 0; i < 3; i++) { vec2 d = (vP - uLamps[i]) * vec2(1.0, 0.8); glow += exp(-dot(d, d) / 26000.0); }
          glow = min(glow, 1.0); float flick = 1.0 + 0.035 * glow * (sNoise(vec2(uTime * 3.1, 2.0)) - 0.5);
          float lit = mix(uLevel, uLevel * uLevel, glow); vec3 night = c * vec3(0.10, 0.12, 0.20);
          c = mix(mix(night, c * 0.8, glass), c * flick, clamp(lit, 0.0, 1.0)) * (1.0 + 0.5 * max(uLevel - 1.0, 0.0));
          c = keepPaint(c);
          if (uHeat > 0.001) {
            float r = length(k), ang = atan(k.x, k.y), H = 30.0 + 125.0 * uHeat;
            vec3 hot = vec3(1.0, 0.24, 0.045), white = vec3(1.0, 0.72, 0.30);
            // Himmel und Rauch glühen auf
            c = mix(c, c * vec3(2.6, 0.9, 0.7) + hot * 0.10, glass * uHeat * (0.35 + 0.65 * exp(-r / 120.0)));
            c += glass * hot * uHeat * (1.5 * exp(-r / 34.0) + 0.42 * exp(-r / 110.0));
            // Fontäne: Bahnen aus Glut, die steigen und zurückfallen
            float wide = 0.20 + 0.34 * clamp(r / H, 0.0, 1.0), beam = exp(-sq(ang / wide));
            float n = sFbm(vec2(ang * 9.0, r * 0.055 - uTime * 4.2)), m = sNoise(vec2(ang * 26.0, r * 0.12 - uTime * 7.5));
            float jet = beam * smoothstep(0.36, 0.78, n + 0.32 * m) * (1.0 - smoothstep(0.55, 1.0, r / H)) * step(-3.0, k.y);
            c += glass * uHeat * jet * mix(white * 3.6, hot * 2.4, smoothstep(0.0, 0.75, r / H));
            // Brocken auf Wurfbahnen
            for (int i = 0; i < 9; i++) { float s = float(i), t = fract(uTime * (0.55 + 0.06 * s) + s * 0.37), a = (sHash(vec2(s, floor(uTime * (0.55 + 0.06 * s) + s * 0.37))) - 0.5) * 1.5;
              vec2 q = vec2(sin(a) * 120.0 * t, (cos(a) * 150.0 * t - 165.0 * t * t)) * (0.45 + 0.65 * uHeat); float d = length(k - q);
              c += glass * uHeat * (hot * 2.6 + white) * exp(-d * d / 3.2) * (1.0 - t); }
            // Lavaströme an den Hängen
            if (k.y < 2.0) { float fall = -k.y, w = k.x + 7.0 * (sNoise(vec2(fall * 0.07, 3.0)) - 0.5) * smoothstep(0.0, 26.0, fall);
              float s1 = exp(-sq((w - fall * 0.42) / (2.0 + fall * 0.035))), s2 = exp(-sq((w + fall * 0.72) / (1.7 + fall * 0.03))), s3 = exp(-sq((w - fall * 1.25) / (1.4 + fall * 0.02)));
              float run = smoothstep(0.0, 1.0, uHeat * 1.5 - fall / 95.0), ember = 0.65 + 0.7 * sNoise(vec2(k.x * 0.2, fall * 0.22 - uTime * 1.6));
              c += glass * (s1 + s2 + 0.7 * s3) * run * ember * mix(white * 1.6, hot * 1.9, smoothstep(0.0, 34.0, fall)); }
            // Widerschein im Raum: kommt vom Fenster rechts
            float room = (1.0 - glass) * exp(-length((vP - uCrater) * vec2(0.8, 1.0)) / 330.0); c += (c * 3.4 + 0.012) * hot * room * uHeat;
          }
          gl_FragColor = vec4(c, 1.0);
        }`,
    })
    const r = I.raum
    this.mesh = new THREE.Mesh(sheet(r.x - 900, r.y - 500, r.w + 1800, r.h + 500), mat)
    this.mesh.name = 'cafe'; this.mesh.frustumCulled = false; this.mesh.renderOrder = -1000
  }
  erupt(power: number) { this.rise = Math.max(this.rise, Math.min(1, power)); this.hold = 0.9 + 1.9 * power }
  update(dt: number, time: number, level: number) {
    if (this.rise > 0) {
      this.hold -= dt
      const to = this.hold > 0 ? this.rise : 0, k = this.hold > 0 ? 9 : 1.1
      this.heat += (to - this.heat) * (1 - Math.exp(-k * dt))
      if (this.hold <= 0 && this.heat < 0.004) this.heat = this.rise = 0
    }
    const still = reducedMotion()
    this.u.uTime.value = still ? 3 : time % 600; this.u.uLevel.value = level
    this.u.uHeat.value = this.heat * (still ? 0.8 : 0.93 + 0.07 * Math.sin(time * 31) * Math.sin(time * 17.3))
  }
}
