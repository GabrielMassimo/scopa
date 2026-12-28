// Prüft die Rohklänge ohne Browser (gültige Werte, keine Übersteuerung, saubere Ränder, richtige Lautheit)
// und den Musikplaner mit einer nachgebauten Audio-Uhr.
import { describe, expect, it } from 'vitest'
import { PLACES, type PlaceId } from '../stage/places.ts'
import type { Mood, SoundName } from './audio.ts'
import { Band, samplesFor } from './band.ts'
import { crowdedOut } from './bus.ts'
import { type F, SR, copy, filter, loudness, peakOf, randomFor } from './dsp.ts'
import { allKeys, renderKey as compute } from './keys.ts'
import { SAMPLES } from './music.ts'
import { PORTO } from './porto.ts'
import { RECIPES } from './recipes.ts'

/** Jeder Klang wird nur einmal gerechnet */
const done = new Map<string, F[]>()
const renderKey = (key: string) => { let ch = done.get(key); if (!ch) done.set(key, (ch = compute(key))); return ch }
/** Alles, was irgendein Ort braucht */
const EVERY = [...new Set(PLACES.flatMap((p) => allKeys(p)))]
describe('Klänge', () => {
  it.each(EVERY.filter((k) => k.startsWith('~') || k.endsWith('#0')))('%s', (key) => {
    const ch = renderKey(key)
    expect(ch.every((c) => c.every(Number.isFinite))).toBe(true)
    const peak = peakOf(...ch)
    expect(peak).toBeGreaterThan(0.005)
    expect(peak).toBeLessThan(0.9)
    for (const c of ch) { expect(c[0]).toBeCloseTo(0, 5); expect(c[c.length - 1]).toBeCloseTo(0, 5) }
    if (!key.startsWith('~')) expect(Math.abs(loudness(ch) - RECIPES[key.split(/[@#]/)[0] as SoundName].level)).toBeLessThan(1.5)
  })
  it('rechnet reproduzierbar', () => { for (const k of ['coin#1', 'letterSlam@porto#1', '~w1']) expect(compute(k)).toEqual(compute(k)) })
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

/** Energie zwischen zwei Zeitpunkten in dB, je Sekunde */
const energy = (ch: F[], from = 0, to = ch[0]!.length / SR) => { let e = 1e-12; for (const c of ch) for (let i = Math.max(0, Math.round(from * SR)); i < Math.min(c.length, to * SR); i++) e += c[i]! ** 2; return 10 * Math.log10(e / (to - from)) }
const phone = (ch: F[]) => loudness(ch.map((c) => filter(copy(c), 'hp', 300)))

describe('Hafen', () => {
  const names = Object.keys(PORTO) as SoundName[]
  it.each(names)('%s: so laut und so lang wie im Café, auch auf dem Handy', (name) => {
    const a = renderKey(`${name}#0`), b = renderKey(`${name}@porto#0`), sum = (ch: F[]) => energy(ch) + 10 * Math.log10(ch[0]!.length / SR)
    expect(b).not.toEqual(a)
    expect(Math.abs(loudness(b) - loudness(a))).toBeLessThan(0.5)
    expect(Math.abs(phone(b) - phone(a))).toBeLessThan(1.5)
    expect(Math.abs(sum(b) - sum(a))).toBeLessThan(1.5)
    expect(Math.abs(b[0]!.length - a[0]!.length) / SR).toBeLessThan(0.5)
  })
  // Treffpunkte aus audio.ts: Dort springt die Energie binnen 25 ms hoch, gemessen am Mittel davor. Bis zur Hundertstel genau
  it.each<[SoundName, number[]]>([
    ['cardLand', [0.004]], ['deal', [0.13]], ['cupRattle', [0]], ['stamp', [0]], ['letterSlam', [0]], ['settebelloHit', [0]], ['shuffle', [1.22, 1.4]], ['scopaHit', [0, 1.06]], ['eruption', [0.02, 0.77, 1.3, 1.85]],
  ])('%s schlägt auf den Punkt an', (name, times) => {
    const ch = renderKey(`${name}@porto#0`)
    for (const at of times) {
      const before = at < 0.03 ? -60 : energy(ch, at - 0.06, at - 0.003), rise = (t: number) => energy(ch, t, t + 0.025) - before
      expect(rise(at)).toBeGreaterThan(5)
      if (at >= 0.03) expect(energy(ch, at - 0.013, at - 0.003) - before).toBeLessThan(4)
    }
  })
  it('die Wasserhose ist laut bis 0,9 und bleibt danach im Hintergrund, wie der Kartensturm', () => {
    for (const k of ['cardStorm#0', 'cardStorm@porto#0']) { const ch = renderKey(k), loud = energy(ch, 0.25, 0.85); expect(loud - energy(ch, 1.2, 2.2)).toBeGreaterThan(7); expect(loud - energy(ch, 1.2, 2.2)).toBeLessThan(12); expect(energy(ch, 2.9, 3.1)).toBeLessThan(loud - 20) }
  })
  it('zwischen Abschuss und erstem Knall bleibt Platz für die Buchstaben', () => {
    for (const k of ['eruption#0', 'eruption@porto#0']) { const ch = renderKey(k); expect(energy(ch, 0.77, 0.97) - energy(ch, 0.2, 0.7)).toBeGreaterThan(8) }
  })
  it('rechnet am Start nur, was der Ort braucht', () => {
    const cafe = allKeys(), port = allKeys('porto')
    expect(cafe.some((k) => k.includes('@'))).toBe(false)
    expect(cafe.length).toBe(SAMPLES.length + (Object.keys(RECIPES) as SoundName[]).reduce((n, k) => n + (RECIPES[k].variants ?? 1), 0))
    for (const n of names) { expect(port).not.toContain(`${n}#0`); expect(port).toContain(`${n}@porto#0`) }
    for (const p of PLACES) { expect(new Set(allKeys(p)).size).toBe(allKeys(p).length); for (const k of samplesFor(p)) expect(allKeys(p)).toContain(k) }
    // Zusätzlicher Speicher für den Hafen: ein Wert sind vier Byte
    const extra = port.filter((k) => !cafe.includes(k)).reduce((n, k) => n + renderKey(k).reduce((m, c) => m + c.length * 4, 0), 0)
    expect(extra / 1e6).toBeLessThan(22)
  })
  it('das Café klingt genau wie immer', () => {
    // Länge und Energie der Klänge, die am Hafen eine Schwester haben, gemessen bevor es den Hafen gab
    const was: Record<string, [number, number]> = {
      cardSlide: [14253, 3.557], cardLand: [7344, 14.412], shuffle: [70470, 16.224], deal: [8601, 9.608], cupRattle: [18831, 6.961], stamp: [16158, 23.726], settebelloRisk: [144000, 25.72], settebelloMelt: [158400, 27.184],
      settebelloHit: [245034, 34.748], cardStorm: [149373, 29.378], letterSlam: [33873, 26.193], scopaHit: [214667, 35.794], eruption: [239977, 36.825],
    }
    expect(Object.keys(was).sort()).toEqual([...names].sort())
    for (const [n, [length, e]] of Object.entries(was)) { const ch = renderKey(`${n}#0`); expect(ch[0]!.length).toBe(length); expect(energy(ch) + 10 * Math.log10(length)).toBeCloseTo(e + 10 * Math.log10(SR), 2) }
  })
})

/** Nachgebaute Audio-Uhr: zählt, was angelegt, gestartet und wieder gelöst wird */
function fakeAudio() {
  const asked = new Set<string>(), nodes = new Set<object>(), sources: { at: number; end: number; buffer: { key: string }; onended: (() => void) | null }[] = []
  const param = () => ({ value: 0, setValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} })
  const node = (extra: object = {}) => { const n = { gain: param(), pan: param(), frequency: param(), Q: param(), playbackRate: param(), connect: (to: object) => to, disconnect() { nodes.delete(n) }, ...extra }; nodes.add(n); return n }
  const ctx = {
    createGain: () => node(), createStereoPanner: () => node(), createBiquadFilter: () => node(),
    createBufferSource() { const s = node({ at: 0, end: Infinity, onended: null, start(t: number) { s.at = t; s.end = Math.min(s.end, t + 3) }, stop(t: number) { s.end = t } }) as never as (typeof sources)[number]; sources.push(s); return s },
  }
  const band = new Band(ctx as unknown as BaseAudioContext, {} as AudioNode, (key) => { asked.add(key); return { duration: 3, key } as unknown as AudioBuffer }, randomFor('probe'))
  /** Lässt alles enden, was bis `t` verklungen ist */
  const until = (t: number) => { for (const s of sources) if (s.end <= t && s.onended) { const f = s.onended; s.onended = null; f() } }
  return { band, asked, nodes, sources, until }
}

describe('Musikplaner', () => {
  const MOODS: Mood[] = ['menue', 'tisch', 'spannung', 'finale'], ALL = PLACES.flatMap((p) => MOODS.map((m): [PlaceId, Mood] => [p, m]))
  it.each(ALL)('%s, %s: holt nach einer Pause nichts nach und plant nichts in die Vergangenheit', (place, mood) => {
    const { band, sources } = fakeAudio()
    band.to(mood, 0, place)
    for (let t = 0; t < 20; t += 0.18) band.advance(t, t + 1.1)
    const before = sources.length
    // Zehn Minuten steht das Fenster, die Audio-Uhr läuft weiter
    band.advance(620, 621.1)
    expect(sources.length - before).toBeLessThan(120)
    for (const s of sources.slice(before)) expect(s.at).toBeGreaterThanOrEqual(620)
  })
  it.each(ALL)("%s, %s: nach 'aus' verstummt alles und jeder Knoten wird gelöst", (place, mood) => {
    const { band, nodes, sources, until } = fakeAudio()
    band.to(mood, 0, place)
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
    for (let i = 0; i < 200; i++, t += 0.07) { band.to(MOODS[i % 4]!, t, PLACES[(i >> 1) % 2]); band.advance(t, t + 1.1); until(t) }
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
  it('auch die Barcarola am Tisch lässt Luft, nur das Wasser hört nie auf', () => {
    const { band, sources } = fakeAudio(), busy = (list: typeof sources) => new Set(list.map((s) => Math.floor(s.at))).size / 600
    band.to('tisch', 0, 'porto')
    for (let t = 0; t < 600; t += 0.5) band.advance(t, t + 1.1)
    const music = sources.filter((s) => /^~[mabg]/.test(s.buffer.key)), waves = sources.filter((s) => s.buffer.key.startsWith('~w')).map((s) => s.at).sort((a, b) => a - b)
    expect(busy(music)).toBeGreaterThan(0.4)
    expect(busy(music)).toBeLessThan(0.85)
    expect(Math.max(...waves.slice(1).map((t, i) => t - waves[i]!))).toBeLessThan(6)
    // Das Nebelhorn bleibt eine Seltenheit
    expect(sources.filter((s) => s.buffer.key.startsWith('~n')).length).toBeLessThanOrEqual(4)
  })
  it.each(PLACES)('%s: kennt jede Klangprobe, die sie verlangt', (place) => {
    const { band, asked } = fakeAudio()
    let t = 0
    for (const m of MOODS) { band.to(m, t, place); for (const end = t + 300; t < end; t += 0.5) band.advance(t, t + 1.1) }
    expect([...asked].filter((k) => !samplesFor(place).includes(k))).toEqual([])
    expect(asked.size).toBeGreaterThan(30)
  })
  it('ein Ortswechsel blendet Menü und Tisch über, Spannung und Finale laufen einfach weiter', () => {
    for (const mood of MOODS) {
      const { band, nodes, sources, until } = fakeAudio(), own = mood === 'menue' || mood === 'tisch'
      band.to(mood, 0)
      for (let t = 0; t < 6; t += 0.18) { until(t); band.advance(t, t + 1.1) }
      const mixers = nodes.size, playing = sources.filter((s) => s.end > 6)
      band.to(mood, 6, 'porto')
      if (own) { expect(nodes.size).toBeGreaterThan(mixers); for (const s of playing) expect(s.end).toBeGreaterThan(6.3) } else expect(nodes.size).toBe(mixers)
      expect(band.place).toBe('porto')
    }
  })
  it('die Musik des Cafés steht Note für Note, wie sie war', () => {
    // Zahl der Klänge in vier Minuten und Summe ihrer Einsatzzeiten, gemessen bevor es den Hafen gab
    const was: Record<string, [number, number]> = { menue: [1955, 245628.61], tisch: [593, 66793.59], spannung: [3881, 469432.43], finale: [12262, 1491657.12] }
    for (const mood of MOODS) {
      const { band, sources } = fakeAudio()
      band.to(mood, 0)
      for (let t = 0; t < 240; t += 0.18) band.advance(t, t + 1.1)
      expect(sources.length).toBe(was[mood]![0]); expect(sources.reduce((a, s) => a + s.at, 0)).toBeCloseTo(was[mood]![1], 1)
    }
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
