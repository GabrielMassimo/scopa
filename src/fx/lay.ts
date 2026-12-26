import type { CardView, Pose } from '../cards/card.ts'
import { outCubic } from '../core/ease.ts'
import { reducedMotion } from '../core/util.ts'
import type { Player } from '../game/types.ts'
import type { Fx } from './context.ts'
import { panOf, toss } from './lay/motion.ts'

/** Karte auf den Tisch legen (Stufe 1): für alle Karten derselbe schlichte Wurf, höchstens 0,5 s. */
export async function layCard(fx: Fx, card: CardView, to: Pose, player: Player): Promise<void> {
  card.halt(); card.calm()
  if (reducedMotion()) {
    await card.fly(to, { dur: 0.35, arc: 0.3, ease: outCubic })
    fx.audio.play('cardLand', { pan: panOf(to.pos), gain: 0.7 })
  } else await toss(fx, card, to, player)
  card.set(to); card.calm()
}
