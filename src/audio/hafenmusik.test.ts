// Prüft die Musik am Hafen: eigene Partituren, spielbare und passende Töne, seltene Geräusche mit Abstand, gleiche Lautheit wie im Café.
import { describe, expect, it } from 'vitest'
import type { PlaceId } from '../stage/places.ts'
import type { Mood } from './audio.ts'
import { Band, enoughFor, samplesFor } from './band.ts'
import { APART, BARCAROLA, GUITAR, HARBOUR_SAMPLES, PARTS, STOPPED } from './barcarola.ts'
import { type F, SR, copy, filter, loudness, randomFor } from './dsp.ts'
import { renderKey } from './keys.ts'
import { type Bar, KEYS, type Memory, ROOTS, SCORES, type Score, VOICING } from './music.ts'

type Playing = Exclude<Mood, 'aus'>
const MOODS: Playing[] = ['menue', 'tisch', 'spannung', 'finale']
interface Sound { n: number; at: number; t: number; key: string; gain: number; midi?: number; hold?: number; rate?: number; pan?: number }
/** Schreibt mit, was eine Partitur in so vielen Sekunden setzt */
function listen(score: Score, sec: number, seed = 'noten'): Sound[] {
  const r = randomFor(seed), mem: Memory = { pass: 0, part: 0, bar: 0, length: 0 }, out: Sound[] = []
  for (let n = 0; n * 6 * score.eighth < sec; n++) score.bar(n, (at, key, gain, o = {}) => out.push({ n, at, t: (n * 6 + at) * score.eighth, key, gain, ...o }), r, mem)
  return out.sort((a, b) => a.t - b.t)
}
const RANGE: Record<string, readonly number[]> = { ...KEYS, g: GUITAR, d: STOPPED }
const nearest = (key: string, midi: number) => RANGE[key]!.reduce((a, b) => (Math.abs(b - midi) < Math.abs(a - midi) ? b : a))
const nameOf = (s: Sound) => `~${s.key}${s.midi === undefined ? '' : nearest(s.key, s.midi)}`

describe('Partituren am Hafen', () => {
  it('jede Stimmung hat ihre eigene', () => {
    for (const m of MOODS) {
      expect(BARCAROLA[m]).not.toBe(SCORES[m])
      const tunes = (s: Score) => listen(s, 40).filter((e) => e.midi !== undefined).map((e) => `${e.at.toFixed(1)}${e.key}${e.midi}`).join(' ')
      expect(tunes(BARCAROLA[m])).not.toBe(tunes(SCORES[m]))
    }
  })
  it.each(MOODS)('%s: alle Töne liegen im Umfang der Klangproben, und jede Probe ist bestellt', (mood) => {
    const known = new Set(samplesFor('porto'))
    for (const s of listen(BARCAROLA[mood], 400)) {
      expect(known.has(nameOf(s))).toBe(true)
      // Maultrommel und Brandung gehören ins Café
      expect(s.key).not.toMatch(/^(z|sea)/)
      expect(s.gain).toBeGreaterThanOrEqual(0); expect(s.gain).toBeLessThan(2)
      expect(Number.isFinite(s.at)).toBe(true); expect(s.at).toBeGreaterThanOrEqual(0)
      // Die hohen Gitarrentupfer der Barcarola sind Flageolette, sonst wird höchstens eine Quarte umgestimmt
      if (s.midi !== undefined) expect(Math.abs(s.midi - nearest(s.key, s.midi))).toBeLessThanOrEqual(s.key === 'g' && !(mood === 'finale' || mood === 'spannung') ? 12 : 5)
      if (s.rate !== undefined) { expect(s.rate).toBeGreaterThan(0.5); expect(s.rate).toBeLessThan(1.6) }
    }
  })
  it('der Hafen bestellt nichts doppelt und nichts, was nie erklingt', () => {
    const list = samplesFor('porto'), used = new Set(MOODS.flatMap((m) => ['a', 'b', 'c'].flatMap((seed) => listen(BARCAROLA[m], 900, seed).map(nameOf))))
    expect(new Set(list).size).toBe(list.length)
    expect(HARBOUR_SAMPLES.filter((k) => !used.has(k))).toEqual([])
  })
  it('zum Anfangen reichen Instrumente, erstes Wasser und Möwen', () => {
    const enough = enoughFor('porto')
    expect(samplesFor('porto').slice(0, enough.length)).toEqual(enough)
    for (const m of MOODS) for (const s of listen(BARCAROLA[m], 60)) if (s.midi !== undefined) expect(enough).toContain(nameOf(s))
    for (const m of ['menue', 'tisch'] as const) for (const s of listen(BARCAROLA[m], 60).filter((e) => e.n === 0)) expect(enough).toContain(nameOf(s))
    expect(enoughFor('caffe')).toEqual(samplesFor('caffe'))
  })
})

describe('Satz', () => {
  const parts = Object.entries(PARTS) as [string, readonly Bar[]][], FRESH = ['EBBE', 'HINUEBER', 'ZURUECK', 'FESTA', 'GEGENUEBER', 'BOOTE']
  /** Zum Akkord gehören seine Töne und der Grundton, bei den alten Sätzen auch Septime und None der Dominanten (c und es über d, es über f) und der Durchgang im Lauf */
  const fits = (m: number, c: keyof typeof VOICING, old: boolean) => [...VOICING[c], ROOTS[c][0]].some((v) => (v - m) % 12 === 0) || (old && ((c === 'D' && [0, 3, 7].includes(m % 12)) || (c === 'F' && m % 12 === 3)))
  it.each(parts)('%s: volle Takte, und auf den schweren Zeiten passt die Melodie zum Akkord', (name, bars) => {
    bars.forEach((b, i) => {
      let at = 0
      for (const [m, d] of b.tune) {
        if (m && at % 3 === 0 && !(name === 'GELAEUT')) expect([name, i + 1, at, m, fits(m, b.chords[at < 3 ? 0 : 1], !FRESH.includes(name))]).toEqual([name, i + 1, at, m, true])
        at += d
      }
      expect(at).toBe(6)
    })
  })
  it.each(FRESH)('%s: sanglich, kein Sprung über eine Oktave', (name) => {
    const notes = PARTS[name as keyof typeof PARTS].flatMap((b) => b.tune.map((t) => t[0])).filter(Boolean)
    notes.slice(1).forEach((m, i) => expect(Math.abs(m - notes[i]!)).toBeLessThanOrEqual(12))
  })
  it('der Kehrreim schließt auf dem Grundton, die Strophe öffnet zur Dominante', () => {
    expect(PARTS.FESTA.at(-1)!.chords).toEqual(['G', 'G']); expect(PARTS.FESTA.at(-1)!.tune[0]![0] % 12).toBe(7)
    expect(PARTS.HINUEBER.at(-1)!.chords).toEqual(['D', 'D']); expect(PARTS.ZURUECK.at(-1)!.chords[1]).toBe('D')
  })
  it('die Töne der Barcarola sind unverändert', () => {
    let h = 0
    for (const p of [PARTS.DUENUNG, PARTS.HINAUS, PARTS.LICHTER, PARTS.HEBUNG]) for (const b of p) { for (const [m, d] of b.tune) h = (h * 31 + m * 7 + d) % 1000003; for (const c of b.chords) h = (h * 31 + ROOTS[c][0]) % 1000003 }
    expect(h).toBe(809153)
  })
})

describe('Auszählen und Fest', () => {
  const tense = listen(BARCAROLA.spannung, 60), feast = listen(BARCAROLA.finale, 180)
  it('liegende Töne der Spannung reiben sich nicht mit den Zähltönen auf d', () => {
    const held = tense.filter((s) => s.key === 'a')
    expect(held.length).toBeGreaterThan(5)
    for (const s of held) expect([2, 6, 9]).toContain(s.midi! % 12)
  })
  it('die Mandoline bleibt beim Auszählen unter dem a\'\', die Höhe gehört den Zähltönen', () => { for (const s of tense) if (s.key === 'm') expect(s.midi).toBeLessThan(81) })
  it('der achte Takt hält den Atem an', () => {
    for (let n = 7; n < 40; n += 8) { const late = tense.filter((s) => s.n === n && s.at >= 1 && s.midi !== undefined); expect(late.length).toBeLessThanOrEqual(1); expect(tense.some((s) => s.n === n && s.key.startsWith('l'))).toBe(true) }
  })
  it('von Durchgang zu Durchgang verändert sich das Bild', () => {
    const look = (list: Sound[], from: number, to: number) => [...new Set(list.filter((s) => s.n >= from && s.n < to).map((s) => s.key))].sort().join(' ')
    expect(new Set([0, 1, 2, 3].map((p) => tense.filter((s) => s.n >> 3 === p && s.midi !== undefined).map((s) => s.key + s.midi).join(' '))).size).toBe(4)
    expect(look(feast, 2, 10)).not.toBe(look(feast, 10, 18))
  })
  it('nichts reißt ab: beide laufen ohne Loch im Kreis', () => {
    const gap = (list: Sound[], sec: number) => { const t = list.filter((s) => s.t < sec).map((s) => s.t); return Math.max(...t.slice(1).map((v, i) => v - t[i]!)) }
    expect(gap(feast, 175)).toBeLessThan(0.55)
    expect(gap(tense, 58)).toBeLessThan(1.1)
  })
  it('auf den schweren Zeiten reibt sich im Fest nichts, auch keine Glocke und kein Horn', () => {
    // Was gleichzeitig einsetzt, darf keine Halbtöne bilden. Die Glocke ist ein g'', das Horn ein G, beide werden über das Tempo gestimmt
    const own: Record<string, number> = { o0: 79, n0: 43 }, notes = feast.map((s) => ({ beat: (s.n * 6 + s.at) / 3, m: s.midi ?? (own[s.key] ?? NaN) + 12 * Math.log2(s.rate ?? 1) })).filter((s) => Number.isFinite(s.m))
    const beats = new Map<number, number[]>()
    for (const s of notes) { const b = Math.floor(s.beat + 0.01); if (s.beat - b < 0.08) beats.set(b, [...(beats.get(b) ?? []), Math.round(s.m)]) }
    expect(beats.size).toBeGreaterThan(300)
    const rough = [...beats].filter(([, l]) => l.some((a) => l.some((b) => [1, 11].includes(Math.abs(a - b) % 12)))).map(([b, l]) => [b / 2, l])
    expect(rough).toEqual([])
  })
  it('das Fest steht in Dur und wiegt langsamer als die Tarantella', () => {
    const pc = (s: Score) => listen(s, 60).filter((e) => e.key === 'm').map((e) => e.midi! % 12), share = (l: number[], of: number[]) => l.filter((p) => of.includes(p)).length / l.length
    expect(share(pc(BARCAROLA.finale), [7, 9, 11, 0, 2, 4, 6])).toBeGreaterThan(0.95)
    expect(share(pc(SCORES.finale), [7, 9, 11, 0, 2, 4, 6])).toBeLessThan(0.85)
    expect(BARCAROLA.finale.eighth / SCORES.finale.eighth).toBeGreaterThan(1.15)
  })
})

describe('Geräusche am Kai', () => {
  /** Zusammengehörige Schläge (Antwort der zweiten Möwe, Glockenschläge, ein vorbeifahrender Kutter) gelten als ein Ereignis */
  const starts = (list: Sound[], key: string) => { const t = list.filter((s) => s.key[0] === key && /\d$/.test(s.key)).map((s) => s.t), out: number[] = []; t.forEach((v, i) => { if (!i || v - t[i - 1]! > 4.2) out.push(v) }); return out }
  it.each((['menue', 'tisch'] as const).flatMap((m) => ['eins', 'zwei', 'drei'].map((seed): [Playing, string] => [m, seed])))('%s (%s): selten und nie dicht hintereinander', (mood, seed) => {
    const list = listen(BARCAROLA[mood], 1800, seed)
    for (const [key, what] of [['v', 'gull'], ['r', 'rope'], ['c', 'church'], ['p', 'boat']] as const) {
      const t = starts(list, key)
      expect(t.length).toBeGreaterThan(1)
      t.slice(1).forEach((v, i) => expect(v - t[i]!).toBeGreaterThanOrEqual(APART[what]))
    }
    // Die erste Möwe ruft gleich nach der Ankunft, danach wird es eher ruhiger
    expect(starts(list, 'v')[0]).toBeLessThan(6)
    expect(starts(list, 'v').length).toBeLessThan(45)
  })
  it('mit dem ersten Ton ist das Wasser da', () => { for (const m of ['menue', 'tisch'] as const) { const first = listen(BARCAROLA[m], 1); expect(first.some((s) => s.key === 'w0' && s.at === 0)).toBe(true); expect(first.some((s) => s.key[0] === 'l')).toBe(true) } })
  it('die Kirchenglocke hallt lange nach, auch auf dem Handy', () => {
    const x = filter(copy(sample('~c0')), 'hp', 300), part = (from: number) => loudness([x.slice(from * SR, (from + 0.1) * SR)], 0.1)
    expect(part(0.8) - part(0)).toBeGreaterThan(-20); expect(part(1.4) - part(0)).toBeGreaterThan(-30)
  })
  it('Kirchenglocke und Kutter kommen nur, wenn die Musik ruht', () => {
    for (const m of ['menue', 'tisch'] as const) {
      const list = listen(BARCAROLA[m], 1800), tune = new Map<number, number>()
      for (const s of list) if (s.key === 'm' || s.key === 'a') tune.set(s.n, (tune.get(s.n) ?? 0) + 1)
      for (const s of list) if (s.key === 'c0' || s.key[0] === 'p') expect(tune.get(Math.floor(s.t / (BARCAROLA[m].eighth * 6) + 1e-6)) ?? 0).toBeLessThanOrEqual(3)
    }
  })
})

/** Kleines Mischpult ohne Browser: Tonhöhe, Lautstärke, Haltedauer und der Tiefpass der Stimmung, einkanalig */
const cache = new Map<string, F>()
const sample = (key: string) => { let x = cache.get(key); if (!x) cache.set(key, (x = renderKey(key)[0]!)); return x }
function mixdown(place: PlaceId, mood: Playing, sec: number): F {
  const out: F = new Float32Array(sec * SR), score = (place === 'porto' ? BARCAROLA : SCORES)[mood]
  for (const s of listen(score, sec, 'mischung')) {
    const near = s.midi === undefined ? 0 : nearest(s.key, s.midi), x = sample(nameOf(s)), rate = (s.rate ?? 1) * (s.midi === undefined ? 1 : 2 ** ((s.midi - near) / 12)), from = Math.round(s.t * SR), end = s.hold === undefined ? Infinity : s.hold * score.eighth * SR, soft = (s.key === 'a' ? 0.06 : 0.035) * SR
    for (let i = 0; from + i < out.length; i++) { const p = i * rate, k = Math.floor(p); if (k + 1 >= x.length || i > end + soft * 8) break; out[from + i]! += (x[k]! + (x[k + 1]! - x[k]!) * (p - k)) * s.gain * score.level * (i > end ? Math.exp((end - i) / soft) : 1) }
  }
  return filter(out, 'lp', score.tone, 0.5)
}
/** Mittlere Lautheit: Sekunde für Sekunde, leise Stellen zählen nicht mit */
function level(x: F): number {
  const p: number[] = []
  for (let s = SR; s + SR <= x.length; s += SR) p.push(10 ** (loudness([x.slice(s, s + SR)], 0.99) / 10))
  const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length, gate = mean(p) / 10
  return 10 * Math.log10(mean(p.filter((v) => v > gate)))
}
describe('Lautheit', () => {
  it.each<[Playing, number, number]>([['menue', 69, 88], ['tisch', 180, 180], ['spannung', 40, 40], ['finale', 43, 79]])('%s ist so laut wie im Café, auch auf dem Handy', (mood, cafe, port) => {
    const a = mixdown('caffe', mood, cafe), b = mixdown('porto', mood, port), phone = (x: F) => filter(copy(x), 'hp', 300)
    expect(Math.abs(level(b) - level(a))).toBeLessThan(1.5)
    expect(Math.abs(level(phone(b)) - level(phone(a)))).toBeLessThan(1.5)
  }, 30000)
})

describe('Ortswechsel', () => {
  it('fehlt am Hafen noch ein seltenes Geräusch, spielt die Musik trotzdem', () => {
    const param = () => ({ value: 0, setValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} }), played: string[] = [], enough = new Set(enoughFor('porto'))
    const node = (extra: object = {}) => ({ gain: param(), pan: param(), frequency: param(), Q: param(), playbackRate: param(), connect: (to: object) => to, disconnect() {}, start() {}, stop() {}, ...extra })
    const ctx = { createGain: () => node(), createStereoPanner: () => node(), createBiquadFilter: () => node(), createBufferSource: () => node() }
    const band = new Band(ctx as unknown as BaseAudioContext, {} as AudioNode, (key) => { if (!enough.has(key)) return undefined; played.push(key); return { duration: 3 } as AudioBuffer }, randomFor('wechsel'))
    band.to('menue', 0, 'porto')
    for (let t = 0; t < 120; t += 0.5) band.advance(t, t + 1.1)
    expect(played.length).toBeGreaterThan(500)
    expect(played.some((k) => k === '~n0' || k === '~c0')).toBe(false)
  })
})
