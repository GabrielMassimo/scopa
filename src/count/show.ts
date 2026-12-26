import './count.css'
import { pose } from '../cards/card.ts'
import { rest } from '../cards/layout.ts'
import { reducedMotion } from '../core/util.ts'
import type { HandScore, ScoreLine } from '../game/types.ts'
import type { Fx } from '../fx/context.ts'
import { type Act, anyLine, carte, liftBalance, napola, ori, primiera, reBello, resetActs, scope, settebello, stripTag } from './acts.ts'
import { BOTH, Kit, sideOf } from './kit.ts'
import { releaseLetters } from './letters.ts'
import { releaseProps } from './props.ts'
import { result, standing } from './result.ts'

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
const ACTS: Partial<Record<string, Act>> = { carte, ori, settebello, primiera, scope, napola, reBello }

/** Die Auszählung (Stufe 6): Nummer für Nummer mit den gewonnenen Karten, danach der Punktestand. */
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
      for (const line of info.score.lines) {
        if (k.gate()) break
        // Eine Runde ohne Scopa braucht keinen eigenen Auftritt, das Protokoll zeigt sie ohnehin
        if (line.key === 'scope' && !line.cards[0].length && !line.cards[1].length) continue
        await (ACTS[line.key] ?? anyLine)(k, line)
      }
      k.gate(); k.easeRush(4.5); k.fillPoints(info.score.total); liftBalance(k)
      await result(k)
    }
    k.settle()
    await k.drain()
  } finally {
    off(); resetActs()
    for (const c of order) stripTag(c)
    k.dispose(); releaseLetters(); releaseProps()
    fx.audio.music('tisch')
  }
}

const TITLES: Record<string, [string, string]> = {
  carte: ['CARTE', 'Mehr Karten'], ori: ['ORI', 'Mehr Münzen'], settebello: ['SETTEBELLO', 'Die goldene Sieben'], primiera: ['PRIMIERA', 'Beste Karte je Farbe'],
  scope: ['SCOPE', 'Jede Scopa ein Punkt'], napola: ['NAPOLA', 'Ori in Folge ab dem Ass'], reBello: ['RE BELLO', 'Der König der Ori'],
}
/** Ruhige Fassung ohne Bewegung: Tafel für Tafel, Karten liegen einfach da */
async function calmShow(k: Kit) {
  const { info, fx } = k, wide = k.wide
  const lay = (l: ScoreLine) => BOTH.forEach((p) => {
    const cards = k.cardsOf(l.cards[p]), n = cards.length, per = n === 2 || n === 4 ? 2 : 3, X = (wide ? 2.2 : 1.1) * sideOf(p), pile = l.key === 'carte'
    cards.forEach((c, i) => { const col = i % per, row = Math.floor(i / per); k.put(c, pile ? pose(X, rest + i * 0.016, 0, { scale: 0.95 }) : n === 1 ? pose(X, rest, 0, { scale: 1.1 }) : pose(X + (col - (per - 1) / 2) * 0.62, rest + i * 0.002, (row - (Math.ceil(n / per) - 1) / 2) * 1.02, { scale: 0.58 })) })
  })
  fx.world.mood(0.7, 0.01); void k.veil(1, 0.01)
  void k.ride(() => k.frame(fx.layout.center(0), wide ? 6.4 : 4.1, 4.2, 58), 0.01)
  const skipOr = async (sec: number) => { for (let t = 0; t < sec && !k.fast; t += 0.05) await k.wait(0.05) }
  for (const l of info.score.lines) {
    if (k.gate()) break
    k.parkAll(); lay(l)
    const [title, sub] = TITLES[l.key] ?? [String(l.key).toUpperCase(), '']
    void k.track(k.announce(title, sub)); k.numbers(l.value)
    await skipOr(0.7)
    const paid = BOTH.filter((p) => l.points[p])
    k.say(paid.length > 1 ? paid.map((p) => `*${l.points[p]}* für ${k.whom(p)}`).join(', ') : paid.length ? k.pointText(paid[0]!, l.points[paid[0]!]) : 'Kein Punkt', paid.length === 1 ? paid[0]! : null)
    k.fillPoints([k.points[0] + l.points[0], k.points[1] + l.points[1]]); k.sfx('countTick')
    await skipOr(1.1)
  }
  k.easeRush(3); k.parkAll(); k.fillPoints(info.score.total)
  void k.track(k.announce('PUNTI', `Spielstand, Ziel sind *${info.target}* Punkte`)); k.numbers(info.before)
  await k.wait(0.8)
  k.numbers(info.after); const s = standing(k); k.say(s.text, s.who); k.sfx('countWin', { gain: 0.6 })
  k.settle(); await k.wait(1.4)
  await k.veil(0, 0.2); await fx.stage.rig.home(0.01); fx.world.mood(1, 0.01)
}
