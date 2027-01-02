import * as THREE from 'three'
import type { PlaceId } from '../../stage/places.ts'
import type { Stage } from '../../stage/stage.ts'
import type { Fx } from '../context.ts'
import { keepEnv } from '../../stage/keepenv.ts'
import { makeCoinGeometry, makeCoinMaps, makeGold, makeGoldEnvironment, makeInk } from './coin.ts'
import { Flecks, HALF, Seven } from './coins.ts'
import { type Look, LOOKS } from './look.ts'
import { caffeArt, makeGlint, makeTicks, Poster } from './poster.ts'
import { Beam, Rings, Rose, seaArt } from './sea.ts'
import { makeSkin } from './skin.ts'
import { Title } from './title.ts'

/** An jedem Ort dasselbe: Münzen, Gold und Haut der Karte */
interface Gold {
  seven: Seven
  /** Das Netz der sieben Münzen, setup.ts zeichnet es beim Laden einmal */
  coins: THREE.InstancedMesh
  skin: ReturnType<typeof makeSkin>
}
/** Alles Teure des Settebello: einmal gebaut, danach nur noch ein- und ausgehängt */
export interface Kit extends Gold {
  look: Look
  poster: Poster
  title: Title
  glint: THREE.Mesh
  /** Kurze Schlagstriche rund um eine aufsetzende Karte */
  ticks: THREE.Mesh
  /** Nur am Hafen: Lichtkegel des Leuchtturms, Ringe, wo Münzen übers Wasser hüpfen, und die Windrose für die Scopa */
  sea: { beam: Beam; rings: Rings; rose: Rose } | null
  /** Nur im Café: Lichtflecke der Münzen auf dem Marmor */
  flecks: Flecks | null
}
const kits = new WeakMap<Stage, { gold: Gold; places: Map<PlaceId, Kit> }>()

export function kitOf(fx: Pick<Fx, 'stage' | 'world'>, place: PlaceId = fx.world.place): Kit {
  const { stage } = fx, { renderer, scene, rig, post } = stage, fresh = new THREE.Group(), low = stage.q.level === 'low'
  let own = kits.get(stage)
  const old = own?.places.get(place); if (old) return old
  if (!own) {
    const maps = makeCoinMaps(low ? 128 : 256), gold = makeGold(maps, keepEnv(renderer, () => makeGoldEnvironment(renderer))), seven = new Seven(makeCoinGeometry(low ? 48 : 96, HALF), gold, makeInk())
    // Eigenes Schattenmaterial: Das gemeinsame von three übersetzt je nach Nachbar im Bild mal so, mal so, und das erst mitten im Zug
    seven.mesh.customDepthMaterial = new THREE.MeshDepthMaterial()
    kits.set(stage, own = { gold: { seven, coins: seven.mesh, skin: makeSkin() }, places: new Map() })
    for (const t of Object.values(maps)) renderer.initTexture(t)
    fresh.add(seven.mesh, seven.edge, own.gold.skin.mesh)
  }
  const look = LOOKS[place], porto = place === 'porto', kit: Kit = { ...own.gold, look, poster: new Poster(porto ? seaArt() : caffeArt()), title: new Title(look.title), glint: makeGlint(look.glint), ticks: makeTicks(look.ticks), sea: porto ? { beam: new Beam(), rings: new Rings(), rose: new Rose() } : null, flecks: look.flecks ? new Flecks(look.flecks) : null }
  own.places.set(place, kit)
  // Vorab übersetzen, mit dem Zeichenziel der Nachbearbeitung: Sonst entstünde ein anderes Programm als im Spiel
  const target = renderer.getRenderTarget()
  fresh.add(kit.poster.group, kit.title.mesh, kit.glint, kit.ticks); if (kit.sea) fresh.add(kit.sea.beam.group, kit.sea.rings.mesh, kit.sea.rose.mesh); if (kit.flecks) fresh.add(kit.flecks.mesh)
  void kit.title.ready.then(() => renderer.initTexture(kit.title.texture))
  renderer.setRenderTarget(post.target); renderer.compile(fresh, rig.camera, scene); renderer.setRenderTarget(target)
  fresh.clear()
  return kit
}
