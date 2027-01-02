// Musik am Hafen von Palermo: eine eigene Barcarola im 6/8. g-Moll, ein Mittelteil in B-Dur und ein Lied in G-Dur, das sich am Ende nach Moll eintrübt.
// Leitgedanke ist die Welle: Die Melodie hebt sich in immer weiteren Sprüngen (Quinte, Tritonus, Sexte) und sinkt schrittweise zurück.
// Zum Auszählen liegt dieselbe Welle tief und abgestoppt auf der Dominante, nach dem Sieg wird aus dem Lied in G-Dur ein Fest auf dem Wasser.
// Dazu gehört der Hafen selbst: Wasser am Kai, Möwen, ein knarrendes Tau, ein Fall am Mast, selten die Glocke der Stadt, ein Kutter oder ein Nebelhorn.
import type { Mood } from './audio.ts'
import { type F, type Rand, Tape, between, filter, finish, line, randomFor, shape } from './dsp.ts'
import { across, bubbles, churchBell, clop, foghorn, guitar, gull, halyard, hull, putt, rope, shipBell, spray, stopped } from './harbour.ts'
import { type Bar, type Memory, type Put, ROOTS, SAMPLES, type Score, VOICING, melody, pad, sing } from './music.ts'

// ---------- Klangproben ----------
export const GUITAR = [55, 59, 63, 67] as const
/** Abgestoppte Gitarre */
export const STOPPED = [38, 44, 50, 56, 62, 68] as const
const WAVES = 3
const some = (key: string, n: number) => Array.from({ length: n }, (_, i) => `~${key}${i}`)
/** Was es nur am Hafen gibt, in der Reihenfolge der Wichtigkeit: erst die Gitarren, dann was ihn sofort erkennen lässt, das Seltene zuletzt */
export const HARBOUR_SAMPLES: readonly string[] = [...GUITAR.map((m) => `~g${m}`), ...STOPPED.map((m) => `~d${m}`), '~k0', ...some('l', 2), ...some('v', 3), ...some('w', WAVES), '~r0', '~r1', '~h0', '~h1', '~o0', ...some('p', 2), '~c0', '~n0']
/** Vom Café leiht sich der Hafen Mandoline, Bass, Akkordeon und Tamburello. Maultrommel und Brandung bleiben dort */
export const BORROWED: readonly string[] = SAMPLES.filter((k) => !/^~(z|sea)/.test(k))
/** Die drei Rufe der Möwen: ein langer Klageruf mit Antwort, das Lachen, zwei kurze und ein langer. Alle gipfeln auf Tönen von g-Moll */
const CRIES: readonly [sec: number, tone: number, cries: readonly (readonly [number, number, number, number])[]][] = [
  [2, 2900, [[0, 0.62, 86, 1], [0.86, 0.5, 84, 0.6]]],
  [2, 2500, [[0, 0.24, 82, 0.55], [0.27, 0.2, 84, 0.8], [0.5, 0.19, 86, 1], [0.72, 0.19, 86, 0.9], [0.95, 0.2, 84, 0.7], [1.2, 0.24, 82, 0.5]]],
  [2, 2100, [[0, 0.17, 82, 0.6], [0.3, 0.17, 82, 0.7], [0.68, 0.7, 84, 1]]],
]
export function renderHarbourSample(key: string): F[] {
  const r = randomFor(key), n = Number(key.slice(2))
  switch (key[1]) {
    case 'g': return finish(guitar(n, 2.2, r), -22)
    case 'w': return finish(lapping(r, n), -30)
    case 'r': return finish(rope(between(r, 0.8, 1.15), r), -31)
    case 'h': return finish(halyard(r), -30)
    case 'd': return finish(stopped(n, r), -21)
    case 'k': return finish(hull(r), -19)
    case 'l': return finish(clop(r), -28)
    case 'p': return finish(putt(r, n ? 0.6 : 1), -27)
    case 'v': { const [sec, tone, cries] = CRIES[n]!; return finish(across(gull(1.5, r, cries), sec, tone, 0.2, r), -30) }
    case 'c': return finish(across(churchBell(55, 6, 3.4, r), 3.4, 1700, 0.28, r), -30)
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
/** Auszählen: der erste Teil noch einmal, eine Quarte tiefer auf der Dominante. Quinte, Tritonus, Sexte, dann die Wendung über as nach fis, und der achte Takt hält den Atem an */
const EBBE: readonly Bar[] = [
  { tune: [[50, 2], [57, 1], [57, 2], [55, 1]], chords: ['D', 'D'] },
  { tune: [[54, 2], [55, 1], [51, 3]], chords: ['D', 'Es'] },
  { tune: [[51, 2], [57, 1], [57, 2], [55, 1]], chords: ['Es', 'D'] },
  { tune: [[55, 2], [57, 1], [54, 3]], chords: ['Gm', 'D'] },
  { tune: [[54, 2], [62, 1], [62, 2], [60, 1]], chords: ['D', 'D'] },
  { tune: [[58, 2], [60, 1], [57, 3]], chords: ['Gm', 'D'] },
  { tune: [[60, 1], [63, 1], [68, 1], [66, 2], [62, 1]], chords: ['As', 'D'] },
  { tune: [[62, 1], [0, 5]], chords: ['D', 'D'] },
]

// Das Fest: G-Dur. Die Strophe nimmt das Lied vom Boot auf, der Kehrreim singt in ruhigen Schritten darüber hinweg
/** Strophe, erste Hälfte: geht hinaus bis zur Dominante */
const HINUEBER: readonly Bar[] = [
  { tune: [[67, 2], [74, 1], [76, 2], [74, 1]], chords: ['G', 'C'] },
  { tune: [[71, 1], [72, 1], [71, 1], [67, 3]], chords: ['G', 'G'] },
  { tune: [[69, 2], [74, 1], [78, 2], [76, 1]], chords: ['D', 'D'] },
  { tune: [[74, 1], [76, 1], [74, 1], [71, 3]], chords: ['G', 'G'] },
  { tune: [[72, 1], [76, 1], [79, 1], [81, 2], [79, 1]], chords: ['C', 'Am'] },
  { tune: [[79, 1], [78, 1], [76, 1], [74, 3]], chords: ['Em', 'G'] },
  { tune: [[76, 2], [73, 1], [74, 2], [76, 1]], chords: ['A', 'D'] },
  { tune: [[78, 3], [74, 2], [0, 1]], chords: ['D', 'D'] },
]
/** Strophe, zweite Hälfte: steigt bis zum hohen h und holt Schwung für den Kehrreim */
const ZURUECK: readonly Bar[] = [
  { tune: [[67, 2], [74, 1], [76, 2], [74, 1]], chords: ['G', 'C'] },
  { tune: [[71, 1], [72, 1], [74, 1], [79, 3]], chords: ['G', 'G'] },
  { tune: [[78, 2], [76, 1], [74, 2], [69, 1]], chords: ['D', 'D'] },
  { tune: [[71, 1], [69, 1], [71, 1], [74, 3]], chords: ['G', 'G'] },
  { tune: [[72, 1], [76, 1], [79, 1], [81, 2], [79, 1]], chords: ['C', 'Am'] },
  { tune: [[78, 1], [79, 1], [81, 1], [83, 3]], chords: ['D', 'G'] },
  { tune: [[79, 1], [78, 1], [76, 1], [78, 2], [76, 1]], chords: ['Em', 'D'] },
  { tune: [[79, 3], [74, 1], [78, 1], [81, 1]], chords: ['G', 'D'] },
]
/** Kehrreim. Vor dem Schluss wiegt der Takt einmal in drei Vierteln */
const FESTA: readonly Bar[] = [
  { tune: [[83, 3], [81, 2], [79, 1]], chords: ['G', 'D'] },
  { tune: [[78, 2], [79, 1], [81, 3]], chords: ['D', 'D7'] },
  { tune: [[84, 3], [83, 2], [81, 1]], chords: ['Am', 'G'] },
  { tune: [[79, 2], [81, 1], [83, 3]], chords: ['G', 'G'] },
  { tune: [[86, 2], [83, 1], [79, 2], [83, 1]], chords: ['G', 'Em'] },
  { tune: [[84, 2], [79, 1], [76, 2], [79, 1]], chords: ['C', 'C'] },
  { tune: [[84, 2], [81, 2], [78, 2]], chords: ['D7', 'D7'] },
  { tune: [[79, 5], [0, 1]], chords: ['G', 'G'] },
]
/** Gegenstimme des Akkordeons zum Kehrreim, läuft der Melodie ruhig entgegen */
const GEGENUEBER: readonly Bar[] = ([[[67, 3], [66, 3]], [[69, 3], [72, 3]], [[76, 3], [74, 3]], [[71, 3], [74, 3]], [[71, 6]], [[76, 3], [72, 3]], [[66, 2], [69, 2], [72, 2]], [[71, 5], [0, 1]]] as const).map((tune, i) => ({ tune, chords: FESTA[i]!.chords }))
/** Von Boot zu Boot: Das Akkordeon ruft, die Mandoline antwortet. Im sechsten Takt zieht kurz der alte Schatten vorbei */
const BOOTE: readonly Bar[] = [
  { tune: [[71, 2], [76, 1], [79, 3]], chords: ['Em', 'Em'] },
  { tune: [[78, 2], [76, 1], [74, 3]], chords: ['D', 'G'] },
  { tune: [[69, 2], [74, 1], [78, 3]], chords: ['D', 'D'] },
  { tune: [[76, 2], [74, 1], [71, 3]], chords: ['C', 'G'] },
  { tune: [[72, 2], [76, 1], [79, 3]], chords: ['C', 'C'] },
  { tune: [[75, 2], [74, 1], [72, 3]], chords: ['Cm', 'Cm'] },
  { tune: [[69, 1], [71, 1], [72, 1], [74, 2], [76, 1]], chords: ['D7', 'D7'] },
  { tune: [[78, 2], [76, 1], [78, 1], [79, 1], [81, 1]], chords: ['D', 'D'] },
]
/** Geläut: Schiffsglocken im Hafen, jede Runde beginnt mit der Welle g d e d */
const GELAEUT: readonly Bar[] = [
  { tune: [[79, 1.5], [74, 1.5], [76, 1.5], [74, 1.5]], chords: ['G', 'G'] },
  { tune: [[76, 1.5], [79, 1.5], [72, 1.5], [79, 1.5]], chords: ['C', 'C'] },
  { tune: [[71, 1.5], [74, 1.5], [79, 1.5], [74, 1.5]], chords: ['G', 'G'] },
  { tune: [[74, 1.5], [69, 1.5], [78, 1.5], [81, 1.5]], chords: ['D', 'D'] },
]
/** Ablauf des Festes. Der Kehrreim steht gleich am Anfang */
const FEST = [['auftakt', GELAEUT.slice(0, 2)], ['kehrreim', FESTA], ['strophe', HINUEBER], ['strophe', ZURUECK], ['kehrreim', FESTA], ['alle', FESTA], ['geläut', GELAEUT], ['boote', BOOTE], ['antwort', ZURUECK], ['kehrreim', FESTA], ['alle', FESTA]] as const
const ROUND = FEST.reduce((a, [, bars]) => a + bars.length, 0)
/** Alle Sätze, für die Prüfungen */
export const PARTS = { DUENUNG, HINAUS, LICHTER, HEBUNG, EBBE, HINUEBER, ZURUECK, FESTA, GEGENUEBER, BOOTE, GELAEUT }

/** Wiegende Gitarre: Bass, dann läuft der Akkord hinauf und wieder herunter wie der Kahn auf der Welle */
function rock(put: Put, r: Rand, bar: Bar, gain: number, skip = 0, hold = 3) {
  const [a, b] = bar.chords, same = a === b, v = VOICING[a], w = VOICING[b]
  put(0, 'b', gain, { midi: ROOTS[a][0], hold: same ? 5.4 : 3.2 })
  if (!same) put(3, 'b', gain * 0.8, { midi: ROOTS[b][0], hold: 3 })
  const up: readonly (readonly [number, number, number])[] = same ? [[1, v[0]!, 0.62], [2, v[1]!, 0.66], [3, v[2]!, 0.8], [4, v[1]!, 0.56], [5, v[0]!, 0.5]] : [[1, v[1]!, 0.62], [2, v[2]!, 0.66], [4, w[1]!, 0.6], [5, w[2]!, 0.56]]
  for (const [at, midi, g] of up) if (at === 3 || r() >= skip) put(at + between(r, 0, 0.03), 'g', gain * g * between(r, 0.85, 1), { midi, pan: 0.35, hold })
}
/** Kleinster Abstand in Sekunden, bevor sich ein Geräusch wiederholt. Dazu kommt immer noch etwas Zufall, damit nie ein Takt daraus wird, und je länger man dasitzt, desto seltener wird es */
export const APART = { gull: 30, rope: 14, mast: 11, church: 110, boat: 170 } as const
/** Darf das Geräusch in diesem Takt kommen? `first`: so viele Sekunden nach dem Einsatz frühestens */
function seldom(mem: Memory, r: Rand, what: keyof typeof APART, t: number, bar: number, first: number): boolean {
  const due = (mem.due ??= {})
  if (t < (due[what] ??= first * between(r, 1, 1.5))) return false
  due[what] = t + bar + APART[what] * between(r, 1, 1.7) * Math.min(1.5, 1 + t / 600)
  return true
}
/** Fährt gerade der Kutter vorbei? */
const passing = (mem: Memory, n: number) => { const d = mem.due; return !!d?.from && n < d.from + d.bars! }
/** Der Hafen. Das Wasser hört nie auf, alles andere kommt selten und unregelmäßig. `still`: So viele Takte ruht die Musik noch, nur dann läuten die Glocken der Stadt und der Kutter fährt hinaus */
function quay(put: Put, r: Rand, mem: Memory, s: { n: number; eighth: number; every: number; water: number; still?: number }) {
  const { n, every, still = 0 } = s, bar = s.eighth * 6, t = n * bar, near = 1 + 0.6 * Math.exp(-t / 9), water = s.water * near * (still ? 1.2 : 1), side = (n / every) % 2 ? 0.35 : -0.35, may = (what: keyof typeof APART, first: number) => seldom(mem, r, what, t, bar, first), due = (mem.due ??= {})
  // Mit dem ersten Ton schlägt schon eine Welle an den Kai, und alles ist anfangs etwas näher: Man hört sofort, wo man ist. Dann tritt es zurück
  if (n % every === 0) put(n ? between(r, 0, every * 2) : 0, `w${n ? Math.floor(r() * WAVES) : 0}`, water * between(r, 0.65, 1), { pan: side, rate: between(r, 0.84, 1.12) })
  if (n === 0 || r() < 0.12 + 0.17 * every) put(n ? between(r, 0, 5) : 0.4, `l${r() < 0.5 ? 0 : 1}`, water * (n ? between(r, 0.6, 1.1) : 1.1), { pan: -side, rate: between(r, 0.82, 1.18) })
  if (r() < 0.05 * every && may('rope', 7)) put(between(r, 0, 5), `r${r() < 0.5 ? 0 : 1}`, water * between(r, 0.4, 0.7), { pan: -0.35, rate: between(r, 0.85, 1.15) })
  if (r() < 0.06 * every && may('mast', 9)) for (let i = 0, at = between(r, 0, 2), k = 2 + Math.floor(r() * 3), g = between(r, 0.2, 0.34); i < k; i++) { put(at, `h${i % 2}`, water * g * 0.86 ** i, { pan: 0.35 }); at += between(r, 0.7, 1.5) }
  if (may('gull', 1.2)) {
    // Nie zweimal derselbe Ruf. Manchmal antwortet eine zweite von der anderen Seite, eine Quarte tiefer
    const call = due.call = ((due.call ?? Math.floor(r() * 3)) + 1 + Math.floor(r() * 2)) % 3, at = between(r, 0, 3), pan = r() < 0.5 ? -0.35 : 0.35, g = between(r, 0.4, 0.62) * near
    put(at, `v${call}`, g, { pan, rate: between(r, 0.985, 1.015) })
    if (r() < 0.45) put(at + between(r, 1.2, 2.1) / s.eighth, `v${(call + 1) % 3}`, g * 0.55, { pan: -pan, rate: 0.749 })
  }
  if (still >= 5 && !passing(mem, n) && may('boat', 50)) { due.from = n; due.bars = Math.min(still, Math.ceil(15 / bar)); due.way = r() < 0.5 ? -1 : 1 }
  else if (still >= 3 && !passing(mem, n) && may('church', 15)) for (let i = 0, k = Math.min(still, 3 + Math.floor(r() * 2)); i < k; i++) put(i * 6, 'c0', 0.5 * between(r, 0.85, 1) * 0.9 ** i, { pan: -0.35 })
  if (passing(mem, n)) {
    // Tuk, tuk, tuk: kommt von der einen Seite, geht zur anderen, und am Ende schwappt seine Welle an den Kai
    for (let i = 0; i < 12; i++) { const u = (n - due.from! + i / 12) / due.bars!; put(i / 2 + between(r, 0, 0.03), `p${i % 2}`, 0.46 * Math.sin(Math.PI * u) ** 2 * between(r, 0.85, 1), { pan: due.way! * 0.35 * (2 * u - 1), rate: 1.03 - 0.07 * u }) }
    if (n === due.from! + due.bars! - 1) for (const at of [3, 5.4, 7.6]) put(at, `l${at > 5 ? 1 : 0}`, water * (1.2 - at * 0.08), { pan: due.way! * 0.35, rate: between(r, 0.8, 0.95) })
  }
}
/** Ein Schlag der Schiffsglocke auf diesem Ton (die Probe ist ein g'') */
const chime = (put: Put, at: number, midi: number, gain: number, pan: number) => put(at, 'o0', gain, { pan, rate: 2 ** ((midi - 79) / 12) })
/** Antwort in den langen Tönen: drei Töne des Akkords, hoch und leise */
function answer(put: Put, r: Rand, bar: Bar, gain: number, key = 'm') { VOICING[bar.chords[1]].forEach((m, i) => put(4 + i * 0.5, key, gain * (0.8 + i * 0.1) * between(r, 0.9, 1), { midi: m + 12, pan: -0.35, hold: 2.4 })) }
const rests = (b: Bar) => b.tune.at(-1)![0] === 0 || b.tune.at(-1)![1] >= 3

export const BARCAROLA: Record<Exclude<Mood, 'aus'>, Score> = {
  // Im Menü: die ganze Barcarola, Mandoline und Akkordeon wechseln sich ab
  menue: {
    eighth: 0.32, tone: 5200, level: 1.35, fadeIn: 0.6,
    bar(n, put, r, mem) {
      const k = n % 46
      if (k === 0) mem.pass++
      const odd = mem.pass % 2 === 0
      quay(put, r, mem, { n, eighth: 0.32, every: 2, water: 0.72, still: k >= 38 ? 46 - k : 0 })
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
      if (k === 40) { if (mem.pass % 3 === 2 && !passing(mem, n)) put(0, 'n0', 0.3, { pan: -0.35 }); else put(2, 'o0', 0.26, { pan: 0.35 }) }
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
      quay(put, r, mem, { n, eighth: 0.43, every: 1, water: 0.48, still: mem.part && mem.part % 2 === 0 ? mem.length - k : 0 })
      if (mem.part === 0) { rock(put, r, STILL, 0.3, k ? 0.4 : 0); return }
      if (mem.part % 2 === 0) {
        if (k === 0) put(0, 'b', 0.3, { midi: 43, hold: 9 })
        else if (k === mem.length - 1) { put(0, 'b', 0.26, { midi: mem.part === 2 ? 38 : 43, hold: 5 }); put(3, 'g', 0.2, { midi: 57, hold: 3 }) }
        // Ganz selten ruft weit draußen ein Schiff
        else if (k === 2 && mem.part === 4 && mem.pass % 2 === 1 && !passing(mem, n)) put(between(r, 0, 2), 'n0', 0.22, { pan: -0.35 })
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
  // Auszählen: Der Kahn stößt im Dunkeln an den Kai, die Welle läuft tief und abgestoppt auf der Gitarre. Von Durchgang zu Durchgang kommt etwas dazu, der achte Takt bleibt leer
  spannung: {
    eighth: 0.205, tone: 5600, level: 1.38, fadeIn: 0.25,
    bar(n, put, r) {
      const k = n % 8, pass = (n >> 3) % 4, b = EBBE[k]!, grow = Math.min(1, 0.62 + n * 0.055) * (0.86 + 0.02 * k), last = k === 7
      const play = (at: number, key: string, g: number, pan = 0, rate = 1) => put(at, key, g * grow * between(r, 0.88, 1), { pan, rate: rate * between(r, 0.985, 1.015) })
      play(0, 'k0', 0.66); if (!last) play(3, 'k0', 0.42, 0, 1.06)
      put(0, 'b', 0.4 * grow, { midi: k === 6 ? 44 : 38, hold: k === 6 ? 2.8 : last ? 3 : 5 })
      if (k === 6) put(3, 'b', 0.4 * grow, { midi: 38, hold: 2.8 })
      // Die Welle, dazwischen pocht das tiefe d weiter
      const high = pass === 2, on = new Set<number>()
      let at = 0
      for (const [m, d] of b.tune) {
        on.add(at)
        if (m) { const acc = at % 3 ? 0.84 : 1; if (high) put(at, 'm', 0.42 * grow * acc, { midi: m + 12, pan: -0.1, hold: 0.9 }); else put(at, 'd', 0.62 * grow * acc, { midi: m, pan: -0.1 }) }
        at += d
      }
      if (!last) for (let i = 0; i < 6; i++) if (high || !on.has(i)) put(i, 'd', (i % 3 ? 0.26 : 0.4) * grow * between(r, 0.85, 1), { midi: i % 3 === 2 && high ? 45 : 38, pan: 0.35 })
      // Ein Fall tickt am Mast wie eine Uhr
      if (!last) { play(2, 'h0', 0.24, 0.35, 1.06); play(5, 'h1', k % 2 ? 0.3 : 0.18, 0.35) }
      // Das Akkordeon atmet, liegende Töne nur aus dem Dreiklang der Zähltöne (d fis a)
      if (pass % 2 && k % 2 === 0 && k < 6) for (const m of k === 4 ? [57, 62, 66] : [57, 62]) put(between(r, 0, 0.1), 'a', (0.15 + k * 0.022) * grow, { midi: m, pan: m === 57 ? 0.2 : 0.35, hold: 11.2 })
      if (pass === 3 && k >= 4 && !last) for (let i = 0; i < 18; i++) put(i / 3, 'm', (0.07 + 0.16 * ((k - 4 + i / 18) / 3)) * grow * between(r, 0.8, 1), { midi: k === 6 ? (i < 9 ? 68 : 74) : 69, pan: -0.35, hold: 0.55 })
      // Zu jeder Hälfte läuft eine Welle auf. In die Stille hinein klatscht nur das Wasser
      if (k % 4 === 0) put(0, `w${Math.floor(r() * WAVES)}`, 0.85 * grow, { pan: k ? 0.35 : -0.35, rate: between(r, 0.95, 1.1) })
      if (k === (pass % 2 ? 5 : 3)) put(between(r, 2, 4), `r${pass % 2}`, 0.5 * grow, { pan: -0.35, rate: between(r, 0.85, 1) })
      if (last) play(2.5, `l${pass % 2}`, 0.8, -0.35)
    },
  },
  // Nach dem Sieg: ein Fest auf dem Wasser, in Dur und ohne Hast. Zwei Mandolinen in Terzen und Sexten, die Gitarre wiegt, auf den Booten läuten die Glocken
  finale: {
    eighth: 0.17, tone: 16000, level: 2.1, fadeIn: 0.12,
    bar(n, put, r, mem) {
      let k = n % ROUND, s = 0
      if (k === 0) mem.pass++
      while (k >= FEST[s]![1].length) k -= FEST[s++]![1].length
      const [kind, bars] = FEST[s]!, b = bars[k]!, last = k === bars.length - 1, soft = kind === 'boote' && k < 6, big = kind === 'alle', again = mem.pass % 2 === 0
      const hit = (at: number, key: string, g: number, pan = 0, rate = 1) => put(at, key, g * between(r, 0.86, 1), { pan, rate })
      // Tamburello: ein Schlag je Takt und einer dagegen, so wiegt es, statt zu rennen
      if (!soft) {
        hit(0, 'tk0', big ? 0.56 : 0.44); hit(0, 'tj0', 0.3, 0.2); hit(3, 'tt0', big ? 0.32 : 0.22, 0.2); hit(3, 'tj1', 0.3, 0.2)
        if (kind !== 'strophe') { hit(2, 'tj2', 0.13, 0.2); hit(5, 'tj2', 0.17, 0.2); hit(4.5, 'tk1', 0.2) }
        if (last) for (let i = 0; i < 6; i++) hit(3 + i / 2, `tj${i % 3}`, 0.12 + i * 0.045, 0.2)
      } else { hit(0, 'tj0', 0.16, 0.2); hit(3, 'tj2', 0.13, 0.2) }
      if (k === 0 && (big || kind === 'auftakt')) hit(0, 'dr', 0.42)
      // Gitarre: im Kehrreim Bass und zwei leichte Schläge, sonst die Wiege der Barcarola. Im Dreiviertel vor dem Schluss geht sie mit
      const [a, c] = b.chords
      if (kind === 'kehrreim' || big) {
        if (k === 6) for (const h of [0, 2, 4]) { put(h, 'b', 0.5, { midi: [38, 45, 38][h / 2]!, hold: 1.7 }); strum(put, r, h + 1, a, 0.3) }
        else {
          put(0, 'b', 0.54, { midi: ROOTS[a][0], hold: 2.6 }); put(3, 'b', 0.42, { midi: a === c ? ROOTS[c][1] : ROOTS[c][0], hold: 2.6 })
          for (const h of [1, 2, 4, 5]) strum(put, r, h, h < 3 ? a : c, h % 3 === 1 ? 0.32 : 0.24)
        }
      } else rock(put, r, b, soft ? 0.5 : 0.56, 0, 2)
      // Wasser und Glocken gehören dazu, Leute nicht
      if (n % 4 === 0) put(between(r, 0, 3), `w${Math.floor(r() * WAVES)}`, 0.6, { pan: n % 8 ? 0.35 : -0.35 })
      if (kind === 'auftakt' || kind === 'geläut') {
        let at = 0
        b.tune.forEach(([m, d], i) => { chime(put, at, m, (i ? 1.15 : 1.5) * between(r, 0.9, 1), i % 2 ? 0.35 : -0.35); at += d })
        if (kind === 'auftakt' ? last : k === 3 && again) [74, 76, 78, 79, 81].forEach((m, i) => put(3.5 + i / 2, 'm', 0.4 + i * 0.06, { midi: m, pan: -0.2, hold: 0.9 }))
        // Die Schiffe grüßen: Erst ruft das große, dann das kleine eine Quinte höher
        if (kind === 'geläut' && k === 0) { put(0, 'n0', 0.5, { pan: -0.35 }); put(9, 'n0', 0.3, { pan: 0.35, rate: 1.498 }) }
        if (kind === 'geläut') for (const [i, m] of VOICING[a].entries()) put(i * 0.07, 'm', 0.3, { midi: m + 12, pan: 0.2, hold: 5 })
        return
      }
      if (kind === 'boote') {
        // Rufe hinüber und herüber, erst am Ende kommen alle zusammen
        if (k > 5) { pad(put, r, b, 0.16); melody(put, r, b, 0.6 + 0.14 * (k - 5), { trem: 2, second: 0.5 }) }
        else if (k % 2) melody(put, r, b, 0.66, { pan: -0.35, trem: 2, second: 0.5 })
        else { melody(put, r, b, 0.46, { reed: true, pan: 0.2 }); answer(put, r, b, 0.22) }
        if (k === 0) hit(2, 'v1', 0.5, 0.35)
        return
      }
      if (kind === 'antwort') { melody(put, r, b, 0.46, { reed: true, pan: 0 }); melody(put, r, b, 0.34, { shift: again ? 0 : -12, trem: 2 }); if (rests(b)) answer(put, r, b, 0.34); return }
      if (kind === 'strophe') { const first = bars === HINUEBER; melody(put, r, b, 0.74, { trem: 2, second: first ? 0 : 0.5 }); if (!first) pad(put, r, b, 0.14); return }
      melody(put, r, b, big ? 0.78 : 0.74, { trem: 2, second: 0.55 })
      melody(put, r, GEGENUEBER[k]!, big ? 0.42 : 0.32, { reed: true, pan: 0.2 })
      if (big) { melody(put, r, b, 0.34, { shift: -12, pan: 0 }); if (k % 2 === 0) chime(put, 0, [74, 76, 79, 74][k >> 1]!, 1, -0.35) }
    },
  },
}
/** Ein Schlag über drei Saiten, kurz gehalten */
function strum(put: Put, r: Rand, at: number, c: keyof typeof VOICING, gain: number) { VOICING[c].forEach((m, i) => put(at + i * 0.06 + between(r, 0, 0.03), 'g', gain * (0.85 + i * 0.08) * between(r, 0.88, 1), { midi: m, pan: 0.35, hold: 0.85 })) }
