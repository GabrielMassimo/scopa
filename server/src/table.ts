// Ein Tisch für zwei. Der Server mischt, prüft jeden Zug und verrät jedem nur seine eigenen Karten.
// Reine Spiellogik ohne Netz: `data` ist einfaches JSON und wird von index.ts gespeichert.
import { addScore, newMatch, nextHand } from '../../src/game/match.ts'
import { applyMove, moveError } from '../../src/game/rules.ts'
import { scoreHand } from '../../src/game/score.ts'
import { type CardId, type MatchState, type Player, type Rules, other } from '../../src/game/types.ts'
import type { Person, Tell } from '../../src/net/protocol.ts'
import { seenFrom, viewFor } from '../../src/net/view.ts'

interface Seat { person: Person; token: string; ready: boolean }
/** Ein gespielter Zug dieser Handrunde. `dealt`: beide neuen Hände, wenn danach gegeben wurde */
interface Played { by: Player; card: CardId; take: CardId[]; slot: number; dealt?: [CardId[], CardId[]] }
export interface TableData {
  code: string
  rules: Rules
  seats: [Seat, Seat | null]
  match: MatchState | null
  /** Züge der laufenden Handrunde. Wer kurz weg war, bekommt sie nachgereicht */
  played: Played[]
  /** Nummer des letzten Geschehens: jedes Geben und jeder Zug zählt eins weiter */
  n: number
  /** Wer aufgestanden ist. Der Tisch bleibt noch, bis der andere es erfahren hat, samt dem letzten Zug */
  gone?: Player
}

export class Table {
  readonly data: TableData
  private rnd: () => number
  constructor(data: TableData, rnd: () => number) { this.data = data; this.rnd = rnd }
  static open(code: string, host: Person, token: string, rules: Rules, rnd: () => number) {
    return new Table({ code, rules, seats: [{ person: host, token, ready: false }, null], match: null, played: [], n: 0 }, rnd)
  }
  /** Platz, zu dem dieser Schlüssel gehört */
  seatOf(token: unknown): Player | null {
    const at = typeof token === 'string' && token ? this.data.seats.findIndex((s) => s?.token === token) : -1
    return at < 0 ? null : (at as Player)
  }
  person(seat: Player): Person | null { return this.data.seats[seat]?.person ?? null }
  /** Der Zweite setzt sich, sofort wird gegeben */
  sit(person: Person, token: string) {
    if (this.data.seats[1]) throw new Error('Der Tisch ist besetzt')
    this.data.seats[1] = { person, token, ready: false }
    this.start(newMatch(this.data.rules, this.rnd).match)
  }
  private start(match: MatchState) {
    this.data.match = match; this.data.played = []; this.data.n++
    for (const s of this.data.seats) if (s) s.ready = false
  }
  /** Führt einen Zug aus, wenn er erlaubt und an der Reihe ist */
  play(seat: Player, n: unknown, card: unknown, take: unknown): boolean {
    const d = this.data, m = d.match
    if (!m || m.hand.over || m.hand.turn !== seat || n !== d.n + 1 || typeof card !== 'number' || !Array.isArray(take) || take.length > m.hand.table.length || !take.every((c) => typeof c === 'number')) return false
    const move = { card, take: take as CardId[] }
    if (moveError(m.hand, move)) return false
    const slot = m.hand.hands[seat].indexOf(card), { state, events } = applyMove(m.hand, move)
    d.match = { ...m, hand: state }; d.n++
    d.played.push({ by: seat, card, take: [...move.take], slot, ...(events.some((e) => e.t === 'deal') ? { dealt: [[...state.hands[0]], [...state.hands[1]]] } : {}) })
    return true
  }
  /** Wer zurückkommt, darf seinen Namen und seine Figur geändert haben */
  rename(seat: Player, p: Person): boolean {
    const own = this.data.seats[seat]; if (!own || (own.person.name === p.name && own.person.figure === p.figure)) return false
    own.person = p; return true
  }
  /** Steht auf. `true`: Den Tisch braucht niemand mehr */
  quit(seat: Player): boolean { const d = this.data; if (!d.seats[other(seat)] || d.gone === other(seat)) return true; d.gone = seat; return false }
  isReady(seat: Player) { return this.data.seats[seat]?.ready === true }
  /** Einer hat die Auszählung gesehen. Sind beide so weit, wird neu gegeben, nach dem Ende einer Partie die Revanche. */
  ready(seat: Player, n: unknown): boolean {
    const d = this.data, m = d.match, own = d.seats[seat]
    if (!m?.hand.over || !own || n !== d.n) return false
    own.ready = true
    if (!d.seats[other(seat)]?.ready) return false
    const counted = addScore(m, scoreHand(m.hand))
    this.start(counted.winner === null ? nextHand(counted, this.rnd).match : newMatch(d.rules, this.rnd).match)
    return true
  }
  /** Der ganze Stand für einen Platz */
  whole(seat: Player): Tell[] { return this.data.match ? [{ t: 'stand', n: this.data.n, view: viewFor(this.data.match, seat) }] : [] }
  /** Das letzte Geschehen für einen Platz */
  latest(seat: Player): Tell[] { return this.data.played.length ? [this.tell(this.data.played.length - 1, seat)] : this.whole(seat) }
  /** Alles nach der Nummer `have`: in derselben Handrunde die fehlenden Züge, sonst der ganze Stand */
  since(seat: Player, have: unknown): Tell[] {
    const { n, played } = this.data, first = n - played.length
    if (typeof have !== 'number' || !Number.isInteger(have) || have < first || have > n) return this.whole(seat)
    return played.slice(have - first).map((_, i) => this.tell(have - first + i, seat))
  }
  private tell(i: number, seat: Player): Tell {
    const { n, played } = this.data, p = played[i]!
    return { t: 'zug', n: n - played.length + i + 1, by: seenFrom(seat, p.by), card: p.card, take: p.take, slot: p.slot, ...(p.dealt ? { next: p.dealt[seat] } : {}) }
  }
}
