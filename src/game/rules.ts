// Regeln für Scopa zu zweit. Reine Funktionen: Eingaben bleiben unverändert, Zufall kommt nur über `rnd`.
import { type CardId, type GameEvent, type HandState, type Move, type Player, type Rules, other, rankOf } from './types.ts'

export const DECK_SIZE = 40
export const HAND_SIZE = 3
export const TABLE_SIZE = 4
/** Dreierrunden je Handrunde */
export const ROUNDS = 6
/** Züge je Handrunde (beide zusammen) */
export const MOVES_PER_HAND = ROUNDS * HAND_SIZE * 2

const RE = 10

/** Alle 40 Karten gemischt (Fisher-Yates) */
export function shuffledDeck(rnd: () => number): CardId[] {
  const deck = Array.from({ length: DECK_SIZE }, (_, i) => i)
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    const a = deck[i]!
    deck[i] = deck[j]!
    deck[j] = a
  }
  return deck
}

/** Mit drei oder vier Königen auf dem Tisch wäre kaum noch eine Scopa möglich, dann wird neu gegeben */
export const needsRedeal = (table: readonly CardId[]) => table.filter((c) => rankOf(c) === RE).length >= 3

/** Gibt reihum je eine Karte, `first` zuerst. Nimmt vom Ende des Stapels und verändert `deck` (nur intern auf Kopien). */
function dealHands(deck: CardId[], first: Player): [CardId[], CardId[]] {
  const hands: [CardId[], CardId[]] = [[], []]
  for (let i = 0; i < HAND_SIZE; i++) {
    hands[first].push(deck.pop()!)
    hands[other(first)].push(deck.pop()!)
  }
  return hands
}

/** Neue Handrunde: mischen, je 3 Karten, 4 offen auf den Tisch. Der Nichtgeber beginnt. */
export function newHand(rules: Rules, dealer: Player, rnd: () => number): { state: HandState; events: GameEvent[] } {
  let deck = shuffledDeck(rnd)
  // Tischkarten liegen direkt unter den sechs Handkarten
  const tableOf = (d: CardId[]) => d.slice(-HAND_SIZE * 2 - TABLE_SIZE, -HAND_SIZE * 2)
  while (needsRedeal(tableOf(deck))) deck = shuffledDeck(rnd)
  return handFromDeck(rules, dealer, deck)
}

/** Handrunde aus einem festen Stapel (oberste Karte am Ende), für Tests und Vorführungen. Ohne Neugeben. */
export function handFromDeck(rules: Rules, dealer: Player, cards: readonly CardId[]): { state: HandState; events: GameEvent[] } {
  const deck = [...cards]
  const first = other(dealer)
  const hands = dealHands(deck, first)
  const table: CardId[] = []
  for (let i = 0; i < TABLE_SIZE; i++) table.push(deck.pop()!)
  const state: HandState = {
    rules: { ...rules }, deck, hands, table, piles: [[], []], scope: [[], []],
    dealer, turn: first, lastTaker: null, round: 1, over: false,
  }
  return { state, events: [dealEvent(state, first, [...table])] }
}

const dealEvent = (s: HandState, first: Player, table: CardId[] | null): GameEvent =>
  ({ t: 'deal', round: s.round, first, hands: [[...s.hands[0]], [...s.hands[1]]], table })

/**
 * Asso piglia tutto, gewählte Fassung: Ein gespieltes Ass nimmt alle Tischkarten, das zählt nie als Scopa.
 * Liegt schon ein Ass auf dem Tisch, nimmt es nur dieses eine Ass nach den normalen Regeln (Scopa, wenn der Tisch
 * dadurch leer ist). Auf leerem Tisch wird das Ass abgelegt.
 */
export const isAceSweep = (table: readonly CardId[], card: CardId, rules: Rules) =>
  rules.assoPigliaTutto && rankOf(card) === 1 && table.length > 0 && !table.some((c) => rankOf(c) === 1)

/** Alle erlaubten Arten zu nehmen, jede in Tischreihenfolge. Leer = die Karte wird abgelegt. */
export function takeOptions(table: CardId[], card: CardId, rules: Rules): CardId[][] {
  if (isAceSweep(table, card, rules)) return [[...table]]
  const value = rankOf(card)
  // Eine einzelne gleichwertige Karte geht vor, Summen sind dann verboten
  const singles = table.filter((c) => rankOf(c) === value)
  if (singles.length) return singles.map((c) => [c])
  const out: CardId[][] = []
  const chosen: CardId[] = []
  const search = (from: number, left: number) => {
    if (left === 0) { out.push([...chosen]); return }
    for (let i = from; i < table.length; i++) {
      const c = table[i]!
      if (rankOf(c) > left) continue
      chosen.push(c)
      search(i + 1, left - rankOf(c))
      chosen.pop()
    }
  }
  search(0, value)
  return out
}

/** Alle Züge des Spielers, der dran ist */
export function legalMoves(state: HandState): Move[] {
  if (state.over) return []
  return state.hands[state.turn].flatMap((card): Move[] => {
    const options = takeOptions(state.table, card, state.rules)
    return options.length ? options.map((take) => ({ card, take })) : [{ card, take: [] }]
  })
}

/** Letzte Karte der Handrunde: Stapel leer, danach beide Hände leer */
export const isLastCard = (state: HandState) =>
  !state.over && state.deck.length === 0 && state.hands[0].length + state.hands[1].length === 1

/** Wäre dieser (erlaubte) Zug eine Scopa? */
export const isScopa = (state: HandState, move: Move) =>
  move.take.length > 0 && move.take.length === state.table.length &&
  !isLastCard(state) && !isAceSweep(state.table, move.card, state.rules)

const sameCards = (a: readonly CardId[], b: readonly CardId[]) => a.length === b.length && a.every((c) => b.includes(c))

/** Warum ein Zug verboten ist, `null` = erlaubt */
export function moveError(state: HandState, move: Move): string | null {
  if (state.over) return 'Die Handrunde ist zu Ende'
  if (!state.hands[state.turn].includes(move.card)) return `Karte ${move.card} ist nicht auf der Hand`
  if (new Set(move.take).size !== move.take.length) return 'Eine Tischkarte ist doppelt gewählt'
  const options = takeOptions(state.table, move.card, state.rules)
  if (!options.length) return move.take.length ? 'Mit dieser Karte lässt sich das nicht nehmen' : null
  if (!move.take.length) return 'Diese Karte muss nehmen'
  return options.some((o) => sameCards(move.take, o)) ? null : 'Diese Karten dürfen so nicht genommen werden'
}

/**
 * Führt einen Zug aus und liefert den neuen Stand samt Ereignissen in Spielreihenfolge:
 * immer `play`, danach entweder nichts, `deal` (neue Dreierrunde) oder (`sweepRest`,) `handOver`.
 */
export function applyMove(state: HandState, move: Move): { state: HandState; events: GameEvent[] } {
  const error = moveError(state, move)
  if (error) throw new Error(`Verbotener Zug: ${error}`)
  const player = state.turn
  const take = state.table.filter((c) => move.take.includes(c))
  const scopa = isScopa(state, move)
  const ace = isAceSweep(state.table, move.card, state.rules)

  const next: HandState = {
    ...state,
    rules: { ...state.rules },
    deck: [...state.deck],
    hands: [[...state.hands[0]], [...state.hands[1]]],
    table: state.table.filter((c) => !take.includes(c)),
    piles: [[...state.piles[0]], [...state.piles[1]]],
    scope: [[...state.scope[0]], [...state.scope[1]]],
    turn: other(player),
  }
  next.hands[player] = next.hands[player].filter((c) => c !== move.card)
  if (take.length) {
    next.piles[player].push(...take, move.card)
    next.lastTaker = player
    if (scopa) next.scope[player].push(move.card)
  } else next.table.push(move.card)
  const events: GameEvent[] = [{ t: 'play', player, card: move.card, take: [...take], scopa, ace }]

  if (next.hands[0].length + next.hands[1].length > 0) return { state: next, events }

  if (next.deck.length > 0) {
    // Der Nichtgeber bekommt zuerst und ist nach sechs Zügen auch wieder dran
    const first = other(next.dealer)
    next.hands = dealHands(next.deck, first)
    next.round = state.round + 1
    next.turn = first
    events.push(dealEvent(next, first, null))
    return { state: next, events }
  }

  if (next.table.length) {
    // Theoretischer Fall, dass nie jemand genommen hat: Die Karten bekommt der Geber, er hat die letzte Karte gespielt
    const winner = next.lastTaker ?? next.dealer
    events.push({ t: 'sweepRest', player: winner, cards: [...next.table] })
    next.piles[winner].push(...next.table)
    next.table = []
  }
  next.over = true
  events.push({ t: 'handOver' })
  return { state: next, events }
}
