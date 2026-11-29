// 3D-wereld met Three.js: piste, decor, speler, poortjes, sneeuw en camera.
// Leest alleen de spelstaat; past die nooit aan.
import * as THREE from '../vendor/three.module.min.js';
import { GATES, SPEED, RACE } from './config.js';
const RACE_JUMP_H = RACE.jumpHeight;

// Kleurcorrectie (iets meer verzadiging en contrast) in de shaders zelf, in plaats van een CSS-filter
// op het canvas. Zo'n filter kost op tv's elke frame een extra bewerking van het hele scherm; dit
// kost niets extra en ziet er hetzelfde uit (beide bewerkingen zijn lineair, dus ook met doorzichtigheid gelijk).
const GRADE = 'vec3 gC = gl_FragColor.rgb; float gL = dot(gC, vec3(0.2126, 0.7152, 0.0722)); gC = mix(vec3(gL), gC, 1.08); gl_FragColor.rgb = clamp((gC - 0.5) * 1.035 + 0.5, 0.0, 1.0);';
if (!THREE.ShaderChunk.colorspace_fragment.includes('gC')) THREE.ShaderChunk.colorspace_fragment += '\n' + GRADE;

// opts.lite: lichtere versie voor het raster bij 'Tegelijk' (meerdere werelden op één scherm).
export function createWorld(canvas, opts = {}) {
  const lite = !!opts.lite;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(lite ? 1 : Math.min(window.devicePixelRatio || 1, 1.25));
  // Filmische kleuren en echte schaduwen: het grootste verschil tussen 'speelgoed' en 'echt'.
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = !lite || !!opts.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const HORIZON = 0xcfe6f2;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(HORIZON);
  scene.fog = new THREE.Fog(HORIZON, 34, 150);

  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 320);
  camera.position.set(0, 6, 11);

  scene.add(new THREE.HemisphereLight(0xeaf6ff, 0x7d8fa6, 1.9));
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.3);
  sun.position.set(-10, 16, -14);
  sun.target.position.set(0, 0, -6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 26, bottom: -26, near: 1, far: 70 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);

  // Lucht: verloop van diepblauw boven naar licht bij de horizon.
  const sky = new THREE.Mesh(new THREE.SphereGeometry(280, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x3d8fd6) }, mid: { value: new THREE.Color(0x8cc4ea) }, bottom: { value: new THREE.Color(HORIZON) } },
    vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; varying float h; void main(){ vec3 c = h < 0.12 ? mix(bottom, mid, smoothstep(0.0, 0.12, h)) : mix(mid, top, smoothstep(0.12, 0.6, h)); gl_FragColor = vec4(c, 1.0); ' + GRADE + ' }',
  }));
  sky.renderOrder = -1;
  scene.add(sky);

  // Zon met zachte gloed, hoog aan de hemel boven het dal.
  const glow = document.createElement('canvas'); glow.width = glow.height = 256;
  const gctx = glow.getContext('2d');
  const grad = gctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, 'rgba(255,253,240,1)'); grad.addColorStop(0.16, 'rgba(255,248,220,1)');
  grad.addColorStop(0.22, 'rgba(255,236,190,0.55)'); grad.addColorStop(0.5, 'rgba(255,230,180,0.14)'); grad.addColorStop(1, 'rgba(255,230,180,0)');
  gctx.fillStyle = grad; gctx.fillRect(0, 0, 256, 256);
  const glowTex = new THREE.CanvasTexture(glow); glowTex.colorSpace = THREE.SRGBColorSpace;
  const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, fog: false, depthWrite: false, transparent: true }));
  sunSprite.scale.set(70, 70, 1);
  sunSprite.position.set(-34, 92, -240);
  sunSprite.renderOrder = 0;
  scene.add(sunSprite);

  // Gedeelde materialen: scheelt honderden losse materialen en draw-state-wissels.
  const M = {
    snow: new THREE.MeshStandardMaterial({ color: 0xf5fbff, roughness: 0.96 }),
    rock: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }),
    edge: new THREE.MeshStandardMaterial({ color: 0xd5eaf2, roughness: 1 }),
    blueEdge: new THREE.MeshStandardMaterial({ color: 0xa9cbdc, roughness: 1 }),
    trunk: new THREE.MeshStandardMaterial({ color: 0x55483e }),
    leaves: [0x174b43, 0x236454, 0x2e725f].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 1 })),
    treeSnow: new THREE.MeshStandardMaterial({ color: 0xeaf6f8, roughness: 1 }),
  };

  // Sneeuwtextuur: fijne korrel met glinsteringen en zachte ribbels van de pistebully.
  function snowTexture(ribbed) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d');
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, 256, 256);
    const img = x.getImageData(0, 0, 256, 256), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const py = (i / 4) >> 8;
      let v = 236 + Math.random() * 19;
      if (ribbed) v -= (Math.sin(py / 256 * Math.PI * 2 * 22) * 0.5 + 0.5) * 9;
      if (Math.random() < 0.004) v = 255;
      d[i] = v - 6; d[i + 1] = v - 2; d[i + 2] = Math.min(255, v + 4);
    }
    x.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }
  const pisteTex = snowTexture(true); pisteTex.repeat.set(3, 40);
  const powderTex = snowTexture(false); powderTex.repeat.set(8, 40);
  M.snow.map = pisteTex; M.snow.color.set(0xffffff);
  // Piste: geprepareerde sneeuw in het midden, iets blauwere poedersneeuw ernaast.
  const snow = new THREE.Mesh(new THREE.PlaneGeometry(15.4, 190, 1, 1), M.snow); // iets onder het terrein door: geen naad als de pisteranden weg zijn (race)
  snow.rotation.x = -Math.PI / 2;
  snow.position.set(0, -0.05, -58);
  snow.receiveShadow = true;
  scene.add(snow);

  // Bergen: grillige low-poly pieken met rots onder en sneeuw boven, in één mesh (geen losse kap).
  function rand(seed) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
  const ROCK = [0x7e98ae, 0x8ea6ba, 0x6d879e].map(c => new THREE.Color(c));
  const SNOW = [0xf4f9fc, 0xe3eef5].map(c => new THREE.Color(c));
  function mountainGeo(seed) {
    const r = rand(seed);
    const geo = new THREE.ConeGeometry(1, 1, 9, 5);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y > 0.49) continue; // top blijft een punt
      const k = 0.8 + r() * 0.4;
      pos.setX(i, pos.getX(i) * k); pos.setZ(i, pos.getZ(i) * k);
      if (y > -0.49) pos.setY(i, y + (r() - 0.5) * 0.08);
    }
    const g = geo.toNonIndexed();
    const p = g.attributes.position;
    const colors = new Float32Array(p.count * 3);
    const snowLine = -0.08 + r() * 0.14;
    for (let f = 0; f < p.count; f += 3) {
      const cy = (p.getY(f) + p.getY(f + 1) + p.getY(f + 2)) / 3;
      const c = cy > snowLine + (r() - 0.5) * 0.14 ? SNOW[f % 2] : ROCK[Math.floor(r() * ROCK.length)];
      for (let v = 0; v < 3; v++) c.toArray(colors, (f + v) * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }
  const peakGeos = [11, 23, 37, 51, 67].map(mountainGeo);
  function mountain(x, z, sx, sy, sz, i, mat = M.rock) {
    const m = new THREE.Mesh(peakGeos[i % peakGeos.length], mat);
    m.scale.set(sx, sy, sz);
    m.position.set(x, sy * 0.5 - 1.2, z);
    m.rotation.y = i * 0.7;
    scene.add(m);
  }
  // Berghellingen langs de piste: één doorlopend terrein per kant in plaats van losse kegels.
  // Vlak bij de piste golvende poedersneeuw, verderop stijgend naar grillige toppen. Rots waar het
  // te steil is voor sneeuw.
  function hash(x, y) { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); }
  function vnoise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y) { let s = 0, amp = 0.5, f = 1; for (let o = 0; o < 5; o++) { s += amp * vnoise(x * f, y * f); f *= 2.03; amp *= 0.5; } return s; }
  const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  const SNOW_C = new THREE.Color(0xf3f8fc), SNOW_SHADE = new THREE.Color(0xc9dcea), ROCK_C = new THREE.Color(0x5a6f82), ROCK_D = new THREE.Color(0x3f5164);
  for (const side of [-1, 1]) {
    const W = 75, L = 230;
    const geo = new THREE.PlaneGeometry(W, L, 90, 140);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i) + W / 2;          // afstand vanaf de pisterand
      const z = pos.getZ(i) - 95;
      const n = fbm(lx * 0.045 + (side > 0 ? 40 : 0), z * 0.035);
      const ridge = 1 - Math.abs(fbm(lx * 0.03 + 7, z * 0.022 + (side > 0 ? 13 : 0)) * 2 - 1);
      // De eerste ~4 m naast de piste is vlak: daar kan de racebaan doorheen slingeren.
      let h = smooth(6, 45, lx) * (6 + n * 26 + ridge * ridge * 22);
      h += smooth(4, 7, lx) * (vnoise(lx * 0.5, z * 0.5) - 0.5) * 0.6; // golvende poedersneeuw
      pos.setY(i, h);
    }
    geo.computeVertexNormals();
    const nrm = geo.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      const h = pos.getY(i), slope = 1 - nrm.getY(i);
      const rocky = smooth(0.32, 0.5, slope + (hash(i, 3) - 0.5) * 0.12) * smooth(2, 6, h);
      const c = SNOW_C.clone().lerp(SNOW_SHADE, Math.min(1, slope * 1.6));
      c.lerp(hash(i, 9) > 0.5 ? ROCK_C : ROCK_D, rocky);
      c.toArray(colors, i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
    terrain.position.set(side * (7.5 + W / 2), -0.03, -95);
    if (side < 0) terrain.scale.x = -1;
    terrain.receiveShadow = true;
    scene.add(terrain);
  }
  // Wolken: zachte slierten hoog in de lucht, die heel langzaam drijven.
  const cloudCanvas = document.createElement('canvas'); cloudCanvas.width = 256; cloudCanvas.height = 128;
  const cc = cloudCanvas.getContext('2d');
  for (let i = 0; i < 26; i++) {
    const x = 40 + Math.random() * 176, y = 50 + Math.random() * 40, r = 18 + Math.random() * 30;
    const g = cc.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    cc.fillStyle = g; cc.fillRect(0, 0, 256, 128);
  }
  const cloudTex = new THREE.CanvasTexture(cloudCanvas); cloudTex.colorSpace = THREE.SRGBColorSpace;
  const clouds = [];
  for (let i = 0; i < 7; i++) {
    const c = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, fog: false, transparent: true, depthWrite: false, opacity: 0.55 + Math.random() * 0.3 }));
    const w = 60 + Math.random() * 50;
    c.scale.set(w, w * 0.32, 1);
    c.position.set(-150 + i * 50 + Math.random() * 20, 55 + Math.random() * 30, -230 - Math.random() * 20);
    scene.add(c); clouds.push(c);
  }
  // Verre bergketen aan het eind van het dal: zelfde terrein-techniek, nevelig blauw en met sneeuwtoppen.
  {
    const geo = new THREE.PlaneGeometry(520, 80, 160, 24);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const haze = new THREE.Color(0xa9c6db), rock = new THREE.Color(0x6f8ea8), snowTop = new THREE.Color(0xeef5fa);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const depth = smooth(40, -40, z); // achterste rij het hoogst
      const ridge = 1 - Math.abs(fbm(x * 0.012 + 3, z * 0.02) * 2 - 1);
      const h = (20 + ridge * ridge * 70 + fbm(x * 0.03, z * 0.05) * 25) * depth;
      pos.setY(i, h);
      const c = rock.clone().lerp(snowTop, smooth(35, 60, h + (hash(i, 1) - 0.5) * 10)).lerp(haze, 0.35);
      c.toArray(colors, i * 3);
    }
    geo.computeVertexNormals();
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const far = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, fog: false }));
    far.position.set(0, -6, -250);
    scene.add(far);
  }

  // Pisteranden (niet in de race: daar is de afgezette baan de piste)
  const pisteEdges = [];
  for (const side of [-1, 1]) {
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.32, 180), M.edge);
    edge.position.set(side * 7.3, 0.08, -58); scene.add(edge);
    const blue = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.18, 180), M.blueEdge);
    blue.position.set(side * 7.08, 0.04, -58); scene.add(blue);
    pisteEdges.push(edge, blue);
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
  const tierGeo = [0, 1, 2, 3].map(k => new THREE.ConeGeometry(0.95 - k * 0.2, 1.4 - k * 0.2, 9));
  const tierSnowGeo = [0, 1, 2, 3].map(k => new THREE.ConeGeometry(0.6 - k * 0.12, 0.36, 9));
  const TREE_ROWS = 34, TREE_GAP = 4.4, TREE_SPAN = TREE_ROWS * TREE_GAP;
  const trees = [];
  for (let i = 0; i < TREE_ROWS; i++) {
    const z = 10 - i * TREE_GAP;
    for (const side of [-1, 1]) {
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(trunkGeo, M.trunk); trunk.position.y = 0.55; tree.add(trunk);
      for (let k = 0; k < 4; k++) {
        const cone = new THREE.Mesh(tierGeo[k], M.leaves[k % 3]); cone.position.y = 1.0 + k * 0.5; tree.add(cone);
        const cap = new THREE.Mesh(tierSnowGeo[k], M.treeSnow); cap.position.set(0, 1.42 + k * 0.5, 0.015); tree.add(cap);
      }
      tree.position.set(side * (8.1 + (i % 4) * 0.75 + ((i * 7) % 3) * 0.4), 0, z);
      tree.userData.baseX = tree.position.x;
      tree.rotation.y = (i % 5) * 0.16;
      tree.scale.setScalar(0.85 + ((i * 13 + (side > 0 ? 5 : 0)) % 7) * 0.09);
      tree.traverse(o => { if (o.isMesh) o.castShadow = true; });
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
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 1.7), mat(0x102c43, 0.34, 0.25)); deck.position.y = 0.48; board.add(deck);
  // Opgebogen neus en staart.
  for (const s of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.3), mat(0x102c43, 0.34, 0.25));
    tip.position.set(0, 0.53, s * 0.95); tip.rotation.x = s * -0.45; board.add(tip);
  }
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
  const jacket = mat(0xf7f9fb, 0.6); // eigen materiaal, zodat tegenstanders een gekleurd jasje kunnen krijgen
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.62, 10), jacket);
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
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.55, 8), jacket);
    arm.position.set(sgn * 0.42, 1.5, 0); arm.rotation.z = sgn * 1.1; chef.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), skin); hand.position.set(sgn * 0.66, 1.38, 0); chef.add(hand);
  }
  // Zachte schaduw onder board en kok.
  const blob = document.createElement('canvas'); blob.width = blob.height = 64;
  const bctx = blob.getContext('2d');
  const bg = bctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  bg.addColorStop(0, 'rgba(40,70,100,0.25)'); bg.addColorStop(1, 'rgba(40,70,100,0)');
  bctx.fillStyle = bg; bctx.fillRect(0, 0, 64, 64);
  const shadowBlob = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.6), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(blob), transparent: true, depthWrite: false }));
  shadowBlob.rotation.x = -Math.PI / 2; shadowBlob.position.y = 0.01;
  scene.add(shadowBlob);
  chef.rotation.y = Math.PI / 2; // regular: linkervoet voor, borst naar rechts
  chef.scale.setScalar(0.95);
  // Lichaam als eigen draaipunt op het board: zo kan de kok vóór het board de bocht inzetten.
  const body = new THREE.Group();
  body.position.y = 0.55;
  chef.position.y = -0.55;
  body.add(chef);
  board.add(body);
  board.traverse(o => { if (o.isMesh) o.castShadow = true; });
  const boardLift = -0.4; // board ligt op de sneeuw

  // Geesten: doorzichtige kopieën van de kok, voor 'Om de beurt' (de afdalingen van de spelers vóór jou).
  const ghostMeshes = [];
  // solid: een echte tegenstander in de race (niet doorzichtig, met een gekleurd jasje).
  // Naambordje boven een rijder: klein en half doorzichtig, met een stip in de kleur van de speler.
  function nameTag(color, name) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const x = c.getContext('2d');
    x.font = 'bold 34px sans-serif';
    const w = Math.min(248, x.measureText(name).width + 56);
    const left = (256 - w) / 2;
    x.fillStyle = 'rgba(8,24,40,0.62)';
    x.beginPath(); x.roundRect ? x.roundRect(left, 8, w, 48, 24) : x.rect(left, 8, w, 48); x.fill();
    x.fillStyle = '#' + new THREE.Color(color).getHexString(); x.beginPath(); x.arc(left + 24, 32, 9, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(name, left + 42, 34, w - 50);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, opacity: 0.9 }));
    tag.scale.set(1.6, 0.4, 1); tag.position.y = 2.75;
    return tag;
  }
  function makeGhost(color, label, solid, name) {
    const g = board.clone(true);
    if (solid) {
      const coat = new THREE.MeshStandardMaterial({ color, roughness: 0.55 });
      g.traverse(o => { if (o.isMesh && o.material === jacket) o.material = coat; });
    } else {
      const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.42, depthWrite: false });
      g.traverse(o => { if (o.isMesh) { o.material = m; o.castShadow = false; } });
    }
    if (name) g.add(nameTag(color, name));
    else {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const x = c.getContext('2d');
      x.fillStyle = '#' + new THREE.Color(color).getHexString(); x.beginPath(); x.arc(32, 32, 28, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#fff'; x.font = 'bold 38px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(label, 32, 34);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
      tag.scale.set(0.7, 0.7, 1); tag.position.y = 3.1;
      g.add(tag);
    }
    g.userData.key = ghostKey(color, label, solid, name);
    g.userData.fall = 0;
    scene.add(g);
    return g;
  }
  const ghostKey = (color, label, solid, name) => color + label + (solid ? 's' : '') + (name || '');
  function updateGhosts(list, dt = 0) {
    list.forEach((gh, i) => {
      let mesh = ghostMeshes[i];
      if (!mesh || mesh.userData.key !== ghostKey(gh.color, gh.label, gh.solid, gh.name)) {
        if (mesh) scene.remove(mesh);
        mesh = ghostMeshes[i] = makeGhost(gh.color, gh.label, gh.solid, gh.name);
      }
      mesh.visible = gh.z < 10 && gh.z > -120;
      mesh.position.set(gh.x, boardLift + (gh.y || 0), gh.z);
      mesh.rotation.order = 'YXZ';
      // Onderuit: de rijder ligt even op zijn zij.
      const u = mesh.userData;
      u.fall += ((gh.down ? 1 : 0) - u.fall) * Math.min(1, dt * 8);
      mesh.rotation.set(0, -(gh.edge || 0) * 1.0 + u.fall * 0.9, -(gh.edge || 0) * 0.42 + u.fall * 1.25);
    });
    for (let i = list.length; i < ghostMeshes.length; i++) if (ghostMeshes[i]) ghostMeshes[i].visible = false;
  }

  // Spoor in de sneeuw: een lint achter het board dat met de wereld mee schuift.
  const TRAIL = 90;
  const trailPts = [];
  const trailPos = new Float32Array(TRAIL * 2 * 3);
  const trailIdx = [];
  for (let i = 0; i < TRAIL - 1; i++) { const a = i * 2; trailIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  trailGeo.setIndex(trailIdx);
  const trail = new THREE.Mesh(trailGeo, new THREE.MeshBasicMaterial({ color: 0x9fbdd2, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide }));
  trail.frustumCulled = false;
  scene.add(trail);
  function updateTrail(state, worldMove) {
    for (const p of trailPts) p.z += worldMove;
    const last = trailPts[0];
    if (state.running && (!last || last.z - 3 > 0.35)) trailPts.unshift({ x: state.boardX, z: 3 });
    while (trailPts.length > TRAIL || (trailPts.length && trailPts[trailPts.length - 1].z > 14)) trailPts.pop();
    for (let i = 0; i < TRAIL; i++) {
      const p = trailPts[Math.min(i, trailPts.length - 1)] || { x: state.boardX, z: 3 };
      const q = trailPts[Math.min(i + 1, trailPts.length - 1)] || p;
      // Breedte loodrecht op de rijrichting.
      let dx = q.x - p.x, dz = q.z - p.z; const len = Math.hypot(dx, dz) || 1; dx /= len; dz /= len;
      const w = 0.16;
      const o = i * 6;
      trailPos[o] = p.x - dz * w; trailPos[o + 1] = 0.012; trailPos[o + 2] = p.z + dx * w;
      trailPos[o + 3] = p.x + dz * w; trailPos[o + 4] = 0.012; trailPos[o + 5] = p.z - dx * w;
    }
    trailGeo.attributes.position.needsUpdate = true;
  }

  // Bochten zoals een echte snowboarder (regular: linkervoet voor, borst naar rechts).
  // - Rechtdoor (niet sturen): board vlak, neus recht naar het dal, rustig rechtop.
  // - Sturen naar rechts = frontside: gewicht op de tenen, knieën en schouders naar voren (naar rechts),
  //   board op de tenenkant, neus draait naar rechts.
  // - Sturen naar links = backside: gewicht op de hielen, billen omlaag en naar achteren (naar links),
  //   board op de hielenkant, neus draait naar links.
  // - Wissel: eerst het lichaam (gewicht en schouders gaan naar de nieuwe kant), pas daarna kantelt
  //   het board naar de nieuwe kant en draait de neus mee. Zo zet een echte rider een bocht in.
  // De volgorde (houding → board → richting) zit in de spellogica (state.lean, state.edge);
  // hier tekenen we hem alleen, met wat extra demping voor als het spel stilstaat.
  const CARVE = { rate: 10, yawRate: 5, maxEdge: 0.42, maxYaw: 1.0 };
  let bodyLean = 0, edgeSm = 0, yawSm = 0, fallSm = 0;
  function updateCarve(state, dt) {
    if (dt <= 0) return;
    const k = Math.min(1, dt * CARVE.rate);
    // 1. Houding: gewicht en schouders gaan als eerste de bocht in.
    bodyLean += ((state.running ? state.lean || 0 : 0) - bodyLean) * k;
    // 2. Het board volgt: op de kant en de neus schuin de bocht in.
    edgeSm += ((state.running ? state.edge || 0 : 0) - edgeSm) * k;
    yawSm += (-edgeSm * CARVE.maxYaw - yawSm) * Math.min(1, dt * CARVE.yawRate);
    // 3. De richting (zijwaarts schuiven) volgt daarna vanzelf uit de spellogica.

    // Race: onderuit = even op je zij in de sneeuw.
    fallSm += ((state.down > 0 ? 1 : 0) - fallSm) * Math.min(1, dt * 8);
    board.rotation.order = 'YXZ';
    board.rotation.set(state.pitch * 0.4, yawSm + fallSm * 0.9, -edgeSm * CARVE.maxEdge + fallSm * 1.25);
    // Lichaam: extra naar binnen leunen dan het board (angulatie), en vooruit lopen op het board.
    const lead = bodyLean - edgeSm;
    body.rotation.z = -(bodyLean * 0.22 + lead * 0.35);
    body.rotation.y = -lead * 0.35;                      // schouders draaien alvast de nieuwe kant op
    // Frontside: knieën licht gebogen, rechtop over de tenen. Backside: dieper door de knieën.
    const squat = bodyLean < 0 ? -bodyLean * 0.28 : bodyLean * 0.1;
    chef.scale.set(0.95, 0.95 * (1 - squat), 0.95);
  }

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
      ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.arc(64, 64, 56, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(30,159,208,0.9)'; ctx.stroke();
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

  let pMatRef = null; // deeltjesmateriaal, wordt hieronder aangemaakt
  function resize() {
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (pMatRef) pMatRef.uniforms.scale.value = h * renderer.getPixelRatio() / (2 * Math.tan(camera.fov * Math.PI / 360));
  }
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
  else window.addEventListener('resize', resize, { passive: true });

  // Zet de wereld in lijn met de spelstaat en tekent één frame.
  // Deeltjes: sneeuwspray achter het board en een explosie als je een ingrediënt pakt.
  const MAXP = 420;
  const pPos = new Float32Array(MAXP * 3), pCol = new Float32Array(MAXP * 3), pAlpha = new Float32Array(MAXP), pSize = new Float32Array(MAXP);
  const parts = Array.from({ length: MAXP }, () => ({ life: 0, max: 1, vx: 0, vy: 0, vz: 0, g: 0 }));
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  pGeo.setAttribute('alpha', new THREE.BufferAttribute(pAlpha, 1));
  pGeo.setAttribute('psize', new THREE.BufferAttribute(pSize, 1));
  const dot = document.createElement('canvas'); dot.width = dot.height = 32;
  const dctx = dot.getContext('2d');
  const dg = dctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  dg.addColorStop(0, 'rgba(255,255,255,1)'); dg.addColorStop(0.4, 'rgba(255,255,255,.8)'); dg.addColorStop(1, 'rgba(255,255,255,0)');
  dctx.fillStyle = dg; dctx.fillRect(0, 0, 32, 32);
  // Eigen shader: per deeltje kleur, doorzichtigheid en grootte (op wit sneeuw werkt optellend licht niet).
  const pMat = new THREE.ShaderMaterial({
    uniforms: { map: { value: new THREE.CanvasTexture(dot) }, scale: { value: 300 } },
    vertexShader: 'attribute vec3 color; attribute float alpha; attribute float psize; varying vec3 vC; varying float vA; uniform float scale; void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = psize * scale / -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform sampler2D map; varying vec3 vC; varying float vA; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC, t.a * vA); if (gl_FragColor.a < 0.01) discard; ' + GRADE + ' }',
    transparent: true, depthWrite: false,
  });
  pMatRef = pMat; resize();
  const pSys = new THREE.Points(pGeo, pMat);
  pSys.frustumCulled = false;
  scene.add(pSys);
  for (let i = 0; i < MAXP; i++) pPos[i * 3 + 1] = -50;
  let pNext = 0;
  const tmpC = new THREE.Color();
  function emit(x, y, z, vx, vy, vz, life, color, gravity = 6, size = 0.22) {
    const k = pNext; pNext = (pNext + 1) % MAXP;
    const q = parts[k];
    pSize[k] = size;
    Object.assign(q, { life, max: life, vx, vy, vz, g: gravity, r: color.r, gg: color.g, b: color.b });
    pPos[k * 3] = x; pPos[k * 3 + 1] = y; pPos[k * 3 + 2] = z;
  }
  const SPRAY = new THREE.Color(0xcfe3f1);
  const BURST = { hit: new THREE.Color(0x1fc98e), perfect: new THREE.Color(0xffb020) };
  let lastBoardX = 0, sprayAcc = 0, wasDown = false;
  const seen = new Map(); // welke poortjes we al hebben laten ontploffen

  function updateParticles(state, dt) {
    const worldMove = state.running ? state.speed * SPEED.worldScale * dt : 0;
    // Sneeuwspray: meer als je hard stuurt, altijd een beetje als je rijdt.
    const vx = dt > 0 ? (state.boardX - lastBoardX) / dt : 0;
    lastBoardX = state.boardX;
    if (state.running) {
      sprayAcc += dt * (18 + Math.min(110, Math.abs(vx) * 30));
      while (sprayAcc >= 1) {
        sprayAcc--;
        const side = vx === 0 ? (Math.random() < 0.5 ? -1 : 1) : -Math.sign(vx);
        emit(state.boardX + side * 0.25 + (Math.random() - 0.5) * 0.3, 0.2, 2.6 + Math.random() * 1.2,
          side * (0.8 + Math.random() * 2.2) + vx * 0.2, 1.2 + Math.random() * 2.2, Math.random() * 1.2, 0.45 + Math.random() * 0.35, SPRAY, 5, 0.16 + Math.random() * 0.14);
      }
    }
    // Race: onderuit = een wolk sneeuw.
    if (state.down > 0 && !wasDown) {
      for (let i = 0; i < 50; i++) {
        const a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 3;
        emit(state.boardX + (Math.random() - 0.5) * 0.6, 0.3, 3 + (Math.random() - 0.5) * 0.8, Math.cos(a) * sp, 1.5 + Math.random() * 3, Math.sin(a) * sp * 0.5, 0.6 + Math.random() * 0.5, SPRAY, 6, 0.18 + Math.random() * 0.2);
      }
    }
    wasDown = state.down > 0;
    // Explosie bij een gepakt ingrediënt.
    for (const g of state.gates) {
      const key = g.id;
      const was = seen.get(key);
      if (g.result !== was) {
        seen.set(key, g.result);
        if (g.result === 'hit' || g.result === 'perfect') {
          const n = g.result === "perfect" ? 60 : 36;
          for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2, sp = 1.5 + Math.random() * 3.5;
            tmpC.copy(BURST[g.result]).lerp(SPRAY, Math.random() * 0.35);
            emit(g.x, 1.0, g.z, Math.cos(a) * sp, 2 + Math.random() * 4, Math.sin(a) * sp * 0.6, 0.6 + Math.random() * 0.5, tmpC, 7, 0.1 + Math.random() * 0.18);
          }
        }
      }
    }
    for (let k = 0; k < MAXP; k++) {
      const q = parts[k];
      if (q.life <= 0) continue;
      q.life -= dt;
      const i = k * 3;
      if (q.life <= 0) { pPos[i + 1] = -50; pAlpha[k] = 0; continue; }
      q.vy -= q.g * dt;
      pPos[i] += q.vx * dt; pPos[i + 1] = Math.max(0.03, pPos[i + 1] + q.vy * dt); pPos[i + 2] += q.vz * dt + worldMove * 0.3; // half in de lucht: blijven langer in beeld
      const f = q.life / q.max;
      pCol[i] = q.r; pCol[i + 1] = q.gg; pCol[i + 2] = q.b;
      pAlpha[k] = Math.min(1, f * 1.6);
    }
    pGeo.attributes.position.needsUpdate = true;
    pGeo.attributes.color.needsUpdate = true;
    pGeo.attributes.alpha.needsUpdate = true;
    pGeo.attributes.psize.needsUpdate = true;
  }

  // Hoogte boven de sneeuw tijdens een sprong (een boog).
  const airHeight = r => (r.air > 0 ? RACE_JUMP_H * 4 * (r.airT / r.air) * (1 - r.airT / r.air) : 0);
  // ---------- Race: afgezette baan met blauwe lijnen, paaltjes, vlaggen, obstakels, start en finish ----------
  // De baan staat vast op de berg; alles schuift mee met je afgelegde afstand (zoals het decor).
  let race = null;
  const RACE_SEG = 90, RACE_STEP = 1.6;       // stroken van z=12 tot ver vooruit
  const POLE_GAP = 5, POLES = 30;            // paaltjes langs beide kanten
  const OBST_POOL = 16;
  function raceStrip(color, opacity, y) {
    const pos = new Float32Array((RACE_SEG + 1) * 2 * 3);
    const idx = [];
    for (let i = 0; i < RACE_SEG; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    return { pos, geo, mesh, y };
  }
  function bannerTexture(text, bg, fg) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 96;
    const x = c.getContext('2d');
    // Geblokt randje zoals een echte finishboog.
    for (let i = 0; i < 32; i++) { x.fillStyle = i % 2 ? '#fff' : '#111'; x.fillRect(i * 16, 0, 16, 12); x.fillStyle = i % 2 ? '#111' : '#fff'; x.fillRect(i * 16, 84, 16, 12); }
    x.fillStyle = bg; x.fillRect(0, 12, 512, 72);
    x.fillStyle = fg; x.font = 'bold 56px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 256, 50);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  function makeArch(width, text, bg, fg) {
    const g = new THREE.Group();
    const postM = new THREE.MeshStandardMaterial({ color: 0x1b2a3a, roughness: 0.6 });
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.4, 0.22), postM);
      post.position.set(s * width / 2, 1.7, 0); post.castShadow = !lite; g.add(post);
    }
    const ban = new THREE.Mesh(new THREE.PlaneGeometry(width + 0.22, width / 5.3 + 0.2), new THREE.MeshBasicMaterial({ map: bannerTexture(text, bg, fg), side: THREE.DoubleSide }));
    ban.position.y = 3.2; g.add(ban);
    scene.add(g);
    return g;
  }
  function buildRace(course) {
    if (race) { scene.remove(race.group); for (const a of race.arches) scene.remove(a); }
    const group = new THREE.Group();
    scene.add(group);
    const lane = raceStrip(0xb9def5, 0.22, 0.006);
    const lines = [raceStrip(0x1667d6, 0.9, 0.012), raceStrip(0x1667d6, 0.9, 0.012)];
    group.add(lane.mesh, lines[0].mesh, lines[1].mesh);
    // Lage, dunne paaltjes ruim buiten de lijn: ze tonen de rand, maar lijken niet op een obstakel.
    const poleGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.42, 5); poleGeo.translate(0, 0.21, 0);
    const poles = new THREE.InstancedMesh(poleGeo, new THREE.MeshStandardMaterial({ color: 0x7fa6c4, roughness: 0.7 }), POLES * 2);
    poles.frustumCulled = false;
    group.add(poles);
    // Obstakels: een rots of een boompje midden op de baan (geen pistevlag: die lijkt er te veel op).
    const rockGeo = new THREE.DodecahedronGeometry(0.5, 0);
    const capGeo = new THREE.SphereGeometry(0.42, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    const rockM = new THREE.MeshStandardMaterial({ color: 0x5b6470, roughness: 0.95, flatShading: true });
    const makeRock = i => {
      const r = new THREE.Group();
      const rock = new THREE.Mesh(rockGeo, rockM); rock.scale.set(1.1, 0.8, 1); rock.position.y = 0.3; rock.rotation.y = i * 1.3; r.add(rock);
      const cap = new THREE.Mesh(capGeo, M.treeSnow); cap.position.y = 0.52; cap.scale.set(1.05, 0.45, 1.05); r.add(cap);
      return r;
    };
    const makeTree = () => {
      const t = new THREE.Group();
      const trunk = new THREE.Mesh(trunkGeo, M.trunk); trunk.position.y = 0.55; t.add(trunk);
      for (let k = 0; k < 3; k++) {
        const cone = new THREE.Mesh(tierGeo[k], M.leaves[k % 3]); cone.position.y = 1.0 + k * 0.5; t.add(cone);
        const cap = new THREE.Mesh(tierSnowGeo[k], M.treeSnow); cap.position.set(0, 1.42 + k * 0.5, 0.015); t.add(cap);
      }
      t.scale.setScalar(0.75);
      return t;
    };
    const pool = { rock: [], tree: [] };
    for (let i = 0; i < OBST_POOL; i++) {
      for (const [type, make] of [['rock', makeRock], ['tree', makeTree]]) {
        const m = make(i);
        m.traverse(o => { if (o.isMesh) o.castShadow = !lite; });
        m.visible = false;
        group.add(m); pool[type].push(m);
      }
    }
    // Schans: een sneeuwwig over de hele breedte, met een blauwe rand bovenop (de afzet).
    const W = course.halfWidth * 2 + 0.4, L = 3.2, H = 0.7;
    const jg = new THREE.BufferGeometry();
    const v = [-W / 2, 0, 0, W / 2, 0, 0, -W / 2, H, -0.01, W / 2, H, -0.01, -W / 2, 0, L, W / 2, 0, L,
      -W / 2, 0, -0.35, W / 2, 0, -0.35];
    jg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    jg.setIndex([4, 5, 2, 5, 3, 2, 2, 3, 6, 3, 7, 6, 0, 2, 4, 1, 5, 3]);
    jg.computeVertexNormals();
    const jumpM = new THREE.MeshStandardMaterial({ color: 0xf2f8fc, roughness: 0.9, side: THREE.DoubleSide });
    const lipM = new THREE.MeshBasicMaterial({ color: 0x1667d6 });
    const jumpsM = [];
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group();
      const m = new THREE.Mesh(jg, jumpM); m.receiveShadow = true; m.castShadow = !lite; g.add(m);
      const lip = new THREE.Mesh(new THREE.BoxGeometry(W, 0.06, 0.12), lipM); lip.position.set(0, H + 0.02, 0.04); g.add(lip);
      g.visible = false; group.add(g); jumpsM.push(g);
    }
    const w = course.halfWidth * 2 + 0.6;
    const finish = makeArch(w, '🏁  FINISH  🏁', '#e11d48', '#fff');
    race = { course, group, lane, lines, poles, pool, jumpsM, arches: [finish], finish, tmp: new THREE.Object3D() };
    return race;
  }
  function updateRace(state) {
    const course = state.course;
    if (!course) { if (race) { race.group.visible = false; for (const a of race.arches) a.visible = false; } return; }
    if (!race || race.course !== course) buildRace(course);
    race.group.visible = true;
    const d = state.distance, hw = course.halfWidth;
    const zAt = D => 3 - (D - d);
    // Stroken: baanvlak en de twee blauwe lijnen.
    for (let i = 0; i <= RACE_SEG; i++) {
      const z = 12 - i * RACE_STEP;
      const c = course.cx(d + 3 - z);
      const o = i * 6;
      const set = (strip, x0, x1) => {
        const p = strip.pos;
        p[o] = x0; p[o + 1] = strip.y; p[o + 2] = z;
        p[o + 3] = x1; p[o + 4] = strip.y; p[o + 5] = z;
      };
      set(race.lane, c - hw, c + hw);
      set(race.lines[0], c - hw - 0.09, c - hw + 0.09);
      set(race.lines[1], c + hw - 0.09, c + hw + 0.09);
    }
    for (const st of [race.lane, ...race.lines]) st.geo.attributes.position.needsUpdate = true;
    // Paaltjes: laag en rustig, een halve meter buiten de lijn.
    const first = Math.floor((d - 12) / POLE_GAP);
    const t = race.tmp;
    for (let k = 0; k < POLES; k++) {
      const D = (first + k) * POLE_GAP;
      const c = course.cx(D), z = zAt(D);
      for (const s of [-1, 1]) {
        t.position.set(c + s * (hw + 0.5), 0, z); t.updateMatrix();
        race.poles.setMatrixAt(k * 2 + (s > 0 ? 1 : 0), t.matrix);
      }
    }
    race.poles.instanceMatrix.needsUpdate = true;
    // Obstakels en schansen in beeld.
    const used = { rock: 0, tree: 0 };
    for (const o of course.obstacles) {
      const z = zAt(o.d);
      if (z > 12 || z < -135) continue;
      const list = race.pool[o.type || 'rock'];
      if (used[o.type || 'rock'] >= list.length) continue;
      const m = list[used[o.type || 'rock']++];
      m.visible = true; m.position.set(o.x, 0, z);
    }
    for (const type of ['rock', 'tree']) for (let i = used[type]; i < race.pool[type].length; i++) race.pool[type][i].visible = false;
    let nj = 0;
    for (const j of course.jumps) {
      const z = zAt(j.d);
      if (z > 16 || z < -140 || nj >= race.jumpsM.length) continue;
      const m = race.jumpsM[nj++];
      m.visible = true; m.position.set(course.cx(j.d), 0, z);
    }
    for (; nj < race.jumpsM.length; nj++) race.jumpsM[nj].visible = false;
    // Finishboog (een startboog zou bij de start precies in beeld hangen).
    const fz = zAt(course.length);
    race.finish.visible = fz < 14 && fz > -150;
    race.finish.position.set(course.cx(course.length), 0, fz);
  }

  function render(state, dt, now, emojiFor = () => null, ghosts = []) {
    updateGhosts(ghosts, dt);
    updateRace(state);
    updateParticles(state, dt);
    for (const c of clouds) { c.position.x += dt * 0.6; if (c.position.x > 200) c.position.x = -200; }
    while (gateMeshes.length < state.gates.length) gateMeshes.push(makeGate());
    for (let i = state.gates.length; i < gateMeshes.length; i++) gateMeshes[i].visible = false;
    state.gates.forEach((g, i) => {
      const mesh = gateMeshes[i];
      mesh.visible = true;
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
        ring.scale.setScalar((state.window || 1) * (1 + t * 0.6));
        core.visible = false;
      } else if (g.result === 'miss') {
        sp.position.y = 1.05; sp.scale.setScalar(1.2);
        sp.material.opacity = 0.35;
        ring.material.color.setHex(RESULT_COLORS.miss);
        ring.material.opacity = 0.5; ring.scale.setScalar(state.window || 1);
        core.visible = false; shadow.visible = true;
      } else {
        sp.position.y = 1.05 + bob; sp.scale.setScalar(1.5);
        sp.material.opacity = 1;
        sp.visible = !!emoji;
        ring.material.color.setHex(RING_COLOR);
        ring.material.opacity = 0.85; ring.scale.setScalar(state.window || 1);
        core.visible = true; shadow.visible = !!emoji;
      }
    });

    // Decor schuift mee met de afgelegde afstand.
    const d = state.distance;
    // Race: de baan slingert over het hele dal, dus de bomen staan verder weg en de pistemarkering is weg.
    const inRace = !!state.course;
    for (const t of trees) { t.position.z = wrap(t.userData.baseZ + d, 12 - TREE_SPAN, 12); t.position.x = t.userData.baseX + (inRace ? Math.sign(t.userData.baseX) * 5 : 0); }
    for (const m of stakes) { m.position.z = wrap(m.userData.baseZ + d, 12 - STAKES * STAKE_GAP, 12); m.visible = !inRace; }
    for (const e of pisteEdges) e.visible = !inRace;
    grooves.position.z = d % GROOVE_PERIOD;

    board.position.set(state.boardX, boardLift + airHeight(state), 3);
    shadowBlob.position.set(state.boardX, 0.01, 3);
    shadowBlob.rotation.z = yawSm;
    updateCarve(state, dt);
    updateTrail(state, state.running ? state.speed * SPEED.worldScale * dt : 0);
    pisteTex.offset.y = (d / (190 / 40)) % 1;
    powderTex.offset.y = pisteTex.offset.y;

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
    // Snelheid voel je: breder beeld naarmate je harder gaat, en boven 70 km/u een licht trillende camera.
    // Het trillen is een vloeiende golf (6 à 9 per seconde), geen willekeurige sprong per frame: dat laatste
    // zag eruit als haperend beeld, zeker op een tv.
    // Race: dichter op de baan (lager, dichterbij, smaller beeld), zodat de baan het beeld vult, ook op een telefoon.
    const rc = !!state.course;
    const baseFov = rc ? 54 : 62;
    const targetFov = state.running ? Math.min(rc ? 70 : 84, baseFov + Math.max(0, state.speed - 30) * (rc ? 0.22 : 0.3)) : baseFov;
    camera.fov += (targetFov - camera.fov) * k(0.04);
    camera.updateProjectionMatrix();
    // In de race slingert de baan over de hele piste: dan volgt de camera je verder.
    const follow = state.course ? 0.85 : 0.30;
    camera.position.x += (state.boardX * follow - camera.position.x) * k(0.045);
    camera.position.y += ((rc ? 4.3 : 6.2) - camera.position.y) * k(0.035);
    camera.position.z += ((rc ? 8.6 : 11) - camera.position.z) * k(0.05);
    const shake = state.running ? Math.max(0, (state.speed - 70) / 30) * 0.03 : 0;
    const sy = Math.sin(now * 0.041) * 0.6 + Math.sin(now * 0.057 + 1.3) * 0.4;
    const sx = Math.sin(now * 0.037 + 0.7) * 0.6 + Math.sin(now * 0.053) * 0.4;
    camera.position.y += sy * shake * 0.5;
    // Race: kijk mee de bocht in (half naar jezelf, half naar waar de baan over 20 m is).
    const lookX = rc ? state.boardX * 0.5 + state.course.cx(state.distance + 20) * 0.5 : state.boardX * 0.25;
    camera.lookAt(lookX + sx * shake * 0.5, rc ? 0.6 : 1, rc ? -14 : -16);
    renderer.render(scene, camera);
  }

  return { renderer, resize, render };
}
