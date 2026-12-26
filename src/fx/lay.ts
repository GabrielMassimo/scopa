import { outCubic } from '../core/ease.ts'
import { reducedMotion } from '../core/util.ts'
import type { CardView, Pose } from '../cards/card.ts'
import { rankOf, suitOf, type Player } from '../game/types.ts'
import type { Fx } from './context.ts'
import { ACES } from './lay/aces.ts'
import { FIGURES } from './lay/figures.ts'
import { warm } from './lay/kit.ts'
import { panOf } from './lay/motion.ts'
import { NUMBERS } from './lay/suits.ts'

/**
 * Karte auf den Tisch legen (Stufe 1 und 2). Endet, wenn die Karte ruht, Funken und Pfützen klingen nach.
 * Zahlenkarten je Farbe eigen (Wert = Wucht), Donna tanzt, Cavallo galoppiert, Re schreitet, Asse rufen ihr Zeichen.
 */
export async function layCard(fx: Fx, card: CardView, to: Pose, player: Player): Promise<void> {
  const suit = suitOf(card.id), rank = rankOf(card.id)
  warm(fx)
  card.halt(); card.calm()
  if (reducedMotion()) {
    fx.audio.play('cardSlide', { pan: panOf(to.pos) })
    await card.fly(to, { dur: 0.35, arc: 0.5, ease: outCubic })
    fx.audio.play('cardLand', { pan: panOf(to.pos), gain: 0.7 })
  } else {
    fx.audio.play('cardFlick', { pan: panOf(card.root.position), rate: player === 0 ? 1 : 0.94 })
    if (rank === 1) await ACES[suit](fx, card, to)
    else if (rank >= 8) await FIGURES[rank as 8 | 9 | 10](fx, card, to, suit, player)
    else await NUMBERS[suit](fx, card, to, (rank - 2) / 5)
  }
  card.halt(); card.set(to); card.calm()
}
