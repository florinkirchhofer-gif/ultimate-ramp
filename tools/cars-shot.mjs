// Alle Autos in der Garage und auf der Strecke fotografieren: node tools/cars-shot.mjs <Stufe> [auto,auto]
import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';
const [lv = '0', list = 'starter,sports,muscle,super,hyper,future'] = process.argv.slice(2), ids = list.split(',');
const server = await serve(0), browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1300, height: 640 } }), errors = [];
page.on('pageerror', (e) => errors.push(String(e.stack || e))); page.on('console', (m) => (m.type() === 'error' || /nicht geladen/.test(m.text())) && errors.push(m.text()));
await page.addInitScript(({ lv, ids }) => localStorage.setItem('ultimate-ramp-save', JSON.stringify({ money: 123456, cars: ['starter', 'sports', 'muscle', 'super', 'hyper', 'future'], car: ids[0], worlds: ['alps'], world: 'alps', levels: Object.fromEntries(['engine', 'tires', 'aero', 'weight', 'boost', 'susp', 'tank', 'sponsor'].map((k) => [k, +lv])), runs: 5, records: { alps: 640 }, daily: { last: '2999-01-01', streak: 1 } })), { lv, ids });
await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.game); await page.waitForTimeout(700);
for (const id of ids) {
  await page.click('[data-tab=cars]'); const b = page.locator(`[data-act=selectCar][data-id=${id}]`); if (await b.count()) await b.click();
  await page.waitForFunction((id) => game.garage.carKey?.includes(id), id);
  for (const v of ['front', 'rear', 'side']) { await page.click(`[data-view=${v}]`); await page.waitForTimeout(1100); await page.screenshot({ path: `test-output/auto-${id}-${lv}-${v}.png`, clip: { x: 0, y: 53, width: 740, height: 480 } }); }
}
console.log(errors.length ? 'FEHLER ' + [...new Set(errors)].join('\n') : 'ok'); await browser.close(); server.close();
