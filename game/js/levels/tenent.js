// TENENT: fight the whole strip forward (recorded), beat The Palindrome, step through the turnstile,
// then fight the whole strip again backwards with flipped controls beside your red forward ghost.
// TIME tap = 1 s self-rewind. TIME hold = flip one nearby enemy: it un-does its own recent moves.
import * as THREE from 'three';
import { Level } from './level.js';
import { HERO, DT, ATTACKS, ARCH } from '../config.js';
import { rndRange } from '../rng.js';
import { register } from '../ui/help.js';
import { Recorder, STATES } from '../time/ghost.js';
import { startAttack } from '../sim/fighter.js';
import { OUTFITS } from '../render/puppet.js';
import { settings } from '../save.js';
import { buildTenentWorld } from './tenent/world.js';

export const RED = 0xe23b2e, BLUE = 0x5fb2ff;
const HALF = 44;
const START_Z = -40, FINISH_Z = -38;
// Stage zones along z. Gates sit between them.
export const STAGES = [
  { name: 'Freeport', z0: -44, z1: -14, trigger: -35 },
  { name: 'Turbine Sea', z0: -14, z1: 10, trigger: -11 },
  { name: 'Two-Way Highway', z0: 10, z1: 28, trigger: 13 },
];
export const GATES = [-14, 10, 28];
const BOSS_TRIGGER = 31;
// breakable crates [x, z, hx, hz, height, isCar]
export const CRATES = [
  [-4, -30, 1.0, 0.8, 1.3], [3.5, -24, 1.2, 0.9, 1.3], [-2, -19, 0.8, 0.8, 1.3], [5, -33, 0.8, 0.8, 1.3],
  [-5.4, -2, 0.9, 0.9, 1.3], [4, -8, 1.0, 0.7, 1.3], [2, 4, 0.8, 0.8, 1.3],
  [-4, 16, 1.0, 2.0, 1.2, 1], [4.5, 22, 1.0, 2.0, 1.2, 1], [0, 12.5, 0.8, 0.8, 1.3],
];
export const TOPHAT = { x: -7.2, z: -2 };
const WAVES = [
  [['runner', 'runner', 'runner'], ['runner', 'runner', 'brute', 'runner']],
  [['runner', 'brute', 'runner', 'runner'], ['brute', 'runner', 'runner', 'brute', 'runner']],
  [['runner', 'runner', 'runner', 'brute', 'brute'], ['runner', 'runner', 'runner', 'runner', 'brute', 'brute']],
];
const BOSS_PATTERN = ['tn_slam', 'tn_sweep', 'tn_slam', 'tn_slam', 'tn_sweep'];
const PINCER_WINDOW = 30, PINCER_DMG = 24;
const FLIP_MIN = 30, FLIP_HISTORY = 180;
const NOCMD = () => ({ mx: 0, mz: 0, btn: 0, pressed: 0, released: 0 });

// ---- content the engine does not have: boss archetype, boss attacks, boss outfit ----
ATTACKS.tn_sweep = { startup: 34, active: 10, recovery: 30, dmg: 15, kb: 8, hitstop: 7, stun: 26, range: 0, radius: 2.6, lunge: 0, knockdown: true };
ATTACKS.tn_slam = { startup: 40, active: 5, recovery: 36, dmg: 20, kb: 9, hitstop: 9, stun: 30, range: 1.8, radius: 1.5, lunge: 4, knockdown: true, guardBreak: true };
ARCH.tn_boss = { hp: 300, speed: 3.1, radius: 0.8, attack: 'tn_slam', scale: 1.75 };
OUTFITS.tn_pal = (p, rim) => {
  OUTFITS.coat(p);
  const half = new THREE.Mesh(new THREE.CircleGeometry(0.155, 16, -Math.PI / 2, Math.PI), new THREE.MeshBasicMaterial({ color: BLUE }));
  half.position.z = 0.03; p.head.add(half);
  const tie = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.4), new THREE.MeshBasicMaterial({ color: rim }));
  tie.position.set(0, 0.34, 0.035); p.torso.add(tie);
};

const GHOST_MAT = new THREE.MeshBasicMaterial({ color: 0x2a0d0b, transparent: true, opacity: 0.5, depthWrite: false });
const nearestEnemy = (w, h, maxD) => { let b = null, bd = maxD; for (const e of w.enemies()) { if (e.state === 'dead') continue; const d = Math.hypot(e.x - h.x, e.z - h.z); if (d < bd) { bd = d; b = e; } } return b; };
const clone = o => JSON.parse(JSON.stringify(o));

export const TENENT_STEPS = [
  { prompt: 'TENENT. Fight forward with {MOVE}. Every move you make is being recorded.', done: st => st.hero && st.hero.z > -35 },
  { when: st => st.near, prompt: 'Thugs! {LIGHT} three times is a combo. Hits smash crates too.', highlight: 'light', done: 'hit', count: 3 },
  { when: st => st.hero && st.meter >= 30 && st.hero.hp < st.hero.maxHp, prompt: 'Took a hit? Tap {TIME} to rewind yourself 1 second.', highlight: 'time', done: 'rewind' },
  { when: st => st.near && st.meter >= 40, prompt: 'Hold {TIME} near a thug to flip it backwards. It un-does its own moves and cannot hurt you.', highlight: 'time', done: (st, c) => (c.tnFlip || 0) > 0 },
  { when: st => st.level?.st?.pass === 'inv', prompt: 'INVERTED! Controls are flipped: push {MOVE} forward and you walk backwards. Head back to the start.', done: st => (st.level?.invMoved || 0) > 4 },
  { prompt: 'The red ghost is your forward run. Touching it hurts, so fight beside it, not through it.', done: (st, c) => (c.hit || 0) >= 3 || (c.ghostTouch || 0) > 0 },
  { prompt: 'Hit the same thug as your ghost within half a second: a PINCER. Big damage!', done: (st, c) => (c.pincer || 0) > 0 },
  { prompt: 'Un-break everything. Reach the start line.', done: (st, c) => (c.tnDone || 0) > 0 },
];
register({ id: 'tenent', title: 'Tenent', body: `<p>Fight forward through three stages (Freeport, Turbine Sea, Two-Way Highway) and beat <b>The Palindrome</b>. Everything you do is recorded.</p>
  <p>Then the turnstile flips the level: it is <b>inverted</b>. Fight all the way back to the start. Broken crates un-break, new thugs come at you from the way you are heading, and your forward run replays as a <b>red ghost</b>.</p>
  <p><b>Controls flip</b> on the inverted pass: push forward and you walk backwards, away from where the camera looks. Pull back to travel.</p>
  <p><b>Pincer</b>: hit the same enemy as your ghost within half a second for big damage. A sloppy forward run makes a weak ghost. <b>Touching the ghost hurts you.</b></p>
  <p>Every stage start is a checkpoint. Retry as often as you like.</p>` });
register({ id: 'tenent-time', title: 'TIME in Tenent', body: `<p><b>Tap TIME</b>: rewind yourself 1 second. Undo the hit you just took.</p>
  <p><b>Hold TIME</b> near an enemy (needs a third of the meter): that one enemy is flipped. It plays its own last seconds backwards, cannot hurt you, and takes extra damage. Let go to release it.</p>` });

export class Tenent extends Level {
  constructor() {
    super(); this.id = 'tenent'; this.accent = RED;
    this.statics = [];
    this.arena = { half: HALF, boxes: [] };
    this.guideSteps = TENENT_STEPS; this.guideKey = 'tenent';
    this.rt = 0; this.dmgTaken = 0; this.deaths = 0; this.invMoved = 0;
    this.lastHit = new Map(); this.flip = null; this.holdTried = false; this.combo = { n: 0, t: -999 }; this.maxCombo = 0;
  }

  async init(ctx) {
    this.ctx = ctx;
    ctx.view.setLevelLook({ fog: 0x9aa0a8, fogDensity: 0.028, bg: 0xa4a9b0, accent: RED, ghostRim: RED });
    const hat = !!ctx.save().flags.tophat;
    this.gfx = buildTenentWorld(ctx.view.scene, { RED, BLUE, HALF, STAGES, GATES, CRATES, TOPHAT, showHat: !hat });
    this.statics = this.gfx.walls;
    this.st = {
      pass: 'fwd', stage: 0, phase: 'wait', wave: 0, gates: [1, 1, 1], crates: CRATES.map(() => 0),
      kills: [], pincer: 0, bossId: 0, bossHalf: false, bossBlocked: false, turnT: 0, ghostId: 0, hat,
    };
    this.rebuildBoxes();
  }

  start(world) {
    const hero = world.spawnHero(0, START_Z);
    hero.facing = 0;
    this.heroId = hero.id;
    world.recorder = new Recorder(); world.recorder.start(hero.id);
    this.saveCheckpoint(world, 'Tenent: forward');
    return hero;
  }

  // ---------- helpers ----------
  rebuildBoxes() {
    const b = this.arena.boxes; b.length = 0;
    for (const s of this.statics) b.push(s);
    GATES.forEach((z, i) => { if (this.st.gates[i]) b.push({ x: 0, z, hx: 8, hz: 0.35 }); });
    CRATES.forEach((c, i) => { if (!this.st.crates[i]) b.push({ x: c[0], z: c[1], hx: c[2], hz: c[3] }); });
  }
  repuppet(id) { const v = this.ctx.view, p = v.puppets.get(id); if (p) { v.scene.remove(p.root); v.scene.remove(p.shadow); v.puppets.delete(id); } }
  heroOf(w) { return w.get(this.heroId) || w.heroes()[0]; }
  recLen() { const t = this.ctx.world?.recorder?.tracks.get(this.heroId); return t ? t.frames.length : (this.ghostFrames?.length || 0); }

  saveCheckpoint(world, label) {
    const h = this.heroOf(world); if (h && h.state !== 'dead') h.hp = Math.max(h.hp, h.maxHp * 0.8); // never checkpoint into a death spiral
    const t = world.recorder?.tracks.get(this.heroId);
    this.checkpoint = { snap: world.snapshot(), st: clone(this.st), recLen: t ? t.frames.length : 0, serial: t ? t.serial : 0 };
    this.ctx?.hud.toast(label || 'Checkpoint');
  }
  onDeath(world) {
    if (!this.checkpoint) return;
    this.deaths++;
    this.flip = null;
    world.restore(this.checkpoint.snap); world.time.reset();
    this.st = clone(this.checkpoint.st);
    const t = world.recorder?.tracks.get(this.heroId);
    if (t) { t.frames.length = Math.min(t.frames.length, this.checkpoint.recLen); t.serial = this.checkpoint.serial; }
    for (const e of world.ents) if (e.ext.tnFlip) { this.clearFlipFlags(e); e.state = 'idle'; e.stateT = 0; }
    this.rebuildBoxes();
    this.gfx.snapState(this.st);
    this.applyPassLook(world, false);
    this.lastHit.clear();
    const h = this.heroOf(world);
    if (h) this.ctx.cam.snapBehind(h, this.st.pass === 'inv' ? Math.PI : 0);
  }

  isInv() { return this.st.pass === 'inv' || (this.st.pass === 'turn' && this.st.turnT >= 40); }
  applyPassLook(world, animate) {
    const inv = this.isInv();
    this.ctx.input.invertControls = inv;
    this.ctx.view.accent = inv ? BLUE : RED;
    this.gfx.setInverted(inv, animate);
    this.ctx.setDesat(inv ? 0.18 : 0);
    const h = this.heroOf(world);
    if (h) {
      if (inv) h.ext.look = { ...(h.ext.look || {}), rim: BLUE, tnInv: true };
      else if (h.ext.look?.tnInv) { const { rim, tnInv, ...rest } = h.ext.look; h.ext.look = rest; }
      this.repuppet(h.id);
    }
  }

  // ---------- sim hooks ----------
  filterCmd(cmd) {
    if (this.st.pass === 'turn' || this.st.pass === 'done') return { ...cmd, mx: 0, mz: 0, btn: 0, pressed: 0, timeTap: false, timeHold: false };
    return cmd;
  }

  tick(world, cmds) {
    this.rt++;
    const h = this.heroOf(world); if (!h) return;
    const st = this.st, holding = !!cmds[0]?.timeHold;
    if (!holding) this.holdTried = false;
    // meter + flip upkeep
    if (this.flip) {
      const e = world.get(this.flip.id);
      h.meter -= HERO.holdCostPerS * DT * (e?.ext.tnBoss ? 2 : 1);
      if (h.meter <= 0 || !holding) { h.meter = Math.max(0, h.meter); this.endFlip(world); }
      else this.stepFlip(world);
    } else h.meter = Math.min(HERO.timeMax, h.meter + HERO.timeRegen * DT);
    const g = st.ghostId && world.get(st.ghostId);
    if (g && g.alive) this.driveGhost(world, g, h);
    const boss = st.bossId && world.get(st.bossId);
    if (boss && boss.alive && !boss.ext.tnFlip) this.bossBrain(world, boss, h);
    // the hidden top hat
    if (!st.hat && Math.hypot(h.x - TOPHAT.x, h.z - TOPHAT.z) < 0.9) {
      st.hat = true; const s = this.ctx.save(); s.flags.tophat = true; this.ctx.persist();
      this.ctx.hud.toast('A top hat! Somebody left it in the wrong decade.', 2.2); this.gfx.hideHat();
    }
    // inverted pass: broken crates un-break as you come near
    if (st.pass === 'inv') {
      let changed = false;
      CRATES.forEach((c, i) => {
        if (!st.crates[i] || Math.abs(c[1] - h.z) > 9) return;
        const blocked = world.ents.some(e => e.alive && e.kind !== 'ghost' && e.kind !== 'tnghost' && e.state !== 'dead' && Math.abs(e.x - c[0]) < c[2] + e.radius && Math.abs(e.z - c[1]) < c[3] + e.radius);
        if (!blocked) { st.crates[i] = 0; changed = true; }
      });
      if (changed) this.rebuildBoxes();
    }
    if (st.pass === 'turn') this.tickTurn(world, h);
  }

  afterTick(world, events) {
    const st = this.st, h = this.heroOf(world); if (!h) return;
    // the hero walks backwards on the inverted pass: body faces away from travel unless a foe is close
    if (st.pass === 'inv' && h.state === 'move') {
      const foe = nearestEnemy(world, h, 5);
      if (foe) h.facing = Math.atan2(foe.x - h.x, foe.z - h.z);
      else if (Math.hypot(h.vx, h.vz) > 0.5) h.facing = Math.atan2(-h.vx, -h.vz);
      if (h.vz < -0.5) this.invMoved += -h.vz * DT;
    }
    this.ghostTouch(world, h);
    this.handleEvents(world, events, h);
    this.breakCrates(world);
    if (st.pass === 'fwd') this.forwardRules(world, h);
    else if (st.pass === 'inv') this.invertedRules(world, h);
  }

  handleEvents(world, events, h) {
    const st = this.st;
    for (const ev of events.slice()) {
      if (ev.type === 'hit') {
        const t = world.get(ev.t), a = world.get(ev.a);
        if (ev.t === h.id) { this.dmgTaken += ev.dmg; continue; }
        if (!t || t.kind !== 'enemy') continue;
        if (a?.kind === 'hero') {
          if (this.rt - this.combo.t < 90) this.combo.n++; else this.combo.n = 1;
          this.combo.t = this.rt; this.maxCombo = Math.max(this.maxCombo, this.combo.n);
        }
        const src = ev.ghost || a?.kind === 'ghost' || a?.kind === 'tnghost' ? 'ghost' : a?.kind === 'hero' ? 'hero' : null;
        if (!src) continue;
        const rec = this.lastHit.get(t.id) || { hero: -999, ghost: -999, pin: -999 };
        rec[src] = this.rt;
        this.lastHit.set(t.id, rec);
        if (rec.hero > 0 && rec.ghost > 0 && Math.abs(rec.hero - rec.ghost) <= PINCER_WINDOW && this.rt - rec.pin > PINCER_WINDOW) { rec.pin = this.rt; this.pincer(world, t, h); }
      }
      if (ev.type === 'ghostTouch' && ev.id === h.id) { this.dmgTaken += 8; this.ctx.hud.toast("Don't touch your ghost!", 0.9); }
      if (ev.type === 'guard' && ev.id === h.id && st.phase === 'boss') st.bossBlocked = true;
      if (ev.type === 'ko' && st.pass === 'fwd') {
        const e = world.get(ev.id);
        if (e && e.kind === 'enemy' && !e.ext.tnBoss && st.stage < 3) st.kills.push([e.arch, +e.x.toFixed(2), +e.z.toFixed(2), st.stage]);
      }
    }
  }

  pincer(world, t, h) {
    if (t.state === 'dead') return;
    t.hp = Math.max(0, t.hp - PINCER_DMG);
    h.meter = Math.min(HERO.timeMax, h.meter + 15);
    this.st.pincer++;
    const s = this.ctx.save(); s.stats.pincer = (s.stats.pincer || 0) + 1; this.ctx.persist();
    this.ctx.events.emit('pincer', this.st.pincer);
    this.ctx.hud.toast(`PINCER! x${this.st.pincer}`, 1);
    this.ctx.fx?.burst(t.x, 1.2, t.z, 28, RED, 8); this.ctx.fx?.burst(t.x, 1.2, t.z, 28, BLUE, 8);
    if (!settings().calm) { this.ctx.view.flash = Math.max(this.ctx.view.flash, 0.7); this.ctx.cam.shake = 1; }
    if (t.hp <= 0) {
      t.state = 'dead'; t.stateT = 0; t.atk = null; t.vy = 5; t.ground = false;
      if (t.token) { t.token = false; world.tokens++; }
      world.events.push({ type: 'ko', id: t.id });
    }
  }

  breakCrates(world) {
    let changed = false;
    for (const e of world.ents) {
      if (!e.alive || e.state !== 'attack' || !(e.kind === 'hero' || e.ext.tnBoss)) continue;
      const A = ATTACKS[e.atk]; if (!A || e.stateT < A.startup || e.stateT > A.startup + A.active) continue;
      const px = e.x + Math.sin(e.facing) * A.range, pz = e.z + Math.cos(e.facing) * A.range;
      CRATES.forEach((c, i) => {
        if (this.st.crates[i]) return;
        const dx = Math.max(0, Math.abs(px - c[0]) - c[2]), dz = Math.max(0, Math.abs(pz - c[1]) - c[3]);
        if (Math.hypot(dx, dz) < A.radius * 0.8) {
          this.st.crates[i] = 1; changed = true;
          if (e.kind === 'hero') e.meter = Math.min(HERO.timeMax, e.meter + 8);
          world.events.push({ type: 'tnCrate', i });
          this.ctx.fx?.burst(c[0], 0.8, c[1], 18, 0x2a2a2e, 6);
        }
      });
    }
    if (changed) this.rebuildBoxes();
  }

  // ---------- forward pass ----------
  forwardRules(world, h) {
    const st = this.st;
    if (st.stage < 3) {
      const S = STAGES[st.stage];
      if (st.phase === 'wait' && h.z > S.trigger) { st.phase = 'fight'; st.wave = 0; this.spawnWave(world, h); this.saveCheckpoint(world, st.stage === 0 ? S.name : `Checkpoint: ${S.name}`); }
      else if (st.phase === 'fight' && this.liveEnemies(world) === 0) {
        if (st.wave + 1 < WAVES[st.stage].length) { st.wave++; this.spawnWave(world, h); this.ctx.hud.toast('More coming!', 1); }
        else {
          st.gates[st.stage] = 0; this.rebuildBoxes(); this.ctx.hud.toast(`${S.name} clear! Gate open.`, 1.6);
          this.ctx.events.emit('stageClear', st.stage);
          st.stage++; st.phase = 'wait';
        }
      }
    } else if (st.phase === 'wait' && h.z > BOSS_TRIGGER) {
      st.phase = 'boss';
      const b = world.spawnEnemy('tn_boss', 0, 39);
      b.facing = Math.PI;
      Object.assign(b.ext, { scripted: true, tnBoss: true, bn: 0, bcool: 60, cmd: NOCMD(), look: { kind: 'brute', rim: RED, outfit: 'tn_pal' } });
      st.bossId = b.id; st.bossBlocked = false;
      st.gates[2] = 1; this.rebuildBoxes(); // the hall seals behind you
      this.saveCheckpoint(world, 'THE PALINDROME');
    } else if (st.phase === 'boss') {
      const b = world.get(st.bossId);
      if (b && !st.bossHalf && b.hp <= b.maxHp / 2) {
        st.bossHalf = true; b.speed *= 1.25; this.ctx.hud.toast('The Palindrome calls his squad!', 1.6);
        for (const x of [-5, 5]) { const r = world.spawnEnemy('runner', x, 40); r.facing = Math.PI; }
      }
      if (!b || b.state === 'dead' || !b.alive) this.bossDown(world, h);
    }
  }

  liveEnemies(world) { return world.enemies().filter(e => e.state !== 'dead').length; }

  spawnWave(world, h) {
    const st = this.st, S = STAGES[st.stage];
    for (const arch of WAVES[st.stage][st.wave]) {
      const z = Math.min(S.z1 - 1.5, h.z + rndRange(world, 6, 11));
      const e = world.spawnEnemy(arch, rndRange(world, -6, 6), z);
      e.facing = Math.PI;
    }
    this.ctx.events.emit('wave', st.wave);
  }

  bossBrain(w, b, h) {
    const x = b.ext, cmd = x.cmd || (x.cmd = NOCMD());
    cmd.mx = 0; cmd.mz = 0; cmd.pressed = 0;
    if (b.state === 'dead') return;
    if (x.attackDone) { x.attackDone = false; x.bcool = this.st.bossHalf ? 26 : 44; }
    if (x.bcool > 0) x.bcool--;
    if (b.state !== 'idle' && b.state !== 'move') return;
    if (h.state === 'dead') return;
    const dx = h.x - b.x, dz = h.z - b.z, d = Math.hypot(dx, dz) || 1;
    b.facingLock = Math.atan2(dx, dz);
    const key = BOSS_PATTERN[x.bn % BOSS_PATTERN.length];
    const reach = key === 'tn_sweep' ? 2.4 : 3.0;
    if (d > reach || x.bcool > 0) { const s = x.bcool > 0 ? (d > 4 ? 0.6 : 0) : 1; cmd.mx = dx / d * s; cmd.mz = dz / d * s; }
    else { b.facing = Math.atan2(dx, dz); startAttack(w, b, key, null); x.bn++; w.events.push({ type: 'enemyWindup', id: b.id }); }
  }

  bossDown(world, h) {
    const st = this.st;
    st.phase = 'down';
    const s = this.ctx.save(); s.flags.tenentBoss = true;
    if (!st.bossBlocked) s.flags.bossNoBlock = true;
    const pct = h.hp / h.maxHp; if (pct >= 0.4 && pct <= 0.6) s.flags.boss50 = true;
    this.ctx.persist();
    for (const e of world.enemies()) if (e.state !== 'dead') { e.hp = 0; e.state = 'dead'; e.stateT = 0; e.vy = 4; e.ground = false; }
    this.endFlip(world);
    st.pass = 'turn'; st.turnT = 0;
    world.time.scale = 0.35;
    this.ctx.hud.toast('The Palindrome falls…', 1.4);
  }

  tickTurn(world, h) {
    const st = this.st; st.turnT++;
    if (st.turnT === 40) {
      world.time.scale = 1;
      const frames = world.recorder ? world.recorder.stop(this.heroId) : [];
      world.recorder = null;
      this.ghostFrames = frames;
      // through the turnstile: everything flips
      h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.5); h.facing = Math.PI; h.vx = h.vz = 0;
      st.gates = [1, 1, 1]; this.rebuildBoxes();
      this.applyPassLook(world, true);
      this.ctx.cam.snapBehind(h, Math.PI);
      if (frames.length > 30) st.ghostId = this.spawnTnGhost(world, frames).id;
      this.ctx.setDesat(settings().calm ? 0.4 : 1);
      if (!settings().calm) this.ctx.view.flash = 1;
      this.ctx.hud.toast('INVERTED', 2.2);
      this.ctx.events.emit('inverted', true);
    }
    if (st.turnT === 130) {
      this.ctx.setDesat(0.18);
      st.pass = 'inv'; st.stage = 2; st.phase = 'wait'; st.wave = 0;
      st.gates[2] = 0; this.rebuildBoxes();
      this.saveCheckpoint(world, 'Inverted! Push forward = walk back');
    }
  }

  // ---------- inverted pass ----------
  invertedRules(world, h) {
    const st = this.st;
    if (st.phase === 'finish') {
      if (h.z < FINISH_Z) { st.phase = 'done'; st.pass = 'done'; this.ctx.events.emit('tnDone', 1); this.finish(world, h); }
      return;
    }
    const S = STAGES[st.stage];
    if (st.phase === 'wait' && h.z < S.z1 - 2) {
      st.phase = 'fight'; st.wave = 0;
      this.saveCheckpoint(world, `Inverted: ${S.name}`);
      this.spawnInverted(world, h);
    } else if (st.phase === 'fight' && this.liveEnemies(world) === 0) {
      if (st.wave === 0) { st.wave = 1; this.spawnInverted(world, h); this.ctx.hud.toast('More coming forwards!', 1); }
      else {
        if (st.stage > 0) { st.gates[st.stage - 1] = 0; this.rebuildBoxes(); }
        this.ctx.hud.toast(`${S.name} un-done!`, 1.4);
        this.ctx.events.emit('stageClear', st.stage);
        if (st.stage === 0) { st.phase = 'finish'; this.ctx.hud.toast('Back to the start line!', 1.8); }
        else { st.stage--; st.phase = 'wait'; }
      }
    }
  }

  // Inverted thugs "un-die" where your forward kills fell, then come at you forwards.
  spawnInverted(world, h) {
    const st = this.st, S = STAGES[st.stage];
    let list = st.kills.filter(k => k[3] === st.stage);
    const half = Math.ceil(list.length / 2);
    list = (st.wave === 0 ? list.slice(0, half) : list.slice(half)).slice(0, 6);
    while (list.length < 3) list.push(['runner', rndRange(world, -6, 6), rndRange(world, S.z0 + 2, S.z1 - 2), st.stage]);
    for (const [arch, x, z] of list) {
      const zz = Math.max(S.z0 + 1.5, Math.min(z, h.z - 4));
      const e = world.spawnEnemy(arch, Math.max(-7, Math.min(7, x)), zz);
      e.ext.look = { rim: BLUE }; e.ext.inv = true;
      e.facing = 0; e.state = 'getup'; e.stateT = 0;
    }
  }

  finish(world, h) {
    const secs = this.rt / 60, dmg = this.dmgTaken;
    const score = 100 - Math.max(0, (secs - 240) / 5) - dmg / 4 - this.deaths * 8 + Math.min(10, this.st.pincer);
    const grade = score >= 90 ? 'S' : score >= 75 ? 'A' : score >= 55 ? 'B' : score >= 35 ? 'C' : 'D';
    const s = this.ctx.save();
    if (grade === 'S') s.stats.sGrades = (s.stats.sGrades || 0) + 1;
    s.stats.maxCombo = Math.max(s.stats.maxCombo || 0, this.maxCombo);
    this.ctx.persist();
    const tickets = 3 * 300 + 400 + 300 + Math.min(150, this.st.pincer * 10) + ({ S: 300, A: 200, B: 100, C: 50, D: 0 })[grade];
    const m = Math.floor(secs / 60), sec = Math.floor(secs % 60);
    this.ctx.hud.toast('Sealed. It reads the same both ways.', 2);
    this.done = true; this.result = { grade, tickets, score: Math.round(score) };
    setTimeout(() => this.ctx.complete({
      title: 'Tenent complete', tickets, grade, levelDone: true,
      lines: [`Time ${m}:${String(sec).padStart(2, '0')} · damage taken ${Math.round(dmg)} · retries ${this.deaths}`,
        `Pincer hits: ${this.st.pincer} · best combo ${this.maxCombo}`,
        'Forward, then backward. Your past self had your back.'],
    }), 1600);
  }

  // ---------- the red ghost ----------
  // The forward run plays backwards: every swing, stumble and fall happens on the recorded beat, in reverse.
  // Out of a fight it walks its recorded path (kept level with you). In a fight it closes in on the far side
  // of the thug you are fighting, so its recorded swings and yours can meet: a Pincer.
  // (Driven here, not by the engine's tickGhost, because a pure path replay never meets the new mobs.)
  spawnTnGhost(world, frames) {
    const f = frames[frames.length - 1];
    return world.add({ kind: 'tnghost', team: 0, arch: 'ghost', hp: 1, maxHp: 1, radius: 0.4, speed: 0, x: f[0], z: f[2],
      ext: { frames, fi: frames.length - 1, serial: -1, touchCool: 180, noHit: true, noCollide: true, dmgMul: 0.75, look: { kind: 'hero', rim: RED } } });
  }
  driveGhost(world, g, h) {
    const x = g.ext, fr = x.frames;
    g.hitstop = 0;
    const foe = h.state !== 'dead' ? nearestEnemy(world, h, 9) : null;
    let f = fr[Math.max(0, Math.floor(x.fi))];
    // pace: in a fight play at 1x; on the road keep the recorded path level with the hero
    let pace = 1;
    if (!foe) { const lag = f[2] - h.z; pace = lag > 3 ? 4 : lag < -6 ? 0.2 : 1.2; }
    x.fi -= pace;
    if (x.fi < 0) { g.alive = false; this.ctx.hud.toast('Your ghost has run out of past.', 1.4); return; }
    f = fr[Math.floor(x.fi)];
    const recState = STATES[f[4]] || 'idle', atk = f[6] >= 0 ? Object.keys(ATTACKS)[f[6]] : null;
    let tx = f[0], tz = f[2];
    if (foe) { const dx = foe.x - h.x, dz = foe.z - h.z, d = Math.hypot(dx, dz) || 1; tx = foe.x + dx / d * 1.35; tz = foe.z + dz / d * 1.35; }
    // steer, but never barge through the hero (walking into the ghost is on you)
    let mx = tx - g.x, mz = tz - g.z; const md = Math.hypot(mx, mz);
    const rx = g.x - h.x, rz = g.z - h.z, rd = Math.hypot(rx, rz) || 1;
    const sp = (recState === 'attack' ? 2.5 : 7) * DT;
    let vx = 0, vz = 0;
    if (md > 0.05) { vx = mx / md * Math.min(sp, md); vz = mz / md * Math.min(sp, md); }
    if (rd < 1.4) { vx += rx / rd * 0.06; vz += rz / rd * 0.06; }
    g.x = Math.max(-7.6, Math.min(7.6, g.x + vx)); g.z += vz; g.y = f[1];
    const moving = Math.hypot(vx, vz) > 0.03;
    g.state = recState === 'idle' && moving ? 'move' : recState === 'attack' && !atk ? 'idle' : recState; g.stateT = f[5]; g.atk = g.state === 'attack' ? atk : null;
    if (g.state === 'attack' && foe) g.facing = Math.atan2(foe.x - g.x, foe.z - g.z);
    else if (moving) g.facing = Math.atan2(-vx, -vz); // reversed time: it walks backwards
    g.vx = vx / DT; g.vz = vz / DT;
    if (f[7] !== x.serial) { x.serial = f[7]; g.hit = []; }
    if (x.touchCool > 0) x.touchCool--;
  }
  ghostTouch(world, h) {
    const g = this.st.ghostId && world.get(this.st.ghostId);
    if (!g || !g.alive || g.ext.touchCool > 0 || h.state === 'dead' || isInvulnHero(h)) return;
    if (Math.hypot(h.x - g.x, h.z - g.z) < 0.72 && Math.abs(h.y - g.y) < 1) {
      h.hp = Math.max(0, h.hp - 8); g.ext.touchCool = 45;
      const d = Math.hypot(h.x - g.x, h.z - g.z) || 1; h.vx = (h.x - g.x) / d * 6; h.vz = (h.z - g.z) / d * 6;
      world.events.push({ type: 'ghostTouch', id: h.id, x: h.x, y: 1.2, z: h.z });
      if (h.hp <= 0) { h.state = 'dead'; h.stateT = 0; world.events.push({ type: 'heroDown', id: h.id }); }
    }
  }

  // ---------- TIME ----------
  onTimeTap(world, hero) {
    if (this.flip || hero.player > 0) return;
    if (hero.meter < HERO.tapCost) { this.ctx.hud.toast('Not enough TIME'); return; }
    if (world.time.rewind(HERO.rewindTicks, hero.id)) { hero.meter -= HERO.tapCost; this.ctx.events.emit('rewind', hero.id); }
  }
  onTimeHold(world, hero) {
    if (this.flip || this.holdTried || hero.player > 0) return;
    this.holdTried = true;
    if (hero.meter < FLIP_MIN) { this.ctx.hud.toast('Need more TIME to flip'); return; }
    const e = nearestEnemy(world, hero, 8);
    if (!e) { this.ctx.hud.toast('No one close enough to flip'); return; }
    const frames = [];
    for (let i = 0; i < Math.min(FLIP_HISTORY, world.time.count); i++) {
      const snap = world.time.ago(i); if (!snap) break;
      const o = snap.find(q => q.id === e.id); if (!o || o.state === 'dead') break;
      frames.push([o.x, o.y, o.z, o.facing, o.state, o.stateT, o.atk]);
    }
    if (frames.length < 10) { this.ctx.hud.toast('Nothing to un-do yet'); return; }
    if (e.token) { e.token = false; world.tokens++; }
    e.ext.tnFlip = true; e.ext.tnPrevLook = e.ext.look || null; e.ext.tnPrevScripted = !!e.ext.scripted;
    e.ext.scripted = true; e.ext.cmd = null; e.ext.takeMul = 1.5; e.ext.look = { ...(e.ext.look || {}), rim: BLUE };
    this.repuppet(e.id);
    this.flip = { id: e.id, frames, i: 0 };
    this.ctx.events.emit('tnFlip', e.id);
    this.ctx.hud.toast('Flipped!', 0.8);
  }
  onTimeRelease() {}
  stepFlip(world) {
    const f = this.flip, e = world.get(f.id);
    if (!e || !e.alive || e.hp <= 0 || e.state === 'dead') { this.endFlip(world); return; }
    const fr = f.frames[f.i++];
    if (!fr) { this.endFlip(world); return; }
    e.x = fr[0]; e.y = fr[1]; e.z = fr[2]; e.facing = fr[3]; e.vx = e.vz = 0;
    if (e.state !== 'hitstun' || e.stateT > 4) { e.state = fr[4]; e.stateT = fr[5]; e.atk = fr[6]; }
    e.hitstop = 2; // frozen for the fighter sim and harmless in combat while it plays backwards
  }
  clearFlipFlags(e) {
    e.ext.tnFlip = false; e.ext.scripted = !!e.ext.tnPrevScripted; e.ext.takeMul = 1;
    if (e.ext.tnPrevLook) e.ext.look = e.ext.tnPrevLook; else delete e.ext.look;
    if (e.ext.tnBoss && !e.ext.cmd) e.ext.cmd = NOCMD();
    e.hitstop = 0;
    this.repuppet(e.id);
  }
  endFlip(world) {
    if (!this.flip) return;
    const e = world.get(this.flip.id); this.flip = null;
    if (e) {
      this.clearFlipFlags(e);
      if (e.state !== 'dead') { e.state = 'hitstun'; e.stateT = 0; e.stun = 20; e.atk = null; }
    }
  }

  // ---------- camera / render / HUD ----------
  camMove(h) {
    if (this.st.pass === 'inv') return { x: 0, z: -1 };
    if (this.st.pass === 'turn') return { x: 0, z: 0 };
    return { x: h.vx / h.speed, z: h.vz / h.speed };
  }
  hudText() {
    const st = this.st;
    if (st.pass === 'turn') return 'INVERTING';
    if (st.pass === 'done') return 'SEALED';
    if (st.pass === 'fwd' && st.stage >= 3) return st.phase === 'boss' ? 'The Palindrome' : 'Hall of Mirrors';
    if (st.pass === 'inv' && st.phase === 'finish') return 'Back to the start line';
    const S = STAGES[st.stage]; if (!S) return '';
    return st.phase === 'fight' ? `${S.name} · {n} left` : S.name;
  }
  render(dt, alpha, ctx) {
    const w = ctx.world, h = this.heroOf(w); if (!h) return;
    const v = ctx.view, st = this.st;
    this.gfx.update(dt, st, w);
    // walking backwards: reverse the stride when moving against facing
    const hp = v.puppets.get(h.id);
    if (hp && st.pass === 'inv' && h.state === 'move') {
      const sp = Math.hypot(h.vx, h.vz), dot = Math.sin(h.facing) * h.vx + Math.cos(h.facing) * h.vz;
      if (dot < -0.3) { hp.walk -= 2 * sp * dt * 2.4; hp.body.rotation.x = 0.1; }
    }
    const gp = st.ghostId && v.puppets.get(st.ghostId);
    if (gp && !gp.tnGhost) { gp.tnGhost = true; gp.root.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial) o.material = GHOST_MAT; }); }
    if (gp) { const g = w.get(st.ghostId); if (g?.state === 'move') gp.walk -= 2 * Math.hypot(g.vx, g.vz) * dt * 2.4; }
    const boss = st.bossId && w.get(st.bossId);
    if (boss && boss.alive && boss.state !== 'dead') {
      const p = v.puppets.get(boss.id);
      if (p && boss.state === 'attack' && ATTACKS[boss.atk]) bossPose(p, boss);
      this.gfx.telegraph(boss);
    } else this.gfx.telegraph(null);
    this.gfx.flipRing(this.flip && w.get(this.flip.id));
    // keep the camera inside the strip walls
    const c = v.camera;
    if (Math.abs(c.position.x) > 7.4) { c.position.x = Math.sign(c.position.x) * 7.4; c.lookAt(ctx.cam.look); }
    // level HUD
    const inv = this.isInv();
    let html = inv ? `<div class="pill" style="color:#5fb2ff;border-color:#5fb2ff">◀ INVERTED · forward walks back</div>`
      : `<div class="pill" style="color:#e23b2e;border-color:#e23b2e">FORWARD ▶ ● REC</div>`;
    if (inv || st.pincer) html += `<div class="pill">Pincers ${st.pincer}</div>`;
    if (boss && boss.alive && boss.state !== 'dead') html += `<div style="font:600 11px var(--mono)">THE PALINDROME</div><div class="meter"><i style="width:${Math.round(boss.hp / boss.maxHp * 50) * 2}%"></i></div>`;
    ctx.hud.setExtra(html);
  }

  debugState() {
    const st = this.st;
    return { pass: st.pass, stage: st.stage, phase: st.phase, wave: st.wave, gates: st.gates.join(''), crates: st.crates.join(''), kills: st.kills.length, pincer: st.pincer,
      bossId: st.bossId, rt: this.rt, dmg: Math.round(this.dmgTaken), deaths: this.deaths, flip: !!this.flip, ghost: st.ghostId, rec: this.recLen(), invert: this.ctx.input.invertControls, result: this.result };
  }
  dispose() { if (this.ctx) this.ctx.input.invertControls = false; this.gfx?.dispose?.(); }
}

function isInvulnHero(e) { return (e.state === 'dodge' && e.stateT >= HERO.dodgeInvuln[0] && e.stateT <= HERO.dodgeInvuln[1]) || e.state === 'getup'; }

function bossPose(p, e) {
  const A = ATTACKS[e.atk], t = e.stateT, wind = Math.min(1, t / A.startup), act = t >= A.startup;
  const rec = Math.max(0, (t - A.startup - A.active) / A.recovery);
  if (e.atk === 'tn_sweep') {
    const spin = act ? -Math.PI * 2 * Math.min(1, (t - A.startup) / (A.active + 6)) : 0.8 * wind;
    p.body.rotation.y = spin; p.rSh.rotation.set(0, 0, 1.4); p.lSh.rotation.set(0, 0, -1.4); p.rEl.rotation.x = -0.1; p.lEl.rotation.x = -0.1;
    p.body.position.y = 0.95 - 0.15 * wind;
  } else if (!act) { p.lSh.rotation.x = -3 * wind; p.rSh.rotation.x = -3 * wind; p.body.rotation.x = 0.3 * wind; }
  else { p.lSh.rotation.x = -0.9 + rec * 0.6; p.rSh.rotation.x = -0.9 + rec * 0.6; p.body.rotation.x = -0.55 + rec * 0.4; p.body.position.y = 0.95 - (0.3 - rec * 0.2); }
}
