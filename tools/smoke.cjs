// Rooktest in een echte (headless) browser.
// Gebruik: node tools/smoke.cjs [map-voor-screenshots]
// Vereist Playwright (require('playwright')). Start een lokale server en test:
// - alle schermen op desktop, telefoon-landscape en telefoon-portrait
// - lokaal spelen met toetsenbord tot het eindscherm
// - koppeling tv <-> telefoon met een nagebootste PeerJS en sensor
const { chromium, devices } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = process.argv[2] || path.join(ROOT, '.smoke');
fs.mkdirSync(OUT, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  const file = fs.existsSync(p) && fs.statSync(p).isDirectory() ? path.join(p, 'index.html') : p;
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

// Nagebootste PeerJS: twee tabbladen praten via BroadcastChannel.
const FAKE_PEER = `
class Conn{constructor(p,r){this.p=p;this.remote=r;this.h={};this.open=false}
 on(e,f){this.h[e]=f}_emit(e,d){this.h[e]&&this.h[e](d)}
 send(d){this.p.bc.postMessage({kind:'data',to:this.remote,from:this.p.id,data:d})}
 close(){if(!this.open)return;this.open=false;try{this.p.bc.postMessage({kind:'close',to:this.remote,from:this.p.id})}catch(e){}this._emit('close')}}
class Peer{constructor(id){this.id=id||('p'+Math.random());this.h={};this.conns={};this.bc=new BroadcastChannel('fakepeer');
 this.bc.onmessage=e=>{const m=e.data;if(m.to!==this.id)return;
  if(m.kind==='connect'){const c=new Conn(this,m.from);this.conns[m.from]=c;this.h.connection&&this.h.connection(c);setTimeout(()=>{c.open=true;c._emit('open');this.bc.postMessage({kind:'accept',to:m.from,from:this.id})},10)}
  else if(m.kind==='accept'){const c=this.conns[m.from];if(c){c.open=true;c._emit('open')}}
  else if(m.kind==='data'){this.conns[m.from]&&this.conns[m.from]._emit('data',m.data)}
  else if(m.kind==='close'){const c=this.conns[m.from];if(c&&c.open){c.open=false;c._emit('close')}}};
 setTimeout(()=>this.h.open&&this.h.open(this.id),20)}
 on(e,f){this.h[e]=f}
 connect(id){const c=new Conn(this,id);this.conns[id]=c;this.bc.postMessage({kind:'connect',to:id,from:this.id});return c}
 destroy(){Object.values(this.conns).forEach(c=>c.close());this.bc.close()}}
window.Peer=Peer;`;

const failures = [];
const only = n => !process.env.ONLY || process.env.ONLY.split(',').includes(n);
const check = (ok, msg) => { console.log((ok ? '  ✓ ' : '  ✗ ') + msg); if (!ok) failures.push(msg); };

async function open(ctx, url, { onboarded = true } = {}) {
  const page = await ctx.newPage();
  if (onboarded) await page.addInitScript(() => { try { localStorage.setItem('mountChefOnboarded', 'true'); } catch (e) {} });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.route('**/vendor/peerjs.min.js', r => r.fulfill({ body: FAKE_PEER, contentType: 'text/javascript' }));
  await page.goto(url);
  await page.waitForFunction(() => window.__mountChef, null, { timeout: 10000 });
  await page.waitForTimeout(600);
  return { page, errors };
}

const visible = (page, sel) => page.evaluate(s => {
  const el = document.querySelector(s); if (!el) return false;
  const r = el.getBoundingClientRect();
  const st = getComputedStyle(el);
  return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0;
}, sel);
const inViewport = (page, sel) => page.evaluate(s => {
  const el = document.querySelector(s); const r = el.getBoundingClientRect();
  return r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1;
}, sel);

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });

  console.log('Schermen');
  if (only('screens')) for (const [name, vp] of [['desktop', { width: 1366, height: 768 }], ['landscape', { width: 844, height: 390 }], ['portrait', { width: 390, height: 844 }]]) {
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, hasTouch: name !== 'desktop', isMobile: name !== 'desktop' });
    const { page, errors } = await open(ctx, base);
    await page.screenshot({ path: `${OUT}/home-${name}.png` });
    check(await visible(page, '#openLocalGame'), `${name}: startscherm zichtbaar`);
    check(!(await visible(page, '.launch-footer')), `${name}: geen knoppenbalk onderaan`);
    await page.click('#openLocalGame');
    await page.waitForTimeout(400);
    await page.click('#ringMenu [data-id="settings"]');
    await page.waitForTimeout(900);
    check(await visible(page, '#settings'), `${name}: instellingen via het ringmenu`);
    await page.screenshot({ path: `${OUT}/settings-${name}.png` });
    check(await page.locator('[data-level]').count() === 5, `${name}: vijf niveauknoppen`);
    check(!(await visible(page, '#lrSens')), `${name}: schuiven verborgen buiten Aangepast`);
    await page.click('[data-level="custom"]');
    check(await visible(page, '#lrSens'), `${name}: Aangepast toont de schuiven`);
    await page.screenshot({ path: `${OUT}/settings-custom-${name}.png` });
    await page.click('[data-level="easy"]');
    await page.locator('#backHome').scrollIntoViewIfNeeded();
    check(await inViewport(page, '#backHome'), `${name}: Terug-knop in instellingen bereikbaar`);
    await page.click('#backHome');
    check(await visible(page, '#tvReady'), `${name}: terug naar het game-menu`);
    await page.click('#ringMenu [data-id="help"]'); await page.waitForTimeout(900);
    await page.screenshot({ path: `${OUT}/help-${name}.png` });
    await page.click('#ringMenu [data-id="back"]'); await page.waitForTimeout(300);
    await page.click('#ringMenu [data-id="exit"]'); await page.waitForTimeout(900);
    check(await visible(page, '#openLocalGame'), `${name}: Afsluiten gaat terug naar de website`);
    check(!(await page.evaluate(() => window.__mountChef.audioPlaying)), `${name}: geen muziek op de website`);
    check(errors.length === 0, `${name}: geen fouten in console (${errors.join(' | ')})`);
    await ctx.close();
  }

  console.log('Lokaal spelen met toetsenbord');
  if (only('local')) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const { page, errors } = await open(ctx, base);
    await page.waitForFunction(() => document.querySelector('#gameCanvas') && window.__mountChef, null);
    await page.waitForTimeout(800);
    await page.click('#openLocalGame');
    await page.waitForTimeout(500);
    check(await visible(page, '#tvReady') && await visible(page, '#ringMenu [data-id="exit"]'), "'Alleen hier' opent het ringmenu, met Afsluiten");
    check(await page.evaluate(() => window.__mountChef.ring.selectedId) === 'cookbook', 'Start (kookboek) staat bovenaan geselecteerd');
    check(!(await page.$('#ringMenu [data-id="start"]')), 'losse Start-knop is weg');
    await page.screenshot({ path: `${OUT}/local-menu.png` });
    // Vegen draait de ring.
    await page.mouse.move(640, 600); await page.mouse.down(); await page.mouse.move(560, 600, { steps: 5 }); await page.mouse.up();
    check(await page.evaluate(() => window.__mountChef.ring.selectedId) === 'race', 'vegen naar links draait de volgende keuze (Race) naar boven');
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/local-menu-swipe.png` });
    await page.click('#ringMenu [data-id="cookbook"]');
    await page.waitForTimeout(1200);
    check(await visible(page, '#cookbook'), 'tik op Start: draait naar boven en opent het kookboek');
    check(await page.evaluate(() => window.__mountChef.ring.selectedId) === 'dish0', 'kookboek staat op het eerstvolgende recept');
    await page.click('#ringMenu .ring-item.sel');
    check(await page.waitForFunction(() => window.__mountChef.game.state.running, null, { timeout: 7000 }).then(() => true, () => false), 'tik op het gerecht start de afdaling');
    const bx = () => page.evaluate(() => window.__mountChef.game.state.boardX);
    const x0 = await bx();
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(1800);
    const x = await bx();
    await page.keyboard.up('ArrowRight');
    check(x - x0 > 1.5, `pijl rechts stuurt naar rechts (${x0.toFixed(2)} → ${x.toFixed(2)})`);
    await page.waitForTimeout(1500);
    const x2 = await bx();
    check(x2 > x - 0.3, `loslaten = rechtdoor, niet terug naar het midden (${x.toFixed(2)} → ${x2.toFixed(2)})`);
    await page.screenshot({ path: `${OUT}/game-desktop.png` });
    await page.keyboard.press('Space');
    check(await visible(page, '#pauseOverlay'), 'spatie pauzeert');
    await page.keyboard.press('Space');
    check(!(await visible(page, '#pauseOverlay')), 'spatie hervat');
    await page.evaluate(() => { window.__mountChef.game.state.time = 0.05; });
    await page.waitForTimeout(400);
    check(await visible(page, '#finishOverlay'), 'eindscherm verschijnt');
    check(await page.evaluate(() => !!localStorage.getItem('mountChefRecord')) || (await page.textContent('#finalScore')) === '0', 'record wordt bewaard');
    await page.screenshot({ path: `${OUT}/finish-desktop.png` });
    await page.waitForTimeout(2600);
    check(await visible(page, '#cookbook'), 'na de afdaling gaat hij vanzelf naar het kookboek');
    check(await visible(page, '#cbHero .cb-result'), 'kookboek toont de score van deze afdaling');
    await page.screenshot({ path: `${OUT}/cookbook-after-run.png` });
    await page.click('#ringMenu [data-id="back"]');
    await page.waitForTimeout(900);
    check(await visible(page, '#tvReady'), 'terug uit het kookboek gaat naar het game-hoofdmenu');
    await page.click('#ringMenu [data-id="exit"]');
    await page.waitForTimeout(400);
    await page.waitForTimeout(300);
    check(await visible(page, '#openLocalGame'), 'Game afsluiten gaat terug naar de website');
    check(errors.length === 0, `geen fouten in console (${errors.join(' | ')})`);
    await ctx.close();
  }

  console.log('Oefenronde voor nieuwe spelers');
  if (only('practice')) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const { page, errors } = await open(ctx, base, { onboarded: false });
    await page.waitForTimeout(800);
    // Stuur automatisch naar het volgende poortje.
    await page.click('#openLocalGame');
    await page.waitForTimeout(300);
    await page.click('#ringMenu [data-id="cookbook"]');
    await page.waitForTimeout(1200);
    await page.click('#ringMenu .ring-item.sel');
    await page.evaluate(() => { const mc = window.__mountChef; mc.input.read = () => { const s = mc.game.state; const n = s.gates.filter(g => !g.passed).sort((a, b) => b.z - a.z)[0]; if (!n || !s.running) return { lr: 0, fb: 0 }; return { lr: Math.max(-1, Math.min(1, (n.x - s.boardX - s.vx * 0.45) / 1.2)), fb: 0 }; }; mc.input.readMenu = () => ({ lr: 0, fb: 0 }); });
    await page.waitForTimeout(3600);
    check(await page.evaluate(() => window.__mountChef.game.state.practice), 'eerste keer start een oefenronde');
    check(await visible(page, '#practiceHint'), 'oefenronde toont aanwijzing');
    await page.screenshot({ path: `${OUT}/practice.png` });
    await page.waitForFunction(() => localStorage.getItem('mountChefOnboarded'), null, { timeout: 90000 });
    await page.waitForFunction(() => window.__mountChef.phase === 'running' && !window.__mountChef.game.state.practice, null, { timeout: 15000 });
    check(true, 'na de oefenronde volgt de echte afdaling');
    check(errors.length === 0, `geen fouten in console (${errors.join(' | ')})`);
    await ctx.close();
  }

  console.log('Koppeling tv en telefoon');
  if (only('tv')) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const tv = await open(ctx, base);
    // Het eindscherm-menu testen we hier: niet vanzelf doorgaan naar het kookboek.
    await tv.page.evaluate(() => { window.__mountChef.afterRun.toCookbook = 1e9; });
    await tv.page.waitForTimeout(800);
    check(!(await visible(tv.page, '#homeTvCode')), 'code-invoer verborgen op een scherm zonder touch');
    const code = (await tv.page.textContent('#pairCode')).trim();
    check(/^\d{6}$/.test(code), `tv toont koppelcode (${code})`);
    check(await tv.page.evaluate(() => !!document.querySelector('#qrCode img, #qrCode canvas')), 'tv toont QR-code');
    await tv.page.screenshot({ path: `${OUT}/pair-tv.png` });

    await ctx.grantPermissions(['accelerometer', 'gyroscope', 'magnetometer']);
    const phone = await open(ctx, `${base}?mode=controller&code=${code}`);
    await phone.page.setViewportSize({ width: 390, height: 844 });
    await tv.page.waitForTimeout(500);
    check(await visible(tv.page, '#tvReady'), 'tv toont checklist na koppelen');
    const orient = (beta, gamma) => phone.page.evaluate(([b, g]) => window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: b, gamma: g })), [beta, gamma]);
    await phone.page.click('#controllerConnect');
    await phone.page.waitForTimeout(300); // toestemming is asynchroon
    await orient(0, 0);
    await phone.page.waitForTimeout(200);
    check(await visible(phone.page, '#controllerMain'), 'sensor geeft data: kalibreren overgeslagen, direct naar de bediening');
    check((await tv.page.textContent('#tvCalStep')).includes('✓'), 'tv ziet kalibratie');
    check((await tv.page.textContent('#tvRangeStep')).includes('✓'), 'tv: kantelbereik staat standaard goed');
    check(await phone.page.evaluate(() => window.__mountChef.input.settings.maxTilt) === 12, 'standaard volle uitslag bij 12°');
    // Op het board staan = continu kleine bewegingen. Stil = geen bewegingen.
    await phone.page.bringToFront();
    const stand = async (ms, gamma = 0) => { const n = Math.round(ms / 50); for (let i = 0; i < n; i++) { await orient(Math.sin(i * 1.7) * 1.2, gamma + Math.sin(i * 2.3) * 1.2); await phone.page.waitForTimeout(50); } };
    const standTilt = async (ms, beta, gamma = 0) => { const n = Math.round(ms / 50); for (let i = 0; i < n; i++) { await orient(beta + Math.sin(i * 1.7) * 1.2, gamma + Math.sin(i * 2.3) * 1.2); await phone.page.waitForTimeout(50); } };
    const ringSel = () => tv.page.evaluate(() => window.__mountChef.ring.selectedId);
    const ringTo = async id => { for (let k = 0; k < 10 && await ringSel() !== id; k++) { await standTilt(900, 0, 16); await stand(300); } };
    // Kantelbereik meten vanuit het ringmenu: links draaien tot Kantelbereik bovenaan staat, dan naar voren.
    await stand(1500);
    await standTilt(900, 0, -16);
    await stand(400);
    check(await ringSel() === 'range', `links kantelen draait de ring (${await ringSel()})`);
    await standTilt(1500, 16);
    check(await visible(phone.page, '#controllerRangeStep'), "'Meer' → 'Kantelbereik meten' start de meting op de telefoon");
    check(!(await visible(tv.page, '#ringMenu')), 'geen menu tijdens het meten van het kantelbereik');
    // Telefoon ligt nog stil: de meting wacht tot je op het board staat.
    await phone.page.waitForTimeout(2500);
    check((await tv.page.textContent('#tvRangeText')).includes('stap rustig op'), 'meting wacht tot je op het board staat');
    check(await visible(phone.page, '#controllerRangeReady'), "telefoon toont 'Ik sta klaar'");
    await stand(2500);
    check((await tv.page.textContent('#tvRangeText')).includes('Sta rustig'), 'opstappen start het aftellen voor de meting');
    await tv.page.screenshot({ path: `${OUT}/tv-range.png` });
    await stand(4800);
    // 5 s links (−14°), 5 s rechts (+18°).
    await stand(5000, -14);
    check((await tv.page.textContent('#tvRangeText')).includes('rechts'), 'tv vraagt na links om rechts te kantelen');
    await stand(5000, 18);
    check((await tv.page.textContent('#tvRangeText')).includes('voren'), 'daarna naar voren');
    const standFB = async (ms, beta) => { const n = Math.round(ms / 50); for (let i = 0; i < n; i++) { await orient(beta + Math.sin(i * 1.7) * 1.2, Math.sin(i * 2.3) * 1.2); await phone.page.waitForTimeout(50); } };
    await standFB(5000, 12);
    check((await tv.page.textContent('#tvRangeText')).includes('achteren'), 'daarna naar achteren');
    await standFB(5000, -10);
    await phone.page.waitForTimeout(500);
    check((await tv.page.textContent('#tvRangeText')).includes('Links'), `tv toont de uitslag (${await tv.page.textContent('#tvRangeText')})`);
    const fbTilt = await phone.page.evaluate(() => window.__mountChef.input.settings.maxTiltFB);
    check(fbTilt >= 4 && fbTilt <= 15, `kantelhoek voor/achter aangepast (${fbTilt}°)`);
    await stand(8200);
    check(await visible(phone.page, '#controllerMain'), 'telefoon toont bediening na meting');
    check((await tv.page.textContent('#tvRangeStep')).includes('✓'), 'tv ziet dat kantelbereik gemeten is');
    const maxTilt = await phone.page.evaluate(() => window.__mountChef.input.settings.maxTilt);
    check(maxTilt >= 10 && maxTilt <= 20, `maximale kantelhoek aangepast aan gemeten bereik (${maxTilt}°)`);
    await phone.page.screenshot({ path: `${OUT}/controller.png` });
    const phase = () => tv.page.evaluate(() => window.__mountChef.phase);
    // Board-menu: eerst recht staan, dan 'voor' vasthouden = Start afdaling.
    await stand(1500);
    await ringTo('cookbook');
    await stand(600);
    check(await visible(tv.page, '#ringMenu'), 'tv toont het ringmenu');
    check(await tv.page.evaluate(() => document.getElementById('ringMenu').classList.contains('armed')), 'ringmenu is actief na even recht staan');
    await tv.page.screenshot({ path: `${OUT}/tv-menu.png` });
    await standTilt(600, 16);
    check(await phase() === 'idle' && !(await visible(tv.page, '#cookbook')), 'kort kantelen kiest nog niets');
    await tv.page.screenshot({ path: `${OUT}/tv-menu-hold.png` });
    await standTilt(1000, 16);
    check(await visible(tv.page, '#cookbook'), "'voor' vasthouden op Start opent het kookboek");
    await stand(800);
    await standTilt(1500, 16);
    check(await phase() === 'countdown', `'voor' op het gerecht start de afdaling met aftellen (${await phase()})`);
    await tv.page.waitForTimeout(400);
    await tv.page.screenshot({ path: `${OUT}/tv-countdown.png` });
    await stand(3200);
    check(await phase() === 'running', `afdaling start na aftellen (${await phase()})`);
    check((await phone.page.textContent('#controllerStart')).includes('PAUZEREN'), 'telefoon weet dat de afdaling loopt');
    const tx0 = await tv.page.evaluate(() => window.__mountChef.game.state.boardX);
    await stand(2600, 15);
    const tx = await tv.page.evaluate(() => window.__mountChef.game.state.boardX);
    check(tx - tx0 > 1, `kanteling op telefoon stuurt board op tv (${tx0.toFixed(2)} → ${tx.toFixed(2)})`);
    await tv.page.screenshot({ path: `${OUT}/game-tv.png` });
    // Heel stil staan: Chrome stuurt dan geen events meer (pas bij 0,1° verschil). Dat is geen afstappen.
    const still = async ms => { const n = Math.round(ms / 50); for (let i = 0; i < n; i++) { await orient(0, 0); await phone.page.waitForTimeout(50); } };
    await orient(0.3, 0.3);
    await phone.page.waitForTimeout(5000);
    check(await phase() === 'running', `rustig staan zonder sensor-events pauzeert niet (${await phase()})`);
    // Achterover kantelen tijdens het rijden pauzeert niet (gebeurde per ongeluk); pauzeren doe je met de knop op de telefoon.
    await stand(600);
    await standTilt(3500, -16);
    check(await phase() === 'running', `board naar achteren houden pauzeert niet (${await phase()})`);
    await phone.page.click('#controllerStart');
    await tv.page.waitForTimeout(400);
    check(await phase() === 'paused', `knop op de telefoon = pauze (${await phase()})`);
    await stand(800);
    await standTilt(2400, 16);
    await stand(3400);
    check(await phase() === 'running', `en met 'voor' weer verder (${await phase()})`);
    // Pauze bij afstappen staat standaard uit; aanzetten in de instellingen van de telefoon.
    await still(5000);
    check(await phase() === 'running', `afstappen pauzeert niet als het uit staat (${await phase()})`);
    await stand(1500);
    await phone.page.evaluate(() => window.__mountChef.input.setSetting('autoPause', true));
    const tBefore = await tv.page.evaluate(() => window.__mountChef.game.state.time);
    await still(3000);
    check(await phase() === 'running', `3 s stilstaan pauzeert nog niet (${await phase()})`);
    await still(2600);
    check(await phase() === 'autoPaused', `afstappen pauzeert automatisch (${await phase()})`);
    const tAfter = await tv.page.evaluate(() => window.__mountChef.game.state.time);
    check(tAfter > tBefore, `spel is teruggespoeld (tijd ${tBefore.toFixed(1)} → ${tAfter.toFixed(1)} s)`);
    await tv.page.screenshot({ path: `${OUT}/tv-autopause.png` });
    // Opstappen alleen doet niets: kiezen gaat met het board-menu.
    await stand(1500);
    check(await phase() === 'autoPaused', `opstappen alleen hervat niet (${await phase()})`);
    check(await visible(tv.page, '#ringMenu'), 'afstappen toont het ringmenu van de pauze');
    await standTilt(2400, 16);
    check(await phase() === 'countdown', `'voor' na afstappen = verder met aftellen (${await phase()})`);
    await stand(3200);
    check(await phase() === 'running', `afdaling gaat verder na aftellen (${await phase()})`);
    // Knoppen op de telefoon werken nog steeds.
    await phone.page.click('#controllerStart');
    await tv.page.waitForTimeout(300);
    check(await visible(tv.page, '#pauseOverlay'), 'telefoon pauzeert tv');
    // In de pauze: board-menu. Na kiezen moet je eerst recht staan.
    await stand(800);
    await tv.page.screenshot({ path: `${OUT}/tv-pause-menu.png` });
    await standTilt(2400, 16);
    check(await phase() === 'countdown', `'voor' in pauze = verder (${await phase()})`);
    await stand(3200);
    check(await phase() === 'running', 'afdaling loopt weer');
    check(!(await visible(tv.page, '#tiltMenu')), 'geen board-menu tijdens de afdaling');
    await tv.page.evaluate(() => { window.__mountChef.game.state.time = 0.05; });
    await stand(500);
    check((await phone.page.textContent('#controllerStart')).includes('NIEUWE'), 'telefoon weet dat de afdaling klaar is');
    // Nieuwe afdaling: af- en opstappen doet niets, 'voor' vasthouden start.
    await orient(0, 0);
    await phone.page.waitForTimeout(5600);
    await stand(900);
    check(await phase() === 'finished', `af- en weer opstappen start niets vanzelf (${await phase()})`);
    await standTilt(2400, 16);
    check(await phase() === 'countdown', `'voor' op eindscherm = nieuwe afdaling (${await phase()})`);
    await stand(3200);
    await tv.page.evaluate(() => { window.__mountChef.game.state.time = 0.05; });
    await stand(1000);
    await tv.page.screenshot({ path: `${OUT}/tv-finish-menu.png` });
    await standTilt(2500, -16);
    check(await visible(tv.page, '#tvReady'), `'achter' op eindscherm = terug naar menu`);
    // Direct daarna mag dezelfde knop niets doen: eerst recht staan.
    await standTilt(2500, -16);
    check(await visible(tv.page, '#tvReady') && await phase() === 'idle', 'knop schiet niet door naar het volgende scherm');
    // Kookboek via het board: ring naar Kookboek draaien, dan naar voren.
    await stand(800);
    await ringTo('cookbook');
    await standTilt(1500, 16);
    check(await visible(tv.page, '#cookbook'), 'ring → Start, naar voren = kookboek openen');
    await stand(800);
    await tv.page.screenshot({ path: `${OUT}/tv-cookbook.png` });
    await standTilt(2500, -16);
    check(await visible(tv.page, '#tvReady'), "'achter' in kookboek = terug");
    // Niveau: naar voren = moeilijker; de telefoon neemt het niveau over.
    await stand(800);
    await ringTo('level');
    const lvlBefore = await phone.page.evaluate(() => window.__mountChef.input.preset);
    await standTilt(1500, 16);
    await stand(600);
    const lvlAfter = await phone.page.evaluate(() => window.__mountChef.input.preset);
    check(lvlBefore === 'easy' && lvlAfter === 'normal', `niveau via de ring: naar voren = moeilijker (${lvlBefore} → ${lvlAfter})`);
    check(await tv.page.evaluate(() => window.__mountChef.game.state.skill || true) && await phone.page.evaluate(() => window.__mountChef.input.preset) === 'normal', 'telefoon staat op normal');
    await tv.page.screenshot({ path: `${OUT}/tv-level.png` });
    // Uitleg: ringen mogen niet over de tekst vallen.
    await stand(800);
    await ringTo('help');
    await standTilt(1500, 16);
    check(await visible(tv.page, '#help'), 'ring → Uitleg opent de uitleg');
    await stand(600);
    await tv.page.screenshot({ path: `${OUT}/tv-help.png` });
    await phone.page.click('#disconnectTv');
    await tv.page.waitForTimeout(900);
    check(await visible(tv.page, '#home') && /^\d{6}$/.test((await tv.page.textContent('#pairCode')).trim()), 'tv gaat terug naar startscherm met nieuwe code na verbreken');
    check(tv.errors.length === 0 && phone.errors.length === 0, `geen fouten in console (${[...tv.errors, ...phone.errors].join(' | ')})`);
    await ctx.close();
  }

  console.log('Te oude tv-browser');
  if (only('old')) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.addInitScript(() => { delete window.WebGLRenderingContext; });
    await page.route('**/vendor/peerjs.min.js', r => r.fulfill({ body: FAKE_PEER, contentType: 'text/javascript' }));
    await page.goto(base);
    await page.waitForTimeout(800);
    const txt = await page.evaluate(() => document.body.innerText);
    check(txt.includes('te oud') && txt.includes('andere browser') && txt.includes('HDMI'), 'zonder WebGL: duidelijke melding met alternatieven in plaats van een leeg scherm');
    await page.screenshot({ path: `${OUT}/old-browser.png` });
    await ctx.close();
  }

  console.log('Samen: om de beurt (geesten)');
  if (only('turns')) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const { page, errors } = await open(ctx, base);
    await page.evaluate(() => { window.__mountChef.afterRun.toCookbook = 400; });
    await page.click('#openLocalGame');
    await page.waitForTimeout(500);
    const tap = async id => { await page.click(`#ringMenu [data-id="${id}"]`); await page.waitForTimeout(1000); };
    await tap('together');
    check(await visible(page, '#together'), 'Samen opent een eigen ring');
    check(!!(await page.$('#ringMenu [data-id="multi"]')), 'Tegelijk staat er ook zonder tv (telefoons onderling)');
    await tap('turns');
    check(await visible(page, '#match') && await page.$$eval('#matchRows .match-row', r => r.length) === 2, 'Om de beurt: kies het aantal spelers (2 voorgeselecteerd)');
    await tap('p3');
    check(await visible(page, '#cookbook') && (await page.textContent('#cookbook .cb-head h2')).includes('3 spelers'), 'daarna het kookboek, met 3 spelers erboven');
    await page.click('#ringMenu .ring-item.sel');
    check(await page.waitForFunction(() => window.__mountChef.game.state.running, null, { timeout: 7000 }).then(() => true, () => false), 'speler 1 rijdt');
    const seed1 = await page.evaluate(() => window.__mountChef.game.state.gates.map(g => g.x.toFixed(3)).join(','));
    await page.keyboard.down('ArrowRight'); await page.waitForTimeout(900); await page.keyboard.up('ArrowRight');
    await page.waitForTimeout(600);
    await page.evaluate(() => { window.__mountChef.game.state.time = 0.05; });
    await page.waitForTimeout(1300);
    check(await visible(page, '#match') && await page.$$eval('#matchRows .match-row.turn', r => r.length) === 1, 'na de afdaling: de stand, speler 2 is aan de beurt');
    check(await page.evaluate(() => window.__mountChef.match.runs[0].samples.length) > 3, 'de afdaling van speler 1 is bewaard als geest');
    await page.screenshot({ path: `${OUT}/turns-score.png` });
    await tap('next');
    check(await page.waitForFunction(() => window.__mountChef.game.state.running, null, { timeout: 7000 }).then(() => true, () => false), 'speler 2 rijdt');
    const seed2 = await page.evaluate(() => window.__mountChef.game.state.gates.map(g => g.x.toFixed(3)).join(','));
    check(seed1 === seed2, 'speler 2 krijgt hetzelfde parcours');
    await page.waitForTimeout(900);
    check(await page.$$eval('#ghostBoard .gb', r => r.length) === 2, 'tijdens de afdaling: live stand tegen de geest');
    const fps1 = await page.evaluate(() => new Promise(r => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 1000) requestAnimationFrame(f); else r(n); }; requestAnimationFrame(f); }));
    console.log(`    (beelden per seconde met 1 piste en een geest in de testbrowser, zonder GPU: ${fps1})`);
    await page.screenshot({ path: `${OUT}/turns-ghost.png` });
    await page.evaluate(() => { window.__mountChef.game.state.time = 0.05; });
    await page.waitForTimeout(1300);
    await tap('next');
    await page.waitForFunction(() => window.__mountChef.game.state.running, null, { timeout: 7000 }).catch(() => {});
    await page.waitForTimeout(500);
    check(await page.$$eval('#ghostBoard .gb', r => r.length) === 3, 'speler 3 rijdt tegen twee geesten');
    await page.evaluate(() => { window.__mountChef.game.state.time = 0.05; });
    await page.waitForTimeout(1300);
    check(await visible(page, '#ringMenu [data-id="again"]') && await page.$$eval('#matchRows .match-row', r => r.filter(x => x.querySelector('.ps').textContent.match(/\d/)).length) === 3, 'na de laatste speler: eindstand met Nog een keer');
    await page.screenshot({ path: `${OUT}/turns-final.png` });
    await tap('menu');
    check(await visible(page, '#tvReady') && await page.evaluate(() => window.__mountChef.match) === null, 'Menu sluit de wedstrijd af');
    check(errors.length === 0, `geen fouten in console (${errors.join(' | ')})`);
    await ctx.close();
  }

  console.log('Samen: tegelijk (tv + 4 telefoons)');
  if (only('multi')) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    await ctx.grantPermissions(['accelerometer', 'gyroscope', 'magnetometer']);
    const tv = await open(ctx, base);
    await tv.page.waitForTimeout(800);
    const code = (await tv.page.textContent('#pairCode')).trim();
    const phones = [];
    const addPhone = async () => {
      const ph = await open(ctx, `${base}?mode=controller&code=${code}`);
      await ph.page.setViewportSize({ width: 390, height: 844 });
      await ph.page.click('#controllerConnect');
      await ph.page.waitForTimeout(300);
      await ph.page.evaluate(() => window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: 0, gamma: 0 })));
      await ph.page.waitForTimeout(400);
      phones.push(ph);
      return ph;
    };
    // Iedereen 'staat' op zijn board: kleine bewegingen, speler i stuurt naar rechts of links.
    let jiggle = null;
    const startJiggle = gammas => { clearInterval(jiggle); let i = 0; jiggle = setInterval(() => { i++; phones.forEach((ph, k) => ph.page.evaluate(([b, g]) => window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: b, gamma: g })), [Math.sin(i * 1.7) * 1.2, (gammas[k] || 0) + Math.sin(i * 2.3) * 1.2]).catch(() => {})); }, 60); };
    await addPhone();
    startJiggle([0]);
    await tv.page.waitForTimeout(1200);
    const tap = async id => { await tv.page.click(`#ringMenu [data-id="${id}"]`); await tv.page.waitForTimeout(1000); };
    await tap('together');
    check(await visible(tv.page, '#ringMenu [data-id="multi"]'), 'op de tv staat Tegelijk in de Samen-ring');
    await tap('multi');
    check(await visible(tv.page, '#lobby') && await tv.page.evaluate(() => !!document.querySelector('#lobbyQr img, #lobbyQr canvas')), 'lobby toont QR-code en code');
    check(await tv.page.$$eval('#lobbySlots .lobby-slot.on', r => r.length) === 1, 'speler 1 staat al in de lobby');
    check(await tv.page.evaluate(() => document.querySelector('#ringMenu [data-id="go"]').classList.contains('locked')), 'Start kan pas met 2 spelers');
    for (let k = 0; k < 3; k++) await addPhone();
    startJiggle([0, 0, 0, 0]);
    await tv.page.waitForTimeout(800);
    check(await tv.page.$$eval('#lobbySlots .lobby-slot.on', r => r.length) === 4, 'vier telefoons gekoppeld');
    check((await phones[2].page.textContent('#playerBadge')).includes('Speler 3'), 'telefoon 3 weet dat hij speler 3 is');
    const fifth = await open(ctx, `${base}?mode=controller&code=${code}`);
    await fifth.page.waitForTimeout(800);
    const fifthText = await fifth.page.textContent('#controllerConnectStatus');
    check(fifthText.includes('4 spelers'), `een vijfde telefoon wordt geweigerd (${fifthText})`);
    await fifth.page.close();
    await tv.page.screenshot({ path: `${OUT}/multi-lobby.png` });
    await tap('go');
    check(await visible(tv.page, '#multiScreen') && await tv.page.$$eval('#mpGrid .mp-cell:not([hidden])', r => r.length) === 4, 'raster met vier pistes');
    await tv.page.waitForTimeout(3600);
    check(await tv.page.evaluate(() => window.__mountChef.multi.race?.phase) === 'running', 'na het aftellen rijdt iedereen');
    const same = await tv.page.evaluate(() => { const ps = window.__mountChef.multi.race.players; const a = ps.map(p => p.game.state.gates.slice(-3).map(g => g.x.toFixed(2)).join(',')); return a; });
    startJiggle([16, -16, 0, 0]);
    await tv.page.waitForTimeout(1500);
    const xs = await tv.page.evaluate(() => window.__mountChef.multi.race.players.map(p => p.game.state.boardX));
    check(xs[0] > 0.1 && xs[1] < -0.1 && Math.abs(xs[2]) < 0.05, `elke telefoon stuurt zijn eigen speler (${xs.map(x => x.toFixed(1)).join(' / ')})`);
    const race = await tv.page.evaluate(() => ({ ranks: [...document.querySelectorAll('#mpGrid .mp-cell:not([hidden]) .mp-rank')].map(e => e.textContent), stand: document.querySelectorAll('#mpStand i').length }));
    check(race.ranks.every(r => /^[1-4]e$/.test(r)) && race.stand === 4, `live tussenstand per piste en naast de klok (${race.ranks.join(' ')})`);
    const fps = await tv.page.evaluate(() => new Promise(r => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 1000) requestAnimationFrame(f); else r(n); }; requestAnimationFrame(f); }));
    console.log(`    (beelden per seconde met 4 pistes in de testbrowser, zonder GPU: ${fps})`);
    await tv.page.screenshot({ path: `${OUT}/multi-race.png` });
    // Pauze vanaf telefoon 2, verder vanaf de ring.
    await phones[1].page.click('#controllerStart');
    await tv.page.waitForTimeout(400);
    check(await tv.page.evaluate(() => window.__mountChef.multi.race.phase) === 'paused', 'een telefoon kan iedereen pauzeren');
    await tap('resume');
    await tv.page.waitForTimeout(3600);
    check(await tv.page.evaluate(() => window.__mountChef.multi.race.phase) === 'running', 'verder na aftellen');
    await tv.page.evaluate(() => { for (const p of window.__mountChef.multi.race.players) p.game.state.time = 0.05; });
    await tv.page.waitForTimeout(2200);
    check(await visible(tv.page, '#multiResult') && await tv.page.$$eval('#mrRows .match-row', r => r.length) === 4, 'uitslag met alle vier de spelers');
    await tv.page.screenshot({ path: `${OUT}/multi-result.png` });
    await phones[3].page.click('#disconnectTv');
    await tv.page.waitForTimeout(600);
    check(await tv.page.evaluate(() => window.__mountChef.multi.playerCount) === 3, 'een speler kan weer ontkoppelen');
    await tap('menu');
    check(await visible(tv.page, '#tvReady'), 'Menu gaat terug naar het hoofdmenu');
    clearInterval(jiggle);
    const errs = [...tv.errors, ...phones.flatMap(p => p.errors)];
    check(errs.length === 0, `geen fouten in console (${errs.join(' | ')})`);
    await ctx.close();
  }

  if (only('touch')) {
    console.log('Ring met echte touch op een telefoon');
    const ctx = await browser.newContext({ ...devices['Pixel 7 landscape'] });
    const { page, errors } = await open(ctx, base);
    await page.tap('#openLocalGame');
    await page.waitForTimeout(1000);
    const cdp = await ctx.newCDPSession(page);
    const vp = page.viewportSize();
    const swipe = async (x0, y, x1) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
      for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * i / 8, y }] }); await page.waitForTimeout(16); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(500);
    };
    const sel = () => page.evaluate(() => window.__mountChef.ring.selectedId);
    const s0 = await sel();
    await swipe(vp.width / 2 + 40, vp.height * 0.85, vp.width / 2 - 40);
    check(await sel() === 'race', `vegen naar links met de vinger draait de ring (${s0} → ${await sel()})`);
    await swipe(vp.width / 2 - 40, vp.height * 0.5, vp.width / 2 + 40);
    check(await sel() === s0, `vegen naar rechts draait terug (${await sel()})`);
    const x = await page.evaluate(() => { const r = document.querySelector('#ringMenu [data-id="exit"]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    await swipe(x[0] + 40, x[1], x[0] - 40);
    check(await sel() === 'race' && await visible(page, '#tvReady'), 'vegen dat op een keuze begint draait ook, zonder die keuze te openen');
    await page.tap('#ringMenu [data-id="cookbook"]');
    await page.waitForTimeout(1300);
    check(await visible(page, '#cookbook'), 'tikken opent een keuze');
    check(errors.length === 0, `geen fouten in console (${errors.join(' | ')})`);
    await ctx.close();
  }

  if (only('lmulti')) {
    console.log("Tegelijk zonder tv (telefoons onderling)");
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1 });
    await ctx.grantPermissions(['accelerometer', 'gyroscope', 'magnetometer']);
    const a = await open(ctx, base);
    await a.page.evaluate(() => window.__mountChef.input.setControl('sensor'));
    await a.page.click('#openLocalGame');
    await a.page.waitForTimeout(600);
    const orientA = (b, g) => a.page.evaluate(([b, g]) => window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: b, gamma: g })), [b, g]);
    const sel0 = await a.page.evaluate(() => window.__mountChef.ring.selectedId);
    for (let i = 0; i < 50; i++) { await orientA(Math.sin(i) * 1.2, 18); await a.page.waitForTimeout(50); }
    for (let i = 0; i < 10; i++) { await orientA(0, 0); await a.page.waitForTimeout(50); }
    check(await a.page.evaluate(() => window.__mountChef.ring.selectedId) === sel0 && await visible(a.page, '#tvReady'), 'Alleen hier: kantelen draait de ring niet');
    check(!(await visible(a.page, '.ring-pad')), 'Alleen hier: geen kantel-indicator bij de ring');
    const tapA = async id => { await a.page.click(`#ringMenu [data-id="${id}"]`); await a.page.waitForTimeout(1000); };
    await tapA('together');
    check(await visible(a.page, '#ringMenu [data-id="multi"]'), 'Alleen hier: Tegelijk staat in de Samen-ring');
    await tapA('multi');
    const code = (await a.page.textContent('#lobbyCode')).trim();
    check(/^\d{6}$/.test(code) && await a.page.evaluate(() => !!document.querySelector('#lobbyQr img, #lobbyQr canvas')), `lobby op de telefoon met code en QR (${code})`);
    // Zelfde route als code invullen op de startpagina (startController); dat veld is alleen zichtbaar op touch.
    const b = await open(ctx, `${base}?mode=controller&code=${code}`);
    await b.page.setViewportSize({ width: 844, height: 390 });
    await b.page.waitForTimeout(300);
    await b.page.click('#controllerConnect');
    await b.page.waitForTimeout(300);
    let gB = 0, jig = null, k = 0;
    jig = setInterval(() => { k++; b.page.evaluate(([bb, g]) => window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: bb, gamma: g })), [Math.sin(k * 1.7) * 1.2, gB + Math.sin(k * 2.3) * 1.2]).catch(() => {}); }, 60);
    await b.page.waitForTimeout(1200);
    check(await visible(b.page, '#lobby'), 'andere telefoon met de code komt in dezelfde lobby');
    check(await a.page.$$eval('#lobbySlots .lobby-slot.on', r => r.length) === 2 && await b.page.$$eval('#lobbySlots .lobby-slot.on', r => r.length) === 2, 'beide telefoons zien 2 spelers');
    check(await b.page.evaluate(() => !!window.__mountChef.ring.selectedId) && !(await visible(b.page, '.ring-pad')), 'tweede telefoon heeft de ring (vegen en tikken)');
    await a.page.screenshot({ path: `${OUT}/lmulti-lobby.png` });
    await tapA('go');
    await a.page.waitForTimeout(300);
    check(await visible(a.page, '#multiScreen') && await visible(b.page, '#multiScreen'), 'raster op beide telefoons');
    check(await a.page.$$eval('#mpGrid .mp-cell:not([hidden])', r => r.length) === 2 && await b.page.$$eval('#mpGrid .mp-cell:not([hidden])', r => r.length) === 2, 'twee pistes op elke telefoon');
    await a.page.waitForTimeout(3600);
    const phase = p => p.evaluate(() => window.__mountChef.multi.race?.phase);
    check(await phase(a.page) === 'running' && await phase(b.page) === 'running', 'na het aftellen rijden beide telefoons');
    gB = 16;
    await a.page.keyboard.down('ArrowLeft');
    await a.page.waitForTimeout(1800);
    await a.page.keyboard.up('ArrowLeft');
    const xsA = await a.page.evaluate(() => window.__mountChef.multi.race.players.map(p => p.game.state.boardX));
    const xsB = await b.page.evaluate(() => window.__mountChef.multi.race.players.map(p => p.game.state.boardX));
    check(xsA[0] < -0.1 && xsB[1] > 0.1, `elke telefoon stuurt zijn eigen speler (${xsA[0].toFixed(1)} / ${xsB[1].toFixed(1)})`);
    check(Math.abs(xsA[1] - xsB[1]) < 1 && Math.abs(xsB[0] - xsA[0]) < 1, `de ander rijdt live mee in het raster (${xsA[1].toFixed(1)}≈${xsB[1].toFixed(1)}, ${xsB[0].toFixed(1)}≈${xsA[0].toFixed(1)})`);
    await a.page.screenshot({ path: `${OUT}/lmulti-race-a.png` });
    await b.page.screenshot({ path: `${OUT}/lmulti-race-b.png` });
    for (const ph of [a, b]) await ph.page.evaluate(() => { for (const p of window.__mountChef.multi.race.players) if (!p.proxy) p.game.state.time = 0.05; });
    await a.page.waitForTimeout(2500);
    check(await visible(a.page, '#multiResult') && await visible(b.page, '#multiResult'), 'uitslag op beide telefoons');
    const rows = async p => p.$$eval('#mrRows .ps', r => r.map(e => e.textContent).join(','));
    check(await rows(a.page) === await rows(b.page), `zelfde uitslag op beide telefoons (${await rows(a.page)})`);
    await a.page.screenshot({ path: `${OUT}/lmulti-result.png` });
    await b.page.click('#ringMenu [data-id="leave"]');
    await b.page.waitForTimeout(800);
    check(await visible(b.page, '#home'), 'tweede telefoon kan stoppen');
    check(await a.page.evaluate(() => window.__mountChef.multi.playerCount) === 1, 'host ziet dat de ander weg is');
    clearInterval(jig);
    const errs = [...a.errors, ...b.errors];
    check(errs.length === 0, `geen fouten in console (${errs.join(' | ')})`);
    await ctx.close();
  }

  if (only('riders')) {
    console.log('Rijder kiezen');
    for (const [name, vp, touch] of [['desktop', { width: 1280, height: 720 }, false], ['landscape', { width: 844, height: 390 }, true], ['portrait', { width: 390, height: 844 }, true]]) {
      const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch });
      const { page, errors } = await open(ctx, base);
      await page.click('#openLocalGame');
      await page.waitForTimeout(600);
      const tap = async id => { await page.click(`#ringMenu [data-id="${id}"]`); await page.waitForTimeout(900); };
      check(!!(await page.$('#ringMenu [data-id="rider"]')), `${name}: Rijder staat in het hoofdmenu`);
      await tap('rider');
      check(await visible(page, '#riderMenu') && await page.$$eval('#ringMenu .ring-item', r => r.length) === 5, `${name}: rijdermenu als ring met vier rijders`);
      await page.waitForFunction(() => document.querySelector('#riderHero img'), null, { timeout: 5000 }).catch(() => {});
      check(await visible(page, '#riderHero img') && await inViewport(page, '#riderHero'), `${name}: portret van de rijder in beeld`);
      await page.screenshot({ path: `${OUT}/rider-menu-${name}.png` });
      await tap('rider-squirrel'); // tikken = kiezen
      await page.waitForTimeout(400);
      check(await page.evaluate(() => localStorage.getItem('mountChefRider')) === 'squirrel' && await visible(page, '#tvReady'), `${name}: gekozen en bewaard, terug in het hoofdmenu`);
      check((await page.textContent('#ringMenu [data-id="rider"]')).includes('Eekhoorn'), `${name}: hoofdmenu toont de gekozen rijder`);
      if (name === 'desktop') {
        for (const id of ['chef', 'squirrel', 'penguin', 'grandpa']) {
          const url = await page.evaluate(async id => (await import('./js/world.js')).riderPortrait(id), id);
          fs.writeFileSync(`${OUT}/rider-${id}.png`, Buffer.from(url.split(',')[1], 'base64'));
        }
        await tap('race');
        await page.click('#ringMenu .ring-item.sel');
        await page.waitForFunction(() => window.__mountChef.game.state.running, null, { timeout: 7000 }).catch(() => {});
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${OUT}/rider-race.png` });
      }
      check(errors.length === 0, `${name}: geen fouten in console (${errors.join(' | ')})`);
      await ctx.close();
    }
  }

  if (only('race')) {
    console.log('Race (boardercross): solo tegen de computer');
    for (const [name, vp, touch] of [['desktop', { width: 1280, height: 720 }, false], ['landscape', { width: 844, height: 390 }, true], ['portrait', { width: 390, height: 844 }, true]]) {
      const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch });
      const { page, errors } = await open(ctx, base);
      await page.evaluate(() => { window.__mountChef.afterRun.toCookbook = 600; });
      await page.click('#openLocalGame');
      await page.waitForTimeout(600);
      const tap = async id => { await page.click(`#ringMenu [data-id="${id}"]`); await page.waitForTimeout(1000); };
      check(!!(await page.$('#ringMenu [data-id="race"]')), `${name}: Race staat in het hoofdmenu`);
      await tap('race');
      check(await visible(page, '#raceMenu') && await visible(page, '#rmHero .rm-map'), `${name}: Race opent de baankeuze met een kaartje van de baan`);
      check(await page.evaluate(() => window.__mountChef.ring.selectedId) === 'course-groen', `${name}: de groene baan staat bovenaan`);
      check(await inViewport(page, '#rmHero'), `${name}: baankaart past in beeld`);
      await page.screenshot({ path: `${OUT}/race-menu-${name}.png` });
      await page.click('#ringMenu .ring-item.sel');
      check(await page.waitForFunction(() => window.__mountChef.game.state.running && window.__mountChef.game.state.mode === 'race', null, { timeout: 7000 }).then(() => true, () => false), `${name}: kiezen start de race`);
      const st = () => page.evaluate(() => { const s = window.__mountChef.game.state; return { x: s.boardX, d: s.distance, down: s.down, place: s.place, riders: s.riders.length, crashes: s.crashes, pushed: s.pushed, pushes: s.pushes, fin: s.finished }; });
      const s0 = await st();
      check(s0.riders === 3, `${name}: drie tegenstanders van de computer`);
      check(await visible(page, '#racePlace') && await visible(page, '#raceBar') && await page.$$eval('#raceBar i', r => r.length) === 4, `${name}: plaats en voortgangsbalk met vier rijders in beeld`);
      check(!(await visible(page, '.hud-score')) && !(await visible(page, '#recipeCard')), `${name}: geen punten of recept in de race`);
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${OUT}/race-game-${name}.png` });
      if (name === 'desktop') {
        // Eerst de tegenstanders uit de buurt, anders duw je ze meteen (ze starten naast je).
        await page.evaluate(() => { for (const r of window.__mountChef.game.state.riders) r.distance += 40; });
        await page.keyboard.down('ArrowRight'); await page.waitForTimeout(1500); await page.keyboard.up('ArrowRight');
        const s1 = await st();
        check(s1.x > s0.x + 0.5, `pijl rechts stuurt (${s0.x.toFixed(2)} → ${s1.x.toFixed(2)})`);
        // Rots recht voor je: onderuit.
        await page.evaluate(() => { const g = window.__mountChef.game; const o = g.course.obstacles[0]; Object.assign(g.state, { distance: o.d - 1, boardX: o.x, vx: 0, lean: 0, edge: 0 }); });
        await page.waitForTimeout(250);
        const s2 = await st();
        check(s2.down > 0 && s2.crashes === 1, `over een rots rijden = onderuit (${s2.crashes} keer)`);
        await page.screenshot({ path: `${OUT}/race-crash.png` });
        await page.waitForFunction(() => window.__mountChef.game.state.down === 0, null, { timeout: 8000 }).catch(() => {});
        check((await st()).down === 0, 'na even liggen weer op het board');
        // Tegenstander naast je die jouw kant op stuurt: jij wordt opzij geduwd.
        await page.evaluate(() => { const g = window.__mountChef.game, s = g.state, r = s.riders[0]; const c = g.course.cx(s.distance + 40); Object.assign(s, { distance: s.distance + 40, boardX: c, vx: 0, down: 0 }); Object.assign(r, { distance: s.distance, boardX: c - 0.5, vx: 5, down: 0, bumpCd: 0 }); });
        await page.waitForTimeout(200);
        const s3 = await st();
        check(s3.pushed >= 1, `een tegenstander duwt je opzij (${s3.pushed})`);
        await page.evaluate(() => { const g = window.__mountChef.game, s = g.state, r = s.riders[1]; Object.assign(r, { distance: s.distance, boardX: s.boardX + 0.5, vx: 0, down: 0, bumpCd: 0 }); Object.assign(s, { vx: 6, bumpCd: 0, wobble: 0 }); });
        await page.waitForTimeout(200);
        check((await st()).pushes >= 1, 'en jij kunt een ander opzij duwen');
        await page.keyboard.press('Space');
        check(await visible(page, '#pauseOverlay'), 'spatie pauzeert de race');
        await page.keyboard.press('Space');
      }
      await page.evaluate(() => { const g = window.__mountChef.game; g.state.distance = g.course.length - 0.2; g.state.down = 0; });
      await page.waitForTimeout(500);
      check(await visible(page, '#finishOverlay') && /,\d$/.test(await page.textContent('#finalScore')) && (await page.textContent('#finalScoreLabel')) === 'TIJD', `${name}: finish toont je tijd`);
      check(await page.evaluate(() => !!JSON.parse(localStorage.getItem('mountChefRaceBest') || '{}').groen), `${name}: record per baan bewaard`);
      await page.screenshot({ path: `${OUT}/race-finish-${name}.png` });
      await page.waitForTimeout(1300);
      check(await visible(page, '#raceMenu') && await visible(page, '#rmHero .cb-result'), `${name}: daarna terug naar de baankeuze met je tijd`);
      check(await inViewport(page, '#rmHero'), `${name}: baankeuze met resultaat past in beeld`);
      await page.screenshot({ path: `${OUT}/race-after-${name}.png` });
      if (name === 'desktop') {
        // Kookboek blijft werken na een race.
        await tap('back');
        await tap('cookbook');
        await page.click('#ringMenu .ring-item.sel');
        check(await page.waitForFunction(() => window.__mountChef.game.state.running && window.__mountChef.game.state.mode !== 'race' && window.__mountChef.game.state.gates.length > 0, null, { timeout: 7000 }).then(() => true, () => false), 'daarna start het kookboek weer gewoon');
        check(await visible(page, '.hud-score') && !(await visible(page, '#raceBar')), 'kookboek-HUD is terug');
      }
      check(errors.length === 0, `${name}: geen fouten in console (${errors.join(' | ')})`);
      await ctx.close();
    }

    console.log('Race om de beurt');
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
      const { page, errors } = await open(ctx, base);
      await page.evaluate(() => { window.__mountChef.afterRun.toCookbook = 400; });
      await page.click('#openLocalGame');
      await page.waitForTimeout(500);
      const tap = async id => { await page.click(`#ringMenu [data-id="${id}"]`); await page.waitForTimeout(1000); };
      await tap('race');
      await page.mouse.move(640, 600); await page.mouse.down(); await page.mouse.move(560, 600, { steps: 5 }); await page.mouse.up();
      await page.waitForTimeout(700);
      check(await page.evaluate(() => window.__mountChef.ring.selectedId) === 'course-rood', 'vegen kiest de rode baan');
      await tap('together');
      check(await visible(page, '#together') && (await page.textContent('#togetherTitle')).includes('Rode baan'), 'Samen vanuit de race: op de gekozen baan');
      await tap('turns');
      await tap('p2');
      check(await visible(page, '#match') && (await page.textContent('#matchTitle')).includes('Rode baan'), 'stand met de baan erboven');
      await tap('next');
      check(await page.waitForFunction(() => window.__mountChef.game.state.running && window.__mountChef.game.state.mode === 'race', null, { timeout: 7000 }).then(() => true, () => false), 'speler 1 racet');
      check(await page.evaluate(() => window.__mountChef.game.state.riders.length) === 0, 'om de beurt: geen computerrijders');
      await page.waitForTimeout(1200);
      await page.evaluate(() => { const g = window.__mountChef.game; g.state.distance = g.course.length - 0.2; });
      await page.waitForTimeout(1300);
      check(await visible(page, '#match') && await page.$$eval('#matchRows .match-row.turn', r => r.length) === 1, 'daarna is speler 2 aan de beurt');
      await tap('next');
      await page.waitForFunction(() => window.__mountChef.game.state.running, null, { timeout: 7000 }).catch(() => {});
      await page.waitForTimeout(800);
      check(await page.$$eval('#ghostBoard .gb', r => r.length) === 2 && await page.$$eval('#raceBar i', r => r.length) === 2, 'speler 2 racet tegen de geest van speler 1');
      await page.screenshot({ path: `${OUT}/race-turns-ghost.png` });
      await page.evaluate(() => { const g = window.__mountChef.game; g.state.distance = g.course.length - 0.2; });
      await page.waitForTimeout(1300);
      check(await visible(page, '#ringMenu [data-id="again"]') && await page.$$eval('#matchRows .ps', r => r.filter(e => /,\d$/.test(e.textContent)).length) === 2, 'eindstand met twee tijden');
      check(!!(await page.$('#ringMenu [data-id="dish"]')) && (await page.textContent('#ringMenu [data-id="dish"]')).includes('baan'), 'Andere baan in plaats van Ander gerecht');
      await page.screenshot({ path: `${OUT}/race-turns-final.png` });
      await tap('menu');
      check(await visible(page, '#tvReady'), 'Menu sluit de race af');
      check(errors.length === 0, `geen fouten in console (${errors.join(' | ')})`);
      await ctx.close();
    }

    console.log('Race tegelijk (tv + 2 telefoons): één baan, elkaar duwen');
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
      await ctx.grantPermissions(['accelerometer', 'gyroscope', 'magnetometer']);
      const tv = await open(ctx, base);
      await tv.page.waitForTimeout(800);
      const code = (await tv.page.textContent('#pairCode')).trim();
      const phones = [];
      const addPhone = async () => {
        const ph = await open(ctx, `${base}?mode=controller&code=${code}`);
        await ph.page.setViewportSize({ width: 390, height: 844 });
        await ph.page.click('#controllerConnect');
        await ph.page.waitForTimeout(300);
        await ph.page.evaluate(() => window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: 0, gamma: 0 })));
        await ph.page.waitForTimeout(500);
        phones.push(ph);
      };
      let i = 0;
      const jig = setInterval(() => { i++; phones.forEach(ph => ph.page.evaluate(v => window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: Math.sin(v * 1.7) * 1.2, gamma: Math.sin(v * 2.3) * 1.2 })), i).catch(() => {})); }, 60);
      await addPhone();
      await tv.page.waitForTimeout(1200);
      const tap = async id => { await tv.page.click(`#ringMenu [data-id="${id}"]`); await tv.page.waitForTimeout(1000); };
      await tap('race');
      await tap('together');
      await tap('multi');
      await addPhone();
      await tv.page.waitForTimeout(800);
      check(await visible(tv.page, '#lobby') && (await tv.page.textContent('#lobbyTitle')).includes('Groene baan'), 'lobby voor de race, met de baan erboven');
      await tap('course');
      check((await tv.page.textContent('#lobbyTitle')).includes('Rode baan'), 'baan wisselen in de lobby');
      await tap('go');
      await tv.page.waitForFunction(() => window.__mountChef.multi.race?.phase === 'running', null, { timeout: 8000 }).catch(() => {});
      const r = await tv.page.evaluate(() => { const rc = window.__mountChef.multi.race; return { phase: rc.phase, course: rc.course?.id, xs: rc.players.map(p => p.game.state.boardX) }; });
      check(r.phase === 'running' && r.course === 'rood', `race tegelijk op de rode baan (${r.course})`);
      check(Math.abs(r.xs[0] - r.xs[1]) > 0.5, 'spelers starten naast elkaar');
      await tv.page.evaluate(() => { const [a, b] = window.__mountChef.multi.race.players.map(p => p.game.state); Object.assign(b, { distance: a.distance, boardX: a.boardX + 0.5, vx: 0, bumpCd: 0 }); Object.assign(a, { vx: 6, bumpCd: 0 }); });
      await tv.page.waitForTimeout(250);
      const pushed = await tv.page.evaluate(() => window.__mountChef.multi.race.players.map(p => [p.game.state.pushes, p.game.state.pushed]));
      check(pushed[0][0] >= 1 && pushed[1][1] >= 1, `speler 1 duwt speler 2 opzij (${JSON.stringify(pushed)})`);
      await tv.page.waitForTimeout(600);
      await tv.page.screenshot({ path: `${OUT}/race-multi.png` });
      await tv.page.evaluate(() => { for (const p of window.__mountChef.multi.race.players) p.game.state.distance = p.game.state.course.length - 0.2 - p.slot; });
      await tv.page.waitForTimeout(2600);
      check(await visible(tv.page, '#multiResult') && await tv.page.$$eval('#mrRows .ps', r => r.filter(e => /,\d$/.test(e.textContent)).length) === 2, 'uitslag op tijd');
      await tv.page.screenshot({ path: `${OUT}/race-multi-result.png` });
      clearInterval(jig);
      const errs = [...tv.errors, ...phones.flatMap(p => p.errors)];
      check(errs.length === 0, `geen fouten in console (${errs.join(' | ')})`);
      await ctx.close();
    }
  }

  if (only('lrace')) {
    console.log('Race tegelijk zonder tv (telefoons onderling)');
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1 });
    await ctx.grantPermissions(['accelerometer', 'gyroscope', 'magnetometer']);
    const a = await open(ctx, base);
    await a.page.evaluate(() => { const i = document.getElementById('settingsName'); i.value = 'Stephan'; i.dispatchEvent(new Event('input')); });
    await a.page.click('#openLocalGame');
    await a.page.waitForTimeout(600);
    const tapA = async id => { await a.page.click(`#ringMenu [data-id="${id}"]`); await a.page.waitForTimeout(1000); };
    await tapA('race');
    await tapA('together');
    await tapA('multi');
    const code = (await a.page.textContent('#lobbyCode')).trim();
    const b = await open(ctx, `${base}?mode=controller&code=${code}`);
    await b.page.setViewportSize({ width: 844, height: 390 });
    await b.page.fill('#playerName', 'Fleur');
    await b.page.click('#controllerConnect');
    await b.page.waitForTimeout(300);
    let k = 0;
    const jig = setInterval(() => { k++; b.page.evaluate(v => window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: Math.sin(v * 1.7) * 1.2, gamma: Math.sin(v * 2.3) * 1.2 })), k).catch(() => {}); }, 60);
    await b.page.waitForTimeout(1200);
    check(await visible(b.page, '#lobby'), 'tweede telefoon in de race-lobby');
    const lob = await a.page.textContent('#lobbySlots');
    check(lob.includes('Stephan') && lob.includes('Fleur') && (await b.page.textContent('#lobbySlots')).includes('Stephan'), `namen in de lobby op beide telefoons (${lob})`);
    await tapA('go');
    const running = p => p.waitForFunction(() => window.__mountChef.multi.race?.phase === 'running', null, { timeout: 8000 }).then(() => true, () => false);
    check(await running(a.page) && await running(b.page), 'beide telefoons racen');
    check(await b.page.evaluate(() => window.__mountChef.multi.race.course?.id) === 'groen', 'de gast rijdt dezelfde baan');
    // Speler 2 (telefoon B) rijdt pal naast speler 1 en stuurt naar hem toe; elk rekent het eigen effect uit.
    // Beide tegelijk neerzetten; snapshots kunnen net verkeerd vallen, dus maximaal drie pogingen.
    const meOf = p => p.evaluate(() => { const s = window.__mountChef.multi.race.players.find(q => !q.proxy).game.state; return { pushed: s.pushed, pushes: s.pushes }; });
    for (let t = 0; t < 3; t++) {
      const d = 30 + t * 40;
      await Promise.all([
        a.page.evaluate(d => { const me = window.__mountChef.multi.race.players.find(p => !p.proxy).game.state; Object.assign(me, { distance: d, boardX: -0.45, vx: 0, bumpCd: 0, speed: 30 }); }, d),
        b.page.evaluate(d => { const me = window.__mountChef.multi.race.players.find(p => !p.proxy).game.state; Object.assign(me, { distance: d, boardX: 0.2, vx: -6, bumpCd: 0, speed: 30, wobble: 0 }); }, d),
      ]);
      await a.page.waitForFunction(() => window.__mountChef.multi.race.players.find(p => !p.proxy).game.state.pushed > 0, null, { timeout: 2000 }).catch(() => {});
      await b.page.waitForFunction(() => window.__mountChef.multi.race.players.find(p => !p.proxy).game.state.pushes > 0, null, { timeout: 1000 }).catch(() => {});
      if ((await meOf(a.page)).pushed > 0 && (await meOf(b.page)).pushes > 0) break;
    }
    const pa = await a.page.evaluate(() => window.__mountChef.multi.race.players.find(p => !p.proxy).game.state.pushed);
    const pb = await b.page.evaluate(() => window.__mountChef.multi.race.players.find(p => !p.proxy).game.state.pushes);
    check(pa > 0 && pb > 0, `duwen tussen telefoons: elk rekent het eigen effect uit (A geduwd ${pa}, B duwt ${pb})`);
    check((await a.page.$$eval('#mpGrid .mp-name', r => r.map(e => e.textContent).join(','))).includes('Fleur'), 'naam in het raster');
    await a.page.screenshot({ path: `${OUT}/lrace-a.png` });
    for (const ph of [a, b]) await ph.page.evaluate(() => { const me = window.__mountChef.multi.race.players.find(p => !p.proxy).game.state; me.distance = me.course.length - 0.1; });
    await a.page.waitForTimeout(2500);
    check(await visible(a.page, '#multiResult') && await visible(b.page, '#multiResult'), 'uitslag op beide telefoons');
    const rows = async p => p.$$eval('#mrRows .ps', r => r.map(e => e.textContent).join(','));
    check(await rows(a.page) === await rows(b.page) && /,\d/.test(await rows(a.page)), `zelfde tijden op beide telefoons (${await rows(a.page)})`);
    clearInterval(jig);
    const errs = [...a.errors, ...b.errors];
    check(errs.length === 0, `geen fouten in console (${errs.join(' | ')})`);
    await ctx.close();
  }

  await browser.close();
  server.close();
  console.log(failures.length ? `\n${failures.length} controle(s) mislukt.` : '\nAlle controles geslaagd.');
  process.exit(failures.length ? 1 : 0);
})().catch(e => { console.error(e); server.close(); process.exit(1); });
