// Prüft index.html als Datei in Chromium, Firefox und WebKit. Auswahl: BROWSERS=chromium,webkit. Bilder: SHOTS=ordner.
// Statt einer Kamera laufen Handfotos aus den offiziellen MediaPipe-Testdaten durch die echte Handerkennung.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import * as playwright from 'playwright';

const root = new URL('..', import.meta.url), page0 = new URL('index.html', root).href, axe = readFileSync(new URL('node_modules/axe-core/axe.min.js', root), 'utf8');
const PHOTOS = { zu: ['fist.jpg', '43fa1cabf3f90d574accc9a56986e2ee48638ce59fc65af1846487f73bb2ef24', 0.48, 0.45], offen: ['victory.jpg', '84cb8853e3df614e0cb5c93a25e3e2f38ea5e4f92fd428ee7d867ed3479d5764', 0.47, 0.61] };
const photos = {};
mkdirSync(new URL('tests/bilder', root), { recursive: true });
for (const [key, [file, sum, px, py]] of Object.entries(PHOTOS)) {
  const path = new URL('tests/bilder/' + file, root);
  if (!existsSync(path)) writeFileSync(path, Buffer.from(await (await fetch('https://storage.googleapis.com/mediapipe-assets/' + file)).arrayBuffer()));
  const data = readFileSync(path);
  assert.equal(createHash('sha256').update(data).digest('hex'), sum, file);
  photos[key] = { src: 'data:image/jpeg;base64,' + data.toString('base64'), px, py };
}

// Läuft in der Seite: Leinwand statt Kamera. window.szene = { foto, x, y } setzt den Handteller auf Scheibenmillimeter.
function fakeCamera({ photos, error }) {
  window.verstoss = []; addEventListener('securitypolicyviolation', (e) => window.verstoss.push(e.violatedDirective + ' ' + e.blockedURI));
  window.spuren = [];
  if (error === 'fehlt') return Object.defineProperty(navigator, 'mediaDevices', { value: undefined });
  // Am Prototyp, weil WebKit das mediaDevices-Objekt samt eigener Eigenschaften zwischendurch verwirft.
  MediaDevices.prototype.getUserMedia = async (wish) => {
    window.wunsch = wish;
    if (error) throw new DOMException('', error);
    if (window.warten) await new Promise((r) => setTimeout(r, window.warten));
    const c = document.createElement('canvas'); c.width = 640; c.height = 480;
    const pen = c.getContext('2d'), images = {};
    for (const k in photos) { images[k] = new Image(); images[k].src = photos[k].src; await images[k].decode(); }
    const draw = () => {
      if (window.steht) return;
      pen.fillStyle = '#8a8f94'; pen.fillRect(0, 0, 640, 480);
      pen.fillStyle = `rgb(${performance.now() % 40},0,0)`; pen.fillRect(0, 0, 4, 4);
      const s = window.szene;
      if (s?.foto) { const p = photos[s.foto], S = 270, x = 640 - (s.x / 560 + 2 / 3) * 480, y = (s.y / 560 + 0.55) * 480; pen.drawImage(images[s.foto], x - p.px * S, y - p.py * S, S, S); }
      if (s?.einmal) window.steht = true;
    };
    draw(); setInterval(draw, 33);
    const stream = c.captureStream(30); window.spuren.push(...stream.getTracks());
    return stream;
  };
}

async function check(name) {
  const browser = await playwright[name].launch(), done = [], outside = [], errors = [];
  const open = async ({ store = { spread: 0 }, error, viewport = { width: 1280, height: 800 }, ...more } = {}) => {
    const context = await browser.newContext({ viewport, ...more }), page = await context.newPage();
    page.on('request', (r) => { if (!/^(data|blob):/.test(r.url()) && r.url() !== page0) outside.push(r.url()); });
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript(fakeCamera, { photos, error });
    await page.addInitScript((s) => { if (!localStorage.luftpfeil) localStorage.luftpfeil = JSON.stringify(s); }, store);
    await page.goto(page0);
    return page;
  };
  const step = async (title, run) => { await run(); done.push(title); };
  // Der Lichtschein der Scheibe darf über den Rand, sonst nichts.
  const fits = () => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('main > :not(#board), main > :not(#board) *')].every((e) => e.closest('pre') || e.getBoundingClientRect().right <= innerWidth + 0.5);
  const status = (page) => page.locator('#status').textContent();
  const boxes = (page) => page.locator('.turn li').allTextContents();
  const says = (page, part, timeout = 5000) => page.waitForFunction((p) => document.getElementById('status').textContent.includes(p), part, { timeout });
  const spotOf = async (page, x, y) => { const b = await page.locator('#board').boundingBox(); return [b.x + b.width / 2 + x * b.width / 480, b.y + b.height / 2 + y * b.width / 480]; };
  const mouse = async (page, x, y, ms = 480) => { await page.mouse.move(...await spotOf(page, x, y)); await page.mouse.down(); await page.waitForTimeout(ms); await page.mouse.up(); };
  // Das Bildschirmfoto spielt in WebKit selbst einen Stil ein, der zählt nicht als Verstoß der Seite.
  const shot = async (page, title) => { if (!process.env.SHOTS) return; const before = await page.evaluate(() => [...window.verstoss]); await page.screenshot({ path: `${process.env.SHOTS}/${name}-${title}.png` }); await page.evaluate((v) => { window.verstoss = v; }, before); };
  const accessible = async (page) => {
    // axe wird über das Testwerkzeug eingespielt, nicht über die Seite, die fremde Skripte sperrt.
    await page.evaluate(axe); const r = await page.evaluate(() => window.axe.run(document, { resultTypes: ['violations'] }));
    assert.deepEqual(r.violations.map((v) => v.id + ': ' + v.nodes.map((n) => n.target).join(' ')), []);
  };

  await step('Maus: Aufnahme, Summe, zu schnell, zurücknehmen', async () => {
    const page = await open();
    assert.equal(await page.locator('.now').textContent(), '301');
    await mouse(page, 0, -103); assert.deepEqual(await boxes(page), ['T20', 'Pfeil 2', 'Pfeil 3']);
    await mouse(page, 0, 0, 80); assert.match(await status(page), /Zu schnell/);
    await mouse(page, 0, 0); await mouse(page, 0, 200);
    assert.deepEqual(await boxes(page), ['T20', 'Bull', 'Daneben']); assert.equal(await page.locator('.now').textContent(), '191');
    assert.match(await status(page), /Aufnahme 110/); await page.waitForTimeout(350); await shot(page, 'aufnahme');
    await page.waitForFunction(() => document.querySelectorAll('.turn .open').length === 3); assert.equal(await page.locator('#darts > g').count(), 0);
    await page.click('#undo'); assert.deepEqual(await boxes(page), ['T20', 'Bull', 'Pfeil 3']); assert.equal(await page.locator('.now').textContent(), '191');
    await page.reload(); assert.deepEqual(await boxes(page), ['T20', 'Bull', 'Pfeil 3'], 'Spielstand überlebt das Neuladen');
    await accessible(page); await page.context().close();
  });
  await step('Tastatur, zwei Personen, neues Spiel und zurück', async () => {
    const page = await open();
    for (const s of await page.locator('summary').all()) if (await s.isVisible()) await s.click();
    await page.selectOption('#start', '101'); await page.selectOption('#players', '2'); await page.click('#fresh');
    assert.match(await page.locator('.others').textContent(), /Spieler 2101/); assert.equal(await page.locator('.now').textContent(), '101');
    await accessible(page);
    assert.match(await page.evaluate(() => document.getElementById(document.getElementById('board').getAttribute('aria-describedby')).textContent), /Leertaste/); assert.equal(await page.locator('details #keys').count(), 0);
    await page.focus('#board'); await page.keyboard.press('Shift+ArrowRight'); await page.keyboard.press('Shift+ArrowRight');
    for (let i = 0; i < 3; i++) await page.keyboard.press('Space');
    assert.deepEqual(await boxes(page), ['6', '6', '6']); await page.keyboard.press('Space');
    assert.match(await page.locator('#score').textContent(), /^Spieler 295/); assert.match(await page.locator('.others').textContent(), /Spieler 183/);
    await page.click('#fresh'); await page.reload(); await page.click('#undo'); assert.match(await status(page), /Altes Spiel/); assert.match(await page.locator('#score').textContent(), /^Spieler 295/, 'auch nach dem Neuladen');
    await page.context().close();
  });
  await step('Easy Mode zeigt vorher, wo der Pfeil landet', async () => {
    const page = await open({ store: { spread: 22 } }), lit = () => page.evaluate(() => [...document.querySelectorAll('.lit')].map((e) => e.dataset.field).join());
    const seen = () => page.evaluate(() => [document.querySelectorAll('#ghost > g').length, document.getElementById('tip').textContent]);
    for (const [x, y, field, tip] of [[0, -103, 'T20', 'T20 = 60'], [0, 0, 'Bull', 'Bull = 50'], [130, 0, '6', '6'], [0, 200, '', 'Daneben'], [0, 166, 'D3', 'D3 = 6'], [11, 0, '25', '25']]) {
      await page.mouse.move(...await spotOf(page, x, y)); await page.mouse.down(); await page.waitForTimeout(100);
      assert.equal(await lit(), field, 'schon vor dem Stillhalten'); assert.deepEqual(await seen(), [1, tip]);
      await page.waitForTimeout(380); if (field === 'T20') await shot(page, 'easy');
      await page.mouse.up(); await page.waitForTimeout(60);
      const [lx, ly] = await page.evaluate(() => JSON.parse(localStorage.luftpfeil).throws.at(-1));
      assert.ok(Math.hypot(lx - x, ly - y) < 1, `gelandet bei ${lx}, ${ly}`); assert.equal(await lit(), ''); assert.deepEqual(await seen(), [0, '']);
    }
    await page.focus('#board'); await page.keyboard.press('ArrowUp'); assert.match(await status(page), /Leertaste wirft/); await page.waitForTimeout(80); assert.notEqual(await lit(), '');
    await page.keyboard.press('Space'); await page.waitForTimeout(80); assert.match(await status(page), /Rest/, 'Ergebnis bleibt stehen');
    await page.uncheck('#easy'); await page.mouse.move(...await spotOf(page, 0, -103)); await page.mouse.down(); await page.waitForTimeout(100); assert.equal(await lit(), ''); await page.mouse.up();
    await page.reload(); assert.equal(await page.isChecked('#easy'), false); assert.equal(await page.isEnabled('#spread'), true); await page.context().close();
  });
  await step('Sieg und danach keine Würfe mehr', async () => {
    const page = await open({ store: { spread: 0, game: { start: 101, players: 1, out: true }, throws: [[0, -103], [0, 200], [0, 200], [20, -130]] } });
    const left = await page.locator('.now').textContent(); assert.equal(left, '21', 'Vorbereitung');
    await page.click('#undo'); await mouse(page, 0, 130); await mouse(page, 0, 0); // 41 - 3, dann Bull ist zu viel
    assert.match(await status(page), /Überworfen/); assert.equal(await page.locator('.now').textContent(), '41');
    await page.click('#undo'); await page.click('#undo'); const s1 = [130 * Math.sin(Math.PI / 10), -130 * Math.cos(Math.PI / 10)];
    await mouse(page, ...s1); await mouse(page, 0, -166);
    assert.match(await status(page), /Spieler 1 gewinnt mit 5 Pfeilen/); await shot(page, 'sieg');
    await mouse(page, 0, 0); assert.equal(await page.locator('.now').textContent(), '0'); await page.context().close();
  });
  await step('Kamera: echte Handerkennung vom Bild bis zum Treffer', async () => {
    const page = await open(); await page.evaluate(() => { window.szene = { foto: 'offen', x: 0, y: 0 }; });
    await page.click('#camera'); await says(page, 'So nimmst du einen Pfeil', 20000);
    assert.deepEqual(await page.evaluate(() => [window.wunsch.audio, window.spuren.length]), [false, 1]);
    const targets = [[0, -100], [70, 20], [-60, 40]];
    for (const [i, [x, y]] of targets.entries()) {
      await page.evaluate((s) => { window.szene = s; }, { foto: 'offen', x, y }); await page.waitForTimeout(500);
      await page.evaluate((s) => { window.szene = s; }, { foto: 'zu', x, y }); await says(page, 'Ziel steht', 8000); await page.waitForTimeout(500);
      const field = await page.evaluate(() => document.querySelector('.lit')?.dataset.field);
      if (i === 1) await shot(page, 'kamera');
      await page.evaluate((s) => { window.szene = s; }, { foto: 'offen', x, y: y + 60 });
      await page.waitForFunction((n) => document.querySelectorAll('#darts > g').length === n, i + 1, { timeout: 8000 });
      assert.equal((await boxes(page))[i], field, 'landet im angezeigten Feld');
    }
    const landed = await page.evaluate(() => JSON.parse(localStorage.luftpfeil).throws);
    for (const [i, [x, y]] of targets.entries()) assert.ok(Math.hypot(landed[i][0] - x, landed[i][1] - y) < 25, `Wurf ${i + 1} bei ${landed[i]} statt ${[x, y]}`);
    done.push('   Abweichung in mm: ' + targets.map(([x, y], i) => Math.round(Math.hypot(landed[i][0] - x, landed[i][1] - y))).join(', '));
    await accessible(page);
    await page.click('#camera'); assert.deepEqual(await page.evaluate(() => window.spuren.map((t) => t.readyState)), ['ended']); assert.equal(await page.locator('#view').isVisible(), false);
    await page.click('#camera'); await page.waitForFunction(() => window.spuren.length === 2 && !document.getElementById('view').hidden, null, { timeout: 15000 });
    await page.waitForTimeout(400); assert.match(await status(page), /Daumen/, 'zweites Einschalten');
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true }); document.dispatchEvent(new Event('visibilitychange')); });
    assert.match(await status(page), /Tab gewechselt/); assert.equal(await page.evaluate(() => window.spuren.every((t) => t.readyState === 'ended')), true);
    assert.deepEqual(await page.evaluate(() => window.verstoss), []); await page.context().close();
  });
  await step('Erst Tasten, dann die Hand; Ziel verloren; Sieg während des Haltens', async () => {
    let page = await open({ store: { spread: 0, easy: false } }); await page.evaluate(() => { window.szene = { foto: 'offen', x: -80, y: -60 }; });
    await page.click('#camera'); await says(page, 'So nimmst du einen Pfeil', 20000);
    await page.focus('#board'); await page.keyboard.press('Shift+ArrowRight'); await page.waitForTimeout(400);
    await page.evaluate(() => { window.szene = { foto: 'zu', x: -80, y: -60 }; }); await says(page, 'Ziel steht', 8000);
    await page.waitForFunction(() => document.getElementById('mark').getAttribute('visibility') === 'visible'); await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(100);
    assert.equal(await page.evaluate(() => document.getElementById('mark').getAttribute('visibility')), 'visible', 'Tasten stören die Hand nicht'); await page.context().close();
    page = await open(); await page.mouse.move(...await spotOf(page, -60, 0)); await page.mouse.down(); await says(page, 'Ruhig');
    for (let i = 0; i < 45; i++) { await page.mouse.move(...await spotOf(page, -60 + 4 * i, 0)); await page.waitForTimeout(20); }
    assert.match(await status(page), /Halte kurz still/); await page.mouse.up();
    await page.focus('#board'); await page.keyboard.press('Shift+ArrowDown'); for (let i = 0; i < 10; i++) await page.keyboard.press('Shift+ArrowDown');
    await page.keyboard.press('Space'); const first = await status(page); await page.keyboard.press('Space'); assert.match(first, /Daneben/); assert.notEqual(await status(page), first, 'gleicher Wurf wird neu angesagt');
    await page.keyboard.press('Space'); await page.waitForTimeout(2600); assert.match(await status(page), /Leertaste wirft/); await page.context().close();
    const s1 = [130 * Math.sin(Math.PI / 10), -130 * Math.cos(Math.PI / 10)];
    page = await open({ store: { spread: 0, game: { start: 101 }, throws: [[0, -103], [0, -130], s1, [0, -130]] } }); assert.match(await status(page), /Spiel ist aus/);
    await page.click('#fresh'); await page.mouse.move(...await spotOf(page, 0, 0)); await page.mouse.down(); await page.evaluate(() => document.getElementById('undo').click());
    await page.waitForTimeout(480); await page.mouse.up(); assert.equal(await page.evaluate(() => JSON.parse(localStorage.luftpfeil).throws.length), 4, 'kein Wurf im gewonnenen Spiel'); await page.context().close();
  });
  await step('Standbild, Kamerabild außer Sicht, Grafik entzogen', async () => {
    let page = await open(); await page.evaluate(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (type, o) { const c = get.call(this, type, o); if (/webgl/.test(type)) window.grafik = c; return c; }; window.szene = { foto: 'offen', x: 0, y: 0 }; });
    await page.click('#camera'); await says(page, 'So nimmst du einen Pfeil', 20000); await page.waitForTimeout(400);
    await page.evaluate(() => { document.getElementById('view').style.marginTop = '3000px'; scrollTo(0, 0); window.szene.foto = 'zu'; }); await says(page, 'Ziel steht', 8000);
    // Genau ein offenes Bild, dann bleibt die Kamera stehen: Ein Bild allein ist kein Wurf, auch wenn es lange zu sehen ist.
    await page.evaluate(() => { window.szene = { foto: 'offen', x: 0, y: 0, einmal: true }; }); await page.waitForTimeout(500);
    assert.equal(await page.locator('#darts > g').count(), 0, 'Standbild');
    await page.evaluate(() => { window.szene = { foto: 'zu', x: 0, y: 0 }; window.steht = false; }); await page.waitForTimeout(700); assert.match(await status(page), /Ziel steht/);
    await page.evaluate(() => window.grafik.getExtension('WEBGL_lose_context').loseContext()); await says(page, 'ausgefallen');
    assert.deepEqual(await page.evaluate(() => window.spuren.map((t) => t.readyState)), ['ended']);
    await page.evaluate(() => { window.szene.foto = 'offen'; }); await page.click('#camera'); await says(page, 'So nimmst du einen Pfeil', 20000); await page.waitForTimeout(500);
    await page.evaluate(() => { window.szene.foto = 'zu'; }); await says(page, 'Ziel steht', 8000); await page.context().close();
    page = await open(); await page.evaluate(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (type, o) { return /webgl/.test(type) ? null : get.call(this, type, o); }; });
    await page.click('#camera'); await says(page, 'ließ sich nicht starten', 20000); assert.equal(await page.locator('#camera').textContent(), 'Kamera an'); await page.context().close();
  });
  await step('Kamera abgebrochen, verboten, nicht vorhanden', async () => {
    let page = await open(); await page.evaluate(() => { window.warten = 400; });
    await page.click('#camera'); await page.click('#camera'); await page.waitForTimeout(800);
    assert.deepEqual(await page.evaluate(() => [window.spuren.map((t) => t.readyState), document.getElementById('view').hidden, document.getElementById('camera').textContent]), [['ended'], true, 'Kamera an']);
    // Tabwechsel, während die Kamera noch startet: Sie darf im verdeckten Tab nicht angehen.
    await page.click('#camera'); await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true }); document.dispatchEvent(new Event('visibilitychange')); });
    await says(page, 'Tab gewechselt'); assert.equal(await page.evaluate(() => window.spuren.length === 2 && window.spuren.every((t) => t.readyState === 'ended')), true);
    await page.context().close();
    for (const [error, part] of [['NotAllowedError', 'nicht freigegeben'], ['NotFoundError', 'Keine Kamera'], ['fehlt', 'gibt die Kamera hier nicht frei']]) {
      page = await open({ error }); await page.click('#camera'); await says(page, part); await mouse(page, 0, 0); assert.equal((await boxes(page))[0], 'Bull'); await page.context().close();
    }
  });
  await step('Telefon und schmale Fenster', async () => {
    for (const [width, height] of [[390, 844], [320, 568], [844, 390], [812, 375], [667, 375], [640, 400], [820, 1180]]) {
      const page = await open({ viewport: { width, height }, ...(name === 'firefox' ? {} : { hasTouch: true }) });
      if (width > height) { const s = await page.locator('#status').boundingBox(); assert.ok(s.y + s.height <= height, `quer ${width}: Meldung bei ${s.y}`); }
      for (let i = 0; i < 3; i++) await mouse(page, 0, 200, 400);
      await page.evaluate(() => { for (const d of document.querySelectorAll('details')) d.open = true; });
      assert.ok(await page.evaluate(fits), `${width} läuft über`);
      assert.ok(await page.evaluate(() => { const box = document.getElementById('score').getBoundingClientRect(); return [...document.querySelectorAll('.turn li')].every((e) => e.scrollWidth <= e.clientWidth && e.getBoundingClientRect().right <= box.right); }), `${width}: Kästen passen nicht`);
      if (width === 390) { await page.evaluate(() => { document.documentElement.style.fontSize = '24px'; }); assert.ok(await page.evaluate(fits), 'große Schrift'); await page.evaluate(() => { document.documentElement.style.fontSize = ''; }); }
      if (width === 390) { await shot(page, 'telefon'); await accessible(page); }
      await page.context().close();
    }
  });
  await step('Wände wechseln, eigenes Bild, Merken', async () => {
    const page = await open(), image = () => page.evaluate(() => getComputedStyle(document.body, '::before').backgroundImage), choice = () => page.evaluate(() => document.documentElement.dataset.wall);
    assert.equal(await choice(), 'himbeere'); assert.equal(await image(), 'none'); await page.click('summary:has-text("Wand aussuchen")');
    const seen = new Set();
    for (const wall of ['Kneipe', 'Holz', 'Neon']) {
      await page.locator('#walls label', { hasText: wall }).click(); assert.equal(await choice(), wall.toLowerCase());
      const url = (await image()).match(/url\("(data:image\/webp[^"]+)"\)/)[1]; seen.add(url);
      assert.deepEqual(await page.evaluate(async (u) => { const i = new Image(); i.src = u; await i.decode(); return [i.naturalWidth, i.naturalHeight]; }, url), [2048, 1280]);
      await accessible(page); await shot(page, 'wand-' + wall.toLowerCase());
    }
    assert.equal(seen.size, 3); await page.focus('[value=neon]'); await page.keyboard.press('ArrowLeft'); assert.equal(await choice(), 'holz', 'mit Pfeiltasten');
    await page.reload(); assert.equal(await choice(), 'holz'); await page.click('summary:has-text("Wand aussuchen")'); assert.equal(await page.locator('#mine').isVisible(), false);
    await page.setInputFiles('#file', { name: 'kaputt.png', mimeType: 'image/png', buffer: Buffer.from('kein Bild') }); await says(page, 'nicht öffnen'); assert.equal(await choice(), 'holz');
    const photo = Buffer.from(await page.evaluate(() => { const c = Object.assign(document.createElement('canvas'), { width: 3000, height: 1500 }), p = c.getContext('2d'); p.fillStyle = '#fff'; p.fillRect(0, 0, 3000, 1500); return c.toDataURL('image/png').split(',')[1]; }), 'base64');
    await page.setInputFiles('#file', { name: 'wand.png', mimeType: 'image/png', buffer: photo }); await says(page, 'Dein Bild hängt.'); assert.equal(await choice(), 'eigen');
    await page.reload(); assert.equal(await choice(), 'eigen'); const own = (await image()).match(/url\("(data:image\/jpeg[^"]+)"\)/)[1];
    assert.deepEqual(await page.evaluate(async (u) => { const i = new Image(); i.src = u; await i.decode(); return [i.naturalWidth, i.naturalHeight]; }, own), [1920, 960], 'verkleinert');
    await accessible(page); await mouse(page, 0, 0); assert.equal((await boxes(page))[0], 'Bull');
    await page.evaluate(() => { localStorage['luftpfeil-wand'] = 'data:image/jpeg;base64,x"); color: red'; }); await page.reload(); assert.equal(await choice(), 'himbeere', 'verbogenes Bild');
    await page.evaluate(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'luftpfeil-wand') throw new DOMException('', 'QuotaExceededError'); return set.call(this, k, v); }; });
    await page.setInputFiles('#file', { name: 'wand.png', mimeType: 'image/png', buffer: photo }); await says(page, 'Zum Merken ist es zu groß'); await page.reload(); assert.equal(await choice(), 'himbeere');
    assert.deepEqual((await page.evaluate(() => window.verstoss)), []); await page.context().close();
  });
  await step('verbogener Speicher', async () => {
    const page = await open({ store: { game: { start: 7, players: 99 }, throws: [['x', 1]], spread: 'viel', gain: 1e9, grip: null, wall: 'x"]' } });
    assert.equal(await page.locator('.now').textContent(), '301'); await page.context().close();
  });
  assert.deepEqual(outside, [], 'Netzabrufe'); assert.deepEqual(errors, [], 'Fehler in der Seite');
  await browser.close();
  return done;
}

const names = (process.env.BROWSERS ?? 'chromium,firefox,webkit').split(',');
const results = await Promise.allSettled(names.map(check));
results.forEach((r, i) => console.log(`${names[i]}: ${r.status === 'fulfilled' ? 'bestanden\n  ' + r.value.join('\n  ') : 'FEHLER\n' + r.reason.stack}`));
process.exit(results.some((r) => r.status === 'rejected') ? 1 : 0);
