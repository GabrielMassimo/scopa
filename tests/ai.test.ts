import { describe, expect, it, vi } from 'vitest'
import { makeRandom } from '../src/core/util.ts'
import { chooseMove, chooseMoveSoon, viewOf } from '../src/game/ai.ts'
import { applyMove, legalMoves, moveError, newHand } from '../src/game/rules.ts'
import { scoreHand } from '../src/game/score.ts'
import { type CardId, type HandState, type Level, type Player, type Rank, type Rules, DEFAULT_RULES, SETTEBELLO, cardId, other } from '../src/game/types.ts'

// Auf einem ausgelasteten Rechner reichen die üblichen 5 Sekunden je Test nicht
vi.setConfig({ testTimeout: 60_000 })

const o = (r: Rank) => cardId('ori', r), c = (r: Rank) => cardId('coppe', r)
const s = (r: Rank) => cardId('spade', r), b = (r: Rank) => cardId('bastoni', r)
const LEVELS: Level[] = ['leicht', 'mittel', 'schwer']
const FULL: Rules = { target: 11, assoPigliaTutto: true, napola: true, reBello: true, primiera: true }

/** Stand mitten in der ersten Dreierrunde, der Rest der 40 Karten liegt im Stapel */
function middle(hand: CardId[], foe: CardId[], table: CardId[], rules = DEFAULT_RULES): HandState {
  const used = new Set([...hand, ...foe, ...table])
  const rest = Array.from({ length: 40 }, (_, i) => i).filter((x) => !used.has(x))
  const deck = rest.splice(0, 30)
  return {
    rules, deck, hands: [hand, foe], table, piles: [rest, []], scope: [[], []],
    dealer: 1, turn: 0, lastTaker: rest.length ? 0 : null, round: 1, over: false,
  }
}
function freeze<T>(v: T): T {
  if (v && typeof v === 'object') { Object.values(v).forEach(freeze); Object.freeze(v) }
  return v
}
/** Spielt eine Handrunde, Rückgabe: Punktvorsprung von `a` */
function duel(a: Level, z: Level, seed: number, seat: Player, rules = DEFAULT_RULES): number {
  let h = newHand(rules, 0, makeRandom(seed)).state
  const rnd = makeRandom(seed + 5000)
  while (!h.over) h = applyMove(h, chooseMove(h, h.turn === seat ? a : z, rnd)).state
  const { total } = scoreHand(h)
  return total[seat] - total[other(seat)]
}

describe('Computergegner', () => {
  it.each([['leicht', 300], ['mittel', 300], ['schwer', 4]] as const)('%s spielt nur Erlaubtes und verändert nichts', (level, games) => {
    for (let g = 0; g < games; g++) {
      const rnd = makeRandom(g)
      let h = freeze(newHand(g % 2 ? FULL : DEFAULT_RULES, (g >> 1) % 2 as Player, rnd).state)
      while (!h.over) {
        const m = chooseMove(h, level, rnd)
        expect(moveError(h, m)).toBeNull()
        h = freeze(applyMove(h, m).state)
      }
    }
  })

  it('denkt in Häppchen genauso wie am Stück', async () => {
    let breaks = 0
    for (let seed = 0; seed < 3; seed++) {
      let h = newHand(DEFAULT_RULES, 0, makeRandom(seed)).state
      for (let i = 0; i < seed * 15; i++) h = applyMove(h, chooseMove(h, 'mittel', makeRandom(i))).state
      const soon = await chooseMoveSoon(h, 'schwer', makeRandom(9), async () => { breaks++ }, 2, Infinity)
      expect(soon).toEqual(chooseMove(h, 'schwer', makeRandom(9)))
    }
    expect(breaks).toBeGreaterThan(3)
  })

  it('spielt auch ohne Zeit einen erlaubten Zug', async () => {
    const h = newHand(DEFAULT_RULES, 0, makeRandom(3)).state
    expect(moveError(h, await chooseMoveSoon(h, 'schwer', makeRandom(1), async () => {}, 0, -1))).toBeNull()
  })

  it('ist bei gleichem Zufall gleich', () => {
    for (const level of LEVELS) for (let seed = 0; seed < 5; seed++) {
      const h = newHand(DEFAULT_RULES, 0, makeRandom(seed)).state
      expect(chooseMove(h, level, makeRandom(9))).toEqual(chooseMove(h, level, makeRandom(9)))
    }
  })

  it('sieht weder die fremde Hand noch die Reihenfolge im Stapel', () => {
    for (const level of LEVELS) for (let seed = 0; seed < (level === 'schwer' ? 5 : 200); seed++) {
      const rnd = makeRandom(seed)
      let h = newHand(seed % 2 ? FULL : DEFAULT_RULES, 0, rnd).state
      for (let i = 0; i < (seed * 7) % 35; i++) h = applyMove(h, chooseMove(h, 'mittel', rnd)).state
      // Verdeckte Karten vertauschen, für den Rechner darf sich nichts ändern
      const foe = other(h.turn), hidden = [...h.deck, ...h.hands[foe]].reverse()
      const hands: [CardId[], CardId[]] = [[...h.hands[0]], [...h.hands[1]]]
      hands[foe] = hidden.splice(0, h.hands[foe].length)
      const swapped: HandState = { ...h, hands, deck: hidden }
      expect(viewOf(swapped, 40)).toEqual(viewOf(h, 40))
      expect(chooseMove(swapped, level, makeRandom(1))).toEqual(chooseMove(h, level, makeRandom(1)))
    }
  })

  it.each(['mittel', 'schwer'] as const)('%s nimmt eine Scopa und das Settebello mit', (level) => {
    expect(chooseMove(middle([o(9), c(5), b(2)], [c(1), c(2), c(3)], [s(5)]), level, makeRandom(1))).toEqual({ card: c(5), take: [s(5)] })
    const seven = chooseMove(middle([c(7), b(9), s(2)], [c(1), c(2), c(3)], [SETTEBELLO, c(9), b(10), s(10)]), level, makeRandom(1))
    expect(seven).toEqual({ card: c(7), take: [SETTEBELLO] })
  })

  it.each(['mittel', 'schwer'] as const)('%s legt das Settebello nicht ohne Not', (level) => {
    expect(chooseMove(middle([SETTEBELLO, c(9), b(8)], [c(1), c(2), c(3)], [b(10), s(10)]), level, makeRandom(1)).card).not.toBe(SETTEBELLO)
  })

  it.each(['mittel', 'schwer'] as const)('%s lässt die Tischsumme lieber über 10', (level) => {
    // Auf dem Tisch liegt eine 6: Mit Ass oder 2 daneben reicht der Gegenseite eine Karte zur Scopa, mit dem König nicht.
    // Nachgerechnet mit 6000 Partien nach echten Regeln: König +0,10, Zwei -0,16, Ass -0,22 Punkte (je ±0,04)
    expect(chooseMove(middle([b(1), b(2), b(10)], [c(1), c(2), s(8)], [s(6)]), level, makeRandom(1)).card).toBe(b(10))
  })

  /** Gegenprobe mit den echten Regeln: vollständige Suche ohne Abkürzung */
  const best = (h: HandState, me: Player): number => {
    if (h.over) { const t = scoreHand(h).total; return t[me] - t[other(me)] }
    const v = legalMoves(h).map((m) => best(applyMove(h, m).state, me))
    return h.turn === me ? Math.max(...v) : Math.min(...v)
  }
  it('schwer rechnet die letzte Dreierrunde exakt', () => {
    let checked = 0
    for (let seed = 0; seed < 60; seed++) {
      const rnd = makeRandom(seed)
      let h = newHand(seed % 2 ? FULL : DEFAULT_RULES, 0, rnd).state
      while (h.deck.length) h = applyMove(h, chooseMove(h, 'mittel', rnd)).state
      for (let i = 0; i < seed % 4; i++) h = applyMove(h, chooseMove(h, 'mittel', rnd)).state
      const me = h.turn
      expect(best(applyMove(h, chooseMove(h, 'schwer', rnd)).state, me)).toBe(best(h, me))
      checked++
    }
    expect(checked).toBe(60)
  })

  it('schwer rechnet auch in schiefen Endspielen mit allen Varianten exakt', () => {
    // Gestellte Lagen: Stapel nach Farben verteilt (für die Primiera fehlen Farben), kleine Karten noch im Spiel (Ass, Napola)
    for (let i = 0; i < 500; i++) {
      const rnd = makeRandom(i)
      const cards = Array.from({ length: 40 }, (_, x) => ({ x, k: rnd() + (x % 10 > 2 ? 0.3 : 0) })).sort((p, q) => p.k - q.k).map((e) => e.x)
      const hands: [CardId[], CardId[]] = [cards.splice(0, 3), cards.splice(0, 3)], table = cards.splice(0, 1 + Math.floor(rnd() * 5))
      const piles: [CardId[], CardId[]] = [[], []], owner = [0, 1, 2, 3].map(() => rnd())
      for (const x of cards) piles[rnd() < (owner[Math.floor(x / 10)]! < 0.5 ? 0.03 : 0.97) ? 0 : 1].push(x)
      const h: HandState = {
        rules: FULL, deck: [], hands, table, piles, scope: [[], []], dealer: 1, turn: 0, lastTaker: i % 2 as Player, round: 6, over: false,
      }
      expect(best(applyMove(h, chooseMove(h, 'schwer', makeRandom(1))).state, 0)).toBe(best(h, 0))
    }
  })

  it('Stufen unterscheiden sich spürbar', () => {
    // Jedes Blatt zweimal mit getauschten Plätzen, fester Zufall, also immer dasselbe Ergebnis
    const sum = (a: Level, z: Level, n: number) => {
      let d = 0
      for (let i = 0; i < n; i++) d += duel(a, z, i, 0) + duel(a, z, i, 1)
      return d / (2 * n)
    }
    expect(sum('mittel', 'leicht', 400)).toBeGreaterThan(0.7)
    expect(sum('schwer', 'mittel', 12)).toBeGreaterThan(0.2)
  })

  it('schwer bleibt je Zug im Schnitt unter 120 ms', () => {
    const rnd = makeRandom(3)
    let h = newHand(DEFAULT_RULES, 0, rnd).state
    const start = performance.now()
    while (!h.over) h = applyMove(h, chooseMove(h, 'schwer', rnd)).state
    expect((performance.now() - start) / 36).toBeLessThan(120)
  })
})
