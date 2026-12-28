// Malt den Hafen von Palermo: Hintergrund, Maske, Planken, Gedeck. Eigene Zeichnung, alles aus diesem Skript.
// node scripts/make-harbour.mjs [hafen|planken|gedeck] [--nach ordner] [--entwurf]   (Entwurf: klein und schnell)
import sharp from 'sharp'
import { mkdirSync } from 'node:fs'
const only = process.argv[2]?.startsWith('--') ? undefined : process.argv[2], at = process.argv.indexOf('--nach'), OUT = at > 0 ? process.argv[at + 1] : 'src/assets/porto'
mkdirSync(OUT, { recursive: true })
let seed = 7; const rnd = (a = 1, b) => { seed = (seed * 16807) % 2147483647; const r = seed / 2147483647; return b === undefined ? r * a : a + (b - a) * r }
const INK = '#0b0f1c', f1 = (v) => v.toFixed(1)
const P = { x: -800, y: -260, w: 2624, h: 920 }

// ---------- Hafen ----------
/** Unruhige Linie durch Punkte, wie mit dem Pinsel gezogen */
const rough = (pts, wob = 1.2, step = 14) => { const out = []; for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n + rnd(-wob, wob) * (k ? 1 : 0), a[1] + (b[1] - a[1]) * k / n + rnd(-wob, wob) * (k ? 1 : 0)]) } out.push(pts.at(-1)); return out }
const line = (pts, close = false) => 'M' + pts.map((p) => `${f1(p[0])},${f1(p[1])}`).join('L') + (close ? 'Z' : '')
const shape = (pts, fill, o = '') => `<path d="${line(pts, true)}" fill="${fill}" ${o}/>`
const edge = (w = 1.6, c = INK) => `stroke="${c}" stroke-width="${w}" stroke-linejoin="round"`

function harbour() {
  const lights = [], win = (x, y, w, h, k = 1) => { lights.push(`<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" fill="${rnd() < 0.5 ? '#ffc766' : '#ffb04a'}" opacity="${f1(k)}"/>`) }
  const sky = `<rect x="${P.x}" y="${P.y}" width="${P.w}" height="600" fill="url(#sky)"/>`
  let stars = ''; for (let i = 0; i < 150; i++) { const y = P.y + rnd() ** 1.5 * 380, r = rnd(0.5, 1.5); stars += `<circle cx="${f1(rnd(P.x, P.x + P.w))}" cy="${f1(y)}" r="${f1(r)}" fill="#f3ead0" opacity="${(rnd(0.25, 0.9) * (1 - (y - P.y) / 420)).toFixed(2)}"/>` }
  // Lange, flache Wolkenbänke, von unten angeleuchtet
  const cloud = (x, y, w, h, c, lit) => { const top = [], n = 9; for (let i = 0; i <= n; i++) top.push([x + w * i / n, y - h * Math.sin(Math.PI * i / n) ** 0.7 * rnd(0.55, 1)]); let d = `M${f1(x)},${f1(y)}`; for (let i = 1; i <= n; i++) { const a = top[i - 1], b = top[i]; d += `Q${f1((a[0] + b[0]) / 2)},${f1(Math.min(a[1], b[1]) - h * 0.28)} ${f1(b[0])},${f1(b[1])}` } d += `L${f1(x + w)},${f1(y)}Q${f1(x + w * 0.6)},${f1(y + h * 0.22)} ${f1(x + w * 0.3)},${f1(y + h * 0.06)}Z`
    return `<path d="${d}" fill="${c}"/><path d="M${f1(x + w * 0.05)},${f1(y)}Q${f1(x + w * 0.5)},${f1(y - h * 0.30)} ${f1(x + w * 0.96)},${f1(y)}Q${f1(x + w * 0.55)},${f1(y + h * 0.16)} ${f1(x + w * 0.05)},${f1(y)}Z" fill="${lit}" opacity="0.75"/>` }
  const clouds = cloud(-760, 210, 520, 46, '#33506b', '#b9785f') + cloud(-180, 172, 420, 34, '#2c4a68', '#8f7069') + cloud(560, 128, 520, 38, '#26436a', '#6d6a7d') + cloud(980, 190, 620, 48, '#33506b', '#b9785f') + cloud(300, 238, 420, 26, '#54687a', '#d9916a') + cloud(1420, 110, 420, 32, '#223c62', '#5d6078') + cloud(-560, 90, 380, 28, '#223c62', '#4d5674')

  // Monte Pellegrino, dahinter das Kap
  const far = rough([[250, 332], [330, 314], [400, 306], [470, 312], [540, 300], [610, 320], [660, 332]], 1.5)
  const ridge = [[520, 332], [566, 318], [602, 292], [628, 262], [650, 240], [688, 226], [742, 219], [806, 211], [872, 208], [944, 213], [1002, 214], [1050, 226], [1086, 248], [1130, 262], [1176, 288], [1240, 306], [1320, 322], [1380, 332]]
  const crest = (x) => { const i = Math.max(1, ridge.findIndex((p) => p[0] >= x)), [a, b] = [ridge[i - 1], ridge[i]]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]) }
  let slopes = ''
  for (let x = 566; x < 1330;) { const w = rnd(26, 58), y = crest(x), lean = (x - 880) * 0.16, foot = 334, m = (y + foot) / 2, k = rnd(-9, 9)
    slopes += `<path d="M${f1(x)},${f1(y - 3)}C${f1(x + k)},${f1(m - 14)} ${f1(x + lean * 0.4 - k)},${f1(m)} ${f1(x + lean)},${foot}H${f1(x + lean + w * 1.1)}C${f1(x + lean * 0.5 + w * 0.7)},${f1(m + 12)} ${f1(x + w * 0.55)},${f1(m - 18)} ${f1(x + w * 0.7)},${f1(crest(Math.min(1379, x + w * 0.7)) - 3)}Z" fill="#0e2038" opacity="${rnd(0.30, 0.62).toFixed(2)}"/>`
    slopes += `<path d="M${f1(x - 1)},${f1(y + 5)}C${f1(x + k - 2)},${f1(m - 14)} ${f1(x + lean * 0.4 - k - 2)},${f1(m)} ${f1(x + lean - 3)},${foot - 8}" stroke="${x < 800 ? '#c98a72' : '#6d8794'}" stroke-width="${f1(rnd(1.6, 3.6))}" fill="none" opacity="${(x < 800 ? 0.55 : 0.34).toFixed(2)}" stroke-linecap="round"/>`
    for (let i = 0; i < 7; i++) { const hx = x + w * rnd(0.15, 0.75), hy = y + rnd(14, (foot - y) * 0.8); slopes += `<path d="M${f1(hx)},${f1(hy)}l${f1(rnd(-7, -2))},${f1(rnd(7, 15))}" stroke="#071426" stroke-width="1.3" opacity="0.5" stroke-linecap="round"/>` }
    x += w }
  for (let i = 0; i < 120; i++) { const x = rnd(560, 1340), r = rnd(3, 8); slopes += `<ellipse cx="${f1(x)}" cy="${f1(333 - rnd() ** 2 * 20)}" rx="${f1(r * 1.5)}" ry="${f1(r)}" fill="${rnd() < 0.5 ? '#0d1d30' : '#142a3d'}"/>` }
  let shore = ''; for (let i = 0; i < 64; i++) { const x = rnd(860, 1700), up = rnd() ** 2 * 26; lights.push(`<circle cx="${f1(x)}" cy="${f1(327 - up)}" r="${f1(rnd(0.9, 1.9))}" fill="#ffc870"/>`) }
  const mountain = shape(far, '#4b6a7c') + shape(rough(ridge, 1.4), 'url(#berg)', edge(1.8)) + `<clipPath id="bergform"><path d="${line(ridge, true)}"/></clipPath><g clip-path="url(#bergform)">${slopes}</g>`

  // Stadt am Kai: Häuser in Ocker, Rosa, Terrakotta, im Abendlicht gedämpft
  const wall = ['#7d5a4c', '#8a6a4d', '#6d4c50', '#93745a', '#5f5560', '#7b4a40', '#86705f']
  const house = (x, w, h, c, base = 334) => {
    const y = base - h; let s = `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" fill="${c}" ${edge(1.5)}/><rect x="${f1(x + w * 0.72)}" y="${f1(y)}" width="${f1(w * 0.28)}" height="${f1(h)}" fill="#0f1a30" opacity="0.32"/>`
    s += rnd() < 0.5 ? `<path d="M${f1(x - 3)},${f1(y)}L${f1(x + w / 2)},${f1(y - rnd(7, 13))}L${f1(x + w + 3)},${f1(y)}Z" fill="#6b3a2e" ${edge(1.4)}/>` : `<rect x="${f1(x - 2)}" y="${f1(y - 4)}" width="${f1(w + 4)}" height="5" fill="#4a3a3c" ${edge(1.2)}/>`
    const cols = Math.max(2, Math.floor(w / 15)), rows = Math.max(1, Math.floor((h - 14) / 23))
    for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) { const wx = x + (w / cols) * (k + 0.5) - 3, wy = y + 11 + r * 23; if (rnd() < 0.42) { s += `<rect x="${f1(wx - 1)}" y="${f1(wy - 1)}" width="8" height="13" fill="${INK}"/>`; win(wx, wy, 6, 11) } else s += `<rect x="${f1(wx)}" y="${f1(wy)}" width="6" height="11" fill="#1a2438"/><rect x="${f1(wx - 3)}" y="${f1(wy)}" width="2.6" height="11" fill="#2f5d54"/><rect x="${f1(wx + 6.4)}" y="${f1(wy)}" width="2.6" height="11" fill="#2f5d54"/>`
      if (rnd() < 0.3) s += `<path d="M${f1(wx - 4)},${f1(wy + 13)}h14" stroke="${INK}" stroke-width="2"/>` }
    return s
  }
  const dome = (x, y, r, h = 40) => `<rect x="${x - r * 1.5}" y="${y}" width="${r * 3}" height="${334 - y}" fill="#8a6f58" ${edge()}/><rect x="${x - r}" y="${y - h * 0.5}" width="${r * 2}" height="${h * 0.5}" fill="#9a7d60" ${edge(1.4)}/><path d="M${x - r},${y - h * 0.5}A${r},${r * 1.12} 0 0 1 ${x + r},${y - h * 0.5}Z" fill="#2f6a66" ${edge(1.6)}/><path d="M${x - r * 0.5},${y - h * 0.5}Q${x - r * 0.4},${y - h * 0.5 - r * 0.8} ${x - r * 0.05},${y - h * 0.5 - r * 1.05}" stroke="#6fa39b" stroke-width="3" fill="none" opacity="0.7"/><rect x="${x - 4}" y="${y - h * 0.5 - r * 1.12 - 12}" width="8" height="13" fill="#9a7d60" ${edge(1.2)}/><path d="M${x},${y - h * 0.5 - r * 1.12 - 24}v13M${x - 4},${y - h * 0.5 - r * 1.12 - 19}h8" stroke="${INK}" stroke-width="2"/>`
  let town = ''; for (let x = -800; x < 210;) { const w = rnd(40, 78), h = rnd(58, 128) * (0.72 + 0.28 * Math.sin((x + 800) / 260)); town += house(x, w, h, wall[Math.floor(rnd(wall.length))]); x += w * rnd(0.82, 1.02) }
  town = dome(-330, 236, 34, 56) + dome(60, 252, 26, 44) + town
  for (let x = 1440; x < 1824;) { const w = rnd(36, 66), h = rnd(34, 82); town += house(x, w, h, wall[Math.floor(rnd(wall.length))]); x += w * rnd(0.85, 1.05) }
  for (const [x, w, h] of [[204, 38, 62], [240, 34, 44], [272, 40, 30]]) town += house(x, w, h, wall[Math.floor(rnd(wall.length))])
  town += `<path d="${line(rough([[-800, 332], [330, 332], [336, 344], [-800, 346]], 0.8), true)}" fill="#1c2233" ${edge(1.4)}/><path d="M1430,332H1824V346H1424Z" fill="#1c2233" ${edge(1.4)}/>`

  // Mole mit Leuchtturm
  const mole = shape(rough([[690, 326], [742, 320], [1010, 324], [1090, 334], [1080, 344], [700, 344]], 1.2), '#2a2f3e', edge(1.7)) + `<path d="M700,333H1070" stroke="#4b5566" stroke-width="2" opacity="0.6"/>`
  const tower = `<path d="M761,322L765,262H779L783,322Z" fill="#e9d9b8" ${edge(1.8)}/><path d="M763.4,302L764.6,286H779.6L781.2,302Z" fill="#b8432f"/><path d="M766,262h12" stroke="${INK}" stroke-width="1.4"/><path d="M774,262L776,322H783L779,262Z" fill="#1b2a44" opacity="0.35"/><rect x="762.5" y="258.5" width="19" height="4" fill="#3b2f33" ${edge(1.2)}/><rect x="766" y="244" width="12" height="14.5" fill="#ffd98a" ${edge(1.4)}/><path d="M763.5,244L772,235L780.5,244Z" fill="#b8432f" ${edge(1.4)}/><path d="M772,235v-6" stroke="${INK}" stroke-width="1.6"/>`

  const sea = `<rect x="${P.x}" y="330" width="${P.w}" height="330" fill="url(#sea)"/>`
  let waves = ''
  for (let i = 0; i < 620; i++) { const y = 334 + rnd() ** 1.25 * 160, d = (y - 330) / 160, x = rnd(P.x, P.x + P.w), l = rnd(8, 46) * (0.4 + d * 1.6), near = Math.exp(-(((x - 772) / 60) ** 2)), warm = d < 0.18 || rnd() < near * 0.8
    waves += `<path d="M${f1(x)},${f1(y)}q${f1(l / 2)},${f1(-1.2 - d * 2)} ${f1(l)},0" stroke="${warm ? '#e9a873' : rnd() < 0.5 ? '#4f8f93' : '#0b1c30'}" stroke-width="${f1(0.9 + d * 1.9)}" fill="none" stroke-linecap="round" opacity="${rnd(0.3, 0.8).toFixed(2)}"/>` }
  // Lichter der Stadt stehen als senkrechte Bänder im Wasser
  for (let i = 0; i < 40; i++) { const x = i < 28 ? rnd(-790, 320) : rnd(1430, 1800); for (let k = 0; k < 7; k++) { const y = 350 + k * rnd(7, 12); waves += `<path d="M${f1(x + rnd(-3, 3))},${f1(y)}h${f1(rnd(4, 13))}" stroke="#f0a750" stroke-width="${f1(rnd(1.4, 2.6))}" stroke-linecap="round" opacity="${(0.75 - k * 0.1).toFixed(2)}"/>` } }
  for (let k = 0; k < 14; k++) waves += `<path d="M${f1(269 + rnd(-12, 4))},${f1(372 + k * 8)}h${f1(rnd(10, 26))}" stroke="#ffc063" stroke-width="${f1(rnd(2, 3.4))}" stroke-linecap="round" opacity="${(0.85 - k * 0.05).toFixed(2)}"/>`

  /** Aufgetuchtes Segel an der schrägen Rah: vier Bäuche, dazwischen Bändsel. Ohne `rnd`, sonst verschiebt sich das ganze übrige Bild */
  const furled = (Q) => [0, 1, 2, 3].map((i) => {
    const at = (k) => [0.30 + 0.62 * k, -0.4 - 2.9 * k], a = at(0.04 + i * 0.23), b = at(0.27 + i * 0.23)
    return `<path d="M${Q(...a)}Q${Q((a[0] + b[0]) / 2 + 0.05, (a[1] + b[1]) / 2 + 0.34)} ${Q(...b)}Z" fill="#d8c49a" ${edge(1.6)}/><path d="M${Q(b[0] - 0.012, b[1] - 0.12)}L${Q(b[0] + 0.022, b[1] + 0.2)}" stroke="${INK}" stroke-width="2.2"/>`
  }).join('')
  /** Gozzo: bauchiger Rumpf in bunten Streifen, Auge am Bug */
  const boat = (x, y, w, flip, [a, b, c, d], mast) => {
    const h = w * 0.27, X = (t) => x + (flip ? 1 - t : t) * w, Q = (t, v) => `${f1(X(t))},${f1(y + v * h)}`
    const hull = `M${Q(0, -0.35)}C${Q(0.25, 0.10)} ${Q(0.7, 0.12)} ${Q(1, -0.55)}C${Q(0.985, 0.2)} ${Q(0.93, 0.7)} ${Q(0.84, 1)}L${Q(0.13, 1)}C${Q(0.05, 0.7)} ${Q(0.015, 0.2)} ${Q(0, -0.35)}Z`, id = `r${Math.round(x)}`
    const band = (v0, v1, col) => `<path d="M${Q(-0.02, v0 - 0.42)}C${Q(0.25, v0)} ${Q(0.7, v0)} ${Q(1.02, v0 - 0.62)}L${Q(1.02, v1 - 0.62)}C${Q(0.7, v1)} ${Q(0.25, v1)} ${Q(-0.02, v1 - 0.42)}Z" fill="${col}" ${edge(1)}/>`
    let s = `<ellipse cx="${f1(x + w / 2)}" cy="${f1(y + h * 1.05)}" rx="${f1(w * 0.47)}" ry="${f1(h * 0.16)}" fill="#071320" opacity="0.75"/>`
    if (mast) s += `<path d="M${Q(0.46, 0.1)}L${Q(0.48, -4.1)}" stroke="${INK}" stroke-width="7"/><path d="M${Q(0.46, 0.1)}L${Q(0.48, -4.1)}" stroke="#7a5236" stroke-width="4"/><path d="M${Q(0.30, -0.4)}L${Q(0.92, -3.3)}" stroke="${INK}" stroke-width="7.5"/><path d="M${Q(0.30, -0.4)}L${Q(0.92, -3.3)}" stroke="#e7d3a6" stroke-width="5"/>${furled(Q)}<path d="M${Q(0.48, -4)}L${Q(0.01, -0.3)}M${Q(0.48, -4)}L${Q(0.99, -0.5)}" stroke="${INK}" stroke-width="1.3" fill="none"/>`
    s += `<path d="M${Q(0.06, -0.24)}C${Q(0.3, 0.05)} ${Q(0.7, 0.05)} ${Q(0.95, -0.42)}C${Q(0.7, -0.24)} ${Q(0.3, -0.24)} ${Q(0.06, -0.24)}Z" fill="#2b1d1a" ${edge(1.2)}/>`
    s += `<clipPath id="${id}"><path d="${hull}"/></clipPath><g clip-path="url(#${id})"><path d="${hull}" fill="${a}"/>${band(0.2, 0.42, b)}${band(0.42, 0.62, c)}${band(0.62, 1.7, d)}<path d="M${Q(0, 1.05)}L${Q(1, 1.05)}L${Q(1, 0.5)}C${Q(0.6, 0.85)} ${Q(0.3, 0.85)} ${Q(0, 0.6)}Z" fill="#081428" opacity="0.45"/><rect x="${f1(x - 6)}" y="${f1(y - h)}" width="${f1(w + 12)}" height="${f1(h * 2.4)}" fill="url(#${x < 560 ? 'rumpfR' : 'rumpfL'})"/><path d="M${Q(0.06, 0.24)}C${Q(0.3, 0.44)} ${Q(0.7, 0.44)} ${Q(0.94, 0.02)}" stroke="#fff1cf" stroke-width="1.6" fill="none" opacity="0.4"/></g><path d="${hull}" fill="none" ${edge(2.2)}/>`
    const ex = X(0.87), ey = y + h * 0.02; s += `<ellipse cx="${f1(ex)}" cy="${f1(ey)}" rx="5.4" ry="3.6" fill="#f6ecd2" ${edge(1.3)}/><circle cx="${f1(ex)}" cy="${f1(ey)}" r="1.8" fill="${INK}"/>`
    for (let k = 0; k < 9; k++) { const yy = y + h * 1.12 + k * h * 0.12, ww = w * (0.8 - k * 0.07); s += `<path d="M${f1(x + w / 2 - ww / 2 + rnd(-7, 7))},${f1(yy)}h${f1(ww * rnd(0.3, 0.7))}" stroke="${[a, b, c, d][k % 4]}" stroke-width="${f1(rnd(1.6, 3))}" opacity="${(0.55 - k * 0.05).toFixed(2)}" stroke-linecap="round"/>` }
    return s
  }
  const blue = '#2f6fa3', white = '#efe4c8', red = '#c23b2a', yellow = '#e0a52e', turq = '#3f9c95', green = '#2f7d5c'
  const boats = boat(40, 388, 210, false, [blue, white, red, turq], true) + boat(792, 392, 214, true, [red, yellow, white, blue], false) + boat(-400, 384, 190, true, [turq, white, yellow, red], true) + boat(1160, 386, 230, false, [white, red, green, blue], true) + boat(-690, 378, 150, false, [yellow, blue, white, red], false) + boat(1540, 380, 170, true, [blue, yellow, red, white], false)

  // Kaimauer mit Pollern, Netzen und Zitronen
  let stones = ''; for (let r = 0; r < 4; r++) { let x = P.x - rnd(40); const y = 492 + r * 34; while (x < P.x + P.w) { const w = rnd(70, 150); stones += `<path d="${line(rough([[x + 2, y + 2], [x + w - 2, y + 2], [x + w - 2, y + 32], [x + 2, y + 32]], 1.2, 26), true)}" fill="${['#1f222d', '#262833', '#1b1e29', '#2b2c36'][Math.floor(rnd(4))]}" ${edge(1.8)}/><path d="M${f1(x + 8)},${f1(y + 6)}h${f1(w - 22)}" stroke="#4a4b59" stroke-width="1.4" opacity="0.5"/>`; x += w } }
  const quay = `<rect x="${P.x}" y="484" width="${P.w}" height="180" fill="#12141d"/>${stones}<path d="${line(rough([[P.x, 474], [P.x + P.w, 474], [P.x + P.w, 494], [P.x, 494]], 1.1, 40), true)}" fill="#3b3a44" ${edge(2)}/><path d="M${P.x},478H${P.x + P.w}" stroke="#74706f" stroke-width="2" opacity="0.55"/>`
  const bollard = (x) => `<ellipse cx="${x}" cy="480" rx="26" ry="5" fill="#0b0f1c" opacity="0.6"/><path d="M${x - 14},480L${x - 11},446H${x + 11}L${x + 14},480Z" fill="#3a2a2a" ${edge(2)}/><path d="M${x - 19},447C${x - 19},432 ${x + 19},432 ${x + 19},447Z" fill="#5a3b34" ${edge(2)}/><path d="M${x - 12},441q9,-6 18,-4" stroke="#c08a62" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M${x - 15},463q15,7 30,0M${x - 15},470q15,7 30,0" stroke="${INK}" stroke-width="7" fill="none"/><path d="M${x - 15},463q15,7 30,0M${x - 15},470q15,7 30,0" stroke="#b99a68" stroke-width="4" fill="none"/>`
  const crate = (x, y) => { let s = `<path d="M${x},${y - 34}H${x + 92}L${x + 88},${y}H${x + 4}Z" fill="#6b4630" ${edge(2)}/>`; for (let i = 0; i < 11; i++) { const lx = x + 10 + (i % 6) * 14.5 + (i > 5 ? 7 : 0), ly = y - 38 - (i > 5 ? 11 : 0); s += `<ellipse cx="${f1(lx)}" cy="${f1(ly)}" rx="9.4" ry="7.6" fill="#efbf2c" ${edge(1.6)} transform="rotate(${f1(rnd(-30, 30))} ${f1(lx)} ${f1(ly)})"/><path d="M${f1(lx - 5)},${f1(ly - 3)}q3,-3 6,-2" stroke="#fff0a8" stroke-width="1.8" fill="none" stroke-linecap="round"/>` } s += `<path d="M${x + 78},${y - 46}q14,-12 24,-4q-10,10 -24,4Z" fill="#3f7a4c" ${edge(1.5)}/>`; for (const v of [0.22, 0.58]) s += `<path d="M${x + 1},${y - 34 + v * 34}H${x + 91}" stroke="${INK}" stroke-width="2"/>`; return s + `<path d="M${x + 5},${y - 30}H${x + 70}" stroke="#a8764c" stroke-width="2" opacity="0.8"/>` }
  const net = (x, w) => { const id = `n${Math.round(x + 900)}`, heap = `M${x},480C${x + 4},458 ${x + w * 0.12},446 ${x + w * 0.26},449C${x + w * 0.36},434 ${x + w * 0.56},436 ${x + w * 0.64},446C${x + w * 0.80},440 ${x + w * 0.97},456 ${x + w},480Z`; let s = `<ellipse cx="${x + w / 2}" cy="481" rx="${w * 0.54}" ry="5" fill="${INK}" opacity="0.6"/><path d="${heap}" fill="#4a3a2c" ${edge(2)}/><clipPath id="${id}"><path d="${heap}"/></clipPath><g clip-path="url(#${id})">`
    for (let i = -6; i < w / 9 + 6; i++) s += `<path d="M${f1(x + i * 9)},482q${f1(rnd(8, 14))},-26 ${f1(rnd(26, 34))},-52M${f1(x + i * 9)},482q${f1(-rnd(8, 14))},-26 ${f1(-rnd(26, 34))},-52" stroke="#b08d5c" stroke-width="1.15" fill="none" opacity="0.8"/>`
    s += `<path d="M${x + w * 0.30},436C${x + w * 0.38},456 ${x + w * 0.34},470 ${x + w * 0.28},482M${x + w * 0.66},438C${x + w * 0.60},456 ${x + w * 0.68},470 ${x + w * 0.72},482" stroke="${INK}" stroke-width="7" fill="none" opacity="0.45"/></g>`
    s += `<path d="M${x + w * 0.06},468C${x + w * 0.25},452 ${x + w * 0.42},470 ${x + w * 0.58},456S${x + w * 0.86},452 ${x + w * 0.95},470" stroke="${INK}" stroke-width="3.4" fill="none"/><path d="M${x + w * 0.06},468C${x + w * 0.25},452 ${x + w * 0.42},470 ${x + w * 0.58},456S${x + w * 0.86},452 ${x + w * 0.95},470" stroke="#d9c79c" stroke-width="1.6" fill="none"/>`
    for (const [t, y] of [[0.13, 462], [0.27, 459], [0.42, 463], [0.56, 458], [0.71, 454], [0.86, 459]]) s += `<rect x="${f1(x + w * t - 6)}" y="${y - 4.5}" width="12" height="9" rx="4" fill="${t < 0.2 || t === 0.56 ? '#c2452f' : '#c98f52'}" ${edge(1.5)} transform="rotate(${f1(rnd(-25, 25))} ${f1(x + w * t)} ${y})"/>`
    return s }
  const front = quay + bollard(-540) + crate(-300, 477) + net(-150, 190) + bollard(96) + crate(118, 477) + net(806, 150) + bollard(1010) + crate(1110, 477) + net(1270, 210) + bollard(1560)

  // Laternen an Pfosten mit geschwungenem Arm
  const lantern = (x, y, side, bright) => { const px = x - side * 47
    return `<rect x="${px - 6}" y="${y - 92}" width="12" height="${484 - y + 92}" fill="#4a3226" ${edge(2.2)}/><path d="M${px + side * 3},${y - 80}V478" stroke="${bright ? '#c07a3c' : '#6a4a38'}" stroke-width="3.4" opacity="0.8"/><path d="M${px},${y - 70}C${px + side * 14},${y - 92} ${x + side * 6},${y - 84} ${x},${y - 50}" stroke="${INK}" stroke-width="8.4" fill="none"/><path d="M${px},${y - 70}C${px + side * 14},${y - 92} ${x + side * 6},${y - 84} ${x},${y - 50}" stroke="#80603c" stroke-width="4.4" fill="none"/><path d="M${px},${y - 40}Q${px + side * 20},${y - 46} ${px + side * 26},${y - 72}" stroke="${INK}" stroke-width="5" fill="none"/><path d="M${px},${y - 40}Q${px + side * 20},${y - 46} ${px + side * 26},${y - 72}" stroke="#80603c" stroke-width="2.4" fill="none"/>
      <path d="M${x - 5},${y - 50}h10v8h-10Z" fill="#80603c" ${edge(1.6)}/><path d="M${x - 27},${y - 22}L${x - 12},${y - 43}H${x + 12}L${x + 27},${y - 22}Z" fill="#6b4a32" ${edge(2.4)}/><path d="M${x - 22},${y - 21}H${x + 22}L${x + 15},${y + 26}H${x - 15}Z" fill="url(#glas)" ${edge(2.6)}/><path d="M${x},${y - 21}V${y + 26}M${x - 12},${y - 21}L${x - 8.4},${y + 26}M${x + 12},${y - 21}L${x + 8.4},${y + 26}" stroke="${INK}" stroke-width="2"/><path d="M${x - 18},${y + 26}H${x + 18}L${x + 11},${y + 35}H${x - 11}Z" fill="#6b4a32" ${edge(2.2)}/><circle cx="${x}" cy="${y + 39}" r="4" fill="#80603c" ${edge(1.6)}/><path d="M${x - 20},${y - 27}L${x - 9},${y - 40}" stroke="#e8b468" stroke-width="2.4" stroke-linecap="round"/>` }
  const lamps = lantern(269, 199, 1, true) + lantern(1238, 199, -1, true), glow = [[269, 199], [1238, 199]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="250" fill="url(#schein)"/><ellipse cx="${x}" cy="496" rx="240" ry="92" fill="url(#pfuetze)" style="mix-blend-mode:screen"/>`).join('')
  const defs = `<defs>
    <linearGradient id="sky" gradientUnits="userSpaceOnUse" x1="0" y1="${P.y}" x2="0" y2="334"><stop offset="0" stop-color="#0a1230"/><stop offset="0.34" stop-color="#13254c"/><stop offset="0.62" stop-color="#1f4766"/><stop offset="0.80" stop-color="#4b7682"/><stop offset="0.90" stop-color="#c98766"/><stop offset="1" stop-color="#f2ab68"/></linearGradient>
    <linearGradient id="sea" gradientUnits="userSpaceOnUse" x1="0" y1="330" x2="0" y2="490"><stop offset="0" stop-color="#c98f6c"/><stop offset="0.10" stop-color="#5d7f86"/><stop offset="0.36" stop-color="#1f4f60"/><stop offset="1" stop-color="#0c2136"/></linearGradient>
    <linearGradient id="berg" gradientUnits="userSpaceOnUse" x1="0" y1="205" x2="0" y2="334"><stop offset="0" stop-color="#20395a"/><stop offset="1" stop-color="#2d4a62"/></linearGradient>
    <linearGradient id="glas" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffcf72"/><stop offset="0.55" stop-color="#fff0b8"/><stop offset="1" stop-color="#ffb84e"/></linearGradient>
    <radialGradient id="schein"><stop offset="0" stop-color="#ffb950" stop-opacity="0.62"/><stop offset="0.25" stop-color="#f59a3c" stop-opacity="0.30"/><stop offset="0.6" stop-color="#e07b2c" stop-opacity="0.09"/><stop offset="1" stop-color="#e07b2c" stop-opacity="0"/></radialGradient>
    <radialGradient id="pfuetze"><stop offset="0" stop-color="#b8682a" stop-opacity="0.72"/><stop offset="0.45" stop-color="#8a4a20" stop-opacity="0.34"/><stop offset="1" stop-color="#5a2c14" stop-opacity="0"/></radialGradient>
    <linearGradient id="rumpfR"><stop offset="0" stop-color="#050c1c" stop-opacity="0.72"/><stop offset="0.45" stop-color="#050c1c" stop-opacity="0.34"/><stop offset="0.78" stop-color="#ffb45a" stop-opacity="0.10"/><stop offset="1" stop-color="#050c1c" stop-opacity="0.24"/></linearGradient>
    <linearGradient id="rumpfL"><stop offset="0" stop-color="#050c1c" stop-opacity="0.24"/><stop offset="0.22" stop-color="#ffb45a" stop-opacity="0.08"/><stop offset="0.55" stop-color="#050c1c" stop-opacity="0.34"/><stop offset="1" stop-color="#050c1c" stop-opacity="0.72"/></linearGradient>
    <linearGradient id="tief" gradientUnits="userSpaceOnUse" x1="0" y1="${P.y}" x2="0" y2="660"><stop offset="0" stop-color="#03060f" stop-opacity="0.5"/><stop offset="0.35" stop-color="#03060f" stop-opacity="0.12"/><stop offset="0.62" stop-color="#03060f" stop-opacity="0"/><stop offset="0.80" stop-color="#03060f" stop-opacity="0.12"/><stop offset="0.93" stop-color="#03060f" stop-opacity="0.6"/></linearGradient>
    <filter id="korn" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.62" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 0.02  0 0 0 0 0.03  0 0 0 0 0.08  2.6 0 0 0 -1.12"/></filter>
    <filter id="hell" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.66" numOctaves="2" seed="17"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 0.88  0 0 0 0 0.68  2.6 0 0 0 -1.42"/></filter>
    <filter id="fleck" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.02 0.035" numOctaves="4" seed="23"/><feColorMatrix values="0 0 0 0 0.02  0 0 0 0 0.04  0 0 0 0 0.10  2.4 0 0 0 -1.02"/></filter>
    <filter id="wolkig" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency="0.006 0.02" numOctaves="4" seed="9"/><feColorMatrix values="0 0 0 0 0.04  0 0 0 0 0.07  0 0 0 0 0.16  1.6 0 0 0 -0.62"/></filter>
    <filter id="pinsel" x="-0.02" y="-0.02" width="1.04" height="1.04"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="2"/><feDisplacementMap in="SourceGraphic" scale="3.2" xChannelSelector="R" yChannelSelector="G"/></filter>
    <filter id="schwarz"><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"/></filter><filter id="blau"><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 1  0 0 0 1 0"/></filter></defs>`
  const things = mountain + town, near = mole + tower, full = `<rect x="${P.x}" y="${P.y}" width="${P.w}" height="${P.h}"`
  const svg = (inner, w, h) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${P.x} ${P.y} ${P.w} ${P.h}" preserveAspectRatio="none">${defs}${inner}</svg>`)
  const Z = process.argv.includes('--entwurf') ? 0.6 : 1.25, W = Math.round(P.w * Z), H = Math.round(P.h * Z)
  const paint = svg(`<g filter="url(#pinsel)">${sky}${stars}${clouds}${things}${sea}${waves}${near}${lights.join('')}${boats}${front}${lamps}</g>${glow}${full} filter="url(#wolkig)" opacity="0.5"/>${full} filter="url(#fleck)" opacity="0.17"/>${full} fill="url(#tief)"/>${full} filter="url(#korn)" opacity="0.27"/>${full} filter="url(#hell)" opacity="0.13"/>`, W, H)
  const mask = svg(`${full} fill="#f00"/><g filter="url(#pinsel)"><g filter="url(#schwarz)">${things}</g><rect x="${P.x}" y="330" width="${P.w}" height="330" fill="#0f0"/><g filter="url(#schwarz)">${near}${boats}${front}${lamps}</g><g style="mix-blend-mode:screen" filter="url(#blau)">${lights.join('')}</g></g>`, Math.round(P.w / 2), Math.round(P.h / 2))
  return Promise.all([sharp(paint, { limitInputPixels: false }).webp({ quality: 80 }).toFile(`${OUT}/hafen.webp`), sharp(mask).flatten({ background: '#000' }).png({ palette: false, compressionLevel: 9 }).toFile(`${OUT}/masken.png`)])
}

// ---------- Planken ----------
async function planks() {
  const N = 1280, V = 96, w = N / 5, tones = ['#86b3a8', '#7daba1', '#90baae', '#79a69d', '#8ab4a6']; let s = ''
  for (let i = 0; i < 5; i++) {
    s += `<rect x="${i * w}" y="0" width="${w}" height="${N + V}" fill="${tones[i]}"/>`
    const tile = (draw) => { for (const dy of [-N, 0, N]) s += `<g transform="translate(${i * w} ${dy})">${draw}</g>` }
    // Längs laufende Pinselstriche, dann Stellen ohne Farbe
    for (let k = 0; k < 46; k++) { const x = rnd(6, w - 6), y = rnd(N), l = rnd(120, 620); tile(`<path d="M${f1(x)},${f1(y)}c${f1(rnd(-5, 5))},${f1(l * 0.3)} ${f1(rnd(-5, 5))},${f1(l * 0.6)} ${f1(rnd(-4, 4))},${f1(l)}" stroke="${rnd() < 0.5 ? '#5f9087' : '#a9cdbf'}" stroke-width="${f1(rnd(1, 6))}" fill="none" opacity="${rnd(0.14, 0.42).toFixed(2)}" stroke-linecap="round"/>`) }
    for (let k = 0; k < 13; k++) { const edgeSide = rnd() < 0.72, x = edgeSide ? (rnd() < 0.5 ? rnd(0, 12) : w - rnd(0, 12)) : rnd(24, w - 24), y = rnd(N), h = rnd(40, edgeSide ? 240 : 110), b = rnd(4, edgeSide ? 17 : 9), pts = []
      for (let t = 0; t <= 12; t++) pts.push([x + b * Math.sin(Math.PI * t / 12) ** 0.6 * rnd(0.5, 1), y + h * t / 12]); for (let t = 12; t >= 0; t--) pts.push([x - b * Math.sin(Math.PI * t / 12) ** 0.6 * rnd(0.5, 1), y + h * t / 12])
      tile(`<path d="${line(pts, true)}" fill="#a37a55" stroke="#4f7a72" stroke-width="2.4"/><path d="M${f1(x)},${f1(y + h * 0.15)}v${f1(h * 0.7)}" stroke="#7d5636" stroke-width="${f1(rnd(1, 2.6))}" opacity="0.7"/>`) }
    for (const y of [rnd(60, 200), rnd(680, 860)]) for (const x of [26, w - 26]) tile(`<circle cx="${f1(x + rnd(-4, 4))}" cy="${f1(y)}" r="7.5" fill="#6b5a4c" stroke="#33443f" stroke-width="2.6"/><path d="M${f1(x - 3)},${f1(y - 3)}q3,-3 6,-1" stroke="#c7b49a" stroke-width="2" fill="none"/>`)
  }
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${N}" height="${N + V}"><defs><filter id="p" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency="0.03 0.012" numOctaves="3" seed="5" stitchTiles="stitch"/><feDisplacementMap in="SourceGraphic" scale="7" xChannelSelector="R" yChannelSelector="G"/></filter><filter id="k" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency="0.4 0.06" numOctaves="3" seed="3" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0.13  0 0 0 0 0.20  0 0 0 0 0.19  1.3 0 0 0 -0.52"/></filter></defs><g filter="url(#p)">${s}</g><rect width="${N}" height="${N + V}" filter="url(#k)" opacity="0.5"/></svg>`)
  // Nahtlos: Das Stück hinter dem unteren Rand liegt weich auslaufend über dem oberen
  const all = await sharp(svg).flatten({ background: tones[0] }).png().toBuffer(), fade = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${N}" height="${V}"><linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0.04" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><rect width="${N}" height="${V}" fill="url(#a)"/></svg>`)
  const over = await sharp(all).extract({ left: 0, top: N, width: N, height: V }).ensureAlpha().composite([{ input: fade, blend: 'dest-in' }]).png().toBuffer()
  return sharp(await sharp(all).extract({ left: 0, top: 0, width: N, height: N }).composite([{ input: over, left: 0, top: 0 }]).png().toBuffer()).webp({ quality: 86 }).toFile(`${OUT}/planken.webp`)
}

// ---------- Gedeck ----------
async function plate() {
  let rim = ''; const c = 360, R = 340
  for (let i = 0; i < 16; i++) { const a = i * 22.5; rim += `<g transform="rotate(${a} ${c} ${c})"><path d="M${c},${c - R + 18}q26,22 0,54q-26,-32 0,-54Z" fill="${i % 2 ? '#e3a72c' : '#2c5f9e'}" stroke="#14305c" stroke-width="3.4"/><path d="M${c - 44},${c - R + 48}q22,-26 38,-6M${c + 44},${c - R + 48}q-22,-26 -38,-6" stroke="#2f7d5c" stroke-width="5" fill="none" stroke-linecap="round"/></g>` }
  const lemon = (x, y, r, rot) => { let s = `<g transform="translate(${x} ${y}) rotate(${rot})"><circle r="${r}" fill="#f0c22e" stroke="#1b1a22" stroke-width="4"/><circle r="${r * 0.84}" fill="#fff3bf"/>`; for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283, b = a + 0.58, q = r * 0.76; s += `<path d="M${f1(Math.cos(a + 0.29) * r * 0.1)},${f1(Math.sin(a + 0.29) * r * 0.1)}L${f1(Math.cos(a) * q)},${f1(Math.sin(a) * q)}A${f1(q)},${f1(q)} 0 0 1 ${f1(Math.cos(b) * q)},${f1(Math.sin(b) * q)}Z" fill="#f8d648" stroke="#e0a823" stroke-width="1.5"/>` } return s + '</g>' }
  let ice = ''; for (let i = 0; i < 90; i++) { const a = rnd(6.283), d = Math.sqrt(rnd()) * 92, x = 318 + Math.cos(a) * d, y = 330 + Math.sin(a) * d; ice += `<path d="M${f1(x)},${f1(y)}l${f1(rnd(-13, 13))},${f1(rnd(-10, 10))}l${f1(rnd(-12, 12))},${f1(rnd(-10, 10))}Z" fill="${['#fffbe2', '#f7ecb0', '#fff6cb', '#e9d98d'][Math.floor(rnd(4))]}" opacity="0.9"/>` }
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="720" height="720"><defs><radialGradient id="t" cx="0.36" cy="0.32" r="0.8"><stop offset="0" stop-color="#fffaf0"/><stop offset="0.7" stop-color="#efe2c6"/><stop offset="1" stop-color="#c3ae92"/></radialGradient><filter id="p"><feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="2" seed="8"/><feDisplacementMap in="SourceGraphic" scale="6" xChannelSelector="R" yChannelSelector="G"/></filter><filter id="k" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency="0.5" numOctaves="3" seed="6"/><feColorMatrix values="0 0 0 0 0.10  0 0 0 0 0.08  0 0 0 0 0.10  0.9 0 0 0 -0.42"/></filter><clipPath id="rund"><circle cx="${c}" cy="${c}" r="${R}"/></clipPath></defs>
    <g filter="url(#p)"><circle cx="${c}" cy="${c}" r="${R}" fill="url(#t)" stroke="#1b1a22" stroke-width="7"/><circle cx="${c}" cy="${c}" r="${R - 9}" fill="none" stroke="#2c5f9e" stroke-width="9"/>${rim}<circle cx="${c}" cy="${c}" r="${R - 84}" fill="none" stroke="#2c5f9e" stroke-width="6"/><circle cx="${c}" cy="${c}" r="${R - 98}" fill="#f6ead0" stroke="#e3a72c" stroke-width="5"/>
    <ellipse cx="342" cy="358" rx="138" ry="134" fill="#6f5b4c" opacity="0.38"/><circle cx="318" cy="330" r="128" fill="#d9ebe4" stroke="#1b1a22" stroke-width="6"/><circle cx="318" cy="330" r="116" fill="#a9ccc6" opacity="0.8"/><circle cx="318" cy="330" r="106" fill="#f3e39c" stroke="#7d8a70" stroke-width="3"/>${ice}<path d="M222,268A116,116 0 0 1 300,216" stroke="#ffffff" stroke-width="9" fill="none" stroke-linecap="round"/>
    <path d="M322,300c-34,-46 6,-74 34,-70c10,34 -2,62 -34,70Z" fill="#4d9a5c" stroke="#173a2a" stroke-width="4.5"/><path d="M322,300c2,-44 52,-44 66,-20c-16,26 -46,30 -66,20Z" fill="#63b06b" stroke="#173a2a" stroke-width="4.5"/><path d="M324,298q14,-34 28,-60M326,298q28,-14 56,-16" stroke="#173a2a" stroke-width="2.4" fill="none"/>${lemon(432, 446, 62, 20)}</g>
    <g clip-path="url(#rund)"><rect width="720" height="720" filter="url(#k)" opacity="0.35"/></g></svg>`)
  await sharp(svg).webp({ quality: 88, alphaQuality: 95 }).toFile(`${OUT}/gedeck.webp`)
  await sharp(svg).resize(10, 10).toBuffer()
}
if (!only || only === 'hafen') await harbour()
if (!only || only === 'planken') await planks()
if (!only || only === 'gedeck') await plate()
