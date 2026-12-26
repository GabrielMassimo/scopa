import * as THREE from 'three'
import type { Stage } from '../../stage/stage.ts'
import type { Fx } from '../context.ts'
import { keepEnv } from '../../stage/keepenv.ts'
import { makeCoinGeometry, makeCoinMaps, makeGold, makeGoldEnvironment, makeInk } from './coin.ts'
import { HALF, Seven } from './coins.ts'
import { makeGlint, makeTicks, Poster } from './poster.ts'
import { makeSkin } from './skin.ts'
import { Title } from './title.ts'

/** Alles Teure des Settebello: einmal gebaut, danach nur noch ein- und ausgehängt */
export interface Kit {
  seven: Seven
  /** Das Netz der sieben Münzen, setup.ts zeichnet es beim Laden einmal */
  coins: THREE.InstancedMesh
  skin: ReturnType<typeof makeSkin>
  poster: Poster
  title: Title
  glint: THREE.Mesh
  /** Kurze Schlagstriche rund um eine aufsetzende Karte */
  ticks: THREE.Mesh
}
const kits = new WeakMap<Stage, Kit>()

export function kitOf(fx: Pick<Fx, 'stage'>): Kit {
  const { stage } = fx, old = kits.get(stage)
  if (old) return old
  const low = stage.q.level === 'low', maps = makeCoinMaps(low ? 128 : 256), gold = makeGold(maps, keepEnv(stage.renderer, () => makeGoldEnvironment(stage.renderer)))
  const seven = new Seven(makeCoinGeometry(low ? 48 : 96, HALF), gold, makeInk()), kit: Kit = { seven, coins: seven.mesh, skin: makeSkin(), poster: new Poster(), title: new Title(), glint: makeGlint(), ticks: makeTicks() }
  // Eigenes Schattenmaterial: Das gemeinsame von three übersetzt je nach Nachbar im Bild mal so, mal so, und das erst mitten im Zug
  seven.mesh.customDepthMaterial = new THREE.MeshDepthMaterial()
  kits.set(stage, kit)
  // Vorab übersetzen, mit dem Zeichenziel der Nachbearbeitung: Sonst entstünde ein anderes Programm als im Spiel
  const { renderer, scene, rig, post } = stage, all = new THREE.Group(), target = renderer.getRenderTarget()
  all.add(seven.mesh, seven.edge, kit.skin.mesh, kit.poster.group, kit.title.mesh, kit.glint, kit.ticks)
  for (const t of Object.values(maps)) renderer.initTexture(t)
  void kit.title.ready.then(() => renderer.initTexture(kit.title.texture))
  renderer.setRenderTarget(post.target); renderer.compile(all, rig.camera, scene); renderer.setRenderTarget(target)
  all.clear()
  return kit
}
