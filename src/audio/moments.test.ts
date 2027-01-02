// Prüft die Musik der großen Momente: Sie klingt vom ersten Bild an, trägt ohne Loch bis zum Schlag und schlägt genau mit dem Bild ein.
import { describe, expect, it, vi } from 'vitest'
import { GAP, HIT, HOME, LAST, READ, WORD } from '../fx/scopa/times.ts'
import { type F, SR, copy, filter, loudness, peakOf } from './dsp.ts'
import { allKeys, amid, recipeFor, renderKey } from './keys.ts'
import { PARTS, type Part, SCOPA, SCORE, SPAN, fromHere } from './moments.ts'

/** Hüllkurven, deren Zeiten nicht aufsteigen: Dort springt der Ton, und man hört es knacken */
const torn = vi.hoisted(() => [] as string[])
vi.mock('./dsp.ts', async (real) => {
  const was = await real<typeof import('./dsp.ts')>(), look = (p: readonly (readonly [number, number])[]) => { if (p.some((q, i) => i > 0 && q[0] < p[i - 1]![0])) torn.push(p.map((q) => q[0].toFixed(3)).join(' ')) }
  return { ...was, line: (...p: Parameters<typeof was.line>) => { look(p); return was.line(...p) }, glide: (...p: Parameters<typeof was.glide>) => { look(p); return was.glide(...p) } }
})

const made = new Map<Part, F[]>()
const sound = (part: Part) => { let ch = made.get(part); if (!ch) made.set(part, (ch = renderKey(`${part}#0`))); return ch }
/** Energie in dB zwischen zwei Zeitpunkten, je Sekunde */
const energy = (ch: F[], from: number, to: number) => { let e = 1e-12; for (const c of ch) for (let i = Math.max(0, Math.round(from * SR)); i < Math.min(c.length, to * SR); i++) e += c[i]! ** 2; return 10 * Math.log10(e / (to - from) / SR) }
const phone = (ch: F[]) => ch.map((c) => filter(copy(c), 'hp', 300))
/** So viel springt die Energie bei `at` hoch, gemessen auf einem Handy-Lautsprecher */
const rise = (ch: F[], at: number) => Math.max(...[-0.008, 0, 0.008].map((d) => energy(ch, at + d, at + d + 0.03) - energy(ch, at + d - 0.045, at + d - 0.003)))
const LENGTH = SPAN

describe('Zeiten', () => {
  it('Ton und Bild rechnen mit denselben Zeiten', () => {
    expect(SCOPA.hit).toBe(HIT); expect(SCOPA.last).toBeCloseTo(LAST - HIT, 9); expect(SCOPA.sink).toBeCloseTo(READ - LAST, 9); expect(SCOPA.slap).toBeCloseTo(READ + HOME - 0.2 - LAST, 9)
    SCOPA.letters.forEach((t, i) => expect(t).toBeCloseTo(WORD + i * GAP - HIT, 9))
  })
  it('diese Musik ist an beiden Orten dieselbe und wird je einmal gerechnet', () => {
    for (const place of ['caffe', 'porto'] as const) {
      const keys = allKeys(place).filter((k) => /^(scopa|seven|win)(Open|Theme|Close)/.test(k))
      expect(keys).toEqual(PARTS.map((p) => `${p}#0`))
      for (const p of PARTS) expect(recipeFor(p, place)).toBe(SCORE.parts[p])
    }
  })
  it('Scopa und goldene 7 werden früh gerechnet, erst ihre Musik vom Anfang an, dann ihre Geräusche', () => {
    for (const place of ['caffe', 'porto'] as const) {
      const keys = allKeys(place), at = (n: string) => keys.findIndex((k) => /^[a-zA-Z]+/.exec(k)?.[0] === n)
      for (const p of ['scopaClose', 'letterSlam', 'eruption', 'sevenTheme', 'settebelloBlow']) for (const n of ['scopaHit', 'settebelloHit', 'countTick', 'drumroll', 'winOpen']) expect(at(p)).toBeLessThan(at(n))
      for (const n of ['letterSlam', 'cardStorm', 'sevenOpen']) expect(at('scopaClose')).toBeLessThan(at(n))
      for (const p of ['scopaOpen', 'sevenOpen', 'winOpen'] as const) fromHere(p).reduce((a, b) => { expect(at(a)).toBeLessThan(at(b)); return b })
    }
    expect(fromHere('scopaOpen')).toEqual(['scopaOpen', 'scopaTheme', 'scopaClose']); expect(fromHere('sevenTheme')).toEqual(['sevenTheme']); expect(fromHere('winOpen')).toEqual(['winOpen', 'winTheme'])
  })
  it('nur neben dieser Musik tritt ein Klang zurück, sonst bleibt er, wie er ist', () => {
    const live = [{ name: 'scopaTheme', from: 2, to: 6 }]
    expect(amid('scopaHit', [], 2)).toEqual({ as: 'scopaHit', loud: 1 }); expect(amid('settebelloHit', [{ name: 'cardLand', from: 0, to: 9 }], 2)).toEqual({ as: 'settebelloHit', loud: 1 })
    expect(amid('scopaHit', live, 2).as).toBe('scopaBlow'); expect(amid('cardStorm', live, 2.1).loud).toBe(SCORE.beside.cardStorm ?? 1)
    expect(amid('scopaHit', live, 6.5)).toEqual({ as: 'scopaHit', loud: 1 }); expect(amid('scopaClose', live, 3)).toEqual({ as: 'scopaClose', loud: 1 })
  })
})

describe('Klang', () => {
  it.each(PARTS)('%s: saubere Ränder, nicht übersteuert, richtig laut, reicht bis zum Ende seines Bildes', (part) => {
    const ch = sound(part), peak = peakOf(...ch), sec = ch[0]!.length / SR
    expect(ch).toHaveLength(2)
    expect(ch.every((c) => c.every(Number.isFinite))).toBe(true)
    expect(peak).toBeLessThan(0.9)
    for (const c of ch) { expect(c[0]).toBeCloseTo(0, 5); expect(c[c.length - 1]).toBeCloseTo(0, 5) }
    expect(Math.abs(loudness(ch) - SCORE.parts[part].level)).toBeLessThan(0.7)
    expect(sec).toBeGreaterThan(LENGTH[part] - 0.05); expect(sec).toBeLessThan(part === 'winTheme' ? 6 : LENGTH[part] + 2)
    // Ein Handy gibt unter 300 Hz fast nichts wieder
    expect(loudness(phone(ch))).toBeGreaterThan(loudness(ch) - 4)
  })
  it('kein Ton reißt ab', () => { torn.length = 0; made.clear(); for (const p of PARTS) sound(p); expect([...new Set(torn)]).toEqual([]) }, 20000)
  it.each(['scopaOpen', 'sevenOpen', 'winOpen'] as const)('%s: ist vom ersten Bild an da und lässt bis zum Schlag kein Loch', (part) => {
    const ch = phone(sound(part)), end = LENGTH[part], whole = energy(ch, 0, end)
    // Schon die ersten 80 Millisekunden sind deutlich zu hören
    expect(energy(ch, 0, 0.08)).toBeGreaterThan(whole - 7)
    for (let t = 0; t + 0.2 <= end; t += 0.05) expect(energy(ch, t, t + 0.2), `bei ${t.toFixed(2)} s`).toBeGreaterThan(whole - 14)
  })
  it('Scopa steigert sich bis zum Schlag, Sieg auch', () => {
    for (const part of ['scopaOpen', 'winOpen'] as const) { const ch = sound(part), n = LENGTH[part]; expect(energy(ch, n * 0.66, n)).toBeGreaterThan(energy(ch, n * 0.15, n * 0.5) + 1) }
  })
  it('die Musik schlägt mit der Karte und mit jedem Buchstaben ein', () => {
    const ch = phone(sound('scopaTheme')), close = phone(sound('scopaClose'))
    for (const c of [ch, close, phone(sound('winTheme')), phone(sound('sevenTheme'))]) expect(energy(c, 0, 0.05)).toBeGreaterThan(energy(c, 0, 1) - 3)
    for (const at of SCOPA.letters) expect(rise(ch, at), `Buchstabe bei ${at.toFixed(2)} s`).toBeGreaterThan(3)
    // Der letzte Ton fällt mit der letzten Karte auf den Stapel
    expect(rise(close, SCOPA.slap)).toBeGreaterThan(4)
  })
  it('zwischen Schlag und letztem Buchstaben reißt sie nicht ab', () => {
    const ch = phone(sound('scopaTheme')), whole = energy(ch, 0, SCOPA.last)
    for (let t = 0; t + 0.15 <= SCOPA.last; t += 0.05) expect(energy(ch, t, t + 0.15), `bei ${t.toFixed(2)} s`).toBeGreaterThan(whole - 9)
  })
})
