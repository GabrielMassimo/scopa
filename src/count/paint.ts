// Farbe wie vom Schildermaler: unbeleuchtet, flächig, höchstens zwei Töne, Tuschekontur. Leuchtet auch im gedimmten Raum.
import * as THREE from 'three'
import { KEEP } from '../stage/salon/pictures.ts'

export const INK = '#2A130B', CREAM = '#FCE0B5', RED = '#C5200E', WINE = '#8C140B', OCHRE = '#EBB044', BRASS = '#B8751C', PETROL = '#2F5D54', NIGHT = '#24385F', VELVET = '#7A1B22', PAPER = '#FBF1DA'

const VERTEX = `
#ifdef PARTS
attribute float aPart; varying float vPart;
#endif
#ifdef USE_MAP_PAINT
varying vec2 vMapUv2;
#endif
uniform float uHull; varying float vLit; varying vec3 vAt;
void main(){
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
  m = m * instanceMatrix;
  #endif
  mat3 t = mat3(m); vec3 s2 = vec3(dot(t[0], t[0]), dot(t[1], t[1]), dot(t[2], t[2]));
  vec3 n = normalize(t * (normal / max(s2, vec3(1e-8)))); vec4 p = m * vec4(position, 1.0); p.xyz += n * uHull;
  vLit = dot(mat3(viewMatrix) * n, vec3(-0.54, 0.74, 0.40)); vAt = position;
  #ifdef PARTS
  vPart = aPart;
  #endif
  #ifdef USE_MAP_PAINT
  vMapUv2 = uv;
  #endif
  gl_Position = projectionMatrix * viewMatrix * p;
}`
const FRAGMENT = `
#ifdef PARTS
varying float vPart; uniform vec3 uSide, uDeep, uInk;
#endif
#ifdef USE_MAP_PAINT
varying vec2 vMapUv2; uniform sampler2D tMap;
#endif
uniform vec3 uLight, uDark; uniform float uCut, uTone, uFade; varying float vLit; varying vec3 vAt; ${KEEP}
float gHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main(){
  float w = max(fwidth(vLit), 1e-4) * 0.75, k = smoothstep(uCut - w, uCut + w, vLit); vec3 c = mix(uDark, uLight, k); float a = uFade;
  #ifdef PARTS
  c = vPart < 0.5 ? uLight * (0.985 + 0.03 * gHash(floor(vAt.xy * 46.0))) : vPart < 1.5 ? mix(uDeep, uSide, k) : uInk;
  #endif
  #ifdef USE_MAP_PAINT
  vec4 t = texture2D(tMap, vMapUv2); c *= t.rgb; a *= t.a; if (a < 0.004) discard;
  #endif
  gl_FragColor = vec4(keepPaint(c * uTone), a);
}`

export interface PaintOptions { dark?: THREE.ColorRepresentation; /** Lichtgrenze zwischen beiden Tönen, -1..1 */ cut?: number; /** Kontur: Netz so weit aufblasen und von innen zeigen */ hull?: number; tone?: number; map?: THREE.Texture; transparent?: boolean; double?: boolean; /** Ohne Tiefe, liegt wie aufgemalt in Zeichenreihenfolge */ flat?: boolean }
const col = (c: THREE.ColorRepresentation) => ({ value: new THREE.Color(c) })
const made = new Map<string, THREE.ShaderMaterial>()
/** Flächige Farbe, wahlweise mit Schattenton. Mit `name` wird dasselbe Material wiederverwendet. */
export function paint(light: THREE.ColorRepresentation, o: PaintOptions = {}, name?: string): THREE.ShaderMaterial {
  const old = name ? made.get(name) : undefined; if (old) return old
  const m = new THREE.ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, fog: false, transparent: o.transparent ?? false, depthWrite: !o.transparent && !o.flat, depthTest: !o.flat, side: o.double ? THREE.DoubleSide : o.hull ? THREE.BackSide : THREE.FrontSide,
    defines: o.map ? { USE_MAP_PAINT: '' } : {},
    uniforms: { uLight: col(light), uDark: col(o.dark ?? light), uCut: { value: o.cut ?? 0.1 }, uHull: { value: o.hull ?? 0 }, uTone: { value: o.tone ?? 1 }, uFade: { value: 1 }, tMap: { value: o.map ?? null } },
  })
  if (name) made.set(name, m)
  return m
}
/** Tuschekontur: aufgeblasenes, umgestülptes Netz */
export const ink = (width: number) => paint(INK, { hull: width }, `tusche-${width}`)

/** `meer`: Creme mit blauem Schatten, für den Hafen */
export type LetterStyle = 'creme' | 'rot' | 'meer'
/** Letter in einem Zug: Vorderseite, Tiefe in zwei Tönen, Kontur (Merkmal aPart im Netz) */
export function letterPaint(style: LetterStyle): THREE.ShaderMaterial {
  const old = made.get(`letter-${style}`); if (old) return old
  const creme = style !== 'rot', sea = style === 'meer', m = new THREE.ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, fog: false, defines: { PARTS: '' },
    uniforms: { uLight: col(creme ? CREAM : '#D4260F'), uDark: col(CREAM), uSide: col(sea ? '#1D5F8C' : creme ? RED : CREAM), uDeep: col(sea ? '#143F63' : creme ? '#A3170A' : '#E3BE8A'), uInk: col(sea ? '#0E1A2B' : INK), uCut: { value: 0.0 }, uHull: { value: 0 }, uTone: { value: 1.12 }, uFade: { value: 1 } },
  })
  made.set(`letter-${style}`, m)
  return m
}
