# Mount Chef

Snowboard-arcadegame voor het balance board. Een smartphone op het board is de controller; de game draait op een groot scherm en koppelt via QR-code.

Live: https://fitblik-ops.github.io/Gamebalance/

## Opbouw

Geen bouwstap: losse ES-modules die GitHub Pages direct serveert.

| Pad | Inhoud |
| --- | --- |
| `index.html` | Alle schermen (markup) |
| `css/style.css` | Eén stylesheet, kleuren als tokens bovenaan |
| `js/config.js` | **Alle balanswaarden** (poortjes, moeilijkheid, snelheid, besturing) |
| `js/game.js` | Pure spellogica kookboek, zonder DOM of 3D. Testbaar in Node |
| `js/riders.js` | Rijders (kok, eekhoorn, pinguïn, opa) als 3D-figuur, plus portret voor het menu |
| `js/race.js` | Pure spellogica race (boardercross): baan, bochten, schansen, obstakels, duwen, tegenstanders |
| `js/input.js` | Bewegingssensor, kalibratie, instellingen en toetsenbord-fallback |
| `js/world.js` | 3D-wereld met Three.js |
| `js/audio.js` | Geluidseffecten en muziek (Web Audio API) |
| `js/net.js` | Koppeling tv en telefoon (PeerJS) |
| `js/main.js` | Schermflow en hoofdlus |
| `vendor/` | Three.js 0.160.0, PeerJS 1.5.4, QRCode.js 1.0.0 (lokaal, met licenties) |
| `tools/sim.mjs` | Balanssimulatie kookboek en race: `node tools/sim.mjs` |
| `tools/smoke.cjs` | Rooktest in een headless browser: `node tools/smoke.cjs` (vereist Playwright) |

## Lokaal draaien

```
python3 -m http.server 8000
```

Open http://localhost:8000. Zonder board: pijltjestoetsen of A/D sturen, W/S versnellen en remmen, spatie pauzeert, Escape gaat naar het menu.

De bewegingssensor werkt alleen via HTTPS (of localhost) op een telefoon.

## Spelregels voor wijzigingen

- Balans wijzigen? Pas `js/config.js` aan en draai `node tools/sim.mjs`. Stilstaan moet duidelijk slechter scoren dan goed spelen.
- Elke wijziging eerst door `node tools/smoke.cjs` voordat hij naar main gaat: main staat direct live.

Zie `CHANGELOG.md` voor de geschiedenis.
