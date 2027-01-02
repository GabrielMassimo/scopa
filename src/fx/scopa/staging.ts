import * as THREE from 'three'
import { type CardView, keepAbove } from '../../cards/card.ts'
import { CARD_H, CARD_W } from '../../cards/geometry.ts'
import { clamp, smooth } from '../../core/util.ts'
import type { Shot } from '../../stage/camera.ts'
import type { Stage } from '../../stage/stage.ts'
import type { Letter } from './letters.ts'

/**
 * Zeiten in echten Sekunden, ausgerichtet an den Klängen: scopaCharge gipfelt am Schlag, scopaHit schlägt 1,06 s später noch einmal zu,
 * dort steht der erste Buchstabe. Die Stöße von eruption (0,77 / 1,3 / 1,85) liegen auf S, O und A. Gilt an jedem Ort.
 */
export { FLY, GAP, HIT, HOME, LAST, READ, STOP, WORD } from './times.ts'

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)

/** Rechnet Bildstellen (0..1, v nach unten) einer Einstellung in Orte der Welt um. Die Blickrichtung ist im ganzen Spiel dieselbe. */
export class View {
  readonly right = V(1, 0, 0); readonly up = V(); /** zum Betrachter */ readonly out = V()
  /** Lage für gemalte Flächen: x rechts, y hoch, z zum Betrachter */ readonly sheet = new THREE.Quaternion()
  /** Karte frontal: Bildseite zum Betrachter, Oberkante hoch */ readonly card = new THREE.Quaternion()
  readonly eye: THREE.Vector3
  readonly aspect: number
  private half: number
  constructor(shot: Shot, aspect: number) {
    this.eye = shot.pos.clone(); this.aspect = aspect; this.half = Math.tan(THREE.MathUtils.degToRad(shot.fov / 2))
    this.out.copy(shot.pos).sub(shot.look).normalize(); this.up.crossVectors(this.out, this.right).normalize()
    this.sheet.setFromRotationMatrix(new THREE.Matrix4().makeBasis(this.right, this.up, this.out)); this.card.setFromRotationMatrix(new THREE.Matrix4().makeBasis(this.right, this.out, this.up.clone().negate()))
  }
  private ray(u: number, v: number, out: THREE.Vector3) { return out.copy(this.out).negate().addScaledVector(this.right, (2 * u - 1) * this.half * this.aspect).addScaledVector(this.up, (1 - 2 * v) * this.half) }
  /** Ort an der Bildstelle in der Höhe `y` über dem Tisch */
  over(u: number, v: number, y: number, out = V()) { this.ray(u, v, out); return out.multiplyScalar((y - this.eye.y) / out.y).add(this.eye) }
  /** Ort an der Bildstelle, so weit vor der Kamera */
  near(u: number, v: number, dist: number, out = V()) { return this.ray(u, v, out).multiplyScalar(dist).add(this.eye) }
  /** Entfernung entlang der Blickrichtung */
  dist(p: THREE.Vector3) { return this.eye.clone().sub(p).dot(this.out) }
  /** Bildhöhe in Einheiten der Welt auf Höhe dieses Orts */
  tall(p: THREE.Vector3) { return 2 * this.half * this.dist(p) }
  /** Größe einer Karte, die an diesem Ort höchstens so breit und so hoch wie diese Anteile des Bildes ist */
  fit(p: THREE.Vector3, wide: number, high: number) { return this.tall(p) * Math.min(wide * this.aspect, high / 1.62) }
}

/** Aufstellung einer Vorstellung für das, was ein Ort dazugibt */
export interface Scene {
  view: View; /** Breitbild 0..1 */ wide: number; /** Einschlag auf dem Tisch */ at: THREE.Vector3; letters: readonly Letter[]
  /** Ort auf der Kreisbahn der Karten: Winkel, Abstand von der Mitte (1 = auf der Bahn) */
  path: (a: number, spread: number, out: THREE.Vector3) => THREE.Vector3
}
/** Was ein Ort zusätzlich auf die Bühne bringt. `storm` und `home` bekommen dieselben Sekunden wie der Rest */
export interface Extra {
  readonly group: THREE.Object3D
  begin(scene: Scene): void
  hit(): void
  storm(s: number): void
  land(l: Letter, i: number): void
  home(s: number): void
  sunk(l: Letter): void
  /** Läuft immer mit, auch nach der Vorstellung */
  tick(dt: number): void
  reset(): void
}
/** Nichts dazu */
export const NOTHING = (): Extra => ({ group: new THREE.Group(), begin() {}, hit() {}, storm() {}, land() {}, home() {}, sunk() {}, tick() {}, reset() {} })

const qa = new THREE.Quaternion(), AY = V(0, 1, 0), AX = V(1, 0, 0), AZ = V(0, 0, 1)
/** Zusätzliche Drehungen in Kartenachsen: in der Ebene, um die Querachse, um die Längsachse */
export const turned = (q: THREE.Quaternion, inPlane: number, tip = 0, roll = 0) => {
  if (inPlane) q.multiply(qa.setFromAxisAngle(AY, inPlane)); if (tip) q.multiply(qa.setFromAxisAngle(AX, tip)); if (roll) q.multiply(qa.setFromAxisAngle(AZ, roll)); return q
}

/** Rückt etwas auf dem Sehstrahl um `by` näher heran und verkleinert es im selben Maß: Im Bild bleibt alles, wie es ist, aber es steht jetzt vor dem, was es sonst schneiden würde */
function nearer(o: THREE.Object3D, eye: THREE.Vector3, by: number) { const k = by / o.position.distanceTo(eye); o.position.lerp(eye, k); o.scale.multiplyScalar(1 - k) }
/** Holt eine taumelnde Karte auf dieselbe Weise über die Tischplatte, keine Ecke bleibt unter `floor` */
export function afloat(o: THREE.Object3D, eye: THREE.Vector3, floor: number) { const y = o.position.y; keepAbove(o, floor); const up = o.position.y - y; o.position.y = y; if (up > 0) nearer(o, eye, (up * o.position.distanceTo(eye)) / (eye.y - y)) }

/** Eine Fläche im Gedränge. `w`: Kehrwert der Tiefe an den vier Ecken, `near`: 1 = an ihrem Platz, darunter herangerückt, darüber abgerückt, `min` und `max`: so weit darf sie, `low`: dort steht oder kommt eine Letter */
interface Sheet4 { u: number[]; v: number[]; w: number[]; turn: number; near: number; min: number; max: number; low: boolean }
const sheet4 = (): Sheet4 => ({ u: [0, 0, 0, 0], v: [0, 0, 0, 0], w: [0, 0, 0, 0], turn: 1, near: 1, min: 0.6, max: 1, low: false })
/** Mindestabstand zweier Karten, die einander im Bild überdecken, als Anteil der Entfernung: gut ein Zehntel Kartenbreite, denn sie sind gebogen */
const GAP_IN = 0.009
/**
 * Hält Karten auseinander, die im Gedränge einander schneiden würden. Die vordere rückt auf dem Sehstrahl heran und wird im selben Maß kleiner,
 * im Bild ändert sich dadurch nichts außer der hässlichen Schnittkante. Stünde sie dann vor einer Letter, weicht stattdessen die hintere zurück. Wer vorn liegt, entscheidet sich bei der ersten Berührung und bleibt so, bis sie sich trennen: die nähere, neben den Lettern die freie.
 */
export class Crowd {
  private all = new Map<THREE.Object3D, Sheet4>()
  private over = new Map<string, boolean>()
  private swapped = new Set<string>()
  private wall = sheet4()
  private recede: boolean
  /** Karten, die im Abgang noch hinter den Lettern stecken, und ob er eben erst beginnt */
  private behind = new Set<THREE.Object3D>()
  private fresh = false
  /** Karte, die für sich allein vor allen anderen schwebt */
  ahead: THREE.Object3D | null = null
  /** Oberste Karten der Stapel, die liegen bleiben: Wer nach hinten ausweicht, tut es nur bis davor */
  lying: readonly THREE.Object3D[] = []
  /** `recede`: Hinter den Karten ist Platz bis zur Platte. Sonst tauschen sie lieber, erst wenn auch das nichts hilft, weichen sie das Nötigste nach hinten aus */
  constructor(recede: boolean) { this.recede = recede }
  /** `list`: alle Karten, die gerade fliegen, schon an ihrem Platz. `hero` liegt immer vor allen oder, mit `under`, hinter allen. `signs`: Lettern, hinter denen alle bleiben, `falling`: solche, die gerade abgehen. `dt`: Sekunden seit dem letzten Mal */
  part(list: readonly THREE.Object3D[], signs: readonly Letter[], falling: readonly Letter[], view: View, dt: number, hero?: THREE.Object3D, under = false) {
    const now = list.map((o) => this.look(o, view)), rules: [Sheet4, Sheet4, number, string, number][] = []
    for (const l of signs) {
      this.read(this.wall, at.copy(l.home).addScaledVector(view.out, -l.deep - 0.15), ex.copy(view.right).multiplyScalar(l.half[0]), ez.copy(view.up).multiplyScalar(-l.half[1]), view)
      for (const s of now) { const r = this.meet(this.wall, s); if (!r) continue; s.low = true; if (l.root.visible) s.min = Math.max(s.min, (1 + GAP_IN) / r.low) }
    }
    if (falling.length) { now.forEach((s, i) => this.pass(s, list[i]!, falling, view)); this.fresh = false }
    if (this.ahead) { this.sheet(this.wall, this.ahead, view); for (const s of now) { const r = this.meet(this.wall, s); if (r) s.min = Math.max(s.min, (1 + GAP_IN) / r.low) } }
    for (const o of this.lying) { this.sheet(this.wall, o, view); for (const s of now) { const r = this.meet(this.wall, s); if (r) s.max = Math.min(s.max, Math.max(s.min, (1 - GAP_IN) / r.high)) } }
    for (const s of now) s.near = Math.min(s.max, this.recede ? 9 : 1, Math.max(s.min, s.near + clamp(1 - s.near, -0.12 * dt, 0.12 * dt)))
    for (let i = 0; i < now.length; i++) for (let j = i + 1; j < now.length; j++) {
      const a = now[i]!, b = now[j]!, key = `${list[i]!.id} ${list[j]!.id}`, r = this.meet(a, b); if (!r) { this.over.delete(key); this.swapped.delete(key); continue }
      let first = list[i] === hero ? !under : list[j] === hero ? under : this.over.get(key); if (first === undefined) first = a.low !== b.low ? b.low : (r.low * r.high * b.near * b.near) / (a.near * a.near) > 1
      this.over.set(key, first); const free = list[i] === hero || list[j] === hero ? '' : key; rules.push(first ? [a, b, r.low, free, 1 / r.high] : [b, a, 1 / r.high, free, r.low])
    }
    // Wer rückt, schiebt alle mit, die schon vor oder hinter ihm liegen. Zuletzt nur noch nach hinten, sonst zerrten zwei ewig an dem zwischen ihnen
    for (let n = 0; n < 11; n++) for (const [a, b, r, key] of rules) {
      const k = r / (1 + GAP_IN); if (n < 8) a.near = Math.min(a.near, Math.max(a.min, b.near * k))
      b.near = Math.max(b.near, this.recede ? Math.min(b.max, a.near / k) : Math.min(b.max, this.swapped.has(key) ? 1.04 : 1, (a.near / r) * 1.001))
    }
    // Ist zwischen Letter und Platte kein Platz für beide, tauschen sie einmal, zurück nur, wenn es andersherum jetzt passt. `hero` bleibt, wo er ist
    for (const [a, b, r, key, back] of rules) if (key && a.near > b.near * r && (!this.swapped.has(key) || (this.recede && b.min * (1 + GAP_IN) < a.max * back))) { this.swapped.add(key); this.over.set(key, !this.over.get(key)) }
    list.forEach((o, i) => { const { near } = now[i]!; o.position.lerp(view.eye, 1 - near); o.scale.multiplyScalar(near) })
  }
  /** Alle stehen ab jetzt, wo sie gerade sind, auf ihrem Platz. Wer vorn liegt, bleibt vorn */
  calm() { this.all.clear(); this.behind.clear(); this.fresh = true }
  /** Abgang der Lettern: Wer dahinter schwebt, bleibt dahinter, solange er nicht durch ihre Vorderseite stößt, danach ist er ein für alle Mal davor. Wer erst im Flug auf eine trifft, zieht vorn vorbei */
  private pass(s: Sheet4, o: THREE.Object3D, letters: readonly Letter[], view: View) {
    let back = 0, face = 0, front = 9, deep = false; const room = this.recede ? s.max : 1
    for (const l of letters) {
      if (!l.root.visible) continue
      const b = this.meet(this.plate(l, -l.deep - 0.04, view), s); if (b) { back = Math.max(back, (1 + GAP_IN) / b.low); deep ||= b.low * b.high > 1 }
      const f = this.meet(this.plate(l, 0.04, view), s); if (f) { front = Math.min(front, (1 - GAP_IN) / f.high); face = Math.max(face, 1 / f.low) }
    }
    if (this.fresh && deep) this.behind.add(o)
    if (this.behind.has(o) && back && face <= room) { s.min = Math.max(s.min, Math.min(back, room)); s.low = true } else { this.behind.delete(o); s.max = Math.min(s.max, Math.max(s.min, front)) }
  }
  /** Letter, wie sie gerade steht oder kippt, `off` vor ihrer Fläche */
  private plate({ root: { position, quaternion, scale }, half, scale: full }: Letter, off: number, view: View) {
    const k = scale.x / full.x
    this.read(this.wall, at.set(0, 0, off * k).applyQuaternion(quaternion).add(position), ex.set(half[0] * k, 0, 0).applyQuaternion(quaternion), ez.set(0, -half[1] * k, 0).applyQuaternion(quaternion), view); return this.wall
  }
  private look(o: THREE.Object3D, view: View) {
    let s = this.all.get(o); if (!s) this.all.set(o, (s = sheet4()))
    this.sheet(s, o, view); s.min = 0.6; s.low = false
    return s
  }
  private sheet(s: Sheet4, o: THREE.Object3D, view: View) { this.read(s, at.copy(o.position), ex.set((o.scale.x * CARD_W) / 2, 0, 0).applyQuaternion(o.quaternion), ez.set(0, 0, (o.scale.x * CARD_H) / 2).applyQuaternion(o.quaternion), view) }
  /** Rechteck um `mid` mit den Halbachsen `ax` und `az`, wie es im Bild steht */
  private read(s: Sheet4, mid: THREE.Vector3, ax: THREE.Vector3, az: THREE.Vector3, { eye, right, up, out }: View) {
    let low = 0; mid.sub(eye)
    for (let i = 0; i < 4; i++) { corner.copy(mid).addScaledVector(ax, i === 1 || i === 2 ? 1 : -1).addScaledVector(az, i > 1 ? 1 : -1); const w = (s.w[i] = -1 / corner.dot(out)); s.u[i] = corner.dot(right) * w; s.v[i] = corner.dot(up) * w; low = Math.min(low, corner.y) }
    s.max = Math.max(1, (eye.y - 0.03) / -low); s.turn = (s.u[1]! - s.u[0]!) * (s.v[3]! - s.v[0]!) - (s.v[1]! - s.v[0]!) * (s.u[3]! - s.u[0]!); return s
  }
  /** Verhältnis der Tiefen b zu a im gemeinsamen Stück Bild, kleinstes und größtes. Nichts, wenn sie sich nicht berühren oder eine auf der Kante steht */
  private meet(a: Sheet4, b: Sheet4) {
    if (Math.abs(a.turn) < 1e-5 || Math.abs(b.turn) < 1e-5 || Math.max(...a.u) < Math.min(...b.u) || Math.max(...b.u) < Math.min(...a.u) || Math.max(...a.v) < Math.min(...b.v) || Math.max(...b.v) < Math.min(...a.v)) return null
    // Ecken von a, Stück für Stück an den Kanten von b abgeschnitten: u, v, w
    let poly: number[] = []; for (let i = 0; i < 4; i++) poly.push(a.u[i]!, a.v[i]!, a.w[i]!)
    const s = Math.sign(b.turn)
    for (let e = 0; e < 4 && poly.length; e++) {
      const x = b.u[e]!, y = b.v[e]!, dx = b.u[(e + 1) % 4]! - x, dy = b.v[(e + 1) % 4]! - y, next: number[] = [], m = poly.length, side = (i: number) => s * (dx * (poly[i + 1]! - y) - dy * (poly[i]! - x))
      for (let i = 0; i < m; i += 3) {
        const j = (i + 3) % m, p = side(i), q = side(j); if (p >= 0) next.push(poly[i]!, poly[i + 1]!, poly[i + 2]!)
        if (p >= 0 !== q >= 0) { const t = p / (p - q); for (let c = 0; c < 3; c++) next.push(poly[i + c]! + (poly[j + c]! - poly[i + c]!) * t) }
      }
      poly = next
    }
    if (!poly.length) return null
    let low = Infinity, high = 0
    for (let i = 0; i < poly.length; i += 3) {
      const x = poly[i]! - b.u[0]!, y = poly[i + 1]! - b.v[0]!, p = (x * (b.v[3]! - b.v[0]!) - y * (b.u[3]! - b.u[0]!)) / b.turn, q = ((b.u[1]! - b.u[0]!) * y - (b.v[1]! - b.v[0]!) * x) / b.turn
      const r = poly[i + 2]! / (b.w[0]! + p * (b.w[1]! - b.w[0]!) + q * (b.w[3]! - b.w[0]!)); low = Math.min(low, r); high = Math.max(high, r)
    }
    return { low, high }
  }
}
const ex = V(), ez = V(), at = V(), corner = V()

const hold = new THREE.Object3D(), back = new THREE.Quaternion()
/** Verschiebt und dreht eine Handkarte, ohne ihren Platz zu vergessen: `off` ist ein Weg in der Welt, `tip` eine Drehung um ihre eigenen Achsen. Auch sie bleibt über dem Tisch */
export function swing({ root, mesh }: CardView, off: THREE.Vector3, tip: readonly [number, number, number]) {
  mesh.rotation.set(...tip); hold.quaternion.multiplyQuaternions(root.quaternion, mesh.quaternion); hold.scale.copy(root.scale); hold.position.addVectors(root.position, off); keepAbove(hold, 0.02)
  mesh.position.subVectors(hold.position, root.position).applyQuaternion(back.copy(root.quaternion).invert()).divideScalar(root.scale.x)
}

const n = V(), l = V(), d = V()
/** Belichtung: Die Karte sieht aus wie auf dem hell beleuchteten Tisch (`want` = 1), egal wie dunkel es ist und wie nah sie der Lampe kommt. */
export function expose(c: CardView, stage: Stage, want: number) {
  const { lamp, moon, fill, rig } = stage, p = c.root.position
  n.set(0, 1, 0).applyQuaternion(c.root.quaternion); if (n.dot(d.copy(rig.camera.position).sub(p)) < 0) n.negate()
  l.copy(lamp.position).sub(p); const far = l.length(); l.divideScalar(far)
  d.copy(lamp.position).sub(lamp.target.position).normalize()
  const cone = smooth(Math.cos(lamp.angle), Math.cos(lamp.angle * (1 - lamp.penumbra)), d.dot(l))
  const light = (lamp.intensity * cone * Math.max(0, n.dot(l))) / (far * far) + fill.intensity * (0.7 + 0.3 * n.y) + 0.8 * moon.intensity * Math.max(0, n.dot(d.copy(moon.position).normalize()))
  return clamp((1.95 * want) / light, 0.1, 24)
}
/** Nachschwingen nach einem Schlag vor `t` Sekunden */
export const ringing = (t: number, speed = 26, decay = 7) => (t < 0 ? 0 : Math.exp(-t * decay) * Math.sin(t * speed))
/** Stoß, der sofort da ist und verklingt */
export const punch = (t: number, decay = 9) => (t < 0 ? 0 : Math.exp(-t * decay))
