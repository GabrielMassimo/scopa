// Prüft die Uhr des Spiels: Tempo, Vorspulen und der feste Takt der großen Momente.
import { describe, expect, it } from 'vitest'
import { Clock } from '../src/core/clock.ts'

const run = (clock: Clock, real: number) => { const from = clock.time; for (let i = 0; i < 10; i++) clock.advance(real / 10); return clock.time - from }
describe('Uhr', () => {
  it('große Momente laufen in jedem Tempo gleich schnell, danach gilt wieder die Einstellung', async () => {
    const clock = new Clock()
    clock.speed = 1.9
    expect(run(clock, 1)).toBeCloseTo(1.9, 6)
    let end = () => {}
    const moment = clock.onTheBeat(() => new Promise<void>((ok) => { end = ok }))
    expect(run(clock, 1)).toBeCloseTo(1, 6)
    // Neue Einstellung mittendrin: gilt erst nachher
    clock.speed = 1.4
    expect(run(clock, 1)).toBeCloseTo(1, 6)
    // Vorspulen wirkt sofort
    clock.speed = 6
    expect(run(clock, 1)).toBeCloseTo(6, 6)
    clock.speed = 1.4; end(); await moment
    expect(run(clock, 1)).toBeCloseTo(1.4, 6)
  })
  it('nach einem Hänger holt das Bild in großen Momenten auf, sonst läuft es einfach weiter', async () => {
    const clock = new Clock(), steps = (gaps: number[]) => gaps.map((g) => clock.pace(g)).reduce((a, b) => a + b, 0)
    expect(steps([0.016, 0.5, 0.016])).toBeCloseTo(0.082, 6)
    let end = () => {}
    const moment = clock.onTheBeat(() => new Promise<void>((ok) => { end = ok }))
    clock.sync()
    expect(clock.pace(0.5)).toBeCloseTo(0.2, 6)
    expect(steps([0.016, 0.016, 0.016, 0.016])).toBeCloseTo(0.364, 6)
    // Setzt neue Musik ein, zählt nur noch deren Takt: Alter Rückstand ist verfallen, zu weit Gesprungenes wartet ab
    clock.pace(0.5); clock.sync(); expect(clock.pace(0.016)).toBeCloseTo(0.016, 6)
    clock.sync(0.04); expect(steps([0.016, 0.016, 0.016, 0.016])).toBeCloseTo(0.024, 2)
    // Mitten in der Pause sammelt sich nichts an
    clock.paused = true; clock.pace(0.9); clock.paused = false; expect(clock.pace(0.016)).toBeCloseTo(0.016, 6)
    end(); await moment
    expect(clock.pace(0.5)).toBeCloseTo(0.05, 6)
  })
  it('auch wenn ein Moment abbricht, ist der feste Takt vorbei', async () => {
    const clock = new Clock()
    clock.speed = 1.9
    await expect(clock.onTheBeat(() => Promise.reject(new Error('weg')))).rejects.toThrow('weg')
    expect(run(clock, 1)).toBeCloseTo(1.9, 6)
  })
})
