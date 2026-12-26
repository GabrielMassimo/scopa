import * as THREE from 'three'
import { createRoom } from './room.ts'
import type { Stage } from './stage.ts'
import { createTable } from './table.ts'

/** Alles um die Karten herum: Marmortisch, Espresso, Lampe, Café, Fenster mit Ätna. */
export interface World {
  readonly group: THREE.Group
  /** Umgebungslicht für Karten und Metall */
  readonly environment: THREE.Texture
  update(dt: number, time: number): void
  /** Ausbruch des Ätna vor dem Fenster, 0..1. Klingt in einigen Sekunden von selbst ab */
  erupt(power: number): void
  /** Schlag auf den Tisch an dieser Stelle, 0..1: Tasse klirrt, Löffel springt, Lampe pendelt, ab 0.6 zittern Flaschen */
  jolt(at: THREE.Vector3, power: number): void
  /** Goldadern im Marmor leuchten von einem Punkt aus auf und verlöschen wieder. power 0..1 */
  veins(at: THREE.Vector3, power: number, dur?: number, color?: THREE.ColorRepresentation): void
  /** Raumlicht: 1 = normal, 0 = fast dunkel (Lampe gedimmt), für große Momente */
  mood(level: number, dur?: number): void
  /** Bildformat (Breite / Höhe) hat sich geändert */
  layout(aspect: number): void
}
/** `pause` lässt den Browser zwischen den Bauteilen kurz Luft holen, sonst steht die Ladeanzeige still. Wird viermal gerufen, jede Pause kostet beim Start ein wenig. */
export async function createWorld(stage: Stage, pause: () => Promise<unknown>): Promise<World> {
  const table = await createTable(stage, pause), room = await createRoom(stage, pause), group = new THREE.Group()
  group.add(table.group, room.group)
  return {
    group, environment: room.environment,
    update(dt, time) { table.update(dt, time); room.update(dt, time) },
    erupt: (p) => room.erupt(p),
    jolt(at, p) { table.jolt(at, p); if (p >= 0.6) room.rattle(p) },
    veins: (at, p, dur = 1.6, color = 0xffb53a) => table.veins(at, p, dur, color),
    mood(level, dur = 0.5) { table.mood(level, dur); room.mood(level, dur) },
    layout(a) { table.layout(a); room.layout(a) },
  }
}
