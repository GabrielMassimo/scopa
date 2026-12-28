import * as THREE from 'three'
import { reducedMotion } from '../../core/util.ts'
import { framing, STONE_R } from '../camera.ts'
import { picture, VALUE_NOISE } from '../salon/pictures.ts'
import type { Stage } from '../stage.ts'

/** Das Bild zeigt fünf gleich breite Planken nebeneinander und läuft nach unten und oben nahtlos weiter */
const COUNT = 5, WIDE = 1.32, LONG = 6.6
const WAVES = 4

/** Tischplatte aus alten Bootsplanken. In großen Momenten läuft Licht durch ihre Fugen, als stünde das Meer darunter. */
export class Planks {
  readonly mesh: THREE.Mesh
  readonly ready: Promise<unknown>
  private waves = Array.from({ length: WAVES }, () => ({ value: new THREE.Vector4(0, 0, 1, 1), at: new THREE.Vector2(), color: new THREE.Color(), life: 1 }))
  private live = false
  private u = {
    tPlank: { value: null as THREE.Texture | null }, uEdge: { value: -2 }, uLevel: { value: 1 }, uTime: { value: 0 }, uLive: { value: 0 },
    uWave: { value: this.waves.map((w) => w.value) }, uWaveAt: { value: this.waves.map((w) => w.at) }, uWaveColor: { value: this.waves.map((w) => w.color) },
  }
  constructor(stage: Stage) {
    const pic = picture(stage.renderer, 'porto/planken.webp', { repeat: true, must: true }); this.u.tPlank.value = pic.tex; this.ready = pic.ready
    const geo = new THREE.CircleGeometry(STONE_R, 160, Math.PI / 2 - 0.62, 1.24); geo.rotateX(-Math.PI / 2)
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0, envMapIntensity: 0.3 })
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.receiveShadow = true; this.mesh.renderOrder = -900; this.mesh.frustumCulled = false; this.mesh.name = 'planken'
    this.patch(mat)
  }
  layout(aspect: number) { const z = framing(aspect).edgeZ; this.mesh.position.set(0, 0, z + STONE_R); this.mesh.updateMatrixWorld(); this.u.uEdge.value = z }

  private patch(mat: THREE.MeshStandardMaterial) {
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.u)
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTop;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTop = (modelMatrix * vec4(position, 1.0)).xyz;')
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vTop; uniform sampler2D tPlank; uniform vec4 uWave[${WAVES}]; uniform vec2 uWaveAt[${WAVES}]; uniform vec3 uWaveColor[${WAVES}]; uniform float uEdge, uLevel, uTime, uLive; ${VALUE_NOISE}
          float pSeam, pBare, pAA; vec2 pP;`)
        .replace('#include <map_fragment>', `
          pP = vTop.xz; float pW = pP.x / ${WIDE.toFixed(2)} + 0.5, pK = floor(pW), pF = pW - pK; pAA = 0.5 * (length(dFdx(pP)) + length(dFdy(pP)));
          // Jede Planke nimmt sich ein anderes Brett aus dem Bild, verschoben und mal gespiegelt: So wiederholt sich nichts
          float pH = sHash(vec2(pK, 3.0)), pPick = mod(pK * 2.0 + floor(pK / 5.0), ${COUNT.toFixed(1)}), pFlip = step(0.5, sHash(vec2(pK, 9.0)));
          vec2 pUv = vec2((pPick + mix(pF, 1.0 - pF, pFlip)) / ${COUNT.toFixed(1)}, -pP.y / ${LONG.toFixed(2)} + pH), pDx = vec2(dFdx(pP.x) / ${(WIDE * COUNT).toFixed(2)}, -dFdx(pP.y) / ${LONG.toFixed(2)}), pDy = vec2(dFdy(pP.x) / ${(WIDE * COUNT).toFixed(2)}, -dFdy(pP.y) / ${LONG.toFixed(2)});
          vec3 plank = textureGrad(tPlank, pUv, pDx, pDy).rgb;
          float fray = (sNoise(vec2(pK * 7.0 + step(0.5, pF) * 3.0, pP.y * 3.1)) - 0.5) * 0.030 + (sNoise(vec2(pK + 5.0, pP.y * 11.0)) - 0.5) * 0.012;
          pSeam = min(pF, 1.0 - pF) * ${WIDE.toFixed(2)} - 0.014 - max(fray, -0.008);
          // Wo die Farbe ab ist, schaut Holz heraus: dort glimmt es später mit
          pBare = smoothstep(0.02, 0.16, plank.r - plank.b);
          plank *= vec3(0.70, 0.78, 0.80) * (0.95 + 0.10 * sHash(vec2(pK, 5.0)));
          plank *= mix(0.55, 1.0, smoothstep(0.0, 0.035, pSeam)) * mix(0.86, 1.0, smoothstep(0.02, 0.11, pSeam));
          plank = mix(vec3(0.012, 0.010, 0.010), plank, smoothstep(-pAA, pAA, pSeam));
          vec2 toLamp = (pP - vec2(-1.9, uEdge + 0.6)) * vec2(0.8, 1.0); plank *= mix(vec3(1.10, 1.03, 0.92), vec3(0.78, 0.82, 0.88), smoothstep(0.0, 8.5, length(toLamp)));
          diffuseColor.rgb = plank;`)
        .replace('#include <opaque_fragment>', `
          { // Laternenschein auf der Farbe und die gezeichnete Kante
            vec2 g = (pP - vec2(-1.72, uEdge + 0.42)) / vec2(0.42, 0.62); outgoingLight += vec3(0.30, 0.17, 0.05) * exp(-dot(g, g)) * uLevel * (0.8 + 0.4 * sNoise(pP * vec2(9.0, 2.0)));
            float rim = ${STONE_R.toFixed(1)} - length(vTop.xz - vec2(0.0, uEdge + ${STONE_R.toFixed(1)})) - 0.012 * (sHash(vec2(pK, 21.0)) - 0.3);
            outgoingLight = mix(outgoingLight, outgoingLight * 1.22 + 0.02 * uLevel, smoothstep(0.018, 0.03, rim) * (1.0 - smoothstep(0.055, 0.075, rim)));
            outgoingLight *= mix(0.14, 1.0, smoothstep(0.006, 0.026, rim)) * mix(0.70, 1.0, smoothstep(0.07, 0.10, rim) + 1.0 - smoothstep(0.055, 0.07, rim));
          }
          if (uLive > 0.5) {
            float dusk = 0.0; vec3 shine = vec3(0.0);
            // Wasser unter dem Tisch: helle, wandernde Netze wie auf dem Grund eines Hafenbeckens
            float ripple = 1.0 - abs(2.0 * sNoise(vec2(pP.x * 2.2 + uTime * 0.5, pP.y * 1.5 - uTime * 1.2)) - 1.0), glitter = 0.55 + 0.9 * ripple * ripple;
            for (int i = 0; i < ${WAVES}; i++) {
              vec4 w = uWave[i]; if (w.y <= 0.0) continue; // x Zeit 0..1, y Stärke, z Reichweite, w Tempo
              vec2 d = abs(pP - uWaveAt[i]); d.x = max(d.x - 0.4, 0.0);
              // Quer zu den Planken geht es zäh, die Fugen entlang schnell
              float far = (d.y * 0.62 + d.x * 1.25 + 0.25 * length(d)) / w.z; if (far > 1.3) continue;
              float age = w.x - w.w * pow(far, 1.25), rise = smoothstep(-0.012, 0.012, age); age = max(age, 0.0);
              float near = 1.0 - smoothstep(0.45, 1.25, far), end = 1.0 - smoothstep(0.62, 1.0, w.x), head = rise * exp(-age * 30.0) * (0.35 + 0.65 * near), body = rise * exp(-age * 5.0) * near;
              vec3 base = uWaveColor[i], tip = mix(base, vec3(0.92, 1.0, 0.95), 0.5);
              float line = 1.0 - smoothstep(-pAA, pAA + 0.006, pSeam - 0.030 * head - 0.012 * body), halo = exp(-max(pSeam, 0.0) * 9.0), bare = pBare * smoothstep(0.35, 0.8, ripple);
              shine += w.y * end * (line * glitter * (tip * head * 1.9 + base * body * 1.45) + halo * glitter * base * (head * 0.30 + body * 0.20) + bare * base * (head * 0.35 + body * 0.16));
              dusk = max(dusk, end * min(1.0, w.y) * smoothstep(-0.05, 0.06, w.x - w.w * pow(far, 1.25)) * near * (0.72 * exp(-age * 4.0) + 0.34 * exp(-age * 1.4)));
            }
            outgoingLight = outgoingLight * (1.0 - 0.70 * min(1.0, dusk)) + shine;
          }
          #include <opaque_fragment>`)
    }
    mat.customProgramCacheKey = () => 'planken'
  }
  /** Neue Welle ab einem Punkt. Sind alle Plätze belegt, weicht die am weitesten abgeklungene. */
  start(at: THREE.Vector3, power: number, dur: number, color: THREE.ColorRepresentation) {
    if (power <= 0) return
    let k = 0
    this.waves.forEach((w, i) => { const now = this.waves[k]!.value; if (w.value.y <= 0 ? now.y > 0 : now.y > 0 && w.value.x > now.x) k = i })
    const w = this.waves[k]!, p = Math.min(1.2, power), calm = reducedMotion()
    w.at.set(at.x, at.z); w.color.set(color); w.color.multiplyScalar(1 / Math.max(w.color.r, w.color.g, w.color.b, 1e-3)); w.life = Math.max(0.2, dur)
    w.value.set(0, calm ? 0.3 * p : 0.42 + 0.58 * p, 1.7 + 4.6 * p * p, calm ? 0.02 : 0.42); this.live = true; this.u.uLive.value = 1
  }
  update(dt: number, time: number, level: number) {
    this.u.uTime.value = time % 200; this.u.uLevel.value = level
    if (!this.live) return
    let on = false
    for (const w of this.waves) { if (w.value.y <= 0) continue; w.value.x += dt / w.life; if (w.value.x >= 1) w.value.y = 0; else on = true }
    this.live = on; this.u.uLive.value = on ? 1 : 0
  }
}
