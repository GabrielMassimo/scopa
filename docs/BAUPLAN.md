# Scopa – Bauplan

Digitales Scopa mit echten sizilianischen Karten, im Browser und als App auf dem Homescreen (PWA).
Sprache Deutsch, Zurufe am Tisch Italienisch/Sizilianisch. Karten im Original, sizilianischer Stil, **nicht überladen**.

## Leitgedanken (Fassung 2)
1. **Du spielst gegen einen Menschen, nicht gegen einen Computer.** Der Gegner sitzt dir groß und gemalt gegenüber, atmet, blinzelt,
   schaut in seine Karten, freut und ärgert sich. Er ist Teil jedes großen Moments und wird dabei nicht zugedeckt.
2. **Ruhe ist die Regel, Wucht die Ausnahme.** Gewöhnliche Karten werden schlicht und schön gelegt und genommen, ohne Funken, Tropfen,
   Bänder, Leuchten. Nur vier Dinge bekommen einen Auftritt: Settebello, Scopa, Auszählung, Sieg/Niederlage. Die dafür richtig,
   mit Spannungsbogen: Stille, Erwartung, Schlag, Nachhall.
3. **Italienisches Plakat statt Computeroberfläche.** Alles soll aussehen wie von einem Schildermaler oder Plakatdrucker der 50er
   Jahre: Tuschelinien, flächige Farben, Papierkorn, kräftige Buchstaben mit rotem Schatten. Verboten: Goldverläufe, goldener Nebel und
   Glitzer, Glasflächen, dünne Goldrahmen, Pillenknöpfe, Rauten als Trennzeichen, Kapitälchen mit Sperrung, Karten-in-Karten-Kästen.

## Look
Gemaltes Café bei Nacht (`src/assets/salon`): Holztäfelung, Wandlampe links, rotes Samtsofa, Bogenfenster mit rauchendem Ätna. Davor der
Gegner, davor in echtem 3D der helle, sandfarbene Marmortisch mit den Karten. Links beim Gegner ein Espresso.
Farben (aus den Bildern gemessen): Tusche #2A130B, Nachtbraun #160A05, Holz #4A2412, Samt #7A1B22, Schilderrot #C5200E, Creme #F6E2B8,
Papier #FBF1DA, Marmor #EBC79A, Ocker #D9971F, Petrol #2F5D54, Nachtblau #24385F, Lava #FF5A1E.
Große Momente leben von **Dunkelheit**: `world.mood(0.15..0.4)` löscht das Licht, dann leuchten Lava, Lichtflecken der Münzen und
Gesicht. Die Adern im Marmor sind nur Zeichnung und leuchten nie, `world.veins` gibt es allein für die Fugen am Hafen. Beim Schlag der Scopa bricht der
Marmor auf: wenige breite Lavarisse, dunkle Querrisse, leicht gekippte Schollen (`smash` in `src/fx/scopa/cracks.ts`). Effekte sind gezeichnet und körperlich: Karten in 3D, Druckwelle, Risse, Glut, harte Lichtkegel, Zackensterne und
Geschwindigkeitslinien wie im Comic, nie ein unscharfer Goldschleier. Bloom sparsam.
Mafia nur als Stimmung, keine Waffen, keine Gewalt, keine Filmzitate. Kein Besen.
Schriften: siehe `src/ui/styles.css` (alle OFL, lokal eingebunden). Schriftzug SCOPA: `src/assets/salon/scopa.svg`, als 3D-Umrisse
`src/assets/salon/scopa-buchstaben.json`.

## Orte
Zwei Schauplätze zur Wahl, die Regeln und die **Zeitpunkte aller Effekte sind überall dieselben**, nur Bild, Licht, Klang und Machart wechseln.
- **Café** (`caffe`): wie oben, bleibt genau so.
- **Hafen von Palermo** (`porto`): blaue Stunde an der Cala, Boote, Monte Pellegrino, Leuchtturm, Tisch aus alten Bootsplanken, derselbe Espresso wie im Café.
  Wo im Café Lava glüht und der Ätna ausbricht, läuft hier Meerlicht durch die Fugen und über dem Wasser geht das Feuerwerk des Festino di Santa Rosalia hoch.
  Farben: Tusche #0E1A2B, Nacht #14203C, Petrol #1F5C66, Türkis #35B7AE, Schaum #EAF6EC, Koralle #E2553D, Zitrone #F2C230, Creme #FCE0B5.
Aufbau: `src/stage/places.ts` (Liste), `scenery.ts` (was ein Ort können muss), `caffe.ts` und `porto.ts` (die Orte), `world.show(ort)` tauscht,
`travel` in `src/app/setup.ts` lädt und wärmt vorher vor. Effekte holen ihr Aussehen über den Ort (`look.ts` in `fx/scopa` und `fx/settebello`),
nie über Abfragen mitten im Ablauf. Ein dritter Ort braucht: Eintrag in `places.ts`, eine `Scenery`, ein `look` je Effekt, Klänge, Postkarte.

## Raum (three.js, Einheiten)
Tischplatte ist y = 0. x nach rechts, z zum Spieler hin (unten im Bild), y nach oben. Karte: Breite 1, Höhe 1.62, Dicke 0.014, liegt
unrotiert offen auf dem Tisch, Bildseite +y, Oberkante -z. Spieler 0 (Mensch) sitzt bei +z, Spieler 1 bei -z.
Sichtbarer Tisch: Hochformat (iPhone 402x874) x ±2.2, z -2.1 (Tischkante beim Gegner) bis 4.1. Querformat (1280x760) x ±6.8, z -1.9 bis 3.1.
Beide Formate müssen gut aussehen. Wo Karten liegen, weiß nur `src/cards/layout.ts`.
**Kamera** (`src/stage/camera.ts`): Der Blick geht steil auf den Tisch (63°/58°), die Tischkante liegt bei 36 %/41 % der Bildhöhe, darüber steht
die gemalte Kulisse als Ebene genau quer zur Blickrichtung. Deshalb darf sich die **Blickrichtung nie nennenswert ändern**: Fahrten nur als
paralleles Verschieben, Heranrücken und höchstens 3° Rollen, am besten über `rig.closer(rig.shotFor('spiel'), zoom, horizon, x)`.
Jede andere Kamerastellung zeigt die Kulisse verzerrt oder ihren Rand.
Ort im Bild (Bildraum: Breite 0..1024, y nach unten, Tischkante 575) in der Welt: `world.spot(x, y)`, z. B. Krater, Gesicht.
Der Gegner (`world.guest`, `src/stage/salon/guest.ts`): `react('freut'|'schock'|'aerger'|'denkt', sekunden)`, `think(an)`, `reach()`.

## Animationsstufen
1 Ablegen: Karte fliegt in einem ruhigen Bogen, landet mit sattem Klang, kurzer Schatten. Für alle Karten gleich, höchstens 0,5 s.
2 Nehmen: Karte legt sich auf die genommene(n), die Summe erscheint bei mehreren Karten kurz, alles gleitet zusammen auf den Stapel. Höchstens 1,1 s.
3 Settebello legen (Risiko) und nehmen (Triumph).
4 Scopa, die krasseste von allen. Scopa mit Settebello: beides zusammen.
5 Auszählen: eigene Show, Kategorie für Kategorie, dann Punktestand. 6 Sieg und Niederlage.

## Technik
Vite + TypeScript, three.js, keine weitere Laufzeitbibliothek. Kein React. Speicher: localStorage. Offline per vite-plugin-pwa.
Alles läuft über `Clock` (src/core/clock.ts): Tweens und Wartezeiten in Spielzeit, mit Zeitlupe und Vorspulen. Nie setTimeout
oder eigene requestAnimationFrame-Schleifen in Effekten. Zufall in Effekten über `rnd` aus src/core/util.ts.
Leistung: Ziel 60 Bilder/s auf einem iPhone bei voller Bildschirmauflösung (dpr 3), also Vollbild-Überlagerungen vermeiden. Partikel als eine
InstancedMesh oder Points je Effekt, Geometrien und Materialien wiederverwenden, alles Erzeugte nach dem Effekt wegräumen (`dispose`).
Neue Materialien in `warmUp` (src/app/setup.ts) vorab anlegen, sonst stockt der erste Auftritt. `Quality` (low/medium/high) beachten.
Gemalte Texturen mit `keepPaint` (salon/pictures.ts) ausgeben, sonst werden dunkle Töne schwarz (Tonwertkurve in post.ts).
„Bewegung reduzieren" muss eine ruhige Fassung bekommen. Nie öfter als dreimal je Sekunde blitzen.
Kommentare und Oberfläche Deutsch, Bezeichner Englisch. Nichts Persönliches in den Code, das Repo ist öffentlich.
