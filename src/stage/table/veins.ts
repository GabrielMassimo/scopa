import { clamp, lerp, makeRandom, smooth } from '../../core/util.ts'

/**
 * Das Adernetz im Portoro-Marmor als echter Graph: Hauptadern laufen ungefähr in eine Richtung, teilen sich,
 * finden wieder zusammen und verzweigen sich zu Haarrissen. Daraus wird die Textur gerechnet, und über
 * denselben Graphen läuft später das Leuchten (Weg entlang der Adern statt Luftlinie).
 */
export interface VeinGraph {
  readonly n: number
  readonly x: Float32Array
  readonly z: Float32Array
  /** Je Strecke 7 Werte: ax, az, bx, bz, halbe Breite a, halbe Breite b, Kanal (0 Gold, 1 Haarriss, 2 Weiß) */
  readonly segs: Float32Array
  /** Nachbarn von i stehen in `to`/`len` von first[i] bis first[i + 1] */
  readonly first: Int32Array
  readonly to: Int32Array
  readonly len: Float32Array
}
/** Halbe Kantenlänge des Texturfelds in Einheiten */
export const HALF = 6.6

const fr = (v: number) => v - Math.floor(v)
const h1 = (i: number, s: number) => fr(Math.sin(i * 127.1 + s * 311.7) * 43758.5453) * 2 - 1
/** Weicher Zufallsverlauf, -1..1 */
const wave = (x: number, s: number) => { const i = Math.floor(x), f = x - i, t = f * f * (3 - 2 * f); return lerp(h1(i, s), h1(i + 1, s), t) }
/** Mitte des Spielfelds: Dort bleibt der Stein ruhiger. 1 = Mitte, 0 = außen */
export const calmAt = (x: number, z: number) => 1 - smooth(1.5, 3.5, Math.hypot(x / 1.12, z + 0.45))

export function makeVeins(seed = 26): VeinGraph {
  const rand = makeRandom(seed), r = (a: number, b: number) => a + (b - a) * rand()
  const xs: number[] = [], zs: number[] = [], segs: number[] = [], ea: number[] = [], eb: number[] = []
  const node = (x: number, z: number) => { xs.push(x); zs.push(z); return xs.length - 1 }
  const seg = (ax: number, az: number, bx: number, bz: number, wa: number, wb: number, ch: number) => {
    if (Math.min(Math.hypot(ax, az), Math.hypot(bx, bz)) < HALF + 0.3) segs.push(ax, az, bx, bz, wa, wb, ch)
  }
  const link = (a: number, b: number, wa: number, wb: number, ch: number) => { ea.push(a); eb.push(b); seg(xs[a]!, zs[a]!, xs[b]!, zs[b]!, wa, wb, ch) }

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
  const gold: number[] = []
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
        if (!end) gold.push(id)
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
        if (!end) gold.push(id)
      }
    }
    for (const id of m.id) gold.push(id)
  })
  // Feine goldene Zweige und die Haarrisse, die man erst beim Aufleuchten richtig sieht
  for (const id of [...gold]) {
    const calm = calmAt(xs[id]!, zs[id]!), a = phi + (rand() < 0.5 ? 0 : Math.PI) + (rand() < 0.5 ? -1 : 1) * r(0.35, 1.2)
    if (Math.hypot(xs[id]!, zs[id]!) > HALF) continue
    if (rand() < 0.036 * (1 - 0.7 * calm)) grow(id, a, r(0.3, 1.3), r(0.005, 0.014), 2, 0)
    else if (rand() < 0.17) grow(id, a, r(0.2, 0.95), 0.004, 2, 1)
  }
  // Weiße Kalzitadern: jünger, gerader, laufen quer darüber
  for (let k = 0; k < 9; k++) {
    let a = phi + 1.2 + r(-0.35, 0.35), x = r(-6, 6), z = -6.8, w = r(0.003, 0.011)
    if (k % 3 === 2) { a = phi + r(0.1, 0.3); x = -6.8; z = r(-4, 6) }
    const s = 40 + k * 9
    for (let i = 0; i < 190; i++) {
      const aa = a + wave(i * 0.05, s) * 0.28 + wave(i * 0.31, s + 1) * 0.3
      const nx = x + Math.cos(aa) * 0.09, nz = z + Math.sin(aa) * 0.09, gap = smooth(-0.35, 0.25, wave(i * 0.045, s + 2)) * (1 - 0.6 * calmAt(nx, nz)), wn = w * gap * (0.5 + 0.8 * Math.abs(wave(i * 0.22, s + 3))) - 0.012 * (1 - gap)
      seg(x, z, nx, nz, wn, wn, 2)
      if (gap > 0.6 && rand() < 0.035) { // kleiner Splitter
        const b = aa + (rand() < 0.5 ? -1 : 1) * r(0.25, 0.6), l = r(0.2, 0.8)
        seg(x, z, x + Math.cos(b) * l, z + Math.sin(b) * l, wn * 0.6, -0.003, 2)
      }
      x = nx; z = nz
    }
  }

  const n = xs.length, first = new Int32Array(n + 1), to = new Int32Array(ea.length * 2), len = new Float32Array(ea.length * 2)
  for (let i = 0; i < ea.length; i++) { first[ea[i]! + 1]!++; first[eb[i]! + 1]!++ }
  for (let i = 0; i < n; i++) first[i + 1]! += first[i]!
  const at = first.slice(0, n)
  for (let i = 0; i < ea.length; i++) {
    const a = ea[i]!, b = eb[i]!, d = Math.hypot(xs[a]! - xs[b]!, zs[a]! - zs[b]!)
    to[at[a]!] = b; len[at[a]!++] = d; to[at[b]!] = a; len[at[b]!++] = d
  }
  return { n, x: Float32Array.from(xs), z: Float32Array.from(zs), segs: Float32Array.from(segs), first, to, len }
}

/** Weg des Leuchtens: Durch den Stein geht es zäh, entlang der Adern schnell. */
export class Spread {
  private g: VeinGraph
  readonly dist: Float32Array
  private heapN: Int32Array
  private heapD: Float32Array
  private size = 0
  constructor(g: VeinGraph) { this.g = g; this.dist = new Float32Array(g.n); this.heapN = new Int32Array(g.to.length + g.n); this.heapD = new Float32Array(g.to.length + g.n) }
  private push(n: number, d: number) {
    const N = this.heapN, D = this.heapD
    let i = this.size++
    while (i > 0) { const p = (i - 1) >> 1; if (D[p]! <= d) break; N[i] = N[p]!; D[i] = D[p]!; i = p }
    N[i] = n; D[i] = d
  }
  /** Füllt `dist` mit dem Weg von (x, z) zu jedem Punkt */
  run(x: number, z: number) {
    const { g, dist } = this, N = this.heapN, D = this.heapD
    this.size = 0
    for (let i = 0; i < g.n; i++) {
      const d = Math.hypot(g.x[i]! - x, g.z[i]! - z)
      dist[i] = d < 1.6 ? d * (1 + 0.35 * d) : d * 2.3 // Umweg durch den Stein als Obergrenze
      if (d < 1.6) this.push(i, dist[i]!)
    }
    while (this.size) {
      const n = N[0]!, d = D[0]!, ln = N[--this.size]!, ld = D[this.size]!
      let i = 0
      for (;;) { let c = 2 * i + 1; if (c >= this.size) break; if (c + 1 < this.size && D[c + 1]! < D[c]!) c++; if (D[c]! >= ld) break; N[i] = N[c]!; D[i] = D[c]!; i = c }
      N[i] = ln; D[i] = ld
      if (d > dist[n]! + 1e-5) continue
      for (let e = g.first[n]!; e < g.first[n + 1]!; e++) { const m = g.to[e]!, nd = d + g.len[e]!; if (nd < dist[m]! - 1e-5) { dist[m] = nd; this.push(m, nd) } }
    }
  }
}
/** Für jedes Feld eines Rasters der nächste Punkt des Graphen */
export function nearestGrid(g: VeinGraph, size: number): Int32Array {
  const out = new Int32Array(size * size).fill(-1), cell = (HALF * 2) / size
  const d2 = (n: number, i: number) => { const x = ((i % size) + 0.5) * cell - HALF, z = (Math.floor(i / size) + 0.5) * cell - HALF; return (g.x[n]! - x) ** 2 + (g.z[n]! - z) ** 2 }
  const offer = (i: number, n: number) => { if (n >= 0 && (out[i]! < 0 || d2(n, i) < d2(out[i]!, i))) out[i] = n }
  for (let n = 0; n < g.n; n++) {
    const c = Math.floor((g.x[n]! + HALF) / cell), r = Math.floor((g.z[n]! + HALF) / cell)
    if (c >= 0 && r >= 0 && c < size && r < size) offer(r * size + c, n)
  }
  for (let pass = 0; pass < 4; pass++) {
    const fwd = pass % 2 === 0, s = fwd ? -1 : 1
    for (let k = 0; k < size * size; k++) {
      const i = fwd ? k : size * size - 1 - k, c = i % size, r = Math.floor(i / size), cs = c + s, rs = r + s
      if (cs >= 0 && cs < size) offer(i, out[i + s]!)
      if (rs >= 0 && rs < size) { offer(i, out[i + s * size]!); if (c > 0) offer(i, out[i + s * size - 1]!); if (c < size - 1) offer(i, out[i + s * size + 1]!) }
    }
  }
  return out
}
