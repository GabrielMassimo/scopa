// Rezept je Klang. `level` ist die Ziel-Lautheit (gehörrichtig, lauteste Zehntelsekunde, dB):
// Karten leise, Sonderzüge deutlich, Scopa am lautesten.
import type { SoundName } from './audio.ts'
import { type F, type Rand, Tape, between, drive, drop, filter, finish, glide, line, modes, noise, randomFor, saw, shape, silence, sine, strike, unit } from './dsp.ts'
import {
  bell, brass, coin, cup, droplet, drum, embers, gust, jingles, mandolin, marble, marranzano, roll, rub, rumble, skin, slap, snap, voice, woodHit,
} from './instruments.ts'

export interface Recipe {
  make: (r: Rand, variant: number) => F | Tape
  level: number
  /** Verschiedene Fassungen, damit häufige Klänge nicht gleich klingen */
  variants?: number
  /** Anteil in den Raumhall */
  room?: number
  /** Höchstzahl gleichzeitig */
  poly?: number
  /** Zufällige Abweichung je Abspielen */
  jitter?: { rate: number; gain: number }
  /** Gestimmt: Eine vorgegebene `rate` gilt genau, damit Tonleitern stimmen */
  tuned?: boolean
  /** Wird bei Überfüllung nicht verdrängt */
  keep?: boolean
  /** Schneidet diese Klänge beim Einsatz ab, damit der Schlag frei steht */
  cuts?: readonly SoundName[]
  /** Musik beiseite nehmen: Anteil, Sekunden */
  duck?: [number, number]
}

const CARD = { rate: 0.05, gain: 0.16 }

/** Karte klatscht flach auf den Marmortisch: Luftpolster, Kartenklatschen, Steinton, wenig Bauch aus dem Tischfuß */
function table(r: Rand, weight = 1): F {
  const k = between(r, 0.96, 1.05), t = new Tape(0.32)
  t.lay(shape(filter(filter(noise(0.09, r), 'bp', glide([0, 1250 * k], [0.03, 2300 * k]), 0.55), 'lp', 7200), strike(0.0006, 0.034 * weight)), 0, 1)
  t.lay(marble(r, 430 * k, weight), 0.0008, 0.62)
  t.lay(drive(sine(0.26, drop(330 * k, 158 * k, 0.011), strike(0.0012, 0.085 * weight)), 1.6), 0, 0.4 * weight)
  return unit(t.l)
}

export const RECIPES: Record<SoundName, Recipe> = {
  // ---------- Karten ----------
  cardSlide: { level: -32, variants: 4, room: 0.06, poly: 5, jitter: CARD, make: (r) => rub(0.3, r, 1500, 3300, line([0, 0], [0.05, 0.8], [0.12, 1], [0.3, 0])) },
  cardFlick: { level: -30, variants: 4, room: 0.08, poly: 6, jitter: CARD, make: (r) => snap(r) },
  cardLand: {
    level: -21, variants: 5, room: 0.12, poly: 6, jitter: { rate: 0.05, gain: 0.12 },
    // Erst die Kante, eine Hundertstel später die ganze Fläche, danach rutscht sie aus
    make: (r) => new Tape(0.42).lay(snap(r, 0.9), 0, 0.3).lay(table(r), between(r, 0.003, 0.006), 0.95).lay(rub(0.13, r, 2900, 1700, line([0, 0], [0.03, 1], [0.13, 0])), 0.03, 0.055),
  },
  cardLift: { level: -31, variants: 4, room: 0.08, poly: 6, jitter: CARD, make: (r) => new Tape(0.28).lay(rub(0.19, r, 1100, 4200, line([0, 0], [0.13, 1], [0.19, 0])), 0, 0.7).lay(snap(r, 1.15), 0.14, 0.5) },
  shuffle: {
    level: -25, variants: 2, room: 0.12, poly: 1, keep: true,
    make: (r) => {
      const t = new Tape(1.75), snaps = [0, 1, 2, 3, 4, 5, 6, 7].map(() => snap(r, between(r, 0.85, 1.2)))
      // Zwei Hälften ineinander blättern, zusammenschieben, zweimal aufstoßen
      for (let i = 0; i < 34; i++) { const u = i / 34; t.add(snaps[i % 8]!, 0.02 + 0.62 * (u + 0.09 * Math.sin(u * 6.28)), between(r, 0.35, 0.7) * (0.6 + 0.5 * Math.sin(u * 3.14)), i % 2 ? 0.35 : -0.35) }
      for (let i = 0; i < 26; i++) { const u = i / 26; t.add(snaps[(i * 3) % 8]!, 0.78 + 0.3 * u ** 0.8, between(r, 0.25, 0.45) * (1 - u * 0.4), between(r, -0.2, 0.2)) }
      t.lay(rub(0.42, r, 900, 2600, line([0, 0], [0.2, 1], [0.42, 0])), 0.74, 0.22)
      return t.lay(table(r, 0.8), 1.22, 0.75).lay(table(r, 0.8), 1.4, 0.95)
    },
  },
  deal: {
    level: -26, variants: 5, room: 0.1, poly: 6, jitter: { rate: 0.06, gain: 0.15 },
    make: (r) => new Tape(0.42).lay(snap(r, 1.05), 0, 0.55).lay(rub(0.16, r, 2100, 3600, line([0, 0], [0.05, 1], [0.16, 0])), 0.012, 0.22).lay(table(r, 0.6), 0.13, 0.7),
  },

  // ---------- Farben ----------
  // Alle Fassungen auf demselben Ton (f''''), damit die Münzen des Settebello eine echte Tonleiter klingen
  // Espressotasse hüpft auf dem Unterteller, der Löffel klirrt nach
  cupRattle: { level: -27, variants: 4, room: 0.16, poly: 2, jitter: { rate: 0.04, gain: 0.15 }, make: (r) => cup(r) },
  coin: { level: -24, variants: 5, room: 0.22, poly: 7, tuned: true, jitter: { rate: 0.05, gain: 0.2 }, make: (r) => coin(r, 2793.83, between(r, 0.6, 0.85), between(r, 0.25, 0.45)) },
  coinShower: {
    level: -20, variants: 2, room: 0.25, poly: 2, keep: true,
    make: (r) => {
      const t = new Tape(2.5), set = Array.from({ length: 11 }, () => coin(r, between(r, 2300, 4700), between(r, 0.35, 0.75), between(r, 0, 0.5)))
      for (let i = 0; i < 54; i++) { const u = r(); t.add(set[i % 11]!, 0.01 + 1.5 * u ** 1.6, between(r, 0.12, 0.6) * (1 - 0.6 * u), between(r, -0.85, 0.85)) }
      for (let i = 0; i < 9; i++) t.lay(woodHit(r, between(r, 260, 420), 0.5), 0.03 + 1.1 * r(), between(r, 0.05, 0.16), between(r, -0.5, 0.5))
      return t.hall(0.12, 1.1, 6500)
    },
  },
  blade: {
    level: -21, variants: 3, room: 0.25, poly: 3, jitter: { rate: 0.04, gain: 0.1 },
    make: (r) => {
      const t = new Tape(1.25), k = between(r, 0.96, 1.05), ring = silence(1.2)
      for (const [f, a, d] of [[1830, 0.5, 0.8], [2415, 0.8, 1], [3370, 1, 0.85], [4620, 0.8, 0.6], [5480, 0.6, 0.45], [7150, 0.5, 0.3], [8840, 0.35, 0.2]] as const) modes(ring, [[f * k, a * 0.55, d], [f * k * 1.0028, a * 0.45, d * 0.9]])
      shape(ring, (s) => Math.min(1, s / 0.004))
      t.lay(gust(0.2, r, glide([0, 700], [0.08, 2600], [0.2, 1100]), 1.1, line([0, 0], [0.05, 1], [0.2, 0])), 0, 0.42, -0.25)
      t.lay(gust(0.16, r, glide([0, 2600], [0.11, 8200]), 3, line([0, 0], [0.06, 1], [0.16, 0])), 0.012, 0.5, 0.1)
      return t.lay(ring, 0.045, 0.95, 0.2)
    },
  },
  wine: {
    level: -23, variants: 3, room: 0.22, poly: 3, jitter: { rate: 0.05, gain: 0.1 },
    make: (r) => {
      const t = new Tape(1), glass = silence(0.8), k = between(r, 0.95, 1.06)
      modes(glass, [[1245 * k, 0.8, 0.6], [1249 * k, 0.5, 0.55], [2905 * k, 0.4, 0.34], [4730 * k, 0.2, 0.2], [6980 * k, 0.1, 0.1]])
      t.lay(shape(filter(noise(0.09, r), 'bp', 1500, 0.7), strike(0.002, 0.07)), 0, 0.28)
      let at = 0.004
      for (let i = 0; i < 6; i++) { t.lay(droplet(r, between(r, 480, 1350), between(r, 0.06, 0.12)), at, [0.9, 0.7, 0.8, 0.5, 0.4, 0.28][i]!, between(r, -0.4, 0.4)); at += between(r, 0.045, 0.1) * (1 + i * 0.22) }
      return t.lay(glass, 0.006, 0.2, 0.15)
    },
  },
  wood: {
    level: -18, variants: 3, room: 0.16, poly: 3, jitter: { rate: 0.05, gain: 0.08 },
    // Knüppel auf Stein: harter Schlag mit hellem Kern, dann poltert er nach
    make: (r) => new Tape(0.75).lay(drum(r, 88, 0.2, 2.6), 0, 0.42).lay(woodHit(r, 340, 1.1, 1.2), 0, 0.95).lay(woodHit(r, 655, 0.8, 1.2), 0.001, 0.62).lay(marble(r, 380), 0, 0.42).lay(woodHit(r, 470, 0.8, 0.9), 0.118, 0.34, 0.2).lay(woodHit(r, 425, 0.7, 0.8), 0.19, 0.17, -0.15).lay(woodHit(r, 500, 0.6, 0.7), 0.238, 0.08, 0.1),
  },

  // ---------- Bildkarten und Asse ----------
  // Ein Galoppsprung: drei schnelle Hufe
  hoof: {
    level: -20, variants: 3, room: 0.14, poly: 5, jitter: { rate: 0.05, gain: 0.12 },
    make: (r) => {
      const t = new Tape(0.55)
      for (const [at, v, pan] of [[0, 0.62, -0.2], [0.088, 0.55, 0.15], [0.185, 1, 0]] as const) {
        // Hufeisen auf Stein: hohler Klack, etwas Eisen, kaum Bauch
        t.lay(woodHit(r, between(r, 560, 650), 0.5, 1), at, 0.85 * v, pan).lay(marble(r, 760, 0.8), at, 0.42 * v, pan).lay(drum(r, 104, 0.12, 2), at, 0.32 * v)
        t.lay(shape(filter(noise(0.07, r), 'bp', 900, 0.6), strike(0.004, 0.05)), at + 0.004, 0.14 * v, pan)
      }
      return t
    },
  },
  royal: {
    level: -15, variants: 2, room: 0.22, poly: 1, keep: true, duck: [0.75, 1.3],
    make: (r) => {
      const t = new Tape(2.3), env = (s: number) => line([0, 0], [0.035, 1], [0.22, 0.72], [0.55, 0.62], [1.15, 0])(s)
      t.lay(drum(r, 49, 0.8), 0, 0.62).lay(jingles(r, 7, 1.6), 0.004, 0.42, 0.1).lay(woodHit(r, 190, 1.2), 0, 0.4)
      brass(t, [50, 57, 62, 66, 69], 0.012, 1.2, r, 0.8, env)
      return t.lay(bell(74, 1.4, r), 0.02, 0.26, 0.3).lay(bell(81, 1.1, r), 0.05, 0.16, -0.3).lay(cup(r, 5), 0.07, 0.1, 0.55).hall(0.2, 1.7)
    },
  },
  petals: {
    level: -27, variants: 2, room: 0.35, poly: 2,
    make: (r, v) => {
      // Nur a, d, e, g: passt zur Tischmusik in Moll ebenso wie zu Dur
      const t = new Tape(2.4), tones = v ? [86, 81, 79, 74, 88, 93] : [81, 86, 79, 88, 91, 93]
      tones.forEach((m, i) => t.lay(bell(m, between(r, 0.7, 1.1), r, 0.4), 0.02 + i * 0.115 + between(r, -0.02, 0.02), between(r, 0.22, 0.4), between(r, -0.7, 0.7)))
      for (let i = 0; i < 6; i++) t.lay(gust(0.4, r, between(r, 3800, 7600), 1, line([0, 0], [0.17, 1], [0.4, 0])), i * 0.13, between(r, 0.03, 0.06), between(r, -0.8, 0.8))
      return t.hall(0.3, 1.8, 6000)
    },
  },
  aceHit: {
    level: -14, variants: 2, room: 0.2, poly: 2, keep: true, duck: [0.4, 0.7],
    make: (r) => {
      const t = new Tape(1.9);
      [50, 57, 62, 69, 74, 81].forEach((m, i) => t.lay(mandolin(m, 1.5, r), i * 0.009, 0.6 - i * 0.03, (i - 2.5) * 0.16))
      return t.lay(drum(r, 56, 0.7, 2.8), 0, 0.72).lay(slap(r), 0, 0.6).lay(woodHit(r, 330, 1), 0, 0.42).lay(marble(r, 360, 1.3), 0, 0.4).lay(jingles(r, 8, 1.8), 0.002, 0.55).lay(cup(r, 5), 0.06, 0.12, 0.5).hall(0.16, 1.4)
    },
  },

  // ---------- Nehmen ----------
  sum: { level: -26, variants: 2, room: 0.28, poly: 3, make: (r, v) => { const t = new Tape(1); (v ? [81, 86] : [74, 81]).forEach((m, i) => t.lay(mandolin(m, 0.8, r, { soft: 0.7, ring: 0.8 }), i * 0.075, 0.7, i ? 0.2 : -0.2).lay(bell(m, 0.7, r, 0.5), i * 0.075, 0.3)); return t } },
  whoosh: { level: -26, variants: 3, room: 0.1, poly: 4, jitter: { rate: 0.08, gain: 0.12 }, make: (r) => gust(0.5, r, glide([0, 380], [0.24, 1900], [0.5, 520]), 1.2, line([0, 0], [0.22, 1], [0.5, 0])) },
  heartbeat: {
    level: -21, variants: 2, room: 0.08, poly: 2, jitter: { rate: 0.02, gain: 0.05 },
    make: (r) => {
      const beat = (f: number, d: number) => { const x = sine(0.4, drop(f * 1.9, f, 0.03), strike(0.008, d)); const y = filter(drive(x, 5), 'lp', 900); return unit(y) }
      // Klopfen in der Brust: diese Lage trägt den Schlag auf dem Handy
      const body = (d: number) => { const x = silence(0.2); modes(x, [[196, 0.6, d], [294, 0.8, d * 0.9], [411, 0.8, d * 0.7], [588, 0.5, d * 0.5]]); return unit(shape(x, (t) => Math.min(1, t / 0.005))) }
      const cloth = () => shape(filter(noise(0.12, r), 'lp', 340), strike(0.01, 0.09))
      return new Tape(0.78).lay(beat(58, 0.24), 0, 0.62).lay(body(0.14), 0, 1).lay(body(0.13), 0.25, 0.66).lay(cloth(), 0, 0.25).lay(beat(50, 0.32), 0.25, 0.54).lay(cloth(), 0.25, 0.18)
    },
  },

  // ---------- Settebello ----------
  settebelloRisk: {
    level: -19, room: 0.25, poly: 1, keep: true, duck: [0.6, 1.8],
    make: (r) => {
      const t = new Tape(3)
      t.lay(marranzano(2.4, r, (s) => 760 + 420 * Math.sin(s * 11) * Math.min(1, s * 2), { t60: 3.2 }), 0, 0.55)
      // Zitternde Reibung a gegen b, schwillt an und lässt die Frage offen
      const a = [mandolin(69, 0.5, r, { soft: 0.4 }), mandolin(69, 0.5, r, { soft: 0.4 })], b = [mandolin(70, 0.5, r, { soft: 0.4 }), mandolin(70, 0.5, r, { soft: 0.4 })], hi = mandolin(81, 0.5, r, { soft: 0.5 })
      const swell = line([0, 0.1], [1.5, 0.62], [2.05, 0.05])
      for (let i = 0, s = 0.12; s < 2.05; i++, s += between(r, 0.066, 0.076)) t.add((i % 2 ? b : a)[i % 4 >> 1]!, s, swell(s) * between(r, 0.8, 1), i % 2 ? 0.4 : -0.4)
      for (const s of [0.9, 1.35, 1.8]) t.add(hi, s, 0.12, 0.5)
      for (const s of [0, 0.62, 1.24]) t.lay(drum(r, 48, 0.4), s, 0.42)
      return t.lay(bell(90, 1.6, r, 0.6), 0.02, 0.16, 0.3).lay(bell(91, 1.3, r, 0.4), 1.9, 0.1, -0.3).hall(0.24, 2)
    },
  },
  settebelloMelt: {
    level: -20, room: 0.25, poly: 1, keep: true, duck: [0.85, 2.6],
    make: (r) => {
      // Der Gipfel hält eine Viertelsekunde, weil der Schlag je nach Bildrate etwas früher oder später kommt
      const PEAK = 2.3, t = new Tape(3.3), pull = line([0, 0], [0.12, 0.6], [0.7, 0.35], [PEAK - 0.05, 1], [PEAK + 0.2, 0.9], [PEAK + 0.5, 0])
      // Der Akkord sackt wie Honig ab und steigt dann golden wieder auf
      const bend = glide([0, 1], [0.55, 0.5], [0.9, 0.5], [PEAK - 0.15, 1]);
      [50, 57, 62, 66, 69, 74].forEach((m, i) => {
        const f = 440 * 2 ** ((m - 69) / 12)
        for (const [d, v] of [[1, 0.24], [0.9965, 0.12], [1.0038, 0.11]] as const) t.lay(shape(filter(pad(f * d, PEAK + 0.55, bend, r), 'lp', glide([0, 2600], [0.6, 420], [PEAK, 5200]), 0.9), pull), 0, v, (i - 2.5) * 0.2 + (d === 1 ? 0 : d > 1 ? 0.3 : -0.3))
      })
      for (let i = 0; i < 28; i++) { const s = 0.15 + 1.95 * r(); t.lay(droplet(r, between(r, 150, 420) * (1 + s * 0.5), between(r, 0.09, 0.2)), s, between(r, 0.08, 0.26), between(r, -0.6, 0.6)) }
      // Sog: Glöckchen immer dichter, Rauschen steigt
      for (let i = 0, s = 1; s < PEAK; i++) { t.lay(bell([86, 90, 93, 98][i % 4]!, 0.5, r, 0.4), s, 0.03 + i * 0.006, i % 2 ? 0.6 : -0.6); s += 0.13 * 0.93 ** i }
      t.lay(gust(1.3, r, glide([0, 900], [1.25, 8200]), 1.5, line([0, 0], [1.2, 1], [1.3, 0])), PEAK - 1.22, 0.16)
      return t.lay(sine(PEAK + 0.5, (s) => 73.4 * bend(s), pull), 0, 0.3).hall(0.24, 1.9, 5600)
    },
  },
  settebelloHit: {
    level: -11, room: 0.3, poly: 1, keep: true, cuts: ['settebelloMelt', 'settebelloRisk', 'drumroll'], duck: [0.95, 3.4],
    make: (r) => {
      const t = new Tape(5.6), STEP = 0.128, first = 0.34, top = first + 7 * STEP
      // Einschlag: Trommel, Schellen, tiefer Grund, die Tasse klirrt mit
      t.lay(drum(r, 49, 0.9, 2.6), 0, 0.85).lay(marble(r, 300, 1.6), 0, 0.5).lay(slap(r), 0, 0.55).lay(jingles(r, 10, 2.4), 0.003, 0.6)
      t.lay(gust(0.7, r, glide([0, 9500], [0.2, 4200], [0.7, 1200]), 0.6, strike(0.0015, 0.42)), 0, 0.62).lay(sine(3.2, 73.42, strike(0.02, 2.6)), 0, 0.16).lay(cup(r, 4), 0.09, 0.07, 0.6);
      // Goldener Akkord, von unten nach oben aufgefächert, noch ohne Spitze
      [50, 57, 62, 66, 69, 74].forEach((m, i) => t.lay(bell(m, 3 - i * 0.2, r), i * 0.02, 0.36 - i * 0.02, (i % 2 ? 1 : -1) * (0.15 + i * 0.1)));
      [50, 57, 62, 66, 69, 74].forEach((m, i) => t.lay(mandolin(m, 2.2, r, { ring: 1.3 }), 0.004 + i * 0.014, 0.4, (i - 2.5) * 0.26))
      // Fläche aus drei ungleich starken Stimmen, damit sie schimmert statt auf- und abzupumpen
      const glow = line([0, 0], [0.09, 0.8], [0.7, 0.55], [top, 1], [2.4, 0.6], [4, 0]);
      [50, 57, 62, 66, 69, 76].forEach((m, i) => { for (const [d, v] of [[1, 1], [0.9958, 0.3], [1.0047, 0.26]] as const) t.lay(shape(filter(pad(440 * 2 ** ((m - 69) / 12) * d, 4, () => 1, r), 'lp', glide([0, 700], [0.12, 2600], [0.7, 1500], [top, 4600], [2.4, 2200], [4, 700]), 0.7), glow), 0, 0.17 * v, (i - 2.5) * 0.2 + (d === 1 ? 0 : d > 1 ? 0.4 : -0.4)) })
      // Sieben Münzen, sieben Töne hinauf, jede etwas stärker als die vorige
      ;[74, 76, 78, 81, 83, 85, 86].forEach((m, i) => {
        const at = first + i * STEP, pan = -0.6 + i * 0.2, v = 0.62 + i * 0.05
        t.lay(coin(r, 440 * 2 ** ((m + 24 - 69) / 12), 0.8, 0.15), at, v * 0.55, pan).lay(bell(m + 12, 1.5, r, 1), at, v, pan).lay(mandolin(m, 0.5, r, { ring: 0.7 }), at, v * 0.4, -pan * 0.5)
      })
      // Schimmer zieht hoch, auf dem achten Schlag blüht alles auf
      t.lay(gust(0.62, r, glide([0, 2800], [0.6, 11000]), 1.1, line([0, 0], [0.56, 1], [0.62, 0])), top - 0.58, 0.13)
      t.lay(drum(r, 73, 0.6, 1.8), top, 0.4).lay(jingles(r, 9, 2.6), top, 0.3, -0.3).lay(jingles(r, 7, 2.6), top + 0.01, 0.3, 0.3);
      [62, 69, 74, 78, 81, 86, 90, 93, 98].forEach((m, i) => t.lay(bell(m, 3 - i * 0.16, r), top + i * 0.011, 0.44 - i * 0.022, (i % 2 ? -1 : 1) * (0.1 + i * 0.09)))
      const trem = [mandolin(86, 0.3, r), mandolin(86, 0.3, r), mandolin(90, 0.3, r)]
      for (let i = 0, s = top; s < top + 1.7; i++, s += between(r, 0.058, 0.066)) t.add(trem[i % 3]!, s, 0.24 * (1 - (s - top) / 1.8), i % 2 ? 0.45 : -0.45)
      // Münzregen, der ausrollt
      for (let i = 0; i < 26; i++) { const u = r(); t.lay(coin(r, 440 * 2 ** (([98, 102, 105, 110][i % 4]! - 69) / 12), between(r, 0.35, 0.6), 0.3), top + 0.04 + 1.7 * u ** 1.3, between(r, 0.08, 0.2) * (1 - 0.6 * u), between(r, -0.9, 0.9)) }
      return t.hall(0.3, 2.6, 6400, 0.022)
    },
  },

  // ---------- Scopa ----------
  scopaCharge: {
    level: -15, room: 0.14, poly: 1, keep: true, duck: [0.8, 1.6],
    make: (r) => {
      const t = new Tape(1.62), up = line([0, 0.05], [0.6, 0.28], [1.5, 1])
      roll(t, r, 0, 1.5, (s) => 9 + 13 * (s / 1.5) ** 1.4, up, 0.5)
      const cut = line([0, 0], [0.9, 0.4], [1.5, 1], [1.56, 0])
      t.lay(gust(1.58, r, glide([0, 260], [1.5, 5200]), 1.6, cut), 0, 0.42)
      t.lay(shape(marranzano(1.58, r, (s) => 900 + 700 * Math.sin(6.28 * (3 * s + 2.6 * s * s)), { f: glide([0, 73.42], [1.5, 146.8]), t60: 30 }), line([0, 0.25], [1.5, 1], [1.56, 0])), 0, 0.42)
      for (let i = 0, s = 0; s < 1.45; i++) { t.lay(drum(r, 52 + i * 3, 0.24), s, 0.3 + i * 0.05); s += 0.34 * 0.82 ** i }
      return t
    },
  },
  scopaWind: {
    level: -16, room: 0.18, poly: 1, keep: true, duck: [0.7, 1.8],
    make: (r) => {
      // Der Besen schießt nach rund 0,9 s zum Fenster hinaus, dann muss Platz für den Schriftzug sein
      const t = new Tape(2.35), hump = line([0, 0], [0.4, 0.62], [0.88, 1], [1.25, 0.28], [2.25, 0])
      // Drei Bänder kreisen immer schneller um den Tisch
      const turn = (s: number) => 6.28 * (1.4 * s + 1.1 * s * s)
      for (const [f, q, v, ph] of [[190, 0.8, 0.5, 0], [760, 1.5, 0.75, 2.1], [2300, 1.8, 0.34, 4.2]] as const) {
        const g = gust(2.3, r, (s) => f * (0.8 + 0.9 * hump(s) + 0.28 * Math.sin(turn(s) + ph)), q, hump), L = new Float32Array(g.length), R = new Float32Array(g.length)
        for (let i = 0; i < g.length; i++) { const p = Math.sin(turn(i / 48000) + ph) * 0.8; L[i] = g[i]! * Math.sqrt((1 - p) / 2); R[i] = g[i]! * Math.sqrt((1 + p) / 2) }
        t.add(L, 0, v * 1.4, -1).add(R, 0, v * 1.4, 1)
      }
      t.lay(gust(2.3, r, (s) => 1050 + 900 * hump(s) + 160 * Math.sin(turn(s)), 22, hump), 0, 0.16, 0.3)
      for (let i = 0; i < 22; i++) { const s = 0.12 + 1.05 * r(); t.lay(snap(r, between(r, 0.8, 1.2)), s, 0.22 * hump(s) * between(r, 0.5, 1), Math.sin(turn(s)) * 0.8) }
      return t
    },
  },
  scopaHit: {
    level: -8, room: 0.22, poly: 1, keep: true, cuts: ['scopaCharge'], duck: [1, 3],
    make: (r) => {
      const t = new Tape(5), end = 1.06
      // Einschlag
      t.lay(drive(unit(sine(2, drop(150, 37, 0.07), strike(0.0015, 1.1))), 2.8), 0, 0.66).lay(drum(r, 55, 0.9, 3), 0, 0.6).lay(woodHit(r, 235, 1.6), 0, 0.62).lay(marble(r, 300, 1.8), 0, 0.7).lay(slap(r), 0, 0.8).lay(snap(r, 0.7), 0, 0.5)
      t.lay(gust(1.3, r, glide([0, 7200], [0.25, 1500], [1.3, 260]), 0.5, strike(0.0015, 0.8)), 0, 0.85)
      for (const p of [-0.6, 0, 0.6]) t.lay(jingles(r, 10, 2.4), 0.002, 0.5, p)
      // Tasse und Löffel springen, die Flaschen hinter der Bar antworten
      t.lay(cup(r, 6), 0.07, 0.26, 0.6).lay(cup(r, 5), 0.16, 0.14, -0.7)
      const stab = line([0, 0], [0.02, 1], [0.16, 0.6], [0.42, 0])
      brass(t, [38, 50, 57, 62, 66, 69, 74], 0.004, 0.45, r, 1.35, stab, 9);
      [50, 57, 62, 66, 69, 74, 78].forEach((m, i) => t.lay(mandolin(m, 1.2, r), i * 0.006, 0.42, (i - 3) * 0.24))
      // Tamburello-Wirbel und Lauf hinauf, beides schwillt an und reißt kurz vor dem zweiten Schlag ab
      const grow = (s: number) => 0.62 + 0.55 * ((s - 0.18) / 0.8)
      roll(t, r, 0.15, 0.97, () => 21, line([0, 0.4], [0.82, 1.25]), 0.55);
      [62, 64, 66, 67, 69, 71, 73, 74, 76, 78, 79, 81, 83, 85].forEach((m, i) => { const at = 0.18 + i * 0.0585; t.lay(mandolin(m, 0.42, r, { ring: 0.7 }), at, grow(at), Math.sin(i * 0.9) * 0.55).lay(mandolin(m - 12, 0.4, r, { ring: 0.6 }), at + 0.004, 0.5 * grow(at), -Math.sin(i * 0.9) * 0.4).lay(mandolin(m + 12 > 90 ? m : m + 12, 0.36, r, { ring: 0.6 }), at + 0.006, 0.42 * grow(at), -Math.sin(i * 0.9) * 0.55) })
      t.lay(gust(0.8, r, glide([0, 700], [0.78, 7800]), 1.2, line([0, 0], [0.76, 1], [0.8, 0])), end - 0.83, 0.3)
      for (const c of [t.l, t.r]) for (let i = Math.round((end - 0.05) * 48000); i < c.length; i++) { const s = i / 48000 - end; c[i]! *= s < -0.02 ? 1 - 0.75 * ((s + 0.05) / 0.03) : s < 0 ? 0.25 : Math.min(1, 0.25 + s * 3) }
      // Schlussschlag, danach Ausbruch und Nachglühen
      const ring = line([0, 0], [0.025, 1], [0.16, 0.46], [0.66, 0.4], [0.8, 0.72], [1.75, 0])
      t.lay(drum(r, 49, 1.3, 2.8), end, 0.78).lay(slap(r), end, 0.7).lay(marble(r, 300, 1.6), end, 0.5).lay(jingles(r, 12, 2.6), end, 0.56, -0.3).lay(jingles(r, 12, 2.6), end, 0.56, 0.3).lay(gust(1.2, r, glide([0, 5200], [1.2, 320]), 0.5, strike(0.002, 0.9)), end, 0.5)
      // Nach dem Schlag tritt der Akkord zurück, solange die Zeichen einschlagen, und schwillt mit dem letzten wieder an
      brass(t, [50, 57, 62, 66, 69, 74, 78], end, 1.8, r, 1.4, ring, 8);
      [50, 57, 62, 66, 69, 74, 78, 86].forEach((m, i) => t.lay(mandolin(m, 2, r, { ring: 1.2 }), end + i * 0.008, 0.4, (i - 3.5) * 0.22).lay(bell(m + 12, 2.2, r), end + i * 0.008, 0.2, (3.5 - i) * 0.24))
      const trem = [mandolin(86, 0.3, r), mandolin(86, 0.3, r), mandolin(90, 0.3, r)]
      for (let i = 0, s = end + 0.74; s < end + 2.2; i++, s += between(r, 0.056, 0.064)) t.add(trem[i % 3]!, s, 0.5 * (1 - (s - end - 0.74) / 1.6), i % 2 ? 0.5 : -0.5)
      rumble(t, r, 0.05, 4.4, 0.26, line([0, 0], [0.9, 0.5], [1.15, 0.8], [1.8, 1], [4.3, 0]))
      embers(t, r, 1.1, 3.6, 34, 0.2)
      return t.hall(0.22, 2.4, 4600)
    },
  },
  eruption: {
    level: -11, room: 0.18, poly: 1, keep: true, duck: [0.8, 3],
    make: (r) => {
      // Nach dem ersten Stoß tritt der Berg zurück: Dort schlagen die sechs Zeichen von „SCOPA!" ein (0,18 bis 0,75). Mit dem letzten bricht er ganz aus
      const t = new Tape(5), wave = line([0, 0], [0.04, 1], [0.17, 0.42], [0.62, 0.36], [0.8, 1], [1.5, 0.95], [4.6, 0])
      rumble(t, r, 0, 4.7, 0.62, wave)
      // Fauchen des Schlots in der Lage, die auch ein Handy wiedergibt
      const surge = unit(filter(filter(noise(4.4, r), 'lp', 7), 'lp', 9))
      for (const pan of [-0.5, 0.5]) t.lay(shape(drive(unit(filter(filter(noise(4.4, r), 'bp', glide([0, 1300], [0.4, 760], [4.4, 340]), 0.8), 'hp', 240)), 1.6), (s) => wave(s) * (0.5 + 0.8 * Math.abs(surge[Math.min(surge.length - 1, Math.floor(s * 48000))]!))), 0, 0.42, pan)
      // Stöße aus dem Schlot
      for (const [at, v, p] of [[0.02, 0.9, 0], [0.77, 1, -0.2], [1.3, 0.6, 0.3], [1.85, 0.45, -0.1], [2.5, 0.3, 0.2]] as const) {
        t.lay(drum(r, between(r, 40, 50), at < 0.1 ? 0.5 : 1.1, 3.4), at, 0.62 * v, p * 0.5).lay(woodHit(r, between(r, 190, 240), 1.6, 0.8), at, 0.4 * v, p)
        t.lay(gust(1.1, r, glide([0, 3600], [0.12, 1300], [1.1, 240]), 0.6, strike(0.006, at < 0.1 ? 0.3 : 0.8)), at, 0.75 * v, p)
      }
      t.lay(gust(4.2, r, glide([0, 1800], [1, 3600], [4.2, 1500]), 0.6, line([0, 0], [0.7, 1], [4.2, 0])), 0, 0.1)
      embers(t, r, 0.15, 4, 80, 0.45)
      // Im Café zittern Tasse und Flaschen mit
      for (const [at, v, p] of [[0.1, 0.8, 0.6], [0.86, 1, -0.6], [1.12, 0.6, 0.7], [1.42, 0.7, -0.5], [1.8, 0.4, 0.5], [2.2, 0.35, -0.7]] as const) t.lay(cup(r, 5), at, 0.13 * v, p)
      return t.hall(0.2, 2.4, 3200)
    },
  },
  cheer: {
    level: -16, variants: 2, room: 0.3, poly: 1, keep: true, duck: [0.3, 1.8],
    make: (r) => {
      const t = new Tape(3)
      // Die Runde am Tisch ruft „Eeeh!"
      for (let i = 0; i < 15; i++) {
        const low = i % 3 !== 0, f = low ? between(r, 145, 235) : between(r, 270, 400), sec = between(r, 1.2, 2.1), top = between(r, 1.18, 1.42)
        const vowel = r() < 0.65 ? ([glide([0, 480], [0.5, 640]), glide([0, 1950], [0.6, 1650]), 2600] as const) : ([glide([0, 620], [0.4, 760]), glide([0, 1500], [0.4, 1180]), 2500] as const)
        const k = low ? 1 : 1.14, mouth = vowel.map((v) => (typeof v === 'number' ? v * k : (s: number) => v(s) * k)) as unknown as typeof vowel
        t.lay(voice(sec, r, glide([0, f], [0.25, f * top], [sec * 0.6, f * top * 0.97], [sec, f * 0.82]), mouth, line([0, 0], [between(r, 0.05, 0.16), 1], [sec * 0.55, 0.8], [sec, 0])), between(r, 0, 0.28), between(r, 0.13, 0.26), between(r, -0.9, 0.9))
      }
      // Klatschen, jeder in seinem Takt
      for (let p = 0; p < 9; p++) {
        const pan = between(r, -0.9, 0.9), tone = between(r, 950, 1750), gap = between(r, 0.17, 0.24)
        for (let s = between(r, 0.15, 0.5); s < 2.35; s += gap * between(r, 0.9, 1.1)) t.lay(shape(filter(noise(0.05, r), 'bp', tone * between(r, 0.9, 1.1), 1.1), strike(0.0008, 0.028)), s, 0.17 * (1 - s / 2.9) * between(r, 0.6, 1), pan)
      }
      return t.hall(0.2, 1.2, 3600)
    },
  },

  // ---------- Auszählen ----------
  // Grundton d'' bei rate 1, mit rate = 2^(n/12) die Leiter hinauf
  countTick: {
    level: -20.5, variants: 3, room: 0.16, poly: 6, jitter: { rate: 0, gain: 0.06 },
    make: (r) => {
      const x = silence(0.26)
      modes(x, [[587.33, 1, 0.17], [588.1, 0.4, 0.15], [1174.7, 0.3, 0.1], [2310, 0.36, 0.05], [5290, 0.12, 0.02]])
      return new Tape(0.28).lay(x, 0, 0.9).lay(snap(r, 1.1), 0, 0.14).lay(coin(r, 3520, 0.16, 0), 0, 0.1)
    },
  },
  countWin: {
    level: -15.5, room: 0.26, poly: 2, duck: [0.4, 1],
    make: (r) => {
      const t = new Tape(2.2);
      [74, 78, 81, 86].forEach((m, i) => t.lay(mandolin(m, 1.3, r), i * 0.06, 0.55, (i - 1.5) * 0.3).lay(bell(m, 1.3, r), i * 0.06, 0.3, (1.5 - i) * 0.3))
      return t.lay(skin(r, 104), 0.18, 0.55).lay(jingles(r, 6), 0.18, 0.3).lay(coin(r, 3520, 0.9), 0.19, 0.2, 0.3).hall(0.18, 1.5, 5200)
    },
  },
  scaleTip: {
    level: -19, variants: 2, room: 0.2, poly: 2,
    make: (r) => {
      const t = new Tape(1.35), k = between(r, 0.95, 1.05), sec = 0.36
      // Knarren des Balkens, dann setzt die Schale auf
      const creak = filter(shape(creaks(sec, glide([0, 34], [0.18, 62], [sec, 44])), line([0, 0], [0.12, 1], [sec, 0])), 'bp', glide([0, 620 * k], [0.18, 980 * k], [sec, 700 * k]), 5)
      const bowl = silence(0.95)
      modes(bowl, [[337 * k, 1, 0.75], [339 * k, 0.6, 0.7], [688 * k, 0.6, 0.5], [1122 * k, 0.45, 0.38], [1741 * k, 0.32, 0.26], [2630 * k, 0.2, 0.16]])
      t.lay(creak, 0, 0.42, -0.2).lay(bowl, 0.3, 0.62, 0.15).lay(woodHit(r, 170, 0.9), 0.3, 0.6)
      for (let i = 0; i < 5; i++) t.lay(coin(r, between(r, 4200, 6200), 0.14, 0), 0.31 + i * between(r, 0.03, 0.05), 0.12 / (1 + i * 0.4), between(r, -0.3, 0.5))
      return t
    },
  },
  drumroll: {
    level: -16, variants: 2, room: 0.16, poly: 1, keep: true, duck: [0.5, 1.4],
    make: (r) => {
      const t = new Tape(1.75), up = line([0, 0.16], [0.7, 0.4], [1.48, 1])
      roll(t, r, 0, 1.49, (s) => 20 + s * 4, up, 0.55)
      for (let i = 0, s = 0; s < 1.48; i++, s += 0.0905) t.lay(drum(r, i % 2 ? 78 : 72, 0.16, 1.6), s, 0.2 * up(s))
      return t
    },
  },
  stamp: {
    level: -12.5, variants: 2, room: 0.18, poly: 3, keep: true, jitter: { rate: 0.02, gain: 0.04 }, duck: [0.35, 0.4],
    make: (r) => new Tape(0.95).lay(drum(r, 72, 0.2, 3.2), 0, 0.4).lay(woodHit(r, 330, 1), 0, 0.66).lay(woodHit(r, 610, 0.9, 1.2), 0, 0.8).lay(marble(r, 520, 1.6), 0, 0.85).lay(table(r, 1.2), 0.002, 0.6).lay(rub(0.09, r, 1900, 900, line([0, 0], [0.02, 1], [0.09, 0])), 0.006, 0.18).lay(cup(r, 3), 0.1, 0.045, 0.5),
  },

  // ---------- Schluss ----------
  winFanfare: {
    level: -13.5, room: 0.22, poly: 1, keep: true, duck: [1, 4],
    make: (r) => {
      const t = new Tape(5.8), e = 0.142
      // Drei Takte 6/8 in Dur, dann der große Schluss
      const tune: [number, number][] = [[0, 69], [1, 74], [2, 78], [3, 81], [5, 78], [6, 79], [7, 83], [8, 79], [9, 76], [10, 78], [11, 79], [12, 81], [13, 79], [14, 78], [15, 76], [16, 79], [17, 73]]
      // Zweite Stimme darunter, in der Tonart D-Dur. Im zweiten Takt (G-Dur) liegt unter dem g das d, nicht das e
      const third: Record<number, number> = { 9: 3, 2: 5, 6: 4, 7: 3, 11: 4, 4: 3, 1: 4 }
      for (const [at, m] of tune) t.lay(mandolin(m, 0.9, r), at * e, 0.46, -0.25).lay(mandolin(m - (m === 79 && at < 9 ? 5 : third[m % 12]!), 0.8, r), at * e + 0.006, 0.3, 0.35)
      const hit = line([0, 0], [0.018, 1], [0.12, 0.6], [0.3, 0])
      for (const [at, chord] of [[0, [50, 57, 62, 66]], [3, [50, 57, 62, 66]], [6, [43, 55, 59, 62]], [9, [45, 57, 61, 64]], [12, [50, 57, 62, 66]], [15, [45, 57, 61, 67]]] as const) {
        brass(t, chord, at * e, 0.34, r, 0.7, hit)
        t.lay(skin(r, 98), at * e, 0.6).lay(jingles(r, 6), at * e, 0.3, 0.2)
        for (const o of [1, 2]) t.lay(slap(r), (at + o) * e, o === 2 ? 0.26 : 0.16, 0.2).lay(jingles(r, 4, 0.7), (at + o) * e, 0.16, -0.2)
      }
      const end = 18 * e, ring = line([0, 0], [0.03, 1], [0.5, 0.75], [2.4, 0])
      brass(t, [38, 50, 57, 62, 66, 69, 74], end, 2.45, r, 1.1, ring, 8)
      t.lay(drum(r, 49, 1.2, 2.6), end, 0.7).lay(jingles(r, 12, 2.4), end, 0.45);
      [50, 57, 62, 66, 69, 74, 78, 81, 86].forEach((m, i) => t.lay(mandolin(m, 2.2, r, { ring: 1.3 }), end + i * 0.012, 0.3, (i - 4) * 0.2).lay(bell(m + 12, 2.6, r), end + i * 0.03, 0.12, (4 - i) * 0.2))
      const trem = [mandolin(86, 0.3, r), mandolin(86, 0.3, r)]
      for (let i = 0, s = end + 0.1; s < end + 1.9; i++, s += between(r, 0.06, 0.068)) t.add(trem[i % 2]!, s, 0.2 * Math.sin((Math.PI * (s - end)) / 1.95), 0.3)
      return t.hall(0.22, 2.2, 5000)
    },
  },
  loseCadence: {
    level: -18, room: 0.28, poly: 1, keep: true, duck: [0.9, 3.4],
    make: (r) => {
      const t = new Tape(4.8)
      // Absteigende Moll-Kadenz, wird langsamer; der Marranzano zuckt am Ende mit den Schultern
      const at = [0, 0.27, 0.55, 0.85, 1.19, 1.59];
      [69, 67, 65, 64, 61, 62].forEach((m, i) => t.lay(mandolin(m, 2, r, { soft: 0.35, ring: i === 5 ? 1.4 : 1 }), at[i]!, 0.62 - i * 0.03, 0.15))
      for (const [s, chord] of [[0, [50, 58, 62]], [0.85, [45, 57, 61]], [1.59, [38, 50, 57, 65]]] as const) chord.forEach((m, i) => t.lay(mandolin(m, 2.2, r, { soft: 0.8, ring: 1.2 }), s + i * 0.022, 0.4, (i - 1) * 0.35))
      t.lay(drum(r, 49, 0.9, 1.6), 1.59, 0.34)
      return t.lay(marranzano(1.3, r, glide([0, 1700], [0.3, 760], [0.9, 480]), { t60: 1.5 }), 2.5, 0.36, -0.15).hall(0.22, 1.9, 3600)
    },
  },

  // ---------- Oberfläche ----------
  uiTap: { level: -33, variants: 3, room: 0.05, poly: 3, jitter: { rate: 0.04, gain: 0.1 }, make: (r) => woodHit(r, 860, 0.3, 0.5) },
  uiOpen: { level: -31, variants: 2, room: 0.2, poly: 2, make: (r) => new Tape(0.8).lay(rub(0.2, r, 1200, 3000, line([0, 0], [0.09, 1], [0.2, 0])), 0, 0.2).lay(mandolin(74, 0.6, r, { soft: 0.8, ring: 0.6 }), 0.03, 0.5, -0.15).lay(mandolin(81, 0.6, r, { soft: 0.8, ring: 0.6 }), 0.095, 0.5, 0.15) },
}

/** Rohton für Flächen, wird danach weich gefiltert. `bend` biegt die Tonhöhe */
const pad = (f: number, sec: number, bend: (t: number) => number, r: Rand): F => saw(sec, (t) => f * bend(t), r())
/** Ruckelndes Knarren: Folge kleiner Reibimpulse */
function creaks(sec: number, f: (t: number) => number): F {
  const x = silence(sec)
  let p = 0
  for (let i = 0; i < x.length; i++) { p += f(i / 48000) / 48000; if (p >= 1) { p -= 1; x[i] = 1 } }
  return x
}

export const NAMES = Object.keys(RECIPES) as SoundName[]
/** Rechnet eine Fassung fertig aus: ein Kanal (mittig) oder zwei */
export function render(name: SoundName, variant = 0): F[] {
  const k = RECIPES[name]
  return finish(k.make(randomFor(`${name}#${variant}`), variant), k.level)
}
