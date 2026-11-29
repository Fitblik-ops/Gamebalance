// Pure spellogica: geen DOM, geen Three.js. Zo is de balans los te testen (zie tools/sim.mjs).
import { GAME, GATES, PATTERNS, DIFFICULTY, COMBO, PISTE, SPEED, STEER, PRACTICE, ASSIST, CARVE, SKILL, SPEED_BONUS } from './config.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

// Snelheidsbonus voor een gepakt ingrediënt, afgerond op 0,1 (×1 .. ×2,5).
export function speedBonusFor(speed) {
  const f = 1 + (SPEED_BONUS.max - 1) * clamp((speed - SPEED_BONUS.from) / (SPEED_BONUS.to - SPEED_BONUS.from), 0, 1);
  return Math.round(f * 10) / 10;
}

// Snelheid uit je lijn (gedeeld door kookboek en race): rechtdoor versnellen, flauwe bocht houden,
// scherpe bocht steeds harder remmen. `extraDown` = extra remmen in km/u per seconde.
export function lineSpeed(v, edge, dt, extraDown = 0) {
  const c = Math.abs(edge);
  const gain = c <= SPEED.straight ? 1 : c <= SPEED.hold ? 1 - (c - SPEED.straight) / (SPEED.hold - SPEED.straight) : 0;
  const up = SPEED.accel * gain * (1 - Math.pow(v / (SPEED.max + 1), 3));
  const down = (c <= SPEED.holdEnd ? 0 : SPEED.brake * Math.pow((c - SPEED.holdEnd) / (1 - SPEED.holdEnd), SPEED.brakePow) * (0.5 + 0.5 * v / SPEED.max)) + extraDown;
  return clamp(v + (up - down) * dt, SPEED.min, SPEED.max);
}

// Carven in drie stappen (houding → board → richting), voor elke rijder: { lean, edge, vx, boardX }.
// Een bocht uitrijden (board weer vlak) gaat sneller dan hem inzetten: je rijdt niet ver door.
export function carveStep(r, dt, intent) {
  const out = (to, from) => (Math.abs(to) < Math.abs(from) && Math.sign(to) !== -Math.sign(from) ? CARVE.release : 1);
  r.lean += (intent - r.lean) * Math.min(1, dt * CARVE.bodyRate * out(intent, r.lean));
  r.edge += (r.lean - r.edge) * Math.min(1, dt * CARVE.edgeRate * out(r.lean, r.edge));
  const wantVx = r.edge * CARVE.maxSide;
  r.vx += (wantVx - r.vx) * Math.min(1, dt * CARVE.sideRate * out(wantVx, r.vx));
  r.boardX += r.vx * dt;
}

export function multiplierFor(streak) {
  let m = 1;
  COMBO.thresholds.forEach((need, i) => { if (streak >= need) m = i + 1; });
  return m;
}

// Hoe ver je opzij kunt komen in t seconden, vanuit rechtdoor, met de echte bochtdynamiek
// (eerst houding, dan board, dan richting). Gebruikt om nooit onhaalbare ingrediënten te leggen.
// Herhaalbare toevalsreeks: zelfde zaadje = zelfde parcours (voor wedstrijden en geesten).
export function seededRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const REACH = (() => {
  const dt = 1 / 60, table = [0];
  let lean = 0, edge = 0, vx = 0, x = 0;
  for (let i = 1; i <= 6 / dt; i++) {
    lean += (1 - lean) * Math.min(1, dt * CARVE.bodyRate);
    edge += (lean - edge) * Math.min(1, dt * CARVE.edgeRate);
    vx += (edge * CARVE.maxSide - vx) * Math.min(1, dt * CARVE.sideRate);
    x += vx * dt;
    if (i % 3 === 0) table.push(x); // elke 0,05 s
  }
  return t => table[Math.max(0, Math.min(table.length - 1, Math.floor(t / 0.05)))];
})();

export function createGame(rng = Math.random) {
  const state = {
    running: false,
    finished: false,
    score: 0,
    time: GAME.runSeconds,
    speed: SPEED.start,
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
    easy: false,     // super easy
    skill: 'normal', // super easy / easy / normal / pro: hoeveel hulp je krijgt
    vx: 0,
    carve: 0,
    lean: 0,
    edge: 0,
    gates: [],
  };
  let pattern = null;
  let lastX = 0;
  let itemProvider = null; // levert per poortje een ingrediënt (zie kitchen.js)
  const nextItem = () => (itemProvider && !state.practice ? itemProvider() : null);

  // Makkelijkere niveaus hebben een ruimer raakvenster (de ring is ook groter).
  const hitScale = () => (SKILL[state.easy ? 'supereasy' : state.skill] || SKILL.normal).window;
  const levelInt = () => clamp(Math.round(state.level), DIFFICULTY.min, DIFFICULTY.max);
  // Niveau 1 t/m 10: de gewone opbouw. 10 t/m 40: expert, met een eigen opbouw daarbovenop.
  const progress = () => clamp((state.level - DIFFICULTY.min) / (DIFFICULTY.base - DIFFICULTY.min), 0, 1);
  const expert = () => clamp((state.level - DIFFICULTY.base) / (DIFFICULTY.max - DIFFICULTY.base), 0, 1);
  const amp = () => lerp(lerp(GATES.ampStart, GATES.ampEnd, progress()), GATES.ampExpert, expert());
  const gap = () => lerp(lerp(GATES.gapStart, GATES.gapEnd, progress()), GATES.gapExpert, expert());
  const reachMargin = () => lerp(GATES.reachMargin, GATES.reachMarginExpert, expert());
  const rand = (lo, hi) => lo + rng() * (hi - lo);
  const side = () => (rng() < 0.5 ? -1 : 1);

  // Kiest een nieuw patroon. Moeilijkere patronen komen pas op hogere niveaus.
  function newPattern() {
    const lvl = state.level;
    const n = Math.round(rand(PATTERNS.minLength, PATTERNS.maxLength));
    const types = ['slalom', 'sweep', 'cluster'];
    if (lvl >= 4) types.push('zigzag');
    // Expert: steeds meer bochtenwerk (slalom en zigzag) en minder rustige stukken.
    if (lvl >= 15) types.push('slalom', 'zigzag');
    if (lvl >= 25) types.push('slalom', 'zigzag', 'zigzag');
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
    x = clamp(x, -Math.max(GATES.ampEnd, GATES.ampExpert), Math.max(GATES.ampEnd, GATES.ampExpert));
    // Haalbaar houden: niet verder opzij dan je in de beschikbare tijd kunt komen (met marge),
    // gerekend met een beheerste snelheid. Ga je harder, dan moet je eerst afremmen met een bocht.
    const t = g / (SPEED.control * SPEED.worldScale);
    const reach = REACH(t) * reachMargin();
    x = clamp(x, lastX - reach, lastX + reach);
    lastX = x;
    return { x, gap: g };
  }

  function reset(startLevel = DIFFICULTY.min) {
    Object.assign(state, {
      running: false, finished: false, score: 0, time: GAME.runSeconds, speed: SPEED.start,
      boardX: 0, roll: 0, pitch: 0, level: DIFFICULTY.min, hits: 0, perfects: 0, misses: 0,
      streak: 0, bestStreak: 0, distance: 0, practice: false, vx: 0, carve: 0, lean: 0, edge: 0,
    });
    state.level = clamp(startLevel, DIFFICULTY.min, DIFFICULTY.max);
    state.peak = state.level;
    pattern = null;
    lastX = 0;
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
    const hit = dx < GATES.poleHalfWidth * hitScale();
    const perfect = dx < GATES.perfectHalfWidth;
    const before = levelInt();
    let points = 0;
    const speedBonus = state.practice ? 1 : speedBonusFor(state.speed);
    if (hit) {
      state.streak++;
      state.bestStreak = Math.max(state.bestStreak, state.streak);
      const mult = multiplierFor(state.streak);
      points = Math.round((GAME.points + (perfect ? GAME.perfectBonus : 0)) * mult * speedBonus);
      state.score += points;
      state.hits++;
      if (perfect) state.perfects++;
      state.level = Math.min(DIFFICULTY.max, state.level + DIFFICULTY.upOnHit + (state.streak >= 5 ? DIFFICULTY.streakBonus : 0));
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
      type: 'gate', hit, perfect, points, speedBonus: hit ? speedBonus : 1, streak: state.streak, multiplier: multiplierFor(state.streak),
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

    // Snelheid komt alleen uit je lijn: rechtdoor versnel je flink (tot 100 km/u), een bocht remt flink af.
    // Hoe scherper de bocht, hoe harder je remt. Het niveau doet hier niets.
    if (state.practice) state.speed += (PRACTICE.speed - state.speed) * Math.min(1, dt);
    else {
      const v = state.speed;
      let down = 0;
      // Remhulp (meer op makkelijke niveaus, niets op Pro): stuur je naar een ingrediënt dat je met deze
      // snelheid niet meer haalt, dan rem je extra af. Zo leer je dat afremmen erbij hoort.
      const sk = SKILL[state.easy ? 'supereasy' : state.skill] || SKILL.normal;
      const nx = nextAhead();
      if (sk.brakeHelp && nx && v > SPEED.control * 0.8) {
        const dx = Math.abs(nx.x - state.boardX);
        const t = Math.max(0, GATES.passZ - nx.z) / (v * SPEED.worldScale);
        const steering = Math.abs(input.lr || 0) >= ASSIST.minInput && Math.sign(input.lr) === Math.sign(nx.x - state.boardX);
        if (dx > 0.5 && (steering || sk.glide) && REACH(t) * 0.8 < dx) down += 26 * sk.brakeHelp;
      }
      state.speed = lineSpeed(v, state.edge, dt, down);
    }

    // Niveau van de speler (super easy .. pro): bepaalt hoeveel de stuurhulp doet, niet hoe traag het stuurt.
    const skill = SKILL[state.easy ? 'supereasy' : state.skill] || SKILL.normal;
    state.window = skill.window; // voor de ring in beeld
    // Stuurhulp: helpt je naar het eerstvolgende ingrediënt als je die kant op stuurt.
    const help = state.practice ? ASSIST.start : Math.min(1, skill.help * lerp(ASSIST.start, ASSIST.end, progress()) / ASSIST.start);
    {
      // Kantelen = een bocht inzetten, recht staan = rechtdoor op de plek waar je bent.
      // Je gaat dus niet vanzelf terug naar het midden van de piste.
      let intent = lr;
      const next = nextAhead();
      if (next) {
        const dx = next.x - state.boardX;
        const ideal = clamp((dx - state.vx * CARVE.anticipate) / CARVE.width, -1, 1);
        if (help > 0 && Math.abs(lr) >= ASSIST.minInput && (Math.sign(dx) === Math.sign(lr) || Math.abs(dx) < 0.5)) {
          // Stuur je naar het ingrediënt toe, dan zet de hulp de bocht precies goed in en uit.
          intent += (ideal - intent) * help;
        } else if (skill.glide && Math.abs(lr) < ASSIST.minInput && Math.abs(dx) < ASSIST.radius * 1.5) {
          // Super easy: sta je recht en ligt het ingrediënt vlakbij, dan glijd je er vanzelf heen.
          intent = ideal * 0.8;
        }
      }
      carveStep(state, dt, intent);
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
  return { state, hitScale, reset, start, startPractice, step, levelInt, snapshot, restore, addBonus, setItemProvider(fn) { itemProvider = fn; },
    // Vaste toevalsreeks (zelfde parcours voor iedereen in een wedstrijd); null = weer gewoon willekeurig.
    setRng(fn) { rng = fn || Math.random; } };
}
