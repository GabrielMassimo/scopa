import * as THREE from 'three'
import { Clock } from '../core/clock.ts'
import { QUALITY, type Quality, type QualityLevel } from '../core/util.ts'
import { CameraRig } from './camera.ts'
import { Post } from './post.ts'

/** Zeichenfläche, Szene, Licht, Kamera und Bildlauf. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly clock = new Clock()
  readonly rig: CameraRig
  readonly post: Post
  readonly q: Quality
  readonly lamp: THREE.SpotLight
  readonly moon: THREE.DirectionalLight
  readonly fill: THREE.HemisphereLight
  width = 1
  height = 1
  private running = false
  private last = 0
  private frame = 0
  private resizers = new Set<(w: number, h: number) => void>()
  private slow = 0
  private mean = 0.016
  private probe: { from: number; mean: number; time: number; sum: number; n: number } | null = null
  private brake = 2
  /** Sofort zeichnen, auch in der Pause (Größe hat sich geändert) */
  private due = false
  private count = 0
  /** Wird vor jedem gezeichneten Bild gerufen, wenn alle Bewegungen fertig gerechnet sind */
  beforeDraw: () => void = () => {}
  /** Etwas bewegt sich ohne die Uhr (Karte am Finger): Schatten in diesem Bild neu zeichnen */
  stirred = false
  private ratio: number

  constructor(canvas: HTMLCanvasElement, level: QualityLevel) {
    this.q = QUALITY[level]
    this.ratio = this.q.pixelRatio
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false })
    r.toneMapping = THREE.NoToneMapping // macht der letzte Schritt in post.ts
    r.shadowMap.enabled = true
    r.shadowMap.type = THREE.PCFShadowMap
    r.shadowMap.autoUpdate = false // siehe step
    r.setClearColor(0x0a0f1a, 1)
    this.rig = new CameraRig(this.clock)
    this.scene.fog = new THREE.FogExp2(0x0e1524, 0.0045)

    // Papier liegt bei etwa 0.95 (Bildwert um 238): knapp unter der Schwelle des Glühens (1.05), sonst überstrahlen Karten im Glanz der Lampe
    // Warme Lampe über dem Tisch, wirft die Schatten. Sitzt etwas vor der Mitte, damit auch die Handkarten vorn volles Licht haben
    const l = this.lamp = new THREE.SpotLight(0xfffaf4, 385, 40, 0.63, 0.4, 2)
    l.position.set(-2.4, 12.6, 2.5)
    l.target.position.set(0, 0, 0.9)
    l.castShadow = true
    l.shadow.mapSize.setScalar(this.q.shadows)
    l.shadow.camera.near = 4; l.shadow.camera.far = 22
    l.shadow.bias = -0.0004; l.shadow.normalBias = 0.01; l.shadow.radius = 3.5
    // Kühles Mondlicht vom Fenster her als Kante
    this.moon = new THREE.DirectionalLight(0x8fb2ff, 0.4)
    this.moon.position.set(5, 7, -14)
    this.fill = new THREE.HemisphereLight(0xd2d4e2, 0x4a3524, 0.7)
    // Die Spiegelwelt ist stark orange. Als Flächenlicht zählt sie nur wenig, sonst wird das Kartenweiß gelb. Metalle gleichen das über envMapIntensity aus
    this.scene.environmentIntensity = 0.25
    this.scene.add(l, l.target, this.moon, this.fill)
    this.post = new Post(r, this.scene, this.rig.camera, this.clock, this.q)
    this.resize()
  }
  onResize(f: (w: number, h: number) => void) { this.resizers.add(f); f(this.width, this.height); return () => { this.resizers.delete(f) } }
  resize() {
    const oldW = this.width, oldH = this.height
    const el = this.renderer.domElement.parentElement ?? document.body
    const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight)
    this.width = w; this.height = h
    const ratio = Math.min(devicePixelRatio || 1, this.ratio)
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(w, h, false)
    this.post.resize(w, h, ratio)
    this.due = true
    this.rig.resize(w / h)
    // Ändert die Notbremse nur die Schärfe, bleibt die Kamera in Ruhe
    if (w !== oldW || h !== oldH) for (const f of this.resizers) f(w, h)
  }
  /** Ein Bild. Im Labor mit festem Schritt aufgerufen. */
  step(real: number, draw = true) {
    this.clock.advance(real)
    this.rig.update(real, this.clock.time)
    if (!draw) { this.stirred = true; return }
    this.beforeDraw()
    // Liegt alles still, reicht der Schatten in jedem dritten Bild: Er kostet fast so viel wie das Bild selbst
    this.renderer.shadowMap.needsUpdate = this.stirred || this.clock.pending > 0 || this.count % 3 === 0
    this.count++; this.stirred = false
    this.post.render(real)
  }
  start() {
    if (this.running) return
    this.running = true
    this.last = performance.now()
    const loop = (now: number) => {
      if (!this.running) return
      this.frame = requestAnimationFrame(loop)
      // In der Pause steht alles, fünf Bilder je Sekunde genügen. Handys mit 120 Hz zeichnen jedes zweite Bild, das schont Akku und Wärme
      const gap = now - this.last, idle = this.clock.paused
      if (!this.due && (idle ? gap < 200 : this.q.level !== 'high' && gap < 9.5)) return
      const real = Math.min(0.05, gap / 1000)
      this.last = now; this.due = false
      if (!idle) this.watch(real)
      this.step(real)
    }
    this.frame = requestAnimationFrame(loop)
  }
  stop() { this.running = false; cancelAnimationFrame(this.frame) }
  /** Kommt das Gerät dauerhaft nicht mit, wird etwas gröber gezeichnet */
  private watch(real: number) {
    if (this.brake <= 0) return
    const p = this.probe
    if (p) {
      // Probe: Wurde es mit halb so vielen Bildpunkten wirklich schneller? Im Stromsparmodus deckelt das iPhone die Bildfolge, dann hilft gröber zeichnen nichts
      p.time += real
      if (p.time < 0.35) return
      p.sum += real; p.n++
      if (p.time < 1.5) return
      const better = p.sum / p.n < p.mean * 0.88
      this.ratio = better ? Math.max(1, p.from - 0.25) : p.from
      if (!better) this.brake--
      this.probe = null; this.slow = 0; this.mean = 0.016
      this.resize()
      return
    }
    this.mean = this.mean * 0.92 + real * 0.08
    this.slow = this.slow * 0.98 + (real > 0.024 ? 1 : 0) * 0.02
    if (this.slow > 0.6 && Math.min(devicePixelRatio || 1, this.ratio) > 1) {
      const from = Math.min(devicePixelRatio || 1, this.ratio)
      this.probe = { from, mean: this.mean, time: 0, sum: 0, n: 0 }
      this.ratio = Math.max(1, from * 0.7); this.resize()
    }
  }
}
