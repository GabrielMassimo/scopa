import * as THREE from 'three'
import { keepEnv } from '../../stage/keepenv.ts'
import { FontLoader, type Font } from 'three/examples/jsm/loaders/FontLoader.js'
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import fontText from '../../assets/bodoni-900.json?raw'
import { NOISE } from './glsl.ts'

const DEPTH = 0.44, CAP = 0.7
let font: Font | null = null
const getFont = () => (font ??= new FontLoader().parse(JSON.parse(fontText) as never))
const advance = (ch: string) => (getFont().data as unknown as { glyphs: Record<string, { ha: number }> }).glyphs[ch]!.ha / 1000

/**
 * Plastischer Schriftzug, Vorderseite bei z = 0, mittig um den Ursprung, Versalhöhe CAP.
 * Merkmal aLac: 0 = Gold (Fläche und Fase), 1 = roter Lack (Tiefe).
 */
function textGeometry(text: string, segments: number): THREE.BufferGeometry {
  const raw = new TextGeometry(text, { font: getFont(), size: 1, depth: DEPTH, curveSegments: segments, bevelEnabled: true, bevelThickness: 0.045, bevelSize: 0.022, bevelOffset: -0.004, bevelSegments: 2 })
  const flat = raw.index ? raw.toNonIndexed() : raw
  const split = raw.groups[1]!.start, p = flat.getAttribute('position') as THREE.BufferAttribute, count = p.count
  // Nur die Seiten weich rechnen, die Vorderseite bleibt plan mit scharfer Kante
  const side = new THREE.BufferGeometry()
  side.setAttribute('position', new THREE.BufferAttribute((p.array as Float32Array).slice(split * 3), 3))
  const soft = toCreasedNormals(side, 0.62)
  const nor = new Float32Array(count * 3), lac = new Float32Array(count), pos = (p.array as Float32Array).slice()
  nor.set((flat.getAttribute('normal').array as Float32Array).subarray(0, split * 3)); nor.set(soft.getAttribute('normal').array as Float32Array, split * 3)
  for (let i = split; i < count; i += 3) {
    const wall = [0, 1, 2].every((k) => { const z = p.getZ(i + k); return z > -1e-4 && z < DEPTH + 1e-4 })
    if (wall) lac[i] = lac[i + 1] = lac[i + 2] = 1
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aLac', new THREE.BufferAttribute(lac, 1))
  g.computeBoundingBox()
  const b = g.boundingBox!
  g.translate(-(b.min.x + b.max.x) / 2, -CAP / 2, -DEPTH)
  g.computeBoundingSphere()
  raw.dispose(); side.dispose(); soft.dispose(); if (flat !== raw) flat.dispose()
  return g
}

/** Kleines Studio für die Spiegelungen im Gold: heller Himmel, dunkler Horizont, Lavaglut von unten */
function studio(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const s = new THREE.Scene()
  const sky = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vD; void main(){ vec3 d = normalize(vD); float y = d.y;
      vec3 c = mix(vec3(0.05, 0.03, 0.03), vec3(0.30, 0.20, 0.13), smoothstep(-0.05, 0.5, y));
      c += vec3(1.5, 1.2, 0.85) * smoothstep(0.10, 0.20, y) * smoothstep(0.52, 0.30, y);
      c += vec3(1.1, 0.26, 0.05) * smoothstep(-0.12, -0.55, y);
      float a = atan(d.x, d.z); c += vec3(2.6, 2.2, 1.7) * smoothstep(0.10, 0.03, abs(abs(a) - 0.95)) * smoothstep(-0.4, 0.0, y) * smoothstep(0.9, 0.5, y);
      c += vec3(0.25, 0.45, 1.1) * smoothstep(0.35, 0.05, abs(abs(a) - 2.2)) * smoothstep(-0.2, 0.4, y);
      gl_FragColor = vec4(c, 1.0); }`,
  }))
  s.add(sky)
  const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(s, 0.012, 0.1, 100, { size: 256 })
  pm.dispose(); sky.geometry.dispose(); (sky.material as THREE.Material).dispose()
  return t
}

export interface LetterUniforms {
  /** Glut nach dem Einschlag, 0..1 */ uHeat: { value: number }
  /** Zerfall, 0..1 */ uDis: { value: number }
  /** Lichtstreif, Stelle quer durch das Wort */ uShine: { value: number }
  /** Versatz des Buchstabens im Wort, damit der Streif durchläuft */ uX: { value: number }
  uGoldC: { value: THREE.Color }; uLacC: { value: THREE.Color }; uTime: { value: number }
}
const GOLD = new THREE.Color(1.0, 0.66, 0.24), IVORY = new THREE.Color(1.0, 0.88, 0.66), COPPER = new THREE.Color(1.0, 0.36, 0.16), RED = new THREE.Color(0.17, 0.002, 0.004), DARK = new THREE.Color(0.06, 0.004, 0.008)

function letterMaterial(env: THREE.Texture, time: { value: number }) {
  const u: LetterUniforms = { uHeat: { value: 0 }, uDis: { value: 0 }, uShine: { value: -9 }, uX: { value: 0 }, uGoldC: { value: GOLD.clone() }, uLacC: { value: RED.clone() }, uTime: time }
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.2, envMap: env, envMapIntensity: 1 })
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float aLac; varying float vLac; varying vec3 vP;`)
      // Vorderseite leicht gewölbt spiegeln lassen, sonst wäre jeder Buchstabe eine einzige Farbe
      .replace('#include <beginnormal_vertex>', `vec3 objectNormal = normal; vLac = aLac; vP = position;
        if (aLac < 0.5) objectNormal = normalize(objectNormal + vec3(position.x * 0.32, position.y * 0.62, 0.0) * step(0.9, normal.z));`)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vLac; varying vec3 vP; uniform float uHeat, uDis, uShine, uX, uTime; uniform vec3 uGoldC, uLacC;\n${NOISE}`)
      .replace('#include <map_fragment>', `
        float lEdge = 0.0;
        if (uDis > 0.0) { float n = sFbm(vP.xy * 7.0 + uX * 3.0) * 0.8 + 0.2 * sNoise(vP.xy * 26.0); float e = n - uDis * 1.08 + 0.04; if (e < 0.0) discard; lEdge = 1.0 - smoothstep(0.0, 0.11, e); }
        diffuseColor.rgb = mix(uGoldC, uLacC, vLac);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(roughness - 0.03 + 0.10 * sNoise(vP.xy * vec2(3.0, 42.0)), max(0.52, roughness), vLac);`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = mix(1.0, 0.0, vLac);`)
      // Schutz vor ungültigen Bildpunkten an hauchdünnen Dreiecken
      .replace('#include <opaque_fragment>', `outgoingLight = min(max(outgoingLight, vec3(0.0)), vec3(24.0));\n#include <opaque_fragment>`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { // Glut kühlt von oben nach unten ab, der Lichtstreif läuft schräg durchs Wort
          float n = sFbm(vP.xy * 4.5 + vec2(uX, -uTime * 0.5)), h = clamp(uHeat * 1.5 - (vP.y + 0.35) * 0.9 * (1.0 - uHeat) - n * 0.55, 0.0, 1.0);
          vec3 lava = mix(vec3(0.4, 0.02, 0.0), vec3(1.05, 0.26, 0.03), smoothstep(0.1, 0.75, h)); lava = mix(lava, vec3(1.5, 0.75, 0.2), smoothstep(0.75, 1.0, h));
          totalEmissiveRadiance += lava * h * mix(1.0, 0.45, vLac);
          float d = (vP.x + uX) + vP.y * 0.45 - uShine; totalEmissiveRadiance += vec3(1.5, 1.1, 0.5) * exp(-d * d * 60.0) * (1.0 - vLac);
          totalEmissiveRadiance += vec3(3.2, 1.1, 0.15) * lEdge;
        }`)
  }
  m.customProgramCacheKey = () => 'scopa-buchstabe'
  return { m, u }
}

export interface Letter { mesh: THREE.Mesh; u: LetterUniforms; m: THREE.MeshStandardMaterial; /** Platz im Schriftzug */ home: THREE.Vector3; scale: THREE.Vector3 }

/** Der Schriftzug SCOPA! und die Zusätze Doppia!/Tripla!. Einmal gebaut, immer wieder verwendet. */
export class Title {
  readonly group = new THREE.Group()
  readonly letters: Letter[] = []
  readonly extra: Record<'DOPPIA!' | 'TRIPLA!', Letter>
  readonly env: THREE.Texture
  constructor(renderer: THREE.WebGLRenderer, time: { value: number }, detail: number) {
    this.env = keepEnv(renderer, () => studio(renderer))
    const make = (text: string): Letter => {
      const { m, u } = letterMaterial(this.env, time), mesh = new THREE.Mesh(textGeometry(text, detail), m)
      mesh.visible = false; mesh.frustumCulled = false; this.group.add(mesh)
      return { mesh, u, m, home: new THREE.Vector3(), scale: new THREE.Vector3(1, 1, 1) }
    }
    for (const ch of 'SCOPA!') this.letters.push(make(ch))
    this.extra = { 'DOPPIA!': make('DOPPIA!'), 'TRIPLA!': make('TRIPLA!') }
  }
  /**
   * Verteilt die Buchstaben auf eine Fläche dieser Breite (Welteinheiten in der Ebene des Schriftzugs).
   * Hochformat: zwei gestaffelte Zeilen SCO / PA!, Querformat: eine Zeile.
   */
  arrange(width: number, tall: number) {
    const rows = tall > 0.5 ? ['SCO', 'PA!'] : ['SCOPA!'], stretch = tall > 0.5 ? 1.22 : 1.12, track = 0.015
    const wide = rows.map((r) => [...r].reduce((a, ch) => a + advance(ch) + track, -track))
    // Jede Zeile füllt die ganze Breite, wie auf einem alten Plakat
    const ks = wide.map((w) => width / w), k = Math.min(...ks), caps = ks.map((q) => CAP * stretch * q), gap = 0.07 * k, height = caps.reduce((a, b) => a + b, gap * (rows.length - 1))
    let n = 0, y = height / 2
    rows.forEach((row, r) => {
      const q = ks[r]!; let x = -width / 2; y -= caps[r]! / 2
      for (const ch of row) {
        const l = this.letters[n]!, w = advance(ch) * q
        l.home.set(x + w / 2, y, 0); l.scale.set(q, q * stretch, q); l.u.uX.value = l.home.x / q
        x += w + track * q; n++
      }
      y -= caps[r]! / 2 + gap
    })
    const e = width * (tall > 0.5 ? 0.62 : 0.3) / 4.4
    // Zusatz über dem Wort, im Querformat links neben der Lampe
    for (const l of Object.values(this.extra)) { l.home.set(tall > 0.5 ? 0 : -width * 0.3, height / 2 + e * 0.62, 0.05); l.scale.setScalar(e); l.u.uX.value = 0 }
    return { k, height }
  }
  /** Farben je Spieler: Gold oder Lavarot */
  tint(lava: boolean) { for (const l of [...this.letters, ...Object.values(this.extra)]) { l.u.uGoldC.value.copy(this.letters.includes(l) ? (lava ? COPPER : GOLD) : IVORY); l.u.uLacC.value.copy(lava ? DARK : RED) } }
  reset() {
    for (const l of [...this.letters, ...Object.values(this.extra)]) { l.mesh.visible = false; l.u.uHeat.value = l.u.uDis.value = 0; l.u.uShine.value = -9; l.m.envMapRotation.set(0, 0, 0); l.m.roughness = 0.2 }
  }
}
