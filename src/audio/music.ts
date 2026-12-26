// Musik: zwei eigene Stücke in d-Moll (6/8). Eine Tarantella für Menü und Finale, eine langsame Siciliana für die Zeit am Tisch.
// Die Töne sind selbst gerechnete Klangproben, geplant wird vorausschauend auf der Audio-Uhr.
import type { Mood } from './audio.ts'
import { type F, type Rand, between, filter, finish, glide, line, noise, randomFor, shape } from './dsp.ts'
import { MOUTHS, accordion, drum, jingles, mandolin, marranzano, skin, slap } from './instruments.ts'

// ---------- Klangproben ----------
/** Vorhandene Tonhöhen je Instrument: Mandoline, Gitarrenbass, Akkordeon. Dazwischen wird leicht umgestimmt */
const KEYS = { m: Array.from({ length: 21 }, (_, i) => 50 + i * 2), b: [38, 41, 44, 47], a: [55, 59, 63, 67, 71, 75, 79] } as const
/** Alles, was die Musik braucht, in der Reihenfolge der Wichtigkeit */
export const SAMPLES: readonly string[] = [...KEYS.m.map((m) => `~m${m}`), ...KEYS.b.map((m) => `~b${m}`), ...KEYS.a.map((m) => `~a${m}`), ...MOUTHS.map((_, i) => `~z${i}`), '~sea', '~dr', '~tk0', '~tk1', '~tt0', '~tt1', '~tj0', '~tj1', '~tj2']

export function renderSample(key: string): F[] {
  const r = randomFor(key), n = Number(key.replace(/\D/g, ''))
  if (key.startsWith('~m')) return finish(mandolin(n, n < 62 ? 2.4 : 1.8, r, { soft: 0.12 }), -22)
  if (key.startsWith('~b')) return finish(mandolin(n, 2.8, r, { soft: 0.7, ring: 1.1, detune: 1.5 }), -21)
  if (key.startsWith('~a')) return finish(accordion(n, 2.8, r), -23)
  if (key.startsWith('~z')) return finish(marranzano(1.2, r, MOUTHS[n]!, { t60: 1.4, body: 0.25 }), -22)
  if (key.startsWith('~tk')) return finish(skin(r, 96 + n * 5), -18)
  if (key.startsWith('~tt')) return finish(slap(r), -22)
  if (key.startsWith('~tj')) return finish(jingles(r, 5 + n, 0.9), -25)
  if (key === '~dr') return finish(drum(r, 54, 0.7, 2.4), -18)
  // Eine Welle, die am Ufer ausläuft
  return finish(shape(filter(filter(noise(9, r), 'lp', glide([0, 240], [3.2, 900], [5, 620], [9, 260]), 0.6), 'hp', 110), line([0, 0], [3, 1], [4.4, 0.62], [9, 0])), -30)
}

// ---------- Komposition ----------
type Note = readonly [midi: number, eighths: number]
type Chord = 'Dm' | 'Gm' | 'A' | 'F' | 'B' | 'C' | 'Es'
interface Bar { tune: readonly Note[]; chords: readonly [Chord, Chord] }
/** Erster Teil: dreht sich um d, mit der neapolitanischen Wendung über es */
const PART_A: readonly Bar[] = [
  { tune: [[69, 1], [74, 1], [73, 1], [74, 1], [77, 1], [76, 1]], chords: ['Dm', 'Dm'] },
  { tune: [[74, 2], [69, 1], [65, 2], [69, 1]], chords: ['Dm', 'Dm'] },
  { tune: [[70, 1], [74, 1], [72, 1], [70, 1], [69, 1], [67, 1]], chords: ['Gm', 'Gm'] },
  { tune: [[69, 5], [65, 1]], chords: ['Dm', 'Dm'] },
  { tune: [[67, 1], [70, 1], [69, 1], [67, 1], [65, 1], [64, 1]], chords: ['Gm', 'C'] },
  { tune: [[65, 2], [67, 1], [69, 2], [74, 1]], chords: ['F', 'Dm'] },
  { tune: [[75, 1], [74, 1], [70, 1], [69, 1], [67, 1], [73, 1]], chords: ['Es', 'A'] },
  { tune: [[74, 5], [0, 1]], chords: ['Dm', 'Dm'] },
]
/** Zweiter Teil: hellt nach F auf und fällt zurück */
const PART_B: readonly Bar[] = [
  { tune: [[72, 1], [77, 1], [76, 1], [77, 1], [81, 1], [79, 1]], chords: ['F', 'F'] },
  { tune: [[77, 2], [72, 1], [69, 2], [72, 1]], chords: ['F', 'F'] },
  { tune: [[74, 1], [77, 1], [74, 1], [76, 1], [74, 1], [72, 1]], chords: ['B', 'C'] },
  { tune: [[69, 5], [72, 1]], chords: ['F', 'F'] },
  { tune: [[74, 1], [79, 1], [77, 1], [74, 1], [72, 1], [70, 1]], chords: ['Gm', 'Gm'] },
  { tune: [[69, 2], [74, 1], [77, 2], [74, 1]], chords: ['Dm', 'Dm'] },
  { tune: [[76, 1], [79, 1], [77, 1], [76, 1], [73, 1], [69, 1]], chords: ['A', 'A'] },
  { tune: [[74, 3], [74, 1], [0, 2]], chords: ['Dm', 'Dm'] },
]
/** Siciliana, erster Teil: wiegender punktierter Schritt, der von Takt zu Takt eine Stufe sinkt und über es und cis heimkehrt */
const SICILIANA_A: readonly Bar[] = [
  { tune: [[69, 1.5], [67, 0.5], [69, 1], [74, 2], [72, 1]], chords: ['Dm', 'Dm'] },
  { tune: [[70, 1.5], [69, 0.5], [70, 1], [67, 2], [0, 1]], chords: ['Gm', 'C'] },
  { tune: [[67, 1.5], [65, 0.5], [67, 1], [72, 2], [70, 1]], chords: ['C', 'F'] },
  { tune: [[69, 1.5], [67, 0.5], [69, 1], [65, 2], [0, 1]], chords: ['F', 'Dm'] },
  { tune: [[74, 1.5], [72, 0.5], [70, 1], [70, 1.5], [69, 0.5], [67, 1]], chords: ['B', 'Gm'] },
  { tune: [[70, 1.5], [74, 0.5], [75, 1], [73, 2], [69, 1]], chords: ['Es', 'A'] },
  { tune: [[74, 1.5], [76, 0.5], [77, 1], [76, 1.5], [74, 0.5], [73, 1]], chords: ['Dm', 'A'] },
  { tune: [[74, 4], [0, 2]], chords: ['Dm', 'Dm'] },
]
/** Siciliana, zweiter Teil: hell in F, dann tief und dunkel zu Ende */
const SICILIANA_B: readonly Bar[] = [
  { tune: [[72, 1.5], [74, 0.5], [72, 1], [69, 2], [65, 1]], chords: ['F', 'F'] },
  { tune: [[74, 1.5], [72, 0.5], [70, 1], [69, 2], [72, 1]], chords: ['B', 'F'] },
  { tune: [[70, 1.5], [69, 0.5], [67, 1], [64, 2], [67, 1]], chords: ['C', 'C'] },
  { tune: [[69, 4], [0, 2]], chords: ['F', 'F'] },
  { tune: [[67, 1.5], [69, 0.5], [70, 1], [74, 2], [70, 1]], chords: ['Gm', 'Gm'] },
  { tune: [[69, 1.5], [70, 0.5], [69, 1], [65, 2], [62, 1]], chords: ['Dm', 'Dm'] },
  { tune: [[67, 1.5], [65, 0.5], [63, 1], [61, 2], [64, 1]], chords: ['Es', 'A'] },
  { tune: [[62, 4], [0, 2]], chords: ['Dm', 'Dm'] },
]
const VOICING: Record<Chord, readonly number[]> = { Dm: [57, 62, 65], Gm: [58, 62, 67], A: [57, 61, 64], F: [57, 60, 65], B: [58, 62, 65], C: [55, 60, 64], Es: [58, 63, 67] }
const ROOTS: Record<Chord, readonly [number, number]> = { Dm: [38, 45], Gm: [43, 38], A: [45, 40], F: [41, 48], B: [46, 41], C: [48, 43], Es: [39, 46] }
/** Zweite Stimme: nächster Akkordton mindestens eine kleine Terz tiefer */
const under = (m: number, c: Chord) => { for (let d = 3; d < 10; d++) if (VOICING[c].some((v) => (v - m + d) % 12 === 0)) return m - d; return m - 12 }

interface PutOptions { midi?: number; pan?: number; hold?: number }
/** Setzt einen Klang: Zeit in Achteln ab Taktanfang, Probe, Lautstärke */
type Put = (at: number, key: string, gain: number, o?: PutOptions) => void
interface Memory { pass: number; part: number; bar: number; length: number }
interface Score {
  /** Sekunden je Achtel */
  eighth: number
  /** Tiefpass über der ganzen Stimmung: weiter weg = dunkler */
  tone: number
  /** So gewählt, dass die Musik auch bei halbem Regler (ein Viertel der Stärke) auf dem Handy trägt */
  level: number
  fadeIn: number
  bar: (n: number, put: Put, r: Rand, mem: Memory) => void
}

/** Mandolinenton. Lange Töne als Tremolo, wenn `trem` (Schläge je Achtel) gesetzt ist */
function sing(put: Put, r: Rand, at: number, midi: number, dur: number, gain: number, pan = 0, trem = 0) {
  if (!midi) return
  if (!trem || dur < 2.5) { put(at, 'm', gain * between(r, 0.88, 1), { midi, pan, hold: dur + 0.6 }); return }
  const n = Math.round(dur * trem)
  for (let i = 0; i < n; i++) {
    const u = i / n, v = i === 0 ? 1 : 0.42 + 0.3 * Math.sin(Math.PI * Math.min(1, u * 1.15))
    put(at + (i / trem) * between(r, 0.992, 1.008), 'm', gain * v * between(r, 0.84, 1), { midi, pan, hold: 1.6 / trem })
  }
}
function melody(put: Put, r: Rand, bar: Bar, gain: number, o: { pan?: number; shift?: number; trem?: number; second?: number; reed?: boolean } = {}) {
  let at = 0
  for (const [m, d] of bar.tune) {
    const acc = at === 0 ? 1.08 : at === 3 ? 1 : 0.86
    if (o.reed) { if (m) put(at, 'a', gain * acc, { midi: m + (o.shift ?? 0), pan: o.pan ?? 0.2, hold: d * 0.94 }) } else sing(put, r, at, m && m + (o.shift ?? 0), d, gain * acc, o.pan ?? -0.2, o.trem)
    if (o.second && m) sing(put, r, at, under(m, bar.chords[at < 3 ? 0 : 1]) + (o.shift ?? 0), d, gain * o.second * acc, 0.35, o.trem)
    at += d
  }
}
/** Gebrochener Akkord, ruhig über den Takt */
function arpeggio(put: Put, r: Rand, bar: Bar, gain: number, skip = 0) {
  for (const h of [0, 1] as const) {
    const c = bar.chords[h], v = VOICING[c]
    put(h * 3, 'b', gain * (h ? 0.7 : 1), { midi: ROOTS[c][h], hold: 3.4 })
    for (const k of [1, 2]) if (r() >= skip) put(h * 3 + k, 'm', gain * between(r, 0.42, 0.56), { midi: v[h ? 3 - k : k]!, pan: 0.35, hold: 2.4 })
  }
}
/** Leiser Akkordeonakkord unter einem ganzen oder halben Takt */
function pad(put: Put, r: Rand, bar: Bar, gain: number) {
  const same = bar.chords[0] === bar.chords[1]
  for (const h of same ? [0] : [0, 1]) VOICING[bar.chords[h as 0 | 1]].forEach((m, i) => put(h * 3 + between(r, 0, 0.06), 'a', gain * (i ? 0.8 : 1), { midi: m, pan: i === 1 ? 0.2 : 0.35, hold: same ? 5.7 : 2.8 }))
}
function sea(put: Put, r: Rand, n: number, every: number, gain: number) { if (n % every === 0 && r() < 0.85) put(between(r, 0, 4), 'sea', gain * between(r, 0.7, 1), { pan: r() < 0.5 ? -0.35 : 0.35 }) }

const SCORES: Record<Exclude<Mood, 'aus'>, Score> = {
  // Ruhig: Mandoline singt, der Marranzano atmet dazwischen
  menue: {
    eighth: 0.3, tone: 5200, level: 1.35, fadeIn: 0.5,
    bar(n, put, r, mem) {
      const k = n % 36
      if (k === 0) mem.pass++
      sea(put, r, n, 4, 0.5)
      const twang = (at: number, z: number, g = 0.3) => put(at, `z${z}`, g * between(r, 0.8, 1), { pan: -0.1 })
      if (k < 2) { arpeggio(put, r, PART_A[0]!, 0.42); if (k === 1) twang(3, 3); return }
      if (k < 10) { const b = PART_A[k - 2]!; arpeggio(put, r, b, 0.4, 0.12); melody(put, r, b, 0.62, { trem: 4 }); return }
      if (k < 12) { twang(0, k === 10 ? 1 : 0, 0.42); twang(3, 4, 0.26); if (k === 11) twang(4.5, 2, 0.3); put(0, 'b', 0.36, { midi: 38, hold: 6 }); return }
      if (k < 20) { const b = PART_B[k - 12]!; arpeggio(put, r, b, 0.42, 0.08); pad(put, r, b, 0.17); melody(put, r, b, 0.6, { trem: 4, second: mem.pass % 2 ? 0 : 0.5 }); return }
      if (k < 22) { arpeggio(put, r, PART_A[7]!, 0.36, 0.3); twang(k === 20 ? 0 : 3, k === 20 ? 5 : 3, 0.34); return }
      if (k < 30) { const b = PART_A[k - 22]!; arpeggio(put, r, b, 0.36, 0.25); pad(put, r, b, 0.14); melody(put, r, b, 0.6, { shift: mem.pass % 2 ? -12 : 0, trem: 4, second: mem.pass % 2 ? 0 : 0.42 }); return }
      // Durchatmen, nur das Meer und ein paar Töne
      if (k === 30 || k === 33) put(0, 'sea', 0.5, { pan: 0.35 })
      if (k === 31) put(0, 'b', 0.36, { midi: 38, hold: 6 })
      if (k === 32) twang(0, 1, 0.3)
      if (k === 34) sing(put, r, 0, 69, 3, 0.36, 0.2)
    },
  },
  // Am Tisch: eine langsame Siciliana, wie aus dem Hinterzimmer. Zwischen den Teilen lange Ruhe, die mit der Zeit länger wird
  tisch: {
    eighth: 0.42, tone: 3400, level: 1.2, fadeIn: 0.8,
    bar(n, put, r, mem) {
      // Teile: 0 Vorspiel · 1 Mandoline allein · 3 zweiter Teil · 5 Akkordeon singt, Mandoline antwortet · 2, 4, 6 Ruhe
      if (n === 0) Object.assign(mem, { part: 0, bar: 0, length: 2, pass: 0 })
      else if (++mem.bar >= mem.length) {
        mem.bar = 0; mem.part = mem.part === 6 ? 1 : mem.part + 1
        if (mem.part === 1) mem.pass++
        mem.length = mem.part % 2 ? 8 : 3 + mem.part / 2 + Math.floor(r() * 3) + Math.min(4, mem.pass)
      }
      const k = mem.bar
      if (mem.part === 0) { arpeggio(put, r, SICILIANA_A[0]!, 0.3, k ? 0.5 : 0); return }
      if (mem.part % 2 === 0) {
        // Ruhe: ein Bass klingt aus, durchs Fenster kommt das Meer, ab und zu ein einzelner Ton oder der Marranzano
        if (k === 1 || (k > 1 && k % 3 === 1)) put(between(r, 0, 2), 'sea', between(r, 0.2, 0.3), { pan: -0.35 })
        if (k === 0) put(0, 'b', 0.3, { midi: 38, hold: 9 })
        else if (k === mem.length - 1) { put(0, 'b', 0.26, { midi: 45, hold: 5 }); put(3, 'b', 0.2, { midi: 40, hold: 3 }) }
        else if (r() < 0.22) put(between(r, 0, 3), `z${[1, 3, 4][Math.floor(r() * 3)]}`, 0.16, { pan: -0.35 })
        else if (r() < 0.25) { const m = [69, 74, 77, 81][Math.floor(r() * 4)]!; put(0, 'm', 0.24, { midi: m, pan: 0.35, hold: 5 }); if (r() < 0.5) put(1.5, 'm', 0.17, { midi: m - 5, pan: 0.35, hold: 5 }) }
        return
      }
      const b = (mem.part === 3 ? SICILIANA_B : SICILIANA_A)[k]!, reed = mem.part === 5
      arpeggio(put, r, b, reed ? 0.26 : 0.32, reed ? 0.4 : 0.3)
      if (reed) {
        melody(put, r, b, 0.34, { reed: true, pan: 0 })
        // In die Pausen setzt die Mandoline einen hohen Akkordton
        if (b.tune.at(-1)![0] === 0 || k === 5) put(4.5, 'm', 0.26, { midi: VOICING[b.chords[1]][2]! + 12, pan: -0.35, hold: 3 })
        return
      }
      // Jeder zweite Durchgang eine Oktave tiefer; lange Töne beben manchmal leise nach
      const shift = mem.part === 1 && mem.pass % 2 === 0 ? -12 : 0
      const quiver = r() < 0.35
      melody(put, r, b, (shift ? 0.52 : 0.46) * (quiver && b.tune.length === 2 ? 0.6 : 1), { shift, pan: -0.2, trem: quiver ? 5 : 0 })
      if (mem.part === 3) pad(put, r, b, 0.1)
    },
  },
  // Spannung: Puls im Bauch, der Marranzano treibt, eine Mandoline zittert auf d und es
  spannung: {
    eighth: 0.205, tone: 6000, level: 1.3, fadeIn: 0.25,
    bar(n, put, r) {
      const grow = Math.min(1, 0.55 + n * 0.07), dark = n % 8 >= 6
      put(0, 'dr', 0.62 * grow); put(1, 'dr', 0.3 * grow); put(3, 'dr', 0.42 * grow)
      const pattern = [[[0, 0], [2, 4], [3, 3], [5, 4]], [[0, 1], [3, 2]], [[0, 0], [2, 4], [3, 5]], [[0, 3], [1.5, 4], [3, 1], [5, 4]]][n % 4]!
      for (const [at, z] of pattern) put(at!, `z${z}`, (at === 0 ? 0.62 : 0.42) * grow * between(r, 0.85, 1), { pan: at! % 2 ? 0.35 : -0.1 })
      put(0, 'b', 0.42 * grow, { midi: dark ? 39 : 38, hold: 5 })
      if (n > 1) for (let i = 0; i < 6; i++) put(i, `tj${i % 3}`, (i % 3 === 2 ? 0.26 : 0.12) * grow, { pan: 0.35 })
      const k = n % 8
      if (k >= 4) for (let i = 0; i < 12; i++) put(i / 2, 'm', (0.12 + 0.2 * ((k - 4 + i / 12) / 4)) * between(r, 0.8, 1), { midi: (dark ? 75 : 74) - (i % 2 ? 5 : 0), pan: -0.35, hold: 0.8 })
      if (k === 7) for (let i = 0; i < 6; i++) put(3 + i / 2, `tt${i % 2}`, 0.18 + i * 0.05, { pan: 0.2 })
    },
  },
  // Volle Tarantella
  finale: {
    eighth: 0.139, tone: 16000, level: 0.95, fadeIn: 0.12,
    bar(n, put, r) {
      const form = [PART_A, PART_A, PART_B, PART_B, null, PART_A, PART_B] as const
      // Acht Takte je Abschnitt, das Zwischenspiel hat vier
      let k = n % 52, s = 0
      while (k >= (form[s] ? 8 : 4)) { k -= form[s] ? 8 : 4; s++ }
      const part = form[s], fill = part ? k === 7 : k === 3
      const hit = (at: number, key: string, g: number, pan = 0) => put(at, key, g * between(r, 0.86, 1), { pan })
      for (const h of [0, 3]) {
        hit(h, `tk${h ? 1 : 0}`, h ? 0.5 : 0.66); hit(h, `tj${h ? 1 : 0}`, 0.5, 0.2)
        hit(h + 1, 'tj2', 0.24, 0.2)
        if (!fill || h === 0) { hit(h + 2, 'tt0', 0.36, 0.2); hit(h + 2, 'tj1', 0.36, 0.2) }
      }
      if (fill) for (let i = 0; i < 6; i++) { hit(3 + i / 2, `tt${i % 2}`, 0.26 + i * 0.05, i % 2 ? 0.35 : -0.1); hit(3 + i / 2, `tj${i % 3}`, 0.2 + i * 0.04, 0.2) }
      if (k === 0) hit(0, 'dr', 0.6)
      if (!part) {
        // Nur Trommel und Maultrommel, dann holt die Mandoline Schwung
        const z = [[0, 1], [3, 0]] as const
        for (const [at, m] of z) hit(at, `z${k % 2 ? m + 2 : m}`, 0.72, -0.1)
        hit(1.5, 'z4', 0.4, -0.1); hit(4.5, 'z4', 0.4, -0.1)
        put(0, 'b', 0.55, { midi: 38, hold: 5 })
        if (k === 3) [69, 71, 73, 74, 76, 77].forEach((m, i) => put(3 + i / 2, 'm', 0.4 + i * 0.05, { midi: m, pan: -0.2, hold: 0.8 }))
        return
      }
      // Die Runde kommt in Fahrt: erster Teil schlank, dann Akkordeon, nach dem Zwischenspiel alle
      const bar = part[k]!, full = s >= 5
      for (const h of [0, 1] as const) {
        const c = bar.chords[h]
        put(h * 3, 'b', 0.62, { midi: ROOTS[c][h], hold: 1.9 })
        for (const m of VOICING[c]) put(h * 3 + 2 + between(r, 0, 0.05), 'm', 0.26, { midi: m, pan: 0.35, hold: 0.7 })
        if (s !== 0) for (const m of VOICING[c]) for (const o of [1, 2]) put(h * 3 + o, 'a', o === 2 ? 0.2 : 0.11, { midi: m, pan: 0.35, hold: 0.55 })
      }
      if (k % 2 === 0) hit(0, `z${[1, 0, 3, 5][k >> 1]!}`, 0.34, -0.1)
      melody(put, r, bar, s === 0 ? 0.68 : 0.8, { trem: 2, second: s === 0 ? 0 : 0.55 })
      if (s === 3 || full) melody(put, r, bar, full ? 0.4 : 0.28, { reed: true, pan: 0.2 })
      if (s === 5) melody(put, r, bar, 0.26, { shift: 12, pan: 0.2 })
    },
  },
}

// ---------- Spielen ----------
const PANS = [-0.35, -0.1, 0, 0.2, 0.35]
interface Group { mood: Mood; out: GainNode; nodes: AudioNode[]; pans: GainNode[]; next: number; n: number; mem: Memory; live: Set<AudioBufferSourceNode> }

/** Spielt die Stimmungen. Arbeitet mit jeder Audio-Uhr, auch ohne Ton (OfflineAudioContext) */
export class Band {
  mood: Mood = 'aus'
  private group: Group | null = null
  private ctx: BaseAudioContext
  private out: AudioNode
  private get: (key: string) => AudioBuffer | undefined
  private r: Rand
  constructor(ctx: BaseAudioContext, out: AudioNode, get: (key: string) => AudioBuffer | undefined, r: Rand) { this.ctx = ctx; this.out = out; this.get = get; this.r = r }

  /** Wechselt die Stimmung: alte ausblenden, neue ab `now` weich einsetzen */
  to(mood: Mood, now: number) {
    if (mood === this.mood) return
    this.mood = mood
    const old = this.group
    this.group = null
    if (old) {
      const slow = mood === 'finale' || mood === 'spannung' ? 0.16 : 0.45
      old.out.gain.cancelScheduledValues(now)
      old.out.gain.setTargetAtTime(0, now, slow)
      for (const s of old.live) s.stop(now + slow * 8)
      this.release(old)
    }
    if (mood === 'aus') return
    const { ctx } = this, k = SCORES[mood]
    const out = ctx.createGain(), tone = ctx.createBiquadFilter()
    out.gain.setValueAtTime(0, now)
    out.gain.setTargetAtTime(k.level, now, k.fadeIn)
    tone.type = 'lowpass'; tone.frequency.value = k.tone; tone.Q.value = 0.5
    out.connect(tone).connect(this.out)
    const nodes: AudioNode[] = [out, tone]
    const pans = PANS.map((p) => { const g = ctx.createGain(), node = ctx.createStereoPanner(); node.pan.value = p; g.connect(node).connect(out); nodes.push(g, node); return g })
    this.group = { mood, out, nodes, pans, next: now + (old ? 0.35 : 0.12), n: 0, mem: { pass: 0, part: 0, bar: 0, length: 0 }, live: new Set() }
  }
  /** Löst eine abgewählte Stimmung vom Pult, sobald ihr letzter Ton verklungen ist */
  private release(g: Group) { if (g !== this.group && !g.live.size) for (const n of g.nodes) n.disconnect() }
  /** Plant alle Takte, die vor `until` beginnen */
  advance(now: number, until: number) {
    const g = this.group
    if (!g || g.mood === 'aus') return
    const k = SCORES[g.mood]
    // Nach einer Unterbrechung nicht alles Versäumte auf einmal nachholen
    if (g.next < now) g.next = now + 0.06
    while (g.next < until) {
      const start = g.next
      k.bar(g.n++, (at, key, gain, o) => this.note(g, start + at * k.eighth, key, gain, k.eighth, o), this.r, g.mem)
      g.next += k.eighth * 6
    }
  }
  private note(g: Group, at: number, key: string, gain: number, eighth: number, o: PutOptions = {}) {
    let name = `~${key}`, rate = 1
    if (o.midi !== undefined) {
      const m = o.midi, near = (KEYS[key as keyof typeof KEYS] as readonly number[]).reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a))
      name += near
      rate = 2 ** ((m - near) / 12)
    }
    const buffer = this.get(name)
    if (!buffer) return
    const { ctx, r } = this, src = ctx.createBufferSource(), amp = ctx.createGain()
    // Hände sind keine Maschinen
    const t = Math.max(0, at + between(r, -0.004, 0.005))
    src.buffer = buffer
    src.playbackRate.value = rate * between(r, 0.9988, 1.0012)
    amp.gain.value = gain
    src.start(t)
    if (o.hold !== undefined) {
      const end = t + o.hold * eighth
      if (end < t + buffer.duration / rate) { const soft = key === 'a' ? 0.06 : 0.035; amp.gain.setValueAtTime(gain, end); amp.gain.setTargetAtTime(0, end, soft); src.stop(end + soft * 8) }
    }
    const pan = o.pan ?? 0
    let slot = 0
    PANS.forEach((p, i) => { if (Math.abs(p - pan) < Math.abs(PANS[slot]! - pan)) slot = i })
    src.connect(amp).connect(g.pans[slot]!)
    g.live.add(src)
    src.onended = () => { g.live.delete(src); src.disconnect(); amp.disconnect(); this.release(g) }
  }
}
