import * as THREE from 'three'
import { createCaffe } from './caffe.ts'
import { framing } from './camera.ts'
import type { PlaceId } from './places.ts'
import { createPorto } from './porto.ts'
import { Guest } from './salon/guest.ts'
import type { Scenery } from './scenery.ts'
import type { Stage } from './stage.ts'
import { Light } from './table/light.ts'

/** Alles um die Karten herum: der Ort mit seinem Tisch, der Gegner und das Licht. */
export interface World {
  readonly group: THREE.Group
  /** Wo gerade gespielt wird. Effekte wählen danach Farben und Formen */
  readonly place: PlaceId
  /** Wer gegenüber sitzt, samt Mienenspiel */
  readonly guest: Guest
  /** Holt einen Ort samt Bildern, ohne ihn zu zeigen. Liefert, was davon in der Szene stehen wird */
  fetch(place: PlaceId): Promise<THREE.Object3D[]>
  /** Stellt einen geholten Ort hin, von einem Bild zum nächsten */
  show(place: PlaceId): void
  update(dt: number, time: number): void
  /** Das große Ereignis im Hintergrund, 0..1: Der Ätna bricht aus, am Hafen steigt das Feuerwerk. Klingt in einigen Sekunden von selbst ab */
  erupt(power: number): void
  /** Schlag auf den Tisch an dieser Stelle, 0..1: Das Gedeck klirrt, der Löffel springt, ab 0.45 flackert das Licht */
  jolt(at: THREE.Vector3, power: number): void
  /** Licht läuft von einem Punkt aus durch den Tisch und verlischt wieder: Meeresleuchten in den Fugen der Planken, power 0..1. Wirkt am stärksten bei gedimmtem Licht. Der Marmor im Café leuchtet nicht, dort geschieht nichts */
  veins(at: THREE.Vector3, power: number, dur?: number, color?: THREE.ColorRepresentation): void
  /** Raumlicht: 1 = normal, 0 = fast dunkel, für große Momente */
  mood(level: number, dur?: number): void
  /** Punkt des Bildraums (salon/pictures.ts) als Ort in der Welt, z. B. der Krater oder das Gesicht */
  spot(x: number, y: number): THREE.Vector3
  /** Rakete am offenen Himmel, siehe Scenery. `null`, wo es keinen gibt */
  readonly rocket: NonNullable<Scenery['rocket']> | null
  /** Welle über den Tisch, siehe Scenery. `null`, wo kein Meer ist */
  readonly wash: NonNullable<Scenery['wash']> | null
  /** Bildformat (Breite / Höhe) hat sich geändert */
  layout(aspect: number): void
}
const MAKE = { caffe: createCaffe, porto: createPorto }

export async function createWorld(stage: Stage, first: PlaceId, pause: () => Promise<unknown>): Promise<World> {
  const group = new THREE.Group(), salon = new THREE.Group(), guest = new Guest(stage.renderer), light = new Light(stage)
  const known = new Map<PlaceId, Promise<Scenery>>(), built = new Map<PlaceId, Scenery>()
  let aspect = 1
  const get = (place: PlaceId, wait: () => Promise<unknown>) => {
    let p = known.get(place)
    if (!p) { p = MAKE[place](stage, wait); known.set(place, p); p.then((s) => { built.set(place, s); s.layout(aspect) }, () => { known.delete(place) }) }
    return p
  }
  let now = await get(first, pause)
  // Fehlen beim Start die Bilder des Hafens, geht es im Café los. Vergessen, damit der nächste Versuch neu lädt
  if (first !== 'caffe' && !(await now.ready.then(() => true, () => false))) { known.delete(first); built.delete(first); now = await get('caffe', pause) }
  // Die Kulisse steht genau dort, wo der Tisch aufhört, und schaut in die Kamera
  const put = (s: Scenery) => { salon.remove(now.back); group.remove(now.table); now = s; salon.add(s.back); group.add(s.table); light.use(s.light, s.glow); stage.scene.environment = s.environment }
  salon.add(guest.mesh); group.add(salon); put(now)
  await now.ready.catch(() => {})
  return {
    group, guest,
    get place() { return now.id },
    async fetch(place) {
      const s = await get(place, () => new Promise((ok) => setTimeout(ok)))
      // Fehlt ein Bild, wird der Ort vergessen: Der nächste Versuch lädt neu
      try { await s.ready } catch (e) { known.delete(place); built.delete(place); throw e }
      return [s.back, s.table]
    },
    show(place) { const s = built.get(place); if (s && s !== now) put(s) },
    update(dt, time) { const l = light.update(dt, time, now.heat); now.update(dt, time, l); guest.update(dt, time, l, now.heat, now.shine) },
    erupt: (p) => now.erupt(p),
    jolt(at, p) { now.jolt(at, p); if (p > 0.45) light.jolt(p - 0.3) },
    veins: (at, p, dur = 1.6, color = 0xffb53a) => now.veins?.(at, p, dur, color),
    mood: (level, dur = 0.5) => light.mood(level, dur),
    spot: (x, y) => { salon.updateWorldMatrix(true, false); return new THREE.Vector3(x - 512, 575 - y, 0).applyMatrix4(salon.matrixWorld) },
    get rocket() { return now.rocket ?? null },
    get wash() { return now.wash ?? null },
    layout(a) {
      aspect = a; const f = framing(a)
      salon.position.set(0, 0, f.edgeZ); salon.rotation.x = -f.pitch; salon.scale.setScalar(f.unit); salon.updateMatrixWorld(true); for (const s of built.values()) s.layout(a)
    },
  }
}
