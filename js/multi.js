// 'Tegelijk': 2 tot 4 spelers, elk met een eigen telefoon op een eigen board, op één tv.
// Elke speler krijgt een eigen piste in een raster. Iedereen rijdt hetzelfde parcours (zelfde zaadje),
// met een eigen niveau en eigen hulp. Je vergelijkt op score.
// Speler 1 is de telefoon die de tv al bedient; spelers 2 t/m 4 scannen dezelfde code.
//
// Zonder tv ('Alleen hier'): de telefoon die de lobby opent is speler 1 (host), de andere telefoons
// vullen de code in. Elke telefoon rekent alleen zijn eigen speler uit en stuurt ~15 keer per seconde
// een momentopname; de anderen zie je als 'proxy' die tussen twee momentopnamen doorrijdt.
//
// Race (boardercross): iedereen rijdt dezelfde baan, ieder in een eigen vak, maar het is één race:
// de anderen rijden als echte rijders op jouw baan mee en je kunt elkaar opzij duwen.
// Op de tv rekent de tv alle spelers uit, dus ook het contact tussen hen. Zonder tv rekent elke telefoon
// alleen het effect op de eigen rijder uit (met de laatst bekende plek van de ander); de ander doet
// hetzelfde aan zijn kant. Daardoor kan een duw tussen telefoons ~0,1 s verschoven aankomen.
import { createGame, seededRng } from './game.js';
import { createKitchen, INGREDIENTS, BONUS, RECIPES } from './kitchen.js';
import { createRace, courseById, resolveContact, ahead, formatTime, airHeight } from './race.js';
import { PLAYERS, NET, PRESENCE, SPEED, GAME, RACE, RIDERS } from './config.js';

const LEVELS = ['supereasy', 'easy', 'normal', 'pro'];
// Naam van een speler: kort en zonder HTML-tekens (hij komt in de lobby, de uitslag en boven de rijder).
export const cleanName = n => String(n || '').replace(/[<>&"'`]/g, '').trim().slice(0, 12);

export function createMulti(d) {
  const { $, getLink, loadWorld, audio, emojiFor, show, activeScreen } = d;
  // 'tv' = raster op de tv, 'host' = deze telefoon is speler 1 zonder tv, 'guest' = andere telefoon zonder tv.
  const mode = () => d.mode();
  const local = () => mode() !== 'tv';
  let mySlot = 1;          // eigen plek op een telefoon zonder tv
  let guestLobby = [];     // lobby zoals de host hem stuurt (alleen op een gast)
  const SNAP_HZ = 15;
  let snapAccum = 0;
  let pendingToasts = [];  // eigen poortjes sinds de vorige momentopname
  let ownDoneAt = 0;
  const extras = {}; // plek (2..4) → { level, ready, tilt, lastAt }
  const cells = [...document.querySelectorAll('#mpGrid .mp-cell')];
  const worlds = []; // per vak één wereld; worden hergebruikt (WebGL-contexten niet weggooien)
  let race = null;   // { seed, recipe, players: [...], phase }
  let countdownTimer = null;
  let resultTimer = null;

  const color = slot => PLAYERS.css[slot - 1];
  const link = () => getLink();
  const slots = () => [1, ...Object.keys(extras).map(Number).sort()].filter(s => s === 1 || extras[s]);
  const readySlots = () => mode() === 'guest' ? guestLobby.filter(p => p.ready).map(p => p.slot) : slots().filter(s => s === 1 || extras[s].ready);
  const SCREENS = ['lobby', 'multiScreen', 'multiResult'];
  const active = () => SCREENS.includes(activeScreen());

  function sendAll(msg) { for (const s of slots()) link()?.sendTo(s, msg); }
  // Op de tv volgen de telefoons de stand; zonder tv houdt elke telefoon zijn eigen stand bij.
  function setState(state) { if (race) race.phase = state; if (!local()) sendAll({ type: 'state', state }); }

  // ---------- Koppelen ----------
  function onExtra(ev) {
    if (ev.type === 'join') {
      extras[ev.slot] = { level: 'easy', ready: false, tilt: { lr: 0, fb: 0 }, lastAt: Date.now() };
      link()?.sendTo(ev.slot, { type: 'player', slot: ev.slot, color: color(ev.slot), local: local() || undefined });
      if (!local()) link()?.sendTo(ev.slot, { type: 'state', state: race?.phase === 'running' ? 'running' : 'idle' });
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
      case 'name': p.name = cleanName(m.name); renderLobby(); break;
      case 'rider': p.rider = String(m.rider || '').slice(0, 16); renderLobby(); break;
      case 'disconnect': link()?.dropExtra(ev.slot); break;
      case 'snap':
        // Host: momentopname van een gast verwerken en doorgeven aan de andere gasten.
        applySnap(ev.slot, m);
        for (const s of slots()) if (s !== 1 && s !== ev.slot) link()?.sendTo(s, { ...m, slot: ev.slot });
        break;
      default: command(ev.slot, m.type);
    }
  }

  // Knoppen op een telefoon: starten, pauzeren, verder.
  function command(slot, type) {
    if (!active()) return false;
    if (mode() === 'guest') { if (type === 'start' || type === 'restart') link()?.send({ type: 'start' }); return true; }
    if (type === 'start' || type === 'restart') {
      if (activeScreen() === 'lobby' || activeScreen() === 'multiResult') { if (readySlots().length >= 2) startRace(); return true; }
    }
    if (type === 'pause' && race?.phase === 'running') { pause(); return true; }
    if (type === 'resume' && race?.phase === 'paused') { resume(); return true; }
    if (type === 'menu' && slot === 1) { d.toMenu(); return true; }
    return true;
  }

  // ---------- Lobby ----------
  function renderLobbyTitle() {
    const c = d.raceCourse?.();
    $('lobbyTitle').textContent = c ? `🏁 ${c.name} · Tegelijk` : '👥 Tegelijk';
  }
  function openLobby() {
    clearTimers();
    stopRace();
    renderLobbyTitle();
    renderLobby();
    const qr = $('lobbyQr');
    qr.innerHTML = '';
    const url = d.pairUrl();
    if (url && window.QRCode) {
      try { new window.QRCode(qr, { text: url, width: 200, height: 200, colorDark: '#07182b', colorLight: '#ffffff', correctLevel: window.QRCode.CorrectLevel?.M ?? 0 }); } catch { /* */ }
    }
    $('lobbyCode').textContent = d.pairCode();
    show('lobby');
    if (local()) { sendLobby(true); return; }
    sendAll({ type: 'state', state: 'idle' });
    link()?.sendTo(1, { type: 'player', slot: 1, color: color(1) });
  }
  // Zonder tv: de host vertelt de gasten wie er in de lobby staan (open = ook naar de lobby gaan).
  const lobbyList = () => slots().map(s => ({ slot: s, ready: s === 1 || !!extras[s]?.ready, name: nameOf(s), rider: riderOf(s) }));
  // Rijder per plek (kok als niets bekend).
  function riderOf(slot) {
    let r = '';
    if (mode() === 'guest') r = guestLobby.find(p => p.slot === slot)?.rider || '';
    else if (slot === 1) r = d.p1Rider?.() || '';
    else r = extras[slot]?.rider || '';
    return RIDERS.some(x => x.id === r) ? r : 'chef';
  }
  const riderIcon = slot => RIDERS.find(x => x.id === riderOf(slot))?.icon || '';
  // Naam per plek; zonder naam 'Speler 2' enzovoort.
  function nameOf(slot) {
    let n = '';
    if (mode() === 'guest') n = guestLobby.find(p => p.slot === slot)?.name || '';
    else if (slot === 1) n = d.p1Name?.() || '';
    else n = extras[slot]?.name || '';
    return cleanName(n) || 'Speler ' + slot;
  }
  function sendLobby(open) { if (mode() === 'host') sendAll({ type: 'lobby', players: lobbyList(), open: !!open }); }
  function renderLobby() {
    const el = $('lobbySlots');
    if (!el) return;
    const list = mode() === 'guest' ? guestLobby : lobbyList();
    el.innerHTML = [1, 2, 3, 4].map(s => {
      const p = list.find(q => q.slot === s);
      const on = !!p, ready = !!p?.ready;
      const me = local() && s === mySlot ? ' me' : '';
      return `<div class="lobby-slot${on ? ' on' : ''}${me}" style="--pc:${color(s)}"><span class="pd">${on ? s : '📱'}</span><span>${on ? (ready ? '✓ ' : '… ') + riderIcon(s) + ' ' + nameOf(s) : ''}</span></div>`;
    }).join('');
    if (mode() === 'host') sendLobby(false);
  }

  // ---------- Gast (telefoon zonder tv) ----------
  function setSlot(slot) { mySlot = slot; }
  function joinAsGuest() { if (activeScreen() !== 'multiScreen') openGuestLobby(); }
  function openGuestLobby() {
    clearTimers();
    stopRace();
    $('lobbyQr').innerHTML = '';
    const url = d.pairUrl();
    if (url && window.QRCode) {
      try { new window.QRCode($('lobbyQr'), { text: url, width: 200, height: 200, colorDark: '#07182b', colorLight: '#ffffff', correctLevel: window.QRCode.CorrectLevel?.M ?? 0 }); } catch { /* */ }
    }
    $('lobbyCode').textContent = d.pairCode();
    $('lobbyTitle').textContent = '👥 Tegelijk';
    renderLobby();
    show('lobby');
  }
  // Berichten van de host op een gast.
  function onPeer(m) {
    if (m.type === 'lobby') {
      guestLobby = Array.isArray(m.players) ? m.players.map(p => ({ slot: Number(p.slot), ready: !!p.ready, name: cleanName(p.name), rider: String(p.rider || '') })) : [];
      if (m.open && !['lobby', 'controllerScreen'].includes(activeScreen())) openGuestLobby(); else renderLobby();
      return;
    }
    if (m.type === 'race') {
      const recipe = RECIPES.find(r => r.id === m.recipeId) || RECIPES[0];
      const list = (Array.isArray(m.slots) ? m.slots : []).map(Number).filter(s => s >= 1 && s <= PLAYERS.max);
      const course = m.course ? courseById(String(m.course)) : null;
      if (list.includes(mySlot)) beginRace(Number(m.seed) >>> 0, recipe, list, course);
      return;
    }
    if (m.type === 'snap') applySnap(Number(m.slot), m);
  }

  // ---------- Afdaling ----------
  function levelOf(slot) { if (local()) return d.p1Level(); return slot === 1 ? d.p1Level() : (extras[slot]?.level || 'easy'); }
  function tiltOf(slot) {
    if (local()) return slot === mySlot ? d.localTilt() : { lr: 0, fb: 0 };
    if (slot === 1) return d.p1Tilt();
    const p = extras[slot];
    if (!p || performance.now() - (p.tiltAt || 0) > 600) return { lr: 0, fb: 0 };
    return p.tilt;
  }

  function startRace() {
    if (mode() === 'guest') { link()?.send({ type: 'start' }); return; }
    clearTimers();
    const list = readySlots().slice(0, PLAYERS.max);
    if (list.length < 2) return;
    const seed = (Math.random() * 2 ** 31) >>> 0;
    const recipe = d.recipe();
    const course = d.raceCourse?.() || null;
    if (local()) sendAll({ type: 'race', seed, recipeId: recipe.id, slots: list, course: course?.id });
    return beginRace(seed, recipe, list, course);
  }

  // Een speler die op een andere telefoon rijdt: alleen wat je nodig hebt om hem te tekenen.
  function makeRaceProxy(course, lane, slot) {
    const game = createRace(course, { cpu: 0, lane, id: slot });
    const st = game.state;
    game.start = () => { st.running = true; };
    // Tussen twee momentopnamen rijdt hij door met zijn laatste snelheid en richting.
    game.step = dt => {
      if (!st.running) return [];
      st.distance += st.speed * SPEED.worldScale * dt;
      st.boardX += (st.vx || 0) * dt * 0.5;
      st.bumpCd = Math.max(0, (st.bumpCd || 0) - dt);
      if (st.air > 0) { st.airT += dt; if (st.airT >= st.air) st.air = st.airT = 0; }
      return [];
    };
    return { game, kitchen: null };
  }
  function makeProxy(recipe) {
    const have = Object.fromEntries(Object.keys(recipe.needs).map(k => [k, 0]));
    const state = { boardX: 0, distance: 0, edge: 0, lean: 0, pitch: 0, roll: 0, carve: 0, speed: SPEED.start, gates: [], window: 1,
      score: 0, hits: 0, misses: 0, time: GAME.runSeconds, running: false, finished: false };
    const game = {
      state,
      start() { state.running = true; },
      // Tussen twee momentopnamen rijdt hij gewoon door met zijn laatste snelheid.
      step(dt) {
        if (!state.running) return [];
        const move = state.speed * SPEED.worldScale * dt;
        state.distance += move;
        for (const g of state.gates) g.z += move;
        return [];
      },
    };
    const kitchen = { recipe, cooked: false, have, progress: () => ({ have }) };
    return { game, kitchen };
  }

  function applySnap(slot, m) {
    const p = race?.players.find(q => q.slot === slot);
    if (!p?.proxy || !m.s) return;
    const s = m.s, st = p.game.state;
    if (race.course) {
      st.boardX = +s.x || 0; st.distance = +s.d || 0; st.speed = +s.sp || 0; st.edge = +s.ed || 0; st.lean = +s.ln || 0;
      st.vx = +s.vx || 0; st.down = +s.dn || 0; st.elapsed = st.time = +s.el || 0; st.running = !!s.r; st.finished = !!s.f;
      st.finishTime = +s.ft || 0; st.crashes = +s.c || 0; st.dnf = !!s.dnf; st.air = +s.ai || 0; st.airT = +s.at || 0;
      if (Array.isArray(m.t)) for (const [text, miss] of m.t) toast(p, String(text), !!miss);
      p.lastSnap = performance.now();
      renderCell(p);
      return;
    }
    st.boardX = +s.x || 0; st.distance = +s.d || 0; st.speed = +s.sp || 0; st.edge = +s.ed || 0; st.lean = +s.ln || 0;
    st.pitch = +s.pt || 0; st.score = +s.sc || 0; st.hits = +s.h || 0; st.misses = +s.m || 0; st.time = +s.tm || 0;
    st.window = +s.w || 1; st.running = !!s.r; st.finished = !!s.f;
    if (Array.isArray(s.g)) st.gates = s.g.map(([id, x, z, item, result, resultAt]) => ({ id, x, z, item, result, resultAt, passed: !!result }));
    if (s.have) for (const k of Object.keys(p.kitchen.have)) p.kitchen.have[k] = +s.have[k] || 0;
    p.kitchen.cooked = !!s.ck;
    if (Array.isArray(m.t)) for (const [text, miss] of m.t) toast(p, String(text), !!miss);
    p.lastSnap = performance.now();
    renderCell(p);
  }

  function sendSnap(p) {
    const st = p.game.state;
    const r2 = v => Math.round(v * 100) / 100;
    const msg = race.course ? { type: 'snap', slot: p.slot, t: pendingToasts, s: {
      x: r2(st.boardX), d: r2(st.distance), sp: r2(st.speed), ed: r2(st.edge), ln: r2(st.lean), vx: r2(st.vx), dn: r2(st.down),
      el: r2(st.elapsed), r: !!st.running, f: !!st.finished, ft: r2(st.finishTime || 0), c: st.crashes, dnf: !!st.dnf, ai: r2(st.air || 0), at: r2(st.airT || 0),
    } } : { type: 'snap', slot: p.slot, t: pendingToasts, s: {
      x: r2(st.boardX), d: r2(st.distance), sp: r2(st.speed), ed: r2(st.edge), ln: r2(st.lean), pt: r2(st.pitch),
      sc: st.score, h: st.hits, m: st.misses, tm: r2(st.time), w: r2(st.window || 1), r: !!st.running, f: !!st.finished,
      g: st.gates.map(g => [g.id, r2(g.x), r2(g.z), g.item, g.result, r2(g.resultAt || 0)]),
      have: p.kitchen.progress().have, ck: !!p.kitchen.cooked,
    } };
    pendingToasts = [];
    if (mode() === 'guest') link()?.send(msg);
    else sendAll(msg);
  }

  async function beginRace(seed, recipe, list, course = null) {
    clearTimers();
    const mod = await loadWorld();
    if (!mod) return;
    const grid = $('mpGrid');
    grid.className = 'mp-grid n' + list.length;
    cells.forEach((c, i) => { c.hidden = i >= list.length; c.classList.remove('offline'); });
    const players = list.map((slot, i) => {
      const cell = cells[i];
      cell.style.setProperty('--pc', color(slot));
      cell.querySelector('.mp-tag').textContent = String(slot);
      cell.querySelector('.mp-name').textContent = nameOf(slot);
      if (!worlds[i]) worlds[i] = mod.createWorld(cell.querySelector('canvas'), { lite: true });
      cell.classList.toggle('me', local() && slot === mySlot);
      if (course) {
        // Race: iedereen op een eigen startplek naast elkaar, zonder tegenstanders van de computer.
        if (local() && slot !== mySlot) return { slot, cell, world: worlds[i], ...makeRaceProxy(course, i, slot), proxy: true, offline: false, lastSnap: performance.now() };
        const game = createRace(course, { cpu: 0, lane: i, id: slot });
        const lvl = levelOf(slot);
        game.state.skill = lvl === 'supereasy' ? 'easy' : lvl;
        game.state.easy = lvl === 'supereasy';
        return { slot, cell, world: worlds[i], game, kitchen: null, offline: false };
      }
      if (local() && slot !== mySlot) return { slot, cell, world: worlds[i], ...makeProxy(recipe), proxy: true, offline: false, lastSnap: performance.now() };
      const game = createGame(seededRng(seed));
      const lvl = levelOf(slot);
      game.state.skill = lvl === 'supereasy' ? 'easy' : lvl;
      const kitchen = createKitchen(recipe, seededRng(seed ^ 0x5bd1e995));
      game.setItemProvider(kitchen.nextItem);
      game.reset(1);
      game.state.easy = lvl === 'supereasy';
      return { slot, cell, world: worlds[i], game, kitchen, offline: false };
    });
    race = { seed, recipe, course, players, phase: 'countdown' };
    $('multiScreen').classList.toggle('race', !!course);
    pendingToasts = []; snapAccum = 0; ownDoneAt = 0;
    players.forEach(renderCell);
    $('mpDish').textContent = course ? course.icon + ' ' + course.name : recipe.emoji + ' ' + recipe.name;
    $('mpTime').textContent = course ? formatTime(0) : String(Math.ceil(players[0].game.state.time));
    $('multiScreen').classList.remove('paused');
    show('multiScreen');
    requestAnimationFrame(() => worlds.forEach(w => w?.resize()));
    audio.ready();
    countdown(() => {
      for (const p of players) { if (p.proxy || course) { p.game.start(); continue; } p.game.start(1); p.game.state.easy = levelOf(p.slot) === 'supereasy'; }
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
    if (race?.course) {
      const st = p.game.state;
      p.cell.querySelector('.mp-score').textContent = formatTime(st.finished ? st.finishTime : st.elapsed || 0);
      p.cell.querySelector('.mp-items').textContent = (st.finished ? '🏁 ' : '') + (st.crashes ? '💥' + st.crashes : '');
      return;
    }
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
      if (p.proxy && !p.offline && race.phase === 'running' && performance.now() - p.lastSnap > NET.heartbeatTimeoutMs) { p.offline = true; p.cell.classList.add('offline'); }
      for (const ev of p.game.step(dt, tiltOf(p.slot))) {
        if (race.course) {
          const text = { crash: '💥', push: '💪', pushed: '↔', land: ev.clean ? '🛬' : null }[ev.type];
          if (text) { toast(p, text, ev.type !== 'push'); if (local()) pendingToasts.push([text, ev.type !== 'push' ? 1 : 0]); if (ev.type === 'crash') audio.gate(false); }
          if (ev.type === 'finish') { audio.tone(880, 0.2, 'triangle', 0.05); renderCell(p); }
          continue;
        }
        if (ev.type === 'gate') {
          let extra = '';
          if (ev.hit) {
            const res = p.kitchen.collect(ev.item);
            if (res?.bonus) { ev.points += p.game.addBonus(BONUS.points); extra = ' ⭐'; }
            else if (res?.item) extra = ' ' + INGREDIENTS[res.item].emoji;
            if (res?.justCooked) extra = ' ' + p.kitchen.recipe.emoji + '✓';
          }
          const text = ev.hit ? '+' + ev.points + (ev.speedBonus > 1 ? ' ⚡' : '') + extra : '✗';
          toast(p, text, !ev.hit);
          if (local()) pendingToasts.push([text, ev.hit ? 0 : 1]);
          audio.gate(ev.hit);
          renderCell(p);
        }
      }
      if (p.game.state.finished || p.offline) finished++;
    }
    // Race: contact tussen spelers. Een rijder op een ander apparaat duwen we niet zelf (dat doet dat apparaat).
    if (race.course && race.phase === 'running') {
      const ps = race.players;
      for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
        const a = ps[i], b = ps[j];
        if (a.proxy && b.proxy) continue;
        const res = resolveContact(a.game.state, b.game.state, !a.proxy, !b.proxy);
        if (!res) continue;
        for (const p of [a, b]) {
          if (p.proxy) continue;
          const text = res.pusher === p.game.state ? '💪' : '↔';
          toast(p, text, text !== '💪');
          if (local()) pendingToasts.push([text, text !== '💪' ? 1 : 0]);
        }
        audio.tone(200, 0.12, 'square', 0.05);
      }
    }
    // Zonder tv: eigen stand doorgeven aan de andere telefoons.
    const own = local() ? race.players.find(p => !p.proxy) : null;
    if (own) {
      snapAccum += dt;
      if (snapAccum >= 1 / SNAP_HZ || (own.game.state.finished && !ownDoneAt)) { snapAccum = 0; sendSnap(own); }
      if (own.game.state.finished && !ownDoneAt) ownDoneAt = now;
      // Komt de laatste momentopname van een ander niet aan, dan wachten we niet eeuwig op de uitslag.
      if (ownDoneAt && now - ownDoneAt > 4000) finished = race.players.length;
    }
    // Tegenstanders rijden als lichte geest op jouw piste mee: wie verder is, rijdt voor je uit.
    // Botsen kan niet; zo zie je wie sneller gaat en kun je elkaar inhalen.
    for (const p of race.players) {
      const me = p.game.state;
      // Staat een tegenstander precies op jouw plek, dan laten we hem weg (anders zie je jezelf dubbel).
      // Race: de anderen zijn echte rijders (niet doorzichtig) en worden altijd getekend.
      const ghosts = race.players.filter(q => q !== p && (race.course || Math.abs(q.game.state.distance - me.distance) > 0.8 || Math.abs(q.game.state.boardX - me.boardX) > 0.6)).map(q => ({
        x: q.game.state.boardX, z: 3 - (q.game.state.distance - me.distance), edge: q.game.state.edge,
        color: PLAYERS.colors[q.slot - 1], label: String(q.slot), name: nameOf(q.slot), rider: riderOf(q.slot), solid: !!race.course, down: q.game.state.down > 0, y: airHeight(q.game.state),
      }));
      p.world.setRider?.(riderOf(p.slot));
      p.world.render(me, dt, now, emojiFor, ghosts);
    }
    renderStandings(now);
    const tst = (own || race.players[0]).game.state;
    $('mpTime').textContent = race.course ? formatTime(tst.finished ? tst.finishTime : tst.elapsed) : String(Math.ceil(tst.time));
    if (race.course) for (const p of race.players) if (!p.proxy && p.game.state.running) renderCell(p);
    if (finished === race.players.length && race.phase === 'running') {
      setState('finished');
      if (!local()) sendAll({ type: 'finished' });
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
    const ranked = rankPlayers();
    const place = new Map();
    ranked.forEach((p, i) => place.set(p, !race.course && i > 0 && p.game.state.score === ranked[i - 1].game.state.score ? place.get(ranked[i - 1]) : i));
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
    const html = `<b>${race.course ? race.course.icon : race.recipe.emoji}</b>` + ranked.map(p => `<i style="--pc:${color(p.slot)}">${p.slot}</i>`).join('');
    const st = $('mpStand');
    if (st.innerHTML !== html) st.innerHTML = html;
  }

  // Stand: kookboek op score, race op wie het eerst binnen is (en anders wie het verst is).
  function rankPlayers() {
    if (race.course) return [...race.players].sort((a, b) => (ahead(a.game.state, b.game.state) ? -1 : ahead(b.game.state, a.game.state) ? 1 : 0));
    return [...race.players].sort((a, b) => b.game.state.score - a.game.state.score);
  }
  function showResult() {
    if (!race) return;
    const ranked = rankPlayers();
    const medals = ['🥇', '🥈', '🥉', ''];
    if (race.course) {
      const first = ranked[0].game.state;
      $('mrDish').textContent = race.course.icon;
      $('mrRows').innerHTML = ranked.map((p, i) => {
        const s = p.game.state;
        const t = s.finished && !s.dnf ? formatTime(s.finishTime) : '–';
        const gap = i > 0 && s.finished && first.finished ? ' · +' + formatTime(s.finishTime - first.finishTime) : '';
        return `<div class="match-row${i === 0 ? ' win' : ''}" style="--pc:${color(p.slot)}"><span class="pd">${p.slot}</span><span class="pn">${medals[i]} ${nameOf(p.slot)}<small>${s.crashes ? '💥 ' + s.crashes : '✓'}${gap}</small></span><span class="ps">${t}</span></div>`;
      }).join('');
      show('multiResult');
      return;
    }
    $('mrDish').textContent = race.recipe.emoji;
    $('mrRows').innerHTML = ranked.map((p, i) => {
      const s = p.game.state;
      const cooked = p.kitchen.cooked ? ' ' + race.recipe.emoji + '✓' : '';
      return `<div class="match-row${i === 0 ? ' win' : ''}" style="--pc:${color(p.slot)}"><span class="pd">${p.slot}</span><span class="pn">${medals[i]} ${nameOf(p.slot)}${cooked}<small>${s.hits}/${s.hits + s.misses} gepakt</small></span><span class="ps">${s.score.toLocaleString('nl-NL')}</span></div>`;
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
    if (mode() === 'guest') {
      // Een gast start mee (de host kiest het gerecht) of stapt uit.
      const n = readySlots().length;
      if (scr === 'lobby') return { key: 'gLobby', items: [
        { id: 'go', icon: '▶', label: 'Start', locked: n < 2, action: n >= 2 ? startRace : null },
        { id: 'leave', icon: '✕', label: 'Stoppen', action: d.leave },
      ], back: d.leave };
      if (scr === 'multiResult') return { key: 'gResult', items: [
        { id: 'again', icon: '↻', label: 'Nog een keer', action: startRace },
        { id: 'leave', icon: '✕', label: 'Stoppen', action: d.leave },
      ], back: d.leave };
      return null;
    }
    if (scr === 'lobby') {
      const n = readySlots().length;
      const items = [{ id: 'go', icon: '▶', label: 'Start', locked: n < 2, action: n >= 2 ? startRace : null }];
      // Race: kies de baan in de lobby (voor = volgende, achter = vorige).
      const course = d.raceCourse?.();
      if (course) {
        const shift = step => { const all = RACE.courses, i = all.findIndex(c => c.id === course.id); d.setRaceCourse(all[(i + step + all.length) % all.length]); renderLobbyTitle(); };
        items.push({ id: 'course', icon: course.icon, label: course.name, up: () => shift(1), down: () => shift(-1), action: () => shift(1) });
      }
      items.push({ id: 'back', icon: '↩', label: 'Terug', action: d.toMenu });
      return { key: 'lobby', items, back: d.toMenu };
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
    guestLobby = []; mySlot = 1;
  }

  return {
    onExtra, onPeer, setSlot, joinAsGuest, command, openLobby, startRace, frame, ringSpec, reset, stop: stopRace, active,
    get mySlot() { return mySlot; },
    get playerCount() { return slots().length; },
    get race() { return race; },
    get extras() { return extras; },
  };
}
