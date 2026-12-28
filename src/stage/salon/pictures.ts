import * as THREE from 'three'

/**
 * Bilder des Cafés. Alle Orte stehen im „Bildraum": so breit wie die Vorlage (0..1024), y nach unten,
 * hintere Tischkante bei EDGE. Das Spiel legt den Bildraum als stehende Kulisse hinter den 3D-Tisch.
 */
export const EDGE = 575, MIDDLE = 512
export interface Box { x: number; y: number; w: number; h: number }
export type Spot = [number, number]
export interface RoomInfo { raum: Box; scheiben: Box; krater: Spot; lampen: Spot[]; espresso: { kaffee: [number, number, number, number]; loeffel: Spot } }
export type GuestId = 'nino' | 'rosalia' | 'turi'
export const FACES = ['blinzel', 'denkt', 'freut', 'schock', 'aerger'] as const
export type Face = (typeof FACES)[number]
export interface GuestInfo { id: GuestId; name: string; figur: Box; miene: Box; hals: Spot; kinn: Spot; scheitel: Spot; augen: [Spot, Spot]; tisch: number }

const urls = import.meta.glob<string>(['../../assets/salon/**/*.{webp,png}', '../../assets/porto/**/*.{webp,png}'], { eager: true, query: '?url', import: 'default' })
const infos = import.meta.glob<GuestInfo>('../../assets/salon/*/figur.json', { eager: true, import: 'default' })
/** Bilder des Cafés und die Figuren stehen unter ihrem Namen, die des Hafens unter „porto/…" */
export const url = (name: string) => urls[`../../assets/${name.startsWith('porto/') ? '' : 'salon/'}${name}`] ?? ''
export const guestInfo = (id: GuestId) => infos[`../../assets/salon/${id}/figur.json`]!

const loader = new THREE.ImageLoader()
/** Textur gibt es sofort (durchsichtig), das Bild kommt nach. `ready` wartet darauf. `must`: Fehlt es auch beim zweiten Versuch, schlägt `ready` fehl, statt die Stelle leer zu lassen. */
export function picture(renderer: THREE.WebGLRenderer, name: string, o: { repeat?: boolean; data?: boolean; must?: boolean } = {}) {
  const tex = new THREE.Texture()
  tex.colorSpace = o.data ? THREE.NoColorSpace : THREE.SRGBColorSpace
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  if (o.repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  const load = () => loader.loadAsync(url(name)), first = o.must ? load().catch(load) : load()
  const ready = first.then((img) => { tex.image = img; tex.needsUpdate = true; renderer.initTexture(tex) }, (e: unknown) => { if (o.must) throw e /* sonst bleibt die Stelle leer */ })
  renderer.domElement.addEventListener('webglcontextrestored', () => { tex.needsUpdate = true })
  return { tex, ready }
}
/** Gegenrechnung zur Tonwertkurve in post.ts: Gemaltes soll auf dem Schirm genau so aussehen wie in der Datei */
export const KEEP = `vec3 keepPaint(vec3 c){ float m = max(min(c.r, min(c.g, c.b)), 0.0); return c + (m < 0.04 ? sqrt(m * 0.16) - m : 0.04); }`
export const VALUE_NOISE = `
float sHash(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float sNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(sHash(i), sHash(i + vec2(1, 0)), f.x), mix(sHash(i + vec2(0, 1)), sHash(i + vec2(1, 1)), f.x), f.y); }
float sFbm(vec2 p){ return sNoise(p) * 0.52 + sNoise(p * 2.03 + 3.7) * 0.28 + sNoise(p * 4.1 + 9.1) * 0.2; }`
