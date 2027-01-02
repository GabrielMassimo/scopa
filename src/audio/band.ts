// Die Kapelle: spielt die Stimmungen aus music.ts (Café) und barcarola.ts (Hafen) auf der Audio-Uhr und blendet zwischen ihnen über.
import type { PlaceId } from '../stage/places.ts'
import type { Mood } from './audio.ts'
import { BARCAROLA, BORROWED, GUITAR, HARBOUR_SAMPLES, STOPPED } from './barcarola.ts'
import { type Rand, between } from './dsp.ts'
import { KEYS as CAFE_KEYS, type Memory, type PutOptions, SAMPLES, SCORES, type Score } from './music.ts'

const KEYS: Record<string, readonly number[]> = { ...CAFE_KEYS, g: GUITAR, d: STOPPED }
/** Jeder Ort hat seine eigene Musik */
const BOOKS: Record<PlaceId, Record<Exclude<Mood, 'aus'>, Score>> = { caffe: SCORES, porto: BARCAROLA }
const HARBOUR = [...BORROWED, ...HARBOUR_SAMPLES]
/** Klangproben, die da sein müssen, bevor die Musik eines Ortes beginnt */
export const samplesFor = (place: PlaceId): readonly string[] => (place === 'porto' ? HARBOUR : SAMPLES)
/** Genug, um anzufangen: alle Instrumente, am Hafen dazu das erste Wasser und die Möwen. Tau, Glocken, Kutter und Horn dürfen nachkommen, bis dahin fehlen sie nur */
export const enoughFor = (place: PlaceId): readonly string[] => (place === 'porto' ? HARBOUR.slice(0, HARBOUR.indexOf('~w0') + 1) : SAMPLES)

const PANS = [-0.35, -0.1, 0, 0.2, 0.35]
interface Group { score: Score; /** Ihr erster Schlag */ from: number; out: GainNode; nodes: AudioNode[]; pans: GainNode[]; next: number; n: number; mem: Memory; live: Set<AudioBufferSourceNode> }

/** Spielt die Stimmungen. Arbeitet mit jeder Audio-Uhr, auch ohne Ton (OfflineAudioContext) */
export class Band {
  mood: Mood = 'aus'
  place: PlaceId = 'caffe'
  private group: Group | null = null
  private ctx: BaseAudioContext
  private out: AudioNode
  private get: (key: string) => AudioBuffer | undefined
  private r: Rand
  constructor(ctx: BaseAudioContext, out: AudioNode, get: (key: string) => AudioBuffer | undefined, r: Rand) { this.ctx = ctx; this.out = out; this.get = get; this.r = r }

  /** Wechselt Stimmung oder Ort: alte Musik ausblenden, neue ab `now` weich einsetzen. Mit `entry` fällt ihr erster Schlag genau auf diese Zeit: Sie kommt mit Schwung herein und rückt dann auf ihre gewohnte Lautstärke zurück */
  to(mood: Mood, now: number, place: PlaceId = 'caffe', entry = 0) {
    const k = mood === 'aus' ? null : BOOKS[place][mood], stays = mood === this.mood
    this.place = place
    if (stays && k === (this.group?.score ?? null)) return
    this.mood = mood
    const old = this.group
    this.group = null
    if (old) {
      const slow = mood === 'finale' || mood === 'spannung' ? 0.16 : stays ? 0.7 : 0.45, unheard = old.from > now
      old.out.gain.cancelScheduledValues(now)
      old.out.gain.setTargetAtTime(0, now, slow)
      // Was noch gar nicht eingesetzt hat, fängt auch nicht mehr an
      for (const s of old.live) s.stop(unheard ? now : now + slow * 8)
      this.release(old)
    }
    if (!k) return
    const { ctx } = this
    const out = ctx.createGain(), tone = ctx.createBiquadFilter()
    if (entry > now) { out.gain.setValueAtTime(k.level * 2.3, now); out.gain.setTargetAtTime(k.level, entry + 3, 2.5) }
    else { out.gain.setValueAtTime(0, now); out.gain.setTargetAtTime(k.level, now, k.fadeIn) }
    tone.type = 'lowpass'; tone.frequency.value = k.tone; tone.Q.value = 0.5
    out.connect(tone).connect(this.out)
    const nodes: AudioNode[] = [out, tone]
    const pans = PANS.map((p) => { const g = ctx.createGain(), node = ctx.createStereoPanner(); node.pan.value = p; g.connect(node).connect(out); nodes.push(g, node); return g })
    const from = entry > now ? entry : now + (old ? 0.35 : 0.12)
    this.group = { score: k, from, out, nodes, pans, next: from, n: 0, mem: { pass: 0, part: 0, bar: 0, length: 0 }, live: new Set() }
  }
  /** Am Tisch: gleich still, bei `at` beginnt eine Melodie von vorn. Sie kommt doppelt so kräftig herein und rückt dann langsam zurück, sonst klänge es nach dem großen Auftritt wie abgebrochen. Lief gerade eine Pause, kommt gleich die nächste. `false`: Am Tisch spielt nichts, es bleibt alles, wie es ist */
  reprise(now: number, at: number): boolean {
    const g = this.group
    if (!g || this.mood !== 'tisch' || !g.n) return false
    for (const s of g.live) s.stop(now + 0.15)
    g.out.gain.cancelScheduledValues(now); g.out.gain.setTargetAtTime(0, now, 0.025); g.out.gain.setValueAtTime(g.score.level * 2, at - 0.01); g.out.gain.setTargetAtTime(g.score.level, at + 4, 4)
    g.next = at; g.mem.bar = g.mem.part % 2 ? -1 : g.mem.length
    return true
  }
  /** Löst eine abgewählte Stimmung vom Pult, sobald ihr letzter Ton verklungen ist */
  private release(g: Group) { if (g !== this.group && !g.live.size) for (const n of g.nodes) n.disconnect() }
  /** Plant alle Takte, die vor `until` beginnen */
  advance(now: number, until: number) {
    const g = this.group
    if (!g) return
    const k = g.score
    // Nach einer Unterbrechung nicht alles Versäumte auf einmal nachholen
    if (g.next < now) g.next = now + 0.06
    while (g.next < until) {
      const start = g.next
      k.bar(g.n++, (at, key, gain, o) => this.note(g, start + at * k.eighth, key, gain, k.eighth, o), this.r, g.mem)
      g.next += k.eighth * 6
    }
  }
  private note(g: Group, at: number, key: string, gain: number, eighth: number, o: PutOptions = {}) {
    let name = `~${key}`, rate = o.rate ?? 1
    if (o.midi !== undefined) {
      const m = o.midi, near = KEYS[key]!.reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a))
      name += near
      rate *= 2 ** ((m - near) / 12)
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
