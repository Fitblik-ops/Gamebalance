// De keuken: recepten, ingrediënten op de poortjes en het kookboek.
// Pure logica, zonder DOM; opslag via storage.js.
import { load, save } from './storage.js';

export const INGREDIENTS = {
  ei: { emoji: '🥚', name: 'ei' },
  melk: { emoji: '🥛', name: 'melk' },
  meel: { emoji: '🌾', name: 'meel' },
  appel: { emoji: '🍎', name: 'appel' },
  boter: { emoji: '🧈', name: 'boter' },
  kaas: { emoji: '🧀', name: 'kaas' },
  brood: { emoji: '🍞', name: 'brood' },
  tomaat: { emoji: '🍅', name: 'tomaat' },
  ui: { emoji: '🧅', name: 'ui' },
  aardappel: { emoji: '🥔', name: 'aardappel' },
  chocola: { emoji: '🍫', name: 'chocola' },
  paddenstoel: { emoji: '🍄', name: 'paddenstoel' },
  aardbei: { emoji: '🍓', name: 'aardbei' },
};

export const BONUS = { emoji: '⭐', name: 'bonus', points: 50 };

// Volgorde = volgorde waarin je ze vrijspeelt. Elk recept vraagt ongeveer 12 ingrediënten.
export const RECIPES = [
  { id: 'pannenkoeken', name: 'Pannenkoeken', emoji: '🥞', needs: { ei: 4, melk: 4, meel: 4 } },
  { id: 'appeltaart', name: 'Appeltaart', emoji: '🥧', needs: { appel: 5, meel: 4, boter: 3 } },
  { id: 'kaasfondue', name: 'Kaasfondue', emoji: '🫕', needs: { kaas: 6, brood: 4, melk: 2 } },
  { id: 'tomatensoep', name: 'Tomatensoep', emoji: '🍲', needs: { tomaat: 6, ui: 3, boter: 3 } },
  { id: 'rosti', name: 'Rösti', emoji: '🥔', needs: { aardappel: 6, boter: 3, ui: 3 } },
  { id: 'chocolademousse', name: 'Chocolademousse', emoji: '🍫', needs: { chocola: 5, ei: 4, melk: 3 } },
  { id: 'risotto', name: 'Paddenstoelenrisotto', emoji: '🍄', needs: { paddenstoel: 5, ui: 3, kaas: 4 } },
  { id: 'crepes', name: 'Aardbeiencrêpes', emoji: '🍓', needs: { aardbei: 5, ei: 3, meel: 4 } },
];

const BOOK_KEY = 'mountChefCookbook';
const BEST_KEY = 'mountChefDishBest';
const LAST_KEY = 'mountChefLastDish';

// Het laatst gespeelde gerecht, zodat het kookboek op het volgende kan openen.
export const saveLastDish = id => save(LAST_KEY, id);

export function loadCookbook() { return load(BOOK_KEY, {}) || {}; }
export function loadDishBest() { return load(BEST_KEY, {}) || {}; }

// Bewaart de score van een afdaling bij het gerecht. Geeft { best, previous, isBest } terug.
export function saveDishScore(id, score) {
  const all = loadDishBest();
  const previous = all[id] || 0;
  const isBest = score > previous;
  if (isBest) { all[id] = score; save(BEST_KEY, all); }
  return { best: Math.max(previous, score), previous, isBest };
}

// Welke gerechten je kunt spelen: alles wat je al gekookt hebt, plus het eerstvolgende nieuwe.
export function dishList(book = loadCookbook(), best = loadDishBest()) {
  const next = pickRecipe(book);
  return RECIPES.map(r => ({
    recipe: r,
    cooked: book[r.id] || 0,
    best: best[r.id] || 0,
    playable: !!book[r.id] || r.id === next.id,
    isNext: !book[r.id] && r.id === next.id,
  }));
}

// Waar het kookboek op opent: het eerstvolgende speelbare gerecht na het laatst gespeelde.
// Is dat laatste een nieuw gerecht dat nog niet gelukt is, dan blijft hij daarop staan.
export function nextDish(book = loadCookbook()) {
  const list = dishList(book);
  const last = list.findIndex(d => d.recipe.id === load(LAST_KEY, null));
  if (last < 0) return (list.find(d => d.isNext) || list[0]).recipe;
  if (list[last].isNext) return list[last].recipe;
  for (let k = 1; k <= list.length; k++) {
    const d = list[(last + k) % list.length];
    if (d.playable) return d.recipe;
  }
  return list[last].recipe;
}

// Het eerstvolgende recept dat nog niet gekookt is; daarna het minst vaak gekookte.
export function pickRecipe(book = loadCookbook()) {
  const fresh = RECIPES.find(r => !book[r.id]);
  if (fresh) return fresh;
  return [...RECIPES].sort((a, b) => (book[a.id] || 0) - (book[b.id] || 0))[0];
}

export function createKitchen(recipe, rng = Math.random) {
  const have = Object.fromEntries(Object.keys(recipe.needs).map(k => [k, 0]));
  let cooked = false;
  let rotation = 0;

  const missing = () => Object.keys(recipe.needs).filter(k => have[k] < recipe.needs[k]);

  // Welk ingrediënt komt op het volgende poortje? Wat nog ontbreekt, om de beurt; klaar = bonus.
  function nextItem() {
    const m = missing();
    if (!m.length) return 'bonus';
    // Af en toe willekeurig, zodat het niet voorspelbaar wordt.
    const k = rng() < 0.3 ? m[Math.floor(rng() * m.length)] : m[rotation++ % m.length];
    return k;
  }

  // Een gehaald poortje met dit item. Geeft terug wat er gebeurde.
  function collect(item) {
    if (!item) return null;
    if (item === 'bonus') return { bonus: true };
    if (!(item in have)) return null;
    if (have[item] < recipe.needs[item]) have[item]++;
    const done = !missing().length;
    const justCooked = done && !cooked;
    if (justCooked) cooked = true;
    return { item, justCooked };
  }

  function progress() {
    const total = Object.values(recipe.needs).reduce((a, b) => a + b, 0);
    const got = Object.keys(recipe.needs).reduce((a, k) => a + Math.min(have[k], recipe.needs[k]), 0);
    return { got, total, have: { ...have }, cooked };
  }

  // Bewaart het gerecht in het kookboek. Alleen aanroepen als de afdaling is uitgereden.
  function saveToBook() {
    if (!cooked) return loadCookbook();
    const book = loadCookbook();
    book[recipe.id] = (book[recipe.id] || 0) + 1;
    save(BOOK_KEY, book);
    return book;
  }

  return { recipe, nextItem, collect, progress, saveToBook, get cooked() { return cooked; } };
}
