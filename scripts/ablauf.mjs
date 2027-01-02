// Misst, wie ein großer Moment klingt: Alles, was die Szene abspielt, wird mit Musik, Abschneiden und Begrenzer gerechnet wie im Spiel.
// node scripts/ablauf.mjs <szene> [--ort caffe|porto] [--sekunden 7] [--fx 0.9] [--musik 0.5] [--nach ordner/name] [--liste] [--neu] [--port 5183] [--ab 0 --bis 7]
// Szenen: scopa, sieg, settenehmen, scopasette (lab/labor.ts). Was die Szene wann abspielt, wird einmal mitgeschnitten und danach wiederverwendet. Hat sich an src/fx oder lab etwas geändert, geschieht das von selbst neu, mit --neu immer.
// Ausgabe je Zehntelsekunde in dB: gesamt, Musik (die des Moments und die Kapelle), Geräusche. Dazu erster hörbarer Ton der Musik, Spitze und die Rechenzeit der Teile.
// --nach legt Spektrogramm (.png, mit --ab/--bis als Ausschnitt) und Ton (.wav) ab, --liste zeigt die Einsätze.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { open } from './browser.mjs'
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1] }, has = (n) => process.argv.includes(`--${n}`)
const scene = process.argv[2], place = arg('ort', 'caffe'), sec = Number(arg('sekunden', scene === 'sieg' ? 9 : 7)), base = `http://localhost:${arg('port', '5183')}`, out = arg('nach')
const from = Number(arg('ab', 0)), to = Number(arg('bis', sec)), store = join(tmpdir(), 'scopa-ablauf', `${scene}-${place}.json`)
/** Jüngste Änderung unter einem Ordner */
const touched = (dir) => Math.max(...readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => statSync(join(f.parentPath, f.name)).mtimeMs))
if (has('neu') || !existsSync(store) || statSync(store).mtimeMs < Math.max(touched('src/fx'), touched('lab'))) {
  const page = await open({ w: 201, h: 437, dpr: 1 })
  try {
    await page.goto(`${base}/lab/labor.html?szene=${scene}&q=low&ort=${place}`)
    const t0 = Date.now()
    while (!(await page.eval('window.lab?.ready === true'))) { if (Date.now() - t0 > 40000) throw new Error('Labor nicht bereit: ' + page.errors.slice(0, 5).join('\n')); await page.wait(100) }
    const log = await page.eval(`
      const a = lab.fx.audio, log = []; let now = 0
      const note = { play: (n, o) => ({ play: n, o }), duck: (x, s) => ({ duck: [x, s] }), music: (m) => ({ music: m }), reprise: (s) => ({ reprise: s }), stop: (...n) => ({ stop: n }) }
      for (const n of Object.keys(note)) { const was = a[n].bind(a); a[n] = (...x) => { log.push({ at: now, ...note[n](...x) }); was(...x) } }
      lab.run()
      for (; now < 9; now += 1 / 60) await lab.step(1 / 60)
      return JSON.stringify(log)`)
    mkdirSync(dirname(store), { recursive: true }); writeFileSync(store, log)
    if (page.errors.length) console.log('FEHLER:\n' + [...new Set(page.errors)].slice(0, 6).join('\n'))
  } finally { await page.close() }
}
const log = JSON.parse(readFileSync(store, 'utf8'))
if (has('liste')) for (const e of log) console.log(e.at.toFixed(2), e.play ? `${e.play} ${JSON.stringify(e.o ?? {})}` : e.duck ? `Musik zurück ${e.duck}` : e.music ? `Musik ${e.music}` : e.stop ? `Ende ${e.stop}` : `Musik neu in ${e.reprise} s`)
const page = await open({ w: 300, h: 300, dpr: 1, gpu: false })
try {
  // Eine leere Seite vom selben Server, das Spiel selbst braucht es hier nicht
  await page.goto(`${base}/docs/BAUPLAN.md`)
  const d = JSON.parse(await page.eval(`
    const log = ${JSON.stringify(log)}, LEAD = 6, SEC = ${sec}
    const { off, dsp, mom, keys } = await import('/lab/messen.ts')
    const cost = {}; for (const p of new Set(log.filter((e) => e.play && mom.isPart(e.play)).map((e) => e.play))) { const t = performance.now(), b = off.bufferFor(keys.idFor(p, '${place}') + '#0'); cost[p] = [Math.round(performance.now() - t), +b.duration.toFixed(2)] }
    const o = { place: '${place}', lead: LEAD, fx: ${Number(arg('fx', 0.9))}, music: ${Number(arg('musik', 0.5))} }
    const make = async (x) => { const b = await off.renderLog(log, SEC, { ...o, ...x }); return [0, 1].map((c) => b.getChannelData(c).slice(LEAD * 48000)) }
    const [all, tune, rest] = await Promise.all([make({}), make({ only: mom.isPart }), make({ music: 0, only: (n) => !mom.isPart(n) })])
    const line = (ch) => Array.from({ length: Math.floor(SEC * 10) }, (_, i) => +dsp.loudness(ch.map((c) => c.slice(i * 4800, (i + 1) * 4800)), 0.0999).toFixed(1))
    let first = -1; for (let i = 0; i < SEC * 100 && first < 0; i++) if (dsp.loudness(tune.map((c) => c.slice(i * 480, i * 480 + 960)), 0.02) > -32) first = i / 100
    const keep = ${!!out}, L = { gesamt: line(all), musik: line(tune), geraeusche: line(rest) }; let wav = '', png = ''
    if (keep) {
      const pcm = new Int16Array(all[0].length * 2); for (let i = 0; i < all[0].length; i++) { pcm[2 * i] = all[0][i] * 32767; pcm[2 * i + 1] = all[1][i] * 32767 }
      const bytes = new Uint8Array(pcm.buffer); for (let i = 0; i < bytes.length; i += 32768) wav += String.fromCharCode(...bytes.subarray(i, i + 32768)); wav = btoa(wav)
      const A = ${from}, B = ${to}, W = 1400, H = 480, N = 8192, cv = document.createElement('canvas'); cv.width = W; cv.height = H + 110; const g = cv.getContext('2d'), x = all[0].map((v, i) => (v + all[1][i]) / 2), cols = [], re = new Float64Array(N), im = new Float64Array(N); let top = 1e-12
      const cs = [], sn = []; for (let i = 0; i < N / 2; i++) { cs.push(Math.cos(-2 * Math.PI * i / N)); sn.push(Math.sin(-2 * Math.PI * i / N)) }
      for (let c = 0; c < W; c += 2) { const at = Math.round((A + (B - A) * c / W) * 48000) - N / 2; for (let i = 0; i < N; i++) { re[i] = (x[at + i] ?? 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); im[i] = 0 }
        for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { const q = re[i]; re[i] = re[j]; re[j] = q } }
        for (let l = 2; l <= N; l <<= 1) { const m = N / l; for (let k = 0; k < l / 2; k++) { const C = cs[k * m], S = sn[k * m]; for (let i = k; i < N; i += l) { const j = i + l / 2, p = re[j] * C - im[j] * S, q = re[j] * S + im[j] * C; re[j] = re[i] - p; im[j] = im[i] - q; re[i] += p; im[i] += q } } }
        const o2 = new Float64Array(N / 2); for (let i = 0; i < N / 2; i++) { o2[i] = re[i] ** 2 + im[i] ** 2; top = Math.max(top, o2[i]) } cols.push(o2, o2) }
      const img = g.createImageData(W, H); for (let c = 0; c < W; c++) for (let y = 0; y < H; y++) { const f = 50 * 200 ** (1 - y / H), b = f / 48000 * N, i = Math.floor(b), p = cols[c][i] * (1 - b + i) + (cols[c][i + 1] ?? 0) * (b - i), v = Math.max(0, 1 + 10 * Math.log10(p / top + 1e-12) / 70), q = (y * W + c) * 4; img.data[q] = 255 * Math.min(1, v * 1.5); img.data[q + 1] = 255 * v ** 2; img.data[q + 2] = 90 * (1 - v) + 180 * v ** 6; img.data[q + 3] = 255 }
      g.fillStyle = '#111'; g.fillRect(0, 0, W, H + 110); g.putImageData(img, 0, 0); g.font = '12px sans-serif'
      const step = B - A > 4 ? 0.5 : 0.25; for (let s = A; s < B; s += step) { const p = (s - A) / (B - A) * W; g.fillStyle = '#ffffff55'; g.fillRect(p, 0, 1, H + 110); g.fillStyle = '#fff'; g.fillText(s + ' s', p + 3, 12) }
      for (const [f, n] of [[73.4, 'D2'], [146.8, 'D3'], [293.7, 'D4'], [587.3, 'D5'], [1174.7, 'D6'], [2349, 'D7'], [5000, '5k']]) { const y = H * (1 - Math.log(f / 50) / Math.log(200)); g.fillStyle = '#ffffff33'; g.fillRect(0, y, W, 1); g.fillStyle = '#fff'; g.fillText(n, 2, y - 2) }
      for (const [k, col, n] of [['gesamt', '#fff', 0], ['geraeusche', '#fa5', 1], ['musik', '#5cf', 2]]) { g.strokeStyle = g.fillStyle = col; g.beginPath(); L[k].forEach((v, i) => { const s = (i + 0.5) / 10; if (s >= A && s <= B) g.lineTo((s - A) / (B - A) * W, H + 5 - Math.max(-50, Math.min(0, v)) * 2) }); g.stroke(); g.fillText(k, 4 + n * 70, H + 106) }
      png = cv.toDataURL('image/png').split(',')[1]
    }
    return JSON.stringify({ first, L, cost, wav, png, peak: +dsp.peakOf(...all).toFixed(3) })`))
  const f = (v) => String(Math.round(Math.max(-60, v))).padStart(4)
  console.log(`${scene}, ${place}: erster Ton der Musik nach ${d.first.toFixed(2)} s, Spitze ${d.peak}, Teile [Rechenzeit ms, Länge s] ${JSON.stringify(d.cost)}`)
  for (let s = Math.floor(from); s < to; s++) { const cut = (k) => d.L[k].slice(s * 10, s * 10 + 10).map(f).join(''); console.log(`${s}-${s + 1} s  gesamt ${cut('gesamt')} | Musik ${cut('musik')} | Geräusche ${cut('geraeusche')}`) }
  if (out) {
    const p = resolve(out); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p + '.png', Buffer.from(d.png, 'base64'))
    const pcm = Buffer.from(d.wav, 'base64'), head = Buffer.alloc(44); head.write('RIFF', 0); head.writeUInt32LE(36 + pcm.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(2, 22); head.writeUInt32LE(48000, 24); head.writeUInt32LE(192000, 28); head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(pcm.length, 40)
    writeFileSync(p + '.wav', Buffer.concat([head, pcm])); console.log(p + '.png, .wav')
  }
  if (page.errors.length) console.log('FEHLER:\n' + [...new Set(page.errors)].slice(0, 6).join('\n'))
} finally { await page.close() }
