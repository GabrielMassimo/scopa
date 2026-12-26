// Requisiten der Auszählung: Messingwaage, Lichtkegel, Mess- und Ziellinie. Alles prozedural.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { metal } from './letters.ts'

const lathe = (points: [number, number][], seg = 40) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), seg)
const rod = (a: THREE.Vector3, b: THREE.Vector3, r: number, seg = 8) => {
  const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r, r, d.length(), seg)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
  return g
}
const merge = (list: THREE.BufferGeometry[]) => { const g = mergeGeometries(list.map((x) => (x.index ? x.toNonIndexed() : x)))!; for (const x of list) x.dispose(); return g }

/** Maße der Waage */
export const SCALES = { pivot: 3.05, drop: 1.72, pan: 0.8 }
let parts: { stand: THREE.BufferGeometry; beam: Map<number, THREE.BufferGeometry>; pan: THREE.BufferGeometry } | null = null

function standGeometry() {
  const P = SCALES.pivot
  return merge([
    // Gestufter Fuß, gedrechselte Säule, Knauf
    lathe([[0, 0], [0.82, 0], [0.84, 0.05], [0.8, 0.1], [0.66, 0.12], [0.62, 0.17], [0.6, 0.21], [0.34, 0.25], [0.2, 0.34], [0.13, 0.5], [0.16, 0.58], [0.2, 0.64], [0.15, 0.71], [0.085, 0.8], [0.07, 1.3], [0.075, 1.75], [0.12, 1.83], [0.15, 1.9], [0.11, 1.97], [0.065, 2.05], [0.055, P - 0.34], [0.1, P - 0.28], [0.12, P - 0.2], [0.07, P - 0.12], [0.06, P + 0.1], [0.11, P + 0.14], [0.13, P + 0.22], [0.1, P + 0.31], [0.03, P + 0.36], [0.045, P + 0.42], [0, P + 0.52]]),
    // Bogen, vor dem die Zunge ausschlägt
    new THREE.TorusGeometry(0.42, 0.018, 8, 28, Math.PI * 0.62).rotateZ(Math.PI * 1.19).translate(0, P, 0.12),
    ...[-2, -1, 0, 1, 2].map((i) => new THREE.SphereGeometry(i ? 0.022 : 0.034, 10, 8).translate(Math.sin(i * 0.42) * 0.42, P - Math.cos(i * 0.42) * 0.42, 0.12)),
  ])
}
function beamGeometry(arm: number) {
  const half = (s: number) => lathe([[0, 0], [0.085, 0], [0.08, arm * 0.2], [0.055, arm * 0.45], [0.075, arm * 0.5], [0.055, arm * 0.55], [0.038, arm * 0.9], [0.07, arm * 0.95], [0.07, arm], [0, arm + 0.06]], 20).rotateZ(-s * Math.PI / 2)
  return merge([
    half(1), half(-1), new THREE.SphereGeometry(0.13, 20, 14), new THREE.CylinderGeometry(0.075, 0.075, 0.34, 20).rotateX(Math.PI / 2),
    // Geschwungene Zierstreben unter dem Balken
    ...[1, -1].map((s) => new THREE.TorusGeometry(arm * 0.23, 0.02, 8, 22, Math.PI).rotateZ(Math.PI).translate(s * arm * 0.27, -0.03, 0)),
    // Zunge
    new THREE.ConeGeometry(0.035, 0.42, 10).rotateX(Math.PI).translate(0, -0.22, 0.13),
  ])
}
function panGeometry() {
  const { drop: D, pan: R } = SCALES, y = -D
  const bow = [-1, 1].map((s) => rod(new THREE.Vector3(0, -0.12, 0), new THREE.Vector3(s * R * 0.97, y + 0.17, 0), 0.014))
  return merge([
    lathe([[0, y], [R * 0.45, y + 0.015], [R * 0.8, y + 0.07], [R, y + 0.17], [R + 0.035, y + 0.185], [R + 0.03, y + 0.21], [R - 0.01, y + 0.2], [R * 0.78, y + 0.1], [R * 0.4, y + 0.045], [0, y + 0.035]], 44),
    lathe([[0, y - 0.13], [0.05, y - 0.11], [0.06, y - 0.06], [0.03, y - 0.02], [0.1, y + 0.01]], 16),
    ...bow, rod(new THREE.Vector3(0, -0.12, 0), new THREE.Vector3(0, y + 0.17, -R * 0.97), 0.014),
    new THREE.TorusGeometry(0.06, 0.016, 8, 18).translate(0, -0.06, 0),
  ])
}

/** Balkenwaage mit schwingendem Balken. `lean` > 0 neigt nach rechts. */
export class Balance {
  readonly group = new THREE.Group()
  /** Aufhängungen der Schalen, Ursprung am Balkenende */
  readonly pans: [THREE.Group, THREE.Group]
  readonly arm: number
  lean = 0
  private angle = 0
  private speed = 0
  private sway = 0
  private swaySpeed = 0
  private beam: THREE.Mesh
  private target = 0
  constructor(arm: number) {
    this.arm = arm
    parts ??= { stand: standGeometry(), beam: new Map(), pan: panGeometry() }
    let b = parts.beam.get(arm); if (!b) parts.beam.set(arm, (b = beamGeometry(arm)))
    const m = metal('messing', 1.12), mesh = (g: THREE.BufferGeometry) => { const o = new THREE.Mesh(g, m); o.castShadow = true; return o }
    this.beam = mesh(b); this.beam.position.y = SCALES.pivot
    // Stelle 0 = Mensch (rechts), 1 = Gegner (links)
    this.pans = [new THREE.Group(), new THREE.Group()]
    for (const p of this.pans) p.add(mesh(parts.pan))
    this.group.add(mesh(parts.stand), this.beam, ...this.pans)
    this.pose()
  }
  tip(angle: number) { this.target = angle }
  /** Stoß durch eine landende Karte */
  push(v: number) { this.speed += v; this.swaySpeed += v * 1.6 }
  update(dt: number) {
    let left = Math.min(dt, 0.6)
    while (left > 0) {
      const h = Math.min(left, 1 / 120); left -= h
      this.speed += (70 * (this.target - this.angle) - 5.2 * this.speed) * h; this.angle += this.speed * h
      this.swaySpeed += (-46 * this.sway - 2.6 * this.swaySpeed) * h; this.sway += this.swaySpeed * h
    }
    this.pose()
  }
  private pose() {
    const a = -this.angle
    this.beam.rotation.z = a
    for (const i of [0, 1] as const) { const s = i === 0 ? 1 : -1, p = this.pans[i]; p.position.set(Math.cos(a) * this.arm * s, SCALES.pivot + Math.sin(a) * this.arm * s, 0); p.rotation.z = this.sway * 0.35 }
  }
}

const materials = new Map<string, THREE.ShaderMaterial>()
/** Eigene Programme bleiben übersetzt, damit die nächste Auszählung nicht ruckelt */
const shared = (name: string, make: () => THREE.ShaderMaterial) => { let m = materials.get(name); if (!m) materials.set(name, (m = make())); return m }

/** Lichtkegel aus der Lampe, wahlweise mit Farbe je Seite */
export class Cone {
  readonly mesh: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>
  constructor(height = 7, r0 = 0.25, r1 = 1.75) {
    const m = shared('kegel', () => new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { uK: { value: 0 }, uC: { value: new THREE.Color(1, 0.8, 0.5) } },
      vertexShader: 'varying vec3 vN, vV; varying float vH; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; vH = uv.y; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform float uK; uniform vec3 uC; varying vec3 vN, vV; varying float vH; void main(){ float f = abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(uC, uK * 0.34 * pow(f, 2.2) * smoothstep(0.0, 0.16, vH) * (0.35 + 0.65 * vH)); }',
    })); m.uniforms.uK!.value = 0; (m.uniforms.uC!.value as THREE.Color).setRGB(1, 0.8, 0.5)
    this.mesh = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, height, 48, 1, true).translate(0, height / 2, 0), m)
    this.mesh.renderOrder = 12
  }
  get k() { return this.mesh.material.uniforms.uK!.value as number }
  set k(v: number) { this.mesh.material.uniforms.uK!.value = v }
  color(c: THREE.Color) { (this.mesh.material.uniforms.uC!.value as THREE.Color).copy(c) }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose() }
}

/** Leuchtende Linie quer über beide Seiten (Mehrheit, Ziel). Reißt beim Durchbruch auf. */
export class Mark {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  constructor(width: number) {
    const m = shared('linie', () => new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      uniforms: { uK: { value: 0 }, uOpen: { value: 0 }, uX: { value: 0 }, uT: { value: 0 }, uC: { value: new THREE.Color(1, 0.72, 0.3) } },
      vertexShader: 'varying vec2 vP; void main(){ vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uK, uOpen, uX, uT; uniform vec3 uC; varying vec2 vP; void main(){
        float y = vP.y - uOpen * 0.35 * sin(vP.x * 17.0 + uT * 22.0) * exp(-abs(vP.x - uX) * 3.0);
        float core = exp(-y * y * 676.0), halo = exp(-abs(y) * 11.0) * 0.1;
        float a = (core * 1.6 + halo) * smoothstep(1.0, 0.82, abs(vP.x)) * (uOpen > 0.0 ? smoothstep(uOpen * 1.6 - 0.25, uOpen * 1.6, abs(vP.x - uX)) : 1.0);
        gl_FragColor = vec4(uC * (1.0 + core * 1.5), a * uK * (0.9 + 0.1 * sin(uT * 9.0 + vP.x * 5.0))); }`,
    })); m.uniforms.uK!.value = m.uniforms.uOpen!.value = 0; (m.uniforms.uC!.value as THREE.Color).setRGB(1, 0.72, 0.3)
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, 0.7), m); this.mesh.renderOrder = 14
  }
  u(name: 'uK' | 'uOpen' | 'uX' | 'uT', v: number) { this.mesh.material.uniforms[name]!.value = v }
  color(c: THREE.Color) { (this.mesh.material.uniforms.uC!.value as THREE.Color).copy(c) }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose() }
}

/** Speicher freigeben, die Formen bleiben für die nächste Runde erhalten */
export function releaseProps() { parts?.stand.dispose(); parts?.pan.dispose(); for (const b of parts?.beam.values() ?? []) b.dispose() }
