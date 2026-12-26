import * as THREE from 'three'
import type { Clock } from '../core/clock.ts'
import { type Ease, inOutCubic } from '../core/ease.ts'
import { damp, lerp, reducedMotion, smooth } from '../core/util.ts'

export interface Shot { pos: THREE.Vector3; look: THREE.Vector3; fov: number; roll: number }
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** Kamera mit Grundhaltung je Bildformat, Fahrten, Erschütterung und leichtem Atmen. */
export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(45, 1, 0.1, 400)
  aspect = 1
  private clock: Clock
  private cur: Shot
  private atHome: 'spiel' | 'menue' | null = 'spiel'
  private trauma = 0
  private ride = Symbol('kamera')
  private sway = v(0, 0, 0)
  private swayTo = v(0, 0, 0)
  constructor(clock: Clock) { this.clock = clock; this.cur = this.shotFor('spiel') }

  /** Grundhaltungen. Hochformat: Spielfeld 5,3 breit im Bild, Querformat: 8,7 hoch. */
  shotFor(kind: 'spiel' | 'menue'): Shot {
    const wide = smooth(0.6, 1.35, this.aspect)
    if (kind === 'menue') return { pos: v(0, lerp(1.7, 1.9, wide), lerp(1.8, 4.8, wide)), look: v(lerp(0.4, 0.5, wide), lerp(2.55, 2.5, wide), -30), fov: lerp(58, 43, wide), roll: 0 }
    const look = v(0, 0, lerp(0.55, 0.45, wide))
    // Blickwinkel von oben: im Hochformat steiler, damit die Karten groß und lesbar sind
    const pitch = THREE.MathUtils.degToRad(lerp(64, 60, wide))
    const fov = lerp(44, 34, wide)
    const halfH = Math.tan(THREE.MathUtils.degToRad(fov / 2))
    const needW = 5.35 / 2 / (halfH * this.aspect), needH = lerp(11.6, 8.7, wide) / 2 / halfH
    const dist = Math.max(needW, needH, 10)
    return { pos: v(0, Math.sin(pitch) * dist, look.z + Math.cos(pitch) * dist), look, fov, roll: 0 }
  }
  resize(aspect: number) {
    this.aspect = aspect
    this.camera.aspect = aspect
    if (this.atHome) this.cur = this.shotFor(this.atHome)
  }
  get shot(): Shot { return { pos: this.cur.pos.clone(), look: this.cur.look.clone(), fov: this.cur.fov, roll: this.cur.roll } }
  /** Fahrt zu einer Einstellung. Fehlende Angaben bleiben. Eine neue Fahrt löst die alte ab. */
  move(to: Partial<Shot>, dur: number, ease: Ease = inOutCubic, opts: { real?: boolean } = { real: true }) {
    this.clock.cancel(this.ride)
    this.atHome = null
    const a = this.shot, b: Shot = { ...a, ...to }
    const calm = reducedMotion()
    if (calm) dur = Math.min(dur, 0.01)
    return this.clock.tween(dur, (t) => {
      this.cur.pos.lerpVectors(a.pos, b.pos, t)
      this.cur.look.lerpVectors(a.look, b.look, t)
      this.cur.fov = lerp(a.fov, b.fov, t)
      this.cur.roll = lerp(a.roll, b.roll, t)
    }, ease, { ...opts, owner: this.ride })
  }
  /** Zurück in eine Grundhaltung */
  async home(dur = 0.9, kind: 'spiel' | 'menue' = 'spiel', ease: Ease = inOutCubic) {
    await this.move(this.shotFor(kind), dur, ease)
    this.atHome = kind
    this.cur = this.shotFor(kind)
  }
  /** Erschütterung, 0..1. Klingt von selbst ab. */
  shake(power: number) { if (!reducedMotion()) this.trauma = Math.min(1, this.trauma + power) }
  /** Leichtes Mitgehen mit Maus oder Finger, -1..1 */
  lean(x: number, y: number) { this.swayTo.set(x, y, 0) }

  update(real: number, time: number) {
    this.trauma = Math.max(0, this.trauma - real * 1.35)
    this.sway.x = damp(this.sway.x, this.swayTo.x, 3, real)
    this.sway.y = damp(this.sway.y, this.swayTo.y, 3, real)
    const c = this.camera, s = this.trauma ** 2, w = time * 34
    const n = (k: number) => Math.sin(w * 1.13 + k * 17.3) * 0.6 + Math.sin(w * 1.97 + k * 5.1) * 0.4
    const calm = reducedMotion() ? 0 : 1
    c.position.copy(this.cur.pos)
    c.position.x += this.sway.x * 0.22 * calm + n(1) * s * 0.34
    c.position.y += -this.sway.y * 0.12 * calm + n(2) * s * 0.26 + Math.sin(time * 0.5) * 0.02 * calm
    c.position.z += n(3) * s * 0.2
    c.up.set(0, 1, 0)
    c.lookAt(this.cur.look)
    c.rotateZ(this.cur.roll + n(4) * s * 0.045)
    if (c.fov !== this.cur.fov) c.fov = this.cur.fov
    c.updateProjectionMatrix()
    c.updateMatrixWorld()
  }
}
