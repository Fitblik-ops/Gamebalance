// Kleine wrapper rond localStorage: werkt ook als opslag geblokkeerd is (privévenster).
// De sleutelnamen zijn gelijk aan de oude versie, zodat bestaande instellingen behouden blijven.
export const KEYS = {
  settings: 'balanceBoardSettings',
  preset: 'balanceBoardPreset',
  calibration: 'balanceBoardCalibration',
};

export function load(key, fallback = null) {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch { return fallback; }
}

export function loadRaw(key, fallback = null) {
  try { const v = localStorage.getItem(key); return v == null ? fallback : v; } catch { return fallback; }
}

export function save(key, value) {
  try { localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value)); } catch { /* opslag niet beschikbaar */ }
}
