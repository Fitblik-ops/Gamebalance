// Haalbaarheid: kan een perfecte speler (zonder reactietijd) elk ingrediënt halen op elk niveau?
// Gebruik: node tools/reach.mjs [runs per niveau]
import { createGame } from '../js/game.js';
import { CARVE, SPEED, DIFFICULTY } from '../js/config.js';

const RUNS = Number(process.argv[2]) || 150;
const DT = 1 / 60;
const rows = [];
// 'beheerst': de speler houdt zijn snelheid onder SPEED.control (dat is de belofte: dan is alles haalbaar).
// 'vrij': de speler stuurt alleen naar de ingrediënten en remt nergens extra (laat zien wat te hard gaan kost).
for (const mode of ['beheerst', 'vrij']) for (const skill of ['pro', 'supereasy']) {
  for (const L of (process.env.LEVELS ? process.env.LEVELS.split(',').map(Number) : [1, 5, 10, 15, 20, 25, 30, 35, DIFFICULTY.max])) {
    let hits = 0, total = 0, worst = 1, vsum = 0, vn = 0;
    for (let r = 0; r < RUNS; r++) {
      let seed = r * 7919 + L;
      const rng = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
      const game = createGame(rng);
      game.start(L);
      game.state.skill = skill;
      game.state.easy = skill === 'supereasy';
      let fin = null, h = 0, n = 0;
      while (!fin) {
        game.state.level = L; // niveau vastzetten
        const s = game.state;
        const next = s.gates.filter(g => !g.passed).sort((a, b) => b.z - a.z)[0];
        const lr = next ? Math.max(-1, Math.min(1, (next.x - s.boardX - s.vx * CARVE.anticipate) / (CARVE.width * 0.5))) : 0;
        if (mode === 'beheerst') s.speed = Math.min(s.speed, SPEED.control);
        vsum += s.speed; vn++;
        for (const ev of game.step(DT, { lr, fb: 0 })) {
          if (ev.type === 'gate') { n++; if (ev.hit) h++; }
          if (ev.type === 'finish') fin = ev;
        }
      }
      hits += h; total += n; worst = Math.min(worst, n ? h / n : 1);
    }
    rows.push({ snelheid: mode, besturing: skill, niveau: L, 'gehaald %': (hits / total * 100).toFixed(1), 'slechtste run %': (worst * 100).toFixed(0), 'gem. km/u': (vsum / vn).toFixed(0) });
  }
}
console.table(rows);
