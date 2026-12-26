import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { damp, lerp, smooth } from '../../core/util.ts'
import type { Stage } from '../stage.ts'

const TAPS = 30
/**
 * Der Raum wird für sich in ein kleineres Bild gezeichnet, wie durch ein lichtstarkes Objektiv weichgezeichnet
 * (Lichter werden zu Scheiben) und als Hintergrund hinter den Tisch gelegt. Das ist schöner und billiger,
 * als ihn scharf in voller Auflösung mitzuzeichnen.
 */
export class Lens {
  readonly backdrop: THREE.Mesh
  /** 0 = scharf auf den Tisch, 1 = Schärfe zieht zum Fenster */
  pull = 0
  /** Zeichenaufrufe und Dreiecke des Raums, nur zum Prüfen */
  readonly stats = { calls: 0, triangles: 0, frames: 0 }
  private focus = 0
  private room: THREE.WebGLRenderTarget
  private soft: THREE.WebGLRenderTarget
  private cam = new THREE.PerspectiveCamera(45, 1, 2, 700)
  private quad: FullScreenQuad
  private blur: THREE.ShaderMaterial
  private seen = new Float64Array(20)
  private age = 99
  private stage: Stage
  /** Meldet 0..1, wie steil von oben geschaut wird */
  private onAim: (steep: number) => void
  private scene: THREE.Scene
  private size = new THREE.Vector2()
  private ink = new THREE.Color()

  constructor(stage: Stage, scene: THREE.Scene, onAim: (steep: number) => void) {
    this.stage = stage; this.scene = scene; this.onAim = onAim
    const level = stage.q.level, o = { type: THREE.HalfFloatType }
    this.room = new THREE.WebGLRenderTarget(4, 4, { ...o, samples: level === 'high' ? 4 : 2, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
    this.soft = new THREE.WebGLRenderTarget(4, 4, { ...o, depthBuffer: false })
    const spiral = Array.from({ length: TAPS }, (_, i) => { const r = Math.sqrt((i + 0.6) / TAPS), a = i * 2.399963; return new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, r) })
    this.blur = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: { tRoom: { value: this.room.texture }, uPx: { value: new THREE.Vector2() }, uBlur: { value: 0 }, uInv: { value: 0.07 }, uMax: { value: 20 }, uTap: { value: spiral } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        uniform sampler2D tRoom; uniform vec2 uPx; uniform float uBlur, uInv, uMax; uniform vec3 uTap[${TAPS}]; varying vec2 vUv;
        float coc(float a){ return min(abs(a * 0.25 - uInv) * uBlur, uMax); }
        void main(){
          vec4 c = textureLod(tRoom, vUv, 0.0); float R = max(coc(c.a), coc(textureLod(tRoom, vUv, 4.0).a));
          float lod = clamp(log2(max(1.0, R * 1.9 / ${Math.sqrt(TAPS).toFixed(3)})), 0.0, 4.0); vec3 sum = c.rgb * 0.8; float w = 0.8;
          for (int i = 0; i < ${TAPS}; i++) {
            float r = uTap[i].z * R; vec4 s = textureLod(tRoom, vUv + uTap[i].xy * R * uPx, lod);
            float k = smoothstep(r - 1.5, r + 0.5, coc(s.a) + 0.8) * (0.8 + 0.45 * uTap[i].z); sum += s.rgb * k; w += k;
          }
          gl_FragColor = vec4(sum / w, 1.0);
        }`,
    })
    this.quad = new FullScreenQuad(this.blur)
    this.backdrop = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, uniforms: { tSoft: { value: this.soft.texture } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: 'uniform sampler2D tSoft; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(tSoft, vUv).rgb, 1.0); }',
    }))
    this.backdrop.name = 'cafe'; this.backdrop.frustumCulled = false; this.backdrop.renderOrder = -1000
    this.backdrop.onBeforeRender = (r, _s, camera) => { if (camera === stage.rig.camera) this.draw(r, camera as THREE.PerspectiveCamera) }
  }
  /** Programme schon beim Laden übersetzen, für genau das Ziel, in das später gezeichnet wird */
  compile() { const r = this.stage.renderer, t = r.getRenderTarget(); r.setRenderTarget(this.room); r.compile(this.scene, this.cam); r.setRenderTarget(t) }
  /** Beim nächsten Bild sicher neu zeichnen */
  touch() { this.age = 99 }
  update(dt: number) { this.focus = damp(this.focus, this.pull, this.pull > this.focus ? 7 : 2.2, dt); if (this.pull === 0 && this.focus < 0.002) this.focus = 0 }

  private fit(r: THREE.WebGLRenderer) {
    const s = r.getDrawingBufferSize(this.size), low = this.stage.q.level === 'low', h = Math.round(Math.min(s.y, Math.max(low ? 360 : 520, Math.min(low ? 520 : 900, s.y * (low ? 0.4 : 0.52)))))
    const w = Math.max(1, Math.round((h * s.x) / s.y))
    if (this.room.width === w && this.room.height === h) return
    this.room.setSize(w, h); this.soft.setSize(w, h); this.blur.uniforms.uPx!.value.set(1 / w, 1 / h); this.age = 99
  }
  private draw(r: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera) {
    this.fit(r)
    // Steht die Kamera still, reicht jedes dritte Bild (Rauch und Flackern sind langsam)
    const m = camera.matrixWorld.elements, s = this.seen; let moved = Math.abs(camera.fov - s[16]!) > 0.01 || Math.abs(camera.aspect - s[17]!) > 1e-4
    for (let i = 0; i < 16 && !moved; i++) moved = Math.abs(m[i]! - s[i]!) > (i < 12 ? 2e-4 : 3e-3)
    if (!moved && ++this.age < (this.focus > 0.01 ? 1 : 3)) return
    for (let i = 0; i < 16; i++) s[i] = m[i]!
    s[16] = camera.fov; s[17] = camera.aspect; this.age = 0

    const c = this.cam; c.fov = camera.fov; c.aspect = camera.aspect; c.updateProjectionMatrix()
    camera.matrixWorld.decompose(c.position, c.quaternion, c.scale); c.updateMatrixWorld()
    // Schärfe: im Spiel auf den Tisch, bei flachem Blick weiter hinten, beim Ausbruch auf das Fenster
    const flat = smooth(-0.6, -0.12, -m[9]!); this.onAim(1 - flat); const u = this.blur.uniforms
    u.uInv!.value = lerp(lerp(1 / Math.max(10, c.position.length()), 1 / 46, flat), 1 / 130, this.focus * flat)
    u.uBlur!.value = this.room.height * 0.2; u.uMax!.value = this.room.height * 0.014

    const target = r.getRenderTarget(), auto = r.autoClear, shadows = r.shadowMap.autoUpdate, alpha = r.getClearAlpha(); r.getClearColor(this.ink)
    r.shadowMap.autoUpdate = false; r.autoClear = true; r.setClearColor(0x05070c, 0)
    r.setRenderTarget(this.room); r.render(this.scene, c)
    this.stats.calls = r.info.render.calls; this.stats.triangles = r.info.render.triangles; this.stats.frames++
    r.setRenderTarget(this.soft); this.quad.render(r)
    r.setClearColor(this.ink, alpha); r.autoClear = auto; r.shadowMap.autoUpdate = shadows; r.setRenderTarget(target)
  }
}
