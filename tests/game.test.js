import test from 'node:test';
import assert from 'node:assert/strict';
import { CARS, UPGRADES, WORLDS, BALLAST } from '../src/game/config.js';
import { Track, HALF_WIDTH } from '../src/game/track.js';
import { Run } from '../src/game/run.js';
import { computeStats, upgradePrice, upgradeInfo, buyUpgrade, buyCar, buyWorld, topSpeed } from '../src/game/upgrades.js';
import { Economy, computeReward } from '../src/game/economy.js';
import { settleRun, dailyStatus, claimDaily, doPrestige, prestigeStars, milestoneDistance } from '../src/game/progress.js';
import { newSave, sanitize } from '../src/game/save.js';
import { botInput } from '../tools/bot.mjs';

const levels = (n) => Object.fromEntries(UPGRADES.map((u) => [u.id, n]));
const track = new Track(WORLDS[0]);
function drive(stats, tr = track, input = botInput) {
  const run = new Run(tr, stats);
  let n = 0, inp;
  while (!run.finished && run.car.time < 900) {
    if (n++ % 16 === 0) inp = input(run);
    run.step(inp);
    assert.ok(Number.isFinite(run.car.s + run.car.y + run.car.pitch + run.car.x), 'Physik bleibt endlich');
    assert.ok(Math.abs(run.car.x) <= HALF_WIDTH, 'Auto bleibt auf der Bahn');
    assert.ok(run.car.y > tr.height(run.car.s) - 0.6, `Auto fällt nicht durch die Bahn bei ${run.car.s}`);
  }
  return run;
}

test('Strecke ist deterministisch, stetig und ohne Ende', () => {
  const a = new Track(WORLDS[0]), b = new Track(WORLDS[0]);
  a.ensure(60000); for (let s = 0; s < 60000; s += 700) b.ensure(s);
  b.ensure(60000);
  for (let s = 0; s < 60000; s += 13.7) assert.equal(a.height(s), b.height(s));
  for (let s = 0; s < 20000; s += 0.5) assert.ok(Math.abs(a.height(s + 0.5) - a.height(s)) < 0.6, `Sprung bei ${s}`);
  a.ensure(1e6);
  assert.ok(Number.isFinite(a.height(999999)));
});

test('Jedes Auto kommt in jeder Welt sinnvoll zum Stillstand', () => {
  for (const w of WORLDS) {
    const tr = new Track(w);
    for (const c of CARS) for (const l of [0, 8, 40]) {
      const run = drive(computeStats(c.id, levels(l), 'mid', w.id), tr);
      assert.ok(run.finished, `${c.id} ${l} ${w.id} hält an`);
      assert.ok(run.result.distance > 100, `${c.id} ${l} ${w.id}: ${run.result.distance}`);
    }
  }
});

test('Ohne Eingabe kommt die Klapperkiste 120 bis 350 m weit', () => {
  const d = drive(computeStats('starter', levels(0)), track, () => ({ steer: 0, pitch: 0, boost: false })).result.distance;
  assert.ok(d > 120 && d < 350, String(d));
});

test('Jedes Upgrade verbessert im Mittel die Distanz', () => {
  const tracks = Array.from({ length: 14 }, (_, i) => new Track({ ...WORLDS[0], seed: 31 * i + 7 }));
  const mean = (lv) => tracks.reduce((t, tr) => t + drive(computeStats('starter', lv), tr).result.distance, 0) / tracks.length;
  const base = mean(levels(3));
  for (const u of UPGRADES.filter((e) => e.id !== 'sponsor')) {
    const d = mean({ ...levels(3), [u.id]: 6 });
    assert.ok(d > base, `${u.id}: ${base.toFixed(0)} -> ${d.toFixed(0)}`);
  }
});

test('Jedes Upgrade ändert Fahrwerte in die richtige Richtung, auf jeder Stufe', () => {
  const dir = { engine: ['power', 1], tires: ['crr', -1], aero: ['cda', -1], weight: ['mass', -1], boost: ['boostForce', 1], susp: ['landLoss', -1], tank: ['fuel', 1], sponsor: ['sponsor', 1] };
  for (const u of UPGRADES) for (let l = 0; l < 60; l++) {
    const [k, s] = dir[u.id];
    const a = computeStats('future', { ...levels(5), [u.id]: l })[k], b = computeStats('future', { ...levels(5), [u.id]: l + 1 })[k];
    assert.ok((b - a) * s > 0, `${u.id} ${l}`);
  }
});

test('Preise steigen mit jeder Stufe', () => {
  assert.deepEqual([0, 1, 2, 3, 4].map((l) => upgradePrice('engine', l)), [100, 250, 500, 1000, 2000]);
  for (const u of UPGRADES) for (let l = 0; l < 80; l++) assert.ok(upgradePrice(u.id, l + 1) > upgradePrice(u.id, l), `${u.id} ${l}`);
});

test('Fahrzeuge werden von Klasse zu Klasse schneller', () => {
  const v = CARS.map((c) => topSpeed(computeStats(c.id, levels(8))));
  for (let i = 1; i < v.length; i++) assert.ok(v[i] > v[i - 1], v.join(' '));
});

test('Schweres Auto verliert bei Treffern weniger Tempo', () => {
  assert.ok(BALLAST.heavy.mass > BALLAST.light.mass);
  const keep = (b) => { const m = computeStats('starter', levels(0), b).mass; return m / (m + 320); };
  assert.ok(keep('heavy') > keep('light'));
});

test('Belohnung: 1 $ pro Meter, Summe entspricht den Zeilen', () => {
  const st = computeStats('starter', levels(0));
  const r = { distance: 1000.9, bestAir: 0, perfect: 0, flips: 0, coins: 0, coinMoney: 0, hits: 1, crashes: 0 };
  assert.equal(computeReward(r, 5000, st).total, 1000);
  const rich = computeReward({ ...r, bestAir: 80, perfect: 3, flips: 2, coins: 4, coinMoney: 30 }, 700, { ...st, sponsor: 1.45, worldIncome: 1.4, prestige: 1.5 });
  assert.equal(rich.total, rich.lines.reduce((t, l) => t + l.amount, 0));
  assert.ok(rich.isRecord);
});

test('Konto: Stand = Einnahmen - Ausgaben, nie negativ', () => {
  const save = newSave(), eco = new Economy(save);
  assert.equal(eco.spend(1, 'x'), false);
  for (let i = 0; i < 40; i++) {
    const st = computeStats(save.car, save.levels, save.ballast, save.world);
    const before = save.money;
    const pay = settleRun(save, eco, drive(st).result, st);
    assert.equal(save.money - before, pay.grandTotal, 'Anzeige entspricht Gutschrift');
    if (i < 15 || save.cars.length > 1) for (const u of UPGRADES) buyUpgrade(save, eco, u.id);
    buyCar(save, eco, 'sports'); buyWorld(save, eco, 'canyon');
    assert.equal(save.money, save.stats.earned - save.stats.spent);
    assert.ok(save.money >= 0);
    assert.equal(save.ledger[0].balance, save.money);
  }
  assert.ok(save.cars.includes('sports'), 'nach 40 Fahrten ist das zweite Auto da');
});

test('Upgrade-Deckel und Sperren greifen', () => {
  const save = newSave(), eco = new Economy(save);
  save.money = 1e12;
  while (buyUpgrade(save, eco, 'engine'));
  assert.equal(save.levels.engine, 8);
  assert.equal(upgradeInfo(save, 'engine').maxed, true);
  assert.equal(buyCar(save, eco, 'sports'), false, 'Rekord fehlt');
  save.records.alps = 600;
  assert.equal(buyCar(save, eco, 'sports'), true);
  assert.equal(buyCar(save, eco, 'sports'), false, 'kein Doppelkauf');
});

test('Speicherstand übersteht JSON und beschädigte Daten', () => {
  const s = newSave(); s.money = 123; s.levels.aero = 4; s.cars.push('sports'); s.car = 'sports'; s.records.alps = 900.5;
  assert.deepEqual(sanitize(JSON.parse(JSON.stringify(s))), s);
  assert.deepEqual(sanitize(null), newSave());
  const bad = sanitize({ money: -5, levels: { engine: 'x' }, car: 'gibtsnicht', cars: 7, records: null, ledger: [null, {}], settings: { volume: 9 }, achievements: 3 });
  assert.equal(bad.money, 0); assert.equal(bad.car, 'starter'); assert.equal(bad.settings.volume, 1);
});

test('Tagesbonus: einmal pro Tag, Serie zählt, Lücke setzt zurück', () => {
  const save = newSave(), eco = new Economy(save);
  assert.ok(claimDaily(save, eco, new Date(2026, 0, 31)) > 0);
  assert.equal(claimDaily(save, eco, new Date(2026, 0, 31, 23)), 0);
  assert.equal(claimDaily(save, eco, new Date(2026, 0, 30)), 0, 'Uhr zurückstellen hilft nicht');
  claimDaily(save, eco, new Date(2026, 1, 1)); assert.equal(save.daily.streak, 2);
  assert.equal(dailyStatus(save, new Date(2026, 1, 5)).streak, 1);
});

test('Prestige setzt zurück und gibt dauerhaften Bonus', () => {
  const save = newSave(), eco = new Economy(save);
  assert.equal(doPrestige(save, eco), 0);
  save.records.alps = 12000; save.levels.engine = 9; eco.earn(5000, 'x'); save.cars.push('sports');
  const stars = prestigeStars(save);
  assert.ok(stars >= 1);
  assert.equal(doPrestige(save, eco), stars);
  assert.equal(save.levels.engine, 0); assert.deepEqual(save.cars, ['starter']); assert.equal(save.prestige.careerBest, 12000);
  assert.ok(computeStats('starter', save.levels, 'mid', 'alps', save.prestige.stars).prestige > 1);
  assert.equal(save.money, save.stats.earned - save.stats.spent);
  assert.equal(prestigeStars(save), 0, 'nicht sofort wiederholbar');
});

test('Salto wird gezählt, Dachlandung ist ein Crash', () => {
  const st = computeStats('super', levels(12));
  let flips = 0, crashes = 0;
  for (let k = 0; k < 6; k++) {
    const run = drive(st, new Track({ ...WORLDS[0], seed: k + 1 }), (r) => {
      const c = r.car, left = c.y - r.track.height(c.s);
      return { steer: 0, boost: false, pitch: !c.grounded && c.airTime < 1.3 && left > 0 ? 1 : 0 };
    });
    flips += run.result.flips; crashes += run.result.crashes;
  }
  assert.ok(flips > 0, 'Saltos: ' + flips);
  const always = drive(st, track, (r) => ({ steer: 0, boost: false, pitch: r.car.grounded ? 0 : 1 }));
  assert.ok(always.result.crashes > 0, 'Dauerrotation crasht');
});

test('Meilensteine steigen endlos', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(milestoneDistance), [250, 500, 1000, 2500, 5000, 10000]);
});
