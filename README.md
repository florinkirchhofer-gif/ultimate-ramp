# Ultimate Ramp

3D-Browsergame: Rampe hinunterfahren, springen, Meter in Geld verwandeln, Auto ausbauen.

## Spielen

- **Ohne alles:** `dist/UltimateRamp.html` doppelklicken (alles in einer Datei; nach Änderungen mit `npm run single` neu erzeugen).
- **Lokal mit Webserver:** `npm start`, dann http://localhost:5180

| Taste | Wirkung |
| --- | --- |
| A D oder ← → | Lenken |
| Leertaste | Boost, auch in der Luft |
| W S oder ↑ ↓ | Salto im Flug, vorwärts oder rückwärts |
| C / F / E | Kamera / Zeitraffer / Fahrt beenden |
| P oder Esc / M | Pause / Ton |

Am Handy erscheinen Knöpfe, ein Gamepad funktioniert ebenfalls.

## Veröffentlichen

Der Projektordner ist bereits die fertige Website, es gibt keinen Build-Schritt. Gebraucht werden `index.html`, `style.css`, `src/`, `vendor/`, `fonts/`.

- **GitHub Pages:** Repository hochladen, unter Settings > Pages den Branch und `/ (root)` wählen.
- **Netlify:** Ordner auf app.netlify.com/drop ziehen (ohne `node_modules`).
- **Vercel:** Projekt importieren, Framework «Other», Build Command leer, Output Directory `.`.

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `src/game/config.js` | Autos, Upgrades, Welten, Preise. Hier wird balanciert. |
| `src/game/physics.js` | Fahrzeugphysik (fester Schritt, 240 Hz) |
| `src/game/track.js` | Endlose Strecke, Schanzen, Hindernisse |
| `src/game/run.js` | Eine Fahrt: Kollisionen, Statistik, Ende |
| `src/game/upgrades.js` | Preise, Käufe, berechnete Fahrwerte |
| `src/game/economy.js` | Konto, Kontobuch, Abrechnung |
| `src/game/progress.js` | Meilensteine, Erfolge, Tagesbonus, Prestige |
| `src/game/save.js` | LocalStorage |
| `src/scene/` | Renderer, Garage, Landschaft, Automodelle, Kamera, Partikel |
| `src/ui/` | Garage-Oberfläche, Fahrtanzeige, Ergebnis, Dialoge |
| `src/audio.js`, `src/input.js`, `src/main.js` | Klang, Eingabe, Ablauf |

`src/game/` kennt keine Grafik und läuft deshalb auch in Tests.

## Prüfen

- `npm test`: Spiellogik
- `npm run test:browser -- chrome desktop`: echter Ablauf im Browser (`chrome`, `msedge`, `firefox`, `webkit`; `desktop`, `phone`, `land`)
- `npm run balance`: simuliert die Progression über viele Fahrten
- `node tools/probe.mjs sports 10`: Wirkung jedes Upgrades bei Stufe 10
- `node tools/soak.mjs super,14,alps 30`: Bildrate und Speicher

Lizenzen: Three.js (MIT), Schrift Saira (OFL), Texte liegen in `vendor/` und `fonts/`.
