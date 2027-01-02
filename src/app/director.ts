import { inOutCubic, outBack, outCubic } from '../core/ease.ts'
import type { CardView, Pose } from '../cards/card.ts'
import { CARD_T } from '../cards/geometry.ts'
import { DECK_THICK } from '../cards/layout.ts'
import type { Fx } from '../fx/context.ts'
import { capture, sweepRest } from '../fx/capture.ts'
import { deal, shuffle, type DealStep } from '../fx/deal.ts'
import { layCard } from '../fx/lay.ts'
import { scopa } from '../fx/scopa.ts'
import { laySettebello, takeSettebello } from '../fx/settebello.ts'
import { other, SETTEBELLO, type CardId, type GameEvent, type HandState, type Player } from '../game/types.ts'

/** Übersetzt Spielereignisse in Animationen und weiß, welche Karte gerade wo liegt. */
export class Director {
  readonly fx: Fx
  table: CardId[] = []
  hands: [CardId[], CardId[]] = [[], []]
  deck: CardId[] = []
  /** Wird gerade gegeben, liegt aber vielleicht noch auf dem Reststapel */
  private leaving: CardId[] = []
  /** Stapel in Reihenfolge, `true` = Scopa-Karte (quer) */
  piles: [{ id: CardId; scopa: boolean }[], { id: CardId; scopa: boolean }[]] = [[], []]
  dealer: Player = 1
  /** Wird nach jedem Schritt gerufen, der Zahlen ändert */
  onChange: () => void = () => {}
  constructor(fx: Fx) {
    this.fx = fx
    fx.stage.onResize(() => this.arrange(0))
    fx.stage.beforeDraw = () => this.cover()
  }
  private covered = new Map<CardView, { k: 1 | 2; thick: number }>()
  /**
   * Von Karten mitten im Stapel sieht man nur die Kante und was schräg hervorschaut. Den Rest zeichnen wir nicht, das spart
   * viel Arbeit. Entschieden wird in jedem Bild nach der wirklichen Lage: Wer sich bewegt, ist sofort wieder ganz da.
   */
  private cover() {
    const now: Director['covered'] = new Map()
    const look = (n: number, at: (i: number) => CardView, thick = 1) => {
      for (let i = 0; i + 1 < n; i++) {
        const a = at(i), b = at(i + 1), p = a.root.position, q = b.root.position, s = a.root.scale.x, dy = q.y - p.y, off = Math.max(Math.abs(p.x - q.x), Math.abs(p.z - q.z)), turn = Math.abs(a.root.quaternion.dot(b.root.quaternion))
        if (dy > 0 && dy < CARD_T * 1.2 * thick * s && off < 0.05 && turn > 0.99 && Math.abs(s - b.root.scale.x) < 1e-3 && a.flat && b.flat) now.set(a, { k: off < 0.003 && turn > 0.9997 ? 2 : 1, thick })
      }
    }
    const stock = this.leaving.length ? [...this.deck, ...this.leaving] : this.deck
    look(stock.length, (i) => this.card(stock[i]!), DECK_THICK)
    for (const p of this.piles) look(p.length, (i) => this.card(p[i]!.id))
    for (const c of this.covered.keys()) if (!now.has(c)) c.hide(0)
    for (const [c, { k, thick }] of now) { const was = this.covered.get(c); if (was?.k !== k || was.thick !== thick) c.hide(k, thick) }
    this.covered = now
  }
  card(id: CardId): CardView { return this.fx.cards[id]! }
  get scope(): [number, number] { return [0, 1].map((p) => this.piles[p as Player].filter((e) => e.scopa).length) as [number, number] }

  /** Alles an seinen Platz, ohne Effekte (Größenänderung, Fortsetzen) */
  arrange(dur = 0.4) {
    const go = (id: CardId, p: Pose) => { if (dur > 0) void this.card(id).fly(p, { dur }); else { this.card(id).halt(); this.card(id).set(p) } }
    const L = this.fx.layout
    this.deck.forEach((id, i) => go(id, L.deck(i)))
    L.table(this.table).forEach((p, i) => go(this.table[i]!, p))
    for (const p of [0, 1] as const) {
      this.hands[p].forEach((id, i) => go(id, L.hand(p, this.hands[p].length, i)))
      this.piles[p].forEach((e, i) => go(e.id, L.pile(p, i, e.scopa)))
    }
  }
  /** Stand übernehmen, z. B. beim Fortsetzen */
  load(s: HandState) {
    this.table = [...s.table]; this.hands = [[...s.hands[0]], [...s.hands[1]]]; this.deck = [...s.deck]; this.leaving = []; this.dealer = s.dealer
    this.piles = [0, 1].map((p) => s.piles[p as Player].map((id) => ({ id, scopa: s.scope[p as Player].includes(id) }))) as Director['piles']
    for (const c of this.fx.cards) c.calm()
    this.arrange(0); this.onChange()
  }
  get busyTable() { return this.table.length + this.deck.length + this.hands[0].length + this.hands[1].length + this.piles[0].length + this.piles[1].length > 0 }
  /** Alles vom Tisch, die Karten liegen außer Sicht */
  clear() {
    for (const c of this.fx.cards) { c.halt(); c.calm(); c.mesh.position.set(0, 0, 0); c.mesh.rotation.set(0, 0, 0); c.root.position.set(0, -20, 0) }
    this.table = []; this.deck = []; this.leaving = []; this.hands = [[], []]; this.piles = [[], []]; this.onChange()
  }
  /** Zwei verdeckte Karten tauschen unbemerkt den Platz: Der Gegner spielt eine, von der dieses Gerät bis jetzt nichts wusste */
  swap(a: CardId, b: CardId) {
    const turn = (id: CardId) => (id === a ? b : id === b ? a : id), p = this.card(a).pose, q = this.card(b).pose
    this.hands[1] = this.hands[1].map(turn); this.deck = this.deck.map(turn)
    for (const id of [a, b]) this.card(id).halt()
    this.card(a).set(q); this.card(b).set(p)
  }
  /** Die übrigen Handkarten rücken zusammen, gemächlich angefangen: Erst muss die gespielte aus der Reihe sein, sonst schiebt sich die Nachbarin über sie */
  private closeHand(p: Player, dur = 0.35) { this.hands[p].forEach((id, i) => void this.card(id).fly(this.fx.layout.hand(p, this.hands[p].length, i), { dur, ease: inOutCubic })) }

  async perform(ev: GameEvent): Promise<void> {
    const { fx } = this, L = fx.layout, aspect = L.aspect
    // Mitten in der Bewegung gedreht: Karten unterwegs kennen nur ihren alten Platz
    const turned = () => { if (L.aspect !== aspect) this.arrange(0) }
    if (ev.t === 'deal') {
      const second = other(ev.first), out: DealStep[] = [], order: { id: CardId; target: Player | 'tisch' }[] = []
      for (let i = 0; i < 3; i++) for (const p of [ev.first, second] as const) { const id = ev.hands[p][i]; if (id !== undefined) order.push({ id, target: p }) }
      for (const id of ev.table ?? []) order.push({ id, target: 'tisch' })
      if (ev.round === 1) {
        this.dealer = second; this.table = []; this.hands = [[], []]; this.piles = [[], []]
        const dealt = new Set(order.map((o) => o.id))
        this.deck = [...fx.cards.map((c) => c.id).filter((id) => !dealt.has(id)), ...order.map((o) => o.id).reverse()]
        for (const c of fx.cards) c.calm()
        this.onChange()
        await shuffle(fx, this.deck.map((id) => this.card(id)), this.deck.map((_, i) => L.deck(i)))
        turned()
      } else {
        // Die gegebenen Karten nach oben holen, sie waren verdeckt
        const dealt = new Set(order.map((o) => o.id))
        this.deck = [...this.deck.filter((id) => !dealt.has(id)), ...order.map((o) => o.id).reverse()]
        this.deck.forEach((id, i) => this.card(id).set(L.deck(i)))
      }
      const tablePoses = L.table(ev.table ?? [])
      for (const o of order) {
        const to = o.target === 'tisch' ? tablePoses[ev.table!.indexOf(o.id)]! : L.hand(o.target, ev.hands[o.target].length, ev.hands[o.target].indexOf(o.id))
        out.push({ card: this.card(o.id), to, target: o.target })
      }
      this.leaving = this.deck.splice(this.deck.length - order.length)
      this.hands = [[...ev.hands[0]], [...ev.hands[1]]]
      if (ev.table) this.table = [...ev.table]
      this.onChange()
      await deal(fx, out)
      this.leaving = []
      turned()
      return
    }
    if (ev.t === 'play') {
      const p = ev.player, card = this.card(ev.card)
      this.hands[p] = this.hands[p].filter((id) => id !== ev.card)
      this.closeHand(p)
      if (!ev.take.length) {
        const next = [...this.table, ev.card], poses = L.table(next)
        this.table.forEach((id, i) => void this.card(id).fly(poses[i]!, { dur: 0.4, ease: outCubic }))
        this.table = next
        await (ev.card === SETTEBELLO ? laySettebello : layCard)(fx, card, poses[next.length - 1]!, p)
        turned()
        this.onChange()
        return
      }
      const taken = ev.take.map((id) => this.card(id)), pile = this.piles[p], base = pile.length
      ev.take.forEach((id) => pile.push({ id, scopa: false })); pile.push({ id: ev.card, scopa: ev.scopa })
      const toPile = pile.slice(base).map((e, i) => L.pile(p, base + i, e.scopa))
      this.table = this.table.filter((id) => !ev.take.includes(id))
      const seven = ev.card === SETTEBELLO || ev.take.includes(SETTEBELLO), take = { card, taken, player: p, toPile }
      // Diese beiden haben ihre eigene Musik, Bild und Ton gehen Schlag auf Schlag
      if (ev.scopa) await fx.clock.onTheBeat(() => scopa(fx, take, { settebello: seven, nth: this.scope[p] }))
      else if (seven) await fx.clock.onTheBeat(() => takeSettebello(fx, take))
      else await capture(fx, take)
      this.settle(p, base)
      turned()
      L.table(this.table).forEach((q, i) => void this.card(this.table[i]!).fly(q, { dur: 0.45, ease: outBack }))
      this.onChange()
      return
    }
    if (ev.t === 'sweepRest') {
      const pile = this.piles[ev.player], base = pile.length
      ev.cards.forEach((id) => pile.push({ id, scopa: false }))
      this.table = []
      await sweepRest(fx, ev.cards.map((id) => this.card(id)), ev.player, ev.cards.map((_, i) => L.pile(ev.player, base + i)))
      this.settle(ev.player, base)
      turned()
      this.onChange()
    }
  }
  /** Nach einem Effekt: Karten liegen sicher im Stapel, Aussehen ist zurückgesetzt */
  private settle(p: Player, from: number) {
    this.piles[p].slice(from).forEach((e, i) => { const c = this.card(e.id); c.halt(); c.calm(); c.set(this.fx.layout.pile(p, from + i, e.scopa)) })
  }
}
