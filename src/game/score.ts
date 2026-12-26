// Wertung einer Handrunde. Liest nur Stapel und Scope, funktioniert daher auch als Zwischenstand.
import { type CardId, type HandScore, type HandState, type Rank, type ScoreLine, RE_DI_ORI, SETTEBELLO, SUITS, cardId, rankOf, suitOf } from './types.ts'

/** Wert einer Karte für die Primiera */
export const PRIMIERA: Record<Rank, number> = { 7: 21, 6: 18, 1: 16, 5: 15, 4: 14, 3: 13, 2: 12, 8: 10, 9: 10, 10: 10 }

type Pair<T> = [T, T]
const pair = <T, U>(p: Pair<T>, f: (v: T) => U): Pair<U> => [f(p[0]), f(p[1])]
/** Ein Punkt für den höheren Wert, bei Gleichstand keiner */
const higher = ([a, b]: Pair<number>): Pair<number> => [a > b ? 1 : 0, b > a ? 1 : 0]

/** Beste Karte je Farbe in der Reihenfolge von SUITS, fehlende Farben entfallen */
export function primieraCards(pile: readonly CardId[]): CardId[] {
  return SUITS.flatMap((suit) => {
    const cards = pile.filter((c) => suitOf(c) === suit)
    if (!cards.length) return []
    return [cards.reduce((best, c) => {
      const d = PRIMIERA[rankOf(c)] - PRIMIERA[rankOf(best)]
      return d > 0 || (d === 0 && c > best) ? c : best
    })]
  })
}
const primieraSum = (cards: readonly CardId[]) => cards.reduce((sum, c) => sum + PRIMIERA[rankOf(c)], 0)

/** Wer alle vier Farben hat, schlägt den, dem eine fehlt. Fehlt beiden eine, hat keiner eine Primiera. */
function primieraPoints(cards: Pair<CardId[]>, sums: Pair<number>): Pair<number> {
  const full = pair(cards, (c) => (c.length === SUITS.length ? 1 : 0))
  return full[0] !== full[1] ? higher(full) : full[0] ? higher(sums) : [0, 0]
}

/** Lückenlose Folge der Ori ab dem Ass, erst ab drei Karten eine Napola */
export function napolaCards(pile: readonly CardId[]): CardId[] {
  const run: CardId[] = []
  for (let r = 1; r <= 10 && pile.includes(cardId('ori', r as Rank)); r++) run.push(cardId('ori', r as Rank))
  return run.length >= 3 ? run : []
}

/** Zeilen immer in der Reihenfolge carte, ori, settebello, primiera, scope, dann aktive Varianten (napola, reBello) */
export function scoreHand(state: HandState): HandScore {
  const { piles, scope, rules } = state
  const lines: ScoreLine[] = []
  const add = (key: ScoreLine['key'], cards: Pair<CardId[]>, points: (value: Pair<number>) => Pair<number>, value = pair(cards, (c) => c.length)) =>
    lines.push({ key, value, points: points(value), cards })
  const own = (v: Pair<number>): Pair<number> => [v[0], v[1]]

  add('carte', pair(piles, (p) => [...p]), higher)
  add('ori', pair(piles, (p) => p.filter((c) => suitOf(c) === 'ori').sort((a, b) => a - b)), higher)
  add('settebello', pair(piles, (p) => p.filter((c) => c === SETTEBELLO)), own)
  const best = pair(piles, primieraCards)
  if (rules.primiera) add('primiera', best, (sums) => primieraPoints(best, sums), pair(best, primieraSum))
  add('scope', pair(scope, (s) => [...s]), own)
  if (rules.napola) add('napola', pair(piles, napolaCards), own)
  if (rules.reBello) add('reBello', pair(piles, (p) => p.filter((c) => c === RE_DI_ORI)), own)

  const total: Pair<number> = [0, 0]
  for (const l of lines) { total[0] += l.points[0]; total[1] += l.points[1] }
  return { lines, total }
}
