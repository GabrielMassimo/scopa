import type { CardId, HandScore, Level, Player, Rules } from '../game/types.ts'
import type { Figure, Person } from '../net/protocol.ts'
import { saveSettings, type Settings, type Stats } from '../app/settings.ts'
import type { PlaceId } from '../stage/places.ts'
import { h, sound } from './dom.ts'
import { openAbout, openRules } from './guide.ts'
import { Hud } from './hud.ts'
import { keepOffline } from './install.ts'
import { Menu } from './menu.ts'
import { Notice, openCode, openInvited, openTogether, openTrouble, openWaiting, type TogetherChoice, type Waiting } from './online.ts'
import { openHandResult, openMatchResult } from './results.ts'
import { thing } from './print/things.ts'
import { openSettings, type SettingsAccess } from './settings.ts'
import { button, closeAll, openSheet } from './sheet.ts'

export interface HandCardInfo { id: CardId; /** z. B. „7 der Ori, nimmt 3 und 4" */ label: string; selected: boolean }
export interface OptionInfo { cards: CardId[]; /** zum Vorlesen */ label: string; selected: boolean }

/** Oberfläche über der 3D-Szene (DOM). Das Spiel ruft nur diese Methoden. */
export interface Ui {
  /** Startbildschirm. Erfüllt sich mit der Wahl. `resume` nur, wenn eine Partie offen ist. Einstellungen ändert die Oberfläche selbst über `onSettings`. */
  menu(o: { resume: boolean; stats: Stats }): Promise<'neu' | 'weiter' | 'zuzweit'>
  /** Zu zweit: einladen, Code eingeben oder zurück an den eigenen Tisch. `seat` zeigt die gewählte Figur */
  together(o: { me: Person; saved: { them: string | null } | null; seat: (f: Figure) => void }): Promise<TogetherChoice | null>
  askCode(wrong: boolean): Promise<string | null>
  waiting(o: { code: string; link: string }): Waiting
  invited(o: { from: string; rules: Rules; me: Person; saved: { them: string | null } | null; seat: (f: Figure) => void }): Promise<Person | null>
  /** Blatt mit einer schlechten Nachricht */
  trouble(title: string, text: string, help?: 'laden' | 'nochmal' | null): Promise<boolean>
  /** Streifen am oberen Rand: Verbindung, Warten. `null` nimmt ihn weg */
  notice(text: string | null): void
  /** Anzeigen während der Partie ein- oder ausblenden. `rules`: Regeln dieser Partie, sie können von den Einstellungen abweichen. `human`: gegen einen Menschen */
  game(show: boolean, rules?: Rules, human?: boolean): void
  names(me: string, opponent: string): void
  score(score: [number, number], target: number): void
  /** genommene Karten und Scope der laufenden Handrunde, Rest im Stapel */
  piles(cards: [number, number], scope: [number, number], deck: number): void
  /** `table`: was auf dem Tisch liegt, zum Vorlesen. `lying`: wie viele Karten das sind, danach richtet sich der Platz für den Hinweis */
  turn(p: Player | null, table?: string, lying?: number): void
  /** Großer Auftritt: Namen und Zähler machen der Szene Platz */
  spot(on: boolean): void
  /** Sprechblase des Gegners. `at` gibt laufend den Ort seines Mundes in Bildpunkten an */
  speak(text: string, at: () => { x: number; y: number }, dur: number): void
  /** Nur zum Vorlesen: was gerade gespielt wurde */
  tell(text: string): void
  /** Kurzer Hinweis über der Hand, null blendet aus */
  hint(text: string | null, now?: boolean): void
  /** Bedienung ohne Maus und Finger: unsichtbare Knöpfe je Handkarte */
  hand(cards: HandCardInfo[], onPick: (i: number) => void): void
  /** Auswahl, wenn eine Karte Verschiedenes nehmen kann. Leere Liste blendet aus */
  options(list: OptionInfo[], onPick: (i: number) => void): void
  /** Fläche zum Überspringen. Zwei schnelle Tipps heißen `all`: gleich bis zum Ende */
  skippable(on: boolean, onSkip?: (all: boolean) => void, label?: string): void
  /** Nach der Auszählung, bis „Weiter" getippt wird. Das Protokoll steht in `score` */
  handResult(o: { score: HandScore; total: [number, number]; target: number; names: [string, string] }): Promise<void>
  /** `score`: Abrechnung der letzten Runde. `level`: wessen Wappentier auf dem Plakat steht */
  matchResult(o: { winner: Player; score: HandScore; target: number; total: [number, number]; names: [string, string]; stats: Stats; level: Level }): Promise<'neu' | 'menue'>
  /** Die 3D-Grafik ist weg und kommt nicht zurück: Neuladen anbieten */
  lost(on: boolean): void
  /** Ladebalken 0..1, danach ausblenden */
  loading(part: number): void
  onSettings(f: (s: Settings) => void): void
  /** Der gewählte Ort ließ sich nicht laden: Anzeige und Einstellung zurück auf diesen */
  place(p: PlaceId): void
  /** Spieler will zurück ins Menü */
  onQuit(f: () => void): void
  /** Pausenblatt offen: Animationen und Gegner halten an */
  onPause(f: (paused: boolean) => void): void
}

export function createUi(host: HTMLElement, settings: Settings): Ui {
  let current = settings, changed: (s: Settings) => void = () => {}, quit: () => void = () => {}, paused: (on: boolean) => void = () => {}
  /** Partie wird gerade verlassen: keine neuen Blätter mehr öffnen */
  let leaving = false, skip: ((all: boolean) => void) | null = null, since = 0, tapped = -9999, gone: { close(): void } | null = null, playing: Rules | null = null, versus = false
  const access: SettingsAccess = { get: () => current, set(patch) { current = { ...current, ...patch }; saveSettings(current); changed(current) } }

  const about = () => openAbout(host), rules = () => openRules(host, playing ?? current.rules), prefs = () => openSettings(host, access, about, versus)
  const menu = new Menu(host, access, { rules, settings: prefs, about })
  const pause = () => {
    let asking = false
    // Mit Maus oder Finger bedient: Fokus vom Menüknopf lösen, sonst landen die Spieltasten dort
    const resume = () => { paused(false); hud.pause(false); if (!document.querySelector(':focus-visible')) (document.activeElement as HTMLElement | null)?.blur() }
    paused(true); hud.pause(true)
    const s = openSheet(host, {
      title: versus ? 'Menü' : 'Pause', cls: 'klein', closable: true, body: [], onClose: () => { if (!asking) resume() },
      foot: [button('Weiterspielen', () => s.close()), button('Regeln', rules), button('Einstellungen', prefs), button('Partie verlassen', () => ask())],
    })
    const ask = () => {
      asking = true; s.close()
      const q = openSheet(host, {
        title: 'Partie verlassen?', cls: 'klein', closable: true, onClose: resume,
        body: [h('p', null, versus ? 'Dein Platz bleibt frei. Im Menü kommst du über „Zu zweit“ zurück an den Tisch.' : 'Der Stand bleibt gespeichert. Du kannst im Menü jederzeit weiterspielen.')],
        foot: [button('Verlassen', () => { q.close(); leaving = true; hud.show(false); skip?.(true); quit() }), button('Hierbleiben', () => q.close())],
      })
    }
  }
  const hud = new Hud(() => pause()), notice = new Notice()
  const skipLabel = h('span', null, '')
  const skipper = h('button', { type: 'button', class: 'ueberspringen', hidden: true, onclick: () => {
    // Erst ab dem Moment, in dem der Hinweis zu lesen ist: Ein Tipp vom letzten Stich soll nicht die Show kosten
    const now = performance.now(); if (now - since < 1500) return
    sound('uiTap'); const all = now - tapped < 1200; tapped = now; skip?.(all)
  } }, thing(h('span', { class: 'papier-streifen' }, skipLabel), { seed: 66, line: 1.3, edge: ['cut', 'torn', 'cut', 'torn'] }))
  addEventListener('keydown', (e) => {
    if (skipper.hidden || e.repeat || !/^(Enter| |Escape)$/.test(e.key) || (e.target instanceof HTMLElement && e.target.closest('button, input, dialog')) || document.querySelector('dialog[open]')) return
    e.preventDefault(); skipper.click()
  })
  // Die Fläche liegt unter der Anzeige, „Menü“ bleibt erreichbar
  host.append(skipper, hud.el, menu.el, notice.el)
  // Ohne diesen Zuhörer zeigt Safari auf dem iPhone keine gedrückten Knöpfe
  host.addEventListener('touchstart', () => {}, { passive: true })

  return {
    menu(o) { leaving = false; playing = null; closeAll(host); hud.show(false); return menu.ask(o) },
    together: (o) => openTogether(host, o),
    askCode: (wrong) => openCode(host, wrong),
    waiting: (o) => openWaiting(host, o),
    invited: (o) => openInvited(host, o),
    trouble: (title, text, help) => { closeAll(host); return openTrouble(host, title, text, help) },
    notice: (text) => notice.show(text),
    game(show, r, human = false) { playing = show ? r ?? null : null; versus = show && human; if (show) { leaving = false; if (menu.byKeyboard) hud.focusHand(); menu.byKeyboard = false } else closeAll(host); hud.show(show) },
    names: (me, opponent) => hud.setNames(me, opponent),
    score: (s, target) => hud.score(s, target),
    piles: (cards, scope, deck) => hud.piles(cards, scope, deck),
    turn: (p, table, lying) => hud.turn(p, table, lying),
    spot: (on) => hud.spot(on),
    speak: (text, at, dur) => hud.speak(text, at, dur),
    tell: (t) => hud.say(t),
    hint: (t, now) => hud.hint(t, now),
    hand: (cards, pick) => hud.hand(cards, pick),
    options: (list, pick) => hud.options(list, pick),
    skippable(on, onSkip, label = 'Tippen: weiter. Doppelt: zum Ergebnis') {
      skip = on ? onSkip ?? null : null; since = performance.now(); tapped = -9999; skipLabel.replaceChildren(...(label.match(/[^.]+\.?/g) ?? []).flatMap((t) => [h('span', { class: 'satzteil' }, t.trim()), ' ']))
      skipper.hidden = !on || leaving; hud.counting(on)
      if (on && leaving) skip?.(true)
    },
    // Beim Verlassen bricht das Spiel selbst ab, das Versprechen bleibt dann offen
    handResult: (o) => (leaving ? new Promise(() => {}) : openHandResult(host, o)),
    matchResult: (o) => openMatchResult(host, o),
    lost(on) {
      if (!on) { gone?.close(); gone = null; return }
      if (gone) return
      gone = openSheet(host, {
        title: 'Kurz neu laden', cls: 'klein', firm: true, onClose: () => { gone = null },
        body: [h('p', null, 'Dein Gerät hat die 3D-Grafik beendet. Nach dem Neuladen geht es im Menü mit derselben Partie weiter.')],
        foot: [button('Neu laden', () => location.reload())],
      })
    },
    loading(part) {
      const el = document.getElementById('laden'); if (!el) return
      el.style.setProperty('--voll', part.toFixed(3)); el.setAttribute('aria-valuenow', String(Math.round(part * 100)))
      if (part >= 1 && !el.hasAttribute('data-fertig')) { el.setAttribute('data-fertig', ''); el.inert = true; keepOffline(); setTimeout(() => el.remove(), 1500) }
    },
    onSettings(f) { changed = f },
    place(p) { current = { ...current, place: p }; saveSettings(current); dispatchEvent(new CustomEvent('ui-ort')) },
    onQuit(f) { quit = f },
    onPause(f) { paused = f },
  }
}
