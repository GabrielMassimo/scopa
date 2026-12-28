// Musik am Hafen von Palermo: eine eigene Barcarola im 6/8. g-Moll, ein Mittelteil in B-Dur und ein Lied in G-Dur, das sich am Ende nach Moll eintrübt.
// Leitgedanke ist die Welle: Die Melodie hebt sich in immer weiteren Sprüngen (Quinte, Tritonus, Sexte) und sinkt schrittweise zurück.
// Dazu gehört der Hafen selbst: Wasser am Kai, ein knarrendes Tau, ein Fall am Mast, ganz selten ein Nebelhorn.
import type { Mood } from './audio.ts'
import { type F, type Rand, Tape, between, filter, finish, line, randomFor, shape } from './dsp.ts'
import { bubbles, foghorn, guitar, halyard, rope, shipBell, spray } from './harbour.ts'
import { type Bar, type Put, ROOTS, type Score, VOICING, melody, pad, sing } from './music.ts'

// ---------- Klangproben ----------
export const GUITAR = [43, 47, 51, 55, 59, 63, 67] as const
const WAVES = 3
/** Was die Barcarola zusätzlich zu den Proben des Cafés braucht */
export const HARBOUR_SAMPLES: readonly string[] = [...GUITAR.map((m) => `~g${m}`), ...Array.from({ length: WAVES }, (_, i) => `~w${i}`), '~r0', '~r1', '~h0', '~h1', '~o0', '~n0']
export function renderHarbourSample(key: string): F[] {
  const r = randomFor(key), n = Number(key.slice(2))
  switch (key[1]) {
    case 'g': return finish(guitar(n, 2.2, r), -22)
    case 'w': return finish(lapping(r, n), -30)
    case 'r': return finish(rope(between(r, 0.8, 1.15), r), -31)
    case 'h': return finish(halyard(r), -30)
    // Weit draußen: Glocke und Horn kommen dunkel und mit viel Luft an
    case 'o': return finish(new Tape(2.6).lay(shipBell(79, 1.6, r), 0, 0.5).hall(0.5, 2.2, 2400, 0.04).l, -30)
    default: return finish(new Tape(4.4).lay(foghorn(43, 2.3, r), 0, 0.5).hall(0.6, 2.8, 900, 0.06).l, -29)
  }
}
/** Wasser schwappt an die Kaimauer: ein, zwei weiche Schübe, dazwischen gluckst es unter den Steinen */
function lapping(r: Rand, n: number): F {
  const sec = 4.6, at = [1.1, 0.8, 1.4][n]!, again = at + [1.5, 1.9, 1.2][n]!
  const swell = line([0, 0], [at, 1], [at + 0.7, 0.3], [again, [0.7, 0.5, 0.85][n]!], [again + 0.8, 0.2], [sec, 0])
  const x = filter(spray(sec, r, (t) => 420 + 700 * swell(t), swell, 0.45), 'lp', 2400), y = shape(filter(bubbles(sec, r, (t) => 3 + 26 * swell(t - 0.35), 230, 1050), 'lp', 1500), line([0, 0], [at, 0.7], [again + 0.6, 1], [sec, 0]))
  for (let i = 0; i < x.length; i++) x[i]! += y[i]! * 0.42
  return x
}

// ---------- Komposition ----------
/** Erster Teil: Die Dünung hebt und senkt sich, am Ende die Wendung über as nach fis */
const DUENUNG: readonly Bar[] = [
  { tune: [[67, 2], [74, 1], [74, 2], [72, 1]], chords: ['Gm', 'Gm'] },
  { tune: [[70, 2], [72, 1], [69, 3]], chords: ['Gm', 'D'] },
  { tune: [[69, 2], [75, 1], [75, 2], [74, 1]], chords: ['D', 'D'] },
  { tune: [[72, 2], [74, 1], [70, 3]], chords: ['Cm', 'Gm'] },
  { tune: [[70, 2], [79, 1], [79, 2], [77, 1]], chords: ['Es', 'Es'] },
  { tune: [[75, 2], [77, 1], [74, 3]], chords: ['F', 'B'] },
  { tune: [[72, 1], [75, 1], [80, 1], [78, 2], [74, 1]], chords: ['As', 'D'] },
  { tune: [[79, 5], [0, 1]], chords: ['Gm', 'Gm'] },
]
/** Zweiter Teil: hinaus aufs Wasser, hell und in Dreiklängen, dann zieht es zurück auf die Dominante */
const HINAUS: readonly Bar[] = [
  { tune: [[77, 2], [74, 1], [70, 2], [74, 1]], chords: ['B', 'B'] },
  { tune: [[79, 2], [77, 1], [75, 3]], chords: ['Es', 'Es'] },
  { tune: [[75, 2], [72, 1], [69, 2], [72, 1]], chords: ['F', 'F'] },
  { tune: [[74, 2], [75, 1], [77, 3]], chords: ['B', 'B'] },
  { tune: [[79, 2], [74, 1], [70, 2], [74, 1]], chords: ['Gm', 'Gm'] },
  { tune: [[75, 1], [77, 1], [79, 1], [75, 2], [72, 1]], chords: ['Cm', 'Cm'] },
  { tune: [[74, 1], [78, 1], [81, 1], [79, 1], [78, 1], [75, 1]], chords: ['D', 'D'] },
  { tune: [[74, 5], [0, 1]], chords: ['D', 'D'] },
]
/** Drittes Lied: dieselbe Welle in G-Dur, wie von einem Boot herüber. Erst im siebten Takt fällt ein Schatten darauf */
const LICHTER: readonly Bar[] = [
  { tune: [[67, 2], [74, 1], [76, 2], [74, 1]], chords: ['G', 'C'] },
  { tune: [[71, 2], [69, 1], [67, 3]], chords: ['G', 'G'] },
  { tune: [[69, 2], [76, 1], [78, 2], [76, 1]], chords: ['Am', 'D'] },
  { tune: [[74, 2], [72, 1], [71, 3]], chords: ['G', 'G'] },
  { tune: [[72, 2], [79, 1], [81, 2], [79, 1]], chords: ['C', 'Am'] },
  { tune: [[78, 2], [76, 1], [74, 3]], chords: ['D', 'D'] },
  { tune: [[76, 2], [79, 1], [75, 2], [74, 1]], chords: ['C', 'Cm'] },
  { tune: [[71, 3], [67, 1], [0, 2]], chords: ['G', 'G'] },
]
/** Der Übergang ins Licht: aus dem d der Dominante steigt der Durdreiklang */
const HEBUNG: readonly Bar[] = [{ tune: [[62, 1], [66, 1], [69, 1], [74, 3]], chords: ['D', 'D'] }, { tune: [[72, 2], [71, 1], [69, 3]], chords: ['D', 'D'] }]
const STILL: Bar = { tune: [[0, 6]], chords: ['Gm', 'Gm'] }

/** Wiegende Gitarre: Bass, dann läuft der Akkord hinauf und wieder herunter wie der Kahn auf der Welle */
function rock(put: Put, r: Rand, bar: Bar, gain: number, skip = 0) {
  const [a, b] = bar.chords, same = a === b, v = VOICING[a], w = VOICING[b]
  put(0, 'b', gain, { midi: ROOTS[a][0], hold: same ? 5.4 : 3.2 })
  if (!same) put(3, 'b', gain * 0.8, { midi: ROOTS[b][0], hold: 3 })
  const up: readonly (readonly [number, number, number])[] = same ? [[1, v[0]!, 0.62], [2, v[1]!, 0.66], [3, v[2]!, 0.8], [4, v[1]!, 0.56], [5, v[0]!, 0.5]] : [[1, v[1]!, 0.62], [2, v[2]!, 0.66], [4, w[1]!, 0.6], [5, w[2]!, 0.56]]
  for (const [at, midi, g] of up) if (at === 3 || r() >= skip) put(at + between(r, 0, 0.03), 'g', gain * g * between(r, 0.85, 1), { midi, pan: 0.35, hold: 3 })
}
/** Der Hafen: Wasser am Kai, selten ein Tau oder ein Fall am Mast */
function quay(put: Put, r: Rand, n: number, every: number, water: number) {
  if (n % every === 0) put(between(r, 0, every * 2), `w${Math.floor(r() * WAVES)}`, water * between(r, 0.65, 1), { pan: (n / every) % 2 ? 0.35 : -0.35, rate: between(r, 0.84, 1.12) })
  if (r() < 0.05 * every) put(between(r, 0, 5), `r${r() < 0.5 ? 0 : 1}`, water * between(r, 0.4, 0.7), { pan: -0.35, rate: between(r, 0.85, 1.15) })
  if (r() < 0.06 * every) for (let i = 0, at = between(r, 0, 2), k = 2 + Math.floor(r() * 3), g = between(r, 0.2, 0.34); i < k; i++) { put(at, `h${i % 2}`, water * g * 0.86 ** i, { pan: 0.35 }); at += between(r, 0.7, 1.5) }
}
/** Antwort in den langen Tönen: drei Töne des Akkords, hoch und leise */
function answer(put: Put, r: Rand, bar: Bar, gain: number, key = 'm') { VOICING[bar.chords[1]].forEach((m, i) => put(4 + i * 0.5, key, gain * (0.8 + i * 0.1) * between(r, 0.9, 1), { midi: m + 12, pan: -0.35, hold: 2.4 })) }
const rests = (b: Bar) => b.tune.at(-1)![0] === 0 || b.tune.at(-1)![1] >= 3

export const BARCAROLA: Pick<Record<Mood, Score>, 'menue' | 'tisch'> = {
  // Im Menü: die ganze Barcarola, Mandoline und Akkordeon wechseln sich ab
  menue: {
    eighth: 0.32, tone: 5200, level: 1.35, fadeIn: 0.6,
    bar(n, put, r, mem) {
      const k = n % 46
      if (k === 0) mem.pass++
      const odd = mem.pass % 2 === 0
      quay(put, r, n, 2, 0.62)
      if (k < 2) { rock(put, r, STILL, 0.42, k ? 0.2 : 0); return }
      if (k < 10) { const b = DUENUNG[k - 2]!; rock(put, r, b, 0.4, 0.1); melody(put, r, b, 0.6, { trem: 4 }); return }
      if (k < 12) { rock(put, r, STILL, 0.36, 0.25); if (k === 10) put(1, 'o0', 0.3, { pan: 0.35 }); else answer(put, r, STILL, 0.3); return }
      if (k < 20) { const b = HINAUS[k - 12]!; rock(put, r, b, 0.42, 0.08); pad(put, r, b, 0.15); melody(put, r, b, 0.56, { trem: 4, second: odd ? 0 : 0.5 }); return }
      if (k < 28) {
        // Jetzt singt das Akkordeon, die Mandoline tupft in die langen Töne
        const b = DUENUNG[k - 20]!; rock(put, r, b, 0.4, 0.15)
        if (odd) melody(put, r, b, 0.6, { shift: -12, trem: 4 }); else melody(put, r, b, 0.42, { reed: true, pan: 0 })
        if (rests(b)) answer(put, r, b, 0.3)
        return
      }
      if (k < 30) { const b = HEBUNG[k - 28]!; rock(put, r, b, 0.36, 0.2); melody(put, r, b, 0.5); return }
      if (k < 38) { const b = LICHTER[k - 30]!; rock(put, r, b, 0.42, 0.05); pad(put, r, b, odd ? 0.1 : 0.16); melody(put, r, b, 0.58, { trem: 4, second: 0.45 }); if (odd) melody(put, r, b, 0.24, { reed: true, pan: 0.2 }); return }
      // Durchatmen: nur der Hafen, ein ausklingender Bass und ein paar Töne
      if (k === 38 || k === 42) put(0, 'b', 0.36, { midi: 43, hold: 8 })
      if (k === 40) { if (mem.pass % 3 === 2) put(0, 'n0', 0.3, { pan: -0.35 }); else put(2, 'o0', 0.26, { pan: 0.35 }) }
      if (k === 43) sing(put, r, 0, 74, 3, 0.3, 0.2)
      if (k === 44) answer(put, r, STILL, 0.26, 'g')
    },
  },
  // Am Tisch: dieselbe Musik langsamer und wie vom Nachbarboot, dazwischen gehört der Abend dem Wasser. Die Pausen werden mit der Zeit länger
  tisch: {
    eighth: 0.43, tone: 3400, level: 1.2, fadeIn: 0.9,
    bar(n, put, r, mem) {
      // Teile: 0 Vorspiel · 1 Mandoline allein · 3 Akkordeon mit dem Lied in Dur · 5 zweiter Teil, Mandoline mit Akkordeon darunter · 2, 4, 6 Ruhe
      if (n === 0) Object.assign(mem, { part: 0, bar: 0, length: 2, pass: 0 })
      else if (++mem.bar >= mem.length) {
        mem.bar = 0; mem.part = mem.part === 6 ? 1 : mem.part + 1
        if (mem.part === 1) mem.pass++
        mem.length = mem.part % 2 ? 8 : 3 + mem.part / 2 + Math.floor(r() * 3) + Math.min(4, mem.pass)
      }
      const k = mem.bar
      quay(put, r, n, 1, 0.42)
      if (mem.part === 0) { rock(put, r, STILL, 0.3, k ? 0.4 : 0); return }
      if (mem.part % 2 === 0) {
        if (k === 0) put(0, 'b', 0.3, { midi: 43, hold: 9 })
        else if (k === mem.length - 1) { put(0, 'b', 0.26, { midi: mem.part === 2 ? 38 : 43, hold: 5 }); put(3, 'g', 0.2, { midi: 57, hold: 3 }) }
        // Ganz selten ruft weit draußen ein Schiff
        else if (k === 2 && mem.part === 4 && mem.pass % 2 === 1) put(between(r, 0, 2), 'n0', 0.22, { pan: -0.35 })
        else if (r() < 0.12) put(between(r, 0, 3), 'o0', 0.16, { pan: 0.35 })
        else if (r() < 0.3) { const m = [67, 70, 74, 79][Math.floor(r() * 4)]!; put(0, 'g', 0.28, { midi: m - 12, pan: 0.35, hold: 5 }); if (r() < 0.6) put(1.5, 'm', 0.2, { midi: m, pan: 0.35, hold: 5 }) }
        return
      }
      const b = [DUENUNG, LICHTER, HINAUS][mem.part >> 1]![k]!, reed = mem.part === 3
      rock(put, r, b, reed ? 0.28 : 0.32, reed ? 0.3 : 0.25)
      if (reed) { melody(put, r, b, 0.34, { reed: true, pan: 0 }); if (rests(b) && r() < 0.6) answer(put, r, b, 0.2); return }
      // Jeder zweite Durchgang eine Oktave tiefer; lange Töne beben manchmal leise nach
      const shift = mem.part === 1 && mem.pass % 2 === 0 ? -12 : 0, quiver = r() < 0.35
      melody(put, r, b, shift ? 0.52 : 0.46, { shift, pan: -0.2, trem: quiver ? 5 : 0 })
      if (mem.part === 5) pad(put, r, b, 0.1)
    },
  },
}
