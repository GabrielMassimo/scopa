import { countShow } from '../count/show.ts'
import type { Fx } from '../fx/context.ts'
import { finale } from '../fx/finale.ts'
import { addScore } from '../game/match.ts'
import { scoreHand } from '../game/score.ts'
import { SETTEBELLO, type GameEvent, type HandState, type MatchState } from '../game/types.ts'
import { Lost, type Remote } from '../net/remote.ts'
import type { PlaceId } from '../stage/places.ts'
import type { GuestId } from '../stage/salon/pictures.ts'
import type { Ui } from '../ui/ui.ts'
import { Director } from './director.ts'
import { cardName, Input } from './input.ts'
import { lobby, lostText } from './lobby.ts'
import { Computer, type Partner } from './partner.ts'
import { loadGame, loadStats, saveStats, type Settings } from './settings.ts'
import { GUEST, LEVEL, line, type Occasion } from './talk.ts'
import { stayAwake } from './awake.ts'
import { travel } from './setup.ts'

/** Ein Zug als Satz, für alle, die sich das Spiel vorlesen lassen */
function tell(e: GameEvent, opponent: string): string | null {
  if (e.t === 'play') {
    const who = e.player === 0 ? 'Du' : opponent, card = cardName(e.card)
    if (!e.take.length) return `${who} ${e.player === 0 ? 'legst' : 'legt'} ${card}.`
    return `${who} ${e.player === 0 ? 'nimmst' : 'nimmt'} mit ${card}: ${e.take.map(cardName).join(', ')}.${e.scopa ? ' Scopa!' : ''}`
  }
  if (e.t === 'sweepRest') return `Die letzten Karten gehen an ${e.player === 0 ? 'dich' : opponent}.`
  return null
}

const LOADING = 'Einen Moment …', FAILED = 'Dieser Ort lädt gerade nicht.'
/** Wird geworfen, wenn der Spieler die laufende Partie verlässt */
class Quit extends Error {}

/** Ablauf: Menü, Partie, Handrunden, Auszählung. */
export class Game {
  readonly dir: Director
  private fx: Fx
  private ui: Ui
  private settings: Settings
  private input: Input
  private quit: (() => void) | null = null
  private left = false
  /** Gerade läuft die Animation eines Zuges */
  private busy = false
  /** Im Menü sitzt da, wer gerade gewählt ist */
  private browsing = false
  private swapping = 0
  /** Ein neuer Ort wartet, bis der laufende Auftritt vorbei ist */
  private moving = 0
  private acting = 0
  private curtain: (() => void)[] = []
  /** Es wird gerade abgedunkelt und umgebaut: Der nächste Auftritt wartet so lange */
  private gate: Promise<void> | null = null
  private late = 0
  /** Was oben auf dem Streifen steht: Ärger mit der Leitung geht vor */
  private trouble: string | null = null
  private pending: string | null = null
  constructor(fx: Fx, ui: Ui, settings: Settings) {
    this.fx = fx; this.ui = ui; this.settings = settings
    this.dir = new Director(fx)
    this.input = new Input(this.dir, ui)
    this.apply(settings)
    // Der gespeicherte Ort ließ sich beim Start nicht laden, solange steht das Café da: noch einmal versuchen
    if (settings.place !== fx.world.place) void this.move(settings.place)
    ui.onSettings((s) => this.apply(s))
    ui.onPause((on) => { fx.clock.paused = on })
    ui.onQuit(() => {
      this.left = true
      // Den laufenden Zug stumm vorspulen, damit das Menü sofort kommt, und gleich seine Musik spielen. Auszählung und Finale spulen selbst vor
      if (this.busy) { fx.clock.speed = 8; fx.audio.setVolume({ fx: 0, music: this.settings.music }); fx.audio.stop(); fx.audio.music('menue') }
      this.quit?.()
    })
    this.dir.onChange = () => ui.piles([this.dir.piles[0].length, this.dir.piles[1].length], this.dir.scope, this.dir.deck.length)
  }
  /** Das Licht geht kurz aus, und schon sitzt jemand anderes da */
  private async seat(id: GuestId) {
    const { guest, mood } = this.fx.world, n = ++this.swapping
    if (guest.id === id) { mood(1, 0.42); return }
    if (!guest.id) { await guest.load(id); if (n === this.swapping) guest.seat(id); return }
    // Erst laden, dann dimmen: Bei langsamem Netz säße man sonst im Dunkeln
    await guest.load(id); if (n !== this.swapping) return
    mood(0.03, 0.14); await this.fx.clock.wait(0.2); if (n !== this.swapping) return
    guest.seat(id); mood(1, 0.42)
  }
  /** Anderer Ort: Das Licht geht kurz aus, und man sitzt woanders. Mitten in einem Auftritt wartet der Umbau, in der Pause geschieht er sofort */
  private async move(place: PlaceId) {
    const n = ++this.moving, { clock, world } = this.fx
    this.hush(); if (place !== world.place) this.late = window.setTimeout(() => this.strip({ pending: LOADING }), 600)
    await travel(this.fx, place, async (swap) => {
      if (n === this.moving) this.hush()
      while (this.acting) await new Promise<void>((ok) => this.curtain.push(ok))
      if (n !== this.moving) return
      let open = () => {}
      const gate = this.gate = new Promise<void>((ok) => { open = ok })
      try {
        if (!clock.paused && world.place !== place) { world.mood(0.03, 0.14); await clock.wait(0.2) }
        if (n !== this.moving) return
        swap(); this.fx.stage.redraw(); if (!clock.paused) world.mood(1, 0.42)
      } finally { if (this.gate === gate) this.gate = null; open() }
    }).catch(() => {
      // Netz weg: Es bleibt beim alten Ort, auch in den Einstellungen. Der nächste Versuch lädt neu
      if (n !== this.moving) return
      this.settings = { ...this.settings, place: world.place }; this.ui.place(world.place)
      this.hush(); this.strip({ pending: FAILED }); this.late = window.setTimeout(() => this.hush(), 3500)
    })
  }
  /** Nimmt den Hinweis zum Ort wieder weg. Keine Spieluhr: Gewählt wird meist in der Pause */
  private hush() { clearTimeout(this.late); if (this.pending === LOADING || this.pending === FAILED) this.strip({ pending: null }) }
  /** Solange `f` läuft, wird nicht umgebaut */
  private async act<T>(f: () => Promise<T>): Promise<T> {
    while (this.gate) await this.gate
    this.acting++
    try { return await f() } finally { if (!--this.acting) for (const go of this.curtain.splice(0)) go() }
  }
  /** Der Gegner sagt etwas. Die Sprechblase zeigt auf seinen Mund */
  private say(when: Occasion, dur = 1.9) {
    const { world, stage } = this.fx, g = world.guest, i = g.info; if (!g.id || !i || this.left) return
    const at = () => { const p = stage.post.toScreen(world.spot(i.kinn[0], i.kinn[1] - (i.kinn[1] - i.scheitel[1]) * 0.22)); return { x: p.x * stage.width, y: (1 - p.y) * stage.height } }
    this.ui.speak(line(g.id, when), at, dur)
  }
  /** Was der Gegner von einem Zug hält. Bei Scopa und Settebello spielt sein Gesicht schon in der Animation mit */
  private comment(e: GameEvent) {
    if (e.t !== 'play' || !e.take.length) return
    const mine = e.player === 1, seven = e.card === SETTEBELLO || e.take.includes(SETTEBELLO), g = this.fx.world.guest
    if (e.scopa) this.say(mine ? 'meineScopa' : 'deineScopa')
    else if (seven) this.say(mine ? 'meinSettebello' : 'deinSettebello')
    else if (e.take.length >= 3) { g.react(mine ? 'freut' : 'aerger', 1.5); if (Math.random() < 0.5) this.say(mine ? 'meinFang' : 'deinFang', 1.4) }
  }
  private apply(s: Settings) { if (this.browsing && s.level !== this.settings.level) void this.seat(GUEST[s.level]); if (s.place !== this.settings.place) void this.move(s.place); this.settings = s; this.fx.audio.setVolume({ fx: s.fx, music: s.music }); this.fx.clock.speed = s.speed }

  /** `way`: Einladung aus einem Link (Code), oder gleich zurück an den Tisch nach dem Neuladen */
  async run(way: string | 'zurueck' | null = null): Promise<never> {
    const { fx, ui } = this
    void fx.stage.rig.home(0, 'menue')
    for (;;) {
      this.browsing = true; void this.seat(GUEST[this.settings.level])
      fx.audio.music('menue')
      const saved = loadGame(), pick = way !== null ? 'zuzweit' : await ui.menu({ resume: !!saved, stats: loadStats() })
      if (way === null) await fx.audio.unlock()
      if (pick === 'zuzweit') {
        const friend = await lobby(ui, () => this.settings.rules, (f) => void this.seat(f), way); way = null
        this.browsing = false
        if (!friend) continue
        await this.duel(friend)
      } else {
        this.browsing = false
        // Die Revanche geht gegen denselben Gegner, auch wenn im Menü inzwischen ein anderer gewählt ist
        const from = pick === 'weiter' ? saved : null
        await this.matches(new Computer(fx.clock, from?.level ?? this.settings.level, () => this.settings.rules, from?.match ?? null))
      }
      this.apply(this.settings)
      // Mitten in der Runde gegangen: Das Licht geht kurz aus, und der Tisch ist leer
      if (this.dir.busyTable) { fx.world.mood(0.03, 0); this.dir.clear() }
      ui.game(false)
      void fx.stage.rig.home(1.4, 'menue')
    }
  }
  /** Partien gegen denselben, bis einer genug hat. `true`: ordentlich beendet, `false`: mittendrin gegangen */
  private async matches(p: Partner) {
    for (;;) { const end = await this.match(p); if (end !== 'neu') return end === 'menue' }
  }
  /** Gegen einen Menschen: Der Bildschirm bleibt an, und wenn etwas mit der Leitung ist, steht es oben auf einem Streifen */
  private async duel(p: Remote) {
    const { ui } = this, off = stayAwake()
    let since = 0
    const look = () => {
      clearTimeout(since)
      // Kurze Aussetzer sind auf dem Handy normal und keine Meldung wert
      if (p.up && p.there) this.strip({ trouble: null }); else since = window.setTimeout(() => this.strip({ trouble: p.up ? `${p.name} ist gerade nicht da.` : 'Keine Verbindung. Ich versuche es weiter.' }), p.up ? 4000 : 1500)
    }
    p.onState = look; look()
    try { if (await this.matches(p)) p.leave(); else p.pause() }
    catch (e) {
      if (!(e instanceof Lost)) { p.pause(); throw e }
      this.input.abort(); ui.skippable(false); ui.turn(null); this.strip({ trouble: null, pending: null })
      await ui.trouble(...lostText(e.why, p.name))
    } finally { p.onState = () => {}; clearTimeout(since); this.strip({ trouble: null, pending: null }); off() }
  }
  private strip(s: { trouble?: string | null; pending?: string | null }) {
    if (s.trouble !== undefined) this.trouble = s.trouble
    if (s.pending !== undefined) this.pending = s.pending
    this.ui.notice(this.trouble ?? this.pending)
  }
  /** Wartet auf etwas, lässt sich aber durch „Zurück ins Menü" abbrechen */
  private async leave<T>(p: Promise<T>): Promise<T> {
    if (this.left) throw new Quit()
    return Promise.race([p, new Promise<never>((_, no) => { this.quit = () => no(new Quit()) })])
  }
  /** Du bist dran. Wer lange überlegt, hört einmal je Zug etwas dazu */
  private async wait(p: Partner, s: HandState) {
    let open = true
    void this.fx.clock.wait(24).then(() => { if (open && !this.left) this.say('warten', 2.2) })
    const mine = this.input.choose(s)
    try { return await this.leave(p.gone ? Promise.race([mine, p.gone]) : mine) } finally { open = false }
  }
  /** Der Gegner ist dran und schaut in seine Karten */
  private async think(p: Partner, s: HandState) {
    const { guest } = this.fx.world; guest.think(true)
    try { return await this.leave(p.move(s, null)) } finally { guest.think(false) }
  }
  /** Der andere Mensch zählt noch oder überlegt, ob er weiterspielt */
  private async patient<T>(p: Partner, wait: Promise<T>): Promise<T> {
    if (!p.human) return this.leave(wait)
    const { guest } = this.fx.world, late = window.setTimeout(() => { this.strip({ pending: `${p.name} braucht noch einen Moment.` }); guest.think(true) }, 700)
    try { return await this.leave(wait) } finally { clearTimeout(late); this.strip({ pending: null }); guest.think(false) }
  }
  private async show(events: GameEvent[], opponent: string) {
    for (const e of events) {
      if (this.left) throw new Quit()
      // Zu zweit kommt der Zug des anderen auch, während dein Menü offen ist. Sein Auftritt wartet dann, sonst liefe die Musik ohne Bild los
      if (this.fx.clock.paused) await this.leave(this.fx.clock.wait(0.01))
      const t = tell(e, opponent); if (t) this.ui.tell(t)
      // Bei den großen Auftritten macht die Anzeige die Bühne frei
      const big = e.t === 'play' && (e.scopa || e.card === SETTEBELLO || e.take.includes(SETTEBELLO))
      this.busy = true; if (big) this.ui.spot(true)
      if (e.t === 'play' && e.player === 1) this.fx.world.guest.reach()
      try { await this.act(() => this.dir.perform(e)) } finally { this.busy = false; if (big) this.ui.spot(false) }
      this.comment(e)
    }
  }

  /** Eine Partie bis zum Ziel. `weg`: Du bist mittendrin gegangen */
  private async match(p: Partner): Promise<'neu' | 'menue' | 'weg'> {
    const { fx, ui } = this, names: [string, string] = ['Du', p.name]
    // Wer zwischendurch weg war, kann mit anderem Namen oder als andere Figur zurückkommen
    const who = () => { if (names[1] !== p.name) { names[1] = p.name; ui.names(...names) } if (this.fx.world.guest.id !== p.figure) void this.seat(p.figure) }
    this.left = false
    try {
      const start = await this.patient(p, p.start())
      let m: MatchState = start.match
      ui.names(...names); ui.score(m.score, m.rules.target); ui.game(true, m.rules, p.human)
      fx.audio.music('tisch')
      void this.seat(p.figure)
      if (!start.events.length) this.dir.load(m.hand)
      await fx.stage.rig.home(1.3)
      p.keep(m)
      this.say('gruss', 2)
      await this.show(start.events, names[1])
      for (;;) {
        while (!m.hand.over) {
          const s = m.hand
          who()
          ui.turn(s.turn, s.table.length ? `Auf dem Tisch: ${s.table.map(cardName).join(', ')}.` : 'Der Tisch ist leer.', s.table.length)
          const r = s.turn === 0 ? await this.leave(p.move(s, await this.wait(p, s))) : await this.think(p, s)
          // Nach einer langen Unterbrechung gilt der Stand vom Tisch
          if ('match' in r) { m = r.match; this.dir.load(m.hand); ui.score(m.score, m.rules.target); continue }
          m = { ...m, hand: r.hand }
          p.keep(m)
          if (r.swap) this.dir.swap(...r.swap)
          await this.show(r.events, names[1])
        }
        ui.turn(null)
        const score = scoreHand(m.hand), before = m.score
        m = addScore(m, score)
        const stats = loadStats(p.human)
        const tally = !p.counted
        if (tally) { stats.scope += m.hand.scope[0].length; stats.settebelli += score.lines.find((l) => l.key === 'settebello')?.points[0] ?? 0; stats.bestHand = Math.max(stats.bestHand, score.total[0]) }
        const skip: { level: 0 | 1 | 2 } = { level: 0 }
        ui.skippable(true, (all) => { skip.level = all || skip.level === 2 ? 2 : 1 })
        await this.act(() => countShow(fx, { score, before, after: m.score, target: m.rules.target, names, skip }))
        ui.skippable(false)
        this.dir.clear()
        ui.score(m.score, m.rules.target)
        if (m.winner === null) this.say(score.total[1] >= score.total[0] ? 'rundeGut' : 'rundeSchlecht', 2.2)
        if (m.winner !== null) {
          if (tally) { if (m.winner === 0) stats.won++; else stats.lost++; saveStats(stats, p.human); p.count() }
          p.keep(null)
          // Wer verlassen hat, will kein Finale mehr sehen. Sonst lässt es sich mit einem Tipp vorspulen
          if (this.left) throw new Quit()
          ui.skippable(true, () => { fx.clock.speed = 6 }, 'Tippen zum Überspringen')
          // Auch hier tritt die Anzeige ab. Pause oder Verlassen rissen Bild und Musik auseinander, vorspulen geht
          ui.spot(true)
          this.say(m.winner === 1 ? 'sieg' : 'niederlage', 3)
          try { await this.act(() => finale(fx, m.winner!)) } finally { fx.clock.speed = this.settings.speed; ui.skippable(false); ui.spot(false) }
          if (this.left) throw new Quit()
          // Nach einem Sieg wird gefeiert (Tarantella im Café, Festa am Hafen), bis es weitergeht. Die Musik dazu hat das Finale schon bestellt
          fx.audio.music(m.winner === 0 ? 'finale' : 'menue')
          return await ui.matchResult({ winner: m.winner, score, target: m.rules.target, total: m.score, names, stats, level: LEVEL[p.figure] })
        }
        if (tally) { saveStats(stats, p.human); p.count() }
        // Der Computer gibt schon, während du noch liest. Ein Mensch wartet, bis du so weit bist
        const early = p.human ? null : p.next(m)
        await this.leave(ui.handResult({ score, total: m.score, target: m.rules.target, names }))
        who()
        const n = await this.patient(p, early ?? p.next(m))
        m = n.match
        // Kurz weg gewesen, und drüben ist schon gespielt: Dann gibt es nichts zu geben, die Karten liegen da
        if (!n.events.length) this.dir.load(m.hand)
        void fx.stage.rig.home(0.8)
        fx.audio.music('tisch')
        await this.show(n.events, names[1])
      }
    } catch (e) {
      if (!(e instanceof Quit)) throw e
      this.input.abort(); ui.skippable(false); ui.turn(null)
      return 'weg'
    } finally { this.quit = null }
  }
}
