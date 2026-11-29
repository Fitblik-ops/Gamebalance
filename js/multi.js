// 'Tegelijk': 2 tot 4 spelers, elk met een eigen telefoon op een eigen board, op één tv.
// Elke speler krijgt een eigen piste in een raster. Iedereen rijdt hetzelfde parcours (zelfde zaadje),
// met een eigen niveau en eigen hulp. Je vergelijkt op score.
// Speler 1 is de telefoon die de tv al bedient; spelers 2 t/m 4 scannen dezelfde code.
import { createGame, seededRng } from './game.js';
import { createKitchen, INGREDIENTS, BONUS } from './kitchen.js';
import { PLAYERS, NET, PRESENCE } from './config.js';

const LEVELS = ['supereasy', 'easy', 'normal', 'pro'];

export function createMulti(d) {
  const { $, getLink, loadWorld, audio, emojiFor, show, activeScreen } = d;
  const extras = {}; // plek (2..4) → { level, ready, tilt, lastAt }
  const cells = [...document.querySelectorAll('#mpGrid .mp-cell')];
  const worlds = []; // per vak één wereld; worden hergebruikt (WebGL-contexten niet weggooien)
  let race = null;   // { seed, recipe, players: [...], phase }
  let countdownTimer = null;
  let resultTimer = null;

  const color = slot => PLAYERS.css[slot - 1];
  const link = () => getLink();
  const slots = () => [1, ...Object.keys(extras).map(Number).sort()].filter(s => s === 1 || extras[s]);
  const readySlots = () => slots().filter(s => s === 1 || extras[s].ready);
  const SCREENS = ['lobby', 'multiScreen', 'multiResult'];
  const active = () => SCREENS.includes(activeScreen());

  function sendAll(msg) { for (const s of slots()) link()?.sendTo(s, msg); }
  function setState(state) { if (race) race.phase = state; sendAll({ type: 'state', state }); }

  // ---------- Koppelen ----------
  function onExtra(ev) {
    if (ev.type === 'join') {
      extras[ev.slot] = { level: 'easy', ready: false, tilt: { lr: 0, fb: 0 }, lastAt: Date.now() };
      link()?.sendTo(ev.slot, { type: 'player', slot: ev.slot, color: color(ev.slot) });
      link()?.sendTo(ev.slot, { type: 'state', state: race?.phase === 'running' ? 'running' : 'idle' });
      d.onJoin?.(ev.slot);
      renderLobby();
      return;
    }
    if (ev.type === 'leave') {
      delete extras[ev.slot];
      const p = race?.players.find(q => q.slot === ev.slot);
      if (p) { p.offline = true; p.cell.classList.add('offline'); }
      renderLobby();
      return;
    }
    const p = extras[ev.slot];
    if (!p) return;
    p.lastAt = Date.now();
    const m = ev.data;
    switch (m.type) {
      case 'tilt': p.tilt = { lr: Number(m.lr) || 0, fb: Number(m.fb) || 0 }; p.tiltAt = performance.now(); break;
      case 'sensor': case 'calibrated': case 'rangeDone': if (!p.ready) { p.ready = true; renderLobby(); } break;
      case 'level': if (LEVELS.includes(m.level)) p.level = m.level; break;
      case 'disconnect': link()?.dropExtra(ev.slot); break;
      default: command(ev.slot, m.type);
    }
  }

  // Knoppen op een telefoon: starten, pauzeren, verder.
  function command(slot, type) {
    if (!active()) return false;
    if (type === 'start' || type === 'restart') {
      if (activeScreen() === 'lobby' || activeScreen() === 'multiResult') { if (readySlots().length >= 2) startRace(); return true; }
    }
    if (type === 'pause' && race?.phase === 'running') { pause(); return true; }
    if (type === 'resume' && race?.phase === 'paused') { resume(); return true; }
    if (type === 'menu' && slot === 1) { d.toMenu(); return true; }
    return true;
  }

  // ---------- Lobby ----------
  function openLobby() {
    clearTimers();
    stopRace();
    renderLobby();
    const qr = $('lobbyQr');
    qr.innerHTML = '';
    const url = d.pairUrl();
    if (url && window.QRCode) {
      try { new window.QRCode(qr, { text: url, width: 200, height: 200, colorDark: '#07182b', colorLight: '#ffffff', correctLevel: window.QRCode.CorrectLevel?.M ?? 0 }); } catch { /* */ }
    }
    $('lobbyCode').textContent = d.pairCode();
    show('lobby');
    sendAll({ type: 'state', state: 'idle' });
    link()?.sendTo(1, { type: 'player', slot: 1, color: color(1) });
  }
  function renderLobby() {
    const el = $('lobbySlots');
    if (!el) return;
    el.innerHTML = [1, 2, 3, 4].map(s => {
      const on = s === 1 || !!extras[s];
      const ready = s === 1 || extras[s]?.ready;
      return `<div class="lobby-slot${on ? ' on' : ''}" style="--pc:${color(s)}"><span class="pd">${on ? s : '📱'}</span><span>${on ? (ready ? '✓' : '…') : ''}</span></div>`;
    }).join('');
  }

  // ---------- Afdaling ----------
  function levelOf(slot) { return slot === 1 ? d.p1Level() : (extras[slot]?.level || 'easy'); }
  function tiltOf(slot) {
    if (slot === 1) return d.p1Tilt();
    const p = extras[slot];
    if (!p || performance.now() - (p.tiltAt || 0) > 600) return { lr: 0, fb: 0 };
    return p.tilt;
  }

  async function startRace() {
    clearTimers();
    const list = readySlots().slice(0, PLAYERS.max);
    if (list.length < 2) return;
    const mod = await loadWorld();
    if (!mod) return;
    const seed = (Math.random() * 2 ** 31) >>> 0;
    const recipe = d.recipe();
    const grid = $('mpGrid');
    grid.className = 'mp-grid n' + list.length;
    cells.forEach((c, i) => { c.hidden = i >= list.length; c.classList.remove('offline'); });
    const players = list.map((slot, i) => {
      const cell = cells[i];
      cell.style.setProperty('--pc', color(slot));
      cell.querySelector('.mp-tag').textContent = String(slot);
      if (!worlds[i]) worlds[i] = mod.createWorld(cell.querySelector('canvas'), { lite: true });
      const game = createGame(seededRng(seed));
      const lvl = levelOf(slot);
      game.state.skill = lvl === 'supereasy' ? 'easy' : lvl;
      const kitchen = createKitchen(recipe, seededRng(seed ^ 0x5bd1e995));
      game.setItemProvider(kitchen.nextItem);
      game.reset(1);
      game.state.easy = lvl === 'supereasy';
      return { slot, cell, world: worlds[i], game, kitchen, offline: false };
    });
    race = { seed, recipe, players, phase: 'countdown' };
    players.forEach(renderCell);
    $('mpDish').textContent = recipe.emoji + ' ' + recipe.name;
    $('mpTime').textContent = String(Math.ceil(players[0].game.state.time));
    $('multiScreen').classList.remove('paused');
    show('multiScreen');
    requestAnimationFrame(() => worlds.forEach(w => w?.resize()));
    audio.ready();
    countdown(() => {
      for (const p of players) { p.game.start(1); p.game.state.easy = levelOf(p.slot) === 'supereasy'; }
      audio.start();
      if (audio.musicOn && audio.soundOn) audio.startMusic('game');
      setState('running');
    });
  }

  function countdown(then) {
    clearTimeout(countdownTimer);
    setState('countdown');
    const el = $('mpCountdown');
    let left = PRESENCE.countdownSeconds;
    const tick = () => {
      if (left <= 0) { el.classList.remove('show'); then(); return; }
      el.textContent = String(left);
      el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
      audio.tone(440, 0.12, 'triangle', 0.05);
      left--;
      countdownTimer = setTimeout(tick, 1000);
    };
    tick();
  }

  function pause() {
    if (!race) return;
    for (const p of race.players) p.game.state.running = false;
    $('multiScreen').classList.add('paused');
    audio.stopMusic();
    setState('paused');
  }
  function resume() {
    if (!race || race.phase !== 'paused') return;
    $('multiScreen').classList.remove('paused');
    countdown(() => {
      for (const p of race.players) if (!p.game.state.finished) p.game.state.running = true;
      if (audio.musicOn && audio.soundOn) audio.startMusic('game');
      setState('running');
    });
  }

  function renderCell(p) {
    p.cell.querySelector('.mp-score').textContent = p.game.state.score.toLocaleString('nl-NL');
    const prog = p.kitchen.progress();
    p.cell.querySelector('.mp-items').innerHTML = Object.entries(p.kitchen.recipe.needs)
      .map(([k, n]) => `<span class="${prog.have[k] >= n ? 'full' : ''}">${INGREDIENTS[k].emoji}${Math.min(prog.have[k], n)}/${n}</span>`).join(' ');
  }
  function toast(p, text, miss) {
    const t = p.cell.querySelector('.mp-toast');
    t.textContent = text;
    t.classList.toggle('miss', !!miss);
    t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
  }

  // Elke frame: alle spelers een stap verder en alle vakken tekenen.
  function frame(dt, now) {
    // Telefoons die te lang niets sturen laten we los.
    for (const s of Object.keys(extras).map(Number)) {
      if (Date.now() - extras[s].lastAt > NET.heartbeatTimeoutMs) link()?.dropExtra(s);
    }
    if (activeScreen() !== 'multiScreen' || !race) return;
    let finished = 0;
    const steps = [];
    for (const p of race.players) {
      for (const ev of p.game.step(dt, tiltOf(p.slot))) {
        if (ev.type === 'gate') {
          let extra = '';
          if (ev.hit) {
            const res = p.kitchen.collect(ev.item);
            if (res?.bonus) { ev.points += p.game.addBonus(BONUS.points); extra = ' ⭐'; }
            else if (res?.item) extra = ' ' + INGREDIENTS[res.item].emoji;
            if (res?.justCooked) extra = ' ' + p.kitchen.recipe.emoji + '✓';
          }
          toast(p, ev.hit ? '+' + ev.points + (ev.speedBonus > 1 ? ' ⚡' : '') + extra : '✗', !ev.hit);
          audio.gate(ev.hit);
          renderCell(p);
        }
      }
      if (p.game.state.finished) finished++;
    }
    // Tegenstanders rijden als lichte geest op jouw piste mee: wie verder is, rijdt voor je uit.
    // Botsen kan niet; zo zie je wie sneller gaat en kun je elkaar inhalen.
    for (const p of race.players) {
      const me = p.game.state;
      // Staat een tegenstander precies op jouw plek, dan laten we hem weg (anders zie je jezelf dubbel).
      const ghosts = race.players.filter(q => q !== p && (Math.abs(q.game.state.distance - me.distance) > 0.8 || Math.abs(q.game.state.boardX - me.boardX) > 0.6)).map(q => ({
        x: q.game.state.boardX, z: 3 - (q.game.state.distance - me.distance), edge: q.game.state.edge,
        color: PLAYERS.colors[q.slot - 1], label: String(q.slot),
      }));
      p.world.render(me, dt, now, emojiFor, ghosts);
    }
    renderStandings(now);
    $('mpTime').textContent = String(Math.ceil(race.players[0].game.state.time));
    if (finished === race.players.length && race.phase === 'running') {
      setState('finished');
      sendAll({ type: 'finished' });
      audio.stopMusic();
      audio.finish();
      resultTimer = setTimeout(showResult, 1500);
    }
  }

  // Live tussenstand op score: een plek per vak, en de volgorde naast de klok.
  let standAt = 0;
  function renderStandings(now) {
    if (now - standAt < 250) return;
    standAt = now;
    const ranked = [...race.players].sort((a, b) => b.game.state.score - a.game.state.score);
    const place = new Map();
    ranked.forEach((p, i) => place.set(p, i > 0 && p.game.state.score === ranked[i - 1].game.state.score ? place.get(ranked[i - 1]) : i));
    for (const p of race.players) {
      const v = Math.round(p.game.state.speed);
      const sp = p.cell.querySelector('.mp-speed');
      sp.textContent = v + ' km/u';
      sp.dataset.band = v >= 85 ? 'max' : v >= 65 ? 'fast' : v >= 45 ? 'mid' : 'slow';
      const r = place.get(p);
      const el = p.cell.querySelector('.mp-rank');
      const txt = (r + 1) + 'e';
      if (el.textContent !== txt) { el.textContent = txt; el.className = 'mp-rank r' + (r + 1); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
    }
    const html = `<b>${race.recipe.emoji}</b>` + ranked.map(p => `<i style="--pc:${color(p.slot)}">${p.slot}</i>`).join('');
    const st = $('mpStand');
    if (st.innerHTML !== html) st.innerHTML = html;
  }

  function showResult() {
    if (!race) return;
    const ranked = [...race.players].sort((a, b) => b.game.state.score - a.game.state.score);
    const medals = ['🥇', '🥈', '🥉', ''];
    $('mrDish').textContent = race.recipe.emoji;
    $('mrRows').innerHTML = ranked.map((p, i) => {
      const s = p.game.state;
      const cooked = p.kitchen.cooked ? ' ' + race.recipe.emoji + '✓' : '';
      return `<div class="match-row${i === 0 ? ' win' : ''}" style="--pc:${color(p.slot)}"><span class="pd">${p.slot}</span><span class="pn">${medals[i]} Speler ${p.slot}${cooked}<small>${s.hits}/${s.hits + s.misses} gepakt</small></span><span class="ps">${s.score.toLocaleString('nl-NL')}</span></div>`;
    }).join('');
    show('multiResult');
  }

  function stopRace() {
    clearTimers();
    if (race) for (const p of race.players) p.game.state.running = false;
    race = null;
    $('multiScreen').classList.remove('paused');
    audio.stopMusic();
  }
  function clearTimers() { clearTimeout(countdownTimer); clearTimeout(resultTimer); }

  // Ringen voor de schermen van 'Tegelijk'.
  function ringSpec(scr) {
    if (scr === 'lobby') {
      const n = readySlots().length;
      return { key: 'lobby', items: [
        { id: 'go', icon: '▶', label: 'Start', locked: n < 2, action: n >= 2 ? startRace : null },
        { id: 'back', icon: '↩', label: 'Terug', action: d.toMenu },
      ], back: d.toMenu };
    }
    if (scr === 'multiScreen' && race?.phase === 'paused') {
      return { key: 'multiPause', items: [
        { id: 'resume', icon: '▶', label: 'Verder', action: resume },
        { id: 'stop', icon: '■', label: 'Stoppen', action: openLobby },
      ] };
    }
    if (scr === 'multiResult') {
      return { key: 'multiResult', items: [
        { id: 'again', icon: '↻', label: 'Nog een keer', action: startRace },
        { id: 'players', icon: '👥', label: 'Spelers', action: openLobby },
        { id: 'menu', icon: '☰', label: 'Menu', action: d.toMenu },
      ], back: openLobby };
    }
    return null;
  }

  function reset() {
    stopRace();
    for (const s of Object.keys(extras)) delete extras[s];
  }

  return {
    onExtra, command, openLobby, startRace, frame, ringSpec, reset, stop: stopRace, active,
    get playerCount() { return slots().length; },
    get race() { return race; },
    get extras() { return extras; },
  };
}
