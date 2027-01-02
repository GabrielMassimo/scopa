import * as THREE from 'three'
import { lerp, smooth } from '../core/util.ts'
import type { CardId, Player } from '../game/types.ts'
import { framing, STONE_R } from '../stage/camera.ts'
import { CARD_T, CARD_H } from './geometry.ts'
import { pose, type Pose } from './card.ts'

/** Fester kleiner Winkel je Karte, damit es wie von Hand gelegt aussieht */
const jitter = (id: CardId, k = 1) => (Math.sin(id * 127.1 + k * 311.7) * 43758.5453) % 1
export const rest = CARD_T / 2 + 0.004
/** Im Reststapel liegt jede Karte so viel dicker auf der nächsten, sonst sähe man ihn im steilen Blick kaum schrumpfen */
export const DECK_THICK = 1.5

/**
 * Wo Karten liegen, je nach Bildformat (aspect = Breite / Höhe).
 * Sichtbarer Tisch: Hochformat x ±2.2, z -2.1 (Kante beim Gegner) bis 4.1. Querformat x ±6.8, z -1.9 bis 3.1.
 */
export class Layout {
  aspect = 0.46
  /** Hochkant rückt die eigene Hand so viel vom unteren Bildrand weg, siehe handLift in app/rim.ts */
  lift = 0
  get wide() { return smooth(0.6, 1.35, this.aspect) }
  /** Vom Tisch ist nach links und rechts so viel zu sehen */
  private get reach() { return Math.max(2.25, lerp(4.88, 4.04, this.wide) * this.aspect) }
  /** Reststapel: Mitte und Größe. Hochkant liegt er gleich neben der Hand des Gegners und rückt nach rechts, sobald daneben auch dessen Stapel ins Bild passt */
  private get stock() {
    const r = this.reach, scale = lerp(0.62, 0.78, smooth(4.6, 5.9, r))
    return { x: this.wide < 0.5 ? Math.max(1.35, Math.min(2.7, r - 1)) : Math.min(5.9, r - 0.32) - (CARD_H / 2) * scale, scale }
  }

  /** Genommene Karten des Gegners: Größe und Mitte */
  private get yonder() {
    const w = this.wide, r = this.reach, s = lerp(0.46, 0.78, w)
    return { s, x: w < 0.5 ? this.stock.x + (CARD_H / 2) * (this.stock.scale + s) + 0.04 : -Math.min(5.35, r - lerp(0.3, 0.5, smooth(4.8, 5.4, r))) }
  }
  /**
   * Plätze der Tischkarten: so groß, wie der Platz es zulässt. Die Reihenfolge bleibt. Hochkant höchstens zwei Reihen. Breit ist zwischen
   * den Händen nur für eine Reihe Platz, zwei lägen halb darunter: Dort rücken viele Karten lieber zu einer langen Reihe kleinerer zusammen.
   */
  table(ids: readonly CardId[]): Pose[] {
    const n = ids.length, w = this.wide, big = w > 0.5, { x, s } = this.yonder
    // Frei ist es bis zu den quer liegenden Scopa-Karten des Gegners und bis zum Reststapel
    const half = Math.min(-x - (0.42 + CARD_H / 2) * s, this.stock.x - (CARD_H / 2) * this.stock.scale) - 0.06, row = Math.min(1.06, half / (0.55 * Math.max(1, n)))
    const cols = big ? (row > 0.54 ? n : Math.ceil(n / 2)) : n <= 4 ? n : Math.max(3, Math.ceil(n / 2)), rows = Math.max(1, Math.ceil(n / Math.max(1, cols)))
    const scale = big ? (rows === 1 ? row : 0.76) : cols <= 3 ? (rows === 1 ? 1.2 : 0.95) : cols === 4 ? (rows === 1 ? 1 : 0.95) : cols === 5 ? 0.8 : 0.67
    const dx = scale * (big ? 1.1 : cols <= 3 ? 1.1 : 1.065), dz = (CARD_H + 0.09) * scale, zMid = lerp(rows === 1 ? 0.2 : 0.22, rows === 1 ? -0.12 : -0.02, w)
    return ids.map((id, i) => {
      const r = Math.floor(i / cols), c = i % cols, inRow = r === rows - 1 ? n - cols * (rows - 1) : cols
      const x = (c - (inRow - 1) / 2) * dx + jitter(id, 1) * 0.02, z = zMid + (r - (rows - 1) / 2) * dz + jitter(id, 2) * 0.03
      return pose(x, rest + i * 0.0015, z, { yaw: jitter(id, 3) * 0.035, scale })
    })
  }
  /** Handkarten. Der Mensch hält seine leicht aufgefächert zur Kamera. Die des Gegners liegen vor seinen Händen. */
  hand(player: Player, count: number, i: number): Pose {
    const w = this.wide, m = i - (count - 1) / 2
    if (player === 0) {
      const s = lerp(1.2, 1.15, w)
      return pose(m * lerp(1.04, 1.09, w) * s, 0.6 + (0.06 - Math.abs(m) * 0.05), lerp(3.1 - this.lift, 2.15, w) + Math.abs(m) * 0.08, { pitch: lerp(0.32, 0.36, w), yaw: -m * 0.05, scale: s })
    }
    const s = lerp(0.56, 0.66, w)
    return pose(m * 0.8 * s, 0.16 + i * 0.012, lerp(-1.72, -1.42, w) - Math.abs(m) * 0.03, { pitch: 0.22, yaw: Math.PI + m * 0.13, faceDown: true, scale: s })
  }
  /** Eigener Stapel genommener Karten. Scopa-Karten liegen quer und offen darin. */
  pile(player: Player, index: number, scopa = false): Pose {
    const w = this.wide, s = player === 0 ? lerp(0.56, 0.78, w) : this.yonder.s
    // Breit liegen beide Stapel außen, aber nie weiter, als man sieht
    const x = player === 0 ? (w < 0.5 ? lerp(2.24, 5.35, w) : Math.min(5.35, this.reach - 0.95)) : this.yonder.x, z = player === 0 ? lerp(2.0, 1.9, w) : lerp(-1.62, -0.75, w)
    // Hochkant liegt links vom Stapel des Gegners gleich der Reststapel: Seine Scopa-Karten schauen dort nur so weit heraus, wie sie breiter sind
    const side = player === 0 ? 1 : w < 0.5 ? 0 : -1
    return pose(x + (scopa ? -0.42 * s * side : 0) + jitter(index, 4) * 0.02, rest + index * CARD_T * 1.02 * s, z + jitter(index, 5) * 0.02, { yaw: jitter(index, 6) * 0.08 + (scopa ? Math.PI / 2 : 0), faceDown: !scopa, scale: s })
  }
  /**
   * Rest des Kartenstapels, hinten rechts an der Tischkante neben dem Ellbogen des Gegners. Er liegt quer, anders als die genommenen
   * Karten. Je sechs Karten, so viele werden auf einmal gegeben, bilden eine Lage: Man sieht, wie oft es noch neue Karten gibt.
   */
  deck(index: number): Pose {
    // Die Tischkante ist gebogen: Gemessen wird in der rechten Hälfte, dort kommt sie näher
    const { x, scale: s } = this.stock, edge = framing(this.aspect).edgeZ + STONE_R - Math.sqrt(STONE_R ** 2 - (x + s / 2) ** 2), layer = Math.floor(index / 6)
    return pose(x, rest + index * CARD_T * DECK_THICK * s, edge + 0.02 + s / 2 - layer * 0.02, { faceDown: true, yaw: Math.PI / 2 + jitter(index, 7) * 0.02, scale: s })
  }
  /** Mitte und Durchmesser der Espressotasse: im Hochformat hinten links beim Gegner, im Querformat vorn links */
  get espresso() { const w = this.wide; return new THREE.Vector3(lerp(-1.95, -5.35, w), 0, lerp(-1.42, 1.55, w)) }
  get espressoSize() { return lerp(1.2, 2.3, this.wide) }
  /** Punkt über dem Tisch, an dem große Momente spielen */
  center(y = 2.4) { return new THREE.Vector3(0, y, 0.3) }
}
