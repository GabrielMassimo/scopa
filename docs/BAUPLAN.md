# Scopa – Bauplan

Digitales Scopa mit echten sizilianischen Karten, im Browser und als App auf dem Homescreen (PWA).
Sprache Deutsch, Zurufe am Tisch Italienisch/Sizilianisch. Ziel: Karten weitgehend im Original, sizilianischer Stil, **nicht überladen**,
großer Fokus auf 3D-Animation. Je wertvoller der Zug, desto heftiger die Animation. Scopa ist die krasseste, dann das
Settebello (goldene 7). Auch das Auszählen der Punkte soll ein Spektakel sein.

## Look
Nachts in einem alten italienischen Café mit Mafia-Stimmung, sehr hochwertig. Gespielt wird auf einem **Marmortisch**, am Rand
steht ein **Espresso**. Der Tisch: runder Bistrotisch aus Portoro-Marmor (schwarz, goldene und feine weiße Adern, poliert, leichte
Spiegelung) mit Messingkante. Darüber eine tiefe Messinglampe mit warmem Lichtkegel, in dem Zigarrenrauch zieht. Drumherum im
Halbdunkel und unscharf: dunkles Holz, grünes Leder, Messing, Flaschenregal hinter der Bar, alte Espressomaschine, gerahmte Bilder,
Zementfliesen, ein Fenster mit Blick auf den nächtlichen Ätna über der Bucht. Mafia nur als Stimmung (Licht, Rauch, Hut auf dem
Haken, Schatten), keine Waffen, keine Gewalt, keine Filmzitate oder bekannten Figuren. Sizilien in Details: Muster des bemalten
Karrens (carretto: Rauten, Dreiecke, Rot, Gelb, Blau, Grün auf Creme) auf Untertasse und schmalen Zierbändern der Oberfläche.
Alles gedämpft und **nicht überladen**: Im Spiel sieht man vor allem Marmor, Karten und den Espresso.
Farben: Nacht #0C0F14, Marmor #111013, Holz #2A1810, Creme #F6EBD3, Gold #E2A93B, Messing #B98A3E, Flaschengrün #1F3D2E, Weinrot #7A1420,
Rot #C8321F, Blau #22478F, Grün #2C6B3F, Lava #FF6A1F.
Der Raum spielt mit: Bei harten Karten klirrt die Tasse und springt der Löffel, die Lampe pendelt, Flaschen zittern. Bei großen
Zügen leuchten die Goldadern im Marmor vom Aufschlag aus auf (`world.veins`). Bei einer Scopa bricht vor dem Fenster der Ätna aus,
Lavaschein fällt in den Raum, der Kaffee spritzt hoch.
Schrift: „Bodoni Moda" (Titel, Zahlen, Zurufe), „Alegreya Sans" (Text). Beide OFL, lokal eingebunden.

## Raum (three.js, Einheiten)
Tischplatte (Marmor) ist y = 0, runder Tisch mit Radius rund 6,6. x nach rechts, z zum Spieler hin (unten im Bild), y nach oben. Karte: Breite 1, Höhe 1.62 (51 × 82 mm), Dicke 0.014.
Unrotiert liegt eine Karte offen auf dem Tisch, Bildseite nach +y, Oberkante nach -z.
Mitte des Spielfelds ist (0,0,0). Spieler 0 (Mensch) sitzt bei +z, Spieler 1 (Computer) bei -z.
Hochformat (iPhone 402x874) und Querformat (PC) müssen beide gut aussehen.

## Animationsstufen
1 Karte ablegen: Flug mit Biegung, Aufprall je Farbe (Ori: Münzfunken, Coppe: Weintropfen, Spade: Klingenblitz, Bastoni: Holzwumms).
2 Bildkarten und Asse ablegen: schwerer. Re: Wucht und Lichtkegel, Cavallo: Galoppsprünge, Donna: Zagara-Blüten, Asso: Farbe groß.
3 Nehmen: Karte schlägt auf, genommene Karten werden hochgezogen, Summe erscheint, alles fliegt auf den Stapel.
4 Settebello legen (Risiko, Spannung) und nehmen (Zeitlupe, Karte wird flüssiges Gold, sieben Münzen lösen sich in 3D).
5 Scopa: Wirbel fegt den Tisch leer, Goldadern reißen auf, Ätna bricht vor dem Fenster aus, Schriftzug „SCOPA!" schlägt ein. Scopa mit Settebello: beides zusammen.
6 Auszählen: eigene Show, Kategorie für Kategorie (Carte, Ori, Settebello, Primiera, Scope), dann Punktestand.

## Technik
Vite + TypeScript, three.js, keine weitere Laufzeitbibliothek. Kein React. Speicher: localStorage. Offline per vite-plugin-pwa.
Alles läuft über `Clock` (src/core/clock.ts): Tweens und Wartezeiten in Spielzeit, mit Zeitlupe und Vorspulen. Nie setTimeout
oder eigene requestAnimationFrame-Schleifen in Effekten. Zufall in Effekten über `rnd` aus src/core/util.ts.
Leistung: Ziel 60 Bilder/s auf einem iPhone. Partikel als eine InstancedMesh oder Points je Effekt, Geometrien und Materialien
wiederverwenden, alles Erzeugte nach dem Effekt wegräumen (`dispose`). `Quality` (low/medium/high) beachten.
„Bewegung reduzieren" muss eine ruhige Fassung bekommen.
Kommentare und Oberfläche Deutsch, Bezeichner Englisch. Nichts Persönliches in den Code, das Repo ist öffentlich.
