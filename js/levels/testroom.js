// Phase 0: the noir yard behind the projection booth. Two waves, checkpoints, TIME tap = 1 s self-rewind, hold = slow the crowd.
import * as THREE from 'three';
import { Level } from './level.js';
import { HERO, DT } from '../config.js';
import { rndRange, rnd } from '../rng.js';
import { register } from '../ui/help.js';

const G = () => window.G;
export const YARD_STEPS = [
  { prompt: 'Move with {MOVE}.', done: st => st.hero && Math.hypot(st.hero.x - G().startPos.x, st.hero.z - G().startPos.z) > 3 },
  { prompt: 'Turn the camera with {CAM}. It also follows you on its own.', done: () => G().camTurn > 0.8 },
  { when: st => st.near, prompt: 'Thugs! Press {LIGHT} three times for a 3-hit combo.', highlight: 'light', done: 'hit', count: 3 },
  { prompt: '{HEAVY} is a slow smash that breaks blocks and knocks down. Land one.', highlight: 'heavy', done: (st, c) => (c.heavyHit || 0) > 0 },
  { when: 'enemyWindup', prompt: 'A thug is winding up. Press {DODGE} while moving to dodge, or press it standing still to block.', highlight: 'dodge', done: (st, c) => (c.dodge || 0) + (c.guard || 0) + (c.parry || 0) > 0 },
  { when: st => st.meter >= 30, prompt: 'Your TIME meter is charged. Tap {TIME} to rewind yourself 1 second. Use it to undo a hit.', highlight: 'time', done: 'rewind' },
  { prompt: 'Now hold {TIME}. The crowd slows down while the meter drains. You stay fast.', highlight: 'time', done: (st, c) => (c.slow || 0) > 0 },
  { prompt: "That's everything. Clear the yard!", done: 'cleared' },
];
register({ id: 'yard', title: 'Training yard', body: 'A practice yard behind the Projection Booth. Beat two waves of thugs. Each wave start is a checkpoint, and if you go down you restart from it, as many times as you like. The yard teaches the moves every film level uses.' });

const HALF = 15;
const BOXES = [{ x: -6, z: 4, hx: 0.9, hz: 0.9 }, { x: 7, z: -3, hx: 1.2, hz: 0.7 }, { x: 4, z: 8, hx: 0.7, hz: 0.7 }, { x: -8, z: -7, hx: 1.4, hz: 0.6 }];
const WAVES = [['runner', 'runner', 'brute'], ['runner', 'runner', 'runner', 'brute', 'runner', 'brute']];

export class TestRoom extends Level {
  constructor() { super(); this.id = 'testroom'; this.accent = 0xe23b2e; this.arena = { half: HALF, boxes: BOXES }; this.guideSteps = YARD_STEPS; this.guideKey = 'yard'; }
  hudText() { return `Wave ${this.wave + 1} · {n} left`; }

  async init(ctx) {
    this.ctx = ctx;
    const { view } = ctx, S = view.scene;
    view.setLevelLook({ fog: 0x707480, fogDensity: 0.04, bg: 0x5a5e68, accent: this.accent });
    // ground: concrete with faint tile lines and light pools, drawn once to a canvas
    const cv = document.createElement('canvas'); cv.width = cv.height = 1024; const g = cv.getContext('2d');
    g.fillStyle = '#5b5d63'; g.fillRect(0, 0, 1024, 1024);
    const pools = [[512, 512, 420], [200, 260, 200], [840, 780, 230], [820, 180, 160]];
    for (const [x, y, r] of pools) { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(235,228,210,.55)'); gr.addColorStop(1, 'rgba(235,228,210,0)'); g.fillStyle = gr; g.fillRect(0, 0, 1024, 1024); }
    g.strokeStyle = 'rgba(20,20,24,.35)'; g.lineWidth = 2;
    for (let i = 0; i <= 1024; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 1024); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(1024, i); g.stroke(); }
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`; g.fillRect(Math.random() * 1024, Math.random() * 1024, 2 + Math.random() * 6, 2 + Math.random() * 6); }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; S.add(ground);
    const outer = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0x3e4047, roughness: 1 }));
    outer.rotation.x = -Math.PI / 2; outer.position.y = -0.02; S.add(outer);
    const ink = new THREE.MeshStandardMaterial({ color: 0x0d0d10, roughness: 1 });
    const edge = new THREE.LineBasicMaterial({ color: this.accent });
    // low walls
    for (const [x, z, w, d] of [[0, HALF, HALF * 2, 0.4], [0, -HALF, HALF * 2, 0.4], [HALF, 0, 0.4, HALF * 2], [-HALF, 0, 0.4, HALF * 2]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.7, d), ink); m.position.set(x, 0.35, z); S.add(m);
    }
    // crates with accent edge lines
    for (const b of BOXES) {
      const geo = new THREE.BoxGeometry(b.hx * 2, 1.3, b.hz * 2);
      const m = new THREE.Mesh(geo, ink); m.position.set(b.x, 0.65, b.z); S.add(m);
      const l = new THREE.LineSegments(new THREE.EdgesGeometry(geo), edge); l.position.copy(m.position); S.add(l);
    }
    // skyline silhouettes beyond the walls, lost in fog
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2, r = 26 + Math.random() * 14, h = 6 + Math.random() * 18;
      const m = new THREE.Mesh(new THREE.BoxGeometry(4 + Math.random() * 5, h, 4 + Math.random() * 5), ink);
      m.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r); S.add(m);
    }
    // lamp posts
    for (const [x, z] of [[0, 0], [-10, -9], [10, 10], [10, -10]]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 5, 6), ink); p.position.set(x * 0.98, 2.5, z * 0.98 + (x === 0 ? 13.5 : 0)); S.add(p);
    }
    // giant projection screen at the north end (the booth throws its light here)
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(14, 6), new THREE.MeshBasicMaterial({ color: 0xe9e4d6, fog: true }));
    scr.position.set(0, 4.5, HALF + 3); scr.rotation.y = Math.PI; S.add(scr);
    this.screen = scr;

    this.wave = 0; this.cleared = false; this.waveDelay = 0;
    this.help = [
      { id: 'yard', title: 'The test yard', body: 'A practice yard behind the Projection Booth. Beat two waves of thugs. Every wave start is a checkpoint, and if you go down you restart from it, as many times as you like.' },
      { id: 'yard-time', title: 'TIME in the yard', body: '<b>Tap TIME</b>: rewind yourself 1 second (costs a third of the meter). Use it to undo a hit you just took or to slip back out of a crowd.<br><b>Hold TIME</b>: the crowd slows to a crawl while your meter drains. You keep full speed.<br>The meter refills slowly, and faster every time you land a hit or parry.' },
    ];
  }

  start(world) {
    const hero = world.spawnHero(0, -9);
    hero.facing = 0;
    this.spawnWave(world, 0);
    return hero;
  }

  spawnWave(world, n) {
    this.wave = n;
    for (const arch of WAVES[n]) {
      const a = rnd(world) * Math.PI - Math.PI / 2, r = rndRange(world, 7, 11);
      world.spawnEnemy(arch, Math.sin(a) * r, 4 + Math.cos(a) * r * 0.6);
    }
    this.saveCheckpoint(world, n === 0 ? 'Wave 1' : 'Checkpoint: Wave 2');
    this.ctx?.events.emit('wave', n);
  }

  tick(world) {
    const hero = world.heroes()[0]; if (!hero) return;
    hero.meter = Math.min(HERO.timeMax, hero.meter + HERO.timeRegen * DT);
    if (this.holding) {
      hero.meter -= HERO.holdCostPerS * DT;
      if (hero.meter <= 0) { hero.meter = 0; this.onTimeRelease(world); }
    }
  }

  afterTick(world) {
    if (this.cleared) return;
    if (world.enemies().length === 0) {
      if (this.wave + 1 < WAVES.length) {
        this.waveDelay += 1;
        if (this.waveDelay === 1) this.ctx?.hud.toast('Wave clear!');
        if (this.waveDelay > 90) { this.waveDelay = 0; this.spawnWave(world, this.wave + 1); }
      } else { this.cleared = true; this.ctx?.events.emit('cleared'); this.ctx?.hud.toast('Yard clear!', 2); setTimeout(() => this.ctx?.complete({ title: 'Yard clear', tickets: 100, lines: ['That is the core fight. Every film level builds on it with its own TIME trick.'] }), 1600); }
    }
  }

  onTimeTap(world, hero) {
    if (hero.meter < HERO.tapCost) { this.ctx?.hud.toast('Not enough TIME'); return; }
    if (world.time.rewind(HERO.rewindTicks, hero.id)) hero.meter -= HERO.tapCost;
  }
  onTimeHold(world, hero) {
    if (hero.meter <= 1) return;
    if (!this.holding) { this.holding = true; world.time.enemyScale = HERO.slowScale; this.ctx?.events.emit('slow', true); }
  }
  onTimeRelease(world) {
    if (!this.holding) return;
    this.holding = false; world.time.enemyScale = 1; this.ctx?.events.emit('slow', false);
  }
  onDeath(world) { this.holding = false; super.onDeath(world); }
}
