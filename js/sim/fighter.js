// Shared fighter state machine (hero + enemies) and hit resolution. Combat v2:
// Guard = parry window then block; Guard + direction = slip (perfect slip if just before a hit);
// clash = your punch meets theirs; grunts drop in one hit; heavies take limb damage; Heavy near a grunt = grab, release = throw.
import { DT, BTN, HERO, ATTACKS, ARCH } from '../config.js';

const NULL_CMD = { mx: 0, mz: 0, btn: 0, pressed: 0, released: 0, timeTap: false, timeHold: false, holdT: 0 };
const fwdX = f => Math.sin(f), fwdZ = f => Math.cos(f);
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
export const turnToward = (f, target, rate) => f + Math.max(-rate, Math.min(rate, wrap(target - f)));
const HERO_LIGHTS = ['light1', 'light2', 'light3'];
const win = w => (w.rules?.win ?? 8);   // parry / slip / clash window, ticks

export function isInvuln(e) {
  if (e.state === 'dodge') return e.stateT >= HERO.dodgeInvuln[0] && e.stateT <= (e.ext.longRoll ? 34 : HERO.dodgeInvuln[1]);
  return ['getup', 'dead', 'ragdoll', 'held', 'thrown', 'takedown'].includes(e.state) || (e.state === 'knockdown' && e.ground && e.stateT > 8);
}
const su = e => e.su ?? ATTACKS[e.atk]?.startup ?? 0;
export function attackPhase(e) {
  const A = ATTACKS[e.atk]; if (!A) return null;
  const t = e.stateT, s = su(e);
  return t < s ? 'startup' : t < s + A.active ? 'active' : 'recovery';
}
function setState(e, s) { e.state = s; e.stateT = 0; }

export function startAttack(w, e, key, cmd) {
  const A = ATTACKS[key];
  e.atk = key; e.hit = []; setState(e, 'attack');
  e.su = e.kind === 'enemy' ? Math.round(A.startup * (w.rules?.windup ?? 1)) : A.startup;
  // auto-aim: nearest foe in a 120 degree cone around stick (or facing) within 4.5 m
  const stick = cmd && Math.hypot(cmd.mx, cmd.mz) > 0.3;
  const ref = stick ? Math.atan2(cmd.mx, cmd.mz) : e.facing;
  let best = null, bestD = 1e9;
  for (const o of w.ents) {
    if (!o.alive || o.team === e.team || o.kind === 'ghost' || o.kind === 'prop' || ['dead', 'ragdoll', 'thrown', 'held'].includes(o.state)) continue;
    const dx = o.x - e.x, dz = o.z - e.z, d = Math.hypot(dx, dz);
    if (d > 4.5) continue;
    const off = Math.abs(wrap(Math.atan2(dx, dz) - ref));
    if (off > Math.PI / 3 && d > 1.4) continue;
    const score = d + off * 1.5;
    if (score < bestD) { bestD = score; best = o; }
  }
  if (e.ext.counterTarget) { const t = w.get(e.ext.counterTarget); if (t) best = t; e.ext.counterTarget = 0; }
  if (best) e.facing = Math.atan2(best.x - e.x, best.z - e.z);
  else if (stick) e.facing = ref;
  const dist = best ? Math.max(0, Math.hypot(best.x - e.x, best.z - e.z) - (e.radius + best.radius) - 0.4) : 2;
  e.lungeV = Math.min(A.lunge, dist / Math.max(1, e.su) * 60);
  e.combo = key.startsWith('light') ? e.combo + 1 : e.combo;
  w.events.push({ type: e.kind === 'enemy' ? 'windup' : 'swing', id: e.id, atk: key, family: A.family || 'strike' });
}

function grabbable(w, e) {
  let best = null, bd = 1.8;
  for (const o of w.ents) {
    if (!o.alive || o.team === e.team || o.kind !== 'enemy') continue;
    const ok = (ARCH[o.arch]?.oneShot && !['ragdoll', 'dead', 'held', 'thrown'].includes(o.state)) || o.state === 'kneel';
    if (!ok) continue;
    const dx = o.x - e.x, dz = o.z - e.z, d = Math.hypot(dx, dz);
    if (d < bd && Math.abs(wrap(Math.atan2(dx, dz) - e.facing)) < 1.3) { bd = d; best = o; }
  }
  return best;
}

export function tickFighter(w, e, cmd) {
  cmd = cmd || NULL_CMD;
  if (e.hitstop > 0) { e.hitstop--; return; }
  const k = w.time.k(e), dt = DT * k;
  e.stateT += k;
  if (e.guardLock > 0) e.guardLock -= k;
  if (cmd.pressed) { e.buf = cmd.pressed; e.bufT = 10; } else if (e.bufT > 0) { e.bufT -= k; if (e.bufT <= 0) e.buf = 0; }
  const m = Math.hypot(cmd.mx, cmd.mz);
  const want = b => (e.buf & b) !== 0;
  const consume = () => { e.buf = 0; e.bufT = 0; };
  let control = false;

  const guardPress = () => {
    consume();
    if (m > 0.3) { setState(e, 'dodge'); e.ext.longRoll = false; e.facing = Math.atan2(cmd.mx, cmd.mz); e.vx = cmd.mx / m * HERO.dodgeSpeed; e.vz = cmd.mz / m * HERO.dodgeSpeed; w.events.push({ type: 'dodge', id: e.id }); }
    else {
      setState(e, 'block');
      // anti-mash: pressing Guard again too soon raises a late guard with no parry window
      e.blockT = e.guardLock > 0 ? 99 : 0; e.guardLock = 24;
      w.events.push({ type: 'guard', id: e.id });
    }
  };

  switch (e.state) {
    case 'idle': case 'move': case 'jump': {
      control = true;
      if (want(BTN.LIGHT)) { consume(); startAttack(w, e, 'light1', cmd); break; }
      if (want(BTN.HEAVY) && e.ground) {
        consume();
        const g = e.kind === 'hero' && w.rules?.grabs ? grabbable(w, e) : null;
        if (g) { grab(w, e, g); break; }
        startAttack(w, e, 'heavy', cmd); break;
      }
      if (want(BTN.DODGE) && e.ground) { guardPress(); break; }
      if (want(BTN.JUMP) && e.ground) { consume(); e.vy = HERO.jumpV; e.ground = false; setState(e, 'jump'); w.events.push({ type: 'jump', id: e.id }); }
      if (e.state !== 'jump') e.state = m > 0.1 ? 'move' : 'idle';
      break;
    }
    case 'attack': {
      const A = ATTACKS[e.atk], t = e.stateT, s = su(e);
      if (t < s) { e.vx = fwdX(e.facing) * e.lungeV; e.vz = fwdZ(e.facing) * e.lungeV; }
      else friction(e, dt, 14);
      if (A.cancel && t >= A.cancel[0] && t <= A.cancel[1] && e.buf) {
        if (want(BTN.LIGHT) && e.atk === 'light1') { consume(); startAttack(w, e, 'light2', cmd); break; }
        if (want(BTN.LIGHT) && e.atk === 'light2') { consume(); startAttack(w, e, 'light3', cmd); break; }
        if (want(BTN.HEAVY) && e.atk !== 'heavy') { consume(); startAttack(w, e, 'heavy', cmd); break; }
        if (want(BTN.DODGE)) { e.atk = null; guardPress(); break; }
      }
      if (t >= s + A.active + A.recovery) { e.atk = null; e.combo = 0; setState(e, 'idle'); if (e.kind === 'enemy') e.ext.attackDone = true; }
      break;
    }
    case 'dodge':
      if (e.stateT > HERO.dodgeTicks * 0.6) friction(e, dt, 12);
      if (e.stateT >= (e.ext.longRoll ? 36 : HERO.dodgeTicks)) { e.ext.longRoll = false; setState(e, 'idle'); }
      break;
    case 'block':
      e.blockT += k; friction(e, dt, 16);
      if (!(cmd.btn & BTN.DODGE) && e.stateT > 6) setState(e, 'idle');
      break;
    case 'hitstun':
      friction(e, dt, 6);
      if (e.stateT >= (e.stun || 16)) setState(e, e.ext.kneeling ? 'kneel' : 'idle');
      break;
    case 'knockdown':
      if (e.ground) friction(e, dt, 8);
      if (e.ground && e.stateT >= 55) setState(e, 'getup');
      break;
    case 'getup':
      if (e.stateT >= 18) setState(e, 'idle');
      break;
    case 'kneel':      // a heavy with broken legs: slow, can still swing weakly, waiting for a takedown
      friction(e, dt, 10);
      break;
    case 'grab': {     // hero holding a grunt: move slowly, Light = knee, release Heavy = throw
      control = true;
      const t = w.get(e.ext.holding);
      if (!t || t.state !== 'held') { setState(e, 'idle'); break; }
      if (want(BTN.LIGHT)) { consume(); knockOut(w, t, fwdX(e.facing) * 4, fwdZ(e.facing) * 4, e); setState(e, 'idle'); break; }
      if (!(cmd.btn & BTN.HEAVY) || e.stateT > 150) { throwIt(w, e, t, cmd); setState(e, 'idle'); }
      break;
    }
    case 'held':
      break;
    case 'takedown': {  // scripted finisher: wall slam, ledge throw or ground slam
      const by = w.get(e.ext.tdBy), kind = e.ext.tdKind;
      if (kind === 'wall' && w.nearWall) { const wv = w.nearWall(e.x, e.z); if (wv && e.stateT < 40) { e.x += wv.x * 0.09 * k; e.z += wv.z * 0.09 * k; } }
      if (kind === 'ledge' && w.nearLedge) { const lv = w.nearLedge(e.x, e.z); if (lv && e.stateT > 20) { e.x += lv.x * 0.12 * k; e.z += lv.z * 0.12 * k; e.y = Math.max(0, 0.6 - (e.stateT - 40) * 0.05); } }
      if (e.stateT >= 40 && !e.ext.tdHit) { e.ext.tdHit = true; w.events.push({ type: 'takedownImpact', id: e.id, kind, x: e.x, y: 1.2, z: e.z }); }
      if (e.stateT >= 70) {
        if (kind === 'ledge') { e.alive = false; w.events.push({ type: 'splash', id: e.id, x: e.x, z: e.z }); }
        else { e.hp = 0; setState(e, 'dead'); e.stateT = 40; }
        w.events.push({ type: 'ko', id: e.id, by: by?.id, boss: true, x: e.x, y: 1, z: e.z });
      }
      break;
    }
    case 'thrown': case 'ragdoll':
      flyBody(w, e, dt);
      break;
    case 'dead':
      if (e.ground) friction(e, dt, 6);
      break;
  }

  if (control) {
    const sp = e.speed * (e.state === 'jump' ? 0.85 : e.state === 'grab' ? 0.5 : 1);
    const tx = cmd.mx * sp, tz = cmd.mz * sp, a = HERO.accel * dt;
    e.vx += Math.max(-a, Math.min(a, tx - e.vx));
    e.vz += Math.max(-a, Math.min(a, tz - e.vz));
    if (e.kind === 'enemy' && e.facingLock != null) e.facing = turnToward(e.facing, e.facingLock, 0.2 * k);
    else if (m > 0.1) e.facing = turnToward(e.facing, Math.atan2(cmd.mx, cmd.mz), 0.35 * k);
  }
  if (e.state === 'thrown' || e.state === 'ragdoll') return; // flyBody integrates
  e.x += e.vx * dt; e.z += e.vz * dt;
  if (!e.ground || e.vy > 0) {
    e.y += e.vy * dt; e.vy -= HERO.gravity * dt;
    if (e.y <= 0) { e.y = 0; e.vy = 0; if (!e.ground) { e.ground = true; w.events.push({ type: 'land', id: e.id }); if (e.state === 'jump') setState(e, 'idle'); } }
  }
  // a held body rides in front of the holder
  if (e.state === 'grab') { const t = w.get(e.ext.holding); if (t) { t.x = e.x + fwdX(e.facing) * 0.85; t.z = e.z + fwdZ(e.facing) * 0.85; t.y = 0.35; t.facing = e.facing + Math.PI; } }
}

function friction(e, dt, f) { const s = Math.max(0, 1 - f * dt); e.vx *= s; e.vz *= s; }

// ---- grabs, throws, ragdolls ----
function grab(w, e, t) {
  if (t.token) { t.token = false; w.tokens++; }
  if (t.state === 'kneel') { // takedown on a broken heavy: wall, ledge or ground, chosen by what is near
    const kind = w.nearWall?.(t.x, t.z) ? 'wall' : w.nearLedge?.(t.x, t.z) ? 'ledge' : 'normal';
    setState(t, 'takedown'); t.ext.tdKind = kind; t.ext.tdBy = e.id; setState(e, 'attack'); e.atk = 'counter'; e.su = 6; e.hit = [t.id];
    w.events.push({ type: 'takedown', id: t.id, by: e.id, kind, x: t.x, z: t.z });
    return;
  }
  setState(e, 'grab'); e.ext.holding = t.id; setState(t, 'held'); t.atk = null; t.vx = t.vz = 0;
  w.events.push({ type: 'grab', id: t.id, by: e.id });
}
function throwIt(w, e, t, cmd) {
  const m = Math.hypot(cmd.mx, cmd.mz), dir = m > 0.3 ? Math.atan2(cmd.mx, cmd.mz) : e.facing;
  setState(t, 'thrown'); t.vx = Math.sin(dir) * 15; t.vz = Math.cos(dir) * 15; t.vy = 3.5; t.y = 0.9; t.ground = false; t.ext.thrower = e.id; t.ext.spin = 0;
  e.ext.holding = 0;
  w.events.push({ type: 'throw', id: t.id, by: e.id });
}
export function knockOut(w, t, vx, vz, by) {
  if (t.token) { t.token = false; w.tokens++; }
  t.hp = 0; t.atk = null; setState(t, 'ragdoll'); t.vx = vx * 1.6; t.vz = vz * 1.6; t.vy = 4.5; t.ground = false; t.ext.spin = (Math.random() - 0.5) * 0.5;
  w.events.push({ type: 'ko', id: t.id, by: by?.id, x: t.x, y: 1, z: t.z });
}
// thrown and knocked-out bodies tumble, bounce off containers, bowl over other enemies
function flyBody(w, e, dt) {
  e.x += e.vx * dt; e.z += e.vz * dt; e.y += e.vy * dt; e.vy -= HERO.gravity * dt;
  e.ext.spin = (e.ext.spin || 0) + Math.hypot(e.vx, e.vz) * dt * 0.9;
  if (w.isWater?.(e.x, e.z) && e.y < 0.3) { e.alive = false; w.events.push({ type: 'splash', id: e.id, x: e.x, z: e.z }); return; }
  if (e.y <= 0) { e.y = 0; e.vy = Math.abs(e.vy) > 3 ? -e.vy * 0.3 : 0; e.vx *= 0.6; e.vz *= 0.6; e.ground = e.vy === 0; }
  for (const b of w.arena.boxes || []) {
    if (e.y > (b.h ?? 3)) continue;
    const ox = (b.hx + 0.3) - Math.abs(e.x - b.x), oz = (b.hz + 0.3) - Math.abs(e.z - b.z);
    if (ox > 0 && oz > 0) {
      const hard = Math.hypot(e.vx, e.vz) > 5;
      if (ox < oz) { e.x += Math.sign(e.x - b.x || 1) * ox; e.vx = -e.vx * 0.35; } else { e.z += Math.sign(e.z - b.z || 1) * oz; e.vz = -e.vz * 0.35; }
      if (hard) w.events.push({ type: 'wallSlam', id: e.id, x: e.x, y: e.y + 0.8, z: e.z });
      if (e.state === 'thrown') { e.state = 'ragdoll'; }
    }
  }
  if (e.state === 'thrown') { // bowl over whoever is in the way
    for (const o of w.ents) {
      if (o === e || !o.alive || o.kind !== 'enemy' || ['ragdoll', 'dead', 'thrown', 'held', 'takedown'].includes(o.state)) continue;
      if (Math.hypot(o.x - e.x, o.z - e.z) < 0.9 && e.y < 1.8) {
        const thrower = w.get(e.ext.thrower);
        if (ARCH[o.arch]?.oneShot) knockOut(w, o, e.vx * 0.5, e.vz * 0.5, thrower);
        else limbHit(w, o, 'legs', thrower, e);
        w.events.push({ type: 'hit', a: e.ext.thrower, t: o.id, dmg: 0, heavy: true, ko: o.hp <= 0, x: o.x, y: 1.1, z: o.z });
        e.vx *= 0.5; e.vz *= 0.5;
      }
    }
  }
  if (e.ground && Math.hypot(e.vx, e.vz) < 0.4) { e.state = e.state === 'thrown' ? 'ragdoll' : e.state; if (e.hp <= 0 || ARCH[e.arch]?.oneShot) { e.state = 'dead'; e.stateT = 50; } else e.state = 'knockdown'; }
}

// heavies: limb damage. arms broken = only weak shoves; legs broken = kneels, ready for a takedown
function limbHit(w, t, limb, by, src) {
  const L = t.ext.limbs || (t.ext.limbs = { ...(ARCH[t.arch]?.limbs || { arms: 3, legs: 3 }) });
  if (L[limb] <= 0) limb = limb === 'arms' ? 'legs' : 'arms';
  if (L[limb] <= 0) return;
  L[limb]--; t.hp = Math.max(1, t.hp - 10);
  if (L[limb] === 0) {
    w.events.push({ type: limb === 'arms' ? 'armsBroken' : 'legsBroken', id: t.id, x: t.x, y: 1.4, z: t.z });
    if (limb === 'legs') { t.ext.kneeling = true; if (t.token) { t.token = false; w.tokens++; } setState(t, 'kneel'); t.atk = null; }
  }
}

export function resolveCombat(w) {
  const W = win(w);
  for (const e of w.ents) {
    if (!e.alive || e.state !== 'attack' || e.hitstop > 0 || attackPhase(e) !== 'active') continue;
    const A = ATTACKS[e.atk], fam = A.family || 'strike';
    const px = e.x + fwdX(e.facing) * A.range, pz = e.z + fwdZ(e.facing) * A.range;
    for (const t of w.ents) {
      if (!t.alive || t.team === e.team || t.kind === 'ghost' || t.state === 'dead' || e.hit.includes(t.id) || t.ext.noHit) continue;
      if (t.kind === 'prop') { if (Math.hypot(t.x - px, t.z - pz) < A.radius + 0.5) { e.hit.push(t.id); kickProp(w, t, e); } continue; }
      const reach = A.radius + t.radius * 0.7, dist = Math.hypot(t.x - px, t.z - pz);
      // perfect slip: dodged within the window just before this hit would have landed
      if (t.state === 'dodge' && t.kind === 'hero' && e.kind === 'enemy' && dist < reach + 1.2 && t.stateT <= W + 3 && !t.ext.slipped) {
        t.ext.slipped = true; e.hit.push(t.id);
        setState(e, 'hitstun'); e.stun = 42; e.atk = null; e.vx = e.vz = 0;
        if (e.token) { e.token = false; w.tokens++; }
        t.meter = Math.min(HERO.timeMax, t.meter + HERO.timeOnHit);
        w.events.push({ type: 'slip', a: t.id, t: e.id, x: t.x, y: 1.1, z: t.z });
        continue;
      }
      if (isInvuln(t)) continue;
      if (dist > reach || Math.abs(t.y - e.y) > 1.6) continue;
      e.hit.push(t.id);
      const dx = t.x - e.x, dz = t.z - e.z, d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d;
      const facingAttacker = fwdX(t.facing) * -nx + fwdZ(t.facing) * -nz > 0.2;
      // clash: your punch meets theirs on time (not against smashes)
      if (e.kind === 'enemy' && t.kind === 'hero' && t.state === 'attack' && HERO_LIGHTS.includes(t.atk) && fam !== 'smash' && Math.abs(t.stateT - su(t)) <= W + 2) {
        setState(e, 'hitstun'); e.stun = 40; e.atk = null; e.vx = -nx * 5; e.vz = -nz * 5; e.hitstop = 8; t.hitstop = 8;
        if (e.token) { e.token = false; w.tokens++; }
        t.meter = Math.min(HERO.timeMax, t.meter + HERO.timeOnHit * 2);
        w.events.push({ type: 'clash', a: t.id, t: e.id, x: (e.x + t.x) / 2, y: 1.3, z: (e.z + t.z) / 2 });
        continue;
      }
      if (t.state === 'block' && facingAttacker) {
        if (fam === 'strike' && t.blockT <= W) { // parry = the counter
          setState(e, 'hitstun'); e.stun = 40; e.atk = null; e.hitstop = 10; t.hitstop = 6;
          if (e.token) { e.token = false; w.tokens++; }
          t.meter = Math.min(HERO.timeMax, t.meter + HERO.timeOnHit * 2);
          w.events.push({ type: 'parry', a: t.id, t: e.id, x: (e.x + t.x) / 2, y: 1.2, z: (e.z + t.z) / 2 });
          if (t.kind === 'hero' && w.rules?.counters) { t.ext.counterTarget = e.id; startAttack(w, t, 'counter', null); }
          continue;
        }
        if (fam === 'strike' && !A.guardBreak) {
          t.vx = nx * A.kb * 0.6; t.vz = nz * A.kb * 0.6; t.hitstop = e.hitstop = A.hitstop;
          w.events.push({ type: 'block', a: e.id, t: t.id, x: px, y: 1.2, z: pz });
          continue;
        }
        w.events.push({ type: 'guardbreak', a: e.id, t: t.id, family: fam });
      }
      // grunts drop in one hit
      if (t.kind === 'enemy' && ARCH[t.arch]?.oneShot) {
        e.hitstop = A.hitstop; knockOut(w, t, nx * A.kb, nz * A.kb, e);
        if (e.kind === 'hero') e.meter = Math.min(HERO.timeMax, e.meter + HERO.timeOnHit);
        w.events.push({ type: 'hit', a: e.id, t: t.id, dmg: 1, heavy: !!A.knockdown, ko: true, x: t.x, y: t.y + 1.1, z: t.z });
        continue;
      }
      // heavies: limbs, and only counters or heavy hits make them flinch
      if (t.kind === 'enemy' && ARCH[t.arch]?.limbs) {
        // heavies guard their front: you need an opening (stagger, his recovery, or his back)
        const open = t.state === 'hitstun' || t.state === 'kneel' || !facingAttacker || (t.state === 'attack' && attackPhase(t) === 'recovery') || e.atk === 'counter';
        if (!open) {
          e.hitstop = t.hitstop = 5; e.vx = -nx * 4; e.vz = -nz * 4; e.atk = null; setState(e, 'hitstun'); e.stun = 12;
          w.events.push({ type: 'block', a: e.id, t: t.id, heavyGuard: true, x: px, y: 1.3, z: pz });
          continue;
        }
        const limb = e.atk === 'heavy' ? 'legs' : 'arms';
        limbHit(w, t, limb, e, null);
        e.hitstop = A.hitstop; t.hitstop = A.hitstop;
        if ((e.atk === 'counter' || e.atk === 'heavy') && t.state !== 'kneel') { t.atk = null; setState(t, 'hitstun'); t.stun = 22; if (t.token) { t.token = false; w.tokens++; } }
        t.vx = nx * A.kb * 0.3; t.vz = nz * A.kb * 0.3;
        if (e.kind === 'hero') e.meter = Math.min(HERO.timeMax, e.meter + HERO.timeOnHit);
        w.events.push({ type: 'hit', a: e.id, t: t.id, dmg: 0, limb, heavy: !!A.knockdown, ko: false, x: t.x, y: t.y + 1.3, z: t.z });
        continue;
      }
      // everyone else (the hero, and old-style enemies)
      const dmg = A.dmg * (e.ext.dmgMul || 1) * (t.ext.takeMul || 1) * (t.kind === 'hero' ? (w.rules?.dmg ?? 1) : 1);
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
      // anti-stunlock: a third hit inside 1.5 s throws the hero into an untouchable roll
      if (t.kind === 'hero' && t.hp > 0 && w.rules?.antiStun) {
        const hs = (t.ext.recentHits || []).filter(x => w.tick - x < 90); hs.push(w.tick); t.ext.recentHits = hs;
        if (hs.length >= 3) { t.ext.recentHits = []; setState(t, 'dodge'); t.ext.longRoll = true; t.vx = nx * 11; t.vz = nz * 11; t.hitstop = 0; w.events.push({ type: 'eject', id: t.id }); }
      }
    }
  }
  for (const t of w.ents) if (t.ext.slipped && t.state !== 'dodge') t.ext.slipped = false;
}

// loose props (crates, drums) fly when you hit them and bowl over enemies
function kickProp(w, p, by) {
  p.vx = fwdX(by.facing) * 13; p.vz = fwdZ(by.facing) * 13; p.vy = 2.5; p.ground = false; p.ext.live = 50; p.ext.by = by.id;
  w.events.push({ type: 'propKick', id: p.id, x: p.x, y: 0.6, z: p.z });
}
export function tickProp(w, p) {
  const dt = DT * w.time.scale;
  if (!p.ext.live) return;
  p.ext.live--;
  p.x += p.vx * dt; p.z += p.vz * dt; p.y = Math.max(0, p.y + p.vy * dt); p.vy -= HERO.gravity * dt;
  p.ext.spin = (p.ext.spin || 0) + Math.hypot(p.vx, p.vz) * dt;
  for (const o of w.ents) {
    if (o.kind !== 'enemy' || !o.alive || ['ragdoll', 'dead', 'thrown', 'held', 'takedown'].includes(o.state)) continue;
    if (Math.hypot(o.x - p.x, o.z - p.z) < 1.0) {
      const by = w.get(p.ext.by);
      if (ARCH[o.arch]?.oneShot) knockOut(w, o, p.vx * 0.5, p.vz * 0.5, by); else limbHit(w, o, 'legs', by, p);
      w.events.push({ type: 'hit', a: p.ext.by, t: o.id, dmg: 0, heavy: true, ko: o.hp <= 0, x: o.x, y: 1.1, z: o.z });
      p.vx *= 0.3; p.vz *= 0.3;
    }
  }
  if (w.isWater?.(p.x, p.z)) { p.alive = false; w.events.push({ type: 'splash', id: p.id, x: p.x, z: p.z }); }
  if (p.ext.live <= 0) { p.vx = p.vz = 0; p.ext.live = 0; }
}
