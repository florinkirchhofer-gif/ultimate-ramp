// Alle Spieldaten an einem Ort: Fahrzeuge, Upgrades, Welten, Preise.
// Balancing lässt sich hier ändern und mit "npm run balance" nachrechnen.

export const CARS = [
  {
    id: 'starter', name: 'Klapperkiste', cls: 'Starter Car', price: 0, record: 0, cap: 8,
    text: 'Rostig, laut und langsam. Aber sie rollt.',
    mass: 980, power: 38, force: 2500, crr: 0.26, grip: 0.8, cda: 0.92, lift: 0.10,
    landLoss: 0.42, stability: 1.0, fuel: 7, boost: 1,
  },
  {
    id: 'sports', name: 'Comet GT', cls: 'Sports Car', price: 4500, record: 600, cap: 14,
    text: 'Leicht und wendig. Bester Einstieg für weite Sprünge.',
    mass: 1050, power: 62, force: 3800, crr: 0.215, grip: 1.05, cda: 0.68, lift: 0.20,
    landLoss: 0.34, stability: 1.3, fuel: 7.5, boost: 1.1,
  },
  {
    id: 'muscle', name: 'Brawler V8', cls: 'Muscle Car', price: 24000, record: 1800, cap: 20,
    text: 'Schwer und brutal. Pflügt durch Hindernisse, als wären sie Pappe.',
    mass: 1780, power: 150, force: 8000, crr: 0.18, grip: 1.0, cda: 0.80, lift: 0.10,
    landLoss: 0.30, stability: 1.2, fuel: 8, boost: 1.8,
  },
  {
    id: 'super', name: 'Stiletto', cls: 'Supercar', price: 110000, record: 4500, cap: 27,
    text: 'Keilform, Mittelmotor, wenig Luftwiderstand.',
    mass: 1280, power: 170, force: 8500, crr: 0.16, grip: 1.45, cda: 0.50, lift: 0.34,
    landLoss: 0.25, stability: 1.7, fuel: 8.3, boost: 1.6,
  },
  {
    id: 'hyper', name: 'Zenith R', cls: 'Hypercar', price: 420000, record: 8000, cap: 35,
    text: 'Karbon, vier Turbolader und Flügel, die tragen.',
    mass: 1190, power: 270, force: 11500, crr: 0.14, grip: 1.8, cda: 0.40, lift: 0.46,
    landLoss: 0.19, stability: 2.1, fuel: 8.7, boost: 1.9,
  },
  {
    id: 'future', name: 'Nova X-1', cls: 'Futuristic Car', price: 1100000, record: 14000, cap: Infinity,
    text: 'Fusionsantrieb aus dem Labor. Upgrades ohne Obergrenze.',
    mass: 1000, power: 460, force: 16000, crr: 0.12, grip: 2.2, cda: 0.29, lift: 0.60,
    landLoss: 0.13, stability: 2.8, fuel: 9.5, boost: 2.4,
  },
];

export const PAINTS = ['#c8321f', '#e9b213', '#1f5fbf', '#16181b', '#e8e8e4', '#1f8a5b', '#d9622b', '#6b2fa0'];
export const DEFAULT_PAINT = { starter: '#c9a066', sports: '#c8321f', muscle: '#d9622b', super: '#e9b213', hyper: '#1f5fbf', future: '#e8e8e4' };

// Die ersten fünf Stufen kosten factor * [100, 250, 500, 1000, 2000], danach steigt der Preis je Stufe um PRICE_GROWTH.
export const PRICE_STEPS = [100, 250, 500, 1000, 2000];
export const PRICE_GROWTH = 1.36;

export const UPGRADES = [
  { id: 'engine', name: 'Motor', text: 'Mehr Leistung, Beschleunigung und Höchstgeschwindigkeit.', factor: 1.0 },
  { id: 'tires', name: 'Räder', text: 'Mehr Haftung, weniger Rollwiderstand, stabiler in der Spur.', factor: 0.9 },
  { id: 'aero', name: 'Aerodynamik', text: 'Weniger Luftwiderstand, mehr Auftrieb für weitere Flüge.', factor: 0.9 },
  { id: 'weight', name: 'Gewicht', text: 'Leichtere Teile beschleunigen besser und fliegen weiter.', factor: 0.8 },
  { id: 'boost', name: 'Boost', text: 'Zusatzschub auf Knopfdruck, auch in der Luft.', factor: 1.1 },
  { id: 'susp', name: 'Fahrwerk', text: 'Weniger Tempoverlust bei Landungen, ruhiger im Flug.', factor: 0.8 },
  { id: 'tank', name: 'Tank', text: 'Der Motor zieht länger, bevor das Auto ausrollt.', factor: 1.2 },
  { id: 'sponsor', name: 'Sponsoren', text: 'Multipliziert die Einnahmen jeder Fahrt.', factor: 1.6 },
];

export const BALLAST = {
  light: { name: 'Leicht', mass: 0.86, lift: 1.15, land: 1.25, text: 'Beschleunigt besser, fliegt weiter' },
  mid: { name: 'Mittel', mass: 1, lift: 1, land: 1, text: 'Ausgewogen' },
  heavy: { name: 'Schwer', mass: 1.22, lift: 0.85, land: 0.5, text: 'Steckt Landungen und Treffer besser weg' },
};

export const WORLDS = [
  { id: 'alps', name: 'Alpenrampe', price: 0, record: 0, income: 1, g: 11, air: 1, roll: 1, seed: 4711,
    text: 'Schneegipfel, Nadelwald und klare Luft.' },
  { id: 'canyon', name: 'Roter Canyon', price: 10000, record: 1500, income: 1.4, g: 11, air: 0.95, roll: 1.06, seed: 815,
    text: 'Tafelberge im Abendlicht. Tiefe Schluchten, sandige Bahn.' },
  { id: 'polar', name: 'Polarnacht', price: 150000, record: 5500, income: 2, g: 11, air: 1.1, roll: 0.9, seed: 1313,
    text: 'Eis unter Nordlichtern. Rollt gut, lenkt schlecht.', grip: 0.6 },
  { id: 'moon', name: 'Mondbahn', price: 1100000, record: 11000, income: 3, g: 4.2, air: 0.35, roll: 1.5, seed: 1969,
    text: 'Kaum Schwerkraft, kaum Luft. Endlose Sprünge.' },
];

export const PRESTIGE_MIN = 10000;
export const PRESTIGE_BONUS = 0.25;

export const byId = (list, id) => list.find((e) => e.id === id);
