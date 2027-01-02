import * as THREE from 'three'
import word from '../../assets/salon/scopa-buchstaben.json'
import digits from './zahlen.json'
import { inQuad } from '../../core/ease.ts'
import { clamp } from '../../core/util.ts'
import { KEEP } from '../../stage/salon/pictures.ts'
import { GRAIN, type V2 } from './paint.ts'
import { turned, V, type View } from './staging.ts'

interface Outline { contours: V2[][]; holes: V2[][] }
const LETTERS = (word as unknown as { letters: Record<string, Outline & { cx: number; cy: number }> }).letters, WIDTH = word.breite, HEIGHT = word.hoehe
const DIGITS = (digits as unknown as { zeichen: Record<string, Outline & { breite: number }> }).zeichen

/** Tiefe der Lettern und Lage des roten Schattens auf dem Schild: nach rechts unten (in Einheiten der Vorlage) */
const DEPTH = 0.3, DROP: V2 = [0.05, -0.095], LINE = 0.019

/** Farben der Lettern: Fläche, Wände im Licht und im Schatten, Tuscherand, Plakette. `step`: abgesetzter Farbstreifen der Wand gleich hinter der Fläche, so tief (0..1) */
export interface SignPaint { face: THREE.Color; lit: THREE.Color; deep: THREE.Color; ink: THREE.Color; badge: THREE.Color; step?: { to: number; lit: THREE.Color; deep: THREE.Color } }

export const area = (l: V2[]) => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]!; return s + p[0] * q[1] - q[0] * p[1] }, 0)
/** Umriss um `by` nach außen schieben. Bei Löchern (andersherum gewickelt) nach innen */
export function grow(l: V2[], by: number): V2[] {
  return l.map((p, i) => {
    const a = l[(i + l.length - 1) % l.length]!, b = l[(i + 1) % l.length]!, la = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, lb = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1
    const n1: V2 = [(p[1] - a[1]) / la, -(p[0] - a[0]) / la], n2: V2 = [(b[1] - p[1]) / lb, -(b[0] - p[0]) / lb], m: V2 = [n1[0] + n2[0], n1[1] + n2[1]], len = Math.hypot(m[0], m[1]) || 1, k = by / Math.max(0.45, len / 2) / len
    return [p[0] + m[0] * k, p[1] + m[1] * k]
  })
}
/** Umrisse zu Körpern: Vorderseite, Rückseite, Wände. aT ist 0 vorn und 1 hinten, `cuts` teilt die Wände der Tiefe nach in Farbstreifen */
function prism(shapes: Outline[], color: (part: 'front' | 'back' | 'wall', nx: number, ny: number, band: number) => THREE.Color, spread = 0, cuts = [0, 1]) {
  const pos: number[] = [], col: number[] = [], at: number[] = [], idx: number[] = []
  const put = (p: V2, t: number, c: THREE.Color) => { pos.push(p[0], p[1], 0); at.push(t); col.push(c.r, c.g, c.b); return at.length - 1 }
  for (const s of shapes) {
    const holes = s.holes.map((h) => grow(area(h) > 0 ? [...h].reverse() : h, spread))
    s.contours.forEach((c, n) => {
      const outer = grow(area(c) < 0 ? [...c].reverse() : c, spread), inner = n === 0 ? holes : [], all = [outer, ...inner].flat(), vec = (l: V2[]) => l.map((p) => new THREE.Vector2(...p))
      const faces = THREE.ShapeUtils.triangulateShape(vec(outer), inner.map(vec))
      for (const [part, t] of [['front', 0], ['back', 1]] as const) { const o = at.length; for (const p of all) put(p, t, color(part, 0, 0, 0)); for (const f of faces) idx.push(o + f[0]!, o + f[t ? 2 : 1]!, o + f[t ? 1 : 2]!) }
      for (const l of [outer, ...inner]) l.forEach((a, i) => {
        const b = l[(i + 1) % l.length]!, len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
        for (let n = 1; n < cuts.length; n++) { const t0 = cuts[n - 1]!, t1 = cuts[n]!, k = color('wall', (b[1] - a[1]) / len, -(b[0] - a[0]) / len, n - 1), a0 = put(a, t0, k), a1 = put(a, t1, k), b0 = put(b, t0, k), b1 = put(b, t1, k); idx.push(a0, a1, b0, b0, a1, b1) }
      })
    })
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(at, 1)); g.setIndex(idx)
  return g
}
/** Zwei Helligkeiten wie gemalt: rechts unten der kräftige Ton, alles andere tiefer */
const sign = (face: THREE.Color, { lit, deep, step }: SignPaint) => (part: 'front' | 'back' | 'wall', nx: number, ny: number, band: number) => { const w = step && band === 0 ? step : { lit, deep }; return part === 'front' ? face : part === 'wall' && nx * DROP[0] - ny * Math.abs(DROP[1]) > -0.02 ? w.lit : w.deep }

export interface Letter {
  /** Trägt Fläche und Tuscherand. Ort und Drehung in der Welt */
  root: THREE.Group
  /** Platz im Schriftzug, Welt */
  home: THREE.Vector3
  scale: THREE.Vector3
  /** Halbe Breite und Höhe in der Welt, Dicke */
  half: V2
  deep: number
  u: { uHome: { value: THREE.Vector2 }; uBack: { value: THREE.Vector4 }; uWipe: { value: number } }
}
const VERT = `attribute float aT; uniform vec2 uHome; uniform vec4 uBack; varying vec3 vC; varying vec2 vP;
  void main(){ vC = color; vP = position.xy; vec3 p = position;
    // Der Schatten fällt immer nach rechts unten wie auf dem Schild, egal wo der Buchstabe im Bild steht
    p.xy += aT * (uBack.xy + uBack.z * (uHome + position.xy)); p.z -= aT * uBack.w;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`
const FRAG = `uniform float uWipe; varying vec3 vC; varying vec2 vP; ${KEEP}${GRAIN} void main(){ if (vP.x * 0.35 + vP.y > uWipe) discard; gl_FragColor = vec4(keepPaint(vC * grain(vP)), 1.0); }`

function make(shapes: Outline[], face: THREE.Color, paint: SignPaint): Letter {
  const u: Letter['u'] = { uHome: { value: new THREE.Vector2() }, uBack: { value: new THREE.Vector4(DROP[0], DROP[1], 0, DEPTH) }, uWipe: { value: 9 } }, opts = { uniforms: u, vertexColors: true, vertexShader: VERT, fragmentShader: FRAG }
  const root = new THREE.Group(), body = new THREE.Mesh(prism(shapes, sign(face, paint), 0, paint.step ? [0, paint.step.to, 1] : [0, 1]), new THREE.ShaderMaterial(opts)), rim = new THREE.Mesh(prism(shapes, () => paint.ink, LINE), new THREE.ShaderMaterial({ ...opts, side: THREE.BackSide }))
  for (const m of [body, rim]) { m.frustumCulled = false; root.add(m) }
  root.visible = false
  return { root, home: V(), scale: V(1, 1, 1), half: [1, 1], deep: 0, u }
}
/** Abgang eines Buchstabens, `t` Sekunden nachdem er dran ist, spätestens nach 0,34 s ist er fort. `side`: -1 oder 1, `pit`: Mitte seines Risses. Der Stempelklang liegt bei 0,16 */
export type Exit = (l: Letter, t: number, side: number, view: View, pit: THREE.Vector3) => void
/** Im Wasser: Er geht senkrecht unter, die vordere Welle deckt ihn zu */
export const drown: Exit = (l, t, side, view) => {
  const d = clamp(t / 0.34), r = l.root; r.position.copy(l.home); r.position.y += t < 0 ? 0 : 0.35 * Math.sin(Math.PI * clamp(t / 0.12)) - 3.4 * d * d; r.quaternion.copy(view.sheet); turned(r.quaternion, 0, 0.35 * d * d, 0.12 * d * side); r.visible = d < 1
}
const FLAT = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -Math.PI / 2), foot = V(), high = V()
/** Auf Stein: Er kippt nach hinten um, klatscht flach auf die Platte und schrumpft im Staub in seinen Riss hinein */
export const topple: Exit = (l, t, side, view, pit) => {
  const r = l.root, fall = inQuad(clamp(t / 0.16)), s = 1 - inQuad(clamp((t - 0.16) / 0.16)); r.visible = s > 0
  r.quaternion.copy(view.sheet).slerp(FLAT, fall); high.set(0, 1, 0).applyQuaternion(r.quaternion); turned(r.quaternion, 0, 0, 0.5 * (1 - s) * side); r.scale.copy(l.scale).multiplyScalar(s)
  foot.copy(l.home).addScaledVector(view.up, -l.half[1]).lerp(pit, fall); foot.y += 0.2 * Math.sin(Math.PI * clamp(t / 0.16)) + fall * (DEPTH * r.scale.x + 0.02); r.position.copy(foot).addScaledVector(high, l.half[1] * s)
}
const moved = (l: V2[], x: number, y: number, k = 1): V2[] => l.map((p) => [p[0] * k + x, p[1] * k + y])

/** Der Schriftzug wie auf dem Schild, aus fünf plastischen Lettern, und die Plakette 2ª, 3ª ... */
export class Title {
  readonly group = new THREE.Group()
  readonly letters: Letter[] = []
  private badges = new Map<number, Letter>()
  private paint: SignPaint
  constructor(paint: SignPaint) {
    this.paint = paint
    for (const ch of 'SCOPA') { const s = LETTERS[ch]!; this.add(make([{ contours: s.contours.map((l) => moved(l, -s.cx, -s.cy)), holes: s.holes.map((l) => moved(l, -s.cx, -s.cy)) }], paint.face, paint)) }
    this.badge(2)
  }
  private add(l: Letter) { this.letters.push(l); this.group.add(l.root); return l }
  /** Plakette zur zweiten, dritten ... Scopa: Ziffer und hochgestelltes a, in eigener Farbe */
  badge(n: number): Letter {
    const d = Math.min(9, Math.max(2, n)), old = this.badges.get(d); if (old) return old
    const g = DIGITS[String(d)]!, a = DIGITS.a!, w = g.breite + 0.07 + a.breite * 0.44, ax = -w / 2 + g.breite + 0.07, bar: V2[] = [[ax, -0.12], [ax + a.breite * 0.44, -0.12], [ax + a.breite * 0.44, -0.02], [ax, -0.02]]
    const l = make([{ contours: g.contours.map((c) => moved(c, -w / 2, -0.5)), holes: g.holes.map((c) => moved(c, -w / 2, -0.5)) }, { contours: a.contours.map((c) => moved(c, ax, 0.06, 0.44)), holes: a.holes.map((c) => moved(c, ax, 0.06, 0.44)) }, { contours: [bar], holes: [] }], this.paint.badge, this.paint)
    this.badges.set(d, l); this.group.add(l.root)
    return l
  }
  /** Stellt den Schriftzug in die Bildebene: so breit wie dieser Anteil des Bildes, Unterkante an der Bildstelle `v`, um `tall` in die Höhe gezogen */
  arrange(view: View, v: number, width: number, tall: number) {
    const base = view.over(0.5, v, 0.45), k = (view.tall(base) * view.aspect * width) / WIDTH, mid = base.addScaledVector(view.up, (HEIGHT / 2) * k * tall)
    const ex = V(), set = (l: Letter, x: number, y: number, kx: number, ky: number, w: number, h: number) => {
      l.home.copy(mid).addScaledVector(view.right, x * k).addScaledVector(view.up, y * k * tall); l.scale.set(kx, ky, kx); l.half = [w * kx, h * ky]; l.deep = DEPTH * kx
      ex.copy(l.home).sub(view.eye); l.u.uHome.value.set(ex.dot(view.right) / kx, ex.dot(view.up) / ky); l.u.uBack.value.z = (DEPTH * kx) / view.dist(l.home)
      l.root.scale.copy(l.scale); l.root.position.copy(l.home); l.root.quaternion.copy(view.sheet)
    }
    'SCOPA'.split('').forEach((ch, i) => { const s = LETTERS[ch]!, xs = s.contours[0]!.map((p) => p[0]), ys = s.contours[0]!.map((p) => p[1]); set(this.letters[i]!, s.cx, s.cy, k, k * tall, (Math.max(...xs) - Math.min(...xs)) / 2, (Math.max(...ys) - Math.min(...ys)) / 2) })
    for (const l of this.badges.values()) { set(l, 1.3, 0.94, k * 0.64, k * 0.64, 0.6, 0.5); l.home.addScaledVector(view.out, 0.1) }
  }
  reset() { for (const l of [...this.letters, ...this.badges.values()]) { l.root.visible = false; l.u.uWipe.value = 9 } }
}
