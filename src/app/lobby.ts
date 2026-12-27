// Vor der Partie zu zweit: einladen, dazusetzen, zurückkommen. Am Ende sitzen beide am Tisch, oder es geht zurück ins Menü.
import type { Rules } from '../game/types.ts'
import { keepInvite } from '../net/address.ts'
import { type Figure, FIGURE_NAMES, type Person } from '../net/protocol.ts'
import { abandon, loadTable, Lost, Remote, type SavedTable } from '../net/remote.ts'
import type { Ui } from '../ui/ui.ts'
import { loadMe, saveMe } from './settings.ts'

const PATIENCE = 12_000
/** So sieht einen der andere: Ohne eigenen Namen heißt man wie seine Figur */
const named = (p: Person): Person => ({ ...p, name: p.name || FIGURE_NAMES[p.figure] })
/** Überschrift, Satz, und was hilft */
export function lostText(why: Lost['why'], name = 'Dein Gegenüber'): [title: string, text: string, help: 'laden' | 'nochmal' | null] {
  switch (why) {
    case 'geht': return ['Leerer Stuhl', `${name} ist aufgestanden und hat den Tisch verlassen.`, null]
    case 'stumm': return ['Keine Verbindung', 'Ich erreiche den Tisch nicht. Hast du Internet?', 'nochmal']
    case 'voll': return ['Schon besetzt', 'An diesem Tisch sitzen schon zwei. Gehörst du dazu? Dann öffne Scopa dort, wo du angefangen hast.', null]
    case 'woanders': return ['Woanders geöffnet', 'Diese Partie läuft jetzt in einem anderen Fenster weiter.', null]
    case 'alt': return ['Neue Fassung', 'Scopa ist hier noch in einer alten Fassung offen. Lade neu, dann passt ihr wieder zusammen.', 'laden']
    case 'unbekannt': return ['Tisch abgeräumt', 'Diesen Tisch gibt es nicht mehr. Lass dich neu einladen oder mach selbst einen auf.', null]
  }
}

/** `way`: Code aus einem Einladungslink, „zurueck" an den gemerkten Tisch, `null`: über das Menü. `seat` zeigt die gewählte Figur am Tisch */
export async function lobby(ui: Ui, rules: () => Rules, seat: (f: Figure) => void, way: string | 'zurueck' | null): Promise<Remote | null> {
  let table: Remote | null = null
  const saved = loadTable()
  /** Dauert es, steht oben, dass etwas geschieht */
  const busy = async <T>(p: Promise<T>): Promise<T> => { const late = setTimeout(() => ui.notice('Einen Moment …'), 600); try { return await p } finally { clearTimeout(late); ui.notice(null) } }
  const give = () => { if (saved) abandon(saved) }

  const waiting = async (t: Remote) => {
    const sheet = ui.waiting({ code: t.code!, link: t.link }); t.onState = () => sheet.connected(t.up)
    try { if (await Promise.race([t.begun().then(() => true), sheet.cancelled.then(() => false)])) return t } finally { t.onState = () => {}; sheet.close() }
    t.leave(); return null
  }
  const back = async (s: SavedTable) => {
    const t = table = Remote.back(s); await busy(t.seated(PATIENCE))
    if (!t.them) return waiting(t)
    await t.begun(); return t
  }
  const visit = async (code: string, me: Person | null) => {
    if (saved?.code === code) return back(me ? { ...saved, me: named(me) } : saved)
    const t = table = Remote.visit(code), seen = await busy(t.look(PATIENCE))
    if (seen === 'placed') { t.resume(named(me ?? loadMe() ?? nobody)); if (!t.them) { give(); return waiting(t) } }
    else {
      const known = me ?? (await ui.invited({ from: seen.host.name, rules: seen.rules, me: loadMe() ?? nobody, saved, seat }))
      if (!known) { t.pause(); return null }
      saveMe(known); await busy(t.sit(named(known)))
    }
    // Den alten Tisch erst aufgeben, wenn der neue Platz sicher ist
    give(); await t.begun(); return t
  }
  const nobody: Person = { name: '', figure: 'nino' }
  /** Antwortet der Server nicht, geht es auf Wunsch gleich noch einmal los. Die Einladung müsste man sonst neu heraussuchen */
  const reach = async (go: () => Promise<Remote | null>): Promise<Remote | null> => {
    for (;;) try { return await go() } catch (e) { if (!(e instanceof Lost) || e.why !== 'stumm') throw e; if (!(await ui.trouble(...lostText(e.why)))) return null }
  }

  try {
    if (way === 'zurueck') return saved ? await reach(() => back(saved)) : null
    if (way !== null) return await reach(() => visit(way, null))
    const pick = await ui.together({ me: loadMe() ?? nobody, saved, seat }); if (!pick) return null
    saveMe(pick.me)
    if (pick.act === 'zurueck' && saved) return await reach(() => back({ ...saved, me: named(pick.me) }))
    if (pick.act === 'einladen') return await reach(async () => { const t = table = Remote.invite(named(pick.me), rules()); await busy(t.seated(PATIENCE)); give(); return await waiting(t) })
    for (let wrong = false; ; wrong = true) {
      const code = await ui.askCode(wrong); if (!code) return null
      try { return await reach(() => visit(code, pick.me)) } catch (e) { if (!(e instanceof Lost) || e.why !== 'unbekannt') throw e }
    }
  } catch (e) {
    const code = (table as Remote | null)?.code
    if (!(e instanceof Lost)) { (table as Remote | null)?.pause(); throw e }
    if (e.why === 'alt' && code) keepInvite(code)
    await ui.trouble(...lostText(e.why)); return null
  }
}
