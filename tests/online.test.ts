import { describe, expect, it } from 'vitest'
import { makeRandom } from '../src/core/util.ts'
import { chance } from '../src/game/chance.ts'
import { addScore } from '../src/game/match.ts'
import { applyMove, legalMoves } from '../src/game/rules.ts'
import { scoreHand } from '../src/game/score.ts'
import { type GameEvent, type MatchState, type Player, type Rank, type Rules, cardId, DEFAULT_RULES, goodRules, other } from '../src/game/types.ts'
import { cleanName, cleanPerson, codeFrom, readCode, type Tell } from '../src/net/protocol.ts'
import { fill, reveal, stack, viewFor } from '../src/net/view.ts'
import { Table, type TableData } from '../server/src/table.ts'

const ANNA = { name: 'Anna', figure: 'rosalia' } as const, BEA = { name: 'Bea', figure: 'nino' } as const
const seated = (seed: number, rules: Rules = DEFAULT_RULES) => { const t = Table.open('123456', ANNA, 'a', rules, makeRandom(seed)); t.sit(BEA, 'b'); return t }
/** Ein Gerät: kennt nur, was ihm gesagt wurde */
class Device {
  m!: MatchState
  n = 0
  events: GameEvent[] = []
  hear(list: Tell[]) {
    for (const x of list) {
      if (x.t === 'stand') { this.m = fill(x.view); this.n = x.n; continue }
      if (x.t !== 'zug') continue
      expect(x.n).toBe(this.n + 1); this.n = x.n
      let s = this.m.hand
      expect(x.by).toBe(s.turn)
      if (x.by === 1) s = reveal(s, x.slot, x.card).state
      if (x.next) s = stack(s, x.next)
      const r = applyMove(s, { card: x.card, take: x.take }); this.m = { ...this.m, hand: r.state }; this.events = r.events
    }
  }
}
const any = <T>(list: readonly T[], rnd: () => number) => list[Math.floor(rnd() * list.length)]!
const sorted = (l: readonly number[]) => [...l].sort((a, b) => a - b)
const move = (t: Table, rnd: () => number) => { const s = t.data.match!.hand, m = any(legalMoves(s), rnd); expect(t.play(s.turn, t.data.n + 1, m.card, m.take)).toBe(true); return s.turn }

describe('Tisch für zwei', () => {
  it('beide Geräte sehen über ganze Partien dasselbe wie der Server', () => {
    const rnd = makeRandom(5); let matches = 0, hands = 0
    for (let g = 0; g < 60; g++) {
      const rules: Rules = { ...DEFAULT_RULES, assoPigliaTutto: g % 2 === 1, napola: g % 3 === 0 }, t = seated(g + 1, rules), dev = [new Device(), new Device()] as const
      const told = () => { for (const p of [0, 1] as const) dev[p].hear(t.latest(p)) }
      told()
      for (let h = 0; h < 40 && matches <= g; h++) {
        while (!t.data.match!.hand.over) {
          move(t, rnd); told()
          for (const p of [0, 1] as const) {
            const truth = viewFor(t.data.match!, p), seen = viewFor(dev[p].m, 0)
            expect(seen).toEqual(truth)
            // Platzhalter sind genau die unbekannten Karten
            const s = dev[p].m.hand; expect(sorted([...s.deck, ...s.hands[0], ...s.hands[1], ...s.table, ...s.piles[0], ...s.piles[1]])).toEqual(Array.from({ length: 40 }, (_, i) => i))
          }
        }
        hands++
        const [a, b] = dev.map((d) => addScore(d.m, scoreHand(d.m.hand)))
        expect(a!.score).toEqual([b!.score[1], b!.score[0]])
        const before = t.data.match!, n = t.data.n
        expect(t.ready(0, n)).toBe(false); expect(t.ready(0, n)).toBe(false); expect(t.ready(1, n)).toBe(true); told()
        if (a!.winner !== null) { matches++; expect(b!.winner).toBe(other(a!.winner)); expect(t.data.match!.score).toEqual([0, 0]); expect(t.data.match!.handNo).toBe(1) }
        else { expect(dev[0].m.score).toEqual(a!.score); expect(t.data.match!.hand.dealer).toBe(other(before.hand.dealer)) }
      }
    }
    expect(matches).toBe(60); expect(hands).toBeGreaterThan(150)
  }, 30_000)

  it('verrät nie eine verdeckte Karte', () => {
    const rnd = makeRandom(9)
    for (let g = 0; g < 40; g++) {
      const t = seated(g + 100)
      while (!t.data.match!.hand.over) {
        for (const p of [0, 1] as const) {
          const s = t.data.match!.hand, secret = new Set([...s.deck, ...s.hands[other(p)]])
          for (const x of [...t.latest(p), ...t.whole(p), ...t.since(p, t.data.n - t.data.played.length)]) {
            const cards = x.t === 'stand' ? [...x.view.hand, ...x.view.table, ...x.view.piles.flat(), ...x.view.scope.flat()] : x.t === 'zug' ? [x.card, ...x.take, ...(x.next ?? [])] : []
            expect(cards.filter((c) => secret.has(c))).toEqual([])
          }
        }
        move(t, rnd)
      }
    }
  })

  it('reicht nach einer Unterbrechung genau das Fehlende nach', () => {
    const rnd = makeRandom(12)
    for (let g = 0; g < 40; g++) {
      const t = seated(g + 300), steady = new Device(), shaky = new Device(); steady.hear(t.whole(1)); shaky.hear(t.whole(1))
      while (!t.data.match!.hand.over) {
        move(t, rnd); steady.hear(t.latest(1))
        if (rnd() < 0.3) { shaky.hear(t.since(1, shaky.n)); expect(shaky.m).toEqual(steady.m) }
      }
      shaky.hear(t.since(1, shaky.n)); expect(shaky.m).toEqual(steady.m)
      expect(t.since(1, t.data.n)).toEqual([])
      // Neu geladen oder aus einer anderen Handrunde: der ganze Stand
      for (const have of [undefined, -1, 9999, 1.5, 'x']) expect(t.since(1, have)[0]?.t).toBe('stand')
      const n = t.data.n; t.ready(0, n); t.ready(1, n); expect(t.since(0, n)[0]?.t).toBe('stand')
    }
  })

  it('übersteht das Speichern als JSON', () => {
    const rnd = makeRandom(3); let t = seated(77)
    while (!t.data.match!.hand.over) { move(t, rnd); const copy = new Table(JSON.parse(JSON.stringify(t.data)) as TableData, makeRandom(1)); expect(copy.whole(0)).toEqual(t.whole(0)); expect(copy.since(1, 1)).toEqual(t.since(1, 1)); t = copy }
  })

  it('nimmt nur erlaubte Züge von dem, der dran ist, und jeden nur einmal', () => {
    const t = seated(8), s = t.data.match!.hand, turn = s.turn, m = legalMoves(s)[0]!, n = t.data.n + 1, before = JSON.stringify(t.data)
    const theirs = s.hands[other(turn)][0]!
    for (const [seat, no, card, take] of [[other(turn), n, theirs, []], [turn, n, theirs, []], [turn, n - 1, m.card, m.take], [turn, n + 1, m.card, m.take], [turn, n, String(m.card), m.take], [turn, n, m.card, 'x'], [turn, n, m.card, [99]], [turn, n, NaN, []], [turn, n, m.card, [null]], [turn, undefined, m.card, m.take]] as [Player, unknown, unknown, unknown][])
      expect(t.play(seat, no, card, take)).toBe(false)
    expect(JSON.stringify(t.data)).toBe(before)
    expect(t.play(turn, n, m.card, m.take)).toBe(true); expect(t.play(turn, n, m.card, m.take)).toBe(false)
    expect(t.ready(0, t.data.n)).toBe(false)
  })

  it('kennt nur eigene Schlüssel, und niemand Drittes setzt sich dazu', () => {
    const t = seated(4)
    expect([t.seatOf('a'), t.seatOf('b'), t.seatOf('c'), t.seatOf(''), t.seatOf(undefined), t.seatOf(null)]).toEqual([0, 1, null, null, null, null])
    expect(() => t.sit(BEA, 'c')).toThrow()
    const alone = Table.open('1', ANNA, 'a', DEFAULT_RULES, Math.random)
    expect(alone.whole(0)).toEqual([]); expect(alone.play(0, 1, 0, [])).toBe(false); expect(alone.ready(0, 0)).toBe(false); expect(alone.seatOf(undefined)).toBe(null)
  })

  it('nimmt mit dem Ass auch mehr als zehn Karten vom Tisch', () => {
    const t = seated(4, { ...DEFAULT_RULES, assoPigliaTutto: true }), m = t.data.match!, turn = m.hand.turn, ace = cardId('coppe', 1)
    const table = [...[2, 3, 4, 5, 6].map((r) => cardId('spade', r as Rank)), ...[7, 8, 9, 10].map((r) => cardId('bastoni', r as Rank)), cardId('ori', 9), cardId('ori', 10)]
    const hands: [number[], number[]] = turn === 0 ? [[ace], [cardId('ori', 2)]] : [[cardId('ori', 2)], [ace]]
    t.data.match = { ...m, hand: { ...m.hand, hands, table } }
    expect(t.play(turn, t.data.n + 1, ace, table)).toBe(true); expect(t.data.match.hand.table).toEqual([])
  })

  it('hebt den letzten Zug auf, bis auch der andere vom Abschied weiß', () => {
    const t = seated(21), rnd = makeRandom(2)
    move(t, rnd); const n = t.data.n; move(t, rnd)
    expect(t.quit(0)).toBe(false); expect(t.data.gone).toBe(0); expect(t.quit(0)).toBe(false)
    expect(t.since(1, n)).toHaveLength(1)
    expect(t.quit(1)).toBe(true)
    expect(Table.open('1', ANNA, 'a', DEFAULT_RULES, Math.random).quit(0)).toBe(true)
  })

  it('übernimmt beim Zurückkommen einen verbesserten Namen', () => {
    const t = seated(5)
    expect(t.rename(0, { ...ANNA })).toBe(false); expect(t.rename(0, { name: 'Annika', figure: 'turi' })).toBe(true)
    expect(t.person(0)).toEqual({ name: 'Annika', figure: 'turi' }); expect(t.person(1)).toEqual(BEA)
  })
})

describe('Fremde Eingaben', () => {
  it('Namen bleiben kurz und harmlos', () => {
    expect(cleanName('  Marco  ')).toBe('Marco'); expect(cleanName('Anna Maria')).toBe('Anna Maria'); expect(cleanName('Jörg-Éloïse')).toBe('Jörg-Éloïse')
    expect(cleanName('<b>*Eva*</b>')).not.toMatch(/[<>*]/); expect(cleanName('Bartholomäus der Große')).toHaveLength(12)
    for (const bad of ['', '   ', '🙂', '...', 'du', ' DU ', null, 7, {}]) expect(cleanName(bad)).toBe('')
    expect(cleanPerson({ name: '', figure: 'x' })).toEqual({ name: 'Nino', figure: 'nino' }); expect(cleanPerson({ name: ' ', figure: 'rosalia' })).toEqual({ name: 'Rosalia', figure: 'rosalia' }); expect(cleanPerson('x')).toBe(null); expect(cleanPerson(null)).toBe(null)
  })
  it('Codes: sechs Ziffern, egal wie getippt', () => {
    expect(readCode('482 913')).toBe('482913'); expect(readCode(' 482-913 ')).toBe('482913'); expect(readCode('48291')).toBe(null); expect(readCode('4829133')).toBe(null); expect(readCode('')).toBe(null)
    for (let i = 0; i < 500; i++) expect(readCode(codeFrom(chance))).not.toBe(null)
  })
  it('Regeln werden geprüft', () => {
    expect(goodRules({ target: 16, napola: true, assoPigliaTutto: 'ja', boese: 1 })).toEqual({ ...DEFAULT_RULES, target: 16, napola: true })
    expect(goodRules({ target: 3 })).toEqual(DEFAULT_RULES); expect(goodRules(null)).toEqual(DEFAULT_RULES)
  })
})

describe('Zufall beim Mischen', () => {
  it('ist gleichverteilt in [0, 1)', () => {
    const N = 200_000, bins = new Array<number>(40).fill(0)
    for (let i = 0; i < N; i++) { const v = chance(); if (v < 0 || v >= 1) throw new Error(String(v)); bins[Math.floor(v * 40)]!++ }
    const chi = bins.reduce((s, b) => s + (b - N / 40) ** 2 / (N / 40), 0)
    // 39 Freiheitsgrade: über 90 kommt bei echtem Zufall etwa einmal in 150.000 Läufen vor
    expect(chi).toBeLessThan(90)
  })
})
