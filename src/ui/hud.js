// Anzeigen während der Fahrt und Ergebnisbildschirm.
import { formatNumber as n, formatMoney as money, formatMeters as meters } from '../game/format.js';
import { $, esc } from './dom.js';

const set = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };

export class Hud {
  begin(record, hasBoost) {
    this.record = record; this.coins = 0;
    $('hBoostRow').hidden = !hasBoost; $('tBoost').disabled = !hasBoost;
    $('msgs').innerHTML = ''; $('hAir').hidden = true; set('hCoins', '');
    set('hRecord', record ? `Rekord ${meters(record)}` : 'Erste Fahrt auf dieser Rampe');
  }
  update(run) {
    const c = run.car, d = run.result.distance;
    set('hDist', n(Math.floor(Math.max(0, d)))); set('hSpeed', n(Math.round(c.speed * 3.6)));
    if (this.record) set('hRecord', d > this.record ? `Neuer Rekord, +${meters(d - this.record)}` : `Noch ${meters(this.record - d)} bis zum Rekord`);
    const f = c.fuel / c.st.fuel; $('hFuel').style.transform = `scaleX(${f.toFixed(3)})`; $('hFuel').classList.toggle('low', f < 0.25);
    if (c.st.boostTime) $('hBoost').style.transform = `scaleX(${(c.boost / c.st.boostTime).toFixed(3)})`;
    const fly = !c.grounded && c.airTime > 0.7; $('hAir').hidden = !fly;
    if (fly) $('hAir').firstChild.textContent = meters(c.s - c.airStart);
    if (run.result.coinMoney !== this.coins) { this.coins = run.result.coinMoney; set('hCoins', `Münzen +${n(this.coins)} $`); }
  }
  say(text, cls = '') {
    const box = $('msgs'), d = document.createElement('div'); d.textContent = text; d.className = cls; box.append(d);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => d.remove(), 1700);
  }
}

/** Zeigt die Abrechnung und zählt den Betrag hoch. onTick(0..1), onDone() für Klänge. */
export function showResults(result, reward, balance, onTick, onDone) {
  $('results').hidden = false;
  $('rRecord').hidden = !reward.isRecord;
  $('rDist').textContent = n(Math.floor(result.distance));
  $('rFacts').innerHTML = [['Höchsttempo', `${n(result.topSpeed * 3.6)} km/h`], ['Flugweite', meters(result.bestAir)], ['Fahrzeit', `${n(result.time)} s`]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
  const rows = [...reward.lines, ...reward.milestones.map((m) => ({ ...m, extra: 1 })), ...reward.achievements.map((a) => ({ label: `Erfolg: ${a.name}`, amount: a.reward, extra: 1 }))];
  $('rLines').innerHTML = rows.map((l, i) => `<li class="${l.extra ? 'extra' : ''}" style="animation-delay:${(0.12 + i * 0.09).toFixed(2)}s"><span>${esc(l.label)}</span><b>+${money(l.amount)}</b></li>`).join('');
  $('rLines').scrollTop = 0;
  const total = reward.grandTotal, from = balance - total, t0 = performance.now(), dur = 900 + Math.min(1100, rows.length * 110);
  let id, last = -1, over = false;
  const finish = () => { if (over) return; over = true; cancelAnimationFrame(id); $('rTotal').textContent = money(total); $('rBalance').textContent = money(balance); onDone(); };
  const step = (now) => {
    const k = Math.min(1, (now - t0) / dur), e = 1 - (1 - k) ** 3;
    $('rTotal').textContent = money(Math.round(total * e)); $('rBalance').textContent = money(Math.round(from + total * e));
    const q = Math.floor(k * 18); if (q !== last) { last = q; onTick(k); }
    if (k < 1) id = requestAnimationFrame(step); else finish();
  };
  $('rTotal').textContent = money(0); $('rBalance').textContent = money(from);
  id = requestAnimationFrame(step);
  return finish;
}
