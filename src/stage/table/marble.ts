import * as THREE from 'three'
import { reducedMotion, type QualityLevel } from '../../core/util.ts'
import type { Stage } from '../stage.ts'
import { framing } from '../camera.ts'
import { picture } from '../salon/pictures.ts'
import { HALF, makeVeins, nearestGrid, Spread, type VeinGraph } from './veins.ts'

/** Radius der Steinplatte. Man sieht nur die hintere Kante, flach gebogen wie im Bild */
export const STONE_R = 30
/** So breit ist eine Kachel der gemalten Platte in der Welt */
const TILE = 6.6
const GRID = 128, WAVES = 4
/** Texturwert = (REACH - Abstand zum Aderrand) / SPAN, dadurch bleiben die Kanten auch vergrößert scharf */
const REACH = 0.3, SPAN = 0.37
const NOISE = `
float h2(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }`

/** Zeichnet das Adernetz einmal als Abstandsfeld: r Gold, g Haarrisse, b Weiß, a Wolken im Stein */
function bake(renderer: THREE.WebGLRenderer, g: VeinGraph, target: THREE.WebGLRenderTarget) {
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const max = { depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } as const
  const geo = new THREE.InstancedBufferGeometry(), data = new THREE.InstancedInterleavedBuffer(g.segs, 7)
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3])
  geo.setAttribute('aSeg', new THREE.InterleavedBufferAttribute(data, 4, 0)); geo.setAttribute('aWide', new THREE.InterleavedBufferAttribute(data, 3, 4))
  geo.instanceCount = g.segs.length / 7
  const lines = new THREE.ShaderMaterial({
    ...max,
    vertexShader: `attribute vec4 aSeg; attribute vec3 aWide; varying vec2 vP; varying vec4 vSeg; varying vec3 vWide;
      void main(){ vec2 d = aSeg.zw - aSeg.xy; float l = length(d); vec2 t = l > 1e-5 ? d / l : vec2(1.0, 0.0), n = vec2(-t.y, t.x);
        float pad = ${(REACH + 0.16).toFixed(3)}; vP = (aSeg.xy + aSeg.zw) * 0.5 + t * position.x * (l * 0.5 + pad) + n * position.y * pad;
        vSeg = aSeg; vWide = aWide; gl_Position = vec4(vP / ${HALF.toFixed(2)}, 0.0, 1.0); }`,
    fragmentShader: `precision highp float; varying vec2 vP; varying vec4 vSeg; varying vec3 vWide; ${NOISE}
      void main(){
        // Leichtes Verziehen macht aus geraden Strecken gewachsenen Stein
        vec2 p = vP + 0.055 * (vec2(vn(vP * 4.3), vn(vP * 4.3 + 71.0)) - 0.5) + 0.028 * (vec2(vn(vP * 13.0 + 9.0), vn(vP * 13.0 + 37.0)) - 0.5) + 0.012 * (vec2(vn(vP * 41.0), vn(vP * 41.0 + 17.0)) - 0.5);
        vec2 a = vSeg.xy, b = vSeg.zw - a, q = p - a; float t = clamp(dot(q, b) / max(dot(b, b), 1e-6), 0.0, 1.0);
        float d = length(q - b * t) - mix(vWide.x, vWide.y, t), v = clamp((${REACH.toFixed(2)} - d) / ${SPAN.toFixed(2)}, 0.0, 1.0);
        gl_FragColor = vec4(vWide.z < 0.5 ? v : 0.0, vWide.z > 0.5 && vWide.z < 1.5 ? v : 0.0, vWide.z > 1.5 ? v : 0.0, 0.0);
      }`,
  })
  const clouds = new THREE.ShaderMaterial({
    ...max, vertexShader: `varying vec2 vP; void main(){ vP = position.xy * ${HALF.toFixed(2)}; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `precision highp float; varying vec2 vP; ${NOISE}
      float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= 0.5; } return s; }
      void main(){ // Wolken in Laufrichtung der Schichten gestreckt
        vec2 q = vec2(vP.x * 0.88 - vP.y * 0.48, vP.x * 0.48 + vP.y * 0.88) * vec2(0.32, 0.8);
        float f = fbm(q + 1.7 * fbm(q * 0.8 + 3.1)); gl_FragColor = vec4(0.0, 0.0, 0.0, smoothstep(0.25, 0.8, f)); }`,
  })
  const plane = new THREE.PlaneGeometry(2, 2)
  for (const m of [new THREE.Mesh(plane, clouds), new THREE.Mesh(geo, lines)]) { m.frustumCulled = false; scene.add(m) }
  const rt = renderer.getRenderTarget(), color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha()
  renderer.setClearColor(0, 0); renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, cam)
  renderer.setRenderTarget(rt); renderer.setClearColor(color, alpha)
  for (const x of [geo, plane, lines, clouds]) x.dispose()
}
const SIZE: Record<QualityLevel, number> = { low: 1024, medium: 2048, high: 2048 }

/** Die gemalte Marmorplatte. In großen Momenten läuft Gold durch ihre Adern. */
export class Marble {
  readonly mesh: THREE.Mesh
  private spread: Spread
  private near: Int32Array
  private arrival: THREE.DataTexture
  private field: Uint16Array
  private waves = Array.from({ length: WAVES }, () => ({ value: new THREE.Vector4(0, 0, 1, 1), color: new THREE.Color() }))
  private live = false
  private u = {
    uVeins: { value: null as THREE.Texture | null }, uNoise: { value: null as THREE.Texture | null }, uArrival: { value: null as THREE.Texture | null },
    uWave: { value: this.waves.map((w) => w.value) }, uWaveColor: { value: this.waves.map((w) => w.color) }, uLive: { value: 0 }, uTime: { value: 0 },
    tStone: { value: null as THREE.Texture | null }, uEdge: { value: -2 }, uLevel: { value: 1 },
  }
  readonly ready: Promise<unknown>
  constructor(stage: Stage, noise: THREE.Texture) {
    const { renderer, q } = stage, graph = makeVeins(), size = SIZE[q.level]
    this.spread = new Spread(graph); this.near = nearestGrid(graph, GRID)
    const rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter })
    rt.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
    bake(renderer, graph, rt)
    renderer.domElement.addEventListener('webglcontextrestored', () => bake(renderer, graph, rt))
    this.field = new Uint16Array(GRID * GRID * 4).fill(THREE.DataUtils.toHalfFloat(99))
    const arr = this.arrival = new THREE.DataTexture(this.field, GRID, GRID, THREE.RGBAFormat, THREE.HalfFloatType)
    arr.magFilter = arr.minFilter = THREE.LinearFilter; arr.needsUpdate = true
    this.u.uVeins.value = rt.texture; this.u.uNoise.value = noise; this.u.uArrival.value = arr

    const stone = picture(renderer, 'marmor.webp', { repeat: true }); this.u.tStone.value = stone.tex; this.ready = stone.ready
    // Nur das sichtbare Stück der großen Scheibe
    const geo = new THREE.CircleGeometry(STONE_R, 160, Math.PI / 2 - 0.62, 1.24); geo.rotateX(-Math.PI / 2)
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0, envMapIntensity: 0.35 })
    const mesh = this.mesh = new THREE.Mesh(geo, mat)
    mesh.receiveShadow = true; mesh.renderOrder = -900; mesh.frustumCulled = false
    this.patch(mat)
  }
  layout(aspect: number) { const z = framing(aspect).edgeZ; this.mesh.position.set(0, 0, z + STONE_R); this.mesh.updateMatrixWorld(); this.u.uEdge.value = z }
  set level(v: number) { this.u.uLevel.value = v }

  private patch(mat: THREE.MeshStandardMaterial) {
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.u)
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vStone;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStone = (modelMatrix * vec4(position, 1.0)).xyz;')
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vStone; uniform sampler2D uVeins, uNoise, uArrival, tStone; uniform vec4 uWave[${WAVES}]; uniform vec3 uWaveColor[${WAVES}]; uniform float uLive, uTime, uEdge, uLevel;
          float sGold, sCrack, sEdge; vec2 sUv; vec4 sFine;`)
        .replace('#include <map_fragment>', `
          vec2 sP = vStone.xz; sUv = clamp(sP / ${(HALF * 2).toFixed(2)} + 0.5, 0.0, 1.0);
          vec4 sT = texture2D(uVeins, sUv), sBig = texture2D(uNoise, sP * 0.083 + 0.21); sFine = texture2D(uNoise, sP * 0.71);
          vec4 sGrain = texture2D(uNoise, sP * 2.3 + 0.4);
          sEdge = 0.5 * (length(dFdx(sP)) + length(dFdy(sP)));
          float fray = (sFine.g - 0.5) * 0.016 + (sGrain.g - 0.5) * 0.009, inside = 1.0 - smoothstep(5.6, 6.4, length(sP));
          sGold = ${REACH.toFixed(2)} - sT.r * ${SPAN.toFixed(2)} + fray; sCrack = ${REACH.toFixed(2)} - sT.g * ${SPAN.toFixed(2)} + fray * 0.35;
          vec3 stone = texture2D(tStone, sP / ${TILE.toFixed(2)} + vec2(0.31, 0.12)).rgb;
          // Die Adern, durch die später das Gold läuft, sind im Ruhezustand feine graubraune Striche wie im Bild
          float vein = (1.0 - smoothstep(-sEdge, sEdge + 0.010, sGold + 0.012)) * (0.25 + 0.75 * smoothstep(0.35, 0.7, sBig.r)), hair = 1.0 - smoothstep(0.0, sEdge * 1.5 + 0.004, sCrack);
          stone *= 1.0 - inside * (vein * vec3(0.20, 0.25, 0.28) + hair * 0.07 * smoothstep(0.4, 0.7, sBig.g) + 0.10 * exp(-max(sGold, 0.0) * 14.0) * sBig.g);
          // Zur Lampe links hinten heller, nach vorn und rechts satter
          vec2 toLamp = (sP - vec2(-1.9, uEdge + 0.6)) * vec2(0.8, 1.0); float fall = length(toLamp);
          stone *= mix(vec3(1.07, 1.03, 0.98), vec3(0.80, 0.74, 0.68), smoothstep(0.0, 8.5, fall));
          diffuseColor.rgb = stone;`)
        .replace('#include <opaque_fragment>', `
          { // Schimmer der Wandlampe auf der Politur und die gezeichnete Kante der Platte
            vec2 g = (sP - vec2(-1.72, uEdge + 0.42)) / vec2(0.42, 0.62); float pool = exp(-dot(g, g)); outgoingLight += vec3(0.34, 0.19, 0.055) * pool * uLevel * (0.85 + 0.3 * sFine.a);
            float rim = ${STONE_R.toFixed(1)} - length(vStone.xz - vec2(0.0, uEdge + ${STONE_R.toFixed(1)}));
            outgoingLight = mix(outgoingLight, outgoingLight * 1.22 + 0.02 * uLevel, smoothstep(0.018, 0.03, rim) * (1.0 - smoothstep(0.055, 0.075, rim)));
            outgoingLight *= mix(0.16, 1.0, smoothstep(0.006, 0.026, rim)) * mix(0.72, 1.0, smoothstep(0.07, 0.10, rim) + 1.0 - smoothstep(0.055, 0.07, rim));
          }
          if (uLive > 0.5) {
            float dusk = 0.0; vec4 way = texture2D(uArrival, sUv); vec3 glow = vec3(0.0);
            // Für das Abdunkeln weich gemittelt, sonst zeichnen sich die Grenzen zwischen den Adern als Kanten ab
            vec4 calm = way * 0.12; for (int k = 0; k < 11; k++) { float a = float(k) * 2.4; calm += texture2D(uArrival, sUv + vec2(cos(a), sin(a)) * 0.05 * sqrt((float(k) + 0.5) / 11.0)) * 0.08; }
            float flick = texture2D(uNoise, sP * 0.31 + vec2(uTime * 0.11, -uTime * 0.07)).g;
            for (int i = 0; i < ${WAVES}; i++) {
              vec4 w = uWave[i]; if (w.y <= 0.0) continue; // x Zeit 0..1, y Stärke, z Reichweite, w Tempo
              float far = way[i] / w.z; if (far > 1.25 && calm[i] / w.z > 1.25) continue;
              float age = w.x - w.w * pow(far, 1.3), rise = smoothstep(-0.012, 0.012, age); age = max(age, 0.0);
              float near = 1.0 - smoothstep(0.35, 1.15, far), end = 1.0 - smoothstep(0.62, 1.0, w.x);
              float head = rise * exp(-age * 38.0) * (0.3 + 0.7 * near), body = rise * exp(-age * 7.5) * near;
              // Am Rand bleibt flackernde Glut in den feinen Ästen zurück
              float ember = rise * exp(-age * 2.2) * smoothstep(0.25, 0.85, far) * (1.0 - smoothstep(1.0, 1.25, far)) * smoothstep(0.38, 0.66, flick) * end;
              vec3 base = uWaveColor[i], tip = mix(base, vec3(1.0, 0.9, 0.66), 0.4), coal = base * vec3(1.0, 0.42, 0.16);
              float line = 1.0 - smoothstep(-sEdge, sEdge + 0.006, sGold - 0.010 * head - 0.004 * body), hair = 1.0 - smoothstep(0.0, sEdge * 1.4 + 0.007, sCrack - 0.004 * head);
              float halo = exp(-max(min(sGold, sCrack + 0.03), 0.0) * 17.0) - 0.02;
              float core = 0.7 + 0.6 * sFine.a;
              float farS = calm[i] / w.z, ageS = w.x - w.w * pow(farS, 1.3), nearS = 1.0 - smoothstep(0.35, 1.15, farS), on = smoothstep(-0.05, 0.06, ageS); ageS = max(ageS, 0.0);
              dusk = max(dusk, inside * end * min(1.0, w.y) * on * nearS * (0.75 * exp(-ageS * 5.0) + 0.4 * exp(-ageS * 1.6)));
              glow += inside * w.y * end * (line * core * (tip * head * 1.75 + base * body * 1.25 + coal * ember * 1.5) + hair * core * (tip * head * 1.3 + base * body * 0.85 + coal * ember * 1.25) + max(halo, 0.0) * (base * (head * 0.2 + body * 0.12) + coal * ember * 0.09));
            }
            // Rund um das Gold wird der helle Stein dunkel, sonst sähe man es nicht leuchten
            outgoingLight = outgoingLight * (1.0 - 0.72 * min(1.0, dusk)) + glow;
          }
          #include <opaque_fragment>`)
    }
    mat.customProgramCacheKey = () => 'marmor'
  }

  /** Neue Welle ab einem Punkt. Sind alle Plätze belegt, weicht die am weitesten abgeklungene. */
  start(at: THREE.Vector3, power: number, dur: number, color: THREE.ColorRepresentation) {
    if (power <= 0) return
    let k = 0
    this.waves.forEach((w, i) => { const now = this.waves[k]!.value; if (w.value.y <= 0 ? now.y > 0 : now.y > 0 && w.value.x > now.x) k = i })
    const s = this.spread; s.run(at.x, at.z)
    for (let i = 0; i < GRID * GRID; i++) this.field[i * 4 + k] = THREE.DataUtils.toHalfFloat(Math.min(90, s.dist[this.near[i]!]!))
    this.arrival.needsUpdate = true
    const w = this.waves[k]!, p = Math.min(1.2, power), calm = reducedMotion()
    w.color.set(color); const m = Math.max(w.color.r, w.color.g, w.color.b, 1e-3); w.color.multiplyScalar(1 / m)
    // Bei „Bewegung reduzieren" glimmt alles gemeinsam sanft auf statt zu laufen
    w.value.set(0, calm ? 0.3 * p : 0.38 + 0.52 * p, 2.2 + 9.5 * p * p, calm ? 0.02 : 0.42)
    this.lives[k] = Math.max(0.2, dur); this.live = true; this.u.uLive.value = 1
  }
  private lives = new Float32Array(WAVES).fill(1)
  update(dt: number, time: number) {
    this.u.uTime.value = time % 200
    if (!this.live) return
    let on = false
    this.waves.forEach((w, i) => { if (w.value.y <= 0) return; w.value.x += dt / this.lives[i]!; if (w.value.x >= 1) w.value.y = 0; else on = true })
    this.live = on; this.u.uLive.value = on ? 1 : 0
  }
}
