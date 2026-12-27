// Blätter „Regeln" und „Über dieses Spiel"
import type { Rules, Suit } from '../game/types.ts'
import { hasServer } from '../net/address.ts'
import { DAYS } from '../net/protocol.ts'
import { cardPic } from './cardpic.ts'
import { h, type Kid } from './dom.ts'
import { installPart } from './install.ts'
import { houseRules } from './settings.ts'
import { button, openSheet } from './sheet.ts'

const cards = (...list: [Suit, number, string][]) => h('div', { class: 'regel-karten' }, ...list.map(([s, r, t]) => h('figure', null, cardPic(s, r), h('figcaption', null, t))))
const p = (...t: Kid[]) => h('p', null, ...t), b = (t: string) => h('b', null, t), li = (...t: Kid[]) => h('li', null, ...t)
const part = (title: string, ...kids: Kid[]) => h('section', null, h('h3', null, title), ...kids)
/** Rechnung aus Karten und Zeichen */
const sum = (...kids: Kid[]) => h('div', { class: 'regel-rechnung' }, ...kids.map((k) => (typeof k === 'string' ? h('span', null, k) : k)))
const terms = (...list: readonly (readonly [Kid, Kid])[]) => h('dl', null, ...list.map(([t, d]) => h('div', null, h('dt', null, t), h('dd', null, d))))

export function openRules(host: HTMLElement, rules: Rules) {
  const values: [string, string][] = [['7', '21'], ['6', '18'], ['Ass', '16'], ['5', '15'], ['4', '14'], ['3', '13'], ['2', '12'], ['Figur', '10']]
  const sheet = openSheet(host, {
    title: 'So geht Scopa', closable: true, cls: 'lesen',
    body: [
      part('Worum es geht', p('Ihr nehmt reihum Karten vom Tisch. Sind alle 40 gespielt, wird gezählt. Wer zuerst ', b(`${rules.target} Punkte`), ' hat und vorn liegt, gewinnt.')),
      part('Die Karten', p('Vier Farben mit je zehn Karten: ', b('Ori'), ' (Münzen), ', b('Coppe'), ' (Kelche), ', b('Spade'), ' (Schwerter) und ', b('Bastoni'), ' (Keulen).'),
        cards(['ori', 1, 'Asso, 1'], ['coppe', 8, 'Donna, 8'], ['spade', 9, 'Cavallo, 9'], ['bastoni', 10, 'Re, 10']),
        p('Die übrigen Karten zählen, was sie zeigen: 2\u00a0bis\u00a07.')),
      part('Dein Zug', p('Jeder hat drei Karten, vier liegen offen auf dem Tisch. Du spielst eine Karte aus der Hand. Mit ihr nimmst du'),
        h('ul', null, li('eine Tischkarte mit ', b('demselben Wert'), ' oder'), li('mehrere Tischkarten, die ', b('zusammen'), ' denselben Wert haben.')),
        sum(cardPic('spade', 4), '+', cardPic('ori', 3), '=', cardPic('coppe', 7)),
        p('Liegt der gleiche Wert einzeln auf dem Tisch, musst du ihn nehmen und darfst nicht zusammenzählen. Passt nichts, bleibt deine Karte liegen. Sind die Hände leer, gibt es drei neue Karten.')),
      part('Bedienung', h('ul', null,
        li(b('Antippen'), ' hebt eine Karte an und zeigt, was sie nimmt. ', b('Nochmal tippen'), ' spielt sie.'),
        li('Oder ', b('zieh'), ' die Karte einfach auf den Tisch.'),
        li('Kann sie Verschiedenes nehmen, tippst du erst die gewünschten Karten an und dann nochmal deine Karte.'),
        li('Tastatur: ', b('1 bis 3'), ' wählt, ', b('Eingabe'), ' spielt, ', b('Pfeil hoch'), ' wechselt die Auswahl.'))),
      part('Scopa!', p('Nimmst du den ganzen Tisch leer, ist das eine ', b('Scopa'), ', auf Deutsch Besen. Sie bringt einen Punkt, der nach der Runde mitgezählt wird. Nur mit der allerletzten Karte der Runde zählt sie nicht. Was am Ende noch liegt, bekommt, wer zuletzt genommen hat.')),
      part('Das Zählen', p('Nach jeder Runde gibt es Punkte für'),
        terms(['Carte', 'die meisten Karten'], ['Ori', 'die meisten Münzen'], ['Settebello', 'die goldene Sieben'],
          ...(rules.primiera ? [['Primiera', 'die beste Reihe aus vier Farben']] as const : []),
          ['Scope', 'jede Scopa einzeln'],
          ...(rules.napola ? [['Napola', 'Ass, Zwei und Drei der Ori']] as const : []),
          ...(rules.reBello ? [['Re bello', 'der König der Ori']] as const : [])),
        p('Bei Gleichstand bekommt niemand den Punkt.')),
      rules.primiera ? part('Die Primiera', p('Für jede Farbe zählt deine beste Karte. Dafür haben die Karten eigene Werte, die Sieben ist die stärkste:'),
        h('table', null, h('tbody', null, h('tr', null, h('th', { scope: 'row' }, 'Karte'), ...values.map(([k]) => h('td', null, k))), h('tr', null, h('th', { scope: 'row' }, 'Wert'), ...values.map(([, v]) => h('td', null, v))))),
        sum(cardPic('ori', 7), cardPic('coppe', 7), cardPic('spade', 6), cardPic('bastoni', 1), '= 76'),
        p('Fehlt dir eine Farbe ganz und dem anderen nicht, geht der Punkt an ihn.')) : null,
      hasServer ? part('Zu zweit', p('Im Menü liegt ein Umschlag. Damit lädst du jemanden ein, der woanders sitzt: Schick den Link, oder lies den Code vor. Wer einlädt, bestimmt die Hausregeln.'),
        p('Bricht die Verbindung ab, macht das nichts. Der Tisch bleibt stehen, und du kommst über den Umschlag zurück.')) : null,
      part('Hausregeln', p('In jeder Familie wird ein bisschen anders gespielt. In den Einstellungen änderst du das für die nächste Partie:'),
        ...houseRules().map((r) => p(b(r.title), (rules as unknown as Record<string, boolean>)[r.key] ? ' (ist an)' : '', h('br', null), r.text))),
      part('Am Tisch gerufen', terms(['Pari!', 'Gleichstand!'], ['Il conto', 'Die Rechnung, bitte.'], ['Vittoria!', 'Sieg!'], ['Peccato!', 'Schade!'], ['Amunì.', 'Auf geht’s. Sizilianisch, wie die nächsten drei.'], ['Assèttati.', 'Setz dich.'], ['Talìa, talìa…', 'Schau, schau …'], ['Bedda matri!', 'Du lieber Himmel!'])),
    ],
    foot: [button('Alles klar', () => sheet.close())],
  })
}

const link = (href: string, text: string) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text)
const COMMONS = 'https://commons.wikimedia.org/wiki/File:'
const SHEETS = ['denari', 'coppe', 'spade', 'bastoni']
const FIGURES = [['ASSO_d%27oro', 'ASSO_COPPE', 'ASSO_SPADA', 'ASSO_BASTONI'], ['DONNA_AREMI', 'DONNA_COPPE', 'DONNA_SPADA', 'DONNA_BASTONI'], ['CAVALLO_AREMI', 'CAVALLO_CAPPE', 'CAVALLO_SPADE', 'CAVALLO_BASTONI'], ['RE_AREMI', 'RE_COPPE', 'RE_SPADE', 'RE_BASTONI']]
/** Verweise in einer Zeile, jeder so groß wie ein Finger */
const row = (name: string, list: HTMLElement[]) => h('div', { class: 'verweis-zeile' }, name ? h('span', null, name) : null, ...list)

export function openAbout(host: HTMLElement) {
  const suits = ['Ori', 'Coppe', 'Spade', 'Bastoni']
  const sheet = openSheet(host, {
    title: 'Über dieses Spiel', closable: true, cls: 'lesen',
    body: [
      installPart(),
      part('Kartenbilder', p('Sizilianisches Blatt von Wikimedia Commons, für das Spiel zugeschnitten und farblich bearbeitet. Die bearbeiteten Bilder stehen unter denselben Lizenzen wie die Vorlagen.'),
        p(b('Matsoftware'), ', ', link('https://creativecommons.org/licenses/by-sa/3.0/deed.de', 'CC BY-SA 3.0'), ':'), row('', SHEETS.map((s, k) => link(`${COMMONS}Carte_da_gioco_siciliane_-_${s}.jpg`, suits[k]!))),
        p(b('OppidumNissenae'), ', ', link('https://creativecommons.org/licenses/by-sa/4.0/deed.de', 'CC BY-SA 4.0'), ':'),
        ...['Asso', 'Donna', 'Cavallo', 'Re'].map((t, r) => row(t, FIGURES[r]!.map((f, k) => link(`${COMMONS}${f}.jpg`, suits[k]!))))),
      part('Café und Gäste', p('Bilder: nach Vorlagen des Entwicklers.')),
      part('Schriften', p(link('https://fonts.google.com/specimen/Rakkas', 'Rakkas'), ', © 2016 Zeynep Akay'), p(link('https://github.com/theleagueof/league-gothic', 'League Gothic'), ', © 2010 The League Gothic Project Authors'), p(link('https://github.com/googlefonts/RokkittFont', 'Rokkitt'), ', © 2016 The Rokkit Project Authors'),
        p('Alle drei unter der ', link('https://openfontlicense.org', 'SIL Open Font License 1.1'), '.')),
      part('Technik', p('3D-Darstellung mit ', link('https://threejs.org', 'three.js'), ' (MIT-Lizenz). Alles läuft auf deinem Gerät: Partie, Bilanz und Einstellungen werden nur hier gespeichert.'),
        hasServer ? p(`Spielst du zu zweit, gehen dein Name, deine Figur und die Züge über einen Server bei Cloudflare. Steht ihr auf, wird der Tisch dort gelöscht, sonst nach ${DAYS} Tagen Ruhe.`) : null, p(link('./lizenzen.txt', 'Alle Lizenztexte'))),
    ],
    foot: [button('Fertig', () => sheet.close())],
  })
}
