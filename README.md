# Scopa

Das Kartenspiel Scopa mit sizilianischen Karten, in 3D auf einem Marmortisch. Läuft im Browser und als App auf dem Homescreen, gegen den Computer auch ohne Netz. Zu zweit spielt man über einen Link oder Code.

Spielen: https://gabrielmassimo.github.io/scopa/

## Bauen

```
npm ci
npm run dev
```

Jeder Upload auf `main` wird gebaut und online gestellt (`.github/workflows/deploy.yml`).

Das Spiel zu zweit braucht einen kleinen Server, siehe [docs/ONLINE.md](docs/ONLINE.md).

## Quellen

Kartenbilder nach Vorlagen von OppidumNissenae (CC BY-SA 4.0), Matsoftware (CC BY-SA 3.0) und Florixc (gemeinfrei) auf Wikimedia Commons, bearbeitet. Einzelheiten und Lizenz der bearbeiteten Bilder: [QUELLEN.md](src/assets/cards/QUELLEN.md). Café, Gäste, Marmor und Espresso (`src/assets/salon`): nach Vorlagen des Entwicklers. Schriften: Rakkas, League Gothic und Rokkitt, SIL Open Font License 1.1.

Der Hafen von Palermo ist eine eigene Zeichnung, berechnet von `scripts/make-harbour.mjs`.
