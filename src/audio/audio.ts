// Klangwelt des Spiels. Alles wird im Gerät erzeugt, es gibt keine Tondateien.
// Die Klänge werden beim Start im Hintergrund ausgerechnet und danach nur noch abgespielt.
import { clamp, makeRandom } from '../core/util.ts'
import type { PlaceId } from '../stage/places.ts'
import { Band, samplesFor } from './band.ts'
import { type Bus, type Voice, crowdedOut, makeBus, startVoice, toBuffer } from './bus.ts'
import type { F } from './dsp.ts'
import { allKeys, idFor, recipeFor, renderKey } from './keys.ts'

/*
 * Treffpunkte für die Animation (Sekunden nach dem Start, bei rate 1). Alles andere schlägt sofort bei 0 an.
 * deal: Karte landet bei 0,13 · cardLift: löst sich bei 0,14
 * settebelloMelt: Gipfel bei 2,3, dort settebelloHit starten · settebelloHit: sieben Münzen ab 0,34 alle 0,128, Aufblühen bei 1,236
 * scopaCharge: Gipfel bei 1,5, dort scopaHit starten · cardStorm: laut bis 0,9, dann leiser Untergrund bis 3,1 · scopaHit: zweiter Schlag bei 1,06
 * scaleTip: Schale setzt bei 0,30 auf · drumroll: endet bei 1,49 · winFanfare: Schlussakkord bei 2,56
 * countTick: Ton d'', coin: Ton f'''', Tonleiter über rate = 2^(Halbtöne/12). Mit eigener `rate` klingen beide genau gestimmt,
 * ohne `rate` schwankt die Münze ein wenig.
 * eruption: Stöße bei 0,02, 0,77, 1,3, 1,85 und 2,5
 * Am Hafen (setPlace) klingen viele davon anders (porto.ts), die Treffpunkte sind auf die Hundertstel dieselben.
 */
export type SoundName = 'cupRattle'|'cardSlide'|'cardFlick'|'cardLand'|'cardLift'|'shuffle'|'deal'|'coin'|'coinShower'|'blade'|'wood'|'royal'|'sum'|'whoosh'|'heartbeat'|'settebelloRisk'|'settebelloMelt'|'settebelloHit'|'scopaCharge'|'cardStorm'|'letterSlam'|'scopaHit'|'eruption'|'cheer'|'countTick'|'countWin'|'scaleTip'|'drumroll'|'stamp'|'winFanfare'|'loseCadence'|'uiTap'|'uiOpen'
export type Mood = 'aus'|'menue'|'tisch'|'spannung'|'finale'
export interface GameAudio {
  /** In einem Tipp aufrufen (iPhone gibt Ton nur dann frei) */
  unlock(): Promise<void>
  /** 0 bis 1 */
  setVolume(v: { fx?: number; music?: number }): void
  /** `rate` ändert Tempo und Tonhöhe, `pan` -1 links bis 1 rechts, `delay` in Sekunden */
  play(name: SoundName, o?: { gain?: number; rate?: number; pan?: number; delay?: number }): void
  music(mood: Mood): void
  /** Ort wechseln: Klänge und Musik gehören zum Ort. Jederzeit erlaubt, was schon klingt, klingt aus, die Musik blendet über.
   *  Die eigenen Klänge eines Ortes werden erst jetzt gerechnet, bis dahin springt die Fassung des anderen ein */
  setPlace(place: PlaceId): void
  /** Musik um `amount` (0 bis 1) zurücknehmen, nach `seconds` kommt sie weich wieder */
  duck(amount: number, seconds: number): void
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
const silent: GameAudio = { unlock: async () => {}, setVolume() {}, play() {}, music() {}, setPlace() {}, duck() {}, suspend() {}, resume() {} }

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
  let mood: Mood = 'aus', paused = false, asked = 0, timer = 0
  let voices: (Voice & { name: SoundName; keep: boolean; from: number; to: number })[] = []
  const lastAt = new Map<SoundName, number>(), lastPick = new Map<SoundName, number>()
  let duckEnd = 0, duckDepth = 0, clock = -1, stuck = 0, broken = false

  // Quadratisch, weil das Ohr so gleichmäßige Schritte hört
  const applyVolume = () => {
    if (!ctx || !bus) return
    const t = ctx.currentTime
    for (const g of [bus.fx.gain, bus.fxRoom.gain]) g.setTargetAtTime(volume.fx ** 2, t, 0.03)
    bus.musicVolume.gain.setTargetAtTime(volume.music ** 2, t, 0.05)
  }
  function build() {
    ctx = null
    const c = new AudioContext({ latencyHint: 'interactive' })
    bus = makeBus(c)
    ctx = c
    band = new Band(c, bus.music, (key) => store.get(key), r)
    voices = []; duckEnd = 0; duckDepth = 0; clock = -1; stuck = 0; broken = false
    bus.fx.gain.value = bus.fxRoom.gain.value = volume.fx ** 2
    bus.musicVolume.gain.value = volume.music ** 2
  }
  /** Weckt die Audio-Uhr, auch nach Anruf oder Siri (Zustand 'interrupted') */
  async function wake() {
    if (!ctx || paused) return
    if (broken) { void ctx.close().catch(() => {}); build() }
    const c = ctx
    if (c.state === 'running') return
    asked = performance.now()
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
    const want: Mood = volume.music > 0 ? mood : 'aus', ready = (p: PlaceId) => samplesFor(p).every((k) => store.has(k))
    // Die Musik eines Ortes beginnt erst, wenn alle ihre Klangproben da sind. Spielt schon die des anderen, macht sie so lange weiter
    if (band.mood !== want || band.place !== place) {
      if (want === 'aus' || ready(place)) band.to(want, now, place)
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
  function duckAt(amount: number, seconds: number, at: number) {
    if (!bus) return
    let depth = clamp(num(amount, 0)), end = at + clamp(num(seconds, 1), 0.05, 30)
    if (at < duckEnd) { depth = Math.max(depth, duckDepth); end = Math.max(end, duckEnd) }
    duckDepth = depth; duckEnd = end
    const g = bus.duck.gain
    g.cancelScheduledValues(at)
    g.setTargetAtTime(1 - depth, at, 0.05)
    g.setTargetAtTime(1, end, 0.5)
  }
  /** Nimmt eine Stimme ab `at` weich heraus */
  function drop(v: (typeof voices)[number], at: number) {
    v.to = at
    v.amp.gain.setTargetAtTime(0, at, 0.012)
    v.source.stop(at + 0.09)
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
    play(name, o = {}) {
      const other: PlaceId = place === 'caffe' ? 'porto' : 'caffe', here = store.has(`${idFor(name, place)}#0`) || !store.has(`${idFor(name, other)}#0`)
      const k = recipeFor(name, here ? place : other), id = idFor(name, here ? place : other)
      const loud = num(o.gain, 1), speed = clamp(num(o.rate, 1), 0.2, 8)
      if (!ctx || !bus || !k || paused || volume.fx === 0 || loud <= 0) return
      // Direkt nach dem Freigeben läuft die Uhr noch nicht, der erste Tipp soll trotzdem klingen
      if (ctx.state !== 'running' && performance.now() - asked > 500) return
      const n = k.variants ?? 1
      let v = Math.floor(r() * n)
      if (n > 1 && v === lastPick.get(name)) v = (v + 1) % n
      const buffer = store.get(`${id}#${v}`) ?? store.get(`${id}#0`)
      if (!here || !buffer) bank.hurry(`${idFor(name, place)}#0`)
      if (!buffer) return
      lastPick.set(name, v)
      let at = ctx.currentTime + clamp(num(o.delay, 0), 0, 60), gain = loud * jit(k.jitter?.gain ?? 0)
      // Fallen gleiche Klänge zusammen, minimal versetzen und leiser, sonst addieren sie sich zu einem Knall
      if (Math.abs(at - (lastAt.get(name) ?? -1)) < 0.02) { gain *= 0.6; at += 0.004 + r() * 0.01 }
      lastAt.set(name, at)
      // Was klingt zum Zeitpunkt des Einsatzes noch? Vorausgeplante Klänge verdrängen sich so nicht gegenseitig
      for (const q of crowdedOut(voices, name, at, k.poly ?? 4, MAX_VOICES)) drop(q, at)
      for (const q of voices) if (k.cuts?.includes(q.name) && q.from < at && q.to > at) drop(q, at)
      // Wer bei gestimmten Klängen ein Tempo nennt, meint einen Ton
      const rate = speed * jit(k.tuned && o.rate !== undefined ? 0 : (k.jitter?.rate ?? 0))
      const voice = { ...startVoice(ctx, bus, buffer, at, { gain, rate, pan: num(o.pan, 0), room: k.room ?? 0 }), name, keep: k.keep ?? false, from: at, to: at + buffer.duration / rate }
      voices.push(voice)
      voice.source.onended = () => { const i = voices.indexOf(voice); if (i >= 0) voices.splice(i, 1); voice.free() }
      if (k.duck) duckAt(k.duck[0] * Math.min(1, loud), k.duck[1] / speed, at)
    },
    music(m) { mood = m; tick() },
    setPlace(p) { if (p === place) return; place = p; order(); tick() },
    duck(amount, seconds) { if (ctx) duckAt(amount, seconds, ctx.currentTime) },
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
