// INTERSTELLAH: gravity bends time. Heavy places slow everyone (you too) but hits land harder; far from the
// mass enemies race. Home time never slows: a garden tree back home grows, blooms and ages while you are away.
// Free star map (find the cheapest route), CASE-T the box robot buddy, boss at the Horizon, warm ending.
// TIME: tap = drop a gravity well (enemies inside crawl and take harder hits). Hold = thruster (normal time + dash).
import { Level } from './level.js';
import { HERO, DT, BTN, AI } from '../config.js';
import { rnd, rndRange } from '../rng.js';
import { register } from '../ui/help.js';
import { tickFighter, isInvuln } from '../sim/fighter.js';
import { settings, load, save, flag } from '../save.js';
import { PLANETS, LOOK, fieldAt, NODES, leg, HOME_LEG, PLANET_IDS, ROUTES, CHEAPEST } from './interstellah/planets.js';
import { buildStars, buildPlanet, buildRingPool, setHeroStyleGetter } from './interstellah/scenery.js';
import { JOKES, buildCaseT, poseCaseT } from './interstellah/caset.js';
import { gardenState, treeIcon, treeImage } from './interstellah/garden.js';

const ACC = 0x4ea8ff;
const G = () => window.G;
const L = () => G().level;
const WELL = { r: 3.2, ticks: 240, cost: 30, slow: 0.3, take: 1.6 };
const THRUST = { speed: 16, drain: 28 };

register({ id: 'interstellah', title: 'Interstellah', body: `
  <p><b>Gravity bends time.</b> Blue glow on the ground marks heavy gravity. In there everyone moves slower, <b>you too</b>, but every hit lands up to twice as hard. Far from the mass, enemies move <b>faster</b> than normal.</p>
  <p><b>Home time never slows.</b> Every second you spend near heavy gravity costs years back home, where your garden tree grows, blooms and grows old. Watch it in the top right.</p>
  <p><b>Star map:</b> visit the three planets in any order, then the Horizon. Every trip costs years too, and the nearest hop is not always the cheapest route. Fewer years means a greener garden and a better grade. Arriving late is never a disaster: someone kept the tree alive.</p>
  <p>Each wave start is a checkpoint. Going down sends you back to it (and costs one home year).</p>` });
register({ id: 'interstellah-time', title: 'TIME in Interstellah', body: `
  <p><b>Tap TIME</b>: drop a <b>gravity well</b> in front of you for 4 seconds (costs a third of the meter). Enemies inside crawl at a third of their speed and take 60% more damage. It also slows the giant wave on Tidewell.</p>
  <p><b>Hold TIME</b>: <b>thruster burst</b>. You dash and run at normal time even inside heavy gravity while the meter drains. Use it to escape a pull, or to spend fewer home years.</p>
  <p><b>CASE-T</b>, your box-shaped robot buddy with a T-shaped visor, fights beside you and cannot be hurt. Its jokes follow the <b>Robot humor</b> slider in Settings (0 = quiet). In 2-player, the second player takes its place.</p>` });

const STEPS = [
  { prompt: 'Blue glow means heavy gravity. In there everyone moves slower, you too, but your hits land harder. Walk into the blue ring.', done: () => L().heroTs < 0.8 },
  { prompt: 'Home time never slows. Every second near heavy gravity costs years at home. Your garden tree and the years counter are top right.', done: () => L().years > 0.25 },
  { when: st => st.near, prompt: 'CASE-T, your box robot, fights at your side. Land 3 hits with {LIGHT}. (Its jokes: Robot humor in Settings.)', highlight: 'light', done: (st, c) => (c.heroHit || 0) >= 3 },
  { when: st => st.meter >= 30, prompt: 'Tap {TIME} to drop a gravity well. Enemies inside crawl, and your hits on them land harder.', highlight: 'time', done: 'well' },
  { prompt: 'Hold {TIME} for a thruster burst: a dash, and normal time for you even in heavy gravity.', highlight: 'time', done: 'thrust' },
  { prompt: 'Clear the deck, then pick a planet on the star map. Every trip costs home years. Can you find the cheapest route?', done: 'mapPick' },
];

const GRADE_BONUS = { S: 500, A: 350, B: 200, C: 100, D: 0 };

export class Interstellah extends Level {
  constructor() {
    super(); this.id = 'interstellah'; this.accent = ACC; this.guideSteps = STEPS; this.guideKey = 'interstellah';
    this.arena = { half: PLANETS.deck.half, boxes: PLANETS.deck.boxes };
    this.years = 0; this.travelYears = 0; this.deaths = 0; this.dmgTaken = 0; this.combo = 0; this.comboT = 0; this.maxCombo = 0;
    this.route = ['deck']; this.visited = []; this.phase = 'planet'; this.pid = 'deck'; this.wave = 0; this.heroTs = 1;
    this.wells = []; this.pulses = []; this.hazard = { on: false, x: 0, wait: 0 }; this.bf = null; this.clearT = 0; this.waveDelay = 0;
    this.quipText = ''; this.quipUntil = 0; this.lastQuip = 0; this.jokeOrder = []; this.mapOpen = false; this.result = null;
  }
  hudText(w) {
    const P = PLANETS[this.pid];
    if (this.bf && this.phase === 'planet') { const b = w.get(this.bf.id); return `The Horizon · ${b ? Math.ceil(b.hp / b.maxHp * 100) : 0}%`; }
    if (this.phase !== 'planet') return P.short;
    return P.waves.length > 1 ? `${P.short} · wave ${this.wave + 1}/${P.waves.length} · {n} left` : `${P.short} · {n} left`;
  }

  async init(ctx) {
    this.ctx = ctx;
    const { view } = ctx, S = view.scene;
    view.setLevelLook({ fog: PLANETS.deck.fog, fogDensity: 0.03, bg: PLANETS.deck.bg, accent: ACC, enemyRim: 0xcfd8e6 });
    setHeroStyleGetter(() => ctx.view.heroOutfit);
    this.stars = buildStars(S);
    this.vis = {};
    for (const id in PLANETS) { this.vis[id] = buildPlanet(id, PLANETS[id]); S.add(this.vis[id].group); }
    this.wellPool = buildRingPool(S, 4, ACC);
    this.pulsePool = buildRingPool(S, 3, 0xe9f3ff);
    this.caseMesh = buildCaseT(); this.caseMesh.root.visible = false; S.add(this.caseMesh.root);
    this.clock = 0;
  }

  start(world) {
    const P = PLANETS.deck;
    const hero = world.spawnHero(P.spawn[0], P.spawn[1]);
    hero.facing = 0; hero.ext.look = { outfit: 'is_astro' };
    this.heroId = hero.id;
    if (this.ctx.players() <= 1) {
      const b = world.add({ kind: 'buddy', arch: 'caset', team: 0, x: P.spawn[0] + 1.6, z: P.spawn[1] - 0.4, hp: 999, maxHp: 999, radius: 0.45, speed: 5.8, ext: { noHit: true, hidden: true, cd: 0 } });
      this.buddyId = b.id; this.caseMesh.root.visible = true;
    }
    this.landOn(world, 'deck', true);
    return hero;
  }

  // ---------- planets ----------
  landOn(world, id, first = false) {
    const P = PLANETS[id], ctx = this.ctx;
    this.pid = id; this.phase = 'planet'; this.wells = []; this.pulses = []; this.bf = null; this.clearT = 0; this.waveDelay = 0;
    this.hazard = { on: false, x: -P.half - 8, wait: 720 };
    world.ents = world.ents.filter(e => e.kind === 'hero' || e.kind === 'buddy');
    world.tokens = AI.tokens; world.arena.half = P.half; world.arena.boxes = P.boxes;
    for (const h of world.heroes()) { Object.assign(h, { x: P.spawn[0] + h.player * 1.2, z: P.spawn[1], y: 0, vx: 0, vy: 0, vz: 0, hp: h.maxHp, meter: HERO.timeMax, state: 'idle', stateT: 0, atk: null, ground: true, facing: 0, hitstop: 0 }); h.ext.thrust = false; }
    const b = this.buddyId && world.get(this.buddyId);
    if (b) Object.assign(b, { x: P.spawn[0] + 1.6, z: P.spawn[1] - 0.4, vx: 0, vz: 0, state: 'idle', stateT: 0, atk: null });
    world.time.reset();
    for (const k in this.vis) this.vis[k].group.visible = k === id;
    const S = ctx.view.scene; S.background.setHex(P.bg); S.fog.color.setHex(P.fog); S.fog.density = (id === 'ice' ? 0.022 : 0.03) * (settings().calm ? 0.6 : 1);
    ctx.cam.half = P.half;
    if (!first) { const h = world.heroes()[0]; ctx.cam.snapBehind(h, 0); G().prev = new Map(); }
    if (P.boss) {
      const boss = this.mk(world, 'is_horizon', 0, 2.5); boss.ext.boss = true; boss.facing = Math.PI;
      this.bf = { id: boss.id, next: 600, inhaleT: 0, spawnT: 360, phase2: false, startYears: this.years, blocked: false };
      ctx.hud.toast('The Horizon awaits', 2.5);
    } else if (!first) ctx.hud.toast(`Landed: ${P.name}`, 2.2);
    this.spawnWave(world, 0);
    if (!first) this.quip(0.8);
  }

  mk(world, arch, x, z) { const e = world.spawnEnemy(arch, x, z); e.ext.look = LOOK[arch] || null; return e; }

  spawnWave(world, n) {
    const P = PLANETS[this.pid]; this.wave = n;
    for (const arch of P.waves[n]) {
      const a = rnd(world) * Math.PI - Math.PI / 2, r = rndRange(world, 6, P.half - 3);
      this.mk(world, arch, Math.sin(a) * r, Math.min(P.half - 1, 3 + Math.abs(Math.cos(a)) * r * 0.6));
    }
    this.saveCheckpoint(world, P.boss ? 'Checkpoint' : n === 0 ? (this.pid === 'deck' ? 'Training drones!' : `Checkpoint: ${P.name}`) : `Checkpoint: wave ${n + 1}`);
    this.ctx?.events.emit('wave', n);
  }

  saveCheckpoint(world, label) {
    super.saveCheckpoint(world, label);
    this.cpx = { years: this.years, wave: this.wave, bf: this.bf && { ...this.bf }, pid: this.pid };
  }
  onDeath(world) {
    if (this.phase !== 'planet' || !this.checkpoint || this.cpx?.pid !== this.pid) return;
    super.onDeath(world);
    this.cpx.years += 1; this.years = this.cpx.years; this.deaths++; this.wave = this.cpx.wave; this.bf = this.cpx.bf && { ...this.cpx.bf };
    this.wells = []; this.pulses = []; this.hazard = { on: false, x: -PLANETS[this.pid].half - 8, wait: 600 }; this.waveDelay = 0; this.combo = 0;
    for (const h of world.heroes()) h.ext.thrust = false;
    this.ctx.hud.toast('Checkpoint. +1 home year', 1.8);
  }

  // ---------- TIME ----------
  onTimeTap(world, hero) {
    if (this.phase !== 'planet') return;
    if (hero.meter < WELL.cost) { this.ctx?.hud.toast('Not enough TIME'); return; }
    hero.meter -= WELL.cost;
    const x = hero.x + Math.sin(hero.facing) * 1.6, z = hero.z + Math.cos(hero.facing) * 1.6;
    this.wells.push({ x, z, r: WELL.r, t: WELL.ticks });
    if (this.wells.length > 3) this.wells.shift();
    this.ctx?.events.emit('well');
    this.ctx?.fx?.burst(x, 0.4, z, 18, ACC, 4);
    if (Math.random() < 0.3) this.quip(0.6);
  }
  onTimeHold(world, hero, holdT, cmd) {
    if (this.phase !== 'planet') return;
    hero.ext.holdTick = world.tick;
    if (hero.ext.thrust || hero.meter < 8 || hero.state === 'dead' || hero.state === 'knockdown' || hero.state === 'getup') return;
    hero.ext.thrust = true;
    let dx, dz; const m = cmd ? Math.hypot(cmd.mx, cmd.mz) : 0;
    if (m > 0.3) { dx = cmd.mx / m; dz = cmd.mz / m; }
    else { // away from the heaviest nearby mass
      const P = PLANETS[this.pid]; let best = null, bd = 1e9;
      for (const ms of P.masses) { const d = Math.hypot(hero.x - ms.x, hero.z - ms.z) / ms.r; if (d < bd) { bd = d; best = ms; } }
      dx = best ? hero.x - best.x : Math.sin(hero.facing); dz = best ? hero.z - best.z : Math.cos(hero.facing);
      const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    }
    Object.assign(hero, { state: 'dodge', stateT: 0, atk: null, facing: Math.atan2(dx, dz), vx: dx * THRUST.speed, vz: dz * THRUST.speed });
    this.ctx?.events.emit('thrust');
  }
  onTimeRelease() {}

  inWell(e) { for (const w of this.wells) if (Math.hypot(e.x - w.x, e.z - w.z) < w.r) return true; return false; }

  // ---------- per tick ----------
  tick(world) {
    const P = PLANETS[this.pid], hero = world.heroes()[0];
    if (!hero) return;
    for (const h of world.heroes()) {
      if (h.ext.thrust) {
        if (h.ext.holdTick !== world.tick || h.meter <= 0) h.ext.thrust = false;
        else h.meter = Math.max(0, h.meter - THRUST.drain * DT);
      } else h.meter = Math.min(HERO.timeMax, h.meter + HERO.timeRegen * DT);
    }
    if (this.phase !== 'planet') return;
    for (const w of this.wells) w.t--;
    this.wells = this.wells.filter(w => w.t > 0);
    const bossGrow = this.bf ? Math.min(1.5, 1 + (this.years - this.bf.startYears) * 0.04) : 1;
    // gravity field -> per-entity time and damage
    for (const e of world.ents) {
      if (!e.alive) continue;
      const f = fieldAt(P, e.x, e.z); e.ext.f = f;
      if (e.kind === 'hero') { e.timeScale = e.ext.thrust ? 1 : Math.min(1, f); e.ext.dmgMul = Math.min(2, Math.max(1, 1 / f)); }
      else if (e.kind === 'buddy') { e.timeScale = Math.min(1, f); e.ext.dmgMul = 0.5 * Math.min(2, Math.max(1, 1 / f)); }
      else if (e.kind === 'enemy') {
        const w = this.inWell(e);
        e.timeScale = f * (w ? WELL.slow : 1);
        e.ext.dmgMul = e.ext.boss ? Math.min(1.5, 1 / f) * bossGrow : Math.min(2, Math.max(0.7, 1 / f));
        e.ext.takeMul = w ? WELL.take : 1;
      }
    }
    this.heroTs = hero.timeScale;
    // pull toward the mass (Brinkmoor, the Horizon)
    if (P.pull) {
      const v = P.pull.v * (this.bf?.inhaleT > 0 ? 4.5 : 1);
      for (const h of world.heroes()) {
        if (h.ext.thrust || h.state === 'dead') continue;
        const dx = P.pull.x - h.x, dz = P.pull.z - h.z, d = Math.hypot(dx, dz);
        if (d > 2.2) { h.x += dx / d * v * DT; h.z += dz / d * v * DT; }
      }
    }
    // home years: real seconds divided by the hero's local time rate
    if (hero.hp > 0 && this.clearT === 0) this.years += DT * P.rate / Math.max(0.2, this.heroTs);
    if (this.bf) this.bossTick(world);
    this.buddyTick(world, hero);
    // boss super armor: remember its state so a hit can't interrupt it (see afterTick)
    const boss = this.bf && world.get(this.bf.id);
    this.bossPre = boss && boss.state !== 'dead' ? { state: boss.state, stateT: boss.stateT, atk: boss.atk, hit: boss.hit.slice(), facing: boss.facing } : null;
  }

  buddyTick(world, hero) {
    const b = this.buddyId && world.get(this.buddyId); if (!b) return;
    const cmd = this.bcmd || (this.bcmd = { mx: 0, mz: 0, btn: 0, pressed: 0, released: 0 });
    cmd.mx = 0; cmd.mz = 0; cmd.pressed = 0;
    const k = world.time.k(b);
    b.ext.cd = (b.ext.cd || 0) - k;
    let t = null, td = 1e9;
    for (const e of world.enemies()) { if (e.state === 'dead') continue; const d = Math.hypot(e.x - b.x, e.z - b.z); if (d < td) { td = d; t = e; } }
    if (t && td < 16) {
      const dx = (t.x - b.x) / td, dz = (t.z - b.z) / td, reach = 1.2 + t.radius;
      if (td > reach) { cmd.mx = dx; cmd.mz = dz; }
      else {
        cmd.mx = dx * 0.35; cmd.mz = dz * 0.35;
        if (b.state === 'attack' && b.atk !== 'light3') cmd.pressed = BTN.LIGHT;
        else if ((b.state === 'idle' || b.state === 'move') && b.ext.cd <= 0) cmd.pressed = BTN.LIGHT;
      }
      if (b.atk === 'light3' && b.state === 'attack') b.ext.cd = 55;
    } else {
      const tx = hero.x + Math.cos(hero.facing) * 1.8, tz = hero.z - Math.sin(hero.facing) * 1.8, d = Math.hypot(tx - b.x, tz - b.z);
      if (d > 0.8) { cmd.mx = (tx - b.x) / d * Math.min(1, d / 2); cmd.mz = (tz - b.z) / d * Math.min(1, d / 2); }
    }
    tickFighter(world, b, cmd);
  }

  bossTick(world) {
    const bf = this.bf, boss = world.get(bf.id);
    if (!boss || boss.state === 'dead') return;
    const k = world.time.k(boss);
    // throws scouts at you
    bf.spawnT -= k;
    const scouts = world.enemies().filter(e => !e.ext.boss && e.state !== 'dead').length;
    if (bf.spawnT <= 0) {
      bf.spawnT = bf.phase2 ? 300 : 420;
      for (let i = 0; i < (bf.phase2 ? 3 : 2) && scouts + i < (bf.phase2 ? 4 : 3); i++) { const a = rnd(world) * Math.PI * 2; this.mk(world, 'is_scout', Math.sin(a) * 12, Math.cos(a) * 12); }
    }
    // inhale: strong pull for 3 s, then a gravity pulse ring rolls outward (jump or dodge it)
    if (bf.inhaleT > 0) {
      if (--bf.inhaleT === 0) { this.pulses.push({ x: boss.x, z: boss.z, r: 1.5 }); this.ctx?.hud.toast('Pulse! Jump the ring!', 1.2); }
    } else if (--bf.next <= 0) {
      bf.inhaleT = 180; bf.next = bf.phase2 ? 520 : 700;
      this.ctx?.hud.toast('It inhales! Hold TIME!', 1.8);
    }
  }

  // ---------- after the world step ----------
  afterTick(world, events) {
    const P = PLANETS[this.pid];
    if (this.phase === 'cleared') {
      if (++this.clearT === 110) { if (this.pid === 'horizon') this.goHome(); else this.openMap(); }
      return;
    }
    if (this.phase !== 'planet') return;
    const hero = world.heroes()[0];
    for (const ev of events) {
      if (ev.type === 'hit') {
        if (ev.t === this.heroId) { this.dmgTaken += ev.dmg; this.combo = 0; if (ev.dmg >= 12 && Math.random() < 0.4) this.quip(0.5); }
        if (ev.a === this.heroId) { this.combo++; this.comboT = 150; this.maxCombo = Math.max(this.maxCombo, this.combo); this.ctx?.events.emit('heroHit'); }
      }
      if (this.bf && ((ev.type === 'guard' && ev.id === this.heroId) || (ev.type === 'parry' && ev.a === this.heroId))) this.bf.blocked = true;
      if (ev.type === 'ko') {
        const e = world.get(ev.id);
        if (e?.arch === 'is_shell') for (const s of [-1, 1]) { const sh = this.mk(world, 'is_shard', e.x + s * 0.7, e.z); sh.vx = s * 4; }
        if (e?.ext.boss) this.bossDown(world, e);
      }
    }
    if (this.comboT > 0 && --this.comboT === 0) this.combo = 0;
    if (P.hazard === 'wave') this.waveHazard(world, P, hero);
    if (this.pulses.length) this.pulseTick(world);
    if (this.bf && this.phase === 'planet') {
      const boss = world.get(this.bf.id);
      if (boss && boss.state !== 'dead') {
        const pre = this.bossPre;
        if (pre && (boss.state === 'hitstun' || boss.state === 'knockdown')) {
          Object.assign(boss, pre.state === 'attack' ? { state: 'attack', stateT: pre.stateT + 1, atk: pre.atk, hit: pre.hit, facing: pre.facing } : { state: 'idle', stateT: 0, atk: null });
          boss.vx = boss.vy = boss.vz = 0; boss.y = 0; boss.ground = true;
        }
        const d = Math.hypot(boss.x, boss.z); if (d > 3) { boss.x *= 3 / d; boss.z *= 3 / d; }
        if (!this.bf.phase2 && boss.hp < boss.maxHp * 0.5) {
          this.bf.phase2 = true; this.bf.spawnT = 0; this.bf.next = 200;
          this.saveCheckpoint(world, 'Horizon cracking!');
          this.quip(1);
        }
      }
    }
    if (P.tophat && !this.tophatGot && hero && Math.hypot(hero.x - P.tophat[0], hero.z - P.tophat[1]) < 1.3) {
      this.tophatGot = true; flag('tophat', true);
      this.ctx?.hud.toast('Found a top hat!', 2.4);
      if (this.vis[this.pid].tophat) this.vis[this.pid].tophat.visible = false;
    }
    if (this.phase !== 'planet' || this.bf) return;
    if (world.enemies().every(e => e.state === 'dead')) {
      if (this.wave + 1 < P.waves.length) {
        if (++this.waveDelay === 1) { this.ctx?.hud.toast('Wave clear!'); this.quip(0.5); }
        if (this.waveDelay > 90) { this.waveDelay = 0; this.spawnWave(world, this.wave + 1); }
      } else {
        this.phase = 'cleared'; this.clearT = 0;
        this.ctx?.hud.toast(this.pid === 'deck' ? 'Deck clear!' : `Got ${P.part}!`, 2);
        this.ctx?.events.emit('cleared'); this.quip(0.7);
      }
    }
  }

  // a knockdown "hit" from a level hazard (wave, pulse)
  hazardHit(world, e, dmg, nx, nz) {
    if (e.state === 'dead' || isInvuln(e) || e.ext.noHit || e.y > 0.45) return;
    const d = dmg * (e.ext.takeMul || 1);
    e.hp = Math.max(0, e.hp - d);
    Object.assign(e, { atk: null, state: e.hp <= 0 ? 'dead' : 'knockdown', stateT: 0, vx: nx * 7, vz: nz * 7, vy: 5, ground: false, stun: 30 });
    if (e.token) { e.token = false; world.tokens++; }
    world.events.push({ type: 'hit', a: -1, t: e.id, dmg: d, heavy: true, ko: e.hp <= 0, x: e.x, y: e.y + 1.1, z: e.z });
    if (e.kind === 'hero') { this.dmgTaken += d; this.combo = 0; }
    if (e.hp <= 0) world.events.push({ type: e.kind === 'hero' ? 'heroDown' : 'ko', id: e.id });
  }

  waveHazard(world, P, hero) {
    const H = this.hazard;
    if (!H.on) {
      H.wait--;
      if (H.wait === 200) this.ctx?.hud.toast('Giant wave! Jump or dodge!', 2.2);
      if (H.wait <= 0) { H.on = true; H.x = -P.half - 8; }
      return;
    }
    let sp = 8 * fieldAt(P, H.x, hero ? hero.z : 0);
    if (hero && this.wells.some(w => Math.abs(w.x - H.x) < w.r && Math.abs(w.z - hero.z) < w.r)) sp *= 0.25;
    const prev = H.x; H.x += sp * DT;
    for (const e of world.ents) if (e.alive && (e.kind === 'hero' || e.kind === 'enemy') && prev < e.x && H.x >= e.x) this.hazardHit(world, e, e.kind === 'hero' ? 9 : 14, 1, 0);
    if (H.x > P.half + 8) { H.on = false; H.wait = 1320; }
  }

  pulseTick(world) {
    for (const p of this.pulses) {
      const r0 = p.r; p.r += 7 * DT;
      for (const h of world.heroes()) { const d = Math.hypot(h.x - p.x, h.z - p.z); if (d > r0 && d <= p.r) this.hazardHit(world, h, 10, (h.x - p.x) / d, (h.z - p.z) / d); }
    }
    this.pulses = this.pulses.filter(p => p.r < 16);
  }

  bossDown(world, boss) {
    const hero = world.heroes()[0], s = load();
    const ratio = hero ? hero.hp / hero.maxHp : 0;
    if (ratio >= 0.35 && ratio <= 0.65) s.flags.boss50 = true;
    if (!this.bf.blocked) s.flags.bossNoBlock = true;
    save();
    for (const e of world.enemies()) if (e.state !== 'dead') Object.assign(e, { hp: 0, state: 'dead', stateT: 0, vy: 4, ground: false, atk: null });
    this.pulses = []; this.wells = [];
    this.bf.inhaleT = 0;
    this.phase = 'cleared'; this.clearT = 0;
    this.ctx?.hud.toast('The Horizon falls silent', 2.6);
    this.quip(1);
  }

  // ---------- star map ----------
  options() { const left = PLANET_IDS.filter(p => !this.visited.includes(p)); return left.length ? left : ['horizon']; }
  openMap() {
    this.phase = 'map'; this.mapOpen = true;
    const ctx = this.ctx, at = this.pid, opts = this.options(), gs = gardenState(this.years);
    const line = (a, b, style) => `<line x1="${NODES[a].x}" y1="${NODES[a].y}" x2="${NODES[b].x}" y2="${NODES[b].y}" ${style}/>`;
    let svg = '';
    const ids = ['deck', ...PLANET_IDS, 'horizon'];
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (leg(ids[i], ids[j])) svg += line(ids[i], ids[j], 'stroke="#2a3a55" stroke-width="1"');
    for (let i = 1; i < this.route.length; i++) svg += line(this.route[i - 1], this.route[i], 'stroke="#4ea8ff" stroke-width="3"');
    for (const o of opts) {
      svg += line(at, o, 'stroke="#e9f3ff" stroke-width="1.5" stroke-dasharray="5 4"');
      const mx = (NODES[at].x + NODES[o].x) / 2, my = (NODES[at].y + NODES[o].y) / 2;
      svg += `<text x="${mx}" y="${my - 4}" fill="#e9f3ff" font-size="11" text-anchor="middle" font-family="monospace">${leg(at, o)} yrs</text>`;
    }
    const col = { deck: '#9aa0ad', tide: '#5d9cc6', ice: '#e6eef6', brink: '#8a6a44', horizon: '#000' };
    for (const id of ids) {
      const n = NODES[id], done = this.route.includes(id);
      svg += `<circle cx="${n.x}" cy="${n.y}" r="${id === 'horizon' ? 13 : 9}" fill="${col[id]}" stroke="${id === at || done ? '#4ea8ff' : '#e9f3ff'}" stroke-width="${id === at ? 4 : 1.5}"/>`;
      svg += `<text x="${n.x}" y="${n.y + (id === 'horizon' ? 28 : 22)}" fill="#cfd8e6" font-size="11" text-anchor="middle" font-family="monospace">${n.name}${done && id !== 'deck' ? ' ✓' : ''}</text>`;
    }
    svg += `<circle cx="${NODES.home.x}" cy="${NODES.home.y}" r="8" fill="#f2c38a"/><text x="${NODES.home.x + 14}" y="${NODES.home.y + 4}" fill="#f2c38a" font-size="11" font-family="monospace">Home</text>`;
    const btn = id => {
      const P = PLANETS[id], rate = (60 * P.rate / P.masses.reduce((m, x) => Math.min(m, x.min), 1)).toFixed(0);
      return `<button class="btn" data-is="${id}" style="white-space:normal;line-height:1.25">${P.name} <small style="display:block;font:500 12px monospace;text-transform:none;letter-spacing:0;color:#9fd2ff">Trip: ${leg(at, id)} yrs · 1 min near its mass ≈ ${rate} yrs home</small><small style="display:block;font:400 12px sans-serif;text-transform:none;letter-spacing:0;color:#bbb">${P.desc}</small></button>`;
    };
    const html = `<div class="ui-panel" style="width:min(100%,680px);max-height:96vh;overflow:auto;border-color:#4ea8ff">
      <h2>Star map</h2>
      <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start">
        <svg viewBox="0 0 320 240" style="flex:1 1 240px;max-width:360px;background:#05070c;border:1px solid #4ea8ff">${svg}</svg>
        <div style="flex:1 1 170px;display:grid;gap:6px"><img src="${treeImage(this.years, 300, 200)}" alt="The garden tree at home" style="width:100%;border:2px solid #c9a46a">
          <p style="color:#f2c38a">Home: <b>${this.years.toFixed(1)} years</b> since you left. ${gs.name}.</p></div>
      </div>
      <p>${opts[0] === 'horizon' ? 'All three parts aboard. One stop left.' : 'Pick your next stop. Trips cost home years, and so does every second near heavy gravity. Nearest first is not always cheapest.'}</p>
      ${opts.map(btn).join('')}
      <p style="font:500 12px monospace;color:#9aa0ad">Route so far: ${this.route.map(r => NODES[r].name).join(' → ')} · travel so far ${this.travelYears} yrs</p></div>`;
    ctx.pauseFor(html, () => { document.querySelectorAll('#ui [data-is]').forEach(b => { b.onclick = () => this.choose(b.dataset.is); }); });
  }
  choose(id) {
    if (this.phase !== 'map' || !this.options().includes(id)) return false;
    const c = leg(this.pid, id);
    this.years += c; this.travelYears += c; this.route.push(id);
    if (PLANET_IDS.includes(id)) this.visited.push(id);
    this.mapOpen = false;
    this.ctx.resume();
    this.landOn(this.ctx.world, id);
    this.ctx.events.emit('mapPick');
    return true;
  }

  // ---------- ending ----------
  goHome() {
    this.years += HOME_LEG; this.travelYears += HOME_LEG; this.route.push('home');
    this.phase = 'ending';
    const gs = gardenState(this.years), y = this.years.toFixed(1);
    const warm = this.years < 38 ? 'You are home fast. The garden is green, and the tree is the first thing you see over the fence.'
      : this.years < 60 ? 'You are home. Longer than you hoped, but the gate still opens, and the tree has grown into the whole garden.'
      : 'You are home, very late. The tree is old now, but someone kept it alive the whole time, and they are waving from the bench.';
    const html = `<div class="ui-panel" style="width:min(100%,560px);max-height:96vh;overflow:auto;background:#24170c;border-color:#f2c38a">
      <h2 style="color:#f2c38a">Home</h2>
      <img src="${treeImage(this.years, 480, 300)}" alt="The garden tree" style="width:100%;border:2px solid #c9a46a">
      <p><b>${y} years</b> passed at home while you were away.</p>
      <p>${gs.text}</p><p>${warm}</p>
      <p style="color:#9fd2ff">CASE-T: "${this.years < 38 ? 'Told you trees are patient. I was mostly sure.' : 'It waited for us. That is not a joke. That is a good thing.'}"</p>
      <button class="btn primary" data-is="finish">Finish</button></div>`;
    this.ctx.pauseFor(html, () => { const b = document.querySelector('#ui [data-is=finish]'); if (b) b.onclick = () => this.finishEnding(); });
  }
  gradeOf() {
    const pts = this.years + this.dmgTaken / 20 + this.deaths;
    return pts <= 30 ? 'S' : pts <= 42 ? 'A' : pts <= 56 ? 'B' : pts <= 75 ? 'C' : 'D';
  }
  finishEnding() {
    if (this.phase !== 'ending' || this.result) return null;
    const s = load(), grade = this.gradeOf(), gs = gardenState(this.years);
    const prevBest = s.levels.interstellah?.best;
    if (grade === 'S' && prevBest !== 'S') s.stats.sGrades = (s.stats.sGrades || 0) + 1;
    s.stats.maxCombo = Math.max(s.stats.maxCombo || 0, this.maxCombo);
    save();
    const order = this.route.filter(r => PLANET_IDS.includes(r));
    const cheapest = order.join() === CHEAPEST.order.join();
    this.result = {
      title: 'Interstellah complete', grade, levelDone: true, tickets: 1500 + GRADE_BONUS[grade],
      lines: [
        `<img src="${treeImage(this.years, 360, 200)}" alt="" style="width:100%;max-width:360px;border:2px solid #c9a46a">`,
        `Years away from home: <b>${this.years.toFixed(1)}</b>. Garden: <b>${gs.name}</b>.`,
        `Route: ${this.route.map(r => NODES[r].name).join(' → ')} (${this.travelYears} yrs of travel${cheapest ? ', the cheapest route!' : `; the cheapest route costs ${CHEAPEST.cost + HOME_LEG}`}).`,
        `Damage taken: ${Math.round(this.dmgTaken)} · Best combo: ${this.maxCombo} · Retries: ${this.deaths}${this.tophatGot ? ' · Found the top hat' : ''}`,
      ],
    };
    this.ctx.complete(this.result);
    return this.result;
  }

  // ---------- CASE-T jokes ----------
  quip(chance = 0.5) {
    if (!this.buddyId) return;
    const h = settings().humor ?? 60, now = performance.now();
    if (h <= 0 || now - this.lastQuip < 7000 || Math.random() > chance * h / 100) return;
    if (!this.jokeOrder.length) this.jokeOrder = JOKES.map((_, i) => i).sort(() => Math.random() - 0.5);
    this.quipText = JOKES[this.jokeOrder.pop()]; this.quipUntil = now + 5500; this.lastQuip = now;
  }

  // ---------- render ----------
  render(dt, alpha, ctx) {
    const w = ctx.world, V = this.vis[this.pid];
    this.clock += dt;
    this.stars.rotation.y += dt * 0.004;
    for (const r of V.rings) { const ph = (this.clock * 0.3 + r.userData.k / 3) % 1, rad = Math.max(0.05, r.userData.m.r * (1 - ph)); r.scale.set(rad, 1, rad); r.material.opacity = 0.55 * ph; }
    for (const d of V.spin) d.rotation.z += dt * 0.05;
    if (V.wave) { V.wave.visible = this.hazard.on; V.wave.position.x = this.hazard.x; }
    if (V.tophat && V.tophat.visible) { V.tophat.rotation.y += dt; V.tophat.position.y = 0.1 + Math.sin(this.clock * 2) * 0.08; }
    this.wellPool.forEach((p, i) => {
      const wl = this.phase === 'planet' && this.wells[i];
      p.g.visible = !!wl; if (!wl) return;
      const life = wl.t / WELL.ticks, pulse = 1 + Math.sin(this.clock * 6) * 0.03;
      p.g.position.set(wl.x, 0, wl.z); p.g.scale.setScalar(wl.r * pulse); p.ring.material.opacity = 0.9 * Math.min(1, life * 3); p.disc.material.opacity = 0.22 * Math.min(1, life * 3);
    });
    const boss = this.bf && w.get(this.bf.id);
    const pulses = this.phase === 'planet' ? this.pulses.slice() : [];
    if (boss && this.bf.inhaleT > 0) pulses.push({ x: boss.x, z: boss.z, r: 1 + 13 * (this.bf.inhaleT / 180) });
    this.pulsePool.forEach((p, i) => { const q = pulses[i]; p.g.visible = !!q; if (q) { p.g.position.set(q.x, 0, q.z); p.g.scale.setScalar(q.r); p.disc.material.opacity = 0.05; } });
    const b = this.buddyId && w.get(this.buddyId);
    if (b) {
      const o = G().prev.get(b.id) || b, a = Math.min(1, alpha);
      poseCaseT(this.caseMesh, b, dt, o.x + (b.x - o.x) * a, o.y + (b.y - o.y) * a, o.z + (b.z - o.z) * a, b.facing);
    }
    const hero = w.heroes()[0];
    if (hero?.ext.thrust && ctx.fx && !G().paused) ctx.fx.burst(hero.x, hero.y + 0.6, hero.z, 2, ACC, 2);
    // ambient jokes
    if (this.phase === 'planet' && !G().paused && performance.now() - this.lastQuip > 22000) { this.lastQuip = performance.now() - 15000; this.quip(0.6); }
    // HUD: home years + tree icon + local time rate + CASE-T bubble
    const gs = gardenState(this.years), quip = performance.now() < this.quipUntil;
    ctx.hud.setExtra(`<div class="pill" style="display:flex;gap:8px;align-items:center;border-color:#f2c38a"><img src="${treeIcon(this.years)}" alt="" width="30" height="30"><span>Home <b>${this.years.toFixed(1)}</b> yrs<br><small style="color:#f2c38a">${gs.name}</small></span></div>`
      + (this.phase === 'planet' ? `<div class="pill" style="border-color:#4ea8ff">Time here ×${this.heroTs.toFixed(2)}${hero?.ext.thrust ? ' · THRUST' : ''}</div>` : '')
      + (quip ? `<div class="pill" style="border-color:#4ea8ff;max-width:260px;white-space:normal;text-align:left;font:500 12px/1.35 sans-serif">CASE-T: ${this.quipText}</div>` : ''));
  }

  debugState() {
    const w = this.ctx?.world;
    return {
      phase: this.phase, planet: this.pid, wave: this.wave, years: +this.years.toFixed(2), travelYears: this.travelYears, route: this.route.slice(),
      visited: this.visited.slice(), options: this.phase === 'map' ? this.options() : [], mapOpen: this.mapOpen, heroTs: +this.heroTs.toFixed(3),
      wells: this.wells.length, hazard: { ...this.hazard }, boss: this.bf ? { ...this.bf, hp: w?.get(this.bf.id)?.hp } : null,
      garden: gardenState(this.years).key, cheapest: CHEAPEST.order, cheapestCost: CHEAPEST.cost, routes: ROUTES.map(r => r.order.join('>') + ':' + r.cost),
      dmgTaken: Math.round(this.dmgTaken), deaths: this.deaths, maxCombo: this.maxCombo, tophat: !!this.tophatGot, buddy: this.buddyId || null, result: this.result,
    };
  }
  dispose() { this.wells = []; this.pulses = []; }
}
