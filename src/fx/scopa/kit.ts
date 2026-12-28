import * as THREE from 'three'
import type { PlaceId } from '../../stage/places.ts'
import type { Fx } from '../context.ts'
import { Crack } from './cracks.ts'
import { Debris } from './debris.ts'
import { Title } from './letters.ts'
import { type Look, LOOKS } from './look.ts'
import type { Extra } from './staging.ts'
import { Star } from './star.ts'
import { Wisp } from './wisp.ts'

/** Alles, was die Scopa an einem Ort braucht. Einmal gebaut, liegt unsichtbar in der Szene und wird immer wieder verwendet. */
export class Kit {
  readonly root = new THREE.Group()
  readonly look: Look
  readonly title: Title
  readonly star: Star
  readonly crack: Crack
  /** Je Buchstabe ein kleiner Riss */
  readonly small: Crack[]
  readonly wisp: Wisp
  readonly debris: Debris
  /** Was es nur an diesem Ort gibt */
  readonly extra: Extra
  constructor(fx: Fx, look: Look) {
    this.look = look; this.title = new Title(look.sign); this.star = new Star(look.star); this.crack = new Crack(look.crack.big(), look.crack.paint)
    const web = look.crack.small(); this.small = Array.from({ length: 5 }, () => new Crack(web, look.crack.paint))
    this.wisp = new Wisp(look.smoke); this.debris = new Debris(Math.round(70 + 110 * fx.stage.q.particles), look.art); this.extra = look.extra(this.debris)
    this.root.add(this.wisp.group, this.star.group, this.crack.mesh, ...this.small.map((c) => c.mesh), this.title.group, this.debris.mesh, this.extra.group)
    // Asche darf noch rieseln, wenn das Spiel schon weitergeht
    fx.clock.onTick((dt) => { this.debris.tick(dt); this.extra.tick(dt) })
  }
  reset() { this.title.reset(); this.star.hide(); this.crack.reset(); for (const c of this.small) c.reset(); this.wisp.group.visible = false; this.extra.reset() }
}

const kits = new Map<PlaceId, Kit>()
/** Beim Ortswechsel: Was vom alten Ort noch fällt, bleibt nicht über dem neuen Tisch hängen */
export const showKit = (place: PlaceId) => { for (const [p, k] of kits) k.root.visible = p === place }
let home: Fx['stage'] | null = null
/** Je Ort ein Satz, gebaut beim ersten Mal */
export function getKit(fx: Fx, place: PlaceId = fx.world.place): Kit {
  if (home !== fx.stage) { kits.clear(); home = fx.stage }
  const old = kits.get(place); if (old) return old
  const kit = new Kit(fx, LOOKS[place]); kits.set(place, kit)
  fx.stage.scene.add(kit.root)
  // Programme so übersetzen, wie sie später gebraucht werden: Der Bildlauf zeichnet in einen Puffer, nicht direkt auf die Fläche
  const r = fx.stage.renderer, before = r.getRenderTarget(), rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }), hidden: THREE.Object3D[] = []
  kit.root.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true } })
  r.setRenderTarget(rt); r.compile(kit.root, fx.stage.rig.camera, fx.stage.scene); r.setRenderTarget(before); rt.dispose()
  for (const o of hidden) o.visible = false
  return kit
}
