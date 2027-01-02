import * as THREE from 'three'
import { makeRandom } from '../../core/util.ts'
import { KEEP } from '../../stage/salon/pictures.ts'
import { STONE_R } from '../../stage/camera.ts'
import { TAU } from './paint.ts'

/** Lage (z) der fernen Tischkante. Dahinter ist kein Marmor, der reißen könnte */
export const rim = { value: 0 }

/** Netz verzweigter Zickzack-Bänder vom Aufschlag nach außen. aD: Weg vom Aufschlag, Seite -1..1, Verlauf 0..1 im Ast */
function web(seed: number, arms: number, length: number, width: number, depth: number) {
  const r = makeRandom(seed), pos: number[] = [], data: number[] = [], idx: number[] = [], rr = (a: number, b: number) => a + (b - a) * r()
  const branch = (x: number, z: number, dir: number, len: number, w: number, d0: number, left: number) => {
    const steps = Math.max(3, Math.round(len / (0.09 * length))); let base = -1, d = d0, ang = dir + rr(-0.3, 0.3), kink = r() < 0.5 ? 1 : -1
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, ww = i === steps ? 0 : w * (1 - t) ** 0.7 * rr(0.6, 1.25), nx = -Math.sin(ang), nz = Math.cos(ang), here = pos.length / 3
      pos.push(x + nx * ww, 0, z + nz * ww, x - nx * ww, 0, z - nz * ww); data.push(d, 1, d, -1)
      if (base >= 0) idx.push(base, base + 1, here, base + 1, here + 1, here)
      base = here; if (i === steps) break
      if (left > 0 && i > 0 && r() < 0.42) branch(x, z, ang + kink * rr(0.5, 1.0), len * rr(0.25, 0.5), w * 0.6 * (1 - t) ** 0.6, d, left - 1)
      // Kantig wie mit der Feder gezogen: abwechselnd nach links und rechts
      kink = -kink; ang = dir + kink * rr(0.12, 0.62)
      const st = (len / steps) * rr(0.55, 1.45); x += Math.cos(ang) * st; z += Math.sin(ang) * st; d += st
    }
  }
  for (let i = 0; i < arms; i++) branch(0, 0, (i / arms) * TAU + rr(-0.22, 0.22), length * rr(0.55, 1), width * rr(0.6, 1), 0, depth)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(data, 2)); g.setIndex(idx)
  return g
}

/** Tuscherand, was in der Tiefe leuchtet, und seine helle Mitte: Lava im Café, Meer am Hafen. `edge`: rohe Bruchkante, rechts breiter als links */
export interface CrackPaint { ink: THREE.Color; glow: THREE.Color; core: THREE.Color; edge?: THREE.Color; /** Zwischen den Rissen liegen Schollen, manche heller, manche dunkler, als wären sie verkantet */ slabs?: THREE.Color }
/** Gezeichnete Risse im Tisch: Tuscherand, darin leuchtet es. Sie reißen auf, verglimmen und schließen sich. */
export class Crack {
  readonly mesh: THREE.Mesh
  readonly u = { /** wie weit gerissen, Welt */ uOpen: { value: 0 }, /** Breite 0..1 */ uWide: { value: 1 }, /** Glut 0..1 */ uGlow: { value: 1 }, uInk: { value: new THREE.Color() }, uLava: { value: new THREE.Color() }, uCore: { value: new THREE.Color() }, uEdge: { value: new THREE.Color() }, uSlab: { value: new THREE.Color() }, uRim: rim }
  constructor(geometry: THREE.BufferGeometry, paint: CrackPaint) {
    this.u.uInk.value = paint.ink; this.u.uLava.value = paint.glow; this.u.uCore.value = paint.core; if (paint.edge) this.u.uEdge.value = paint.edge; if (paint.slabs) this.u.uSlab.value = paint.slabs
    this.mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      // Deckend einsortiert, gleich nach dem Marmor: Tasse, Gegner und Karten liegen darüber
      uniforms: this.u, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec2 aD; varying vec2 vD, vAt; void main(){ vD = aD; vec4 w = modelMatrix * vec4(position, 1.0); vAt = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float uOpen, uWide, uGlow, uRim; uniform vec3 uInk, uLava, uCore, uEdge, uSlab; varying vec2 vD, vAt; ${KEEP}
        void main(){ if (length(vAt - vec2(0.0, uRim + ${STONE_R.toFixed(1)})) > ${(STONE_R - 0.05).toFixed(2)}) discard;
          ${paint.slabs ? 'if (abs(vD.y) > 2.0) { float s = vD.y > 0.0 ? vD.y - 3.0 : -vD.y - 3.0; if (uOpen < vD.x) discard; gl_FragColor = vec4(keepPaint(vD.y > 0.0 ? uSlab : uInk), s * uWide); return; }' : ''}
          float w = uWide * clamp((uOpen - vD.x) / 0.7, 0.0, 1.0); if (w <= 0.02) discard;
          float e = abs(vD.y) / w, a = fwidth(e) * 0.75, heat = uGlow * (1.0 - smoothstep(0.55, 1.0, vD.x / max(uOpen, 0.01)) * (1.0 - uGlow));
          vec3 c = mix(uInk, uLava * mix(0.35, 1.0, heat), (1.0 - smoothstep(0.62 - a, 0.62 + a, e)) * step(0.04, heat)); c = mix(c, uCore * 1.15, 1.0 - smoothstep(0.30 * heat - a, 0.30 * heat + a, e));
          ${paint.edge ? 'float in1 = vD.y > 0.0 ? 0.68 : 0.8; c = mix(c, uEdge, smoothstep(in1 - a, in1 + a, e) * (1.0 - smoothstep(0.9 - a, 0.9 + a, e)));' : ''}
          gl_FragColor = vec4(keepPaint(c), 1.0 - smoothstep(1.0 - a, 1.0 + a, e)); }`,
    }))
    this.mesh.position.y = 0.0035; this.mesh.frustumCulled = false; this.mesh.renderOrder = -880; this.mesh.visible = false
  }
  put(x: number, z: number, turn: number, size = 1) { const m = this.mesh; m.position.set(x, 0.0035, z); m.rotation.y = turn; m.scale.set(size, 1, size); m.visible = true; this.u.uWide.value = 1; this.u.uGlow.value = 1; this.u.uOpen.value = 0 }
  reset() { this.mesh.visible = false; this.u.uOpen.value = 0 }
}
/** Einschlag: wenige kräftige Risse nach außen, in denen es glüht, quer dazu dunkle Sprünge, dazwischen verkantete Schollen. So bricht eine Platte, mit den Adern im Marmor ist das nicht zu verwechseln.
 *  aD wie oben. Schollen tragen in aD.y Helligkeit: 3 + Deckkraft ist hell, -3 - Deckkraft ist dunkel */
function smash(seed: number, arms: number, reach: number, width: number) {
  const r = makeRandom(seed), pos: number[] = [], data: number[] = [], idx: number[] = [], floor: number[] = [], rr = (a: number, b: number) => a + (b - a) * r()
  type P = [x: number, z: number]
  const at = (a: number, d: number): P => [Math.cos(a) * d, Math.sin(a) * d], far = (p: P) => Math.hypot(p[0], p[1])
  const mid = (p: P, q: P, off: number): P => { const x = q[0] - p[0], z = q[1] - p[1]; return [(p[0] + q[0]) / 2 - z * off, (p[1] + q[1]) / 2 + x * off] }
  /** Band durch diese Punkte, an jedem so breit. Die Ufer sind ungleich, sonst sieht es nach Schnur aus. `tone`: dunkler Sprung ohne Glut */
  const band = (line: P[], wide: number[], tone = 0) => { line.forEach((p, i) => {
    const a = line[Math.max(0, i - 1)]!, b = line[Math.min(line.length - 1, i + 1)]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * wide[i]!, nz = (b[0] - a[0]) / l * wide[i]!, u = rr(0.65, 1.35), v = 2 - u, here = pos.length / 3
    pos.push(p[0] + nx * u, 0, p[1] + nz * u, p[0] - nx * v, 0, p[1] - nz * v); data.push(far(p), tone || 1, far(p), tone || -1); if (i) idx.push(here - 2, here - 1, here, here - 1, here + 1, here)
  }); return line }
  /** Jede Strecke noch einmal knicken, mal eng, mal klaffend */
  const jag = (line: P[], wide: number[]): [P[], number[]] => { const p: P[] = [], w: number[] = []; line.forEach((q, i) => { p.push(q); w.push(wide[i]!); const n = line[i + 1]; if (n) { p.push(mid(q, n, rr(0.06, 0.17) * (r() < 0.5 ? 1 : -1))); w.push((wide[i]! + wide[i + 1]!) / 2 * rr(0.55, 1.3)) } }); return [p, w] }
  const slab = (ring: P[], tone: number) => { const here = pos.length / 3, d = Math.max(...ring.map(far)); for (const p of ring) { pos.push(p[0], 0, p[1]); data.push(d, tone) } for (const t of THREE.ShapeUtils.triangulateShape(ring.map((p) => new THREE.Vector2(...p)), [])) floor.push(...t.map((i) => here + i)) }
  const spokes = Array.from({ length: arms }, (_, i) => {
    const a = (i / arms) * TAU + rr(-0.2, 0.2), end = reach * (i % 2 ? rr(0.62, 0.78) : rr(0.85, 1)), one = at(a + rr(-0.08, 0.08), reach * rr(0.3, 0.37)), two = at(a + rr(-0.13, 0.13), reach * rr(0.52, 0.62)), tip = at(a + rr(-0.16, 0.16), end)
    return { one, two, in1: mid([0, 0], one, rr(-0.14, 0.14)), in2: mid(one, two, rr(0.1, 0.26) * (r() < 0.5 ? 1 : -1)), in3: mid(two, tip, rr(0.08, 0.22) * (r() < 0.5 ? 1 : -1)), tip }
  })
  const rings = spokes.map((s, i) => { const n = spokes[(i + 1) % arms]!; return { a: mid(s.one, n.one, rr(-0.16, 0.16)), b: mid(s.two, n.two, rr(-0.2, 0.2)), open: r() < 0.3 } })
  const cross = spokes.map((s, i) => { const n = spokes[(i + 1) % arms]!, g = rings[i]!, w = width * rr(0.8, 1.2); return [band(...jag([s.one, g.a, n.one], [w * 0.3, w * 0.2, w * 0.3]), -3.85), g.open ? [] : band(...jag([s.two, g.b, n.two], [w * 0.24, w * 0.14, w * 0.2]), -3.85)] as const })
  const rays = spokes.map((s) => { const w = width * rr(0.8, 1.2); return band(...jag([[0, 0], s.in1, s.one, s.in2, s.two, s.in3, s.tip], [w, w * 1.1, w, w * 0.72, w * 0.66, w * 0.36, 0])) })
  // Die Schollen enden genau in den Rissen, deshalb aus deren geknickten Linien: `one` steht dort an Stelle 4, `two` an Stelle 8
  rays.forEach((ray, i) => { const n = rays[(i + 1) % arms]!, [a, b] = cross[i]!; if (b.length) slab([...a, ...n.slice(5, 9), ...b.slice(1, -1).reverse(), ...ray.slice(5, 9).reverse()], [3.13, -3.3, 3.07, -3.16, -3.24][i % 5]!); slab([...ray.slice(0, 4), ...a, ...n.slice(1, 4).reverse()], i % 2 ? -3.26 : 3.1) })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(data, 2))
  // Die Schollen zuerst, darüber die Risse
  g.setIndex([...floor, ...idx])
  return g
}
export const bigWeb = () => smash(1893, 9, 3.1, 0.13)
/** Unter jedem Buchstaben: wenige kurze Zacken, kein Geflecht */
export const smallWeb = () => web(77, 6, 0.66, 0.1, 0)

/** Klaffende Fugen: So reißt Holz längs der Faser. Der Spalt läuft fast gerade vom Aufschlag weg, an seinen Rändern stehen lange Zähne, die sich langsam öffnen und jäh schließen */
function grain(seed: number, runs: [x: number, z: number, way: number, len: number, width: number][]) {
  const r = makeRandom(seed), pos: number[] = [], data: number[] = [], idx: number[] = []
  const run = (x: number, z: number, way: number, len: number, w: number, d0: number, forks: number) => {
    let base = -1, t = 0, side = r() < 0.5 ? 1 : -1; const mid = (k: number) => x + 0.35 * w * Math.sin(k * 5 + seed + x * 3) * k
    const cut = (k: number, a: number, b: number) => { const here = pos.length / 3, d = d0 + len * k, fade = k >= 1 ? 0 : (1 - k) ** 0.5; pos.push(mid(k) + a * w * fade, 0, z + way * len * k, mid(k) - b * w * fade, 0, z + way * len * k); data.push(d, 1, d, -1); if (base >= 0) idx.push(base, base + 1, here, base + 1, here + 1, here); base = here }
    // Ein Zahn: Der eine Rand läuft weg, der andere bleibt gerade, dann springt er zurück
    while (t < 1) { const long = (0.3 + 0.5 * r()) / len, wide = 0.75 + 0.6 * r(), slim = 0.3 + 0.2 * r(); cut(t, side > 0 ? slim : 0.45, side > 0 ? 0.45 : slim); t += long; if (t >= 1) break; cut(t, side > 0 ? wide : 0.55, side > 0 ? 0.55 : wide); if (forks > 0 && r() < 0.5) run(mid(t) + side * wide * w * 0.8, z + way * len * t, way, len * (0.16 + 0.16 * r()), w * 0.4, d0 + len * t, 0); t += (0.08 + 0.06 * r()) / len; side = r() < 0.6 ? -side : side }
    cut(1, 0, 0)
  }
  for (const [x, z, way, len, w] of runs) run(x, z, way, len, w, Math.hypot(x, z) * 0.6, 2)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(data, 2)); g.setIndex(idx)
  return g
}
/** Hafen: vom Loch aus die Fugen entlang (alle 1,32 von der Mitte der mittleren Planke, siehe stage/porto/planks.ts), dazwischen gespaltene Bretter */
export const seams = () => grain(2207, [
  [-0.66, 0.9, 1, 3.4, 0.17], [0.66, 0.9, 1, 3.8, 0.19], [-0.66, -0.9, -1, 2.2, 0.13], [0.66, -0.9, -1, 2.2, 0.13], [-0.16, 1.4, 1, 1.4, 0.1], [0.3, 1.4, 1, 2.1, 0.12], [0.1, -1.3, -1, 1.2, 0.08],
  [-1.98, 0.1, 1, 2.8, 0.14], [-1.98, -0.1, -1, 1.9, 0.11], [1.98, 0.2, 1, 3, 0.15], [1.98, 0, -1, 1.9, 0.11], [-1.3, 0.95, 1, 1.1, 0.09], [1.25, 1, 1, 1.6, 0.1],
  [-3.3, 0.2, 1, 2, 0.1], [-3.3, 0, -1, 1.5, 0.08], [3.3, 0.1, 1, 2.2, 0.1], [3.3, -0.1, -1, 1.5, 0.08],
])
/** Unter jedem Buchstaben spaltet sich das Brett */
export const split = () => grain(59, [[0, 0, 1, 0.9, 0.12], [0, 0.04, -1, 0.7, 0.12], [0.27, 0.15, 1, 0.5, 0.07], [-0.28, 0, 1, 0.55, 0.08], [-0.24, 0.05, -1, 0.4, 0.07]])
