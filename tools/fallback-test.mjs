// Prüft: Ohne Modelldateien läuft das Spiel mit der einfachen Karosserie, mit Dateien sind alle sechs Modelle geladen.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { serve } from './serve.mjs';
const server = await serve(0), browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }), url = `http://127.0.0.1:${server.address().port}/`;
for (const block of [true, false]) {
  const page = await (await browser.newContext()).newPage(), errs = []; page.on('pageerror', (e) => errs.push(String(e.stack)));
  if (block) await page.route('**/*.bin', (r) => r.abort());
  await page.goto(url); await page.waitForFunction(() => window.game); await page.waitForTimeout(block ? 500 : 4000);
  const st = await page.evaluate(async () => { const m = await import('/src/scene/carAssets.js'); return ['starter', 'sports', 'muscle', 'super', 'hyper', 'future'].map((c) => !!m.carAsset(c)); });
  assert.deepEqual(st, Array(6).fill(!block)); assert.equal(await page.evaluate(() => game.garage.car.wheels.length), 4);
  await page.click('#btnStart'); await page.waitForFunction(() => game.state === 'run' && game.run.car.time > 1); assert.deepEqual(errs, []); console.log(block ? 'ok ohne Modelle' : 'ok alle Modelle geladen'); await page.close();
}
await browser.close(); server.close();
