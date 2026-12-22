// Langzeitmotivation: Meilensteine, Erfolge, Tagesbonus, Prestige.
import { CARS, UPGRADES, WORLDS, PRESTIGE_MIN } from './config.js';
import { formatNumber as n } from './format.js';
import { newSave } from './save.js';
import { computeReward } from './economy.js';

/** Endlose Reihe 250, 500, 1.000, 2.500, 5.000, 10.000 ... */
export function milestoneDistance(i) {
  return [250, 500, 1000][i % 3] * 10 ** Math.floor(i / 3);
}

export const bestRecord = (s) => Math.max(0, ...Object.values(s.records));

export const ACHIEVEMENTS = [
  { id: 'run1', name: 'Erste Fahrt', text: 'Eine Fahrt beenden', reward: 30, goal: 1, value: (s) => s.runs },
  { id: 'd500', name: 'Aus dem Gröbsten raus', text: '500 m in einer Fahrt', reward: 150, goal: 500, value: bestRecord },
  { id: 'd2500', name: 'Fernfahrer', text: '2.500 m in einer Fahrt', reward: 2000, goal: 2500, value: bestRecord },
  { id: 'd10k', name: 'Zehn Kilometer', text: '10.000 m in einer Fahrt', reward: 20000, goal: 10000, value: bestRecord },
  { id: 'd25k', name: 'Horizontjäger', text: '25.000 m in einer Fahrt', reward: 150000, goal: 25000, value: bestRecord },
  { id: 'v100', name: 'Blitzer ausgelöst', text: '200 km/h erreichen', reward: 500, goal: 200, value: (s) => s.stats.topSpeed * 3.6 },
  { id: 'v400', name: 'Schneller als jeder Zug', text: '500 km/h erreichen', reward: 25000, goal: 500, value: (s) => s.stats.topSpeed * 3.6 },
  { id: 'v1235', name: 'Schallmauer', text: '1.235 km/h erreichen', reward: 250000, goal: 1235, value: (s) => s.stats.topSpeed * 3.6 },
  { id: 'air50', name: 'Abgehoben', text: '50 m weit springen', reward: 300, goal: 50, value: (s) => s.stats.bestAir },
  { id: 'air250', name: 'Flugschein', text: '250 m weit springen', reward: 8000, goal: 250, value: (s) => s.stats.bestAir },
  { id: 'air1000', name: 'Startfreigabe', text: '1.000 m weit springen', reward: 300000, goal: 1000, value: (s) => s.stats.bestAir },
  { id: 'flip1', name: 'Kopfüber', text: 'Einen Salto landen', reward: 400, goal: 1, value: (s) => s.stats.flips },
  { id: 'flip50', name: 'Zirkusreif', text: '50 Saltos landen', reward: 30000, goal: 50, value: (s) => s.stats.flips },
  { id: 'perf10', name: 'Butterweich', text: '10 perfekte Landungen', reward: 800, goal: 10, value: (s) => s.stats.perfect },
  { id: 'perf200', name: 'Landeprofi', text: '200 perfekte Landungen', reward: 60000, goal: 200, value: (s) => s.stats.perfect },
  { id: 'coin500', name: 'Kleingeld', text: '500 Münzen sammeln', reward: 10000, goal: 500, value: (s) => s.stats.coins },
  { id: 'hits100', name: 'Abrissunternehmen', text: '100 Hindernisse umfahren', reward: 5000, goal: 100, value: (s) => s.stats.hits },
  { id: 'total100', name: 'Dauerkunde', text: '100 km Gesamtdistanz', reward: 20000, goal: 100000, value: (s) => s.totalDistance },
  { id: 'cars3', name: 'Kleiner Fuhrpark', text: '3 Fahrzeuge besitzen', reward: 8000, goal: 3, value: (s) => s.cars.length },
  { id: 'cars6', name: 'Vollständige Sammlung', text: 'Alle Fahrzeuge besitzen', reward: 1000000, goal: CARS.length, value: (s) => s.cars.length },
  { id: 'worlds4', name: 'Weltenbummler', text: 'Alle Welten freischalten', reward: 500000, goal: WORLDS.length, value: (s) => s.worlds.length },
  { id: 'prest1', name: 'Neuanfang', text: 'Einmal Prestige auslösen', reward: 1000, goal: 1, value: (s) => s.prestige.count },
];

/** Verbucht neu erreichte Erfolge und liefert sie zurück. */
export function claimAchievements(save, economy) {
  const fresh = ACHIEVEMENTS.filter((a) => !save.achievements[a.id] && a.value(save) >= a.goal);
  for (const a of fresh) {
    save.achievements[a.id] = Date.now();
    economy.earn(a.reward, `Erfolg: ${a.name}`);
  }
  return fresh;
}

/** Schliesst eine Fahrt ab: Belohnung, Rekorde, Statistik, Meilensteine, Erfolge. */
export function settleRun(save, economy, result, stats) {
  const record = save.records[save.world];
  const reward = computeReward(result, record, stats);
  const st = save.stats;

  save.runs++;
  save.totalDistance += result.distance;
  save.records[save.world] = Math.max(record, result.distance);
  st.topSpeed = Math.max(st.topSpeed, result.topSpeed);
  st.bestAir = Math.max(st.bestAir, result.bestAir);
  for (const k of ['flips', 'perfect', 'coins', 'hits']) st[k] += result[k];

  economy.earn(reward.total, `Fahrt ${save.runs}: ${n(Math.floor(result.distance))} m`);

  reward.milestones = [];
  while (result.distance >= milestoneDistance(save.milestones)) {
    const d = milestoneDistance(save.milestones++);
    const amount = economy.earn(d * 0.25, `Meilenstein ${n(d)} m`);
    reward.milestones.push({ label: `Meilenstein ${n(d)} m`, amount });
  }
  reward.achievements = claimAchievements(save, economy);
  reward.grandTotal = reward.total
    + reward.milestones.reduce((t, m) => t + m.amount, 0)
    + reward.achievements.reduce((t, a) => t + a.reward, 0);
  st.bestIncome = Math.max(st.bestIncome, reward.grandTotal);
  return reward;
}

// --- Tagesbonus ---
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function dailyStatus(save, now = new Date()) {
  const today = dayKey(now);
  const y = new Date(now); y.setDate(y.getDate() - 1);
  const available = save.daily.last < today; // zurückgestellte Uhr bringt nichts
  const streak = save.daily.last === dayKey(y) ? save.daily.streak + 1 : available ? 1 : save.daily.streak;
  const amount = Math.round((150 + bestRecord(save) * 0.5) * (1 + 0.25 * Math.min(6, streak - 1)));
  return { available, streak, amount, today };
}

export function claimDaily(save, economy, now = new Date()) {
  const d = dailyStatus(save, now);
  if (!d.available) return 0;
  save.daily = { last: d.today, streak: d.streak };
  return economy.earn(d.amount, `Tagesbonus, Tag ${d.streak}`);
}

// --- Prestige ---
export const prestigeStars = (save) => {
  const best = bestRecord(save);
  return best < PRESTIGE_MIN ? 0 : Math.floor(Math.sqrt(best / PRESTIGE_MIN) * 2) - 1;
};

/** Setzt Geld, Upgrades, Fahrzeuge, Welten und Rekorde zurück und schreibt dafür Sterne gut. */
export function doPrestige(save, economy) {
  const stars = prestigeStars(save);
  if (!stars) return 0;
  economy.spend(save.money, 'Prestige: Konto zurückgesetzt');
  const f = newSave();
  save.prestige.careerBest = Math.max(save.prestige.careerBest, bestRecord(save));
  save.prestige.stars += stars;
  save.prestige.count++;
  for (const k of ['levels', 'cars', 'car', 'worlds', 'world', 'records', 'ballast', 'milestones']) save[k] = f[k];
  claimAchievements(save, economy);
  return stars;
}

export const totalLevels = (save) => UPGRADES.reduce((t, u) => t + save.levels[u.id], 0);
