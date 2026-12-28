import * as THREE from 'three'
import { outBack, outCubic } from '../../core/ease.ts'
import { clamp, lerp, makeRandom, smooth } from '../../core/util.ts'
import { KEEP } from '../../stage/salon/pictures.ts'
import type { Guest } from '../../stage/salon/guest.ts'
import type { Look } from './look.ts'
import type { View } from './view.ts'

// Gedruckte Flächen wie auf einem Plakat: Strahlen, Zackenstern, Blitzer. Harte Kanten, wenige Farben, etwas Raster und Papierkorn.

const INK = new THREE.Color('#1c0b05'), RED = new THREE.Color('#c5200e'), VELVET = new THREE.Color('#7a1b22'), OCHRE = new THREE.Color('#e0a02a'), CREAM = new THREE.Color('#f8e6bf')
/** Papierkorn. `paper` liefert die fertige Druckfarbe an einer Stelle des Plakats */
export const GRAIN = `float grain(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  vec3 paper(vec3 c, vec2 p){ return keepPaint(c * (0.94 + 0.09 * grain(floor(p * 90.0)))); }`

/** Was auf dem Plakat zu sehen ist, je Ort ein anderes Bild. Einheit: Kartenbreite, Ursprung: Mitte der Karte */
export interface Art {
  /** Von hinten nach vorn */
  meshes: THREE.Mesh[]
  /** Halbe Breite und Höhe, die das Bild decken müssen, dazu das Format: 0 hoch, 1 quer */
  fit(x: number, y: number, wide: number): void
  /** `t` Sekunden seit dem Schlag, `px` Größe eines Bildpunkts in Einheiten der Karte, `open` 0..1 Blende geht auf */
  frame(t: number, px: number, open: number): void
}

/** Standbild hinter der Karte. Der Gegner sitzt davor (Zeichenreihenfolge), er wird nie zugedeckt. */
export class Poster {
  readonly group = new THREE.Group()
  /** Der Gegner noch einmal, über dem Plakat gezeichnet */
  private front: THREE.Mesh | null = null
  private art: Art
  constructor(art: Art) {
    this.art = art; art.meshes.forEach((m, i) => { m.renderOrder = 7 + i; m.frustumCulled = false; this.group.add(m) })
  }
  /** Hinter eine frontal schwebende Karte stellen */
  place(view: View, at: THREE.Vector3, size: number, aspect: number, guest: Guest) {
    if (!this.front) {
      const m = (guest.mesh.material as THREE.ShaderMaterial).clone(); m.uniforms = guest.u; m.transparent = true
      this.front = new THREE.Mesh(guest.mesh.geometry, m); this.front.matrixAutoUpdate = false; this.front.frustumCulled = false; this.front.renderOrder = 9
    }
    this.front.visible = guest.mesh.visible; this.front.matrix.copy(guest.mesh.matrixWorld)
    const g = this.group, back = at.clone().addScaledVector(view.out, -0.25 * size), H = view.tall(back) / size
    g.position.copy(back); g.scale.setScalar(size); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(view.right, view.up, view.out))
    // Deckt das ganze Bild, auch wenn die Karte nicht in der Mitte steht und die Kamera noch zurückfährt
    this.art.fit(H * aspect * 0.62, H * 0.8, smooth(0.6, 1.35, aspect))
  }
  show(scene: THREE.Scene) { scene.add(this.group); if (this.front) scene.add(this.front) }
  get shown() { return this.group.parent !== null }
  hide() { this.group.removeFromParent(); this.front?.removeFromParent() }
  frame(t: number, px: number, open: number) { this.art.frame(t, px, open) }
}

/** Plakat im Café: roter Strahlenkranz und Zackenstern */
export function caffeArt(): Art {
  const u = { uSpan: { value: new THREE.Vector2(1, 1) }, uT: { value: 0 }, uFrame: { value: 0 }, uHole: { value: 0 }, uPx: { value: 1 }, uGrow: { value: [0, 0, 0, 0] }, uNegative: { value: 0 }, uInk: { value: INK }, uRed: { value: RED }, uVelvet: { value: VELVET }, uOchre: { value: OCHRE }, uCream: { value: CREAM } }
  const opts = { uniforms: u, transparent: true, depthWrite: false }
  const rays = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    ...opts,
    vertexShader: 'uniform vec2 uSpan; varying vec2 vP; void main(){ vP = position.xy * uSpan; gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 0.0, 1.0); }',
    fragmentShader: `uniform float uT, uFrame, uHole, uPx, uNegative; uniform vec3 uInk, uRed, uVelvet, uOchre, uCream; varying vec2 vP; ${KEEP}${GRAIN}
      float h1(float n){ return fract(sin(n * 127.1 + uFrame * 3.7) * 43758.5453); }
      void main(){
        float r = length(vP), a = atan(vP.y, vP.x) / 6.2831853 + 0.5; if (r < uHole) discard;
        // Breite Strahlen in zwei Rottönen, langsam drehend
        float n = 15.0, w = abs(fract(a * n + uT * 0.35) - 0.5) * 2.0, e = n * 2.0 / 6.2831853 * uPx / max(r, 0.2);
        vec3 c = mix(uVelvet * 0.62, uRed * 0.86, smoothstep(0.5 - e, 0.5 + e, w));
        // Raster: Das Dunkle wächst zum Rand hin in Punkten zu
        vec2 g = mat2(0.7071, -0.7071, 0.7071, 0.7071) * vP * 9.0, k = fract(g) - 0.5; float dotR = 0.72 * smoothstep(2.0, 6.2, r);
        c = mix(c, uInk, (1.0 - smoothstep(dotR - 9.0 * uPx, dotR + 9.0 * uPx, length(k))) * step(0.02, dotR));
        // Geschwindigkeitslinien: spitze Keile, die von außen auf die Karte zielen und hinausschießen
        float N = 84.0, id = floor(a * N), at = (fract(a * N) - 0.5) / N * 6.2831853 * r, on = step(0.42, h1(id)), from = mix(1.5, 2.7, h1(id + 40.0)) + uT * 1.6;
        float width = 0.034 * mix(0.35, 1.0, h1(id + 9.0)) * max(0.0, r - from) * 0.75, line = on * (1.0 - smoothstep(width - uPx, width + uPx, abs(at))) * step(from, r);
        c = mix(c, h1(id + 77.0) > 0.35 ? uCream : uOchre, line);
        c = mix(c, uCream, uNegative);
        gl_FragColor = vec4(paper(c, vP), 1.0);
      }`,
  }))
  const star = new THREE.Mesh(starGeometry(), new THREE.ShaderMaterial({
    ...opts,
    vertexShader: `attribute vec3 aRay; attribute float aLayer; uniform float uGrow[4], uFrame; varying vec2 vP; varying float vRim, vLayer;
      float h1(float n){ return fract(sin(n * 91.7 + uFrame * 5.3) * 43758.5453); }
      void main(){ int k = int(aLayer + 0.5); float g = k == 0 ? uGrow[0] : k == 1 ? uGrow[1] : k == 2 ? uGrow[2] : uGrow[3];
        vec2 p = position.xy * g * (1.0 + aRay.x * (h1(aRay.y) - 0.5) * 0.09); vRim = aRay.z; vLayer = aLayer; vP = p; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 0.0, 1.0); }`,
    fragmentShader: `uniform float uHole, uPx, uNegative; uniform vec3 uInk, uRed, uOchre, uCream; varying vec2 vP; varying float vRim, vLayer; ${KEEP}${GRAIN}
      void main(){
        float r = length(vP); if (r < uHole) discard;
        vec3 c = vLayer < 0.5 ? uInk : vLayer < 1.5 ? uRed : vLayer < 2.5 ? uOchre : uCream;
        // Rasterpunkte in der nächsten Farbe, zum Rand hin kleiner
        vec2 k = fract(mat2(0.7071, -0.7071, 0.7071, 0.7071) * vP * 11.0) - 0.5; float d = vLayer > 1.5 && vLayer < 2.5 ? 0.62 * (1.0 - smoothstep(0.35, 0.95, vRim)) : 0.0;
        c = mix(c, uCream, step(0.02, d) * (1.0 - smoothstep(d - 11.0 * uPx, d + 11.0 * uPx, length(k))));
        c = mix(c, uInk, uNegative);
        gl_FragColor = vec4(paper(c, vP), 1.0);
      }`,
  }))
  return {
    meshes: [rays, star],
    fit(x, y) { u.uSpan.value.set(x, y) },
    frame(t, px, open) {
      const reach = 9
      u.uT.value = t; u.uPx.value = px; u.uNegative.value = t < 0.045 ? 1 : 0
      // Zwölf Zeichnungen je Sekunde, wie ein Trickfilm
      u.uFrame.value = Math.floor(t * 12) % 4
      for (let i = 0; i < 4; i++) u.uGrow.value[i] = (t < 0.045 ? 0.92 : lerp(0.72, 1, outBack(clamp((t - 0.045 - i * 0.018) / 0.16)))) * (1 + 0.05 * outCubic(clamp(t / 0.6)) + 1.3 * open)
      u.uHole.value = open > 0 ? 0.35 + reach * open ** 1.5 : 0
    }
  }
}

/** Unregelmäßiger Zackenstern, hochkant um die Karte: Tusche, Rot, Ocker, Creme übereinander. aRay: Zittern, Nummer, Abstand vom Kern */
function starGeometry(spikes = 19) {
  const rand = makeRandom(77), pos: number[] = [], ray: number[] = [], layer: number[] = [], idx: number[] = []
  const long = Array.from({ length: spikes }, (_, i) => (i % 2 ? 0.86 : 1) * lerp(0.88, 1.1, rand())), turn = Array.from({ length: spikes * 2 }, () => (rand() - 0.5) * 0.09)
  // Je Schicht: Halbmesser der Spitzen und der Kerben
  const sizes = [[1.72, 1.13], [1.6, 1.07], [1.3, 0.94], [1.06, 0.83]] as const
  sizes.forEach(([tip, dent], k) => {
    const c = pos.length / 3; pos.push(0, 0, 0); ray.push(0, 0, 0); layer.push(k)
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i / (spikes * 2)) * Math.PI * 2 + turn[i]!, r = i % 2 ? dent : tip * long[i >> 1]!
      // Oben kürzer: Dort sitzt der Gegner
      const x = Math.cos(a) * r, y = Math.sin(a) * r * (Math.sin(a) > 0 ? 1.12 : 1.2)
      pos.push(x, y, 0); ray.push(i % 2 ? 0.4 : 1, i, 1); layer.push(k)
      idx.push(c, c + 1 + i, c + 1 + ((i + 1) % (spikes * 2)))
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aRay', new THREE.Float32BufferAttribute(ray, 3)); g.setAttribute('aLayer', new THREE.Float32BufferAttribute(layer, 1)); g.setIndex(idx)
  return g
}

/** Gezeichneter Blitzer: vierzackiger Stern, Rand, Fläche und Kern in den Farben des Orts */
export function makeGlint(look: Look['glint']) {
  const pos: number[] = [], col: number[] = [], idx: number[] = []
  for (const [k, c] of look.map((hex, i) => [[1, 0.8, 0.66][i]!, new THREE.Color(hex)] as const)) {
    const o = pos.length / 3; pos.push(0, 0, 0); col.push(c.r, c.g, c.b)
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, r = i % 2 ? 0.3 * k - 0.045 : k * (i % 4 ? 0.8 : 1); pos.push(Math.cos(a) * r, Math.sin(a) * r, 0); col.push(c.r, c.g, c.b); idx.push(o, o + 1 + i, o + 1 + ((i + 1) % 8)) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx)
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, vertexColors: true,
    vertexShader: 'varying vec3 vC; void main(){ vC = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vC; ${KEEP} void main(){ gl_FragColor = vec4(keepPaint(vC), 1.0); }`,
  }))
  mesh.renderOrder = 30; mesh.frustumCulled = false
  return mesh
}

/** Schlagstriche: kurze Keile flach auf dem Tisch rund um eine Karte. `uT` 0..1 schießt sie nach außen */
export function makeTicks([rim, face]: Look['ticks']) {
  const rand = makeRandom(5), pos: number[] = [], along: number[] = [], col: number[] = [], idx: number[] = [], n = 14
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5 + (rand() - 0.5) * 0.35) / n) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a), edge = Math.min(0.5 / Math.max(1e-3, Math.abs(dx)), 0.81 / Math.max(1e-3, Math.abs(dz))) + 0.1, long = lerp(0.34, 0.62, rand()), w = 0.075
    for (const [c, k, y] of [[new THREE.Color(rim), 1.5, 0], [new THREE.Color(face), 0.85, 0.002]] as const) {
      const o = pos.length / 3
      for (const [s, r] of [[0, edge - 0.02 * k], [1, edge + long * 0.75], [-1, edge + long * 0.75], [0, edge + long + 0.02 * k]] as const) { pos.push(dx * r - dz * s * w * k, y, dz * r + dx * s * w * k); along.push(dx, dz, r - edge); col.push(c.r, c.g, c.b) }
      idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2)
    }
  }
  const g = new THREE.BufferGeometry(), u = { uT: { value: 0 } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx)
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexColors: true,
    // Das hintere Ende holt das vordere ein
    vertexShader: 'attribute vec3 aAlong; uniform float uT; varying vec3 vC; void main(){ vC = color; float go = 0.55 * (1.0 - pow(1.0 - uT, 3.0)); vec3 p = position; p.xz += aAlong.xy * (go - aAlong.z * uT * uT); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
    fragmentShader: `varying vec3 vC; ${KEEP} void main(){ gl_FragColor = vec4(keepPaint(vC), 1.0); }`,
  }))
  mesh.renderOrder = 4; mesh.frustumCulled = false
  return mesh
}
