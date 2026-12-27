const box = new Uint32Array(2)
/** Zufall aus dem Betriebssystem, gleichverteilt in [0, 1). Damit wird gemischt, hier wie auf dem Server: nicht vorhersehbar und ohne Gedächtnis. */
export function chance(): number {
  crypto.getRandomValues(box)
  return (box[0]! * 0x200000 + (box[1]! >>> 11)) / 2 ** 53
}
