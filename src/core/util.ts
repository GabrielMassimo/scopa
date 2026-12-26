export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
/** Weiches Annähern, unabhängig von der Bildrate */
export const damp = (a: number, b: number, lambda: number, dt: number) => lerp(a, b, 1 - Math.exp(-lambda * dt))

/** Zufall mit Startwert (mulberry32), damit sich Bilder und Partien wiederholen lassen */
export function makeRandom(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
/** Gemeinsamer Zufall für Effekte */
let shared = makeRandom(20261225)
export const seedRnd = (seed: number) => { shared = makeRandom(seed) }
export const rnd = (lo = 0, hi = 1) => lo + (hi - lo) * shared()
export const pick = <T>(list: readonly T[]): T => list[Math.floor(shared() * list.length)]!

export type QualityLevel = 'low' | 'medium' | 'high'
export interface Quality { level: QualityLevel; /** Faktor für Partikelzahlen */ particles: number; pixelRatio: number; bloom: boolean; shadows: number }
export const QUALITY: Record<QualityLevel, Quality> = {
  low: { level: 'low', particles: 0.35, pixelRatio: 1.25, bloom: false, shadows: 512 },
  medium: { level: 'medium', particles: 0.7, pixelRatio: 1.75, bloom: true, shadows: 1024 },
  high: { level: 'high', particles: 1, pixelRatio: 2, bloom: true, shadows: 2048 },
}
export const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
