// Wo der Server steht. Die Adresse kommt aus .env.production, beim Weiterbauen aus .env.development.
import { readCode } from './protocol.ts'

const SERVER = (import.meta.env.VITE_SERVER ?? '').trim().replace(/\/+$/, '')
/** Ohne Adresse gibt es kein Spiel zu zweit, das Menü zeigt es dann nicht an */
export const hasServer = SERVER !== ''
export const socketUrl = (path: string) => SERVER.replace(/^http/, 'ws') + path

const PARAM = 'tisch'
/** Einladung zum Verschicken */
export const inviteLink = (code: string) => { const u = new URL('./', location.href); u.search = ''; u.hash = ''; u.searchParams.set(PARAM, code); return u.href }
/** Einladung wieder in die Adresse schreiben, damit sie nach dem Neuladen noch gilt */
export const keepInvite = (code: string) => history.replaceState(history.state, '', inviteLink(code))
/** Code aus der geöffneten Einladung. Danach ist die Adresse wieder sauber, sonst käme die Einladung bei jedem Neuladen. */
export function takeInvite(): string | null {
  const u = new URL(location.href), v = u.searchParams.get(PARAM); if (v === null) return null
  u.searchParams.delete(PARAM); history.replaceState(history.state, '', u.href)
  return readCode(v)
}
