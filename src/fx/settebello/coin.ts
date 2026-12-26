import * as THREE from 'three'
import { smooth } from '../../core/util.ts'

// Die Münze: Form, Prägung und Gold. Vorlage ist die Münze auf den sizilianischen Karten:
// breiter Rand, Ring aus Kerben, schmaler Ring, dunkles Feld mit acht Perlen und Buckel mit Mondsichel.

const TAU = Math.PI * 2
/** Wulst zwischen zwei Halbmessern, Kanten weich über `e` */
const band = (r: number, a: number, b: number, e = 0.018) => smooth(a - e, a + e, r) * (1 - smooth(b - e, b + e, r))
/** Kuppel um einen Punkt */
const dome = (x: number, y: number, cx: number, cy: number, r: number) => { const d = Math.hypot(x - cx, y - cy) / r; return d >= 1 ? 0 : Math.sqrt(1 - d * d) }

/** Höhe der Prägung an der Stelle x,y in -1..1 */
function relief(x: number, y: number) {
  const r = Math.hypot(x, y), a = Math.atan2(y, x)
  let h = 0.12
  h = Math.max(h, 0.95 * band(r, 0.825, 0.985, 0.03) * (0.86 + 0.14 * Math.sin(smooth(0.82, 0.98, r) * Math.PI)))
  const ring = 0.62 * band(r, 0.615, 0.765)
  const n = 34, k = Math.abs(((a / TAU) * n + 40) % 1 - 0.5) * (TAU / n) * 0.69, dash = 1 - smooth(0.6, 1, Math.hypot(k / 0.042, (r - 0.69) / 0.034))
  h = Math.max(h, ring - 0.42 * dash * (ring > 0.3 ? 1 : 0))
  h = Math.max(h, 0.7 * band(r, 0.505, 0.565, 0.02))
  if (r < 0.5) {
    for (let i = 0; i < 8; i++) { const w = (i / 8) * TAU + 0.02; h = Math.max(h, 0.12 + 0.62 * dome(x, y, Math.cos(w) * 0.365, Math.sin(w) * 0.365, 0.088)) }
    const boss = dome(x, y, 0, 0, 0.18), moon = dome(x, y, 0.045, 0.045, 0.115)
    if (boss > 0) h = Math.max(h, 0.12 + 0.8 * Math.min(1, boss * 1.5) - 0.5 * Math.min(1, moon * 2.2))
  }
  return h
}

export interface CoinMaps { color: THREE.DataTexture; normal: THREE.DataTexture; rough: THREE.DataTexture }
export function makeCoinMaps(size = 256): CoinMaps {
  const H = new Float32Array(size * size)
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) H[j * size + i] = relief(((i + 0.5) / size) * 2 - 1, ((j + 0.5) / size) * 2 - 1)
  const color = new Uint8Array(size * size * 4), normal = new Uint8Array(size * size * 4), rough = new Uint8Array(size * size * 4)
  const at = (i: number, j: number) => H[Math.min(size - 1, Math.max(0, j)) * size + Math.min(size - 1, Math.max(0, i))]!
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const p = (j * size + i) * 4, h = at(i, j), k = smooth(0.14, 0.55, h)
    // Feiner Schlag alter Münzen, damit das Gold lebt
    const worn = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453, n = (worn - Math.floor(worn) - 0.5) * 0.03
    // Vertiefungen sind nachgedunkelt wie die Druckfarbe der Karte
    color.set([Math.round(112 + (255 - 112) * k), Math.round(60 + (208 - 60) * k), Math.round(16 + (112 - 16) * k), 255], p)
    const s = size / 256 * 5.2, nx = (at(i - 1, j) - at(i + 1, j)) * s + n, ny = (at(i, j - 1) - at(i, j + 1)) * s - n, l = 1 / Math.hypot(nx, ny, 1)
    normal.set([Math.round((nx * l * 0.5 + 0.5) * 255), Math.round((ny * l * 0.5 + 0.5) * 255), Math.round((l * 0.5 + 0.5) * 255), 255], p)
    rough.set([255, Math.round(255 * (0.62 - 0.36 * k)), 255, 255], p)
  }
  const tex = (d: Uint8Array<ArrayBuffer>, srgb = false) => {
    const t = new THREE.DataTexture(d, size, size)
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true
    return t
  }
  return { color: tex(color, true), normal: tex(normal), rough: tex(rough) }
}

/** Münze mit Halbmesser 1 um die Achse y, Bild nach +y, Oberkante nach -z. Der Rand ist geriffelt */
export function makeCoinGeometry(segments: number, half: number): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = []
  const at = (x: number, y: number, z: number, n: [number, number, number], u: number, v: number) => { pos.push(x, y, z); nor.push(...n); uv.push(u, v); return pos.length / 3 - 1 }
  const bevel = 0.045
  for (const s of [1, -1]) {
    const c = at(0, half * s, 0, [0, s, 0], 0.5, 0.5), start = c + 1
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * TAU, x = Math.cos(a), z = Math.sin(a)
      const flat = 1 - bevel, uvAt = (r: number): [number, number] => [0.5 + x * r * 0.5, 0.5 - z * r * 0.5 * s]
      at(x * flat, half * s, z * flat, [0, s, 0], ...uvAt(flat))
      // Gebrochene Kante fängt das Licht
      const q = 0.7071; at(x * flat, half * s, z * flat, [x * q, s * q, z * q], ...uvAt(0.9)); at(x, (half - bevel) * s, z, [x * q, s * q, z * q], ...uvAt(0.9))
    }
    for (let i = 0; i < segments; i++) {
      const p = start + i * 3, n = p + 3
      if (s > 0) idx.push(c, n, p, p + 1, n + 1, p + 2, n + 1, n + 2, p + 2); else idx.push(c, p, n, p + 1, p + 2, n + 1, n + 1, p + 2, n + 2)
    }
  }
  const start = pos.length / 3
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * TAU, w = a + (i % 2 ? 0.55 : -0.55), x = Math.cos(a), z = Math.sin(a)
    for (const s of [1, -1]) at(x, (half - bevel) * s, z, [Math.cos(w), 0, Math.sin(w)], 0.5 + x * 0.45, 0.5 - z * 0.45)
  }
  for (let i = 0; i < segments; i++) { const p = start + i * 2; idx.push(p, p + 2, p + 1, p + 2, p + 3, p + 1) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  return g
}

/** Kleines Lichtstudio nur fürs Gold: dunkler Raum, warme Lichtbänder, eine kühle Kante. So glänzt es auch bei gedimmtem Café. */
export function makeGoldEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const room = new THREE.Scene(), box = new THREE.BoxGeometry(1, 1, 1)
  room.background = new THREE.Color(0.05, 0.03, 0.018)
  const lit = (r: number, g: number, b: number, at: [number, number, number], size: [number, number, number]) => {
    const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) })); m.position.set(...at); m.scale.set(...size); m.lookAt(0, 0, 0); room.add(m)
  }
  lit(9, 6.6, 4, [-3, 7, 3], [5, 1.6, 0.1]); lit(5, 3.2, 1.6, [6, 2.5, 5], [1.2, 6, 0.1]); lit(2.4, 1.5, 0.8, [-7, 1, 2], [1, 7, 0.1])
  lit(1.2, 1.7, 2.8, [2, 3, -8], [7, 1, 0.1]); lit(1.3, 0.6, 0.2, [0, -7, 1], [9, 5, 0.1]); lit(3.2, 2.2, 1.2, [1, 4, 9], [3, 0.7, 0.1])
  const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(room, 0.015, 0.1, 40, { size: 128 })
  pm.dispose(); box.dispose(); room.traverse((o) => { if (o instanceof THREE.Mesh) (o.material as THREE.Material).dispose() })
  return t
}

/** Spiegelung des Goldes bei vollem Licht */
export const GLOSS = 1.9
/** Gold mit eigener Umgebung: glänzt auch bei gedimmtem Licht. Durchsichtig nur der Zeichenreihenfolge wegen, so stehen die Münzen immer vor dem Zackenstern. */
export function makeGold(maps: CoinMaps, env: THREE.Texture): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ map: maps.color, normalMap: maps.normal, roughnessMap: maps.rough, roughness: 1, metalness: 1, envMap: env, envMapIntensity: GLOSS, transparent: true, depthWrite: true })
}
/** Tuschekontur um die Münze: etwas größere Hülle, gezeichnet nur von innen */
export function makeInk(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: true,
    vertexShader: 'void main(){ vec3 p = position * vec3(1.075, 1.0, 1.075); p.y += sign(position.y) * 0.075; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0); }',
    fragmentShader: 'void main(){ gl_FragColor = vec4(0.045, 0.03, 0.026, 1.0); }',
  })
}
