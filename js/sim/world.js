// World: plain-object sim state. Never touches three.js. Same seed + same commands => same result.
import { HERO, ARCH, AI } from '../config.js';
import { tickFighter, resolveCombat, tickProp } from './fighter.js';
import { tickAI } from './ai.js';
import { Timeline } from '../time/timeline.js';
import { tickGhost } from '../time/ghost.js';

export class World {
  constructor(seed = 1, arena = { half: 15, walls: [] }) {
    this.tick = 0;
    this.rng = seed >>> 0;
    this.nextId = 1;
    this.ents = [];          // in id order, always
    this.events = [];        // cleared each tick
    this.arena = arena;      // {half, walls:[{x1,z1,x2,z2}], boxes:[{x,z,hx,hz}]}
    this.tokens = AI.tokens;
    this.time = new Timeline(this);
  }

  spawnHero(x, z, player = 0) {
    return this.add({ kind: 'hero', arch: 'hero', team: 0, player, x, z, hp: HERO.hp, maxHp: HERO.hp, radius: HERO.radius, speed: HERO.speed, meter: HERO.timeMax });
  }
  spawnEnemy(arch, x, z) {
    const a = ARCH[arch];
    return this.add({ kind: 'enemy', arch, team: 1, x, z, hp: a.hp, maxHp: a.hp, radius: a.radius, speed: a.speed });
  }
  add(o) {
    const e = Object.assign({
      id: this.nextId++, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, facing: 0, state: 'idle', stateT: 0,
      atk: null, hit: [], combo: 0, hitstop: 0, timeScale: 1, alive: true, token: false, cool: 0,
      blockT: 0, ai: { slot: 0, strafe: 0 }, meter: 0, ground: true, ext: {},
    }, o);
    this.ents.push(e);
    this.events.push({ type: 'spawn', id: e.id });
    return e;
  }
  get(id) { return this.ents.find(e => e.id === id); }
  heroes() { return this.ents.filter(e => e.kind === 'hero'); }
  enemies() { return this.ents.filter(e => e.kind === 'enemy' && e.alive); }
  standing() { return this.ents.filter(e => e.kind === 'enemy' && e.alive && !['dead', 'ragdoll', 'thrown', 'takedown'].includes(e.state)); }
  ghostsList() { return this.ents.filter(e => e.kind === 'ghost' && e.alive); }

  // cmds: array indexed by player number
  step(cmds) {
    this.events = [];
    this.tick++;
    for (const e of this.ents) {
      if (!e.alive && e.state !== 'dead') continue;
      if (e.kind === 'hero') tickFighter(this, e, cmds[e.player] || null);
      else if (e.kind === 'enemy') { if (!e.ext.scripted) tickAI(this, e); tickFighter(this, e, e.ext.scripted ? e.ext.cmd : e.aiCmd); }
      else if (e.kind === 'ghost' && e.alive) tickGhost(this, e);
      else if (e.kind === 'prop' && e.alive) tickProp(this, e);
    }
    if (this.recorder) this.recorder.capture(this);
    resolveCombat(this);
    this.separate();
    // remove fully dead enemies after their fall
    for (const e of this.ents) if (e.kind === 'enemy' && e.state === 'dead' && e.stateT > 90 && e.alive) { e.alive = false; this.events.push({ type: 'despawn', id: e.id }); }
    this.time.afterStep();
  }

  // push overlapping fighters apart and keep them in the arena
  separate() {
    const L = this.ents.filter(e => e.alive && !['dead', 'ragdoll', 'thrown', 'held', 'takedown'].includes(e.state) && e.kind !== 'ghost' && !e.ext.noCollide);
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j];
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), m = a.radius + b.radius;
      if (d < m && d > 1e-4) { const p = (m - d) / 2, nx = dx / d, nz = dz / d; a.x -= nx * p; a.z -= nz * p; b.x += nx * p; b.z += nz * p; }
    }
    const h = this.arena.half;
    for (const e of L) {
      e.x = Math.max(-h + e.radius, Math.min(h - e.radius, e.x));
      e.z = Math.max(-h + e.radius, Math.min(h - e.radius, e.z));
      for (const b of this.arena.boxes || []) {
        const ox = (b.hx + e.radius) - Math.abs(e.x - b.x), oz = (b.hz + e.radius) - Math.abs(e.z - b.z);
        if (ox > 0 && oz > 0) { if (ox < oz) e.x += Math.sign(e.x - b.x || 1) * ox; else e.z += Math.sign(e.z - b.z || 1) * oz; }
      }
    }
  }

  // Full deep snapshot (checkpoints, rewind ring)
  snapshot() { return { tick: this.tick, rng: this.rng, nextId: this.nextId, tokens: this.tokens, ents: this.ents.map(cloneEnt) }; }
  restore(s) {
    this.tick = s.tick; this.rng = s.rng; this.nextId = s.nextId; this.tokens = s.tokens;
    this.ents = s.ents.map(cloneEnt);
    this.events.push({ type: 'restore' });
  }
}

export function cloneEnt(e) {
  const c = { ...e, hit: e.hit.slice(), ai: { ...e.ai }, ext: { ...e.ext } };
  delete c.aiCmd;
  return c;
}

// FNV-1a over a stable JSON of the sim state (determinism tests)
export function fingerprint(w) {
  const s = JSON.stringify([w.tick, w.rng, w.ents.map(e => [e.id, e.state, e.stateT, e.hp, e.x.toFixed(4), e.z.toFixed(4), e.y.toFixed(4), e.facing.toFixed(4)])]);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16);
}
