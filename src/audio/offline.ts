// Derselbe Weg wie im Spiel, nur in eine Datei statt in den Lautsprecher: Rezept, Mischpult, Begrenzer.
// Wird vom Labor zum Messen und Ansehen benutzt.
import type { Mood, SoundName } from './audio.ts'
import { makeBus, startVoice, toBuffer } from './bus.ts'
import { SR, randomFor } from './dsp.ts'
import { renderKey } from './keys.ts'
import { Band, SAMPLES } from './music.ts'
import { RECIPES } from './recipes.ts'

const cache = new Map<string, AudioBuffer>()
export function bufferFor(key: string): AudioBuffer {
  let b = cache.get(key)
  if (!b) cache.set(key, (b = toBuffer(renderKey(key))))
  return b
}
export interface Cue { name: SoundName; variant?: number; at?: number; gain?: number; rate?: number; pan?: number }
/** Spielt Klänge durch das ganze Mischpult */
export function renderCues(cues: readonly Cue[], seconds: number, mood: Mood = 'aus'): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * SR), SR), bus = makeBus(ctx)
  for (const c of cues) startVoice(ctx, bus, bufferFor(`${c.name}#${c.variant ?? 0}`), c.at ?? 0, { gain: c.gain ?? 1, rate: c.rate ?? 1, pan: c.pan ?? 0, room: RECIPES[c.name].room ?? 0 })
  if (mood !== 'aus') playMood(ctx, bus.music, [[0, mood]], seconds)
  return ctx.startRendering()
}
/** Musik, auch mit Wechseln: [Zeit, Stimmung] */
export function renderMusic(plan: readonly (readonly [number, Mood])[], seconds: number): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * SR), SR), bus = makeBus(ctx)
  playMood(ctx, bus.music, plan, seconds)
  return ctx.startRendering()
}
function playMood(ctx: OfflineAudioContext, out: AudioNode, plan: readonly (readonly [number, Mood])[], seconds: number) {
  for (const key of SAMPLES) bufferFor(key)
  const band = new Band(ctx, out, bufferFor, randomFor('musik')), todo = [...plan]
  // Wie im Spiel nur ein kleines Stück vorausplanen: Die Rechnung hält dafür alle halbe Sekunde kurz an
  const feed = (t: number) => {
    while (todo.length && todo[0]![0] <= t + 0.001) band.to(todo.shift()![1], t)
    band.advance(t, Math.min(seconds, t + 1.1))
  }
  feed(0)
  for (let t = 0.5; t < seconds; t += 0.5) void ctx.suspend(t).then(() => { feed(t); return ctx.resume() })
}
