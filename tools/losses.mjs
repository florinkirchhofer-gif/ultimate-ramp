// Woran geht Tempo verloren? Summiert Geschwindigkeitsverluste einer Fahrt nach Ursache.
import { WORLDS, UPGRADES, byId } from '../src/game/config.js';
import { Track } from '../src/game/track.js';
import { Run } from '../src/game/run.js';
import { computeStats } from '../src/game/upgrades.js';
import { botInput } from './bot.mjs';
const [car, lv, world = 'alps'] = process.argv.slice(2);
const run = new Run(new Track(byId(WORLDS, world)), computeStats(car, Object.fromEntries(UPGRADES.map((u) => [u.id, +lv])), 'mid', world));
const sum = {}; let n = 0, inp;
while (!run.finished && run.car.time < 900) {
  if (n++ % 16 === 0) inp = botInput(run);
  const v0 = run.car.speed, k = run.events.length;
  run.step(inp);
  const d = run.car.speed - v0, ev = run.events.slice(k).find((e) => ['land', 'hit', 'crash', 'scrape'].includes(e.type));
  const key = ev ? ev.type : d < -0.35 ? 'stoss' : 'stetig';
  sum[key] = (sum[key] || 0) + d;
  if (ev?.type === 'land' && ev.airTime > 1 && n < 1e6) console.log(`Landung ${run.car.s.toFixed(0)}m v ${v0.toFixed(0)}->${run.car.speed.toFixed(0)} Luft ${ev.airTime.toFixed(1)}s Aufprall ${ev.impact.toFixed(1)} Neigung ${ev.tilt.toFixed(2)} Verlust ${(ev.loss*100).toFixed(0)}% ${run.track.featureAt(run.car.s)?.type || ''}`);
}
console.log(car, lv, run.result.distance.toFixed(0), Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, Math.round(v)])));
