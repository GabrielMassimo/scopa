// Derselbe Weg wie im Spiel, nur in eine Datei statt in den Lautsprecher: Rezept, Mischpult, Begrenzer.
// Wird vom Labor zum Messen und Ansehen benutzt.
import type { PlaceId } from '../stage/places.ts'
import type { Mood, SoundName } from './audio.ts'
import { Band, samplesFor } from './band.ts'
import { makeBus, startVoice, toBuffer } from './bus.ts'
import { SR, randomFor } from './dsp.ts'
import { idFor, recipeFor, renderKey } from './keys.ts'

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
  for (const c of cues) startVoice(ctx, bus, bufferFor(`${idFor(c.name, c.place ?? 'caffe')}#${c.variant ?? 0}`), c.at ?? 0, { gain: c.gain ?? 1, rate: c.rate ?? 1, pan: c.pan ?? 0, room: recipeFor(c.name, c.place ?? 'caffe').room ?? 0 })
  if (mood !== 'aus') playMood(ctx, bus.music, [[0, mood]], seconds)
  return ctx.startRendering()
}
/** Musik, auch mit Wechseln: [Zeit, Stimmung, Ort] */
export type Plan = readonly (readonly [at: number, mood: Mood, place?: PlaceId])[]
export function renderMusic(plan: Plan, seconds: number): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * SR), SR), bus = makeBus(ctx)
  playMood(ctx, bus.music, plan, seconds)
  return ctx.startRendering()
}
function playMood(ctx: OfflineAudioContext, out: AudioNode, plan: Plan, seconds: number) {
  for (const p of new Set(plan.map((q) => q[2] ?? 'caffe'))) for (const key of samplesFor(p)) bufferFor(key)
  const band = new Band(ctx, out, bufferFor, randomFor('musik')), todo = [...plan]
  // Wie im Spiel nur ein kleines Stück vorausplanen: Die Rechnung hält dafür alle halbe Sekunde kurz an
  const feed = (t: number) => {
    while (todo.length && todo[0]![0] <= t + 0.001) { const [, m, p] = todo.shift()!; band.to(m, t, p) }
    band.advance(t, Math.min(seconds, t + 1.1))
  }
  feed(0)
  for (let t = 0.5; t < seconds; t += 0.5) void ctx.suspend(t).then(() => { feed(t); return ctx.resume() })
}
