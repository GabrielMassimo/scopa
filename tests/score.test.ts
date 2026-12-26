import { describe, expect, it, vi } from 'vitest'
import { PRIMIERA, napolaCards, scoreHand } from '../src/game/score.ts'
import { addScore, newMatch, nextHand, winnerOf } from '../src/game/match.ts'
import { makeRandom } from '../src/core/util.ts'
import { chooseMove } from '../src/game/ai.ts'
import { applyMove } from '../src/game/rules.ts'
import { type CardId, type HandScore, type HandState, type Rank, type Rules, DEFAULT_RULES, SETTEBELLO, cardId } from '../src/game/types.ts'

// Auf einem ausgelasteten Rechner reichen die üblichen 5 Sekunden je Test nicht
vi.setConfig({ testTimeout: 60_000 })

const o = (r: Rank) => cardId('ori', r), c = (r: Rank) => cardId('coppe', r)
const s = (r: Rank) => cardId('spade', r), b = (r: Rank) => cardId('bastoni', r)
const ALL = Array.from({ length: 40 }, (_, i) => i)
/** Fertige Handrunde: Spieler 0 hat `mine`, Spieler 1 den Rest (oder `theirs`) */
const over = (mine: CardId[], theirs = ALL.filter((x) => !mine.includes(x)), rules: Rules = DEFAULT_RULES, scope: [CardId[], CardId[]] = [[], []]): HandState => ({
  rules, deck: [], hands: [[], []], table: [], piles: [mine, theirs], scope, dealer: 0, turn: 1, lastTaker: 0, round: 6, over: true,
})
const line = (h: HandState, key: string) => scoreHand(h).lines.find((l) => l.key === key)!

describe('Wertung', () => {
  it('hat immer dieselbe Reihenfolge', () => {
    expect(scoreHand(over([])).lines.map((l) => l.key)).toEqual(['carte', 'ori', 'settebello', 'primiera', 'scope'])
    const rules: Rules = { ...DEFAULT_RULES, napola: true, reBello: true }
    expect(scoreHand(over([], ALL, rules)).lines.map((l) => l.key)).toEqual(['carte', 'ori', 'settebello', 'primiera', 'scope', 'napola', 'reBello'])
  })
  it('Carte: Mehrheit, bei 20 zu 20 keiner', () => {
    expect(line(over(ALL.slice(0, 21)), 'carte')).toMatchObject({ value: [21, 19], points: [1, 0] })
    expect(line(over(ALL.slice(0, 20)), 'carte')).toMatchObject({ value: [20, 20], points: [0, 0] })
    expect(line(over(ALL.slice(0, 19)), 'carte').points).toEqual([0, 1])
  })
  it('Ori: Mehrheit, bei 5 zu 5 keiner', () => {
    expect(line(over([o(1), o(2), o(3), o(4), o(5), o(6)]), 'ori')).toMatchObject({ value: [6, 4], points: [1, 0] })
    expect(line(over([o(1), o(2), o(3), o(4), o(5)]), 'ori').points).toEqual([0, 0])
    expect(line(over([o(9), c(1), o(2)]), 'ori').cards[0]).toEqual([o(2), o(9)])
  })
  it('Settebello', () => {
    expect(line(over([SETTEBELLO]), 'settebello')).toEqual({ key: 'settebello', value: [1, 0], points: [1, 0], cards: [[SETTEBELLO], []] })
    expect(line(over([]), 'settebello').points).toEqual([0, 1])
  })
  it('Scope: je ein Punkt', () => {
    expect(line(over([o(1), c(2)], undefined, DEFAULT_RULES, [[o(1), c(2)], [s(5)]]), 'scope')).toMatchObject({ value: [2, 1], points: [2, 1], cards: [[o(1), c(2)], [s(5)]] })
  })
  it('zählt alles zusammen', () => {
    // Alle Ori und Coppe, dazu die Schwert-7: Carte, Ori, Settebello und eine Scopa. Keine Primiera, denn beiden fehlt eine Farbe
    const h = over([...ALL.slice(0, 20), s(7)], undefined, DEFAULT_RULES, [[o(1)], [b(5)]])
    expect(scoreHand(h).total).toEqual([4, 1])
    // Hat die Gegenseite alle vier Farben, bekommt sie die Primiera trotz kleinerer Summe
    const mine = [...ALL.slice(0, 20), s(7)].filter((x) => x !== c(8) && x !== o(8))
    expect(scoreHand(over([...mine, s(8), s(9), s(10)], undefined, DEFAULT_RULES, [[o(1)], [b(5)]])).total).toEqual([4, 2])
  })
})

describe('Primiera', () => {
  it('lässt sich abschalten', () => expect(scoreHand(over([o(7)], undefined, { ...DEFAULT_RULES, primiera: false })).lines.map((l) => l.key)).not.toContain('primiera'))
  const primiera = (a: CardId[], z: CardId[]) => line(over(a, z), 'primiera')
  it('kennt die Werte', () => expect(PRIMIERA).toEqual({ 7: 21, 6: 18, 1: 16, 5: 15, 4: 14, 3: 13, 2: 12, 8: 10, 9: 10, 10: 10 }))
  it('nimmt die beste Karte je Farbe', () => {
    const l = primiera([o(7), o(6), c(6), s(1), s(5), b(10), b(2)], [o(1), c(7), s(7), b(6)])
    expect(l.cards).toEqual([[o(7), c(6), s(1), b(2)], [o(1), c(7), s(7), b(6)]])
    expect(l.value).toEqual([21 + 18 + 16 + 12, 16 + 21 + 21 + 18])
    expect(l.points).toEqual([0, 1])
  })
  it('gibt bei Gleichstand nichts', () => expect(primiera([o(7), c(6), s(7), b(6)], [o(6), c(7), s(6), b(7)]).points).toEqual([0, 0]))
  it('verliert, wem eine Farbe fehlt, auch mit höherer Summe', () => {
    const l = primiera([o(7), c(7), s(7)], [o(8), c(8), s(8), b(8)])
    expect(l.value).toEqual([63, 40])
    expect(l.points).toEqual([0, 1])
  })
  it('gibt keinen Punkt, wenn beiden eine Farbe fehlt', () => {
    expect(primiera([o(7), c(7), s(7)], [c(6), s(6), b(7)]).points).toEqual([0, 0])
    expect(primiera([], []).points).toEqual([0, 0])
  })
})

describe('Varianten', () => {
  const rules: Rules = { ...DEFAULT_RULES, napola: true, reBello: true }
  it('Napola ab Ass, 2, 3 und lückenlos weiter', () => {
    const points = (mine: CardId[]) => line(over(mine, undefined, rules), 'napola').points
    expect(points([o(1), o(2), o(3)])).toEqual([3, 0])
    expect(points([o(3), o(1), o(4), o(2), o(5), o(7)])).toEqual([5, 0])
    expect(points([o(1), o(2), o(4)])).toEqual([0, 0])
    expect(points([o(4)])).toEqual([0, 3])
    expect(napolaCards(ALL)).toEqual(ALL.slice(0, 10))
    expect(napolaCards([c(1), c(2), c(3)])).toEqual([])
  })
  it('Re bello: König der Ori, nicht irgendeiner', () => {
    expect(line(over([o(10)], undefined, rules), 'reBello')).toMatchObject({ points: [1, 0], cards: [[o(10)], []] })
    expect(line(over([c(10)], undefined, rules), 'reBello').points).toEqual([0, 1])
  })
})

describe('Partie', () => {
  const pts = (a: number, z: number): HandScore => ({ lines: [], total: [a, z] })
  it('beginnt bei null und lost den Geber aus', () => {
    const dealers = new Set<number>()
    for (let seed = 0; seed < 30; seed++) {
      const { match, events } = newMatch(DEFAULT_RULES, makeRandom(seed))
      expect(match).toMatchObject({ score: [0, 0], handNo: 1, winner: null })
      expect(events[0]!.t).toBe('deal')
      dealers.add(match.hand.dealer)
    }
    expect(dealers.size).toBe(2)
  })
  it('endet erst mit Ziel und Vorsprung', () => {
    expect(winnerOf([10, 3], 11)).toBeNull()
    expect(winnerOf([11, 10], 11)).toBe(0)
    expect(winnerOf([12, 14], 11)).toBe(1)
    expect(winnerOf([11, 11], 11)).toBeNull()
    expect(winnerOf([13, 13], 11)).toBeNull()
    let m = newMatch(DEFAULT_RULES, makeRandom(1)).match
    m = addScore(m, pts(8, 9))
    m = addScore(m, pts(3, 2))
    expect(m).toMatchObject({ score: [11, 11], winner: null })
    m = addScore(nextHand(m, makeRandom(2)).match, pts(1, 3))
    expect(m).toMatchObject({ score: [12, 14], winner: 1 })
    expect(() => nextHand(m, makeRandom(3))).toThrow(/entschieden/)
  })
  it('200 ganze Partien kommen zu einem richtigen Ende', () => {
    for (let seed = 0; seed < 200; seed++) {
      const rnd = makeRandom(seed)
      let m = newMatch({ ...DEFAULT_RULES, target: seed % 2 ? 21 : 11 }, rnd).match
      for (;;) {
        while (!m.hand.over) m = { ...m, hand: applyMove(m.hand, chooseMove(m.hand, 'mittel', rnd)).state }
        m = addScore(m, scoreHand(m.hand))
        if (m.winner !== null) break
        m = nextHand(m, rnd).match
      }
      const w = m.winner!
      expect(m.score[w]).toBeGreaterThanOrEqual(m.rules.target)
      expect(m.score[w]).toBeGreaterThan(m.score[w === 0 ? 1 : 0])
      expect(m.handNo).toBeLessThan(30)
    }
  })
  it('beachtet das eingestellte Ziel', () => {
    const m = newMatch({ ...DEFAULT_RULES, target: 21 }, makeRandom(1)).match
    expect(addScore(m, pts(20, 1)).winner).toBeNull()
    expect(addScore(m, pts(21, 1)).winner).toBe(0)
  })
  it('wechselt den Geber und verändert die Eingabe nicht', () => {
    const { match } = newMatch(DEFAULT_RULES, makeRandom(4))
    const before = JSON.stringify(match)
    const next = nextHand(match, makeRandom(5)).match
    expect(next.hand.dealer).toBe(1 - match.hand.dealer)
    expect(next.hand.turn).toBe(match.hand.dealer)
    expect(next.handNo).toBe(2)
    addScore(match, pts(3, 0))
    expect(JSON.stringify(match)).toBe(before)
  })
})
