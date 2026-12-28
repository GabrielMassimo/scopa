// Der Ort: Ansichtskarte auf dem Tisch im Menü und das Blatt „Wo wird gespielt?"
import { PLACES, type PlaceId } from '../stage/places.ts'
import { caffe, deckle, porto, postcard, type Picture } from './art.ts'
import { h, sound, uid } from './dom.ts'
import { circle, reprint, thing } from './print/things.ts'
import type { SettingsAccess } from './settings.ts'
import { button, openSheet } from './sheet.ts'

/** Ein neuer Ort braucht in der Oberfläche nur diesen Eintrag. `name` steht auf der Karte, `word` in den Einstellungen, `line` unter der Karte */
const CARDS: Record<PlaceId, { name: string; word: string; line: string; picture: Picture }> = {
  caffe: { name: 'Caffè', word: 'Café', line: 'Ätna im Fenster, Marmor unter den Karten', picture: caffe },
  porto: { name: 'Palermo', word: 'Hafen', line: 'Hafen am Abend, Planken und Feuerwerk', picture: porto },
}
export const placeWords = () => PLACES.map((p): [PlaceId, string] => [p, CARDS[p].word])
/** Jede Wahl geht hier durch, damit die Karte im Menü mitkommt, auch wenn sie in den Einstellungen fällt */
export function setPlace(a: SettingsAccess, place: PlaceId) { a.set({ place }); dispatchEvent(new CustomEvent('ui-ort')) }

/** Kleine Karte im Menü: Sie zeigt, wo gerade gespielt wird, und führt zur Wahl. Nur einmal anlegen */
export function placeCard(host: HTMLElement, a: SettingsAccess): HTMLElement {
  const name = h('b', null), el = thing(h('button', { type: 'button', class: 'postkarte', 'aria-haspopup': 'dialog', onclick: () => { sound('uiTap'); openPlace(host, a) } }, name), { seed: 3, line: 1.5, shape: deckle(3, 3.7, 0.8) })
  const show = () => { const c = CARDS[a.get().place]; name.textContent = c.name; el.dataset.ort = a.get().place; el.setAttribute('aria-label', `Ort: ${c.name}. Anderen Ort wählen`); reprint(el, { print: postcard(c.picture, { small: true }) }) }
  addEventListener('ui-ort', show); show()
  return el
}
/** Alle Orte als große Ansichtskarten. Dahinter zieht der Tisch gleich um, `Fertig` schließt nur das Blatt */
export function openPlace(host: HTMLElement, a: SettingsAccess) {
  const group = uid('ort'), main = button('Fertig', () => s.close())
  const cards = PLACES.map((p, i) => thing(h('span', { class: 'postkarte' }, circle(h('b', null, CARDS[p].name), { seed: 12 + i * 5, grow: [9, 1] })), { seed: 3 + i * 4, line: 1.6, shape: deckle(3 + i * 4) }))
  const show = () => PLACES.forEach((p, i) => { inputs[i]!.checked = p === a.get().place; reprint(cards[i]!, { print: postcard(CARDS[p].picture, { chosen: p === a.get().place }) }) })
  const inputs = PLACES.map((p) => h('input', { type: 'radio', class: 'verdeckt', name: group, value: p, checked: p === a.get().place, onchange: () => { sound('uiTap'); setPlace(a, p) }, onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); main.click() } } }))
  // Lädt ein Ort nicht, springt die Wahl zurück
  addEventListener('ui-ort', show); show()
  const s = openSheet(host, {
    onClose: () => removeEventListener('ui-ort', show),
    title: 'Wo wird gespielt?', cls: 'klein ortwahl', closable: true, focus: inputs[PLACES.indexOf(a.get().place)],
    body: [h('div', { class: 'orte', role: 'radiogroup', 'aria-label': 'Ort' }, ...PLACES.map((p, i) => h('label', { class: 'ort' }, inputs[i], cards[i], ' ', h('small', null, ...CARDS[p].line.split(/(?<=,) /).flatMap((t) => [h('span', null, t), ' '])))))], foot: [main],
  })
}
