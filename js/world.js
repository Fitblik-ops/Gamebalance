// 3D-wereld met Three.js: piste, decor, speler, poortjes, sneeuw en camera.
// Leest alleen de spelstaat; past die nooit aan.
import * as THREE from '../vendor/three.module.min.js';
import { GATES } from './config.js';

export function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.15));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8bc8e8);
  scene.fog = new THREE.Fog(0x8bc8e8, 30, 110);

  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 180);
  camera.position.set(0, 6, 11);

  scene.add(new THREE.HemisphereLight(0xe4f7ff, 0x65758b, 2));
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(-8, 15, 8);
  scene.add(sun);

  // Gedeelde materialen: scheelt honderden losse materialen en draw-state-wissels.
  const M = {
    snow: new THREE.MeshStandardMaterial({ color: 0xf5fbff, roughness: 0.96 }),
    snowCap: new THREE.MeshStandardMaterial({ color: 0xf5fbff, flatShading: true, roughness: 0.9 }),
    peaks: [0x6c91a9, 0x54768f, 0x8aaabd].map(c => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 1 })),
    edge: new THREE.MeshStandardMaterial({ color: 0xd5eaf2, roughness: 1 }),
    blueEdge: new THREE.MeshStandardMaterial({ color: 0xa9cbdc, roughness: 1 }),
    trunk: new THREE.MeshStandardMaterial({ color: 0x55483e }),
    leaves: [0x174b43, 0x236454, 0x2e725f].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 1 })),
    treeSnow: new THREE.MeshStandardMaterial({ color: 0xeaf6f8, roughness: 1 }),
  };

  // Piste
  const snow = new THREE.Mesh(new THREE.PlaneGeometry(42, 190, 1, 1), M.snow);
  snow.rotation.x = -Math.PI / 2;
  snow.position.set(0, -0.05, -58);
  scene.add(snow);

  // Bergen
  const peakGeo = new THREE.ConeGeometry(1, 1, 6);
  const capGeo = new THREE.ConeGeometry(0.47, 0.43, 6);
  function mountain(x, z, sx, sy, sz, mat) {
    const group = new THREE.Group();
    const m = new THREE.Mesh(peakGeo, mat);
    m.scale.set(sx, sy, sz); m.position.y = sy * 0.48 - 1; group.add(m);
    const cap = new THREE.Mesh(capGeo, M.snowCap);
    cap.scale.set(sx * 1.05, sy * 0.35, sz * 1.05); cap.position.y = sy * 0.78 - 1; group.add(cap);
    group.position.set(x, 0, z);
    scene.add(group);
  }
  for (let i = 0; i < 15; i++) {
    const z = -12 - i * 9;
    mountain(-19 - (i % 3) * 2, z, 10, 16 + (i % 4) * 4, 10, M.peaks[i % 3]);
    mountain(19 + (i % 2) * 2, z - 3, 11, 18 + (i % 5) * 3, 11, M.peaks[(i + 1) % 3]);
  }
  const sunOrb = new THREE.Mesh(new THREE.SphereGeometry(2.1, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff0d2 }));
  sunOrb.position.set(-13, 13, -42);
  scene.add(sunOrb);

  // Pisteranden
  for (const side of [-1, 1]) {
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.32, 180), M.edge);
    edge.position.set(side * 7.3, 0.08, -58); scene.add(edge);
    const blue = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.18, 180), M.blueEdge);
    blue.position.set(side * 7.08, 0.04, -58); scene.add(blue);
  }

  // Groeven in de piste: periodiek, zodat ze naadloos mee kunnen schuiven.
  const GROOVE_SEG = 4.7, GROOVE_PERIOD = GROOVE_SEG * 8;
  const grooves = new THREE.Group();
  for (let i = 0; i < 13; i++) {
    const x = -5.7 + i * 0.95;
    const pts = [];
    for (let j = 0; j <= 34; j++) pts.push(new THREE.Vector3(x + Math.sin(j * Math.PI / 4 + i) * 0.12, 0.012, 12 - j * GROOVE_SEG));
    grooves.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: i % 3 === 0 ? 0xd1e7f0 : 0xe5f2f7, transparent: true, opacity: 0.72 })));
  }
  scene.add(grooves);

  // Pistemarkeringen langs de rand: het sterkste signaal voor snelheid.
  const STAKE_GAP = 8, STAKES = 18;
  const stakeGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.1, 6);
  const stakeMats = [new THREE.MeshStandardMaterial({ color: 0xff8a3d, roughness: 0.6 }), new THREE.MeshStandardMaterial({ color: 0x2b6cb0, roughness: 0.6 })];
  const stakes = [];
  for (let i = 0; i < STAKES; i++) {
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(stakeGeo, stakeMats[i % 2]);
      m.position.set(s * 6.75, 0.55, 10 - i * STAKE_GAP);
      m.userData.baseZ = 10 - i * STAKE_GAP;
      scene.add(m); stakes.push(m);
    }
  }

  // Bomen
  const trunkGeo = new THREE.CylinderGeometry(0.09, 0.15, 1.15, 6);
  const tierGeo = [0, 1, 2].map(k => new THREE.ConeGeometry(0.92 - k * 0.17, 1.55 - k * 0.18, 7));
  const tierSnowGeo = [0, 1, 2].map(k => new THREE.ConeGeometry(0.56 - k * 0.1, 0.42, 7));
  const TREE_ROWS = 34, TREE_GAP = 4.4, TREE_SPAN = TREE_ROWS * TREE_GAP;
  const trees = [];
  for (let i = 0; i < TREE_ROWS; i++) {
    const z = 10 - i * TREE_GAP;
    for (const side of [-1, 1]) {
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(trunkGeo, M.trunk); trunk.position.y = 0.55; tree.add(trunk);
      for (let k = 0; k < 3; k++) {
        const cone = new THREE.Mesh(tierGeo[k], M.leaves[k]); cone.position.y = 1.05 + k * 0.53; tree.add(cone);
        const cap = new THREE.Mesh(tierSnowGeo[k], M.treeSnow); cap.position.set(0, 1.55 + k * 0.53, 0.015); tree.add(cap);
      }
      tree.position.set(side * (8.1 + (i % 4) * 0.75), 0, z);
      tree.rotation.y = (i % 5) * 0.16;
      tree.userData.baseZ = z;
      scene.add(tree); trees.push(tree);
    }
  }

  // Glinsteringen
  const glints = [];
  for (let i = 0; i < 180; i++) glints.push((Math.random() - 0.5) * 13, Math.random() * 5 - 1, -Math.random() * 125);
  const glintGeo = new THREE.BufferGeometry();
  glintGeo.setAttribute('position', new THREE.Float32BufferAttribute(glints, 3));
  scene.add(new THREE.Points(glintGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.075, transparent: true, opacity: 0.65 })));

  // Speler: board met marker
  const board = new THREE.Group();
  scene.add(board);
  const mat = (color, roughness = 0.72, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  // Het board ligt in de rijrichting; de chef staat er zijwaarts op, zoals een echte snowboarder.
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 2.0), mat(0x102c43, 0.34, 0.25)); deck.position.y = 0.48; board.add(deck);
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.018, 1.6), mat(0x31b6b2, 0.38, 0.15)); top.position.set(0, 0.55, 0); board.add(top);
  for (const z of [-0.36, 0.36]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.09, 0.26), mat(0x172b3b, 0.5)); b.position.set(0, 0.6, z); board.add(b);
  }
  // De chef: low-poly kok met koksmuts, in snowboardhouding (zijwaarts, door de knieën).
  const chef = new THREE.Group();
  const white = mat(0xf7f9fb, 0.6), skin = mat(0xf0c39a, 0.7), pants = mat(0x1d3557, 0.7), scarf = mat(0xe63946, 0.5), dark = mat(0x22303c, 0.6);
  for (const x of [-0.3, 0.3]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.55, 8), pants);
    leg.position.set(x * 1.2, 0.86, 0); leg.rotation.z = x > 0 ? -0.22 : 0.22; chef.add(leg);
  }
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.62, 10), white);
  torso.position.y = 1.42; chef.add(torso);
  for (const y of [1.3, 1.45, 1.6]) {
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), dark); btn.position.set(0, y, 0.27); chef.add(btn);
  }
  const neck = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.06, 6, 12), scarf);
  neck.rotation.x = Math.PI / 2; neck.position.y = 1.74; chef.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), skin); head.position.y = 1.93; chef.add(head);
  const toqueBand = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.16, 12), white); toqueBand.position.y = 2.14; chef.add(toqueBand);
  for (const [x, z] of [[0, 0], [-0.1, 0.06], [0.1, 0.06], [0, -0.1]]) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), white); puff.position.set(x, 2.3, z); chef.add(puff);
  }
  // Armen gespreid voor balans.
  for (const sgn of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.55, 8), white);
    arm.position.set(sgn * 0.42, 1.5, 0); arm.rotation.z = sgn * 1.1; chef.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), skin); hand.position.set(sgn * 0.66, 1.38, 0); chef.add(hand);
  }
  chef.rotation.y = -Math.PI / 2; // benen in de rijrichting, borst naar de zijkant
  chef.scale.setScalar(0.95);
  board.add(chef);

  // Ingrediënten op de piste: een emoji die boven de sneeuw zweeft, met een ring die laat zien
  // waar je moet rijden om hem te pakken (straal = raakvenster, binnenste cirkel = perfect).
  const RING_COLOR = 0x1e9fd0;
  const ringGeo = new THREE.RingGeometry(GATES.poleHalfWidth - 0.16, GATES.poleHalfWidth, 40);
  const coreGeo = new THREE.CircleGeometry(GATES.perfectHalfWidth, 28);
  const shadowGeo = new THREE.CircleGeometry(0.42, 20);
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x5b7a99, transparent: true, opacity: 0.28, depthWrite: false });
  // Emoji-texturen worden per emoji hergebruikt.
  const emojiTex = new Map();
  function emojiTexture(emoji) {
    if (!emojiTex.has(emoji)) {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const ctx = c.getContext('2d');
      ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.beginPath(); ctx.arc(64, 64, 60, 0, Math.PI * 2); ctx.fill();
      ctx.font = '80px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(emoji, 64, 70);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      emojiTex.set(emoji, t);
    }
    return emojiTex.get(emoji);
  }

  function makeGate() {
    const g = new THREE.Group();
    const flat = m => { m.rotation.x = -Math.PI / 2; return m; };
    const ring = flat(new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: RING_COLOR, transparent: true, opacity: 0.85, depthWrite: false })));
    ring.position.y = 0.03; g.add(ring);
    const core = flat(new THREE.Mesh(coreGeo, new THREE.MeshBasicMaterial({ color: 0xffcf78, transparent: true, opacity: 0.6, depthWrite: false })));
    core.position.y = 0.025; g.add(core);
    const shadow = flat(new THREE.Mesh(shadowGeo, shadowMat)); shadow.position.y = 0.02; g.add(shadow);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
    sprite.scale.set(1.5, 1.5, 1); sprite.position.y = 1.05; sprite.visible = false;
    g.add(sprite);
    Object.assign(g.userData, { sprite, ring, core, shadow, emoji: null });
    scene.add(g);
    return g;
  }
  const gateMeshes = [];
  const RESULT_COLORS = { hit: 0x4ade80, perfect: 0xffcf78, miss: 0xef4444 };
  const wrap = (z, lo, hi) => { const span = hi - lo; return lo + ((((z - lo) % span) + span) % span); };

  // Sneeuwvlokken
  const FLAKES = 150;
  const flakePos = new Float32Array(FLAKES * 3);
  for (let i = 0; i < FLAKES; i++) {
    flakePos[i * 3] = (Math.random() - 0.5) * 15;
    flakePos[i * 3 + 1] = Math.random() * 7;
    flakePos[i * 3 + 2] = -Math.random() * 95;
  }
  const flakeGeo = new THREE.BufferGeometry();
  flakeGeo.setAttribute('position', new THREE.BufferAttribute(flakePos, 3));
  scene.add(new THREE.Points(flakeGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.055, transparent: true, opacity: 0.7, depthWrite: false })));

  function resize() {
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
  else window.addEventListener('resize', resize, { passive: true });

  // Zet de wereld in lijn met de spelstaat en tekent één frame.
  function render(state, dt, now, emojiFor = () => null) {
    while (gateMeshes.length < state.gates.length) gateMeshes.push(makeGate());
    state.gates.forEach((g, i) => {
      const mesh = gateMeshes[i];
      mesh.position.set(g.x, 0, g.z);
      const { sprite: sp, ring, core, shadow } = mesh.userData;
      const emoji = emojiFor(g.item);
      if (emoji !== mesh.userData.emoji) {
        mesh.userData.emoji = emoji;
        sp.visible = !!emoji;
        if (emoji) { sp.material.map = emojiTexture(emoji); sp.material.needsUpdate = true; }
      }
      const since = g.result ? state.distance - g.resultAt : 0;
      const bob = Math.sin(now * 0.004 + i) * 0.1;
      if (g.result === 'hit' || g.result === 'perfect') {
        // Gepakt: het ingrediënt springt omhoog naar de kok en verdwijnt.
        const t = Math.min(1, since / 5);
        sp.position.y = 1.05 + t * 2.2;
        sp.scale.setScalar(1.5 * (1 - t * 0.7));
        sp.material.opacity = 1 - t;
        sp.visible = !!emoji && t < 1;
        shadow.visible = false;
        ring.material.color.setHex(RESULT_COLORS[g.result]);
        ring.material.opacity = 0.9 * (1 - t);
        ring.scale.setScalar(1 + t * 0.6);
        core.visible = false;
      } else if (g.result === 'miss') {
        sp.position.y = 1.05; sp.scale.setScalar(1.2);
        sp.material.opacity = 0.35;
        ring.material.color.setHex(RESULT_COLORS.miss);
        ring.material.opacity = 0.5; ring.scale.setScalar(1);
        core.visible = false; shadow.visible = true;
      } else {
        sp.position.y = 1.05 + bob; sp.scale.setScalar(1.5);
        sp.material.opacity = 1;
        sp.visible = !!emoji;
        ring.material.color.setHex(RING_COLOR);
        ring.material.opacity = 0.85; ring.scale.setScalar(1);
        core.visible = true; shadow.visible = !!emoji;
      }
    });

    // Decor schuift mee met de afgelegde afstand.
    const d = state.distance;
    for (const t of trees) t.position.z = wrap(t.userData.baseZ + d, 12 - TREE_SPAN, 12);
    for (const m of stakes) m.position.z = wrap(m.userData.baseZ + d, 12 - STAKES * STAKE_GAP, 12);
    grooves.position.z = d % GROOVE_PERIOD;

    board.position.set(state.boardX, 0, 3);
    board.rotation.set(state.pitch, 0, state.roll);

    const p = flakeGeo.attributes.position;
    const flow = state.running ? Math.max(5, state.speed * 0.62) : 0;
    for (let i = 0; i < p.count; i++) {
      let z = p.getZ(i) + flow * dt;
      if (z > 9) z = -90 - Math.random() * 8;
      p.setZ(i, z);
      p.setX(i, p.getX(i) + Math.sin(now * 0.0007 + i) * dt * 0.12);
    }
    p.needsUpdate = true;

    // Camera volgt het board; frame-onafhankelijk gedempt (oorspronkelijk per frame bij 30 fps).
    const k = (perFrame) => 1 - Math.pow(1 - perFrame, dt * 30);
    const targetFov = state.running ? Math.min(70, 62 + (state.speed - 30) * 0.28) : 62;
    camera.fov += (targetFov - camera.fov) * k(0.04);
    camera.updateProjectionMatrix();
    camera.position.x += (state.boardX * 0.30 - camera.position.x) * k(0.045);
    camera.position.y += (6.2 - camera.position.y) * k(0.035);
    camera.lookAt(state.boardX * 0.25, 1, -16);
    renderer.render(scene, camera);
  }

  return { renderer, resize, render };
}
