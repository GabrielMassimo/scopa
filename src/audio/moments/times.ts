// Die Zeiten der drei großen Momente in Sekunden, was im Bild wann geschieht steht in moments.ts. Eigene Datei, weil moments.ts die Musik lädt und die Musik diese Zeiten.
import { GAP, HIT, HOME, LAST, READ, WORD } from '../../fx/scopa/times.ts'

/** `hit` Länge des Auftakts, `letters` Buchstaben S C O P ab dem Schlag, `last` das A, `sink` Ende des Lesens und `slap` letzte Karte, beides ab dem A */
export const SCOPA = { hit: HIT, letters: [0, 1, 2, 3].map((i) => WORD - HIT + GAP * i), last: LAST - HIT, sink: READ - LAST, slap: READ - LAST + HOME - 0.2 } as const
/** `coins` und `bloom` ab dem Schlag */
export const SEVEN = { land: 0.31, rise: 0.51, leave: [0.97, 1.2, 1.38, 1.53, 1.65, 1.72, 1.78], hit: 2.05, coins: [0, 1, 2, 3, 4, 5, 6].map((i) => 0.34 + i * 0.128), bloom: 1.236 } as const
/** `leave`, `end` und `band` (die Festmusik beginnt) ab dem Schlag */
export const WIN = { swoop: 2.24, hit: 2.48, leave: 2.4, end: 3.18, band: 3.3 } as const
