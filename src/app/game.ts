import { countShow } from '../count/show.ts'
import type { Fx } from '../fx/context.ts'
import { finale } from '../fx/finale.ts'
import { chooseMoveSoon } from '../game/ai.ts'
import { addScore, newMatch, nextHand } from '../game/match.ts'
import { applyMove } from '../game/rules.ts'
import { scoreHand } from '../game/score.ts'
import { SETTEBELLO, type GameEvent, type HandState, type Level, type MatchState } from '../game/types.ts'
import type { Ui } from '../ui/ui.ts'
import { Director } from './director.ts'
import { cardName, Input } from './input.ts'
import { GUEST, line, type Occasion } from './talk.ts'
import { loadGame, loadStats, OPPONENTS, saveGame, saveStats, type Settings } from './settings.ts'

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
  constructor(fx: Fx, ui: Ui, settings: Settings) {
    this.fx = fx; this.ui = ui; this.settings = settings
    this.dir = new Director(fx)
    this.input = new Input(this.dir, ui)
    this.apply(settings)
    ui.onSettings((s) => this.apply(s))
    ui.onPause((on) => { fx.clock.paused = on })
    ui.onQuit(() => {
      this.left = true
      // Den laufenden Zug stumm vorspulen, damit das Menü sofort kommt. Auszählung und Finale spulen selbst vor
      if (this.busy) { fx.clock.speed = 8; fx.audio.setVolume({ fx: 0, music: this.settings.music }) }
      this.quit?.()
    })
    this.dir.onChange = () => ui.piles([this.dir.piles[0].length, this.dir.piles[1].length], this.dir.scope, this.dir.deck.length)
  }
  /** Das Licht geht kurz aus, und schon sitzt jemand anderes da */
  private async seat(level: Level) {
    const { guest, mood } = this.fx.world, id = GUEST[level], n = ++this.swapping
    if (guest.id === id) { mood(1, 0.42); return }
    const ready = guest.load(id, true)
    if (!guest.id) { await guest.load(id); if (n === this.swapping) guest.seat(id); return }
    mood(0.03, 0.14); await Promise.all([this.fx.clock.wait(0.2), ready])
    if (n !== this.swapping) return
    guest.seat(id); mood(1, 0.42)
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
  private apply(s: Settings) { if (this.browsing && s.level !== this.settings.level) void this.seat(s.level); this.settings = s; this.fx.audio.setVolume({ fx: s.fx, music: s.music }); this.fx.clock.speed = s.speed }

  async run(): Promise<never> {
    const { fx, ui } = this
    void fx.stage.rig.home(0, 'menue')
    for (;;) {
      this.browsing = true; void this.seat(this.settings.level)
      fx.audio.music('menue')
      const saved = loadGame(), pick = await ui.menu({ resume: !!saved, stats: loadStats() })
      this.browsing = false
      await fx.audio.unlock()
      let again: 'neu' | 'menue' = 'neu', from = pick === 'weiter' ? saved : null
      // Die Revanche geht gegen denselben Gegner, auch wenn im Menü inzwischen ein anderer gewählt ist
      const level = from?.level ?? this.settings.level
      while (again === 'neu') { again = await this.match(from?.match ?? null, level); from = null }
      this.apply(this.settings)
      // Mitten in der Runde gegangen: Das Licht geht kurz aus, und der Tisch ist leer
      if (this.dir.busyTable) { fx.world.mood(0.03, 0); this.dir.clear() }
      ui.game(false)
      void fx.stage.rig.home(1.4, 'menue')
    }
  }
  /** Wartet auf etwas, lässt sich aber durch „Zurück ins Menü" abbrechen */
  private async leave<T>(p: Promise<T>): Promise<T> {
    if (this.left) throw new Quit()
    return Promise.race([p, new Promise<never>((_, no) => { this.quit = () => no(new Quit()) })])
  }
  /** Du bist dran. Wer lange überlegt, hört einmal je Zug etwas dazu */
  private async wait(s: HandState) {
    let open = true
    void this.fx.clock.wait(24).then(() => { if (open && !this.left) this.say('warten', 2.2) })
    try { return await this.leave(this.input.choose(s)) } finally { open = false }
  }
  /** Gegner rechnet während der Denkpause, je Bild nur ein Häppchen, damit nichts stehen bleibt */
  private async think(s: HandState, level: Level) {
    const { clock } = this.fx, frame = () => new Promise<void>((ok) => { const off = clock.onTick(() => { off(); ok() }) })
    const guest = this.fx.world.guest
    guest.think(true)
    try { const [m] = await this.leave(Promise.all([chooseMoveSoon(s, level, Math.random, frame), clock.wait(s.hands[1].length === 1 ? 0.45 : 0.8)])); return m } finally { guest.think(false) }
  }
  private async show(events: GameEvent[], opponent: string) {
    for (const e of events) {
      if (this.left) throw new Quit()
      const t = tell(e, opponent); if (t) this.ui.tell(t)
      // Bei den großen Auftritten macht die Anzeige die Bühne frei
      const big = e.t === 'play' && (e.scopa || e.card === SETTEBELLO || e.take.includes(SETTEBELLO))
      this.busy = true; if (big) this.ui.spot(true)
      if (e.t === 'play' && e.player === 1) this.fx.world.guest.reach()
      try { await this.dir.perform(e) } finally { this.busy = false; if (big) this.ui.spot(false) }
      this.comment(e)
    }
  }

  private async match(resume: MatchState | null, level: Level): Promise<'neu' | 'menue'> {
    const { fx, ui } = this, names: [string, string] = ['Du', OPPONENTS[level]]
    this.left = false
    let m: MatchState, events: GameEvent[] = []
    if (resume) m = resume
    else { const n = newMatch(this.settings.rules, Math.random); m = n.match; events = n.events }
    ui.names(...names); ui.score(m.score, m.rules.target); ui.game(true, m.rules)
    fx.audio.music('tisch')
    try {
      void this.seat(level)
      if (resume) this.dir.load(m.hand)
      await fx.stage.rig.home(1.3)
      saveGame({ v: 1, level, match: m })
      this.say('gruss', 2)
      await this.show(events, names[1])
      for (;;) {
        while (!m.hand.over) {
          const s = m.hand
          ui.turn(s.turn, s.table.length ? `Auf dem Tisch: ${s.table.map(cardName).join(', ')}.` : 'Der Tisch ist leer.', s.table.length)
          const move = s.turn === 0 ? await this.wait(s) : await this.think(s, level)
          const r = applyMove(s, move)
          m = { ...m, hand: r.state }
          saveGame({ v: 1, level, match: m })
          await this.show(r.events, names[1])
        }
        ui.turn(null)
        const score = scoreHand(m.hand), before = m.score
        m = addScore(m, score)
        const stats = loadStats()
        stats.scope += m.hand.scope[0].length; stats.settebelli += score.lines.find((l) => l.key === 'settebello')?.points[0] ?? 0; stats.bestHand = Math.max(stats.bestHand, score.total[0])
        const skip: { level: 0 | 1 | 2 } = { level: 0 }
        ui.skippable(true, (all) => { skip.level = all || skip.level === 2 ? 2 : 1 })
        await countShow(fx, { score, before, after: m.score, target: m.rules.target, names, skip })
        ui.skippable(false)
        this.dir.clear()
        ui.score(m.score, m.rules.target)
        if (m.winner === null) this.say(score.total[1] >= score.total[0] ? 'rundeGut' : 'rundeSchlecht', 2.2)
        if (m.winner !== null) {
          if (m.winner === 0) stats.won++; else stats.lost++
          saveStats(stats); saveGame(null)
          // Wer verlassen hat, will kein Finale mehr sehen. Sonst lässt es sich mit einem Tipp vorspulen
          if (this.left) throw new Quit()
          ui.skippable(true, () => { fx.clock.speed = 6 }, 'Tippen zum Überspringen')
          this.say(m.winner === 1 ? 'sieg' : 'niederlage', 3)
          try { await finale(fx, m.winner) } finally { fx.clock.speed = this.settings.speed; ui.skippable(false) }
          if (this.left) throw new Quit()
          // Nach einem Sieg spielt die Tarantella, bis es weitergeht
          fx.audio.music(m.winner === 0 ? 'finale' : 'menue')
          return await ui.matchResult({ winner: m.winner, score, target: m.rules.target, total: m.score, names, stats })
        }
        saveStats(stats)
        const n = nextHand(m, Math.random)
        saveGame({ v: 1, level, match: n.match })
        await this.leave(ui.handResult({ score, total: m.score, target: m.rules.target, names }))
        m = n.match
        void fx.stage.rig.home(0.8)
        fx.audio.music('tisch')
        await this.show(n.events, names[1])
      }
    } catch (e) {
      if (!(e instanceof Quit)) throw e
      this.input.abort(); ui.skippable(false); ui.turn(null)
      return 'menue'
    } finally { this.quit = null }
  }
}
