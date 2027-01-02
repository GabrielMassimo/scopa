import type { Box, Spot } from '../salon/pictures.ts'

/** Feste Punkte des Hafenbilds im Bildraum (salon/pictures.ts). Effekte richten sich danach */
export const HARBOUR = {
  /** Fläche, die das Bild bedeckt */
  picture: { x: -800, y: -260, w: 2624, h: 920 } as Box,
  /** Brennende Laternen */
  lanterns: [[269, 199], [1238, 199]] as Spot[],
  /** Laternenpfosten (x): Sie stehen fest, auch wenn dahinter ein Boot schaukelt */
  posts: [222, 1285] as [number, number],
  /** Licht des Leuchtturms */
  beacon: [772, 250] as Spot,
  /** Schaukelnde Boote */
  boats: [{ x: 20, y: 330, w: 250, h: 120 }, { x: 772, y: 335, w: 254, h: 120 }, { x: -420, y: 325, w: 230, h: 120 }, { x: 1140, y: 330, w: 270, h: 120 }] as Box[],
  /** Wasserlinie am Horizont und Oberkante der Kaimauer (y) */
  sea: 330, quay: 480,
}
