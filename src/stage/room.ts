import * as THREE from 'three'
import { clamp, reducedMotion } from '../core/util.ts'
import { G } from './room/dims.ts'
import { keepEnv } from './keepenv.ts'
import { makeEnvironment } from './room/environment.ts'
import { createEtna } from './room/etna.ts'
import { createGlow } from './room/glow.ts'
import { createInterior } from './room/interior.ts'
import { Lens } from './room/lens.ts'
import { makeShared } from './room/shader.ts'
import type { Stage } from './stage.ts'

/** Das Café im Halbdunkel und das Fenster mit dem Ätna. Eigene kleine Szene, siehe room/lens.ts. */
export interface Room {
  readonly group: THREE.Group
  readonly environment: THREE.Texture
  update(dt: number, time: number): void
  erupt(power: number): void
  /** Flaschen und Bilder zittern */
  rattle(power: number): void
  /** 1 = normal, 0 = fast dunkel */
  mood(level: number, dur: number): void
  layout(aspect: number): void
}
const LAVA = new THREE.Color(1, 0.155, 0.03), LAVA_MOON = new THREE.Color('#ff4a1c')

export async function createRoom(stage: Stage, pause: () => Promise<unknown>): Promise<Room> {
  const scene = new THREE.Scene(), sh = makeShared(), etna = createEtna(sh, stage.q.particles), lens = new Lens(stage, scene, (steep) => { sh.uSteep.value = steep }), group = new THREE.Group()
  scene.matrixWorldAutoUpdate = true
  scene.add(createInterior(sh), etna.group, createGlow(sh)); group.add(lens.backdrop); group.userData.lens = lens
  const moonColor = stage.moon.color.clone(), moonIn = sh.uMoon.value.clone()
  let level = 1, from = 1, to = 1, left = 0, span = 1, shake = 0, red = false, base = stage.moon.intensity, wrote = NaN
  lens.compile()
  await pause()
  const environment = keepEnv(stage.renderer, () => makeEnvironment(stage.renderer))
  await pause()
  return {
    group, environment,
    update(dt, time) {
      sh.uTime.value = time
      etna.update(dt, time)
      // Raumlicht dimmen, jede Lampe flackert ein wenig anders
      if (left > 0) { left = Math.max(0, left - dt); const t = 1 - left / span; level = from + (to - from) * t * t * (3 - 2 * t) }
      const calm = reducedMotion(), dip = 1 - 0.35 * clamp(etna.tremble) * (calm ? 0 : 0.5 + 0.5 * Math.sin(time * 23) * Math.sin(time * 9.1)), g = sh.uGroup.value
      const flick = (k: number, deep: number) => (calm ? 1 : 1 - deep * (0.5 + 0.5 * Math.sin(time * (2.1 + k) + k * 5) * Math.sin(time * (5.3 + k * 1.7))))
      g[G.lamp] = level; g[G.bar] = level * dip * flick(0.3, 0.03); g[G.wall] = level * dip * flick(1.1, 0.05); g[G.shelf] = (0.12 + 0.88 * level) * dip; g[G.candle] = (0.25 + 0.75 * level) * flick(2.3, 0.12)
      sh.uAmb.value = 0.25 + 0.75 * level
      // Lavaschein: Fensterlicht im Raum und das vorhandene Mondlicht auf Tisch und Karten
      const l = etna.light; sh.uLava.value.copy(LAVA).multiplyScalar(l * 2.1); sh.uMoon.value.copy(moonIn).multiplyScalar((0.45 + 0.55 * level) * (1 - 0.7 * Math.min(1, l)))
      // table.ts dimmt das Mondlicht ebenfalls: Wer es zuletzt gesetzt hat, bestimmt die Grundhelligkeit
      const m = stage.moon; if (m.intensity !== wrote) base = m.intensity
      if (l > 0.001) { red = true; m.color.copy(moonColor).lerp(LAVA_MOON, Math.min(1, l * 1.6)); wrote = m.intensity = base + 1.1 * l }
      else if (red) { red = false; m.color.copy(moonColor); m.intensity = base; wrote = NaN }
      shake = Math.max(shake * Math.exp(-dt * 2.6), etna.tremble * 0.45); if (shake < 0.002) shake = 0
      sh.uShake.value = calm ? 0 : shake
      lens.pull = etna.active && l > 0.05 ? 1 : 0; lens.update(dt); if (l > 0.001 || shake > 0) lens.touch()
    },
    erupt(power) { etna.erupt(power) },
    rattle(power) { shake = Math.max(shake, clamp(power)) },
    mood(v, dur) { from = level; to = clamp(v, 0, 1.4); span = Math.max(0.001, dur); left = span; if (dur <= 0) { level = to; left = 0 } },
    layout() { lens.touch() },
  }
}
