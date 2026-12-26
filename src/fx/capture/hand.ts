import * as THREE from 'three'
import { clamp } from '../../core/util.ts'
import type { Player } from '../../game/types.ts'
import type { Fx } from '../context.ts'

// Hand und Unterarm als weiche Form gerechnet, braucht kein Bild. Fingerspitzen zeigen nach +y, Maße in Tischeinheiten.
const MAT = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, depthTest: false,
  uniforms: { uA: { value: 0 }, uGrip: { value: 0 }, uSide: { value: 1 } },
  vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform float uA, uGrip, uSide; varying vec2 vP;
    float cap(vec2 p, vec2 a, vec2 b, float ra, float rb){ vec2 q = p - a, d = b - a; float h = clamp(dot(q, d) / dot(d, d), 0.0, 1.0); return length(q - d * h) - mix(ra, rb, h); }
    float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
    void main(){
      vec2 p = vP; p.x *= uSide; float g = 1.0 - 0.3 * uGrip;
      float d = cap(p, vec2(0.0, -0.25), vec2(0.04, 0.3), 0.62, 0.56);
      d = smin(d, cap(p, vec2(-0.4, 0.55), vec2(-0.62, 0.55 + 0.95 * g), 0.2, 0.13), 0.16);
      d = smin(d, cap(p, vec2(-0.13, 0.65), vec2(-0.2, 0.65 + 1.2 * g), 0.21, 0.14), 0.16);
      d = smin(d, cap(p, vec2(0.16, 0.64), vec2(0.2, 0.64 + 1.12 * g), 0.2, 0.14), 0.16);
      d = smin(d, cap(p, vec2(0.42, 0.5), vec2(0.6, 0.5 + 0.8 * g), 0.18, 0.12), 0.16);
      d = smin(d, cap(p, vec2(-0.42, -0.15), vec2(-1.08, 0.42 * g), 0.27, 0.16), 0.3);
      d = smin(d, cap(p, vec2(0.02, -0.6), vec2(0.3, -9.0), 0.46, 0.95), 0.5);
      float a = smoothstep(0.2, -0.24, d) * uA; if (a < 0.003) discard; gl_FragColor = vec4(0.012, 0.008, 0.014, a);
    }`,
})
/** Schatten einer Hand auf dem Tisch, die von der Seite des Spielers herübergreift */
export class HandShadow {
  private fx: Fx
  private mesh: THREE.Mesh
  constructor(fx: Fx, player: Player) {
    this.fx = fx
    const g = new THREE.PlaneGeometry(5, 12); g.translate(0, -3, 0)
    this.mesh = new THREE.Mesh(g, MAT); this.mesh.renderOrder = 12; this.mesh.frustumCulled = false
    this.mesh.rotation.order = 'YXZ'; this.mesh.rotation.x = -Math.PI / 2; this.mesh.userData.base = player === 0 ? 0 : Math.PI
    MAT.uniforms.uA!.value = 0; MAT.uniforms.uSide!.value = 1
    fx.stage.scene.add(this.mesh)
  }
  /** `yaw` dreht die Hand auf dem Tisch, `grip` 0 = gestreckt, 1 = greift */
  set(x: number, z: number, yaw: number, alpha: number, grip = 0) {
    this.mesh.position.set(x, 0.1, z); this.mesh.rotation.y = this.mesh.userData.base + yaw
    MAT.uniforms.uA!.value = clamp(alpha); MAT.uniforms.uGrip!.value = grip
  }
  dispose() { this.fx.stage.scene.remove(this.mesh); this.mesh.geometry.dispose() }
}
