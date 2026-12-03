// Upgrade effects (styles, modifiers, cosmetics). main.js calls these hooks every level.
// Hooks: onStart(world, ctx, levelId), preTick(world, cmds, ctx), postTick(world, events, ctx), onHeroDown(world, ctx) -> true if handled, ticketMul()
import { load, save } from './save.js';
import { byId } from './data/upgrades.js';
import { BTN, HERO } from './config.js';
import { Recorder, spawnGhost } from './time/ghost.js';

const on = id => { const s = load(); return s.style === id || s.mods.includes(id); };
export const isOn = on;
let st = {};   // per-level runtime state

export function onStart(world, ctx, levelId) {
  const s = load();
  st = { level: levelId, combo: 0, comboT: 0, booms: [], threads: 0, pit: null, pitUsed: false, coinUsed: false, follow: false };
  ctx.view.heroOutfit = s.style ? byId(s.style)?.outfit : ctx.view.heroOutfit;
  ctx.view.heroScale = on('tiny') ? 0.55 : 1;
  if (on('greypast')) ctx.view.ghostRim = 0xd8d8d8;
  if (on('midnight') && ctx.view.scene.fog) { ctx.view.scene.fog.color.lerp({ r: 0.95, g: 0.93, b: 0.85 }, 0.6); }
  ctx.hud.setTickets(levelId === 'hub' ? s.tickets : null);
  if ((on('doubles') || on('magician')) && levelId !== 'hub') { world.recorder = world.recorder || new Recorder(); const h = world.heroes()[0]; if (h && !world.recorder.tracks.has(h.id)) world.recorder.start(h.id); st.rec = h?.id; }
}

export function preTick(world, cmds, ctx) {
  if (st.level === 'hub') return;
  for (const h of world.heroes()) {
    const c = cmds[h.player]; if (!c || h.state === 'dead') continue;
    const moving = Math.hypot(c.mx, c.mz) > 0.6;
    // Sleepless Sprint: keep moving for a second and you break into a sprint
    h.ext.moveT = moving ? (h.ext.moveT || 0) + 1 : 0;
    h.speed = HERO.speed * (on('sprint') && h.ext.moveT > 60 ? 1.5 : 1);
    if (!h.ground) {
      // Rope-Free Leap: a second jump in the air that lands with a shockwave
      if (on('leap') && (c.pressed & BTN.JUMP) && !h.ext.dj) { h.ext.dj = true; h.ext.leap = true; h.vy = 9.5; c.pressed &= ~BTN.JUMP; }
      // Grapple Line: Heavy in the air yanks the nearest enemy to you
      if (on('grapple') && (c.pressed & BTN.HEAVY)) {
        const e = nearest(world, h, 9);
        if (e) { const dx = h.x - e.x, dz = h.z - e.z, d = Math.hypot(dx, dz) || 1; e.vx = dx / d * 14; e.vz = dz / d * 14; e.state = 'hitstun'; e.stateT = 0; e.stun = 30; ctx.fx?.burst(e.x, 1.2, e.z, 10, 0xe9e4d6, 4); }
        c.pressed &= ~BTN.HEAVY;
      }
      // Last-Fuel Glider: hold Jump while falling
      if (on('glider') && (c.btn & BTN.JUMP) && h.vy < 0) { h.vy = Math.max(h.vy, -1.1); h.ext.glideT = (h.ext.glideT || 0) + 1; if (h.ext.glideT % 30 === 0) ctx.hud.toast('tick', 0.3); }
    } else { h.ext.dj = false; h.ext.glideT = 0; }
  }
  // The Pit: climb out by tapping Jump fast
  if (st.pit) {
    const c = cmds[0];
    if (c && (c.pressed & BTN.JUMP)) st.pit.taps++;
    st.pit.t--;
    ctx.hud.setExtra(`<div class="pill">THE PIT · tap Jump! ${st.pit.taps}/10 · ${Math.ceil(st.pit.t / 60)}s</div>`);
    if (st.pit.taps >= 10) {
      const h = world.heroes()[0]; h.hp = h.maxHp / 3; h.state = 'getup'; h.stateT = 0; h.vy = 7; h.ground = false;
      st.pit = null; ctx.hud.setExtra(''); ctx.hud.toast('You made the leap!', 1.5); const s = load(); s.flags.pitEscaped = true; save();
    } else if (st.pit.t <= 0) { st.pit = null; ctx.hud.setExtra(''); window.G.level.onDeath(world); window.G.prev = new Map(); }
  }
}

export function postTick(world, events, ctx) {
  if (st.level === 'hub') return;
  const h0 = world.heroes()[0];
  for (const e of events) {
    if (e.type === 'land') { const h = world.get(e.id); if (h?.kind === 'hero' && h.ext.leap) { h.ext.leap = false; shock(world, h, 2.8, 6, ctx); } }
    if (e.type === 'hit') {
      const a = world.get(e.a), t = world.get(e.t);
      if (a?.kind === 'hero') {
        st.combo = st.comboT > 0 ? st.combo + 1 : 1; st.comboT = 120;
        const s = load(); if (st.combo > (s.stats.maxCombo || 0)) s.stats.maxCombo = st.combo;
        // Flash, Then Boom: a 15-hit combo flashes now and lands 2 s later
        if (on('flashboom') && st.combo % 15 === 0) { ctx.view.flash = 1; st.booms.push({ t: 120, x: a.x, z: a.z }); ctx.hud.toast('Critical mass…', 1.5); }
        // The Weaver: every 12 threads unweave the crowd
        if (on('weaver')) { st.threads++; if (st.threads % 12 === 0) { for (const en of world.enemies()) en.hp = Math.max(1, en.hp * 0.8); ctx.hud.toast('Unweave!', 1); } }
        // The Dread Doctor: heavy hits make the target panic and fight its own crowd
        if (on('dread') && e.heavy && t?.kind === 'enemy' && t.hp > 0) { t.team = 2; t.ext.panic = 180; t.ext.scripted = true; t.ext.cmd = { mx: 0, mz: 0, btn: 0, pressed: 0 }; }
        // The Follower: the borrowed force is spent on the next heavy
        if (e.heavy && st.follow) { st.follow = false; a.ext.dmgMul = 1; }
      }
      if (t?.kind === 'hero') {
        st.combo = 0;
        if (on('follower')) { st.follow = true; t.ext.dmgMul = 1.6; }
        // Coin-Flip Fork: once per checkpoint, a hit that leaves you under a quarter health flips a coin
        if (on('coinflip') && !st.coinUsed && t.hp > 0 && t.hp < t.maxHp * 0.25) {
          st.coinUsed = true;
          if (Math.random() < 0.5) { world.time.rewind(90, t.id); ctx.hud.toast('Heads: it never happened', 1.6); } else ctx.hud.toast('Tails: it stands', 1.2);
        }
      }
    }
    if (e.type === 'restore') { st.coinUsed = false; st.pitUsed = false; }
    if (e.type === 'dodge' && on('magician')) { const h = world.get(e.id); if (h?.kind === 'hero') double(world, h, 120, 0); }
  }
  if (st.comboT > 0) st.comboT--;
  for (const b of st.booms) if (--b.t === 0) { shock(world, { x: b.x, z: b.z }, 6.5, 25, ctx); ctx.view.flash = 0.6; }
  st.booms = st.booms.filter(b => b.t > 0);
  // panicking enemies swing at their own crowd
  for (const en of world.ents) {
    if (!en.ext.panic) continue;
    if (--en.ext.panic <= 0 || en.state === 'dead') { en.team = 1; en.ext.scripted = false; en.ext.panic = 0; continue; }
    const tgt = world.enemies().filter(o => o !== en && o.team === 1 && o.state !== 'dead').sort((a, b) => Math.hypot(a.x - en.x, a.z - en.z) - Math.hypot(b.x - en.x, b.z - en.z))[0];
    const c = en.ext.cmd; c.pressed = 0;
    if (tgt) { const dx = tgt.x - en.x, dz = tgt.z - en.z, d = Math.hypot(dx, dz) || 1; if (d > 1.5) { c.mx = dx / d; c.mz = dz / d; } else { c.mx = c.mz = 0; if (world.tick % 25 === 0) c.pressed = BTN.LIGHT; } }
  }
  // Doubles: every 10 s a ghost of what you did 10 s ago joins in
  if (on('doubles') && h0 && world.tick % 600 === 0 && world.tick > 0) double(world, h0, 600, 4);
}

function double(world, h, ticks, touch) {
  const tr = world.recorder?.tracks.get(h.id); if (!tr || tr.frames.length < 30) return;
  spawnGhost(world, tr.frames.slice(-ticks), { dir: 1, touchDamage: touch, look: { rim: load().mods.includes('greypast') ? 0xd8d8d8 : 0xc9a0dc } });
}
function nearest(world, h, r) { let b = null, bd = r; for (const e of world.enemies()) { if (e.state === 'dead') continue; const d = Math.hypot(e.x - h.x, e.z - h.z); if (d < bd) { bd = d; b = e; } } return b; }
function shock(world, at, r, dmg, ctx) {
  ctx.fx?.burst(at.x, 0.4, at.z, 24, 0xe9e4d6, 7);
  for (const e of world.enemies()) {
    if (e.state === 'dead') continue;
    const dx = e.x - at.x, dz = e.z - at.z, d = Math.hypot(dx, dz);
    if (d > r) continue;
    e.hp = Math.max(0, e.hp - dmg); e.vx = dx / (d || 1) * 7; e.vz = dz / (d || 1) * 7; e.vy = 4; e.ground = false;
    e.state = e.hp <= 0 ? 'dead' : 'knockdown'; e.stateT = 0; if (e.token) { e.token = false; world.tokens++; }
    world.events.push({ type: 'hit', a: -1, t: e.id, dmg, heavy: true, ko: e.hp <= 0, x: e.x, y: 1, z: e.z });
  }
}

export function onHeroDown(world, ctx) {
  if (on('pit') && !st.pitUsed && st.level !== 'hub') { st.pitUsed = true; st.pit = { t: 180, taps: 0 }; ctx.hud.toast('THE PIT', 1.2); return true; }
  return false;
}
export function ticketMul() { return (on('midnight') ? 1.5 : 1) * (on('doubles') ? 1.25 : 1); }
