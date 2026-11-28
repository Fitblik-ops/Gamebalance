// Alle balanswaarden op één plek. Wijzig hier, en controleer met `node tools/sim.mjs`.

export const VERSION = '2.0.0-fase1';

export const GAME = {
  runSeconds: 60,
  points: 100,
};

export const GATES = {
  count: 5,            // aantal poortjes tegelijk in de wereld
  firstZ: -24,         // positie van het eerste poortje bij de start
  startSpacing: 20,    // afstand tussen de poortjes bij de start
  startSpread: 1.3,    // breedte waarbinnen de startpoortjes vallen
  gapBase: 20,         // afstand tot het volgende poortje op niveau 1
  gapPerLevel: 1.15,   // zoveel korter per niveau
  ampBase: 0.65,       // maximale afwijking uit het midden op niveau 1
  ampPerLevel: 0.34,   // zoveel breder per niveau
  hitHalfWidth: 1.55,  // binnen deze afstand tot het midden telt een poortje als gehaald
  poleHalfWidth: 0.82, // halve breedte tussen de palen (alleen visueel)
  passZ: 2.7,          // hier wordt een poortje beoordeeld
  recycleZ: 8,         // hier wordt een poortje naar achteren verplaatst
};

export const DIFFICULTY = {
  min: 1,
  max: 5,
  upOnHit: 0.16,
  downOnMiss: 0.38,
};

export const SPEED = {
  base: 30,         // km/u in neutrale stand
  fbRange: 18,      // km/u erbij of eraf bij volledig voor- of achterover
  fbClamp: 0.8,     // maximale invloed van voor/achter
  response: 1.15,   // hoe snel de snelheid naar het doel gaat
  worldScale: 0.34, // km/u naar wereld-eenheden per seconde
};

export const STEER = {
  range: 4.7,        // maximale zijwaartse positie van het board
  speedGainBase: 0.9,
  speedGainDiv: 38,
  followBase: 2.6,
  followPerSpeed: 0.035,
  rollAmount: 0.24,
  rollResponse: 3.2,
  pitchAmount: 0.055,
  pitchResponse: 2.5,
};

export const INPUT = {
  // Smoothing was oorspronkelijk per frame bij 30 fps; we rekenen het tijdgebaseerd om.
  smoothingReferenceFps: 30,
  keyboardRamp: 6, // hoe snel toetsenbordinvoer naar volle uitslag gaat (per seconde)
};

export const SENSOR_DEFAULTS = {
  lrSens: 0.75, fbSens: 0.65, dead: 4, smooth: 80, maxTilt: 30,
  invertLR: false, invertFB: false, swapAxes: false,
};

export const PRESETS = {
  easy: { lrSens: 0.65, fbSens: 0.55, dead: 4.5, smooth: 82, maxTilt: 32 },
  normal: { lrSens: 0.85, fbSens: 0.75, dead: 3.5, smooth: 75, maxTilt: 30 },
  pro: { lrSens: 1.15, fbSens: 1.05, dead: 2, smooth: 58, maxTilt: 25 },
};

export const NET = {
  peerPrefix: 'bba-',
  heartbeatTimeoutMs: 10000,
  tiltSendHz: 30,
};
