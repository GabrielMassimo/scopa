// Computergegner in drei Stufen. Er bekommt nur, was ein Mensch an seinem Platz sähe (`viewOf`), nie die gegnerische
// Hand oder die Reihenfolge im Stapel. Gerechnet wird auf einem kompakten Zahlenfeld (`Sim`), damit „schwer" viele
// Fortsetzungen durchspielen kann. Der Aufwand hängt an festen Anzahlen, nicht an der Uhr: gleicher Zufall, gleicher Zug.
import { type CardId, type HandState, type Level, type Move, type Player, type Rules, RE_DI_ORI, SETTEBELLO, other, rankOf } from './types.ts'
import { isAceSweep, legalMoves } from './rules.ts'
import { PRIMIERA } from './score.ts'

// ---------- Sicht eines Spielers ----------

export interface PlayerView {
  rules: Rules
  me: Player
  dealer: Player
  lastTaker: Player | null
  table: CardId[]
  hand: CardId[]
  /** Genommene Karten, an die sich der Spieler erinnert (je Seite) */
  piles: [CardId[], CardId[]]
  scope: [number, number]
  /** Anzahl Karten der Gegenseite und im Stapel, das sieht jeder */
  otherCards: number
  deckCards: number
}

/** `memory` = so viele zuletzt genommene Karten je Stapel sind noch im Kopf */
export function viewOf(s: HandState, memory: number): PlayerView {
  const last = (pile: CardId[]) => (memory > 0 ? pile.slice(-memory) : [])
  return {
    rules: s.rules, me: s.turn, dealer: s.dealer, lastTaker: s.lastTaker,
    table: [...s.table], hand: [...s.hands[s.turn]], piles: [last(s.piles[0]), last(s.piles[1])],
    scope: [s.scope[0].length, s.scope[1].length],
    otherCards: s.hands[other(s.turn)].length, deckCards: s.deck.length,
  }
}

// ---------- Rechenstand ----------
// Ein Int16Array je Stand, Kopieren ist damit ein einziger `set`-Aufruf. Stellen darin:
const TABLE_N = 0, HAND_N = 1, DECK_N = 3, TURN = 4, LAST = 5, CARDS = 6, ORI = 8, SCOPE = 10, MASK = 12
/** Beste Primiera-Karte je Farbe (2 x 4), öffentlich bekannte Karten je Wert (Index 1 bis 10) */
const BEST = 14, GONE = 22
const HAND = 33, TABLE = 39, SIZE = 64
type Sim = Int16Array

const RANK = Int16Array.from({ length: 40 }, (_, c) => rankOf(c))
const SUIT = Int16Array.from({ length: 40 }, (_, c) => Math.floor(c / 10))
const PRIME = Int16Array.from({ length: 40 }, (_, c) => PRIMIERA[rankOf(c)])

/** Wahrscheinlichkeit, unter h von u unbekannten Karten mindestens eine von k gesuchten zu haben: HOLD[h][u][k] */
const HOLD = [0, 1, 2, 3].map((h) => Array.from({ length: 41 }, (_, u) => Array.from({ length: 5 }, (_, k) => {
  if (k === 0 || h === 0) return 0
  let none = 1
  for (let i = 0; i < h; i++) none *= Math.max(0, u - k - i) / Math.max(1, u - i)
  return 1 - none
})))

/** Was dem Rechner eine Karte, eine Scopa und das Risiko danach wert sind (in Punkten) */
interface Weights { card: number; ori: number; settebello: number; prime: number[]; scopa: number; danger: number; follow: number }
// In Vergleichsläufen über je 25.000 bis 48.000 gespiegelte Handrunden eingestellt
const WEIGHTS: Weights = {
  card: 0.075, ori: 0.22, settebello: 1,
  //        1     2     3     4     5     6     7     8  9  10
  prime: [0, 0.09, 0.01, 0.02, 0.03, 0.05, 0.14, 0.33, 0, 0, 0],
  scopa: 1.1, danger: 1, follow: 0.45,
}

/** Alles, was während einer Zugwahl fest ist */
interface Ctx { rules: Rules; w: Weights; value: Float64Array; rankValue: Float64Array; deck: Int16Array }
function makeCtx(rules: Rules, w: Weights = WEIGHTS): Ctx {
  const value = Float64Array.from({ length: 40 }, (_, c) => {
    let v = w.card + (rules.primiera ? w.prime[RANK[c]!]! : 0)
    if (c < 10) v += w.ori
    if (c === SETTEBELLO) v += w.settebello
    if (rules.napola && c < 3) v += 0.6
    if (rules.napola && c >= 3 && c < 10) v += 0.12
    if (rules.reBello && c === RE_DI_ORI) v += 1
    return v
  })
  const rankValue = Float64Array.from({ length: 11 }, (_, r) => (r ? (value[r - 1]! + value[r + 9]! * 3) / 4 : 0))
  return { rules, w, value, rankValue, deck: new Int16Array(40) }
}

function collect(b: Sim, p: number, card: number) {
  b[CARDS + p]!++
  if (card < 10) { b[ORI + p]!++; b[MASK + p]! |= 1 << card }
  const at = BEST + p * 4 + SUIT[card]!
  if (PRIME[card]! > b[at]!) b[at] = PRIME[card]!
}

function simFromView(v: PlayerView): Sim {
  const b = new Int16Array(SIZE)
  b[TURN] = v.me
  b[LAST] = v.lastTaker ?? v.dealer
  b[DECK_N] = v.deckCards
  for (const p of [0, 1] as const) {
    b[SCOPE + p] = v.scope[p]
    for (const c of v.piles[p]) { collect(b, p, c); b[GONE + RANK[c]!]!++ }
  }
  for (const c of v.table) { b[TABLE + b[TABLE_N]!++] = c; b[GONE + RANK[c]!]!++ }
  for (const c of v.hand) b[HAND + v.me * 3 + b[HAND_N + v.me]!++] = c
  b[HAND_N + other(v.me)] = v.otherCards
  return b
}

// Erlaubte Arten zu nehmen als Bitmasken über die Tischplätze (nie mehr als 14 Karten auf dem Tisch)
const optMask = new Int32Array(4096)
let optCount = 0
function sums(b: Sim, from: number, left: number, mask: number) {
  for (let i = from, n = b[TABLE_N]!; i < n; i++) {
    const r = RANK[b[TABLE + i]!]!
    if (r < left) sums(b, i + 1, left - r, mask | (1 << i))
    else if (r === left) optMask[optCount++] = mask | (1 << i)
  }
}
/** Füllt optMask ab `start`, liefert das Ende. Ohne Möglichkeit steht dort eine 0 (ablegen). */
function options(ctx: Ctx, b: Sim, card: number, start: number): number {
  optCount = start
  const n = b[TABLE_N]!, r = RANK[card]!
  for (let i = 0; i < n; i++) if (RANK[b[TABLE + i]!] === r) optMask[optCount++] = 1 << i
  if (optCount === start) {
    if (r === 1 && n > 0 && ctx.rules.assoPigliaTutto) optMask[optCount++] = (1 << n) - 1
    else sums(b, 0, r, 0)
  }
  if (optCount === start) optMask[optCount++] = 0
  return optCount
}

/** Spielt Handkarte `h` und nimmt `mask`, gibt danach neu oder räumt am Ende ab */
function play(ctx: Ctx, b: Sim, h: number, mask: number) {
  const p = b[TURN]!, base = HAND + p * 3
  const card = b[base + h]!
  const last = b[DECK_N] === 0 && b[HAND_N]! + b[HAND_N + 1]! === 1
  b[base + h] = b[base + --b[HAND_N + p]!]!
  b[GONE + RANK[card]!]!++
  const n = b[TABLE_N]!
  if (mask === 0) { b[TABLE + n] = card; b[TABLE_N] = n + 1 } else {
    const ace = RANK[card] === 1 && ctx.rules.assoPigliaTutto && !(n > 0 && RANK[b[TABLE + 31 - Math.clz32(mask)]!] === 1)
    let keep = 0
    for (let i = 0; i < n; i++) {
      const c = b[TABLE + i]!
      if (mask & (1 << i)) collect(b, p, c)
      else b[TABLE + keep++] = c
    }
    collect(b, p, card)
    b[TABLE_N] = keep
    b[LAST] = p
    if (keep === 0 && !last && !ace) b[SCOPE + p]!++
  }
  b[TURN] = 1 - p
  if (b[HAND_N]! + b[HAND_N + 1]! > 0) return
  if (b[DECK_N]! > 0) {
    for (let i = 0; i < 6; i++) b[HAND + i] = ctx.deck[--b[DECK_N]!]!
    b[HAND_N] = b[HAND_N + 1] = 3
  } else {
    for (let i = 0; i < b[TABLE_N]!; i++) collect(b, b[LAST]!, b[TABLE + i]!)
    b[TABLE_N] = 0
  }
}
const finished = (b: Sim) => b[HAND_N]! + b[HAND_N + 1]! === 0

/** Punktestand der fertigen Handrunde aus Sicht von `p`, gleiche Regeln wie `scoreHand` */
function result(ctx: Ctx, b: Sim, p: number): number {
  const q = 1 - p
  let v = Math.sign(b[CARDS + p]! - b[CARDS + q]!) + Math.sign(b[ORI + p]! - b[ORI + q]!) + b[SCOPE + p]! - b[SCOPE + q]!
  const mp = b[MASK + p]!, mq = b[MASK + q]!
  v += ((mp >> SETTEBELLO) & 1) - ((mq >> SETTEBELLO) & 1)
  let a = 0, c = 0, fa = 1, fc = 1
  for (let s = 0; s < 4; s++) {
    const x = b[BEST + p * 4 + s]!, y = b[BEST + q * 4 + s]!
    a += x; c += y
    if (x === 0) fa = 0
    if (y === 0) fc = 0
  }
  if (ctx.rules.primiera) v += fa !== fc ? fa - fc : fa ? Math.sign(a - c) : 0
  if (ctx.rules.napola) v += napola(mp) - napola(mq)
  if (ctx.rules.reBello) v += ((mp >> RE_DI_ORI) & 1) - ((mq >> RE_DI_ORI) & 1)
  return v
}
const napola = (mask: number) => { const run = 31 - Math.clz32(~mask & (mask + 1)); return run >= 3 ? run : 0 }

// ---------- Bewertung eines Zuges ohne Vorausrechnen ----------

const after = new Int16Array(16)
let afterN = 0
/** Bester Fang je Kartenwert auf dem Tisch `after`, -1 = nichts zu nehmen */
const gain = new Float64Array(11)
function gainSums(ctx: Ctx, from: number, sum: number, value: number, count: number) {
  for (let i = from; i < afterN; i++) {
    const c = after[i]!, s = sum + RANK[c]!
    if (s > 10) continue
    let v = value + ctx.value[c]!
    // Tisch leer: Scopa
    if (count + 1 === afterN) { v += ctx.w.scopa; if (v > gain[s]!) gain[s] = v; v -= ctx.w.scopa } else if (v > gain[s]!) gain[s] = v
    if (s < 10) gainSums(ctx, i + 1, s, v, count + 1)
  }
}
function computeGains(ctx: Ctx) {
  gain.fill(-1)
  gainSums(ctx, 0, 0, 0, 0)
  // Eine einzelne gleichwertige Karte geht vor
  let ace = false
  for (let i = 0; i < afterN; i++) gain[RANK[after[i]!]!] = -1
  for (let i = 0; i < afterN; i++) {
    const c = after[i]!, r = RANK[c]!
    if (r === 1) ace = true
    const v = ctx.value[c]! + (afterN === 1 ? ctx.w.scopa : 0)
    if (v > gain[r]!) gain[r] = v
  }
  if (ctx.rules.assoPigliaTutto && !ace && afterN > 0) {
    let v = 0
    for (let i = 0; i < afterN; i++) v += ctx.value[after[i]!]!
    gain[1] = v
  }
}

/**
 * Wert eines Zuges: Beute jetzt, minus was die Gegenseite im Schnitt danach holt, plus etwas für den eigenen Folgezug.
 * Benutzt nur die eigene Hand und öffentlich bekannte Karten.
 */
function moveValue(ctx: Ctx, b: Sim, h: number, mask: number): number {
  const { value, rankValue, w } = ctx
  const p = b[TURN]!, base = HAND + p * 3, own = b[HAND_N + p]!, foe = b[HAND_N + 1 - p]!, deck = b[DECK_N]!
  const card = b[base + h]!, n = b[TABLE_N]!
  const last = deck === 0 && own + foe === 1
  let v = 0
  afterN = 0
  for (let i = 0; i < n; i++) {
    const c = b[TABLE + i]!
    if (mask & (1 << i)) v += value[c]!
    else after[afterN++] = c
  }
  if (mask === 0) after[afterN++] = card
  else {
    v += value[card]!
    if (afterN === 0 && !last && !(RANK[card] === 1 && ctx.rules.assoPigliaTutto && RANK[b[TABLE]!] !== 1)) v += w.scopa
  }
  if (last) {
    // Die Reste bekommt, wer zuletzt genommen hat
    const sign = (mask ? p : b[LAST]!) === p ? 1 : -1
    for (let i = 0; i < afterN; i++) v += sign * value[after[i]!]!
    return v
  }
  if (afterN === 0) return v
  computeGains(ctx)

  // Karten der Gegenseite beim nächsten Zug, nach der letzten eigenen Karte wird vorher neu gegeben
  const cards = foe > 0 ? foe : 3
  let unknown = 40 - own
  for (let r = 1; r <= 10; r++) unknown -= b[GONE + r]!
  let free = 1, expected = 0
  for (let k = 0; k < 10; k++) {
    let top = 0, topV = 0
    for (let r = 1; r <= 10; r++) {
      if (gain[r]! < 0) continue
      const g = gain[r]! + rankValue[r]!
      if (g > topV) { topV = g; top = r }
    }
    if (top === 0) break
    gain[top] = -gain[top]! - 1e-9 // verbraucht, für den Folgezug aber noch lesbar
    let left = 4 - b[GONE + top]!
    if (RANK[card] === top) left--
    for (let i = 0; i < own; i++) if (i !== h && RANK[b[base + i]!] === top) left--
    if (left <= 0) continue
    const prob = HOLD[cards]![unknown]![left]!
    expected += free * prob * topV
    free *= 1 - prob
    if (free < 0.02) break
  }
  v -= w.danger * expected
  if (w.follow > 0) {
    let best = 0
    for (let i = 0; i < own; i++) {
      if (i === h) continue
      const c = b[base + i]!, g = gain[RANK[c]!]!
      if (g === -1) continue
      const total = (g < 0 ? -g : g) + value[c]!
      if (total > best) best = total
    }
    v += w.follow * best
  }
  return v
}

let pickH = 0, pickMask = 0
/** Bester Zug nach `moveValue`, Ergebnis in pickH und pickMask */
function pick(ctx: Ctx, b: Sim) {
  let best = -Infinity
  for (let h = 0, n = b[HAND_N + b[TURN]!]!; h < n; h++) {
    const end = options(ctx, b, b[HAND + b[TURN]! * 3 + h]!, 0)
    if (n === 1 && end === 1) { pickH = 0; pickMask = optMask[0]!; return }
    for (let o = 0; o < end; o++) {
      const v = moveValue(ctx, b, h, optMask[o]!)
      if (v > best) { best = v; pickH = h; pickMask = optMask[o]! }
    }
  }
}

// ---------- Stufen ----------

/** Zug aus Handplatz und Maske zurück in Karten */
const toMove = (v: PlayerView, h: number, mask: number): Move => ({ card: v.hand[h]!, take: v.table.filter((_, i) => mask & (1 << i)) })

/** Greift zu, was glänzt, denkt nicht an den Gegner und übersieht etwa jede dritte Möglichkeit */
function chooseEasy(state: HandState, rnd: () => number): Move {
  const v = viewOf(state, 0)
  const { value, w } = makeCtx(v.rules)
  let best: Move | null = null, bestV = -Infinity
  for (const m of legalMoves(state)) {
    const seen = rnd() >= (m.take.length > 1 ? 0.45 : 0.25)
    let x = (rnd() - 0.5) * 0.5
    if (m.take.length) {
      x += value[m.card]! + m.take.reduce((s, c) => s + value[c]!, 0)
      if (m.take.length === v.table.length && !isAceSweep(v.table, m.card, v.rules)) x += w.scopa
    } else x -= value[m.card]!
    // Übersehene Züge bleiben als Notlösung übrig
    if (!seen) x -= 10
    if (x > bestV) { bestV = x; best = m }
  }
  return best!
}

/** Gute Faustregeln, erinnert sich nur an die letzten Stiche */
function chooseMedium(state: HandState, rnd: () => number): Move {
  const v = viewOf(state, 8)
  const ctx = makeCtx(v.rules), b = simFromView(v)
  let best = -Infinity, bh = 0, bm = 0
  for (let h = 0; h < v.hand.length; h++) {
    const end = options(ctx, b, v.hand[h]!, 0)
    for (let o = 0; o < end; o++) {
      const x = moveValue(ctx, b, h, optMask[o]!) + rnd() * 0.02
      if (x > best) { best = x; bh = h; bm = optMask[o]! }
    }
  }
  return toMove(v, bh, bm)
}

const pool: Sim[] = Array.from({ length: 8 }, () => new Int16Array(SIZE))
/** Exakte Lösung bei offenen Karten (Alpha-Beta), Wert aus Sicht dessen, der dran ist */
function solve(ctx: Ctx, b: Sim, depth: number, alpha: number, beta: number, from: number): number {
  const p = b[TURN]!, next = pool[depth]!
  for (let h = 0, n = b[HAND_N + p]!; h < n; h++) {
    const end = options(ctx, b, b[HAND + p * 3 + h]!, from)
    for (let o = from; o < end; o++) {
      next.set(b)
      play(ctx, next, h, optMask[o]!)
      const v = finished(next) ? result(ctx, next, p) : -solve(ctx, next, depth + 1, -beta, -alpha, end)
      if (v > alpha) alpha = v
      if (alpha >= beta) return alpha
    }
  }
  return alpha
}

/** Durchgespielte Verteilungen in der ersten Dreierrunde, später mehr, weil jede kürzer ist. Am ruhigen PC im Schnitt 15 bis 20 ms je Zug, bei sehr vielen Möglichkeiten bis etwa 100. */
const SAMPLES = 600
/** Höchstens so viele Züge werden durchgespielt, begrenzt die Rechenzeit */
const MAX_CANDS = 6

/**
 * Zählt Karten, spielt viele mögliche Verteilungen zu Ende und rechnet die letzte Dreierrunde exakt aus.
 * Hält nach jedem Schritt an. Wer mit `true` fortsetzt, bekommt den bis dahin besten Zug.
 */
function* hard(state: HandState, rnd: () => number): Generator<void, Move, boolean | undefined> {
  const v = viewOf(state, 40)
  const ctx = makeCtx(v.rules), root = simFromView(v)
  const me = v.me, foe = other(me)
  const known = new Set([...v.table, ...v.hand, ...v.piles[0], ...v.piles[1]])
  const unseen = Int16Array.from({ length: 40 }, (_, c) => c).filter((c) => !known.has(c))

  interface Cand { h: number; mask: number; sum: number; hint: number }
  const cands: Cand[] = []
  for (let h = 0; h < v.hand.length; h++) {
    const end = options(ctx, root, v.hand[h]!, 0)
    for (let o = 0; o < end; o++) cands.push({ h, mask: optMask[o]!, sum: 0, hint: 0 })
  }
  if (cands.length === 1) return toMove(v, cands[0]!.h, cands[0]!.mask)
  for (const c of cands) c.hint = moveValue(ctx, root, c.h, c.mask)

  const b = new Int16Array(SIZE)
  if (v.deckCards === 0) {
    // Alles Unbekannte ist die gegnerische Hand: exakt rechnen, bei Gleichstand entscheidet die Faustregel
    for (let i = 0; i < Math.min(v.otherCards, unseen.length); i++) root[HAND + foe * 3 + i] = unseen[i]!
    for (const c of cands) {
      b.set(root)
      play(ctx, b, c.h, c.mask)
      c.sum = (finished(b) ? result(ctx, b, me) : -solve(ctx, b, 0, -99, 99, 0)) + c.hint * 1e-3
      yield
    }
    cands.sort((x, y) => y.sum - x.sum)
    return toMove(v, cands[0]!.h, cands[0]!.mask)
  }

  // Bei vollem Tisch gibt es selten 10 und mehr Möglichkeiten, dann nur die nach Faustregel besten durchspielen
  let live = cands.length > MAX_CANDS ? [...cands].sort((x, y) => y.hint - x.hint).slice(0, MAX_CANDS) : cands
  const samples = Math.round((SAMPLES * 36) / (v.deckCards + v.hand.length + v.otherCards))
  for (let n = 1; n <= samples; n++) {
    // Mögliche Verteilung: erst die gegnerische Hand, der Rest ist der Stapel
    for (let i = unseen.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1)), t = unseen[i]!
      unseen[i] = unseen[j]!
      unseen[j] = t
    }
    for (let i = 0; i < v.otherCards; i++) root[HAND + foe * 3 + i] = unseen[v.deckCards + i]!
    ctx.deck.set(unseen.subarray(0, v.deckCards))
    for (const c of live) {
      b.set(root)
      play(ctx, b, c.h, c.mask)
      while (!finished(b)) {
        pick(ctx, b)
        play(ctx, b, pickH, pickMask)
      }
      c.sum += result(ctx, b, me)
    }
    // Nach und nach nur noch die aussichtsreichen Züge weiterrechnen
    if (live.length > 2 && (n === samples >> 2 || n === samples >> 1)) {
      live = [...live].sort((x, y) => y.sum - x.sum).slice(0, Math.max(2, live.length >> 1))
    }
    if (yield) break
  }
  live = [...live].sort((x, y) => y.sum - x.sum || y.hint - x.hint)
  return toMove(v, live[0]!.h, live[0]!.mask)
}

function chooseHard(state: HandState, rnd: () => number): Move { const g = hard(state, rnd); for (;;) { const r = g.next(); if (r.done) return r.value } }

/** Wie `chooseMove`, rechnet aber höchstens `slice` ms am Stück und wartet dann auf `breathe`. Nach `limit` ms gilt der bis dahin beste Zug. */
export async function chooseMoveSoon(state: HandState, level: Level, rnd: () => number, breathe: () => Promise<void>, slice = 8, limit = 1100): Promise<Move> {
  if (level !== 'schwer' || state.over) return chooseMove(state, level, rnd)
  const g = hard(state, rnd), begin = performance.now()
  for (let since = begin, r = g.next(); ;) {
    if (r.done) return r.value
    const now = performance.now()
    if (now - since > slice) { await breathe(); since = performance.now() }
    r = g.next(now - begin > limit)
  }
}

/** Wählt einen erlaubten Zug für den Spieler, der dran ist */
export function chooseMove(state: HandState, level: Level, rnd: () => number): Move {
  if (state.over) throw new Error('Die Handrunde ist zu Ende')
  if (level === 'leicht') return chooseEasy(state, rnd)
  return level === 'mittel' ? chooseMedium(state, rnd) : chooseHard(state, rnd)
}
