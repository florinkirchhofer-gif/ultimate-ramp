// Zeigt für typische Ausbaustufen, wie sich die Fahrzeit zusammensetzt und was ein einzelnes Upgrade bringt.
import { CARS, WORLDS, UPGRADES, byId } from '../src/game/config.js';
import { Track } from '../src/game/track.js';
import { Run } from '../src/game/run.js';
import { computeStats } from '../src/game/upgrades.js';
import { botInput } from './bot.mjs';
const tracks = {};
export function sim(car, lv, world = 'alps', ballast = 'mid', seed) {
  const levels = typeof lv === 'number' ? Object.fromEntries(UPGRADES.map((u) => [u.id, lv])) : lv;
  const run = new Run((tracks[world + seed] ||= new Track({ ...byId(WORLDS, world), ...(seed && { seed }) })), computeStats(car, levels, ballast, world));
  const t = { burn: 0, air: 0, coast: 0, empty: 0 }; let n = 0, inp;
  while (!run.finished && run.car.time < 900) {
    if (n++ % 16 === 0) inp = botInput(run);
    run.step(inp);
    const c = run.car; t[!c.grounded ? 'air' : c.throttle ? 'burn' : 'coast'] += 1 / 240;
    if (c.fuel <= 0 && !t.empty) t.empty = c.s;
  }
  return { r: run.result, t };
}
const show = (name, { r, t }) => console.log(`${name.padEnd(22)} ${r.distance.toFixed(0).padStart(7)}m ${r.time.toFixed(0).padStart(4)}s  Motor ${t.burn.toFixed(0)}s Luft ${t.air.toFixed(0)}s Rollen ${t.coast.toFixed(0)}s  Tank leer bei ${t.empty.toFixed(0)}m  vmax ${(r.topSpeed * 3.6).toFixed(0)} Flug ${r.bestAir.toFixed(0)}m`);
// Mittel über mehrere Strecken, damit einzelne unglückliche Landungen das Bild nicht verzerren
const mean = (...a) => { let d = 0, z = 0; for (let k = 1; k <= 30; k++) { const { r } = sim(...a, k * 97); d += r.distance / 30; z += r.time / 30; } return [d, z]; };
if (!process.argv[2]) CARS.forEach((c, i) => {
  const lo = i ? Math.min(CARS[i - 1].cap, 35) : 0, hi = Math.min(c.cap, 45);
  show(`${c.id} ${lo}`, sim(c.id, lo)); show(`${c.id} ${hi}`, sim(c.id, hi));
});
else {
  const [car, lv] = [process.argv[2], +process.argv[3]], world = process.argv[4] || 'alps';
  const base = Object.fromEntries(UPGRADES.map((u) => [u.id, lv]));
  const [d0, z0] = mean(car, base, world, 'mid');
  console.log(`${car} ${lv}: ${d0.toFixed(0)} m, ${z0.toFixed(0)} s`);
  const pct = (a) => (100 * (mean(...a)[0] / d0 - 1)).toFixed(1).padStart(6) + ' %';
  for (const u of UPGRADES) if (u.id !== 'sponsor') console.log(u.id.padEnd(8), [1, 3].map((d) => pct([car, { ...base, [u.id]: lv + d }, world, 'mid'])).join('  '));
  for (const b of ['light', 'heavy']) console.log(b.padEnd(8), pct([car, base, world, b]));
}
