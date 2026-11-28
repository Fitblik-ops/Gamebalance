// Pure spellogica: geen DOM, geen Three.js. Zo is de balans los te testen (zie tools/sim.mjs).
import { GAME, GATES, DIFFICULTY, SPEED, STEER } from './config.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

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
    misses: 0,
    distance: 0,
    gates: [],
  };

  const levelInt = () => Math.max(DIFFICULTY.min, Math.round(state.level));
  const gateGap = () => GATES.gapBase - (state.level - 1) * GATES.gapPerLevel;
  const gateAmp = () => GATES.ampBase + (state.level - 1) * GATES.ampPerLevel;

  function reset() {
    Object.assign(state, {
      running: false, finished: false, score: 0, time: GAME.runSeconds, speed: SPEED.base,
      boardX: 0, roll: 0, pitch: 0, level: DIFFICULTY.min, hits: 0, misses: 0, distance: 0,
    });
    state.gates = [];
    for (let i = 0; i < GATES.count; i++) {
      state.gates.push({ x: (rng() - 0.5) * GATES.startSpread, z: GATES.firstZ - i * GATES.startSpacing, passed: false });
    }
  }

  function start() { reset(); state.running = true; }

  function judge(gate) {
    const hit = Math.abs(gate.x - state.boardX) < GATES.hitHalfWidth;
    const before = levelInt();
    if (hit) {
      state.level = Math.min(DIFFICULTY.max, state.level + DIFFICULTY.upOnHit);
      state.hits++;
      state.score += GAME.points;
    } else {
      state.level = Math.max(DIFFICULTY.min, state.level - DIFFICULTY.downOnMiss);
      state.misses++;
    }
    const after = levelInt();
    return { type: 'gate', hit, points: hit ? GAME.points : 0, levelChange: Math.sign(after - before), level: after };
  }

  // input: { lr: -1..1, fb: -1..1 }. Geeft een lijst gebeurtenissen terug voor UI en audio.
  function step(dt, input) {
    const events = [];
    if (!state.running) return events;
    const lr = clamp(input.lr || 0, -1, 1);
    const fb = clamp(input.fb || 0, -1, 1);

    const targetSpeed = SPEED.base + clamp(fb, -SPEED.fbClamp, SPEED.fbClamp) * SPEED.fbRange;
    state.speed += (targetSpeed - state.speed) * Math.min(1, dt * SPEED.response);

    const steer = lr * (STEER.speedGainBase + state.speed / STEER.speedGainDiv);
    const targetX = steer * STEER.range;
    state.boardX += (targetX - state.boardX) * Math.min(1, dt * (STEER.followBase + state.speed * STEER.followPerSpeed));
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
      if (g.z > GATES.recycleZ) {
        const farthest = Math.min(...state.gates.map(q => q.z));
        g.z = farthest - gateGap();
        g.x = (rng() * 2 - 1) * gateAmp();
        g.passed = false;
      }
    }

    state.time -= dt;
    if (state.time <= 0) {
      state.time = 0;
      state.running = false;
      state.finished = true;
      events.push({ type: 'finish', score: state.score, level: levelInt(), hits: state.hits, misses: state.misses });
    }
    return events;
  }

  reset();
  return { state, reset, start, step, levelInt };
}
