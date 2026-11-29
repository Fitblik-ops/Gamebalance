// Ringmenu rond het Mount Chef-bord. De keuze bovenaan is geselecteerd.
// Board: links/rechts kantelen draait de ring, naar voren vasthouden = gaan.
// Touch/muis: veeg om te draaien; tik op een keuze, dan draait hij naar boven en opent hij.
import { TILT_MENU } from './config.js';

const RING = { stepHold: 0.35, goHold: 1.0, spin: 9, tapOpenDelay: 480, swipe: 40 };

export function createRingMenu(root, noteEl) {
  let items = [];
  let sel = 0;          // index van de geselecteerde keuze
  let pos = 0;          // getekende positie (loopt vloeiend naar sel)
  let armed = false, neutralFor = 0, holdDir = null, holdFor = 0;
  let lastKey = '';
  let pendingOpen = null;
  let remembered = null; // laatst gekozen keuze, ook als het menu even weg was
  const els = [];
  const dot = root.querySelector('.ring-dot');
  const track = root.querySelector('.ring-items');

  function wrap(i) { const n = items.length || 1; return ((i % n) + n) % n; }

  function build() {
    track.innerHTML = '';
    els.length = 0;
    items.forEach((it, i) => {
      const b = document.createElement('button');
      b.className = 'ring-item';
      b.type = 'button';
      b.dataset.id = it.id;
      b.innerHTML = `<span class="ri-icon">${it.icon}</span><span class="ri-label"></span>`;
      b.addEventListener('click', e => { e.stopPropagation(); if (!moved) tapItem(i); });
      track.appendChild(b);
      els.push(b);
    });
  }

  function select(i) {
    // Kies de kortste weg rond de ring, zodat hij niet de verkeerde kant op draait.
    const n = items.length;
    const target = wrap(i);
    let delta = target - wrap(sel);
    if (delta > n / 2) delta -= n;
    if (delta < -n / 2) delta += n;
    sel += delta;
    renderLabels();
  }

  function tapItem(i) {
    clearTimeout(pendingOpen);
    if (wrap(i) === wrap(sel)) { activate(); return; }
    select(i);
    pendingOpen = setTimeout(activate, RING.tapOpenDelay);
  }

  function activate() {
    clearTimeout(pendingOpen);
    const it = items[wrap(sel)];
    if (!it) return;
    const el = els[wrap(sel)];
    el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
    it.action();
  }

  function renderLabels() {
    items.forEach((it, i) => {
      els[i].querySelector('.ri-label').textContent = it.label;
      els[i].classList.toggle('sel', i === wrap(sel));
    });
    const cur = items[wrap(sel)];
    if (noteEl) noteEl.textContent = cur ? (cur.note || cur.label) : '';
  }

  function layout() {
    const n = items.length;
    if (!n) return;
    const w = root.clientWidth, h = root.clientHeight;
    const rx = Math.min(w * 0.40, h * 0.95), ry = h * 0.39;
    items.forEach((it, i) => {
      let rel = i - pos;
      rel = ((rel % n) + n) % n; if (rel > n / 2) rel -= n;
      const a = -Math.PI / 2 + rel * (2 * Math.PI / n);
      const x = Math.cos(a) * rx, y = Math.sin(a) * ry;
      const near = Math.max(0, 1 - Math.abs(rel)); // 1 bovenaan, 0 een plek verder
      const s = 0.78 + near * 0.32;
      els[i].style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px) scale(${s})`;
      els[i].style.zIndex = String(10 + Math.round(near * 10));
      els[i].style.opacity = String(0.6 + near * 0.4);
    });
  }

  // Vegen met de vinger (of muis).
  let downX = null, downY = 0, moved = false;
  root.addEventListener('pointerdown', e => { downX = e.clientX; downY = e.clientY; moved = false; });
  root.addEventListener('pointermove', e => {
    if (downX == null) return;
    const dx = e.clientX - downX;
    if (Math.abs(dx) > RING.swipe && Math.abs(dx) > Math.abs(e.clientY - downY)) {
      moved = true;
      clearTimeout(pendingOpen);
      select(sel + (dx < 0 ? 1 : -1));
      downX = e.clientX; // lange veeg = meerdere stappen
    }
  });
  const up = () => { downX = null; };
  root.addEventListener('pointerup', up);
  root.addEventListener('pointercancel', up);

  function setProgress(p) {
    root.style.setProperty('--go', p);
    root.classList.toggle('going', p > 0);
  }

  // items: [{ id, icon, label, note, action }] of null (ring verborgen).
  function update(dt, tilt, list) {
    const key = list ? list.map(i => i.id).join('|') : '';
    if (key !== lastKey) {
      if (items.length) remembered = items[wrap(sel)]?.id;
      const keepId = remembered;
      lastKey = key;
      items = list || [];
      root.hidden = !list;
      document.body.classList.toggle('ring-menu', !!list);
      armed = false; neutralFor = 0; holdDir = null; holdFor = 0;
      build();
      const keep = items.findIndex(i => i.id === keepId);
      sel = pos = keep >= 0 ? keep : 0;
      setProgress(0);
    }
    if (!list) return;
    items = list; // labels kunnen veranderen (muziek aan/uit)
    renderLabels();
    pos += (sel - pos) * Math.min(1, dt * RING.spin);
    layout();

    const lr = tilt.lr || 0, fb = tilt.fb || 0;
    if (dot) dot.style.transform = `translate(${lr * 30}px, ${-fb * 30}px)`;
    const neutral = Math.abs(lr) < TILT_MENU.neutral && Math.abs(fb) < TILT_MENU.neutral;
    if (!armed) {
      neutralFor = neutral ? neutralFor + dt : 0;
      if (neutralFor >= TILT_MENU.rearmSeconds) armed = true;
      root.classList.toggle('armed', armed);
      setProgress(0);
      return;
    }
    const ax = Math.abs(lr), ay = Math.abs(fb);
    let dir = null;
    if (Math.max(ax, ay) >= TILT_MENU.threshold) {
      if (ax >= ay && ay <= ax * TILT_MENU.crossLimit) dir = lr > 0 ? 'right' : 'left';
      else if (ay > ax && ax <= ay * TILT_MENU.crossLimit && fb > 0) dir = 'up';
    }
    if (dir !== holdDir) { holdDir = dir; holdFor = 0; }
    if (!dir) { setProgress(0); return; }
    holdFor += dt;
    if (dir === 'up') {
      setProgress(Math.min(1, holdFor / RING.goHold));
      if (holdFor >= RING.goHold) {
        armed = false; neutralFor = 0; holdDir = null; holdFor = 0;
        root.classList.remove('armed');
        setProgress(0);
        activate();
      }
    } else if (holdFor >= RING.stepHold) {
      // Blijf je schuin staan, dan draait hij rustig door.
      holdFor = RING.stepHold - 0.45;
      select(sel + (dir === 'right' ? 1 : -1));
    }
  }

  return { update, get selectedId() { return items[wrap(sel)]?.id; }, select(id) { const i = items.findIndex(x => x.id === id); if (i >= 0) select(i); } };
}
