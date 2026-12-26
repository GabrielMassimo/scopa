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
  private apply(s: Settings) { this.settings = s; this.fx.audio.setVolume({ fx: s.fx, music: s.music }); this.fx.clock.speed = s.speed }

  async run(): Promise<never> {
    const { fx, ui } = this
    void fx.stage.rig.home(0, 'menue')
    for (;;) {
      fx.audio.music('menue')
      const saved = loadGame(), pick = await ui.menu({ resume: !!saved, stats: loadStats() })
      await fx.audio.unlock()
      let again: 'neu' | 'menue' = 'neu', from = pick === 'weiter' ? saved : null
      // Die Revanche geht gegen denselben Gegner, auch wenn im Menü inzwischen ein anderer gewählt ist
      const level = from?.level ?? this.settings.level
      while (again === 'neu') { again = await this.match(from?.match ?? null, level); from = null }
      this.apply(this.settings)
      ui.game(false)
      void fx.stage.rig.home(1.4, 'menue')
    }
  }
  /** Wartet auf etwas, lässt sich aber durch „Zurück ins Menü" abbrechen */
  private async leave<T>(p: Promise<T>): Promise<T> {
    if (this.left) throw new Quit()
    return Promise.race([p, new Promise<never>((_, no) => { this.quit = () => no(new Quit()) })])
  }
  /** Gegner rechnet während der Denkpause, je Bild nur ein Häppchen, damit nichts stehen bleibt */
  private async think(s: HandState, level: Level) {
    const { clock } = this.fx, frame = () => new Promise<void>((ok) => { const off = clock.onTick(() => { off(); ok() }) })
    const [m] = await this.leave(Promise.all([chooseMoveSoon(s, level, Math.random, frame), clock.wait(s.hands[1].length === 1 ? 0.35 : 0.55)]))
    return m
  }
  private async show(events: GameEvent[], opponent: string) {
    for (const e of events) {
      if (this.left) throw new Quit()
      const t = tell(e, opponent); if (t) this.ui.tell(t)
      // Bei den großen Auftritten macht die Anzeige die Bühne frei
      const big = e.t === 'play' && (e.scopa || e.card === SETTEBELLO || e.take.includes(SETTEBELLO))
      this.busy = true; if (big) this.ui.spot(true)
      try { await this.dir.perform(e) } finally { this.busy = false; if (big) this.ui.spot(false) }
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
      if (resume) this.dir.load(m.hand)
      await fx.stage.rig.home(1.3)
      saveGame({ v: 1, level, match: m })
      await this.show(events, names[1])
      for (;;) {
        while (!m.hand.over) {
          const s = m.hand
          ui.turn(s.turn, s.table.length ? `Auf dem Tisch: ${s.table.map(cardName).join(', ')}.` : 'Der Tisch ist leer.')
          const move = s.turn === 0 ? await this.leave(this.input.choose(s)) : await this.think(s, level)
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
        if (m.winner !== null) {
          if (m.winner === 0) stats.won++; else stats.lost++
          saveStats(stats); saveGame(null)
          // Wer verlassen hat, will kein Finale mehr sehen. Sonst lässt es sich mit einem Tipp vorspulen
          if (this.left) throw new Quit()
          ui.skippable(true, () => { fx.clock.speed = 6 }, 'Tippen zum Überspringen')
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
