// Ghosts: record an actor's compact frames each tick, then play them back (forward or reversed)
// as a non-simulated entity that still lands real hits (combat reads its state/atk/facing).
// Track frame: [x, y, z, facing, stateCode, stateT, atkCode, atkSerial]
import { ATTACKS } from '../config.js';

export const STATES = ['idle', 'move', 'jump', 'attack', 'dodge', 'block', 'hitstun', 'knockdown', 'getup', 'dead'];
const atkKeys = () => Object.keys(ATTACKS); // levels may add attacks at load time

export class Recorder {
  constructor() { this.tracks = new Map(); }   // id -> {frames: [], serial, lastAtk}
  start(id) { this.tracks.set(id, { frames: [], serial: 0, lastKey: '' }); }
  stop(id) { const t = this.tracks.get(id); this.tracks.delete(id); return t ? t.frames : []; }
  capture(world) {
    for (const [id, t] of this.tracks) {
      const e = world.get(id); if (!e) continue;
      if (e.state === 'attack' && e.stateT < 1.01) { t.serial++; t.lastStart = world.tick; }
      t.frames.push([e.x, e.y, e.z, e.facing, STATES.indexOf(e.state), e.stateT, e.atk ? atkKeys().indexOf(e.atk) : -1, t.serial]);
    }
  }
}

// Spawn a ghost that plays `frames`. opts: {dir: 1|-1, team: 0, look: 'ghost', touchDamage: 0, loop: false, speed: 1}
export function spawnGhost(world, frames, opts = {}) {
  const g = world.add({ kind: 'ghost', team: opts.team ?? 0, arch: 'ghost', hp: 1, maxHp: 1, radius: 0.4, speed: 0 });
  g.ext = { frames, i: opts.dir === -1 ? frames.length - 1 : 0, dir: opts.dir || 1, touch: opts.touchDamage || 0, touchCool: 0, loop: !!opts.loop, look: opts.look || 'ghost', serial: -1, speed: opts.speed || 1, acc: 0 };
  applyFrame(g, frames[g.ext.i]);
  world.ghosts = (world.ghosts || 0) + 1;
  return g;
}

function applyFrame(g, f) {
  if (!f) return;
  g.x = f[0]; g.y = f[1]; g.z = f[2]; g.facing = f[3];
  g.state = STATES[f[4]] || 'idle'; g.stateT = f[5]; g.atk = f[6] >= 0 ? atkKeys()[f[6]] : null;
  if (g.ext.dir === -1) g.facing += Math.PI; // walking backwards through time: the body faces where it came from
  if (f[7] !== g.ext.serial) { g.ext.serial = f[7]; g.hit = []; }
}

// Called by world.step for every ghost, before combat.
export function tickGhost(world, g) {
  const x = g.ext;
  if (g.hitstop > 0) { g.hitstop--; return; }
  x.acc += x.speed * world.time.scale;
  while (x.acc >= 1) {
    x.acc -= 1; x.i += x.dir;
    if (x.i < 0 || x.i >= x.frames.length) {
      if (x.loop) x.i = x.dir === 1 ? 0 : x.frames.length - 1;
      else { g.alive = false; world.events.push({ type: 'ghostEnd', id: g.id }); return; }
    }
  }
  const f = x.frames[x.i]; applyFrame(g, f);
  if (x.dir === -1 && g.state === 'attack') {
    // reversed playback: re-express the stateT forward so the attack's active window still lands
    g.stateT = f[5];
  }
  if (x.touch && x.touchCool <= 0) {
    for (const h of world.ents) {
      if (h.kind !== 'hero' || !h.alive || h.state === 'dead') continue;
      if (Math.hypot(h.x - g.x, h.z - g.z) < 0.75 && Math.abs(h.y - g.y) < 1) {
        h.hp = Math.max(0, h.hp - x.touch); x.touchCool = 45;
        h.vx = (h.x - g.x) * 8; h.vz = (h.z - g.z) * 8;
        world.events.push({ type: 'ghostTouch', id: h.id, x: h.x, y: 1.2, z: h.z });
        if (h.hp <= 0) { h.state = 'dead'; h.stateT = 0; world.events.push({ type: 'heroDown', id: h.id }); }
      }
    }
  }
  if (x.touchCool > 0) x.touchCool--;
}
