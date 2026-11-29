// Balanstest: speelt de spellogica duizenden keren na met verschillende 'spelers'.
// Gebruik: node tools/sim.mjs [aantal runs]
// Doel: stilstaan moet duidelijk slechter scoren dan goed spelen.
import { createGame } from '../js/game.js';
import { GAME, STEER } from '../js/config.js';

const RUNS = Number(process.argv[2]) || 1000;
const DT = 1 / 60;

// Elke speler krijgt de spelstaat en geeft { lr, fb } terug.
// Besturing = bochten: een speler kijkt waar het ingrediënt ligt en zet de bocht in en weer uit.
// Spelers met reactietijd kijken verder vooruit en sturen rustiger (anders slingeren ze).
const steerTo = (s, x, ahead = 0.45, soft = 1.2) => Math.max(-1, Math.min(1, (x - s.boardX - s.vx * ahead) / soft));
const players = {
  stilstaan: () => ({ lr: 0, fb: 0 }),
  perfect: (s) => {
    const next = s.gates.filter(g => !g.passed).sort((a, b) => b.z - a.z)[0];
    if (!next) return { lr: 0, fb: 0.8 };
    return { lr: steerTo(s, next.x), fb: 0.8 };
  },
  // Een redelijke thuisspeler: kijkt pas vooruit als het poortje dichtbij is, stuurt met ruis, neutrale snelheid.
  thuisspeler: (s, rng) => {
    const next = s.gates.filter(g => !g.passed && g.z > -s.speed * 0.34 * 1.6).sort((a, b) => b.z - a.z)[0];
    if (!next) return { lr: 0, fb: 0 };
    // Balansfout: langzaam slingeren rond het doel, zoals op een echt board.
    const wobble = Math.sin(s.distance * 0.37) * 0.12 + Math.sin(s.distance * 0.11 + 1) * 0.08;
    return { lr: Math.max(-1, Math.min(1, steerTo(s, next.x, 0.5, 2) + wobble)), fb: 0 };
  },
  // Zoals de thuisspeler, maar met het snelle gewiebel van een echt balance board erbovenop.
  wiebelig: (s, rng) => {
    const p = players.thuisspeler(s, rng);
    const jitter = Math.sin(s.distance * 1.9) * 0.14 + Math.sin(s.distance * 3.3 + 2) * 0.09;
    return { lr: Math.max(-1, Math.min(1, p.lr + jitter)), fb: Math.sin(s.distance * 0.8) * 0.3 };
  },
  // Super easy: leunt naar de kant van het ingrediënt en staat recht als hij erboven zit.
  supereasy: (s) => {
    const next = s.gates.filter(g => !g.passed && g.z > -s.speed * 0.34 * 1.6).sort((a, b) => b.z - a.z)[0];
    if (!next) return { lr: 0, fb: 0 };
    const dx = next.x - s.boardX;
    return { lr: Math.abs(dx) > 1.2 ? Math.sign(dx) * 0.6 : 0, fb: 0 }; // stopt met leunen als hij dichtbij is
  },
  slordig: (s, rng) => {
    const next = s.gates.filter(g => !g.passed).sort((a, b) => b.z - a.z)[0];
    if (!next) return { lr: 0, fb: 0 };
    return { lr: steerTo(s, next.x, 0.5, 2) + (rng() - 0.5) * 0.35, fb: 0 };
  },
  traag: (s) => {
    // Reageert pas als het poortje dichtbij is.
    const next = s.gates.filter(g => !g.passed && g.z > -s.speed * 0.34 * 1.2).sort((a, b) => b.z - a.z)[0];
    if (!next) return { lr: 0, fb: 0 };
    return { lr: steerTo(s, next.x), fb: 0 };
  },
};

function mulberry(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DELAYS = { thuisspeler: 0.35, wiebelig: 0.35, supereasy: 0.35, slordig: 0.25 };

const rows = [];
for (const [name, play] of Object.entries(players)) {
  let score = 0, hits = 0, gates = 0, level = 0, combo = 0;
  for (let r = 0; r < RUNS; r++) {
    const rng = mulberry(r + 1);
    const game = createGame(rng);
    game.start();
    game.state.easy = name === 'supereasy';
    game.state.skill = process.env.SKILL || 'easy';
    let fin = null;
    // Menselijke reactietijd: de invoer komt pas na `delay` seconden aan.
    const delay = DELAYS[name] || 0;
    const buffer = [];
    while (!fin) {
      buffer.push(play(game.state, rng));
      const inp = buffer.length > delay / DT ? buffer.shift() : { lr: 0, fb: 0 };
      const ev = game.step(DT, inp);
      fin = ev.find(e => e.type === 'finish');
    }
    score += fin.score; hits += fin.hits; gates += fin.hits + fin.misses; level += fin.level; combo += fin.bestStreak;
  }
  rows.push({ speler: name, score: Math.round(score / RUNS), 'gehaald %': (hits / gates * 100).toFixed(1), poortjes: (gates / RUNS).toFixed(1), eindniveau: (level / RUNS).toFixed(2), 'beste combo': (combo / RUNS).toFixed(1) });
}
console.table(rows);
const idle = rows.find(r => r.speler === 'stilstaan').score;
const best = rows.find(r => r.speler === 'perfect').score;
console.log(`Stilstaan haalt ${(idle / best * 100).toFixed(0)}% van de perfecte score (doel: onder 25%). Punten per poortje: ${GAME.points}.`);
