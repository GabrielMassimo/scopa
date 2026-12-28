// Blatt „Einstellungen"
import type { Settings } from '../app/settings.ts'
import { DEFAULT_RULES } from '../game/types.ts'
import { h, sound, uid } from './dom.ts'
import { isIos } from './install.ts'
import { PLACES } from '../stage/places.ts'
import { placeWords, setPlace } from './place.ts'
import { circle, matchstick } from './print/things.ts'
import { button, openSheet } from './sheet.ts'

export interface SettingsAccess { get(): Settings; set(patch: Partial<Settings>): void }

/** Hausregeln. Ein neues Ja/Nein-Feld in `Rules` braucht hier nur eine Zeile, unbekannte Schlüssel bleiben unsichtbar. `brief` steht in den Einstellungen, `text` in den Regeln. */
export const HOUSE_RULES: { key: string; title: string; brief: string; text: string }[] = [
  { key: 'assoPigliaTutto', title: 'Asso piglia tutto', brief: 'Ein Ass nimmt alles', text: 'Ein Ass nimmt den ganzen Tisch, außer es liegt schon ein Ass dort. Als Scopa zählt das nicht.' },
  { key: 'napola', title: 'Napola', brief: 'Ass, Zwei, Drei der Ori: 3 Punkte', text: 'Ass, Zwei und Drei der Ori bringen zusammen 3 Punkte, jede weitere Ori in Folge einen mehr.' },
  { key: 'reBello', title: 'Re bello', brief: 'König der Ori: 1 Punkt', text: 'Der König der Ori bringt einen Punkt.' },
  { key: 'primiera', title: 'Primiera', brief: 'Beste Reihe: 1 Punkt', text: 'Die beste Primiera bringt einen Punkt. In Sizilien spielt man stattdessen oft Re bello.' },
]
const rulesOf = (r: object) => r as unknown as Record<string, boolean>
export const houseRules = () => HOUSE_RULES.filter((r) => r.key in DEFAULT_RULES)

let seed = 0
/** Mehrere Wörter, das gewählte ist eingekringelt */
export function choice<T extends string | number>(label: string, list: [T, string][], value: T, pick: (v: T) => void): HTMLElement {
  const name = uid('wahl')
  return h('div', { class: 'wahl-zeile', role: 'radiogroup', 'aria-labelledby': `${name}-titel` }, h('b', { id: `${name}-titel` }, label),
    h('div', { class: 'wahl-worte' }, ...list.map(([v, t]) => circle(h('label', { class: 'wort' }, h('input', { type: 'radio', class: 'verdeckt', name, checked: v === value, onchange: () => { sound('uiTap'); pick(v) } }), t), { seed: ++seed }))))
}
/** Ein Schalter über die ganze Zeile. Zu sehen sind „ja" und „nein", vorgelesen wird der Schalter */
function yesNo(title: string, brief: string, on: boolean, set: (on: boolean) => void): HTMLElement {
  const word = (t: string) => circle(h('span', { class: `wort ${t}` }, t), { seed: ++seed })
  return h('label', { class: 'wahl-zeile' }, h('input', { type: 'checkbox', role: 'switch', class: 'verdeckt', checked: on, onchange: (e: Event) => { sound('uiTap'); set((e.target as HTMLInputElement).checked) } }),
    h('span', null, h('b', null, title), h('small', null, brief)), h('span', { class: 'wahl-worte', 'aria-hidden': 'true' }, word('ja'), word('nein')))
}
function volume(label: string, value: number, set: (v: number) => void, done?: () => void): HTMLElement {
  const id = uid('regler'), out = h('output', { for: id }, '')
  const input = h('input', { type: 'range', id, min: 0, max: 100, step: 5, value: Math.round(value * 100), oninput: () => { show(); set(Number(input.value) / 100) }, onchange: () => done?.() })
  const show = () => { out.textContent = input.value === '0' ? 'aus' : input.value; input.setAttribute('aria-valuetext', input.value === '0' ? 'aus' : `${input.value} Prozent`) }
  show()
  return h('div', { class: 'wahl-zeile' }, h('label', { for: id }, h('b', null, label)), matchstick(input), out)
}

export function openSettings(host: HTMLElement, a: SettingsAccess, onAbout: () => void, versus = false) {
  const s = a.get(), started = s.quality
  const reload = h('div', { class: 'wahl-hinweis', role: 'status' })
  const quality = (v: Settings['quality']) => {
    a.set({ quality: v })
    reload.replaceChildren(...(v === started ? [] : [h('p', null, 'Wirkt nach dem Neuladen. Deine Partie bleibt gespeichert.'), button('Jetzt neu laden', () => location.reload(), 'blatt-verweis')]))
  }
  // Lädt ein Ort nicht, springt die Wahl zurück, und der Satz dazu steht hier: Den Streifen oben verdeckt das Blatt auf kleinen Schirmen
  let picked = s.place
  const where = choice('Ort', placeWords(), s.place, (place) => { picked = place; setPlace(a, place) }), failed = h('div', { class: 'wahl-hinweis', role: 'status' })
  const back = () => {
    const now = a.get().place; failed.textContent = now === picked ? '' : 'Dieser Ort lädt gerade nicht.'; picked = now
    where.querySelectorAll('input').forEach((e, i) => { e.checked = PLACES[i] === now })
  }
  addEventListener('ui-ort', back)
  const sheet = openSheet(host, {
    onClose: () => removeEventListener('ui-ort', back),
    title: 'Einstellungen', sub: versus ? 'An diesem Tisch bleiben die Regeln, wie sie sind. Änderungen gelten, wenn du neu einlädst.' : 'Regeln gelten ab der nächsten Partie.', closable: true, cls: 'einstellungen',
    body: [
      choice('Punkte zum Sieg', [[11, '11'], [16, '16'], [21, '21']], s.rules.target, (target) => a.set({ rules: { ...a.get().rules, target } })),
      ...houseRules().map((r) => yesNo(r.title, r.brief, rulesOf(s.rules)[r.key] ?? false, (on) => a.set({ rules: { ...a.get().rules, [r.key]: on } }))),
      where, failed,
      choice('Tempo', [[1, 'gemütlich'], [1.4, 'flott'], [1.9, 'schnell']], s.speed, (speed) => a.set({ speed })),
      volume('Effekte', s.fx, (fx) => a.set({ fx }), () => sound('uiTap')), volume('Musik', s.music, (music) => a.set({ music })),
      isIos() ? h('p', { class: 'wahl-hinweis' }, 'Kein Ton? Dann ist dein Gerät wohl stumm geschaltet.') : null,
      choice('Grafik', [['auto', 'auto'], ['low', 'sparsam'], ['medium', 'mittel'], ['high', 'voll']], s.quality, quality), reload,
      button('Über dieses Spiel', onAbout, 'blatt-verweis'),
    ],
    foot: [button('Fertig', () => sheet.close())],
  })
}
