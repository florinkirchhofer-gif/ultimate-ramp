// Spielt die Progression ohne Grafik durch und zeigt, wann welche Freischaltung erreicht wird.
import { CARS, WORLDS, UPGRADES, byId } from '../src/game/config.js';
import { Track } from '../src/game/track.js';
import { Run } from '../src/game/run.js';
import { computeStats, buyUpgrade, buyCar, buyWorld, upgradeInfo, lockReason, topSpeed } from '../src/game/upgrades.js';
import { Economy } from '../src/game/economy.js';
import { settleRun, totalLevels } from '../src/game/progress.js';
import { newSave } from '../src/game/save.js';
import { botInput } from './bot.mjs';

const tracks = {};
export function drive(save) {
  const st = computeStats(save.car, save.levels, save.ballast, save.world, save.prestige.stars);
  const run = new Run((tracks[save.world] ||= new Track(byId(WORLDS, save.world))), st);
  let n = 0, input;
  while (!run.finished && run.car.time < 900) {
    if (n++ % 16 === 0) input = botInput(run);
    run.step(input);
  }
  run.finish();
  return { run, st };
}

const save = newSave(), eco = new Economy(save);
const MAX = +(process.argv[2] || 260);
let clock = 0;
for (let i = 1; i <= MAX; i++) {
  const { run, st } = drive(save);
  const r = run.result;
  const pay = settleRun(save, eco, r, st);
  clock += r.time + 15; // 15 s Garage und Abrechnung
  const bought = [];
  for (let again = true; again;) {
    again = false;
    const car = CARS.find((c) => !save.cars.includes(c.id));
    const world = WORLDS.find((w) => !save.worlds.includes(w.id));
    if (car && buyCar(save, eco, car.id)) { bought.push('*** ' + car.name); again = true; continue; }
    if (world && buyWorld(save, eco, world.id)) { bought.push('+++ ' + world.name); again = true; continue; }
    const list = UPGRADES.map((u) => upgradeInfo(save, u.id)).filter((u) => !u.maxed).sort((a, b) => a.price - b.price);
    // auf ein neues Auto sparen, sobald es in Reichweite ist
    const saving = car && !lockReason(car, save) && car.price < pay.grandTotal * 4;
    if (list[0] && list[0].price <= save.money && !(saving && list[0].price > car.price * 0.04) && buyUpgrade(save, eco, list[0].id)) { bought.push(list[0].id); again = true; }
  }
  if (i <= 15 || i % 10 === 0 || bought.some((b) => b[0] === '*' || b[0] === '+'))
    console.log(`${String(i).padStart(3)} ${(clock / 60).toFixed(0).padStart(4)}min ${save.world.padEnd(6)} ${String(Math.floor(r.distance)).padStart(7)}m ${r.time.toFixed(0).padStart(4)}s vmax ${(r.topSpeed * 3.6).toFixed(0).padStart(5)} air ${r.bestAir.toFixed(0).padStart(5)}m perf ${r.perfect} hit ${r.hits} crash ${r.crashes} pay ${String(pay.grandTotal).padStart(9)} lvl ${totalLevels(save)}  ${bought.join(' ')}`);
}
