// Dauerlauf: Bot fährt im echten Spiel, gemessen werden Bildzeiten und Speicher. node tools/soak.mjs car,level,world sekunden breite x höhe
import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';
const [arg = 'super,14,alps', secs = '30', size = '1920x1080'] = process.argv.slice(2), [car, lv, world] = arg.split(','), [w, h] = size.split('x').map(Number);
const server = await serve(0), browser = await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist', '--enable-gpu', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: w, height: h } }), errors = []; page.on('pageerror', (e) => errors.push(String(e.stack))); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.addInitScript(({ car, lv, world }) => localStorage.setItem('ultimate-ramp-save', JSON.stringify({ cars: ['starter', car], car, worlds: ['alps', world], world, levels: Object.fromEntries(['engine', 'tires', 'aero', 'weight', 'boost', 'susp', 'tank', 'sponsor'].map((k) => [k, +lv])), runs: 5, daily: { last: '2999-01-01', streak: 1 } })), { car, lv, world });
await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.game); await page.waitForTimeout(800);
await page.evaluate(async () => { const { botInput } = await import('/tools/bot.mjs'); game.input.read = () => botInput(game.run); });
await page.click('#btnStart'); await page.waitForFunction(() => game.state === 'run' && !game.busy);
const r = await page.evaluate((secs) => new Promise((ok) => {
  const t = [], mem = []; let last = performance.now(); const t0 = last;
  const f = (n) => { t.push(n - last); last = n; if (t.length % 300 === 0) mem.push([Math.round(game.run.car.s), game.stage.renderer.info.memory.geometries, game.stage.renderer.info.memory.textures]);
    if (n - t0 < secs * 1000 && game.state === 'run') requestAnimationFrame(f); else { t.sort((a, b) => a - b); ok({ bilder: t.length, fps: +(1000 / (t.reduce((a, b) => a + b) / t.length)).toFixed(1), p95: +t[Math.floor(t.length * 0.95)].toFixed(1), p99: +t[Math.floor(t.length * 0.99)].toFixed(1), max: +t.at(-1).toFixed(1), s: Math.round(game.run.car.s), tier: game.stage.tier, calls: game.stage.renderer.info.render.calls, tris: game.stage.renderer.info.render.triangles, mem: mem.filter((_, i, a) => i % Math.ceil(a.length / 5) === 0) }); } };
  requestAnimationFrame(f);
}), +secs);
await page.screenshot({ path: `test-output/soak-${car}-${world}.png` });
console.log(arg, size, JSON.stringify(r), errors.slice(0, 3).join('\n')); await browser.close(); server.close();
