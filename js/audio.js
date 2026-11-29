// Zelfgegenereerde geluidseffecten en muziek via de Web Audio API.
// Audio start pas na een tik of toets van de gebruiker (browserbeleid).

// Twee nummers, allebei in A-mineur:
// - menu: rustig (84 bpm), zachte pads en een diepe bas. Cool, niet hyper.
// - afdaling: stoer en stuwend (100 bpm), kick, snare, gefilterde zaagtand-bas en akkoordstoten.
//   Geen snelle hoge arpeggio's meer: die maakten het zenuwachtig.
const N = { A1: 55, C2: 65.41, D2: 73.42, E2: 82.41, F1: 43.65, G1: 49, A2: 110, C3: 130.8, E3: 164.8, G3: 196, A3: 220, B3: 246.9, C4: 261.6, D4: 293.7, E4: 329.6, F3: 174.6, F4: 349.2, G4: 392 };
const TRACKS = {
  menu: {
    step: 60 / 84 / 4,
    // Akkoorden per maat: Am, Fmaj7, C, Em
    chords: [[N.A2, N.C3, N.E3, N.G3], [N.F3, N.A3, N.C4, N.E4], [N.C3, N.E3, N.G3, N.B3], [N.E3, N.G3, N.B3, N.D4]],
    roots: [N.A1, N.F1, N.C2, N.E2],
  },
  game: {
    step: 60 / 100 / 4,
    // Am, F, C, G
    chords: [[N.A3, N.C4, N.E4], [N.F3, N.A3, N.C4], [N.G3, N.C4, N.E4], [N.G3, N.B3, N.D4]],
    roots: [N.A1, N.F1, N.C2, N.G1],
    // Bas per stap van 16 (1 = grondtoon, 2 = octaaf, 0 = rust): stuwend maar niet druk.
    bass: [1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 2, 0, 1],
    // Een korte, lage melodie die om de twee maten terugkomt.
    hook: { 0: N.E4, 3: N.D4, 6: N.C4, 10: N.D4, 12: N.E4 },
  },
};

export function createAudio() {
  let ctx = null;
  let soundOn = true;
  let musicOn = true;
  let musicTimer = null;
  let track = 'menu';
  let step = 0;
  let nextNoteTime = 0;
  let musicBus = null;
  let noise = null;
  const listeners = [];
  function ready() {
    if (!soundOn) return null;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!ctx) ctx = new AC();
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
      return ctx;
    } catch { return null; }
  }

  // iPad/iPhone (ook Firefox, dat daar WebKit is): geluid gaat pas open binnen een echte tik
  // (touchend/click, niet pointerdown), met een kort stil geluidje. 'playback' laat de
  // stille modus van het apparaat het geluid niet dempen.
  let unlocked = false;
  function unlock() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
    const ac = ready();
    if (!ac || unlocked) return;
    try {
      const b = ac.createBuffer(1, 1, 22050);
      const src = ac.createBufferSource();
      src.buffer = b; src.connect(ac.destination); src.start(0);
      if (ac.state === 'running') unlocked = true;
      else ac.resume().then(() => { unlocked = ac.state === 'running'; }).catch(() => {});
    } catch {}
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

  // Muziek loopt via een eigen bus met compressor, zodat hij onder de effecten blijft.
  function bus() {
    if (!musicBus) {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -20; comp.ratio.value = 4;
      musicBus = ctx.createGain(); musicBus.gain.value = 0.9;
      musicBus.connect(comp); comp.connect(ctx.destination);
      const len = ctx.sampleRate * 0.5;
      noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    return musicBus;
  }

  function env(g, t, vol, attack, len) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  }

  function voice(freq, t, { wave = 'sawtooth', vol = 0.02, attack = 0.01, len = 0.2, cutoff = 1200, q = 1, detune = 0 }) {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = wave; o.frequency.value = freq; o.detune.value = detune;
    f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = q;
    env(g, t, vol, attack, len);
    o.connect(f); f.connect(g); g.connect(bus());
    o.start(t); o.stop(t + len + 0.05);
  }

  function kick(t, vol = 0.22) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    env(g, t, vol, 0.004, 0.28);
    o.connect(g); g.connect(bus()); o.start(t); o.stop(t + 0.3);
  }

  function hit(t, { vol = 0.05, len = 0.12, type = 'bandpass', freq = 1800, q = 0.8 }) {
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
    env(g, t, vol, 0.002, len);
    src.connect(f); f.connect(g); g.connect(bus()); src.start(t); src.stop(t + len + 0.02);
  }

  function playStep(i, t) {
    const T = TRACKS[track];
    const s16 = i % 16, bar = Math.floor(i / 16) % 4;
    const chord = T.chords[bar], root = T.roots[bar];
    if (track === 'menu') {
      // Lange pad per maat, langzaam open filter; bas op tel 1 en 3; heel zachte hi-hat.
      if (s16 === 0) chord.forEach((f, k) => voice(f, t, { vol: 0.012, attack: 0.6, len: T.step * 16 + 0.4, cutoff: 900, detune: k % 2 ? 7 : -7 }));
      if (s16 === 0 || s16 === 8) voice(root, t, { wave: 'triangle', vol: 0.06, attack: 0.02, len: T.step * 7, cutoff: 400 });
      if (s16 % 4 === 2) hit(t, { vol: 0.012, len: 0.05, type: 'highpass', freq: 7000 });
      if (bar % 2 === 1 && (s16 === 4 || s16 === 10)) voice(chord[3] * 2, t, { wave: 'triangle', vol: 0.014, attack: 0.02, len: 0.9, cutoff: 3000 });
      return;
    }
    // Afdaling
    if (s16 % 4 === 0) kick(t, s16 === 0 ? 0.24 : 0.19);
    // Snare op 2 en 4: warm en kort, geen scherpe tikken meer.
    if (s16 === 4 || s16 === 12) hit(t, { vol: 0.05, len: 0.18, freq: 1100, q: 0.5 });
    const b = T.bass[s16];
    if (b) voice(root * b, t, { wave: 'sawtooth', vol: 0.05, attack: 0.005, len: T.step * 1.6, cutoff: 520, q: 4 });
    // Akkoordstoten op de 'en' van tel 2 en 4.
    if (s16 === 6 || s16 === 14) chord.forEach((f, k) => voice(f, t, { vol: 0.011, attack: 0.01, len: 0.32, cutoff: 1600, detune: k % 2 ? 6 : -6 }));
    // Hook om de twee maten, laag en rond.
    if (bar % 2 === 1 && T.hook[s16]) voice(T.hook[s16], t, { wave: 'square', vol: 0.012, attack: 0.02, len: 0.4, cutoff: 1400 });
  }

  // Noten worden vooruit ingepland op de audioklok, zodat de maat niet verloopt.
  function schedule() {
    if (!musicOn || !soundOn || !ctx || ctx.state !== 'running') return;
    // Stond de klok stil (pagina zonder tik, tab op de achtergrond)? Niet alles tegelijk inhalen.
    if (nextNoteTime < ctx.currentTime - 0.1) nextNoteTime = ctx.currentTime + 0.05;
    while (nextNoteTime < ctx.currentTime + 0.25) {
      playStep(step, nextNoteTime);
      step++;
      nextNoteTime += TRACKS[track].step;
    }
  }

  // Start een nummer ('menu' of 'game'). Draait hetzelfde nummer al, dan loopt het gewoon door.
  function startMusic(which = 'game') {
    if (musicTimer && which === track) return;
    track = which;
    stopMusicTimer();
    if (!musicOn || !soundOn) return;
    const ac = ready();
    if (!ac) return;
    bus();
    musicBus.gain.cancelScheduledValues(ac.currentTime);
    musicBus.gain.setValueAtTime(0.0001, ac.currentTime);
    musicBus.gain.exponentialRampToValueAtTime(0.9, ac.currentTime + 0.8);
    step = 0;
    nextNoteTime = ac.currentTime + 0.08;
    musicTimer = setInterval(schedule, 50);
  }

  function stopMusicTimer() { if (musicTimer) { clearInterval(musicTimer); musicTimer = null; } }

  function stopMusic() {
    stopMusicTimer();
    // Lopende noten zacht laten uitsterven; effecten blijven werken.
    if (ctx && musicBus) {
      const t = ctx.currentTime;
      musicBus.gain.cancelScheduledValues(t);
      musicBus.gain.setValueAtTime(Math.max(0.0001, musicBus.gain.value), t);
      musicBus.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    }
  }

  function notify() { for (const fn of listeners) fn({ soundOn, musicOn }); }

  function setMusic(on) {
    musicOn = !!on;
    if (musicOn && soundOn) { const w = track; stopMusicTimer(); startMusic(w); } else stopMusic();
    notify();
  }

  function setSound(on) {
    soundOn = !!on;
    if (!soundOn) stopMusic(); else if (musicOn) { const w = track; stopMusicTimer(); startMusic(w); }
    notify();
  }

  return {
    get soundOn() { return soundOn; },
    get musicOn() { return musicOn; },
    get playing() { return !!musicTimer; },
    get track() { return track; },
    get running() { return !!ctx && ctx.state === 'running'; },
    ready, unlock, tone, startMusic, stopMusic, setMusic, setSound,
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
