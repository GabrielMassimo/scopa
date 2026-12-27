# Zu zweit spielen: der Server

Damit zwei Leute an verschiedenen Orten spielen können, braucht es jemanden in der Mitte, der die Karten gibt und nichts verrät. Das macht ein kleines Programm bei **Cloudflare**, es liegt im Ordner `server`. Kostenlos, ohne Kreditkarte, und es schläft nicht ein, wenn eine Woche niemand spielt.

Der Server steht: https://scopa-tisch.carte-siciliane.workers.dev. Cloudflare baut ihn von selbst neu, sobald sich auf GitHub etwas an ihm ändert.

## Einrichten (schon erledigt, nur falls es noch einmal nötig ist)

Vorher muss der Ordner `server` auf GitHub liegen, also hochgeladen sein.

1. **Konto anlegen:** https://dash.cloudflare.com/sign-up, danach die Bestätigungsmail anklicken. Fragt Cloudflare nach einer Kreditkarte, bist du falsch abgebogen: Für den kostenlosen Tarif braucht es keine.
2. **Workers & Pages** im Menü links öffnen. Unten bei „Account details" steht „Subdomain". Über den Stift einen neutralen Namen wählen. Er steht später in der Adresse des Servers und ist für andere sichtbar.
3. **Create application**, dann **From Git repository** und **Connect GitHub**. GitHub fragt, ob Cloudflare zugreifen darf: **Only select repositories** wählen und nur `scopa` freigeben.
4. `scopa` auswählen und so ausfüllen:

   | Feld | Eintragen |
   |---|---|
   | Project name | `scopa-tisch` (genau so, sonst bricht der Bau ab) |
   | Build command | leer lassen, das vorgeschlagene `npm run build` löschen |
   | Deploy command | `npx wrangler deploy` |
   | Enable Preview builds | aus |
   | Path (unter „Advanced settings") | `server` |
   | API token | „Create new token" stehen lassen. Mit diesem Schlüssel lädt Cloudflare den Server selbst hoch |

5. **Deploy**. Nach ein bis zwei Minuten steht unten im Protokoll die Adresse, etwa `https://scopa-tisch.NAME.workers.dev`. Öffnest du sie, steht dort: „Hier stehen die Tische für Scopa zu zweit. Alles läuft."
6. **Adresse eintragen:** in `.env.production` hinter `VITE_SERVER=`, dann hochladen. Danach liegt im Menü des Spiels der Umschlag „Zu zweit".
7. **Ausprobieren:** auf zwei Geräten. Auf einem Rechner geht es mit einem normalen und einem privaten Fenster. Zwei normale Fenster zählen als dieselbe Person, das zweite übernimmt dann den Platz des ersten.

Empfehlenswert, aber nicht nötig, unter **Settings → Builds** des Projekts: **Build watch paths** auf `server/*`, `src/game/*`, `src/net/*` stellen. Dann baut Cloudflare nur neu, wenn sich am Server etwas ändert.

## Was es kostet

Nichts. Der kostenlose Tarif erlaubt am Tag 100.000 Anfragen und 100.000 Schreibvorgänge. 50 ganze Partien am Tag brauchen davon ungefähr ein Zehntel. Wäre die Grenze je erreicht, ginge das Spiel zu zweit bis zum nächsten Tag nicht. Eine Rechnung kommt nicht.

## Was der Server weiß

Namen, Figuren, Regeln und Karten der offenen Tische, dazu je Platz einen Schlüssel aus Zufallszeichen. Keine Konten, keine Bilanz. Steht jemand auf, wird der Tisch gelöscht, sobald auch der andere davon erfahren hat, sonst nach drei Tagen ohne einen Besuch. Wie jeder Anbieter sieht Cloudflare außerdem die IP-Adressen der Geräte. Die Tische liegen in der EU.

Abschalten: `VITE_SERVER=` leeren und hochladen, dann verschwindet der Umschlag. Bei Cloudflare lässt sich das Projekt unter Settings löschen.

## Zum Weiterbauen

- Server auf dem eigenen Rechner: einmal `npm install` im Ordner `server`, dann dort `npm run dev`. Das Spiel aus `npm run dev` benutzt ihn von selbst (`.env.development`).
- `src/net/protocol.ts` legt fest, was hin und her geht. Verstehen sich alte und neue Fassungen nicht mehr, dort `VERSION` hochzählen: Alte Geräte bekommen dann „Neue Fassung, bitte neu laden".
- Der Server gibt und prüft jeden Zug (`server/src/table.ts`), das Gerät rechnet mit denselben Regeln nach (`src/net/remote.ts`). Fremde Karten kennt es nur als Platzhalter (`src/net/view.ts`), Schummeln hilft also nichts.
- Jedes Geschehen am Tisch hat eine Nummer. Nach einer Unterbrechung reicht der Server alles Verpasste nach.
- Hat jemand noch eine alte Fassung auf dem Handy und tippt eine Einladung an, holt `public/auffrischen.js` von selbst die neue. Das dauert ein paar Sekunden.
- Getestet wird mit `npx vitest run tests/online.test.ts`.
