import * as THREE from 'three'
import { KEEP } from '../../stage/salon/pictures.ts'

// Farben wie aus dem Topf: flach aufgetragen, unbeleuchtet, damit sie auch im dunklen Café leuchten.
const c = (hex: string, k = 1) => new THREE.Color(hex).multiplyScalar(k)
export const INK = c('#2A130B'), RED = c('#C5200E'), DEEP = c('#8A130A'), CREAM = c('#FCE0B5', 1.28), OCHRE = c('#D9971F'), LAVA = c('#FF5A1E')
/** Töpfe für den Hafen: Tinte, Nacht, tiefes und helles Wasser, Schaum und sein Schatten, dazu zwei Farbtupfer, die Planken bei Licht und im Dunkeln, altes Holz */
export const SEA_INK = c('#0E1A2B'), NIGHT = c('#14203C'), PETROL = c('#1F5C66'), SEA = c('#35B7AE'), FOAM = c('#EAF6EC', 1.06), SHOAL = c('#9FD3CC'), CORAL = c('#E2553D'), LEMON = c('#F2C230'), PLANK = c('#83A697'), PLANK_DARK = c('#23503F'), WOOD = c('#C08A54'), BARK = c('#6E4528')
export const TAU = Math.PI * 2

/** Papierkorn: leicht wolkig, ein paar Fasern. Hängt am Gegenstand, nicht am Bildschirm */
export const GRAIN = `
float gHash(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float gNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1, 0)), f.x), mix(gHash(i + vec2(0, 1)), gHash(i + vec2(1, 1)), f.x), f.y); }
float grain(vec2 p){ return 0.95 + 0.05 * gNoise(p * 11.0) + 0.05 * gNoise(p * vec2(70.0, 64.0)); }`

/** Flächen aus Eckpunktfarben */
export function flatPaint(o: THREE.ShaderMaterialParameters = {}) {
  return new THREE.ShaderMaterial({
    vertexColors: true,
    vertexShader: `varying vec3 vC; varying vec2 vP; void main(){ vC = color; vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vC; varying vec2 vP; ${KEEP}${GRAIN} void main(){ gl_FragColor = vec4(keepPaint(vC * grain(vP)), 1.0); }`,
    ...o,
  })
}
export type V2 = [number, number]

/** Sammelt farbige Dreiecke. Reihenfolge = Malreihenfolge */
export class Sheet {
  private pos: number[] = []
  private col: number[] = []
  private idx: number[] = []
  /** Vieleck, sternförmig um `mid` */
  fan(ring: readonly V2[], color: THREE.Color, mid: V2 = [0, 0]) {
    const o = this.pos.length / 3; this.add(mid, color); for (const p of ring) this.add(p, color)
    ring.forEach((_, i) => this.idx.push(o, o + 1 + i, o + 1 + ((i + 1) % ring.length)))
    return this
  }
  tri(a: V2, b: V2, d: V2, color: THREE.Color) { const o = this.pos.length / 3; for (const p of [a, b, d]) this.add(p, color); this.idx.push(o, o + 1, o + 2); return this }
  private add(p: V2, k: THREE.Color) { this.pos.push(p[0], p[1], 0); this.col.push(k.r, k.g, k.b) }
  build() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setIndex(this.idx)
    return g
  }
}
