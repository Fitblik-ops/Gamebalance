// Invoer: bewegingssensor (telefoon op het board) en toetsenbord als fallback.
// Uitvoer altijd genormaliseerd: lr en fb tussen -1 en 1.
import { SENSOR_DEFAULTS, PRESETS, INPUT } from './config.js';
import { KEYS, load, loadRaw, save } from './storage.js';

const clamp1 = v => Math.max(-1, Math.min(1, v));
const deadzone = (v, d) => (Math.abs(v) <= d ? 0 : Math.sign(v) * (Math.abs(v) - d));

function screenAngle() {
  const a = (screen.orientation && typeof screen.orientation.angle === 'number')
    ? screen.orientation.angle
    : (typeof window.orientation === 'number' ? window.orientation : 0);
  return ((a % 360) + 360) % 360;
}

export function createInput() {
  const settings = { ...SENSOR_DEFAULTS, ...(load(KEYS.settings, {}) || {}) };
  let preset = loadRaw(KEYS.preset, null);

  const sensor = { raw: { g: 0, b: 0 }, base: { g: 0, b: 0 }, receiving: false, listening: false, calibrated: false };
  const savedCal = load(KEYS.calibration, null);
  if (savedCal && Number.isFinite(savedCal.baseG) && Number.isFinite(savedCal.baseB)) {
    sensor.base = { g: savedCal.baseG, b: savedCal.baseB };
  }

  const out = { lr: 0, fb: 0 };      // gefilterde sensorwaarde
  const keys = new Set();
  const kb = { lr: 0, fb: 0 };       // toetsenbordwaarde, loopt geleidelijk op
  const listeners = { sensorData: [] };

  function saveSettings() { save(KEYS.settings, settings); }

  function applyPreset(name) {
    if (!PRESETS[name]) return;
    Object.assign(settings, PRESETS[name]);
    preset = name;
    saveSettings();
    save(KEYS.preset, name);
  }
  if (!preset) applyPreset('easy');

  function setSetting(key, value) { settings[key] = value; saveSettings(); }

  function onOrientation(e) {
    if (e.gamma == null || e.beta == null) return;
    sensor.raw.g = e.gamma;
    sensor.raw.b = e.beta;
    const first = !sensor.receiving;
    sensor.receiving = true;
    for (const fn of listeners.sensorData) fn({ first });
  }

  async function connectSensor() {
    if (!window.isSecureContext) throw new Error('Open de website via HTTPS.');
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      const res = await DeviceOrientationEvent.requestPermission();
      if (res !== 'granted') throw new Error('Toestemming geweigerd');
    }
    if (!sensor.listening) {
      window.addEventListener('deviceorientation', onOrientation, true);
      sensor.listening = true;
    }
  }

  function calibrate() {
    if (!sensor.receiving) return false;
    sensor.base = { g: sensor.raw.g, b: sensor.raw.b };
    sensor.calibrated = true;
    out.lr = out.fb = 0;
    save(KEYS.calibration, { baseG: sensor.base.g, baseB: sensor.base.b, updatedAt: Date.now() });
    saveSettings();
    return true;
  }

  function uncalibrate() { sensor.calibrated = false; }

  function updateSensor(dt) {
    let x = sensor.raw.g - sensor.base.g;
    let y = sensor.raw.b - sensor.base.b;
    const angle = screenAngle();
    // Draai de sensorassen naar het coördinatenstelsel van het zichtbare scherm.
    if (angle >= 45 && angle < 135) { const t = x; x = y; y = -t; }
    else if (angle >= 225 && angle < 315) { const t = x; x = -y; y = t; }
    else if (angle >= 135 && angle < 225) { x = -x; y = -y; }
    if (settings.swapAxes) { const t = x; x = y; y = t; }
    let g = x * (settings.invertLR ? -1 : 1);
    let b = y * (settings.invertFB ? -1 : 1);
    g = deadzone(g, settings.dead) * settings.lrSens / settings.maxTilt;
    b = deadzone(b, settings.dead) * settings.fbSens / settings.maxTilt;
    // Tijdgebaseerde smoothing, gelijkwaardig aan de oude per-frame-waarde bij 30 fps.
    const perFrame = Math.max(0.03, 1 - settings.smooth / 100);
    const a = 1 - Math.pow(1 - perFrame, dt * INPUT.smoothingReferenceFps);
    out.lr += (clamp1(g) - out.lr) * a;
    out.fb += (clamp1(b) - out.fb) * a;
  }

  function updateKeyboard(dt) {
    const tl = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
    const tf = (keys.has('up') ? 1 : 0) - (keys.has('down') ? 1 : 0);
    const step = Math.min(1, dt * INPUT.keyboardRamp);
    kb.lr += (tl - kb.lr) * step;
    kb.fb += (tf - kb.fb) * step;
  }

  // Leest de actuele invoer. Toetsenbord wint zodra er een pijltoets is ingedrukt.
  function read(dt) {
    updateKeyboard(dt);
    if (sensor.receiving) updateSensor(dt);
    const kbActive = keys.size > 0 || Math.abs(kb.lr) > 0.01 || Math.abs(kb.fb) > 0.01;
    if (kbActive || !sensor.receiving) return { lr: kb.lr, fb: kb.fb };
    return { lr: out.lr, fb: out.fb };
  }

  const KEYMAP = {
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  };
  window.addEventListener('keydown', e => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    const k = KEYMAP[e.code];
    if (k) { keys.add(k); e.preventDefault(); }
  });
  window.addEventListener('keyup', e => { const k = KEYMAP[e.code]; if (k) keys.delete(k); });
  window.addEventListener('blur', () => keys.clear());

  return {
    settings, sensor,
    get preset() { return preset; },
    applyPreset, setSetting, connectSensor, calibrate, uncalibrate, read,
    onSensorData(fn) { listeners.sensorData.push(fn); },
  };
}
