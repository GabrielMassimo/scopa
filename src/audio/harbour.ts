// Die Instrumente des Hafens: Wasser, Schiffsplanken, Schiffsglocke, Nebelhorn, Gitarre, Möwen, Kirchenglocke, Kutter, Feuerwerk.
import { clamp } from '../core/util.ts'
import { type Curve, type F, type Rand, SR, type Tape, between, copy, drive, drop, filter, glide, hz, line, modes, noise, pluck, saw, shape, silence, sine, strike, unit } from './dsp.ts'
import { snap, woodHit } from './instruments.ts'

/** Mischt `x` ab `at` in `into` */
const mix = (into: F, x: F, gain = 1, at = 0): F => { const o = Math.round(at * SR); for (let i = 0; i < x.length && o + i < into.length; i++) into[o + i]! += x[i]! * gain; return into }

// ---------- Wasser ----------
/** Blasen: lauter kurze Töne, die beim Schließen steigen, große tief und lang, kleine hell und kurz. `dense` = Blasen je Sekunde */
export function bubbles(sec: number, r: Rand, dense: (t: number) => number, lo: number, hi: number): F {
  const x = silence(sec)
  for (let t = 0; ;) {
    t -= Math.log(1 - r() * 0.999) / Math.max(2, dense(t))
    if (t >= sec) return x
    const f = lo * (hi / lo) ** r(), t60 = clamp(0.1 * (500 / f) ** 0.7, 0.012, 0.18), amp = (0.12 + 0.88 * r() ** 3) * (500 / f) ** 0.25, up = between(r, 0.15, 0.6)
    const from = Math.round(t * SR), n = Math.min(x.length - from, Math.round(t60 * 1.2 * SR))
    for (let i = 0, p = 0; i < n; i++) { const u = i / SR; x[from + i]! += amp * Math.sin(p) * Math.min(1, u / 0.0008) * Math.exp((-6.9 * u) / t60); p += (2 * Math.PI * f * (1 + (up * u) / t60)) / SR }
  }
}
/** Gischt: Rauschen, das in Tropfen zerreißt */
export function spray(sec: number, r: Rand, color: Curve, env: (t: number) => number, q = 0.5): F {
  const x = filter(filter(noise(sec, r), 'bp', color, q), 'hp', 260), grain = unit(filter(filter(noise(sec, r), 'lp', 70), 'lp', 70))
  for (let i = 0; i < x.length; i++) x[i]! *= (0.35 + 1.1 * Math.abs(grain[i]!)) * env(i / SR)
  return unit(x)
}
/** Etwas Schweres fällt ins Wasser: Klatschen, Fontäne, das Loch schlägt zu, dann prasselt alles zurück. `size` 0,3 Spritzer bis 1,5 Brecher */
export function splash(t: Tape, r: Rand, at: number, size: number, peak: number, pan = 0) {
  const sec = 0.45 + 1.35 * size, top = 0.03 + 0.045 * size, back = 0.16 + 0.34 * size
  t.lay(shape(filter(noise(0.2, r), 'lp', glide([0, 5200], [0.05, 1500]), 0.7), strike(0.001, 0.07 + 0.06 * size)), at, peak * 0.85, pan)
  for (const p of size > 0.6 ? [-0.6, 0.6] : [0]) {
    const env = (s: number) => line([0, 0.25], [0.008, 0.8], [top, 1], [back * 0.75, 0.4], [back * 1.25, 0.46], [sec, 0])(s)
    t.lay(spray(sec, r, glide([0, 1300], [top, 3400], [back, 2300], [sec, 1000]), env), at, peak * 0.7, clamp(pan + p, -1, 1))
    t.lay(shape(bubbles(sec, r, line([0, 60], [top, 260], [back, 200], [sec, 20]), 320, 3200), line([0, 0.6], [back, 1], [sec, 0.2])), at + 0.012, peak * 0.42, clamp(pan - p, -1, 1))
  }
  // Der Luftsack unter Wasser: ein tiefes „Plumm", dessen Ton am Ende steigt
  const deep = 92 - 26 * size, w = 0.15 + 0.5 * size
  t.lay(drive(unit(sine(w, glide([0, deep * 1.9], [w * 0.16, deep], [w, deep * 1.7]), line([0, 0], [w * 0.04, 0.5], [w * 0.17, 1], [w * 0.5, 0.35], [w, 0]))), 2), at + 0.008, peak * 0.34, pan * 0.4)
}

// ---------- Holz, Glas, Majolika ----------
/** Bootsplanke: trockenes, gestrichenes Holz über dem hohlen Rumpf. `f` = tiefster Eigenton, `hull` = wie viel Rumpf mitklingt */
export function plank(r: Rand, f = 230, ring = 1, hull = 0.5): F {
  const k = () => between(r, 0.97, 1.03), x = silence(0.36 * ring + 0.06)
  modes(x, [[f * k(), 1, 0.12 * ring], [f * 1.58 * k(), 0.9, 0.095 * ring], [f * 2.31 * k(), 0.8, 0.07 * ring], [f * 3.46 * k(), 0.62, 0.048 * ring], [f * 5.3 * k(), 0.42, 0.03 * ring], [f * 8.2 * k(), 0.24, 0.017 * ring]])
  mix(x, shape(filter(filter(noise(0.03, r), 'hp', 700), 'lp', 5200), strike(0.0003, 0.012)), 0.7)
  return unit(mix(unit(x), sine(0.3 * ring, drop(f * 1.05, f * 0.5, 0.012), strike(0.002, 0.19 * ring)), hull))
}
/** Holz birst: eine schnelle Folge von Splittern, die in einem Knacken endet */
export function crack(r: Rand, sec = 0.09): F {
  const x = silence(sec + 0.3)
  for (let i = 0; i < 13; i++) { const u = (i / 13) ** 1.3; mix(x, i % 3 ? snap(r, between(r, 0.5, 1)) : woodHit(r, between(r, 520, 1500), 0.4, 1.2), between(r, 0.3, 0.75) * (1 - 0.6 * u), u * sec) }
  return unit(mix(x, woodHit(r, between(r, 300, 380), 0.9, 1.3), 1.1))
}

// ---------- Schiff ----------
/** Schiffsglocke: hell, mit festem Anschlag und langem Atem */
export function shipBell(midi: number, t60: number, r: Rand): F {
  const f = hz(midi), x = silence(t60 * 1.1)
  for (const [q, a, d] of [[1, 1, 1], [2.01, 0.34, 0.6], [3, 0.5, 0.45], [4.21, 0.24, 0.28], [5.43, 0.17, 0.18], [6.8, 0.1, 0.1]] as const) modes(x, [[f * q, a * 0.62, t60 * d], [f * q * (1 + between(r, 0.0008, 0.0018)), a * 0.38, t60 * d * 0.9]])
  mix(x, shape(filter(noise(0.02, r), 'bp', 3600, 0.8), strike(0.0003, 0.012)), 0.5)
  return unit(shape(x, (t) => Math.min(1, t / 0.001)))
}
/** Nebelhorn weit draußen: zwei tiefe Zungen, am Ende sackt der Ton mit einem Grunzen ab */
export function foghorn(midi: number, sec: number, r: Rand): F {
  const f = hz(midi), bend = (t: number) => 1 - 0.03 * Math.exp(-t / 0.09) - 0.13 * clamp((t - sec + 0.42) / 0.42) ** 1.5, x = silence(sec)
  for (const [q, a] of [[1, 1], [1.006, 0.6], [1.498, 0.45]] as const) mix(x, saw(sec, (t) => f * q * bend(t), r(), 0.42), a)
  filter(filter(x, 'lp', 560, 0.8), 'lp', 900)
  return unit(shape(x, line([0, 0], [0.28, 1], [sec - 0.45, 0.86], [sec, 0])))
}
/** Ein Tau reibt am Poller: ruckelnde kleine Risse durch die Eigentöne des Holzes */
export function rope(sec: number, r: Rand): F {
  const x = silence(sec), k = between(r, 0.9, 1.1), speed = glide([0, 17 * k], [sec * 0.35, 41 * k], [sec, 13 * k])
  for (let i = 0, p = 0, next = 1; i < x.length; i++) { p += speed(i / SR) / SR; if (p >= next) { p -= next; next = between(r, 0.75, 1.3); x[i] = between(r, 0.6, 1) } }
  const y = silence(sec)
  for (const [f, q, a] of [[310, 7, 1], [545, 9, 0.8], [980, 8, 0.45], [1720, 6, 0.2]] as const) mix(y, unit(filter(new Float32Array(x), 'bp', glide([0, f * k * 0.94], [sec * 0.4, f * k * 1.08], [sec, f * k * 0.9]), q)), a)
  return unit(shape(y, line([0, 0], [sec * 0.3, 1], [sec * 0.6, 0.7], [sec, 0])))
}
/** Ein Fall schlägt an den Mast */
export function halyard(r: Rand): F {
  const x = silence(0.5), k = between(r, 0.985, 1.015)
  modes(x, [[1130 * k, 0.8, 0.34], [1790 * k, 1, 0.28], [2870 * k, 0.55, 0.18], [4410 * k, 0.3, 0.1]])
  return unit(shape(x, (t) => Math.min(1, t / 0.0012)))
}
/** Gitarre mit Darmsaiten: weicher Fingeranschlag, runder Korpus */
export function guitar(midi: number, sec: number, r: Rand): F {
  const f = hz(midi), x = pluck(f, sec, r, { t60: clamp(2.6 * (110 / f) ** 0.45, 1.1, 2.6), high: 0.2, pick: 0.0012, pos: between(r, 0.19, 0.25), grit: 0.1 })
  mix(x, shape(filter(noise(0.04, r), 'bp', 420, 0.9), strike(0.002, 0.025)), 0.12)
  filter(x, 'hp', Math.min(80, f * 0.7)); filter(x, 'bell', 108, 2.2, 4); filter(x, 'bell', 215, 1.8, 3); filter(x, 'lp', 4200, 0.6)
  const n = Math.floor(x.length * 0.45)
  for (let i = 0; i < n; i++) x[x.length - 1 - i]! *= 0.5 - 0.5 * Math.cos((Math.PI * i) / n)
  return unit(x)
}
/** Dieselbe Gitarre, mit dem Handballen abgestoppt: ein kurzer, runder Stoß, der den Ton nur antippt */
export function stopped(midi: number, r: Rand): F {
  const f = hz(midi), x = pluck(f, 0.5, r, { t60: clamp(0.4 * (110 / f) ** 0.3, 0.26, 0.5), high: 0.055, pick: 0.0015, pos: 0.3, grit: 0.16 })
  mix(x, shape(filter(noise(0.05, r), 'bp', 330, 0.9), strike(0.0015, 0.03)), 0.3)
  filter(x, 'hp', Math.min(70, f * 0.7)); filter(x, 'bell', 190, 1.6, 4); filter(x, 'lp', 2600, 0.6)
  return unit(shape(x, line([0, 1], [0.34, 1], [0.5, 0])))
}

// ---------- Leben am Kai ----------
/** Weit weg über dem Wasser: dunkler, und die Häuser am Ufer werfen den Klang ein paarmal zurück, jedes Mal dumpfer. `wet`: wie laut */
export function across(x: F, sec: number, tone: number, wet: number, r: Rand): F {
  const y = silence(sec), dull = copy(x)
  // Unhörbarer Gleichanteil: In den Pausen würden die Filter sonst mit winzigen Zahlen rechnen, und das dauert zehnmal so lang
  for (let i = 0; i < dull.length; i++) dull[i]! += 1e-9
  mix(y, filter(dull, 'lp', tone, 0.6))
  for (const [at, g] of [[0.064, 1], [0.151, 0.78], [0.29, 0.5], [0.52, 0.27]] as const) mix(y, filter(dull, 'lp', tone * 0.75, 0.5), g * wet, at * between(r, 0.92, 1.08))
  return unit(y)
}
/** Möwe: Jeder Schrei kippt rau nach oben und fällt klagend ab. `cries` nennt Beginn, Länge, höchsten Ton und Stärke */
export function gull(sec: number, r: Rand, cries: readonly (readonly [at: number, len: number, midi: number, v: number])[]): F {
  const x = silence(sec), k = between(r, 0.97, 1.03)
  for (const [at, n, midi, v] of cries) {
    const top = hz(midi), y = saw(n, glide([0, top * 0.68], [n * 0.17, top], [n * 0.45, top * 0.95], [n, top * 0.667]), r(), 0.36), air = noise(n, r), rasp = between(r, 340, 420)
    for (let i = 0; i < y.length; i++) { const t = i / SR; y[i] = (y[i]! + air[i]! * 0.14) * (1 - 0.24 * (1 + Math.sin(rasp * t)) * Math.exp(-t / (n * 0.3))) }
    filter(y, 'hp', 940); filter(y, 'bell', 1850 * k, 1.8, 9); filter(y, 'bell', 3100 * k, 2.2, 8)
    mix(x, unit(shape(filter(y, 'lp', 4600, 0.6), line([0, 0], [n * 0.14, 1], [n * 0.55, 0.72], [n, 0]))), v, at)
  }
  return unit(x)
}
/** Kirchenglocke: Unter dem Schlagton summt die Oktave, darüber liegt die kleine Terz, die jede große Glocke so dunkel macht. Jeder Teilton schwebt leicht, nie so stark, dass er zwischendurch verschwindet */
export function churchBell(midi: number, t60: number, sec: number, r: Rand): F {
  const f = hz(midi), x = silence(sec), hit = Math.round(0.014 * SR), away = Math.round(x.length * 0.3)
  for (const [q, a, d] of [[0.5, 0.16, 1], [1, 0.42, 0.62], [1.189, 0.5, 0.56], [1.498, 0.24, 0.36], [2, 1, 0.6], [2.378, 0.34, 0.32], [3, 0.5, 0.26]] as const) modes(x, [[f * q, a * 0.78, t60 * d], [f * q * (1 + between(r, 0.001, 0.0026)), a * 0.22, t60 * d * 0.9]])
  modes(x, [[f * 4.1, 0.34, t60 * 0.14], [f * 5.35, 0.2, t60 * 0.07]])
  for (let i = 0; i < hit; i++) x[i]! *= (i / hit) ** 1.5
  for (let i = 0; i < away; i++) x[x.length - 1 - i]! *= i / away
  return unit(x)
}
/** Ein Schlag des alten Einzylinders im Kutter: dumpfer Stoß im Rumpf, der Auspuff blubbert übers Wasser */
export function putt(r: Rand, hard = 1): F {
  const x = drive(sine(0.17, drop(178, 102, 0.02), strike(0.004, 0.1)), 2), k = between(r, 0.96, 1.04)
  modes(x, [[262 * k, 0.9, 0.1], [431 * k, 1.1 * hard, 0.085], [688 * k, 0.5 * hard, 0.06]])
  return unit(filter(mix(unit(x), unit(shape(filter(noise(0.13, r), 'bp', glide([0, 720 * k], [0.1, 380]), 1.3), strike(0.006, 0.08))), 0.85 * hard), 'lp', 1300, 0.6))
}
/** Eine kleine Welle klatscht in die Ecke der Kaimauer, drückt die Luft aus den Fugen und läuft gurgelnd zurück */
export function clop(r: Rand): F {
  const sec = 1.25, low = between(r, 118, 168), x = filter(spray(sec, r, glide([0, 560], [0.08, 1250], [0.4, 640], [sec, 340]), line([0, 0], [0.045, 1], [0.2, 0.3], [0.7, 0.13], [sec, 0])), 'lp', 1900)
  mix(x, shape(filter(bubbles(sec, r, line([0, 18], [0.16, 64], [0.6, 36], [sec, 4]), 260, 1150), 'lp', 1700), line([0, 0.6], [0.2, 1], [0.8, 0.7], [sec, 0])), 1.05)
  return unit(mix(x, sine(0.2, glide([0, low], [0.2, low * 1.7]), line([0, 0], [0.03, 1], [0.2, 0])), 0.42, 0.01))
}
/** Der Kahn stößt an den Kai: hohler Schlag im Rumpf, das Holz antwortet */
export function hull(r: Rand): F {
  const x = drive(sine(0.7, drop(122, 58, 0.03), strike(0.003, 0.5)), 2.1), k = between(r, 0.98, 1.02)
  modes(x, [[147 * k, 0.55, 0.3], [233 * k, 0.5, 0.2], [361 * k, 0.5, 0.14], [540 * k, 0.3, 0.09]])
  return unit(mix(x, unit(shape(filter(noise(0.06, r), 'lp', 1100), strike(0.001, 0.035))), 0.34))
}

// ---------- Feuerwerk ----------
/** Rakete steigt: ein Pfeifen, das hochzieht, mit zischendem Schweif. Reißt am Ende ab, dort kommt der Knall */
export function rocket(sec: number, r: Rand, from: number, to: number): F {
  const ph = r() * 6, f = (t: number) => from * (to / from) ** (clamp(t / sec) ** 0.75) * (1 + 0.013 * Math.sin(t * 88 + ph)), env = line([0, 0], [sec * 0.2, 0.45], [sec * 0.86, 1], [sec, 0])
  const x = sine(sec, f, env)
  mix(x, sine(sec, (t) => f(t) * 2.006, env), 0.22)
  return unit(mix(x, unit(shape(filter(filter(noise(sec, r), 'bp', (t) => f(t) * 1.7, 1.3), 'hp', 500), env)), 0.6))
}
/** Bombe am Himmel über dem Wasser: Knall, Bauch, dann rollt der Widerhall von den Bergen zurück */
export function boom(t: Tape, r: Rand, at: number, v: number, pan = 0) {
  const f = between(r, 39, 47)
  t.lay(drive(unit(sine(1.35, drop(f * 3.6, f, 0.045), strike(0.0016, 1))), 3), at, 0.6 * v, pan * 0.4)
  t.lay(shape(filter(noise(0.8, r), 'lp', glide([0, 8200], [0.05, 2600], [0.3, 900], [0.8, 380]), 0.7), strike(0.0012, 0.42)), at, 0.85 * v, pan)
  // Der Schlag in die Brust, trägt auch auf dem Handy
  t.lay(shape(drive(unit(filter(noise(1.1, r), 'bp', glide([0, 520], [0.2, 290], [1.1, 190]), 0.9)), 1.6), strike(0.002, 0.75)), at, 0.55 * v, pan * 0.6)
  for (const [d, g, p] of [[0.31, 0.3, -0.8], [0.52, 0.22, 0.8], [0.86, 0.15, -0.55], [1.25, 0.09, 0.6]] as const) t.lay(shape(filter(filter(noise(0.95, r), 'lp', glide([0, 760], [0.95, 210]), 0.8), 'hp', 90), line([0, 0], [0.05, 1], [0.3, 0.42], [0.95, 0])), at + d, g * v, p)
}
/** Prasseln nach dem Knall: Erst ist es kurz still, dann zerplatzen die Funken in einer dichten Wolke, jeder einzeln hörbar */
export function crackle(t: Tape, r: Rand, from: number, sec: number, count: number, peak: number, pan = 0) {
  const pops = Array.from({ length: 12 }, () => unit(shape(filter(noise(0.022, r), 'bp', between(r, 1700, 6200), 0.9), strike(0.0003, between(r, 0.003, 0.012)))))
  for (let i = 0; i < count; i++) { const u = ((r() + r()) / 2) ** 1.25; t.add(pops[i % 12]!, from + sec * u, peak * Math.SQRT2 * (0.1 + 0.9 * r() ** 3.5) * (1 - 0.6 * u), clamp(pan + between(r, -0.55, 0.55), -1, 1)) }
}
