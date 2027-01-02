import { clamp, lerp, makeRandom, smooth } from '../../core/util.ts'

/** Halbe Kantenlänge des Texturfelds in Einheiten */
export const HALF = 6.6

const fr = (v: number) => v - Math.floor(v)
const h1 = (i: number, s: number) => fr(Math.sin(i * 127.1 + s * 311.7) * 43758.5453) * 2 - 1
/** Weicher Zufallsverlauf, -1..1 */
const wave = (x: number, s: number) => { const i = Math.floor(x), f = x - i, t = f * f * (3 - 2 * f); return lerp(h1(i, s), h1(i + 1, s), t) }
/** Mitte des Spielfelds: Dort bleibt der Stein ruhiger. 1 = Mitte, 0 = außen */
const calmAt = (x: number, z: number) => 1 - smooth(1.5, 3.5, Math.hypot(x / 1.12, z + 0.45))

/**
 * Das Adernetz im Marmor, gewachsen wie echter Stein: Hauptadern laufen ungefähr in eine Richtung, teilen sich,
 * finden wieder zusammen und verzweigen sich zu Haarrissen. Daraus wird einmal die Textur gerechnet.
 * Je Strecke 7 Werte: ax, az, bx, bz, halbe Breite a, halbe Breite b, Kanal (0 Ader, 1 Haarriss)
 */
export function makeVeins(seed = 26): Float32Array {
  const rand = makeRandom(seed), r = (a: number, b: number) => a + (b - a) * rand()
  const xs: number[] = [], zs: number[] = [], segs: number[] = []
  const node = (x: number, z: number) => { xs.push(x); zs.push(z); return xs.length - 1 }
  const seg = (ax: number, az: number, bx: number, bz: number, wa: number, wb: number, ch: number) => {
    if (Math.min(Math.hypot(ax, az), Math.hypot(bx, bz)) < HALF + 0.3) segs.push(ax, az, bx, bz, wa, wb, ch)
  }
  const link = (a: number, b: number, wa: number, wb: number, ch: number) => seg(xs[a]!, zs[a]!, xs[b]!, zs[b]!, wa, wb, ch)

  // Laufrichtung der Schichten: von links unten nach rechts oben
  const phi = -0.5, cu = Math.cos(phi), su = Math.sin(phi)
  const world = (u: number, v: number): [number, number] => [u * cu - v * su, u * su + v * cu]
  const drift = (u: number, v: number) => wave(u * 0.27 + v * 0.13, 1) * 0.85 + wave(u * 0.62 - v * 0.21, 2) * 0.32

  const STEP = 0.1
  interface Main { u0: number; v: number[]; w: number[]; id: number[] }
  const mains: Main[] = []
  for (let v = -6.6; v < 6.9; v += r(0.8, 1.75)) {
    const s = 10 + mains.length * 7, base = [0.016, 0.026, 0.026, 0.042, 0.06][Math.floor(rand() * 5)]!
    const m: Main = { u0: -7.4, v: [], w: [], id: [] }
    for (let i = 0; i <= 148; i++) {
      const u = m.u0 + i * STEP
      const vv = v + drift(u, v) + wave(u * 0.9, s) * 0.24 + wave(u * 2.7, s + 1) * 0.085 + wave(u * 7.3, s + 2) * 0.026
      const [x, z] = world(u, vv), calm = calmAt(x, z)
      // Adern schwellen an, werden dünn und reißen stellenweise ab
      const here = smooth(-0.55, 0.05, wave(u * 0.42, s + 3)) * (1 - 0.35 * calm)
      const swell = 0.22 + 1.1 * Math.abs(wave(u * 0.8, s + 4)) + 0.55 * Math.max(0, wave(u * 3.1, s + 5))
      m.v.push(vv); m.w.push(base * swell * here * (1 - 0.45 * calm) - 0.012 * (1 - here)); m.id.push(node(x, z))
      if (i) link(m.id[i - 1]!, m.id[i]!, m.w[i - 1]!, m.w[i]!, 0)
    }
    mains.push(m)
  }
  /** Zweig, der von einem Punkt aus wächst und dünn ausläuft */
  const grow = (from: number, angle: number, length: number, w: number, depth: number, ch: number) => {
    const n = Math.max(2, Math.round(length / 0.085)), bias = r(-0.09, 0.09)
    let a = angle, last = from, wl = w
    for (let i = 1; i <= n; i++) {
      a += r(-0.34, 0.34) + bias
      const next = node(xs[last]! + Math.cos(a) * 0.085, zs[last]! + Math.sin(a) * 0.085), wn = w * (1 - i / n) ** 0.75 - (ch ? 0 : 0.002)
      link(last, next, wl, wn, ch)
      if (depth > 0 && rand() < 0.2) grow(next, a + (rand() < 0.5 ? -1 : 1) * r(0.4, 1.15), length * r(0.35, 0.65), wn * 0.7, depth - 1, ch)
      last = next; wl = wn
    }
  }
  /** Stellen auf den Adern, an denen Zweige ansetzen dürfen */
  const spots: number[] = []
  mains.forEach((m, k) => {
    // Linsen: Ein Arm löst sich und findet ein Stück weiter zurück
    for (let i = Math.floor(r(2, 14)); i < 140; i += Math.floor(r(9, 26))) {
      const n = Math.floor(r(7, 24)), j = Math.min(147, i + n), amp = r(0.1, 0.42) * (rand() < 0.5 ? -1 : 1), s = r(100, 900)
      if (rand() < calmAt(xs[m.id[i]!]!, zs[m.id[i]!]!) * 0.75) continue
      let last = m.id[i]!, wl = Math.max(0.006, m.w[i]! * 0.5)
      for (let q = i + 1; q <= j; q++) {
        const t = (q - i) / (j - i), end = q === j, u = m.u0 + q * STEP
        const w = 0.004 + 0.016 * Math.abs(wave(u * 1.6, s)) * (0.4 + 0.6 * Math.sin(Math.PI * t))
        const [x, z] = world(u + wave(u * 5, s + 2) * 0.03, m.v[q]! + amp * Math.sin(Math.PI * t) ** 0.75 + wave(u * 4.4, s + 1) * 0.05)
        const id = end ? m.id[j]! : node(x, z)
        link(last, id, wl, w, 0); last = id; wl = w
        if (!end) spots.push(id)
      }
    }
    // Querverbindungen zur nächsten Hauptader
    const o = mains[k + 1]
    if (o) for (let i = Math.floor(r(0, 16)); i < 146; i += Math.floor(r(8, 24))) {
      const dir = rand() < 0.72 ? 1 : -1, j = clamp(i + dir * Math.floor(r(5, 26)), 0, 147), s = r(100, 900), n = Math.max(6, Math.round(Math.hypot((j - i) * STEP, o.v[j]! - m.v[i]!) / 0.1))
      const mid = world(m.u0 + ((i + j) / 2) * STEP, (m.v[i]! + o.v[j]!) / 2)
      if (rand() < calmAt(mid[0], mid[1]) * 0.8) continue
      let last = m.id[i]!, wl = 0.012
      const thick = r(0.004, 0.02)
      for (let q = 1; q <= n; q++) {
        const t = q / n, e = t * t * (3 - 2 * t), end = q === n
        const [x, z] = world(m.u0 + lerp(i, j, t) * STEP + wave(t * 5, s) * 0.1, lerp(m.v[i]!, o.v[j]!, e) + wave(t * 4, s + 1) * 0.12 + wave(t * 13, s + 2) * 0.03)
        const id = end ? o.id[j]! : node(x, z), w = thick * (0.35 + 0.9 * Math.abs(wave(t * 6, s + 3)))
        link(last, id, wl, w, 0); last = id; wl = w
        if (!end) spots.push(id)
      }
    }
    for (const id of m.id) spots.push(id)
  })
  // Feine Zweige und Haarrisse
  for (const id of spots) {
    const calm = calmAt(xs[id]!, zs[id]!), a = phi + (rand() < 0.5 ? 0 : Math.PI) + (rand() < 0.5 ? -1 : 1) * r(0.35, 1.2)
    if (Math.hypot(xs[id]!, zs[id]!) > HALF) continue
    if (rand() < 0.036 * (1 - 0.7 * calm)) grow(id, a, r(0.3, 1.3), r(0.005, 0.014), 2, 0)
    else if (rand() < 0.17) grow(id, a, r(0.2, 0.95), 0.004, 2, 1)
  }
  return Float32Array.from(segs)
}
