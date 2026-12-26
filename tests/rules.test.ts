import { describe, expect, it, vi } from 'vitest'
import { makeRandom } from '../src/core/util.ts'
import { applyMove, handFromDeck, isScopa, legalMoves, moveError, needsRedeal, newHand, shuffledDeck, takeOptions } from '../src/game/rules.ts'
import { scoreHand } from '../src/game/score.ts'
import { type CardId, type HandState, type Rank, type Rules, DEFAULT_RULES, cardId, rankOf } from '../src/game/types.ts'

// Auf einem ausgelasteten Rechner reichen die üblichen 5 Sekunden je Test nicht
vi.setConfig({ testTimeout: 60_000 })

const o = (r: Rank) => cardId('ori', r), c = (r: Rank) => cardId('coppe', r)
const s = (r: Rank) => cardId('spade', r), b = (r: Rank) => cardId('bastoni', r)
const ACE: Rules = { ...DEFAULT_RULES, assoPigliaTutto: true }

const state = (part: Partial<HandState>): HandState => ({
  rules: DEFAULT_RULES, deck: [], hands: [[], []], table: [], piles: [[], []], scope: [[], []],
  dealer: 1, turn: 0, lastTaker: null, round: 1, over: false, ...part,
})
/** Stapel, der mitten in der Handrunde noch Karten hat */
const REST: CardId[] = [b(8), b(9), b(10), s(8), s(9), s(10)]
const sorted = (options: CardId[][]) => options.map((x) => [...x].sort((p, q) => p - q)).sort((p, q) => p.length - q.length || p[0]! - q[0]!)
function freeze<T>(v: T): T {
  if (v && typeof v === 'object') { Object.values(v).forEach(freeze); Object.freeze(v) }
  return v
}

describe('Geben', () => {
  it('gibt 3 und 3 auf die Hand, 4 auf den Tisch, 30 bleiben', () => {
    for (const dealer of [0, 1] as const) {
      const { state: h, events } = newHand(DEFAULT_RULES, dealer, makeRandom(7))
      expect([h.hands[0].length, h.hands[1].length, h.table.length, h.deck.length]).toEqual([3, 3, 4, 30])
      expect(new Set([...h.hands[0], ...h.hands[1], ...h.table, ...h.deck]).size).toBe(40)
      expect(h.turn).toBe(1 - dealer)
      expect(h).toMatchObject({ dealer, round: 1, over: false, lastTaker: null, piles: [[], []], scope: [[], []] })
      expect(events).toEqual([{ t: 'deal', round: 1, first: 1 - dealer, hands: h.hands, table: h.table }])
    }
  })
  it('ist bei gleichem Zufall gleich', () => {
    expect(newHand(DEFAULT_RULES, 0, makeRandom(3))).toEqual(newHand(DEFAULT_RULES, 0, makeRandom(3)))
  })
  it('gibt bei drei oder vier Königen auf dem Tisch neu', () => {
    expect(needsRedeal([o(10), c(10), s(10), b(2)])).toBe(true)
    expect(needsRedeal([o(10), c(10), s(10), b(10)])).toBe(true)
    expect(needsRedeal([o(10), c(10), s(9), b(2)])).toBe(false)
    let redealt = 0
    for (let seed = 0; seed < 5000; seed++) {
      const first = shuffledDeck(makeRandom(seed))
      const { state: h, events } = newHand(DEFAULT_RULES, 0, makeRandom(seed))
      expect(needsRedeal(h.table)).toBe(false)
      expect(events.length).toBe(1)
      const same = JSON.stringify(handFromDeck(DEFAULT_RULES, 0, first).state) === JSON.stringify(h)
      expect(same).toBe(!needsRedeal(handFromDeck(DEFAULT_RULES, 0, first).state.table))
      if (!same) redealt++
    }
    expect(redealt).toBeGreaterThan(0)
  })
  it('gibt nach sechs Zügen wieder je 3 Karten und keine auf den Tisch', () => {
    let h = newHand(DEFAULT_RULES, 0, makeRandom(11)).state
    for (let i = 0; i < 5; i++) {
      const r = applyMove(h, legalMoves(h)[0]!)
      expect(r.events.map((e) => e.t)).toEqual(['play'])
      h = r.state
    }
    const tops = h.deck.slice(-6).reverse()
    const { state: n, events } = applyMove(h, legalMoves(h)[0]!)
    expect(events.map((e) => e.t)).toEqual(['play', 'deal'])
    expect(events[1]).toEqual({ t: 'deal', round: 2, first: 1, hands: n.hands, table: null })
    expect(n.hands).toEqual([[tops[1], tops[3], tops[5]], [tops[0], tops[2], tops[4]]])
    expect(n).toMatchObject({ round: 2, turn: 1 })
    expect(n.deck.length).toBe(24)
  })
})

describe('Nehmen', () => {
  const opt = (table: CardId[], card: CardId, rules = DEFAULT_RULES) => sorted(takeOptions(table, card, rules))
  it('nimmt eine gleichwertige Karte', () => expect(opt([o(5), c(2)], s(5))).toEqual([[o(5)]]))
  it('verbietet Summen, wenn eine einzelne gleichwertige liegt', () => {
    expect(opt([c(7), s(3), b(4)], o(7))).toEqual([[c(7)]])
    const h = state({ table: [c(7), s(3), b(4)], hands: [[o(7), o(1)], [c(1)]], deck: REST })
    expect(() => applyMove(h, { card: o(7), take: [s(3), b(4)] })).toThrow(/Verbotener Zug/)
  })
  it('lässt bei mehreren einzelnen gleichen Werts genau eine wählen', () => {
    expect(opt([c(7), s(7), b(4)], o(7))).toEqual([[c(7)], [s(7)]])
    const h = state({ table: [c(7), s(7)], hands: [[o(7), o(1)], [c(1)]], deck: REST })
    expect(() => applyMove(h, { card: o(7), take: [c(7), s(7)] })).toThrow()
    expect(applyMove(h, { card: o(7), take: [s(7)] }).state.table).toEqual([c(7)])
  })
  it('findet alle Summen', () => {
    expect(opt([o(1), c(2), s(3), b(4), o(6)], c(7))).toEqual(sorted([[o(1), o(6)], [s(3), b(4)], [o(1), c(2), b(4)]]))
    expect(opt([o(1), c(2), s(3), b(4)], c(10))).toEqual([[o(1), c(2), s(3), b(4)].sort((x, y) => x - y)])
    expect(opt([o(2), c(2), s(2)], b(4))).toEqual(sorted([[o(2), c(2)], [o(2), s(2)], [c(2), s(2)]]))
  })
  it('rechnet Donna 8, Cavallo 9, Re 10', () => {
    expect(opt([o(3), c(5)], b(8))).toEqual([[o(3), c(5)]])
    expect(opt([o(1), c(8)], b(9))).toEqual([[o(1), c(8)]])
    expect(opt([o(1), c(9)], b(10))).toEqual([[o(1), c(9)]])
  })
  it('legt ab, wenn nichts passt', () => {
    expect(opt([o(9), c(8)], b(5))).toEqual([])
    expect(opt([], b(5))).toEqual([])
  })
  it('stimmt auf 3000 zufälligen Tischen mit stumpfem Durchprobieren überein', () => {
    const rnd = makeRandom(5)
    for (let i = 0; i < 3000; i++) {
      const deck = shuffledDeck(rnd), card = deck[0]!, table = deck.slice(1, 1 + Math.floor(rnd() * 9))
      const brute: CardId[][] = []
      for (let m = 1; m < 1 << table.length; m++) {
        const set = table.filter((_, k) => m & (1 << k))
        if (set.reduce((sum, x) => sum + rankOf(x), 0) === rankOf(card)) brute.push(set)
      }
      const single = brute.filter((x) => x.length === 1)
      const key = (list: CardId[][]) => list.map((x) => [...x].sort((p, q) => p - q).join()).sort()
      expect(key(takeOptions(table, card, DEFAULT_RULES))).toEqual(key(single.length ? single : brute))
    }
  })
})

describe('Zug', () => {
  const h = freeze(state({ table: [c(3), s(4)], hands: [[o(7), o(2), b(3)], [c(1), c(2), c(5)]], deck: REST }))
  it('erlaubt jede Handkarte, wer nehmen kann, muss nehmen', () => {
    expect(legalMoves(h)).toEqual([{ card: o(7), take: [c(3), s(4)] }, { card: o(2), take: [] }, { card: b(3), take: [c(3)] }])
    expect(moveError(h, { card: o(7), take: [] })).toMatch(/muss nehmen/)
    expect(() => applyMove(h, { card: o(7), take: [] })).toThrow()
  })
  it('weist Verbotenes zurück', () => {
    expect(() => applyMove(h, { card: c(1), take: [] })).toThrow(/nicht auf der Hand/)
    expect(() => applyMove(h, { card: o(2), take: [c(3)] })).toThrow()
    expect(() => applyMove(h, { card: b(3), take: [c(3), c(3)] })).toThrow(/doppelt/)
    expect(() => applyMove(h, { card: b(3), take: [o(3)] })).toThrow()
    expect(() => applyMove({ ...h, over: true }, { card: o(2), take: [] })).toThrow(/zu Ende/)
    expect(legalMoves({ ...h, over: true })).toEqual([])
  })
  it('nimmt die Reihenfolge der gewählten Karten nicht krumm', () => {
    const { state: n, events } = applyMove(h, { card: o(7), take: [s(4), c(3)] })
    expect(events[0]).toEqual({ t: 'play', player: 0, card: o(7), take: [c(3), s(4)], scopa: true, ace: false })
    expect(n.piles).toEqual([[c(3), s(4), o(7)], []])
  })
  it('legt ab und lässt den Tisch wachsen', () => {
    const { state: n, events } = applyMove(h, { card: o(2), take: [] })
    expect(n.table).toEqual([c(3), s(4), o(2)])
    expect(n).toMatchObject({ turn: 1, lastTaker: null, piles: [[], []] })
    expect(events).toEqual([{ t: 'play', player: 0, card: o(2), take: [], scopa: false, ace: false }])
  })
})

describe('Scopa', () => {
  it('zählt, wenn der Tisch leer ist, die Karte liegt auch im Stapel', () => {
    const h = state({ table: [c(3), s(4)], hands: [[o(7), o(2)], [c(1)]], deck: REST })
    expect(isScopa(h, { card: o(7), take: [c(3), s(4)] })).toBe(true)
    const n = applyMove(h, { card: o(7), take: [c(3), s(4)] }).state
    expect(n.scope).toEqual([[o(7)], []])
    expect(n.piles[0]).toContain(o(7))
    expect(n).toMatchObject({ table: [], lastTaker: 0 })
  })
  it('zählt nicht, wenn etwas liegen bleibt', () => {
    const h = state({ table: [c(3), s(4), b(9)], hands: [[o(7), o(2)], [c(1)]], deck: REST })
    expect(applyMove(h, { card: o(7), take: [c(3), s(4)] }).state.scope).toEqual([[], []])
  })
  it('zählt nicht mit der allerletzten Karte der Handrunde', () => {
    const { state: n, events } = applyMove(state({ table: [c(7)], hands: [[o(7)], []], round: 6 }), { card: o(7), take: [c(7)] })
    expect(events).toEqual([{ t: 'play', player: 0, card: o(7), take: [c(7)], scopa: false, ace: false }, { t: 'handOver' }])
    expect(n).toMatchObject({ over: true, scope: [[], []] })
  })
  it('zählt mit der vorletzten Karte und mit der letzten einer früheren Dreierrunde', () => {
    expect(isScopa(state({ table: [c(7)], hands: [[o(7)], [c(1)]], round: 6 }), { card: o(7), take: [c(7)] })).toBe(true)
    const r = applyMove(state({ table: [c(7)], hands: [[o(7)], []], deck: REST, dealer: 0 }), { card: o(7), take: [c(7)] })
    expect(r.state.scope[0]).toEqual([o(7)])
    expect(r.events.map((e) => e.t)).toEqual(['play', 'deal'])
  })
})

describe('Ende der Handrunde', () => {
  it('gibt die Reste dem, der zuletzt genommen hat, ohne Scopa', () => {
    const { state: n, events } = applyMove(state({ table: [c(9), s(8)], hands: [[o(5)], []], lastTaker: 1, round: 6 }), { card: o(5), take: [] })
    expect(events.slice(1)).toEqual([{ t: 'sweepRest', player: 1, cards: [c(9), s(8), o(5)] }, { t: 'handOver' }])
    expect(n).toMatchObject({ piles: [[], [c(9), s(8), o(5)]], scope: [[], []], table: [], over: true })
  })
  it('nimmt die letzte Karte selbst, gehören ihm auch die Reste', () => {
    const { events } = applyMove(state({ table: [c(9), s(5)], hands: [[o(5)], []], lastTaker: 1, round: 6 }), { card: o(5), take: [s(5)] })
    expect(events[1]).toEqual({ t: 'sweepRest', player: 0, cards: [c(9)] })
  })
  it('gibt die Reste dem Geber, falls nie jemand genommen hat', () => {
    const { events } = applyMove(state({ table: [c(9)], hands: [[o(5)], []], dealer: 0, round: 6 }), { card: o(5), take: [] })
    expect(events[1]).toEqual({ t: 'sweepRest', player: 0, cards: [c(9), o(5)] })
  })
})

describe('Asso piglia tutto', () => {
  const hand = { hands: [[o(1), o(2)], [c(2)]] as [CardId[], CardId[]], deck: REST, rules: ACE }
  it('nimmt den ganzen Tisch, aber ohne Scopa', () => {
    const { state: n, events } = applyMove(state({ ...hand, table: [c(9), s(8), b(3)] }), { card: o(1), take: [c(9), s(8), b(3)] })
    expect(events[0]).toMatchObject({ scopa: false, ace: true, take: [c(9), s(8), b(3)] })
    expect(n).toMatchObject({ table: [], scope: [[], []], piles: [[c(9), s(8), b(3), o(1)], []] })
  })
  it('nimmt nur das Ass, wenn schon eins liegt', () => {
    expect(takeOptions([c(9), c(1), b(3)], o(1), ACE)).toEqual([[c(1)]])
    expect(takeOptions([c(9), c(1), b(1)], o(1), ACE)).toEqual([[c(1)], [b(1)]])
    const r = applyMove(state({ ...hand, table: [c(1)] }), { card: o(1), take: [c(1)] })
    expect(r.events[0]).toMatchObject({ scopa: true, ace: false })
  })
  it('wird auf leerem Tisch abgelegt', () => {
    expect(takeOptions([], o(1), ACE)).toEqual([])
    expect(applyMove(state({ ...hand, table: [] }), { card: o(1), take: [] }).events[0]).toMatchObject({ ace: false, scopa: false })
  })
  it('gilt nur mit eingeschalteter Variante', () => expect(takeOptions([c(9), b(3)], o(1), DEFAULT_RULES)).toEqual([]))
})

describe('Zufallspartien', () => {
  const variants: Rules[] = [DEFAULT_RULES, ACE, { target: 21, assoPigliaTutto: true, napola: true, reBello: true, primiera: true }]
  it.each(variants.map((r, i) => [i, r] as const))('1000 Handrunden halten alle Zusagen ein (Variante %i)', (i, rules) => {
    const rnd = makeRandom(1000 + i)
    let scope = 0
    for (let g = 0; g < 1000; g++) {
      const dealer = (g % 2) as 0 | 1
      let h = freeze(newHand(rules, dealer, rnd).state)
      let moves = 0, seen = [0, 0], deals = 1, last: { player: number } | null = null
      while (!h.over) {
        const legal = legalMoves(h)
        // Jede Handkarte ist spielbar, keine Möglichkeit doppelt
        if (new Set(legal.map((m) => m.card)).size !== h.hands[h.turn].length) throw new Error('Karte nicht spielbar')
        if (new Set(legal.map((m) => JSON.stringify(m))).size !== legal.length) throw new Error('Zug doppelt')
        const wasLast = h.deck.length === 0 && h.hands[0].length + h.hands[1].length === 1
        const { state: n, events } = applyMove(h, legal[Math.floor(rnd() * legal.length)]!)
        const e = events[0]!
        if (e.t !== 'play' || e.player !== h.turn) throw new Error('Erstes Ereignis ist nicht der Zug')
        if (e.take.length) last = e
        if (e.scopa) {
          seen[e.player]!++
          if (wasLast || e.ace || !e.take.length || e.take.length !== h.table.length) throw new Error('Falsche Scopa')
        }
        if (e.take.length && !e.ace && e.take.reduce((sum, x) => sum + rankOf(x), 0) !== rankOf(e.card)) throw new Error('Falsche Summe')
        deals += events.filter((x) => x.t === 'deal').length
        const all = [...n.deck, ...n.hands[0], ...n.hands[1], ...n.table, ...n.piles[0], ...n.piles[1]]
        if (all.length !== 40 || new Set(all).size !== 40) throw new Error('Karten fehlen oder sind doppelt')
        if (n.table.length > 14) throw new Error('Mehr als 14 Karten auf dem Tisch')
        moves++
        if (n.over && last && n.lastTaker !== last.player) throw new Error('Falscher letzter Nehmer')
        h = freeze(n)
      }
      expect([moves, deals, h.round]).toEqual([36, 6, 6])
      expect(h.piles[0].length + h.piles[1].length).toBe(40)
      expect(h.scope.map((x) => x.length)).toEqual(seen)
      for (const p of [0, 1] as const) expect(h.scope[p].every((x) => h.piles[p].includes(x))).toBe(true)
      scope += seen[0]! + seen[1]!

      const { lines, total } = scoreHand(h)
      const at = (key: string) => lines.find((l) => l.key === key)!
      const got = (key: string) => at(key).points[0] + at(key).points[1]
      expect(at('carte').value[0] + at('carte').value[1]).toBe(40)
      expect(at('ori').value[0] + at('ori').value[1]).toBe(10)
      expect(got('settebello')).toBe(1)
      for (const key of ['carte', 'ori', 'primiera']) expect(got(key)).toBeLessThanOrEqual(1)
      expect(got('scope')).toBe(seen[0]! + seen[1]!)
      const extra = rules.napola ? got('napola') + got('reBello') : 0
      expect(total[0] + total[1]).toBe(['carte', 'ori', 'settebello', 'primiera', 'scope'].reduce((n, k) => n + got(k), extra))
    }
    // Auch planlos gespielt kommt eine Scopa regelmäßig, aber nicht ständig vor
    expect(scope / 1000).toBeGreaterThan(0.5)
    expect(scope / 1000).toBeLessThan(6)
  })
})
