// Zelfgegenereerde geluidseffecten en muziek via de Web Audio API.
// Audio start pas na een tik of toets van de gebruiker (browserbeleid).

const MELODY = [659, 0, 784, 988, 784, 659, 523, 0, 587, 0, 698, 880, 698, 587, 494, 0, 523, 659, 784, 659, 523, 392, 440, 0, 494, 587, 740, 587, 494, 370, 392, 0];
const STEP_SECONDS = 0.135;

export function createAudio() {
  let ctx = null;
  let soundOn = true;
  let musicOn = true;
  let musicTimer = null;
  let step = 0;
  let nextNoteTime = 0;
  const listeners = [];

  function ready() {
    if (!soundOn) return null;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!ctx) ctx = new AC();
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    } catch { return null; }
  }

  function tone(freq, duration = 0.12, wave = 'sine', volume = 0.055, delay = 0) {
    const ac = ready();
    if (!ac) return;
    const t = ac.currentTime + delay;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = wave;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(volume, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    o.connect(g); g.connect(ac.destination);
    o.start(t); o.stop(t + duration + 0.025);
  }

  function note(freq, t, wave, vol, len) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = wave; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + len + 0.015);
  }

  // Noten worden vooruit ingepland op de audioklok, zodat de maat niet verloopt.
  function schedule() {
    if (!musicOn || !soundOn || !ctx || ctx.state !== 'running') return;
    while (nextNoteTime < ctx.currentTime + 0.25) {
      const f = MELODY[step % MELODY.length];
      if (f) {
        note(f, nextNoteTime, 'square', 0.018, 0.105);
        if (step % 4 === 0) note(110, nextNoteTime, 'triangle', 0.012, 0.08);
      }
      step++;
      nextNoteTime += STEP_SECONDS;
    }
  }

  function startMusic() {
    stopMusicTimer();
    if (!musicOn || !soundOn) return;
    const ac = ready();
    if (!ac) return;
    step = 0;
    nextNoteTime = ac.currentTime + 0.05;
    musicTimer = setInterval(schedule, 60);
  }

  function stopMusicTimer() { if (musicTimer) { clearInterval(musicTimer); musicTimer = null; } }

  function stopMusic() {
    stopMusicTimer();
    try { if (ctx && ctx.state === 'running') ctx.suspend(); } catch { /* */ }
  }

  function notify() { for (const fn of listeners) fn({ soundOn, musicOn }); }

  function setMusic(on) {
    musicOn = !!on;
    if (musicOn && soundOn) startMusic(); else stopMusicTimer();
    notify();
  }

  function setSound(on) {
    soundOn = !!on;
    if (!soundOn) stopMusicTimer(); else if (musicOn) startMusic();
    notify();
  }

  return {
    get soundOn() { return soundOn; },
    get musicOn() { return musicOn; },
    ready, tone, startMusic, stopMusic, setMusic, setSound,
    onChange(fn) { listeners.push(fn); },
    gate(good) {
      if (!soundOn) return;
      if (good) { tone(660, 0.12, 'triangle', 0.07); tone(880, 0.18, 'triangle', 0.06, 0.10); }
      else tone(180, 0.20, 'sawtooth', 0.035);
    },
    perfect() {
      if (!soundOn) return;
      tone(784, 0.10, 'triangle', 0.07); tone(988, 0.10, 'triangle', 0.065, 0.08); tone(1319, 0.22, 'triangle', 0.06, 0.16);
    },
    record() { tone(523, 0.14, 'triangle', 0.06); tone(659, 0.14, 'triangle', 0.06, 0.14); tone(784, 0.14, 'triangle', 0.06, 0.28); tone(1047, 0.4, 'triangle', 0.065, 0.42); },
    start() { tone(392, 0.12, 'triangle', 0.045); tone(523, 0.16, 'triangle', 0.05, 0.13); tone(659, 0.20, 'triangle', 0.055, 0.29); },
    finish() { tone(523, 0.18, 'triangle', 0.05); tone(392, 0.28, 'triangle', 0.05, 0.2); },
  };
}
