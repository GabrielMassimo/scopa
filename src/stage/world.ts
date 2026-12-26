import * as THREE from 'three'
import { framing } from './camera.ts'
import { keepEnv } from './keepenv.ts'
import { makeEnvironment } from './room/environment.ts'
import { Backdrop } from './salon/backdrop.ts'
import { Guest } from './salon/guest.ts'
import type { Stage } from './stage.ts'
import { createTable } from './table.ts'

/** Alles um die Karten herum: das gemalte Café mit dem Ätna im Fenster, der Gegner, Marmortisch und Espresso. */
export interface World {
  readonly group: THREE.Group
  /** Umgebungslicht für Karten und Metall */
  readonly environment: THREE.Texture
  /** Wer gegenüber sitzt, samt Mienenspiel */
  readonly guest: Guest
  /** Wartet auf die Bilder des Raums */
  readonly ready: Promise<unknown>
  update(dt: number, time: number): void
  /** Ausbruch des Ätna im Fenster, 0..1. Klingt in einigen Sekunden von selbst ab */
  erupt(power: number): void
  /** Schlag auf den Tisch an dieser Stelle, 0..1: Tasse klirrt, Löffel springt, ab 0.45 flackert das Licht */
  jolt(at: THREE.Vector3, power: number): void
  /** Gold läuft von einem Punkt aus durch die Adern im Marmor und verlischt wieder. power 0..1. Wirkt am stärksten bei gedimmtem Licht */
  veins(at: THREE.Vector3, power: number, dur?: number, color?: THREE.ColorRepresentation): void
  /** Raumlicht: 1 = normal, 0 = fast dunkel, für große Momente */
  mood(level: number, dur?: number): void
  /** Punkt des Bildraums (salon/pictures.ts) als Ort in der Welt, z. B. der Krater oder das Gesicht */
  spot(x: number, y: number): THREE.Vector3
  /** Bildformat (Breite / Höhe) hat sich geändert */
  layout(aspect: number): void
}
export async function createWorld(stage: Stage, pause: () => Promise<unknown>): Promise<World> {
  const table = createTable(stage), group = new THREE.Group(), salon = new THREE.Group()
  await pause()
  const backdrop = new Backdrop(stage.renderer), guest = new Guest(stage.renderer)
  await pause()
  const environment = keepEnv(stage.renderer, () => makeEnvironment(stage.renderer))
  await pause()
  // Die Kulisse steht genau dort, wo der Tisch aufhört, und schaut in die Kamera
  salon.add(backdrop.mesh, guest.mesh); group.add(salon, table.group)
  return {
    group, environment, guest, ready: Promise.all([table.ready, backdrop.ready]),
    update(dt, time) { const l = table.update(dt, time, backdrop.heat); backdrop.update(dt, time, l); guest.update(dt, time, l, backdrop.heat) },
    erupt: (p) => backdrop.erupt(p),
    jolt: (at, p) => table.jolt(at, p),
    veins: (at, p, dur = 1.6, color = 0xffb53a) => table.veins(at, p, dur, color),
    mood: (level, dur = 0.5) => table.mood(level, dur),
    spot: (x, y) => { salon.updateWorldMatrix(true, false); return new THREE.Vector3(x - 512, 575 - y, 0).applyMatrix4(salon.matrixWorld) },
    layout(a) {
      const f = framing(a)
      salon.position.set(0, 0, f.edgeZ); salon.rotation.x = -f.pitch; salon.scale.setScalar(f.unit); salon.updateMatrixWorld(true); table.layout(a)
    },
  }
}
