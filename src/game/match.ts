// Eine Partie über mehrere Handrunden bis zum Ziel. Reine Funktionen.
import { type GameEvent, type HandScore, type MatchState, type Player, type Rules, other } from './types.ts'
import { newHand } from './rules.ts'

/** Neue Partie. Der erste Geber wird ausgelost, die Zählung der Handrunden beginnt bei 1. */
export function newMatch(rules: Rules, rnd: () => number): { match: MatchState; events: GameEvent[] } {
  const dealer: Player = rnd() < 0.5 ? 0 : 1
  const { state, events } = newHand(rules, dealer, rnd)
  return { match: { rules: { ...rules }, score: [0, 0], hand: state, handNo: 1, winner: null }, events }
}

/** Sieger, sobald das Ziel erreicht ist und einer vorn liegt. Bei Gleichstand geht es weiter. */
export function winnerOf(score: readonly [number, number], target: number): Player | null {
  if (Math.max(score[0], score[1]) < target || score[0] === score[1]) return null
  return score[0] > score[1] ? 0 : 1
}

/** Rechnet die Punkte einer Handrunde an. Genau einmal je Handrunde aufrufen. */
export function addScore(match: MatchState, score: HandScore): MatchState {
  const total: [number, number] = [match.score[0] + score.total[0], match.score[1] + score.total[1]]
  return { ...match, score: total, winner: winnerOf(total, match.rules.target) }
}

/** Nächste Handrunde, der Geber wechselt */
export function nextHand(match: MatchState, rnd: () => number): { match: MatchState; events: GameEvent[] } {
  if (match.winner !== null) throw new Error('Die Partie ist schon entschieden')
  const { state, events } = newHand(match.rules, other(match.hand.dealer), rnd)
  return { match: { ...match, hand: state, handNo: match.handNo + 1 }, events }
}
