import * as THREE from 'three'
import type { Stage } from './stage.ts'
import { makeRim } from './table/brass.ts'
import { Espresso } from './table/espresso.ts'
import { Lamp } from './table/lamp.ts'
import { Marble } from './table/marble.ts'
import { makeNoise } from './table/noise.ts'

/** Marmortisch mit Messingkante, Espresso, Lampe und Rauch. */
export interface Table {
  readonly group: THREE.Group
  update(dt: number, time: number): void
  jolt(at: THREE.Vector3, power: number): void
  veins(at: THREE.Vector3, power: number, dur: number, color: THREE.ColorRepresentation): void
  mood(level: number, dur: number): void
  layout(aspect: number): void
}
export async function createTable(stage: Stage, pause: () => Promise<unknown>): Promise<Table> {
  const group = new THREE.Group(), noise = makeNoise()
  const marble = new Marble(stage, noise)
  await pause()
  const espresso = new Espresso(stage, noise), lamp = new Lamp(stage, noise)
  await pause()
  group.add(marble.mesh, makeRim(), espresso.group, espresso.loose, lamp.group)
  return {
    group,
    update(dt, time) { marble.update(dt, time); lamp.update(dt, time); espresso.update(dt, time, lamp.level) },
    jolt(at, power) { espresso.jolt(at, power); lamp.jolt(at, power) },
    veins: (at, power, dur, color) => marble.start(at, power, dur, color),
    mood: (level, dur) => lamp.mood(level, dur),
    layout(aspect) { espresso.place(aspect); marble.layout(); lamp.layout(aspect) },
  }
}
