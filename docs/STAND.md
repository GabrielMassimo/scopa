# Stand der Arbeit (27.12., abends, Fassung 2 mit Spiel zu zweit)

Spielbar: Menü, ganze Partien gegen drei Gegner, zu zweit über Link oder Code, alle Animationen, Auszählung, Klang, App-Fassung (PWA).
Starten zum Weiterbauen: `npx vite --port 5183`, dann http://localhost:5183. Was wohin gehört und warum es so aussieht: `docs/BAUPLAN.md`.

## Online
https://gabrielmassimo.github.io/scopa/ über GitHub Pages. Jeder Push auf `main` baut und stellt neu online (`.github/workflows/deploy.yml`).
Git-Autor ist die anonyme noreply-Adresse von GitHub, nur in diesem Projekt eingestellt.

## Fassung 2
- Gemaltes Café (`src/assets/salon`, `src/stage/salon`) mit gemaltem Gegner und fünf Mienen je Person: Nino, Zia Rosalia, Nonno Turi. Die Blickrichtung der Kamera bleibt fest, sie rückt nur parallel heran
- Gewöhnliche Karten ruhig (`src/fx/lay`, `capture.ts`, `deal.ts`), Aufwand nur bei Settebello, Scopa, Auszählung und Partieende
- Oberfläche „Druckwerkstatt" (`src/ui/print` ist der Baukasten, `lab/druck.html` zeigt alle Teile). Schriften: Rakkas, League Gothic, Rokkitt
- Du stehst überall links, der Gegner rechts (Kellnerblock, Il conto, Auszählung)
- Der Reststapel liegt quer neben der Hand des Gegners. Je sechs Karten bilden eine Lage, so sieht man, wie oft noch gegeben wird. Größe, Ort und Dicke: `stock`, `deck` und `DECK_THICK` in `src/cards/layout.ts`, `tests/layout.test.ts` prüft für alle Bildformate, dass er frei liegt

## Zu zweit
- Eins gegen eins über einen Server bei Cloudflare (`server/`, https://scopa-tisch.carte-siciliane.workers.dev). Er baut sich nach einem Push selbst neu. Einrichten und Aufbau: `docs/ONLINE.md`. Ohne Adresse in `.env.production` zeigt das Menü den Umschlag nicht an
- Der Spielablauf (`src/app/game.ts`) kennt nur einen „Partner": `Computer` (`src/app/partner.ts`) oder `Remote` (`src/net/remote.ts`)
- Der Name ist freiwillig. Ohne Namen heißt man wie seine Figur (`FIGURE_NAMES` in `src/net/protocol.ts`)
- Es gelten die Hausregeln von dem, der einlädt. Partien zu zweit haben eine eigene Bilanz
- Vorschaubild für verschickte Links: `public/vorschau.jpg`, neu mit `node scripts/make-preview.mjs`

## Karten geben
Gemischt wird mit dem Zufall des Betriebssystems (`src/game/chance.ts`), jede Reihenfolge ist gleich wahrscheinlich, der Computer sieht nie verdeckte Karten.
Einzige Ausnahme ist eine alte Tischregel: Liegen zu Beginn drei oder vier Könige offen, wird neu gegeben (`needsRedeal` in `rules.ts`, etwa jede 630. Runde).

## Gut zu wissen
- Neuer Effekt mit eigenem Material? In `warmUp` (`src/app/setup.ts`) vorab anlegen und einmal zeichnen, wenn er Schatten wirft, sonst stockt sein erster Auftritt
- Karten im Dunkeln werden über `uTone` aufgehellt. Metall verträgt das nicht, deshalb nimmt `material.ts` den Glanz der Münzen dann zurück
- Zwei Kartensätze: groß (640 breit, nur Stufe „high") und `src/assets/cards/klein` (448). Nach Änderungen an den Karten `node scripts/small-cards.mjs` laufen lassen
- Legt man neue Ordner für CSS an, muss der Entwicklungsserver neu starten, sonst findet er die Importe nicht
- Gespeicherte Partie und Einstellungen werden beim Laden geprüft, Beschädigtes wird verworfen

## Offen
1. Auf echtem iPhone prüfen: Bildrate, Ton, Installation
2. Klang mit echten Ohren anhören (`lab/klang.html`)
3. Zu zweit auf zwei echten Handys prüfen: Link in WhatsApp antippen (Text und Vorschaubild), zwischendurch die App wechseln

## Zu entscheiden
- Voreinstellung der Hausregeln: Primiera oder Re bello, Asso piglia tutto, Ziel 11 oder 21
- Aufdruck auf dem Ori-Ass behalten oder entfernen
- Später: zu viert (andere Regeln und Auszählung), freischaltbare Figuren, Briscola. Stärkere Gegner sollen besser spielen, nie bessere Karten bekommen
