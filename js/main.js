// Mount Chef – opstart en schermflow. Verbindt invoer, spel, wereld, audio en koppeling.
import { NET, PRESENCE, GAME, INPUT, START_LEVEL, PRESETS, AFTER_RUN, PLAYERS, RACE, RIDERS } from './config.js';
import { createRace, buildCourse, courseById, formatTime, airHeight } from './race.js';
import { createPresence } from './presence.js';
import { createRingMenu } from './ringmenu.js';
import { createKitchen, loadCookbook, loadDishBest, saveDishScore, dishList, nextDish, saveLastDish, INGREDIENTS, BONUS, RECIPES } from './kitchen.js';
import { load, loadRaw, save } from './storage.js';
import { createGame, multiplierFor, seededRng } from './game.js';
import { createMulti, cleanName } from './multi.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { makeCode, host, join } from './net.js';

const $ = id => document.getElementById(id);
const SCREENS = ['home', 'settings', 'help', 'cookbook', 'raceMenu', 'riderMenu', 'gameScreen', 'castGuide', 'tvReady', 'controllerScreen', 'together', 'match', 'lobby', 'multiScreen', 'multiResult'];

const input = createInput();
const audio = createAudio();
// Twee spelsoorten: het kookboek (ingrediënten pakken in 60 s) en de race (snelste tijd naar beneden).
// `game` wijst naar de spelsoort van de huidige afdaling; beide hebben dezelfde vorm (state, step, start, ...).
const cookGame = createGame();
let game = cookGame;
let raceCourse = null; // gekozen baan (race) of null (kookboek)
const isRace = () => !!raceCourse;
// Verstreken tijd in de afdaling: de race telt op, het kookboek telt af.
const elapsedOf = st => (st.mode === 'race' ? st.elapsed : GAME.runSeconds - st.time);
const presence = createPresence();
const ringMenu = createRingMenu(document.getElementById('ringMenu'));

// ---------- Keuken ----------
let kitchen = null;
const emojiFor = item => (!item ? null : item === 'bonus' ? BONUS.emoji : item === 'oefen' ? '🍎' : INGREDIENTS[item]?.emoji || null);

// Gekozen gerecht uit het kookboek (opnieuw spelen); null = het eerstvolgende nieuwe gerecht.
let chosenRecipe = null;

// ---------- Om de beurt (geesten) ----------
// Met één board en één telefoon na elkaar dezelfde afdaling; wie na jou rijdt, ziet jouw geest.
// match: { players, turn, recipe, seed, runs: [{ score, samples, cooked }], current: [samples] }
let match = null;
let ghostAccum = 0;
const playerColor = n => PLAYERS.css[(n - 1) % PLAYERS.css.length];
function newMatch(players) {
  match = { players, turn: 0, recipe: null, seed: 0, runs: [], current: [] };
}
function matchTurnLabel() { return 'Speler ' + (match.turn + 1); }
// Waar was deze geest op tijdstip t? (monsters liggen op volgorde van tijd)
function sampleAt(samples, t) {
  if (!samples.length) return null;
  let lo = 0, hi = samples.length - 1;
  if (t <= samples[0].t) return samples[0];
  if (t >= samples[hi].t) return samples[hi];
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (samples[mid].t <= t) lo = mid; else hi = mid; }
  const a = samples[lo], b = samples[hi], f = (t - a.t) / ((b.t - a.t) || 1);
  return { t, d: a.d + (b.d - a.d) * f, x: a.x + (b.x - a.x) * f, e: a.e + (b.e - a.e) * f, s: a.s, dn: a.dn };
}
function ghostList() {
  if (!match || game.state.practice) return [];
  const t = elapsedOf(game.state);
  const out = [];
  match.runs.forEach((run, i) => {
    const g = sampleAt(run.samples, t);
    if (!g) return;
    // Race: de stand gaat op afstand (wie verder is, staat voor), niet op punten.
    out.push({ x: g.x, z: 3 - (g.d - game.state.distance), edge: g.e, down: !!g.dn, color: PLAYERS.colors[i % PLAYERS.colors.length], label: String(i + 1), score: isRace() ? g.d : g.s, n: i + 1 });
  });
  return out;
}
let ghostBoardAt = 0;
function renderGhostBoard(ghosts, now) {
  const el = $('ghostBoard');
  if (!match) { el.hidden = true; return; }
  if (now - ghostBoardAt < 200) return;
  ghostBoardAt = now;
  const rows = ghosts.map(g => ({ n: g.n, score: g.score, me: false }));
  rows.push({ n: match.turn + 1, score: isRace() ? game.state.distance : game.state.score, me: true });
  rows.sort((a, b) => b.score - a.score);
  el.hidden = rows.length < 2;
  el.innerHTML = rows.map((r, i) => `<div class="gb${r.me ? ' me' : ' ghost'}" style="--pc:${playerColor(r.n)}"><i>${r.n}</i>${isRace() ? (i + 1) + 'e' : r.score.toLocaleString('nl-NL')}</div>`).join('');
}
function recordGhost(dt) {
  if (!match || game.state.practice) return;
  ghostAccum += dt;
  if (ghostAccum < 1 / PLAYERS.ghostSampleHz) return;
  ghostAccum = 0;
  const st = game.state;
  match.current.push({ t: elapsedOf(st), d: st.distance, x: st.boardX, e: st.edge, s: st.score, dn: st.down > 0 ? 1 : 0 });
}

// Het scherm met de stand: wie is aan de beurt, wie staat er voor.
function showMatch() {
  if (!match) return;
  resetGameView();
  setPhase('idle');
  const r = match.recipe;
  $('matchDish').textContent = match.course ? match.course.icon : r ? r.emoji : '';
  $('matchTitle').textContent = match.course ? '🏁 ' + match.course.name : '🔁 Om de beurt';
  const done = match.turn >= match.players;
  if (match.course) { renderRaceMatchRows(done); show('match'); return; }
  const best = Math.max(...match.runs.map(x => x.score), 0);
  $('matchRows').innerHTML = Array.from({ length: match.players }, (_, i) => {
    const run = match.runs[i];
    const cls = run ? (done && run.score === best && best > 0 ? ' win' : '') : (i === match.turn ? ' turn' : ' wait');
    const score = run ? run.score.toLocaleString('nl-NL') : (i === match.turn ? '▶' : '·');
    const note = run ? `<small>${run.hits}/${run.hits + run.misses} gepakt${run.cooked && r ? ' · ' + r.emoji + '✓' : ''}</small>` : '';
    return `<div class="match-row${cls}" style="--pc:${playerColor(i + 1)}"><span class="pd">${i + 1}</span><span class="pn">${done && run && run.score === best && best > 0 ? '🏆 ' : ''}Speler ${i + 1}${note}</span><span class="ps">${score}</span></div>`;
  }).join('');
  show('match');
}
// Race om de beurt: snelste tijd wint.
function renderRaceMatchRows(done) {
  const times = match.runs.filter(Boolean).map(x => x.time);
  const best = times.length ? Math.min(...times) : 0;
  $('matchRows').innerHTML = Array.from({ length: match.players }, (_, i) => {
    const run = match.runs[i];
    const win = done && run && run.time === best;
    const cls = run ? (win ? ' win' : '') : (i === match.turn ? ' turn' : ' wait');
    const val = run ? formatTime(run.time) : (i === match.turn ? '▶' : '·');
    const note = run ? `<small>${run.crashes ? '💥 ' + run.crashes : '✓'}${run.time > best ? ' · +' + formatTime(run.time - best) : ''}</small>` : '';
    return `<div class="match-row${cls}" style="--pc:${playerColor(i + 1)}"><span class="pd">${i + 1}</span><span class="pn">${win ? '🏆 ' : ''}Speler ${i + 1}${note}</span><span class="ps">${val}</span></div>`;
  }).join('');
}
function startTurn() {
  if (!match) return;
  if (match.course) raceCourse = match.course;
  else if (!match.recipe) { openCookbook(); return; }
  if (match.turn >= match.players) { match.turn = 0; match.runs = []; match.seed = (Math.random() * 2 ** 31) >>> 0; }
  chosenRecipe = match.recipe;
  if (role !== 'tv') role = null;
  enterGame(handsfreeActive() || localGame);
}
function endMatch() { match = null; toBoardMenu(); }
function newKitchen() {
  kitchen = createKitchen(chosenRecipe || nextDish(), match ? seededRng(match.seed ^ 0x5bd1e995) : Math.random);

  game.setItemProvider(kitchen.nextItem);
  renderRecipe();
}

function renderRecipe(bumpItem = null) {
  if (!kitchen) return;
  const r = kitchen.recipe;
  const p = kitchen.progress();
  $('rcEmoji').textContent = r.emoji;
  $('rcName').textContent = p.cooked ? r.name + ' ✓' : r.name;
  $('recipeCard').classList.toggle('cooked', p.cooked);
  $('rcItems').innerHTML = Object.entries(r.needs).map(([k, n]) => {
    const got = Math.min(p.have[k], n);
    return `<div class="rc-item${got >= n ? ' full' : ''}${k === bumpItem ? ' bump' : ''}"><span>${INGREDIENTS[k].emoji}</span><span>${got}/${n}</span><span class="bar"><i style="width:${got / n * 100}%"></i></span></div>`;
  }).join('');
}

function flash(kind) {
  const el = $('flash');
  el.className = ''; void el.offsetWidth; el.className = kind;
}

let dishTimer = null;
function showDishBanner(text) {
  const el = $('dishBanner');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(dishTimer);
  dishTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

// Rol van dit apparaat: null (lokaal), 'tv' (groot scherm) of 'controller' (telefoon).
let role = null;
let localGame = false; // 'Alleen hier': dit apparaat is scherm én besturing, met het game-hoofdmenu
let localPeer = false; // deze telefoon doet zonder tv mee met 'Tegelijk' van een andere telefoon (code ingevuld)
let lastTilt = { lr: 0, fb: 0 };
// Zonder tv bedien je de ring met vegen en tikken; de sensor stuurt alleen in de afdaling.
const touchRing = () => localGame || localPeer;
let link = null;          // actieve PeerJS-koppeling
let lastRemoteAt = 0;
let remoteTilt = { lr: 0, fb: 0 };
let remoteMenuTilt = { lr: 0, fb: 0 };
let world = null;
let engineError = '';
let tvResetTimer = null;
let tvTitleTimer = null;

// ---------- Schermen ----------
function show(id) {
  for (const s of SCREENS) $(s).classList.toggle('active', s === id);
  document.body.classList.toggle('tv-mode', role === 'tv');
  if (id === 'home') { localGame = false; localPeer = false; }
  document.body.classList.toggle('local-mode', localGame);
  document.body.classList.toggle('touch-ring', touchRing());
  if (role !== 'controller') document.body.classList.toggle('control-keyboard', input.settings.control === 'keyboard');
  document.body.classList.toggle('in-game', id === 'gameScreen');
  if (id !== 'gameScreen') menuMusic();
  if (id === 'home') hostFromHome();
  if (id === 'gameScreen' && world) requestAnimationFrame(() => world.resize());
}
const activeScreen = () => SCREENS.find(s => $(s).classList.contains('active'));

// 'Tegelijk': extra telefoons (speler 2 t/m 4) en het raster op de tv. Zie multi.js.
let pairUrl = '', pairCodeNow = '';
const multi = createMulti({
  $, show, activeScreen, emojiFor, audio,
  getLink: () => link,
  loadWorld: () => worldReady,
  recipe: () => nextDish(),
  raceCourse: () => raceCourse,
  p1Name: () => (role === 'tv' ? tvP1Name : myName()),
  p1Rider: () => myRider(),
  setRaceCourse: c => { raceCourse = c; rmId = c.id; },
  p1Level: () => currentLevel(),
  p1Tilt: () => remoteTilt,
  mode: () => (role === 'tv' ? 'tv' : localPeer ? 'guest' : 'host'),
  localTilt: () => lastTilt,
  leave: () => leaveLocalPeer(),
  pairUrl: () => pairUrl,
  pairCode: () => pairCodeNow,
  toMenu: () => toBoardMenu(),
  // Scant er een tweede telefoon terwijl je in het menu staat, dan gaat de tv naar 'Tegelijk'.
  onJoin: () => { if (phase === 'idle' && ['tvReady', 'together', 'cookbook'].includes(activeScreen()) && (tvHandsfreeReady || localGame)) multi.openLobby(); },
});

// ---------- Naam van de speler ----------
// Per telefoon bewaard; zichtbaar boven je rijder bij Samen, in de lobby en in de uitslag.
const NAME_KEY = 'mountChefName';
// In het geheugen bijhouden: twee tabbladen delen dezelfde opslag maar elk heeft een eigen rijder.
let ownName = cleanName(loadRaw(NAME_KEY, ''));
const myName = () => ownName;
let tvP1Name = '';
function setMyName(v) {
  const n = cleanName(v);
  ownName = n;
  save(NAME_KEY, n);
  for (const id of ['playerName', 'settingsName']) if ($(id).value !== n && document.activeElement !== $(id)) $(id).value = n;
  if (role === 'controller' || localPeer) link?.send({ type: 'name', name: n });
}
// ---------- Rijder kiezen (kok, eekhoorn, pinguïn, opa) ----------
const RIDER_KEY = 'mountChefRider';
const riderDef = id => RIDERS.find(r => r.id === id) || RIDERS[0];
let ownRider = riderDef(loadRaw(RIDER_KEY, 'chef')).id;
let tvP1Rider = '';
const myRider = () => (role === 'tv' && tvP1Rider ? tvP1Rider : ownRider);
function setMyRider(id) {
  ownRider = riderDef(id).id;
  tvP1Rider = '';
  save(RIDER_KEY, ownRider);
  if (role === 'controller' || localPeer) link?.send({ type: 'rider', rider: ownRider });
  renderRiderPick();
}
// Op de telefoon (controller): vier knoppen onder je naam.
function renderRiderPick() {
  const el = $('riderPick');
  if (!el) return;
  if (!el.children.length) {
    el.innerHTML = RIDERS.map(r => `<button type="button" data-rider="${r.id}" aria-label="${r.name}">${r.icon}</button>`).join('');
    el.addEventListener('click', e => { const b = e.target.closest('[data-rider]'); if (b) setMyRider(b.dataset.rider); });
  }
  for (const b of el.children) b.classList.toggle('on', b.dataset.rider === ownRider);
}
renderRiderPick();
// Tegenstanders van de computer: de rijders die jij niet bent, op volgorde.
const cpuRider = i => RIDERS.filter(r => r.id !== myRider())[i % (RIDERS.length - 1)].id;

for (const id of ['playerName', 'settingsName']) {
  $(id).value = myName();
  $(id).addEventListener('input', e => setMyName(e.target.value));
  $(id).addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
}

// ---------- 3D-wereld laden (los, zodat menu's ook werken zonder WebGL) ----------
let worldModule = null;
const worldReady = import('./world.js')
  .then(m => { worldModule = m; world = m.createWorld($('gameCanvas')); return m; })
  .catch(e => { engineError = e?.message || String(e); console.error(e); return null; });

$('gameCanvas').addEventListener('webglcontextlost', e => {
  e.preventDefault();
  game.state.running = false;
  audio.stopMusic();
  world = null;
  engineError = 'De grafische verbinding is onderbroken. Herlaad de pagina.';
  showEngineError();
});

function showEngineError() {
  show('gameScreen');
  $('gameEngineErrorText').textContent = 'De grafische engine kon niet starten. ' + (engineError || 'Controleer WebGL-ondersteuning en herlaad de pagina.');
  $('gameEngineError').classList.add('show');
}
$('gameEngineBack').onclick = () => { $('gameEngineError').classList.remove('show'); show('home'); };
$('gameEngineRetry').onclick = () => location.reload();

// ---------- Instellingen ----------
const SLIDERS = { lrSens: v => v.toFixed(1) + '×', fbSens: v => v.toFixed(1) + '×', dead: v => v + '°', smooth: v => v + '%', maxTilt: v => v + '°', maxTiltFB: v => v + '°' };
const LABELS = { lrSens: 'lrVal', fbSens: 'fbVal', dead: 'deadVal', smooth: 'smoothVal', maxTilt: 'maxVal', maxTiltFB: 'maxFBVal' };
const CHECKS = ['invertLR', 'invertFB', 'swapAxes', 'autoPause'];

const KEY_NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: 'Spatie', ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Ctrl', ControlRight: 'Ctrl', Enter: 'Enter' };
const keyName = code => KEY_NAMES[code] || code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');
let capturingKey = null;


function renderSettings() {
  for (const [k, fmt] of Object.entries(SLIDERS)) {
    $(k).value = input.settings[k];
    $(LABELS[k]).textContent = fmt(Number(input.settings[k]));
  }
  for (const k of CHECKS) $(k).checked = !!input.settings[k];
  const level = currentLevel();
  document.querySelectorAll('[data-level]').forEach(b => b.classList.toggle('selected', b.dataset.level === level));
  document.body.classList.toggle('level-custom', level === 'custom');
  // Op de telefoon-controller is de sensor altijd de besturing.
  const control = role === 'controller' ? 'sensor' : input.settings.control;
  document.querySelectorAll('[data-control]').forEach(b => b.classList.toggle('selected', b.dataset.control === control));
  document.body.classList.toggle('control-keyboard', control === 'keyboard');
  document.querySelectorAll('[data-key]').forEach(b => {
    const d = b.dataset.key;
    b.classList.toggle('capturing', capturingKey === d);
    b.querySelector('b').textContent = capturingKey === d ? 'druk een toets…' : keyName(input.settings.keys[d]);
  });
  renderSensor();
}
// Verbind-knop alleen zolang er geen sensordata is; daarna de live cirkel en kalibreren.
function renderSensor() {
  const on = input.sensor.receiving;
  $('connect').hidden = on;
  $('sensorLive').hidden = !on;
}
for (const k of Object.keys(SLIDERS)) $(k).addEventListener('input', e => { input.setSetting(k, Number(e.target.value)); input.setCustom(); if (superEasy()) setSuperEasy(false); renderSettings(); });
for (const k of CHECKS) $(k).addEventListener('change', e => input.setSetting(k, e.target.checked));
document.querySelectorAll('[data-level]').forEach(b => b.addEventListener('click', () => {
  const lvl = b.dataset.level;
  if (lvl === 'custom') { input.setCustom(); setSuperEasy(false); if (role === 'controller') link?.send({ type: 'level', level: 'custom' }); }
  else setLevel(lvl);
  renderSettings();
}));
document.querySelectorAll('[data-control]').forEach(b => b.addEventListener('click', () => {
  input.setControl(b.dataset.control);
  if (b.dataset.control === 'sensor' && !input.sensor.receiving) connectSensor();
  renderSettings();
}));
document.querySelectorAll('[data-key]').forEach(b => b.addEventListener('click', () => {
  capturingKey = b.dataset.key;
  renderSettings();
  input.captureKey(code => {
    if (code) input.setKey(capturingKey, code);
    capturingKey = null;
    renderSettings();
  });
}));

function openSettings() {
  const ctrl = role === 'controller';
  // Instellingen op de telefoon tijdens een afdaling: zet de tv op pauze.
  if (ctrl && (controllerState === 'running')) { link?.send({ type: 'pause' }); setControllerState('paused'); }
  document.body.classList.toggle('settings-controller', ctrl);
  $('settingsTitle').textContent = ctrl ? '⚙ Sensorinstellingen' : '⚙ Instellingen';
  sensorStatus('');
  renderSettings();
  show('settings');
}
$('controllerSettings').onclick = openSettings;
$('backHome').onclick = () => {
  document.body.classList.remove('settings-controller');
  if (role === 'controller') show('controllerScreen');
  else if (localGame) toBoardMenu();
  else show('home');
};

// ---------- Sensor ----------
function sensorStatus(t) { $('sensorStatus').textContent = t; }

async function connectSensor() {
  try {
    await input.connectSensor();
    setTimeout(() => {
      if (!input.sensor.receiving && activeScreen() === 'settings') sensorStatus('Geen sensordata. Dit apparaat heeft misschien geen bewegingssensor.');
    }, 4000);
  } catch (e) {
    sensorStatus('Sensorfout: ' + e.message);
    if (role === 'controller') $('controllerConnectStatus').textContent = 'Sensorfout: ' + e.message;
  }
}
$('connect').onclick = connectSensor;
// Waar geen toestemming nodig is (Android), zetten we de sensor zelf aan: dan hoef je niets te kiezen.
function autoConnectSensor() {
  const needsTap = typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function';
  if (!needsTap && !input.sensor.listening) connectSensor();
}
$('controllerConnect').onclick = () => { lockPortrait(); connectSensor(); };

// Zodra de sensor data geeft, zijn we klaar: kalibreren slaan we over (kan later in de instellingen).
input.onSensorData(({ first }) => {
  if (!first) return;
  input.autoCalibrate();
  sensorStatus('');
  renderSensor();
  if (role === 'controller') { input.holdAngle(); controllerReady(); }
});
function controllerReady() {
  controllerStep('main');
  link?.send({ type: 'sensor', connected: true });
  link?.send({ type: 'calibrated', done: true });
  // Kantelbereik staat standaard op 12°; meten kan later via 'Meer' in het tv-menu.
  link?.send({ type: 'rangeDone', ok: true, standard: true });
  link?.send({ type: 'level', level: currentLevel() });
  link?.send({ type: 'easy', on: superEasy() });
  link?.send({ type: 'name', name: myName() });
  link?.send({ type: 'rider', rider: ownRider });
  enterLocalPeer();
}

function calibrate() {
  if (!input.calibrate()) { sensorStatus('Verbind eerst de sensor.'); return; }
  sensorStatus('Gekalibreerd ✓');
  if (role === 'controller') link?.send({ type: 'calibrated', done: true });
}

// ---------- Kantelbereik meten ----------
const METER_SCALE = 40; // graden voor een volle meter
function setMeter(fillId, maxId, current, max) {
  const pct = v => Math.min(50, Math.abs(v) / METER_SCALE * 50);
  const f = $(fillId);
  f.style.width = pct(current) + '%';
  f.style.left = current >= 0 ? '50%' : (50 - pct(current)) + '%';
  $(maxId).style.width = (pct(max) * 2) + '%';
}

let rangeBusy = false;
const SIDE_WORD = { left: 'links', right: 'rechts', forward: 'voren', back: 'achteren' };
const SIDE_TITLE = { left: '← Kantel naar links', right: 'Kantel naar rechts →', forward: '↑ Kantel naar voren', back: '↓ Kantel naar achteren' };
function rangeSummary(r) {
  const parts = [`Links ${Math.round(r.left)}°, rechts ${Math.round(r.right)}°, voor ${Math.round(r.forward)}°, achter ${Math.round(r.back)}°.`];
  parts.push(`Bij ${r.fullAt}° opzij ben je aan de rand van de piste.`);
  if (r.okFB) parts.push(`Voor/achter: volle uitslag bij ${r.fullAtFB}°.`);
  else parts.push('Voor/achter te weinig gemeten; daar blijft de standaard staan.');
  return parts.join(' ');
}
$('measureRange').onclick = async () => {
  if (rangeBusy || !input.sensor.receiving) return;
  rangeBusy = true;
  $('measureRange').disabled = true;
  $('rangeMeterBox').hidden = false;
  $('rangeStatus').textContent = 'Kantel steeds 5 seconden rustig: links, rechts, voor, achter…';
  const res = await input.measureRange(({ side, current, max }) => { $('rangeStatus').textContent = 'Kantel nu rustig naar ' + SIDE_WORD[side] + '…'; setMeter('rangeMeter', 'rangeMeterMax', current, max); });
  $('rangeStatus').textContent = res.ok
    ? rangeSummary(res)
    : 'Te weinig beweging gemeten. Probeer het opnieuw en kantel verder.';
  $('rangeMeterBox').hidden = true;
  renderSettings();
  $('measureRange').disabled = false;
  rangeBusy = false;
};

// Controller: na kalibreren rustig opstappen, aftellen, dan links en rechts meten. De tv toont alles groot.
// Stappen: wachten tot je op het board staat → 5 s aftellen → 5 s links → 5 s rechts → uitslag.
let rangeCancel = null;
function startControllerRange() {
  controllerStep('range');
  let cancelled = false;
  let timer = null;
  rangeCancel = () => { cancelled = true; clearInterval(timer); };
  const say = (title, text, msg) => {
    $('controllerRangeTitle').textContent = title;
    $('controllerRangeText').textContent = text;
    link?.send({ type: 'range', ...msg });
  };
  $('controllerRangeReady').hidden = false;
  setMeter('controllerRangeMeter', 'controllerRangeMax', 0, 0);

  // 1. Wachten tot er iemand op het board staat (of op 'Ik sta klaar' tikt).
  let activeFor = 0, stillFor = 0, mode = 'wait', left = 0;
  const wait = () => {
    mode = 'wait'; activeFor = 0;
    say('Stap op je board', 'Leg je telefoon op het board, stap op en zoek rustig je balans. Neem de tijd: we beginnen pas als je staat.', { phase: 'wait' });
  };
  const prep = () => {
    mode = 'prep'; left = INPUT.rangePrepSeconds; stillFor = 0; ticks = 0;
    $('controllerRangeReady').hidden = true;
  };
  $('controllerRangeReady').onclick = () => { if (mode === 'wait') prep(); };
  wait();
  let ticks = 0;
  timer = setInterval(() => {
    if (cancelled) return;
    const act = input.activity() || 0;
    if (mode === 'wait') {
      activeFor = act >= PRESENCE.activeThreshold ? activeFor + 0.1 : 0;
      if (activeFor >= INPUT.rangeReadySeconds) prep();
      return;
    }
    if (mode !== 'prep') return;
    // Ligt de telefoon toch nog stil (niemand op het board)? Dan terug naar wachten.
    stillFor = act < PRESENCE.stillThreshold ? stillFor + 0.1 : 0;
    if (stillFor >= 1.5) { $('controllerRangeReady').hidden = false; wait(); return; }
    if (ticks++ % 10 !== 0) return; // één keer per seconde
    if (left > 0) {
      say('Sta rustig', `Mooi, je staat. Over ${left} seconden kantel je steeds 5 seconden: links, rechts, voor en achter.`, { phase: 'prep', left });
      left--;
      return;
    }
    mode = 'measure';
    clearInterval(timer);
    measure();
  }, 100);

  // 2. Meten: eerst links, dan rechts.
  function measure() {
    let side = null;
    input.measureRange(r => {
      if (cancelled) return;
      const now = r.side;
      if (now !== side) {
        side = now;
        audio.tone({ left: 523, right: 587, forward: 659, back: 698 }[now], 0.15, 'triangle', 0.05);
        $('controllerRangeTitle').textContent = SIDE_TITLE[now];
        $('controllerRangeText').textContent = 'Langzaam, zo ver als je veilig kunt. Houd het even vast en kom terug naar het midden.';
      }
      setMeter('controllerRangeMeter', 'controllerRangeMax', r.current, r.max);
      link?.send({ type: 'range', phase: 'measure', side: now, current: r.current, max: r.max });
    }).then(res => {
      if (cancelled) return;
      // 3. Uitslag laten zien, dan pas verder.
      const text = res.ok
        ? rangeSummary(res)
        : 'We hebben te weinig beweging gemeten. De standaardinstelling blijft staan; meet later opnieuw vanuit het menu.';
      say(res.ok ? 'Gemeten ✓' : 'Niet gelukt', text, { phase: 'result', ok: res.ok, text });
      renderSettings();
      setTimeout(() => {
        if (cancelled) return;
        link?.send({ type: 'rangeDone', ok: res.ok, max: res.max });
        finishControllerRange();
      }, 8000);
    });
  }
}
function finishControllerRange() {
  rangeCancel = null;
  $('controllerRangeReady').hidden = true;
  controllerStep('main');
}
$('controllerRangeSkip').onclick = () => {
  rangeCancel?.();
  link?.send({ type: 'rangeDone', ok: false, skipped: true });
  finishControllerRange();
};
$('calibrate').onclick = calibrate;

// ---------- Audio ----------
function renderAudioButtons() {
  const label = audio.musicOn ? '♫ MUZIEK AAN' : '♫ MUZIEK UIT';
  $('controllerMusic').textContent = label;
  $('musicToggle').textContent = audio.musicOn ? '♫' : '♪';
  $('musicToggle').style.opacity = audio.musicOn ? '1' : '.55';
  $('soundToggle').textContent = audio.soundOn ? '🔊' : '🔇';
  $('controllerSound').textContent = audio.soundOn ? '🔊 GELUID AAN' : '🔇 GELUID UIT';
}
audio.onChange(renderAudioButtons);
renderAudioButtons();
$('musicToggle').onclick = () => audio.setMusic(!audio.musicOn);
$('soundToggle').onclick = () => { audio.setSound(!audio.soundOn); if (audio.soundOn) audio.tone(660, 0.1, 'sine', 0.04); };

// ---------- Spel ----------
function enterGame(withCountdown = false) {
  if (!world) {
    if (!engineError) engineError = 'De 3D-engine is nog aan het laden. Probeer het over een paar seconden opnieuw.';
    showEngineError();
    return;
  }
  $('gameEngineError').classList.remove('show');
  show('gameScreen');
  if (role !== 'tv') lockLandscape();
  startRun(withCountdown);
}

async function lockLandscape() {
  if (!matchMedia('(pointer: coarse)').matches) return;
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    if (screen.orientation?.lock) await screen.orientation.lock('landscape');
  } catch { /* browser staat het niet toe; de draai-hint blijft zichtbaar */ }
}

// Fase van het spel op dit scherm: idle | countdown | running | paused | autoPaused | finished
let phase = 'idle';
let countdownTimer = null;
let countdownCancel = null;
let snapshots = [];
let snapAccum = 0;
let tvHandsfreeReady = false;
let remoteAct = null;
let remoteAutoPause = false;
const autoPauseOn = () => (role === 'tv' ? remoteAutoPause : !!input.settings.autoPause);
let remoteActAt = 0;
let rangeOnTv = false;

function setPhase(p) {
  phase = p;
  if (role === 'tv') link?.send({ type: 'state', state: p });
}

// Handsfree werkt op de tv zodra de telefoon klaar is, en lokaal als de sensor gekalibreerd is.
function handsfreeActive() {
  if (role === 'tv') return tvHandsfreeReady;
  if (role === null) return input.settings.control === 'sensor' && input.sensor.receiving && input.sensor.calibrated;
  return false;
}

// Snelheid prominent in beeld: groter en warmer van kleur naarmate je harder gaat.
let speedShown = -1;
function renderSpeed(v) {
  const r = Math.round(v);
  if (r === speedShown) return;
  speedShown = r;
  $('speed').textContent = String(r);
  const el = document.querySelector('.hud-speed');
  el.dataset.band = r >= 85 ? 'max' : r >= 65 ? 'fast' : r >= 45 ? 'mid' : 'slow';
  el.style.setProperty('--v', String(Math.min(1, r / 100)));
}
function refreshHud() {
  if (isRace()) { renderRaceHud(true); speedShown = -1; renderSpeed(game.state.speed); return; }
  $('score').textContent = String(game.state.score);
  $('level').textContent = String(game.levelInt());
  $('time').textContent = String(Math.ceil(game.state.time));
  speedShown = -1; renderSpeed(game.state.speed);
  renderCombo(Math.max(1, multiplierFor(game.state.streak)), false);
}

function prepareRun() {
  audio.ready();
  // Race: een verse race op de gekozen baan. Om de beurt zonder tegenstanders van de computer: je rijdt tegen elkaars geest.
  if (isRace()) {
    game = createRace(raceCourse, { cpu: match ? 0 : RACE.lanes.length - 1, lane: match ? 1 : 1 });
    kitchen = null;
  } else {
    game = cookGame;
    newKitchen();
  }
  document.body.classList.toggle('race-mode', isRace());
  game.reset();
  game.state.easy = superEasy();
  { const lvl = currentLevel(); game.state.skill = lvl === 'custom' ? 'normal' : lvl; }
  $('practiceHint').hidden = true;
  $('recipeCard').hidden = isRace() || (needsPractice() && !match);
  $('ghostBoard').hidden = true;
  ghostBoardAt = 0;
  $('dishBanner').classList.remove('show');
  snapshots = []; snapAccum = 0;
  refreshHud();
  $('eventToast').classList.remove('show');
  $('pauseOverlay').classList.remove('show');
  $('finishOverlay').classList.remove('show');
}

// Menumuziek op alle schermen buiten de afdaling. De telefoon op het board blijft stil.
function menuMusic() {
  if (role === 'controller' || !audio.musicOn || !audio.soundOn) return;
  // Op de website zelf geen muziek: pas in de game (tv-scherm of 'Alleen hier').
  if (role !== 'tv' && !localGame) { audio.stopMusic(); return; }
  // Zonder eerdere tik of toets mag de browser geen geluid starten; dan wachten we op de eerste.
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  audio.startMusic('menu');
}

function go() {
  game.state.running = true;
  audio.start();
  if (audio.musicOn && audio.soundOn) audio.startMusic('game');
  setPhase('running');
}

const ONBOARD_KEY = 'mountChefOnboarded';
const needsPractice = () => !load(ONBOARD_KEY, false);

function startRun(withCountdown = false) {
  cancelCountdown();
  prepareRun();
  if (isRace()) {
    const beginRace = () => {
      if (match) { match.current = []; ghostAccum = 0; }
      game.start();
      refreshHud();
      showBigLabel(match ? matchTurnLabel().toUpperCase() : raceCourse.icon + ' ' + raceCourse.name.toUpperCase(), match ? playerColor(match.turn + 1) : '');
      go();
    };
    if (withCountdown) countdown(beginRace, () => setPhase('idle'));
    else beginRace();
    return;
  }
  // Eerste keer op dit apparaat: eerst een oefenronde.
  const begin = needsPractice() && !match ? goPractice : () => {
    // Start een paar niveaus onder je hoogste niveau van de vorige afdaling.
    // Om de beurt start iedereen op niveau 1 met hetzelfde parcours: zo is het eerlijk.
    const lvl = match ? 1 : Math.max(1, (load(PEAK_KEY, 1) || 1) - START_LEVEL.below);
    game.setRng(match ? seededRng(match.seed) : null);
    if (match) { match.current = []; ghostAccum = 0; }
    game.start(lvl);
    refreshHud();
    if (match) {
      const lc = $('levelChange');
      lc.textContent = matchTurnLabel().toUpperCase();
      lc.className = 'show up';
      lc.style.color = playerColor(match.turn + 1);
      clearTimeout(levelTimer);
      levelTimer = setTimeout(() => { lc.className = ''; lc.style.color = ''; }, 1800);
    } else if (lvl > 1) {
      const lc = $('levelChange');
      lc.textContent = 'START OP NIVEAU ' + lvl;
      lc.className = 'show up';
      clearTimeout(levelTimer);
      levelTimer = setTimeout(() => { lc.className = ''; }, 1800);
    }
    go();
  };
  if (withCountdown) countdown(begin, () => setPhase('idle'));
  else begin();
}

function showBigLabel(text, color = '') {
  const lc = $('levelChange');
  lc.textContent = text;
  lc.className = 'show up';
  lc.style.color = color;
  clearTimeout(levelTimer);
  levelTimer = setTimeout(() => { lc.className = ''; lc.style.color = ''; }, 1800);
}

// ---------- Race: HUD, gebeurtenissen, finish ----------
// Bovenin een balk van start tot finish met een stip per rijder: zo zie je wie voor ligt.
let raceHudAt = 0;
function raceRiders(st) {
  const list = [{ d: st.distance, color: null, me: true, label: '' }];
  for (const r of st.riders || []) list.push({ d: r.distance, color: '#' + r.color.toString(16).padStart(6, '0'), label: r.label });
  if (match) ghostList().forEach(g => list.push({ d: g.score, color: playerColor(g.n), label: String(g.n) }));
  return list;
}
function renderRaceHud(force = false) {
  const st = game.state;
  $('time').textContent = formatTime(st.elapsed);
  const now = performance.now();
  if (!force && now - raceHudAt < 120) return;
  raceHudAt = now;
  const riders = raceRiders(st);
  const place = 1 + riders.filter(r => !r.me && r.d > st.distance).length;
  const pl = $('racePlace');
  const txt = place + 'e';
  if (pl.textContent !== txt) { pl.textContent = txt; pl.dataset.place = String(place); pl.classList.remove('bump'); void pl.offsetWidth; pl.classList.add('bump'); }
  $('raceOf').textContent = '/' + riders.length;
  const L = st.course.length;
  const bar = $('raceBar');
  const dots = riders.map(r => `<i class="${r.me ? 'me' : ''}" style="left:${Math.min(100, r.d / L * 100).toFixed(2)}%${r.color ? ';--pc:' + r.color : ''}">${r.label}</i>`).join('');
  bar.innerHTML = '<b class="rb-line"></b>' + dots + '<span class="rb-flag">🏁</span>';
}
let raceToastTimer = null;
function raceToast(text, kind) {
  const el = $('eventToast');
  $('eventPoints').textContent = text;
  $('eventLabel').textContent = '';
  el.classList.remove('fast', 'perfect');
  el.classList.toggle('miss', kind === 'bad');
  el.classList.toggle('perfect', kind === 'good');
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  clearTimeout(raceToastTimer);
  raceToastTimer = setTimeout(() => el.classList.remove('show'), 900);
}
function onRaceEvent(ev) {
  if (ev.type === 'crash') { raceToast('💥', 'bad'); audio.gate(false); flash('crash'); }
  else if (ev.type === 'push') { raceToast('💪', 'good'); audio.tone(220, 0.12, 'square', 0.05); }
  else if (ev.type === 'pushed') { raceToast('↔', 'bad'); audio.tone(160, 0.14, 'square', 0.05); }
  else if (ev.type === 'wall') audio.tone(120, 0.08, 'sawtooth', 0.03);
  else if (ev.type === 'jump') audio.tone(520, 0.15, 'triangle', 0.04);
  else if (ev.type === 'land') { raceToast(ev.clean ? '🛬 STRAK' : '🛬', ev.clean ? 'good' : 'bad'); audio.tone(ev.clean ? 760 : 180, 0.12, 'triangle', 0.05); }
}

const RACE_BEST_KEY = 'mountChefRaceBest';
const raceBest = () => load(RACE_BEST_KEY, {}) || {};
let lastRaceResult = null;
const FINISH_LABELS = { cook: ['PUNTEN', 'GEPAKT', 'PERFECT', 'LANGSTE REEKS', 'NIVEAU'], race: ['TIJD', 'PLAATS', 'GEVALLEN', 'DUWEN', 'TOP KM/U'] };
function setFinishLabels(kind) {
  const l = FINISH_LABELS[kind];
  $('finalScoreLabel').textContent = l[0];
  document.querySelectorAll('.finish-stat span').forEach((el, i) => { el.textContent = l[i + 1]; });
}

function showRaceFinish(ev) {
  const c = raceCourse;
  const best = raceBest();
  const prev = best[c.id];
  if (match) {
    match.runs[match.turn] = { time: ev.time, crashes: ev.crashes, samples: match.current };
    match.current = [];
    match.turn++;
  }
  const isRecord = !ev.dnf && (!prev || ev.time < prev.time);
  if (isRecord) { best[c.id] = { time: ev.time, place: ev.place, date: new Date().toISOString().slice(0, 10) }; save(RACE_BEST_KEY, best); }
  else if (prev && !ev.dnf && ev.place < (prev.place || 9)) { prev.place = ev.place; save(RACE_BEST_KEY, best); }
  lastRaceResult = { id: c.id, time: ev.time, place: ev.place, total: ev.total, isRecord, prev: prev?.time };
  setFinishLabels('race');
  $('finalScore').textContent = formatTime(ev.time);
  $('finalRecord').textContent = isRecord
    ? (prev ? 'Vorig record: ' + formatTime(prev.time) : 'Je eerste record op deze baan!')
    : 'Record: ' + formatTime(prev.time) + ' · ' + formatTime(ev.time - prev.time) + ' s langzamer';
  const solo = ev.total > 1;
  $('finalGates').textContent = solo ? ev.place + 'e' : '–';
  $('finalPerfect').textContent = String(ev.crashes);
  $('finalStreak').textContent = String(ev.pushes);
  $('finalLevel').textContent = String(ev.topSpeed);
  $('finishDish').innerHTML = `${c.icon} <b>${c.name}</b>${solo ? ` · ${ev.place === 1 ? '🥇' : ev.place === 2 ? '🥈' : ev.place === 3 ? '🥉' : ''} ${ev.place}e van ${ev.total}` : ''}`;
  $('finishTitle').textContent = isRecord ? 'Nieuw record!' : (solo && ev.place === 1 ? 'Gewonnen!' : 'Finish!');
  $('finishKicker').textContent = isRecord ? 'MOUNT CHEF RACE · PERSOONLIJK RECORD' : 'MOUNT CHEF RACE · RESULTAAT';
  document.querySelector('.finish-card').classList.toggle('record', isRecord);
  const streak = registerPlayDay();
  $('finishStreak').hidden = streak < 1;
  $('finishStreak').textContent = streak > 1 ? `🔥 ${streak} dagen op rij` : '🔥 Dag 1';
  renderLaunchStats();
  $('finishHint').textContent = '';
  $('finishOverlay').classList.add('show');
  audio.stopMusic();
  setTimeout(() => { if (phase === 'finished') menuMusic(); }, 2200);
  if (isRecord || (solo && ev.place === 1)) audio.record(); else audio.finish();
  setPhase('finished');
  if (role === 'tv') link?.send({ type: 'finished', score: 0 });
  clearTimeout(afterRunTimer);
  afterRunTimer = setTimeout(() => {
    if (phase !== 'finished') return;
    if (match) { showMatch(); return; }
    resetGameView();
    setPhase('idle');
    try { if (document.fullscreenElement && role !== null) document.exitFullscreen(); } catch { /* */ }
    openRaceMenu(c.id);
  }, AFTER_RUN.toCookbook);
}

function goPractice() {
  game.startPractice();
  $('practiceHint').hidden = false;
  $('time').textContent = '–';
  setPhase('running');
}

function practiceDone(ev) {
  save(ONBOARD_KEY, true);
  $('recipeCard').hidden = false;
  $('practiceHint').hidden = true;
  $('practiceText').textContent = '';
  const el = $('eventToast');
  $('eventPoints').textContent = ev.hits + '/' + (ev.hits + ev.misses);
  $('eventLabel').textContent = 'OEFENRONDE KLAAR · NU ECHT';
  el.classList.remove('miss', 'perfect'); el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2200);
  setTimeout(() => startRun(true), 1200);
}

// Aanwijzing tijdens de oefenronde: welke kant op?
function updatePracticeHint() {
  if (!game.state.practice || !game.state.running) return;
  const next = game.state.gates.filter(g => !g.passed).sort((a, b) => b.z - a.z)[0];
  if (!next) return;
  const dx = next.x - game.state.boardX;
  const text = Math.abs(dx) < 0.5 ? 'Goed zo, houd vast' : (dx < 0 ? '← Kantel naar links' : 'Kantel naar rechts →');
  if ($('practiceText').textContent !== text) $('practiceText').textContent = text;
}

// Aftellen 3-2-1. Stapt de speler tijdens het aftellen af, dan gaan we terug naar onCancel.
function countdown(then, onCancel) {
  cancelCountdown();
  setPhase('countdown');
  const el = $('countdown');
  let left = PRESENCE.countdownSeconds;
  const tick = () => {
    if (left <= 0) {
      el.classList.remove('show');
      countdownCancel = null;
      then();
      return;
    }
    el.textContent = String(left);
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    audio.tone(440, 0.12, 'triangle', 0.05);
    left--;
    countdownTimer = setTimeout(tick, 1000);
  };
  countdownCancel = () => { clearTimeout(countdownTimer); el.classList.remove('show'); countdownCancel = null; onCancel?.(); };
  tick();
}
function cancelCountdown() { if (countdownCancel) countdownCancel(); }

function setPauseText(auto) {
  $('pauseTitle').textContent = auto ? 'Afgestapt' : 'Gepauzeerd';
  const text = auto
    ? 'We zijn ' + PRESENCE.rewindSeconds + ' seconden teruggespoeld. Stap op je board en kies met kantelen.'
    : (handsfreeActive() ? 'Kies met je board: houd het schuin naar een keuze.' : 'Neem even rust.');
  $('pauseText').textContent = text;
  $('tvPauseText').textContent = 'Stap op je board en houd het schuin naar een keuze.';
}

function pauseRun(auto = false) {
  if (!game.state.running) return;
  game.state.running = false;
  if (auto) rewind();
  setPauseText(auto);
  $('pauseOverlay').classList.add('show');
  menuMusic();
  setPhase(auto ? 'autoPaused' : 'paused');
}

// Terug naar het moment vóór het afstappen, zodat gemiste ingrediënten niet meetellen.
function rewind() {
  const elapsed = elapsedOf(game.state);
  // Detectie duurt ongeveer een half meetvenster plus de stilte-tijd; daarvóór nog rewindSeconds terug.
  const target = elapsed - (PRESENCE.windowSeconds / 2 + PRESENCE.stillSeconds + PRESENCE.rewindSeconds);
  let pick = null;
  for (const sn of snapshots) if (sn.elapsed <= target) pick = sn;
  if (!pick) pick = snapshots[0];
  if (!pick) return;
  game.restore(pick.snap);
  snapshots = snapshots.filter(sn => sn.elapsed <= pick.elapsed);
  if (match) match.current = match.current.filter(sm => sm.t <= pick.elapsed);
  refreshHud();
}

function resumeRun(withCountdown = false) {
  if (phase !== 'paused' && phase !== 'autoPaused') return;
  const back = phase;
  $('pauseOverlay').classList.remove('show');
  const cont = () => {
    game.state.running = true;
    if (audio.musicOn && audio.soundOn) audio.startMusic('game');
    setPhase('running');
  };
  if (withCountdown) countdown(cont, () => { setPhase(back); $('pauseOverlay').classList.add('show'); });
  else cont();
}

function stopToMenu() {
  cancelCountdown();
  game.state.running = false;
  audio.stopMusic();
  $('pauseOverlay').classList.remove('show');
  $('finishOverlay').classList.remove('show');
  setPhase('idle');
  chosenRecipe = null;
  match = null;
  raceCourse = null;
  if (localGame) { toBoardMenu(); return; }
  show('home');
  try { if (document.fullscreenElement) document.exitFullscreen(); } catch { /* */ }
}

function onPresence(ev) {
  // Pauze bij afstappen alleen als de speler dat zelf aanzet (instellingen); standaard pauzeer je met het board.
  if (ev === 'off' && autoPauseOn()) {
    if (phase === 'running') pauseRun(true);
    else if (phase === 'countdown') cancelCountdown();
  }
  // Opstappen doet bewust niets: in de pauze en op het eindscherm kies je met het board-menu.
}

// ---------- Menu's bedienen met het board ----------
function toBoardMenu() {
  match = null; matchSetup = false; raceCourse = null;
  multi.stop();
  resetGameView();
  setPhase('idle');
  chosenRecipe = null;
  if (role === 'tv' || localGame) { show('tvReady'); $('tvReady').classList.add('title-only'); }
  else show('home');
}

// Het hoofdmenu: een ring van keuzes rond het Mount Chef-bord. Bovenaan = geselecteerd.
// 'Tegelijk' zonder tv: deze telefoon wordt speler 1 en wacht op andere telefoons met dezelfde code.
function openLocalLobby() {
  if (!link) {
    const code = makeCode();
    const url = new URL(location.href);
    url.search = ''; url.hash = '';
    url.searchParams.set('mode', 'controller');
    url.searchParams.set('code', code);
    pairUrl = url.href; pairCodeNow = code;
    try {
      link = host(code, { allExtra: true, onExtra: ev => { if (localGame) multi.onExtra(ev); else if (ev.type === 'join') link?.dropExtra(ev.slot); } });
    } catch (e) { console.error(e); return; }
  }
  multi.openLobby();
}
// Een gast stapt uit: verbinding dicht en terug naar het begin.
function leaveLocalPeer() {
  link?.send({ type: 'disconnect' });
  setTimeout(() => { closeLink(); role = null; localPeer = false; show('home'); }, 100);
}
// Gast: pas naar de lobby als de sensor werkt. Dan ligt de telefoon dwars op het board, net als bij 'Alleen hier'.
function enterLocalPeer() {
  if (!localPeer || !input.sensor.receiving) return;
  input.releaseAngle();
  $('rotateLock').hidden = true;
  lockLandscape();
  multi.joinAsGuest();
}

function exitLocal() {
  localGame = false;
  try { if (document.fullscreenElement) document.exitFullscreen(); } catch { /* */ }
  show('home');
}
// Niveaus: super easy, easy, normal, pro. Op de tv hoort het niveau bij de telefoon (die heeft de sensor).
const LEVELS = ['supereasy', 'easy', 'normal', 'pro'];
const LEVEL_NAME = { supereasy: 'Super easy', easy: 'Easy', normal: 'Normal', pro: 'Pro', custom: 'Aangepast' };
let tvLevel = 'easy';
function currentLevel() {
  if (role === 'tv') return tvLevel;
  if (superEasy()) return 'supereasy';
  return LEVELS.includes(input.preset) ? input.preset : 'custom';
}
function setLevel(lvl) {
  if (role === 'tv') {
    tvLevel = lvl;
    save(EASY_KEY, lvl === 'supereasy');
    link?.send({ type: 'level', level: lvl });
    return;
  }
  input.applyPreset(lvl);
  setSuperEasy(lvl === 'supereasy');
  if (role === 'controller') link?.send({ type: 'level', level: lvl });
  if (activeScreen() === 'settings') renderSettings();
}
function shiftLevel(step, wrapAround = false) {
  const cur = currentLevel();
  let i = LEVELS.indexOf(cur === 'custom' ? 'normal' : cur) + step;
  if (wrapAround) i = (i + LEVELS.length) % LEVELS.length;
  setLevel(LEVELS[Math.max(0, Math.min(LEVELS.length - 1, i))]);
}

const musicItem = () => ({ id: 'music', icon: '♫', label: audio.musicOn ? 'Muziek aan' : 'Muziek uit', note: audio.musicOn ? 'Muziek staat aan' : 'Muziek staat uit', action: () => audio.setMusic(!audio.musicOn) });
const backToMenu = () => { match = null; matchSetup = false; raceCourse = null; multi.stop(); show(role === 'tv' || localGame ? 'tvReady' : 'home'); };
let matchSetup = false;
function openTogether() {
  match = null; matchSetup = false; multi.stop();
  $('togetherTitle').textContent = raceCourse ? raceCourse.icon + ' ' + raceCourse.name : 'Samen';
  show('together');
}
function openMatchSetup() { newMatch(2); matchSetup = true; $('matchDish').textContent = ''; $('matchTitle').textContent = '🔁 Om de beurt'; $('matchRows').innerHTML = ''; show('match'); }
const setTogetherNote = () => {};
function renderSetupRows(n) {
  const html = Array.from({ length: n }, (_, i) => `<div class="match-row wait" style="--pc:${playerColor(i + 1)}"><span class="pd">${i + 1}</span><span class="pn">Speler ${i + 1}</span><span class="ps">·</span></div>`).join('');
  if ($('matchRows').innerHTML !== html) $('matchRows').innerHTML = html;
}
let ringSelected = null;
const setRingNote = it => { const t = it ? (it.note || it.label) : ''; if ($('ringNote').textContent !== t) $('ringNote').textContent = t; };

// Elk menu is een ring (Stephan: overal, ook in toekomstige menu's). Hier staat per scherm welke keuzes er zijn.
function ringSpec() {
  if (role === 'controller' && !localPeer) return null;
  const scr = activeScreen();
  const boardReady = role !== 'tv' || tvHandsfreeReady;
  if (scr === 'tvReady') {
    if (phase !== 'idle' || rangeOnTv || !(localGame || (role === 'tv' && tvHandsfreeReady))) return null;
    $('tvReady').classList.add('title-only'); // klaar: het bord met de ring eromheen
    const lvl = currentLevel();
    const items = [
      { id: 'cookbook', icon: '▶', label: 'Start', note: 'Kies je gerecht', action: () => { raceCourse = null; openCookbook(); } },
      { id: 'race', icon: '🏁', label: 'Race', note: 'Snelste tijd naar beneden', action: () => openRaceMenu() },
      { id: 'together', icon: '👥', label: 'Samen', note: 'Tegen elkaar', action: () => { raceCourse = null; openTogether(); } },
      { id: 'rider', icon: riderDef(myRider()).icon, label: riderDef(myRider()).name, note: 'Kies je rijder', action: openRiderMenu },
      { id: 'level', icon: '📶', label: LEVEL_NAME[lvl], note: '▲ moeilijker · ▼ makkelijker', up: () => shiftLevel(1), down: () => shiftLevel(-1), action: () => shiftLevel(1, true) },
      musicItem(),
      { id: 'help', icon: 'ⓘ', label: 'Uitleg', note: 'Zo werkt het', action: () => show('help') },
    ];
    if (role === 'tv') items.push({ id: 'range', icon: '↔', label: 'Kantelbereik', note: 'Meet hoe ver je kantelt', action: () => link?.send({ type: 'remeasure' }) });
    else items.push(
      { id: 'settings', icon: '⚙', label: 'Instellingen', note: 'Besturing en niveau', action: openSettings },
      { id: 'exit', icon: '✕', label: 'Afsluiten', note: 'Terug naar de website', action: exitLocal },
    );
    return { key: 'main', items, onSelect: setRingNote };
  }
  if (!boardReady) return null;
  if (scr === 'together') {
    const items = [{ id: 'turns', icon: '🔁', label: 'Om de beurt', note: 'Eén board, tegen elkaars geest', action: () => openMatchSetup() }];
    if (role === 'tv') items.push({ id: 'multi', icon: '📱', label: 'Tegelijk', note: '2 tot 4 telefoons', action: () => multi.openLobby() });
    else if (localGame) items.push({ id: 'multi', icon: '📱', label: 'Tegelijk', note: '2 tot 4 telefoons', action: openLocalLobby });
    items.push({ id: 'back', icon: '↩', label: 'Terug', action: backToMenu });
    return { key: 'together', items, back: backToMenu, onSelect: setTogetherNote };
  }
  if (scr === 'match' && match) {
    if (!match.recipe && !match.runs.length && match.turn === 0 && matchSetup) {
      return { key: 'matchSetup', items: [2, 3, 4].map(n => ({ id: 'p' + n, icon: String(n), label: n + ' spelers', action: () => {
        newMatch(n); matchSetup = false;
        if (raceCourse) { match.course = raceCourse; showMatch(); } else openCookbook();
      } }))
        .concat([{ id: 'back', icon: '↩', label: 'Terug', action: openTogether }]), back: openTogether, start: 'p2',
        onSelect: it => renderSetupRows(it?.id?.startsWith('p') ? Number(it.id.slice(1)) : 0) };
    }
    if (match.turn < match.players) {
      return { key: 'matchTurn', items: [
        { id: 'next', icon: '▶', label: matchTurnLabel(), action: startTurn },
        { id: 'level', icon: '📶', label: LEVEL_NAME[currentLevel()], up: () => shiftLevel(1), down: () => shiftLevel(-1), action: () => shiftLevel(1, true) },
        { id: 'stop', icon: '■', label: 'Stoppen', action: endMatch },
      ], back: endMatch };
    }
    return { key: 'matchDone', items: [
      { id: 'again', icon: '↻', label: 'Nog een keer', action: startTurn },
      match.course
        ? { id: 'dish', icon: '🏁', label: 'Andere baan', action: () => openRaceMenu(match.course.id) }
        : { id: 'dish', icon: '📖', label: 'Ander gerecht', action: () => { match.recipe = null; match.turn = 0; match.runs = []; openCookbook(); } },
      { id: 'menu', icon: '☰', label: 'Menu', action: endMatch },
    ], back: endMatch };
  }
  { const ms = multi.ringSpec(scr); if (ms) return ms; }
  if (scr === 'riderMenu') {
    const items = RIDERS.map(r => ({ id: 'rider-' + r.id, icon: r.icon, label: r.name, action: () => { setMyRider(r.id); backToMenu(); } }));
    items.push({ id: 'back', icon: '↩', label: 'Terug', action: backToMenu });
    return {
      key: 'riderMenu', items, back: backToMenu, start: 'rider-' + myRider(),
      onSelect: it => renderRiderMenu(it?.id?.startsWith('rider-') ? it.id.slice(6) : myRider()),
    };
  }
  if (scr === 'raceMenu') {
    // Een keuze per baan; kiezen = racen. Samen: om de beurt of tegelijk op de geselecteerde baan.
    const items = RACE.courses.map(c => ({ id: 'course-' + c.id, icon: c.icon, label: c.name, action: () => playCourse(c) }));
    if (!match) items.push({ id: 'together', icon: '👥', label: 'Samen', note: 'Tegen elkaar', action: () => { raceCourse = courseById(rmId); openTogether(); } });
    items.push({ id: 'back', icon: '↩', label: 'Terug', action: match ? endMatch : backToMenu });
    return {
      key: 'raceMenu', items, back: match ? endMatch : backToMenu, start: 'course-' + rmId,
      onSelect: it => { if (it?.id?.startsWith('course-') && it.id.slice(7) !== rmId) { rmId = it.id.slice(7); renderRaceMenu(); } },
    };
  }
  if (scr === 'cookbook') {
    const items = dishes.map((d, i) => ({
      id: 'dish' + i, icon: d.playable ? d.recipe.emoji : '🔒', label: d.playable ? d.recipe.name : '???', locked: !d.playable,
      action: d.playable ? () => playDish(d.recipe) : null,
    }));
    items.push({ id: 'back', icon: '↩', label: 'Terug', action: match ? endMatch : backToMenu });
    const nextId = nextDish().id;
    const next = dishes.findIndex(d => d.recipe.id === nextId);
    return {
      key: 'cookbook', items, back: match ? endMatch : backToMenu, start: 'dish' + Math.max(0, next),
      onSelect: it => {
        if (!it || it.id === ringSelected) return;
        ringSelected = it.id;
        if (it.id.startsWith('dish')) { cbIndex = Number(it.id.slice(4)); renderCookbook(); }
      },
    };
  }
  if (scr === 'help') return { key: 'help', items: [{ id: 'back', icon: '↩', label: 'Terug', action: backToMenu }], back: backToMenu };
  if (scr === 'gameScreen' && (handsfreeActive() || localGame)) {
    if (phase === 'paused' || phase === 'autoPaused') {
      return { key: 'pause', items: [
        { id: 'resume', icon: '▶', label: 'Verder', action: () => resumeRun(true) },
        { id: 'restart', icon: '↻', label: 'Opnieuw', action: () => startRun(true) },
        musicItem(),
        { id: 'stop', icon: '■', label: 'Stoppen', action: match ? showMatch : isRace() ? () => openRaceMenu(raceCourse.id) : toBoardMenu },
      ] };
    }
    if (phase === 'finished' && match) {
      return { key: 'finishMatch', items: [{ id: 'scores', icon: '🏁', label: 'Stand', action: showMatch }], back: showMatch };
    }
    if (phase === 'finished') {
      return { key: 'finish', items: [
        { id: 'again', icon: '▶', label: chosenRecipe ? 'Nog een keer' : 'Nieuwe afdaling', action: () => enterGame(true) },
        musicItem(),
        { id: 'menu', icon: '☰', label: 'Menu', action: toBoardMenu },
      ], back: toBoardMenu };
    }
  }
  return null;
}

// 'Alleen hier': eerst het game-hoofdmenu (start, kookboek, …), niet meteen de afdaling in.
$('openLocalGame').onclick = () => {
  closeLink();
  role = null;
  localGame = true;
  keepAwake();
  // De tik op SPEEL mag de sensor aanzetten (iPhone vraagt dan om toestemming).
  if (input.settings.control === 'sensor' && !input.sensor.listening) connectSensor();
  toBoardMenu();
  lockLandscape();
};

$('pause').onclick = () => pauseRun(false);
$('resume').onclick = () => resumeRun(handsfreeActive());
$('restart').onclick = () => startRun(handsfreeActive());
$('again').onclick = () => startRun(handsfreeActive());
$('stop').onclick = stopToMenu;
$('quickMenu').onclick = stopToMenu;
$('finishMenu').onclick = stopToMenu;
$('dismissRotate').onclick = () => $('rotateHint').classList.add('dismissed');

let toastTimer = null, levelTimer = null;
function renderCombo(mult, bump) {
  const c = $('combo');
  c.hidden = mult < 2;
  c.textContent = '×' + mult;
  if (bump) { c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); }
}

function showGateEvent(ev) {
  let extra = '';
  if (ev.hit && kitchen) {
    const res = kitchen.collect(ev.item);
    if (res?.bonus) { const p = game.addBonus(BONUS.points); ev.points += p; extra = ' · ⭐'; }
    else if (res?.item) {
      extra = ' · ' + INGREDIENTS[res.item].emoji;
      renderRecipe(res.item);
      if (res.justCooked) {
        showDishBanner(`${kitchen.recipe.emoji} ${kitchen.recipe.name} klaar!`);
        flash('dish');
        audio.record();
      }
    }
  }
  $('score').textContent = String(game.state.score);
  $('level').textContent = String(ev.level);
  const el = $('eventToast');
  const prevMult = $('combo').hidden ? 1 : Number($('combo').textContent.replace('×', ''));
  renderCombo(ev.multiplier, ev.multiplier > prevMult);
  $('eventPoints').textContent = ev.hit ? '+' + ev.points : '0';
  $('eventLabel').textContent = !ev.hit ? 'GEMIST · REEKS VOORBIJ' : (ev.perfect ? 'PERFECT!' : 'GEPAKT') + (ev.multiplier > 1 ? ' · ×' + ev.multiplier : '') + (ev.speedBonus > 1 ? ' · ⚡×' + String(ev.speedBonus).replace('.', ',') : '') + extra;
  el.classList.toggle('fast', ev.hit && ev.speedBonus >= 1.8);
  el.classList.toggle('miss', !ev.hit);
  el.classList.toggle('perfect', !!ev.perfect);
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1050);
  if (ev.perfect) audio.perfect(); else audio.gate(ev.hit);
  if (ev.perfect) flash('perfect');
  if (ev.levelChange) {
    const lc = $('levelChange');
    const up = ev.levelChange > 0;
    lc.textContent = up ? '↑ LEVEL OMHOOG' : '↓ LEVEL OMLAAG';
    lc.className = 'show ' + (up ? 'up' : 'down');
    clearTimeout(levelTimer);
    levelTimer = setTimeout(() => { lc.className = ''; }, 1150);
  }
}

const RECORD_KEY = 'mountChefRecord';
const PEAK_KEY = 'mountChefLastPeak';
const DAYS_KEY = 'mountChefDays';
const dayString = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Oefenreeks: hoeveel dagen op rij er een afdaling is uitgereden, tot en met vandaag of gisteren.
function playStreak(days) {
  const set = new Set(days);
  const d = new Date();
  if (!set.has(dayString(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (set.has(dayString(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function registerPlayDay() {
  const days = load(DAYS_KEY, []) || [];
  const today = dayString(new Date());
  if (!days.includes(today)) days.push(today);
  save(DAYS_KEY, days.slice(-90));
  return playStreak(days);
}
function renderLaunchStats() {
  const rec = load(RECORD_KEY, null);
  const streak = playStreak(load(DAYS_KEY, []) || []);
  const parts = [];
  if (rec) parts.push('Jouw record: ' + rec.score);
  const cooked = RECIPES.filter(x => loadCookbook()[x.id]).length;
  if (cooked) parts.push(`Kookboek ${cooked}/${RECIPES.length}`);
  if (streak > 1) parts.push(streak + ' dagen op rij geoefend');
  else if (streak === 1) parts.push('vandaag geoefend');
  $('launchStats').hidden = !parts.length;
  $('launchStats').textContent = parts.join(' · ');
}
renderLaunchStats();
// Resultaat van de laatste afdaling: dat laat het kookboek zien bij het gespeelde gerecht.
let lastResult = null;
let afterRunTimer = null;
function renderFinishDish(score) {
  if (!kitchen) { $('finishDish').textContent = ''; return; }
  const r = kitchen.recipe;
  const book = kitchen.saveToBook();
  const count = RECIPES.filter(x => book[x.id]).length;
  // Beste score per gerecht telt alleen als het gerecht gelukt is.
  const dish = kitchen.cooked ? saveDishScore(r.id, score) : null;
  saveLastDish(r.id);
  lastResult = { id: r.id, score, cooked: kitchen.cooked, isBest: !!dish?.isBest && score > 0 };
  const best = dish ? (dish.isBest && dish.previous ? ` · 🏆 beste ooit (was ${dish.previous})` : dish.isBest ? '' : ` · beste ${dish.best}`) : '';
  if (kitchen.cooked) {
    $('finishDish').innerHTML = `${r.emoji} <b>${r.name} ✓</b>${best} · 📖 ${count}/${RECIPES.length}`;
  } else {
    const p = kitchen.progress();
    const left = Object.entries(r.needs).filter(([k, n]) => p.have[k] < n).map(([k, n]) => `${n - p.have[k]} ${INGREDIENTS[k].emoji}`).join(' ');
    $('finishDish').innerHTML = `${r.emoji} ${r.name}: nog ${left} · 📖 ${count}/${RECIPES.length}`;
  }
}

function showFinish(ev) {
  setFinishLabels('cook');
  renderFinishDish(ev.score);
  if (match) {
    match.runs[match.turn] = { score: ev.score, hits: ev.hits, misses: ev.misses, cooked: !!kitchen?.cooked, samples: match.current };
    match.current = [];
    match.turn++;
  } else if (ev.peak) save(PEAK_KEY, ev.peak);
  const prev = load(RECORD_KEY, null);
  const isRecord = ev.score > 0 && (!prev || ev.score > prev.score);
  if (isRecord) save(RECORD_KEY, { score: ev.score, date: new Date().toISOString().slice(0, 10) });
  const record = isRecord ? ev.score : (prev?.score || 0);
  $('finalScore').textContent = String(ev.score);
  $('finalRecord').textContent = isRecord
    ? (prev ? 'Vorig record: ' + prev.score : 'Je eerste record!')
    : (record > 0 ? 'Record: ' + record + ' · nog ' + (record - ev.score) + ' te gaan' : 'Haal punten om je eerste record te zetten.');
  $('finalGates').textContent = ev.hits + '/' + (ev.hits + ev.misses);
  $('finalPerfect').textContent = String(ev.perfects);
  $('finalStreak').textContent = String(ev.bestStreak);
  $('finalLevel').textContent = String(ev.level);
  $('finishTitle').textContent = isRecord ? 'Nieuw record!' : 'Afdaling voltooid';
  $('finishKicker').textContent = isRecord ? 'MOUNT CHEF · PERSOONLIJK RECORD' : 'MOUNT CHEF · RESULTAAT';
  document.querySelector('.finish-card').classList.toggle('record', isRecord);
  const streak = registerPlayDay();
  $('finishStreak').hidden = streak < 1;
  $('finishStreak').textContent = streak > 1 ? `🔥 ${streak} dagen op rij` : '🔥 Dag 1';
  renderLaunchStats();
  $('finishHint').textContent = '';
  $('finishOverlay').classList.add('show');
  audio.stopMusic();
  setTimeout(() => { if (phase === 'finished') menuMusic(); }, 2200);
  if (isRecord) audio.record(); else audio.finish();
  setPhase('finished');
  if (role === 'tv') link?.send({ type: 'finished', score: ev.score, skill: ev.level });
  // Na een korte juich-pauze naar het kookboek: eerst je score bij dit gerecht, dan het volgende gerecht.
  clearTimeout(afterRunTimer);
  afterRunTimer = setTimeout(() => { if (phase === 'finished') (match ? showMatch : cookbookAfterRun)(); }, AFTER_RUN.toCookbook);
}

function cookbookAfterRun() {
  const playedId = lastResult?.id;
  resetGameView();
  setPhase('idle');
  chosenRecipe = null;
  try { if (document.fullscreenElement && role !== null) document.exitFullscreen(); } catch { /* */ }
  openCookbook(playedId);
  const nextId = nextDish().id;
  if (!playedId || nextId === playedId) return;
  afterRunTimer = setTimeout(() => {
    if (activeScreen() !== 'cookbook') return;
    const i = dishes.findIndex(d => d.recipe.id === nextId);
    if (i >= 0) ringMenu.focus('cookbook', 'dish' + i);
  }, AFTER_RUN.toNextDish);
}

// Toetsenbord: spatie = pauze/verder, Enter = start of opnieuw, Escape = menu.
window.addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') return;
  if (activeScreen() !== 'gameScreen' || role === 'tv') return;
  if (e.code === 'Space' || e.code === 'KeyP') {
    e.preventDefault();
    if (game.state.running) pauseRun(false); else resumeRun(false);
  } else if (e.code === 'Enter' && $('finishOverlay').classList.contains('show')) {
    if (match) showMatch(); else startRun(false);
  } else if (e.code === 'Escape') {
    stopToMenu();
  }
});

// ---------- Tv-modus (dit scherm is de host) ----------
function tvStep(id, done) {
  const labels = { tvPhoneStep: 'Telefoon', tvSensorStep: 'Sensor', tvCalStep: 'Kalibratie', tvRangeStep: 'Kantelbereik' };
  $(id).textContent = labels[id] + ' ' + (done ? '✓' : '○');
  if (done && id === 'tvRangeStep') {
    clearTimeout(tvTitleTimer);
    tvTitleTimer = setTimeout(() => $('tvReady').classList.add('title-only'), 3000);
  }
}

function closeLink() {
  clearTimeout(tvResetTimer);
  homeHosting = false;
  try { link?.destroy(); } catch { /* */ }
  link = null;
  multi.reset();
  remoteTilt = { lr: 0, fb: 0 }; remoteMenuTilt = { lr: 0, fb: 0 };
  lastRemoteAt = 0;
}

function resetGameView() {
  cancelCountdown();
  phase = 'idle';
  game.state.running = false;
  audio.stopMusic();
  $('pauseOverlay').classList.remove('show');
  $('finishOverlay').classList.remove('show');
}

// Het startscherm toont direct de QR-code en cijfercode; scant een telefoon hem, dan wordt dit scherm de tv.
let homeHosting = false;
function hostFromHome() {
  if (role === 'controller' || homeHosting) return;
  if (!window.Peer || !window.QRCode) { window.addEventListener('load', hostFromHome, { once: true }); return; }
  startTvPairing();
}

function startTvPairing() {
  closeLink();
  resetGameView();
  role = null;
  homeHosting = true;
  const code = makeCode();
  $('pairCode').textContent = code;
  $('qrCode').innerHTML = '';
  if (activeScreen() !== 'home') show('home');

  const url = new URL(location.href);
  url.search = ''; url.hash = '';
  url.searchParams.set('mode', 'controller');
  url.searchParams.set('code', code);
  pairUrl = url.href; pairCodeNow = code;
  // Alleen fouten tonen; wachten op de telefoon spreekt voor zich.
  const status = t => { $('pairStatus').textContent = /fout|niet gelukt/i.test(t) ? t : ''; };
  if (window.QRCode) {
    try {
      new window.QRCode($('qrCode'), { text: url.href, width: 220, height: 220, colorDark: '#07182b', colorLight: '#ffffff', correctLevel: window.QRCode.CorrectLevel?.M ?? 0 });
    } catch (e) { $('qrCode').textContent = 'QR-code niet beschikbaar'; }
  } else {
    $('qrCode').textContent = 'Gebruik de code hieronder';
  }

  try {
    link = host(code, {
      onStatus: status,
      onConnect: () => {
        role = 'tv';
        keepAwake();
        homeHosting = false;
        lastRemoteAt = Date.now();
        tvHandsfreeReady = false;
        remoteAct = null;
        presence.reset(false);
        setPhase('idle');
        clearTimeout(tvTitleTimer);
        $('tvReady').classList.remove('title-only');
        tvStep('tvPhoneStep', true); tvStep('tvSensorStep', false); tvStep('tvCalStep', false); tvStep('tvRangeStep', false);
        $('tvRange').hidden = true;
        remoteTilt = { lr: 0, fb: 0 }; remoteMenuTilt = { lr: 0, fb: 0 };
        show('tvReady');
      },
      onData: onTvData,
      onExtra: ev => { if (role === 'tv') multi.onExtra(ev); else if (ev.type === 'join') link?.dropExtra(ev.slot); },
      onClose: () => { if (role !== 'tv') return; resetGameView(); multi.reset(); scheduleTvReset(500); },
    });
    status('');
  } catch (e) {
    status('Koppelen niet gelukt: ' + e.message);
  }
}

function scheduleTvReset(ms) {
  clearTimeout(tvResetTimer);
  tvResetTimer = setTimeout(() => { if (role === 'tv') startTvPairing(); }, ms);
}

function onTvData(d) {
  lastRemoteAt = Date.now();
  if (multi.active() && ['start', 'restart', 'pause', 'resume', 'menu'].includes(d.type)) { multi.command(1, d.type); return; }
  if (match && (d.type === 'start' || d.type === 'restart') && (phase === 'idle' || phase === 'finished')) { startTurn(); return; }
  switch (d.type) {
    case 'tilt':
      remoteTilt = { lr: Number(d.lr) || 0, fb: Number(d.fb) || 0 };
      remoteMenuTilt = { lr: Number(d.ml ?? d.lr) || 0, fb: Number(d.mf ?? d.fb) || 0 };
      remoteAct = Number.isFinite(d.act) ? d.act : null;
      remoteAutoPause = !!d.ap;
      remoteActAt = performance.now();
      break;
    case 'sensor': tvStep('tvSensorStep', !!d.connected); break;
    case 'calibrated':
      tvStep('tvSensorStep', true); tvStep('tvCalStep', true); tvStep('tvRangeStep', false);
      clearTimeout(tvTitleTimer); $('tvReady').classList.remove('title-only');
      // Gekalibreerd is genoeg voor het board-menu en handsfree; het kantelbereik is een verfijning.
      tvHandsfreeReady = true;
      if (activeScreen() !== 'gameScreen') show('tvReady');
      break;
    case 'range':
      rangeOnTv = true;
      clearTimeout(tvTitleTimer); $('tvReady').classList.remove('title-only');
      if (activeScreen() === 'tvReady' || activeScreen() === 'help') show('tvReady');
      $('tvRange').hidden = false;
      if (d.phase === 'wait') { $('tvRangeText').textContent = 'Leg je telefoon op het board en stap rustig op. Neem de tijd.'; setMeter('tvRangeMeter', 'tvRangeMax', 0, 0); }
      else if (d.phase === 'prep') { $('tvRangeText').textContent = `Sta rustig · over ${d.left} s kantel je naar links`; setMeter('tvRangeMeter', 'tvRangeMax', 0, 0); }
      else if (d.phase === 'result') { $('tvRangeText').textContent = String(d.text || ''); }
      else { $('tvRangeText').textContent = SIDE_TITLE[d.side] || SIDE_TITLE.left; setMeter('tvRangeMeter', 'tvRangeMax', Number(d.current) || 0, Number(d.max) || 0); }
      break;
    case 'rangeDone':
      $('tvRange').hidden = true;
      tvStep('tvRangeStep', true);
      if (d.standard) $('tvRangeStep').textContent = 'Kantelbereik ✓';
      tvHandsfreeReady = true;
      rangeOnTv = false;
      break;
    case 'start': if (phase === 'idle' || phase === 'finished') enterGame(true); break;
    case 'restart': enterGame(true); break;
    case 'pause': if (phase === 'countdown') cancelCountdown(); else pauseRun(false); break;
    case 'resume': resumeRun(true); break;
    case 'music': audio.setMusic(!!d.enabled); break;
    case 'name': tvP1Name = cleanName(d.name); break;
    case 'rider': tvP1Rider = riderDef(d.rider).id; break;
    case 'easy': save(EASY_KEY, !!d.on); break;
    case 'level': if (LEVEL_NAME[d.level]) tvLevel = d.level; break;
    case 'sound': audio.setSound(!!d.enabled); break;
    case 'menu': resetGameView(); setPhase('idle'); show('tvReady'); break;
    case 'disconnect': resetGameView(); startTvPairing(); break;
  }
}


// ---------- Controller-modus (deze telefoon bestuurt de tv) ----------
let controllerState = 'ready';

function controllerStep(step) {
  $('controllerConnectStep').hidden = step !== 'connect';
  $('controllerRangeStep').hidden = step !== 'range';
  $('controllerMain').hidden = step !== 'main';
}

function setControllerState(s) {
  controllerState = s;
  $('controllerStart').textContent = { ready: '▶ AFDALING STARTEN', running: 'Ⅱ GAME PAUZEREN', paused: '▶ HERVATTEN', finished: '↻ NIEUWE AFDALING' }[s];
  $('controllerStop').hidden = s === 'finished';
}

// Niemand raakt de tv of de telefoon op het board aan: voorkom dat het scherm op slot gaat.
// Eerst de Wake Lock-API; lukt dat niet (oudere iPad/iPhone, Firefox op iOS), dan een stil,
// onzichtbaar filmpje in een lus. Dat houdt het scherm ook wakker, maar mag pas na een tik starten.
let wakeLock = null;
let awakeVideo = null;
const needsAwake = () => role === 'controller' || role === 'tv' || localGame;
async function keepAwake() {
  if (!needsAwake() || document.hidden) return;
  if (wakeLock && !wakeLock.released) return;
  try {
    if ('wakeLock' in navigator) {
      wakeLock = await navigator.wakeLock.request('screen');
      return;
    }
  } catch { /* niet ondersteund of geweigerd: val terug op het filmpje */ }
  try {
    if (!awakeVideo) {
      awakeVideo = document.createElement('video');
      awakeVideo.src = 'media/awake.mp4';
      awakeVideo.muted = true; awakeVideo.loop = true;
      awakeVideo.setAttribute('playsinline', ''); awakeVideo.setAttribute('muted', '');
      awakeVideo.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;left:0;top:0';
      document.body.appendChild(awakeVideo);
    }
    if (awakeVideo.paused) await awakeVideo.play();
  } catch { /* nog geen tik geweest; de volgende tik probeert het opnieuw */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) keepAwake(); });

let tvBusy = false;
function startController(code) {
  closeLink();
  tvBusy = false;
  localPeer = false;
  role = 'controller';
  pairCodeNow = code;
  { const u = new URL(location.href); u.search = ''; u.hash = ''; u.searchParams.set('mode', 'controller'); u.searchParams.set('code', code); pairUrl = u.href; }
  keepAwake();
  controllerStep('connect');
  setControllerState('ready');
  $('controllerConnectStatus').textContent = 'Verbinding maken met tv…';
  show('controllerScreen');
  autoConnectSensor();
  try {
    link = join(code, {
      onStatus: t => { $('controllerConnectStatus').textContent = t; },
      onConnect: () => {
        if (tvBusy) return;
        $('controllerConnectStatus').textContent = 'Verbonden met tv ✓';
        if (input.sensor.receiving) { input.autoCalibrate(); input.holdAngle(); controllerReady(); }
      },
      onData: d => {
        if (d.type === 'player' && d.local) {
          // De 'tv' is een andere telefoon: dan doen we zelf mee met het raster.
          localPeer = true;
          multi.reset();
          multi.setSlot(Number(d.slot) || 2);
          enterLocalPeer();
          return;
        }
        if (localPeer) { multi.onPeer(d); return; }
        if (d.type === 'finished') setControllerState('finished');
        if (d.type === 'remeasure' && input.sensor.calibrated) startControllerRange();
        if (d.type === 'level' && LEVELS.includes(d.level)) {
          input.applyPreset(d.level);
          save(EASY_KEY, d.level === 'supereasy');
          if (activeScreen() === 'settings') renderSettings();
        }
        if (d.type === 'state') setControllerState({ idle: 'ready', countdown: 'running', running: 'running', paused: 'paused', autoPaused: 'paused', finished: 'finished' }[d.state] || 'ready');
        if (d.type === 'busy') { tvBusy = true; $('controllerConnectStatus').textContent = 'Deze tv heeft al 4 spelers.'; }
        if (d.type === 'player') {
          const b = $('playerBadge');
          b.hidden = false;
          b.style.setProperty('--pc', d.color || '#fff');
          b.innerHTML = `<i>${Number(d.slot) || ''}</i>Speler ${Number(d.slot) || ''}`;
        }
      },
      onClose: () => {
        if (localPeer) { localPeer = false; multi.reset(); show('controllerScreen'); }
        if (!tvBusy) $('controllerConnectStatus').textContent = 'Verbinding verbroken. Scan de QR-code opnieuw.';
        controllerStep('connect');
      },
    });
  } catch (e) {
    $('controllerConnectStatus').textContent = 'Koppelen niet gelukt: ' + e.message;
  }
}

function joinFromInput(inputId, statusId) {
  const code = $(inputId).value.replace(/\D/g, '').slice(0, 6);
  if (!/^\d{6}$/.test(code)) { $(statusId).textContent = 'Vul een code van 6 cijfers in.'; return; }
  startController(code);
}
$('homeJoinTv').onclick = () => joinFromInput('homeTvCode', 'homeJoinStatus');
$('homeTvCode').addEventListener('input', e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); });
$('homeTvCode').addEventListener('keydown', e => { if (e.key === 'Enter') joinFromInput('homeTvCode', 'homeJoinStatus'); });

$('controllerStart').onclick = () => {
  if (!link?.connected) { $('controllerConnectStatus').textContent = 'Geen verbinding met de tv. Scan de QR-code opnieuw.'; return; }
  const next = { ready: ['start', 'running'], running: ['pause', 'paused'], paused: ['resume', 'running'], finished: ['restart', 'running'] }[controllerState];
  link.send({ type: next[0] });
  setControllerState(next[1]);
};
$('controllerStop').onclick = () => { link?.send({ type: 'menu' }); setControllerState('ready'); };
$('controllerMusic').onclick = () => { audio.setMusic(!audio.musicOn); link?.send({ type: 'music', enabled: audio.musicOn }); };
$('controllerSound').onclick = () => { audio.setSound(!audio.soundOn); link?.send({ type: 'sound', enabled: audio.soundOn }); };
$('disconnectTv').onclick = () => { link?.send({ type: 'disconnect' }); setTimeout(() => { closeLink(); role = null; show('home'); }, 100); };

// ---------- Overige navigatie ----------
$('helpBack').onclick = backToMenu;
$('cookbookBack').onclick = backToMenu;

// ---------- Rijder kiezen (scherm met ring) ----------
function openRiderMenu() {
  ringMenu.focus('riderMenu', 'rider-' + myRider());
  renderRiderMenu(myRider());
  show('riderMenu');
}
let riderShown = null;
function renderRiderMenu(id) {
  if (id === riderShown && activeScreen() === 'riderMenu') return;
  riderShown = id;
  const r = riderDef(id);
  const img = worldModule?.riderPortrait?.(r.id);
  $('riderHero').innerHTML = `${img ? `<img class="rider-img" src="${img}" alt="">` : `<span class="cb-big">${r.icon}</span>`}<h3 class="cb-title">${r.name}${r.id === myRider() ? ' ✓' : ''}</h3>`;
}
$('riderBack').onclick = () => backToMenu();

// ---------- Race: baan kiezen ----------
let rmId = RACE.courses[0].id;
function openRaceMenu(focusId = null) {
  clearTimeout(afterRunTimer);
  if (typeof focusId === 'string') rmId = focusId;
  else lastRaceResult = null;
  if (!match) raceCourse = null;
  ringMenu.focus('raceMenu', 'course-' + rmId);
  renderRaceMenu();
  show('raceMenu');
}
// Kaartje van de baan: van start (links) naar finish (rechts), met de bochten en de rotsen.
function courseMap(c) {
  const course = buildCourse(c);
  const W = 300, H = 64, sx = (W - 24) / course.length, sy = (H - 16) / 2 / RACE.pisteEdge;
  const X = d => (8 + d * sx).toFixed(1), Y = x => (H / 2 + x * sy).toFixed(1);
  const line = [];
  for (let d = 0; d <= course.length; d += 8) line.push(X(d) + ',' + Y(course.cx(d)));
  const rocks = course.obstacles.map(o => `<circle cx="${X(o.d)}" cy="${Y(o.x)}" r="2.4" fill="${o.type === 'tree' ? '#1f6b52' : '#4b5563'}"/>`).join('')
    + course.jumps.map(j => `<line x1="${X(j.d)}" x2="${X(j.d)}" y1="${Y(course.cx(j.d) - course.halfWidth)}" y2="${Y(course.cx(j.d) + course.halfWidth)}" stroke="#1667d6" stroke-width="2.5"/>`).join('');
  const fx = X(course.length), fy = Y(course.cx(course.length));
  return `<svg class="rm-map" viewBox="0 0 ${W} ${H}" aria-hidden="true"><polyline points="${line.join(' ')}" fill="none" stroke="#e8f4fb" stroke-width="${(course.halfWidth * 2 * sy).toFixed(1)}" stroke-linejoin="round" stroke-linecap="round" opacity=".9"/><polyline points="${line.join(' ')}" fill="none" stroke="${c.color}" stroke-width="2" stroke-linejoin="round" opacity=".8"/><g fill="#4b5563">${rocks}</g><text x="${fx}" y="${fy}" font-size="16" text-anchor="middle" dominant-baseline="middle">🏁</text></svg>`;
}
function renderRaceMenu() {
  const c = courseById(rmId);
  const best = raceBest();
  const done = RACE.courses.filter(x => best[x.id]).length;
  $('rmTitle').textContent = match ? `🏁 Om de beurt · ${match.players} spelers` : '🏁 Race';
  $('rmCount').textContent = `${done}/${RACE.courses.length}`;
  const b = best[c.id];
  const res = lastRaceResult && lastRaceResult.id === c.id ? lastRaceResult : null;
  // Net gereden: alleen die uitslag (met het record erbij). Anders je record, of NIEUW.
  const stat = res
    ? `<div class="cb-result"><small>Deze race</small><span class="cb-score">${formatTime(res.time)}</span>${res.isRecord ? '<span class="cb-tag">🏆 RECORD</span>' : (b ? `<small>record ${formatTime(b.time)}</small>` : "")}${res.total > 1 ? `<small>· ${res.place}e van ${res.total}</small>` : ''}</div>`
    : b
      ? `<div class="cb-stat"><span class="cb-score">${formatTime(b.time)}</span><small>record${b.place ? ' · beste plaats ' + b.place + 'e' : ''}</small></div>`
      : '<span class="cb-tag">NIEUW</span>';
  const course = buildCourse(c);
  const hero = $('rmHero');
  hero.className = 'cb-hero rm-hero' + (b ? ' cooked' : ' next');
  hero.style.setProperty('--cc', c.color);
  hero.innerHTML = `<div class="cb-body"><div class="rm-top"><h3 class="cb-title">${c.icon} ${c.name}</h3><div class="cb-needs"><span>📏 ${Math.round(course.length)} m</span><span>🪨 ${course.obstacles.length}</span><span>⛷ ${course.jumps.length}</span><span>↔ ${c.slope < 0.15 ? 'flauw' : c.slope < 0.2 ? 'bochtig' : 'scherp'}</span></div></div>${courseMap(c)}${stat}</div>`;
}
function playCourse(c) {
  rmId = c.id;
  raceCourse = c;
  if (match) { match.course = c; match.recipe = null; match.turn = 0; match.runs = []; }
  chosenRecipe = null;
  if (role !== 'tv') role = null;
  enterGame(handsfreeActive());
}
$('rmBack').onclick = () => (match ? endMatch() : backToMenu());
$('rmPlay').onclick = () => playCourse(courseById(rmId));

// ---------- Kookboek ----------
let dishes = [];
let cbIndex = 0;
function openCookbook(focusId = null) {
  dishes = dishList();
  clearTimeout(afterRunTimer);
  if (typeof focusId !== 'string') { focusId = null; lastResult = null; }
  const nextId = nextDish().id;
  const next = dishes.findIndex(d => d.recipe.id === nextId);
  const focus = focusId ? dishes.findIndex(d => d.recipe.id === focusId) : -1;
  cbIndex = focus >= 0 ? focus : Math.max(0, next >= 0 ? next : 0);
  ringSelected = null;
  ringMenu.focus('cookbook', 'dish' + cbIndex);
  renderCookbook();
  show('cookbook');
}
function moveCookbook(step) {
  cbIndex = (cbIndex + step + dishes.length) % dishes.length;
  renderCookbook();
}
function renderCookbook() {
  const cooked = dishes.filter(d => d.cooked).length;
  document.querySelector('#cookbook .cb-head h2').textContent = match ? `🔁 Om de beurt · ${match.players} spelers` : '📖 Kookboek';
  $('cbCount').textContent = `${cooked}/${dishes.length}`;
  const d = dishes[cbIndex];
  const r = d.recipe;
  const hero = $('cbHero');
  hero.className = 'cb-hero ' + (d.cooked ? 'cooked' : d.playable ? 'next' : 'locked');
  const needs = Object.entries(r.needs).map(([k, n]) => `<span>${INGREDIENTS[k].emoji} ${n > 1 ? n + '× ' : ''}${INGREDIENTS[k].name}</span>`).join('');
  const res = lastResult && lastResult.id === r.id ? lastResult : null;
  const just = res
    ? `<div class="cb-result"><small>Deze afdaling</small><span class="cb-score">${res.score.toLocaleString('nl-NL')}</span>${res.isBest ? '<span class="cb-tag">🏆 BESTE OOIT</span>' : ''}${res.cooked ? '' : '<small>Nog niet alles verzameld</small>'}</div>`
    : '';
  const stat = just + (d.cooked
    ? `<div class="cb-stat"><span class="cb-score${res ? ' small' : ''}">${d.best ? d.best.toLocaleString('nl-NL') : '–'}</span><small>beste score · ${d.cooked}× gekookt</small></div>`
    : d.playable ? '<span class="cb-tag">NIEUW</span>' : '<div class="cb-stat"><small>🔒 Kook eerst de vorige gerechten</small></div>');
  hero.innerHTML = `<span class="cb-big">${d.playable ? r.emoji : '❔'}</span><div class="cb-body"><h3 class="cb-title">${d.playable ? r.name : '???'}</h3>${d.playable ? `<div class="cb-needs">${needs}</div>` : ''}${stat}</div>`;
  $('cbGrid').innerHTML = dishes.map((x, i) => {
    const cls = ['cb-thumb', x.cooked ? 'cooked' : '', x.playable ? '' : 'locked', x.isNext ? 'next' : '', i === cbIndex ? 'sel' : ''].join(' ');
    return `<button class="${cls}" data-i="${i}" aria-label="${x.playable ? x.recipe.name : 'Nog op slot'}">${x.playable ? x.recipe.emoji : '🔒'}</button>`;
  }).join('');
  $('cbGrid').querySelectorAll('button[data-i]').forEach(b => {
    b.onclick = () => { cbIndex = Number(b.dataset.i); renderCookbook(); };
  });
  $('cbPlay').disabled = !d.playable;
}
$('cbPlay').onclick = () => { const d = dishes[cbIndex]; if (d?.playable) playDish(d.recipe); };
function playDish(recipe) {
  if (match) {
    match.recipe = recipe; match.turn = 0; match.runs = [];
    match.seed = (Math.random() * 2 ** 31) >>> 0;
  }
  chosenRecipe = recipe;
  if (role !== 'tv') role = null;
  enterGame(handsfreeActive());
}

// ---------- Super easy ----------
const EASY_KEY = 'mountChefSuperEasy';
const superEasy = () => !!load(EASY_KEY, false);
function setSuperEasy(on) {
  save(EASY_KEY, !!on);
  if (role === 'controller') link?.send({ type: 'easy', on: !!on });
}
$('castBack').onclick = () => show('home');
$('castStart').onclick = () => {
  if (!input.sensor.receiving || !input.sensor.calibrated) {
    openSettings();
    sensorStatus(input.sensor.receiving ? 'Stap 2 van 2 · Leg je telefoon horizontaal en kalibreer.' : 'Stap 1 van 2 · Verbind eerst de sensor.');
    return;
  }
  role = null;
  enterGame(true);
};

document.addEventListener('visibilitychange', () => { if (document.hidden && role === 'tv') resetGameView(); });
window.addEventListener('pagehide', () => { if (role === 'tv') audio.stopMusic(); });
// Browsers starten geluid pas na een tik of toets: dan begint de menumuziek.
for (const ev of ['pointerdown', 'touchend', 'click', 'keydown']) {
  window.addEventListener(ev, () => {
    keepAwake();
    if ((role === 'controller' && !localPeer) || !audio.soundOn) return;
    audio.unlock();
    if (activeScreen() !== 'gameScreen' && !audio.playing) menuMusic();
  }, { capture: true, passive: true });
}


// ---------- Kantelbeveiliging op de controller ----------
// De telefoon ligt plat op het board; draait het scherm per ongeluk, dan klopten links/rechts niet meer.
// 1. Waar het kan (Android) zetten we het scherm vast in staand.
// 2. De sensor gebruikt altijd de stand van het begin, ook als het scherm toch draait.
// 3. Draait het scherm toch, dan vragen we om de draaivergrendeling aan te zetten.
async function lockPortrait() {
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
    if (screen.orientation?.lock) await screen.orientation.lock('portrait');
  } catch { /* niet ondersteund (iPhone): dan geldt stap 2 en 3 */ }
}
function checkRotation() {
  const turned = role === 'controller' && input.sensor.receiving && input.angleChanged();
  $('rotateLock').hidden = !turned;
}
window.addEventListener('orientationchange', () => setTimeout(checkRotation, 300));
screen.orientation?.addEventListener?.('change', () => setTimeout(checkRotation, 300));

// ---------- Hoofdlus ----------
let last = performance.now();
let tiltAccum = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const realDt = Math.min((now - last) / 1000, 1); // echte tijd, voor op- en afstappen
  const dt = Math.min(realDt, 0.06);                 // spel-tijd, begrensd tegen sprongen
  last = now;

  // Tv: telefoon stil te lang → opnieuw koppelen.
  if (role === 'tv' && link?.connected && lastRemoteAt && Date.now() - lastRemoteAt > NET.heartbeatTimeoutMs) {
    lastRemoteAt = 0;
    link.dropConnection();
  }

  const tilt = role === 'tv' ? remoteTilt : input.read(dt, role === 'controller' ? 'sensor' : undefined);
  lastTilt = tilt;
  const menuTilt = role === 'tv' ? remoteMenuTilt : input.readMenu(role === 'controller' ? 'sensor' : undefined);
  if (input.sensor.receiving && activeScreen() === 'settings') {
    $('liveDot').style.transform = `translate(${(tilt.lr || 0) * 44}px, ${-(tilt.fb || 0) * 44}px)`;
  }

  // Controller: stuur kanteling naar de tv (begrensd tot NET.tiltSendHz).
  if (role === 'controller' && link?.connected) {
    tiltAccum += dt;
    // In een menu op de telefoon (instellingen) bestuur je de tv niet: dan sturen we 'recht'.
    const inMenu = activeScreen() !== 'controllerScreen';
    if (tiltAccum >= 1 / NET.tiltSendHz) { tiltAccum = 0; link.send({ type: 'tilt', lr: inMenu ? 0 : tilt.lr, fb: inMenu ? 0 : tilt.fb, ml: inMenu ? 0 : menuTilt.lr, mf: inMenu ? 0 : menuTilt.fb, act: input.activity(), ap: !!input.settings.autoPause }); }
  }

  // Handsfree: op- en afstappen herkennen aan de onrust van de sensor.
  // Stuurt de telefoon even niets (scherm op slot, app op de achtergrond)? Dan geldt het board als leeg.
  const remote = remoteAct == null ? null : (now - remoteActAt > 1500 ? 0 : remoteAct); // korte haperingen in de wifi tellen niet als afstappen
  const act = role === 'tv' ? remote : (role === null && input.sensor.receiving ? input.activity() : null);
  const pev = presence.update(realDt, act);
  if (pev && handsfreeActive()) onPresence(pev);
  // Zonder tv: de ring bedien je met vegen en tikken (of pijltjes), niet met de sensor; die stuurt pas in de afdaling.
  ringMenu.update(realDt, touchRing() ? input.readMenu('keyboard') : menuTilt, ringSpec());
  // Zonder tik geen geluid (en op iPad ook geen 'wakker blijven'): laat zien dat één tik helpt.
  const scr = activeScreen();
  $('tapHint').hidden = !(audio.soundOn && !audio.running && role !== 'controller' && scr === 'tvReady');

  if (game.state.running) {
    snapAccum += dt;
    if (snapAccum >= 0.25) {
      snapAccum = 0;
      snapshots.push({ elapsed: elapsedOf(game.state), snap: game.snapshot() });
      if (snapshots.length > 40) snapshots.shift();
    }
    recordGhost(dt);
    for (const ev of game.step(dt, tilt)) {
      if (ev.type === 'gate') { if (game.state.practice) audio.gate(ev.hit); else showGateEvent(ev); }
      else if (ev.type === 'finish') (ev.race ? showRaceFinish : showFinish)(ev);
      else if (ev.type === 'practiceDone') practiceDone(ev);
      else onRaceEvent(ev);
    }
    if (isRace()) renderRaceHud();
    else if (!game.state.practice) $('time').textContent = String(Math.ceil(game.state.time));
    renderSpeed(game.state.speed);
    updatePracticeHint();
  }

  if (world && activeScreen() === 'gameScreen') {
    const ghosts = ghostList();
    renderGhostBoard(ghosts, now);
    // Race: de tegenstanders van de computer rijden als echte (gekleurde) rijders mee.
    for (const r of game.state.riders || []) ghosts.push({ x: r.boardX, z: 3 - (r.distance - game.state.distance), y: airHeight(r), edge: r.edge, down: r.down > 0, color: r.color, label: r.label, name: r.name, rider: cpuRider(game.state.riders.indexOf(r)), solid: true });
    world.setRider(myRider());
    world.render(game.state, dt, now, emojiFor, ghosts);
  }
  multi.frame(dt, now);
}
requestAnimationFrame(frame);

// ---------- Start ----------
const params = new URLSearchParams(location.search);
if (params.get('mode') === 'controller' && /^\d{6}$/.test(params.get('code') || '')) {
  // Wacht tot PeerJS (defer) geladen is.
  if (window.Peer) startController(params.get('code'));
  else window.addEventListener('load', () => startController(params.get('code')));
} else {
  show('home');
}

// Voor tests en debuggen in de console.
window.__mountChef = { get game() { return game; }, get raceCourse() { return raceCourse; }, race: { open: openRaceMenu, play: id => playCourse(courseById(id)) }, input, presence, multi, get match() { return match; }, ring: ringMenu, afterRun: AFTER_RUN, get audioPlaying() { return audio.playing; }, get role() { return role; }, get phase() { return phase; } };
