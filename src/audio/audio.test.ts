// Prüft die Rohklänge ohne Browser (gültige Werte, keine Übersteuerung, saubere Ränder, richtige Lautheit)
// und den Musikplaner mit einer nachgebauten Audio-Uhr.
import { describe, expect, it } from 'vitest'
import { crowdedOut } from './bus.ts'
import type { Mood, SoundName } from './audio.ts'
import { type F, SR, loudness, peakOf, randomFor } from './dsp.ts'
import { allKeys, renderKey } from './keys.ts'
import { Band, SAMPLES } from './music.ts'
import { RECIPES } from './recipes.ts'

describe('Klänge', () => {
  it.each(allKeys().filter((k) => k.startsWith('~') || k.endsWith('#0')))('%s', (key) => {
    const ch = renderKey(key)
    expect(ch.every((c) => c.every(Number.isFinite))).toBe(true)
    const peak = peakOf(...ch)
    expect(peak).toBeGreaterThan(0.005)
    expect(peak).toBeLessThan(0.9)
    for (const c of ch) { expect(c[0]).toBeCloseTo(0, 5); expect(c[c.length - 1]).toBeCloseTo(0, 5) }
    if (!key.startsWith('~')) expect(Math.abs(loudness(ch) - RECIPES[key.split('#')[0] as SoundName].level)).toBeLessThan(1.5)
  })
  it('rechnet reproduzierbar', () => { expect(renderKey('coin#1')).toEqual(renderKey('coin#1')) })
  it('Scopa ist der lauteste Klang, Karten bleiben leise', () => {
    const level = (n: SoundName) => RECIPES[n].level
    for (const n of Object.keys(RECIPES) as SoundName[]) if (n !== 'scopaHit') expect(level(n)).toBeLessThan(level('scopaHit'))
    for (const n of ['cardSlide', 'cardFlick', 'cardLand', 'cardLift', 'deal'] as const) expect(level(n)).toBeLessThan(level('settebelloHit') - 8)
  })
  it('alle Münzen liegen auf demselben Ton, sonst klingt ihre Tonleiter falsch', () => {
    // Stärke eines Tons nach Goertzel, gesucht wird der stärkste rund um f''''
    const power = (x: F, f: number) => { const c = 2 * Math.cos((2 * Math.PI * f) / SR); let a = 0, b = 0; for (let i = 0; i < 24000; i++) { const y = (x[i + 200] ?? 0) + c * a - b; b = a; a = y } return a * a + b * b - c * a * b }
    for (let v = 0; v < 5; v++) {
      const x = renderKey(`coin#${v}`)[0]!
      let best = 0, at = 0
      for (let cents = -300; cents <= 300; cents += 5) { const p = power(x, 2793.83 * 2 ** (cents / 1200)); if (p > best) { best = p; at = cents } }
      expect(Math.abs(at)).toBeLessThanOrEqual(10)
    }
  })
})

/** Nachgebaute Audio-Uhr: zählt, was angelegt, gestartet und wieder gelöst wird */
function fakeAudio() {
  const asked = new Set<string>(), nodes = new Set<object>(), sources: { at: number; end: number; onended: (() => void) | null }[] = []
  const param = () => ({ value: 0, setValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} })
  const node = (extra: object = {}) => { const n = { gain: param(), pan: param(), frequency: param(), Q: param(), playbackRate: param(), connect: (to: object) => to, disconnect() { nodes.delete(n) }, ...extra }; nodes.add(n); return n }
  const ctx = {
    createGain: () => node(), createStereoPanner: () => node(), createBiquadFilter: () => node(),
    createBufferSource() { const s = node({ at: 0, end: Infinity, onended: null, start(t: number) { s.at = t; s.end = Math.min(s.end, t + 3) }, stop(t: number) { s.end = t } }) as never as (typeof sources)[number]; sources.push(s); return s },
  }
  const band = new Band(ctx as unknown as BaseAudioContext, {} as AudioNode, (key) => { asked.add(key); return { duration: 3 } as AudioBuffer }, randomFor('probe'))
  /** Lässt alles enden, was bis `t` verklungen ist */
  const until = (t: number) => { for (const s of sources) if (s.end <= t && s.onended) { const f = s.onended; s.onended = null; f() } }
  return { band, asked, nodes, sources, until }
}

describe('Musikplaner', () => {
  const MOODS: Mood[] = ['menue', 'tisch', 'spannung', 'finale']
  it.each(MOODS)('%s: holt nach einer Pause nichts nach und plant nichts in die Vergangenheit', (mood) => {
    const { band, sources } = fakeAudio()
    band.to(mood, 0)
    for (let t = 0; t < 20; t += 0.18) band.advance(t, t + 1.1)
    const before = sources.length
    // Zehn Minuten steht das Fenster, die Audio-Uhr läuft weiter
    band.advance(620, 621.1)
    expect(sources.length - before).toBeLessThan(120)
    for (const s of sources.slice(before)) expect(s.at).toBeGreaterThanOrEqual(620)
  })
  it.each(MOODS)("%s: nach 'aus' verstummt alles und jeder Knoten wird gelöst", (mood) => {
    const { band, nodes, sources, until } = fakeAudio()
    band.to(mood, 0)
    for (let t = 0; t < 30; t += 0.18) { until(t); band.advance(t, t + 1.1) }
    band.to('aus', 30)
    const n = sources.length
    for (let t = 30; t < 40; t += 0.18) { band.advance(t, t + 1.1); until(t) }
    expect(sources.length).toBe(n)
    expect(nodes.size).toBe(0)
  })
  it('viele schnelle Wechsel lassen nichts zurück', () => {
    const { band, nodes, until } = fakeAudio()
    let t = 0
    for (let i = 0; i < 200; i++, t += 0.07) { band.to(MOODS[i % 4]!, t); band.advance(t, t + 1.1); until(t) }
    band.to('aus', t); until(t + 10)
    expect(nodes.size).toBe(0)
  })
  it('die Siciliana am Tisch lässt Luft', () => {
    const { band, sources } = fakeAudio()
    band.to('tisch', 0)
    for (let t = 0; t < 600; t += 0.5) band.advance(t, t + 1.1)
    const busy = new Set(sources.map((s) => Math.floor(s.at))).size / 600
    expect(busy).toBeGreaterThan(0.4)
    expect(busy).toBeLessThan(0.85)
  })
  it('kennt jede Klangprobe, die sie verlangt', () => {
    const { band, asked } = fakeAudio()
    let t = 0
    for (const m of MOODS) { band.to(m, t); for (const end = t + 300; t < end; t += 0.5) band.advance(t, t + 1.1) }
    expect([...asked].filter((k) => !SAMPLES.includes(k))).toEqual([])
    expect(asked.size).toBeGreaterThan(30)
  })
})

describe('Stimmengrenze', () => {
  const r = randomFor('grenze')
  it('hält beide Grenzen auch bei versetzten Einsätzen ein', () => {
    const voices: { name: string; keep: boolean; from: number; to: number }[] = []
    for (let k = 0; k < 25; k++) for (let i = 0; i < 40; i++) {
      const name = `k${i % 13}`, at = k * 0.08 + (r() < 0.5 ? 0.004 + r() * 0.01 : 0)
      for (const q of crowdedOut(voices, name, at, 4, 30)) q.to = at
      voices.push({ name, keep: i % 3 === 0, from: at, to: at + 0.3 + 4 * r() })
      const live = voices.filter((q) => q.from <= at + 0.02 && q.to > at + 0.02)
      expect(live.length).toBeLessThanOrEqual(30)
      expect(live.filter((q) => q.name === name).length).toBeLessThanOrEqual(4)
    }
  })
  it('opfert geschützte Klänge zuletzt', () => {
    const v = (keep: boolean, from: number) => ({ name: 'x' + from, keep, from, to: 9 })
    expect(crowdedOut([v(true, 0), v(false, 1), v(false, 2)], 'neu', 3, 4, 3).map((q) => q.from)).toEqual([1])
    expect(crowdedOut([v(true, 0), v(true, 1)], 'neu', 3, 4, 2).map((q) => q.from)).toEqual([0])
    expect(crowdedOut([v(true, 0), v(false, 5)], 'neu', 3, 4, 2)).toEqual([])
  })
})
