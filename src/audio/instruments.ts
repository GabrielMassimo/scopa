// Die Instrumente der Klangwelt: Mandoline, Akkordeon, Marranzano, Tamburello, Trommel, Metall, Holz, Marmor, Porzellan, Stimmen, Vulkan.
import { clamp } from '../core/util.ts'
import {
  type Curve, type F, type Mode, type Rand, Tape, between, brown, copy, drive, drop, filter, glide, hz, modes, noise, pluck, saw, shape, silence, sine, strike, unit,
} from './dsp.ts'

/** Lang ausblenden, damit nachklingende Saiten nicht abreißen. Anfangs unhörbar, zum Ende hin immer schneller */
function fade(x: F): F {
  const n = Math.floor(x.length * 0.45)
  for (let i = 0; i < n; i++) x[x.length - 1 - i]! *= 0.5 - 0.5 * Math.cos((Math.PI * i) / n)
  return x
}

/** Mandoline: zwei leicht verstimmte Stahlsaiten, Plektrum, kleiner Holzkörper */
export function mandolin(midi: number, sec: number, r: Rand, o: { ring?: number; soft?: number; detune?: number } = {}): F {
  const { ring = 1, soft = 0, detune = 3.2 } = o
  const f = hz(midi), t60 = ring * clamp(1.9 * (294 / f) ** 0.5, 0.6, 2.6), d = 2 ** (detune / 1200)
  const p = { t60, high: 0.5 * ring * (1 - soft * 0.6), pick: 0.00028 + soft * 0.0008, pos: between(r, 0.11, 0.17), grit: 0.22 }
  const x = pluck(f / d, sec, r, p), b = pluck(f * d, sec, r, { ...p, t60: t60 * 0.9 })
  // Das Plektrum trifft die zweite Saite etwas später, um ganze Schwingungen, sonst löscht sich der Grundton aus
  const late = Math.round((Math.max(1, Math.round(between(r, 0.0032, 0.0055) * f)) / f) * 48000)
  for (let i = late; i < x.length; i++) x[i]! += b[i - late]! * 0.85
  const click = shape(filter(noise(0.03, r), 'hp', 2600), strike(0.0003, 0.012))
  for (let i = 0; i < click.length && i < x.length; i++) x[i]! += click[i]! * 0.12 * (1 - soft)
  filter(x, 'hp', Math.min(150, f * 0.7))
  filter(x, 'bell', 290, 1.4, 4); filter(x, 'bell', 640, 1.6, 3); filter(x, 'bell', 1500, 1.1, 3.5); filter(x, 'bell', 3300, 1.2, 3)
  return unit(fade(x))
}

/** Akkordeon hinten im Café: zwei Stimmzungen mit leichter Schwebung, eine dritte eine Oktave höher, weicher Balgansatz */
export function accordion(midi: number, sec: number, r: Rand): F {
  const f = hz(midi), x = silence(sec), breath = between(r, 4.6, 5.4)
  for (const [cents, amp, oct] of [[-4.5, 1, 1], [4.5, 0.75, 1], [1, 0.3, 2]] as const) {
    const s = saw(sec, f * oct * 2 ** (cents / 1200), r(), 0.3)
    for (let i = 0; i < x.length; i++) x[i]! += s[i]! * amp
  }
  filter(x, 'hp', Math.max(120, f * 0.6)); filter(x, 'lp', Math.min(4200, 1500 + f * 2.4), 0.6); filter(x, 'bell', 1100, 1.1, 3)
  // Der Ton kommt mit dem Balg: weich, und gegen Ende gibt er nach
  return unit(shape(x, (t) => Math.min(1, t / 0.07) ** 1.5 * (0.72 + 0.28 * Math.exp(-t * 1.6)) * (1 + 0.05 * Math.sin(6.28 * breath * t) * Math.min(1, t * 2)) * Math.min(1, (sec - t) / 0.25)))
}

/** Marranzano: Stahlzunge auf festem Grundton, der Mund wandert als Formant darüber */
export function marranzano(sec: number, r: Rand, mouth: Curve, o: { f?: Curve; t60?: number; body?: number } = {}): F {
  const { f = 73.42, t60 = 1.3, body = 0.35 } = o
  const pitch = (t: number) => (typeof f === 'number' ? f : f(t)) * (1 + 0.014 * Math.exp(-t / 0.03) + 0.0016 * Math.sin(t * 33))
  const at = typeof mouth === 'number' ? () => mouth : mouth
  const src = saw(sec, pitch, 0, 0.11)
  const a = unit(filter(filter(copy(src), 'bp', at, 7), 'bp', at, 2))
  const b = unit(filter(copy(src), 'bp', (t) => at(t) * 2.1 + 700, 8))
  const c = unit(filter(copy(src), 'lp', 330, 0.8))
  const x = silence(sec), env = strike(0.004, t60)
  for (let i = 0; i < x.length; i++) x[i] = (a[i]! + b[i]! * 0.4 + c[i]! * body) * env(i / 48000)
  // Anschlag der Stahlfeder
  const k = between(r, 0.96, 1.04)
  modes(x, [[1180 * k, 0.1, 0.07], [2390 * k, 0.09, 0.05], [3920 * k, 0.06, 0.03]])
  return unit(fade(x))
}
/** Typische Mundbewegungen: „boing", „ja-u", „ui-ui", kurz geschlossen */
export const MOUTHS: readonly ((t: number) => number)[] = [
  (t) => 900 + 620 * Math.exp(-t * 1.4) * Math.sin(t * 27 - 1.2),
  glide([0, 520], [0.16, 1750], [0.5, 760], [1, 600]),
  (t) => 1150 + 640 * Math.sin(t * 19) * Math.exp(-t * 0.9),
  glide([0, 1900], [0.22, 640], [0.6, 520]),
  glide([0, 600], [0.1, 950], [0.3, 620]),
  glide([0, 700], [0.12, 2100], [0.26, 900], [0.42, 1700], [0.8, 620]),
]

// ---------- Tamburello ----------
/** Schellenpaare aus dünnem Blech */
export function jingles(r: Rand, amount = 5, ring = 1): F {
  const x = silence(0.42 * ring)
  for (let d = 0; d < amount; d++) {
    const b = between(r, 3200, 5400), t = between(r, 0.07, 0.19) * ring, at = r() * 0.011
    const set: Mode[] = [[b, 0.7, t], [b * 1.34, 1, t * 0.9], [b * 1.73, 0.8, t * 0.7], [b * 2.18, 0.7, t * 0.55], [b * 2.71, 0.45, t * 0.4]]
    modes(x, set, at, 0.5)
    modes(x, set, at + between(r, 0.016, 0.034), 0.22)
  }
  const hiss = shape(filter(noise(0.16, r), 'bp', 7600, 0.8), strike(0.0015, 0.08))
  for (let i = 0; i < hiss.length && i < x.length; i++) x[i]! += hiss[i]! * 0.7
  return unit(x)
}
/** Offener Fellschlag („dum") */
export function skin(r: Rand, f = 98): F {
  const x = sine(0.5, drop(f * 1.45, f, 0.022), strike(0.0014, 0.3))
  modes(x, [[f * 1.59, 0.42, 0.2], [f * 2.14, 0.34, 0.14], [f * 2.65, 0.24, 0.1], [f * 3.6, 0.16, 0.06]])
  const hit = shape(filter(noise(0.06, r), 'lp', 1700), strike(0.0006, 0.03))
  for (let i = 0; i < hit.length; i++) x[i]! += hit[i]! * 0.45
  return unit(drive(x, 1.5))
}
/** Trockener Randschlag („tak") */
export function slap(r: Rand): F {
  const k = between(r, 0.95, 1.06), x = sine(0.16, drop(340 * k, 215 * k, 0.012), strike(0.0006, 0.07))
  modes(x, [[415 * k, 0.5, 0.07], [702 * k, 0.4, 0.05], [1130 * k, 0.3, 0.035]])
  const hit = shape(filter(noise(0.05, r), 'bp', 2300, 0.6), strike(0.0004, 0.035))
  for (let i = 0; i < hit.length; i++) x[i]! += hit[i]! * 1.2
  return unit(x)
}
/** Tiefe Trommel, reicht bis in den Bauch */
export function drum(r: Rand, f = 52, t60 = 1, push = 2.2): F {
  const x = sine(t60 * 1.25, drop(f * 2.9, f, 0.04), strike(0.0016, t60))
  modes(x, [[f * 2.3, 0.3, t60 * 0.4], [f * 2.95, 0.22, t60 * 0.3], [f * 4.1, 0.18, t60 * 0.16]])
  const hit = shape(filter(noise(0.09, r), 'lp', 900), strike(0.0008, 0.05))
  for (let i = 0; i < hit.length && i < x.length; i++) x[i]! += hit[i]! * 0.7
  return unit(drive(unit(x), push))
}
/** Wirbel: Schläge mit Tempo `rate` (Schläge je Sekunde) und Lautstärke `vel` über die Zeit */
export function roll(tape: Tape, r: Rand, from: number, to: number, rate: (t: number) => number, vel: (t: number) => number, peak = 0.5) {
  const taps = [slap(r), slap(r), slap(r)], zings = [jingles(r, 4, 0.7), jingles(r, 4, 0.7), jingles(r, 5, 0.8)], low = skin(r, 120)
  let k = 0
  for (let t = from; t < to; k++) {
    const u = t - from, v = vel(u) * between(r, 0.72, 1), acc = k % 3 === 0 ? 1.25 : 0.85, pan = (k % 2 ? 1 : -1) * between(r, 0.1, 0.34)
    tape.add(taps[Math.floor(r() * 3)]!, t, peak * v * acc, pan)
    tape.add(zings[Math.floor(r() * 3)]!, t + 0.002, peak * v * acc * 0.62, -pan)
    if (k % 3 === 0) tape.add(low, t, peak * v * 0.7, 0)
    t += between(r, 0.93, 1.07) / rate(u)
  }
}

// ---------- Metall, Holz, Glas ----------
const DISC = [1, 1.73, 2.33, 3.42, 3.91, 5.1]
/** Münze: Eigentöne einer freien Metallscheibe, jeder doppelt (leichte Schwebung) */
export function coin(r: Rand, base = 3100, ring = 0.7, bounce = 0.35): F {
  const x = silence(ring * 1.3 + 0.12)
  const set: Mode[] = []
  DISC.forEach((q, i) => {
    // Der Grundton bleibt genau, nur die Teiltöne unterscheiden die Münzen
    const f = base * q * (i ? between(r, 0.985, 1.015) : 1), a = [1, 0.62, 0.75, 0.36, 0.42, 0.22][i]! * between(r, 0.7, 1), t = ring / (1 + i * 0.42)
    set.push([f, a, t], [f * 1.0035, a * 0.6, t * 0.92])
  })
  modes(x, set, 0, 0.4)
  if (bounce > 0) { const at = between(r, 0.05, 0.085); modes(x, set.map(([f, a, t]): Mode => [f, a * between(r, 0.6, 1), t * 0.7]), at, 0.4 * bounce); modes(x, set, at * 1.55, 0.4 * bounce * 0.4) }
  const tick = shape(filter(noise(0.012, r), 'hp', 4000), strike(0.0002, 0.006))
  for (let i = 0; i < tick.length; i++) x[i]! += tick[i]! * 0.35
  return unit(x)
}
/** Marmorplatte: kurzer, dichter Steinton mit hellem Klick. `f` = tiefster Eigenton */
export function marble(r: Rand, f = 420, ring = 1): F {
  const k = () => between(r, 0.97, 1.03), x = silence(0.16 * ring + 0.05)
  modes(x, [[f * k(), 0.75, 0.085 * ring], [f * 1.63 * k(), 1, 0.07 * ring], [f * 2.41 * k(), 0.85, 0.055 * ring], [f * 3.72 * k(), 0.7, 0.042 * ring], [f * 5.3 * k(), 0.5, 0.03 * ring], [f * 7.9 * k(), 0.35, 0.02 * ring], [f * 11.6 * k(), 0.2, 0.012 * ring]])
  const hit = shape(filter(noise(0.02, r), 'hp', 1800), strike(0.0002, 0.008))
  for (let i = 0; i < hit.length; i++) x[i]! += hit[i]! * 0.8
  return unit(x)
}
/** Espressotasse: Porzellan klirrt auf der Untertasse, der Löffel hüpft nach */
export function cup(r: Rand, hops = 4): F {
  const x = silence(0.75), k = between(r, 0.97, 1.03)
  const china: Mode[] = [[1980 * k, 0.7, 0.16], [2790 * k, 1, 0.2], [4120 * k, 0.75, 0.14], [5630 * k, 0.5, 0.1], [7480 * k, 0.3, 0.06]], spoon: Mode[] = [[3310 * k, 0.6, 0.22], [6050 * k, 0.55, 0.16], [9200 * k, 0.3, 0.1]]
  let at = 0
  for (let i = 0, v = 1; i < hops; i++) { modes(x, i % 2 ? spoon : china, at, 0.4 * v); modes(x, china, at + between(r, 0.008, 0.016), 0.18 * v); at += between(r, 0.075, 0.115) * 0.78 ** i; v *= between(r, 0.5, 0.68) }
  return unit(shape(x, (t) => Math.min(1, t / 0.0008)))
}
/** Warme, goldene Glocke mit leiser Schwebung */
export function bell(midi: number, t60: number, r: Rand, bright = 1): F {
  const f = hz(midi), x = silence(t60 * 1.1)
  const set: [number, number, number][] = [[0.5, 0.18, 1.1], [1, 1, 1], [2, 0.55, 0.72], [3.01, 0.32 * bright, 0.5], [4.17, 0.2 * bright, 0.33], [5.43, 0.15 * bright, 0.22], [6.82, 0.09 * bright, 0.14]]
  for (const [q, a, t] of set) { const w = f * q; modes(x, [[w, a * 0.6, t60 * t], [w * (1 + between(r, 0.0006, 0.0016)), a * 0.4, t60 * t * 0.9]]) }
  return unit(shape(x, (t) => Math.min(1, t / 0.0012)))
}
/** Holzkörper, `f` = tiefster Eigenton */
export function woodHit(r: Rand, f: number, ring = 1, hard = 1): F {
  const k = () => between(r, 0.96, 1.04), x = silence(0.34 * ring + 0.06)
  modes(x, [[f * k(), 1, 0.2 * ring], [f * 1.72 * k(), 0.7, 0.15 * ring], [f * 2.57 * k(), 0.6, 0.11 * ring], [f * 3.9 * k(), 0.42, 0.075 * ring], [f * 6.1 * k(), 0.3 * hard, 0.045 * ring], [f * 9.4 * k(), 0.2 * hard, 0.025 * ring]])
  const hit = shape(filter(filter(noise(0.04, r), 'hp', f * 2), 'lp', 5200 * hard), strike(0.0005, 0.02))
  for (let i = 0; i < hit.length; i++) x[i]! += hit[i]! * 0.7 * hard
  return unit(x)
}
/** Tropfen: eine Luftblase, deren Ton beim Schließen steigt */
export function droplet(r: Rand, f = between(r, 620, 1300), t60 = 0.09): F {
  return unit(sine(t60 * 1.4, (t) => f * (1 + 0.55 * (1 - Math.exp(-t / (t60 * 0.35)))), strike(0.0012, t60)))
}
/** Trockenes Papierschnalzen einer steifen Karte */
export function snap(r: Rand, tone = 1): F {
  const x = silence(0.1), n = 2 + Math.floor(r() * 2)
  let at = 0
  for (let k = 0; k < n; k++) {
    const b = shape(filter(filter(noise(0.03, r), 'hp', 1500 * tone), 'lp', 8200 * tone), strike(0.0004, k === n - 1 ? 0.02 : 0.009)), v = k === n - 1 ? 1 : between(r, 0.35, 0.6), o = Math.round(at * 48000)
    for (let i = 0; i < b.length; i++) x[o + i]! += b[i]! * v
    if (k === n - 1) modes(x, [[between(r, 430, 560) * tone, 0.34, 0.04], [between(r, 980, 1300) * tone, 0.3, 0.028], [between(r, 2000, 2600) * tone, 0.22, 0.016]], at)
    at += between(r, 0.003, 0.008)
  }
  return unit(x)
}
/** Rutschen von Papier auf poliertem Stein */
export function rub(sec: number, r: Rand, from: number, to: number, env: (t: number) => number): F {
  const x = filter(filter(noise(sec, r), 'bp', glide([0, from], [sec, to]), 0.7), 'lp', 7500)
  const grain = unit(filter(filter(noise(sec, r), 'lp', 95), 'lp', 95))
  for (let i = 0; i < x.length; i++) x[i]! *= (0.55 + 0.75 * Math.abs(grain[i]!)) * env(i / 48000)
  return unit(x)
}

// ---------- Fläche, Blech, Stimmen, Vulkan ----------
/** Blechbläser-Akkord: Sägezähne, deren Klang mit dem Druck aufgeht */
export function brass(tape: Tape, midis: readonly number[], at: number, sec: number, r: Rand, peak: number, env: (t: number) => number, open = 7) {
  midis.forEach((m, i) => {
    const pan = midis.length > 1 ? (i / (midis.length - 1) - 0.5) * 0.9 : 0
    for (const cents of [-6, 5]) {
      const f = hz(m) * 2 ** ((cents + between(r, -2, 2)) / 1200)
      const x = saw(sec, (t) => f * (1 - 0.012 * Math.exp(-t / 0.03) + 0.0025 * Math.sin(t * 34 + i) * Math.min(1, t * 2)), r())
      filter(x, 'lp', (t) => Math.min(9000, f * (1.2 + open * env(t) ** 1.4)), 0.8)
      tape.add(shape(x, env), at, (peak * 1.2) / Math.sqrt(midis.length * 2), clamp(pan + cents * 0.03, -1, 1))
    }
  })
}
/** Eine Stimme aus der Runde: Kehlkopfton durch drei Formanten */
export function voice(sec: number, r: Rand, pitch: (t: number) => number, vowel: readonly [Curve, Curve, Curve], env: (t: number) => number): F {
  const vib = between(r, 4.5, 6.5), ph = r() * 6, src = saw(sec, (t) => pitch(t) * (1 + 0.012 * Math.sin(t * vib * 6.28 + ph)), r())
  const air = noise(sec, r)
  for (let i = 0; i < src.length; i++) src[i] = src[i]! + air[i]! * 0.22
  filter(src, 'lp', 2600)
  const x = silence(sec)
  vowel.forEach((f, k) => { const b = filter(copy(src), 'bp', f, [6, 9, 11][k]!); const g = [1, 0.75, 0.4][k]!; for (let i = 0; i < x.length; i++) x[i]! += b[i]! * g })
  return unit(shape(x, env))
}
/** Vulkangrollen: tiefes Rauschen, das in Schüben rollt, dazu Subbass und Lavablasen */
export function rumble(tape: Tape, r: Rand, at: number, sec: number, peak: number, env: (t: number) => number) {
  for (const pan of [-0.6, 0.6]) {
    const x = filter(filter(brown(sec, r), 'lp', glide([0, 900], [sec * 0.3, 420], [sec, 110]), 0.9), 'hp', 32)
    const surge = unit(filter(filter(noise(sec, r), 'lp', 5), 'lp', 7))
    for (let i = 0; i < x.length; i++) x[i]! *= 0.45 + 0.9 * Math.abs(surge[i]!)
    // Etwas Grollen in den Mitten, sonst bleibt es auf dem Handy stumm
    const mid = filter(copy(x), 'bp', 330, 0.6), high = filter(copy(x), 'bp', 720, 0.7)
    unit(x); unit(mid); unit(high)
    for (let i = 0; i < x.length; i++) x[i] = x[i]! + mid[i]! * 1.3 + high[i]! * 0.75
    tape.lay(shape(drive(unit(x), 1.8), env), at, peak * 0.8, pan)
  }
  const wob = between(r, 5, 7)
  tape.lay(sine(sec, (t) => 41 + 5 * Math.sin(t * wob) + 6 * Math.exp(-t * 2), env), at, peak * 0.6)
}
/** Lavabrocken und Knistern */
export function embers(tape: Tape, r: Rand, from: number, to: number, count: number, peak: number) {
  for (let i = 0; i < count; i++) {
    const at = from + (to - from) * r() ** 1.5, v = peak * between(r, 0.25, 1) * (1 - (0.6 * (at - from)) / (to - from)), pan = between(r, -0.8, 0.8)
    if (i % 3 === 0) tape.lay(droplet(r, between(r, 90, 240), between(r, 0.1, 0.2)), at, v, pan)
    else tape.lay(shape(filter(noise(0.05, r), 'bp', between(r, 900, 4200), 1.6), strike(0.0005, between(r, 0.008, 0.03))), at, v * 0.7, pan)
  }
}
/** Windstoß: Rauschband, dessen Farbe wandert */
export const gust = (sec: number, r: Rand, color: Curve, q: Curve, env: (t: number) => number): F => unit(shape(filter(filter(noise(sec, r), 'bp', color, q), 'bp', color, 0.8), env))
