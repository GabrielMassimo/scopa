// Blätter für das Spiel zu zweit: einladen, Code eingeben, warten, Einladung annehmen
import type { Rules } from '../game/types.ts'
import { cleanName, CODE_LENGTH, type Figure, FIGURE_NAMES, FIGURES, NAME_LENGTH, type Person, readCode } from '../net/protocol.ts'
import { h, uid } from './dom.ts'
import { stamp, thing } from './print/things.ts'
import { choice, houseRules } from './settings.ts'
import { reloadFresh } from './install.ts'
import { button, openSheet, type Sheet } from './sheet.ts'

export interface TogetherChoice { act: 'einladen' | 'code' | 'zurueck'; me: Person }
export interface Waiting {
  /** Erfüllt sich, wenn der Einladende abbricht */
  cancelled: Promise<void>
  /** Steht die Verbindung gerade? */
  connected(up: boolean): void
  close(): void
}
/** „482 913" liest sich leichter vor als eine lange Zahl */
export const spaced = (code: string) => `${code.slice(0, 3)}\u00a0${code.slice(3)}`

/** Schiebt das Blatt über die Bildschirmtastatur. Das iPhone macht die Seite dafür nicht kleiner. */
function aboveKeyboard(sheet: Sheet) {
  const v = window.visualViewport; if (!v) return
  const fit = () => sheet.el.style.setProperty('--tastatur', `${Math.max(0, Math.round(innerHeight - v.height - v.offsetTop))}px`)
  v.addEventListener('resize', fit); v.addEventListener('scroll', fit)
  sheet.el.addEventListener('close', () => { v.removeEventListener('resize', fit); v.removeEventListener('scroll', fit) }, { once: true })
}
/** Mit Maus und Tastatur darf man gleich lostippen. Am Handy spränge sonst die Bildschirmtastatur auf */
const focusField = (input: HTMLInputElement) => { if (matchMedia('(hover: hover) and (pointer: fine)').matches) input.focus({ preventScroll: true }) }
/** Eingabe schickt ab, wenn alles da ist */
const onEnter = (input: HTMLInputElement, main: HTMLButtonElement) => input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (!e.repeat && !main.disabled) main.click() } })

/** Zwei Zeilen: wie man heißt und als wer man beim anderen sitzt. Wer keinen Namen angibt, heißt wie seine Figur, sie steht blass im Feld. `main`: Knopf für die Eingabetaste */
function myself(me: Person, seat: (f: Figure) => void, main: HTMLButtonElement) {
  let figure = me.figure
  const id = uid('name'), input = h('input', { id, class: 'feld', type: 'text', maxlength: NAME_LENGTH, autocomplete: 'given-name', autocapitalize: 'words', spellcheck: 'false', enterkeyhint: 'done' })
  input.value = me.name
  // Nur Smileys oder „Du" gehen nicht als Name
  const note = h('small', { role: 'status' }), hint = () => { note.textContent = input.value.trim() && !cleanName(input.value) ? `geht nicht, du heißt ${FIGURE_NAMES[figure]}` : 'wenn du magst' }
  input.addEventListener('input', hint)
  // Am Tisch sitzt gleich, wer eingekreist ist
  const show = () => { input.placeholder = FIGURE_NAMES[figure]; hint(); seat(figure) }
  // Am Handy heißt die Taste „Fertig" und schließt nur die Tastatur: Darunter steht noch die Figur zur Wahl
  if (matchMedia('(pointer: coarse)').matches) input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); input.blur() } }); else onEnter(input, main)
  const row = choice('Du sitzt da als', FIGURES.map((f): [Figure, string] => [f, FIGURE_NAMES[f]]), figure, (f) => { figure = f; show() }); row.classList.add('hoch'); show()
  return { input, rows: [h('div', { class: 'wahl-zeile' }, h('label', { for: id }, h('b', null, 'Dein Name'), note), input), row], read: (): Person => ({ name: cleanName(input.value), figure }) }
}

/** Der Umschlag aus dem Menü. `saved`: Hier steht noch ein eigener Tisch */
export function openTogether(host: HTMLElement, o: { me: Person; saved: { them: string | null } | null; seat: (f: Figure) => void }): Promise<TogetherChoice | null> {
  return new Promise((ok) => {
    let choice: TogetherChoice | null = null
    const go = (act: TogetherChoice['act']) => () => { choice = { act, me: who.read() }; s.close() }
    const back = o.saved ? button('Zurück an den Tisch', go('zurueck')) : null, ask = button('Einladen', go('einladen')), code = button('Code eingeben', go('code'))
    if (back) ask.querySelector('span')!.textContent = 'Neu einladen'
    const who = myself(o.me, o.seat, back ?? ask)
    const s = openSheet(host, {
      title: 'Zu zweit', cls: 'klein zuzweit', closable: true, onClose: () => ok(choice),
      sub: o.saved ? undefined : 'Mit jemandem, der gerade woanders sitzt.',
      body: [o.saved ? h('p', null, o.saved.them ? `Dein Tisch mit ${o.saved.them} steht noch. Spielst du an einem anderen, ist diese Partie zu Ende.` : 'Dein Tisch steht noch und wartet auf jemanden.') : null, ...who.rows],
      foot: back ? [back, ask, code] : [ask, code],
    })
    aboveKeyboard(s); if (!o.me.name) focusField(who.input)
  })
}
/** `wrong`: Der letzte Code passte zu keinem Tisch */
export function openCode(host: HTMLElement, wrong: boolean): Promise<string | null> {
  return new Promise((ok) => {
    let code: string | null = null
    const main = button('Dazusetzen', () => { code = readCode(input.value); s.close() })
    const input = h('input', { class: 'feld code', type: 'text', inputmode: 'numeric', autocomplete: 'off', 'aria-label': 'Code, sechs Ziffern', placeholder: '000\u00a0000', enterkeyhint: 'go' })
    input.addEventListener('input', () => {
      // Auch ein ganzer eingefügter Link geht, darin stehen sonst keine Ziffern
      const d = input.value.replace(/\D/g, '').slice(0, CODE_LENGTH), end = input.selectionStart === input.value.length
      const nice = d.length > 3 ? spaced(d) : d
      if (nice !== input.value && end) input.value = nice
      main.disabled = readCode(input.value) === null; note.textContent = ''
    })
    main.disabled = true; onEnter(input, main)
    const note = h('p', { class: 'fehler', role: 'alert' }, wrong ? 'Diesen Tisch gibt es nicht. Stimmt jede Ziffer?' : '')
    const s = openSheet(host, { title: 'Code eingeben', cls: 'klein zuzweit', closable: true, onClose: () => ok(code), body: [h('p', null, 'Lass dir die sechs Ziffern vorlesen.'), input, note], foot: [main] })
    aboveKeyboard(s); focusField(input)
  })
}
/** Der Tisch steht, jetzt fehlt nur noch jemand */
export function openWaiting(host: HTMLElement, o: { code: string; link: string }): Waiting {
  const text = `Setz dich zu mir, wir spielen Scopa! Code: ${spaced(o.code)}\n${o.link}`, IDLE = 'Der Tisch bleibt stehen, auch wenn du kurz woanders bist. Kommt jemand dazu, geht es von selbst los.'
  const status = h('p', { class: 'klein-satz', role: 'status' }, IDLE)
  let cancel = () => {}, done = false
  const cancelled = new Promise<void>((ok) => { cancel = ok })
  const phone = 'share' in navigator && matchMedia('(pointer: coarse)').matches
  const send = button(phone ? 'Link schicken' : 'Per WhatsApp', () => {
    if (phone) navigator.share({ text }).catch(() => { /* doch nicht verschickt */ })
    else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener')
  })
  // Man schickt den Link vielleicht zweimal, der Abschnitt bleibt deshalb dran
  send.toggleAttribute('data-bleibt', true)
  const copy = button('Link kopieren', () => {
    const show = () => { status.replaceChildren('So lautet der Link: ', h('span', { class: 'link' }, o.link)) }
    if (!navigator.clipboard) { show(); return }
    navigator.clipboard.writeText(o.link).then(() => { status.textContent = 'Der Link ist kopiert.' }, show)
  })
  const s = openSheet(host, {
    title: 'Dein Tisch', cls: 'klein zuzweit', firm: true, onClose: () => { if (!done) cancel() },
    body: [h('p', null, 'Schick den Link oder lies den Code vor.'), stamp(h('p', { class: 'code', 'aria-label': `Code ${[...o.code].join(' ')}` }, spaced(o.code)), 44), status],
    foot: [send, copy, button('Abbrechen', () => s.close())],
  })
  return { cancelled, connected(up) { status.textContent = up ? IDLE : 'Keine Verbindung. Ich versuche es weiter.' }, close() { done = true; s.close() } }
}
/** Jemand hat dich eingeladen */
export function openInvited(host: HTMLElement, o: { from: string; rules: Rules; me: Person; saved: { them: string | null } | null; seat: (f: Figure) => void }): Promise<Person | null> {
  return new Promise((ok) => {
    let me: Person | null = null
    const main = button('Mitspielen', () => { me = who.read(); s.close() }), who = myself(o.me, o.seat, main)
    const on = houseRules().filter((r) => r.key !== 'primiera' && (o.rules as unknown as Record<string, boolean>)[r.key]).map((r) => r.title)
    const s = openSheet(host, {
      title: `${o.from} lädt ein`, cls: 'klein zuzweit', closable: true, onClose: () => ok(me),
      sub: `Gespielt wird bis ${o.rules.target}${on.length ? `, mit ${on.join(' und ')}` : ''}${o.rules.primiera ? '' : ', ohne Primiera'}.`,
      body: [o.saved ? h('p', null, o.saved.them ? `Dein Tisch mit ${o.saved.them} steht noch. Spielst du hier mit, ist diese Partie zu Ende.` : 'Du hast selbst einen Tisch offen. Spielst du hier mit, wird er abgeräumt.') : null, ...who.rows], foot: [main],
    })
    aboveKeyboard(s); if (!o.me.name) focusField(who.input)
  })
}
/** Eine schlechte Nachricht. `help`: Neu laden hilft, oder ein neuer Versuch. `true`: Er will es noch einmal versuchen */
export function openTrouble(host: HTMLElement, title: string, text: string, help: 'laden' | 'nochmal' | null = null): Promise<boolean> {
  return new Promise((ok) => {
    let again = false
    const reload = help === 'laden', main = help === 'laden' ? button('Neu laden', () => { s.el.querySelector('.blatt-inhalt p')!.textContent = 'Einen Moment, die neue Fassung kommt.'; void reloadFresh() })
      : help === 'nochmal' ? button('Noch einmal', () => { again = true; s.close() }) : button('Alles klar', () => s.close())
    const s = openSheet(host, { title, cls: 'klein', closable: !reload, firm: reload, onClose: () => ok(again), body: [h('p', null, text)], foot: [main] })
  })
}

/** Streifen am oberen Rand für alles, was die Leitung betrifft */
export class Notice {
  readonly el = h('div', { class: 'meldung', role: 'status' })
  private text: string | null = null
  show(text: string | null) {
    if (text === this.text) return
    this.text = text
    this.el.replaceChildren(...(text ? [thing(h('span', { class: 'papier-streifen' }, text), { seed: 57, line: 1.3, edge: ['cut', 'torn', 'cut', 'torn'] })] : []))
  }
}
