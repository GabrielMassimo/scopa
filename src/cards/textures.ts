import * as THREE from 'three'
import { rankOf, SETTEBELLO, suitOf, type CardId } from '../game/types.ts'

// Zwei Sätze: groß (640 breit) für den Rechner, klein (448) fürs Handy, dort nie größer im Bild. Das Settebello wird riesig gezeigt und ist immer groß
const big = import.meta.glob<string>('../assets/cards/*.webp', { eager: true, query: '?url', import: 'default' })
const small = import.meta.glob<string>('../assets/cards/klein/*.webp', { eager: true, query: '?url', import: 'default' })
const bigUrl = (name: string) => big[`../assets/cards/${name}.webp`], smallUrl = (name: string) => small[`../assets/cards/klein/klein-${name}.webp`]

/** Ersatzbild, falls eine Datei fehlt */
function placeholder(text: string, color: string) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 415
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.fillStyle = '#fbf8f0'; g.fillRect(0, 0, 256, 415)
  g.fillStyle = color; g.font = 'bold 120px Georgia'; g.textAlign = 'center'; g.fillText(text, 128, 240)
  return c
}
const COLORS = { ori: '#d99a1c', coppe: '#c2321f', spade: '#22478f', bastoni: '#2c6b3f' }

const OPTIONS: ImageBitmapOptions = { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }
let bitmaps: Promise<boolean> | null = null
/** Entpackt dieser Browser Bilder im Hintergrund und dreht sie dabei richtig herum? Ältere iPhones übergehen das Drehen stillschweigend */
const canBitmap = () => (bitmaps ??= (async () => {
  try {
    const c = document.createElement('canvas'); c.width = 1; c.height = 2
    const g = c.getContext('2d', { willReadFrequently: true })!
    g.fillStyle = '#f00'; g.fillRect(0, 0, 1, 1); g.fillStyle = '#00f'; g.fillRect(0, 1, 1, 1)
    const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('leer')))))
    const b = await createImageBitmap(blob, OPTIONS)
    g.drawImage(b, 0, 0); b.close()
    return g.getImageData(0, 0, 1, 1).data[2]! > 200
  } catch { return false }
})())

type Picture = ImageBitmap | HTMLImageElement | HTMLCanvasElement
async function picture(url: string): Promise<Picture> {
  // Sofort anfordern, die Prüfung läuft nebenher
  const got = fetch(url).then((r) => (r.ok ? r.blob() : null), () => null)
  if (await canBitmap()) {
    const blob = await got
    if (blob) try { return await createImageBitmap(blob, OPTIONS) } catch { /* gewöhnlicher Weg */ }
  }
  // Ältere Geräte, oder der Rahmen verbietet fetch
  return new THREE.ImageLoader().loadAsync(url)
}

export interface CardTextures {
  /** Die Texturen gibt es sofort, die Bilder kommen nach */
  faces: THREE.Texture[]; back: THREE.Texture
  /** Wartet auf die Bilder und legt sie in kleinen Portionen auf die Grafikeinheit. Danach ist ihr Arbeitsspeicher wieder frei. */
  upload(onProgress?: (part: number) => void): Promise<void>
}
export function loadCardTextures(renderer: THREE.WebGLRenderer, large: boolean, onProgress?: (part: number) => void): CardTextures {
  interface Entry { tex: THREE.Texture; get: () => Promise<Picture>; spare: () => Picture; here: Promise<void> }
  const all: Entry[] = []
  let done = 0
  /** Bild einsetzen. Entpackte Bilder stehen schon auf dem Kopf, die übrigen dreht erst die Grafikeinheit. */
  const put = (tex: THREE.Texture, img: Picture) => { tex.dispose(); tex.image = img; tex.flipY = !(typeof ImageBitmap === 'function' && img instanceof ImageBitmap); tex.needsUpdate = true }
  const one = (name: string, spare: () => Picture, always = false) => {
    const tex = new THREE.Texture()
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
    // Fehlt der eine Satz (z. B. ohne Netz), tut es der andere
    const urls = [bigUrl(name), smallUrl(name)]; if (!large && !always) urls.reverse()
    const get = async () => { for (const u of urls) if (u) try { return await picture(u) } catch { /* nächster Satz */ } return spare() }
    all.push({ tex, get, spare, here: get().then((img) => { put(tex, img); onProgress?.(++done / 41) }) })
    return tex
  }
  const back = one('back', () => placeholder('S', '#7c1f1a')), faces = Array.from({ length: 40 }, (_, id: CardId) => {
    const s = suitOf(id), r = rankOf(id)
    return one(`${s}-${r}`, () => placeholder(String(r), COLORS[s]), id === SETTEBELLO)
  })
  const upload = async (onUp?: (part: number) => void) => {
    let n = 0
    for (const { tex, here } of all) {
      await here
      renderer.initTexture(tex)
      if (typeof ImageBitmap === 'function' && tex.image instanceof ImageBitmap) tex.image.close()
      if (++n % 4 === 0) { onUp?.(n / all.length); await new Promise((ok) => setTimeout(ok)) }
    }
  }
  // Verliert das Handy die Grafik, sind die Bilder weg: sofort Ersatz einsetzen, nach der Rückkehr neu laden
  renderer.domElement.addEventListener('webglcontextlost', () => { for (const e of all) put(e.tex, e.spare()) })
  renderer.domElement.addEventListener('webglcontextrestored', () => { for (const e of all) e.here = e.get().then((img) => put(e.tex, img)); void upload() })
  return { faces, back, upload }
}
