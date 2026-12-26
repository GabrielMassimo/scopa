// Gegenprobe: Regeln und Wertung ein zweites Mal, absichtlich stumpf und ohne Bausteine aus src/game (außer den Typen).
import { describe, expect, it, vi } from 'vitest'
import { makeRandom } from '../src/core/util.ts'
import { chooseMove } from '../src/game/ai.ts'
import { applyMove, handFromDeck, isScopa, legalMoves, moveError, newHand, takeOptions } from '../src/game/rules.ts'
import { scoreHand } from '../src/game/score.ts'
import { type CardId, type HandState, type Level, type Player, type Rules, DEFAULT_RULES } from '../src/game/types.ts'

// Auf einem ausgelasteten Rechner reichen die üblichen 5 Sekunden je Test nicht
vi.setConfig({ testTimeout: 60_000 })

const rank = (c: CardId) => (c % 10) + 1, suit = (c: CardId) => (c - (c % 10)) / 10
const asc = (l: readonly number[]) => [...l].sort((a, b) => a - b)
const mixed = (rnd: () => number) => Array.from({ length: 40 }, (_, c) => ({ c, k: rnd() })).sort((a, b) => a.k - b.k).map((x) => x.c)
const variant = (i: number): Rules => ({ target: 11, assoPigliaTutto: i % 2 === 1, napola: i % 3 === 0, reBello: i % 5 === 0, primiera: true })

function options(table: CardId[], card: CardId, ace: boolean): CardId[][] {
  if (ace && rank(card) === 1 && table.length && table.every((c) => rank(c) !== 1)) return [table]
  const all: CardId[][] = []
  for (let m = 1; m < 1 << table.length; m++) {
    const set = table.filter((_, i) => (m >> i) & 1)
    if (set.reduce((n, c) => n + rank(c), 0) === rank(card)) all.push(set)
  }
  const single = all.filter((x) => x.length === 1)
  return single.length ? single : all
}
const keys = (l: CardId[][]) => l.map((x) => asc(x).join()).sort()

type Two = [number, number]
function points(piles: CardId[][], scope: CardId[][], rules: Rules): Record<string, Two> {
  const two = (f: (pile: CardId[], p: number) => number): Two => [f(piles[0]!, 0), f(piles[1]!, 1)]
  const more = ([a, b]: Two): Two => (a === b ? [0, 0] : a > b ? [1, 0] : [0, 1])
  const worth = [0, 16, 12, 13, 14, 15, 18, 21, 10, 10, 10]
  const best = (pile: CardId[], s: number) => Math.max(0, ...pile.filter((c) => suit(c) === s).map((c) => worth[rank(c)]!))
  const sums = two((p) => best(p, 0) + best(p, 1) + best(p, 2) + best(p, 3))
  const full = two((p) => ([0, 1, 2, 3].every((s) => p.some((c) => suit(c) === s)) ? 1 : 0))
  const out: Record<string, Two> = {
    carte: more(two((p) => p.length)), ori: more(two((p) => p.filter((c) => suit(c) === 0).length)),
    settebello: two((p) => (p.includes(6) ? 1 : 0)), primiera: full[0] !== full[1] ? more(full) : full[0] ? more(sums) : [0, 0],
    scope: two((_, i) => scope[i]!.length),
  }
  if (rules.napola) out.napola = two((p) => { let n = 0; while (n < 10 && p.includes(n)) n++; return n < 3 ? 0 : n })
  if (rules.reBello) out.reBello = two((p) => (p.includes(9) ? 1 : 0))
  return out
}

describe('Gegenprobe mit einer zweiten Fassung', () => {
  it('takeOptions auf 10.000 Tischen mit bis zu 12 Karten, mit und ohne Asso piglia tutto', () => {
    const rnd = makeRandom(41)
    for (let i = 0; i < 10000; i++) {
      // Jeder dritte Tisch nur aus kleinen Karten, dort gibt es die meisten Summen
      const deck = mixed(rnd), card = deck.pop()!, rules = variant(i)
      const table = (i % 3 ? deck : deck.filter((c) => rank(c) < 6)).slice(0, Math.floor(rnd() * (i % 20 ? 8 : 13)))
      expect(keys(takeOptions(table, card, rules))).toEqual(keys(options(table, card, rules.assoPigliaTutto)))
    }
  })

  it('scoreHand auf 10.000 Verteilungen, auch schiefen und unfertigen', () => {
    const rnd = makeRandom(42)
    for (let i = 0; i < 10000; i++) {
      const rules = variant(i), share = [0.5, 0.2, 0.8, 0.05][i % 4]!, cut = Math.floor(rnd() * 41)
      const piles: [CardId[], CardId[]] = [[], []]
      // Jede siebte nach Farben getrennt, damit für die Primiera Farben fehlen
      for (const c of mixed(rnd).slice(0, i % 2 ? 40 : cut)) piles[(i % 7 ? rnd() < share : c < cut) ? 0 : 1].push(c)
      const scope: [CardId[], CardId[]] = [piles[0].filter(() => rnd() < 0.1), piles[1].filter(() => rnd() < 0.1)]
      const { lines, total } = scoreHand({ ...newHand(rules, 0, rnd).state, piles, scope })
      const want = points(piles, scope, rules)
      expect(Object.fromEntries(lines.map((l) => [l.key, l.points]))).toEqual(want)
      expect(total).toEqual([0, 1].map((p) => Object.values(want).reduce((n, v) => n + v[p]!, 0)))
    }
  })

  it('250 Partien Zug für Zug: jede denkbare Auswahl, Scopa, Reste, Reihenfolge', () => {
    const rnd = makeRandom(43)
    let wrong = 0, lastSweeps = 0
    for (let g = 0; g < 250; g++) {
      const rules = variant(g), dealer = ((g >> 1) % 2) as Player
      let h = handFromDeck(rules, dealer, mixed(rnd)).state, last: Player | null = null
      const scope: CardId[][] = [[], []]
      for (let n = 0; n < 36; n++) {
        // Der Nichtgeber beginnt, danach immer abwechselnd, auch über neues Geben hinweg
        const me = (n % 2 ? dealer : 1 - dealer) as Player, { table } = h
        if (h.turn !== me || h.over) wrong++
        const allowed: string[] = []
        for (const card of h.hands[me]) {
          const ok = keys(options(table, card, rules.assoPigliaTutto))
          if (!ok.length) ok.push('')
          for (let m = 0; m < 1 << Math.min(table.length, 9); m++) {
            const take = table.filter((_, i) => (m >> i) & 1), key = take.length ? asc(take).join() : ''
            if ((moveError(h, { card, take }) === null) !== ok.includes(key)) wrong++
          }
          allowed.push(...ok.map((k) => `${card}:${k}`))
        }
        const legal = legalMoves(h)
        expect(legal.map((m) => `${m.card}:${asc(m.take).join()}`).sort()).toEqual(allowed.sort())
        const move = legal[Math.floor(rnd() * legal.length)]!
        const clears = move.take.length > 0 && move.take.length === table.length
        const sweep = rules.assoPigliaTutto && rank(move.card) === 1 && table.every((c) => rank(c) !== 1)
        const scopa = clears && !sweep && n < 35
        if (clears && n === 35) lastSweeps++
        if (isScopa(h, move) !== scopa) wrong++
        if (move.take.length) last = me
        if (scopa) scope[me]!.push(move.card)
        const rest = move.take.length ? table.filter((c) => !move.take.includes(c)) : [...table, move.card]
        const { state, events } = applyMove(h, move)
        expect(events[0]).toMatchObject({ player: me, scopa })
        const tail = n < 35 ? (n % 6 === 5 ? ['deal'] : []) : rest.length ? ['sweepRest', 'handOver'] : ['handOver']
        expect(events.slice(1).map((e) => e.t)).toEqual(tail)
        if (n === 35 && rest.length) expect(events[1]).toEqual({ t: 'sweepRest', player: last ?? dealer, cards: rest })
        h = state
      }
      expect([h.over, h.scope, h.piles[0].length + h.piles[1].length]).toEqual([true, scope, 40])
    }
    expect(wrong).toBe(0)
    expect(lastSweeps).toBeGreaterThan(3)
  })
})

describe('Verdecktes bleibt verdeckt', () => {
  /** Nur die Anzahl darf gelesen werden, jeder andere Zugriff wirft */
  const secret = (cards: CardId[]) => new Proxy(cards, {
    get(t, k) { if (k === 'length') return t.length; throw new Error(`liest Verdecktes: ${String(k)}`) },
    has() { throw new Error('fragt Verdecktes ab') },
    ownKeys() { throw new Error('zählt Verdecktes auf') },
  })
  it.each([['leicht', 100], ['mittel', 100], ['schwer', 4]] as [Level, number][])('%s fasst Stapel und fremde Hand nicht an', (level, games) => {
    for (let g = 0; g < games; g++) {
      const rnd = makeRandom(700 + g)
      let h = newHand(variant(g), (g % 2) as Player, rnd).state
      while (!h.over) {
        const hands: [CardId[], CardId[]] = h.turn === 0 ? [h.hands[0], secret(h.hands[1])] : [secret(h.hands[0]), h.hands[1]]
        const view: HandState = { ...h, hands, deck: secret(h.deck) }
        h = applyMove(h, chooseMove(view, level, rnd)).state
      }
    }
  })
  it('schwer findet auch bei sehr vielen Möglichkeiten die beste', () => {
    // Neun Arten zu nehmen, darunter der ganze Tisch als Scopa
    const table = [0, 10, 1, 11, 2, 30], hand = [9, 8, 7], foe = [17, 27, 28]
    const deck = Array.from({ length: 40 }, (_, c) => c).filter((c) => ![...table, ...hand, ...foe].includes(c)).slice(0, 24)
    const h: HandState = { ...newHand(DEFAULT_RULES, 1, makeRandom(1)).state, table, hands: [hand, foe], deck, turn: 0 }
    expect(table.reduce((n, c) => n + rank(c), 0)).toBe(10)
    const all = legalMoves(h)
    const move = chooseMove(h, 'schwer', makeRandom(2))
    expect(all.length).toBe(9)
    expect(moveError(h, move)).toBeNull()
    expect(move.take.length).toBe(6)
  })
})
