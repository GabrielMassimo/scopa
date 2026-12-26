import * as THREE from 'three'
import { clamp, lerp, rnd } from '../../core/util.ts'
import type { Fx } from '../context.ts'
import { kitOf } from '../settebello/kit.ts'

interface Coin { p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; axis: THREE.Vector3; w: number; r: number; at: number; still: boolean }
const m4 = new THREE.Matrix4(), size = new THREE.Vector3(), dq = new THREE.Quaternion(), flat = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3()

/** Goldregen aus der Höhe: geprägte Münzen prasseln auf den Marmor, springen, kippen um und bleiben liegen. Form und Gold stammen vom Settebello. */
export class Shower {
  private mesh: THREE.InstancedMesh
  private list: Coin[]
  private fx: Fx
  private stop: () => void
  private time = 0
  private rang = 0
  private size = 1
  /** `over`: Sekunden, über die sich der Regen verteilt. `spread`: halbe Breite und Tiefe der Fläche */
  constructor(fx: Fx, count: number, over: number, spread: [number, number], height = 10) {
    this.fx = fx
    const src = kitOf(fx).rain.mesh, N = Math.max(12, Math.round(count * fx.stage.q.particles)), g = src.geometry.clone()
    g.setAttribute('aGlow', new THREE.InstancedBufferAttribute(new Float32Array(N), 1))
    this.mesh = new THREE.InstancedMesh(g, src.material, N); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.castShadow = true
    this.list = Array.from({ length: N }, () => ({
      p: new THREE.Vector3(rnd(-spread[0], spread[0]), height + rnd(0, 1.5), rnd(-spread[1], spread[1])), v: new THREE.Vector3(rnd(-0.6, 0.6), rnd(-3, -1), rnd(-0.6, 0.6)),
      q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(0, 6), rnd(0, 6), rnd(0, 6))), axis: new THREE.Vector3(rnd(-1, 1), rnd(-0.4, 0.4), rnd(-1, 1)).normalize(), w: rnd(6, 16), r: rnd(0.11, 0.17), at: rnd(0, over), still: false,
    }))
    fx.stage.scene.add(this.mesh); this.write()
    this.stop = fx.clock.onTick((dt) => { this.move(Math.min(dt, 0.04)); this.write() })
  }
  private move(dt: number) {
    this.time += dt
    for (const d of this.list) {
      if (d.still || this.time < d.at) continue
      d.v.y -= 13 * dt; d.p.addScaledVector(d.v, dt); d.q.premultiply(dq.setFromAxisAngle(d.axis, d.w * dt))
      const floor = d.r * 0.16
      if (d.p.y < -6) { d.still = true; continue }
      if (Math.hypot(d.p.x, d.p.z) > 6.4 || d.p.y > floor + d.r * 0.5) continue
      if (d.v.y < -1.2) {
        if (this.rang < 14 && rnd() < 0.35) { this.rang++; this.fx.audio.play('coin', { gain: 0.14, rate: rnd(1, 1.6), pan: clamp(d.p.x / 5, -0.8, 0.8) }) }
        d.p.y = floor + d.r * 0.5; d.v.y *= -rnd(0.26, 0.44); d.v.x = d.v.x * 0.6 + rnd(-0.9, 0.9); d.v.z = d.v.z * 0.6 + rnd(-0.9, 0.9); d.w *= 0.6
      } else {
        d.v.x *= 1 - 5 * dt; d.v.z *= 1 - 5 * dt; d.v.y = 0
        n.set(0, 1, 0).applyQuaternion(d.q); if (n.y < 0) n.negate()
        flat.copy(dq.setFromUnitVectors(n, up)).multiply(d.q); d.q.slerp(flat, 1 - Math.exp(-12 * dt)); d.w = 0
        d.p.y = lerp(d.p.y, floor, 1 - Math.exp(-16 * dt))
        if (n.y > 0.9995 && Math.abs(d.v.x) + Math.abs(d.v.z) < 0.02) d.still = true
      }
    }
  }
  private write() {
    this.list.forEach((d, i) => this.mesh.setMatrixAt(i, m4.compose(d.p, d.q, size.setScalar(this.time < d.at ? 0 : d.r * this.size))))
    this.mesh.instanceMatrix.needsUpdate = true
  }
  /** Münzen schrumpfen weg, danach ist alles aufgeräumt */
  async leave(dur = 0.4) { await this.fx.clock.tween(dur, (t) => { this.size = 1 - t * t * t }); this.end() }
  end() { this.stop(); this.fx.stage.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.dispose() }
}
