// Klangwelt des Spiels. Alles wird im Gerät erzeugt, es gibt keine Tondateien.
// Die Klänge werden beim Start im Hintergrund ausgerechnet und danach nur noch abgespielt.
import { clamp, makeRandom } from '../core/util.ts'
import type { PlaceId } from '../stage/places.ts'
import { Band, enoughFor } from './band.ts'
import { type Bus, type Voice, crowdedOut, makeBus, makeDuck, musicGain, partGain, startVoice, toBuffer } from './bus.ts'
import type { F } from './dsp.ts'
import { allKeys, amid, idFor, recipeFor, renderKey } from './keys.ts'
import { type Part, SPAN, fromHere, handover, isPart } from './moments.ts'

/*
 * Treffpunkte für die Animation (Sekunden nach dem Start, bei rate 1). Alles andere schlägt sofort bei 0 an.
 * deal: Karte landet bei 0,13 · cardLift: löst sich bei 0,14
 * settebelloMelt: Gipfel bei 2,3, dort settebelloHit starten · settebelloHit: sieben Münzen ab 0,34 alle 0,128, Aufblühen bei 1,236
 * scopaCharge: Gipfel bei 1,5, dort scopaHit starten · cardStorm: laut bis 0,9, dann leiser Untergrund bis 3,1 · scopaHit: zweiter Schlag bei 1,06
 * scaleTip: Schale setzt bei 0,30 auf · drumroll: endet bei 1,49
 * countTick: Ton d'', coin: Ton f'''', Tonleiter über rate = 2^(Halbtöne/12). Mit eigener `rate` klingen beide genau gestimmt,
 * ohne `rate` schwankt die Münze ein wenig.
 * eruption: Stöße bei 0,02, 0,77, 1,3, 1,85 und 2,5
 * Am Hafen (setPlace) klingen viele davon anders (porto.ts), die Treffpunkte sind auf die Hundertstel dieselben.
 */
/** Die Musik der großen Momente (Part) hat ihre Treffpunkte in moments.ts. Sie hängt am Musikregler und lässt die übrige Musik von selbst schweigen. Zuerst starten, dann die Geräusche im selben Bild: Die nehmen sich neben ihr zurück */
export type SoundName = Effect|Part
export type Effect = 'cupRattle'|'cardSlide'|'cardFlick'|'cardLand'|'cardLift'|'shuffle'|'deal'|'coin'|'coinShower'|'blade'|'wood'|'royal'|'sum'|'whoosh'|'heartbeat'|'settebelloRisk'|'settebelloMelt'|'settebelloHit'|'settebelloBlow'|'scopaCharge'|'cardStorm'|'letterSlam'|'scopaHit'|'scopaBlow'|'eruption'|'countTick'|'countWin'|'scaleTip'|'drumroll'|'stamp'|'loseCadence'|'uiTap'|'uiOpen'
export type Mood = 'aus'|'menue'|'tisch'|'spannung'|'finale'
export interface GameAudio {
  /** In einem Tipp aufrufen (iPhone gibt Ton nur dann frei) */
  unlock(): Promise<void>
  /** 0 bis 1 */
  setVolume(v: { fx?: number; music?: number }): void
  /** `rate` ändert Tempo und Tonhöhe, `pan` -1 links bis 1 rechts, `delay` in Sekunden */
  play(name: SoundName, o?: { gain?: number; rate?: number; pan?: number; delay?: number }): void
  /** Klingt noch winTheme, setzt 'finale' genau auf dessen letztem Schlag ein, darum gleich nach dem Start von winTheme rufen. Jede andere Stimmung blendet die Musik der großen Momente aus */
  music(mood: Mood): void
  /** Ort wechseln: Klänge und Musik gehören zum Ort. Jederzeit erlaubt, was schon klingt, klingt aus, die Musik blendet über.
   *  Die eigenen Klänge eines Ortes werden erst jetzt gerechnet, bis dahin springt die Fassung des anderen ein */
  setPlace(place: PlaceId): void
  /** Musik um `amount` (0 bis 1) zurücknehmen, nach `seconds` kommt sie weich wieder */
  duck(amount: number, seconds: number): void
  /** Nach einem großen Moment: Die Tischmusik ist sofort still und setzt in `seconds` Sekunden mit dem Anfang einer Melodie ein, nie mitten in einer Pause und in voller Stärke, auch wenn sie bis dahin zurückgenommen war */
  reprise(seconds: number): void
  /** Nimmt diese Klänge weich heraus, falls sie noch laufen. Ohne Namen: alle */
  stop(...names: SoundName[]): void
  suspend(): void
  resume(): void
}

/** Höchstzahl gleichzeitiger Effekte */
const MAX_VOICES = 30
/** Musik wird so weit voraus geplant (Sekunden), Ruckler im Bild stören sie dadurch nicht */
const AHEAD = 1.1
const TICK = 180

/** Zahl oder Ersatzwert: Ein NaN aus einer Animation darf nie einen Fehler auslösen */
const num = (v: number | undefined, or: number) => (v !== undefined && Number.isFinite(v) ? v : or)
const sleep = (ms: number) => new Promise<void>((ok) => { setTimeout(ok, ms) })
const silent: GameAudio = { unlock: async () => {}, setVolume() {}, play() {}, music() {}, setPlace() {}, duck() {}, reprise() {}, stop() {}, suspend() {}, resume() {} }

/** Lässt Klänge rechnen, bevorzugt im Worker. Er lebt nur, solange etwas zu tun ist */
function makeBank(done: (key: string, ch: F[]) => void) {
  let left: string[] = [], worker: Worker | null = null, local = false, stepping = false
  const got = (key: string, ch: F[]) => { left = left.filter((k) => k !== key); done(key, ch) }
  const step = () => { const key = left[0]; stepping = key !== undefined; if (key === undefined) return; got(key, renderKey(key)); setTimeout(step, 30) }
  const here = () => { local = true; if (!stepping) { stepping = true; setTimeout(step, 30) } }
  const quit = () => { worker?.terminate(); worker = null }
  return {
    /** Genau diese Klänge, in dieser Reihenfolge. Was sonst noch ausstand, ist damit abbestellt */
    want(keys: string[]) {
      left = keys
      if (!left.length) { quit(); return }
      if (local) { here(); return }
      try {
        if (!worker) {
          worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
          worker.onmessage = (e: MessageEvent<{ key: string; ch: F[] }>) => { got(e.data.key, e.data.ch); if (!left.length) quit() }
          worker.onerror = () => { quit(); here() }
        }
        worker.postMessage({ keys: left })
      } catch { quit(); here() }
    },
    /** Diesen Klang vorziehen */
    hurry(first: string) {
      if (!left.includes(first)) return
      if (local) left = [first, ...left.filter((k) => k !== first)]
      else worker?.postMessage({ first })
    },
  }
}

export function createAudio(): GameAudio {
  if (typeof window === 'undefined' || typeof AudioContext === 'undefined') return silent
  const r = makeRandom(Date.now()), jit = (w: number) => 1 + (r() * 2 - 1) * w
  const store = new Map<string, AudioBuffer>()
  const bank = makeBank((key, ch) => { store.set(key, toBuffer(ch)) })
  const order = () => bank.want(allKeys(place).filter((k) => !store.has(k)))
  let place: PlaceId = 'caffe'
  order()
  const volume = { fx: 1, music: 1 }
  let ctx: AudioContext | null = null, bus: Bus | null = null, band: Band | null = null
  let mood: Mood = 'aus', paused = false, woken = 0, timer = 0, entry = 0, moment = 0
  let voices: (Voice & { name: SoundName; keep: boolean; from: number; to: number })[] = []
  const lastAt = new Map<SoundName, number>(), lastPick = new Map<SoundName, number>()
  let duck: ReturnType<typeof makeDuck> | null = null, clock = -1, stuck = 0, broken = false

  // Quadratisch, weil das Ohr so gleichmäßige Schritte hört
  const applyVolume = () => {
    if (!ctx || !bus) return
    const t = ctx.currentTime
    for (const g of [bus.fx.gain, bus.fxRoom.gain]) g.setTargetAtTime(volume.fx ** 2, t, 0.03)
    bus.musicVolume.gain.setTargetAtTime(musicGain(volume.music), t, 0.05)
    for (const g of [bus.parts.gain, bus.partsRoom.gain]) g.setTargetAtTime(partGain(volume.music), t, 0.05)
  }
  function build() {
    ctx = null
    const c = new AudioContext({ latencyHint: 'interactive' })
    bus = makeBus(c)
    ctx = c
    band = new Band(c, bus.music, (key) => store.get(key), r)
    voices = []; duck = makeDuck(bus); clock = -1; stuck = 0; broken = false; entry = moment = 0
    bus.fx.gain.value = bus.fxRoom.gain.value = volume.fx ** 2
    bus.musicVolume.gain.value = musicGain(volume.music)
    bus.parts.gain.value = bus.partsRoom.gain.value = partGain(volume.music)
  }
  /** Weckt die Audio-Uhr, auch nach Anruf oder Siri (Zustand 'interrupted') */
  async function wake() {
    if (!ctx || paused) return
    if (broken) { void ctx.close().catch(() => {}); build() }
    const c = ctx
    if (c.state === 'running') return
    woken = performance.now()
    await Promise.race([c.resume().catch(() => {}), sleep(700)])
  }
  /** Einmalig: Uhr der Musik und Wecker */
  function listen() {
    if (timer) return
    timer = window.setInterval(() => { watch(); tick() }, TICK)
    const nudge = () => { wake().catch(() => {}) }
    for (const e of ['pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(e, nudge, { passive: true, capture: true })
    document.addEventListener('visibilitychange', () => { if (document.hidden) void ctx?.suspend().catch(() => {}); else nudge() })
    window.addEventListener('pageshow', nudge)
  }
  function tick() {
    if (!ctx || !band || paused || ctx.state !== 'running') return
    const now = ctx.currentTime
    // Bei stummer Musik gar nicht erst spielen, das spart Strom
    const want: Mood = volume.music > 0 ? mood : 'aus', ready = (p: PlaceId) => enoughFor(p).every((k) => store.has(k))
    // Die Musik eines Ortes beginnt erst, wenn alle ihre Klangproben da sind. Spielt schon die des anderen, macht sie so lange weiter
    if (band.mood !== want || band.place !== place) {
      if (want === 'aus' || ready(place)) band.to(want, now, place, entry)
      else if (band.mood !== 'aus' && band.place !== place) band.to(want, now, band.place)
    }
    band.advance(now, now + AHEAD)
  }
  /** Nach Unterbrechungen kann die Uhr stehen, obwohl sie „läuft": erst anstoßen, sonst beim nächsten Tipp neu bauen */
  function watch() {
    if (!ctx || paused || ctx.state !== 'running') return
    stuck = ctx.currentTime === clock ? stuck + 1 : 0
    clock = ctx.currentTime
    if (stuck === 6) { const c = ctx; void c.suspend().then(() => { if (!paused) return c.resume() }).catch(() => {}) }
    if (stuck > 14) broken = true
  }
  /** Nimmt eine Stimme ab `at` weich heraus */
  function drop(v: (typeof voices)[number], at: number, slow = 0.012) {
    v.to = at
    v.amp.gain.setTargetAtTime(0, at, slow)
    v.source.stop(at + slow * 7.5)
  }

  const audio: GameAudio = {
    async unlock() {
      if (paused) audio.resume()
      // Ohne Ton läuft das Spiel weiter, dieser Aufruf wirft deshalb nie
      try {
        if (!ctx) {
          // Mischt sich mit Musik anderer Apps und achtet den Stummschalter
          const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
          if (session) try { session.type = 'ambient' } catch { /* ältere Geräte */ }
          build()
          // Ein leerer Ton im Tipp selbst, erst damit gibt das iPhone den Ausgang frei
          const kick = ctx!.createBufferSource()
          kick.buffer = new AudioBuffer({ length: 1, sampleRate: 48000 })
          kick.connect(ctx!.destination); kick.start()
          listen()
        }
        await wake()
        tick()
      } catch (e) { console.warn('Ton nicht verfügbar', e) }
    },
    setVolume(v) {
      volume.fx = clamp(num(v.fx, volume.fx))
      volume.music = clamp(num(v.music, volume.music))
      applyVolume()
    },
    play(asked, o = {}) {
      if (!ctx || !bus || paused) return
      const part = isPart(asked), due = ctx.currentTime + clamp(num(o.delay, 0), 0, 60)
      // Im Menü beginnt kein großer Moment mehr: Da wird nur noch ein verlassener Zug zu Ende gespult
      if (part ? volume.music === 0 || mood === 'menue' : volume.fx === 0) return
      const other: PlaceId = place === 'caffe' ? 'porto' : 'caffe', made = (n: SoundName, p: PlaceId) => store.has(`${idFor(n, p)}#0`), side = amid(asked, voices, due)
      const name = made(side.as, place) || made(side.as, other) ? side.as : asked, here = made(name, place) || !made(name, other)
      const k = recipeFor(name, here ? place : other), id = idFor(name, here ? place : other)
      const loud = num(o.gain, 1) * side.loud, speed = clamp(num(o.rate, 1), 0.2, 8)
      if (!k || loud <= 0) return
      // Direkt nach dem Freigeben läuft die Uhr noch nicht, der erste Tipp soll trotzdem klingen
      if (ctx.state !== 'running' && performance.now() - woken > 500) return
      const n = k.variants ?? 1
      let v = Math.floor(r() * n)
      if (n > 1 && v === lastPick.get(name)) v = (v + 1) % n
      const buffer = store.get(`${id}#${v}`) ?? store.get(`${id}#0`)
      // Mit jedem Teil eines großen Moments rücken die nächsten nach vorn. Fehlt er selbst, kommt er zuletzt: Bis er gerechnet wäre, ist sein Bild vorbei.
      // Geräusche drängeln so lange nicht dazwischen, sie kämen auch zu spät
      if (part) { moment = due + SPAN[asked]; for (const n of [asked, ...fromHere(asked).slice(1).reverse()]) bank.hurry(`${idFor(n, place)}#0`) }
      else if ((!here || !buffer) && due >= moment) bank.hurry(`${idFor(name, place)}#0`)
      if (!buffer) return
      lastPick.set(name, v)
      let at = due, gain = loud * jit(k.jitter?.gain ?? 0)
      // Fallen gleiche Klänge zusammen, minimal versetzen und leiser, sonst addieren sie sich zu einem Knall
      if (Math.abs(at - (lastAt.get(name) ?? -1)) < 0.02) { gain *= 0.6; at += 0.004 + r() * 0.01 }
      lastAt.set(name, at)
      // Was klingt zum Zeitpunkt des Einsatzes noch? Vorausgeplante Klänge verdrängen sich so nicht gegenseitig
      for (const q of crowdedOut(voices, name, at, k.poly ?? 4, MAX_VOICES)) drop(q, at)
      for (const q of voices) if (k.cuts?.includes(q.name) && q.from < at && q.to > at) drop(q, at)
      // Wer bei gestimmten Klängen ein Tempo nennt, meint einen Ton
      const rate = speed * jit(k.tuned && o.rate !== undefined ? 0 : (k.jitter?.rate ?? 0))
      const voice = { ...startVoice(ctx, bus, buffer, at, { gain, rate, pan: num(o.pan, 0), room: k.room ?? 0, part }), name, keep: k.keep ?? false, from: at, to: at + buffer.duration / rate }
      voices.push(voice)
      voice.source.onended = () => { const i = voices.indexOf(voice); if (i >= 0) voices.splice(i, 1); voice.free() }
      if (part) duck?.duck(1, SPAN[asked] + 0.3, at, true)
      else if (k.duck) duck?.duck(k.duck[0] * Math.min(1, loud), k.duck[1] / speed, at)
    },
    music(m) {
      if (m === mood) return
      const now = ctx?.currentTime ?? 0, end = m === 'finale' ? handover(voices, now) : 0
      mood = m; entry = end
      if (m !== 'aus') {
        if (end) duck?.lift(end - 0.1); else duck?.release(now)
        for (const q of voices) if (isPart(q.name) && q.to > now) if (end && q.name === 'winTheme') drop(q, end + 0.05, 0.35); else drop(q, now, 0.25)
      }
      tick()
    },
    setPlace(p) { if (p === place) return; place = p; order(); tick() },
    duck(amount, seconds) { if (ctx) duck?.duck(amount, seconds, ctx.currentTime) },
    reprise(seconds) { if (!ctx || !band) return; const now = ctx.currentTime, at = now + num(seconds, 0); if (band.reprise(now, at)) duck?.lift(now, at) },
    stop(...names) { if (ctx) for (const q of voices) if ((!names.length || names.includes(q.name)) && q.to > ctx.currentTime) drop(q, ctx.currentTime, 0.12) },
    suspend() {
      if (paused) return
      paused = true
      if (!ctx || !bus) return
      bus.master.gain.setTargetAtTime(0, ctx.currentTime, 0.012)
      setTimeout(() => { if (paused) void ctx?.suspend().catch(() => {}) }, 70)
    },
    resume() {
      if (!paused) return
      paused = false
      if (!ctx || !bus) return
      bus.master.gain.setTargetAtTime(1, ctx.currentTime, 0.03)
      void wake()
    },
  }
  // Beim Neuladen im Entwicklungsbetrieb nicht doppelt klingen
  import.meta.hot?.dispose(() => { clearInterval(timer); void ctx?.close() })
  return audio
}
