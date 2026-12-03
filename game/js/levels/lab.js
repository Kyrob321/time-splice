// COMBAT LAB (greybox prototype for combat gate 3): a container aisle on a quay, overcast daylight.
// 8 one-hit grunts + 1 heavy. Tells (white/orange/blue), parry-counter, slip, clash, grabs + throws, limb damage, takedowns.
import * as THREE from 'three';
import { Level } from './level.js';
import { HERO, DT, DIFF, TOUCH_WIN_BONUS, FAMILY } from '../config.js';
import { rnd, rndRange } from '../rng.js';
import { register } from '../ui/help.js';
import { settings, save } from '../save.js';
import { SFX } from '../audio.js';
import { Mannequin } from '../render/mannequin.js';

const WATER_Z = -7.2;
const PALETTE = [0xa8493a, 0xc8673c, 0x557497, 0x67887a, 0xdedfda, 0xa3a7ab, 0x8a6250]; // refs' container colors, lifted for the render
// containers: {x,z,hx,hz,h}. A long stack row on the north, end stacks, and two single boxes inside the aisle as cover
const BOXES = [
  { x: 0, z: 8.4, hx: 15, hz: 1.25, h: 7.8, stack: 3 },
  { x: -15.5, z: 2, hx: 1.25, hz: 5.5, h: 5.2, stack: 2 },
  { x: 15.5, z: 2, hx: 1.25, hz: 5.5, h: 5.2, stack: 2 },
  { x: -5, z: 2.2, hx: 3.05, hz: 1.22, h: 2.6, stack: 1 },
  { x: 7, z: -2.6, hx: 1.22, hz: 3.05, h: 2.6, stack: 1 },
  { x: 0, z: -8.6, hx: 16, hz: 0.6, h: 0.4, stack: 0 },   // quay lip: blocks walking, thrown bodies fly over it into the water
];
const WAVES = [
  ['grunt', 'grunt', 'grunt'],
  ['grunt', 'grunt', 'grunt'],
  ['heavy', 'grunt', 'grunt'],
];

register({ id: 'lab', title: 'Combat lab', body: `<p>A practice fight in a container aisle: 8 grunts and 1 heavy across three waves. Each wave start is a checkpoint, with unlimited retries.</p>
  <p>Pick <b>Story</b>, <b>Normal</b> or <b>Hard</b> when you start. Harder settings mean shorter timing windows, more attackers at once and harder hits. Phones get a slightly longer window automatically.</p>` });
register({ id: 'colors', title: 'Read the glow', body: `<p>Before any enemy swings, its arms glow and you hear a sound. The color tells you the answer:</p>
  <p><b style="color:#f4f1e8">White</b>, double tick: a normal attack. <b>Guard</b> just before it lands to parry. You counter automatically.</p>
  <p><b style="color:#ff8a1e">Orange</b>, low groan: a smash. It breaks your guard. <b>Slip</b> it: Guard plus a direction just before it lands.</p>
  <p><b style="color:#3aa0ff">Blue</b>, rising whistle: a lunge from range. It breaks your guard too. <b>Punch into it</b> as it arrives to clash, or slip it.</p>
  <p>Only two enemies attack at once (one on Story, three on Hard). The rest wait their turn.</p>` });
register({ id: 'grabs', title: 'Grabs, throws, takedowns', body: `<p><b>Grunts</b> go down in one hit. Press <b>Heavy</b> next to one to grab him. Let go to throw him the way you push: into a container, off the quay into the water, or into his friends to bowl them over. Press <b>Punch</b> while holding to knee him instead.</p>
  <p><b>Heavies</b> break limb by limb. Punches and counters hurt the arms: break both and he can only shove. <b>Heavy</b> attacks, thrown bodies and kicked crates hurt the legs: break them and he drops to one knee.</p>
  <p>Grab a kneeling heavy with <b>Heavy</b> for a <b>takedown</b>. Near a container it is a wall slam, near the water it is a throw off the quay, anywhere else a ground slam.</p>
  <p>Loose crates fly when you hit them and knock over whoever they reach.</p>
  <p>Get hit three times fast and you roll out of the crowd automatically.</p>` });

const STEPS = [
  { prompt: 'Move with {MOVE}. Turn the camera with {CAM}.', done: st => st.hero && Math.hypot(st.hero.x, st.hero.z + 4) > 3 },
  { when: st => st.near, prompt: 'Grunts go down in one hit. Punch one with {LIGHT}.', highlight: 'light', done: 'ko' },
  { when: st => st.level.lastFam === 'strike', prompt: '<b>White glow + double tick</b> = normal attack. Press {DODGE} (Guard) just before it lands to parry. You counter on your own.', highlight: 'dodge', done: 'parry' },
  { when: st => st.near, prompt: 'Press {HEAVY} next to a grunt to grab him. Let go to throw him into a container, the water or his friends.', highlight: 'heavy', done: 'throw' },
  { when: st => st.level.lastFam === 'smash', prompt: '<b>Orange glow + low groan</b> = smash. It breaks guard. Slip it: {DODGE} + a direction, right before it lands.', highlight: 'dodge', done: (st, c) => (c.slip || 0) > 0 },
  { when: st => st.level.lastFam === 'lunge', prompt: '<b>Blue glow + whistle</b> = lunge. Punch into it with {LIGHT} as it arrives to clash, or slip it.', highlight: 'light', done: (st, c) => (c.clash || 0) + (c.slip || 0) > 0 },
  { when: st => st.level.heavyIn, prompt: 'The heavy breaks limb by limb. Punches hurt arms. {HEAVY} attacks, throws and kicked crates hurt legs. Break his legs.', highlight: 'heavy', done: 'legsBroken' },
  { prompt: 'He is on one knee. Grab him with {HEAVY} for a takedown: near a wall, near the water, or anywhere.', highlight: 'heavy', done: 'takedown' },
];

export class Lab extends Level {
  constructor() {
    super(); this.id = 'lab'; this.accent = 0xb33a2e; this.guideSteps = STEPS; this.guideKey = 'lab';
    this.arena = { half: 16.5, boxes: BOXES };
    this.stats = { parry: 0, slip: 0, clash: 0, hitsTaken: 0, ko: 0, throws: 0, retries: 0, start: 0 };
  }
  hudText() { return this.waveName || ''; }

  async init(ctx) {
    this.ctx = ctx;
    const v = ctx.view, S = v.scene;
    v.mannequins = true; v.noGrain = true;
    // overcast IMAX daylight: soft high sun, cool sky fill, haze toward the sky color
    S.background = new THREE.Color(0xcfd3d6);
    S.fog = new THREE.Fog(0xcdd1d4, 30, 170);
    v.accent = 0xf4f1e8; v.enemyRim = 0xcfcac0;
    S.add(new THREE.HemisphereLight(0xdfe4ea, 0x8a8c8c, 3.4));
    const sun = new THREE.DirectionalLight(0xfff6ea, 1.8); sun.position.set(-9, 22, -12); S.add(sun); S.add(sun.target); v.key = sun;
    if (v.high) { sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); const c = sun.shadow.camera; c.left = c.bottom = -16; c.right = c.top = 16; c.far = 60; sun.shadow.radius = 4; sun.shadow.bias = -0.0006; }
    const std = (c, r = 0.9) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
    // ground: pale asphalt with lane paint
    const gc = document.createElement('canvas'); gc.width = gc.height = 1024; const g = gc.getContext('2d');
    g.fillStyle = '#8a8c8c'; g.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 2600; i++) { const s = Math.random(); g.fillStyle = `rgba(${s < .5 ? '40,42,44' : '200,200,196'},${Math.random() * 0.07})`; g.fillRect(Math.random() * 1024, Math.random() * 1024, 2 + Math.random() * 20, 2 + Math.random() * 20); }
    g.fillStyle = 'rgba(236,234,226,.8)'; for (let x = 40; x < 1024; x += 120) g.fillRect(x, 500, 70, 10);
    g.fillStyle = 'rgba(214,178,60,.75)'; g.fillRect(0, 880, 1024, 12); g.fillRect(0, 130, 1024, 8);
    const gt = new THREE.CanvasTexture(gc); gt.colorSpace = THREE.SRGBColorSpace; gt.anisotropy = 8;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(34, 17), new THREE.MeshStandardMaterial({ map: gt, roughness: 0.95 }));
    ground.rotation.x = -Math.PI / 2; ground.position.z = 0.6; S.add(ground);
    const apron = new THREE.Mesh(new THREE.PlaneGeometry(400, 160), std(0x7f8282)); apron.rotation.x = -Math.PI / 2; apron.position.set(0, -0.02, 88); S.add(apron);
    // water beyond the quay
    const water = new THREE.Mesh(new THREE.PlaneGeometry(600, 300), new THREE.MeshStandardMaterial({ color: 0x5f6f6c, roughness: 0.25, metalness: 0.1 }));
    water.rotation.x = -Math.PI / 2; water.position.set(0, -0.9, -158); S.add(water); this.water = water;
    const lip = new THREE.Mesh(new THREE.BoxGeometry(34, 1.3, 1.2), std(0x6f7171)); lip.position.set(0, -0.25, -8.4); S.add(lip);
    for (let x = -15; x <= 15; x += 5) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.6, 10), std(0x2f3235, 0.6)); b.position.set(x, 0.3, -7.7); S.add(b); }
    // containers (greybox: colored boxes, ribs suggested by a stripe texture)
    const rib = document.createElement('canvas'); rib.width = 64; rib.height = 8; const rg = rib.getContext('2d');
    rg.fillStyle = '#fff'; rg.fillRect(0, 0, 64, 8); rg.fillStyle = 'rgba(0,0,0,.18)'; for (let i = 0; i < 64; i += 8) rg.fillRect(i, 0, 3, 8);
    const ribT = new THREE.CanvasTexture(rib); ribT.wrapS = ribT.wrapT = THREE.RepeatWrapping;
    const cont = (x, y, z, rot, col, len = 12.2) => {
      const t = ribT.clone(); t.needsUpdate = true; t.repeat.set(len * 1.6, 1);
      const m = new THREE.Mesh(new THREE.BoxGeometry(len, 2.59, 2.44), new THREE.MeshStandardMaterial({ color: col, map: t, roughness: 0.8 }));
      m.position.set(x, y + 1.3, z); m.rotation.y = rot; m.castShadow = m.receiveShadow = true; S.add(m);
    };
    let ci = 0; const pick = () => PALETTE[(ci++ * 5 + 3) % PALETTE.length];
    for (let lvl = 0; lvl < 3; lvl++) for (let x = -12.2; x <= 12.2; x += 12.2) cont(x, lvl * 2.6, 8.4, 0, pick());
    for (const sx of [-15.5, 15.5]) for (let lvl = 0; lvl < 2; lvl++) { cont(sx, lvl * 2.6, 0.2, Math.PI / 2, pick(), 6.1); cont(sx, lvl * 2.6, 6.3, Math.PI / 2, pick(), 6.1); }
    cont(-5, 0, 2.2, 0, pick(), 6.1); cont(7, 0, -2.6, Math.PI / 2, pick(), 6.1);
    // far terminal: more stack rows and ship-to-shore cranes fading into the haze (huge scale behind small people)
    const far = new THREE.Group(); S.add(far);
    for (let i = 0; i < 60; i++) { const h = 2.6 * (1 + Math.floor(rnd({ rng: i * 977 + 13 }) * 5)); const m = new THREE.Mesh(new THREE.BoxGeometry(12.2, h, 2.44), std(PALETTE[i % PALETTE.length])); m.position.set(-90 + (i % 15) * 13, h / 2, 26 + Math.floor(i / 15) * 9); far.add(m); }
    const craneM = std(0xb8423a, 0.7), craneW = std(0xd9d6cf, 0.7);
    for (const [cx, cz] of [[-40, -24], [-8, -26], [30, -25], [70, 40]]) {
      const cr = new THREE.Group(); cr.position.set(cx, 0, cz); S.add(cr);
      for (const [lx, lz] of [[-6, -5], [6, -5], [-6, 5], [6, 5]]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.9, 38, 0.9), (lx + lz) % 2 ? craneM : craneW); leg.position.set(lx, 19, lz); cr.add(leg); }
      const boom = new THREE.Mesh(new THREE.BoxGeometry(3, 2.5, 70), craneM); boom.position.set(0, 40, -8); cr.add(boom);
      const top = new THREE.Mesh(new THREE.BoxGeometry(13, 3, 12), craneW); top.position.set(0, 37, 0); cr.add(top);
    }
    // props: loose crates to kick
    this.propMeshes = new Map();
    setTimeout(() => this.difficulty(), 0); // after the level loader finishes (it clears overlays)
  }

  difficulty() {
    const pick = key => {
      settings().difficulty = key; save();
      this.applyRules(this.ctx.world);
      this.ctx.resume(); this.stats.start = this.ctx.world.tick;
    };
    const cur = settings().difficulty || 'normal';
    this.ctx.pauseFor(`<div class="ui-panel"><h2>Combat lab</h2><p>8 grunts, 1 heavy, three waves. Pick how hard it hits. You can change it any time from pause.</p>
      ${Object.entries(DIFF).map(([k, d]) => `<button class="btn ${k === cur ? 'primary' : ''}" data-d="${k}">${d.label}<small style="display:block;font:400 13px var(--body);text-transform:none;letter-spacing:0;margin-top:4px">${k === 'story' ? 'Wide timing window, one attacker at a time, softer hits' : k === 'normal' ? 'The intended fight: two attackers at a time' : 'Tight window, three attackers, hits hurt'}</small></button>`).join('')}
      <p class="tiny">Phones get a slightly longer timing window automatically.</p></div>`,
      () => document.querySelectorAll('[data-d]').forEach(b => b.onclick = () => pick(b.dataset.d)));
  }

  applyRules(w) {
    const d = DIFF[settings().difficulty || 'normal'], touch = this.ctx.input.source === 'touch' || matchMedia('(pointer: coarse)').matches;
    w.rules = { win: d.win + (touch ? TOUCH_WIN_BONUS : 0), tokens: d.tokens, windup: d.windup, dmg: d.dmg, counters: true, grabs: true, antiStun: true, aggro: 0.05 };
    w.tokens = d.tokens - w.enemies().filter(e => e.token).length;
    this.diffLabel = d.label;
  }

  start(world) {
    world.nearWall = (x, z) => { for (const b of BOXES) { if (!b.stack) continue; const cx = Math.max(b.x - b.hx, Math.min(b.x + b.hx, x)), cz = Math.max(b.z - b.hz, Math.min(b.z + b.hz, z)); const d = Math.hypot(cx - x, cz - z); if (d < 2.8) return { x: (cx - x) / (d || 1), z: (cz - z) / (d || 1) }; } return null; };
    world.nearLedge = (x, z) => z < -4.6 ? { x: 0, z: -1 } : null;
    world.isWater = (x, z) => z < -9.2;
    world.rules = { win: 9, tokens: 2, windup: 1, dmg: 1, counters: true, grabs: true, antiStun: true };
    const hero = world.spawnHero(0, -4); hero.facing = 0;
    for (const [x, z] of [[-9, -3], [3, 3.6], [11, 2], [-11, 4.5]]) { const p = world.add({ kind: 'prop', team: 3, x, z, radius: 0.5, hp: 1, maxHp: 1 }); p.ext.noCollide = false; }
    this.wave = -1; this.waveDelay = 0; this.heavyIn = false; this.cleared = false;
    this.spawnWave(world, 0);
    return hero;
  }

  spawnWave(world, n) {
    this.wave = n; this.waveName = `Wave ${n + 1} of 3`;
    const list = WAVES[n];
    list.forEach((arch, i) => {
      const x = rndRange(world, -11, 11), z = rndRange(world, 3, 5.6);
      const e = world.spawnEnemy(arch, x, z);
      if (arch === 'heavy') { this.heavyIn = true; e.ext.limbs = { arms: 3, legs: 4 }; }
    });
    this.saveCheckpoint(world, n === 0 ? 'Fight!' : `Checkpoint · Wave ${n + 1}`);
  }

  onDeath(world) { this.stats.retries++; this.onTimeRelease(world); super.onDeath(world); this.applyRules(world); }

  tick(world) {
    const hero = world.heroes()[0]; if (!hero) return;
    hero.meter = Math.min(HERO.timeMax, hero.meter + HERO.timeRegen * DT);
    if (this.holding) { hero.meter -= HERO.holdCostPerS * DT; if (hero.meter <= 0) { hero.meter = 0; this.onTimeRelease(world); } }
    if (this.slowT > 0 && --this.slowT === 0 && !this.holding) world.time.enemyScale = 1;
    if (this.cine && --this.cine.t <= 0) { this.cine = null; world.time.scale = 1; }
    if (this.cine && this.cine.t < 30) world.time.scale = 1;
  }

  afterTick(world) {
    if (this.cleared) return;
    if (world.standing().length === 0) {
      if (this.wave + 1 < WAVES.length) {
        if (++this.waveDelay === 1) this.ctx.hud.toast('Wave clear');
        if (this.waveDelay > 80) { this.waveDelay = 0; this.spawnWave(world, this.wave + 1); }
      } else { this.cleared = true; this.finish(world); }
    }
  }

  onEvents(evs) {
    const v = this.ctx.view, w = this.ctx.world;
    for (const e of evs) {
      switch (e.type) {
        case 'windup': this.lastFam = e.family; SFX.tell(e.family); break;
        case 'parry': this.stats.parry++; SFX.parry(); break;
        case 'clash': this.stats.clash++; SFX.clash(); this.ctx.fx.burst(e.x, e.y, e.z, 24, 0x9fd0ff, 7); v.flash = 0.6; this.ctx.hud.toast('Clash!', 0.7); break;
        case 'slip': this.stats.slip++; SFX.slip(); w.time.enemyScale = 0.3; this.slowT = 36; this.ctx.hud.toast('Slip!', 0.7); break;
        case 'block': SFX.block(); if (e.heavyGuard && !this.toldGuard) { this.toldGuard = true; this.ctx.hud.toast('He blocks from the front. Parry, slip or clash him first, or get behind him', 2.4); } break;
        case 'guardbreak': SFX.guardbreak(); this.ctx.hud.toast(e.family === 'smash' ? 'Orange can\'t be guarded: slip it' : 'Blue can\'t be guarded: clash or slip', 1.6); break;
        case 'hit': if (w.get(e.t)?.kind === 'hero') this.stats.hitsTaken++; if (e.limb) SFX.limb(); else SFX.hit(e.heavy); break;
        case 'ko': this.stats.ko++; SFX.ko(); break;
        case 'grab': SFX.grab(); break;
        case 'throw': this.stats.throws++; SFX.throw(); break;
        case 'wallSlam': SFX.slam(); this.ctx.cam.shake = Math.max(this.ctx.cam.shake, 0.8); this.ctx.fx.burst(e.x, e.y, e.z, 16, 0xd8d6cf, 6); break;
        case 'splash': SFX.splash(); this.ctx.fx.burst(e.x, 0.2, Math.max(e.z, -9.5), 30, 0xdfe8ea, 6); break;
        case 'propKick': SFX.whoosh(); break;
        case 'armsBroken': this.ctx.hud.toast('Arms broken: he can only shove', 1.6); break;
        case 'legsBroken': this.ctx.hud.toast('Legs broken: grab him for a takedown!', 2); break;
        case 'eject': this.ctx.hud.toast('Rolled clear', 0.8); break;
        case 'takedown': { const h = w.get(e.by); this.cine = { t: 70, id: e.id, side: h ? h.facing + Math.PI / 2 : 0, kind: e.kind }; w.time.scale = 0.45; this.ctx.hud.toast(e.kind === 'wall' ? 'Wall slam' : e.kind === 'ledge' ? 'Off the quay' : 'Takedown', 1.4); break; }
        case 'takedownImpact': SFX.slam(); v.flash = 0.5; this.ctx.cam.shake = 1; break;
      }
    }
  }

  // cinematic takedown camera + crate meshes
  render(dt) {
    const v = this.ctx.view, w = this.ctx.world;
    for (const p of w.ents) {
      if (p.kind !== 'prop') continue;
      let m = this.propMeshes.get(p.id);
      if (!p.alive) { if (m) { v.scene.remove(m); this.propMeshes.delete(p.id); } continue; }
      if (!m) { m = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), new THREE.MeshStandardMaterial({ color: 0x9a7a52, roughness: 0.9 })); m.castShadow = true; v.scene.add(m); this.propMeshes.set(p.id, m); }
      m.position.set(p.x, p.y + 0.45, p.z); m.rotation.set(p.ext.spin || 0, 0, (p.ext.spin || 0) * 0.5);
    }
    if (this.cine) {
      const t = w.get(this.cine.id); if (!t) return;
      const ang = this.cine.side, k = 1 - this.cine.t / 70;
      const d = 3.4 - k * 0.8;
      v.camera.position.set(t.x + Math.sin(ang) * d, 1.2 + k * 0.4, t.z + Math.cos(ang) * d);
      v.camera.lookAt(t.x, t.y + 0.9, t.z);
    }
  }

  finish(world) {
    const s = this.stats, secs = Math.round((world.tick - s.start) / 60);
    const grade = s.hitsTaken <= 2 && s.retries === 0 ? 'S' : s.hitsTaken <= 6 && s.retries === 0 ? 'A' : s.retries <= 1 ? 'B' : 'C';
    setTimeout(() => this.ctx.complete({ title: 'Lab cleared', grade, tickets: 200, lines: [
      `Difficulty: ${this.diffLabel || 'Normal'} · time ${secs}s · retries ${s.retries}`,
      `Parries ${s.parry} · slips ${s.slip} · clashes ${s.clash} · throws ${s.throws} · hits taken ${s.hitsTaken}`,
      s.retries <= 1 ? 'Pass mark met: cleared by your second try.' : 'Pass mark is clearing it by your second try. Story is always there.'] }), 1400);
  }

  onTimeTap(world, hero) { if (hero.meter < HERO.tapCost) { this.ctx.hud.toast('Not enough TIME'); return; } if (world.time.rewind(HERO.rewindTicks, hero.id)) hero.meter -= HERO.tapCost; }
  onTimeHold(world) { if (!this.holding && world.heroes()[0].meter > 1) { this.holding = true; world.time.enemyScale = HERO.slowScale; this.ctx.events.emit('slow', true); } }
  onTimeRelease(world) { if (!this.holding) return; this.holding = false; world.time.enemyScale = 1; this.ctx.events.emit('slow', false); }
  dispose() { const v = this.ctx?.view; if (v) { v.mannequins = false; v.noGrain = false; } }
}
