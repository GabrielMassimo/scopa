// Mischpult: Effekte und Musik getrennt, gemeinsamer Raum, sanfter Begrenzer am Ende.
// Funktioniert gleich mit AudioContext und OfflineAudioContext, darum misst das Labor genau das, was man hört.
import { clamp } from '../core/util.ts'
import { type F, SR, filter, noise, randomFor, shape } from './dsp.ts'

export interface Bus {
  /** Eingänge der Effekte: trocken und in den Raum */
  fx: GainNode
  fxRoom: GainNode
  /** Eingang der Musik */
  music: GainNode
  /** Eingänge für die Musik der großen Momente: hängt am Musikregler, wird aber nie zurückgenommen */
  parts: GainNode
  partsRoom: GainNode
  /** Regler */
  duck: GainNode
  musicVolume: GainNode
  /** Letzter Regler vor dem Ausgang */
  master: GainNode
}

/** Raumantwort: kleines Café mit Fliesen, Holz und Polstern. Dichte frühe Rückwürfe, kurzer, dunkler Ausklang */
export function roomImpulse(): [F, F] {
  return ['l', 'r'].map((side) => {
    const r = randomFor(`raum-${side}`)
    const x = filter(filter(shape(noise(1.1, r), (t) => (t < 0.01 ? 0 : Math.exp((-6.9 * t) / 0.92))), 'lp', (t) => 750 + 6000 * Math.exp(-t * 5.5), 0.6), 'hp', 190)
    for (let i = 0; i < 11; i++) { const at = Math.round((0.005 + 0.034 * r()) * SR); x[at]! += (r() < 0.5 ? -1 : 1) * (0.9 - i * 0.06) }
    return shape(x, (t) => Math.min(1, (1.1 - t) / 0.1))
  }) as [F, F]
}
export function toBuffer(ch: readonly F[], rate = SR): AudioBuffer {
  const b = new AudioBuffer({ numberOfChannels: ch.length, length: ch[0]!.length, sampleRate: rate })
  ch.forEach((c, i) => b.copyToChannel(c, i))
  return b
}
/** Der Faltungshall verlangt genau die Abtastrate des Geräts (oft 44100), sonst wirft er einen Fehler und alles bliebe stumm */
function resample(x: F, rate: number): F {
  if (rate === SR) return x
  const y: F = new Float32Array(Math.floor((x.length * rate) / SR)), step = SR / rate
  for (let i = 0; i < y.length; i++) { const p = i * step, k = Math.floor(p); y[i] = x[k]! + ((x[k + 1] ?? 0) - x[k]!) * (p - k) }
  return y
}
const impulses = new Map<number, AudioBuffer>()
function impulseFor(rate: number): AudioBuffer {
  let b = impulses.get(rate)
  if (!b) impulses.set(rate, (b = toBuffer(roomImpulse().map((x) => resample(x, rate)), rate)))
  return b
}

/** Stellung des Musikreglers (0 bis 1) als Verstärkung. Flacher als bei den Effekten: Auf halber Stellung (so wird das Spiel ausgeliefert) trägt die Musik 4,5 dB mehr, ganz oben bleibt es, wie es war */
export const musicGain = (v: number) => v ** 1.25
/** Dasselbe für die Musik der großen Momente. Auf halber Stellung so laut wie die Effekte bei ihrer Vorgabe (0,9), darüber steigt sie nur noch wenig, sonst schlüge der Begrenzer zu */
export const partGain = (v: number) => 0.81 * (2 * v) ** 0.75

export function makeBus(ctx: BaseAudioContext): Bus {
  const gain = (v: number, to?: AudioNode) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g }
  const master = gain(1, ctx.destination)
  // Letzte Sicherung: bis 0,75 unverändert, darüber weich gegen 0,96
  const clip = ctx.createWaveShaper(), curve = new Float32Array(4097)
  for (let i = 0; i < curve.length; i++) { const v = (i / 2048 - 1) * 4, a = Math.abs(v); curve[i] = a <= 0.75 ? v : Math.sign(v) * (0.75 + 0.21 * Math.tanh((a - 0.75) / 0.21)) }
  clip.curve = curve
  clip.connect(master)
  // Der Begrenzer hebt von sich aus an, `trim` nimmt das zurück (0,25 gehört zum Kennlinienbereich)
  const trim = gain(0.25 * TRIM, clip)
  const limit = ctx.createDynamicsCompressor()
  limit.threshold.value = -9; limit.knee.value = 8; limit.ratio.value = 9; limit.attack.value = 0.003; limit.release.value = 0.16
  limit.connect(trim)
  const room = ctx.createConvolver()
  room.buffer = impulseFor(ctx.sampleRate)
  room.connect(gain(1, limit))
  const musicVolume = gain(1, limit)
  musicVolume.connect(gain(0.3, room))
  const duck = gain(1, musicVolume), music = gain(1, duck)
  return { fx: gain(1, limit), fxRoom: gain(1, room), music, parts: gain(1, limit), partsRoom: gain(1, room), duck, musicVolume, master }
}
/** Gleicht die automatische Anhebung des Begrenzers fast aus (genau wäre 0,7), im Labor gemessen: leise Klänge kommen 1,8 dB lauter heraus als ihr `level` */
const TRIM = 0.86

/** Nimmt die Musik zurück. Jeder Wunsch gilt für seine eigene Zeit, überlappen sich mehrere, zählt der stärkste. Spiel und Messung (offline.ts) teilen sich diese Rechnung */
export function makeDuck(bus: Bus) {
  const g = bus.duck.gain
  let claims: { from: number; until: number; deep: number; firm: boolean }[] = [], rest = 0
  const deepest = (live: (c: (typeof claims)[number]) => boolean) => claims.reduce((d, c) => (live(c) ? Math.max(d, c.deep) : d), 0)
  /** Plant den Regler ab `at` neu, `was` gilt bis dahin */
  const plan = (at: number, was: number) => {
    for (const t of [...new Set([at, ...claims.flatMap((c) => [c.from, c.until])])].filter((t) => t >= at).sort((a, b) => a - b)) {
      const want = deepest((c) => c.from <= t && c.until > t)
      if (want !== was) g.setTargetAtTime(1 - want, t, want > was ? 0.05 : 0.5)
      was = want
    }
  }
  /** `firm`: Musik eines großen Moments. Sie darf die übrige immer zum Schweigen bringen, auch wenn deren Einsatz schon bestellt ist */
  const duck = (amount: number, seconds: number, at: number, firm = false) => {
    if (at < rest && !firm) return
    const was = deepest((c) => c.from < at && c.until >= at)
    claims = claims.filter((c) => c.until > at - 60)
    claims.push({ from: at, until: at + clamp(Number.isFinite(seconds) ? seconds : 1, 0.05, 30), deep: clamp(Number.isFinite(amount) ? amount : 0), firm })
    g.cancelScheduledValues(at); plan(at, was)
  }
  /** Hebt alles auf: Ab `at` ist die Musik sofort wieder ganz da. Geräusche, die sie vor `until` noch zurücknehmen wollen, kommen zu spät */
  const lift = (at: number, until = at) => {
    rest = until; claims = claims.filter((c) => c.from >= until)
    g.cancelScheduledValues(at); g.setTargetAtTime(1, at, 0.02); plan(until, 0)
  }
  /** Die großen Momente sind vorbei. Was Geräusche zurücknehmen, gilt weiter */
  const release = (at: number) => {
    rest = at; claims = claims.filter((c) => !c.firm)
    g.cancelScheduledValues(at)
    const still = deepest((c) => c.from <= at && c.until > at)
    // Immer neu setzen: War das Öffnen für später bestellt, ist es mit der Zeile davor gestrichen
    g.setTargetAtTime(1 - still, at, 0.02)
    plan(at, still)
  }
  return { duck, lift, release }
}

export interface Voice {
  source: AudioBufferSourceNode
  amp: GainNode
  /** Nach dem Ende aufrufen: löst alle Knoten vom Pult */
  free: () => void
}
/** Startet einen fertigen Klang auf dem Pult */
export function startVoice(ctx: BaseAudioContext, bus: Bus, buffer: AudioBuffer, at: number, o: { gain: number; rate: number; pan: number; room: number; /** Musik eines großen Moments */ part?: boolean }): Voice {
  const source = ctx.createBufferSource(), amp = ctx.createGain()
  source.buffer = buffer
  source.playbackRate.value = clamp(o.rate, 0.2, 8)
  amp.gain.value = clamp(o.gain, 0, 3)
  source.connect(amp)
  const nodes: AudioNode[] = [source, amp]
  let last: AudioNode = amp
  // Einkanalige Klänge immer über den Panner, damit die Lautheit stimmt
  if (o.pan !== 0 || buffer.numberOfChannels === 1) { const p = ctx.createStereoPanner(); p.pan.value = clamp(o.pan, -1, 1); amp.connect(p); nodes.push(p); last = p }
  last.connect(o.part ? bus.parts : bus.fx)
  if (o.room > 0) { const s = ctx.createGain(); s.gain.value = o.room; last.connect(s).connect(o.part ? bus.partsRoom : bus.fxRoom); nodes.push(s) }
  source.start(at)
  return { source, amp, free: () => { for (const n of nodes) n.disconnect() } }
}

/** Kleiner Spielraum (Sekunden): Gleiche Klänge werden um bis zu 14 ms versetzt, die Reihenfolge der Einsätze ist deshalb nicht streng */
const SLACK = 0.02
/** Welche Stimmen müssen gehen, damit bei `at` noch eine mit diesem Namen Platz hat? Älteste zuerst, geschützte (`keep`) zuletzt */
export function crowdedOut<V extends { name: string; keep: boolean; from: number; to: number }>(voices: readonly V[], name: string, at: number, poly: number, max: number): V[] {
  const rest = voices.filter((q) => q.from <= at + SLACK && q.to > at + SLACK).sort((a, b) => a.from - b.from), out: V[] = []
  const same = rest.filter((q) => q.name === name)
  for (const q of same.slice(0, Math.max(0, same.length - poly + 1))) out.push(...rest.splice(rest.indexOf(q), 1))
  while (rest.length >= max) out.push(...rest.splice(Math.max(0, rest.findIndex((q) => !q.keep)), 1))
  return out
}
