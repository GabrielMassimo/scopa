// Rechenbausteine der Klangerzeugung. Reine Zahlenarbeit ohne Browser, läuft im Worker, im Fenster und in Node.
import { makeRandom, clamp } from '../core/util.ts'

/** Alle Klänge werden mit dieser Abtastrate gerechnet, der Browser passt sie bei Bedarf an */
export const SR = 48000
export type F = Float32Array<ArrayBuffer>
export type Rand = () => number
export type Curve = number | ((t: number) => number)

export const len = (sec: number) => Math.max(1, Math.round(sec * SR))
export const silence = (sec: number): F => new Float32Array(len(sec))
export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
export const gainOf = (db: number) => 10 ** (db / 20)
export const toDb = (v: number) => 20 * Math.log10(Math.max(v, 1e-9))
export const between = (r: Rand, lo: number, hi: number) => lo + (hi - lo) * r()
export function randomFor(key: string): Rand {
  let h = 2166136261
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619)
  return makeRandom(h)
}

// ---------- Hüllkurven ----------
/** Anschlag, dann exponentielles Ausklingen. `t60` = Zeit bis -60 dB */
export const strike = (attack: number, t60: number, hold = 0) => (t: number) => {
  if (t < attack) { const u = t / attack; return u * u * (3 - 2 * u) }
  return Math.exp((-6.908 * Math.max(0, t - attack - hold)) / t60)
}
type Point = [t: number, v: number]
/** Verlauf durch Stützpunkte, weich verbunden */
export const line = (...p: Point[]) => (t: number) => {
  if (t <= p[0]![0]) return p[0]![1]
  for (let i = 1; i < p.length; i++) {
    const b = p[i]!
    if (t < b[0]) { const a = p[i - 1]!, u = (t - a[0]) / (b[0] - a[0]); return a[1] + (b[1] - a[1]) * u * u * (3 - 2 * u) }
  }
  return p[p.length - 1]![1]
}
/** Wie `line`, aber in Tonhöhe gedacht (Verhältnisse statt Abstände) */
export const glide = (...p: Point[]) => {
  const f = line(...p.map(([t, v]): Point => [t, Math.log(v)]))
  return (t: number) => Math.exp(f(t))
}
/** Fällt von `from` auf `to`, `tau` = Zeitkonstante */
export const drop = (from: number, to: number, tau: number) => (t: number) => to + (from - to) * Math.exp(-t / tau)
export function shape(x: F, env: (t: number) => number): F {
  for (let i = 0; i < x.length; i++) x[i]! *= env(i / SR)
  return x
}

// ---------- Quellen ----------
export function noise(sec: number, r: Rand): F {
  const x = silence(sec)
  for (let i = 0; i < x.length; i++) x[i] = r() * 2 - 1
  return x
}
/** Tiefes Rauschen (Grollen) */
export function brown(sec: number, r: Rand): F {
  const x = silence(sec)
  let v = 0
  for (let i = 0; i < x.length; i++) { v = v * 0.996 + (r() * 2 - 1) * 0.09; x[i] = v }
  return x
}
export function sine(sec: number, f: Curve, env: (t: number) => number, phase = 0): F {
  const x = silence(sec)
  let p = phase
  for (let i = 0; i < x.length; i++) {
    const t = i / SR
    x[i] = Math.sin(p) * env(t)
    p += (2 * Math.PI * (typeof f === 'number' ? f : f(t))) / SR
  }
  return x
}
const blep = (p: number, d: number) => {
  if (p < d) { const u = p / d; return u + u - u * u - 1 }
  if (p > 1 - d) { const u = (p - 1) / d; return u * u + u + u + 1 }
  return 0
}
/** Sägezahn ohne Spiegelfrequenzen. Mit `duty` wird daraus ein schmaler Puls */
export function saw(sec: number, f: Curve, phase = 0, duty = 0): F {
  const x = silence(sec)
  let p = phase % 1
  for (let i = 0; i < x.length; i++) {
    const d = (typeof f === 'number' ? f : f(i / SR)) / SR
    let v = 2 * p - 1 - blep(p, d)
    if (duty > 0) { const q = (p + duty) % 1; v -= 2 * q - 1 - blep(q, d) }
    x[i] = v
    p += d
    if (p >= 1) p -= 1
  }
  return x
}
/** Gezupfte Saite nach Karplus-Strong. `t60` für den Grundton, `high` für die Höhen um 4 kHz */
export function pluck(f: number, sec: number, r: Rand, o: { t60?: number; high?: number; pick?: number; pos?: number; grit?: number } = {}): F {
  const { t60 = 1.4, high = 0.4, pick = 0.0004, pos = 0.14, grit = 0.25 } = o
  const x = silence(sec), period = SR / f
  const g = 10 ** ((-3 * period) / (t60 * SR))
  // Dämpfung der Höhen je Umlauf, damit hohe und tiefe Saiten gleich metallisch klingen
  const loss = Math.max(0, (60 * period) / (SR * high) - (60 * period) / (SR * t60))
  const k = Math.min(0.249, loss / (8.69 * (1 - Math.cos((2 * Math.PI * 4000) / SR))))
  const s = (1 - Math.sqrt(1 - 4 * k)) / 2
  let whole = Math.floor(period - s - 0.3)
  const frac = period - s - whole, c = (1 - frac) / (1 + frac)
  if (whole < 2) whole = 2
  // Anriss: schmaler Puls mit Gegenpuls an der Zupfstelle, dazu etwas Plektrumrauschen
  const w = Math.max(4, Math.round(pick * SR)), gap = Math.max(1, Math.round(period * pos))
  const exc = new Float32Array(Math.max(gap + w + 1, Math.ceil(period)) + 1)
  for (let i = 0; i <= w; i++) { const h = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / w); exc[i]! += h; exc[i + gap]! -= h }
  let soft = 0
  for (let i = 0; i < period; i++) { soft += 0.5 * (r() * 2 - 1 - soft); exc[i]! += soft * grit * Math.sin((Math.PI * i) / period) }
  const ring = new Float32Array(whole)
  let at = 0, prev = 0, ax = 0, ay = 0
  for (let i = 0; i < x.length; i++) {
    const read = ring[at]!
    const v = (1 - s) * read + s * prev
    prev = read
    const y = c * v + ax - c * ay
    ax = v; ay = y
    const out = (i < exc.length ? exc[i]! : 0) + g * y
    ring[at] = out
    if (++at === whole) at = 0
    x[i] = out
  }
  return x
}
export type Mode = [freq: number, amp: number, t60: number]
/** Angeschlagener Körper: Summe ausklingender Teiltöne, wird in `x` hineingemischt */
export function modes(x: F, list: readonly Mode[], at = 0, gain = 1): F {
  const from = Math.round(at * SR)
  for (const [f, amp, t60] of list) {
    if (f > SR * 0.42 || f <= 0) continue
    const w = (2 * Math.PI * f) / SR, d = Math.exp(-6.908 / (t60 * SR))
    const c = 2 * d * Math.cos(w), d2 = d * d
    let y2 = 0, y1 = amp * gain * d * Math.sin(w)
    const n = Math.min(x.length, from + Math.ceil(t60 * SR * 1.35))
    for (let i = from + 1; i < n; i++) { x[i]! += y1; const y = c * y1 - d2 * y2; y2 = y1; y1 = y }
  }
  return x
}

// ---------- Bearbeitung ----------
type Kind = 'lp' | 'hp' | 'bp' | 'bell'
/** Filter (zweipolig), verändert `x`. Frequenz und Güte dürfen sich über die Zeit bewegen */
export function filter(x: F, kind: Kind, f: Curve, q: Curve = 0.707, db = 0): F {
  const moving = typeof f === 'function' || typeof q === 'function'
  const A = 10 ** (db / 40)
  let s1 = 0, s2 = 0, a1 = 0, a2 = 0, a3 = 0, k = 1
  for (let i = 0; i < x.length; i++) {
    if (i === 0 || (moving && (i & 15) === 0)) {
      const t = i / SR
      const g = Math.tan((Math.PI * clamp(typeof f === 'number' ? f : f(t), 10, SR * 0.46)) / SR)
      k = 1 / (typeof q === 'number' ? q : q(t))
      if (kind === 'bell') k /= A
      a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2
    }
    const v0 = x[i]!, v3 = v0 - s2
    const v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3
    s1 = 2 * v1 - s1; s2 = 2 * v2 - s2
    x[i] = kind === 'lp' ? v2 : kind === 'bp' ? k * v1 : kind === 'hp' ? v0 - k * v1 - v2 : v0 + k * (A * A - 1) * v1
  }
  return x
}
/** Sättigung: gibt tiefen Schlägen Obertöne, damit sie auch auf Handy-Lautsprechern ankommen */
export function drive(x: F, amount: number): F {
  const n = 1 / Math.tanh(amount)
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i]! * amount) * n
  return x
}
export const peakOf = (...ch: F[]) => { let p = 0; for (const x of ch) for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]!); if (v > p) p = v } return p }
export const copy = (x: F): F => new Float32Array(x)
/** Auf Spitze 1 bringen, damit Schichten nach Lautstärke gemischt werden können */
export function unit(x: F): F {
  const p = peakOf(x)
  if (p > 0) for (let i = 0; i < x.length; i++) x[i]! /= p
  return x
}

/** Stereospur, auf der ein Klang geschichtet wird */
export class Tape {
  l: F
  r: F
  constructor(sec: number) { this.l = silence(sec); this.r = silence(sec) }
  /** Mischt eine Spur dazu, wie sie ist */
  add(x: F, at = 0, gain = 1, pan = 0): this {
    const from = Math.round(at * SR), a = ((clamp(pan, -1, 1) + 1) * Math.PI) / 4
    const gl = gain * Math.cos(a), gr = gain * Math.sin(a), n = Math.min(x.length, this.l.length - from)
    for (let i = Math.max(0, -from); i < n; i++) { this.l[from + i]! += x[i]! * gl; this.r[from + i]! += x[i]! * gr }
    return this
  }
  /** Mischt eine Spur mit fester Spitze dazu */
  lay(x: F, at = 0, peak = 1, pan = 0): this { return this.add(unit(x), at, peak * Math.SQRT2, pan) }
  /** Nachhall aus acht verschränkten Verzögerungen, fest in den Klang gerechnet */
  hall(wet: number, t60 = 1.8, damp = 4200, pre = 0.015): this {
    const D = [1433, 1601, 1867, 2053, 2251, 2399, 2617, 2903]
    const ring = D.map((d) => new Float32Array(d)), low = new Float32Array(8), v = new Float32Array(8)
    const g = D.map((d) => 10 ** ((-3 * d) / (t60 * SR))), a = Math.exp((-2 * Math.PI * damp) / SR)
    const idx = new Int32Array(8), off = Math.round(pre * SR), n = this.l.length
    const inL = copy(this.l), inR = copy(this.r)
    filter(inL, 'hp', 160); filter(inR, 'hp', 160)
    for (let i = 0; i < n; i++) {
      const xl = i >= off ? inL[i - off]! : 0, xr = i >= off ? inR[i - off]! : 0
      for (let j = 0; j < 8; j++) { const y = ring[j]![idx[j]!]!; low[j] = y + a * (low[j]! - y); v[j] = low[j]! * g[j]! }
      this.l[i]! += wet * (v[0]! - v[2]! + v[4]! - v[6]!)
      this.r[i]! += wet * (v[1]! - v[3]! + v[5]! - v[7]!)
      for (let step = 1; step < 8; step <<= 1) for (let j = 0; j < 8; j++) if (!(j & step)) { const p = v[j]!, q = v[j + step]!; v[j] = p + q; v[j + step] = p - q }
      for (let j = 0; j < 8; j++) {
        ring[j]![idx[j]!] = v[j]! * 0.35355 + (j & 1 ? xr : xl) * 0.5
        if (++idx[j]! === D[j]!) idx[j] = 0
      }
    }
    return this
  }
}

// ---------- Messen und Fertigstellen ----------
/** Gehörrichtig gewichtete Leistung (ITU-R BS.1770, gilt für 48 kHz) */
function weighted(x: F): F {
  const y = new Float32Array(x.length)
  let a1 = 0, a2 = 0, b1 = 0, b2 = 0, c1 = 0, c2 = 0
  for (let i = 0; i < x.length; i++) {
    const v = x[i]!
    const u = 1.53512485958697 * v - 2.69169618940638 * a1 + 1.19839281085285 * a2 + 1.69065929318241 * b1 - 0.73248077421585 * b2
    const w = u - 2 * b1 + b2 + 1.99004745483398 * c1 - 0.99007225036621 * c2
    a2 = a1; a1 = v; b2 = b1; b1 = u; c2 = c1; c1 = w
    y[i] = w * w
  }
  return y
}
/** Lautheit der lautesten Stelle in dB, Fenster `win` Sekunden */
export function loudness(ch: readonly F[], win = 0.1): number {
  const p = ch.map(weighted), n = p[0]!.length, w = Math.min(n, len(win))
  let sum = 0, best = 0
  for (let i = 0; i < n; i++) {
    for (const y of p) { sum += y[i]!; if (i >= w) sum -= y[i - w]! }
    if (sum > best) best = sum
  }
  return 10 * Math.log10(Math.max(best / len(win), 1e-12))
}
/** Bringt einen fertigen Klang auf seine Lautheit, rundet Spitzen, schneidet Stille ab und blendet die Ränder */
export function finish(x: F | Tape, level: number, ceiling = 0.89): F[] {
  let ch = x instanceof Tape ? [x.l, x.r] : [x]
  for (const c of ch) filter(c, 'hp', 24)
  for (let pass = 0; pass < 3; pass++) {
    const g = gainOf(level - loudness(ch)), knee = ceiling * 0.6, room = ceiling - knee
    for (const c of ch) for (let i = 0; i < c.length; i++) {
      const v = c[i]! * g, a = Math.abs(v)
      c[i] = a <= knee ? v : Math.sign(v) * (knee + room * Math.tanh((a - knee) / room))
    }
  }
  const floor = peakOf(...ch) * 0.0006
  let end = ch[0]!.length
  while (end > 480 && ch.every((c) => Math.abs(c[end - 1]!) < floor)) end--
  ch = ch.map((c) => c.slice(0, end))
  const fin = 20, fout = Math.min(len(0.08), Math.round(end * 0.2))
  for (const c of ch) {
    for (let i = 0; i < fin; i++) c[i]! *= i / fin
    for (let i = 0; i < fout; i++) c[end - 1 - i]! *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fout)
  }
  return ch
}
