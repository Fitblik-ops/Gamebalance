# Changelog

## 2.1.0-fase2 – De kern (2026-11-28)

De score meet nu vaardigheid. Balanstest (`node tools/sim.mjs`): stilstaan haalt 2% van een perfecte run (was 94% van de poortjes en 61% van de perfecte score).

- Een poortje telt alleen als je tussen de palen door rijdt. Precies door het midden is perfect: 150 in plaats van 100 punten.
- Combo: 4, 9 en 16 poortjes op rij geven ×2, ×3 en ×4. Een misser zet de reeks terug.
- Poortjes komen in patronen (slalom, lange boog, groepje, snelle zigzag) en gebruiken de hele piste.
- Niveau loopt van 1 tot 10 in plaats van 1 tot 5: poortjes worden breder verspreid en volgen elkaar sneller op.
- De wereld beweegt mee: bomen, pistegroeven en nieuwe pistemarkeringen schuiven langs. De lat van een poortje kleurt groen, goud of rood.
- Puntenmelding staat nu boven het board, waar je kijkt, in plaats van rechts in de hoek.
- Persoonlijk record per apparaat, met 'Nieuw record!' en hoeveel punten je nog te gaan hebt.
- Eindscherm toont punten, poortjes, perfecte poortjes, langste reeks en niveau.
- Kantelbereik meten: na het kalibreren stap je op het board en kantel je 6 seconden links en rechts. De besturing schaalt daarop, zodat ook een board met weinig uitslag de hele piste haalt. De tv toont de instructie en een meter.
- Lagere stabilisatie in alle profielen voor directere respons. Bewaarde instellingen van 1.x worden eenmalig op het profiel teruggezet.
- Het board blijft binnen de piste.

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
