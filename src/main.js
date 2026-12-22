// Ablaufsteuerung: Garage -> Fahrt -> Ergebnis -> Garage.
import * as THREE from 'three';
import { CARS, WORLDS, DEFAULT_PAINT, BALLAST, byId } from './game/config.js';
import { loadSave, writeSave, newSave, SAVE_KEY } from './game/save.js';
import { Economy } from './game/economy.js';
import { computeStats, buyUpgrade, buyCar, buyWorld, topSpeed, lockReason, upgradeInfo } from './game/upgrades.js';
import { settleRun, claimAchievements, claimDaily, dailyStatus, doPrestige, prestigeStars } from './game/progress.js';
import { formatMoney as money, formatNumber as n, formatMeters as meters } from './game/format.js';
import { Track, baseHeight } from './game/track.js';
import { Run } from './game/run.js';
import { RIDE } from './game/physics.js';
import { Stage } from './scene/stage.js';
import { Garage } from './scene/garage.js';
import { Landscape } from './scene/landscape.js';
import { terrainHeight, createSky } from './scene/worlds.js';
import { CarModel, STATIC } from './scene/carModel.js';
import { loadCar } from './scene/carAssets.js';
import { CameraRig, CAMERA_MODES } from './scene/cameraRig.js';
import { damp, lerp, smooth, clamp } from './scene/util.js';
import { GarageUi } from './ui/garageUi.js';
import { Hud, showResults } from './ui/hud.js';
import { $, toast, openDialog } from './ui/dom.js';
import { ICONS } from './ui/icons.js';
import { Sound } from './audio.js';
import { Input } from './input.js';

const C = (h) => new THREE.Color(h);
const COL = { smoke: C('#c9cdd0'), dark: C('#5b5e62'), spark: C('#ffb545'), hot: C('#ff6a1f'), white: C('#ffffff'), gold: C('#ffd24a'), blue: C('#8fd0ff') };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

class Game {
  constructor() {
    this.save = loadSave();
    this.economy = new Economy(this.save, () => { this.dirty = true; });
    this.sound = new Sound(); this.sound.set(this.save.settings.sound, this.save.settings.volume);
    this.input = new Input();
    this.stage = new Stage($('view'), this.save.settings.quality);
    this.garage = new Garage(this.stage.renderer); this.stage.setFine(true);
    this.rig = new CameraRig(); this.hud = new Hud();
    this.state = 'garage'; this.fast = false; this.paused = false; this.dirty = false;
    this.pose = { s: 0, x: 0, y: 0, pitch: 0 }; this.emit = 0; this.lastSpeed = 0; this.clock = 0;
    this.bindUi();
    this.showGarage();
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  persist() { this.dirty = false; if (!writeSave(this.save) && !this.warned) { this.warned = true; toast('Dieser Browser speichert den Fortschritt nicht.'); } }
  carPaint() { return this.save.paint[this.save.car] || DEFAULT_PAINT[this.save.car]; }

  // ---------- Bedienung ----------
  bindUi() {
    const s = this.save, snd = this.sound;
    for (const ev of ['pointerdown', 'keydown', 'touchend']) addEventListener(ev, () => snd.unlock(), { passive: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { snd.suspend(); if (this.state === 'run') this.pause(); if (this.dirty) this.persist(); } else snd.unlock(); });
    addEventListener('pagehide', () => this.dirty && this.persist());
    addEventListener('storage', (e) => { if (e.key === SAVE_KEY && e.newValue) { toast('Spielstand in einem anderen Fenster geändert. Seite wird neu geladen.'); setTimeout(() => location.reload(), 900); } });

    this.ui = new GarageUi(s, {
      tab: () => snd.click(), view: (v) => { snd.click(); this.garage.setView(v); },
      buyUpgrade: (id) => {
        if (!buyUpgrade(s, this.economy, id)) { snd.deny(); const i = upgradeInfo(s, id); toast(`Es fehlen ${money(i.price - s.money)}. Eine Fahrt bringt Nachschub.`); return; }
        snd.buy(); this.garage.celebrate(); this.refresh(); this.ui.flash(id);
      },
      ballast: (id) => { s.ballast = id; snd.click(); this.refresh(); },
      paint: (hex) => { s.paint[s.car] = hex; snd.click(); this.refresh(); },
      buyCar: (id) => this.purchase(buyCar(s, this.economy, id), byId(CARS, id)),
      selectCar: (id) => { s.car = id; snd.click(); this.refresh(); },
      buyWorld: (id) => this.purchase(buyWorld(s, this.economy, id), byId(WORLDS, id)),
      selectWorld: (id) => { s.world = id; snd.click(); this.refresh(); },
      prestige: () => this.askPrestige(),
    });

    $('btnSettings').innerHTML = ICONS.settings; $('btnPause').innerHTML = ICONS.pause;
    $('btnSound').onclick = () => this.toggleSound();
    $('btnSettings').onclick = () => { snd.click(); this.openSettings(); };
    $('btnStart').onclick = () => this.startRun();
    $('btnGarage').onclick = () => this.leaveResults(false); $('btnAgain').onclick = () => this.leaveResults(true);
    $('btnPause').onclick = () => this.pause();
    $('btnCam').onclick = () => this.nextCamera(); $('btnFast').onclick = () => this.toggleFast(); $('btnEnd').onclick = () => this.endRun();
    for (const b of document.querySelectorAll('.hudbtns button')) b.addEventListener('pointerup', () => b.blur()); // Leertaste soll boosten, nicht klicken
    this.input.bindTouch($('touch'));
    Object.assign(this.input.actions, {
      KeyC: () => this.state === 'run' && !this.paused && this.nextCamera(), KeyF: () => this.state === 'run' && !this.paused && this.toggleFast(), KeyE: () => this.state === 'run' && !this.paused && this.endRun(),
      KeyM: () => this.toggleSound(), KeyP: () => this.state === 'run' && this.pause(), Escape: () => this.state === 'run' && this.pause(),
      Enter: (e) => { if (!$('modal').hidden || e.target.tagName === 'BUTTON') return; if (this.state === 'garage') this.startRun(); else if (this.state === 'results') this.leaveResults(false); },
    });

    // Auto drehen
    const box = $('stagebox'), pts = new Map(); let pinch = 0;
    box.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; pts.set(e.pointerId, [e.clientX, e.clientY]); box.setPointerCapture(e.pointerId); pinch = 0; });
    box.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId); if (!p) return;
      if (pts.size === 1) this.garage.drag(e.clientX - p[0], e.clientY - p[1]);
      p[0] = e.clientX; p[1] = e.clientY;
      if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) this.garage.zoom(pinch / d); pinch = d; }
    });
    for (const ev of ['pointerup', 'pointercancel']) box.addEventListener(ev, (e) => { pts.delete(e.pointerId); pinch = 0; });
    box.addEventListener('wheel', (e) => { e.preventDefault(); this.garage.zoom(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
    $('view').addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.persist(); openDialog('<h2>Grafik unterbrochen</h2><p>Der Browser hat die 3D-Ansicht beendet. Dein Fortschritt ist gespeichert.</p>', [{ label: 'Neu laden', primary: true, action: () => location.reload() }]); });
    this.soundIcon();
  }

  soundIcon() { $('btnSound').innerHTML = this.save.settings.sound ? ICONS.soundOn : ICONS.soundOff; $('btnSound').setAttribute('aria-pressed', this.save.settings.sound); }
  toggleSound() { const o = this.save.settings; o.sound = !o.sound; this.sound.set(o.sound, o.volume); this.soundIcon(); this.persist(); if (o.sound) this.sound.click(); if (this.state === 'run') this.hud.say(o.sound ? 'Ton an' : 'Ton aus'); }

  purchase(ok, entry) {
    if (!ok) { this.sound.deny(); const l = lockReason(entry, this.save); toast(l ? `${entry.name} gibt es erst ab einem Rekord von ${meters(entry.record)}.` : `Für ${entry.name} fehlen ${money(entry.price - this.save.money)}.`); return; }
    this.sound.unlockBig(); toast(`${entry.name} freigeschaltet`);
    this.announce(claimAchievements(this.save, this.economy));
    this.refresh(); this.garage.celebrate();
  }
  announce(list) { for (const a of list) toast(`Erfolg: ${a.name}, +${money(a.reward)}`); }
  refresh() { this.garage.showCar(this.save.car, this.carPaint(), { ...this.save.levels }); this.ui.render(); this.persist(); }

  askPrestige() {
    const stars = prestigeStars(this.save);
    if (!stars) { this.sound.deny(); toast('Prestige braucht einen Rekord von 10.000 m.'); return; }
    this.sound.click();
    openDialog(`<h2>Alles auf Anfang?</h2><p>Geld, Upgrades, Fahrzeuge, Welten und Rekorde werden zurückgesetzt. Erfolge und Statistik bleiben. Du erhältst ${stars} ${stars === 1 ? 'Stern' : 'Sterne'} und damit dauerhaft ${n(stars * 25)} % mehr Einnahmen.</p>`, [
      { label: 'Prestige auslösen', primary: true, action: () => { doPrestige(this.save, this.economy); this.sound.unlockBig(); this.dropWorld(); this.ui.tab = 'upgrades'; this.refresh(); this.garage.celebrate(); toast(`Neustart mit ${this.save.prestige.stars} Prestige-Sternen`); } },
      { label: 'Abbrechen' }]);
  }

  openSettings(inRun = false) {
    const o = this.save.settings, opt = (list, v) => Object.entries(list).map(([k, t]) => `<option value="${k}"${k === v ? ' selected' : ''}>${t}</option>`).join('');
    const buttons = [{ label: inRun ? 'Weiterfahren' : 'Fertig', primary: true, action: () => { this.persist(); this.sound.click(); if (inRun) this.resume(); } }];
    if (inRun) buttons.push({ label: 'Fahrt beenden und abrechnen', action: () => { this.persist(); this.resume(); this.endRun(); } });
    else buttons.push({ label: 'Spielstand löschen', danger: true, action: () => this.askReset() });
    if (inRun) buttons.reverse(); // Escape = weiterfahren
    openDialog(`<h2>${inRun ? 'Pause' : 'Einstellungen'}</h2>
      <label class="field"><span>Ton</span><input type="checkbox" id="oSound"${o.sound ? ' checked' : ''}></label>
      <label class="field"><span>Lautstärke</span><input type="range" id="oVol" min="0" max="1" step="0.05" value="${o.volume}"></label>
      <label class="field"><span>Grafik</span><select id="oQual">${opt({ auto: 'Automatisch', high: 'Hoch', medium: 'Mittel', low: 'Niedrig' }, o.quality)}</select></label>
      <label class="field"><span>Kamera</span><select id="oCam">${opt(CAMERA_MODES, o.camera)}</select></label>
      <label class="field"><span>Kamerawackeln</span><input type="checkbox" id="oShake"${o.shake ? ' checked' : ''}></label>
      <table><tr><td>A D oder ← →</td><td>Lenken</td></tr><tr><td>Leertaste</td><td>Boost</td></tr><tr><td>W S oder ↑ ↓</td><td>Salto im Flug</td></tr><tr><td>C, F, E, M</td><td>Kamera, Zeitraffer, Beenden, Ton</td></tr></table>${inRun ? '' : CREDITS}`, buttons, () => {
      $('oSound').onchange = (e) => { o.sound = e.target.checked; this.sound.set(o.sound, o.volume); this.soundIcon(); };
      $('oVol').oninput = (e) => { o.volume = +e.target.value; this.sound.set(o.sound, o.volume); }; $('oVol').onchange = () => this.sound.click();
      $('oQual').onchange = (e) => { o.quality = e.target.value; this.stage.setQuality(o.quality); if (!inRun) this.dropWorld(); };
      $('oCam').onchange = (e) => { o.camera = e.target.value; this.camLabel(); }; $('oShake').onchange = (e) => { o.shake = e.target.checked; };
    });
  }
  askReset() {
    openDialog('<h2>Spielstand wirklich löschen?</h2><p>Geld, Autos, Upgrades, Rekorde und Erfolge gehen verloren. Das lässt sich nicht rückgängig machen.</p>', [
      { label: 'Behalten', primary: true }, { label: 'Endgültig löschen', danger: true, action: () => { const keep = this.save.settings; for (const k in this.save) delete this.save[k]; Object.assign(this.save, newSave(), { settings: keep }); this.dropWorld(); this.ui.show('upgrades'); this.refresh(); toast('Neuer Spielstand angelegt'); } }]);
    // Escape darf nicht löschen: letzter Knopf wird für Escape verwendet, daher Reihenfolge tauschen
    const d = $('dialog'); d.append(d.querySelector('.primary'));
  }

  camLabel() { $('btnCam').textContent = 'Kamera: ' + CAMERA_MODES[this.save.settings.camera]; }
  nextCamera() { const k = Object.keys(CAMERA_MODES), o = this.save.settings; o.camera = k[(k.indexOf(o.camera) + 1) % k.length]; this.camLabel(); this.sound.click(); this.dirty = true; }
  toggleFast(v = !this.fast) { this.fast = v; $('btnFast').classList.toggle('on', v); $('btnFast').setAttribute('aria-pressed', v); }

  // ---------- Garage ----------
  showGarage() {
    this.state = 'garage'; this.input.active = false; this.input.clear();
    $('garage').hidden = false; $('hud').hidden = true; $('results').hidden = true;
    this.refresh();
    const d = dailyStatus(this.save);
    if (d.available && this.save.runs > 0) this.offerDaily(d);
  }
  offerDaily(d) {
    openDialog(`<h2>Tagesbonus</h2><p>${d.streak > 1 ? `Tag ${d.streak} in Folge. ` : ''}Schön, dass du wieder da bist. Komm morgen zurück, dann wird es mehr.</p><p class="huge">+${money(d.amount)}</p>`, [{ label: 'Abholen', primary: true, action: () => { claimDaily(this.save, this.economy); this.sound.cash(); this.refresh(); this.garage.celebrate(); } }]);
  }

  // ---------- Fahrt ----------
  dropWorld() { if (this.land) { this.land.dispose(); this.land = null; } }

  prepareWorld() {
    const id = this.save.world, detail = this.stage.settings.detail;
    if (this.land?.world === id && this.land.detail === detail) { this.land.reset(); return; }
    this.dropWorld();
    this.track = new Track(byId(WORLDS, id));
    this.land = new Landscape(this.track, id, detail);
    // Himmel als Lichtquelle für Spiegelungen
    const tmp = new THREE.Scene(), sky = createSky(this.land.theme); tmp.add(sky);
    sky.material.vertexShader = 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }';
    const gen = new THREE.PMREMGenerator(this.stage.renderer); this.land.scene.environment = gen.fromScene(tmp, 0, 1, 500).texture; gen.dispose(); sky.geometry.dispose(); sky.material.dispose();
    this.land.scene.environmentIntensity = this.land.theme.env;
  }

  async startRun() {
    if (this.busy) return;
    this.busy = true; this.sound.unlock(); this.sound.start();
    $('fade').classList.add('on'); await wait(230);
    $('garage').hidden = true; $('results').hidden = true;
    const s = this.save;
    await loadCar(s.car);
    this.stage.setFine(false); this.prepareWorld();
    this.stats = computeStats(s.car, s.levels, s.ballast, s.world, s.prestige.stars);
    this.run = new Run(this.track, this.stats);
    this.carKey = null; if (this.car) { this.land.scene.remove(this.car.group); this.car.dispose(); }
    this.car = new CarModel(s.car, this.carPaint(), { ...s.levels }); this.land.scene.add(this.car.group);
    this.land.prewarm(0); this.rig.reset();
    this.record = s.records[s.world]; this.recordHit = false; this.top = topSpeed(this.stats); this.coinRun = 0; this.coinAt = 0; this.nextMark = 250; this.lastSpeed = 0;
    this.toggleFast(false); this.camLabel(); this.hud.begin(this.record, this.stats.boostForce > 0);
    $('keys').textContent = s.runs < 3 ? (matchMedia('(pointer: coarse)').matches ? 'Links und rechts lenken, Boost zünden, im Flug ↺ für einen Salto' : 'A D lenken, Leertaste Boost, im Flug W S für Saltos') : ''; $('keys').style.opacity = 1;
    $('hud').hidden = false; this.state = 'run'; this.input.active = true; this.input.clear(); document.activeElement?.blur?.();
    this.sound.startRun(s.car);
    this.tickRun(0.001);
    try { this.stage.renderer.compile(this.land.scene, this.rig.camera); } catch { /* wird beim Zeichnen nachgeholt */ }
    this.stage.render(this.land.scene, this.rig.camera, 0.001);
    this.last = performance.now(); this.skip = 3;
    $('fade').classList.remove('on'); this.busy = false;
  }

  pause() { if (this.paused || this.state !== 'run' || this.run.finished || this.busy) return; this.paused = true; this.input.clear(); this.sound.stopRun(); this.openSettings(true); }
  resume() { this.paused = false; this.last = performance.now(); if (this.state === 'run') this.sound.startRun(this.save.car); document.activeElement?.blur?.(); }
  endRun() { if (this.state === 'run' && !this.run.finished) this.run.finish(); }

  async finishRun() {
    if (this.state !== 'run') return;
    this.state = 'results'; this.input.active = false; this.input.clear(); this.toggleFast(false); this.sound.stopRun();
    const reward = settleRun(this.save, this.economy, this.run.result, this.stats);
    this.persist(); // sofort sichern, auch wenn der Tab jetzt geschlossen wird
    await wait(850);
    if (this.state !== 'results') return;
    $('hud').hidden = true;
    if (reward.isRecord) this.sound.unlockBig();
    this.skipCount = showResults(this.run.result, reward, this.save.money, (k) => this.sound.tick(k), () => this.sound.cash());
    $('btnGarage').focus({ preventScroll: true });
  }

  async leaveResults(again) {
    if (this.busy || this.state !== 'results' || $('results').hidden) return;
    this.skipCount?.(); this.sound.click();
    if (again) return this.startRun();
    this.busy = true; $('fade').classList.add('on'); await wait(230);
    this.stage.setFine(true); this.showGarage(); this.busy = false; $('fade').classList.remove('on'); $('btnStart').focus({ preventScroll: true });
  }

  // ---------- Bild für Bild ----------
  frame(now) {
    requestAnimationFrame((t) => this.frame(t));
    const ms = now - this.last; this.last = now;
    const dt = clamp(ms / 1000, 0.001, 0.05);
    if (this.skip > 0) this.skip--; else this.stage.measure(ms);
    const px = this.stage.renderer.domElement.height;
    if (this.state === 'garage') {
      Object.assign(this.stage.fx, { blur: 0, streak: 0, flash: 0, exposure: 0.78, bloom: 0.07 });
      this.garage.update(dt, this.stage.aspect, this.ui.freeArea(), px);
      this.stage.render(this.garage.scene, this.garage.camera, dt);
    } else if (this.land && this.run && !this.paused) {
      this.tickRun(dt);
      this.stage.render(this.land.scene, this.rig.camera, dt);
    }
  }

  tickRun(dt) {
    const run = this.run, car = run.car, land = this.land, theme = land.theme, inp = this.state === 'run' ? this.input.read() : { steer: 0, pitch: 0, boost: false };
    this.clock += dt;
    // Zeitraffer bei Bedarf, kurze Zeitlupe bei Unfällen
    const speedUp = this.fast ? 3 : 1, loops = Math.ceil(speedUp);
    let alpha = 0; for (let i = 0; i < loops; i++) alpha = run.update((dt * speedUp) / loops, inp);
    const p = run.prev, q = this.pose, mix = (a, b) => (run.finished ? b : lerp(a, b, alpha));
    q.s = mix(p.s, car.s); q.x = mix(p.x, car.x); q.y = mix(p.y, car.y);
    q.pitch = Math.abs(car.pitch - p.pitch) > 0.5 ? car.pitch : mix(p.pitch, car.pitch);

    for (const e of run.events) this.react(e);
    run.events.length = 0;

    land.setOrigin(q.s);
    const accel = dt > 0.002 ? clamp((car.speed - this.lastSpeed) / dt, -60, 60) : 0; this.lastSpeed = car.speed;
    // Modell sitzt mit den Rädern auf der Bahn; Bezugspunkt der Physik ist der Aufbau
    const g = this.car.group, down = RIDE - STATIC;
    g.position.set(q.x, q.y - land.oy - down * Math.cos(q.pitch), -(q.s - land.os) - down * Math.sin(q.pitch) * -1 * -1);
    g.rotation.set(q.pitch, -Math.atan2(car.vx, Math.max(8, car.vs)) * 1.1, 0, 'YXZ');
    this.car.update(dt, { speed: car.vs, steer: inp.steer, comp: car.comp, boost: car.boosting || car.padTime > 0, accel, side: car.vx, brake: car.fuel <= 0 && car.speed < 9 });
    this.particles(dt, car, q, theme);

    this.rig.update(dt, this.save.settings.camera, run, q, land.os, land.oy, this.stage.aspect, this.save.settings.shake, (s, x) => terrainHeight(land.world, this.track, s, x));
    land.update(dt * speedUp, run, q, this.record, this.rig.camera, this.stage.renderer.domElement.height, this.fast || car.speed > 200 ? 3 : 1);

    const fx = this.stage.fx, v = car.speed, push = car.boosting || car.padTime > 0 ? 1 : 0;
    this.pushed = damp(this.pushed || 0, push, 6, dt);
    fx.blur = damp(fx.blur, this.rig.shot === 'chase' ? 0.13 * smooth(35, 190, v) + 0.05 * this.pushed : 0.02 * smooth(60, 200, v), 5, dt);
    fx.streak = damp(fx.streak, this.rig.shot === 'chase' ? 0.55 * smooth(70, 240, v) + 0.35 * this.pushed : 0, 5, dt);
    fx.flash = damp(fx.flash, 0, 7, dt); fx.exposure = theme.exposure; fx.bloom = theme.night ? 0.5 : 0.22;
    const c = (this.proj ||= new THREE.Vector3()).copy(g.position).project(this.rig.camera); fx.center.set(clamp(c.x * 0.5 + 0.5, 0.2, 0.8), clamp(c.y * 0.5 + 0.58, 0.25, 0.8));

    if (this.state === 'run') {
      this.sound.engine({ speed: v, top: Math.max(this.top, 20), throttle: car.throttle || (!car.grounded && car.fuel > 0), grounded: car.grounded, boost: car.boosting });
      this.hud.update(run);
      if (car.time > 7) $('keys').style.opacity = 0;
      const d = run.result.distance;
      if (d >= this.nextMark) { this.hud.say(`${n(this.nextMark)} m`, 'big'); this.sound.milestone(); this.nextMark = land.gateStep(this.nextMark) + this.nextMark; while (this.nextMark <= d) this.nextMark += land.gateStep(this.nextMark); }
      if (this.record > 60 && d > this.record && !this.recordHit) { this.recordHit = true; this.hud.say('Neuer Rekord!', 'big gold'); this.sound.perfect(); this.confetti(q); }
    }
  }

  react(e) {
    const car = this.run.car, snd = this.sound, land = this.land, hud = this.hud, v = clamp(car.speed / 120, 0, 1);
    if (e.type === 'land') {
      const k = clamp(e.impact / 22, 0, 1);
      if (e.airTime > 0.25) { snd.land(k); this.rig.kick(0.15 + k * 0.8); this.dust(Math.round(8 + k * 26), k); }
      if (e.flips) hud.say(e.flips > 1 ? `${e.flips}-facher Salto!` : 'Salto!', 'big gold');
      if (e.perfect) { hud.say('Perfekte Landung', 'gold'); snd.perfect(); }
      if (e.dist > 40) hud.say(`Sprung ${n(e.dist)} m`);
    } else if (e.type === 'crash') { snd.crash(); this.rig.kick(1.2); this.stage.fx.flash = 0.12; hud.say('Überschlag!', 'big bad'); this.dust(40, 1); this.burst(26, COL.spark, 9); }
    else if (e.type === 'hit') {
      const y = this.track.height(e.item.s); land.items.knock(e.item, e.speed, y, this.stats.g);
      const k = clamp((1 - e.keep) * 5, 0.1, 1); snd.hit(k); this.rig.kick(k * 0.8); if (e.item.type !== 'cone') this.burst(14, COL.spark, 7); else this.burst(4, COL.white, 4);
    } else if (e.type === 'scrape') { snd.scrape(); this.rig.kick(0.2); this.burst(12, COL.spark, 5, e.side * 0.95); }
    else if (e.type === 'coin') { this.coinRun = this.clock - this.coinAt < 0.9 ? this.coinRun + 1 : 0; this.coinAt = this.clock; snd.coin(this.coinRun); this.burst(6, COL.gold, 3.5, 0, 0.7); }
    else if (e.type === 'pad') { snd.pad(); this.rig.kick(0.25); this.stage.fx.flash = 0.03; this.burst(18, COL.hot, 6); }
    else if (e.type === 'empty') { snd.empty(); hud.say('Tank leer'); }
    else if (e.type === 'finish') this.finishRun();
    if (e.type === 'land' || e.type === 'crash') this.flying = false;
  }

  burst(count, color, power, dx = 0, up = 0.4) {
    const c = this.run.car, g = this.stats.g;
    for (let i = 0; i < count; i++) this.land.sparks.add({ s: c.s + (Math.random() - 0.2) * 2, x: c.x + dx + (Math.random() - 0.5) * 1.4, y: c.y + up - 0.3, vs: c.vs * (0.55 + Math.random() * 0.4), vx: (Math.random() - 0.5) * power * 1.6, vy: c.vy + Math.random() * power, g, life: 0.35 + Math.random() * 0.5, size: 0.10 + Math.random() * 0.1, color, floor: this.track.height(c.s) + 0.05 });
  }
  dust(count, k) {
    const c = this.run.car, col = C(this.land.theme.dust);
    for (let i = 0; i < count; i++) { const side = Math.random() < 0.5 ? -1 : 1; this.land.smoke.add({ s: c.s - 1.3 + Math.random() * 2.6, x: c.x + side * 0.8, y: this.track.height(c.s) + 0.15, vs: c.vs * (0.35 + Math.random() * 0.4), vx: side * (1 + Math.random() * 5), vy: 0.6 + Math.random() * 2.4, drag: 1.8, life: 0.5 + Math.random() * 0.9, size: 0.5, grow: 2.6 + k * 2.5, color: col, alpha: 0.34 }); }
  }
  confetti(q) {
    const pal = ['#ffc400', '#d8301c', '#ffffff', '#1f7ae0', '#1fbf74'].map(C), v = this.run.car.vs;
    for (let i = 0; i < 160; i++) this.land.smoke.add({ s: q.s + 12 + Math.random() * 14, x: q.x + (Math.random() - 0.5) * 16, y: q.y + 2 + Math.random() * 7, vs: v * (0.8 + Math.random() * 0.25), vx: (Math.random() - 0.5) * 5, vy: Math.random() * 5, g: 5, drag: 0.4, life: 1.4 + Math.random() * 1.6, size: 0.16 + Math.random() * 0.12, color: pal[i % 5] });
  }

  /** Dauerhafte Spuren: Reifenrauch, Boost-Funken, Fahrtwind */
  particles(dt, car, q, theme) {
    const land = this.land, h = this.track.height(q.s - 1.3);
    this.emit += dt * 60; const dust = (this.dustCol ||= {})[land.world] ||= C(theme.dust);
    while (this.emit > 1) {
      this.emit--;
      if (car.grounded && car.speed > 7) {
        const slip = car.throttle && car.speed < 26 ? 1 : 0.25 + Math.abs(car.vx) * 0.06;
        if (Math.random() < slip * 0.9) for (const x of [-0.78, 0.78]) land.smoke.add({ s: q.s - 1.4, x: q.x + x, y: h + 0.12, vs: car.vs * 0.35, vx: (Math.random() - 0.5) * 1.6, vy: 0.5 + Math.random(), drag: 1.4, life: 0.4 + Math.random() * 0.6, size: 0.2, grow: 1.5, color: dust, alpha: 0.05 + 0.13 * Math.min(1, slip) });
      }
      if (car.boosting) for (const [x, y] of this.car.jets) land.sparks.add({ s: q.s - this.car.jetZ - 1 - Math.random(), x: q.x + x, y: q.y - 0.46 + y, vs: car.vs * 0.72, vx: (Math.random() - 0.5) * 2, vy: car.vy + (Math.random() - 0.5) * 2, life: 0.25 + Math.random() * 0.3, size: 0.3, grow: 0.5, color: Math.random() < 0.4 ? COL.spark : COL.hot, alpha: 0.7 });
    }
    if (!car.grounded && car.airTime > 0.3 && !this.flying) { this.flying = true; this.sound.jump(clamp(car.speed / 120, 0, 1)); }
    if (car.grounded) this.flying = false;
  }
}

const CREDITS = `<p class="credits">3D-Autos: <a href="https://sketchfab.com/unityfan777" target="_blank" rel="noopener">Unity Fan</a> (CC0). Stiletto: <a href="https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept" target="_blank" rel="noopener">Car Concept</a> von Eric Chadwick, © Darmstadt Graphics Group, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, für das Spiel angepasst.</p>`;

// ---------- Start ----------
async function boot() {
  try { await Promise.race([Promise.all([document.fonts.load('800 40px Saira'), document.fonts.load('500 16px Saira')]), wait(2500)]); } catch { /* Ersatzschrift genügt */ }
  await new Promise((r) => { requestAnimationFrame(() => setTimeout(r, 0)); setTimeout(r, 300); });
  await loadCar(loadSave().car);
  try {
    window.game = new Game();
    $('loading').classList.add('done'); setTimeout(() => $('loading').remove(), 600);
    setTimeout(async () => { for (const c of CARS) await loadCar(c.id); }, 1500); // übrige Autos im Hintergrund
  } catch (err) {
    console.error(err);
    $('loadText').textContent = 'Die 3D-Grafik (WebGL 2) lässt sich in diesem Browser nicht starten. Bitte Hardwarebeschleunigung einschalten oder einen aktuellen Browser verwenden.';
  }
}
boot();
