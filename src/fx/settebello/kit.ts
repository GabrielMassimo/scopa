import * as THREE from 'three'
import type { Stage } from '../../stage/stage.ts'
import type { Fx } from '../context.ts'
import { keepEnv } from '../../stage/keepenv.ts'
import { makeCoinGeometry, makeCoinMaps, makeGold, makeGoldEnvironment } from './coin.ts'
import { makeGlints, makeRays, makeSkin, makeTrail } from './light.ts'
import { COINS } from './places.ts'
import { Rain } from './rain.ts'

/** Alles Teure des Settebello: einmal gebaut, danach nur noch ein- und ausgehängt */
export interface Kit {
  coins: THREE.InstancedMesh
  glow: THREE.InstancedBufferAttribute
  skin: ReturnType<typeof makeSkin>
  rays: ReturnType<typeof makeRays>
  trail: ReturnType<typeof makeTrail>
  glints: ReturnType<typeof makeGlints>
  rain: Rain
}
/** Halbe Dicke einer Münze, Halbmesser = 1 */
export const HALF = 0.15
const kits = new WeakMap<Stage, Kit>()

export function kitOf(fx: Fx): Kit {
  const { stage } = fx, old = kits.get(stage)
  if (old) return old
  const maps = makeCoinMaps(stage.q.level === 'low' ? 128 : 256), gold = makeGold(maps, keepEnv(stage.renderer, () => makeGoldEnvironment(stage.renderer)))
  const fine = makeCoinGeometry(stage.q.level === 'low' ? 48 : 96, HALF, true), glow = new THREE.InstancedBufferAttribute(new Float32Array(COINS), 1)
  glow.setUsage(THREE.DynamicDrawUsage); fine.setAttribute('aGlow', glow)
  const coins = new THREE.InstancedMesh(fine, gold, COINS)
  coins.instanceMatrix.setUsage(THREE.DynamicDrawUsage); coins.frustumCulled = false; coins.castShadow = coins.receiveShadow = true
  const kit: Kit = { coins, glow, skin: makeSkin(), rays: makeRays(), trail: makeTrail(), glints: makeGlints(), rain: new Rain(makeCoinGeometry(20, HALF, false), gold) }
  // Eigenes Schattenmaterial: Das gemeinsame von three übersetzt je nach Nachbar im Bild mal so, mal so, und das erst mitten im Zug
  coins.customDepthMaterial = kit.rain.mesh.customDepthMaterial = new THREE.MeshDepthMaterial()
  kits.set(stage, kit)
  // Vorab übersetzen, mit dem Zeichenziel der Nachbearbeitung: Sonst entstünde ein anderes Programm als im Spiel
  const { renderer, scene, rig, post } = stage, all = new THREE.Group(), target = renderer.getRenderTarget()
  all.add(coins, kit.skin.mesh, kit.skin.back, kit.rays.mesh, kit.trail.mesh, kit.glints.mesh, kit.rain.mesh)
  for (const t of Object.values(maps)) renderer.initTexture(t)
  renderer.setRenderTarget(post.target); renderer.compile(all, rig.camera, scene); renderer.setRenderTarget(target)
  all.clear()
  return kit
}
