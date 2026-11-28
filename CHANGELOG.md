# Changelog

## 2.0.0-fase1 – Fundament (2026-11-28)

Gameplay en balans zijn bewust gelijk gebleven; dit is de basis om op door te bouwen.

- Code opgesplitst van één index.html in losse modules (`js/`), één opgeschoonde stylesheet (`css/`).
- Alle balanswaarden in `js/config.js`; spellogica los testbaar (`tools/sim.mjs`).
- Bibliotheken staan lokaal in `vendor/`: de game hangt tijdens het spelen niet meer af van drie CDN's.
- Toetsenbordbesturing: pijltjes of A/D sturen, W/S versnellen/remmen, spatie pauze, Enter opnieuw, Escape menu.
- Instellingen zijn scrollbaar: op een telefoon in landscape was de Terug-knop onbereikbaar.
- Dubbele titel in instellingen verwijderd; controller-instellingen herstellen zich weer na teruggaan.
- Persoonlijke apparaatnamen (Samsung, Philips) uit de cast-uitleg gehaald; uitleg noemt nu de QR-koppeling.
- Tv weigert een tweede telefoon in plaats van de verbinding te laten overnemen.
- Controller stuurt de sensorstatus één keer in plaats van bij elke sensormeting.
- Muziek wordt ingepland op de audioklok en loopt niet meer uit de maat.
- Beeld draait op de verversingssnelheid van het scherm in plaats van vast op 30 fps; besturing en camera zijn tijdgebaseerd zodat het gevoel gelijk blijft.
- Gedeelde 3D-materialen in plaats van honderden losse.
- Rooktest (`tools/smoke.cjs`) die alle schermen, toetsenbordspel en de tv-koppeling naloopt.

## 1.x (vóór 2026-11-28)

Gebouwd met ChatGPT als één index.html. Laatste notities uit die periode:

- Minder poortjes tegelijk (5), ruimer uit elkaar, moeilijkheid begrensd op level 5.
- Levelwissel zichtbaar als ↑ LEVEL OMHOOG / ↓ LEVEL OMLAAG.
- Eindscherm toont score en level.
