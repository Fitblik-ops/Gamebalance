# Changelog

## 2.29.0 – Kies je rijder (2026-11-29)

- Nieuw in het hoofdmenu: **Rijder**. Vier rijders, elk met een portret in het menu: de kok, een rode eekhoorn (pluimstaart, oorpluimpjes, skibril op het voorhoofd), een keizerspinguïn (met muts en sjaal) en opa in een retro skipak uit de jaren tachtig (snor, bril, gestreepte muts). Tikken of naar voren kantelen = kiezen. Je keuze wordt per toestel bewaard.
- Op de telefoon als controller kies je je rijder met vier knoppen onder je naam. De tv toont dan jouw rijder.
- Bij Samen rijdt iedereen met zijn eigen rijder, met zijn eigen icoon in de lobby. Bij een race krijgen de tegenstanders de kleur van hun speler (op sjaal of pak).
- De tegenstanders van de computer zijn de drie rijders die jij niet gekozen hebt.
- Alles is opgebouwd uit eenvoudige 3D-vormen (geen modelbestanden), zodat het ook op een tv vlot blijft.

## 2.28.0 – Race: meer parcours, schansen, namen (2026-11-29)

- Feedback Stephan: het was 'keihard naar beneden en rotsen ontwijken'. Nu is het een parcours.
- De baan is veel breder (groen 7,6 m, rood 6,8 m, zwart 6 m) en heeft echte bochten: lange, ronde bochten die over de hele piste slingeren, met rechte stukken ertussen. Wie de bocht niet volgt, schuurt langs het hek en verliest veel snelheid.
- Schansen: 4 tot 5 per baan, over de hele breedte, op rechte stukken. In de lucht stuur je niet. Land je met je board recht, dan krijg je een snelheidsboost; land je scheef, dan verlies je snelheid en wiebel je even.
- Minder rotsen (8 tot 12 obstakels per baan), en nu ook boompjes op de piste. Vlak voor en na een schans staat nooit een obstakel.
- Camera dichterbij en lager, en hij kijkt de bocht in. De baan vult meer van het beeld, vooral op de telefoon. De bomen naast de piste staan verder weg.
- Geen vlaggen meer: alleen lage, rustige paaltjes buiten de lijnen, zodat ze niet op obstakels lijken. De startboog is weg (die nam het zicht weg).
- Inhalen zonder aanraken: de contactzone is kleiner, en de computerrijders halen zelf ook netjes naast je in.
- Namen: geef je rijder een naam (op de telefoon bij het verbinden, of in de instellingen). Je naam staat subtiel boven je rijder bij Samen, in de lobby, in het raster en in de uitslag. De computerrijders heten Pierre, Yuki en Bram.
- Balans (tools/sim.mjs): rechtdoor blijven staan is op elke baan laatste en ruim 1,35 keer zo langzaam als een goede lijn.

## 2.27.0 – Racemode: boardercross (2026-11-29)

- Nieuwe spelsoort naast het kookboek: **Race** (🏁 in het hoofdmenu). Zo snel mogelijk naar beneden over een afgezette baan. Geen punten, alleen je tijd.
- Drie vaste banen, elk met een eigen record: 🟢 Groene baan (1300 m, flauwe bochten, 13 rotsen), 🔴 Rode baan (1450 m, bochtig, 25 rotsen) en ⚫ Zwarte baan (1600 m, scherp, smal, 29 rotsen, soms twee naast elkaar). Vaste banen, zodat een record iets betekent en je kunt oefenen op een lijn.
- De baan slingert over de hele piste, met blauwe lijnen, oranje/blauwe paaltjes en vlaggen. Buiten de lijnen kom je niet: je schuurt langs het hek en dat kost veel snelheid. Snelheid komt uit je lijn, net als in het kookboek: rechte stukken tot 100 km/u, scherpe bochten remmen.
- Rots geraakt: 1,4 s onderuit (de kok ligt in de sneeuw) en je houdt 30% van je snelheid over.
- Duwen: stuur je tegen een andere rijder aan, dan schuift die opzij en verliest hij snelheid (en kan hij even niet sturen). Wie het hardst naar de ander toe beweegt, duwt.
- Solo race je tegen drie tegenstanders van de computer (A, B, C). Hun tempo hangt af van je niveau (super easy tot pro): langzamer en vaker een fout op makkelijke niveaus.
- In beeld: je plaats (1e/4) en een balk van start tot finish met een stip per rijder. Na de finish: tijd, plaats, keren gevallen, duwen en topsnelheid; daarna terug naar de baankeuze met je tijd en record.
- Samen: kies in de baankeuze 👥 Samen. Om de beurt = tijdrit tegen de geesten van de spelers voor je (snelste tijd wint). Tegelijk = iedereen tegelijk op dezelfde baan, ieder in een eigen vak, maar als één race: de anderen rijden als echte rijders mee en je kunt elkaar duwen. In de lobby wissel je van baan. Werkt met tv en ook tussen telefoons zonder tv.
- Balans (tools/sim.mjs, nu ook de race): rechtdoor blijven staan is op elke baan ruim 1,5 keer zo langzaam als een goede lijn en altijd laatste.
- Hoofdmenu: Race staat direct naast Start. Uitleg heeft drie regels voor de race.

## 2.26.0 – Geen pauze meer door achterover kantelen, vloeiender beeld, niveaus tot 40 (2026-11-29)

- Pauzeren door het board achterover te kantelen is weg (keuze van Stephan): het gebeurde per ongeluk tijdens het rijden. Pauzeren kan met de knop op de telefoon, of handsfree met 'Pauze als je afstapt' in de instellingen.
- Schokkend beeld: boven 70 km/u trilde de camera met een willekeurige sprong per frame. Op een tv zag dat eruit als haperen. Nu is het een vloeiende golf (kleiner).
- Sneller tekenen zonder ander beeld: de kleurcorrectie (verzadiging en contrast) zat als CSS-filter op het hele canvas. Dat kost op tv's elke frame een extra bewerking van het hele scherm. Ze zit nu in de shaders zelf, met hetzelfde resultaat. De vage achtergrond (backdrop-blur) achter de HUD-blokjes is weg; die waren al bijna dekkend.
- Niveaus tot 40. Niveau 1 t/m 10 blijven zoals ze waren. Van 10 tot 40 liggen de ingrediënten steeds dichter op elkaar (afstand 16 → 11), verder uit elkaar (tot bijna de rand) en vragen ze scherpere bochten (85% van een volle bocht in plaats van 60%). Vanaf 15 en 25 komen er steeds meer slalom- en zigzagstukken. Elke afdaling begint 3 onder je vorige hoogste niveau, dus 40 haal je alleen over veel afdalingen.
- Haalbaarheid (tools/reach.mjs, nu ook niveau 15 t/m 40): met een beheerste snelheid is op elk niveau 100% haalbaar.

## 2.25.1 – Ring vegen op mobiel werkt weer (2026-11-29)

- Oorzaak: de ring luisterde alleen naar pointer-events. Op een telefoon breekt de browser die af (pointercancel) zodra hij een horizontale veeg als scrollen of 'terug' ziet, al na een paar pixels. De ring kreeg dus nooit een hele veeg binnen. Dit speelde ook al in 2.24.0.
- Vegen met de vinger gaat nu via touch-events. Die blijven doorkomen, en een horizontale veeg wordt niet meer als scrollen gezien. Muis en pen gebruiken nog steeds pointer-events.
- Nieuwe test in mobiele emulatie (Pixel 7, echte touch-events): vegen naar links en rechts, vegen dat op een keuze begint, en tikken.

## 2.25.0 – Tegelijk zonder tv, ring met vegen en tikken bij Alleen hier (2026-11-29)

- Tegelijk tussen telefoons: kies bij 'Alleen hier' Samen → Tegelijk. Je telefoon toont een code en QR-code. Op de andere telefoon(s) vul je die code in op de startpagina ('Meedoen met code') of scan je de QR-code. Daarna zie je op elke telefoon hetzelfde raster als op de tv: een piste per speler, live stand en de anderen als geest op je eigen piste. 2 tot 4 telefoons.
- Hoe het werkt: elke telefoon rekent alleen zijn eigen speler uit en stuurt ongeveer 15 keer per seconde zijn stand naar de anderen (via de telefoon die de lobby opende). Tussen twee berichten rijden de anderen gewoon door. Komt de laatste stand van iemand niet aan, dan volgt de uitslag 4 s na je eigen finish.
- De telefoon die de lobby opende kiest het gerecht en start; de anderen kunnen ook starten of stoppen. Je eigen vak heeft een dikkere rand.
- Alleen hier: de ring bedien je met vegen en tikken (en pijltjes op een toetsenbord), niet meer met de sensor. De sensor stuurt alleen in de afdaling. De kantel-indicator bij de ring is daar weg.
- Op de startpagina heet 'Koppel met je tv' nu 'Meedoen met code', omdat het ook voor een andere telefoon werkt.
- Lobby past op een dwarse telefoon: code groot en leesbaar, vier plekken naast elkaar.

## 2.24.0 – Valse 'afgestapt' opgelost, pauzeren met het board, melding voor oude tv-browsers (2026-11-29)

- Oorzaak van de valse 'afgestapt'-pauzes: Chrome (onder andere op Android) stuurt pas een nieuwe sensorwaarde als de hoek meer dan 0,1° verandert. Sta je rustig op je board, bijvoorbeeld rechtdoor op hoge snelheid, dan komen er nauwelijks waarden binnen. De code zag 'te weinig waarden' als 'stil', en dus als afgestapt. Beide assen werden wel gebruikt, op ruwe, niet gestabiliseerde waarden. Het lag dus niet aan de drempels. Nu geldt: weinig waarden = onbekend. Pas als er 6 s vrijwel niets binnenkomt, ligt het board echt stil.
- Pauze bij afstappen staat standaard uit. Aanzetten kan in de instellingen ('Pauze als je afstapt').
- Pauzeren met het board: tijdens de afdaling het board naar achteren kantelen en 1,5 s vasthouden. Een ring in beeld loopt vol. Sturen gebruikt alleen links/rechts, dus dit zit het rijden niet in de weg. Staat ook in de uitleg.
- Te oude tv-browser (zoals de standaardbrowser op sommige smart-tv's): in plaats van een leeg of blauw scherm verschijnt een duidelijke melding. Die raadt aan een andere browser te installeren, of een Chromecast/Android TV of een laptop met HDMI te gebruiken. De controle (`js/oldbrowser.js`) is ouderwets JavaScript zonder modules en kijkt naar modules en WebGL. Laadt de game na 15 s nog steeds niet, dan verschijnt de melding ook.

## 2.23.0 – Punten op snelheid, drie snelheidszones, later 'afgestapt' (2026-11-29)

- Snelheidsbonus: een ingrediënt is meer waard naarmate je harder gaat. ×1 tot 40 km/u, ×1,4 bij 55, ×1,8 bij 70, ×2,5 bij 100 km/u. Dit komt bovenop de combo. In beeld zie je '⚡×1,8' bij het ingrediënt, en boven ×1,8 een rode gloed. Geldt ook voor Om de beurt en Tegelijk.
- Snelheid in drie zones, zoals bij echt snowboarden:
  - Recht naar beneden: versnellen, van 30 naar 70 km/u in 4,3 s en 100 km/u na ongeveer 14 s.
  - Een flauwe bocht (tot de helft): snelheid blijft gelijk.
  - Steeds scherper: steeds harder remmen. Bij 70% bocht ongeveer 7 km/u per seconde, bij een volle bocht ongeveer 25 km/u per seconde.
- De ingrediënten liggen verder uit elkaar (afstand 32 tot 16 in plaats van 26 tot 12) en zijn haalbaar tot 62 km/u (was 48). tools/reach.mjs: 100% op elk niveau.
- Remhulp: Super easy 100%, Easy 70%, Normal 50%, Pro 20%.
- Simulatie (spelers kijken ongeveer 1,6 s vooruit, remmen nooit bewust): thuisspeler haalt 92% op Easy, 87% op Normal en 73% op Pro. Stilstaan haalt 4% van de perfecte score.
- Afstappen: het board moet nu 3,5 s echt stil liggen (was 2 s), met een strengere grens (0,05°). Korte haperingen in de wifi (tot 1,5 s geen data) tellen niet meer als stil.

## 2.22.0 – Snelheid speelt de hoofdrol (2026-11-29)

- Snelheid komt alleen nog uit je lijn, niet meer uit je niveau. Rechtdoor versnel je flink: van 30 naar 70 km/u in ongeveer 4 s, 90 km/u na 7,5 s en 100 km/u na ongeveer 13 s. Een bocht remt flink af, en hoe scherper, hoe harder: een flauwe bocht scheelt een paar km/u per seconde, een volle bocht remt van 100 naar 18 km/u in 3 s. Het minimum is 18 km/u.
- Het niveau (1-10) bepaalt alleen nog hoe de ingrediënten liggen: hoe breed ze verspreid zijn, hoe dicht op elkaar en welke patronen. Niveau 1 is al lekker verspreid (2,6 in plaats van 1,6 uit het midden).
- Haalbaarheid: alles ligt zo dat het te halen is als je niet harder gaat dan 48 km/u (`SPEED.control`). Ga je harder, dan moet je eerst afremmen met een bocht. tools/reach.mjs test dat nu met een speler die zijn snelheid beheerst: 100% op elk niveau. Een speler die nergens remt haalt 94 tot 100%.
- Remhulp hoort bij Super easy, Easy en Normal (niet bij Pro): stuur je naar een ingrediënt dat je met deze snelheid niet meer haalt, dan rem je vanzelf iets extra. Simulatie op Easy: een thuisspeler haalt 93%, Super easy 96%. Op Pro moet je zelf afremmen: daar haalt een thuisspeler 80%.
- In beeld: groot snelheidsgetal met een balk tot 100 km/u, wordt geel boven 65 en rood en pulserend boven 85. Breder beeld naarmate je harder gaat (tot 84°), en boven 70 km/u trilt de camera licht. Bij Tegelijk staat ieders snelheid in het eigen vak.

## 2.21.0 – Tegelijk wordt een race; later 'afgestapt' (2026-11-29)

- Tegelijk: live tussenstand. Elke piste toont linksonder je plaats (1e goud, 2e zilver, 3e brons), en naast de klok staat de volgorde van alle spelers met het gerecht. De stand gaat op score, net als de uitslag.
- Tegelijk: de tegenstanders rijden als lichte geest met hun nummer op jouw piste mee. Wie verder is, rijdt voor je uit, zodat je elkaar ziet inhalen. Botsen kan niet. Staat een tegenstander precies op jouw plek, dan wordt hij even niet getekend.
- Afstappen wordt minder snel herkend: het board moet 2 s stil liggen (was 1 s), met een strengere grens voor 'stil' (0,09° in plaats van 0,12°). Geldt voor alle modi. Even stilstaan pauzeert dus niet meer.

## 2.20.0 – Samen spelen: om de beurt (geesten) en tegelijk (2 tot 4 spelers) (2026-11-29)

- Hoofdmenu: nieuwe keuze 👥 Samen, met twee modi.
- Om de beurt: één board en één telefoon. Kies 2, 3 of 4 spelers en een gerecht. Iedereen rijdt na elkaar hetzelfde parcours (vast zaadje, start op niveau 1). Wie na jou rijdt, ziet jouw afdaling als doorzichtige geest met een nummer, plus een live stand rechtsboven. Na elke afdaling volgt de stand met 'Speler N' als volgende keuze. Na de laatste speler: eindstand met 🏆, Nog een keer of Ander gerecht. Werkt op de tv en bij 'Alleen hier'.
- Tegelijk (alleen op de tv): spelers 2 tot 4 scannen dezelfde QR-code of voeren dezelfde code in. Scant er een tweede telefoon terwijl je in het menu staat, dan opent de lobby vanzelf. Elke telefoon ziet welke speler hij is (kleur en nummer). Een vijfde telefoon wordt geweigerd.
- Op de tv verschijnt een raster: 2 naast elkaar, of 2×2 bij 3 of 4 spelers. Elke speler heeft een eigen piste met een eigen niveau (van de eigen telefoon), maar hetzelfde parcours en hetzelfde gerecht. Iedere telefoon kan pauzeren. Speler 1 bedient de ring.
- Uitslag met 🥇🥈🥉, Nog een keer, Spelers (terug naar de lobby) of Menu.
- Techniek: `js/multi.js` (nieuw), `host()` in net.js accepteert extra telefoons op plek 2 tot 4, `seededRng` en `setRng` in game.js, geesten en een lichte modus (geen schaduwen, pixelratio 1) in world.js.
- Rooktest: nieuwe onderdelen voor om de beurt en voor tegelijk met 4 nagebootste telefoons. `ONLY=turns,multi` draait alleen die onderdelen.

## 2.19.0 – Na de afdaling naar het kookboek, Start = kookboek (2026-11-29)

- Na een afdaling gaat het spel niet meer direct door. Na 2,5 s eindscherm opent het kookboek op het gerecht dat je net speelde, met je score van deze afdaling (en 🏆 als het je beste ooit is). Na 3,5 s draait het kookboek door naar het volgende gerecht. Daar kies je zelf wanneer je start.
- De losse Start in het hoofdmenu is weg. Start opent nu het kookboek, en dat staat meteen op je eerstvolgende recept: het eerste speelbare gerecht na het gerecht dat je het laatst speelde. Is dat laatste een nieuw gerecht dat nog niet gelukt is, dan blijft hij daarop staan, zodat je het opnieuw kunt proberen.
- Ringmenu: `focus(key, id)` zet een menu op een keuze, ook als het menu nog niet zichtbaar is.

## 2.18.0 – Niveaus via hulp, alles haalbaar, sneller stijgen (2026-11-29)

- Niveaus: de besturing voelt nu op elk niveau even vlot en direct (zoals Pro). Lage gevoeligheid en veel stabilisatie maakten Super easy juist trager en wiebeliger. Het verschil zit nu in de hulp: hoe makkelijker, hoe meer de stuurhulp de bocht netjes inzet en uitrijdt, en hoe groter de ring rond een ingrediënt (Super easy 1,5×, Easy 1,3×, Normal 1,15×, Pro 1×). Op Super easy glijd je vanzelf naar een ingrediënt dat vlakbij ligt.
- Haalbaarheid: ingrediënten liggen nooit verder opzij dan je met de echte bochtdynamiek kunt halen (met marge), gerekend met de topsnelheid van het niveau. Getest met tools/reach.mjs: een perfecte speler haalt op elk niveau 100%.
- Sneller stijgen: +0,28 niveau per ingrediënt (was 0,22), en +0,1 extra bij een reeks van 5 of meer.

## 2.17.2 – Startpagina opgeschoond (2026-11-29)

- De vijf knoppen onderaan de startpagina zijn weg (kookboek, instellingen en uitleg zitten in het game-menu).
- Geen muziek meer op de website zelf; de muziek begint pas in de game (tv-scherm of Alleen hier).
- Duidelijke labels: links 'Telefoon als controller · Scan de QR-code met je telefoon', op telefoon/tablet 'Koppel met je tv · Voer de code van je tv in of scan de QR-code op de tv'.

## 2.17.1 – Minder stabilisatie (2026-11-29)

- Stabilisatie per niveau: Super easy 50%, Easy 45%, Normal 40%, Pro 35% (was 95/85/75/65). Bestaande instellingen worden eenmalig op het gekozen niveau gezet.

## 2.17.0 – Ring overal, niveaukeuze, sturen zonder terug naar het midden (2026-11-29)

- Sturen: kantelen zet een bocht in, recht staan = rechtdoor op de plek waar je bent. De boarder gaat niet meer vanzelf terug naar het midden van de piste. Uit een bocht komen gaat sneller dan hem inzetten, zodat je niet ver doorrijdt. De stuurhulp zet de bocht netjes uit als je naar een ingrediënt stuurt.
- Ringmenu is nu de standaard voor elk menu: hoofdmenu, kookboek, uitleg, pauze en eindscherm. Na elke stap van de ring zit een pauze van een seconde, zodat je niet doorschiet. Naar achteren vasthouden = terug.
- Kookboek als ring: alle gerechten rondom, in het midden het geselecteerde gerecht met ingrediënten en score. Bovenaan = spelen.
- Hoofdmenu: Super easy aan/uit is vervangen door een niveaukeuze (Super easy, Easy, Normal, Pro). Naar voren = moeilijker, naar achteren = makkelijker. Op de tv wordt het niveau doorgegeven aan de telefoon.
- Niveaus: gevoeligheid 0,3 / 0,5 / 0,7 / 1,0 en stabilisatie 95 / 85 / 75 / 65%. Menu's reageren los van de gevoeligheid, zodat ze ook op Super easy makkelijk te bedienen zijn.
- iPad/iPhone: de schermstand wordt nu goed herkend, zodat je de assen niet meer hoeft om te wisselen. Bestaande instellingen worden eenmalig teruggezet (assen niet omgewisseld, niveau opnieuw toegepast).

## 2.16.0 – Ringmenu, nieuw kookboek, scherm blijft aan (2026-11-29)

- Hoofdmenu als ring rond het Mount Chef-bord. De keuze bovenaan is geselecteerd en staat ook kort op het bord. Links/rechts kantelen draait de ring, naar voren vasthouden = gaan. Met touch: veeg om te draaien, of tik op een keuze; die draait naar boven en opent. Alle keuzes staan in één ring (Start, Kookboek, Super easy, Muziek, Uitleg, en op de tv Kantelbereik; lokaal Instellingen en Afsluiten).
- Kookboek opnieuw: het gekozen gerecht staat groot met ingrediënten en je beste score, daaronder een strook met alle gerechten. Geen overlappende scores meer.
- Scherm blijft aan op tv, telefoon en lokaal (Wake Lock, met een stil filmpje als terugval voor iPad/iPhone). Zolang er nog niet getikt is, staat er "Tik op het scherm" in beeld, want zonder tik mag de browser geen geluid maken.
- Controller: het scherm wordt waar mogelijk vastgezet in staand (Android). De besturing houdt altijd de schermstand van het begin aan. Draait het scherm toch, dan vraagt de telefoon om de draaivergrendeling aan te zetten.
- Zit je op de telefoon in de instellingen, dan bestuur je de tv niet; loopt er een afdaling, dan gaat die op pauze.

## 2.15.0 – Game-hoofdmenu bij Alleen hier, eenvoudiger instellingen (2026-11-29)

- 'Alleen hier' opent eerst het game-hoofdmenu (Start, Kookboek, Super easy, Meer) in plaats van direct de afdaling. Linksboven staat 'Game afsluiten' om terug te gaan naar de website. Kiezen kan met het board, met de toetsen (vasthouden) of door te klikken. Onder 'Meer' staan Uitleg, Instellingen en Muziek.
- 'Menu' of 'Stoppen' tijdens of na een afdaling gaat terug naar het game-hoofdmenu, niet meer naar de website.
- Sensor: waar geen toestemming nodig is (Android) gaat hij vanzelf aan. Kalibreren wordt overgeslagen: een plat board is al 0°. Kalibreren en kantelbereik meten kan nog in de instellingen.
- Instellingen: kies je besturing (sensor of toetsenbord). Bij toetsenbord kies je zelf de toetsen (klik een richting en druk een toets). Bij sensor verdwijnt de verbind-knop zodra hij werkt, en zie je een cirkel met een stip die live laat zien hoe je board reageert, met 'Kalibreer sensor' en 'Meet kantelbereik' ernaast.
- Vijf niveauknoppen: Super easy, Easy, Normal, Pro en Aangepast. De schuiven zie je alleen bij Aangepast. De drie vinkjes onderaan blijven staan.

## 2.14.0 – Startscherm met QR, geluid op iPad, bochten in de juiste volgorde (2026-11-29)

- Startscherm: links staan direct de QR-code en de cijfercode; de aparte START-stap is weg. Scant een telefoon de code, dan wordt dit scherm de tv. Het blok om een code in te voeren verschijnt alleen op telefoons en tablets (op een telefoon bovenaan).
- Geluid op iPad/iPhone (ook in Firefox, dat daar op Safari draait): het geluid wordt nu ontgrendeld bij de eerste echte tik, en de stille modus van het apparaat dempt het spel niet meer (iPadOS 17+).
- Bochten: eerst verandert je houding, dan draait het board en pas daarna verandert je richting. De boarder schuift dus niet meer opzij voordat het board gedraaid is, en kleine wiebels worden uitgedempt. Een bocht inzetten duurt nu ongeveer een halve seconde voordat je echt opzij gaat.

## 2.13.0 – Carven: board draait mee, bochten remmen, startniveau (2026-11-29)

- Het board draait in de bocht: naar links (backside) wijst de neus schuin naar links, naar rechts (frontside) schuin naar rechts. Hoe harder je de bocht in zet, hoe schuiner het board staat en hoe verder het op de kant gaat.
- Snelheid komt nu uit je lijn: recht naar beneden versnel je tot de topsnelheid van je niveau (30 km/u op niveau 1 tot 46 km/u op niveau 10). Harde en lange bochten remmen af, tot 42% bij een volle bocht. Voor/achter kantelen telt niet meer mee voor de snelheid.
- Elke afdaling start 3 niveaus lager dan het hoogste niveau van je vorige afdaling (minimaal niveau 1). Bij de start zie je even "START OP NIVEAU N".

## 2.12.0 – Bochten zoals een echte snowboarder (2026-11-29)

- De bocht volgt nu je stuurrichting in plaats van het zijwaartse schuiven van het board. Zolang je stuurt zit de kok in een bocht; stuur je niet (of nauwelijks), dan rijdt hij rechtdoor met een vlak board en de neus naar het dal.
- Sturen naar rechts = frontside: gewicht op de tenen, rechtop over de tenenkant, neus draait naar rechts. Sturen naar links = backside: op de hielen, dieper door de knieën, neus naar links.
- Wissel van richting gaat in de juiste volgorde: eerst verplaatst het lichaam (gewicht en schouders gaan naar de nieuwe kant), pas daarna kantelt het board via vlak naar de nieuwe kant en draait de neus mee.

## 2.11.0 – Echte berghellingen, rustige bochten, snelheid per niveau (2026-11-29)

- Graphics: de losse kegelbergen zijn vervangen door doorlopende berghellingen langs de piste, met golvende poedersneeuw, sneeuw op de vlakke stukken en rots waar het te steil is. Aan het eind van het dal ligt een nevelige bergketen met sneeuwtoppen. Wolken drijven langzaam door de lucht. Bomen hebben vier lagen takken.
- Bochten: geen wiebelpop meer. De rijder blijft op één kant staan en wisselt pas van frontside naar backside (of andersom) als hij duidelijk een tijdje (0,3 s) de andere kant op stuurt. De wissel zelf duurt ruim een halve seconde, via een vlak board. Het board draait rustiger mee.
- Snelheid groeit met je niveau: van 28 km/u op niveau 1 tot 42 km/u op niveau 10, en zakt weer mee als je niveau daalt. Voor/achter leunen geeft nog maar ±5 km/u (was ±18). Op hoge niveaus liggen de ingrediënten iets verder uit elkaar (12 in plaats van 9), zodat het bij die snelheid te doen blijft.
- Menu's: de grote berg heeft nu een koksmuts als top (naar Stephans schets), en de kleinere toppen hebben kleine mutsjes.

## 2.10.0 – Realistischer, bochten en standaard 12° (2026-11-28)

- Kantelbereik staat standaard op 12° in alle richtingen: na kalibreren ga je direct naar de bediening. Meten kan nog via 'Meer' → 'Kantelbereik meten' in het tv-menu. De instelling heet nu 'Volle uitslag bij …°' en betekent precies dat. Bestaande instellingen worden eenmalig teruggezet op het profiel.
- Afdalingsmuziek zonder de snelle tik (de hi-hat op de zestienden) en met een warmere snare. Menumuziek ongewijzigd.
- Bochten: het board draait mee in de rijrichting en gaat op de kant. Naar rechts is frontside (op de tenen), naar links backside (op de hielen, dieper door de knieën).
- Realistischer beeld: echte schaduwen van bomen, board en kok; filmische kleuren; sneeuwtextuur met korrel, glinstering en pistebully-ribbels die meeschuift; spoor in de sneeuw achter het board; board ligt op de sneeuw met opgebogen neus en staart; bomen in verschillende maten.

## 2.9.0 – Mount Chef-stijl, nieuwe muziek en effecten (2026-11-28)

- Menu's in Mount Chef-stijl: avondlucht met sterren en zon, bergketens, sneeuwval, en in het midden de grote berg met een koksmuts. Startscherm zonder grote doos: titel in de lucht, glazen kaarten eronder. Tv-titel met koksmuts.
- Nieuwe muziek, zelf gegenereerd. Menu: rustig en stoer (84 bpm, pads en diepe bas). Afdaling: stuwend maar niet hyper (100 bpm, kick, snare, gefilterde bas, akkoordstoten, korte lage hook). In de pauze en na de finish speelt de menumuziek.
- Menumuziek start vanzelf zodra je de pagina voor het eerst aanraakt (eerder mag de browser geen geluid maken).
- Effecten: sneeuwspray achter het board (meer als je hard stuurt), een kleurige explosie als je een ingrediënt pakt (goud bij perfect), een gouden flits bij perfect en bij een klaar gerecht.
- Kookboek: de beste score per gerecht staat groot en goudkleurig op elke kaart.

## 2.8.0 – Kookboek, super easy en minder tekst (2026-11-28)

- Kookboek in het hoofdmenu (en op de tv via 'links'): alle gerechten met beste score en hoe vaak gekookt. Gekookte gerechten kun je opnieuw spelen om je score per gerecht te verbeteren. De beste score telt alleen als het gerecht lukt.
- Super easy: geen balans nodig. Leun je naar een kant, dan schuift de kok met vaste snelheid die kant op. Sta je recht vlak bij een ingrediënt, dan glijdt hij er vanzelf heen. De snelheid ligt vast. Aan/uit via 'rechts' in het tv-menu of in de instellingen.
- Tv-menu: voor = Start, links = Kookboek, rechts = Super easy, achter = Meer (uitleg, kantelbereik, muziek).
- Kantelbereik meten nu in vier richtingen: links, rechts, voor en achter, elk 5 seconden. Voor/achter krijgt een eigen kantelhoek (ook als schuifje in de instellingen).
- Rustiger sturen: de stuurverhouding hangt niet meer af van je snelheid, en volle uitslag ligt bij je volledig gemeten bereik in plaats van 80%.
- Ingrediënten liggen in het begin verder uit elkaar (26 in plaats van 19).
- De kok staat regular (linkervoet voor).
- Kantelringen vallen niet meer over tekst: buiten het spel krijgen schermen ruimte aan de randen.
- Veel minder tekst: slogans weg, startscherm met korte kaarten, uitleg als lijstje met iconen, korter koppel- en controllerscherm.

## 2.7.0 – Mooiere berg (2026-11-28)

- Lucht met een verloop van diepblauw naar licht bij de horizon; de nevel heeft dezelfde kleur, zodat alles in elkaar overloopt.
- De zon staat hoog aan de hemel boven het dal, met een zachte gloed, in plaats van op een berg.
- Bergen zijn nu grillige low-poly pieken met rots onder en sneeuw boven in één vorm. De losse witte kappen met rare randen zijn weg.
- Een verre bergketen achter het dal geeft diepte.
- De piste is helderwit, de poedersneeuw ernaast iets blauwer. Zachte schaduw onder de kok.
- Ingrediënten hebben een blauwe rand, zodat ook witte ingrediënten (melk) opvallen op de sneeuw.

## 2.6.0 – Rustiger kalibreren en stuurhulp (2026-11-28)

Feedback van Stephan na de eerste echte test.

- Kantelbereik meten neemt de tijd: de meting wacht tot je echt op het board staat (of tot je op 'Ik sta klaar' tikt). Daarna 5 seconden aftellen, 5 seconden naar links, 5 seconden naar rechts, en de uitslag blijft 5 seconden in beeld. Ligt de telefoon tijdens het aftellen toch weer stil, dan wacht de meting opnieuw.
- Het gemeten bereik bepaalt de maximale kantelhoek op basis van je zwakste kant, zodat je beide randen haalt. Tv en telefoon tonen de uitslag ('Links 15°, rechts 19°. Bij 12° kantelen ben je aan de rand.'). De kantelhoek kan nu tot 2° omlaag voor boards met weinig uitslag.
- Stuurhulp tegen wiebelen: stuur je richting een ingrediënt, dan trekt het board je koers een deel van de afstand ernaartoe. Op niveau 1 sterk (60%), op niveau 10 nog maar 15%, dus je groeit vanzelf naar meer eigen controle. Stilstaan krijgt geen hulp. Balanstest: een thuisspeler pakt 91% in plaats van 73% en haalt gemiddeld niveau 6 in plaats van 2; een wiebelige speler gaat van 74% naar 81%. Stilstaan blijft op 2% van de perfecte score.

## 2.5.0-fase4 – Mount Chef kookt (2026-11-28)

- Elke afdaling heeft een recept (8 gerechten, van pannenkoeken tot aardbeiencrêpes).
- Geen poortjes meer: de ingrediënten liggen op de piste (idee van Stephan). Een blauwe ring op de sneeuw laat zien waar je moet rijden, het gouden midden is perfect. Gepakt ingrediënt springt naar de kok; gemist kleurt de ring rood. Ook de oefenronde gebruikt ingrediënten. Raakvenster en balans zijn gelijk gebleven.
- Receptkaart in beeld met per ingrediënt hoeveel je er nog nodig hebt. Is het gerecht klaar, dan komen er bonussterren (+50 met je vermenigvuldiger).
- Eindscherm toont of je gerecht gelukt is en hoeveel gerechten er in je kookboek staan. Het startscherm toont je kookboek.
- De speler is nu een kok op een snowboard.
- Afstappen opent het pauzemenu (en spoelt 3 seconden terug). Opstappen alleen hervat niet meer vanzelf: je kiest 'Verder' met het board. Op het eindscherm hetzelfde: 'voor' vasthouden is een nieuwe afdaling. Zo heb je de telefoon tijdens het spelen niet meer nodig.
- Board-menu op de tv verschijnt direct zodra de telefoon gekalibreerd is, niet pas na het meten van het kantelbereik.

## 2.4.0-fase3c – Startscherm, oefenronde en oefenreeks (2026-11-28)

- Startscherm volgt de echte opstelling: 'Dit is het grote scherm' staat voorop, daarna 'Dit is mijn controller' en 'Alleen dit apparaat'. De kaarten noemen de rol van het apparaat in plaats van het apparaat waarmee je verbindt.
- 'Scherm casten' heet nu 'Problemen met koppelen?' en is de reserveroute.
- Oefenronde bij de eerste keer op een apparaat: vijf brede poortjes, geen tijd en geen punten, met aanwijzingen ('Kantel naar links'). Daarna volgt direct de echte afdaling.
- Oefenreeks: het eindscherm toont hoeveel dagen op rij je hebt geoefend. Het startscherm toont je record en je reeks.

## 2.3.0-fase3b – Menu bedienen met het board (2026-11-28)

Idee van Stephan: vier 'knoppen' door het board vast te houden in een richting.

- Op de tv staan maximaal vier keuzes aan de randen: voor, achter, links, rechts. Houd het board in die richting tot de ring vol is (2 seconden, instelbaar in `TILT_MENU`).
- Na elke keuze moet je eerst een halve seconde recht staan. Zo schiet een knop nooit door naar het volgende scherm.
- Tijdens een afdaling zijn er geen kantelknoppen: lang naar één kant hangen hoort bij het spel. Pauzeren gaat door af te stappen.
- Menu na koppelen: voor = start, links = kantelbereik opnieuw meten, rechts = muziek, achter = uitleg.
- Pauze: voor = verder, links = opnieuw, rechts = muziek, achter = stoppen. Eindscherm: voor = nieuwe afdaling, achter = menu.
- Na het meten van het kantelbereik start de afdaling niet meer vanzelf: je kiest 'Start afdaling' met het board.

## 2.2.0-fase3a – Handsfree (2026-11-28)

Idee van Stephan: van het board stappen is de pauzeknop.

- Een board met iemand erop trilt altijd een beetje; een leeg board ligt stil. De game meet die onrust (standaarddeviatie van de kanteling over 1 seconde).
- Afstappen tijdens een afdaling: pauze, en het spel spoelt 3 seconden terug van vóór het afstappen, zodat gemiste poortjes niet meetellen.
- Opstappen: aftellen 3-2-1 en verder. Stap je tijdens het aftellen weer af, dan wacht het spel.
- Na het meten van het kantelbereik start de eerste afdaling vanzelf met aftellen. Na een afdaling: af- en weer opstappen voor een nieuwe.
- Stuurt de telefoon niets meer (scherm op slot), dan geldt het board als leeg en pauzeert de tv.
- Het scherm van de controller-telefoon blijft aan (Wake Lock), zodat hij niet op slot gaat op het board.
- De telefoonknoppen blijven werken als reserve; hervatten via de telefoon telt ook af.
- Drempels staan in `js/config.js` onder `PRESENCE`. Getest met een nagebootste sensor; met een echt board moeten de drempels mogelijk worden bijgesteld.

## 2.1.1 – Meldingen naast de piste (2026-11-28)

- Meldingen voor punten, reeks en niveau staan rechts naast de piste in plaats van in het zicht.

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
