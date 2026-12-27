// Server für Scopa zu zweit, läuft bei Cloudflare. Jeder Tisch ist ein eigenes kleines Zimmer (Durable Object) mit dem Code als Namen.
// Es schläft, solange nichts geschieht, die Verbindungen bleiben dabei stehen. Alles Wichtige liegt deshalb im Speicher des Zimmers.
import { DurableObject } from 'cloudflare:workers'
import { chance } from '../../src/game/chance.ts'
import { goodRules, type Player, other } from '../../src/game/types.ts'
import { type Ask, cleanPerson, codeFrom, DAYS, type No, type Tell, VERSION } from '../../src/net/protocol.ts'
import { Table, type TableData } from './table.ts'

interface Env {
  ROOMS: DurableObjectNamespace<Room>
  /** Von diesen Seiten darf gespielt werden, durch Leerzeichen getrennt */
  ORIGINS: string
  /** Nur beim Ausprobieren auf dem eigenen Rechner gesetzt */
  LOCAL?: string
}
/** Haftet an jeder Verbindung und übersteht den Schlaf */
interface Note { code: string; fresh: boolean; seat: Player | null }

const LIFE = DAYS * 86_400_000, KEY = 'tisch'
const plain = (text: string, status = 200) => new Response(text, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } })
/** Auch die Seite auf dem eigenen Rechner darf mitspielen, sonst ließe sich nichts ausprobieren */
const welcome = (origin: string | null, env: Env) => !!origin && (env.ORIGINS.split(/\s+/).includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return path === '/' ? plain('Hier stehen die Tische für Scopa zu zweit. Alles läuft.') : plain('Hier ist nichts.', 404)
    if (!welcome(request.headers.get('Origin'), env)) return plain('Von dieser Seite aus geht das nicht.', 403)
    // Die Zimmer bleiben in der EU. Auf dem eigenen Rechner gibt es diese Wahl nicht
    const rooms = env.LOCAL ? env.ROOMS : env.ROOMS.jurisdiction('eu')
    const enter = (code: string, fresh: boolean) => rooms.getByName(code).fetch(new Request(`https://tisch/${code}${fresh ? '?neu' : ''}`, request))
    if (path === '/neu') {
      for (let i = 0; i < 6; i++) { const res = await enter(codeFrom(chance), true); if (res.status !== 409) return res }
      return plain('Gerade ist kein Tisch frei.', 503)
    }
    return /^\/\d{6}$/.test(path) ? enter(path.slice(1), false) : plain('Hier ist nichts.', 404)
  },
} satisfies ExportedHandler<Env>

export class Room extends DurableObject<Env> {
  /** `undefined`: noch nicht nachgesehen */
  private table: Table | null | undefined
  /** Wann der Wecker zuletzt gestellt wurde. Jedes Stellen zählt als Schreiben, einmal je Stunde reicht */
  private armed = 0
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    // Anklopfen beantwortet Cloudflare selbst, das Zimmer schläft weiter
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }
  private async load() {
    if (this.table === undefined) { const d = await this.ctx.storage.get<TableData>(KEY); this.table = d ? new Table(d, chance) : null }
    return this.table
  }
  private save(t: Table) { return this.ctx.storage.put(KEY, t.data) }
  /** Der Tisch bleibt stehen, bis `DAYS` Tage lang nichts geschieht */
  private async stay() { const now = Date.now(); if (now - this.armed < 3_600_000) return; this.armed = now; await this.ctx.storage.setAlarm(now + LIFE) }

  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url), fresh = url.search === '?neu'
    if (fresh && (await this.load())) return new Response(null, { status: 409 })
    const { 0: client, 1: server } = new WebSocketPair()
    this.ctx.acceptWebSocket(server); this.mark(server, { code: url.pathname.slice(1), fresh, seat: null })
    return new Response(null, { status: 101, webSocket: client })
  }

  // ---------- Verbindungen ----------
  private mark(ws: WebSocket, n: Note) { ws.serializeAttachment(n) }
  private note(ws: WebSocket) { return ws.deserializeAttachment() as Note }
  private at(seat: Player, but?: WebSocket) { return this.ctx.getWebSockets().filter((w) => w !== but && w.readyState === WebSocket.OPEN && this.note(w).seat === seat) }
  private send(ws: WebSocket, ...list: Tell[]) { for (const m of list) try { ws.send(JSON.stringify(m)) } catch { /* schon weg */ } }
  private tell(seat: Player, ...list: Tell[]) { for (const w of this.at(seat)) this.send(w, ...list) }
  private refuse(ws: WebSocket, why: No) { this.mark(ws, { ...this.note(ws), seat: null }); this.send(ws, { t: 'nein', why }); ws.close(4000, why) }

  // ---------- Was die Geräte sagen ----------
  override async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    let m: Ask
    try { if (typeof raw !== 'string' || raw.length > 2000) throw 0; m = JSON.parse(raw) as Ask; if (!m || typeof m !== 'object') throw 0 } catch { ws.close(4001, 'unverständlich'); return }
    if (m.t === 'hallo') { await this.hello(ws, m); return }
    const t = await this.load(), { seat } = this.note(ws)
    if (!t || seat === null) { this.refuse(ws, 'unbekannt'); return }
    if (m.t === 'zug') {
      if (t.play(seat, m.n, m.card, m.take)) { await this.save(t); for (const p of [0, 1] as const) this.tell(p, ...t.latest(p)) }
      // Doppelt angekommen: überhören. Nicht erlaubt: Es gilt der Stand am Tisch
      else if (!(typeof m.n === 'number' && m.n <= t.data.n)) this.send(ws, ...t.whole(seat))
    } else if (m.t === 'bereit') {
      const was = t.isReady(seat), both = t.ready(seat, m.n); if (both || t.isReady(seat) !== was) await this.save(t)
      if (both) { await this.stay(); for (const p of [0, 1] as const) this.tell(p, ...t.latest(p)) }
    } else if (m.t === 'geht') {
      const empty = t.quit(seat); this.refuse(ws, 'unbekannt')
      if (empty) { await this.clear(); return }
      // Vielleicht ist der andere gerade nicht zu erreichen: Erst wenn er sich gemeldet hat, wird abgeräumt
      await this.save(t); this.tell(other(seat), { t: 'geht' })
    }
  }
  private async hello(ws: WebSocket, m: Extract<Ask, { t: 'hallo' }>) {
    if (m.v !== VERSION) { this.refuse(ws, 'alt'); return }
    if (typeof m.token !== 'string' || !/^[0-9a-f]{32}$/.test(m.token)) { this.refuse(ws, 'unbekannt'); return }
    const { code, fresh } = this.note(ws), me = cleanPerson(m.me), t = await this.load()
    if (!t) {
      if (!fresh || !me) { this.refuse(ws, 'unbekannt'); return }
      this.table = Table.open(code, me, m.token, goodRules(m.rules), chance); await this.save(this.table)
      await this.place(ws, this.table, 0); return
    }
    const seat = t.seatOf(m.token), { gone } = t.data
    if (gone !== undefined && seat !== other(gone)) { this.refuse(ws, 'unbekannt'); return }
    if (seat !== null) {
      // Derselbe Platz in einem anderen Fenster: Das neue gilt
      for (const old of this.at(seat, ws)) this.refuse(old, 'woanders')
      if (me && t.rename(seat, me)) await this.save(t)
      await this.place(ws, t, seat, m.have); if (gone !== undefined) this.send(ws, { t: 'geht' }); return
    }
    if (t.person(1)) { this.refuse(ws, 'voll'); return }
    if (!me) { this.send(ws, { t: 'tisch', host: t.person(0)!, rules: t.data.rules }); return }
    t.sit(me, m.token); await this.save(t)
    await this.place(ws, t, 1); this.tell(0, ...t.whole(0))
  }
  /** Jemand sitzt (wieder): alles Fehlende nachreichen, dem anderen Bescheid geben */
  private async place(ws: WebSocket, t: Table, seat: Player, have?: unknown) {
    this.mark(ws, { ...this.note(ws), seat }); await this.stay()
    const you = other(seat), them = t.person(you)
    this.send(ws, ...(them ? [{ t: 'mit', who: them, on: this.at(you).length > 0 } as const] : []), ...t.since(seat, have), { t: 'platz', code: t.data.code })
    this.tell(you, { t: 'mit', who: t.person(seat)!, on: true })
  }

  // ---------- Abschied ----------
  private async gone(ws: WebSocket) {
    const { seat } = this.note(ws), t = await this.load()
    if (t && seat !== null && !this.at(seat, ws).length) this.tell(other(seat), { t: 'mit', who: t.person(seat)!, on: false })
  }
  override async webSocketClose(ws: WebSocket, code: number) {
    try { if (code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code)) ws.close(code); else ws.close() } catch { /* schon zu */ }
    await this.gone(ws)
  }
  override async webSocketError(ws: WebSocket) { await this.gone(ws) }
  private async clear() {
    for (const w of this.ctx.getWebSockets()) { this.mark(w, { ...this.note(w), seat: null }); try { w.close(1000, 'Tisch abgeräumt') } catch { /* schon zu */ } }
    this.table = null; this.armed = 0; await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll()
  }
  override async alarm() { this.armed = 0; if (this.ctx.getWebSockets().some((w) => w.readyState === WebSocket.OPEN)) await this.stay(); else await this.clear() }
}
