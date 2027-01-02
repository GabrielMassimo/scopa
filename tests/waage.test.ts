// Auszählung, Goldwaage: Kein Fächer darf durch Schale oder Stangen stecken, egal wie viele Münzkarten jemand hat.
import { describe, expect, it } from 'vitest'
import { bowlFan } from '../src/count/acts.ts'
import { Balance, bowlAt, SCALES } from '../src/count/props.ts'

const LEAN = 0.1
describe('Karten in der Waagschale', () => {
  for (const size of [0.56, 0.62]) for (let n = 1; n <= 10; n++) it(`${n} Karten der Größe ${size}`, () => {
    for (const c of bowlFan(n, size)) for (const s of [-0.5, 0.5]) for (const v of [-0.81, 0.81]) {
      const x = c.x + (Math.cos(c.a) * s + Math.sin(c.a) * v) * size, up = (Math.cos(c.a) * v - Math.sin(c.a) * s) * size, y = c.y + up * Math.cos(LEAN), z = c.z - up * Math.sin(LEAN)
      // Vor den Stangen, die in der Ebene z = 0 hängen
      expect(z).toBeGreaterThan(0.045)
      // Unter dem Balken, über dem Blech
      expect(y).toBeLessThan(-0.35)
      if (v < 0) expect(y + SCALES.drop).toBeGreaterThan(bowlAt(Math.hypot(x, z)) + 0.01)
      else expect(Math.abs(x)).toBeLessThan(1)
    }
  })
})

describe('Schwingende Schalen', () => {
  // Hochformat hat den kurzen Balken. Kippen mit Schwung wie am Ende der Ori, dazu alle zehn Karten nacheinander in eine Schale
  for (const arm of [1.24, 1.7]) for (const side of [-1, 1]) it(`Balken ${arm}, nach ${side < 0 ? 'links' : 'rechts'}: kein Rand geht durch die Säule`, () => {
    const b = new Balance(arm); let gap = Infinity
    const run = (sec: number) => { for (let t = 0; t < sec; t += 1 / 60) { b.update(1 / 60); b.pans.forEach((p, i) => { const s = i ? 1 : -1, w = p.rotation.z; gap = Math.min(gap, s * (p.position.x + 1.33 * Math.sin(w)) - (SCALES.pan + 0.05) * Math.cos(w)) }) } }
    b.push(0.9); run(0.3)
    for (let i = 1; i <= 10; i++) { b.push(side * 0.85); b.tip(side * Math.min(0.2, i * 0.07)); run(0.07) }
    run(0.7); b.tip(side * 0.37); b.push(side * 3); run(2)
    expect(gap).toBeGreaterThan(0.11)
  })
})
