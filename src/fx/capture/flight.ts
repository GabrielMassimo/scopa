import * as THREE from 'three'
import type { CardView, Pose } from '../../cards/card.ts'
import { type Ease, inOutSine } from '../../core/ease.ts'
import { clamp, lerp, reducedMotion, smooth } from '../../core/util.ts'
import { suitOf, type Suit } from '../../game/types.ts'
import type { Fx, Take } from '../context.ts'
import { burst, hot, ring } from '../particles.ts'
import { Ribbon } from './ribbon.ts'

/** Leuchtfarbe je Farbe der gespielten Karte */
export const TINT: Record<Suit, THREE.Color> = { ori: hot('#ffb038', 1.7), coppe: hot('#ff3b4e', 1.5), spade: hot('#6fa4ff', 1.6), bastoni: hot('#9db84a', 1.15) }
export const GOLD = hot('#ffb038', 1.7)

const UP = new THREE.Vector3(0, 1, 0)
/** Anlauf langsam, Mitte schnell, am Ende noch mit Schwung: Karten klatschen auf den Stapel */
const dive: Ease = (t) => { const k = clamp(t); return k * k * (2.1 - 1.1 * k) }

const nor = new THREE.Vector3(), ray = new THREE.Vector3()
/** Belichtung einer fliegenden Karte: Dicht unter der Lampe würde das weiße Papier ausbrennen, deshalb gegenhalten */
export function expose(fx: Fx, c: CardView) {
  const { lamp } = fx.stage, root = c.root
  ray.subVectors(lamp.position, root.position); const d2 = ray.lengthSq()
  const lit = Math.abs(nor.set(0, 1, 0).applyQuaternion(root.quaternion).dot(ray)) / Math.sqrt(d2)
  // Streulicht und Glanzlicht getrennt gerechnet, auf Tischhöhe kommt genau 1 heraus
  const e = (lamp.intensity * lit) / d2
  c.u.uTone.value = clamp((0.9 - 0.05 * e) / (0.27 * e + 0.15), 0.1, 1)
}
/** Hält diese Karten richtig belichtet, bis die Rückgabe aufgerufen wird */
export function keepExposed(fx: Fx, cards: CardView[]) {
  const stop = fx.clock.onTick(() => { for (const c of cards) expose(fx, c) })
  return () => { stop(); for (const c of cards) c.u.uTone.value = 1 }
}

export interface SwarmOptions {
  dur?: number
  delay?: number
  /** Versatz von Karte zu Karte */
  stagger?: number
  /** Abstand der Karten von der gemeinsamen Bahn am Anfang und in der Mitte des Fluges */
  radius?: [number, number]
  /** Ganze Drehungen um die Blickachse */
  turns?: number
  trail?: boolean
  color?: THREE.Color
  /** Höhe der Bahn */
  lift?: number
  /** Gemeinsamer Startpunkt der Bahn. Fehlt er, startet jede Karte von ihrer eigenen Stelle */
  from?: THREE.Vector3
}

/** Karten fliegen von ihrer momentanen Lage in Kurven auf ihre Plätze im Stapel, umeinander gedreht und mit Schweif. */
export async function swarm(fx: Fx, cards: CardView[], targets: Pose[], o: SwarmOptions = {}): Promise<void> {
  const n = cards.length
  if (!n) return
  if (o.delay) await fx.clock.wait(o.delay)
  const dur = o.dur ?? 0.46, gap = o.stagger ?? Math.min(0.045, 0.2 / n), turns = o.turns ?? 1, [r0, r1] = o.radius ?? [0, 0.32], lift = o.lift ?? 1.5
  const axis = new THREE.Vector3(0, 0, 1).applyQuaternion(fx.stage.rig.camera.quaternion)
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(fx.stage.rig.camera.quaternion), upward = new THREE.Vector3(0, 1, 0).applyQuaternion(fx.stage.rig.camera.quaternion)
  const color = o.color ?? GOLD, total = dur + gap * (n - 1)
  const ways = cards.map((c, i) => {
    c.halt()
    const a = c.pose, to = targets[i]!, start = (o.from ?? a.pos).clone(), way = to.pos.clone().sub(start), flat = new THREE.Vector3(-way.z, 0, way.x).normalize()
    // Bahn holt erst aus, vom Stapel weg, und fällt dann von oben hinein
    const p1 = start.clone().addScaledVector(way, -0.12).addScaledVector(UP, lift * 0.75).addScaledVector(flat, 0.5), p2 = to.pos.clone().addScaledVector(way, -0.1).addScaledVector(UP, lift).addScaledVector(flat, 0.25)
    const own = a.pos.clone().sub(start), phase = o.from ? Math.atan2(own.dot(upward), own.dot(right)) : (i / Math.max(1, n)) * Math.PI * 2
    return { c, a, to, i, curve: new THREE.CubicBezierCurve3(start, p1, p2, to.pos), phase, own, ribbon: o.trail !== false && (i === 0 || i === n - 1 || n <= 3) && !reducedMotion() ? new Ribbon(fx, color, 22) : null, done: false }
  })
  // Breiter weicher Schweif auf der gemeinsamen Bahn, die einzelnen liegen schmal darüber
  const wake = o.trail !== false && !reducedMotion() ? new Ribbon(fx, color, 24) : null, first = ways[0]!
  type Way = (typeof ways)[number]
  /** Ort zur Zeit t (0..1) dieser Karte */
  const place = (w: Way, t: number, out: THREE.Vector3) => {
    const e = dive(t); w.curve.getPoint(e, out)
    const r = o.from ? r0 * (1 - smooth(0.1, 0.95, e)) : r1 * Math.sin(Math.PI * e), ang = w.phase + turns * Math.PI * 2 * e
    return out.addScaledVector(right, Math.cos(ang) * r).addScaledVector(upward, Math.sin(ang) * r).addScaledVector(axis, w.i * 0.06 * Math.sin(Math.PI * e))
  }
  const qs = new THREE.Quaternion(), q = new THREE.Quaternion()
  const land = (w: Way, i: number) => {
    w.done = true; w.c.set(w.to); w.c.bend(0); w.c.u.uTone.value = 1
    const last = i === n - 1, at = w.to.pos, pan = clamp(at.x / 6, -0.6, 0.6)
    fx.audio.play('cardLand', { gain: last ? 0.95 : 0.3, rate: last ? 0.86 : 1.15 + i * 0.04, pan })
    if (!last || reducedMotion()) return
    fx.world.jolt(at, 0.22)
    if (o.trail === false) return
    void ring(fx, at.clone().setY(at.y + 0.03), color, { size: 1.25, dur: 0.42, width: 0.16, intensity: 0.75 })
    void burst(fx, { at: at.clone().setY(at.y + 0.05), kind: 'spark', count: 14, color: [color], intensity: 0.9, speed: [1.2, 3], spread: 0.9, dir: UP, gravity: 6, size: [0.05, 0.11], life: [0.2, 0.45], area: new THREE.Vector3(0.25, 0, 0.4) })
  }
  await fx.clock.tween(total, (s) => {
    const now = s * total
    ways.forEach((w, i) => {
      const t = clamp((now - i * gap) / dur + 1e-5), e = dive(t)
      if (!w.done) {
        const root = w.c.root
        if (t <= 0) return
        place(w, t, root.position)
        q.slerpQuaternions(w.a.quat, w.to.quat, inOutSine(smooth(0.12, 0.98, e)))
        root.quaternion.copy(q.premultiply(qs.setFromAxisAngle(axis, turns * Math.PI * 2 * e)))
        root.scale.setScalar(lerp(w.a.scale, w.to.scale, smooth(0, 1, e)))
        expose(fx, w.c)
        w.c.bend(-0.55 * Math.sin(Math.PI * t) ** 1.5, i % 2 ? 'diag' : 'long')
        if (t >= 1) land(w, i)
      }
      if (w.ribbon) {
        const len = 0.42, head = (now - i * gap) / dur
        w.ribbon.points.forEach((p, k) => place(w, clamp(head - len * (1 - k / 21)), p))
        const fade = 1 - 0.75 * smooth(0.82, 1, head)
        w.ribbon.update((k) => 0.05 + 0.34 * k * w.c.root.scale.x, (k) => k ** 1.6 * 0.8 * fade * smooth(0, 0.2, head))
      }
    })
    if (wake) {
      const head = (now - gap * (n - 1) * 0.5) / dur, fade = 1 - smooth(0.7, 1, head)
      wake.points.forEach((p, k) => { const e = dive(clamp(head - 0.5 * (1 - k / 23))); first.curve.getPoint(e, p); if (!o.from) p.lerp(first.to.pos, 0.02) })
      wake.update((k) => 0.2 + 1.1 * k * lerp(first.a.scale, first.to.scale, clamp(head)), (k) => 0.3 * k * k * fade * smooth(0.05, 0.3, head))
    }
  })
  ways.forEach((w, i) => { if (!w.done) land(w, i) })
  // Schweife klingen nach, darauf wartet niemand
  wake?.dispose()
  const alive = ways.filter((w) => w.ribbon)
  if (alive.length) void fx.clock.tween(0.18, (t) => {
    for (const w of alive) { const last = w.ribbon!.points.at(-1)!; for (const p of w.ribbon!.points) p.lerp(last, 0.25); w.ribbon!.update((k) => 0.05 + 0.2 * k * (1 - t), (k) => k ** 1.6 * 0.3 * (1 - t)) }
  }).then(() => { for (const w of alive) w.ribbon!.dispose() })
}

/** Nur der Abflug: alle Karten eines Stichs von ihrer momentanen Lage in den Stapel, zuletzt die gespielte. */
export function toPile(fx: Fx, take: Take, o: { delay?: number; trail?: boolean } = {}): Promise<void> {
  const cards = [...take.taken, take.card]
  if (reducedMotion()) return swarm(fx, cards, take.toPile, { delay: o.delay, dur: 0.5, turns: 0, radius: [0, 0], lift: 0.6, trail: false })
  return swarm(fx, cards, take.toPile, { delay: o.delay, trail: o.trail ?? true, color: TINT[suitOf(take.card.id)] })
}
