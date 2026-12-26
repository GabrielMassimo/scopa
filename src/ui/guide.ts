// Blätter „Regeln" und „Über dieses Spiel"
import type { Rules, Suit } from '../game/types.ts'
import { cardPic } from './cardpic.ts'
import { h, type Kid } from './dom.ts'
import { installPart } from './install.ts'
import { houseRules } from './settings.ts'
import { button, openSheet } from './sheet.ts'

const cards = (...list: [Suit, number, string?][]) => h('div', { class: 'kartenreihe' }, ...list.map(([s, r, t]) => h('figure', null, cardPic(s, r), t ? h('figcaption', null, t) : null)))
const p = (...t: Kid[]) => h('p', null, ...t), b = (t: string) => h('b', null, t)
const part = (title: string, ...kids: Kid[]) => h('section', { class: 'teil' }, h('h3', null, title), ...kids)
const sum = (...kids: Kid[]) => h('div', { class: 'rechnung' }, ...kids)
const sign = (t: string) => h('span', { class: 'zeichen' }, t)

export function openRules(host: HTMLElement, rules: Rules) {
  const values: [string, string][] = [['7', '21'], ['6', '18'], ['Ass', '16'], ['5', '15'], ['4', '14'], ['3', '13'], ['2', '12'], ['Figuren', '10']]
  openSheet(host, {
    title: 'So geht Scopa', closable: true, band: true, cls: 'regeln',
    body: [
      part('Worum es geht', p('Ihr nehmt reihum Karten vom Tisch. Sind alle 40 gespielt, wird gezählt. Wer zuerst ', b(`${rules.target} Punkte`), ' hat und vorn liegt, gewinnt.')),
      part('Die Karten', p('Vier Farben mit je zehn Karten: ', b('Ori'), ' (Münzen), ', b('Coppe'), ' (Kelche), ', b('Spade'), ' (Schwerter) und ', b('Bastoni'), ' (Keulen).'),
        cards(['ori', 1, 'Asso, 1'], ['coppe', 8, 'Donna, 8'], ['spade', 9, 'Cavallo, 9'], ['bastoni', 10, 'Re, 10']),
        p('Die übrigen Karten zählen, was sie zeigen: 2\u00a0bis\u00a07.')),
      part('Dein Zug', p('Jeder hat drei Karten, vier liegen offen auf dem Tisch. Du spielst eine Karte aus der Hand. Mit ihr nimmst du'),
        h('ul', null, h('li', null, 'eine Tischkarte mit ', b('demselben Wert'), ' oder'), h('li', null, 'mehrere Tischkarten, die ', b('zusammen'), ' denselben Wert haben.')),
        sum(cardPic('spade', 4), sign('+'), cardPic('ori', 3), sign('='), cardPic('coppe', 7)),
        p('Liegt der gleiche Wert einzeln auf dem Tisch, musst du ihn nehmen und darfst nicht zusammenzählen. Passt nichts, bleibt deine Karte liegen. Sind die Hände leer, gibt es drei neue Karten.')),
      part('Bedienung', h('ul', null,
        h('li', null, b('Antippen'), ' hebt eine Karte an und zeigt, was sie nimmt. ', b('Nochmal tippen'), ' spielt sie.'),
        h('li', null, 'Oder ', b('zieh'), ' die Karte einfach auf den Tisch.'),
        h('li', null, 'Kann sie Verschiedenes nehmen, tippst du erst die gewünschten Karten an und dann nochmal deine Karte.'),
        h('li', null, 'Tastatur: ', b('1 bis 3'), ' wählt, ', b('Eingabe'), ' spielt, ', b('Pfeil hoch'), ' wechselt die Auswahl.'))),
      part('Scopa!', p('Nimmst du den ganzen Tisch leer, ist das eine ', b('Scopa'), ', auf Deutsch Besen. Sie bringt einen Punkt, der nach der Runde mitgezählt wird. Nur mit der allerletzten Karte der Runde zählt sie nicht. Was am Ende noch liegt, bekommt, wer zuletzt genommen hat.')),
      part('Das Zählen', p('Nach jeder Runde gibt es Punkte für'),
        h('dl', null,
          h('dt', null, 'Carte'), h('dd', null, 'die meisten Karten'),
          h('dt', null, 'Ori'), h('dd', null, 'die meisten Münzen'),
          h('dt', null, 'Settebello'), h('dd', null, 'die goldene Sieben'),
          ...(rules.primiera ? [h('dt', null, 'Primiera'), h('dd', null, 'die beste Reihe aus vier Farben')] : []),
          h('dt', null, 'Scope'), h('dd', null, 'jede Scopa einzeln'),
          ...(rules.napola ? [h('dt', null, 'Napola'), h('dd', null, 'Ass, Zwei und Drei der Ori')] : []),
          ...(rules.reBello ? [h('dt', null, 'Re bello'), h('dd', null, 'der König der Ori')] : [])),
        p('Bei Gleichstand bekommt niemand den Punkt.')),
      rules.primiera ? part('Die Primiera', p('Für jede Farbe zählt deine beste Karte. Dafür haben die Karten eigene Werte, die Sieben ist die stärkste:'),
        h('table', { class: 'werte' }, h('tbody', null, h('tr', null, h('th', { scope: 'row' }, 'Karte'), ...values.map(([k]) => h('td', null, k))), h('tr', null, h('th', { scope: 'row' }, 'Wert'), ...values.map(([, v]) => h('td', null, v))))),
        sum(cardPic('ori', 7), cardPic('coppe', 7), cardPic('spade', 6), cardPic('bastoni', 1), sign('= 76')),
        p('Fehlt dir eine Farbe ganz und dem anderen nicht, geht der Punkt an ihn.')) : null,
      part('Hausregeln', p('In jeder Familie wird ein bisschen anders gespielt. Das kannst du in den Einstellungen für die nächste Partie ändern:'),
        h('dl', { class: 'lang' }, ...houseRules().flatMap((r) => [h('dt', null, r.title, (rules as unknown as Record<string, boolean>)[r.key] ? h('small', null, ' ist an') : null), h('dd', null, r.text)]))),
      part('Am Tisch gerufen', h('dl', { class: 'lang' },
        h('dt', null, 'Settebello'), h('dd', null, 'Schöne Sieben.'),
        h('dt', null, 'Vincisti!'), h('dd', null, 'Du hast gewonnen!'),
        h('dt', null, 'Pazienza…'), h('dd', null, 'Geduld. So tröstet man den Verlierer.'),
        h('dt', null, 'Pari!'), h('dd', null, 'Gleichstand.'),
        h('dt', null, 'Il conto'), h('dd', null, 'Die Rechnung, bitte.'))),
    ],
    foot: [button('Alles klar', () => host.querySelector<HTMLDialogElement>('dialog.regeln[open]')?.close())],
  })
}

const link = (href: string, text: string) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text)
const COMMONS = 'https://commons.wikimedia.org/wiki/File:'
const SHEETS = ['denari', 'coppe', 'spade', 'bastoni']
const FIGURES = [['ASSO_d%27oro', 'ASSO_COPPE', 'ASSO_SPADA', 'ASSO_BASTONI'], ['DONNA_AREMI', 'DONNA_COPPE', 'DONNA_SPADA', 'DONNA_BASTONI'], ['CAVALLO_AREMI', 'CAVALLO_CAPPE', 'CAVALLO_SPADE', 'CAVALLO_BASTONI'], ['RE_AREMI', 'RE_COPPE', 'RE_SPADE', 'RE_BASTONI']]
const join = (list: HTMLElement[]) => list.flatMap((a, k) => (k ? [', ', a] : [a]))

export function openAbout(host: HTMLElement) {
  const suits = ['Ori', 'Coppe', 'Spade', 'Bastoni']
  openSheet(host, {
    title: 'Über dieses Spiel', closable: true, cls: 'ueber',
    body: [
      installPart(),
      part('Kartenbilder', p('Sizilianisches Blatt von Wikimedia Commons, für das Spiel zugeschnitten und farblich bearbeitet. Die bearbeiteten Bilder stehen unter denselben Lizenzen wie die Vorlagen.'),
        p(b('Matsoftware'), ', ', link('https://creativecommons.org/licenses/by-sa/3.0/deed.de', 'CC BY-SA 3.0'), ': ', ...join(SHEETS.map((s, k) => link(`${COMMONS}Carte_da_gioco_siciliane_-_${s}.jpg`, suits[k]!)))),
        p(b('OppidumNissenae'), ', ', link('https://creativecommons.org/licenses/by-sa/4.0/deed.de', 'CC BY-SA 4.0'), ':'),
        h('ul', { class: 'quellen' }, ...['Asso', 'Donna', 'Cavallo', 'Re'].map((t, r) => h('li', null, `${t}: `, ...join(FIGURES[r]!.map((f, k) => link(`${COMMONS}${f}.jpg`, suits[k]!))))))),
      part('Schriften', p(link('https://github.com/indestructible-type/Bodoni', 'Bodoni Moda'), ', © 2020 The Bodoni Moda Project Authors, und ', link('https://github.com/huertatipografica/Alegreya-Sans', 'Alegreya Sans'), ', © 2013 The Alegreya Sans Project Authors. Beide unter der ', link('https://openfontlicense.org', 'SIL Open Font License 1.1'), '.')),
      part('Technik', p('3D-Darstellung mit ', link('https://threejs.org', 'three.js'), ' (MIT-Lizenz). Alles läuft auf deinem Gerät: Partie, Bilanz und Einstellungen werden nur hier gespeichert.')),
    ],
    foot: [button('Fertig', () => host.querySelector<HTMLDialogElement>('dialog.ueber[open]')?.close())],
  })
}
