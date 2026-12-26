import { clamp, lerp, reducedMotion } from '../../core/util.ts'
import type { Stage } from '../stage.ts'

/** Licht am Tisch: dimmen für große Momente, leises Flackern der Wandlampe, Schwanken nach einem Schlag. */
export class Light {
  /** 1 = volles Licht, 0 = fast dunkel */
  level = 1
  private from = 1
  private to = 1
  private left = 0
  private dur = 1
  private shock = 0
  private stage: Stage
  private base
  constructor(stage: Stage) {
    this.stage = stage
    this.base = { lamp: stage.lamp.intensity, moon: stage.moon.intensity, fill: stage.fill.intensity, env: stage.scene.environmentIntensity, moonColor: stage.moon.color.clone() }
  }
  mood(level: number, dur: number) { this.from = this.level; this.to = clamp(level, 0, 1.5); this.dur = this.left = Math.max(1e-3, dur); if (dur <= 0) { this.level = this.to; this.left = 0 } }
  jolt(power: number) { if (!reducedMotion()) this.shock = Math.max(this.shock, power) }
  /** `heat` = Lavaschein vom Fenster 0..1 */
  update(dt: number, time: number, heat: number) {
    if (this.left > 0) { this.left = Math.max(0, this.left - dt); const t = 1 - this.left / this.dur; this.level = lerp(this.from, this.to, t * t * (3 - 2 * t)) }
    this.shock = Math.max(0, this.shock - dt * 1.6)
    const { stage, base } = this, flick = 1 - 0.3 * this.shock * (0.5 + 0.5 * Math.sin(time * 47) * Math.sin(time * 13)), level = this.level
    // Über 1 nur wenig heller, sonst liefe das Kartenweiß ins Glühen
    const k = (level > 1 ? 1 + (level - 1) * 0.2 : level) * flick
    stage.lamp.intensity = base.lamp * lerp(0.05, 1, k); stage.scene.environmentIntensity = base.env * lerp(0.4, 1, k); stage.fill.intensity = base.fill * lerp(0.2, 1, k)
    stage.moon.intensity = base.moon * lerp(1.6, 1, clamp(k)) + 1.5 * heat
    stage.moon.color.copy(base.moonColor); if (heat > 0.001) stage.moon.color.lerp(LAVA, Math.min(1, heat * 1.6))
    return level * flick
  }
}
import * as THREE from 'three'
const LAVA = new THREE.Color('#ff4a1c')
