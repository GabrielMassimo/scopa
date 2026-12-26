import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import type { Clock } from '../core/clock.ts'
import { outCubic } from '../core/ease.ts'
import { reducedMotion, type Quality } from '../core/util.ts'

const FINAL = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uAspect: { value: 1 },
    uTime: { value: 0 },
    uExposure: { value: 1 },
    uVignette: { value: 0.36 },
    uAberration: { value: 0 },
    uZoom: { value: 0 },
    uZoomAt: { value: new THREE.Vector2(0.5, 0.5) },
    uFlash: { value: new THREE.Vector4(1, 1, 1, 0) },
    uSaturation: { value: 1 },
    uDim: { value: 0 },
    uDimAt: { value: new THREE.Vector3(0.5, 0.5, 0.35) },
    /** xy = Mitte (0..1), z = Radius, w = Stärke */
    uShock: { value: [0, 1, 2].map(() => new THREE.Vector4(0, 0, 0, 0)) },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uAspect, uTime, uExposure, uVignette, uAberration, uZoom, uSaturation, uDim;
    uniform vec2 uZoomAt; uniform vec4 uFlash; uniform vec3 uDimAt; uniform vec4 uShock[3];
    varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    // Khronos PBR Neutral: lässt die Druckfarben der Karten, wie sie sind
    vec3 neutral(vec3 c){
      float s = 0.8 - 0.04, d = 0.15, x = min(c.r, min(c.g, c.b));
      float o = x < 0.08 ? x - 6.25 * x * x : 0.04; c -= o;
      float p = max(c.r, max(c.g, c.b)); if (p < s) return c;
      float k = 1.0 - s, n = 1.0 - k * k / (p + k - s); c *= n / p;
      return mix(c, vec3(n), 1.0 - 1.0 / (d * (p - n) + 1.0));
    }
    vec3 toSrgb(vec3 c){ return mix(1.055 * pow(max(c, 0.0), vec3(0.41666)) - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308)))); }
    void main(){
      vec2 uv = vUv; float ab = uAberration;
      for (int i = 0; i < 3; i++) {
        vec4 s = uShock[i]; if (s.w <= 0.0) continue;
        vec2 d = uv - s.xy; d.x *= uAspect; float r = length(d);
        float ring = (r - s.z) / 0.09; float f = exp(-ring * ring) * s.w;
        vec2 dir = r > 1e-4 ? d / r : vec2(0.0); dir.x /= uAspect;
        uv -= dir * f * 0.075; ab += f * 0.6;
      }
      vec3 c;
      vec2 off = (uv - 0.5) * ab * 0.022;
      if (uZoom > 0.001) {
        vec2 dir = (uZoomAt - uv) * uZoom * 0.32; float j = hash(vUv * 917.0 + uTime); c = vec3(0.0); float w = 0.0;
        for (int i = 0; i < 12; i++) { float k = (float(i) + j) / 12.0; float g = 1.0 - k * 0.7; vec2 p = uv + dir * k;
          c += g * vec3(texture2D(tDiffuse, p + off).r, texture2D(tDiffuse, p).g, texture2D(tDiffuse, p - off).b); w += g; }
        c /= w;
      } else if (ab > 0.001) c = vec3(texture2D(tDiffuse, uv + off).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - off).b);
      else c = texture2D(tDiffuse, uv).rgb;
      c = max(c, 0.0) * uExposure;
      vec2 q = vUv - uDimAt.xy; q.x *= uAspect;
      c *= 1.0 - uDim * smoothstep(uDimAt.z * 0.6, uDimAt.z * 1.8, length(q));
      vec2 v = vUv - 0.5; c *= 1.0 - uVignette * smoothstep(0.25, 0.85, length(v * vec2(min(uAspect, 1.0) * 0.9 + 0.1, 1.0)) * 1.15);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, uSaturation);
      c += uFlash.rgb * uFlash.a;
      c = toSrgb(clamp(neutral(c), 0.0, 1.0));
      c += (hash(vUv * 1021.0 + fract(uTime)) - 0.5) / 180.0;
      gl_FragColor = vec4(c, 1.0);
    }`,
}

/** Nachbearbeitung des Bildes: Glühen, Druckwellen, Lichtblitz, Tiefenrausch, Vignette. */
export class Post {
  readonly composer: EffectComposer
  readonly u: typeof FINAL.uniforms
  private bloom: UnrealBloomPass | null = null
  private next = 0
  private clock: Clock
  private camera: THREE.Camera
  private size = new THREE.Vector2()
  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, clock: Clock, q: Quality) {
    this.clock = clock
    this.camera = camera
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: q.level === 'high' ? 4 : 2 })
    this.composer = new EffectComposer(renderer, rt)
    this.composer.addPass(new RenderPass(scene, camera))
    if (q.bloom) {
      // Schwelle über 1: Die weißen Karten glühen nicht, nur was wirklich leuchtet
      this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.55, 0.65, 1.18)
      this.composer.addPass(this.bloom)
    }
    const last = new ShaderPass(FINAL)
    this.u = last.uniforms as typeof FINAL.uniforms
    // Der letzte Schritt zeichnet auf den Bildschirm. Ohne Tausch reicht ein großer Bildpuffer statt zwei, das spart auf Handys rund 65 MB
    last.needsSwap = false
    this.composer.addPass(last)
  }
  /** Zeichenziel der Szene, zum Vorabübersetzen */
  get target() { return this.composer.readBuffer }
  resize(w: number, h: number, ratio: number) {
    this.size.set(w, h)
    this.composer.setPixelRatio(ratio)
    this.composer.setSize(w, h)
    // Das Glühen ist ohnehin weich: Auf sehr feinen Bildschirmen reicht dafür die Auflösung eines normalen
    const soft = Math.min(ratio, 2) * 0.5; this.bloom?.setSize(w * soft, h * soft)
    this.u.uAspect.value = w / h
  }
  render(dt: number) { this.u.uTime.value = this.clock.time % 100; this.composer.render(dt) }

  /** Ort in der Welt als Bildkoordinate 0..1 */
  toScreen(p: THREE.Vector3, out = new THREE.Vector2()) { const v = p.clone().project(this.camera); return out.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5) }
  /** Druckwelle, die das Bild verzerrt */
  shock(at: THREE.Vector3, strength = 1, dur = 0.8, size = 1.1) {
    if (reducedMotion()) return Promise.resolve()
    const s = this.u.uShock.value[this.next++ % 3]!
    const c = this.toScreen(at)
    return this.clock.tween(dur, (t) => { s.set(c.x, c.y, outCubic(t) * size, strength * (1 - t)) }, undefined, { real: true }).then(() => { s.w = 0 })
  }
  /** Lichtblitz über das ganze Bild. Nie schneller als dreimal je Sekunde auslösen. */
  flash(color: THREE.ColorRepresentation, strength = 0.8, dur = 0.5) {
    const c = new THREE.Color(color), k = reducedMotion() ? 0.15 : 1
    return this.clock.tween(dur, (t) => { this.u.uFlash.value.set(c.r, c.g, c.b, strength * k * (1 - t) ** 2) }, undefined, { real: true })
  }
  /** Tiefenrausch auf einen Punkt zu */
  zoomBlur(at: THREE.Vector3, strength = 1, dur = 0.7) {
    if (reducedMotion()) return Promise.resolve()
    this.u.uZoomAt.value.copy(this.toScreen(at))
    return this.clock.tween(dur, (t) => { this.u.uZoom.value = strength * Math.sin(Math.PI * Math.min(1, t * 1.02)) }, undefined, { real: true }).then(() => { this.u.uZoom.value = 0 })
  }
  aberration(strength = 1, dur = 0.6) {
    if (reducedMotion()) return Promise.resolve()
    return this.clock.tween(dur, (t) => { this.u.uAberration.value = strength * (1 - t) ** 2 }, undefined, { real: true })
  }
  /** Rand abdunkeln, damit nur eine Stelle hell bleibt */
  dim(amount: number, dur = 0.5, at?: THREE.Vector3, radius = 0.35) {
    if (at) { const c = this.toScreen(at); this.u.uDimAt.value.set(c.x, c.y, radius) }
    const from = this.u.uDim.value
    return this.clock.tween(dur, (t) => { this.u.uDim.value = from + (amount - from) * t }, undefined, { real: true })
  }
  glow(strength: number) { if (this.bloom) this.bloom.strength = strength }
  /** Alles auf Ruhe, falls ein Effekt abgebrochen wurde */
  reset() {
    const u = this.u
    u.uAberration.value = u.uZoom.value = u.uDim.value = u.uFlash.value.w = 0
    u.uSaturation.value = u.uExposure.value = 1
    for (const s of u.uShock.value) s.w = 0
    this.glow(0.55)
  }
}
