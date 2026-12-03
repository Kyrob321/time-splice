// MOMENTO: four color scenes played last-to-first, a 20-second memory, photo labels, and a
// black-and-white sparring thread that closes the loop. TIME tap = snap a photo, hold = read your notes.
import * as THREE from 'three';
import { Level } from './level.js';
import { World } from '../sim/world.js';
import { HERO, DT, BTN } from '../config.js';
import { rnd } from '../rng.js';
import { register } from '../ui/help.js';
import { settings } from '../save.js';
import { SETS, topHatMesh, spotRing } from './momento/sets.js';
import { CAST, CULPRIT, STAGES, SPARS, FINAL } from './momento/data.js';

const MEMORY = 20 * 60, STAGE_TIME = 100 * 60, CUT_TIME = 8 * 60, READ_TICKS = 40, SNAP_COST = 10;
const RIM = 0xc8c08a;           // everyone wears the same sickly rim: look-alikes
const NEED = 2;                 // meet 2 of 3
const SEQ = [{ k: 'color', s: 0 }, { k: 'spar', n: 0 }, { k: 'color', s: 1 }, { k: 'spar', n: 1 }, { k: 'color', s: 2 }, { k: 'spar', n: 2 }, { k: 'color', s: 3 }, { k: 'final' }];
const $ui = () => document.querySelector('#ui');

register({ id: 'momento', title: 'Momento', body: `<p>Momento plays its four color scenes <b>last to first</b>. Before each one you see its ending as a frozen still, with a checklist of 3 things (where you stand, who is down, how hurt you are). Match at least <b>2 of 3</b> when the scene cuts, or roll it again from the start of that scene.</p>
  <p>Your <b>memory lasts 20 seconds</b>. When the timer runs out the picture washes out and you forget: the checklist, the spot marker and the friend-or-foe labels vanish, and friends you have not photographed can be hit by mistake.</p>
  <p>Between color scenes, <b>black-and-white</b> scenes play forward: a 1v1 spar with the same faceless partner, who gets better every time. Win to add a clue to your notes. At the very end, your notes decide who you confront. Pick wrong and the fight gets harder, not lost.</p>` });
register({ id: 'momento-time', title: 'TIME in Momento', body: `<p><b>Tap TIME</b>: snap a photo of the nearest person. The game writes FRIEND or DON'T TRUST on it, and you never forget a photo. Photos can be wrong.</p>
  <p><b>Hold TIME</b>: read your notes. The memory timer stops while you hold (the meter drains). If you already forgot, a short hold brings it all back.</p>` });

const STEPS = [
  { when: st => st.level?.kind === 'color' && st.level.phase === 'play', prompt: 'Scenes play <b>last to first</b>. You just saw how this one ends. Match that freeze-frame: the checklist is top right, meet 2 of 3 before the scene cuts.', done: st => (st.level?.s?.t || 0) > 420 },
  { prompt: 'Your <b>memory lasts 20 seconds</b> (top right). When it runs out you forget: the checklist, the spot ring and who is friend or foe all vanish.', done: 'mo_forget' },
  { when: st => st.level?.phase === 'play' && st.level.kind !== 'spar', prompt: "Tap {TIME} near someone to <b>snap a photo</b>. The game labels them FRIEND or DON'T TRUST, and you never forget a photo.", highlight: 'time', done: 'mo_photo' },
  { when: st => st.level?.phase === 'play' && st.level.kind === 'color', prompt: 'Hold {TIME} to <b>read your notes</b>. It pauses the memory timer, and if you forgot, it brings everything back.', highlight: 'time', done: 'mo_notes' },
  { when: st => st.level?.kind === 'spar' && st.level.phase === 'play', prompt: '<b>Black and white</b> is the past: a 1v1 spar with the same faceless partner. Win to earn a clue for your notes.', done: 'mo_clue' },
];

const CSS = `.mo-lab{position:absolute;transform:translate(-50%,-100%);font:700 11px/1.1 var(--mono,monospace);padding:2px 5px;white-space:nowrap;letter-spacing:.04em;text-shadow:none}
.mo-lab.thug{color:#ffb3a8;background:rgba(40,10,10,.7);border:1px solid #c0584c}
.mo-lab.ally{color:#0d0d10;background:rgba(242,242,242,.85)}
.mo-lab.q{color:#f2f2f2;background:rgba(0,0,0,.45);font-size:14px}
.mo-lab.photo{color:#0d0d10;background:#f2f2f2;border:1px solid #0d0d10;border-bottom-width:6px;box-shadow:2px 2px 0 rgba(0,0,0,.5)}
.mo-lab.photo.bad{color:#7a1010}
.mo-list{text-align:left;max-width:min(46vw,300px);white-space:normal;line-height:1.35}
.mo-list b{color:#f2f2f2}.mo-ok{color:#bff0c8}.mo-no{color:#cfc9b6}
.mo-gone{color:#ff9a8a!important;border-color:#ff9a8a!important}
.mo-notes{background:#e9e2c8!important;color:#1a1a1f!important;border-color:#1a1a1f!important;text-align:left;white-space:normal;max-width:min(60vw,340px);font:500 12px/1.35 var(--body,sans-serif)!important;text-shadow:none}
.mo-panel ul{margin:0;padding-left:18px;color:#f2f2f2}.mo-panel li{margin:3px 0}
.mo-panel .ok{color:#bff0c8}.mo-panel .no{color:#d9a0a0}
.mo-panel .note{background:#e9e2c8;color:#1a1a1f;padding:8px 10px;font-size:15px}
#ui.mo-still{place-items:end center;background:rgba(80,80,80,.28)}`;

export class Momento extends Level {
  constructor() {
    super(); this.id = 'momento'; this.accent = 0xf2f2f2; this.arena = { half: 9, boxes: [] };
    this.guideSteps = STEPS; this.guideKey = 'momento';
  }

  async init(ctx) {
    this.ctx = ctx;
    ctx.view.setLevelLook({ fog: 0x7d8060, fogDensity: 0.035, bg: 0x6f7458, accent: this.accent, enemyRim: RIM });
    ctx.view.heroOutfit = 'mo_jacket';
    this.sets = {}; this.cur = null;
    this.ring = spotRing(); this.ring.visible = false; ctx.view.scene.add(this.ring);
    this.hat = topHatMesh(); this.hat.visible = false; ctx.view.scene.add(this.hat);
    this.style = document.createElement('style'); this.style.textContent = CSS; document.head.appendChild(this.style);
    this.labRoot = document.createElement('div'); this.labRoot.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden';
    document.querySelector('#hud').appendChild(this.labRoot); this.labs = [];
    this.v3 = new THREE.Vector3();
    // level-wide memory of the run (?mo=N jumps to scene N of the sequence, for testing)
    this.seqI = Math.max(0, Math.min(SEQ.length - 1, +(new URLSearchParams(location.search).get('mo') || 0)));
    this.phase = 'boot'; this.kind = null; this.s = {}; this.castPhotos = {}; this.clues = [];
    this.results = []; this.dmgTaken = 0; this.combo = 0; this.lastHit = -999; this.maxCombo = 0; this.clock = 0;
    this.trustRight = null; this.hatGot = false; this.padPrev = false; this.overlay = false;
  }

  start(world) { this.world = world; return world.spawnHero(0, 0); }

  hudText() {
    if (this.kind === 'color') { const st = STAGES[SEQ[this.seqI].s]; return `Scene ${st.num} of 4 · ${st.order}`; }
    if (this.kind === 'spar') return `Black & white · spar ${SEQ[this.seqI].n + 1} of 3`;
    if (this.kind === 'final') return 'Where it meets · the very start';
    return 'Momento';
  }

  // ---------- scene plumbing ----------
  useSet(key) {
    const { view } = this.ctx;
    if (this.cur) view.scene.remove(this.cur.group);
    const set = this.sets[key] ||= SETS[key]();
    this.cur = set; view.scene.add(set.group);
    view.scene.background.set(set.look.bg); view.scene.fog.color.set(set.look.fog);
    view.scene.fog.density = set.look.density * (settings().calm ? 0.6 : 1);
    for (const p of view.puppets.values()) { view.scene.remove(p.root); view.scene.remove(p.shadow); }
    view.puppets.clear();
    const w = new World((0x5eed + this.seqI * 977) >>> 0, set.arena);
    this.world = w; this.checkpoint = null;
    this.ctx.setWorld(w); this.ctx.cam.half = set.arena.half;
    this.hat.visible = key === 'warehouse' && !this.hatGot;
    if (this.hat.visible) this.hat.position.set(set.spots.hat.x, 0, set.spots.hat.z);
    return w;
  }
  spawnHero(w, x, z, f, hpFrac = 1) {
    const h = w.spawnHero(x, z); h.facing = f; h.hp = h.maxHp * hpFrac;
    for (let i = 1; i < (this.ctx.players?.() || 1); i++) { const p = w.spawnHero(x + i * 1.2, z - 0.8, i); p.facing = f; }
    this.ctx.cam.snapBehind(h, f);
    return h;
  }
  spawnFoe(w, arch, x, z, outfit) { const e = w.spawnEnemy(arch, x, z); e.ext.look = { rim: RIM, outfit }; e.ext.mo = { who: 'thug' }; return e; }
  spawnAlly(w, key, x, z) {
    const c = CAST[key], e = w.spawnEnemy('runner', x, z);
    e.hp = e.maxHp = c.hp; e.team = 0; e.speed = 4.8;
    Object.assign(e.ext, { scripted: true, ally: true, cmd: { mx: 0, mz: 0, btn: 0, pressed: 0, released: 0 }, cd: 30, mo: { who: key }, look: { rim: RIM, outfit: c.outfit, scale: 1 } });
    return e;
  }
  hero() { return this.world?.heroes()[0]; }
  foes() { return this.world.ents.filter(e => e.alive && e.kind === 'enemy' && e.team === 1 && e.state !== 'dead'); }
  byWho(who) { return this.world.ents.find(e => e.kind === 'enemy' && e.ext.mo?.who === who && !e.ext.mo.boss); }
  setDesat(v) { this.desat = v; this.ctx.setDesat(v); }

  overlayOpen(html, bind, still = false) {
    this.overlay = true;
    this.ctx.pauseFor(html, () => {
      const ui = $ui(); ui.classList.toggle('mo-still', still);
      bind?.(ui);
      ui.querySelector('.btn.primary, .btn')?.focus();
    });
  }
  overlayClose() { this.overlay = false; $ui().classList.remove('mo-still'); this.ctx.resume(); }

  enterScene() {
    const sc = SEQ[this.seqI];
    if (sc.k === 'color') this.showFreeze(sc.s);
    else if (sc.k === 'spar') this.showSparIntro(sc.n);
    else this.showFinalChoice();
  }
  nextScene() { this.seqI++; this.enterScene(); }
  saveCp(label) {
    this.checkpoint = { world: this.world, snap: this.world.snapshot(), s: structuredClone(this.s), castPhotos: { ...this.castPhotos }, dmg: this.dmgTaken };
    this.ctx.hud.toast(label, 1.6);
  }
  onDeath() {
    const cp = this.checkpoint; if (!cp || cp.world !== this.world) return;
    this.world.restore(cp.snap); this.world.time.reset();
    this.s = structuredClone(cp.s); this.castPhotos = { ...cp.castPhotos }; this.dmgTaken = cp.dmg;
    this.phase = 'play'; this.setDesat(this.kind === 'spar' || this.kind === 'final' ? 1 : 0);
  }

  // ---------- color stages ----------
  checkHtml(items, marks) {
    return `<ul>${items.map((it, i) => `<li class="${marks ? (marks[i] ? 'ok' : 'no') : ''}">${marks ? (marks[i] ? '&#10003; ' : '&#10007; ') : ''}${it.text}</li>`).join('')}</ul>`;
  }
  showFreeze(si) {
    const st = STAGES[si]; this.kind = 'color'; this.phase = 'freeze';
    const w = this.useSet(st.set), sp = this.cur.spots[st.freeze.hero.spot];
    const h = this.spawnHero(w, sp.x, sp.z, st.freeze.hero.f, st.freeze.hero.hp);
    for (const f of st.freeze.figs) {
      const e = f.who ? this.spawnAlly(w, f.who, f.x, f.z) : this.spawnFoe(w, f.arch, f.x, f.z, f.outfit);
      e.facing = f.f ?? Math.atan2(h.x - e.x, h.z - e.z);
      if (f.down) { e.state = 'knockdown'; e.stateT = 30; e.ground = true; }
    }
    this.s = {};
    this.ring.position.set(sp.x, 0, sp.z);
    this.setDesat(0.85);
    this.overlayOpen(`<div class="ui-panel mo-panel"><div class="tiny">Scene ${st.num} of 4 · ${st.order}</div>
      <h2>${st.name}: the ending</h2>
      <p>${si === 0 ? 'Momento runs backwards: you see how each scene ends before you play it. ' : ''}This is the last frame of Scene ${st.num}. Make it end like this:</p>
      ${this.checkHtml(st.items)}
      <p class="tiny">Meet at least ${NEED} of 3 when the scene cuts. Your memory lasts 20 seconds, so read this now.</p>
      <button class="btn primary" data-a="go">Roll the scene</button></div>`, ui => { ui.querySelector('[data-a=go]').onclick = () => this.beginStage(si); }, true);
  }
  beginStage(si) {
    const st = STAGES[si];
    const w = this.useSet(st.set);
    this.spawnHero(w, st.start.x, st.start.z, st.start.f);
    for (const [a, x, z, o] of st.foes) this.spawnFoe(w, a, x, z, o);
    for (const [k, x, z] of st.allies) this.spawnAlly(w, k, x, z);
    const sp = this.cur.spots[st.items.find(i => i.t === 'zone').spot];
    this.ring.position.set(sp.x, 0, sp.z);
    this.s = { t: 0, mem: MEMORY, forgotten: false, reading: false, readT: 0, readTot: 0, photos: {}, turned: false, wave2: false, cut: 0, snapCd: 0 };
    this.phase = 'play'; this.setDesat(0);
    this.saveCp(`Scene ${st.num}: roll!`);
    this.overlayClose();
  }
  evalItem(it) {
    const h = this.hero(); if (!h) return false;
    const fr = h.hp / h.maxHp;
    switch (it.t) {
      case 'zone': { const p = this.cur.spots[it.spot]; return h.state !== 'dead' && Math.hypot(h.x - p.x, h.z - p.z) <= it.r; }
      case 'up': { const e = this.byWho(it.who); return !!e && e.alive && e.state !== 'dead'; }
      case 'down': { const e = this.byWho(it.who); return !!e && (!e.alive || e.state === 'dead'); }
      case 'hpAbove': return fr > it.v;
      case 'hpBelow': return fr < it.v && h.state !== 'dead';
      case 'photo': return !!this.castPhotos[it.who];
    }
    return false;
  }
  forget() {
    const s = this.s; s.forgotten = true; s.mem = 0;
    if (!settings().calm) this.ctx.view.flash = 1;
    this.setDesat(0.62);
    for (const e of this.world.ents) if (e.ext.ally && !this.photoOf(e)) e.team = 2;
    this.ctx.hud.toast('You forget... Hold TIME to read your notes', 2.4);
    this.ctx.events.emit('mo_forget');
  }
  remember() {
    const s = this.s; s.forgotten = false; s.mem = MEMORY; s.readT = 0;
    this.setDesat(0);
    for (const e of this.world.ents) if (e.ext.ally) e.team = 0;
    this.ctx.hud.toast('You read your notes. It comes back.', 1.6);
    this.ctx.events.emit('mo_notes');
  }
  turncoat(who) {
    const e = this.byWho(who); if (!e || e.state === 'dead' || !e.alive) return;
    e.team = 1; e.ext.scripted = false; e.ext.ally = false; e.ext.turned = true; e.cool = 20; this.s.turned = true;
    this.ctx.hud.toast(`${CAST[who].name} turns on you!${this.castPhotos[who] ? ' Your photo still says FRIEND.' : ''}`, 2.4);
  }
  finishStage() {
    const st = STAGES[SEQ[this.seqI].s];
    const marks = st.items.map(it => this.evalItem(it)), met = marks.filter(Boolean).length;
    this.phase = 'cut';
    if (met >= NEED) {
      this.results[SEQ[this.seqI].s] = { num: st.num, met, n: st.items.length };
      this.overlayOpen(`<div class="ui-panel mo-panel"><div class="tiny">Scene ${st.num} · CUT</div><h2>It matches</h2>
        <p>${met} of 3 match the freeze-frame.</p>${this.checkHtml(st.items, marks)}
        <p>${st.num > 1 ? `But what happened before this? A black-and-white memory, then Scene ${st.num - 1}.` : 'That was the first scene of the day. One moment is still missing.'}</p>
        <button class="btn primary" data-a="go">Keep going</button></div>`, ui => { ui.querySelector('[data-a=go]').onclick = () => this.nextScene(); });
    } else {
      this.overlayOpen(`<div class="ui-panel mo-panel"><div class="tiny">Scene ${st.num} · CUT</div><h2>That's not how it ends</h2>
        <p>Only ${met} of 3 match. Roll it again from the top of the scene.</p>${this.checkHtml(st.items, marks)}
        <button class="btn primary" data-a="go">Roll it again</button></div>`, ui => { ui.querySelector('[data-a=go]').onclick = () => { this.onDeath(); this.overlayClose(); }; });
    }
  }

  // ---------- black-and-white sparring ----------
  showSparIntro(n) {
    const sp = SPARS[n]; this.kind = 'spar'; this.phase = 'freeze';
    const w = this.useSet('bw');
    this.spawnHero(w, 0, -4, 0);
    const p = w.spawnEnemy(sp.arch, 0, 2); p.facing = Math.PI;
    Object.assign(p.ext, { look: { rim: 0xf2f2f2, outfit: 'mo_faceless', scale: 1 }, mo: { who: 'partner' }, dmgMul: sp.dmgMul });
    this.s = { t: 0, endT: 0, snapCd: 0 };
    this.setDesat(1);
    this.overlayOpen(`<div class="ui-panel mo-panel"><div class="tiny">Black &amp; white · spar ${n + 1} of 3</div><h2>The motel room, earlier</h2>
      <p>${sp.intro}</p><p class="tiny">Knock him down to earn a clue.</p>
      <button class="btn primary" data-a="go">Spar</button></div>`, ui => { ui.querySelector('[data-a=go]').onclick = () => { this.phase = 'play'; this.saveCp(`Spar ${n + 1}`); this.overlayClose(); }; }, true);
  }
  sparDone() {
    const n = SEQ[this.seqI].n, sp = SPARS[n]; this.phase = 'cut';
    if (!this.clues.includes(sp.clue)) this.clues.push(sp.clue);
    this.ctx.events.emit('mo_clue');
    this.overlayOpen(`<div class="ui-panel mo-panel"><div class="tiny">Black &amp; white · clue ${n + 1} of 3</div><h2>Write it down</h2>
      <div class="note">${sp.clue}</div><p class="tiny">Clues stay in your notes. Hold TIME any time to read them.</p>
      <button class="btn primary" data-a="go">Back to color</button></div>`, ui => { ui.querySelector('[data-a=go]').onclick = () => this.nextScene(); });
  }

  // ---------- the scene where both threads meet ----------
  showFinalChoice() {
    this.kind = 'final'; this.phase = 'freeze';
    const w = this.useSet('motel');
    this.spawnHero(w, 0, -6, 0);
    const p = w.spawnEnemy('mo_spar3', 0, -1.5); p.facing = Math.PI;
    Object.assign(p.ext, { look: { rim: 0xf2f2f2, outfit: 'mo_faceless', scale: 1 }, mo: { who: 'partner' } });
    this.s = { t: 0 };
    this.setDesat(1);
    const notes = this.clues.length ? this.clues.map(c => `<div class="note">${c}</div>`).join('') : '<p>Your notes are blank.</p>';
    const photos = Object.entries(this.castPhotos).map(([k, l]) => `${CAST[k].name}: ${l}`).join(' · ') || 'none';
    this.overlayOpen(`<div class="ui-panel mo-panel"><div class="tiny">Where it meets · the very start</div><h2>Who set you up?</h2>
      <p>${FINAL.intro}</p>${notes}<p class="tiny">Your photos: ${photos}</p>
      ${Object.keys(CAST).map(k => `<button class="btn" data-c="${k}">${CAST[k].name}, ${CAST[k].desc}</button>`).join('')}</div>`,
    ui => ui.querySelectorAll('[data-c]').forEach(b => { b.onclick = () => this.beginFinal(b.dataset.c); }), true);
  }
  beginFinal(choice) {
    this.trustRight = choice === CULPRIT;
    const w = this.useSet('motel');
    this.spawnHero(w, 0, -6, 0);
    const b = w.spawnEnemy('mo_boss', 0, 0); b.facing = Math.PI;
    const hard = !this.trustRight;
    b.hp = b.maxHp = hard ? 300 : 220;
    Object.assign(b.ext, { look: { rim: RIM, outfit: 'coat' }, mo: { who: 'buddy', boss: true }, dmgMul: hard ? 1.3 : 1 });
    for (const [x, z] of hard ? [[-4, 2], [4, 2], [-5, -2], [5, -2]] : [[-4, 2], [4, 2]]) this.spawnFoe(w, 'runner', x, z);
    if (!hard) this.spawnAlly(w, 'clerk', 2, -6);
    this.s = { t: 0, crowd: false, blocked: false, endT: 0, snapCd: 0, forgotten: false };
    this.phase = 'play'; this.setDesat(1);
    this.saveCp('The very start');
    this.overlayClose();
    this.ctx.hud.toast(hard ? FINAL.wrongLine(choice) : FINAL.right, 4);
  }
  finishLevel() {
    this.phase = 'done';
    const res = this.results.filter(Boolean), N = res.reduce((a, r) => a + r.n, 0) || 1, M = res.reduce((a, r) => a + r.met, 0);
    const score = M / N * 70 + (this.trustRight ? 15 : 0) + Math.max(0, 15 - this.dmgTaken / 50);
    const grade = score >= 92 ? 'S' : score >= 80 ? 'A' : score >= 65 ? 'B' : score >= 50 ? 'C' : 'D';
    const sv = this.ctx.save();
    sv.stats.maxCombo = Math.max(sv.stats.maxCombo || 0, this.maxCombo);
    if (grade === 'S') sv.stats.sGrades = (sv.stats.sGrades || 0) + 1;
    this.ctx.persist();
    this.lastGrade = grade;
    this.ctx.complete({ title: 'Momento complete', tickets: Math.round(1500 + 500 * M / N), grade, levelDone: true, lines: [
      `Freeze-frames matched: ${M} of ${N} checklist items.`,
      this.trustRight ? 'You trusted your notes over your photos. Buddy was the one.' : 'You trusted the wrong face. Buddy was behind it all along.',
      `Photos on the wall: ${Object.keys(this.castPhotos).length}. Clues in your notes: ${this.clues.length}. Damage taken: ${Math.round(this.dmgTaken)}.`,
      'The last thing you played was the first thing that happened.'] });
  }

  // ---------- TIME ----------
  photoOf(e) { const w = e.ext.mo?.who; return w && CAST[w] ? this.castPhotos[w] : this.s.photos?.[e.id]; }
  onTimeTap(world, hero) {
    if (this.phase !== 'play' || hero.player !== 0) return;
    if (this.kind === 'spar') { this.ctx.hud.toast('No face to photograph.', 1.2); return; }
    if ((this.s.snapCd || 0) > 0) return;
    if (hero.meter < SNAP_COST) { this.ctx.hud.toast('Not enough TIME for a photo'); return; }
    let best = null, bd = 7;
    for (const e of world.ents) {
      if (e.kind !== 'enemy' || !e.alive || e.state === 'dead' || !e.ext.mo) continue;
      const d = Math.hypot(e.x - hero.x, e.z - hero.z); if (d < bd) { bd = d; best = e; }
    }
    if (!best) { this.ctx.hud.toast('Nobody close enough to photograph', 1.2); return; }
    const who = best.ext.mo.who, cast = CAST[who];
    this.s.photos ||= {};
    if (!cast && Object.keys(this.s.photos).length >= 5) { this.ctx.hud.toast('Your pockets hold 5 photos per scene', 1.4); return; }
    const label = cast ? cast.label : "DON'T TRUST";
    if (cast) this.castPhotos[who] = label; else this.s.photos[best.id] = label;
    if (best.ext.ally) best.team = 0;
    hero.meter -= SNAP_COST; this.s.snapCd = 20;
    if (!settings().calm) this.ctx.view.flash = 0.7;
    this.ctx.hud.toast(`Snap! ${cast ? cast.name : 'A stranger'}: ${label}`, 1.6);
    this.ctx.events.emit('mo_photo');
  }

  // ---------- per tick ----------
  step(w, cmds) {
    if (this.phase !== 'play') { w.events = []; return; }
    const h = w.heroes()[0];
    const pre = h && { hp: h.hp, state: h.state, stateT: h.stateT, vx: h.vx, vy: h.vy, vz: h.vz, y: h.y, ground: h.ground, stun: h.stun, atk: h.atk, hitstop: h.hitstop, facing: h.facing };
    w.step(cmds);
    if (!pre) return;
    // friends you forgot can be hit by you, but their swings never hurt you
    const hits = w.events.filter(e => e.type === 'hit' && e.t === h.id);
    const bad = hits.filter(e => w.get(e.a)?.ext.ally);
    if (bad.length && bad.length === hits.length) {
      Object.assign(h, pre);
      w.events = w.events.filter(e => !bad.includes(e) && !(e.type === 'heroDown' && e.id === h.id));
    }
  }

  tick(w, cmds) {
    if (this.phase === 'boot') { this.phase = 'wait'; this.enterScene(); return; }
    if (this.phase !== 'play') return;
    this.clock++;
    const s = this.s, h = this.hero(); if (!h) return;
    s.t++; if (s.snapCd > 0) s.snapCd--;
    const hold = !!cmds?.[0]?.timeHold && h.meter > 1 && h.state !== 'dead';
    s.reading = hold;
    if (hold) { h.meter = Math.max(0, h.meter - HERO.holdCostPerS * DT); s.readTot = (s.readTot || 0) + 1; if (s.readTot === 30) this.ctx.events.emit('mo_notes'); }
    else { s.readTot = 0; h.meter = Math.min(HERO.timeMax, h.meter + HERO.timeRegen * DT); }

    if (this.kind === 'color') {
      const st = STAGES[SEQ[this.seqI].s];
      if (hold) { if (s.forgotten && ++s.readT >= READ_TICKS) this.remember(); }
      else { s.readT = 0; if (!s.forgotten && --s.mem <= 0) this.forget(); }
      if (st.turncoat && !s.turned && (s.forgotten || s.t > 25 * 60)) this.turncoat(st.turncoat);
      if (st.set === 'warehouse' && !this.hatGot) {
        const p = this.cur.spots.hat;
        if (Math.hypot(h.x - p.x, h.z - p.z) < 1.0) {
          this.hatGot = true; this.hat.visible = false;
          const sv = this.ctx.save(); sv.flags.tophat = true; this.ctx.persist();
          this.ctx.hud.toast('A top hat, hidden behind the crates. Someone left in a hurry.', 2.4);
        }
      }
    }
    if (this.kind === 'spar') {
      const p = w.ents.find(e => e.ext.mo?.who === 'partner');
      const sp = SPARS[SEQ[this.seqI].n];
      if (p && p.cool > 0) p.cool -= (1 / sp.cool - 1);   // a better partner waits less between swings
      // ...and later learns to read your swings: a well-timed guard turns into a parry
      if (p && sp.parry && (p.state === 'idle' || p.state === 'move') && h.state === 'attack' && h.stateT < 1.01 && Math.hypot(h.x - p.x, h.z - p.z) < 2.2 && rnd(w) < sp.parry) {
        p.state = 'block'; p.stateT = 0; p.blockT = 0; p.facing = Math.atan2(h.x - p.x, h.z - p.z);
      }
    }
    if (this.kind === 'final') {
      if (s.t <= 180) this.setDesat(1 - s.t / 180);   // the black-and-white thread turns to color
      if (h.state === 'block') s.blocked = true;
      const b = w.ents.find(e => e.ext.mo?.boss);
      if (b && b.alive && b.state !== 'dead') {
        if (s.t % 120 === 0 && (b.state === 'idle' || b.state === 'move') && !b.token) b.arch = rnd(w) < 0.3 ? 'mo_bossS' : 'mo_boss';
        if (!s.crowd && b.hp < b.maxHp * 0.5) {
          s.crowd = true; this.spawnFoe(w, 'runner', -6, 6); this.spawnFoe(w, 'runner', 6, 6);
          this.ctx.hud.toast('His crowd walks in.', 1.6);
        }
      }
    }
    for (const e of w.ents) if (e.ext.ally && e.alive) this.allyAI(w, e, h);
  }

  allyAI(w, e, h) {
    const c = e.ext.cmd; c.mx = c.mz = 0; c.pressed = 0; c.btn = 0;
    if (e.state === 'dead') return;
    if (e.ext.cd > 0) e.ext.cd--;
    let t = null, td = 1e9;
    for (const o of w.ents) if (o.alive && o.kind === 'enemy' && o.team === 1 && o.state !== 'dead') { const d = Math.hypot(o.x - e.x, o.z - e.z); if (d < td) { td = d; t = o; } }
    if (!t) { const d = Math.hypot(h.x - e.x, h.z - e.z); if (d > 3) { c.mx = (h.x - e.x) / d * 0.7; c.mz = (h.z - e.z) / d * 0.7; } return; }
    if (td > 1.5) { c.mx = (t.x - e.x) / td * 0.85; c.mz = (t.z - e.z) / td * 0.85; return; }
    if (e.ext.cd <= 0 && (e.state === 'idle' || e.state === 'move')) { e.facing = Math.atan2(t.x - e.x, t.z - e.z); c.pressed = BTN.LIGHT; c.mx = (t.x - e.x) / td * 0.2; c.mz = (t.z - e.z) / td * 0.2; e.ext.cd = 45 + Math.floor(rnd(w) * 40); }
  }

  afterTick(w, evs) {
    if (this.phase !== 'play') return;
    const h = this.hero(); if (!h) return;
    for (const e of evs) {
      if (e.type !== 'hit') continue;
      if (e.t === h.id) this.dmgTaken += e.dmg;
      if (e.a === h.id) { this.combo = this.clock - this.lastHit <= 90 ? this.combo + 1 : 1; this.lastHit = this.clock; this.maxCombo = Math.max(this.maxCombo, this.combo); }
    }
    if (h.state === 'dead') return;
    const s = this.s;
    if (this.kind === 'color') {
      const st = STAGES[SEQ[this.seqI].s];
      let left = this.foes().length;
      if (left <= 1 && st.wave2 && !s.wave2) {
        s.wave2 = true; for (const [a, x, z, o] of st.wave2) this.spawnFoe(w, a, x, z, o);
        this.ctx.hud.toast('More of them. Who keeps calling them in?', 1.8); left = this.foes().length;
      }
      if (left === 0 && st.turncoat && !s.turned) this.turncoat(st.turncoat);   // nothing left but the man in the coat: he makes his move
      else if (left === 0) {
        if (!s.cut) { s.cut = CUT_TIME; this.ctx.hud.toast('Scene clear. Match the freeze-frame before the cut!', 2); }
        s.cut--;
        if (s.cut <= 0 || st.items.every(it => this.evalItem(it))) this.finishStage();
      } else s.cut = 0;
      if (this.phase === 'play' && s.t >= STAGE_TIME) this.finishStage();
    } else if (this.kind === 'spar') {
      const p = w.ents.find(e => e.ext.mo?.who === 'partner');
      if (!p || p.state === 'dead' || !p.alive) { if (++s.endT > 50) this.sparDone(); }
    } else if (this.kind === 'final') {
      const b = w.ents.find(e => e.ext.mo?.boss);
      if (!b || b.state === 'dead' || !b.alive) {
        if (!s.endT) {
          const fr = h.hp / h.maxHp, sv = this.ctx.save();
          if (fr >= 0.4 && fr <= 0.6) sv.flags.boss50 = true;
          if (!s.blocked) sv.flags.bossNoBlock = true;
          this.ctx.persist();
          this.ctx.hud.toast('Buddy is down. The loop closes.', 2);
        }
        if (++s.endT > 90) this.finishLevel();
      }
    }
  }

  // ---------- per frame: labels, HUD, overlay pad support ----------
  render(dt) {
    const w = this.world, s = this.s || {};
    if (this.overlay) {   // gamepad: A confirms, d-pad moves between choices
      const pad = [...(navigator.getGamepads?.() || [])].find(Boolean);
      if (pad) {
        const ui = $ui(), btns = [...ui.querySelectorAll('.btn')], down = !!pad.buttons[0]?.pressed;
        const nav = pad.buttons[12]?.pressed ? -1 : pad.buttons[13]?.pressed ? 1 : 0;
        if (nav && !this.navPrev && btns.length) { const i = btns.indexOf(document.activeElement); btns[(i + nav + btns.length) % btns.length].focus(); }
        this.navPrev = !!nav;
        if (down && !this.padPrev) (btns.includes(document.activeElement) ? document.activeElement : btns[0])?.click();
        this.padPrev = down;
      }
    }
    if (!w) return;
    this.ring.visible = this.kind === 'color' && (this.phase === 'freeze' || (this.phase === 'play' && !s.forgotten));
    this.ring.children[0].material.opacity = 0.55 + Math.sin(performance.now() / 260) * 0.25;
    if (this.hat.visible) this.hat.rotation.y += dt * 1.2;
    // labels above heads
    let i = 0;
    const cam = this.ctx.view.camera, fresh = !s.forgotten;
    if (this.phase === 'play' || this.phase === 'freeze') for (const e of w.ents) {
      if (e.kind !== 'enemy' || !e.alive || !e.ext.mo || (e.state === 'dead' && e.stateT > 30)) continue;
      const who = e.ext.mo.who, cast = CAST[who], ph = this.photoOf(e);
      let txt, cls;
      if (who === 'partner') { txt = 'PARTNER'; cls = 'q'; }
      else if (ph) { txt = `PHOTO: ${ph}`; cls = 'photo' + (ph === 'FRIEND' ? '' : ' bad'); }
      else if (this.kind === 'final' || fresh) {
        if (e.ext.mo.boss) { txt = 'BUDDY'; cls = 'thug'; }
        else if (e.team === 1) { txt = e.ext.turned ? `${cast.name.toUpperCase()}?!` : 'THUG'; cls = 'thug'; }
        else { txt = cast ? cast.name.toUpperCase() : 'ALLY'; cls = 'ally'; }
      } else { txt = '?'; cls = 'q'; }
      const sc = e.ext.look?.scale || 1;
      this.v3.set(e.x, e.y + 2.15 * sc, e.z).project(cam);
      if (this.v3.z > 1 || Math.abs(this.v3.x) > 1.1 || Math.abs(this.v3.y) > 1.1) continue;
      const el = this.labs[i] || (this.labs[i] = this.labRoot.appendChild(document.createElement('div')));
      if (el._t !== txt) { el._t = txt; el.textContent = txt; }
      if (el._c !== cls) { el._c = cls; el.className = 'mo-lab ' + cls; }
      el.style.display = 'block'; el.style.left = ((this.v3.x + 1) / 2 * 100) + '%'; el.style.top = ((1 - this.v3.y) / 2 * 100) + '%';
      i++;
    }
    for (; i < this.labs.length; i++) this.labs[i].style.display = 'none';
    this.ctx.hud.setExtra(this.extraHtml());
  }

  extraHtml() {
    if (this.phase !== 'play') return '';
    const s = this.s, out = [];
    if (this.kind === 'color') {
      const st = STAGES[SEQ[this.seqI].s];
      if (s.forgotten) out.push(`<div class="pill mo-gone">YOU FORGOT · hold TIME to read your notes${s.readT ? ' ' + '.'.repeat(1 + (s.readT >> 3)) : ''}</div>`);
      else {
        out.push(`<div class="pill">MEMORY ${Math.ceil(s.mem / 60)}s${s.reading ? ' · paused' : ''}</div><div class="meter"><i style="width:${(s.mem / MEMORY * 100).toFixed(1)}%"></i></div>`);
        const marks = st.items.map(it => this.evalItem(it));
        out.push(`<div class="pill mo-list"><b>FREEZE-FRAME</b> (${marks.filter(Boolean).length}/3, need ${NEED})<br>${st.items.map((it, j) => `<span class="${marks[j] ? 'mo-ok' : 'mo-no'}">${marks[j] ? '&#10003;' : '&#9633;'} ${it.text}</span>`).join('<br>')}</div>`);
      }
      out.push(s.cut > 0 ? `<div class="pill">CUT in ${Math.ceil(s.cut / 60)}s</div>` : `<div class="pill">Scene time ${Math.max(0, Math.ceil((STAGE_TIME - s.t) / 60))}s</div>`);
    } else if (this.kind === 'final') {
      const b = this.world.ents.find(e => e.ext.mo?.boss);
      if (b) out.push(`<div class="pill">BUDDY</div><div class="meter"><i style="width:${(b.hp / b.maxHp * 100).toFixed(1)}%"></i></div>`);
    } else if (this.kind === 'spar') {
      const p = this.world.ents.find(e => e.ext.mo?.who === 'partner');
      if (p) out.push(`<div class="pill">PARTNER · round ${SEQ[this.seqI].n + 1}</div><div class="meter"><i style="width:${(p.hp / p.maxHp * 100).toFixed(1)}%"></i></div>`);
    }
    if (s.reading) {
      const photos = Object.entries(this.castPhotos).map(([k, l]) => `${CAST[k].name}: ${l}`);
      out.push(`<div class="pill mo-notes"><b>YOUR NOTES</b><br>${this.clues.length ? this.clues.join('<br>') : 'No clues yet. The black-and-white scenes give them.'}${photos.length ? '<br><b>Photos:</b> ' + photos.join(' · ') : ''}</div>`);
    }
    return out.join('');
  }

  debugState() {
    const st = this.kind === 'color' ? STAGES[SEQ[this.seqI].s] : null;
    return { phase: this.phase, seqI: this.seqI, kind: this.kind, mem: this.s.mem, forgotten: this.s.forgotten, t: this.s.t, cut: this.s.cut,
      items: st && this.phase === 'play' ? st.items.map(it => this.evalItem(it)) : null, photos: { ...this.castPhotos }, clues: this.clues.length, results: this.results, trustRight: this.trustRight, hatGot: this.hatGot, dmg: this.dmgTaken, maxCombo: this.maxCombo };
  }

  dispose() {
    this.labRoot?.remove(); this.style?.remove();
    $ui()?.classList.remove('mo-still');
  }
}
