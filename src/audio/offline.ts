// Derselbe Weg wie im Spiel, nur in eine Datei statt in den Lautsprecher: Rezept, Mischpult, Begrenzer.
// Wird vom Labor zum Messen und Ansehen benutzt.
import type { PlaceId } from '../stage/places.ts'
import type { Mood, SoundName } from './audio.ts'
import { Band, samplesFor } from './band.ts'
import { crowdedOut, makeBus, makeDuck, musicGain, partGain, startVoice, toBuffer } from './bus.ts'
import { SR, randomFor } from './dsp.ts'
import { amid, idFor, recipeFor, renderKey } from './keys.ts'
import { SPAN, handover, isPart } from './moments.ts'

const cache = new Map<string, AudioBuffer>()
export function bufferFor(key: string): AudioBuffer {
  let b = cache.get(key)
  if (!b) cache.set(key, (b = toBuffer(renderKey(key))))
  return b
}
/** Ohne `place` klingt das Café */
export interface Cue { name: SoundName; place?: PlaceId; variant?: number; at?: number; gain?: number; rate?: number; pan?: number }
/** Spielt Klänge durch das ganze Mischpult */
export function renderCues(cues: readonly Cue[], seconds: number, mood: Mood = 'aus'): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * SR), SR), bus = makeBus(ctx)
  for (const c of cues) startVoice(ctx, bus, bufferFor(`${idFor(c.name, c.place ?? 'caffe')}#${c.variant ?? 0}`), c.at ?? 0, { gain: c.gain ?? 1, rate: c.rate ?? 1, pan: c.pan ?? 0, part: isPart(c.name), room: recipeFor(c.name, c.place ?? 'caffe').room ?? 0 })
  if (mood !== 'aus') playMood(ctx, bus.music, [[0, mood]], seconds)
  return ctx.startRendering()
}
/** Mitschnitt einer Szene: was sie wann verlangt hat, in der Reihenfolge der Aufrufe (scripts/ablauf.mjs) */
export type Log = readonly { at: number; play?: SoundName; o?: { gain?: number; rate?: number; pan?: number; delay?: number }; duck?: [amount: number, seconds: number]; music?: Mood; reprise?: number; stop?: SoundName[] }[]
/** Eine ganze Szene so, wie das Spiel sie spielt: mit Musik, Zurücknehmen und Abschneiden, bei diesen Reglern. Die Musik läuft vorher schon `lead` Sekunden */
export function renderLog(log: Log, seconds: number, o: { place?: PlaceId; mood?: Mood; fx?: number; music?: number; lead?: number; /** Nur diese Klänge hörbar, alles andere wirkt unverändert weiter */ only?: (name: SoundName) => boolean } = {}): Promise<AudioBuffer> {
  const { place = 'caffe', mood = 'tisch', fx = 0.9, music = 0.5, lead = 6, only } = o
  const ctx = new OfflineAudioContext(2, Math.ceil((lead + seconds) * SR), SR), bus = makeBus(ctx), { duck, lift, release } = makeDuck(bus), plan: Step[] = [[0, mood, place]]
  bus.fx.gain.value = bus.fxRoom.gain.value = fx ** 2; bus.musicVolume.gain.value = musicGain(music); bus.parts.gain.value = bus.partsRoom.gain.value = partGain(music)
  const voices: { name: SoundName; keep: boolean; from: number; to: number; stop: (at: number, slow?: number) => void }[] = []
  let now = mood
  for (const e of log) {
    const t = lead + e.at
    if (e.music && e.music !== now) {
      const entry = e.music === 'finale' ? handover(voices, t) : 0
      plan.push([t, e.music, place, { entry }]); now = e.music
      if (now !== 'aus') {
        if (entry) lift(entry - 0.1); else release(t)
        for (const q of voices) if (isPart(q.name) && q.to > t) if (entry && q.name === 'winTheme') q.stop(entry + 0.05, 0.35); else q.stop(t, 0.25)
      }
    }
    if (e.reprise !== undefined && now === 'tisch') { plan.push([t, now, place, { again: t + e.reprise }]); lift(t, t + e.reprise) }
    for (const q of voices) if (e.stop && (!e.stop.length || e.stop.includes(q.name)) && q.to > t) q.stop(t, 0.12)
    if (e.duck) duck(...e.duck, lead + e.at)
    if (!e.play) continue
    const { rate = 1, pan = 0, delay = 0 } = e.o ?? {}, at = t + delay, { as: name, loud } = amid(e.play, voices, at), gain = (e.o?.gain ?? 1) * loud, k = recipeFor(name, place), buffer = bufferFor(`${idFor(name, place)}#0`)
    for (const q of crowdedOut(voices, name, at, k.poly ?? 4, 30)) q.stop(at)
    for (const q of voices) if (k.cuts?.includes(q.name) && q.from < at && q.to > at) q.stop(at)
    if (gain <= 0) continue
    const v = startVoice(ctx, bus, buffer, at, { gain: only && !only(name) ? 0 : gain, rate, pan, room: k.room ?? 0, part: isPart(name) })
    const voice = { name, keep: k.keep ?? false, from: at, to: at + buffer.duration / rate, stop(t: number, slow = 0.012) { voice.to = t; v.amp.gain.setTargetAtTime(0, t, slow); v.source.stop(t + slow * 7.5) } }
    voices.push(voice)
    if (isPart(name)) duck(1, SPAN[name] + 0.3, at, true)
    else if (k.duck) duck(k.duck[0] * Math.min(1, gain), k.duck[1] / rate, at)
  }
  if (mood !== 'aus' || plan.length > 1) playMood(ctx, bus.music, plan, lead + seconds)
  return ctx.startRendering()
}
/** Musik, auch mit Wechseln: [Zeit, Stimmung, Ort]. `entry`: erster Schlag genau dann (Band.to), `again`: dieselbe Stimmung setzt dann neu ein (Band.reprise) */
type Step = [at: number, mood: Mood, place?: PlaceId, how?: { entry?: number; again?: number }]
export type Plan = readonly Readonly<Step>[]
export function renderMusic(plan: Plan, seconds: number): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * SR), SR), bus = makeBus(ctx)
  playMood(ctx, bus.music, plan, seconds)
  return ctx.startRendering()
}
function playMood(ctx: OfflineAudioContext, out: AudioNode, plan: Plan, seconds: number) {
  for (const p of new Set(plan.map((q) => q[2] ?? 'caffe'))) for (const key of samplesFor(p)) bufferFor(key)
  const band = new Band(ctx, out, bufferFor, randomFor('musik')), todo = [...plan]
  // Wie im Spiel nur ein kleines Stück vorausplanen: Die Rechnung hält dafür alle halbe Sekunde und bei jedem Wechsel kurz an (nur auf ganzen Blöcken von 128 Werten)
  const block = (t: number) => Math.ceil(Math.round(t * SR) / 128), stops = new Set([...Array.from({ length: Math.ceil(seconds * 2) - 1 }, (_, i) => (i + 1) / 2), ...plan.map((p) => p[0])].map(block))
  const feed = (t: number) => {
    while (todo.length && todo[0]![0] <= t + 0.001) { const [, m, p, how] = todo.shift()!; if (how?.again) band.reprise(t, how.again); else band.to(m, t, p, how?.entry) }
    band.advance(t, Math.min(seconds, t + 1.1))
  }
  feed(0)
  for (const n of stops) { const t = (n * 128) / SR; if (n > 0 && t < seconds) void ctx.suspend(t).then(() => { feed(t); return ctx.resume() }) }
}
