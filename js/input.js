// Invoer: bewegingssensor (telefoon op het board) en toetsenbord als fallback.
// Uitvoer altijd genormaliseerd: lr en fb tussen -1 en 1.
import { SENSOR_DEFAULTS, PRESETS, INPUT, SETTINGS_VERSION, PRESENCE, DEFAULT_KEYS } from './config.js';
import { KEYS, load, loadRaw, save } from './storage.js';

const clamp1 = v => Math.max(-1, Math.min(1, v));
const deadzone = (v, d) => (Math.abs(v) <= d ? 0 : Math.sign(v) * (Math.abs(v) - d));

// Schermstand in graden. iPad/iPhone (ook Firefox daar) geven via window.orientation de juiste
// stand; screen.orientation.angle klopt daar niet altijd, waardoor de assen omgewisseld leken.
function screenAngle() {
  let a;
  if (typeof window.orientation === 'number') a = window.orientation;
  else if (screen.orientation && typeof screen.orientation.angle === 'number') a = screen.orientation.angle;
  else a = 0;
  a = ((a % 360) + 360) % 360;
  // Laatste controle op iPad/iPhone (altijd 'staand' als basis): klopt de hoek niet met de vorm van
  // het scherm, kies dan de stand die past.
  const landscape = window.innerWidth > window.innerHeight;
  const portraitFirst = /iPad|iPhone/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && 'ontouchend' in document);
  if (portraitFirst && landscape && (a === 0 || a === 180)) a = 90;
  if (portraitFirst && !landscape && (a === 90 || a === 270)) a = 0;
  return a;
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
  const menuOut = { lr: 0, fb: 0 };  // voor menu's: los van gevoeligheid en stabilisatie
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
  // Oudere bewaarde instellingen hadden te veel stabilisatie en een te grote kantelhoek: opnieuw op het profiel zetten.
  else if ((settings.version || 1) < SETTINGS_VERSION) {
    applyPreset(PRESETS[preset] ? preset : 'easy');
    // De schermstand wordt nu zelf goed herkend; een handmatige asomwisseling zou hem weer omdraaien.
    settings.swapAxes = false;
  }
  if (settings.version !== SETTINGS_VERSION) { settings.version = SETTINGS_VERSION; saveSettings(); }

  function setSetting(key, value) { settings[key] = value; saveSettings(); }
  // Aangepast: de schuiven zijn vrij in te stellen.
  function setCustom() { preset = 'custom'; save(KEYS.preset, 'custom'); }

  // Besturing: 'sensor' (telefoon op het board) of 'keyboard'. Standaard: sensor op touchtoestellen.
  if (settings.control !== 'sensor' && settings.control !== 'keyboard') {
    settings.control = matchMedia('(pointer: coarse)').matches ? 'sensor' : 'keyboard';
  }
  if (!settings.keys) settings.keys = { ...DEFAULT_KEYS };
  function setControl(c) { settings.control = c; saveSettings(); }
  function setKey(dir, code) {
    // Een toets hoort bij één richting: haal hem weg bij een andere richting.
    for (const d of Object.keys(settings.keys)) if (settings.keys[d] === code) settings.keys[d] = settings.keys[dir];
    settings.keys[dir] = code;
    keys.clear();
    saveSettings();
  }

  // Onrust van de sensor: standaarddeviatie van de kanteling over het laatste venster.
  const samples = [];
  function activity() {
    const now = performance.now();
    while (samples.length && now - samples[0].t > 6000) samples.shift();
    if (!sensor.receiving) return null;
    const recent = samples.filter(sm => now - sm.t <= PRESENCE.windowSeconds * 1000);
    // Chrome op Android stuurt pas een nieuw event als de hoek meer dan 0,1° verandert. Sta je rustig
    // op je board, dan komen er dus bijna geen events. Dat werd eerder als 'stil' (afgestapt) gezien: fout.
    // Nu: weinig events = we weten het niet. Alleen als er 6 s vrijwel niets binnenkomt, ligt het board echt stil.
    if (recent.length < 10) return samples.length < 6 ? 0 : null;
    const sd = key => {
      const m = recent.reduce((a, s) => a + s[key], 0) / recent.length;
      return Math.sqrt(recent.reduce((a, s) => a + (s[key] - m) ** 2, 0) / recent.length);
    };
    return Math.max(sd('g'), sd('b'));
  }

  function onOrientation(e) {
    if (e.gamma == null || e.beta == null) return;
    sensor.raw.g = e.gamma;
    sensor.raw.b = e.beta;
    samples.push({ t: performance.now(), g: e.gamma, b: e.beta });
    if (samples.length > 800) samples.shift();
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
  // Controller: houd de schermstand van het begin vast, zodat per ongeluk draaien de besturing niet omgooit.
  let heldAngle = null;
  function holdAngle() { if (heldAngle == null) heldAngle = screenAngle(); }
  // Tegelijk tussen telefoons: de telefoon ligt dan dwars op het board en volgt het scherm, net als 'Alleen hier'.
  function releaseAngle() { heldAngle = null; }
  const angleChanged = () => heldAngle != null && screenAngle() !== heldAngle;
  // Kalibreren slaan we over: een plat board geeft al 0°. Een eerdere kalibratie blijft gelden.
  function autoCalibrate() { if (sensor.receiving && !sensor.calibrated) { sensor.calibrated = true; out.lr = out.fb = 0; } }

  // Kanteling ten opzichte van de kalibratie, in graden, in schermassen.
  function tiltDegrees() {
    let x = sensor.raw.g - sensor.base.g;
    let y = sensor.raw.b - sensor.base.b;
    const angle = heldAngle ?? screenAngle();
    // Draai de sensorassen naar het coördinatenstelsel van het zichtbare scherm.
    if (angle >= 45 && angle < 135) { const t = x; x = y; y = -t; }
    else if (angle >= 225 && angle < 315) { const t = x; x = -y; y = t; }
    else if (angle >= 135 && angle < 225) { x = -x; y = -y; }
    if (settings.swapAxes) { const t = x; x = y; y = t; }
    return { x: x * (settings.invertLR ? -1 : 1), y: y * (settings.invertFB ? -1 : 1) };
  }

  // Meet hoe ver de speler kan kantelen: links, rechts, voor en achter (elk een kwart van de tijd).
  // Links/rechts en voor/achter krijgen elk een eigen maximale kantelhoek, op basis van de zwakste kant,
  // zodat je alle randen haalt. onTick krijgt { t (0..1), side, current, max } voor de huidige kant.
  const SIDES = ['left', 'right', 'forward', 'back'];
  function measureRange(onTick, seconds = INPUT.rangeMeasureSeconds) {
    return new Promise(resolve => {
      const ms = seconds * 1000;
      const t0 = performance.now();
      const m = { left: 0, right: 0, forward: 0, back: 0 };
      const timer = setInterval(() => {
        const { x, y } = tiltDegrees();
        const t = Math.min(1, (performance.now() - t0) / ms);
        const side = SIDES[Math.min(3, Math.floor(t * 4))];
        // Alleen de kant die we nu vragen telt, zodat per ongeluk wiebelen de andere kanten niet vervuilt.
        const v = { left: -x, right: x, forward: y, back: -y }[side];
        m[side] = Math.max(m[side], v);
        onTick?.({ t, side, current: side === 'left' || side === 'right' ? x : y, max: m[side], ...m });
        if (t >= 1) {
          clearInterval(timer);
          const lr = Math.min(m.left, m.right);
          const fb = Math.min(m.forward, m.back);
          const res = { ...m, ok: lr >= 4, okFB: fb >= 3, max: lr };
          if (res.ok) { res.maxTilt = tiltFor(lr); res.fullAt = Math.round(lr * INPUT.rangeUse); setSetting('maxTilt', res.maxTilt); }
          if (res.okFB) { res.maxTiltFB = tiltFor(fb); res.fullAtFB = Math.round(fb * INPUT.rangeUse); setSetting('maxTiltFB', res.maxTiltFB); }
          resolve(res);
        }
      }, 50);
    });
  }
  // Volle uitslag bij rangeUse × het gemeten bereik, rekening houdend met dode zone en gevoeligheid.
  function tiltFor(deg) {
    return Math.round(Math.max(settings.dead + 2, Math.min(45, deg * INPUT.rangeUse)));
  }

  function updateSensor(dt) {
    let { x: g, y: b } = tiltDegrees();
    // Menu's: altijd volle uitslag bij 12° en vlot, ook op Super easy met lage gevoeligheid.
    const mk = 1 - Math.pow(0.5, dt * INPUT.smoothingReferenceFps);
    menuOut.lr += (clamp1(deadzone(g, 2) / 10) - menuOut.lr) * mk;
    menuOut.fb += (clamp1(deadzone(b, 2) / 10) - menuOut.fb) * mk;
    // maxTilt = bij hoeveel graden je volle uitslag hebt (standaard 12°).
    const span = t => Math.max(1, t - settings.dead);
    g = deadzone(g, settings.dead) * settings.lrSens / span(settings.maxTilt);
    b = deadzone(b, settings.dead) * settings.fbSens / span(settings.maxTiltFB || settings.maxTilt);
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
  function read(dt, control = settings.control) {
    updateKeyboard(dt);
    if (sensor.receiving) updateSensor(dt);
    const kbActive = keys.size > 0 || Math.abs(kb.lr) > 0.01 || Math.abs(kb.fb) > 0.01;
    if (kbActive || !sensor.receiving || control === 'keyboard') return { lr: kb.lr, fb: kb.fb };
    return { lr: out.lr, fb: out.fb };
  }

  // Kanteling voor menu's (na read()).
  function readMenu(control = settings.control) {
    const kbActive = keys.size > 0 || Math.abs(kb.lr) > 0.01 || Math.abs(kb.fb) > 0.01;
    if (kbActive || !sensor.receiving || control === 'keyboard') return { lr: kb.lr, fb: kb.fb };
    return { lr: menuOut.lr, fb: menuOut.fb };
  }

  let capture = null; // wacht op een nieuwe toets voor deze richting
  const dirFor = code => Object.keys(settings.keys).find(d => settings.keys[d] === code);
  window.addEventListener('keydown', e => {
    if (capture) {
      e.preventDefault(); e.stopImmediatePropagation();
      const fn = capture; capture = null;
      fn(e.code === 'Escape' ? null : e.code);
      return;
    }
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    const k = dirFor(e.code);
    if (k) { keys.add(k); e.preventDefault(); }
  }, true);
  window.addEventListener('keyup', e => { const k = dirFor(e.code); if (k) keys.delete(k); });
  window.addEventListener('blur', () => keys.clear());

  return {
    settings, sensor,
    get preset() { return preset; },
    captureKey(fn) { capture = fn; },
    holdAngle, releaseAngle, angleChanged, readMenu,
    applyPreset, setSetting, setCustom, setControl, setKey, autoCalibrate, connectSensor, calibrate, uncalibrate, read, measureRange, tiltDegrees, activity,
    onSensorData(fn) { listeners.sensorData.push(fn); },
  };
}
