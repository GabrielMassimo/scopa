import type * as THREE from 'three'
import type { Clock } from '../core/clock.ts'
import type { Stage } from '../stage/stage.ts'
import type { World } from '../stage/world.ts'
import type { CardView, Pose } from '../cards/card.ts'
import type { Layout } from '../cards/layout.ts'
import type { CardTextures } from '../cards/textures.ts'
import type { GameAudio } from '../audio/audio.ts'
import type { Player } from '../game/types.ts'
import type { Labels } from '../ui/labels.ts'

/** Alles, was ein Effekt zum Arbeiten braucht. */
export interface Fx {
  stage: Stage
  clock: Clock
  /** Alle 40 Karten, Stelle = Kennung */
  cards: CardView[]
  tex: CardTextures
  layout: Layout
  audio: GameAudio
  world: World
  labels: Labels
  /** Kurzer Lichtschein in der Szene (Lichter liegen bereit, nie eigene Lichter hinzufügen: Das übersetzt alle Materialien neu und ruckelt) */
  light(at: THREE.Vector3, color: THREE.ColorRepresentation, intensity: number, dur: number, distance?: number): Promise<void>
}

/** Angaben zu einem Stich */
export interface Take {
  /** gespielte Karte, liegt noch in der Hand */
  card: CardView
  /** genommene Tischkarten */
  taken: CardView[]
  player: Player
  /** Endlage im Stapel: erst die genommenen Karten in Reihenfolge, zuletzt die gespielte */
  toPile: Pose[]
}
