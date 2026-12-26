import './count.css'
import { pose } from '../cards/card.ts'
import { rest } from '../cards/layout.ts'
import { reducedMotion } from '../core/util.ts'
import type { HandScore, ScoreLine } from '../game/types.ts'
import type { Fx } from '../fx/context.ts'
import { type Act, carte, foldBalance, napola, ori, primiera, reBello, resetActs, scope, settebello, stripTag } from './acts.ts'
import { BOTH, DUSK, Kit, LIT, sideOf } from './kit.ts'
import { releaseLetters } from './letters.ts'
import { NIGHT, PETROL, VELVET, WINE } from './paint.ts'
import { releaseProps } from './props.ts'
import { matchWinner, result, standing } from './result.ts'

export interface CountInfo {
  score: HandScore
  /** Spielstand vor und nach dieser Handrunde */
  before: [number, number]
  after: [number, number]
  target: number
  names: [string, string]
  /** Was der Spieler überspringen will: 0 nichts, 1 die laufende Nummer, 2 alles bis zum Endstand */
  skip: { level: 0 | 1 | 2 }
}
const ACTS: Record<ScoreLine['key'], Act> = { carte, ori, settebello, primiera, scope, napola, reBello }

/** Die Auszählung (Stufe 5): Nummer für Nummer mit den gewonnenen Karten, danach der Punktestand. */
export async function countShow(fx: Fx, info: CountInfo): Promise<void> {
  const k = new Kit(fx, info), order = fx.cards
  // Bei neuem Bildformat ordnet die Regie alle Karten in die Stapel, danach stellt die Show ihr Bild wieder her
  let first = true
  const off = fx.stage.onResize(() => { if (first) { first = false; return } k.resized() })
  for (const c of order) if (c.root.position.y > -10) k.seen.add(c)
  try {
    fx.audio.music('spannung')
    if (reducedMotion()) await calmShow(k)
    else {
      fx.world.mood(DUSK, 0.7); void k.names(1, 0.5)
      for (const line of info.score.lines) {
        if (k.gate()) break
        // Eine Runde ohne Scopa braucht keinen eigenen Auftritt, das Protokoll zeigt sie ohnehin
        if (line.key === 'scope' && !line.cards[0].length && !line.cards[1].length) continue
        await ACTS[line.key](k, line)
      }
      k.gate(); k.easeRush(4.5); k.fillPoints(info.score.total); foldBalance(k); fx.world.mood(DUSK, 0.3)
      await result(k)
    }
    k.settle()
    await k.drain()
  } finally {
    off(); resetActs()
    for (const c of order) stripTag(c)
    k.dispose(matchWinner(info.after, info.target) !== null); releaseLetters(); releaseProps()
    fx.audio.music('tisch')
  }
}

const TITLES: Record<ScoreLine['key'], [string, string, string]> = {
  carte: ['Carte', 'Mehr Karten', PETROL], ori: ['Ori', 'Mehr Münzen', NIGHT], settebello: ['Settebello', 'Die goldene Sieben', WINE], primiera: ['Primiera', 'Beste Karte je Farbe', VELVET],
  scope: ['Scope', 'Jede Scopa ein Punkt', PETROL], napola: ['Napola', 'Ori in Folge ab dem Ass', NIGHT], reBello: ['Re Bello', 'Der König der Ori', NIGHT],
}
/** Ruhige Fassung ohne Bewegung: Schild für Schild, Karten liegen einfach da */
async function calmShow(k: Kit) {
  const { info, fx, wide } = k, unit = k.board.px(k.board.ground(k.w / 2, k.h * 0.6)), mid = k.board.ground(k.w / 2, (k.ui.top + k.ui.foot) / 2 + 8).z, half = (wide ? 190 : k.w * 0.25) / unit
  const lay = (l: ScoreLine) => BOTH.forEach((p) => {
    const cards = k.cardsOf(l.cards[p]), n = cards.length, per = n === 2 || n === 4 ? 2 : 3, x = half * sideOf(p), pile = l.key === 'carte'
    cards.forEach((c, i) => { c.u.uTone.value = LIT * 0.8; const col = i % per, row = Math.floor(i / per); k.put(c, pile ? pose(x, rest + i * 0.016, mid, { scale: 1 }) : n === 1 ? pose(x, rest, mid, { scale: 1.1 }) : pose(x + (col - (per - 1) / 2) * 0.62, rest + i * 0.002, mid + (row - (Math.ceil(n / per) - 1) / 2) * 1.02, { scale: 0.58 })) })
  })
  fx.world.mood(0.6, 0.01); void k.names(1, 0.01)
  const skipOr = async (sec: number) => { for (let t = 0; t < sec && !k.fast; t += 0.05) await k.wait(0.05) }
  for (const l of info.score.lines) {
    if (k.gate()) break
    k.parkAll(); lay(l)
    void k.announce(...TITLES[l.key]); k.numbers(l.value)
    await skipOr(0.8)
    const paid = BOTH.filter((p) => l.points[p]), who = paid.length === 1 ? paid[0]! : null
    k.say(paid.length > 1 ? paid.map((p) => `*${l.points[p]}* für ${k.whom(p)}`).join(', ') : who !== null ? k.pointText(who, l.points[who]) : 'Kein Punkt', who); k.mind(who)
    k.fillPoints([k.points[0] + l.points[0], k.points[1] + l.points[1]]); k.sfx('countTick')
    await skipOr(1.2)
  }
  k.easeRush(3); k.parkAll(); k.fillPoints(info.score.total)
  void k.announce('Punti', `Spielstand, Ziel sind *${info.target}* Punkte`, PETROL); k.numbers(info.before)
  await k.wait(0.8)
  k.numbers(info.after); const s = standing(k); k.say(s.text, s.who); k.mind(s.who); k.sfx('countWin', { gain: 0.6 })
  k.settle(); await k.wait(1.4)
}
