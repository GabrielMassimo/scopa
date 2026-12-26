// Kartenbilder in der Oberfläche
import type { Suit } from '../game/types.ts'
import { SUIT_ICON } from './art.ts'
import { h, svg } from './dom.ts'

const files = import.meta.glob<string>('../assets/cards/klein/*.webp', { eager: true, query: '?url', import: 'default' })
const SHORT = ['', 'A', '2', '3', '4', '5', '6', '7', 'D', 'C', 'R'], LONG = ['', 'Asso', '2', '3', '4', '5', '6', '7', 'Donna', 'Cavallo', 'Re']
const NAME: Record<Suit, string> = { ori: 'Ori', coppe: 'Coppe', spade: 'Spade', bastoni: 'Bastoni' }

/** So heißt eine Karte überall im Spiel */
export const cardTitle = (suit: Suit, rank: number) => `${LONG[rank]} di ${NAME[suit]}${suit === 'ori' && rank === 7 ? ' (Settebello)' : ''}`

/** Kartenbild, ohne Datei eine schlichte gezeichnete Karte */
export function cardPic(suit: Suit, rank: number, cls = ''): HTMLElement {
  const url = files[`../assets/cards/klein/klein-${suit}-${rank}.webp`], alt = cardTitle(suit, rank)
  const plain = () => h('span', { class: `karte leer ${cls}`, role: 'img', 'aria-label': alt }, h('b', null, SHORT[rank]), svg(SUIT_ICON[suit]))
  if (!url) return plain()
  const img = h('img', { class: `karte ${cls}`, src: url, alt, loading: 'lazy', decoding: 'async', width: 102, height: 165, draggable: 'false' })
  img.addEventListener('error', () => img.replaceWith(plain()), { once: true })
  return img
}
