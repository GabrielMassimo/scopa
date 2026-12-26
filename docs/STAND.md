# Stand der Arbeit (26.12., vormittags)

Spielbar: Menü, ganze Partien gegen drei Gegner, alle Animationen, Auszählung, Klang, App-Fassung (PWA).
Starten zum Weiterbauen: `npx vite --port 5183`, dann http://localhost:5183

## Online
https://gabrielmassimo.github.io/scopa/ über GitHub Pages. Jeder Push auf `main` baut und stellt neu online (`.github/workflows/deploy.yml`).
Git-Autor ist die anonyme noreply-Adresse von GitHub, nur in diesem Projekt eingestellt.

## Fertig
- Regeln, Wertung und Computergegner, gegen eine zweite Fassung geprüft
- Prüfrunde über iPhone/Safari, Auszählung, Bedienung, Ablauf und Animationen, Funde behoben
- Klang gebaut, gemessen und mit den Animationen abgeglichen, aber noch von niemandem angehört (`lab/klang.html`)
- Leistung geprüft und verbessert: Karten, Raum und Effekte laden gleichzeitig, alle Grafikprogramme entstehen hinter dem Ladebild (`warmUp`), verdeckte Karten im Stapel werden nur teilweise gezeichnet (`Director.cover`), Schatten im Stillstand nur jedes dritte Bild, Pause mit fünf Bildern je Sekunde
- Zwei Kartensätze: groß (640 breit, nur Stufe „high") und `src/assets/cards/klein` (448). Nach Änderungen an den Karten `node scripts/small-cards.mjs` laufen lassen
- Neuer Effekt mit eigenem Material? In `warmUp` vorab anlegen, sonst stockt sein erster Auftritt
- Gegner rechnet in Häppchen (`chooseMoveSoon`), Bilder laufen dabei weiter
- Gespeicherte Partie und Einstellungen werden beim Laden geprüft, Beschädigtes wird verworfen

## Offen
1. Auf echtem iPhone prüfen: Bildrate, Ton, Installation
2. Klang mit echten Ohren anhören

## Zu entscheiden
- Voreinstellung der Hausregeln: Primiera oder Re bello, Asso piglia tutto, Ziel 11 oder 21
- Aufdruck auf dem Ori-Ass behalten oder entfernen
