import type * as THREE from 'three'
import type { PlaceId } from './places.ts'
import type { LightBase } from './table/light.ts'

/** Ein Ort: alles, was um die Karten herum steht. Karten, Gegner, Kamera und Licht selbst gehören der Welt. */
export interface Scenery {
  readonly id: PlaceId
  /** Stehende Bilder im Bildraum (salon/pictures.ts), liegen hinter dem Gegner (renderOrder unter -800) */
  readonly back: THREE.Object3D
  /** Tischplatte und Gedeck, Oberseite bei y = 0 */
  readonly table: THREE.Object3D
  /** Umgebungslicht für Karten und Metall */
  readonly environment: THREE.Texture
  /** Alle Bilder sind da */
  readonly ready: Promise<unknown>
  /** Grundwerte von Lampe, Mond und Fülllicht */
  readonly light: LightBase
  /** Schein des großen Ereignisses 0..1 (Ätna, Feuerwerk) */
  readonly heat: number
  /** Seine Farbe auf Tisch und Karten (`glow`) und auf dem gemalten Gegner (`shine`). Darf sich laufend ändern */
  readonly glow: THREE.Color
  readonly shine: THREE.Color
  /** `level`: Helligkeit im Raum aus Light, 1 = normal, 0 = fast dunkel */
  update(dt: number, time: number, level: number): void
  /** Das große Ereignis im Hintergrund, 0..1. Steigt in 0,2 s, hält 0,9 bis 2,8 s, klingt von selbst ab */
  erupt(power: number): void
  /** Schlag auf den Tisch: Gedeck wackelt */
  jolt(at: THREE.Vector3, power: number): void
  layout(aspect: number): void
  /** Licht läuft von einem Punkt aus durch die Fugen des Tisches und verlischt. Fehlt im Café, der Marmor ist dicht */
  readonly veins?: (at: THREE.Vector3, power: number, dur: number, color: THREE.ColorRepresentation) => void
  /** Rakete am offenen Himmel, Ort im Bildraum. Erfüllt sich beim Knall nach 0,5 s. Fehlt im Café, dort malt count/fireworks.ts sie ins Fenster */
  readonly rocket?: (x: number, y: number, size: number, color: THREE.ColorRepresentation, tip: THREE.ColorRepresentation) => Promise<void>
  /** Wasser läuft in `seconds` einmal über den Tisch und nimmt mit, was darauf liegt (nur gemalt). Fehlt im Café */
  readonly wash?: (seconds: number) => void
}
