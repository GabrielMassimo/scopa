import * as THREE from 'three'
import { outBack, outCubic } from '../../core/ease.ts'
import { clamp, lerp, makeRandom } from '../../core/util.ts'
import { KEEP } from '../../stage/salon/pictures.ts'
import { SEA } from './look.ts'
import { type Art, GRAIN } from './poster.ts'
import type { CardView } from '../../cards/card.ts'
import type { View } from './view.ts'

// Das Settebello am Hafen: der Lichtkegel des Leuchtturms, das Plakat mit Windrose und Wellen, Ringe auf dem Wasser.

type P = [number, number]
/** Wo eine Form steht: Ecke, Breite, Höhe. Negative Breite spiegelt */
interface Spot { x: number; y: number; w: number; h: number }
/** Je Form ein Platz fürs Hochformat und einer fürs Querformat */
type Both = [Spot, Spot]
const TAU = Math.PI * 2, col = (hex: string) => new THREE.Color(hex)
const INK = col(SEA.ink), NIGHT = col(SEA.night), DEEP = col(SEA.deep), PETROL = col(SEA.petrol), TEAL = col(SEA.teal), TURQUOISE = col(SEA.turquoise), FOAM = col(SEA.foam), CORAL = col(SEA.coral), LEMON = col(SEA.lemon), CREAM = col(SEA.cream), PAPER = col('#fbeccb')

const bezier = (a: P, b: P, c: P, d: P, n: number): P[] => Array.from({ length: n }, (_, i) => { const t = (i + 1) / n, s = 1 - t; return [0, 1].map((k) => s * s * s * a[k]! + 3 * s * s * t * b[k]! + 3 * s * t * t * c[k]! + t * t * t * d[k]!) as P })
/** Nach rechts gezeigte Normale je Punkt eines Linienzugs */
const normals = (l: P[]): P[] => l.map((_, i) => { const a = l[Math.max(0, i - 1)]!, b = l[Math.min(l.length - 1, i + 1)]!, dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1; return [dy / n, -dx / n] })

/** Scherenschnitt: sammelt Flächen und Pinselstriche für ein einziges Netz, später liegt über früher. Jeder Punkt kennt seinen Ort in beiden Bildformaten. */
class Cut {
  private tall: number[] = []; private wide: number[] = []; private color: number[] = []; private tone: number[] = []; private part: number[] = []; private idx: number[] = []
  /** Teil, der sich gemeinsam bewegt, und Bildhälfte (-1 links, 1 rechts, 0 Mitte) */
  group = 0
  side = 0
  private add(a: P, b: P, c: THREE.Color, t: THREE.Color, dot: number) { this.tall.push(a[0], a[1], 0); this.wide.push(b[0], b[1]); this.color.push(c.r, c.g, c.b); this.tone.push(t.r, t.g, t.b, dot); this.part.push(this.group, this.side) }
  /** Fläche. `dots` gibt je Punkt an, wie dicht die Rasterpunkte in der zweiten Farbe stehen */
  fill(shape: P[], at: Both, c: THREE.Color, tone = c, dots: (p: P) => number = () => 0) {
    const o = this.tall.length / 3
    for (const p of shape) this.add(put(p, at[0]), put(p, at[1]), c, tone, dots(p))
    for (const f of THREE.ShapeUtils.triangulateShape(shape.map((p) => new THREE.Vector2(...p)), [])) this.idx.push(o + f[0]!, o + f[1]!, o + f[2]!)
  }
  /** Pinselstrich mit spitzen Enden, `width` in Einheiten der Karte (hoch, quer) */
  line(shape: P[], at: Both, c: THREE.Color, width: P, ends: P = [0.15, 0.15]) {
    const o = this.tall.length / 3, two = at.map((s) => shape.map((p) => put(p, s))), n = two.map(normals), last = shape.length - 1
    shape.forEach((_, i) => {
      const t = i / last, k = Math.min(1, (t + 1e-3) / ends[0], (1 - t + 1e-3) / ends[1]) ** 0.6
      for (const s of [1, -1]) { const [a, b] = two.map((l, j) => l[i]!.map((v, d) => v + n[j]![i]![d]! * s * k * width[j]! / 2) as P); this.add(a!, b!, c, c, 0) }
      if (i) this.idx.push(o + i * 2 - 2, o + i * 2 - 1, o + i * 2, o + i * 2 - 1, o + i * 2 + 1, o + i * 2)
    })
  }
  geometry() {
    const g = new THREE.BufferGeometry(), f = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n)
    g.setAttribute('position', f(this.tall, 3)); g.setAttribute('aWide', f(this.wide, 2)); g.setAttribute('aColor', f(this.color, 3)); g.setAttribute('aTone', f(this.tone, 4)); g.setAttribute('aPart', f(this.part, 2)); g.setIndex(this.idx)
    return g
  }
}
const put = (p: P, s: Spot): P => [s.x + p[0] * s.w, s.y + p[1] * s.h]
const same = (s: Spot): Both => [s, s]

// ---------- Die Welle: Rücken, überschlagende Lippe, Höhlung. Einheit 1 breit und 1 hoch, sie läuft nach rechts ----------
const BACK = [[0, 0] as P, ...bezier([0, 0], [0.3, 0.02], [0.28, 1], [0.7, 1], 26)], LIP = bezier([0.7, 1], [0.98, 1], [1.12, 0.76], [1.02, 0.52], 18)
const HOLLOW = [...bezier([1.02, 0.52], [1.0, 0.7], [0.86, 0.78], [0.77, 0.64], 12), ...bezier([0.77, 0.64], [0.64, 0.44], [0.74, 0.08], [1.06, 0], 14)]
const CREST = [...BACK, ...LIP, ...HOLLOW], BODY: P[] = [...CREST, [1.06, -5], [0, -5]]
/** Schaumkrone: außen die Wellenkante, innen Bögen */
const FOAM_EDGE = [...BACK, ...LIP].slice(8), INNER = (() => { const n = normals(FOAM_EDGE), last = FOAM_EDGE.length - 1; return FOAM_EDGE.map((p, i): P => { const q = i / last, d = 0.2 * Math.sin(Math.PI * q ** 0.75) ** 0.8 * (0.62 + 0.42 * Math.abs(Math.sin(q * Math.PI * 5.5))) + 0.012; return [p[0] + n[i]![0] * d, p[1] + n[i]![1] * d] }) })()
const CAP: P[] = [...FOAM_EDGE, ...[...INNER].reverse()]
/** Zwei Strömungsstriche im Wasser, dem Rücken nach */
const FLOW = [0.2, 0.33].map((d, k) => { const l = BACK.slice(3 + 2 * k, 21), n = normals(l); return l.map((p, i): P => [p[0] + n[i]![0] * d, p[1] + n[i]![1] * d * 0.8 - 0.04]) })

function wave(cut: Cut, at: Both, c: THREE.Color, deep: THREE.Color, line: P) {
  cut.fill(BODY, at, c, deep, (p) => clamp(0.04 - p[1] * 0.42, 0, 5))
  for (const f of FLOW) cut.line(f, at, deep, [line[0] * 1.3, line[1] * 1.3], [0.3, 0.6])
  cut.fill(CAP, at, FOAM); cut.line(INNER, at, INK, [line[0] * 0.6, line[1] * 0.6], [0.2, 0.1]); cut.line(CREST, at, INK, line, [0.08, 0.06])
}

/** Teile des Plakats, die sich je gemeinsam bewegen */
const ROSE = 0, SUN = 1, ROWS = [2, 3, 4], SPRAY = 5, PARTS = 6

const zero = same({ x: 0, y: 0, w: 1, h: 1 })
const disc = (cut: Cut, r: number, c: THREE.Color) => cut.fill(Array.from({ length: 72 }, (_, i): P => [Math.cos((i / 72) * TAU) * r, Math.sin((i / 72) * TAU) * r]), zero, c)
/** Windrose: sechzehn Nadeln, jede halb hell, halb dunkel, die langen zuoberst. `top` und `foot` sind die Längen der oberen und der unteren */
function compass(cut: Cut, stretch: Both, top: number, foot = 2.62) {
  cut.group = ROSE
  const needle = (a: number, long: number, half: number, light: THREE.Color, dark: THREE.Color) => {
    const at = (r: number, b: number): P => [Math.cos(a + b) * r, Math.sin(a + b) * r]
    cut.fill([[0, 0], at(1.0, -half - 0.055), at(long + 0.16, 0), at(1.0, half + 0.055)], stretch, INK); cut.fill([[0, 0], at(0.98, -half), at(long, 0)], stretch, dark); cut.fill([[0, 0], at(long, 0), at(0.98, half)], stretch, light)
  }
  for (let i = 1; i < 16; i += 2) needle((i / 16) * TAU, 1.86, 0.16, TURQUOISE, PETROL)
  for (let i = 2; i < 16; i += 4) needle((i / 16) * TAU, 2.2, 0.2, CREAM, CORAL)
  for (let i = 0; i < 16; i += 4) needle((i / 16) * TAU, i === 4 ? top : i === 12 ? foot : 2.62, 0.23, LEMON, CORAL)
}
function cutout() {
  const cut = new Cut()
  // Die obere Nadel steckt hinter dem Gegner
  compass(cut, [{ x: 0, y: 0, w: 0.62, h: 1.24 }, zero[1]], 1.5)
  // Sonne: Scheiben übereinander, innen Papier
  cut.group = SUN
  for (const [r, c] of [[1.3, INK], [1.255, CORAL], [1.13, INK], [1.095, LEMON], [0.985, PAPER]] as const) disc(cut, r, c)
  // Wellen: drei Reihen, beide Seiten schlagen zur Mitte hin über
  const rows: { c: THREE.Color; deep: THREE.Color; tall: { x: number[]; w: number; h: number[]; y: number; line: number }; wide: { x: number[]; w: number; h: number[]; y: number; line: number } }[] = [
    { c: PETROL, deep: NIGHT, tall: { x: [1.72, 1.3, 0.88, 0.46], w: 0.44, h: [0.7, 0.62, 0.5, 0.34], y: -0.62, line: 0.02 }, wide: { x: [4.0, 3.1, 2.2, 1.3], w: 0.94, h: [0.95, 0.85, 0.66, 0.5], y: -0.3, line: 0.034 } },
    { c: TEAL, deep: PETROL, tall: { x: [1.95, 1.33, 0.71, 0.09], w: 0.64, h: [0.8, 0.66, 0.5, 0.32], y: -0.96, line: 0.024 }, wide: { x: [4.55, 3.3, 2.05, 0.8], w: 1.3, h: [1.2, 1.0, 0.78, 0.5], y: -0.8, line: 0.04 } },
    { c: TURQUOISE, deep: TEAL, tall: { x: [2.4, 1.6, 0.8, 0.0], w: 0.84, h: [0.5, 0.46, 0.4, 0.3], y: -1.62, line: 0.03 }, wide: { x: [5.0, 3.45, 1.9, 0.35], w: 1.6, h: [0.8, 0.72, 0.6, 0.4], y: -1.3, line: 0.048 } },
  ]
  rows.forEach((r, n) => {
    cut.group = ROWS[n]!
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
      cut.side = s
      const at = (o: typeof r.tall): Spot => ({ x: s * o.x[i]!, y: o.y, w: -s * o.w, h: o.h[i]! }); wave(cut, [at(r.tall), at(r.wide)], r.c, r.deep, [r.tall.line, r.wide.line])
    }
  })
  // Gischt: Tropfen, die von den Kämmen fliegen
  cut.group = SPRAY; const rand = makeRandom(41), drop = Array.from({ length: 22 }, (_, k): P => { const t = (k / 22) * TAU; return [1.25 * Math.cos(t) + 0.25, 0.92 * Math.sin(t) * Math.sin(t / 2) ** 1.3] })
  for (let i = 0; i < 18; i++) {
    const s = cut.side = i % 2 ? 1 : -1, r = lerp(0.045, 0.1, rand() ** 1.5), a = lerp(0.5, 1.5, rand()), u = (i + rand()) / 18, v = rand(), turned = drop.map(([x, y]): P => [(x * Math.cos(a) - y * Math.sin(a)) * s, x * Math.sin(a) + y * Math.cos(a)])
    const at: Both = [{ x: s * lerp(0.62, 1.05, u), y: lerp(-0.5, 0.3, v), w: r * 0.62, h: r * 0.62 }, { x: s * lerp(1.4, 2.9, u), y: lerp(0.15, 1.0, v) + 0.25 * u, w: r, h: r }]
    cut.fill(turned, at.map((q, k) => ({ ...q, w: q.w + [0.017, 0.028][k]!, h: q.h + [0.017, 0.028][k]! })) as Both, INK); cut.fill(turned, at, i % 3 ? FOAM : TURQUOISE)
  }
  return cut.geometry()
}

/** Bullauge: Das Plakat geht in einem Kreis mit Schaumrand auf */
const HOLE = `uniform float uHole; float hole(vec2 p){ return uHole > 0.0 ? length(p) - uHole * (1.0 + 0.03 * abs(sin(atan(p.y, p.x) * 11.0))) : 9.0; }`
const RIM = `if (rim < 0.11) c = rim < 0.028 || rim > 0.082 ? uInk : uFoam;`

/** Stellgrößen des Scherenschnitts. uMove je Teil: Maßstab, hoch, zur Mitte hin, Drehung */
const settings = () => ({ uFrame: { value: 0 }, uHole: { value: 0 }, uPx: { value: 1 }, uLay: { value: 0 }, uNegative: { value: 0 }, uMove: { value: Array.from({ length: PARTS }, () => new THREE.Vector4(1, 0, 0, 0)) }, uInk: { value: INK }, uFoam: { value: FOAM } })
const paint = (uniforms: ReturnType<typeof settings>) => new THREE.ShaderMaterial({
  uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: `attribute vec2 aWide, aPart; attribute vec3 aColor; attribute vec4 aTone; uniform float uLay, uFrame; uniform vec4 uMove[${PARTS}]; varying vec2 vP; varying vec3 vC; varying vec4 vTone;
    void main(){ vec4 m = uMove[int(aPart.x + 0.5)]; vec2 p = mix(position.xy, aWide, uLay) * m.x; float s = sin(m.w), c = cos(m.w); p = vec2(c * p.x - s * p.y - aPart.y * m.z, s * p.x + c * p.y + m.y);
      // Zittert wie von Hand gezeichnet, benachbarte Punkte gemeinsam
      p += 0.007 * vec2(sin(p.y * 7.0 + uFrame * 2.4), cos(p.x * 6.0 + uFrame * 1.9)); vP = p; vC = aColor; vTone = aTone; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 0.0, 1.0); }`,
  fragmentShader: `uniform float uPx, uNegative; uniform vec3 uInk, uFoam; varying vec2 vP; varying vec3 vC; varying vec4 vTone; ${KEEP}${GRAIN}${HOLE}
    void main(){
      float rim = hole(vP); if (rim < 0.0) discard;
      vec3 c = vC; vec2 k = fract(mat2(0.7071, -0.7071, 0.7071, 0.7071) * vP * 12.0) - 0.5; float d = min(vTone.a, 1.0) * 0.72;
      c = mix(c, vTone.rgb, step(0.02, d) * (1.0 - smoothstep(d - 12.0 * uPx, d + 12.0 * uPx, length(k))));
      // Erstes Bild als Linolschnitt: Tusche und Papier vertauscht
      c = mix(c, vC.b < 0.03 ? uFoam : uInk, uNegative); ${RIM}
      gl_FragColor = vec4(paper(c, vP), 1.0);
    }`,
})

/** Plakat am Hafen: Nachtblaue Strahlen, Windrose um eine Sonne, davor drei Reihen Wellen */
export function seaArt(): Art {
  const u = { ...settings(), uSpan: { value: new THREE.Vector2(1, 1) }, uT: { value: 0 }, uNight: { value: NIGHT }, uDeep: { value: DEEP }, uLemon: { value: LEMON } }
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: 'uniform vec2 uSpan; varying vec2 vP; void main(){ vP = position.xy * uSpan; gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 0.0, 1.0); }',
    fragmentShader: `uniform float uT, uFrame, uPx, uNegative; uniform vec3 uInk, uFoam, uNight, uDeep, uLemon; varying vec2 vP; ${KEEP}${GRAIN}${HOLE}
      float h1(float n){ return fract(sin(n * 127.1 + uFrame * 3.7) * 43758.5453); }
      void main(){
        float rim = hole(vP); if (rim < 0.0) discard;
        float r = length(vP), a = atan(vP.y, vP.x) / 6.2831853 + 0.5;
        // Strahlen wie das Licht des Leuchtturms, langsam drehend
        float n = 16.0, w = abs(fract(a * n - uT * 0.3) - 0.5) * 2.0, e = n * 2.0 / 6.2831853 * uPx / max(r, 0.2);
        vec3 c = mix(uNight, uDeep, smoothstep(0.52 - e, 0.52 + e, w));
        vec2 k = fract(mat2(0.7071, -0.7071, 0.7071, 0.7071) * vP * 9.0) - 0.5; float dotR = 0.72 * smoothstep(1.9, 5.6, r);
        c = mix(c, uInk, (1.0 - smoothstep(dotR - 9.0 * uPx, dotR + 9.0 * uPx, length(k))) * step(0.02, dotR));
        float N = 72.0, id = floor(a * N), at = (fract(a * N) - 0.5) / N * 6.2831853 * r, on = step(0.5, h1(id)), from = mix(1.8, 2.9, h1(id + 40.0)) + uT * 1.6;
        float width = 0.032 * mix(0.35, 1.0, h1(id + 9.0)) * max(0.0, r - from) * 0.75, line = on * (1.0 - smoothstep(width - uPx, width + uPx, abs(at))) * step(from, r);
        c = mix(c, h1(id + 77.0) > 0.4 ? uFoam : uLemon, line);
        c = mix(c, uFoam, uNegative); ${RIM}
        gl_FragColor = vec4(paper(c, vP), 1.0);
      }`,
  }))
  const paperCut = new THREE.Mesh(cutout(), paint(u))
  return {
    meshes: [sky, paperCut],
    fit(x, y, wide) { u.uSpan.value.set(x, y); u.uLay.value = wide },
    frame(t, px, open) {
      const negative = t < 0.045, drift = outCubic(clamp(t / 0.6)), on = (late: number, dur = 0.16) => (negative ? 1 : outBack(clamp((t - 0.045 - late) / dur)))
      u.uT.value = t; u.uPx.value = px; u.uNegative.value = negative ? 1 : 0; u.uFrame.value = Math.floor(t * 12) % 4; u.uHole.value = open > 0 ? 0.35 + 9 * open ** 1.5 : 0
      const m = u.uMove.value, grow = (late: number, from: number) => lerp(from, 1, on(late)) * (1 + 0.05 * drift) * (1 + 1.1 * open)
      m[ROSE]!.set(grow(0.03, 0.5), 0, 0, 0.5 * (on(0.03) - 1) + 0.1 * t); m[SUN]!.set(grow(0, 0.72), 0, 0, 0)
      // Die Wellen schießen von unten hoch, wogen und sinken beim Aufgehen weg
      ROWS.forEach((k, i) => { const e = on(0.02 + 0.035 * i, 0.2); m[k]!.set(1, lerp(-0.75, 0, e) + 0.05 * Math.sin(t * 5.2 - i * 1.3) - 2.6 * open ** 1.3, 0.4 * (e - 1) + (0.10 + 0.05 * i) * drift + 0.03 * Math.sin(t * 4 + i), 0) })
      const fly = clamp((t - 0.06) / 0.6); m[SPRAY]!.set(negative ? 0 : lerp(0.45, 1.2, outCubic(fly)), 0.35 * outCubic(fly) - 1.1 * fly * fly - 2 * open, 0, 0)
    },
  }
}

/** Die Windrose allein: springt in der Scopa beim Schlag der goldenen Sieben hinter ihr auf und klappt gleich wieder zu */
export class Rose {
  readonly mesh: THREE.Mesh
  private u = settings()
  constructor() { const cut = new Cut(); compass(cut, zero, 1.95, 2.05); disc(cut, 0.36, INK); disc(cut, 0.31, LEMON); this.mesh = new THREE.Mesh(cut.geometry(), paint(this.u)); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6 }
  /** `at`, `size`: Ort und Breite der Karte, dazu die Achsen des Bildes */
  show(scene: THREE.Scene, at: THREE.Vector3, size: number, right: THREE.Vector3, up: THREE.Vector3, out: THREE.Vector3) {
    this.mesh.quaternion.setFromRotationMatrix(turn.makeBasis(right, up, out)); this.mesh.position.copy(at).addScaledVector(out, -0.3 * size); this.mesh.scale.setScalar(size); this.frame(0); scene.add(this.mesh)
  }
  /** `t` Sekunden seit dem Schlag */
  frame(t: number) {
    const close = clamp((t - 0.34) / 0.2); this.u.uNegative.value = t < 0.045 ? 1 : 0; this.u.uFrame.value = Math.floor(t * 12) % 4
    this.u.uMove.value[ROSE]!.set((t < 0.045 ? 0.66 : lerp(0.45, 0.72, outBack(clamp((t - 0.045) / 0.16)))) * (1 - close * close), 0.06, 0, 0.5 * t + 1.6 * close * close - 0.14); this.mesh.visible = close < 1
  }
  hide() { this.mesh.removeFromParent() }
}
const turn = new THREE.Matrix4()

/** Kegel mit rundem Ende: Abstand zum Rand, Spitze im Ursprung, Achse nach oben */
const CONE = `float cone(vec2 p, float a, float b, float h){ p.x = abs(p.x); float s = (a - b) / h, c = sqrt(max(0.0, 1.0 - s * s)), k = dot(p, vec2(-s, c));
  return k < 0.0 ? length(p) - a : k > c * h ? length(p - vec2(0.0, h)) - b : dot(p, vec2(c, s)) - a; }`

/**
 * Lichtkegel des Leuchtturms, flach gemalt mit harter Kante. Er steht als Fläche dicht hinter der schwebenden Karte und hellt auf, was dahinter liegt:
 * das Gesicht des Gegners, den Tisch, die Karten.
 */
export class Beam {
  readonly group = new THREE.Group()
  private u = { uFrom: { value: new THREE.Vector2() }, uTo: { value: new THREE.Vector2() }, uR: { value: new THREE.Vector2(0.1, 1) }, uPower: { value: 0 } }
  private card: CardView | null = null
  private rank = 0
  private source = new THREE.Vector3()
  private right = new THREE.Vector3()
  private up = new THREE.Vector3()
  private out = new THREE.Vector3()
  constructor() {
    const plane = new THREE.PlaneGeometry(2, 2)
    // Erst hellt der Kegel auf, was unter ihm liegt (neues Bild = altes mal Farbe + altes), dann legt sich ein flacher Ton wie Druckfarbe darüber
    for (const [i, [dst, color, src]] of ([[THREE.OneFactor, '#ffe9bd', THREE.DstColorFactor], [THREE.OneFactor, '#ffd99a', THREE.OneFactor]] as const).entries()) {
      const mesh = new THREE.Mesh(plane, new THREE.ShaderMaterial({
        // Deckend einsortiert: nach Tisch und Karten, aber vor der goldenen Sieben, die ihr eigenes Licht hat
        uniforms: { ...this.u, uTint: { value: col(color).multiplyScalar([2.3, 0.075][i]!) } }, transparent: false, depthTest: false, depthWrite: false,
        blending: THREE.CustomBlending, blendSrc: src, blendDst: dst, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
        vertexShader: `uniform vec2 uFrom, uTo, uR; varying vec2 vL; varying float vH;
          void main(){ vec2 d = uTo - uFrom; vH = max(length(d), 1e-3); d /= vH; float m = max(uR.x, uR.y) * 1.05; vL = vec2(position.x * m, position.y < 0.0 ? -uR.x * 1.05 : vH + uR.y * 1.05);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(uFrom + d * vL.y + vec2(d.y, -d.x) * vL.x, 0.0, 1.0); }`,
        fragmentShader: `uniform vec2 uR; uniform float uPower; uniform vec3 uTint; varying vec2 vL; varying float vH; ${CONE}
          void main(){
            // Zwei Töne mit harter Kante, innen der hellere
            float a = cone(vL, uR.x, uR.y, vH), b = cone(vL, uR.x * 0.55, uR.y * 0.8, vH), px = fwidth(a) * 0.75, outer = 1.0 - smoothstep(-px, px, a), inner = 1.0 - smoothstep(-px, px, b);
            if (outer <= 0.0) discard;
            gl_FragColor = vec4(uTint * uPower * (outer * 0.5 + inner * 0.5), 1.0);
          }`,
      }))
      mesh.frustumCulled = false; mesh.renderOrder = 1 + i * 0.1; this.group.add(mesh)
    }
    this.group.matrixAutoUpdate = false
  }
  /** Aufstellen: `source` ist das Leuchtfeuer, `at` der Ort, an dem die Karte `card` schweben wird */
  place(scene: THREE.Scene, view: View, source: THREE.Vector3, at: THREE.Vector3, card: CardView) {
    this.hide(); this.card = card; this.rank = card.mesh.renderOrder; card.mesh.renderOrder = 2; this.source.copy(source); this.right.copy(view.right); this.up.copy(view.up); this.out.copy(view.out)
    this.group.matrix.makeBasis(view.right, view.up, view.out).setPosition(at); this.u.uPower.value = 0; scene.add(this.group)
  }
  /** Ort der Welt auf die Ebene des Kegels geholt, wie ihn die Kamera sieht. `z` ist der Maßstab dabei */
  private flat(p: THREE.Vector3, eye: THREE.Vector3, to: THREE.Vector3) {
    home.setFromMatrixPosition(this.group.matrix); ray.subVectors(p, eye); const k = gap.subVectors(home, eye).dot(this.out) / ray.dot(this.out)
    ray.multiplyScalar(k).add(eye).sub(home); return to.set(ray.dot(this.right), ray.dot(this.up), k)
  }
  /** Zielt auf die Karte. `turn` dreht den Kegel ums Leuchtfeuer von ihr weg (Bogenmaß), `reach` 1 = endet an der Karte, `radius` Lichtkreis dort in Kartenbreiten */
  aim(eye: THREE.Vector3, turn: number, reach: number, radius: number, power: number) {
    if (!this.card) return
    const a = this.flat(this.source, eye, from), b = this.flat(this.card.root.position, eye, goal), x = b.x - a.x, y = b.y - a.y, s = Math.sin(turn), c = Math.cos(turn), r = radius * this.card.root.scale.x * b.z, { uFrom, uTo, uR, uPower } = this.u
    uFrom.value.set(a.x, a.y); uTo.value.set(a.x + (x * c - y * s) * reach, a.y + (x * s + y * c) * reach); uR.value.set(r * 0.06, r * reach); uPower.value = power
  }
  hide() { this.group.removeFromParent(); if (this.card) this.card.mesh.renderOrder = this.rank; this.card = null }
}
const from = new THREE.Vector3(), goal = new THREE.Vector3()
const home = new THREE.Vector3(), ray = new THREE.Vector3(), gap = new THREE.Vector3()

/** Gezeichnete Ringe auf dem Tisch, als hüpften die Münzen übers Wasser. Alle in einem Zug */
export class Rings {
  static readonly MAX = 28
  readonly mesh: THREE.Mesh
  private geo = new THREE.InstancedBufferGeometry()
  private ring = new THREE.InstancedBufferAttribute(new Float32Array(Rings.MAX * 4), 4)
  private n = 0
  private u = { uT: { value: 0 }, uInk: { value: INK }, uFoam: { value: FOAM } }
  constructor() {
    const g = this.geo; g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aRing', this.ring); g.instanceCount = 0
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      // aRing: Ort x, z, Beginn, Halbmesser am Ende
      vertexShader: `attribute vec4 aRing; uniform float uT; varying vec2 vQ; varying float vAge, vSeed, vThin;
        // Große Ringe sind nicht dicker als kleine
        void main(){ vThin = min(1.0, 0.75 / aRing.w); vAge = (uT - aRing.z) / 0.55; vQ = position.xz * 1.04; vSeed = fract(aRing.z * 7.3 + aRing.x); float r = vAge < 0.0 || vAge > 1.0 ? 0.0 : aRing.w * (1.0 - 0.8 * pow(1.0 - vAge, 2.4));
          gl_Position = projectionMatrix * viewMatrix * vec4(aRing.x + vQ.x * r, 0.009, aRing.y + vQ.y * r, 1.0); }`,
      fragmentShader: `uniform vec3 uInk, uFoam; varying vec2 vQ; varying float vAge, vSeed, vThin; ${KEEP}
        void main(){
          float r = length(vQ), px = fwidth(r), a = atan(vQ.y, vQ.x) / 6.2831853 + 0.5, thin = vThin * sqrt(1.0 - vAge);
          // Außen der Ring, innen ein zweiter, beide reißen auf und werden dünner
          float gapA = step(vAge * 1.1 - 0.25, abs(fract(a * 5.0 + vSeed) - 0.5) * 2.0), gapB = step(vAge * 1.2 - 0.1, abs(fract(a * 4.0 + vSeed * 3.0) - 0.5) * 2.0);
          float d = min(abs(r - 0.82) - 0.1 * thin + (1.0 - gapA), abs(r - 0.42) - 0.09 * thin + (1.0 - gapB)), body = 1.0 - smoothstep(-px, px, d), edge = 1.0 - smoothstep(-px, px, d - 0.07 * thin);
          if (edge <= 0.0) discard;
          gl_FragColor = vec4(keepPaint(mix(uInk, uFoam, body)), edge);
        }`,
    }))
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4
  }
  start(scene: THREE.Scene) { this.n = 0; this.geo.instanceCount = 0; this.u.uT.value = 0; scene.add(this.mesh) }
  add(x: number, z: number, born: number, size: number) { if (this.n >= Rings.MAX) return; this.ring.setXYZW(this.n++, x, z, born, size); this.ring.needsUpdate = true; this.geo.instanceCount = this.n }
  frame(t: number) { this.u.uT.value = t }
  hide() { this.mesh.removeFromParent() }
}

