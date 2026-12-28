import * as THREE from 'three'
import { framing } from './camera.ts'
import { keepEnv } from './keepenv.ts'
import { makeEnvironment } from './room/environment.ts'
import { Backdrop } from './salon/backdrop.ts'
import type { Scenery } from './scenery.ts'
import type { Stage } from './stage.ts'
import { Espresso } from './table/espresso.ts'
import { CAFFE_LIGHT } from './table/light.ts'
import { Marble } from './table/marble.ts'
import { makeNoise } from './table/noise.ts'

/** Das gemalte Café mit dem Ätna im Fenster, Marmortisch und Espresso. */
export async function createCaffe(stage: Stage, pause: () => Promise<unknown>): Promise<Scenery> {
  const table = new THREE.Group(), marble = new Marble(stage, makeNoise()), espresso = new Espresso(stage)
  let tilt = 1
  for (const p of [marble, espresso]) p.ready.catch(() => {}) // gemeldet wird ein Fehler erst über `ready` unten
  table.add(marble.mesh, espresso.group)
  await pause()
  const backdrop = new Backdrop(stage.renderer)
  backdrop.ready.catch(() => {})
  await pause()
  const environment = keepEnv(stage.renderer, () => makeEnvironment(stage.renderer))
  await pause()
  return {
    id: 'caffe', back: backdrop.mesh, table, environment, light: CAFFE_LIGHT, glow: new THREE.Color('#ff4a1c'), shine: new THREE.Color(1, 0.24, 0.05), ready: Promise.all([marble.ready, espresso.ready, backdrop.ready]),
    get heat() { return backdrop.heat },
    update(dt, time, level) { marble.level = level; marble.update(dt, time); espresso.update(dt, time, level, tilt); backdrop.update(dt, time, level) },
    erupt: (p) => backdrop.erupt(p),
    jolt: (at, p) => espresso.jolt(at, p),
    veins: (at, p, dur, color) => marble.start(at, p, dur, color),
    layout(aspect) { espresso.place(aspect); marble.layout(aspect); tilt = framing(aspect).pitch * 0.6 },
  }
}
