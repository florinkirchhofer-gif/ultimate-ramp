// Einfacher Fahrer für Tests und Balancing: weicht Hindernissen aus, sammelt Münzen, zündet Boost.
import { OBSTACLES } from '../src/game/track.js';
export function botInput(run, skill = 1) {
  const c = run.car, items = run.track.items, look = Math.max(25, c.vs * 1.1);
  let best = c.x, bestScore = -Infinity;
  for (let x = -5.6; x <= 5.61; x += 0.8) {
    let score = -Math.abs(x - c.x) * 0.3;
    for (let i = run.first; i < items.length && items[i].s < c.s + look; i++) {
      const it = items[i];
      if (it.s < c.s + 2 || run.used.has(it.id)) continue;
      const d = Math.abs(it.x - x), o = OBSTACLES[it.type];
      if (o) { if (d < 1.2 + o.r) score -= 4 + o.mass / 10; }
      else if (d < 1.6) score += it.type === 'boost' ? 6 : 1;
    }
    if (score > bestScore) { bestScore = score; best = x; }
  }
  const dx = best - c.x;
  return { steer: skill * Math.max(-1, Math.min(1, dx * 1.2 - c.vx * 0.12)), pitch: 0, boost: c.grounded && c.time > 4 };
}
