// Menu's bedienen met het board: vier 'knoppen' (voor, achter, links, rechts).
// Houd het board schuin in één richting tot de ring vol is. Na een keuze moet je eerst
// weer recht staan voordat er iets nieuws gekozen kan worden, zodat een knop nooit
// doorschiet naar het volgende scherm.
import { TILT_MENU } from './config.js';

const DIRS = ['up', 'down', 'left', 'right'];

export function createTiltMenu(root) {
  let armed = false;     // pas actief na even recht staan
  let neutralFor = 0;
  let holdDir = null;
  let holdFor = 0;
  let lastKey = '';

  const slots = {};
  for (const d of DIRS) slots[d] = root.querySelector('.tm-' + d);
  const dot = root.querySelector('.tm-dot');
  let current = null;
  // Klikken of tikken op een keuze werkt ook (handig met muis of toetsenbord).
  for (const d of DIRS) {
    slots[d].addEventListener('click', () => {
      const opt = current && current[d];
      if (!opt) return;
      armed = false; neutralFor = 0; holdDir = null; holdFor = 0;
      flash(d);
      opt[1]();
    });
  }

  function direction(lr, fb) {
    const ax = Math.abs(lr), ay = Math.abs(fb);
    if (Math.max(ax, ay) < TILT_MENU.threshold) return null;
    if (ax >= ay) return ay <= ax * TILT_MENU.crossLimit ? (lr > 0 ? 'right' : 'left') : null;
    return ax <= ay * TILT_MENU.crossLimit ? (fb > 0 ? 'up' : 'down') : null;
  }

  // options: { up: [label, fn], ... } of null. Geeft niets terug; roept de gekozen fn aan.
  function update(dt, tilt, options) {
    const key = options ? DIRS.map(d => (options[d] ? d + ':' + options[d][0] : '')).join('|') : '';
    if (key !== lastKey) {
      // Ander scherm of andere keuzes: opnieuw beginnen en eerst recht staan.
      lastKey = key; armed = false; neutralFor = 0; holdDir = null; holdFor = 0;
      render(options);
    }
    current = options;
    if (!options) return;
    const lr = tilt.lr || 0, fb = tilt.fb || 0;
    dot.style.transform = `translate(${lr * 40}px, ${-fb * 40}px)`;

    const isNeutral = Math.abs(lr) < TILT_MENU.neutral && Math.abs(fb) < TILT_MENU.neutral;
    if (!armed) {
      neutralFor = isNeutral ? neutralFor + dt : 0;
      if (neutralFor >= TILT_MENU.rearmSeconds) armed = true;
      root.classList.toggle('armed', armed);
      setProgress(null, 0);
      return;
    }
    const dir = direction(lr, fb);
    if (dir && options[dir]) {
      if (dir !== holdDir) { holdDir = dir; holdFor = 0; }
      holdFor += dt;
      setProgress(dir, Math.min(1, holdFor / TILT_MENU.holdSeconds));
      if (holdFor >= TILT_MENU.holdSeconds) {
        const fn = options[dir][1];
        armed = false; neutralFor = 0; holdDir = null; holdFor = 0;
        root.classList.remove('armed');
        setProgress(null, 0);
        flash(dir);
        fn();
      }
    } else {
      holdDir = null; holdFor = 0;
      setProgress(null, 0);
    }
  }

  function setProgress(dir, p) {
    for (const d of DIRS) {
      const v = d === dir ? p : 0;
      slots[d].style.setProperty('--p', v);
      slots[d].classList.toggle('holding', d === dir && p > 0);
    }
  }

  function flash(dir) {
    const el = slots[dir];
    el.classList.remove('chosen'); void el.offsetWidth; el.classList.add('chosen');
  }

  function render(options) {
    root.hidden = !options;
    document.body.classList.toggle('board-menu', !!options);
    root.classList.remove('armed');
    for (const d of DIRS) {
      const opt = options && options[d];
      slots[d].hidden = !opt;
      if (opt) slots[d].querySelector('.tm-label').textContent = opt[0];
    }
  }

  return { update };
}
