// Mount Chef – opstart en schermflow. Verbindt invoer, spel, wereld, audio en koppeling.
import { NET } from './config.js';
import { createGame } from './game.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { makeCode, host, join } from './net.js';

const $ = id => document.getElementById(id);
const SCREENS = ['home', 'settings', 'help', 'gameScreen', 'castGuide', 'pairScreen', 'tvReady', 'controllerScreen'];

const input = createInput();
const audio = createAudio();
const game = createGame();

// Rol van dit apparaat: null (lokaal), 'tv' (groot scherm) of 'controller' (telefoon).
let role = null;
let link = null;          // actieve PeerJS-koppeling
let lastRemoteAt = 0;
let remoteTilt = { lr: 0, fb: 0 };
let world = null;
let engineError = '';
let tvResetTimer = null;
let tvTitleTimer = null;

// ---------- Schermen ----------
function show(id) {
  for (const s of SCREENS) $(s).classList.toggle('active', s === id);
  document.body.classList.toggle('tv-mode', role === 'tv');
  if (id === 'gameScreen' && world) requestAnimationFrame(() => world.resize());
}
const activeScreen = () => SCREENS.find(s => $(s).classList.contains('active'));

// ---------- 3D-wereld laden (los, zodat menu's ook werken zonder WebGL) ----------
import('./world.js')
  .then(m => { world = m.createWorld($('gameCanvas')); })
  .catch(e => { engineError = e?.message || String(e); console.error(e); });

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
const SLIDERS = { lrSens: v => v.toFixed(1) + '×', fbSens: v => v.toFixed(1) + '×', dead: v => v + '°', smooth: v => v + '%', maxTilt: v => v + '°' };
const LABELS = { lrSens: 'lrVal', fbSens: 'fbVal', dead: 'deadVal', smooth: 'smoothVal', maxTilt: 'maxVal' };
const CHECKS = ['invertLR', 'invertFB', 'swapAxes'];

function renderSettings() {
  for (const [k, fmt] of Object.entries(SLIDERS)) {
    $(k).value = input.settings[k];
    $(LABELS[k]).textContent = fmt(Number(input.settings[k]));
  }
  for (const k of CHECKS) $(k).checked = !!input.settings[k];
  document.querySelectorAll('[data-preset]').forEach(b => b.classList.toggle('selected', b.dataset.preset === input.preset));
}
for (const k of Object.keys(SLIDERS)) $(k).addEventListener('input', e => { input.setSetting(k, Number(e.target.value)); renderSettings(); });
for (const k of CHECKS) $(k).addEventListener('change', e => input.setSetting(k, e.target.checked));
document.querySelectorAll('[data-preset]').forEach(b => b.addEventListener('click', () => { input.applyPreset(b.dataset.preset); renderSettings(); }));
renderSettings();

function openSettings() {
  const ctrl = role === 'controller';
  document.body.classList.toggle('settings-controller', ctrl);
  $('settingsTitle').textContent = ctrl ? '⚙ Sensorinstellingen' : '⚙ Instellingen';
  $('backHome').textContent = ctrl ? 'TERUG NAAR BEDIENING' : 'TERUG';
  renderSettings();
  show('settings');
}
$('openSettings').onclick = openSettings;
$('controllerSettings').onclick = openSettings;
$('backHome').onclick = () => {
  document.body.classList.remove('settings-controller');
  show(role === 'controller' ? 'controllerScreen' : 'home');
};

// ---------- Sensor ----------
function sensorStatus(t) { $('sensorStatus').textContent = t; }

async function connectSensor() {
  try {
    await input.connectSensor();
    sensorStatus('Sensor zoekt verbinding…');
    setTimeout(() => { if (!input.sensor.receiving) sensorStatus('Geen sensordata. Controleer toestemming en probeer opnieuw.'); }, 5000);
  } catch (e) {
    sensorStatus('Sensorfout: ' + e.message);
    if (role === 'controller') $('controllerConnectStatus').textContent = 'Sensorfout: ' + e.message;
  }
}
$('connect').onclick = connectSensor;
$('controllerConnect').onclick = connectSensor;

input.onSensorData(({ first }) => {
  if (!first) return;
  $('calibrate').disabled = false;
  sensorStatus('Sensor verbonden ✓ · Leg je telefoon horizontaal en leg de kalibratie vast.');
  if (role === 'controller') {
    $('controllerCalibrate').disabled = false;
    $('controllerCalStatus').textContent = 'Sensor verbonden ✓ Leg je telefoon horizontaal.';
    controllerStep(input.sensor.calibrated ? 'main' : 'cal');
    link?.send({ type: 'sensor', connected: true });
  }
});

function calibrate() {
  if (!input.calibrate()) { sensorStatus('Verbind eerst de sensor.'); return; }
  sensorStatus('Gekalibreerd en automatisch opgeslagen ✓');
  $('calibrationSaved').textContent = 'Kalibratie opgeslagen ✓ · Bij opnieuw kalibreren wordt deze automatisch vervangen.';
  if (role === 'controller') {
    controllerStep('main');
    show('controllerScreen');
    link?.send({ type: 'calibrated', done: true });
  }
}
$('calibrate').onclick = calibrate;
$('controllerCalibrate').onclick = calibrate;
$('recalibrateSettings').onclick = () => {
  input.uncalibrate();
  document.body.classList.remove('settings-controller');
  $('controllerCalibrate').disabled = !input.sensor.receiving;
  $('controllerCalStatus').textContent = 'Leg je telefoon horizontaal en leg een nieuwe kalibratie vast.';
  controllerStep('cal');
  show('controllerScreen');
};

// ---------- Audio ----------
function renderAudioButtons() {
  const label = audio.musicOn ? '♫ MUZIEK AAN' : '♫ MUZIEK UIT';
  $('menuMusic').textContent = label;
  $('controllerMusic').textContent = label;
  $('musicToggle').textContent = audio.musicOn ? '♫' : '♪';
  $('musicToggle').style.opacity = audio.musicOn ? '1' : '.55';
  $('soundToggle').textContent = audio.soundOn ? '🔊' : '🔇';
  $('controllerSound').textContent = audio.soundOn ? '🔊 GELUID AAN' : '🔇 GELUID UIT';
}
audio.onChange(renderAudioButtons);
renderAudioButtons();
$('menuMusic').onclick = $('musicToggle').onclick = () => audio.setMusic(!audio.musicOn);
$('soundToggle').onclick = () => { audio.setSound(!audio.soundOn); if (audio.soundOn) audio.tone(660, 0.1, 'sine', 0.04); };

// ---------- Spel ----------
function enterGame() {
  if (!world) {
    if (!engineError) engineError = 'De 3D-engine is nog aan het laden. Probeer het over een paar seconden opnieuw.';
    showEngineError();
    return;
  }
  $('gameEngineError').classList.remove('show');
  show('gameScreen');
  if (role !== 'tv') lockLandscape();
  startRun();
}

async function lockLandscape() {
  if (!matchMedia('(pointer: coarse)').matches) return;
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    if (screen.orientation?.lock) await screen.orientation.lock('landscape');
  } catch { /* browser staat het niet toe; de draai-hint blijft zichtbaar */ }
}

function startRun() {
  audio.ready();
  audio.start();
  if (audio.musicOn && audio.soundOn) audio.startMusic();
  game.start();
  $('level').textContent = '1';
  $('score').textContent = '0';
  $('time').textContent = String(Math.ceil(game.state.time));
  $('speed').textContent = String(Math.round(game.state.speed));
  $('eventToast').classList.remove('show');
  $('pauseOverlay').classList.remove('show');
  $('finishOverlay').classList.remove('show');
}

function pauseRun() {
  if (!game.state.running) return;
  game.state.running = false;
  $('pauseOverlay').classList.add('show');
}
function resumeRun() {
  if (!$('pauseOverlay').classList.contains('show')) return;
  $('pauseOverlay').classList.remove('show');
  game.state.running = true;
}
function stopToMenu() {
  game.state.running = false;
  audio.stopMusic();
  $('pauseOverlay').classList.remove('show');
  $('finishOverlay').classList.remove('show');
  show('home');
  try { if (document.fullscreenElement) document.exitFullscreen(); } catch { /* */ }
}

$('openLocalGame').onclick = () => { role = null; enterGame(); };
$('pause').onclick = pauseRun;
$('resume').onclick = resumeRun;
$('restart').onclick = startRun;
$('again').onclick = startRun;
$('stop').onclick = stopToMenu;
$('quickMenu').onclick = stopToMenu;
$('finishMenu').onclick = stopToMenu;
$('dismissRotate').onclick = () => $('rotateHint').classList.add('dismissed');

let toastTimer = null, levelTimer = null;
function showGateEvent(ev) {
  $('score').textContent = String(game.state.score);
  $('level').textContent = String(ev.level);
  const el = $('eventToast');
  $('eventPoints').textContent = ev.hit ? '+' + ev.points : '0';
  $('eventLabel').textContent = ev.hit ? 'POORTJE GEHAALD!' : 'POORTJE GEMIST';
  el.classList.toggle('miss', !ev.hit);
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1050);
  audio.gate(ev.hit);
  if (ev.levelChange) {
    const lc = $('levelChange');
    const up = ev.levelChange > 0;
    lc.textContent = up ? '↑ LEVEL OMHOOG' : '↓ LEVEL OMLAAG';
    lc.className = 'show ' + (up ? 'up' : 'down');
    clearTimeout(levelTimer);
    levelTimer = setTimeout(() => { lc.className = ''; }, 1150);
  }
}

function showFinish(ev) {
  $('finalScore').textContent = String(ev.score);
  $('finalLevel').textContent = String(ev.level);
  $('finishOverlay').classList.add('show');
  audio.finish();
  if (role === 'tv') link?.send({ type: 'finished', score: ev.score, skill: ev.level });
}

// Toetsenbord: spatie = pauze/verder, Enter = start of opnieuw, Escape = menu.
window.addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') return;
  if (activeScreen() !== 'gameScreen' || role === 'tv') return;
  if (e.code === 'Space' || e.code === 'KeyP') {
    e.preventDefault();
    if (game.state.running) pauseRun(); else resumeRun();
  } else if (e.code === 'Enter' && $('finishOverlay').classList.contains('show')) {
    startRun();
  } else if (e.code === 'Escape') {
    stopToMenu();
  }
});

// ---------- Tv-modus (dit scherm is de host) ----------
function tvStep(id, done) {
  const labels = { tvPhoneStep: '1. Telefoon verbonden', tvSensorStep: '2. Sensor verbonden', tvCalStep: '3. Sensor gekalibreerd' };
  $(id).textContent = labels[id] + ' ' + (done ? '✓' : '○');
  if (done && id === 'tvCalStep') {
    clearTimeout(tvTitleTimer);
    tvTitleTimer = setTimeout(() => $('tvReady').classList.add('title-only'), 3000);
  }
}

function closeLink() {
  clearTimeout(tvResetTimer);
  try { link?.destroy(); } catch { /* */ }
  link = null;
  remoteTilt = { lr: 0, fb: 0 };
  lastRemoteAt = 0;
}

function resetGameView() {
  game.state.running = false;
  audio.stopMusic();
  $('pauseOverlay').classList.remove('show');
  $('finishOverlay').classList.remove('show');
}

function startTvPairing() {
  closeLink();
  resetGameView();
  role = 'tv';
  const code = makeCode();
  $('pairCode').textContent = code;
  $('qrCode').innerHTML = '';
  show('pairScreen');

  const url = new URL(location.href);
  url.search = ''; url.hash = '';
  url.searchParams.set('mode', 'controller');
  url.searchParams.set('code', code);
  const status = t => { $('pairStatus').textContent = t; };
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
        lastRemoteAt = Date.now();
        clearTimeout(tvTitleTimer);
        $('tvReady').classList.remove('title-only');
        tvStep('tvPhoneStep', true); tvStep('tvSensorStep', false); tvStep('tvCalStep', false);
        remoteTilt = { lr: 0, fb: 0 };
        show('tvReady');
      },
      onData: onTvData,
      onClose: () => { resetGameView(); scheduleTvReset(500); },
    });
    status('Verbinding wordt gestart…');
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
  switch (d.type) {
    case 'tilt': remoteTilt = { lr: Number(d.lr) || 0, fb: Number(d.fb) || 0 }; break;
    case 'sensor': tvStep('tvSensorStep', !!d.connected); break;
    case 'calibrated': tvStep('tvSensorStep', true); tvStep('tvCalStep', true); break;
    case 'start': if (!game.state.running) enterGame(); break;
    case 'restart': enterGame(); break;
    case 'pause': pauseRun(); break;
    case 'resume': resumeRun(); break;
    case 'music': audio.setMusic(!!d.enabled); break;
    case 'sound': audio.setSound(!!d.enabled); break;
    case 'menu': resetGameView(); show('tvReady'); break;
    case 'disconnect': resetGameView(); startTvPairing(); break;
  }
}

$('showTvQr').onclick = startTvPairing;
$('pairBack').onclick = () => { closeLink(); role = null; show('home'); };

// ---------- Controller-modus (deze telefoon bestuurt de tv) ----------
let controllerState = 'ready';

function controllerStep(step) {
  $('controllerConnectStep').hidden = step !== 'connect';
  $('controllerCalStep').hidden = step !== 'cal';
  $('controllerMain').hidden = step !== 'main';
}

function setControllerState(s) {
  controllerState = s;
  $('controllerStart').textContent = { ready: '▶ AFDALING STARTEN', running: 'Ⅱ GAME PAUZEREN', paused: '▶ HERVATTEN', finished: '↻ NIEUWE AFDALING' }[s];
  $('controllerStop').hidden = s === 'finished';
}

function startController(code) {
  closeLink();
  role = 'controller';
  controllerStep('connect');
  setControllerState('ready');
  $('controllerConnectStatus').textContent = 'Verbinding maken met tv…';
  show('controllerScreen');
  try {
    link = join(code, {
      onStatus: t => { $('controllerConnectStatus').textContent = t; },
      onConnect: () => {
        $('controllerConnectStatus').textContent = 'Verbonden met tv ✓';
        if (input.sensor.receiving) {
          link.send({ type: 'sensor', connected: true });
          if (input.sensor.calibrated) link.send({ type: 'calibrated', done: true });
          controllerStep(input.sensor.calibrated ? 'main' : 'cal');
        }
      },
      onData: d => {
        if (d.type === 'finished') setControllerState('finished');
        if (d.type === 'busy') $('controllerConnectStatus').textContent = 'Er is al een telefoon met deze tv verbonden.';
      },
      onClose: () => {
        $('controllerConnectStatus').textContent = 'Verbinding met tv verbroken. Scan de QR-code opnieuw.';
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
$('openHelp').onclick = () => show('help');
$('helpBack').onclick = () => show('home');
$('castHelp').onclick = () => show('castGuide');
$('castBack').onclick = () => show('home');
$('castStart').onclick = () => {
  if (!input.sensor.receiving || !input.sensor.calibrated) {
    openSettings();
    sensorStatus(input.sensor.receiving ? 'Stap 2 van 2 · Leg je telefoon horizontaal en kalibreer.' : 'Stap 1 van 2 · Verbind eerst de sensor.');
    return;
  }
  role = null;
  enterGame();
};

document.addEventListener('visibilitychange', () => { if (document.hidden && role === 'tv') resetGameView(); });
window.addEventListener('pagehide', () => { if (role === 'tv') audio.stopMusic(); });
window.addEventListener('pointerdown', () => { if (audio.soundOn && audio.musicOn) audio.ready(); }, { once: true });

// ---------- Hoofdlus ----------
let last = performance.now();
let tiltAccum = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.06);
  last = now;

  // Tv: telefoon stil te lang → opnieuw koppelen.
  if (role === 'tv' && link?.connected && lastRemoteAt && Date.now() - lastRemoteAt > NET.heartbeatTimeoutMs) {
    lastRemoteAt = 0;
    link.dropConnection();
  }

  const tilt = role === 'tv' ? remoteTilt : input.read(dt);

  // Controller: stuur kanteling naar de tv (begrensd tot NET.tiltSendHz).
  if (role === 'controller' && link?.connected) {
    tiltAccum += dt;
    if (tiltAccum >= 1 / NET.tiltSendHz) { tiltAccum = 0; link.send({ type: 'tilt', lr: tilt.lr, fb: tilt.fb }); }
  }

  if (game.state.running) {
    for (const ev of game.step(dt, tilt)) {
      if (ev.type === 'gate') showGateEvent(ev);
      else if (ev.type === 'finish') showFinish(ev);
    }
    $('time').textContent = String(Math.ceil(game.state.time));
    $('speed').textContent = String(Math.round(game.state.speed));
  }

  if (world && activeScreen() === 'gameScreen') world.render(game.state, dt, now);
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
window.__mountChef = { game, input, get role() { return role; } };
