import * as THREE from 'three'
import { clamp, lerp, reducedMotion } from '../../core/util.ts'
import type { Stage } from '../stage.ts'

/** Grundwerte bei vollem Licht. Farben wie in stage.ts, wenn nichts anderes steht */
export interface LightBase { lamp: number; moon: number; fill: number; env: number; lampColor: number; moonColor: number; skyColor: number; groundColor: number }
/** Warme Wandlampe, kühle Nacht im Fenster. Dieselben Werte wie in stage.ts */
export const CAFFE_LIGHT: LightBase = { lamp: 480, moon: 0.25, fill: 1, env: 0.25, lampColor: 0xfffaf5, moonColor: 0x9db8f0, skyColor: 0xfff4e8, groundColor: 0x8a7058 }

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
  private base = CAFFE_LIGHT
  private moon = new THREE.Color(CAFFE_LIGHT.moonColor)
  /** Farbe des großen Scheins: Lava oder Feuerwerk. Darf sich laufend ändern */
  private glow = new THREE.Color()
  constructor(stage: Stage) { this.stage = stage }
  /** Neuer Ort: andere Lampen */
  use(base: LightBase, glow: THREE.Color) {
    this.base = base; this.glow = glow; this.moon.set(base.moonColor)
    const { lamp, fill } = this.stage; lamp.color.set(base.lampColor); fill.color.set(base.skyColor); fill.groundColor.set(base.groundColor)
  }
  mood(level: number, dur: number) { this.from = this.level; this.to = clamp(level, 0, 1.5); this.dur = this.left = Math.max(1e-3, dur); if (dur <= 0) { this.level = this.to; this.left = 0 } }
  jolt(power: number) { if (!reducedMotion()) this.shock = Math.max(this.shock, power) }
  /** `heat` = Schein des großen Ereignisses von rechts hinten, 0..1 */
  update(dt: number, time: number, heat: number) {
    if (this.left > 0) { this.left = Math.max(0, this.left - dt); const t = 1 - this.left / this.dur; this.level = lerp(this.from, this.to, t * t * (3 - 2 * t)) }
    this.shock = Math.max(0, this.shock - dt * 1.6)
    const { stage, base } = this, flick = 1 - 0.3 * this.shock * (0.5 + 0.5 * Math.sin(time * 47) * Math.sin(time * 13)), level = this.level
    // Über 1 nur wenig heller, sonst liefe das Kartenweiß ins Glühen
    const k = (level > 1 ? 1 + (level - 1) * 0.2 : level) * flick
    stage.lamp.intensity = base.lamp * lerp(0.05, 1, k); stage.scene.environmentIntensity = base.env * lerp(0.4, 1, k); stage.fill.intensity = base.fill * lerp(0.2, 1, k)
    stage.moon.intensity = base.moon * lerp(1.6, 1, clamp(k)) + 1.5 * heat
    stage.moon.color.copy(this.moon); if (heat > 0.001) stage.moon.color.lerp(this.glow, Math.min(1, heat * 1.6))
    return level * flick
  }
}
