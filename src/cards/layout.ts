import * as THREE from 'three'
import { lerp, smooth } from '../core/util.ts'
import type { CardId, Player } from '../game/types.ts'
import { CARD_T, CARD_H } from './geometry.ts'
import { pose, type Pose } from './card.ts'

/** Fester kleiner Winkel je Karte, damit es wie von Hand gelegt aussieht */
const jitter = (id: CardId, k = 1) => (Math.sin(id * 127.1 + k * 311.7) * 43758.5453) % 1
export const rest = CARD_T / 2 + 0.004

/** Wo Karten liegen, je nach Bildformat (aspect = Breite / Höhe). */
export class Layout {
  aspect = 0.46
  get wide() { return smooth(0.6, 1.35, this.aspect) }

  /** Plätze der Tischkarten. Reihenfolge bleibt, damit nichts unnötig springt. */
  table(ids: readonly CardId[]): Pose[] {
    const n = ids.length, w = this.wide
    const maxCols = w > 0.5 ? 7 : 4
    const rows = Math.max(1, Math.ceil(n / maxCols)), cols = Math.min(maxCols, Math.max(Math.ceil(n / rows), Math.min(n, w > 0.5 ? 5 : n <= 3 ? 3 : Math.ceil(n / rows))))
    const scale = rows <= 2 ? 1 : lerp(0.9, 0.8, Math.min(1, rows - 3)) * (w > 0.5 ? 0.85 : 1)
    const dx = (w > 0.5 ? 1.24 : 1.2) * scale, dz = (CARD_H + 0.2) * scale
    const zMid = lerp(-0.45, -0.35, w)
    return ids.map((id, i) => {
      const r = Math.floor(i / cols), c = i % cols, inRow = r === rows - 1 ? n - cols * (rows - 1) : cols
      const x = (c - (inRow - 1) / 2) * dx + jitter(id, 1) * 0.05, z = zMid + (r - (rows - 1) / 2) * dz + jitter(id, 2) * 0.05
      return pose(x, rest + i * 0.0015, z, { yaw: jitter(id, 3) * 0.06, scale })
    })
  }
  /** Handkarten. Der Mensch hält seine leicht aufgefächert zur Kamera. */
  hand(player: Player, count: number, i: number): Pose {
    const w = this.wide, m = i - (count - 1) / 2
    if (player === 0) {
      const s = lerp(1.18, 1.12, w)
      return pose(m * lerp(1.3, 1.26, w) * s * 0.98, 0.75 + (0.06 - Math.abs(m) * 0.05), lerp(4.35, 3.55, w) + Math.abs(m) * 0.1, { pitch: 0.42, yaw: -m * 0.075, scale: s })
    }
    const s = lerp(0.72, 0.85, w)
    return pose(m * 0.82 * s, 0.35, lerp(-4.45, -3.75, w) - Math.abs(m) * 0.05, { pitch: 0.3, yaw: Math.PI + m * 0.1, faceDown: true, scale: s })
  }
  /** Eigener Stapel genommener Karten. Scopa-Karten liegen quer und offen darin. */
  pile(player: Player, index: number, scopa = false): Pose {
    const w = this.wide, s = lerp(0.6, 0.78, w)
    const x = lerp(2.12, 4.6, w), z = player === 0 ? lerp(2.35, 2.7, w) : lerp(-3.35, -3.1, w)
    const side = player === 0 ? 1 : -1
    return pose(x * side + (scopa ? -0.42 * s * side : 0) + jitter(index, 4) * 0.02, rest + index * CARD_T * 1.02 * s, z + jitter(index, 5) * 0.02, { yaw: jitter(index, 6) * 0.08 + (scopa ? Math.PI / 2 : 0), faceDown: !scopa, scale: s })
  }
  /** Rest des Kartenstapels, immer oben rechts. Unten links steht der Espresso. */
  deck(index: number): Pose {
    const w = this.wide, s = lerp(0.6, 0.78, w)
    return pose(lerp(2.12, 4.6, w), rest + index * CARD_T * s, lerp(-3.35, -3.1, w), { faceDown: true, yaw: jitter(index, 7) * 0.02, scale: s })
  }
  /** Mitte des freien Platzes für die Espressotasse */
  get espresso() { const w = this.wide; return new THREE.Vector3(lerp(-2.05, -4.7, w), 0, lerp(2.3, 2.3, w)) }
  /** Punkt über dem Tisch, an dem große Momente spielen */
  center(y = 2.4) { return new THREE.Vector3(0, y, 0.2) }
}
