# Stand der Arbeit (2.1.2027, Fassung 2 mit Spiel zu zweit und zweitem Ort)

Spielbar: Menü, ganze Partien gegen drei Gegner, zu zweit über Link oder Code, zwei Orte (Café und Hafen von Palermo), alle Animationen, Auszählung, Klang, App-Fassung (PWA).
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

## Orte
- Im Menü (Postkarte) oder in den Einstellungen wählt man zwischen Café und Hafen von Palermo, auch mitten in der Partie. Zu zweit wählt jeder für sich, übertragen wird nichts
- Die Hafenbilder sind eigene Zeichnungen aus `scripts/make-harbour.mjs` (`--entwurf` rechnet schnell und klein). Lampen, Boote und Leuchtturm stehen mit ihren Orten in `src/stage/porto/spots.ts` und müssen zum Bild passen. Die Maske (rot Himmel, grün Wasser, blau Lichter) entsteht im selben Schritt
- Nur für den Übergang liegen `src/assets/porto/gedeck.webp` (die frühere Granita) und `src/assets/salon/rosalia-alt/` (ihr Gesicht vor dem Geraderücken) bei, gezeigt werden sie nicht mehr: Wer die App beim Erneuern offen hat, läuft einmal noch in der alten Fassung. Ohne diese Bilder käme dort der Hafen nicht, und Rosalias Platz bliebe leer. Ab Februar 2027 können sie weg, dann sind alle umgestiegen.
- Umgebaut wird nie mitten in einem Auftritt: `move()` in `src/app/game.ts` wartet auf dessen Ende, der nächste Auftritt wartet auf den Umbau (`gate`). Lädt ein Ort nicht, bleibt der alte stehen und die Einstellung springt zurück
- Ort von außen wechseln immer über `setPlace()` in `src/ui/place.ts`, sonst zeigt die Postkarte im Menü den alten
- Der Hafen hat eigene Musik für alle vier Stimmungen (`src/audio/barcarola.ts`: menue, tisch, spannung, finale) und eigene Geräusche (`harbour.ts`: Möwen, Wasser, Glocke, Kutter, Horn). Sie beginnt, sobald das Nötigste gerechnet ist (`enoughFor` in `band.ts`), der Rest kommt nach
- Ansehen im Labor mit `&ort=porto`, zum Beispiel `node scripts/film.mjs scopa --mehr "ort=porto"`

## Zu zweit
- Eins gegen eins über einen Server bei Cloudflare (`server/`, https://scopa-tisch.carte-siciliane.workers.dev). Er baut sich nach einem Push selbst neu. Einrichten und Aufbau: `docs/ONLINE.md`. Ohne Adresse in `.env.production` zeigt das Menü den Umschlag nicht an
- Der Spielablauf (`src/app/game.ts`) kennt nur einen „Partner": `Computer` (`src/app/partner.ts`) oder `Remote` (`src/net/remote.ts`)
- Der Name ist freiwillig. Ohne Namen heißt man wie seine Figur (`FIGURE_NAMES` in `src/net/protocol.ts`)
- Es gelten die Hausregeln von dem, der einlädt. Partien zu zweit haben eine eigene Bilanz
- Vorschaubild für verschickte Links: `public/vorschau.jpg`, neu mit `node scripts/make-preview.mjs`

## Nichts taucht ein
- `node scripts/tauchen.mjs <szene> --karten` misst, was durch den Tisch oder durch andere Karten geht, `tests/waage.test.ts` prüft den Kartenfächer in der Waagschale
- In der Auszählung stehen Waage und Münzen auf einer schrägen Bühne (`Stand` in `src/count/kit.ts`). `deep` rückt sie so weit auf die Kamera zu, dass der Fuß frei über dem Tisch steht. Im Bild ändert das nichts, der Schatten wird zurückversetzt
- Dieselbe Idee hält bei der Scopa fliegende Karten auseinander (`Crowd` in `src/fx/scopa/staging.ts`)

## Musik der großen Momente
- Scopa, goldene 7 und Sieg haben eine durchkomponierte Musik vom ersten Bild bis zum Schluss. Die Teile und ihre Zeiten stehen in `src/audio/moments.ts`, die Musik in `src/audio/moments/duello.ts`: „Duello", zwölf Uhr mittags mit Kirchenglocke, Pfiff, Trompete und Westerngitarre, ausgesucht aus drei Entwürfen. Die einzelnen Teile hört man im Klanglabor (`lab/klang.html`)
- Die Zeiten der Scopa stehen nur in `src/fx/scopa/times.ts`, Bild und Ton rechnen beide damit
- Solange ein Teil läuft, schweigt die Tischmusik von selbst (`SPAN`). Danach beginnt sie mit einer Melodie von vorn (`reprise`), nach dem Sieg folgt die Festmusik des Ortes genau auf dem letzten Schlag
- Diese Musik hängt am Musikregler, nicht am Effektregler
- In jeder Tempo-Einstellung laufen die drei Momente gleich schnell (`Clock.onTheBeat`), sonst liefe das Bild der Musik davon. Überspringen geht weiter
- Ruckelt das Gerät, holt das Bild in diesen Momenten auf (`Clock.pace`). Wer dort ein Stück Musik startet, ruft vorher `clock.sync()`, ab da zählt dessen Takt
- `scopaHit` und `settebelloHit` haben eigene Akkorde. Neben der Musik eines Moments spielt von selbst ihre Fassung ohne Töne (`BARE` in `recipes.ts`), in der Auszählung die volle
- `node scripts/ablauf.mjs scopa` (auch `sieg`, `settenehmen`) misst, wie laut Musik und Geräusche in jeder Zehntelsekunde sind, und zeichnet ein Spektrogramm

## Unterer Rand am iPhone
- Als App auf dem Homescreen endet die Seite mit `black-translucent` um eine Statusleiste zu früh (WebKit 301994), unten bleibt ein Streifen. Deshalb steht die Statusleiste auf `black`. Das wirkt erst, wenn das Symbol neu hinzugefügt wird: Seite in Safari öffnen, eine halbe Minute warten, neu laden, erst dann das alte Symbol löschen und neu hinzufügen. Mit dem alten Symbol verschwinden wahrscheinlich auch Bilanz, Einstellungen und angefangene Partie dieser App
- Die Handkarten halten hochkant Abstand zum Strich am unteren Rand (`handLift` in `rim.ts`, `lift` in `Layout`)
- Für ältere Symbole: Das Skript in `index.html` setzt `data-luecke` und lässt die Seite wachsen, `src/app/rim.ts` färbt den Streifen in der Farbe des Tisches

## Karten geben
Gemischt wird mit dem Zufall des Betriebssystems (`src/game/chance.ts`), jede Reihenfolge ist gleich wahrscheinlich, der Computer sieht nie verdeckte Karten.
Einzige Ausnahme ist eine alte Tischregel: Liegen zu Beginn drei oder vier Könige offen, wird neu gegeben (`needsRedeal` in `rules.ts`, etwa jede 630. Runde).

## Gut zu wissen
- In Shadern kein `pow()` mit einer Basis, die negativ werden kann: Auf dem iPhone kommt Unsinn heraus, am PC sieht man nichts davon
- Neuer Effekt mit eigenem Material? In `warmUp` (`src/app/setup.ts`) vorab anlegen und einmal zeichnen, wenn er Schatten wirft, sonst stockt sein erster Auftritt
- Karten im Dunkeln werden über `uTone` aufgehellt. Metall verträgt das nicht, deshalb nimmt `material.ts` den Glanz der Münzen dann zurück
- Zwei Kartensätze: groß (640 breit, nur Stufe „high") und `src/assets/cards/klein` (448). Nach Änderungen an den Karten `node scripts/small-cards.mjs` laufen lassen
- Legt man neue Ordner für CSS an, muss der Entwicklungsserver neu starten, sonst findet er die Importe nicht
- Gespeicherte Partie und Einstellungen werden beim Laden geprüft, Beschädigtes wird verworfen

## Offen
1. Auf echtem iPhone prüfen: Bildrate, Ton, unterer Rand nach neuem Hinzufügen zum Homescreen, dazu eine Scopa am Hafen
2. Klang mit echten Ohren anhören: Musik und Geräusche am Hafen (`lab/klang.html?ort=porto`)
3. Zu zweit auf zwei echten Handys prüfen: Link in WhatsApp antippen (Text und Vorschaubild), zwischendurch die App wechseln

## Zu entscheiden
- Voreinstellung der Hausregeln: Primiera oder Re bello, Asso piglia tutto, Ziel 11 oder 21
- Aufdruck auf dem Ori-Ass behalten oder entfernen
- Später: zu viert (andere Regeln und Auszählung), freischaltbare Figuren, Briscola. Stärkere Gegner sollen besser spielen, nie bessere Karten bekommen
