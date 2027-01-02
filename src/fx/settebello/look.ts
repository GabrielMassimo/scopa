import type { PlaceId } from '../../stage/places.ts'

/** Druckfarben des Hafens */
export const SEA = { ink: '#0e1a2b', night: '#14203c', deep: '#1a3a5c', petrol: '#1f5c66', teal: '#1f8a90', turquoise: '#35b7ae', foam: '#eaf6ec', coral: '#e2553d', lemon: '#f2c230', cream: '#fce0b5' }

/** Was am Settebello je Ort anders aussieht. Zeiten, Wege und Gold sind überall gleich, die Bilder stehen in poster.ts (Café) und sea.ts (Hafen). */
export interface Look {
  /** Schriftzug: Buchstaben, Klotzschatten, Kontur */
  title: { face: string; block: string; line: string }
  /** Gezeichneter Blitzer: Rand, Fläche, Kern */
  glint: [string, string, string]
  /** Schlagstriche: Rand, Fläche */
  ticks: [string, string]
  /** Was in der Stille auf dem Tisch geschieht: Am Hafen läuft Licht in den Fugen zusammen, im Café werfen die Münzen Lichtflecke auf den Marmor */
  veins?: string
  flecks?: string
  /** Raumlicht in der Stille vor dem Schlag */
  hush: number
}
export const LOOKS: Record<PlaceId, Look> = {
  caffe: { title: { face: '#fbeccb', block: '#c5200e', line: '#1c0b05' }, glint: ['#1c0b05', '#e0a02a', '#f8e6bf'], ticks: ['#1c0b05', '#f8e6bf'], flecks: '#ffe3a6', hush: 0.13 },
  porto: { title: { face: '#fdf0cf', block: '#1d5f8c', line: SEA.ink }, glint: [SEA.ink, SEA.lemon, SEA.foam], ticks: [SEA.ink, SEA.foam], veins: '#ffcf45', hush: 0.04 },
}
