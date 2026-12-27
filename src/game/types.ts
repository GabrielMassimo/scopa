// Gemeinsame Typen der Spiellogik. Reine Daten, keine Anzeige.
export type Suit = 'ori' | 'coppe' | 'spade' | 'bastoni'
export const SUITS: readonly Suit[] = ['ori', 'coppe', 'spade', 'bastoni']
/** 1 = Asso … 7, 8 = Donna, 9 = Cavallo, 10 = Re */
export type Rank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10
/** 0 bis 39: Stelle der Farbe in SUITS * 10 + (Wert - 1) */
export type CardId = number
export const suitOf = (id: CardId): Suit => SUITS[Math.floor(id / 10)]!
export const rankOf = (id: CardId): Rank => ((id % 10) + 1) as Rank
export const cardId = (suit: Suit, rank: Rank): CardId => SUITS.indexOf(suit) * 10 + rank - 1
export const SETTEBELLO: CardId = 6
export const RE_DI_ORI: CardId = 9

/** 0 = Mensch (unten), 1 = Computer (oben) */
export type Player = 0 | 1
export const other = (p: Player): Player => (p === 0 ? 1 : 0)

export interface Rules {
  /** Punkte zum Sieg */
  target: 11 | 16 | 21
  /** Asso piglia tutto: Ein Ass nimmt den ganzen Tisch (zählt nicht als Scopa) */
  assoPigliaTutto: boolean
  /** Primiera zählt. In Sizilien wird stattdessen oft „Re bello“ gespielt */
  primiera: boolean
  /** Napola: Ass, 2, 3 der Ori = 3 Punkte, jede weitere in Folge +1 */
  napola: boolean
  /** Re bello: König der Ori = 1 Punkt */
  reBello: boolean
}
export const DEFAULT_RULES: Rules = { target: 11, assoPigliaTutto: false, primiera: true, napola: false, reBello: false }
/** Unbekannte Werte durch die Vorgabe ersetzen. Regeln kommen auch aus dem Speicher und über das Netz. */
export function goodRules(r: unknown): Rules {
  const own = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>
  const kept = Object.fromEntries(Object.entries(DEFAULT_RULES).map(([k, v]) => [k, typeof own[k] === typeof v ? own[k] : v])) as unknown as Rules
  return { ...kept, target: ([11, 16, 21] as const).find((n) => n === kept.target) ?? DEFAULT_RULES.target }
}

export interface Move {
  card: CardId
  /** Genommene Tischkarten, leer = ablegen */
  take: CardId[]
}

/** Stand einer Handrunde (ein Durchgang durch alle 40 Karten). Unveränderlich, `applyMove` liefert einen neuen. */
export interface HandState {
  rules: Rules
  /** Rest des Stapels, oberste Karte am Ende */
  deck: CardId[]
  hands: [CardId[], CardId[]]
  table: CardId[]
  piles: [CardId[], CardId[]]
  /** Karten, mit denen eine Scopa gemacht wurde (in Italien quer in den Stapel gelegt) */
  scope: [CardId[], CardId[]]
  dealer: Player
  turn: Player
  lastTaker: Player | null
  /** 1 bis 6: wievielte Dreierrunde */
  round: number
  over: boolean
}

export type GameEvent =
  /** Karten geben. `table` nur beim ersten Geben (vier Karten) */
  | { t: 'deal'; round: number; first: Player; hands: [CardId[], CardId[]]; table: CardId[] | null }
  | { t: 'play'; player: Player; card: CardId; take: CardId[]; scopa: boolean; ace: boolean }
  /** Letzte Karten auf dem Tisch gehen an den, der zuletzt genommen hat */
  | { t: 'sweepRest'; player: Player; cards: CardId[] }
  | { t: 'handOver' }

/** Eine Zeile der Auszählung */
export interface ScoreLine {
  key: 'carte' | 'ori' | 'settebello' | 'primiera' | 'scope' | 'napola' | 'reBello'
  /** Vergleichswerte beider Seiten (Anzahl Karten, Primiera-Summe …) */
  value: [number, number]
  /** Punkte aus dieser Zeile */
  points: [number, number]
  /** Karten, die diese Zeile ausmachen (Primiera: beste Karte je Farbe, Ori: alle Ori, Scope: die Scopa-Karten) */
  cards: [CardId[], CardId[]]
}
export interface HandScore { lines: ScoreLine[]; total: [number, number] }

export interface MatchState { rules: Rules; score: [number, number]; hand: HandState; handNo: number; winner: Player | null }
export type Level = 'leicht' | 'mittel' | 'schwer'
