import { describe, expect, it } from 'vitest'
import { wordmark } from '../src/ui/print/animals.ts'
import { bubble, loop, outline, tallyMarks } from '../src/ui/print/tools.ts'

const holes = (d: string) => d.split('A').length - 1
describe('Druckwerkstatt', () => {
  it('schneidet mit gleichem Startwert gleich, mit anderem anders', () => {
    expect(outline(120, 50, 'torn', 7)).toEqual(outline(120, 50, 'torn', 7))
    expect(outline(120, 50, 'torn', 7).shape).not.toBe(outline(120, 50, 'torn', 8).shape)
    expect(loop(60, 40, 3)).toBe(loop(60, 40, 3))
  })
  it('lässt eine Seite unverändert, wenn nur die andere wächst', () => {
    const top = (h: number) => outline(120, h, ['saw', 'perf', 'cut', 'cut'], 4).shape.slice(0, 200)
    expect(top(50)).toBe(top(90))
  })
  it('legt die Löcher beider Stücke an der Abrisslinie genau aufeinander', () => {
    const xs = (d: string) => [...d.matchAll(/A[\d.]+ [\d.]+ 0 0 0 ([\d.]+) /g)].map((m) => Number(m[1]))
    const above = xs(outline(333, 80, ['cut', 'cut', 'seam', 'cut'], 1).seams), below = xs(outline(333, 60, ['seam', 'cut', 'cut', 'cut'], 2).seams)
    expect(above).toHaveLength(below.length)
    // Oben laufen die Bögen nach rechts, unten nach links: rechtes und linkes Ende desselben Lochs liegen drei Punkte auseinander
    above.reverse().forEach((x, i) => expect(below[i]! - x).toBeCloseTo(3, 1))
  })
  it('zieht an der Abrisslinie keine Tuschelinie, der Schatten bleibt dort glatt', () => {
    const o = outline(300, 60, ['cut', 'perf', 'cut', 'seam'], 5)
    expect(holes(o.shape)).toBeGreaterThan(holes(o.ink)); expect(holes(o.flat)).toBe(holes(o.ink)); expect(o.ink).not.toContain('Z')
  })
  it('zeichnet Blase, Zählstriche und Schriftzug ohne kaputte Zahlen', () => {
    for (const d of [bubble([-40, -20])(130, 60), bubble([60, 120])(130, 60), tallyMarks(8, 1), wordmark(), outline(3, 3, 'perf', 1).shape]) expect(d).not.toMatch(/NaN|undefined|Infinity/)
    expect(wordmark().length).toBeGreaterThan(9000)
  })
})
