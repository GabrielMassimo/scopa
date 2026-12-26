// Startbildschirm über der lebenden Szene
import { loadGame, OPPONENTS, type Stats } from '../app/settings.ts'
import type { Level } from '../game/types.ts'
import { PORTRAIT } from './art.ts'
import { h, sound, svg } from './dom.ts'
import type { SettingsAccess } from './settings.ts'
import { button, openSheet } from './sheet.ts'

const WORDS: Record<Level, string> = {
  leicht: 'Spielt drauflos und vergisst gern, was schon weg ist.',
  mittel: 'Passt gut auf und schenkt dir selten eine Scopa.',
  schwer: 'Merkt sich jede Karte und rechnet immer mit.',
}
const LEVELS: Level[] = ['leicht', 'mittel', 'schwer']
const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`

export class Menu {
  readonly el = h('section', { class: 'start', 'aria-label': 'Startbildschirm', inert: true })
  /** Letzte Wahl kam von der Tastatur */
  byKeyboard = false
  private host: HTMLElement
  private a: SettingsAccess
  private open: { rules(): void; settings(): void; about(): void }
  constructor(host: HTMLElement, a: SettingsAccess, open: Menu['open']) { this.host = host; this.a = a; this.open = open }

  ask(o: { resume: boolean; stats: Stats }): Promise<'neu' | 'weiter'> {
    return new Promise((ok) => {
      const go = (v: 'neu' | 'weiter') => { this.byKeyboard = !!document.querySelector('button:focus-visible'); this.hide(); ok(v) }
      const saved = o.resume ? loadGame() : null, st = o.stats
      const saying = h('p', { class: 'satz', 'aria-live': 'polite' }, WORDS[this.a.get().level])
      const people = h('fieldset', { class: 'gegnerwahl' }, h('legend', { class: 'nurvorlesen' }, 'Gegner'), ...LEVELS.map((l) => h('label', null,
        h('input', { type: 'radio', name: 'gegner', value: l, checked: this.a.get().level === l, onchange: () => { sound('uiTap'); this.a.set({ level: l }); saying.textContent = WORDS[l] } }),
        h('span', { class: 'bild' }, svg(PORTRAIT[l])), h('b', null, OPPONENTS[l]), h('small', null, l))))
      const fresh = () => {
        if (!saved) { go('neu'); return }
        const s = openSheet(this.host, {
          title: 'Neu anfangen?', cls: 'klein', closable: true,
          body: [h('p', null, `Dein Spiel gegen ${OPPONENTS[saved.level]} steht ${saved.match.score.join(' : ')}. Es geht dann verloren.`)],
          foot: [button('Neu anfangen', () => { s.close(); go('neu') }), button('Abbrechen', () => s.close(), 'plakette leise')],
        })
      }
      const facts = st.won + st.lost > 0 ? [many(st.won, 'Sieg', 'Siege'), many(st.lost, 'Niederlage', 'Niederlagen'), many(st.scope, 'Scopa', 'Scope'), ...(st.settebelli ? [many(st.settebelli, 'Settebello', 'Settebelli')] : [])] : []
      this.el.replaceChildren(
        h('header', { class: 'schild' }, h('h1', null, 'Scopa'), h('div', { class: 'band' })),
        h('div', { class: 'theke' },
          saved ? button('Weiterspielen', () => go('weiter'), 'plakette', `gegen ${OPPONENTS[saved.level]}, ${saved.match.score.join(' : ')}`) : null,
          people, saying,
          button('Neue Partie', fresh, saved ? 'plakette leise' : 'plakette'),
          h('nav', { class: 'verweise', 'aria-label': 'Mehr' },
            ...([['Regeln', this.open.rules], ['Einstellungen', this.open.settings], ['Über', this.open.about]] as const).map(([t, f]) => h('button', { type: 'button', onclick: () => { sound('uiTap'); f() } }, t))),
          facts.length ? h('p', { class: 'bilanz' }, facts.join(' · ')) : null))
      this.el.toggleAttribute('data-da', true); this.el.inert = false
    })
  }
  hide() { this.el.toggleAttribute('data-da', false); this.el.inert = true }
}
