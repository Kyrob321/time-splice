// Crowd AI. Enemies circle the nearest hero; only token holders may attack.
import { BTN, AI, ARCH, ATTACKS } from '../config.js';
import { rnd } from '../rng.js';
import { startAttack } from './fighter.js';

export function tickAI(w, e) {
  const cmd = e.aiCmd || (e.aiCmd = { mx: 0, mz: 0, btn: 0, pressed: 0, released: 0 });
  cmd.mx = 0; cmd.mz = 0; cmd.pressed = 0; cmd.btn = 0;
  if (e.state === 'dead' || !e.alive) return;
  const k = w.time.k(e);
  if (e.cool > 0) e.cool -= k;
  if (e.ext.attackDone) { e.ext.attackDone = false; e.ext.nextMove = null; if (e.token) { e.token = false; w.tokens++; } e.cool = AI.cooldown + rnd(w) * 40; }
  if (e.state !== 'idle' && e.state !== 'move') return;

  // target: nearest living hero
  let h = null, hd = 1e9;
  for (const o of w.ents) if (o.kind === 'hero' && o.alive && o.state !== 'dead') { const d = Math.hypot(o.x - e.x, o.z - e.z); if (d < hd) { hd = d; h = o; } }
  if (!h) return;
  const dx = h.x - e.x, dz = h.z - e.z;
  const key = pickMove(w, e, hd), A = ATTACKS[key];

  // grab a token when free
  if (!e.token && e.cool <= 0 && w.tokens > 0 && hd < AI.engageDist && rnd(w) < (w.rules?.aggro ?? 0.04) * k) { e.token = true; w.tokens--; e.ext.tokenT = 0; }

  if (e.token) {
    e.ext.tokenT = (e.ext.tokenT || 0) + k;
    const reach = A.range + e.radius + h.radius + 0.1 + (key === 'h_lunge' ? 4 : 0);
    if (hd > reach) { cmd.mx = dx / hd; cmd.mz = dz / hd; }
    else { e.facing = Math.atan2(dx, dz); startAttack(w, e, key, null); w.events.push({ type: 'enemyWindup', id: e.id }); }
    if (e.ext.tokenT > 300) { e.token = false; w.tokens++; e.cool = AI.cooldown; } // gave up
    return;
  }
  // circle on a ring slot around the hero
  if (e.ai.slot === 0) e.ai.slot = rnd(w) * Math.PI * 2 + 0.001;
  e.ai.slot += (e.ai.strafe || (e.ai.strafe = rnd(w) < 0.5 ? -0.004 : 0.004)) * k;
  const r = AI.ringMin + ((e.id * 7919) % 100) / 100 * (AI.ringMax - AI.ringMin);
  const tx = h.x + Math.sin(e.ai.slot) * r, tz = h.z + Math.cos(e.ai.slot) * r;
  const ox = tx - e.x, oz = tz - e.z, od = Math.hypot(ox, oz);
  if (od > 0.4) { const s = Math.min(1, od / 2) * 0.75; cmd.mx = ox / od * s; cmd.mz = oz / od * s; }
  e.facingLock = Math.atan2(dx, dz);
}

// heavies mix moves (and use the long blue lunge from range); broken arms leave only a weak shove
function pickMove(w, e, dist) {
  const a = ARCH[e.arch];
  if (!a.moves) return a.attack;
  if ((e.ext.limbs?.arms ?? 1) <= 0) return 'h_shove';
  if (!e.ext.nextMove) {
    const r = rnd(w);
    e.ext.nextMove = dist > 3.5 && r < 0.6 ? 'h_lunge' : r < 0.45 ? 'h_hook' : r < 0.8 ? 'h_smash' : 'h_lunge';
  }
  return e.ext.nextMove;
}
