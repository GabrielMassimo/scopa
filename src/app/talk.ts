import type { GuestId } from '../stage/salon/pictures.ts'
import type { Level } from '../game/types.ts'

/** Wer bei welcher Schwierigkeit am Tisch sitzt */
export const GUEST: Record<Level, GuestId> = { leicht: 'nino', mittel: 'rosalia', schwer: 'turi' }
/** Umgekehrt, für das Wappentier auf dem Plakat */
export const LEVEL: Record<GuestId, Level> = { nino: 'leicht', rosalia: 'mittel', turi: 'schwer' }

/** Anlässe für einen Satz des Gegners. „mein" und „dein" aus seiner Sicht: mein = er selbst, dein = der Mensch am Gerät */
export type Occasion = 'gruss' | 'meineScopa' | 'deineScopa' | 'meinSettebello' | 'deinSettebello' | 'meinFang' | 'deinFang' | 'warten' | 'rundeGut' | 'rundeSchlecht' | 'sieg' | 'niederlage'
// Ohne Anrede mit Geschlecht (kein bravo/brava), damit es für alle passt
const LINES: Record<GuestId, Record<Occasion, string[]>> = {
  nino: {
    gruss: ['Ciao! Giochiamo?', 'Eccoti qua!', 'Stasera vinco io.'], meineScopa: ['Scopa! Hai visto?', 'Che colpo!'], deineScopa: ['Mamma mia!', 'Ma dai!', 'Non ci credo!'],
    meinSettebello: ['Il settebello è mio!', 'Vieni qua, bello!'], deinSettebello: ['Nooo, il settebello!', 'Proprio quello!'], meinFang: ['Tutto mio!'], deinFang: ['Però!'],
    warten: ['Con calma, eh!', 'Allora?'], rundeGut: ['Andiamo forte!'], rundeSchlecht: ['Mi rifaccio subito.'], sieg: ['Ho vinto! Rivincita?'], niederlage: ['Hai vinto tu. Ancora una?'],
  },
  rosalia: {
    gruss: ['Siediti, gioia mia.', 'Vediamo che sai fare.', 'Il caffè è pronto.'], meineScopa: ['Scopa, tesoro!', 'E questa è scopa.'], deineScopa: ['Bedda matri!', 'Ah, che furbizia!'],
    meinSettebello: ['Vieni dalla zia!', 'Il settebello resta qui.'], deinSettebello: ['Quello era mio, gioia.', 'E brava la fortuna!'], meinFang: ['Grazie, tesoro.'], deinFang: ['Attenta, Rosalia…'],
    warten: ['Il caffè si fredda…', 'Pensa, pensa.'], rundeGut: ['La zia sa contare.'], rundeSchlecht: ['Questa te la lascio.'], sieg: ['La zia vince sempre.'], niederlage: ['Complimenti, tesoro.'],
  },
  turi: {
    gruss: ['Assèttati.', 'Amunì.', 'Fammi vedere.'], meineScopa: ['Scopa.', 'Così si gioca.'], deineScopa: ['Talìa, talìa…', 'Fortuna.', 'Hm!'],
    meinSettebello: ['Settebello. Mio.'], deinSettebello: ['Ahi, ahi, ahi.', 'Questa me la segno.'], meinFang: ['Piglia e porta a casa.'], deinFang: ['Hm.'],
    warten: ['Non ho tutta la notte.', 'E allura?'], rundeGut: ['Come ai vecchi tempi.'], rundeSchlecht: ['Ride bene chi ride ultimo.'], sieg: ['Hai ancora da imparare.'], niederlage: ['Rispetto.'],
  },
}
const last = new Map<string, number>()
/** Ein Satz zum Anlass, nie zweimal hintereinander derselbe */
export function line(who: GuestId, when: Occasion): string {
  const list = LINES[who][when], key = `${who}-${when}`; let i = Math.floor(Math.random() * list.length)
  if (list.length > 1 && i === last.get(key)) i = (i + 1) % list.length
  last.set(key, i); return list[i]!
}
