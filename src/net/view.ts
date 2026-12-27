// Verdeckte Karten: Der Server schickt jedem nur, was er sehen darf. Auf dem Gerät stehen für den Rest Platzhalter,
// die erst beim Ausspielen ihre wahre Karte bekommen. Reine Funktionen.
import { DECK_SIZE, HAND_SIZE } from '../game/rules.ts'
import { type CardId, type HandState, type MatchState, type Player, other } from '../game/types.ts'
import type { View } from './protocol.ts'

/** Spieler `p` aus Sicht des Platzes `seat` */
export const seenFrom = (seat: Player, p: Player): Player => (seat === 0 ? p : other(p))
const turned = <T>(seat: Player, [a, b]: readonly [T, T]): [T, T] => (seat === 0 ? [a, b] : [b, a])

/** Was der Platz `seat` sehen darf */
export function viewFor(m: MatchState, seat: Player): View {
  const s = m.hand
  return {
    rules: m.rules, score: turned(seat, m.score), handNo: m.handNo,
    hand: [...s.hands[seat]], other: s.hands[other(seat)].length, deck: s.deck.length, table: [...s.table],
    piles: turned(seat, s.piles), scope: turned(seat, s.scope),
    dealer: seenFrom(seat, s.dealer), turn: seenFrom(seat, s.turn), lastTaker: s.lastTaker === null ? null : seenFrom(seat, s.lastTaker), round: s.round, over: s.over,
  }
}
/** Ganzer Stand zum Weiterspielen. Fremde Hand und Stapel sind irgendwelche der noch unbekannten Karten. */
export function fill(v: View): MatchState {
  const known = new Set([...v.hand, ...v.table, ...v.piles[0], ...v.piles[1]]), hidden = Array.from({ length: DECK_SIZE }, (_, c) => c).filter((c) => !known.has(c))
  const hand: HandState = {
    rules: v.rules, deck: hidden.slice(v.other), hands: [[...v.hand], hidden.slice(0, v.other)], table: [...v.table], piles: [[...v.piles[0]], [...v.piles[1]]],
    scope: [[...v.scope[0]], [...v.scope[1]]], dealer: v.dealer, turn: v.turn, lastTaker: v.lastTaker, round: v.round, over: v.over,
  }
  return { rules: v.rules, score: [...v.score], hand, handNo: v.handNo, winner: null }
}
/** Der Gegner spielt die Karte an der Stelle `slot`: Der Platzhalter dort tauscht mit der wahren Karte. `swap` nennt beide, `null` heißt zufällig richtig. */
export function reveal(s: HandState, slot: number, card: CardId): { state: HandState; swap: [CardId, CardId] | null } {
  const held = s.hands[1][slot]
  if (held === undefined) throw new Error(`Der Gegner hat keine Karte an Stelle ${slot}`)
  if (held === card) return { state: s, swap: null }
  const turn = (c: CardId) => (c === held ? card : c === card ? held : c)
  return { state: { ...s, hands: [s.hands[0], s.hands[1].map(turn)], deck: s.deck.map(turn) }, swap: [held, card] }
}
/** Vor der letzten Karte einer Dreierrunde: Die nächsten eigenen Karten liegen so im Stapel, dass das Geben sie austeilt */
export function stack(s: HandState, next: readonly CardId[]): HandState {
  const rest = s.deck.filter((c) => !next.includes(c)), theirs = rest.splice(-HAND_SIZE), mineFirst = other(s.dealer) === 0
  const order = next.flatMap((c, i) => (mineFirst ? [c, theirs[i]!] : [theirs[i]!, c]))
  return { ...s, deck: [...rest, ...order.reverse()] }
}
