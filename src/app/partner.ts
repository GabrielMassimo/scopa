// Wer gegenüber sitzt: der Computer auf diesem Gerät oder ein Mensch am anderen Ende der Leitung (src/net/remote.ts).
import type { Clock } from '../core/clock.ts'
import { chooseMoveSoon } from '../game/ai.ts'
import { chance } from '../game/chance.ts'
import { newMatch, nextHand } from '../game/match.ts'
import { applyMove } from '../game/rules.ts'
import type { CardId, GameEvent, HandState, Level, MatchState, Move, Rules } from '../game/types.ts'
import type { GuestId } from '../stage/salon/pictures.ts'
import { OPPONENTS, saveGame } from './settings.ts'
import { GUEST } from './talk.ts'

/** Neuer Stand. Ohne Ereignisse gibt es nichts zu zeigen, die Karten liegen einfach da. */
export interface Deal { match: MatchState; events: GameEvent[] }
export interface Turn {
  hand: HandState
  events: GameEvent[]
  /** Platzhalter und wahre Karte des Gegners, sie tauschen vorher unbemerkt den Platz */
  swap?: readonly [CardId, CardId] | null
}
export interface Partner {
  readonly name: string
  readonly figure: GuestId
  /** Ein Mensch: Er kann weg sein, warten oder aufstehen */
  readonly human: boolean
  /** Schlägt fehl, sobald niemand mehr gegenüber sitzt */
  readonly gone?: Promise<never>
  /** Beginnt eine Partie, beim zweiten Mal die Revanche */
  start(): Promise<Deal>
  /** Spielt deinen Zug (`mine`) oder wartet auf den des Gegners. Ein `Deal` heißt: Der Stand gilt neu. */
  move(s: HandState, mine: Move | null): Promise<Turn | Deal>
  /** Nächste Handrunde, `m` ist schon abgerechnet */
  next(m: MatchState): Promise<Deal>
  /** Stand sichern, `null`: Die Partie ist vorbei */
  keep(m: MatchState | null): void
  /** Steht diese Handrunde schon in der Bilanz? Nach dem Neuladen wird sie noch einmal gezeigt, aber nicht noch einmal gezählt */
  readonly counted: boolean
  /** Sie steht jetzt darin */
  count(): void
}

export class Computer implements Partner {
  readonly name: string
  readonly figure: GuestId
  readonly human = false
  /** Bilanz und Stand werden hier im selben Augenblick gespeichert */
  readonly counted = false
  private clock: Clock
  private level: Level
  private rules: () => Rules
  private resume: MatchState | null
  constructor(clock: Clock, level: Level, rules: () => Rules, resume: MatchState | null) {
    this.clock = clock; this.level = level; this.rules = rules; this.resume = resume; this.name = OPPONENTS[level]; this.figure = GUEST[level]
  }
  async start(): Promise<Deal> { const m = this.resume; this.resume = null; return m ? { match: m, events: [] } : newMatch(this.rules(), chance) }
  async move(s: HandState, mine: Move | null): Promise<Turn> {
    const { state, events } = applyMove(s, mine ?? (await this.think(s))); return { hand: state, events }
  }
  /** Rechnet während der Denkpause, je Bild nur ein Häppchen, damit nichts stehen bleibt */
  private async think(s: HandState) {
    const { clock } = this, frame = () => new Promise<void>((ok) => { const off = clock.onTick(() => { off(); ok() }) })
    const [m] = await Promise.all([chooseMoveSoon(s, this.level, Math.random, frame), clock.wait(s.hands[1].length === 1 ? 0.45 : 0.8)]); return m
  }
  async next(m: MatchState): Promise<Deal> { const n = nextHand(m, chance); this.keep(n.match); return n }
  keep(m: MatchState | null) { saveGame(m && { v: 1, level: this.level, match: m }) }
  count() { /* siehe `counted` */ }
}
