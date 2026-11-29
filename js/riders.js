// Rijders: de figuur op het board. Allemaal low-poly uit basisvormen (geen modelbestanden),
// in dezelfde houding: voeten op y ≈ 0,6 (bovenkant board), borst naar +z, voeten op de x-as.
// Het materiaal met userData.jacket krijgt bij tegenstanders de kleur van de speler.
import * as THREE from '../vendor/three.module.min.js';
import { RIDERS } from './config.js';

const mat = (color, roughness = 0.72, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const jacketMat = color => { const m = mat(color, 0.6); m.userData.jacket = true; return m; };
const sphere = (r, m, x, y, z, sx = 1, sy = 1, sz = 1, seg = 12) => {
  const s = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(6, seg - 2)), m);
  s.position.set(x, y, z); s.scale.set(sx, sy, sz); return s;
};
const cyl = (rt, rb, h, m, x, y, z, seg = 8) => {
  const c = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); c.position.set(x, y, z); return c;
};
// Oog: zwart met een klein lichtpuntje, dan leeft het meteen.
function eye(g, x, y, z, r = 0.04) {
  g.add(sphere(r, mat(0x111111, 0.2), x, y, z, 1, 1, 1, 10));
  g.add(sphere(r * 0.3, mat(0xffffff, 0.1), x + r * 0.35 * Math.sign(x || 1), y + r * 0.4, z + r * 0.8, 1, 1, 1, 6));
}

function chef() {
  const g = new THREE.Group();
  const white = mat(0xf7f9fb, 0.6), skin = mat(0xf0c39a, 0.7), pants = mat(0x1d3557, 0.7), scarf = mat(0xe63946, 0.5), dark = mat(0x22303c, 0.6);
  for (const x of [-0.3, 0.3]) {
    const leg = cyl(0.09, 0.1, 0.55, pants, x * 1.2, 0.86, 0);
    leg.rotation.z = x > 0 ? -0.22 : 0.22; g.add(leg);
  }
  const jacket = jacketMat(0xf7f9fb);
  g.add(cyl(0.24, 0.3, 0.62, jacket, 0, 1.42, 0, 10));
  for (const y of [1.3, 1.45, 1.6]) g.add(sphere(0.03, dark, 0, y, 0.27, 1, 1, 1, 6));
  const neck = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.06, 6, 12), scarf);
  neck.rotation.x = Math.PI / 2; neck.position.y = 1.74; g.add(neck);
  g.add(sphere(0.2, skin, 0, 1.93, 0));
  g.add(cyl(0.19, 0.19, 0.16, white, 0, 2.14, 0, 12));
  for (const [x, z] of [[0, 0], [-0.1, 0.06], [0.1, 0.06], [0, -0.1]]) g.add(sphere(0.15, white, x, 2.3, z, 1, 1, 1, 10));
  for (const s of [-1, 1]) {
    const arm = cyl(0.06, 0.07, 0.55, jacket, s * 0.42, 1.5, 0); arm.rotation.z = s * 1.1; g.add(arm);
    g.add(sphere(0.07, skin, s * 0.66, 1.38, 0, 1, 1, 1, 8));
  }
  return g;
}

// Rode eekhoorn: rechtop op de achterpoten, grote pluimstaart, oorpluimpjes, skibril op het voorhoofd.
function squirrel() {
  const g = new THREE.Group();
  const fur = mat(0xa4532a, 0.85), furLight = mat(0xbf6a3a, 0.9), belly = mat(0xf0dcc0, 0.85), dark = mat(0x3b2418, 0.8);
  // Achterpoten: dikke dijen en lange voeten.
  for (const s of [-1, 1]) {
    g.add(sphere(0.2, fur, s * 0.28, 0.86, -0.02, 1, 1.2, 1.1));
    g.add(sphere(0.12, dark, s * 0.32, 0.64, 0.08, 0.8, 0.45, 1.8, 10));
  }
  // Lijf: peervorm, lichte buik.
  g.add(sphere(0.3, fur, 0, 1.22, 0, 1, 1.35, 0.9));
  g.add(sphere(0.25, belly, 0, 1.18, 0.1, 0.95, 1.3, 0.75));
  // Sjaaltje (krijgt de spelerskleur).
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.055, 6, 14), jacketMat(0x2a9d8f));
  scarf.rotation.x = Math.PI / 2; scarf.position.y = 1.56; g.add(scarf);
  // Kop met snuit, wangen en neusje.
  g.add(sphere(0.23, fur, 0, 1.78, 0, 1, 0.95, 1.05));
  g.add(sphere(0.13, belly, 0, 1.7, 0.16, 1.05, 0.85, 1));
  g.add(sphere(0.035, mat(0x1a1210, 0.3), 0, 1.75, 0.3, 1.2, 0.9, 1, 8));
  eye(g, -0.11, 1.83, 0.17, 0.045); eye(g, 0.11, 1.83, 0.17, 0.045);
  // Oren met donkere pluimpjes.
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.18, 8), fur);
    ear.position.set(s * 0.13, 2.0, -0.02); ear.rotation.z = -s * 0.25; g.add(ear);
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.12, 6), dark);
    tuft.position.set(s * 0.155, 2.12, -0.02); tuft.rotation.z = -s * 0.3; g.add(tuft);
  }
  // Skibril omhoog op het voorhoofd: band, twee glazen.
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.018, 4, 18), mat(0x222831, 0.5));
  band.rotation.x = Math.PI / 2 - 0.35; band.position.set(0, 1.93, 0.01); g.add(band);
  for (const s of [-1, 1]) {
    const lens = cyl(0.055, 0.055, 0.04, mat(0xffa62b, 0.15, 0.5), s * 0.07, 1.98, 0.17, 12);
    lens.rotation.x = Math.PI / 2 - 0.5; g.add(lens);
  }
  // Voorpootjes gespreid voor balans.
  for (const s of [-1, 1]) {
    const arm = cyl(0.045, 0.055, 0.36, fur, s * 0.33, 1.42, 0.04); arm.rotation.z = s * 1.05; g.add(arm);
    g.add(sphere(0.05, dark, s * 0.49, 1.34, 0.05, 1, 0.8, 1.2, 8));
  }
  // Pluimstaart: een S-boog van steeds dikkere bollen achter de rug, bovenaan iets naar voren gekruld.
  const tail = [[0.95, -0.28, 0.1], [1.15, -0.45, 0.14], [1.4, -0.55, 0.18], [1.67, -0.58, 0.21], [1.93, -0.52, 0.22], [2.15, -0.4, 0.2], [2.27, -0.24, 0.16]];
  tail.forEach(([y, z, r], i) => g.add(sphere(r, i % 2 ? fur : furLight, 0, y, z, 0.8, 1.05, 1, 10)));
  return g;
}

// Keizerspinguïn: zwarte rug, witte buik, gele vlekken, flippers wijd voor balans, mutsje met pompon.
function penguin() {
  const g = new THREE.Group();
  const black = mat(0x1b1f26, 0.5), white = mat(0xf4f1ea, 0.6), yellow = mat(0xf2b53a, 0.5), orange = mat(0xe8782b, 0.5);
  for (const s of [-1, 1]) g.add(sphere(0.13, orange, s * 0.26, 0.63, 0.1, 1, 0.35, 1.5, 10));
  g.add(sphere(0.37, black, 0, 1.28, -0.02, 1, 1.55, 0.95, 14));
  g.add(sphere(0.33, white, 0, 1.22, 0.13, 0.94, 1.42, 0.8, 16));
  g.add(sphere(0.15, mat(0xf8e3a6, 0.6), 0, 1.6, 0.25, 1.1, 0.75, 0.45, 10));
  // Kop met gele oorvlekken en een lange snavel met oranje streep.
  g.add(sphere(0.2, black, 0, 1.98, 0.02, 1, 1.05, 1.05, 14));
  for (const s of [-1, 1]) g.add(sphere(0.09, yellow, s * 0.16, 1.93, 0.05, 0.4, 0.9, 0.8, 8));
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.26, 8), black);
  beak.rotation.x = Math.PI / 2 + 0.25; beak.position.set(0, 1.92, 0.3); g.add(beak);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.02, 0.15), orange);
  stripe.position.set(0, 1.885, 0.28); stripe.rotation.x = 0.25; g.add(stripe);
  for (const s of [-1, 1]) g.add(sphere(0.042, white, s * 0.095, 2.03, 0.155, 1, 1, 0.6, 8)); // lichte ring om het oog
  eye(g, -0.1, 2.035, 0.17, 0.028); eye(g, 0.1, 2.035, 0.17, 0.028);
  // Flippers wijd uit voor balans.
  for (const s of [-1, 1]) {
    const f = sphere(0.24, black, s * 0.42, 1.42, -0.02, 0.28, 1, 0.55, 10);
    f.rotation.z = s * 1.0; g.add(f);
  }
  // Gebreide sjaal (spelerskleur) en een muts met pompon.
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.06, 6, 14), jacketMat(0xe63946));
  scarf.rotation.x = Math.PI / 2; scarf.position.y = 1.76; g.add(scarf);
  const end = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, 0.04), scarf.material);
  end.position.set(0.12, 1.62, 0.2); end.rotation.z = 0.25; g.add(end);
  const hat = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xf6f1e7, 0.9));
  hat.position.set(0, 2.08, 0); g.add(hat);
  g.add(cyl(0.2, 0.2, 0.07, mat(0x2a6fdb, 0.8), 0, 2.09, 0, 14));
  g.add(sphere(0.075, mat(0x2a6fdb, 0.9), 0, 2.3, 0, 1, 1, 1, 8));
  return g;
}

// Opa: retro skipak uit de jaren tachtig, buikje, snor, grote bril en een gestreepte muts met pompon.
function grandpa() {
  const g = new THREE.Group();
  const suit = jacketMat(0x8e3fb0), skin = mat(0xe8b393, 0.75), white = mat(0xf2f2ee, 0.9), dark = mat(0x2b2b2b, 0.4), boot = mat(0x5a3b25, 0.8), yellow = mat(0xf4c430, 0.6);
  for (const s of [-1, 1]) {
    const leg = cyl(0.1, 0.11, 0.55, suit, s * 0.36, 0.88, 0); leg.rotation.z = s > 0 ? -0.22 : 0.22; g.add(leg);
    g.add(sphere(0.12, boot, s * 0.42, 0.64, 0.05, 1, 0.65, 1.4, 10));
  }
  g.add(cyl(0.26, 0.3, 0.64, suit, 0, 1.42, 0, 12));
  g.add(sphere(0.27, suit, 0, 1.3, 0.08, 1, 0.95, 0.9));
  g.add(cyl(0.272, 0.285, 0.07, yellow, 0, 1.56, 0, 12));
  g.add(cyl(0.12, 0.14, 0.1, suit, 0, 1.76, 0, 10));
  g.add(sphere(0.2, skin, 0, 1.95, 0));
  g.add(sphere(0.05, mat(0xd9826e, 0.6), 0, 1.93, 0.2, 1, 1, 1, 8));
  for (const s of [-1, 1]) {
    g.add(sphere(0.07, white, s * 0.06, 1.87, 0.18, 1.1, 0.55, 0.7, 8)); // snor
    g.add(sphere(0.045, skin, s * 0.2, 1.95, 0, 0.6, 1, 1, 6));          // oren
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 6, 16), dark);
    rim.position.set(s * 0.075, 1.99, 0.18); g.add(rim);
    g.add(sphere(0.022, mat(0x111111, 0.2), s * 0.075, 1.99, 0.17, 1, 1, 0.5, 6));
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 0.012), dark); bridge.position.set(0, 2.0, 0.19); g.add(bridge);
  // Gestreepte muts met dikke pompon.
  const hat = new THREE.Mesh(new THREE.SphereGeometry(0.205, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xd62828, 0.9));
  hat.position.set(0, 2.04, 0); hat.scale.y = 1.15; g.add(hat);
  for (const [y, r] of [[2.08, 0.2], [2.18, 0.17]]) g.add(cyl(r, r + 0.005, 0.04, white, 0, y, 0, 14));
  g.add(sphere(0.085, white, 0, 2.3, 0, 1, 1, 1, 8));
  for (const s of [-1, 1]) {
    const arm = cyl(0.065, 0.075, 0.55, suit, s * 0.44, 1.5, 0); arm.rotation.z = s * 1.1; g.add(arm);
    g.add(sphere(0.085, mat(0x1d3557, 0.8), s * 0.68, 1.38, 0, 1, 1, 1, 8)); // wanten
  }
  return g;
}

const BUILDERS = { chef, squirrel, penguin, grandpa };
export const riderIds = () => RIDERS.map(r => r.id);
export function buildRider(id) {
  const g = (BUILDERS[id] || chef)();
  g.userData.rider = BUILDERS[id] ? id : 'chef';
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// Portret voor het menu: één kleine renderer, plaatjes worden bewaard.
let pr = null;
const portraits = new Map();
export function riderPortrait(id) {
  if (portraits.has(id)) return portraits.get(id);
  try {
    if (!pr) {
      const canvas = document.createElement('canvas');
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
      renderer.setSize(256, 256, false);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xeaf6ff, 0x8aa2b8, 2.2));
      const sun = new THREE.DirectionalLight(0xfff3dd, 2.4); sun.position.set(2, 4, 4); scene.add(sun);
      const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
      camera.position.set(1.4, 1.95, 3.9); camera.lookAt(0, 1.45, 0);
      pr = { renderer, scene, camera };
    }
    const fig = buildRider(id);
    fig.rotation.y = 0.75;
    pr.scene.add(fig);
    pr.renderer.render(pr.scene, pr.camera);
    const url = pr.renderer.domElement.toDataURL('image/png');
    pr.scene.remove(fig);
    portraits.set(id, url);
    return url;
  } catch { return null; }
}
