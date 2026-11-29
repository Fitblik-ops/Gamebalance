// Ringmenu: de standaard voor elk menu in Mount Chef.
// Keuzes staan in een ring rond een bord in het midden; de keuze bovenaan is geselecteerd.
// Board: links/rechts kantelen draait de ring één stap (daarna even pauze), naar voren
// vasthouden = kiezen, naar achteren vasthouden = terug (of: lager niveau bij de niveauknop).
// Touch/muis: veeg om te draaien; tik op een keuze, dan draait hij naar boven en opent hij.
import { TILT_MENU } from './config.js';

const RING = {
  stepHold: 0.45,   // zo lang schuin voordat de ring een stap draait
  stepPause: 1.0,   // daarna zo lang geen nieuwe stap, ook als je schuin blijft staan
  goHold: 1.0,      // naar voren/achteren vasthouden om te kiezen
  spin: 8,          // hoe vlot de ring naar zijn nieuwe stand draait
  tapOpenDelay: 520,
  swipe: 60,
};

export function createRingMenu(root) {
  let spec = null;
  let items = [];
  let sel = 0, pos = 0;
  let armed = false, neutralFor = 0, holdDir = null, holdFor = 0, pause = 0;
  let lastKey = '';
  let pendingOpen = null;
  const remembered = new Map(); // per menu de laatst gekozen keuze
  const els = [];
  const dot = root.querySelector('.ring-dot');
  const track = root.querySelector('.ring-items');
  const wrap = i => { const n = items.length || 1; return ((i % n) + n) % n; };
  const current = () => items[wrap(sel)];

  function build() {
    track.innerHTML = '';
    els.length = 0;
    items.forEach((it, i) => {
      const b = document.createElement('button');
      b.className = 'ring-item';
      b.type = 'button';
      b.dataset.id = it.id;
      b.innerHTML = '<span class="ri-icon"></span><span class="ri-label"></span>';
      b.addEventListener('click', e => { e.stopPropagation(); if (!moved) tapItem(i); });
      track.appendChild(b);
      els.push(b);
    });
  }

  function select(i) {
    // De kortste weg rond de ring, zodat hij nooit de verkeerde kant op draait.
    const n = items.length;
    let delta = wrap(i) - wrap(sel);
    if (delta > n / 2) delta -= n;
    if (delta < -n / 2) delta += n;
    if (!delta) return;
    sel += delta;
    render();
  }

  function tapItem(i) {
    clearTimeout(pendingOpen);
    if (wrap(i) === wrap(sel)) { go('up'); return; }
    select(i);
    pendingOpen = setTimeout(() => go('up'), RING.tapOpenDelay);
  }

  // 'up' = kiezen (of hoger niveau), 'down' = terug (of lager niveau).
  function go(dir) {
    clearTimeout(pendingOpen);
    const it = current();
    if (!it) return;
    const fn = dir === 'up' ? (it.up || it.action) : (it.down || spec?.back);
    if (!fn) return;
    const el = els[wrap(sel)];
    el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
    fn();
  }

  function render() {
    items.forEach((it, i) => {
      els[i].querySelector('.ri-icon').textContent = it.icon;
      els[i].querySelector('.ri-label').textContent = it.label;
      els[i].classList.toggle('sel', i === wrap(sel));
      els[i].classList.toggle('locked', !!it.locked);
      els[i].classList.toggle('updown', !!(it.up && it.down));
    });
    remembered.set(spec?.key, current()?.id);
    spec?.onSelect?.(current());
  }

  function layout() {
    const n = items.length;
    if (!n) return;
    const w = root.clientWidth, h = root.clientHeight;
    const rx = Math.min(w * 0.42, h * 1.0), ry = h * 0.39;
    items.forEach((it, i) => {
      let rel = ((i - pos) % n + n) % n; if (rel > n / 2) rel -= n;
      const a = -Math.PI / 2 + rel * (2 * Math.PI / n);
      const near = Math.max(0, 1 - Math.abs(rel));
      els[i].style.transform = `translate(-50%, -50%) translate(${Math.cos(a) * rx}px, ${Math.sin(a) * ry}px) scale(${0.78 + near * 0.32})`;
      els[i].style.zIndex = String(10 + Math.round(near * 10));
      els[i].style.opacity = String(0.62 + near * 0.38);
    });
  }

  // Vegen met de vinger of muis: elke ~60 px een stap.
  let downX = null, downY = 0, moved = false;
  // Vegen werkt overal op het scherm zolang de ring zichtbaar is.
  // Vinger: touch-events, want de browser breekt pointer-events af (pointercancel) zodra hij een
  // horizontale veeg als scrollen of 'terug' ziet. Touch-events blijven dan gewoon doorkomen.
  const start = (x, y) => { if (root.hidden) return; downX = x; downY = y; moved = false; };
  const move = (x, y) => {
    if (downX == null) return;
    const dx = x - downX;
    if (Math.abs(dx) > RING.swipe && Math.abs(dx) > Math.abs(y - downY)) {
      moved = true;
      clearTimeout(pendingOpen);
      select(sel + (dx < 0 ? 1 : -1));
      downX = x;
    }
  };
  const up = () => { downX = null; };
  document.addEventListener('touchstart', e => { const t = e.touches[0]; if (t && e.touches.length === 1) start(t.clientX, t.clientY); }, { passive: true });
  document.addEventListener('touchmove', e => {
    const t = e.touches[0];
    if (!t || downX == null) return;
    // Horizontaal vegen is voor de ring: niet laten scrollen of 'terug' laten gaan.
    if (e.cancelable && Math.abs(t.clientX - downX) > Math.abs(t.clientY - downY)) e.preventDefault();
    move(t.clientX, t.clientY);
  }, { passive: false });
  document.addEventListener('touchend', up);
  document.addEventListener('touchcancel', up);
  // Muis (en pen): pointer-events.
  document.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') start(e.clientX, e.clientY); });
  document.addEventListener('pointermove', e => { if (e.pointerType !== 'touch') move(e.clientX, e.clientY); });
  document.addEventListener('pointerup', e => { if (e.pointerType !== 'touch') up(); });
  document.addEventListener('pointercancel', e => { if (e.pointerType !== 'touch') up(); });

  function setProgress(dir, p) {
    root.style.setProperty('--go', dir === 'up' ? p : 0);
    root.style.setProperty('--back', dir === 'down' ? p : 0);
  }

  // next: { key, items: [{ id, icon, label, action, up?, down?, locked? }], back?, onSelect?, start? } of null.
  function update(dt, tilt, next) {
    const key = next ? next.key + ':' + next.items.map(i => i.id).join('|') : '';
    spec = next;
    if (key !== lastKey) {
      lastKey = key;
      items = next ? next.items : [];
      root.hidden = !next;
      document.body.classList.toggle('ring-menu', !!next);
      document.body.dataset.ring = next ? next.key : '';
      armed = false; neutralFor = 0; holdDir = null; holdFor = 0; pause = 0;
      build();
      const keepId = next ? (remembered.get(next.key) ?? next.start) : null;
      const keep = items.findIndex(i => i.id === keepId);
      sel = pos = keep >= 0 ? keep : 0;
      setProgress(null, 0);
      if (next) render();
    }
    if (!next) return;
    items = next.items; // labels kunnen veranderen (muziek aan/uit, niveau)
    render();
    pos += (sel - pos) * Math.min(1, dt * RING.spin);
    layout();

    const lr = tilt.lr || 0, fb = tilt.fb || 0;
    if (dot) dot.style.transform = `translate(${lr * 30}px, ${-fb * 30}px)`;
    pause = Math.max(0, pause - dt);
    const neutral = Math.abs(lr) < TILT_MENU.neutral && Math.abs(fb) < TILT_MENU.neutral;
    if (!armed) {
      neutralFor = neutral ? neutralFor + dt : 0;
      if (neutralFor >= TILT_MENU.rearmSeconds) armed = true;
      root.classList.toggle('armed', armed);
      setProgress(null, 0);
      return;
    }
    const ax = Math.abs(lr), ay = Math.abs(fb);
    let dir = null;
    if (Math.max(ax, ay) >= TILT_MENU.threshold) {
      if (ax >= ay && ay <= ax * TILT_MENU.crossLimit) dir = lr > 0 ? 'right' : 'left';
      else if (ay > ax && ax <= ay * TILT_MENU.crossLimit) dir = fb > 0 ? 'up' : 'down';
    }
    if (dir !== holdDir) { holdDir = dir; holdFor = 0; }
    if (!dir) { setProgress(null, 0); return; }
    holdFor += dt;
    if (dir === 'up' || dir === 'down') {
      const it = current();
      const can = dir === 'up' ? !!(it?.up || it?.action) : !!(it?.down || spec.back);
      if (!can) { setProgress(null, 0); return; }
      setProgress(dir, Math.min(1, holdFor / RING.goHold));
      if (holdFor >= RING.goHold) {
        armed = false; neutralFor = 0; holdDir = null; holdFor = 0;
        root.classList.remove('armed');
        setProgress(null, 0);
        go(dir);
      }
    } else if (pause <= 0 && holdFor >= RING.stepHold) {
      // Eén stap, dan even pauze: zo schiet je niet door naar een keuze die je niet wilt.
      select(sel + (dir === 'right' ? 1 : -1));
      pause = RING.stepPause;
      holdFor = 0;
    }
  }

  // Zet een menu op een bepaalde keuze (ook als het menu nog niet zichtbaar is).
  function focus(key, id) {
    remembered.set(key, id);
    if (spec?.key === key) { const i = items.findIndex(x => x.id === id); if (i >= 0) select(i); }
  }

  return {
    update, focus,
    get selectedId() { return current()?.id; },
  };
}
