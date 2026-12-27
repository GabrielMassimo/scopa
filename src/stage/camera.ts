import * as THREE from 'three'
import type { Clock } from '../core/clock.ts'
import { type Ease, inOutCubic } from '../core/ease.ts'
import { damp, lerp, reducedMotion, smooth } from '../core/util.ts'

export interface Shot { pos: THREE.Vector3; look: THREE.Vector3; fov: number; roll: number }
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
/** Radius der Steinplatte. Man sieht nur die hintere Kante, flach gebogen wie im Bild */
export const STONE_R = 30

/** Bildaufteilung im Spiel: oben sitzt der Gegner im Café, darunter liegt der Tisch steil im Blick. */
export function framing(aspect: number) {
  const wide = smooth(0.6, 1.35, aspect), pitch = THREE.MathUtils.degToRad(lerp(63, 58, wide)), fov = lerp(40, 34, wide), half = Math.tan(THREE.MathUtils.degToRad(fov / 2))
  /** Hintere Tischkante, Anteil der Bildhöhe von oben */
  const horizon = lerp(0.36, 0.41, wide)
  const dist = Math.max(4.5 / (2 * half * aspect), lerp(13.4, 13.2, wide)), look = v(0, 0, lerp(-0.5, -0.9, wide)), pos = v(0, Math.sin(pitch) * dist, look.z + Math.cos(pitch) * dist)
  const ny = 1 - 2 * horizon, edgeZ = pos.z - pos.y / Math.tan(pitch - Math.atan(ny * half))
  /** Entfernung der stehenden Kulisse entlang der Blickrichtung und Größe einer Einheit des Bildraums in der Welt */
  const depth = v(0, 0, edgeZ).sub(pos).dot(look.clone().sub(pos).normalize()), unit = (horizon / lerp(630, 545, wide)) * 2 * half * depth
  return { wide, pitch, fov, half, horizon, look, pos, ny, edgeZ, depth, unit }
}

/** Kamera mit Grundhaltung je Bildformat, Fahrten, Erschütterung und leichtem Atmen. */
export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.8, 90)
  aspect = 1
  private clock: Clock
  private cur: Shot
  private atHome: 'spiel' | 'menue' | null = 'spiel'
  private trauma = 0
  private ride = Symbol('kamera')
  private trip = 0
  private sway = v(0, 0, 0)
  private swayTo = v(0, 0, 0)
  constructor(clock: Clock) { this.clock = clock; this.cur = this.shotFor('spiel') }

  /** Grundhaltungen: am Tisch, und im Menü näher beim Gegner. Die Blickrichtung bleibt immer gleich, damit die gemalte Kulisse stimmt. */
  shotFor(kind: 'spiel' | 'menue'): Shot {
    const f = framing(this.aspect), home: Shot = { pos: f.pos, look: f.look, fov: f.fov, roll: 0 }
    if (kind === 'spiel') return home
    return this.closer(home, lerp(1.32, 1.16, f.wide), lerp(0.47, 0.47, f.wide))
  }
  /** Rückt parallel zur Kulisse: `zoom` vergrößert den Gegner, `horizon` legt die Tischkante auf diese Bildhöhe, `x` schiebt seitlich (Einheiten der Welt) */
  closer(home: Shot, zoom: number, horizon: number, x = 0): Shot {
    const f = framing(this.aspect), fwd = home.look.clone().sub(home.pos).normalize(), up = v(0, 1, 0).addScaledVector(fwd, -fwd.y).normalize()
    const depth = f.depth / zoom, lift = f.ny * f.half * f.depth - (1 - 2 * horizon) * f.half * depth
    const by = fwd.multiplyScalar(f.depth - depth).addScaledVector(up, lift).add(v(x, 0, 0))
    return { pos: home.pos.clone().add(by), look: home.look.clone().add(by), fov: home.fov, roll: 0 }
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
    this.atHome = null; this.trip++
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
    const ride = this.move(this.shotFor(kind), dur, ease), trip = this.trip
    await ride
    // Inzwischen fährt sie woanders hin
    if (trip !== this.trip) return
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
