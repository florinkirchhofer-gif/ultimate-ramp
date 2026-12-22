// Werkzeug: Szene ansteuern und Bildschirmfotos machen. node tools/shot.mjs <szenario>
import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';
import { mkdirSync } from 'node:fs';
mkdirSync('test-output', { recursive: true });
const [what = 'garage', arg = '', size = '1440x810'] = process.argv.slice(2), [w, h] = size.split('x').map(Number);
const server = await serve(0), url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: w < 900, isMobile: w < 900 });
const errors = []; page.on('pageerror', (e) => errors.push(String(e.stack || e))); page.on('console', (m) => ['error', 'warning'].includes(m.type()) && errors.push(m.text()));
const snap = async (n) => { await page.screenshot({ path: `test-output/${n}.png` }); };
const [car, lv, world] = arg.split(',');
await page.addInitScript(({ car, lv, world, what }) => {
  if (!car) return; const l = +lv || 0;
  const all = ['starter', 'sports', 'muscle', 'super', 'hyper', 'future'];
  localStorage.setItem('ultimate-ramp-save', JSON.stringify({ money: 123456, cars: all, car, worlds: ['alps', 'canyon', 'polar', 'moon'], world: world || 'alps', levels: Object.fromEntries(['engine', 'tires', 'aero', 'weight', 'boost', 'susp', 'tank', 'sponsor'].map((k) => [k, l])), runs: 5, records: { alps: 640 }, totalDistance: 8800, daily: { last: '2999-01-01', streak: 1 } }));
}, { car, lv, world, what });
await page.goto(url); await page.waitForFunction(() => window.game, null, { timeout: 20000 }).catch(() => errors.push('kein Spielstart: ' + 'timeout'));
await page.waitForTimeout(1500);
const tag = `${what}-${arg.replace(/,/g, '-') || 'neu'}-${w}`;
if (what === 'garage') await snap(tag);
if (what === 'views') for (const v of ['front', 'side', 'rear', 'top']) { await page.click(`[data-view=${v}]`); await page.waitForTimeout(1300); await snap(`${tag}-${v}`); }
if (what === 'tabs') for (const v of ['cars', 'worlds', 'awards', 'ledger']) { await page.click(`[data-tab=${v}]`); await page.waitForTimeout(300); await snap(`${tag}-${v}`); }
if (what === 'run') {
  const times = (process.argv[5] || '1.2,4,8,12').split(',').map(Number);
  await page.click('#btnStart'); await page.waitForFunction(() => game.state === 'run');
  for (const t of times) { await page.waitForFunction((t) => game.run.car.time > t || game.state !== 'run', t, { timeout: 120000 }); await snap(`${tag}-${t}`); }
  console.log(await page.evaluate(() => JSON.stringify({ s: game.run.car.s, tier: game.stage.tier, calls: game.stage.renderer.info.render.calls, tris: game.stage.renderer.info.render.triangles })));
}
console.log(tag, await page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); const e = g?.getExtension('WEBGL_debug_renderer_info'); return e && g.getParameter(e.UNMASKED_RENDERER_WEBGL); }));
if (errors.length) console.log('FEHLER', [...new Set(errors)].slice(0, 8).join('\n'));
await browser.close(); server.close();
