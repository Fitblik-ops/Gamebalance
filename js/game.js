// Pure spellogica: geen DOM, geen Three.js. Zo is de balans los te testen (zie tools/sim.mjs).
import { GAME, GATES, PATTERNS, DIFFICULTY, COMBO, PISTE, SPEED, STEER, PRACTICE, ASSIST, EASY, CARVE } from './config.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

export function multiplierFor(streak) {
  let m = 1;
  COMBO.thresholds.forEach((need, i) => { if (streak >= need) m = i + 1; });
  return m;
}

export function createGame(rng = Math.random) {
  const state = {
    running: false,
    finished: false,
    score: 0,
    time: GAME.runSeconds,
    speed: SPEED.base,
    boardX: 0,
    roll: 0,
    pitch: 0,
    level: DIFFICULTY.min,
    hits: 0,
    perfects: 0,
    misses: 0,
    streak: 0,
    bestStreak: 0,
    distance: 0,
    practice: false,
    easy: false,     // super easy: leunen = met vaste snelheid opzij
    vx: 0,
    carve: 0,
    lean: 0,
    edge: 0,
    gates: [],
  };
  let pattern = null;
  let itemProvider = null; // levert per poortje een ingrediënt (zie kitchen.js)
  const nextItem = () => (itemProvider && !state.practice ? itemProvider() : null);

  const levelInt = () => clamp(Math.round(state.level), DIFFICULTY.min, DIFFICULTY.max);
  const progress = () => (state.level - DIFFICULTY.min) / (DIFFICULTY.max - DIFFICULTY.min);
  const amp = () => lerp(GATES.ampStart, GATES.ampEnd, progress());
  const gap = () => lerp(GATES.gapStart, GATES.gapEnd, progress());
  const rand = (lo, hi) => lo + rng() * (hi - lo);
  const side = () => (rng() < 0.5 ? -1 : 1);

  // Kiest een nieuw patroon. Moeilijkere patronen komen pas op hogere niveaus.
  function newPattern() {
    const lvl = state.level;
    const n = Math.round(rand(PATTERNS.minLength, PATTERNS.maxLength));
    const types = ['slalom', 'sweep', 'cluster'];
    if (lvl >= 4) types.push('zigzag');
    const type = types[Math.floor(rng() * types.length)];
    const a = amp();
    if (type === 'slalom') return { type, n, i: 0, s: side(), a: a * rand(0.55, 0.9) };
    if (type === 'sweep') { const s = side(); return { type, n, i: 0, from: -s * a * 0.9, to: s * a * 0.9 }; }
    if (type === 'cluster') return { type, n, i: 0, x: side() * a * rand(0.5, 1), jitter: 0.35 };
    return { type, n, i: 0, s: side(), a: a * 0.45 }; // zigzag: snel en smal
  }

  // Geeft de positie en afstand voor het volgende poortje.
  function nextGate() {
    if (!pattern || pattern.i >= pattern.n) pattern = newPattern();
    const p = pattern;
    let x, g = gap();
    if (p.type === 'slalom') x = (p.i % 2 === 0 ? p.s : -p.s) * p.a;
    else if (p.type === 'sweep') x = lerp(p.from, p.to, p.n > 1 ? p.i / (p.n - 1) : 0.5);
    else if (p.type === 'cluster') x = p.x + rand(-p.jitter, p.jitter);
    else { x = (p.i % 2 === 0 ? p.s : -p.s) * p.a; g *= 0.75; }
    p.i++;
    // Het eerste poortje van een nieuw patroon krijgt wat extra ruimte.
    if (p.i === 1) g *= 1.2;
    return { x: clamp(x, -GATES.ampEnd, GATES.ampEnd), gap: g };
  }

  function reset(startLevel = DIFFICULTY.min) {
    Object.assign(state, {
      running: false, finished: false, score: 0, time: GAME.runSeconds, speed: SPEED.base,
      boardX: 0, roll: 0, pitch: 0, level: DIFFICULTY.min, hits: 0, perfects: 0, misses: 0,
      streak: 0, bestStreak: 0, distance: 0, practice: false, vx: 0, carve: 0, lean: 0, edge: 0,
    });
    state.level = clamp(startLevel, DIFFICULTY.min, DIFFICULTY.max);
    state.peak = state.level;
    pattern = null;
    state.gates = [];
    let z = GATES.firstZ;
    for (let i = 0; i < GATES.count; i++) {
      const n = nextGate();
      if (i > 0) z -= n.gap;
      state.gates.push({ x: n.x, z, passed: false, result: null, resultAt: 0, id: i, item: nextItem() });
    }
  }

  function start(startLevel) { reset(startLevel); state.running = true; }

  // Oefenronde: vaste brede poortjes, geen tijd, eindigt na het laatste poortje.
  function startPractice() {
    reset();
    state.practice = true;
    state.speed = PRACTICE.speed;
    state.gates = PRACTICE.gates.map((x, i) => ({ x, z: GATES.firstZ - i * PRACTICE.spacing, passed: false, result: null, resultAt: 0, id: i, item: 'oefen' }));
    state.running = true;
  }

  function judge(gate) {
    const dx = Math.abs(gate.x - state.boardX);
    const hit = dx < GATES.poleHalfWidth;
    const perfect = dx < GATES.perfectHalfWidth;
    const before = levelInt();
    let points = 0;
    if (hit) {
      state.streak++;
      state.bestStreak = Math.max(state.bestStreak, state.streak);
      const mult = multiplierFor(state.streak);
      points = (GAME.points + (perfect ? GAME.perfectBonus : 0)) * mult;
      state.score += points;
      state.hits++;
      if (perfect) state.perfects++;
      state.level = Math.min(DIFFICULTY.max, state.level + DIFFICULTY.upOnHit);
      state.peak = Math.max(state.peak || 0, levelInt());
    } else {
      state.streak = 0;
      state.misses++;
      state.level = Math.max(DIFFICULTY.min, state.level - DIFFICULTY.downOnMiss);
    }
    gate.result = hit ? (perfect ? 'perfect' : 'hit') : 'miss';
    gate.resultAt = state.distance;
    const after = levelInt();
    return {
      type: 'gate', hit, perfect, points, streak: state.streak, multiplier: multiplierFor(state.streak),
      levelChange: Math.sign(after - before), level: after, gateId: gate.id, item: gate.item,
    };
  }

  // Bonuspunten van buitenaf (bijvoorbeeld een bonusster), met de huidige vermenigvuldiger.
  function addBonus(points) {
    const p = points * multiplierFor(state.streak);
    state.score += p;
    return p;
  }

  // Het eerstvolgende ingrediënt binnen het bereik van de stuurhulp.
  function nextAhead() {
    let next = null;
    for (const g of state.gates) if (!g.passed && g.z > GATES.passZ - ASSIST.lookAhead && (!next || g.z > next.z)) next = g;
    return next;
  }

  // input: { lr: -1..1, fb: -1..1 }. Geeft een lijst gebeurtenissen terug voor UI en audio.
  function step(dt, input) {
    const events = [];
    if (!state.running) return events;
    const lr = clamp(input.lr || 0, -1, 1);
    const fb = clamp(input.fb || 0, -1, 1);

    // Snelheid komt uit je lijn: recht naar beneden versnel je naar de topsnelheid van je niveau,
    // een bocht remt af (harder sturen = meer remmen; een lange bocht remt langer door).
    const levelSpeed = lerp(SPEED.base, SPEED.baseEnd, progress());
    const brake = SPEED.carveBrake * Math.min(1, Math.abs(state.carve) * 1.2);
    const targetSpeed = state.practice ? PRACTICE.speed : levelSpeed * (1 - brake);
    state.speed += (targetSpeed - state.speed) * Math.min(1, dt * SPEED.response);

    // Stuurhulp: helpt je naar het eerstvolgende ingrediënt als je die kant op stuurt.
    const help = state.practice ? ASSIST.start : lerp(ASSIST.start, ASSIST.end, progress());
    if (state.easy) {
      // Super easy: richting telt, niet hoe ver je leunt.
      const dir = Math.abs(lr) >= EASY.threshold ? Math.sign(lr) : 0;
      let want = dir * EASY.speed;
      // Sta je recht en ligt er een ingrediënt vlakbij je koers? Dan glijd je er vanzelf naartoe.
      if (!dir) {
        const next = nextAhead();
        if (next && Math.abs(next.x - state.boardX) < ASSIST.radius) want = clamp((next.x - state.boardX) * 3, -EASY.speed, EASY.speed);
      }
      state.vx += (want - state.vx) * Math.min(1, dt * EASY.response);
      state.boardX = clamp(state.boardX + state.vx * dt, -PISTE.halfWidth, PISTE.halfWidth);
      state.edge = state.lean = clamp(state.vx / EASY.speed, -1, 1);
    } else {
      // Kantelen = een bocht inzetten, recht staan = rechtdoor op de plek waar je bent.
      // Je gaat dus niet vanzelf terug naar het midden van de piste.
      let intent = lr;
      if (help > 0 && Math.abs(lr) >= ASSIST.minInput) {
        const next = nextAhead();
        if (next) {
          const dx = next.x - state.boardX;
          // Stuur je naar het ingrediënt toe, dan zet de hulp de bocht precies goed in en uit.
          if (Math.sign(dx) === Math.sign(lr) || Math.abs(dx) < 0.5) {
            const ideal = clamp((dx - state.vx * CARVE.anticipate) / CARVE.width, -1, 1);
            intent += (ideal - intent) * help;
          }
        }
      }
      // Eerst verandert je houding, dan draait het board, en pas dan verandert je richting.
      // Een bocht uitrijden (board weer vlak) gaat sneller dan hem inzetten: je rijdt niet ver door.
      const out = (to, from) => (Math.abs(to) < Math.abs(from) && Math.sign(to) !== -Math.sign(from) ? CARVE.release : 1);
      state.lean += (intent - state.lean) * Math.min(1, dt * CARVE.bodyRate * out(intent, state.lean));
      state.edge += (state.lean - state.edge) * Math.min(1, dt * CARVE.edgeRate * out(state.lean, state.edge));
      const wantVx = state.edge * CARVE.maxSide;
      state.vx += (wantVx - state.vx) * Math.min(1, dt * CARVE.sideRate * out(wantVx, state.vx));
      state.boardX += state.vx * dt;
      if (Math.abs(state.boardX) > PISTE.halfWidth) { state.boardX = Math.sign(state.boardX) * PISTE.halfWidth; state.vx = 0; }
    }
    // Hoe schuin het board staat: -1 (volle bocht links) .. 1 (rechts), 0 = recht naar beneden.
    state.carve = state.edge;
    state.roll += (-lr * STEER.rollAmount - state.roll) * Math.min(1, dt * STEER.rollResponse);
    state.pitch += (fb * STEER.pitchAmount - state.pitch) * Math.min(1, dt * STEER.pitchResponse);

    const move = state.speed * SPEED.worldScale * dt;
    state.distance += move;
    for (const g of state.gates) {
      g.z += move;
      if (!g.passed && g.z > GATES.passZ) {
        g.passed = true;
        events.push(judge(g));
      }
    }
    if (state.practice) {
      if (state.gates.every(g => g.passed)) {
        state.running = false;
        events.push({ type: 'practiceDone', hits: state.hits, misses: state.misses });
      }
      return events;
    }
    // Voorbije poortjes achteraan opnieuw plaatsen, in volgorde.
    for (const g of state.gates) {
      if (g.z > GATES.recycleZ) {
        const farthest = Math.min(...state.gates.map(q => q.z));
        const n = nextGate();
        g.z = farthest - n.gap;
        g.x = n.x;
        g.passed = false;
        g.result = null;
        g.item = nextItem();
      }
    }

    state.time -= dt;
    if (state.time <= 0) {
      state.time = 0;
      state.running = false;
      state.finished = true;
      events.push({
        type: 'finish', score: state.score, level: levelInt(), hits: state.hits, misses: state.misses,
        perfects: state.perfects, bestStreak: state.bestStreak, peak: state.peak,
      });
    }
    return events;
  }

  // Momentopname van de hele spelstaat, voor terugspoelen na een pauze.
  function snapshot() {
    return { state: { ...state, gates: state.gates.map(g => ({ ...g })) }, pattern: pattern ? { ...pattern } : null };
  }
  function restore(snap) {
    const running = state.running;
    Object.assign(state, snap.state, { gates: snap.state.gates.map(g => ({ ...g })), running });
    pattern = snap.pattern ? { ...snap.pattern } : null;
  }

  reset();
  return { state, reset, start, startPractice, step, levelInt, snapshot, restore, addBonus, setItemProvider(fn) { itemProvider = fn; } };
}
