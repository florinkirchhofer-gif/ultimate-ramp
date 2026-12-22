// Garage-Oberfläche: Kopfzeile, Upgrade-Karten, Fahrzeuge, Welten, Erfolge, Kontobuch.
import { CARS, UPGRADES, WORLDS, BALLAST, PAINTS, DEFAULT_PAINT, PRESTIGE_MIN, PRESTIGE_BONUS, byId } from '../game/config.js';
import { upgradeInfo, computeStats, lockReason } from '../game/upgrades.js';
import { ACHIEVEMENTS, prestigeStars, bestRecord } from '../game/progress.js';
import { formatNumber as n, formatMoney as money, formatMeters as meters } from '../game/format.js';
import { ICONS } from './icons.js';
import { $, esc } from './dom.js';

const SWATCH = {
  alps: 'linear-gradient(#2d74c4,#b9d6ea 55%,#f4f8fc 56%,#6d8f4a)', canyon: 'linear-gradient(#5a6fb0,#ffbe85 55%,#b5522f 56%,#8d3a24)',
  polar: 'linear-gradient(#050b1f,#12806a 45%,#235a74 60%,#cfe6f4 61%,#8fb3c8)', moon: 'linear-gradient(#000,#0a0c14 60%,#b4b4b6 61%,#5f5f64)',
};

export class GarageUi {
  /** on: { buyUpgrade, buyCar, selectCar, buyWorld, selectWorld, ballast, paint, prestige, view, tab } */
  constructor(save, on) {
    this.save = save; this.on = on; this.tab = 'upgrades'; this.shown = save.money;
    $('tabs').addEventListener('click', (e) => { const t = e.target.closest('[data-tab]'); if (t) { this.show(t.dataset.tab); on.tab(); } });
    $('tabs').addEventListener('keydown', (e) => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.code]; if (!d) return;
      const list = [...$('tabs').children], next = list[(list.indexOf(document.activeElement) + d + list.length) % list.length]; next.focus(); next.click();
    });
    document.querySelector('.views').addEventListener('click', (e) => { const v = e.target.closest('[data-view]'); if (v) on.view(v.dataset.view); });
    $('paints').addEventListener('click', (e) => { const p = e.target.closest('[data-paint]'); if (p) on.paint(p.dataset.paint); });
    $('content').addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      on[b.dataset.act](b.dataset.id, b);
    });
  }

  show(tab) { this.tab = tab; $('content').scrollTop = 0; this.render(); }

  render() {
    const s = this.save, car = byId(CARS, s.car), world = byId(WORLDS, s.world);
    $('fRecord').textContent = meters(bestRecord(s)); $('fTotal').textContent = n(s.totalDistance / 1000, 1) + ' km'; $('fRuns').textContent = n(s.runs);
    $('carName').textContent = car.name; $('carClass').textContent = car.cls + (s.prestige.stars ? `, ${s.prestige.stars} Prestige-Sterne` : '');
    $('startWorld').innerHTML = `${esc(world.name)}<br>${s.records[s.world] ? 'Rekord ' + meters(s.records[s.world]) : 'Noch keine Fahrt'}`;
    const paint = s.paint[s.car] || DEFAULT_PAINT[s.car];
    $('paints').innerHTML = [...new Set([DEFAULT_PAINT[s.car], ...PAINTS])].map((p) => `<button data-paint="${p}" aria-pressed="${p === paint}" aria-label="Farbe ${p}"><i style="background:${p}"></i></button>`).join('');
    this.money();
    const buyable = CARS.some((c) => !s.cars.includes(c.id) && !lockReason(c, s) && c.price <= s.money), world2 = WORLDS.some((w) => !s.worlds.includes(w.id) && !lockReason(w, s) && w.price <= s.money);
    for (const t of $('tabs').children) { t.setAttribute('aria-selected', t.dataset.tab === this.tab); t.tabIndex = t.dataset.tab === this.tab ? 0 : -1; t.classList.toggle('dot', (t.dataset.tab === 'cars' && buyable) || (t.dataset.tab === 'worlds' && world2)); }
    const top = $('content').scrollTop, focus = document.activeElement?.dataset?.act && [document.activeElement.dataset.act, document.activeElement.dataset.id];
    $('content').innerHTML = this[this.tab]();
    $('content').scrollTop = top;
    if (focus) $('content').querySelector(`[data-act="${focus[0]}"][data-id="${focus[1]}"]`)?.focus({ preventScroll: true });
  }

  money() {
    const v = this.save.money, el = $('money');
    el.textContent = money(v);
    if (v !== this.shown) { el.className = ''; void el.offsetWidth; el.className = v > this.shown ? 'up' : 'down'; clearTimeout(this.mt); this.mt = setTimeout(() => (el.className = ''), 700); }
    this.shown = v;
  }

  upgrades() {
    const s = this.save;
    return `<div class="cards">${UPGRADES.map((u) => {
      const i = upgradeInfo(s, u.id), can = i.price <= s.money;
      const extra = u.id === 'weight' ? `<div class="seg" role="group" aria-label="Gewichtsklasse">${Object.entries(BALLAST).map(([k, b]) => `<button data-act="ballast" data-id="${k}" aria-pressed="${s.ballast === k}" title="${esc(b.text)}">${b.name}</button>`).join('')}</div>` : '';
      const button = i.maxed ? `<button class="buy max" disabled>Maximum für dieses Auto</button>`
        : `<button class="buy${can ? '' : ' no'}" data-act="buyUpgrade" data-id="${u.id}" aria-label="${u.name} kaufen für ${money(i.price)}"><span>${can ? 'Kaufen' : 'Zu teuer'}</span><span>${money(i.price)}</span></button>`;
      return `<article class="card" data-card="${u.id}"><header>${ICONS[u.id]}<div><h3>${u.name}</h3><span class="lvl">Stufe ${i.level}${i.cap < Infinity ? ' von ' + i.cap : ''}</span></div></header>
        <p>${extra && s.ballast !== 'mid' ? esc(BALLAST[s.ballast].text) + '.' : esc(u.text)}</p>${extra}
        <div class="vals"><span>Jetzt</span><b>${i.now}</b>${i.maxed ? '' : `<span>Danach</span><b class="next">${i.next}</b>`}</div>${button}</article>`;
    }).join('')}</div>`;
  }

  action(entry, owned, active, buy, select) {
    const s = this.save, lock = lockReason(entry, s);
    if (active) return `<button class="buy max" disabled>Ausgewählt</button>`;
    if (owned) return `<button class="buy" data-act="${select}" data-id="${entry.id}"><span>Auswählen</span></button>`;
    if (lock) return `<button class="buy no" data-act="${buy}" data-id="${entry.id}"><span>${lock}</span></button>`;
    return `<button class="buy${entry.price <= s.money ? '' : ' no'}" data-act="${buy}" data-id="${entry.id}"><span>Kaufen</span><span>${money(entry.price)}</span></button>`;
  }

  cars() {
    const s = this.save, zero = Object.fromEntries(UPGRADES.map((u) => [u.id, 0]));
    const st = CARS.map((c) => { const q = computeStats(c.id, zero); return { v: Math.cbrt(q.power / q.cda), a: Math.min(q.force, q.grip * q.mass * q.g) / q.mass, m: q.mass, g: q.lift / q.mass }; });
    const max = (k) => Math.max(...st.map((q) => q[k])), bar = (label, k, i) => `<div class="meter"><span>${label}</span><div><i style="width:${Math.round((100 * st[i][k]) / max(k))}%"></i></div></div>`;
    return `<p class="note">Deine Upgrades wandern ins neue Auto mit. Stärkere Autos erlauben höhere Stufen.</p><div class="rows">${CARS.map((c, i) => `<article class="row${s.car === c.id ? ' active' : ''}">
      <div><h3>${c.name}</h3><p>${c.cls}. ${esc(c.text)}</p></div>
      <div class="act">${this.action(c, s.cars.includes(c.id), s.car === c.id, 'buyCar', 'selectCar')}${!s.cars.includes(c.id) && lockReason(c, s) ? `<p>${money(c.price)}, Rekord nötig</p>` : ''}</div>
      <div class="specs">${bar('Tempo', 'v', i)}${bar('Antritt', 'a', i)}${bar('Gleiten', 'g', i)}${bar('Gewicht', 'm', i)}<span>Upgrades ${c.cap < Infinity ? 'bis Stufe ' + c.cap : 'ohne Obergrenze'}</span></div></article>`).join('')}</div>`;
  }

  worlds() {
    const s = this.save;
    return `<div class="rows">${WORLDS.map((w) => `<article class="row${s.world === w.id ? ' active' : ''}"><div class="swatch" style="background:${SWATCH[w.id]}"></div>
      <div><h3>${w.name}</h3><p>${esc(w.text)}</p></div><div class="act">${this.action(w, s.worlds.includes(w.id), s.world === w.id, 'buyWorld', 'selectWorld')}${!s.worlds.includes(w.id) && lockReason(w, s) ? `<p>${money(w.price)}, Rekord nötig</p>` : ''}</div>
      <div class="specs"><span>Einnahmen ×${n(w.income, 1)}${s.records[w.id] ? ', Rekord ' + meters(s.records[w.id]) : ''}</span></div></article>`).join('')}</div>`;
  }

  awards() {
    const s = this.save, stars = prestigeStars(s), got = Object.keys(s.achievements).length;
    return `<h3 class="sub">Prestige</h3><p class="note">Setzt Geld, Upgrades, Fahrzeuge, Welten und Rekorde zurück. Dafür bekommst du dauerhaft ${n(PRESTIGE_BONUS * 100)} % mehr Einnahmen pro Stern. Möglich ab einem Rekord von ${n(PRESTIGE_MIN)} m. Deine Sterne: ${s.prestige.stars}.</p>
      <button class="buy${stars ? '' : ' no'}" data-act="prestige" data-id="p"><span>${stars ? 'Prestige auslösen' : 'Noch nicht verfügbar'}</span><span>${stars ? `+${stars} ${stars === 1 ? 'Stern' : 'Sterne'}` : `${meters(bestRecord(s))} von ${n(PRESTIGE_MIN)} m`}</span></button>
      <h3 class="sub">Erfolge, ${got} von ${ACHIEVEMENTS.length}</h3>${ACHIEVEMENTS.map((a) => { const has = !!s.achievements[a.id], v = Math.min(a.goal, a.value(s)); return `<div class="award${has ? ' got' : ''}"><b>${a.name}</b><em>${has ? 'Erreicht' : money(a.reward)}</em><span>${esc(a.text)}</span><span>${n(Math.floor(v))} / ${n(a.goal)}</span><div class="track"><i style="width:${has ? 100 : (100 * v) / a.goal}%"></i></div></div>`; }).join('')}`;
  }

  ledger() {
    const s = this.save, st = s.stats, time = new Intl.DateTimeFormat('de-CH', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
    return `<div class="sum"><div><span>Eingenommen</span><b>${money(st.earned)}</b></div><div><span>Ausgegeben</span><b>${money(st.spent)}</b></div><div><span>Kontostand</span><b>${money(s.money)}</b></div></div>
      <div class="sum"><div><span>Topspeed</span><b>${n(st.topSpeed * 3.6)} km/h</b></div><div><span>Weitester Sprung</span><b>${meters(st.bestAir)}</b></div><div><span>Beste Fahrt</span><b>${money(st.bestIncome)}</b></div></div>
      <h3 class="sub">Letzte Buchungen</h3>${s.ledger.length ? `<table class="book"><thead><tr><th>Buchung</th><th>Betrag</th><th>Stand</th></tr></thead><tbody>${s.ledger.map((e) => `<tr title="${time.format(e.t)}"><td>${esc(e.label)}</td><td class="${e.amount < 0 ? 'minus' : 'plus'}">${e.amount > 0 ? '+' : ''}${money(e.amount)}</td><td>${money(e.balance)}</td></tr>`).join('')}</tbody></table>` : '<p class="note">Noch keine Buchungen. Die erste Fahrt bringt Geld.</p>'}`;
  }

  flash(id) { const c = $('content').querySelector(`[data-card="${id}"]`); if (c) { c.classList.remove('bought'); void c.offsetWidth; c.classList.add('bought'); } }

  /** Freier Bildbereich für das Auto, in Anteilen des Fensters */
  freeArea() {
    const r = $('stagebox').getBoundingClientRect(), g = document.querySelector('.go').getBoundingClientRect(), wide = r.width < innerWidth * 0.9;
    return { x0: r.left / innerWidth, x1: r.right / innerWidth, y0: r.top / innerHeight, y1: (wide ? g.top - 40 : r.bottom) / innerHeight };
  }
}
