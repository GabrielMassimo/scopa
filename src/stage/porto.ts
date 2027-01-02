import * as THREE from 'three'
import { reducedMotion } from '../core/util.ts'
import { keepEnv } from './keepenv.ts'
import { makeHarbourLight } from './porto/environment.ts'
import { Harbour } from './porto/harbour.ts'
import { Planks } from './porto/planks.ts'
import { Rockets } from './porto/rockets.ts'
import { Tide } from './porto/tide.ts'
import type { Scenery } from './scenery.ts'
import type { Stage } from './stage.ts'
import { Espresso } from './table/espresso.ts'
import type { LightBase } from './table/light.ts'

/** Laterne links, kühler Abendhimmel von rechts hinten. Das Kartenweiß bleibt wie im Café */
const LIGHT: LightBase = { lamp: 480, moon: 0.5, fill: 1, env: 0.25, lampColor: 0xfffaf5, moonColor: 0x9db8f0, skyColor: 0xfaf4ec, groundColor: 0x6f7a80 }
const CORAL = '#E8543A', LEMON = '#F6C83A', FOAM = '#F3F7E6', SEA = '#3FC4B6', ROSE = '#F08A6B'
/** Festino di Santa Rosalia: Knall in Sekunden nach dem Auslösen, Ort im Bildraum, Größe, Farben, Muster. Die ersten drei liegen auf den Schlägen des Klangs `eruption` */
const FEST = {
  hoch: [[0.77, 318, 34, 1.45, CORAL, LEMON, 0], [1.3, 716, 22, 1.4, LEMON, FOAM, 1], [1.85, 512, 30, 2.5, SEA, FOAM, 0], [2.35, 300, 10, 1.05, ROSE, FOAM, 2], [2.8, 730, 40, 1.25, CORAL, LEMON, 0]],
  quer: [[0.77, 250, 104, 1.05, CORAL, LEMON, 0], [1.3, 800, 92, 1.05, LEMON, FOAM, 1], [1.85, 512, 120, 2.1, SEA, FOAM, 0], [1.05, 1130, 110, 0.95, ROSE, FOAM, 2], [1.6, -110, 100, 0.95, FOAM, SEA, 2], [2.35, 1390, 96, 0.9, CORAL, FOAM, 0], [2.8, 160, 84, 0.8, LEMON, CORAL, 1]],
} as const

/** Der alte Hafen von Palermo zur blauen Stunde: Planken statt Marmor, Feuerwerk statt Ätna, der Espresso ist derselbe. */
export async function createPorto(stage: Stage, pause: () => Promise<unknown>): Promise<Scenery> {
  const table = new THREE.Group(), back = new THREE.Group(), planks = new Planks(stage), espresso = new Espresso(stage, new THREE.Color(0.012, 0.03, 0.04)), harbour = new Harbour(stage.renderer), rockets = new Rockets(stage.clock, harbour.mask), tide = new Tide()
  table.add(planks.mesh, espresso.group, tide.mesh); back.add(harbour.mesh, rockets.mesh)
  for (const p of [planks, espresso, harbour]) p.ready.catch(() => {}) // gemeldet wird ein Fehler erst über `ready` unten
  await pause()
  const environment = keepEnv(stage.renderer, () => makeHarbourLight(stage.renderer))
  await pause()
  const shine = new THREE.Color()
  let last = -99, wide = false
  return {
    id: 'porto', back, table, environment, light: LIGHT, glow: rockets.glow, shine, ready: Promise.all([planks.ready, espresso.ready, harbour.ready]),
    get heat() { return rockets.heat },
    update(dt, time, level) {
      rockets.update(dt, time); shine.copy(rockets.glow).multiplyScalar(0.7)
      harbour.update(time, level, rockets.heat, rockets.glow); planks.update(dt, time, level); espresso.update(dt, time, level); tide.update(dt, time, level)
    },
    erupt(power) {
      // Zweimal kurz nacheinander gerufen bleibt es bei einem Fest
      const now = stage.clock.time; if (Math.abs(now - last) < 0.4) return; last = now
      const all = FEST[wide ? 'quer' : 'hoch'], list = power > 0.8 ? all : all.slice(0, reducedMotion() ? 1 : 3)
      for (const [at, x, y, size, c, tip, kind] of list) void stage.clock.wait(Math.max(0, at - 0.5), { real: true }).then(() => rockets.shoot(x, y, size * (0.75 + 0.25 * power), c, tip, { kind, real: true, power: Math.min(1, size * 0.8) * power }))
    },
    jolt: (at, p) => espresso.jolt(at, p),
    veins: (at, p, dur, color) => planks.start(at, p, dur, color),
    layout(aspect) { wide = aspect > 0.95; planks.layout(aspect); espresso.place(aspect); tide.layout(aspect) },
    rocket: (x, y, size, color, tip) => rockets.shoot(x, y, size, color, tip),
    wash: (seconds) => tide.start(seconds),
  }
}
