// Was zwischen Gerät und Server hin und her geht. Beide Seiten benutzen diese Datei.
import type { CardId, Player, Rules } from '../game/types.ts'

/** Hochzählen, wenn alte und neue Fassungen sich nicht mehr verstehen */
export const VERSION = 1
/** Solange bleibt ein Tisch stehen, an dem nichts geschieht */
export const DAYS = 3
export const NAME_LENGTH = 12

/** Als wer man beim anderen am Tisch sitzt */
export type Figure = 'nino' | 'rosalia' | 'turi'
export const FIGURES: readonly Figure[] = ['nino', 'rosalia', 'turi']
/** Wer keinen Namen angibt, heißt wie seine Figur */
export const FIGURE_NAMES: Record<Figure, string> = { nino: 'Nino', rosalia: 'Rosalia', turi: 'Turi' }
export interface Person { name: string; figure: Figure }

/** Stand einer Partie, wie ihn einer der beiden sehen darf. 0 ist immer der Empfänger. Fremde Handkarten und der Stapel sind nur Zahlen. */
export interface View {
  rules: Rules
  /** Stand vor dieser Handrunde */
  score: [number, number]
  handNo: number
  hand: CardId[]
  other: number
  deck: number
  table: CardId[]
  piles: [CardId[], CardId[]]
  scope: [CardId[], CardId[]]
  dealer: Player
  turn: Player
  lastTaker: Player | null
  round: number
  over: boolean
}

/** Gerät an Server. `n` zählt alles, was am Tisch geschieht */
export type Ask =
  /** `token`: selbst ausgedachter Schlüssel zum eigenen Platz. So bleibt er seiner, auch wenn die erste Antwort verloren geht.
   *  Ohne `me` nur schauen, wer einlädt. `have`: bis hierhin ist alles angekommen */
  | { t: 'hallo'; v: number; token: string; me?: Person; rules?: Rules; have?: number }
  /** `n`: Nummer, die dieser Zug bekommt. Kommt er doppelt an, zählt er nur einmal */
  | { t: 'zug'; n: number; card: CardId; take: CardId[] }
  /** Auszählung gesehen, weiter mit der nächsten Handrunde oder der Revanche */
  | { t: 'bereit'; n: number }
  /** Für immer aufstehen */
  | { t: 'geht' }

/** Unbekannter Code, Tisch besetzt, App zu alt, Platz woanders geöffnet */
export type No = 'unbekannt' | 'voll' | 'alt' | 'woanders'
/** Server an Gerät */
export type Tell =
  | { t: 'tisch'; host: Person; rules: Rules }
  /** Du sitzt, und alles Fehlende ist schon nachgereicht */
  | { t: 'platz'; code: string }
  /** Wer gegenüber sitzt und ob er gerade verbunden ist */
  | { t: 'mit'; who: Person; on: boolean }
  /** Neue Handrunde, oder der ganze Stand nach einer langen Unterbrechung */
  | { t: 'stand'; n: number; view: View }
  /** `slot`: die wievielte Karte der Hand. `next`: deine neuen Karten, wenn danach gegeben wird */
  | { t: 'zug'; n: number; by: Player; card: CardId; take: CardId[]; slot: number; next?: CardId[] }
  | { t: 'geht' }
  | { t: 'nein'; why: No }

/** Sechs Ziffern lassen sich am Telefon am sichersten vorlesen */
export const CODE_LENGTH = 6
export const codeFrom = (rnd: () => number) => Array.from({ length: CODE_LENGTH }, () => Math.floor(rnd() * 10)).join('')
/** Ziffern aus einer Eingabe, `null`: das ist kein ganzer Code */
export const readCode = (text: string): string | null => { const d = text.replace(/\D/g, ''); return d.length === CODE_LENGTH ? d : null }

/** Namen kommen von fremden Geräten: nur Buchstaben, Ziffern und wenige Zeichen, kurz genug für den Kellnerblock. „Du" ist vergeben. */
export function cleanName(v: unknown): string {
  const plain = (typeof v === 'string' ? v.slice(0, 80) : '').normalize('NFC').replace(/[^\p{L}\p{M}\p{N} .'’-]/gu, ' ').replace(/\s+/g, ' ').trim()
  const s = [...plain].slice(0, NAME_LENGTH).join('').trim()
  return !/[\p{L}\p{N}]/u.test(s) || /^du$/i.test(s) ? '' : s
}
export function cleanPerson(v: unknown): Person | null {
  if (!v || typeof v !== 'object') return null
  const p = v as Partial<Person>, figure = FIGURES.includes(p.figure as Figure) ? (p.figure as Figure) : 'nino'
  return { name: cleanName(p.name) || FIGURE_NAMES[figure], figure }
}
