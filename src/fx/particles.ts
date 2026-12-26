import * as THREE from 'three'
import { rnd } from '../core/util.ts'
import type { Fx } from './context.ts'

export type ParticleKind = 'glow' | 'spark' | 'drop' | 'petal' | 'ember' | 'smoke' | 'chip'
const KIND: Record<ParticleKind, number> = { glow: 0, spark: 1, drop: 2, petal: 3, ember: 4, smoke: 5, chip: 6 }

export interface BurstOptions {
  at: THREE.Vector3 | (() => THREE.Vector3)
  kind?: ParticleKind
  count?: number
  /** Eine oder mehrere Farben, Werte über 1 glühen (z. B. `new THREE.Color(4, 2, 0.4)`) */
  color?: THREE.ColorRepresentation | THREE.Color[]
  /** Leuchtkraft, multipliziert die Farbe */
  intensity?: number
  /** Startgeschwindigkeit von..bis */
  speed?: [number, number]
  /** Hauptrichtung und Streuung 0 (gerade) bis 1 (rundum) */
  dir?: THREE.Vector3
  spread?: number
  gravity?: number
  drag?: number
  size?: [number, number]
  life?: [number, number]
  /** Startfläche: halbe Ausdehnung je Achse */
  area?: THREE.Vector3
  /** Verzögerung einzelner Teilchen, streut den Start über diese Zeit */
  stagger?: number
  /** Wirbel um die Hochachse durch `at` (Bogenmaß je Sekunde) */
  swirl?: number
  /** Boden, auf dem Teilchen liegen bleiben und abprallen */
  floor?: number | null
}

const VERT = `
attribute vec3 aVel; attribute vec4 aData; attribute vec3 aColor; attribute float aStart;
uniform float uT, uGravity, uDrag, uSwirl, uScale, uFloor, uKind; uniform vec3 uAt;
varying vec3 vColor; varying float vLife, vSeed, vAngle;
void main(){
  float t = uT - aStart; float life = aData.x; vLife = clamp(t / life, 0.0, 1.0); vSeed = aData.z; vColor = aColor;
  float k = uDrag > 0.001 ? (1.0 - exp(-uDrag * max(t, 0.0))) / uDrag : max(t, 0.0);
  vec3 p = position + aVel * k; p.y -= 0.5 * uGravity * max(t, 0.0) * max(t, 0.0) / (1.0 + uDrag * max(t, 0.0) * 0.5);
  if (uSwirl != 0.0) { vec2 d = p.xz - uAt.xz; float a = uSwirl * max(t, 0.0) / (0.4 + length(d) * 0.35), c = cos(a), s = sin(a); p.xz = uAt.xz + vec2(c * d.x - s * d.y, s * d.x + c * d.y); }
  if (uKind == 3.0) { p.x += sin(t * 2.3 + vSeed * 40.0) * 0.22 * min(t, 1.0); p.z += cos(t * 1.9 + vSeed * 27.0) * 0.18 * min(t, 1.0); }
  if (uKind == 4.0) { p.x += sin(t * 5.0 + vSeed * 60.0) * 0.08; p.z += cos(t * 4.0 + vSeed * 33.0) * 0.08; }
  if (uFloor > -90.0 && p.y < uFloor) { p.y = uFloor + abs(fract((uFloor - p.y) * 0.8) - 0.5) * 0.12 * (1.0 - vLife); }
  vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0);
  float grow = uKind == 5.0 ? 0.5 + vLife * 1.8 : 1.0;
  float alive = step(0.0, t) * step(t, life);
  gl_PointSize = alive * aData.y * grow * uScale / max(0.1, -mv.z);
  vec3 vv = (viewMatrix * vec4(aVel - vec3(0.0, uGravity * t, 0.0), 0.0)).xyz; vAngle = uKind == 1.0 ? atan(vv.y, vv.x) : vSeed * 6.28 + t * (vSeed - 0.5) * 9.0;
  gl_Position = projectionMatrix * mv;
}`
const FRAG = `
uniform float uKind; varying vec3 vColor; varying float vLife, vSeed, vAngle;
void main(){
  vec2 p = gl_PointCoord * 2.0 - 1.0; p.y = -p.y; float c = cos(vAngle), s = sin(vAngle); vec2 q = vec2(c * p.x + s * p.y, -s * p.x + c * p.y);
  float a = 0.0, r = length(p); vec3 col = vColor; float fade = 1.0 - vLife;
  if (uKind == 0.0) a = pow(max(0.0, 1.0 - r), 2.2) * fade;
  else if (uKind == 1.0) { a = smoothstep(1.0, 0.0, abs(q.x)) * smoothstep(0.16, 0.0, abs(q.y)); a *= pow(fade, 0.7); col *= 1.0 + 2.0 * fade * fade; }
  else if (uKind == 2.0) { float d = length(vec2(q.x * 0.9, q.y)); a = smoothstep(0.62, 0.5, d) * min(1.0, fade * 4.0); col += 0.5 * smoothstep(0.22, 0.0, length(p - vec2(-0.2, 0.22))); }
  else if (uKind == 3.0) { q.y *= 1.6 + 1.2 * abs(sin(vAngle * 0.7)); float d = length(q) - 0.12 * cos(2.0 * atan(q.y, q.x)); a = smoothstep(0.72, 0.62, d) * min(1.0, fade * 3.0); col *= 0.78 + 0.3 * smoothstep(-0.5, 0.6, q.x); }
  else if (uKind == 4.0) { a = pow(max(0.0, 1.0 - r), 1.5) * (0.6 + 0.4 * sin(vLife * 40.0 * (0.4 + vSeed))) * fade; col = mix(col * vec3(0.9, 0.25, 0.1), col, fade); }
  else if (uKind == 5.0) { a = pow(max(0.0, 1.0 - r), 1.4) * 0.35 * fade * smoothstep(0.0, 0.15, vLife); }
  else { a = step(abs(q.x), 0.62) * step(abs(q.y), 0.3) * min(1.0, fade * 4.0); col *= 0.7 + 0.5 * vSeed; }
  if (a < 0.004) discard; gl_FragColor = vec4(col, a);
}`

const dummy = new THREE.Vector3()
/**
 * Ein Schwall Teilchen, komplett auf der Grafikeinheit gerechnet. Räumt sich selbst weg.
 * Das Versprechen erfüllt sich, wenn das letzte Teilchen erloschen ist – meist wartet man nicht darauf.
 */
export function burst(fx: Pick<Fx, 'stage' | 'clock'>, o: BurstOptions): Promise<void> {
  const { stage, clock } = fx, kind = o.kind ?? 'glow'
  const n = Math.max(1, Math.round((o.count ?? 60) * stage.q.particles))
  const at = (typeof o.at === 'function' ? o.at() : o.at).clone()
  const [s0, s1] = o.speed ?? [1, 3], [z0, z1] = o.size ?? [0.08, 0.16], [l0, l1] = o.life ?? [0.5, 1.1]
  const dir = (o.dir ?? new THREE.Vector3(0, 1, 0)).clone().normalize(), spread = o.spread ?? 0.6
  const list = (Array.isArray(o.color) ? o.color : [new THREE.Color(o.color ?? 0xffffff)]) as THREE.Color[]
  const pos = new Float32Array(n * 3), vel = new Float32Array(n * 3), data = new Float32Array(n * 4), col = new Float32Array(n * 3), start = new Float32Array(n)
  let end = 0
  for (let i = 0; i < n; i++) {
    const a = o.area
    pos.set([at.x + (a ? rnd(-a.x, a.x) : 0), at.y + (a ? rnd(-a.y, a.y) : 0), at.z + (a ? rnd(-a.z, a.z) : 0)], i * 3)
    do dummy.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)); while (dummy.lengthSq() > 1 || dummy.lengthSq() < 0.01)
    dummy.normalize().multiplyScalar(spread).addScaledVector(dir, 1 - spread * 0.85).normalize().multiplyScalar(rnd(s0, s1))
    vel.set([dummy.x, dummy.y, dummy.z], i * 3)
    const life = rnd(l0, l1), st = rnd(0, o.stagger ?? 0)
    data.set([life, rnd(z0, z1), rnd(), 0], i * 4); start[i] = st; end = Math.max(end, life + st)
    const c = list[Math.floor(rnd() * list.length)]!, k = o.intensity ?? 1
    col.set([c.r * k, c.g * k, c.b * k], i * 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aVel', new THREE.BufferAttribute(vel, 3))
  g.setAttribute('aData', new THREE.BufferAttribute(data, 4)); g.setAttribute('aColor', new THREE.BufferAttribute(col, 3)); g.setAttribute('aStart', new THREE.BufferAttribute(start, 1))
  const solid = kind === 'drop' || kind === 'petal' || kind === 'chip' || kind === 'smoke'
  const m = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: solid ? THREE.NormalBlending : THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uGravity: { value: o.gravity ?? 0 }, uDrag: { value: o.drag ?? 0 }, uSwirl: { value: o.swirl ?? 0 }, uAt: { value: at }, uFloor: { value: o.floor ?? -99 }, uKind: { value: KIND[kind] }, uScale: { value: 1 } },
  })
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 20
  const cam = stage.rig.camera, scaleOf = () => stage.height * stage.renderer.getPixelRatio() / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))) * 2
  stage.scene.add(p)
  return clock.tween(end, (t) => { m.uniforms.uT!.value = t * end; m.uniforms.uScale!.value = scaleOf() }).then(() => { stage.scene.remove(p); g.dispose(); m.dispose() })
}

/** Leuchtender Ring, der sich flach auf dem Tisch (oder zur Kamera gedreht) ausbreitet */
export function ring(fx: Pick<Fx, 'stage' | 'clock'>, at: THREE.Vector3, color: THREE.ColorRepresentation | THREE.Color, o: { size?: number; dur?: number; width?: number; intensity?: number; facing?: boolean; delay?: number } = {}): Promise<void> {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uC: { value: new THREE.Color(color).multiplyScalar(o.intensity ?? 2) }, uW: { value: o.width ?? 0.12 } },
    vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uT, uW; uniform vec3 uC; varying vec2 vP; void main(){ float r = length(vP), e = (r - uT * (1.0 - uW)) / uW; float a = exp(-e * e * 3.0) * step(r, 1.0) * pow(1.0 - uT, 1.3); a += 0.12 * (1.0 - uT) * smoothstep(uT, 0.0, r); gl_FragColor = vec4(uC, a); }`,
  })
  const g = new THREE.PlaneGeometry(2, 2), mesh = new THREE.Mesh(g, m), size = o.size ?? 2
  mesh.position.copy(at); mesh.scale.setScalar(size); mesh.renderOrder = 15; mesh.visible = false
  if (o.facing) mesh.quaternion.copy(fx.stage.rig.camera.quaternion); else mesh.rotation.x = -Math.PI / 2
  fx.stage.scene.add(mesh)
  return fx.clock.wait(o.delay ?? 0).then(() => { mesh.visible = true; return fx.clock.tween(o.dur ?? 0.7, (t) => { m.uniforms.uT!.value = 1 - (1 - t) ** 2.4 }) }).then(() => { fx.stage.scene.remove(mesh); g.dispose(); m.dispose() })
}
/** Glühende Farbe: Farbton mal Stärke */
export const hot = (hex: THREE.ColorRepresentation, k = 3) => new THREE.Color(hex).multiplyScalar(k)
export const COL = {
  gold: hot('#ffb53a', 2.6), goldPale: hot('#ffe2a0', 2.2), ember: hot('#ff6a1f', 3), lava: hot('#ff3a10', 3.5), steel: hot('#bcd4ff', 2.6),
  wine: new THREE.Color('#7d0f1e'), wineDeep: new THREE.Color('#4d0812'), leaf: new THREE.Color('#2f6b36'), wood: new THREE.Color('#8a5a30'), zagara: new THREE.Color('#fff6ea'),
}
