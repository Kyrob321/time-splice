// Shared fighter state machine (hero + enemies) and hit resolution.
import { DT, BTN, HERO, ATTACKS } from '../config.js';

const NULL_CMD = { mx: 0, mz: 0, btn: 0, pressed: 0, released: 0, timeTap: false, timeHold: false, holdT: 0 };
const fwdX = f => Math.sin(f), fwdZ = f => Math.cos(f);
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
export const turnToward = (f, target, rate) => f + Math.max(-rate, Math.min(rate, wrap(target - f)));

export function isInvuln(e) {
  if (e.state === 'dodge') return e.stateT >= HERO.dodgeInvuln[0] && e.stateT <= HERO.dodgeInvuln[1];
  return e.state === 'getup' || e.state === 'dead' || (e.state === 'knockdown' && e.ground && e.stateT > 8);
}
export function attackPhase(e) {
  const A = ATTACKS[e.atk]; if (!A) return null;
  const t = e.stateT;
  return t < A.startup ? 'startup' : t < A.startup + A.active ? 'active' : 'recovery';
}

function setState(e, s) { e.state = s; e.stateT = 0; }

export function startAttack(w, e, key, cmd) {
  const A = ATTACKS[key];
  e.atk = key; e.hit = []; setState(e, 'attack');
  // auto-aim: nearest foe in a 120 degree cone around stick (or facing) within 4.5 m
  const stick = cmd && Math.hypot(cmd.mx, cmd.mz) > 0.3;
  const ref = stick ? Math.atan2(cmd.mx, cmd.mz) : e.facing;
  let best = null, bestD = 1e9;
  for (const o of w.ents) {
    if (!o.alive || o.team === e.team || o.state === 'dead') continue;
    const dx = o.x - e.x, dz = o.z - e.z, d = Math.hypot(dx, dz);
    if (d > 4.5) continue;
    const off = Math.abs(wrap(Math.atan2(dx, dz) - ref));
    if (off > Math.PI / 3 && d > 1.4) continue;
    const score = d + off * 1.5;
    if (score < bestD) { bestD = score; best = o; }
  }
  if (best) e.facing = Math.atan2(best.x - e.x, best.z - e.z);
  else if (stick) e.facing = ref;
  const dist = best ? Math.max(0, Math.hypot(best.x - e.x, best.z - e.z) - (e.radius + best.radius) - 0.4) : 2;
  e.lungeV = Math.min(A.lunge, dist / Math.max(1, A.startup) * 60);
  e.combo = key.startsWith('light') ? e.combo + 1 : e.combo;
  w.events.push({ type: 'swing', id: e.id, atk: key });
}

export function tickFighter(w, e, cmd) {
  cmd = cmd || NULL_CMD;
  if (e.hitstop > 0) { e.hitstop--; return; }
  const k = w.time.k(e), dt = DT * k;
  e.stateT += k;
  if (cmd.pressed) { e.buf = cmd.pressed; e.bufT = 10; } else if (e.bufT > 0) { e.bufT -= k; if (e.bufT <= 0) e.buf = 0; }
  const m = Math.hypot(cmd.mx, cmd.mz);
  const want = b => (e.buf & b) !== 0;
  const consume = () => { e.buf = 0; e.bufT = 0; };
  let control = false; // free movement this tick

  switch (e.state) {
    case 'idle': case 'move': case 'jump': {
      control = true;
      if (want(BTN.LIGHT)) { consume(); startAttack(w, e, 'light1', cmd); break; }
      if (want(BTN.HEAVY) && e.ground) { consume(); startAttack(w, e, 'heavy', cmd); break; }
      if (want(BTN.DODGE) && e.ground) {
        consume();
        if (m > 0.3) { setState(e, 'dodge'); e.facing = Math.atan2(cmd.mx, cmd.mz); e.vx = cmd.mx / m * HERO.dodgeSpeed; e.vz = cmd.mz / m * HERO.dodgeSpeed; w.events.push({ type: 'dodge', id: e.id }); }
        else { setState(e, 'block'); e.blockT = 0; w.events.push({ type: 'guard', id: e.id }); }
        break;
      }
      if (want(BTN.JUMP) && e.ground) { consume(); e.vy = HERO.jumpV; e.ground = false; setState(e, 'jump'); w.events.push({ type: 'jump', id: e.id }); }
      if (e.state !== 'jump') e.state = m > 0.1 ? 'move' : 'idle';
      break;
    }
    case 'attack': {
      const A = ATTACKS[e.atk], t = e.stateT;
      if (t < A.startup) { e.vx = fwdX(e.facing) * e.lungeV; e.vz = fwdZ(e.facing) * e.lungeV; }
      else friction(e, dt, 14);
      if (A.cancel && t >= A.cancel[0] && t <= A.cancel[1] && e.buf) {
        if (want(BTN.LIGHT) && e.atk === 'light1') { consume(); startAttack(w, e, 'light2', cmd); break; }
        if (want(BTN.LIGHT) && e.atk === 'light2') { consume(); startAttack(w, e, 'light3', cmd); break; }
        if (want(BTN.HEAVY) && e.atk !== 'heavy') { consume(); startAttack(w, e, 'heavy', cmd); break; }
        if (want(BTN.DODGE) && m > 0.3) { consume(); setState(e, 'dodge'); e.atk = null; e.facing = Math.atan2(cmd.mx, cmd.mz); e.vx = cmd.mx / m * HERO.dodgeSpeed; e.vz = cmd.mz / m * HERO.dodgeSpeed; break; }
      }
      if (t >= A.startup + A.active + A.recovery) { e.atk = null; e.combo = 0; setState(e, 'idle'); if (e.kind === 'enemy') e.ext.attackDone = true; }
      break;
    }
    case 'dodge':
      if (e.stateT > HERO.dodgeTicks * 0.6) friction(e, dt, 12);
      if (e.stateT >= HERO.dodgeTicks) setState(e, 'idle');
      break;
    case 'block':
      e.blockT += k; friction(e, dt, 16);
      if (!(cmd.btn & BTN.DODGE) && e.stateT > 6) setState(e, 'idle');
      break;
    case 'hitstun':
      friction(e, dt, 6);
      if (e.stateT >= (e.stun || 16)) setState(e, 'idle');
      break;
    case 'knockdown':
      if (e.ground) friction(e, dt, 8);
      if (e.ground && e.stateT >= 55) setState(e, 'getup');
      break;
    case 'getup':
      if (e.stateT >= 18) setState(e, 'idle');
      break;
    case 'dead':
      if (e.ground) friction(e, dt, 6);
      break;
  }

  if (control) {
    const sp = e.speed * (e.state === 'jump' ? 0.85 : 1);
    const tx = cmd.mx * sp, tz = cmd.mz * sp, a = HERO.accel * dt;
    e.vx += Math.max(-a, Math.min(a, tx - e.vx));
    e.vz += Math.max(-a, Math.min(a, tz - e.vz));
    if (e.kind === 'enemy' && e.facingLock != null) e.facing = turnToward(e.facing, e.facingLock, 0.2 * k);
    else if (m > 0.1) e.facing = turnToward(e.facing, Math.atan2(cmd.mx, cmd.mz), 0.35 * k);
  }
  // integrate
  e.x += e.vx * dt; e.z += e.vz * dt;
  if (!e.ground || e.vy > 0) {
    e.y += e.vy * dt; e.vy -= HERO.gravity * dt;
    if (e.y <= 0) { e.y = 0; e.vy = 0; if (!e.ground) { e.ground = true; w.events.push({ type: 'land', id: e.id }); if (e.state === 'jump') setState(e, 'idle'); } }
  }
}

function friction(e, dt, f) { const s = Math.max(0, 1 - f * dt); e.vx *= s; e.vz *= s; }

export function resolveCombat(w) {
  for (const e of w.ents) {
    if (!e.alive || e.state !== 'attack' || e.hitstop > 0 || attackPhase(e) !== 'active') continue;
    const A = ATTACKS[e.atk];
    const px = e.x + fwdX(e.facing) * A.range, pz = e.z + fwdZ(e.facing) * A.range;
    for (const t of w.ents) {
      if (!t.alive || t.team === e.team || t.kind === 'ghost' || t.state === 'dead' || e.hit.includes(t.id) || isInvuln(t) || t.ext.noHit) continue;
      if (Math.hypot(t.x - px, t.z - pz) > A.radius + t.radius * 0.7 || Math.abs(t.y - e.y) > 1.6) continue;
      e.hit.push(t.id);
      const dx = t.x - e.x, dz = t.z - e.z, d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d;
      const facingAttacker = fwdX(t.facing) * -nx + fwdZ(t.facing) * -nz > 0.2;
      if (t.state === 'block' && facingAttacker) {
        if (t.blockT < 8) { // parry
          setState(e, 'hitstun'); e.stun = 36; e.atk = null; e.hitstop = 10; t.hitstop = 10;
          t.meter = Math.min(HERO.timeMax, t.meter + HERO.timeOnHit * 2);
          w.events.push({ type: 'parry', a: t.id, t: e.id, x: (e.x + t.x) / 2, y: 1.2, z: (e.z + t.z) / 2 });
          continue;
        }
        if (!A.guardBreak) {
          t.vx = nx * A.kb * 0.6; t.vz = nz * A.kb * 0.6; t.hitstop = e.hitstop = A.hitstop;
          w.events.push({ type: 'block', a: e.id, t: t.id, x: px, y: 1.2, z: pz });
          continue;
        }
        w.events.push({ type: 'guardbreak', a: e.id, t: t.id });
      }
      const dmg = A.dmg * (e.ext.dmgMul || 1) * (t.ext.takeMul || 1);
      t.hp = Math.max(0, t.hp - dmg);
      t.vx = nx * A.kb; t.vz = nz * A.kb;
      if (A.launch || t.hp <= 0) { t.vy = A.launch || 4; t.ground = false; }
      if (t.token) { t.token = false; w.tokens++; }
      t.atk = null; t.stun = A.stun;
      setState(t, t.hp <= 0 ? 'dead' : A.knockdown ? 'knockdown' : 'hitstun');
      e.hitstop = A.hitstop; t.hitstop = A.hitstop;
      if (e.kind === 'hero') e.meter = Math.min(HERO.timeMax, e.meter + HERO.timeOnHit);
      w.events.push({ type: 'hit', a: e.id, t: t.id, dmg, ghost: e.kind === 'ghost', heavy: !!A.knockdown, ko: t.hp <= 0, x: t.x, y: t.y + 1.1, z: t.z });
      if (t.hp <= 0) w.events.push({ type: t.kind === 'hero' ? 'heroDown' : 'ko', id: t.id });
    }
  }
}
