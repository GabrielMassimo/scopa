// Gehört zum Service Worker (siehe vite.config.ts). Wer eine Einladung antippt und noch eine alte Fassung auf dem Handy hat,
// sieht erst einmal die alte, und die kennt keine Einladungen. Ist die neue da, lädt sie diese eine Seite neu.
// Seiten, die Einladungen kennen, antworten auf die Frage (src/main.ts) und bleiben in Ruhe: Dort tippt vielleicht gerade jemand seinen Namen.
const kennt = (c) => new Promise((ok) => {
  const { port1, port2 } = new MessageChannel()
  port1.onmessage = () => ok(true); setTimeout(() => ok(false), 2000); c.postMessage('einladung?', [port2])
})
self.addEventListener('activate', (e) => {
  e.waitUntil(self.clients.claim().then(() => self.clients.matchAll({ type: 'window' })).then((list) => Promise.all(
    list.filter((c) => new URL(c.url).searchParams.has('tisch')).map(async (c) => {
      // Auf das Laden nicht warten: Die Seite käme erst, wenn dieses Ereignis vorbei ist
      if (!(await kennt(c))) c.navigate(c.url).catch(() => {})
    }))))
})
