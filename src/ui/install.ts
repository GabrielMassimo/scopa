// App-Installation und Betrieb ohne Internet. Alles hier ist freiwillig: Ohne Service Worker (einzelne Seite,
// eingebetteter Rahmen, privater Modus) läuft das Spiel genauso, es darf nie ein Fehler entstehen.
import { h } from './dom.ts'
import { button } from './sheet.ts'

interface InstallPrompt extends Event { prompt(): Promise<unknown> }
let offer: InstallPrompt | null = null
try { addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e as InstallPrompt }); addEventListener('appinstalled', () => { offer = null }) } catch { /* egal */ }

const framed = () => { try { return window.top !== window.self } catch { return true } }
export const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

/** Legt alle Dateien für den Betrieb ohne Internet ab. Neue Fassungen gelten beim nächsten Start. */
export function keepOffline() {
  try {
    if (!import.meta.env.PROD || framed() || !/^https?:$/.test(location.protocol) || !document.querySelector('link[rel=manifest]') || !('serviceWorker' in navigator)) return
    navigator.serviceWorker.register('./sw.js', { scope: './' }).then((r) => r.update()).catch(() => {})
  } catch { /* Seite ohne Service Worker */ }
}
/** Lädt neu und wartet vorher kurz, bis eine neue Fassung bereitliegt. Sonst käme noch einmal die alte */
export async function reloadFresh() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration()
    if (reg) await Promise.race([new Promise((ok) => setTimeout(ok, 12_000)), (async () => {
      await reg.update(); const next = reg.installing ?? reg.waiting; if (!next) return
      await new Promise<void>((ok) => { const look = () => { if (next.state === 'activated' || next.state === 'redundant') ok() }; next.addEventListener('statechange', look); look() })
    })()])
  } catch { /* dann eben so */ }
  location.reload()
}
/** Abschnitt „Als App", nur dort, wo es geht */
export function installPart(): HTMLElement | null {
  if (framed() || standalone() || !document.querySelector('link[rel=manifest]')) return null
  const ios = isIos(), o = offer
  if (!ios && !o) return null
  return h('section', null, h('h3', null, 'Als App'),
    h('p', null, ios ? 'Tippe in Safari auf Teilen (in neueren Fassungen hinter den drei Punkten) und dann auf „Zum Home-Bildschirm“. Danach startet Scopa im Vollbild und läuft auch ohne Internet.' : 'Scopa lässt sich installieren, startet dann im eigenen Fenster und läuft auch ohne Internet.'),
    o ? button('Installieren', () => { void o.prompt().catch(() => {}); offer = null }, 'blatt-verweis') : null)
}
