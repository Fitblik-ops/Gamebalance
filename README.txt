BALANCE BOARD ARCADE v0.9.1 — STARTFIX

Deze kleine onderhoudsupdate herstelt het vastlopen bij het starten.
Oorzaak: currentSpeed werd gebruikt bij het starten van een afdaling, maar was niet als variabele gedeclareerd. In JavaScript-modules veroorzaakt dat een fout en stopt de startfunctie halverwege.

Ook is een extra MENU-knop toegevoegd aan de HUD, zodat je altijd terug kunt naar het hoofdmenu.

Installatie:
1. Pak de ZIP uit.
2. Vervang index.html in je bestaande GitHub Pages-repository.
3. Commit en herlaad de website op je Samsung (eventueel geforceerd verversen).
4. Cast weer via Google Home zoals bij versie 0.8/0.9.
