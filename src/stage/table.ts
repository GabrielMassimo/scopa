import * as THREE from 'three'
import { framing } from './camera.ts'
import type { Stage } from './stage.ts'
import { Espresso } from './table/espresso.ts'
import { Light } from './table/light.ts'
import { Marble } from './table/marble.ts'
import { makeNoise } from './table/noise.ts'

/** Marmortisch, Espresso und das Licht darüber. */
export function createTable(stage: Stage) {
  const group = new THREE.Group(), noise = makeNoise(), marble = new Marble(stage, noise), espresso = new Espresso(stage), light = new Light(stage)
  let tilt = 1
  group.add(marble.mesh, espresso.group)
  return {
    group, ready: Promise.all([marble.ready, espresso.ready]),
    /** Gibt die Helligkeit im Raum zurück */
    update(dt: number, time: number, heat: number) { const l = light.update(dt, time, heat); marble.level = l; marble.update(dt, time); espresso.update(dt, time, l, tilt); return l },
    jolt(at: THREE.Vector3, power: number) { espresso.jolt(at, power); if (power > 0.45) light.jolt(power - 0.3) },
    veins: (at: THREE.Vector3, power: number, dur: number, color: THREE.ColorRepresentation) => marble.start(at, power, dur, color),
    mood: (level: number, dur: number) => light.mood(level, dur),
    layout(aspect: number) { espresso.place(aspect); marble.layout(aspect); tilt = framing(aspect).pitch * 0.6 },
  }
}
