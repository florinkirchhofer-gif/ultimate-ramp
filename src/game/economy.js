// Geldsystem: jede Buchung läuft über earn() oder spend() und landet im Kontobuch.
import { formatNumber as n } from './format.js';

const LEDGER_SIZE = 60;

export class Economy {
  constructor(save, onChange = () => {}) { this.save = save; this.onChange = onChange; }

  get money() { return this.save.money; }

  earn(amount, label) {
    amount = Math.round(amount);
    if (!(amount > 0)) return 0;
    this.save.money += amount;
    this.save.stats.earned += amount;
    this.book(amount, label);
    return amount;
  }

  spend(amount, label) {
    amount = Math.round(amount);
    if (!(amount >= 0) || amount > this.save.money) return false;
    this.save.money -= amount;
    this.save.stats.spent += amount;
    if (amount) this.book(-amount, label);
    return true;
  }

  book(amount, label) {
    this.save.ledger.unshift({ t: Date.now(), amount, label, balance: this.save.money });
    this.save.ledger.length = Math.min(this.save.ledger.length, LEDGER_SIZE);
    this.onChange();
  }
}

/** Abrechnung einer Fahrt als nachvollziehbare Liste. Grundlohn: 1 $ pro Meter. */
export function computeReward(result, record, stats) {
  const dist = Math.floor(result.distance);
  const lines = [];
  const add = (label, amount) => { amount = Math.round(amount); if (amount > 0) lines.push({ label, amount }); };
  const isRecord = dist > Math.floor(record);

  add(`Distanz ${n(dist)} m`, dist);
  if (isRecord && record > 0) add(`Neuer Rekord, +${n(dist - Math.floor(record))} m`, 50 + (dist - Math.floor(record)) * 0.25);
  if (result.bestAir >= 15) add(`Weitester Sprung ${n(result.bestAir)} m`, result.bestAir * 0.5);
  if (result.perfect) add(`Perfekte Landungen (${result.perfect})`, result.perfect * (15 + dist * 0.008));
  if (result.flips) add(`Saltos (${result.flips})`, result.flips * (60 + dist * 0.025));
  if (result.coins) add(`Münzen (${result.coins})`, result.coinMoney);
  if (dist >= 500 && !result.hits && !result.crashes) add('Saubere Fahrt', dist * 0.1);

  let total = lines.reduce((t, l) => t + l.amount, 0);
  for (const [label, k] of [['Sponsoren', stats.sponsor], ['Welt', stats.worldIncome], ['Prestige', stats.prestige]]) {
    if (k <= 1.0001) continue;
    const extra = Math.round(total * (k - 1));
    lines.push({ label: `${label} ×${n(k, 2)}`, amount: extra, multiplier: true });
    total += extra;
  }
  return { lines, total, isRecord };
}
