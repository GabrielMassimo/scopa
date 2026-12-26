// Blatt „Einstellungen"
import type { Settings } from '../app/settings.ts'
import { DEFAULT_RULES } from '../game/types.ts'
import { h, sound, uid, type Kid } from './dom.ts'
import { isIos } from './install.ts'
import { button, openSheet } from './sheet.ts'

export interface SettingsAccess { get(): Settings; set(patch: Partial<Settings>): void }

/** Hausregeln. Ein neues Ja/Nein-Feld in `Rules` braucht hier nur eine Zeile, unbekannte Schlüssel bleiben unsichtbar. */
export const HOUSE_RULES: { key: string; title: string; text: string }[] = [
  { key: 'assoPigliaTutto', title: 'Asso piglia tutto', text: 'Ein Ass nimmt den ganzen Tisch, außer es liegt schon ein Ass dort. Zählt nicht als Scopa.' },
  { key: 'napola', title: 'Napola', text: 'Ass, Zwei und Drei der Ori bringen zusammen 3 Punkte, jede weitere Ori in Folge einen mehr.' },
  { key: 'reBello', title: 'Re bello', text: 'Der König der Ori bringt einen Punkt.' },
  { key: 'primiera', title: 'Primiera', text: 'Die beste Primiera bringt einen Punkt. In Sizilien spielt man stattdessen oft Re bello.' },
]
const rulesOf = (r: object) => r as unknown as Record<string, boolean>
export const houseRules = () => HOUSE_RULES.filter((r) => r.key in DEFAULT_RULES)

function choice<T extends string | number>(label: string, list: [T, string][], value: T, pick: (v: T) => void): HTMLElement {
  const name = uid('wahl')
  return h('fieldset', { class: 'reihe' }, h('legend', null, label),
    h('div', { class: 'schalter' }, ...list.map(([v, t]) => h('label', null,
      h('input', { type: 'radio', name, checked: v === value, onchange: () => { sound('uiTap'); pick(v) } }), h('span', null, t)))))
}
function volume(label: string, value: number, set: (v: number) => void, done?: () => void): HTMLElement {
  const id = uid('regler'), out = h('output', { for: id }, '')
  const input = h('input', { type: 'range', id, min: 0, max: 100, step: 5, value: Math.round(value * 100), oninput: () => { show(); set(Number(input.value) / 100) }, onchange: () => done?.() })
  const show = () => { out.textContent = input.value === '0' ? 'aus' : `${input.value} %`; input.style.setProperty('--teil', `${input.value}%`) }
  show()
  return h('div', { class: 'reihe regler' }, h('label', { for: id }, label), out, input)
}
const part = (title: string, note: string | null, ...kids: Kid[]) => h('section', { class: 'teil' }, h('h3', null, title), note ? h('p', { class: 'notiz' }, note) : null, ...kids)

export function openSettings(host: HTMLElement, a: SettingsAccess, onAbout: () => void) {
  const s = a.get(), started = s.quality
  const reload = h('p', { class: 'notiz', role: 'status' })
  const quality = (v: Settings['quality']) => {
    a.set({ quality: v })
    reload.replaceChildren(...(v === started ? [] : ['Wirkt nach dem Neuladen, deine Partie bleibt gespeichert. ', h('button', { type: 'button', class: 'textlink', onclick: () => location.reload() }, 'Jetzt neu laden')]))
  }
  openSheet(host, {
    title: 'Einstellungen', closable: true, cls: 'einstellungen',
    body: [
      part('Regeln', 'Gelten ab der nächsten Partie.',
        choice('Punkte zum Sieg', [[11, '11'], [16, '16'], [21, '21']], s.rules.target, (target) => a.set({ rules: { ...a.get().rules, target } })),
        ...houseRules().map((r) => h('label', { class: 'reihe haken' },
          h('input', { type: 'checkbox', role: 'switch', checked: rulesOf(s.rules)[r.key] ?? false, onchange: (e: Event) => { sound('uiTap'); a.set({ rules: { ...a.get().rules, [r.key]: (e.target as HTMLInputElement).checked } }) } }),
          h('span', null, h('b', null, r.title), h('small', null, r.text))))),
      part('Am Tisch', null,
        choice('Tempo', [[1, 'Gemütlich'], [1.4, 'Flott'], [1.9, 'Schnell']], s.speed, (speed) => a.set({ speed })),
        volume('Effekte', s.fx, (fx) => a.set({ fx }), () => sound('uiTap')), volume('Musik', s.music, (music) => a.set({ music })),
        isIos() ? h('p', { class: 'notiz' }, 'Kein Ton? Dann ist dein Gerät wohl stumm geschaltet.') : null),
      part('Grafik', null,
        choice('Qualität', [['auto', 'Automatisch'], ['low', 'Sparsam'], ['medium', 'Mittel'], ['high', 'Voll']], s.quality, quality), reload),
      h('p', { class: 'amende' }, h('button', { type: 'button', class: 'textlink', onclick: () => { sound('uiTap'); onAbout() } }, 'Über dieses Spiel')),
    ],
    foot: [button('Fertig', () => host.querySelector<HTMLDialogElement>('dialog.einstellungen[open]')?.close())],
  })
}
