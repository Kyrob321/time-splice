// Boot, screens, fixed 60 Hz loop, level lifecycle, results + Tickets, co-op slots, upgrade hooks.
import { DT } from './config.js';
import { World, fingerprint } from './sim/world.js';
import { View } from './render/scene.js';
import { Puppet } from './render/puppet.js';
import { FollowCam } from './render/camera.js';
import { FX } from './render/fx.js';
import { Input } from './input/input.js';
import { setupTouch } from './input/touch.js';
import { HUD } from './ui/hud.js';
import { Guide } from './ui/guide.js';
import { register, renderHelp } from './ui/help.js';
import { load, save, settings } from './save.js';
import { LEVELS, LEVEL_INFO } from './levels/index.js';
import * as Mods from './mods.js';
import { openShop } from './ui/shop.js';
import * as Net from './net/peerpad.js';

const $ = s => document.querySelector(s);
const canvas = $('#c');
const view = new View(canvas);
const cam = new FollowCam(view.camera);
const input = new Input(canvas);
const touchUI = setupTouch(input, $('#touch'));
Net.init(input);
const hud = new HUD($('#hud'));
const guide = new Guide($('#guide'), () => input.source, touchUI);
const ui = $('#ui');
let uiEvents = [];
const bus = { handlers: {}, on(n, f) { (this.handlers[n] ||= []).push(f); }, off(n) { delete this.handlers[n]; }, emit(n, v) { (this.handlers[n] || []).forEach(f => f(v)); uiEvents.push({ type: n, v }); } };

const G = { world: null, level: null, levelId: null, fx: null, running: false, paused: true, acc: 0, prev: new Map(), slow: false, deadT: 0,
  recording: null, replay: null, camTurn: 0, startPos: null, desat: 0 };
window.G = G;
const nullCmd = () => ({ mx: 0, mz: 0, btn: 0, pressed: 0, released: 0, timeTap: false, timeHold: false, holdT: 0 });
const hero = () => G.world?.heroes()[0];

register({ id: 'time', title: 'TIME', body: `<p>Every level has one big <b>TIME</b> button with two uses: a quick <b>tap</b> and a long <b>hold</b>. Each film level gives them a new meaning, and its guide teaches you when you arrive.</p>
  <p>In the training yard: <b>tap</b> rewinds you 1 second, <b>hold</b> slows the crowd while your meter drains.</p>
  <p>The meter refills slowly on its own, and faster each time you land a hit or parry.</p>` });

// ---------- screens ----------
function screen(html, bind) { ui.innerHTML = html; ui.hidden = false; bind && bind(); }
function hideUI() { ui.hidden = true; ui.innerHTML = ''; }

function title() {
  G.running = false; G.paused = true; $('#hud').hidden = true; $('#guide').classList.remove('on');
  const s = load();
  screen(`<div class="ui-panel title">
      <div class="logo"><span>TIME</span><span class="cut">SPLICE</span></div>
      <p class="sub">A noir brawler in four films</p>
      <button class="btn primary big" data-a="lab">Combat lab (new)</button>
      <button class="btn" data-a="play">${s.started ? 'Continue' : 'Start'} the story</button>
      <button class="btn" data-a="coop">2 players (phones)</button>
      <button class="btn" data-a="help">How to play</button>
      <button class="btn" data-a="settings">Settings</button>
      <p class="tiny">Tickets: ${s.tickets} · Films finished: ${Object.values(s.levels).filter(l => l.done).length}/4</p>
    </div>`, () => {
    ui.querySelector('[data-a=play]').onclick = () => { load().started = true; save(); startLevel('hub'); };
    ui.querySelector('[data-a=lab]').onclick = () => startLevel('lab');
    ui.querySelector('[data-a=coop]').onclick = () => Net.openLobby(ui, () => title());
    ui.querySelector('[data-a=help]').onclick = () => help(title);
    ui.querySelector('[data-a=settings]').onclick = () => settingsScreen(title);
  });
  if (!s.seenHelp) { s.seenHelp = true; save(); help(title); }
}

function help(back) { ui.hidden = false; renderHelp(ui, replay => { if (replay) guide.replay(); back(); }); }

function settingsScreen(back) {
  const s = settings();
  screen(`<div class="ui-panel">
    <h2>Settings</h2>
    <label class="set"><input type="checkbox" id="sCalm" ${s.calm ? 'checked' : ''}> Calm mode <small>No grain, shake or flashes. Gentler rewinds. Fewer particles.</small></label>
    <label class="set"><input type="checkbox" id="sInv" ${s.invertY ? 'checked' : ''}> Invert camera up/down</label>
    <label class="set">Graphics <select id="sQ"><option value="auto">Auto</option><option value="high">High (shadows)</option><option value="low">Low (phones)</option></select><small>Takes effect after a reload.</small></label>
    <label class="set">Camera speed <input type="range" id="sSens" min="0.4" max="2" step="0.1" value="${s.sens}"></label>
    <label class="set">Robot humor <input type="range" id="sHum" min="0" max="100" step="10" value="${s.humor ?? 60}"><small>How often CASE-T jokes in Interstellah.</small></label>
    <button class="btn" data-a="reset">Erase save</button>
    <button class="btn primary" data-a="back">Back</button></div>`, () => {
    $('#sCalm').onchange = e => { s.calm = e.target.checked; save(); };
    $('#sInv').onchange = e => { s.invertY = e.target.checked; save(); };
    $('#sQ').value = s.quality || 'auto'; $('#sQ').onchange = e => { s.quality = e.target.value; save(); };
    $('#sSens').oninput = e => { s.sens = +e.target.value; save(); };
    $('#sHum').oninput = e => { s.humor = +e.target.value; save(); };
    ui.querySelector('[data-a=reset]').onclick = () => { if (ui.querySelector('[data-a=reset]').dataset.sure) { try { localStorage.clear(); } catch (e) {} location.reload(); } else { ui.querySelector('[data-a=reset]').dataset.sure = 1; ui.querySelector('[data-a=reset]').textContent = 'Tap again to erase everything'; } };
    ui.querySelector('[data-a=back]').onclick = back;
  });
}

function pause() {
  if (!G.running || G.paused) return;
  G.paused = true; document.exitPointerLock?.();
  const inHub = G.levelId === 'hub';
  screen(`<div class="ui-panel"><h2>Paused</h2>
    <button class="btn primary" data-a="resume">Resume</button>
    ${inHub ? '' : '<button class="btn" data-a="restart">Restart from checkpoint</button><button class="btn" data-a="booth">Back to the booth</button>'}
    <button class="btn" data-a="help">How to play</button>
    <button class="btn" data-a="settings">Settings</button>
    <button class="btn" data-a="quit">Quit to title</button></div>`, () => {
    const b = a => ui.querySelector(`[data-a=${a}]`);
    b('resume').onclick = resume;
    if (!inHub) { b('restart').onclick = () => { G.level.onDeath(G.world); G.prev = new Map(); resume(); }; b('booth').onclick = () => startLevel('hub'); }
    b('help').onclick = () => help(pause2);
    b('settings').onclick = () => settingsScreen(pause2);
    b('quit').onclick = () => title();
  });
}
function pause2() { G.paused = false; pause(); }
function resume() { hideUI(); G.paused = false; G.acc = 0; guide.refresh(); }
addEventListener('keydown', e => { if (e.code === 'Escape' || e.code === 'KeyP') { if (G.running && !G.paused) pause(); else if (G.running && ui.querySelector('[data-a=resume]')) resume(); } });
$('#hud').addEventListener('click', e => { if (e.target.closest('.h-pause')) pause(); });
addEventListener('gamepadbuttondown', () => {});

// ---------- level lifecycle ----------
const ctx = {
  view, hud, events: bus, guide, cam, input, touchUI,
  get fx() { return G.fx; },
  get world() { return G.world; },
  setWorld(w) { G.world = w; G.prev = new Map(); },
  setDesat(v) { G.desat = v; },
  save: () => load(), persist: save,
  goto: id => startLevel(id),
  complete: r => complete(r),
  openShop: () => { G.paused = true; document.exitPointerLock?.(); openShop(ui, () => { hideUI(); G.paused = false; startLevel('hub'); }); },
  pauseFor(html, bind) { G.paused = true; document.exitPointerLock?.(); screen(html, bind); },
  resume,
  players: () => 1 + Net.count(),
};

async function startLevel(id, seed = (Date.now() >>> 0)) {
  if (!LEVELS[id]) { console.warn('no level', id); id = 'hub'; }
  try { G.level?.dispose?.(); } catch (e) { console.error(e); }
  view.scene.clear(); view.scene.userData.recv = false; view.keyOff = null; view.key = null; view.puppets.clear(); view.heroOutfit = null; view.heroScale = 1;
  bus.handlers = {}; G.desat = 0; input.invertControls = false; cam.lockYaw = null;
  const L = new LEVELS[id]();
  const world = new World(seed, L.arena);
  G.world = world; G.level = L; G.levelId = id;
  G.fx = new FX(view.scene, matchMedia('(pointer: coarse)').matches ? 128 : 256);
  hud.setExtra(''); hud.extraEl().onclick = null;
  await L.init(ctx);
  const h = L.start(world);
  // co-op: one extra hero per connected phone
  for (let i = 1; i <= Net.count(); i++) { const p = world.spawnHero(h.x + i * 1.2, h.z - 0.8, i); p.facing = h.facing; }
  Mods.onStart(world, ctx, id);
  cam.half = L.arena?.half || 50; cam.snapBehind(h, h.facing);
  G.startPos = { x: h.x, z: h.z }; G.camTurn = 0; G.prev = new Map(); G.deadT = 0; G.slow = false;
  hud.waveText = L.hudText ? '' : null; $('#hud').hidden = false; hideUI();
  $('#hud').classList.toggle('hub', id === 'hub');
  if (L.guideSteps?.length) guide.start(L.guideKey || id, L.guideSteps); else guide.start('none', []);
  bus.on('slow', on => { G.slow = on; });
  G.running = true; G.paused = false; G.acc = 0;
  return world;
}

function complete(r) {
  // r: {tickets, title, lines:[], grade, levelDone:true}
  const s = load(); const lvl = (s.levels[G.levelId] ||= {});
  const first = r.levelDone && !lvl.done;
  let tickets = Math.round((r.tickets || 0) * (lvl.done ? 0.5 : 1) * Mods.ticketMul());
  if (first) tickets += 750;
  if (r.levelDone) lvl.done = true;
  if (r.grade && (!lvl.best || 'SABCD'.indexOf(r.grade) < 'SABCD'.indexOf(lvl.best))) lvl.best = r.grade;
  s.tickets += tickets; s.stats.ticketsEarned = (s.stats.ticketsEarned || 0) + tickets; save();
  G.paused = true; document.exitPointerLock?.();
  screen(`<div class="ui-panel results"><h2>${r.title || 'Reel complete'}</h2>
    ${r.grade ? `<div class="grade">${r.grade}</div>` : ''}
    ${(r.lines || []).map(l => `<p>${l}</p>`).join('')}
    <p class="tix">+${tickets} Tickets${first ? ' (includes 750 first-finish bonus)' : lvl.done && !first ? ' (replay pays half)' : ''}</p>
    <button class="btn primary" data-a="booth">Back to the booth</button>
    <button class="btn" data-a="again">Play again</button></div>`, () => {
    ui.querySelector('[data-a=booth]').onclick = () => startLevel('hub');
    ui.querySelector('[data-a=again]').onclick = () => startLevel(G.levelId);
  });
}

// ---------- the fixed-step loop ----------
function simTick(cmds) {
  const w = G.world, L = G.level, h = w.heroes()[0], cmd = cmds[0];
  w.events = [];
  if (G.recording) G.recording.push(cmd);
  for (let i = 0; i < cmds.length; i++) if (L.filterCmd) cmds[i] = L.filterCmd(cmds[i], i, w) || cmds[i];
  for (const p of w.heroes()) {
    const c = cmds[p.player]; if (!c || p.state === 'dead') continue;
    if (c.timeTap) L.onTimeTap(w, p, c);
    if (c.timeHold) L.onTimeHold(w, p, c.holdT, c);
    else if (p.player === 0 && G.slow) L.onTimeRelease(w, p);
  }
  Mods.preTick(w, cmds, ctx);
  L.tick(w, cmds);
  if (G.world !== w) return; // level swapped worlds
  G.prev = new Map(w.ents.map(e => [e.id, { x: e.x, y: e.y, z: e.z, facing: e.facing }]));
  const pre = w.events;
  if (L.step) L.step(w, cmds); else w.step(cmds);
  if (pre.length) w.events = pre.concat(w.events);
  Mods.postTick(w, w.events, ctx);
  L.afterTick(w, w.events);
  const downs = w.events.filter(e => e.type === 'heroDown');
  if (downs.length && w.heroes().every(p => p.state === 'dead' || p.hp <= 0)) {
    if (!Mods.onHeroDown(w, ctx)) { G.deadT = 75; hud.toast('Down! Back to the checkpoint…', 1.4); }
  } else for (const d of downs) { const p = w.get(d.id); if (p && p.player > 0) setTimeout(() => { if (p.state === 'dead') { p.hp = p.maxHp * 0.5; p.state = 'getup'; p.stateT = 0; } }, 3000); }
  if (G.deadT > 0 && --G.deadT === 0) { L.onDeath(w); G.prev = new Map(); bus.emit('retry'); }
}

function handleEvents(evs) {
  const w = G.world;
  for (const e of evs) {
    if (e.type === 'hit') {
      const tgt = w.get(e.t), heroHit = tgt?.kind === 'hero';
      G.fx.burst(e.x, e.y, e.z, e.heavy ? 22 : 10, heroHit ? 0xffffff : view.accent, e.heavy ? 7 : 5);
      G.fx.burst(e.x, e.y, e.z, e.heavy ? 8 : 4, 0xe9e4d6, 3);
      if (!settings().calm) cam.shake = Math.max(cam.shake, e.heavy ? 1 : heroHit ? 0.7 : 0.35);
      if (e.heavy || e.ko) view.flash = Math.max(view.flash, 0.5);
      const att = w.get(e.a);
      if (e.heavy && att?.kind === 'hero') uiEvents.push({ type: 'heavyHit' });
      if (e.ko) { const s = load(); s.stats.kills = (s.stats.kills || 0) + 1; }
    }
    if (e.type === 'parry') { G.fx.burst(e.x, e.y, e.z, 26, 0xffffff, 8); view.flash = 0.8; hud.toast('Parry!', 0.8); }
    if (e.type === 'block') G.fx.burst(e.x, e.y, e.z, 6, 0x9aa0ad, 3);
    if (e.type === 'ghostTouch') { G.fx.burst(e.x, e.y, e.z, 14, view.ghostRim || 0xe23b2e, 5); view.flash = 0.4; }
    if (e.type === 'rewind' || e.type === 'restore') { view.flash = Math.max(view.flash, e.type === 'rewind' ? 0.6 : 0.2); if (e.type === 'rewind') view.scratch = 1; G.prev = new Map(); }
  }
  G.level.onEvents?.(evs, ctx);
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dtReal = Math.min(0.1, (now - last) / 1000); last = now;
  if (G.running && !G.paused) {
    G.acc += Math.min(dtReal, 0.25);
    let n = 0; const evs = [];
    while (G.acc >= DT && n < 5) {
      const cmds = G.replay ? [G.replay.shift() || nullCmd()] : [input.poll(cam.yaw), ...Net.polls(cam.yaw)];
      simTick(cmds); evs.push(...G.world.events); G.acc -= DT; n++;
    }
    if (n === 5) G.acc = 0;
    handleEvents(evs);
    const h = hero();
    guide.update(evs.concat(uiEvents), { near: h && G.world.enemies().some(e => Math.hypot(e.x - h.x, e.z - h.z) < 7), meter: h?.meter || 0, hero: h, world: G.world, level: G.level });
    uiEvents = [];
  }
  if (G.world) {
    const w = G.world, h = hero();
    const alpha = G.paused ? 1 : G.acc / DT;
    const c = input.takeCam(); G.camTurn += Math.abs(c.dx);
    if (h) {
      const p = G.prev.get(h.id) || h;
      const hp = { x: p.x + (h.x - p.x) * alpha, y: p.y + (h.y - p.y) * alpha, z: p.z + (h.z - p.z) * alpha };
      const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw);
      const behind = w.enemies().filter(e => (e.x - h.x) * fx + (e.z - h.z) * fz < -0.5 && Math.hypot(e.x - h.x, e.z - h.z) < 6).length;
      const mv = G.level.camMove ? G.level.camMove(h) : { x: h.vx / h.speed, z: h.vz / h.speed };
      cam.update(dtReal, hp, G.paused ? { dx: 0, dy: 0 } : c, mv, behind);
      view.followShadow(hp.x, hp.z);
    }
    Puppet.calm = settings().calm;
    view.sync(w, G.prev, Math.min(1, alpha), dtReal);
    G.fx?.update(dtReal);
    G.level.render?.(dtReal, alpha, ctx);
    const u = view.post.material.uniforms, target = Math.max(G.slow ? 0.65 : 0, G.desat || 0);
    u.desat.value += (target - u.desat.value) * Math.min(1, dtReal * 8);
    if (G.level.hudText) hud.waveText = G.level.hudText(w);
    hud.update(dtReal, w, view.camera, G.slow);
    if (G.level.renderOverride) G.level.renderOverride(dtReal); else view.render(dtReal);
  }
}

// ---------- test hooks: window.__ts ----------
window.__ts = {
  async loadLevel(id = 'testroom', seed = 42) { await startLevel(id, seed); G.paused = true; return true; },
  pause() { G.paused = true; }, resume() { G.paused = false; },
  step(n = 1, cmd = null) { for (let i = 0; i < n; i++) { const c = cmd ? { ...nullCmd(), ...cmd } : (G.replay ? (G.replay.shift() || nullCmd()) : nullCmd()); simTick([c]); handleEvents(G.world.events); } return G.world.tick; },
  state() { const w = G.world; return { level: G.levelId, tick: w.tick, hero: hero(), enemies: w.enemies().map(e => ({ id: e.id, arch: e.arch, state: e.state, hp: e.hp, x: e.x, z: e.z })), tokens: w.tokens, slow: G.slow, levelState: G.level.debugState?.() }; },
  input(cmd, ticks = 1) { input.override = { cmd, ticks }; },
  recordStart() { G.recording = []; }, recordStop() { const r = G.recording; G.recording = null; return r; },
  replay(track) { G.replay = track.map(c => ({ ...c })); },
  fingerprint() { return fingerprint(G.world); },
  setCalm(b) { settings().calm = !!b; save(); },
  drawCalls() { return view.drawCalls(); },
  guideStep() { return guide.i; },
  ui() { return ui.hidden ? null : ui.innerText.slice(0, 400); },
  save: () => load(),
  give(t) { load().tickets += t; save(); },
};

const p = new URLSearchParams(location.search);
if (p.get('level')) startLevel(p.get('level')); else title();
requestAnimationFrame(frame);
