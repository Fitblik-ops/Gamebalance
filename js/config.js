// Alle balanswaarden op één plek. Wijzig hier, en controleer met `node tools/sim.mjs`.

export const VERSION = '2.29.0';

export const GAME = {
  runSeconds: 60,
  points: 100,        // basispunten voor een gehaald poortje
  perfectBonus: 50,   // extra punten voor een poortje precies door het midden
};

export const GATES = {
  count: 6,            // aantal poortjes tegelijk in de wereld
  firstZ: -26,         // positie van het eerste poortje bij de start
  poleHalfWidth: 0.82, // halve breedte tussen de palen: alleen hiertussen telt een poortje als gehaald
  perfectHalfWidth: 0.3, // binnen deze afstand tot het midden: perfect
  passZ: 2.7,          // hier wordt een poortje beoordeeld
  recycleZ: 8,         // hier wordt een poortje naar achteren verplaatst
  // Afstand tussen poortjes (wereld-eenheden), korter naarmate het niveau stijgt
  gapStart: 32,
  gapEnd: 16,
  // Hoe ver poortjes uit het midden mogen staan, breder naarmate het niveau stijgt
  ampStart: 2.6,     // ook op niveau 1 al lekker verspreid
  ampEnd: 5.0,
  reachMargin: 0.6,   // ingrediënten liggen hooguit op 60% van wat een perfecte bocht haalt
  // Expertniveaus (11 t/m 40): steeds dichter op elkaar, verder uit elkaar en scherpere bochten.
  gapExpert: 11,          // afstand op niveau 40
  ampExpert: 5.5,         // tot bijna de rand van de piste
  reachMarginExpert: 0.85, // bijna de volle bocht nodig
};

// Poortjes komen in patronen, niet als losse toevalswaarden.
export const PATTERNS = {
  minLength: 3,
  maxLength: 6,
};

// Oefenronde voor nieuwe spelers: een paar brede poortjes zonder tijd en zonder punten.
export const PRACTICE = {
  gates: [-3.2, 3.2, -1.6, 1.6, 0],
  spacing: 30,
  speed: 24,
};

export const DIFFICULTY = {
  min: 1,
  base: 10,  // tot hier: de gewone opbouw (zoals voorheen)
  max: 40,   // daarboven expertniveaus; in theorie haalbaar over meerdere afdalingen
  upOnHit: 0.28,     // sneller omhoog als je goed rijdt
  streakBonus: 0.1,  // en nog iets sneller met een reeks van 5+
  downOnMiss: 0.6,
};

// Combo: opeenvolgende gehaalde poortjes verhogen de vermenigvuldiger. Een misser zet hem terug.
export const COMBO = {
  thresholds: [0, 4, 9, 16], // aantal poortjes op rij voor x1, x2, x3, x4
};

export const PISTE = {
  halfWidth: 6.2, // het board blijft binnen de piste
};

// Snelheidsbonus: een ingrediënt dat je met hoge snelheid pakt, levert meer op.
// ×1 tot 40 km/u, dan oplopend tot ×2,5 bij 100 km/u. Komt bovenop de combo.
export const SPEED_BONUS = { from: 40, to: 100, max: 2.5 };

// Snelheid komt alleen uit je lijn, niet uit je niveau.
// Rechtdoor versnel je flink (tot 100 km/u), een bocht remt flink af: hoe scherper, hoe harder.
export const SPEED = {
  start: 30,        // km/u bij de start
  min: 18,          // langzamer gaat het niet
  max: 100,         // topsnelheid als je lang genoeg recht naar beneden gaat
  // Drie zones op bochtsterkte (0 = recht naar beneden, 1 = volle bocht), zoals bij echt snowboarden:
  accel: 11,        // recht: zoveel km/u erbij per seconde (vlakt af richting de top)
  straight: 0.15,   // tot hier volop versnellen
  hold: 0.3,        // van straight tot hold: versnellen loopt af naar 0
  holdEnd: 0.5,     // van hold tot holdEnd: een flauwe bocht, snelheid blijft gelijk
  brake: 38,        // daarboven remmen, oplopend tot zoveel km/u per seconde bij een volle bocht
  brakePow: 1.7,    // >1: een scherpe bocht remt veel meer dan een halve
  control: 62,      // ingrediënten liggen zo dat ze haalbaar zijn als je niet harder gaat dan dit
  worldScale: 0.34, // km/u naar wereld-eenheden per seconde
};

// Carven in drie stappen: eerst je houding, dan draait het board, pas dan verandert je richting.
export const CARVE = {
  bodyRate: 6,       // houding volgt je stuur snel
  edgeRate: 4.5,     // board volgt je houding
  sideRate: 3.5,     // richting volgt het board (rustig, maar je rijdt niet ver door na het loslaten)
  maxSide: 7,        // zijwaartse snelheid bij een volle bocht
  release: 2.2,     // zoveel sneller kom je uit een bocht (board vlak = snel rechtdoor)
  width: 2,          // afstand tot je doel waarbij je een volle bocht zet
  anticipate: 0.5,   // tijdig uit de bocht komen, zodat je niet doorschiet
};

export const STEER = {
  range: 5.9,        // zijwaartse positie bij volle uitslag (niet meer afhankelijk van snelheid)
  followBase: 2.6,
  followPerSpeed: 0.035,
  rollAmount: 0.24,
  rollResponse: 3.2,
  pitchAmount: 0.055,
  pitchResponse: 2.5,
};

// Stuurhulp tegen wiebelen: als je stuurt en het volgende ingrediënt binnen bereik is, trekt het board
// er een deel van de afstand naartoe. Sterk op niveau 1, zwakker naarmate je beter wordt.
// Stilstaan krijgt geen hulp (minInput), zodat de score vaardigheid blijft meten.
// Elke afdaling begint een paar niveaus onder het hoogste niveau van je vorige afdaling.
export const START_LEVEL = { below: 3 };

export const ASSIST = {
  start: 0.7,      // deel van de afstand dat de hulp overbrugt op niveau 1
  end: 0.35,       // en op niveau 10
  radius: 1.8,     // alleen als het ingrediënt binnen deze zijwaartse afstand van je koers ligt
  lookAhead: 14,   // en niet verder dan dit vooruit ligt
  minInput: 0.08,  // je moet zelf sturen
};

// Super easy: geen balans nodig. Leun je voorbij de drempel naar een kant, dan schuift de kok
// met vaste snelheid die kant op; sta je recht, dan blijft hij waar hij is. Snelheid ligt vast.
// Niveau van de speler. Makkelijker = meer stuurhulp en een ruimer raakvenster, maar dezelfde
// vlotte besturing. (Trage, ongevoelige besturing maakt het juist wiebeliger en moeilijker.)
export const SKILL = {
  supereasy: { help: 1.0, window: 1.5, glide: true, brakeHelp: 1 }, // leun naar de kant van het ingrediënt, de rest gaat vanzelf
  easy: { help: 0.85, window: 1.3, brakeHelp: 0.7 },
  normal: { help: 0.6, window: 1.15, brakeHelp: 0.5 },
  pro: { help: 0.35, window: 1.0, brakeHelp: 0.2 },
};

export const INPUT = {
  // Smoothing was oorspronkelijk per frame bij 30 fps; we rekenen het tijdgebaseerd om.
  smoothingReferenceFps: 30,
  keyboardRamp: 6,        // hoe snel toetsenbordinvoer naar volle uitslag gaat (per seconde)
  rangeMeasureSeconds: 20, // duur van de bereikmeting (5 s links, rechts, voor en achter)
  rangeReadySeconds: 1.5, // zo lang moet iemand op het board staan voordat het aftellen begint
  rangePrepSeconds: 5,    // aftellen voordat het meten begint
  rangeUse: 1.0,          // volle uitslag bij het volledig gemeten bereik
};

export const SENSOR_DEFAULTS = {
  lrSens: 1.0, fbSens: 0.8, dead: 2.5, smooth: 65, maxTilt: 12, maxTiltFB: 12,
  invertLR: false, invertFB: false, swapAxes: false,
  autoPause: false, // pauze als je afstapt: standaard uit (gaf te vaak een valse pauze); pauzeren met de knop op de telefoon (achterover kantelen pauzeert bewust niet: dat gebeurde per ongeluk tijdens het rijden)
};

// Toetsenbord: standaard de pijltjes. Spelers kunnen per richting een eigen toets kiezen.
export const DEFAULT_KEYS = { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown' };

// Stabilisatie is lager dan in 1.x: directe respons is belangrijker dan vloeiendheid.
// Besturingsgevoel per niveau: overal vlot en direct (zoals Pro); het verschil zit in de hulp (zie SKILL).
export const PRESETS = {
  supereasy: { lrSens: 0.9, fbSens: 0.9, dead: 2.5, smooth: 40, maxTilt: 12, maxTiltFB: 12 },
  easy: { lrSens: 0.9, fbSens: 0.9, dead: 2.5, smooth: 40, maxTilt: 12, maxTiltFB: 12 },
  normal: { lrSens: 1.0, fbSens: 1.0, dead: 2, smooth: 35, maxTilt: 12, maxTiltFB: 12 },
  pro: { lrSens: 1.0, fbSens: 1.0, dead: 1.5, smooth: 35, maxTilt: 12, maxTiltFB: 12 },
};

// Verhoog dit getal als bewaarde instellingen van spelers opnieuw op een profiel moeten worden gezet.
export const SETTINGS_VERSION = 6; // 6: niveaus via hulp i.p.v. trage besturing. 5: stabilisatie 50/45/40/35. 4: nieuwe niveaus en automatische schermstand (assen niet meer handmatig omwisselen)

// Handsfree: van het board stappen = pauze, opstappen = aftellen en verder.
// Een board met iemand erop trilt altijd een beetje; een leeg board ligt doodstil.
export const PRESENCE = {
  windowSeconds: 1.0,      // over dit venster meten we de onrust van de sensor
  stillThreshold: 0.05,    // standaarddeviatie (graden) waaronder het board als leeg geldt (0.12 en 0.09 waren te gevoelig)
  activeThreshold: 0.35,   // en waarboven er iemand op staat (hysterese)
  stillSeconds: 3.5,       // zo lang echt stil = afgestapt (1 s en 2 s waren te snel)
  activeSeconds: 0.4,      // zo lang beweging = opgestapt
  rewindSeconds: 3,        // bij pauze zoveel seconden terug in het spel
  countdownSeconds: 3,
};

// Menu's bedienen met het board: kantel in een richting en houd vast.

export const TILT_MENU = {
  holdSeconds: 2.0,     // zo lang vasthouden om te kiezen
  threshold: 0.55,      // minimale uitslag (0..1) in de gekozen richting
  crossLimit: 0.6,      // de andere as moet duidelijk kleiner zijn (verhouding)
  neutral: 0.25,        // binnen deze uitslag geldt het board als recht
  rearmSeconds: 0.5,    // na een keuze eerst zo lang recht staan voordat er weer gekozen kan worden
};

export const NET = {
  peerPrefix: 'bba-',
  heartbeatTimeoutMs: 10000,
  tiltSendHz: 30,
};

// Na een afdaling: eerst even het eindscherm, dan het kookboek met je score,
// daarna draait het kookboek door naar het volgende gerecht (in ms).
export const AFTER_RUN = { toCookbook: 2500, toNextDish: 3500 };

// Samen spelen: kleur per speler (1 t/m 4), voor geesten, raster en uitslag.
export const PLAYERS = {
  max: 4,
  colors: [0xffcf78, 0x4fd1c5, 0xf472b6, 0x60a5fa],
  css: ['#ffcf78', '#4fd1c5', '#f472b6', '#60a5fa'],
  ghostSampleHz: 10, // zo vaak per seconde bewaren we waar je rijdt (voor de geest)
};

// Race (boardercross): zo snel mogelijk naar beneden over een afgezette baan, met obstakels en andere rijders.
// Snelheid komt net als in het kookboek alleen uit je lijn (SPEED): rechte stukken = gas, bochten = remmen.
// Elke baan ligt vast (vast zaadje), zodat je eigen record iets betekent.
export const RACE = {
  courses: [
    // halfWidth = halve breedte van de baan. slope = hoe scherp de bochten zijn (zijwaarts per meter vooruit).
    // obstacleGap = gemiddelde afstand tussen obstakels (rots of boompje); jumpGap = afstand tussen schansen.
    // cpu = topsnelheid (km/u) van de drie tegenstanders bij Pro; op makkelijkere niveaus rijden ze langzamer.
    { id: 'groen', name: 'Groene baan', icon: '🟢', color: '#3ecf6e', seed: 1101, length: 1300, halfWidth: 3.8, slope: 0.2, obstacleGap: 150, jumpGap: 330, cpu: [62, 70, 78] },
    { id: 'rood', name: 'Rode baan', icon: '🔴', color: '#ef4444', seed: 2202, length: 1350, halfWidth: 3.4, slope: 0.27, obstacleGap: 115, jumpGap: 260, cpu: [66, 74, 82] },
    { id: 'zwart', name: 'Zwarte baan', icon: '⚫', color: '#1f2937', seed: 3303, length: 1400, halfWidth: 3.0, slope: 0.33, obstacleGap: 90, jumpGap: 220, cpu: [70, 78, 86] },
  ],
  startStraight: 60,   // recht stuk na de start
  finishStraight: 80,  // recht stuk voor de finish
  // Bochten: de baan zwaait van de ene kant van de berg naar de andere, met een recht stuk ertussen.
  bendMin: 0.6,        // een bocht gaat minstens tot dit deel van de ruimte opzij
  straightMin: 25, straightMax: 70, // rechte stukken tussen de bochten
  pisteEdge: 11.0,     // de buitenkant van de baan blijft binnen het vlakke deel van het dal
  riderHalf: 0.3,      // halve breedte van een rijder
  obstacleRadius: 0.45,
  treeShare: 0.5,      // dit deel van de obstakels is een boompje, de rest een rots
  crashSeconds: 1.4,   // zo lang lig je na een botsing met een obstakel
  crashKeep: 0.3,      // dit deel van je snelheid houd je over
  // Schans: hele breedte van de baan. In de lucht stuur je niet; land je recht, dan krijg je snelheid erbij.
  jumpAir: 0.55,       // seconden in de lucht bij lage snelheid
  jumpAirPerKmh: 0.006, // en zoveel extra per km/u
  jumpHeight: 1.3,
  cleanLanding: 0.35,  // board minder schuin dan dit bij de landing = strak geland
  landBoost: 8,        // km/u erbij bij een strakke landing
  landKeep: 0.82,      // deel van je snelheid na een scheve landing
  wallBrake: 50,       // km/u per seconde remmen zolang je langs het hek schuurt
  wallImpact: 3.5,     // extra snelheidsverlies per eenheid zijwaartse botssnelheid
  contactWidth: 0.58,  // zo dicht naast elkaar = contact (twee boards naast elkaar raken net)
  contactLength: 1.1,  // en zo dicht achter elkaar
  push: 4.2,           // zijwaartse duw die je krijgt
  pushLoss: 7,         // km/u verlies voor wie geduwd wordt
  pusherLoss: 2,       // en voor wie duwt
  wobbleSeconds: 0.4,  // na een duw zo lang niet sturen
  lanes: [-2.4, -0.8, 0.8, 2.4], // startposities naast elkaar
  // Tegenstanders per niveau: deel van hun topsnelheid, en de kans dat ze een obstakel te laat zien.
  cpuSkill: { supereasy: [0.75, 0.3], easy: [0.85, 0.2], normal: [0.93, 0.12], pro: [1.0, 0.06] },
  cpuColors: [0xff8a3d, 0xa78bfa, 0x94a3b8],
  cpuNames: ['Pierre', 'Yuki', 'Bram'], // tegenstanders van de computer
  maxSeconds: 240,     // daarna stopt de race hoe dan ook
};

// Rijders om uit te kiezen (bouw: js/riders.js). Bewaard per toestel.
export const RIDERS = [
  { id: 'chef', icon: '🧑‍🍳', name: 'Kok' },
  { id: 'squirrel', icon: '🐿️', name: 'Eekhoorn' },
  { id: 'penguin', icon: '🐧', name: 'Pinguïn' },
  { id: 'grandpa', icon: '👴', name: 'Opa' },
];
