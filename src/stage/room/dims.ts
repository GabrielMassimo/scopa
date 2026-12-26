/** Maße des Cafés (1 Einheit = 5,1 cm, Tischplatte y = 0) */
export const FLOOR = -14.5, CEIL = 50, BACK = -80, SIDE = 48, FRONT = 44
/** Fenster: halbe Breite, Brüstung, Kämpferhöhe (darüber Rundbogen) */
export const WIN = { w: 13, sill: -1, spring: 23 }
/** Bild vor dem Fenster: Ebene, Wasserlinie, Lage des Gipfels */
export const OUT = { z: -340, horizon: 13, half: 80, tall: 80, craterX: 5, craterY: 0 }
/** Lichtgruppen: gemeinsam gedimmt und geflackert */
export const G = { lamp: 0, bar: 1, wall: 2, shelf: 3, candle: 4 } as const
