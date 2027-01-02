import * as THREE from 'three'
import type { QualityLevel } from '../../core/util.ts'
import type { Stage } from '../stage.ts'
import { framing, STONE_R } from '../camera.ts'
import { picture } from '../salon/pictures.ts'
import { HALF, makeVeins } from './veins.ts'

/** So breit ist eine Kachel der gemalten Platte in der Welt */
const TILE = 6.6
/** Texturwert = (REACH - Abstand zum Aderrand) / SPAN, dadurch bleiben die Kanten auch vergrößert scharf */
const REACH = 0.3, SPAN = 0.37
const NOISE = `
float h2(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }`

/** Zeichnet das Adernetz einmal als Abstandsfeld: r Adern, g Haarrisse */
function bake(renderer: THREE.WebGLRenderer, segs: Float32Array, target: THREE.WebGLRenderTarget) {
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const geo = new THREE.InstancedBufferGeometry(), data = new THREE.InstancedInterleavedBuffer(segs, 7)
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3])
  geo.setAttribute('aSeg', new THREE.InterleavedBufferAttribute(data, 4, 0)); geo.setAttribute('aWide', new THREE.InterleavedBufferAttribute(data, 3, 4))
  geo.instanceCount = segs.length / 7
  const lines = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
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
        gl_FragColor = vWide.z < 0.5 ? vec4(v, 0.0, 0.0, 0.0) : vec4(0.0, v, 0.0, 0.0);
      }`,
  })
  const mesh = new THREE.Mesh(geo, lines); mesh.frustumCulled = false; scene.add(mesh)
  const rt = renderer.getRenderTarget(), color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha()
  renderer.setClearColor(0, 0); renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, cam)
  renderer.setRenderTarget(rt); renderer.setClearColor(color, alpha)
  geo.dispose(); lines.dispose()
}
const SIZE: Record<QualityLevel, number> = { low: 1024, medium: 2048, high: 2048 }

/** Die gemalte Marmorplatte mit ihren feinen graubraunen Adern. */
export class Marble {
  readonly mesh: THREE.Mesh
  private u = {
    uVeins: { value: null as THREE.Texture | null }, uNoise: { value: null as THREE.Texture | null },
    tStone: { value: null as THREE.Texture | null }, uEdge: { value: -2 }, uLevel: { value: 1 },
  }
  readonly ready: Promise<unknown>
  constructor(stage: Stage, noise: THREE.Texture) {
    const { renderer, q } = stage, veins = makeVeins(), size = SIZE[q.level]
    const rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter })
    rt.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
    bake(renderer, veins, rt)
    renderer.domElement.addEventListener('webglcontextrestored', () => bake(renderer, veins, rt))
    this.u.uVeins.value = rt.texture; this.u.uNoise.value = noise

    const stone = picture(renderer, 'marmor.webp', { repeat: true, must: true }); this.u.tStone.value = stone.tex; this.ready = stone.ready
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
          varying vec3 vStone; uniform sampler2D uVeins, uNoise, tStone; uniform float uEdge, uLevel; vec4 sFine;`)
        .replace('#include <map_fragment>', `
          vec2 sP = vStone.xz, sUv = clamp(sP / ${(HALF * 2).toFixed(2)} + 0.5, 0.0, 1.0);
          vec4 sT = texture2D(uVeins, sUv), sBig = texture2D(uNoise, sP * 0.083 + 0.21); sFine = texture2D(uNoise, sP * 0.71);
          vec4 sGrain = texture2D(uNoise, sP * 2.3 + 0.4);
          float sEdge = 0.5 * (length(dFdx(sP)) + length(dFdy(sP)));
          float fray = (sFine.g - 0.5) * 0.016 + (sGrain.g - 0.5) * 0.009, inside = 1.0 - smoothstep(5.6, 6.4, length(sP));
          float sVein = ${REACH.toFixed(2)} - sT.r * ${SPAN.toFixed(2)} + fray, sCrack = ${REACH.toFixed(2)} - sT.g * ${SPAN.toFixed(2)} + fray * 0.35;
          vec3 stone = texture2D(tStone, sP / ${TILE.toFixed(2)} + vec2(0.31, 0.12)).rgb;
          // Die Adern sind feine graubraune Striche wie im Bild
          float vein = (1.0 - smoothstep(-sEdge, sEdge + 0.010, sVein + 0.012)) * (0.25 + 0.75 * smoothstep(0.35, 0.7, sBig.r)), hair = 1.0 - smoothstep(0.0, sEdge * 1.5 + 0.004, sCrack);
          stone *= 1.0 - inside * (vein * vec3(0.20, 0.25, 0.28) + hair * 0.07 * smoothstep(0.4, 0.7, sBig.g) + 0.10 * exp(-max(sVein, 0.0) * 14.0) * sBig.g);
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
          #include <opaque_fragment>`)
    }
    mat.customProgramCacheKey = () => 'marmor'
  }
}
