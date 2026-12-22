// Spielt den echten Ablauf im Browser durch. node tools/browser-test.mjs [chrome|msedge|firefox|webkit] [desktop|phone|land]
import * as pw from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { serve } from './serve.mjs';
mkdirSync('test-output', { recursive: true });
const [name = 'chrome', form = 'desktop', base] = process.argv.slice(2), tag = `flow-${name}-${form}`;
const server = base ? null : await serve(0), url = base || `http://127.0.0.1:${server.address().port}/`;
const kind = { firefox: 'firefox', webkit: 'webkit' }[name] || 'chromium';
const browser = await pw[kind].launch(kind === 'chromium' ? { channel: name, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--mute-audio'] } : {});
const size = { desktop: { width: 1366, height: 768 }, phone: { width: 390, height: 844 }, land: { width: 844, height: 390 } }[form], touch = form !== 'desktop';
const ctx = await browser.newContext({ viewport: size, hasTouch: touch, ...(kind !== 'firefox' && { isMobile: touch }), deviceScaleFactor: touch ? 2 : 1 });
const page = await ctx.newPage(), errors = [];
page.on('pageerror', (e) => errors.push(String(e.stack || e))); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const press = (s) => (touch ? page.tap(s) : page.click(s)), snap = (n) => page.screenshot({ path: `test-output/${tag}-${n}.png` });
const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('ultimate-ramp-save')));
const step = (t) => console.log(`  ok ${t}`);
try {
  await page.goto(url); await page.waitForFunction(() => window.game, null, { timeout: 30000 }); await page.waitForTimeout(700); await snap('1-garage');
  assert.equal(await page.textContent('#money'), '0 $');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'keine Überbreite');

  const drive = async (shot) => {
    await page.waitForFunction(() => game.state === 'run' && !game.busy, null, { timeout: 30000 });
    if (shot) { await page.waitForFunction(() => game.run.car.time > 4 || game.state !== 'run', null, { timeout: 60000 }); await snap(shot); }
    await page.waitForFunction(() => game.state === 'results' && !document.getElementById('results').hidden, null, { timeout: 120000 });
  };
  await press('#btnStart'); await drive('2-fahrt'); await page.waitForTimeout(2600); await snap('3-ergebnis');
  const one = await read(), dist = await page.evaluate(() => game.run.result.distance);
  assert.equal(one.runs, 1); assert.ok(one.money > 100); assert.equal(one.money, one.stats.earned); assert.ok(Math.abs(one.records.alps - dist) < 1e-6);
  assert.equal(await page.evaluate(() => document.getElementById('rTotal').textContent), await page.evaluate(() => document.getElementById('rBalance').textContent), 'erste Fahrt: Verdienst = Kontostand');
  step(`Fahrt 1: ${dist.toFixed(0)} m, ${one.money} $`);

  await press('#btnGarage'); await page.waitForFunction(() => game.state === 'garage' && !game.busy);
  await page.waitForTimeout(400);
  if (await page.isVisible('#modal')) { await press('#dialog .primary'); await page.waitForTimeout(200); step('Tagesbonus abgeholt'); }
  const before = await read();
  await press('[data-act=buyUpgrade][data-id=engine]'); await page.waitForTimeout(250); await snap('4-kauf');
  const after = await read(); assert.equal(after.levels.engine, 1); assert.equal(before.money - after.money, 100); step('Motor gekauft, 100 $ abgebucht');
  await page.evaluate(() => { while (document.querySelector('[data-act=buyUpgrade][data-id=boost]:not(.no)')) document.querySelector('[data-act=buyUpgrade][data-id=boost]').click(); });
  for (const t of ['cars', 'worlds', 'awards', 'ledger', 'upgrades']) { await press(`[data-tab=${t}]`); await page.waitForTimeout(120); await snap(`5-${t}`); assert.ok((await page.textContent('#content')).length > 100); }
  step('Alle Reiter gefüllt');

  await page.reload(); await page.waitForFunction(() => window.game, null, { timeout: 30000 });
  const loaded = await page.evaluate(() => ({ e: game.save.levels.engine, r: game.save.runs, m: game.save.money }));
  assert.equal(loaded.e, 1); assert.equal(loaded.r, 1); step('Spielstand nach Neuladen vorhanden');

  // Zweite Fahrt mit Lenkung, Pause, Kamera, Zeitraffer, vorzeitigem Ende
  await page.waitForTimeout(700); await press('#btnStart'); await page.waitForFunction(() => game.state === 'run' && !game.busy, null, { timeout: 30000 });
  if (touch) await page.evaluate(() => document.querySelector('[data-hold=left]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 5 })));
  else await page.keyboard.down('KeyA');
  await page.waitForFunction(() => game.run.car.x < -1, null, { timeout: 15000 });
  if (touch) await page.evaluate(() => document.querySelector('[data-hold=left]').dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 5 }))); else await page.keyboard.up('KeyA');
  step('Lenkung reagiert');
  await press('#btnPause'); await page.waitForTimeout(250); await snap('6-pause');
  const s1 = await page.evaluate(() => game.run.car.s); await page.waitForTimeout(400); assert.equal(await page.evaluate(() => game.run.car.s), s1);
  await press('#dialog .primary'); await page.waitForFunction((s) => game.run.car.s > s || game.state !== 'run', s1); step('Pause hält an und setzt fort');
  for (let i = 0; i < 4; i++) await press('#btnCam');
  assert.equal(await page.evaluate(() => game.save.settings.camera), 'auto'); await press('#btnFast'); assert.equal(await page.evaluate(() => game.fast), true);
  await press('#btnEnd'); await page.waitForFunction(() => game.state === 'results' && !document.getElementById('results').hidden, null, { timeout: 20000 });
  assert.equal((await read()).runs, 2); step('Vorzeitiges Ende wird abgerechnet');
  await press('#btnAgain'); await drive(); assert.equal((await read()).runs, 3); step('Direkt nochmal fahren');
  await press('#btnGarage'); await page.waitForFunction(() => game.state === 'garage' && !game.busy); await press('#btnSound'); assert.equal((await read()).settings.sound, false); step('Ton aus gespeichert');
  await press('#btnSettings'); await page.waitForTimeout(250); await snap('7-einstellungen'); await press('#dialog .primary');
  const end = await read(); assert.equal(end.money, end.stats.earned - end.stats.spent); step('Kontostand = Einnahmen - Ausgaben');
  assert.deepEqual(errors, []);
  console.log(`BESTANDEN ${tag}`);
} catch (e) { await snap('fehler').catch(() => {}); console.log(`FEHLGESCHLAGEN ${tag}\n${e.stack}\n${errors.join('\n')}`); process.exitCode = 1; }
await browser.close(); server?.close();
