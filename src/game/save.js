// Speichersystem auf Basis von LocalStorage. Fällt ohne LocalStorage auf den Arbeitsspeicher zurück.
import { CARS, UPGRADES, WORLDS, BALLAST } from './config.js';

export const SAVE_KEY = 'ultimate-ramp-save';
const VERSION = 1;

export function newSave() {
  return {
    version: VERSION,
    money: 0,
    levels: Object.fromEntries(UPGRADES.map((u) => [u.id, 0])),
    cars: ['starter'], car: 'starter', paint: {},
    worlds: ['alps'], world: 'alps',
    ballast: 'mid',
    records: Object.fromEntries(WORLDS.map((w) => [w.id, 0])),
    totalDistance: 0, runs: 0,
    stats: { earned: 0, spent: 0, topSpeed: 0, bestAir: 0, flips: 0, perfect: 0, coins: 0, hits: 0, bestIncome: 0 },
    milestones: 0,
    achievements: {},
    prestige: { stars: 0, count: 0, careerBest: 0 },
    daily: { last: '', streak: 0 },
    ledger: [],
    settings: { sound: true, volume: 0.7, quality: 'auto', camera: 'auto', shake: true },
    seenHelp: false,
  };
}

const num = (v, d = 0) => (Number.isFinite(v) && v >= 0 ? v : d);

/** Übernimmt gespeicherte Daten feldweise, damit alte oder beschädigte Stände nichts kaputt machen. */
export function sanitize(raw) {
  const s = newSave();
  if (!raw || typeof raw !== 'object') return s;
  s.money = Math.floor(num(raw.money));
  for (const u of UPGRADES) s.levels[u.id] = Math.floor(num(raw.levels?.[u.id]));
  s.cars = CARS.map((c) => c.id).filter((id) => id === 'starter' || raw.cars?.includes?.(id));
  s.worlds = WORLDS.map((w) => w.id).filter((id) => id === 'alps' || raw.worlds?.includes?.(id));
  if (s.cars.includes(raw.car)) s.car = raw.car;
  if (s.worlds.includes(raw.world)) s.world = raw.world;
  if (BALLAST[raw.ballast]) s.ballast = raw.ballast;
  for (const c of CARS) if (/^#[0-9a-f]{6}$/i.test(raw.paint?.[c.id])) s.paint[c.id] = raw.paint[c.id];
  for (const w of WORLDS) s.records[w.id] = num(raw.records?.[w.id]);
  s.totalDistance = num(raw.totalDistance);
  s.runs = Math.floor(num(raw.runs));
  for (const k of Object.keys(s.stats)) s.stats[k] = num(raw.stats?.[k]);
  s.milestones = Math.floor(num(raw.milestones));
  if (raw.achievements && typeof raw.achievements === 'object') s.achievements = { ...raw.achievements };
  for (const k of Object.keys(s.prestige)) s.prestige[k] = num(raw.prestige?.[k]);
  if (typeof raw.daily?.last === 'string') s.daily = { last: raw.daily.last, streak: Math.floor(num(raw.daily.streak)) };
  if (Array.isArray(raw.ledger)) {
    s.ledger = raw.ledger.filter((e) => e && Number.isFinite(e.amount) && Number.isFinite(e.balance) && Number.isFinite(e.t))
      .map((e) => ({ t: e.t, amount: e.amount, balance: e.balance, label: String(e.label) })).slice(0, 60);
  }
  const o = raw.settings || {};
  if (typeof o.sound === 'boolean') s.settings.sound = o.sound;
  if (typeof o.shake === 'boolean') s.settings.shake = o.shake;
  s.settings.volume = Math.min(1, num(o.volume, 0.7));
  if (['auto', 'low', 'medium', 'high'].includes(o.quality)) s.settings.quality = o.quality;
  if (['auto', 'chase', 'side', 'overview'].includes(o.camera)) s.settings.camera = o.camera;
  s.seenHelp = !!raw.seenHelp;
  return s;
}

export function loadSave() {
  try { return sanitize(JSON.parse(localStorage.getItem(SAVE_KEY))); } catch { return newSave(); }
}

export function writeSave(save) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); return true; } catch { return false; }
}
