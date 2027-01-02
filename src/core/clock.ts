import { type Ease, linear } from './ease.ts'
import { clamp } from './util.ts'

interface Task { left: number; dur: number; step: (t: number) => void; ease: Ease; done: () => void; real: boolean; owner: symbol | null; dead: boolean }

/** Ab diesem Tempo wird vorgespult, darunter ist es die Einstellung des Spielers */
const SKIP = 3

/**
 * Die eine Uhr des Spiels. Alles, was sich bewegt, hängt daran: Zeitlupe (`scale`), Tempo (`speed`)
 * und das Anhalten im Labor wirken dadurch überall gleich.
 */
export class Clock {
  time = 0
  /** Zeitlupe der Spielwelt, 1 = normal */
  scale = 1
  /** Tempo insgesamt (Einstellung, Vorspulen) */
  speed = 1
  /** Pause: alles steht still */
  paused = false
  private strict = 0
  /** So viele Sekunden hängt das Bild in einem großen Moment hinter seiner Musik her. Unter null ist es voraus und wartet */
  private behind = 0
  private tasks: Task[] = []
  private running: Task[] = []
  private ticks = new Set<(dt: number, time: number) => void>()

  /** Einmal je Bild. `real` in echten Sekunden. */
  advance(real: number) {
    const base = this.paused ? 0 : real * (this.strict && this.speed < SKIP ? 1 : this.speed)
    const dt = base * this.scale
    this.time += dt
    const list = this.running = this.tasks
    this.tasks = []
    const keep: Task[] = []
    for (const k of list) {
      if (k.dead) continue
      k.left -= k.real ? base : dt
      const t = k.dur <= 0 ? 1 : Math.min(1, 1 - k.left / k.dur)
      k.step(k.ease(t))
      if (k.left > 1e-6 && !k.dead) keep.push(k)
      else if (!k.dead) { k.dead = true; k.done() }
    }
    this.running = []
    this.tasks = keep.filter((k) => !k.dead).concat(this.tasks)
    for (const f of [...this.ticks]) f(dt, this.time)
  }

  /** Ein großer Moment läuft Schlag auf Schlag zu seiner Musik, und die kennt kein Tempo. Solange `f` läuft, gilt deshalb das gemütliche, nur das Vorspulen wirkt weiter */
  async onTheBeat<T>(f: () => Promise<T>): Promise<T> { this.strict++; try { return await f() } finally { this.strict-- } }
  /** Macht aus der Zeit seit dem letzten Bild den nächsten Schritt. Nach einem Hänger läuft das Bild nur ein Stück weiter, statt zu springen. In den großen Momenten holt es den Rest in den nächsten Bildern auf, denn die Musik wartet nicht */
  pace(gap: number) {
    if (!this.strict || this.paused) { this.behind = 0; return Math.min(0.05, gap) }
    this.behind += Math.min(1, gap)
    const step = clamp(this.behind, 0.001, 0.2)
    this.behind -= step
    return step
  }
  /** Jetzt setzt ein Stück Musik ein, ab hier zählt dessen Takt. `over`: So weit ist das Bild schon über den Einsatz hinaus */
  sync(over = 0) { this.behind = -clamp(over, 0, 0.2) }

  /** Bewegt von 0 nach 1. `real: true` läuft unabhängig von der Zeitlupe. */
  tween(dur: number, step: (t: number) => void, ease: Ease = linear, opts: { real?: boolean; owner?: symbol } = {}): Promise<void> {
    return new Promise((done) => {
      if (dur <= 0) { step(ease(1)); done(); return }
      step(ease(0))
      this.tasks.push({ left: dur, dur, step, ease, done, real: opts.real ?? false, owner: opts.owner ?? null, dead: false })
    })
  }
  wait(sec: number, opts: { real?: boolean } = {}) { return this.tween(sec, () => {}, linear, opts) }
  /** Bricht alle Bewegungen eines Besitzers ab, ihre Versprechen werden erfüllt */
  cancel(owner: symbol) {
    for (const k of [...this.running, ...this.tasks]) if (k.owner === owner && !k.dead) { k.dead = true; k.done() }
    this.tasks = this.tasks.filter((k) => !k.dead)
  }
  /** Läuft jedes Bild mit, bis die Rückgabe aufgerufen wird. `dt` ist Spielzeit. */
  onTick(f: (dt: number, time: number) => void) { this.ticks.add(f); return () => { this.ticks.delete(f) } }
  /** Zeitlupe weich einstellen */
  slowTo(scale: number, dur = 0.25) { const from = this.scale; return this.tween(dur, (t) => { this.scale = from + (scale - from) * t }, linear, { real: true }) }
  /** Offene Bewegungen, nur zum Prüfen */
  get pending() { return this.tasks.length }
}
