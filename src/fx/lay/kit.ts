// Bauteile fürs Legen und Geben: einmal angelegt, vorab übersetzt, immer wieder benutzt.
import * as THREE from 'three'
import type { Fx } from '../context.ts'
import { burst, ring } from '../particles.ts'

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
export const TAU = Math.PI * 2

/** GLSL: grobes Licht der Tischlampe für alles, was kein Standardmaterial braucht */
export const CAFE = `
vec3 cafe(vec3 n, vec3 v, vec3 p, vec3 base, float gloss) {
  vec3 l = normalize(vec3(-2.4, 12.6, 1.9) - p), h = normalize(l + v);
  float d = max(dot(n, l), 0.0), s = pow(max(dot(n, h), 0.0), mix(10.0, 160.0, gloss)) * mix(0.06, 2.6, gloss), f = pow(1.0 - max(dot(n, v), 0.0), 4.0);
  return base * (vec3(1.0, 0.92, 0.8) * d * 1.05 + mix(vec3(0.1, 0.08, 0.06), vec3(0.2, 0.22, 0.28), 0.5 + 0.5 * n.y)) + vec3(1.0, 0.88, 0.7) * s + vec3(0.24, 0.23, 0.26) * f * gloss;
}`
export const NOISE = `
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }`

/** Mischung aus Leuchten und Decken: rgb wird addiert, a verdeckt den Grund */
export const BLEND = { transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.NormalBlending } as const

const pools: Pool<THREE.Object3D>[] = []
/** Vorrat gleicher Körper. Material und Geometrie bleiben bestehen, in der Szene sind sie nur während des Effekts. */
export class Pool<T extends THREE.Object3D> {
  private free: T[] = []
  private make: () => T
  /** Richtet einen Körper für diese Szene ein (z. B. Spiegelbild), vor Übersetzen und Gebrauch */
  private prime: (m: T, fx: Fx) => void
  constructor(make: () => T, prime: (m: T, fx: Fx) => void = () => {}) { this.make = make; this.prime = prime; pools.push(this as unknown as Pool<THREE.Object3D>) }
  take(fx: Fx): T { const m = this.free.pop() ?? this.make(); this.prime(m, fx); m.visible = true; fx.stage.scene.add(m); return m }
  give(m: T) { m.removeFromParent(); this.free.push(m) }
  first(fx: Fx): T { if (!this.free.length) this.free.push(this.make()); this.prime(this.free[0]!, fx); return this.free[0]! }
}
/** Körper aus dem Vorrat holen, über `dur` bewegen, zurücklegen */
export async function show<T extends THREE.Object3D>(fx: Fx, pool: Pool<T>, dur: number, init: (m: T) => void, step: (m: T, t: number) => void) {
  const m = pool.take(fx)
  init(m)
  await fx.clock.tween(dur, (t) => step(m, t))
  pool.give(m)
}

const warmed = new WeakSet<THREE.WebGLRenderer>()
/**
 * Alle Programme vorab übersetzen. Wird beim ersten Mischen, Geben oder Legen gerufen, danach kostenlos.
 * Mit gesetztem Zielbild, sonst passt der Farbraum nicht und three übersetzt mitten im Effekt noch einmal.
 */
export function warm(fx: Fx) {
  const r = fx.stage.renderer
  if (warmed.has(r)) return
  warmed.add(r)
  const g = new THREE.Group()
  // Je ein Schwall und ein Ring, die nie laufen: Ihr Programm bleibt dadurch im Speicher
  const never = { tween: (_: number, step: (t: number) => void) => { step(0); return new Promise<void>(() => {}) }, wait: () => Promise.resolve() } as unknown as Fx['clock']
  const still = { stage: { q: fx.stage.q, rig: fx.stage.rig, renderer: r, height: fx.stage.height, scene: g } as unknown as Fx['stage'], clock: never }
  void burst(still, { at: V(), count: 1 })
  void ring(still, V(), 0xffffff)
  const homes = pools.map((p) => { const m = p.first(fx); g.add(m); return m })
  const old = r.getRenderTarget()
  r.setRenderTarget(fx.stage.post.target)
  void r.compileAsync(g, fx.stage.rig.camera, fx.stage.scene).catch(() => {})
  r.setRenderTarget(old)
  for (const m of homes) g.remove(m)
}
