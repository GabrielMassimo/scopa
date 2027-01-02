// Die Zeiten der Scopa in Sekunden, ohne alles andere. Das Bild (staging.ts) und die Musik dazu (audio/moments.ts) halten sich beide daran.
/** Einschlag der Karte, Standbild danach, erster Buchstabe, Abstand der Buchstaben, letzter Buchstabe, Ende des Lesens, Dauer des Heimwegs, Hochreißen */
export const HIT = 1.15, STOP = 0.13, WORD = HIT + 1.06, GAP = 0.27, LAST = WORD + 4 * GAP, READ = LAST + 0.98, HOME = 1.3, FLY = 0.15
