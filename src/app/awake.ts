/** Hält den Bildschirm an, solange man auf einen Menschen wartet. Geht das nicht, bleibt alles wie sonst. Die Rückgabe hebt es auf. */
export function stayAwake(): () => void {
  let lock: WakeLockSentinel | null = null, over = false
  const ask = () => { if (!over && !document.hidden && 'wakeLock' in navigator) navigator.wakeLock.request('screen').then((l) => { if (over) void l.release(); else lock = l }).catch(() => { /* Stromsparen */ }) }
  // Wer die Seite verlässt, verliert die Sperre
  document.addEventListener('visibilitychange', ask); ask()
  return () => { over = true; document.removeEventListener('visibilitychange', ask); void lock?.release().catch(() => {}); lock = null }
}
