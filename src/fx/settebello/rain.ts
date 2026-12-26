import * as THREE from 'three'
import type { Fx } from '../context.ts'
import { inQuad } from '../../core/ease.ts'
import { clamp, lerp, rnd } from '../../core/util.ts'

export const RAIN_MAX = 54
interface Drop { p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; axis: THREE.Vector3; w: number; r: number; still: boolean; from: THREE.Vector3; delay: number }
const m4 = new THREE.Matrix4(), s3 = new THREE.Vector3(), dq = new THREE.Quaternion(), flat = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3()

/** Goldregen: echte Münzen fliegen aus der Karte, prallen auf den Marmor, trudeln aus und werden zum Schluss eingesaugt. */
export class Rain {
  readonly mesh: THREE.InstancedMesh
  private list: Drop[] = []
  private fx: Fx | null = null
  private stop: (() => void) | null = null
  private leaving = false
  private rang = 0
  constructor(geometry: THREE.BufferGeometry, material: THREE.Material) {
    const g = geometry.clone(); g.setAttribute('aGlow', new THREE.InstancedBufferAttribute(new Float32Array(RAIN_MAX), 1))
    this.mesh = new THREE.InstancedMesh(g, material, RAIN_MAX)
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.count = 0
  }
  /** `side`: Bildachse nach rechts, `back`: vom Betrachter weg. So bleibt die Karte frei */
  start(fx: Fx, at: THREE.Vector3, side: THREE.Vector3, back: THREE.Vector3, count: number, wide: number) {
    this.end(); this.fx = fx; this.leaving = false; this.rang = 0
    const N = Math.min(RAIN_MAX, Math.max(10, Math.round(count * fx.stage.q.particles)))
    this.list = Array.from({ length: N }, (_, i) => {
      const s = (i % 2 ? 1 : -1) * rnd(0.6, 1) * lerp(2.3, 5.2, wide), deep = rnd(-0.5, 1)
      const v = new THREE.Vector3(0, rnd(3.2, 7.4), 0).addScaledVector(side, s * rnd(0.35, 1)).addScaledVector(back, deep * 2.6)
      return { p: at.clone().addScaledVector(side, Math.sign(s) * rnd(0.1, 0.55)).add(new THREE.Vector3(0, rnd(-0.5, 0.6), 0)), v, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(0, 6), rnd(0, 6), rnd(0, 6))),
        axis: new THREE.Vector3(rnd(-1, 1), rnd(-0.4, 0.4), rnd(-1, 1)).normalize(), w: rnd(7, 19), r: rnd(0.085, 0.125), still: false, from: new THREE.Vector3(), delay: 0 }
    })
    this.mesh.count = N; fx.stage.scene.add(this.mesh); this.write(1)
    this.stop = fx.clock.onTick((dt) => { if (!this.leaving) { this.move(Math.min(dt, 0.04)); this.write(1) } })
  }
  private move(dt: number) {
    for (const d of this.list) {
      if (d.still) continue
      d.v.y -= 15 * dt; d.p.addScaledVector(d.v, dt); d.q.premultiply(dq.setFromAxisAngle(d.axis, d.w * dt))
      const floor = d.r * 0.16, off = Math.hypot(d.p.x, d.p.z) > 6.4
      if (off || d.p.y > floor + d.r * 0.5) continue
      // Aufprall: springt flach weiter, kippt um und bleibt liegen
      if (d.v.y < -1.1) {
        d.p.y = floor + d.r * 0.5; d.v.y *= -rnd(0.28, 0.42); d.v.x *= 0.62; d.v.z *= 0.62; d.w *= 0.6
        if (this.fx && this.rang < 7 && rnd() < 0.3) { this.rang++; this.fx.audio.play('coin', { gain: 0.16, rate: rnd(1.1, 1.7), pan: clamp(d.p.x / 5, -0.8, 0.8) }) }
      } else {
        d.v.x *= 1 - 5 * dt; d.v.z *= 1 - 5 * dt; d.v.y = 0
        n.set(0, 1, 0).applyQuaternion(d.q); if (n.y < 0) n.negate()
        dq.setFromUnitVectors(n, up); flat.copy(dq).multiply(d.q); d.q.slerp(flat, 1 - Math.exp(-13 * dt)); d.w = 0
        d.p.y = lerp(d.p.y, floor, 1 - Math.exp(-16 * dt))
        if (n.y > 0.9995 && Math.abs(d.v.x) + Math.abs(d.v.z) < 0.02) d.still = true
      }
    }
  }
  private write(k: number) { this.list.forEach((d, i) => this.mesh.setMatrixAt(i, m4.compose(d.p, d.q, s3.setScalar(d.r * k)))); this.mesh.instanceMatrix.needsUpdate = true }
  /** Münzen strömen zu einem Punkt und verschwinden darin. Ohne Ziel schrumpfen sie weg. */
  async leave(to: THREE.Vector3 | null, dur = 0.55): Promise<void> {
    if (!this.fx || !this.list.length) return
    this.leaving = true
    for (const d of this.list) { d.from.copy(d.p); d.delay = rnd(0, 0.4) }
    await this.fx.clock.tween(dur, (t) => {
      this.list.forEach((d, i) => {
        const k = clamp((t - d.delay) / (1 - d.delay * 1.0 - 0.0001)), e = inQuad(k)
        if (to) { d.p.lerpVectors(d.from, to, e); d.p.y += Math.sin(Math.PI * e) * (0.5 + (i % 5) * 0.22) }
        d.q.premultiply(dq.setFromAxisAngle(d.axis, 0.18 * k))
        this.mesh.setMatrixAt(i, m4.compose(d.p, d.q, s3.setScalar(d.r * (to ? 1 - 0.75 * e ** 3 : 1 - e) * (k >= 1 ? 0 : 1))))
      })
      this.mesh.instanceMatrix.needsUpdate = true
    })
    this.end()
  }
  end() { this.stop?.(); this.stop = null; this.mesh.count = 0; this.list = []; this.fx?.stage.scene.remove(this.mesh); this.fx = null }
}
