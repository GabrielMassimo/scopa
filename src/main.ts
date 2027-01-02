import './ui/styles.css'
import { Game } from './app/game.ts'
import { rim } from './app/rim.ts'
import { autoQuality, loadSettings } from './app/settings.ts'
import { setup, warmUp } from './app/setup.ts'
import { GUEST } from './app/talk.ts'
import { hasServer, takeInvite } from './net/address.ts'
import { loadTable } from './net/remote.ts'
import { createUi } from './ui/ui.ts'

// Einladung in der Adresse, oder das Handy hat die Seite mitten in einer Partie zu zweit neu geladen: gleich an den Tisch
const invite = hasServer ? takeInvite() : null, table = loadTable(), way = !hasServer ? null : invite ?? (table && !table.left && Date.now() - table.at < 3 * 3_600_000 ? 'zurueck' : null)
// Eine neue Fassung liegt bereit und fragt, ob diese Seite Einladungen schon kennt (public/auffrischen.js). Die alte antwortet nicht und wird neu geladen
if (hasServer) navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data === 'einladung?') e.ports[0]?.postMessage(true) }); navigator.serviceWorker?.startMessages()
const host = document.getElementById('app')!, settings = loadSettings(), ui = createUi(host, settings)
ui.loading(0)
const fx = await setup(host, settings.quality === 'auto' ? autoQuality() : settings.quality, settings.place, ui.loading)
await warmUp(fx, GUEST[settings.level])
ui.loading(1); rim.start()
addEventListener('ui-ton', (e) => fx.audio.play((e as CustomEvent<'uiTap' | 'uiOpen'>).detail))
addEventListener('resize', () => fx.stage.resize())
// Wächst die Seite auf dem iPhone nach, meldet sich nicht immer das Fenster
new ResizeObserver(() => { if (host.clientWidth !== fx.stage.width || host.clientHeight !== fx.stage.height) fx.stage.resize() }).observe(host)
document.addEventListener('visibilitychange', () => { if (document.hidden) { fx.audio.suspend(); fx.stage.stop() } else { fx.audio.resume(); fx.stage.start() } })
// Handys werfen die 3D-Grafik im Hintergrund manchmal weg. Meist kommt sie von selbst zurück, sonst hilft nur Neuladen
const canvas = fx.stage.renderer.domElement
let waiting = 0
const checkGraphics = () => { clearTimeout(waiting); if (!document.hidden && fx.stage.renderer.getContext().isContextLost()) waiting = window.setTimeout(() => ui.lost(true), 3000) }
canvas.addEventListener('webglcontextlost', checkGraphics)
canvas.addEventListener('webglcontextrestored', () => { clearTimeout(waiting); ui.lost(false) })
document.addEventListener('visibilitychange', checkGraphics)
// Das iPhone gibt den Ton nur beim Loslassen eines Tipps frei
for (const t of ['click', 'touchend'] as const) addEventListener(t, () => void fx.audio.unlock(), { once: true, capture: true })
if (matchMedia('(hover: hover)').matches) addEventListener('pointermove', (e) => fx.stage.rig.lean((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1))
fx.stage.start()
const game = new Game(fx, ui, settings)
if (import.meta.env.DEV) (window as unknown as { spiel: Game }).spiel = game
void game.run(way)
