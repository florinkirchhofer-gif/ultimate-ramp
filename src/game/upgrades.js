// Upgrade-System: Preise, Stufen und daraus berechnete Fahrzeugwerte.
import { CARS, UPGRADES, BALLAST, WORLDS, PRICE_STEPS, PRICE_GROWTH, PRESTIGE_BONUS, byId } from './config.js';
import { formatNumber as n } from './format.js';

export function upgradePrice(id, level) {
  const last = PRICE_STEPS.length - 1;
  const base = level <= last ? PRICE_STEPS[level] : PRICE_STEPS[last] * PRICE_GROWTH ** (level - last);
  const raw = base * byId(UPGRADES, id).factor;
  const digits = 10 ** Math.max(0, Math.floor(Math.log10(raw)) - 1); // auf zwei bedeutende Ziffern runden
  return Math.round(raw / digits) * digits;
}

/** Fahrwerte für Auto + Upgrade-Stufen. Die Physik arbeitet ausschliesslich mit diesem Ergebnis. */
export function computeStats(carId, levels, ballastId = 'mid', worldId = 'alps', stars = 0) {
  const c = byId(CARS, carId), w = byId(WORLDS, worldId), b = BALLAST[ballastId];
  const L = (id) => levels[id] || 0;
  return {
    mass: c.mass * (0.45 + 0.55 * 0.93 ** L('weight')) * b.mass,
    power: c.power * 1000 * (1 + 0.24 * L('engine')),
    force: c.force * (1 + 0.15 * L('engine')),
    crr: (0.055 + (c.crr - 0.055) * 0.90 ** L('tires')) * w.roll,
    grip: c.grip * (1 + 0.05 * L('tires')) * (w.grip || 1),
    cda: c.cda * (0.30 + 0.70 * 0.93 ** L('aero')),
    lift: c.lift * (1 + 0.08 * L('aero')) * b.lift,
    boostForce: L('boost') ? 5200 * c.boost * (1 + 0.16 * (L('boost') - 1)) : 0,
    boostTime: L('boost') ? 1.3 + 0.12 * (L('boost') - 1) : 0,
    landLoss: c.landLoss * 0.90 ** L('susp') * b.land,
    stability: c.stability * (1 + 0.12 * L('susp')),
    fuel: c.fuel * (1 + 0.06 * L('tank')),
    sponsor: 1 + 0.15 * L('sponsor'),
    worldIncome: w.income,
    prestige: 1 + PRESTIGE_BONUS * stars,
    g: w.g, air: w.air,
  };
}

/** Theoretische Höchstgeschwindigkeit in der Ebene (m/s). */
export function topSpeed(st) {
  let lo = 0, hi = 3000;
  for (let i = 0; i < 40; i++) {
    const v = (lo + hi) / 2;
    const F = Math.min(st.force, st.power / Math.max(v, 1));
    const R = st.crr * st.mass * st.g + 0.6 * st.air * st.cda * v * v + st.crr * st.mass * st.g * v / 160;
    if (F > R) lo = v; else hi = v;
  }
  return lo;
}

/** Angezeigte Werte einer Upgrade-Karte: [Beschriftung, Wert]. */
const DISPLAY = {
  engine: (s) => [n(s.power / 735.5) + ' PS'],
  tires: (s) => [n(s.crr * 100, 1) + ' % Rollwiderstand'],
  aero: (s) => ['cw ' + n(s.cda / 2, 3)],
  weight: (s) => [n(s.mass) + ' kg'],
  boost: (s) => [s.boostForce ? `${n(s.boostForce / 1000, 1)} kN, ${n(s.boostTime, 1)} s` : 'kein Boost'],
  susp: (s) => [n(s.landLoss * 100, 1) + ' % Landeverlust'],
  tank: (s) => [n(s.fuel, 1) + ' s Vollgas'],
  sponsor: (s) => ['×' + n(s.sponsor, 2)],
};

export function upgradeInfo(save, id) {
  const level = save.levels[id];
  const cap = byId(CARS, save.car).cap;
  const stats = (l) => computeStats(save.car, { ...save.levels, [id]: l }, save.ballast, save.world);
  return {
    ...byId(UPGRADES, id), level, cap, maxed: level >= cap,
    price: upgradePrice(id, level),
    now: DISPLAY[id](stats(level))[0],
    next: DISPLAY[id](stats(level + 1))[0],
  };
}

export function buyUpgrade(save, economy, id) {
  const info = upgradeInfo(save, id);
  if (info.maxed || !economy.spend(info.price, `${info.name} Stufe ${info.level + 1}`)) return false;
  save.levels[id]++;
  return true;
}

export function lockReason(entry, save) {
  const best = Math.max(0, ...Object.values(save.records), save.prestige.careerBest || 0);
  return best < entry.record ? `Ab ${n(entry.record)} m` : null;
}

export function buyCar(save, economy, id) {
  const car = byId(CARS, id);
  if (save.cars.includes(id) || lockReason(car, save) || !economy.spend(car.price, `Fahrzeug ${car.name}`)) return false;
  save.cars.push(id);
  save.car = id;
  return true;
}

export function buyWorld(save, economy, id) {
  const w = byId(WORLDS, id);
  if (save.worlds.includes(id) || lockReason(w, save) || !economy.spend(w.price, `Welt ${w.name}`)) return false;
  save.worlds.push(id);
  save.world = id;
  return true;
}
