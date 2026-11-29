// Race (boardercross): pure spellogica, zonder DOM of 3D (testbaar in Node, zie tools/sim.mjs).
// Een afgezette baan met bochten, obstakels waardoor je even onderuit gaat, en andere rijders die je opzij kunt duwen.
// Doel: zo snel mogelijk beneden. Snelheid komt uit je lijn (zie lineSpeed in game.js).
//
// Elke rijder heeft dezelfde vorm: { boardX, distance, vx, lean, edge, speed, down, wobble, ... }.
// De eigen speler is `state` zelf (zo kan de wereld hem tekenen zoals in het kookboek);
// tegenstanders van de computer staan in state.riders.
import { RACE, SPEED, SKILL, ASSIST, STEER } from './config.js';
import { lineSpeed, carveStep, seededRng } from './game.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smooth = t => t * t * (3 - 2 * t);

export const courseById = id => RACE.courses.find(c => c.id === id) || RACE.courses[0];

// ---------- Baan ----------
// Middenlijn als reeks bochtpunten, vloeiend verbonden. Haalbaar: nooit steiler dan def.slope.
const courseCache = new Map();
export function buildCourse(def) {
  if (courseCache.has(def.id)) return courseCache.get(def.id);
  const rng = seededRng(def.seed);
  const rand = (lo, hi) => lo + rng() * (hi - lo);
  const maxX = RACE.pisteEdge - def.halfWidth;
  const pts = [{ d: 0, x: 0 }, { d: RACE.startStraight, x: 0 }];
  const straights = []; // rechte stukken: daar komen de schansen
  let d = RACE.startStraight, x = 0;
  const end = def.length - RACE.finishStraight;
  let dir = rng() < 0.5 ? -1 : 1;
  while (d < end - 90) {
    // Een echte bocht: van de ene kant naar de andere (of terug), nooit steiler dan def.slope.
    if (rng() < 0.8) dir = -dir;
    let to = dir * rand(RACE.bendMin, 1) * maxX;
    if (Math.abs(to - x) < maxX * 0.6) to = clamp(x - Math.sign(x || dir) * maxX * rand(0.8, 1.4), -maxX, maxX);
    const len = Math.abs(to - x) * 1.5 / def.slope * rand(1, 1.25);
    d += len;
    x = to;
    pts.push({ d, x });
    const st = rand(RACE.straightMin, RACE.straightMax);
    straights.push([d, d + st]);
    d += st;
    pts.push({ d, x });
  }
  // Recht naar de finish, terug naar het midden.
  if (Math.abs(x) > 0.1) { d += Math.abs(x) * 1.5 / def.slope * 1.2; x = 0; pts.push({ d, x }); }
  straights.push([d, d + RACE.finishStraight]);
  pts.push({ d: def.length + 400, x });
  // Tabel per meter, zodat opzoeken goedkoop is.
  const n = Math.ceil(def.length + 400);
  const tab = new Float32Array(n + 1);
  let k = 0;
  for (let i = 0; i <= n; i++) {
    while (k < pts.length - 2 && pts[k + 1].d < i) k++;
    const a = pts[k], b = pts[k + 1];
    tab[i] = a.x + (b.x - a.x) * smooth(clamp((i - a.d) / (b.d - a.d), 0, 1));
  }
  const cx = dd => {
    const f = clamp(dd, 0, n - 1);
    const i = Math.floor(f);
    return tab[i] + (tab[i + 1] - tab[i]) * (f - i);
  };
  const slopeAt = dd => cx(dd + 0.5) - cx(dd - 0.5);
  // Schansen: midden op een recht stuk, over de hele breedte van de baan.
  const hw = def.halfWidth;
  const jumps = [];
  for (const [s0, s1] of straights) {
    if (s1 - s0 < 30 || s0 > def.length - 60) continue;
    const jd = (s0 + s1) / 2;
    if (!jumps.length || jd - jumps[jumps.length - 1].d >= def.jumpGap * 0.8) jumps.push({ d: jd });
  }
  // Obstakels (rots of boompje): niet vlak voor of na een schans, altijd ruim plek ernaast.
  const obstacles = [];
  const nearJump = od => jumps.some(j => od > j.d - 12 && od < j.d + 30);
  for (let od = RACE.startStraight + 50; od < def.length - RACE.finishStraight; od += def.obstacleGap * rand(0.65, 1.35)) {
    if (nearJump(od)) continue;
    obstacles.push({ d: od, x: cx(od) + rand(-0.6, 0.6) * hw, type: rng() < RACE.treeShare ? 'tree' : 'rock' });
  }
  const course = { def, length: def.length, halfWidth: hw, cx, slopeAt, obstacles, jumps };
  courseCache.set(def.id, course);
  return course;
}

// Waar wil je naartoe: de middenlijn een stukje vooruit, en om obstakels heen.
export function lineTarget(course, r, look) {
  const ahead = r.distance + look;
  let tx = course.cx(ahead);
  const clear = RACE.obstacleRadius + RACE.riderHalf + 0.45;
  // Het eerstvolgende obstakel op je pad (van waar je nu bent naar je doel).
  for (const o of course.obstacles) {
    if (o.d < r.distance + 0.5 || o.d > r.distance + 8 + r.speed * SPEED.worldScale * 2.4) continue;
    const f = Math.min(1, (o.d - r.distance) / look);
    const px = r.boardX + (tx - r.boardX) * f;
    if (Math.abs(px - o.x) >= clear && Math.abs(tx - o.x) >= clear) continue;
    // Kies de kant die het dichtst bij je huidige plek ligt en binnen de baan valt.
    const c = course.cx(o.d), lim = course.halfWidth - RACE.riderHalf - 0.1;
    const left = o.x - clear, right = o.x + clear;
    const okL = left > c - lim, okR = right < c + lim;
    tx = okL && (!okR || Math.abs(left - r.boardX) <= Math.abs(right - r.boardX)) ? left : right;
    break;
  }
  const c = course.cx(ahead), lim = course.halfWidth - RACE.riderHalf - 0.15;
  return clamp(tx, c - lim, c + lim);
}

const CARVE_AIR = 5; // hoe snel je in de lucht je houding bijstuurt
const lookFor = r => 6 + r.speed * SPEED.worldScale * 0.75;

// Stuur van een tegenstander: richting de lijn, met zijn eigen ruis en topsnelheid.
function cpuInput(course, r, rng, others) {
  let tx = lineTarget(course, r, lookFor(r));
  // Inhalen: ligt er iemand vlak voor je op je lijn, ga er dan naast in plaats van ertegenaan.
  for (const o of others) {
    if (o === r || o.down > 0) continue;
    const gap = o.distance - r.distance;
    if (gap < 0.5 || gap > 9 || Math.abs(o.boardX - tx) > 1.1) continue;
    const c = course.cx(r.distance + 4), lim = course.halfWidth - RACE.riderHalf - 0.3;
    const side = o.boardX - c > 0 ? -1 : 1; // langs de kant met de meeste ruimte
    tx = clamp(o.boardX + side * 1.3, c - lim, c + lim);
    break;
  }
  // Soms ziet hij een obstakel te laat: dan rijdt hij er recht op af.
  if (r.blindUntil > r.distance) tx = course.cx(r.distance + lookFor(r));
  return clamp((tx - r.boardX - r.vx * 0.45) / 1.2, -1, 1) + Math.sin(r.distance * 0.21 + r.phase) * 0.06;
}

function makeRider(id, lane, extra = {}) {
  return { id, boardX: RACE.lanes[lane] ?? 0, distance: 0, prevDistance: 0, vx: 0, lean: 0, edge: 0, speed: SPEED.start,
    down: 0, wobble: 0, bumpCd: 0, air: 0, airT: 0, finished: false, finishTime: 0, crashes: 0, pushes: 0, pushed: 0, topSpeed: SPEED.start, ...extra };
}

// Eén rijder een stap verder: sturen, snelheid, hek en obstakels. Geeft gebeurtenissen terug.
export function rideStep(course, r, dt, intent, extraBrake = 0) {
  const events = [];
  r.bumpCd = Math.max(0, r.bumpCd - dt);
  if (r.down > 0) {
    // Onderuit: niet sturen, langzaam weer op gang.
    r.down = Math.max(0, r.down - dt);
    r.lean *= Math.max(0, 1 - dt * 8); r.edge *= Math.max(0, 1 - dt * 8);
    r.vx *= Math.max(0, 1 - dt * 5);
    r.boardX += r.vx * dt;
    r.speed = Math.max(SPEED.min, r.speed - 12 * dt);
    if (r.down === 0) events.push({ type: 'up' });
  } else if (r.air > 0) {
    // In de lucht: je richting ligt vast, je houding (en dus je board) kun je wel bijsturen voor de landing.
    r.airT += dt;
    r.lean += (clamp(intent, -1, 1) - r.lean) * Math.min(1, dt * CARVE_AIR);
    r.edge += (r.lean - r.edge) * Math.min(1, dt * CARVE_AIR);
    r.boardX += r.vx * dt;
    if (r.airT >= r.air) {
      r.air = 0; r.airT = 0;
      const clean = Math.abs(r.edge) < RACE.cleanLanding;
      if (clean) r.speed = Math.min(SPEED.max, r.speed + RACE.landBoost);
      else { r.speed = Math.max(SPEED.min, r.speed * RACE.landKeep); r.wobble = 0.3; }
      events.push({ type: 'land', clean });
    }
  } else {
    if (r.wobble > 0) { r.wobble = Math.max(0, r.wobble - dt); intent = 0; }
    carveStep(r, dt, clamp(intent, -1, 1));
    r.speed = lineSpeed(r.speed, r.edge, dt, extraBrake);
  }
  r.prevDistance = r.distance;
  const u = r.speed * SPEED.worldScale;
  r.distance += u * dt;
  r.topSpeed = Math.max(r.topSpeed, r.speed);

  // Hek: je blijft in de baan, maar schuren kost snelheid.
  const c = course.cx(r.distance), lim = course.halfWidth - RACE.riderHalf;
  const off = r.boardX - c;
  r.scraping = false;
  if (Math.abs(off) > lim) {
    const side = Math.sign(off);
    r.boardX = c + side * lim;
    const wallVx = course.slopeAt(r.distance) * u; // het hek beweegt mee met de bocht
    const into = (r.vx - wallVx) * side;
    if (into > 0) {
      r.speed = Math.max(SPEED.min, r.speed - into * RACE.wallImpact);
      r.vx = wallVx;
      if (into > 1.5) events.push({ type: 'wall', side });
    }
    r.speed = Math.max(SPEED.min, r.speed - RACE.wallBrake * dt);
    r.scraping = true;
  }

  // Schans: over de hele breedte, dus iedereen springt.
  if (r.down === 0 && !r.air) {
    for (const j of course.jumps) {
      if (j.d > r.prevDistance && j.d <= r.distance) {
        r.air = RACE.jumpAir + RACE.jumpAirPerKmh * r.speed;
        r.airT = 0;
        events.push({ type: 'jump' });
        break;
      }
    }
  }

  // Obstakels: wie er overheen rijdt, gaat onderuit (in de lucht spring je eroverheen).
  if (r.down === 0 && !r.air) {
    const reach = RACE.obstacleRadius + RACE.riderHalf;
    for (const o of course.obstacles) {
      if (o.d > r.prevDistance && o.d <= r.distance && Math.abs(r.boardX - o.x) < reach) {
        r.down = RACE.crashSeconds;
        r.speed = Math.max(SPEED.min, r.speed * RACE.crashKeep);
        r.lean = r.edge = 0;
        r.vx = Math.sign(r.boardX - o.x || 1) * 1.5;
        r.crashes++;
        r.wobble = 0;
        events.push({ type: 'crash', x: o.x });
        break;
      }
    }
  }
  return events;
}

// Contact tussen twee rijders. Wie harder naar de ander toe beweegt, duwt; de ander schuift opzij.
// applyA/applyB: false voor een rijder die op een ander apparaat wordt uitgerekend (die doet dat zelf).
export function resolveContact(a, b, applyA = true, applyB = true) {
  if (a.finished || b.finished || a.down > 0 || b.down > 0 || a.air > 0 || b.air > 0) return null;
  if (Math.abs(a.distance - b.distance) > RACE.contactLength) return null;
  const dx = a.boardX - b.boardX;
  if (Math.abs(dx) > RACE.contactWidth) return null;
  if (a.bumpCd > 0 && b.bumpCd > 0) return null;
  const dir = dx === 0 ? (String(a.id) < String(b.id) ? -1 : 1) : Math.sign(dx); // a ligt aan kant `dir` van b
  const ia = Math.max(0, -dir * a.vx), ib = Math.max(0, dir * b.vx); // hoe hard elk naar de ander toe gaat
  const aPushes = ia >= ib;
  const force = RACE.push + Math.abs(ia - ib) * 0.6;
  const overlap = (RACE.contactWidth - Math.abs(dx)) / 2 + 0.02;
  const shove = (r, side, pushed) => {
    r.boardX += side * overlap;
    r.bumpCd = 0.5;
    if (pushed) {
      r.vx = side * force; r.lean = r.edge = side * 0.3;
      r.speed = Math.max(SPEED.min, r.speed - RACE.pushLoss);
      r.wobble = RACE.wobbleSeconds; r.pushed++;
    } else {
      r.vx *= 0.3;
      r.speed = Math.max(SPEED.min, r.speed - RACE.pusherLoss);
      r.pushes++;
    }
  };
  if (applyA) shove(a, dir, !aPushes);
  if (applyB) shove(b, -dir, aPushes);
  return { pusher: aPushes ? a : b, pushed: aPushes ? b : a };
}

// Plaats van een rijder tussen anderen: eerst wie al binnen is (op tijd), dan wie het verst is.
export function ahead(a, b) {
  if (a.finished && b.finished) return a.finishTime < b.finishTime;
  if (a.finished !== b.finished) return a.finished;
  return a.distance > b.distance;
}

// opts: { cpu: aantal tegenstanders van de computer (0..3), lane: startplek van de speler, id }
export function createRace(def = RACE.courses[0], opts = {}) {
  let course = buildCourse(def);
  const cpuCount = opts.cpu ?? 3;
  const lane = opts.lane ?? 1;
  const state = {};
  let rng = seededRng(def.seed ^ 0x9e3779b9);
  let cpuSpeed = 1, cpuMistake = 0.1;

  function reset() {
    for (const k of Object.keys(state)) delete state[k];
    Object.assign(state, makeRider(opts.id ?? 'me', lane), {
      mode: 'race', course, running: false, finished: false, elapsed: 0, time: 0,
      roll: 0, pitch: 0, carve: 0, score: 0, hits: 0, misses: 0, level: 1, practice: false, easy: false, skill: 'normal',
      gates: [], riders: [], place: 1, total: 1, window: 1,
    });
    rng = seededRng(def.seed ^ 0x9e3779b9);
    const free = RACE.lanes.map((_, i) => i).filter(i => i !== lane);
    for (let i = 0; i < cpuCount; i++) {
      state.riders.push(makeRider('cpu' + i, free[i], { cpu: true, cap: def.cpu[i] || 70, phase: i * 2.1, blindUntil: 0, decided: -1,
        color: RACE.cpuColors[i], label: RACE.cpuNames[i][0], name: RACE.cpuNames[i] }));
    }
    state.total = 1 + state.riders.length;
  }

  function start() {
    const { skill, easy } = state;
    reset();
    Object.assign(state, { skill, easy });
    // Tegenstanders rijden harder naarmate jij beter bent.
    [cpuSpeed, cpuMistake] = RACE.cpuSkill[state.easy ? 'supereasy' : state.skill] ?? RACE.cpuSkill.normal;
    state.riders.forEach((r, i) => { r.cap = (def.cpu[i] || 70) * cpuSpeed; });
    state.running = true;
  }

  // Hulp (super easy .. pro): stuur je de goede kant op, dan zet de hulp de bocht netjes in en uit.
  function assisted(lr) {
    const sk = SKILL[state.easy ? 'supereasy' : state.skill] || SKILL.normal;
    if (state.down > 0 || state.wobble > 0) return lr;
    const tx = lineTarget(course, state, lookFor(state));
    const ideal = clamp((tx - state.boardX - state.vx * 0.5) / 2, -1, 1);
    const help = sk.help * 0.6;
    // Alleen versterken, nooit afremmen: wie bewust een andere lijn kiest (of iemand wil duwen), mag dat.
    if (Math.abs(lr) >= ASSIST.minInput && Math.sign(ideal) === Math.sign(lr) && Math.abs(ideal) > Math.abs(lr)) return lr + (ideal - lr) * help;
    if (sk.glide && Math.abs(lr) < ASSIST.minInput) return ideal * 0.7;
    return lr;
  }

  function cpuStep(r, dt) {
    if (r.finished) {
      r.prevDistance = r.distance;
      r.distance += r.speed * SPEED.worldScale * dt;
      return;
    }
    // Eén keer per obstakel beslissen of hij het op tijd ziet.
    const next = course.obstacles.find(o => o.d > r.distance + 4);
    if (next && r.decided !== next.d && next.d - r.distance < 40) {
      r.decided = next.d;
      if (rng() < cpuMistake) r.blindUntil = next.d + 1;
    }
    const brake = r.speed > r.cap ? 18 : 0;
    rideStep(course, r, dt, cpuInput(course, r, rng, [state, ...state.riders]), brake);
  }

  function finishRider(r) {
    if (r.finished || r.distance < course.length) return false;
    const over = (r.distance - course.length) / Math.max(0.1, r.speed * SPEED.worldScale);
    r.finished = true;
    r.finishTime = Math.max(0, state.elapsed - over);
    return true;
  }

  function step(dt, input = {}) {
    const events = [];
    if (!state.running) return events;
    const lr = clamp(input.lr || 0, -1, 1);
    state.elapsed += dt;
    state.time = state.elapsed;
    for (const ev of rideStep(course, state, dt, assisted(lr))) events.push(ev);
    for (const r of state.riders) cpuStep(r, dt);
    // Contact: speler met tegenstanders, en tegenstanders onderling.
    const all = [state, ...state.riders];
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const res = resolveContact(all[i], all[j]);
        if (res && (res.pusher === state || res.pushed === state)) events.push({ type: res.pusher === state ? 'push' : 'pushed', other: res.pusher === state ? res.pushed.label : res.pusher.label });
      }
    }
    for (const r of state.riders) finishRider(r);
    state.carve = state.edge;
    state.roll += (-lr * STEER.rollAmount - state.roll) * Math.min(1, dt * STEER.rollResponse);
    state.place = 1 + state.riders.filter(r => ahead(r, state)).length;
    if (finishRider(state) || state.elapsed >= RACE.maxSeconds) {
      state.running = false;
      if (!state.finished) { state.finished = true; state.finishTime = state.elapsed; state.dnf = true; }
      state.place = 1 + state.riders.filter(r => ahead(r, state)).length;
      events.push(finishEvent());
    }
    return events;
  }

  function finishEvent() {
    return { type: 'finish', race: true, time: state.finishTime, place: state.place, total: state.total, crashes: state.crashes,
      pushes: state.pushes, topSpeed: Math.round(state.topSpeed), dnf: !!state.dnf, course: def.id,
      score: 0, hits: 0, misses: 0, perfects: 0, bestStreak: 0, level: 1 };
  }

  const copyRider = r => ({ ...r });
  function snapshot() { return { state: { ...state, riders: state.riders.map(copyRider) } }; }
  function restore(snap) {
    const running = state.running;
    Object.assign(state, snap.state, { riders: snap.state.riders.map(copyRider), running });
  }

  reset();
  return {
    state, reset, start, step, snapshot, restore, course,
    startPractice: start, levelInt: () => 1, hitScale: () => 1, addBonus: () => 0, setItemProvider() {}, setRng() {},
    setCourse(nd) { def = nd; course = buildCourse(nd); reset(); },
    get def() { return def; },
  };
}

// Hoogte boven de sneeuw tijdens een sprong (een boog), voor het tekenen.
export const airHeight = r => (r.air > 0 ? RACE.jumpHeight * 4 * (r.airT / r.air) * (1 - r.airT / r.air) : 0);

// Tijd als 58,4 (of 1:02,3 boven een minuut).
export function formatTime(t) {
  if (!Number.isFinite(t)) return '–';
  const tenths = Math.floor(t * 10 + 1e-6);
  const s = Math.floor(tenths / 10), d = tenths % 10;
  if (s < 60) return `${s},${d}`;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')},${d}`;
}
