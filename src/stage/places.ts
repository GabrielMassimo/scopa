/** Orte, an denen gespielt wird. Jeder bringt Kulisse, Tisch, Licht, Effekte und Klänge mit, Regeln und Zeiten sind überall gleich. */
export const PLACES = ['caffe', 'porto'] as const
export type PlaceId = (typeof PLACES)[number]
