// Leitung zum Tisch. Handys kappen sie im Hintergrund, oft ohne es zu sagen: Deshalb klopft sie regelmäßig an, und wenn
// nichts zurückkommt oder die Seite wieder zu sehen ist, verbindet sie neu. Was gespielt wird, weiß sie nicht.
import type { Ask, Tell } from './protocol.ts'

interface Ends {
  url(): string
  /** Erster Satz jeder Verbindung */
  hello(): Ask
  hear(m: Tell): void
  state(up: boolean): void
}
/** Anklopfen alle `BEAT` ms. Ohne Antwort nach `PATIENCE` gilt die Leitung als tot */
const BEAT = 20_000, PATIENCE = 7_000, WAITS = [300, 1000, 2000, 4000, 8000]

export class Line {
  private ends: Ends
  private ws: WebSocket | null = null
  private tries = 0
  private over = false
  /** Bis wann eine Antwort da sein muss, wann wieder angeklopft und wann neu verbunden wird */
  private due = 0
  private beat = 0
  private retry = 0
  constructor(ends: Ends) {
    this.ends = ends
    document.addEventListener('visibilitychange', this.wake); addEventListener('online', this.wake); addEventListener('pageshow', this.wake)
    this.open()
  }
  private open() {
    if (this.over || this.ws) return
    clearTimeout(this.retry); this.retry = 0
    let ws: WebSocket
    try { ws = new WebSocket(this.ends.url()) } catch { this.later(); return }
    this.ws = ws; this.expect()
    ws.onopen = () => { ws.send(JSON.stringify(this.ends.hello())); this.expect(); this.knockLater() }
    ws.onmessage = (e) => {
      clearTimeout(this.due); this.due = 0
      if (typeof e.data !== 'string' || e.data === 'pong') return
      let m: Tell; try { m = JSON.parse(e.data) as Tell } catch { return }
      if (this.tries !== -1) { this.tries = -1; this.ends.state(true) }
      this.ends.hear(m)
    }
    ws.onclose = ws.onerror = () => this.drop()
  }
  private expect(ms = PATIENCE) { clearTimeout(this.due); this.due = window.setTimeout(() => this.drop(), ms) }
  private knockLater() { clearTimeout(this.beat); this.beat = window.setTimeout(() => { if (!document.hidden && !this.due) this.knock(); this.knockLater() }, BEAT) }
  /** Fragt nach, ob am anderen Ende noch jemand ist */
  knock(patience = PATIENCE) { if (this.ws?.readyState !== WebSocket.OPEN) return; this.ws.send('ping'); this.expect(patience) }
  /** Leitung aufgeben und neu verbinden. Auch wenn das alte Ende nie antwortet. */
  drop() {
    const ws = this.ws; if (!ws) return
    this.ws = null; ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null
    try { ws.close() } catch { /* schon zu */ }
    clearTimeout(this.due); clearTimeout(this.beat)
    if (this.over) return
    if (this.tries === -1) { this.tries = 0; this.ends.state(false) }
    this.later()
  }
  private later() {
    if (this.over || document.hidden) return
    clearTimeout(this.retry); this.retry = window.setTimeout(() => { this.retry = 0; this.open() }, WAITS[Math.min(this.tries, WAITS.length - 1)]!); this.tries++
  }
  /** Seite wieder da oder Netz zurück: gleich nachsehen statt warten */
  private wake = () => {
    if (this.over || document.hidden) return
    if (this.ws && this.ws.readyState > WebSocket.OPEN) this.drop()
    if (this.ws) this.knock(2500); else { this.tries = 0; this.open() }
  }
  send(m: Ask) { if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m)) }
  close() {
    this.over = true
    document.removeEventListener('visibilitychange', this.wake); removeEventListener('online', this.wake); removeEventListener('pageshow', this.wake)
    clearTimeout(this.retry); this.drop()
  }
}
