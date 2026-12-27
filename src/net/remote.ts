// Ein Mensch am anderen Ende der Leitung. Das Gerät rechnet jeden Zug mit denselben Regeln wie der Server nach.
import type { Deal, Partner, Turn } from '../app/partner.ts'
import { applyMove } from '../game/rules.ts'
import type { HandState, MatchState, Move, Rules } from '../game/types.ts'
import { inviteLink, socketUrl } from './address.ts'
import { Line } from './line.ts'
import { type Ask, DAYS, type No, type Person, type Tell, VERSION } from './protocol.ts'
import { fill, reveal, stack } from './view.ts'

/** Der Tisch ist weg: `geht` heißt, der andere ist aufgestanden, `stumm`: Der Server antwortet nicht */
export class Lost extends Error {
  readonly why: No | 'geht' | 'stumm'
  constructor(why: Lost['why']) { super(`Tisch verloren: ${why}`); this.why = why }
}
/** Eigener Platz, damit man nach dem Neuladen zurückfindet. `left`: selbst ins Menü gegangen. `counted`: Nummer der letzten Handrunde in der Bilanz */
export interface SavedTable { code: string; token: string; me: Person; them: string | null; at: number; left: boolean; counted?: number }
const KEY = 'scopa-tisch', TRY = 'scopa-versuch'
export const loadTable = (): SavedTable | null => {
  try { const t = JSON.parse(localStorage.getItem(KEY) ?? 'null') as SavedTable | null; return t && /^\d{6}$/.test(t.code) && typeof t.token === 'string' && typeof t.me?.name === 'string' && Date.now() - t.at < (DAYS + 1) * 86_400_000 ? t : null } catch { return null }
}
const saveTable = (t: SavedTable | null) => { try { if (t) localStorage.setItem(KEY, JSON.stringify(t)); else localStorage.removeItem(KEY) } catch { /* privater Modus: Der Platz gilt, solange die Seite offen ist */ } }

/** Schlüssel, mit dem man an diesem Tisch schon einmal war: Kam die Antwort aufs Hinsetzen oder der Abschied nie an, gehört ihm der Platz noch */
interface Tried { code: string | null; token: string; counted: number }
const tried = (code: string): Tried | null => { try { const t = JSON.parse(localStorage.getItem(TRY) ?? 'null') as Tried | null; return t?.code === code && typeof t.token === 'string' ? t : null } catch { return null } }
/** Wer gerade aufsteht und noch auf die Bestätigung wartet */
let going: Remote | null = null

type News = Extract<Tell, { t: 'stand' | 'zug' }>
const newToken = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')
/** Frisch gegeben und noch nichts gespielt: Dann wird das Geben gezeigt */
const dealt = (m: MatchState): Deal => {
  const s = m.hand, fresh = s.round === 1 && s.hands[0].length === 3 && s.hands[1].length === 3
  return { match: m, events: fresh ? [{ t: 'deal', round: 1, first: s.turn, hands: [[...s.hands[0]], [...s.hands[1]]], table: [...s.table] }] : [] }
}

export class Remote implements Partner {
  readonly human = true
  code: string | null
  me: Person | null
  them: Person | null = null
  /** Verbindung steht, der andere ist da */
  up = false
  there = true
  /** Wird bei jeder Änderung der beiden gerufen */
  onState: () => void = () => {}
  private token: string
  private rules: Rules | undefined
  private line: Line
  /** Nummer des letzten empfangenen Geschehens, und die des letzten, das schon auf dem Tisch zu sehen ist */
  private got = 0
  private shown = 0
  private news: News[] = []
  /** Gesendet, aber noch nicht bestätigt. Nach einer Unterbrechung geht es noch einmal hinaus */
  private open: Extract<Ask, { t: 'zug' | 'bereit' | 'geht' }> | null = null
  private lost: Lost | null = null
  private waiting = new Set<() => void>()
  /** Erfüllt sich nie, sondern schlägt fehl, sobald der Tisch weg ist */
  readonly gone: Promise<never>
  private host: { host: Person; rules: Rules } | null = null
  private placed = false
  private tallied = 0
  private played = false
  /** Diesen Platz nicht merken, er wird nur noch aufgegeben */
  private passing: boolean

  private constructor(o: { code: string | null; token?: string; me: Person | null; rules?: Rules; passing?: boolean; counted?: number }) {
    this.tallied = o.counted ?? 0
    this.code = o.code; this.me = o.me; this.rules = o.rules; this.token = o.token ?? newToken(); this.passing = o.passing ?? false
    this.line = new Line({
      url: () => socketUrl(this.code ? `/${this.code}` : '/neu'),
      hello: () => ({ t: 'hallo', v: VERSION, token: this.token, ...(this.me ? { me: this.me } : {}), ...(this.rules ? { rules: this.rules } : {}), ...(this.got ? { have: this.got } : {}) }),
      hear: (m) => this.hear(m), state: (up) => { this.up = up; this.onState() },
    })
    this.gone = this.until<never>(() => null); this.gone.catch(() => { /* wer wartet, erfährt es selbst */ })
  }
  /** Macht einen neuen Tisch auf */
  static invite(me: Person, rules: Rules) { return new Remote({ code: null, me, rules }) }
  /** Geht zu einem fremden Tisch. Erst `sit` setzt sich hin */
  static visit(code: string) {
    const t = tried(code); if (t && going?.token === t.token) going.line.close()
    return new Remote({ code, me: null, token: t?.token, counted: t?.counted })
  }
  /** Zurück an den eigenen Platz */
  static back(t: SavedTable, passing = false) { return new Remote({ code: t.code, token: t.token, me: t.me, passing, counted: t.counted }) }

  get name() { return (this.them?.name ?? 'Gast').replace(/ /g, '\u00a0') }
  get figure() { return this.them?.figure ?? 'nino' }
  get link() { return inviteLink(this.code!) }

  // ---------- Hören ----------
  private hear(m: Tell) {
    if (m.t === 'platz') { this.code = m.code; this.placed = true; this.rules = undefined; this.remember(); if (this.open) this.line.send(this.open) }
    else if (m.t === 'tisch') this.host = m
    else if (m.t === 'mit') { this.them = m.who; this.there = m.on; this.remember(); this.onState() }
    else if (m.t === 'stand') { this.got = m.n; this.news = [m]; this.settle(m.n, true) }
    else if (m.t === 'zug') {
      if (m.n <= this.got) return
      // Da fehlt etwas: neu verbinden, dann reicht der Server es nach
      if (m.n !== this.got + 1) { this.line.drop(); return }
      this.got = m.n; this.news.push(m); this.settle(m.n)
    } else if (m.t === 'geht') this.fail('geht')
    else if (m.t === 'nein') this.fail(m.why)
    this.stir()
  }
  /** Ein ganzer Stand nach dem eigenen Zug heißt: Er wurde abgelehnt, es gilt der Stand */
  private settle(n: number, whole = false) { if (this.open && this.open.t !== 'geht' && (this.open.t === 'zug' ? whole || n >= this.open.n : n > this.open.n)) this.open = null }
  private stir() { for (const f of [...this.waiting]) f() }
  private fail(why: Lost['why']) {
    if (this.lost) return
    // Gehört: Jetzt darf der Server den Tisch abräumen
    if (why === 'geht') this.line.send({ t: 'geht' })
    this.lost = new Lost(why); this.line.close()
    // Woanders geöffnet: Der Platz gilt dort weiter
    if (why === 'geht' || why === 'unbekannt' || why === 'voll') this.forget()
    this.stir()
  }
  /** In einem zweiten Fenster kann dieselbe Handrunde schon gezählt sein */
  private recount() { const t = loadTable(); if (t?.token === this.token) this.tallied = Math.max(this.tallied, t.counted ?? 0) }
  private remember(left = false) { this.recount(); if (this.placed && !this.passing && !this.lost && this.code && this.me) saveTable({ code: this.code, token: this.token, me: this.me, them: this.them?.name ?? null, at: Date.now(), left, counted: this.tallied }) }
  private forget() { if (loadTable()?.token === this.token) saveTable(null) }
  /** Wartet, bis `look` etwas liefert. Vorher Angekommenes geht vor: Wer nach dem letzten Zug aufsteht, nimmt ihn nicht mit */
  private until<T>(look: () => T | null | undefined, ms = 0): Promise<T> {
    return new Promise((ok, no) => {
      let timer = 0
      const done = () => { this.waiting.delete(check); clearTimeout(timer) }
      const check = () => { const v = look(); if (v !== null && v !== undefined) { done(); ok(v) } else if (this.lost) { done(); no(this.lost) } }
      this.waiting.add(check)
      // Stand die Seite gerade still, liegt die Antwort vielleicht schon bereit: Sie bekommt noch einen Augenblick
      if (ms) timer = window.setTimeout(() => { timer = window.setTimeout(() => { this.fail('stumm') }, 500) }, ms)
      check()
    })
  }

  // ---------- Vor der Partie ----------
  /** Wer lädt ein und was gilt. `placed`: Der Platz gehört einem schon, beim letzten Versuch kam nur die Antwort nicht an */
  look(ms: number) { return this.until(() => this.host ?? (this.placed ? 'placed' : null), ms) }
  sit(me: Person) {
    this.me = me
    this.attempt(); this.line.send({ t: 'hallo', v: VERSION, token: this.token, me }); return this.seated(12_000)
  }
  private attempt() { try { localStorage.setItem(TRY, JSON.stringify({ code: this.code, token: this.token, counted: this.tallied } satisfies Tried)) } catch { /* privater Modus */ } }
  /** Sitzt schon: nur noch merken, als wer */
  resume(me: Person) { this.me = me; this.remember() }
  seated(ms: number) { return this.until(() => (this.placed ? this.code : null), ms) }
  /** Beide sitzen, es ist gegeben */
  begun() { return this.until(() => (this.them && this.news.length ? true : null)) }

  // ---------- Partie ----------
  private async take() { const m = await this.until(() => this.news.shift()); this.shown = m.n; return m }
  private say(m: Extract<Ask, { t: 'zug' | 'bereit' }>) { this.open = m; this.line.send(m) }
  async start(): Promise<Deal> {
    if (this.played) return this.next()
    this.played = true; return this.deal(await this.take())
  }
  async next(): Promise<Deal> { this.say({ t: 'bereit', n: this.got }); return this.deal(await this.take()) }
  async move(s: HandState, mine: Move | null): Promise<Turn | Deal> {
    if (mine) this.say({ t: 'zug', n: this.got + 1, card: mine.card, take: mine.take })
    const m = await this.take(); if (m.t === 'stand') return this.deal(m)
    const seen = m.by === 1 ? reveal(s, m.slot, m.card) : { state: s, swap: null }, { state, events } = applyMove(m.next ? stack(seen.state, m.next) : seen.state, { card: m.card, take: m.take })
    return { hand: state, events, swap: seen.swap }
  }
  private deal(m: News): Deal { if (m.t !== 'stand') throw new Error('Hier fehlt der ganze Stand'); return dealt(fill(m.view)) }
  keep() { /* Den Stand kennt der Server */ }
  get counted() { this.recount(); return this.tallied === this.shown }
  count() { this.tallied = this.shown; this.remember() }

  /** Ins Menü, der Platz bleibt frei */
  pause() { this.remember(true); this.line.close() }
  /** Für immer aufstehen, der andere erfährt es. Ist die Leitung gerade tot, geht der Abschied hinaus, sobald sie wieder steht: Der Server
   *  antwortet darauf, dass es den Platz nicht mehr gibt, und damit ist Schluss */
  leave() {
    // Schon verdrängt oder abgeräumt: Der gemerkte Platz gehört dann einem anderen Fenster
    if (this.lost) return
    this.recount(); this.attempt(); this.forget(); going = this
    this.passing = true; this.open = { t: 'geht' }; this.line.send(this.open); this.line.knock(2500)
    setTimeout(() => this.line.close(), 120_000)
  }
}
/** Einen alten Tisch aufgeben, ohne darauf zu warten */
export function abandon(t: SavedTable) { Remote.back(t, true).leave() }
