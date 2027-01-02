// Die drei großen Momente sind durchkomponiert: Scopa, goldene 7 und Sieg haben eine eigene Musik vom ersten Bild bis zum letzten.
// Sie spielt vorn, die Tischmusik schweigt so lange, und die Geräusche (Schlag, Buchstaben, Vulkan) liegen darunter.
// Geschrieben ist sie in moments/duello.ts. Anhören: lab/klang.html, messen: scripts/ablauf.mjs.
import type { Effect } from './audio.ts'
import { duello } from './moments/duello.ts'
import { SCOPA, SEVEN, WIN } from './moments/times.ts'
import type { Recipe } from './recipes.ts'

/*
 * Jeder Moment besteht aus Teilen. Jeder Teil startet im Spiel genau mit seinem Bild und schneidet den vorigen ab (`cuts`), so läuft auch auf langsamen Geräten nichts auseinander.
 * Sekunden ab dem Beginn des Teils, zum Rechnen in moments/times.ts:
 * scopaOpen   0 Licht flackert, die Karten heben ab · 1,15 Schlag, dort übernimmt scopaTheme
 * scopaTheme  0 Schlag · 0,13 die Karten fliegen auf, Sturm · 1,06 / 1,33 / 1,60 / 1,87 die Buchstaben S, C, O, P · 2,14 das A, dort übernimmt scopaClose
 * scopaClose  0 das A, das ganze Wort steht · 0,98 die Buchstaben sinken, die Karten ziehen zum Stapel · 2,08 die letzte Karte klatscht auf den Stapel · 2,28 Ende
 * sevenOpen   0 die Karte fliegt · 0,31 sie trifft, es wird dunkel · 0,51 die Sieben hebt sich · 0,97 / 1,20 / 1,38 / 1,53 / 1,65 / 1,72 / 1,78 eine Münze löst sich · 2,05 Schlag, dort übernimmt sevenTheme
 * sevenTheme  0 Schlag, Titel · 0,34 und dann alle 0,128 sieben Münzen · 1,24 Aufblühen · 1,55 Ende
 * winOpen     0 die Kamera fährt, Raketen steigen · 0,7 bis 2,3 alle Karten regnen in ein Rad · 2,24 der Schriftzug saust herab · 2,48 er schlägt ein, dort übernimmt winTheme
 * winTheme    0 Schlag · 0,6 und 1,55 die Buchstaben tanzen · 2,40 alles wirbelt davon · 3,18 Ende · 3,30 die Festmusik des Ortes beginnt (Café: Tarantella in D, 0,139 s je Achtel, Hafen: G-Dur, 0,17 s)
 */
export const PARTS = ['scopaOpen', 'scopaTheme', 'scopaClose', 'sevenOpen', 'sevenTheme', 'winOpen', 'winTheme'] as const
export type Part = (typeof PARTS)[number]
export { SCOPA, SEVEN, WIN }
/** So lange gehört die Bühne jedem Teil allein (Sekunden): Dann übernimmt der nächste oder die Szene ist vorbei. So lange schweigt die übrige Musik, der letzte Ton darf darüber hinaus ausklingen */
export const SPAN: Record<Part, number> = { scopaOpen: SCOPA.hit, scopaTheme: SCOPA.last, scopaClose: SCOPA.slap + 0.2, sevenOpen: SEVEN.hit, sevenTheme: 1.55, winOpen: WIN.hit, winTheme: WIN.end }

export interface MomentScore {
  parts: Record<Part, Recipe>
  /** Wie stark die übrigen Klänge daneben sind: 1 wie im Rezept, 0 gar nicht */
  beside: Partial<Record<Effect, number>>
}
export const SCORE: MomentScore = duello
export const isPart = (name: string): name is Part => (PARTS as readonly string[]).includes(name)
/** Dieser Teil und die danach im selben Moment */
export const fromHere = (part: Part) => { const of = (p: Part) => /^[a-z]+/.exec(p)![0]; return PARTS.slice(PARTS.indexOf(part)).filter((p) => of(p) === of(part)) }
/** Die Festmusik übernimmt genau auf der Eins, auf die winTheme zuläuft, auch wenn das Bild schon vorgespult ist. Gibt die Zeit dafür, 0 wenn kein winTheme (mehr) klingt */
export function handover(voices: readonly { name: string; from: number; to: number }[], now: number): number {
  const q = voices.find((v) => v.name === 'winTheme' && v.to > now), at = q ? q.from + WIN.band : 0
  return at > now - 0.4 ? Math.max(at, now + 0.02) : 0
}
