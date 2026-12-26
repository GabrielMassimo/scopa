import * as THREE from 'three'
import { CARD_H, CARD_W } from '../../cards/geometry.ts'

interface Sheet { coins: [number, number][]; r: number }
const files = import.meta.glob<Sheet>('../../assets/cards/settebello.json', { eager: true, import: 'default' })
const spare: Sheet = { coins: [[0.25, 0.16], [0.75, 0.16], [0.5, 0.33], [0.25, 0.5], [0.75, 0.5], [0.25, 0.84], [0.75, 0.84]], r: 0.165 }
const sheet = Object.values(files)[0] ?? spare

export const COINS = 7
/** Halbmesser einer gedruckten Münze (Kartenbreite = 1) */
export const COIN_R = sheet.r * CARD_W
/** Mitte je Münze im Kartenbild, v nach oben */
export const SPOTS = Array.from({ length: COINS }, (_, i) => { const [u, v] = sheet.coins[i] ?? spare.coins[i]!; return new THREE.Vector2(u, 1 - v) })
/** Dieselben Stellen im Raum der Karte: x rechts, y aus dem Bild heraus, -z oben */
export const PLACES = SPOTS.map((s) => new THREE.Vector3((s.x - 0.5) * CARD_W, 0, (0.5 - s.y) * CARD_H))
