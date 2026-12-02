// Boot, screens (title, play, pause, help, settings), fixed 60 Hz loop, event fan-out.
import { DT, BTN } from './config.js';
import { World, fingerprint } from './sim/world.js';
import { View } from './render/scene.js';
import { FollowCam } from './render/camera.js';
import { FX } from './render/fx.js';
import { Input } from './input/input.js';
import { setupTouch } from './input/touch.js';
import { HUD } from './ui/hud.js';
import { Guide } from './ui/guide.js';
import { register, renderHelp } from './ui/help.js';
import { load, save, settings } from './save.js';
import { TestRoom } from './levels/testroom.js';

const $ = s => document.querySelector(s);
const canvas = $('#c');
const view = new View(canvas);
const cam = new FollowCam(view.camera);
const input = new Input(canvas);
const touchUI = setupTouch(input, $('#touch'));
const hud = new HUD($('#hud'));
const guide = new Guide($('#guide'), () => input.source, touchUI);
const ui = $('#ui');
const bus = { handlers: {}, on(n, f) { (this.handlers[n] ||= []).push(f); }, emit(n, v) { (this.handlers[n] || []).forEach(f => f(v)); uiEvents.push({ type: n, v }); } };
let uiEvents = [];

const G = { world: null, level: null, fx: null, running: false, paused: true, acc: 0, prev: new Map(), slow: false, deadT: 0,
  recording: null, replay: null, camTurn: 0, startPos: null, manual: false };
window.G = G;

const LEVELS = { testroom: TestRoom };

// ---------- guide steps for the yard ----------
const hero = () => G.world?.heroes()[0];
const YARD_STEPS = [
  { prompt: 'Move with {MOVE}.', highlight: null, done: () => { const h = hero(); return h && Math.hypot(h.x - G.startPos.x, h.z - G.startPos.z) > 3; } },
  { prompt: 'Turn the camera with {CAM}. It also follows you on its own.', done: () => G.camTurn > 0.8 },
  { when: st => st.near, prompt: 'Thugs! Press {LIGHT} three times for a 3-hit combo.', highlight: 'light', done: 'hit', count: 3 },
  { prompt: '{HEAVY} is a slow smash that breaks blocks and knocks down. Land one.', highlight: 'heavy', done: (st, c) => (c.heavyHit || 0) > 0 },
  { when: 'enemyWindup', prompt: 'A thug is winding up. Press {DODGE} while moving to dodge, or hold it standing still to block.', highlight: 'dodge', done: (st, c) => (c.dodge || 0) + (c.guard || 0) + (c.parry || 0) > 0 },
  { when: st => st.meter >= 30, prompt: 'Your TIME meter is charged. Tap {TIME} to rewind yourself 1 second. Use it to undo a hit.', highlight: 'time', done: 'rewind' },
  { prompt: 'Now hold {TIME}. The crowd slows down while the meter drains. You stay fast.', highlight: 'time', done: (st, c) => (c.slow || 0) > 0 },
  { prompt: 'That\'s everything. Clear the yard!', done: 'cleared' },
];

register({ id: 'yard', title: 'The test yard', body: 'A practice yard behind the Projection Booth. Beat two waves of thugs. Each wave start is a checkpoint, and if you go down you restart from it, as many times as you like.' });
register({ id: 'time', title: 'TIME', body: `<p><b>Tap TIME</b> to rewind yourself 1 second. It costs a third of the meter. Use it to undo a hit you just took, or to slip back out of a crowd.</p>
  <p><b>Hold TIME</b> and the crowd slows to a crawl while your meter drains. You keep full speed.</p>
  <p>The meter refills slowly on its own, and faster each time you land a hit or parry.</p>
  <p>In every film level, tap and hold do something new. Each level teaches you its own TIME.</p>` });

// ---------- screens ----------
function screen(html, bind) { ui.innerHTML = html; ui.hidden = false; bind && bind(); }
function hideUI() { ui.hidden = true; ui.innerHTML = ''; }

function title() {
  G.paused = true; $('#hud').hidden = true; $('#guide').classList.remove('on');
  screen(`<div class="ui-panel title">
      <div class="logo"><span>TIME</span><span class="cut">SPLICE</span></div>
      <p class="sub">Phase 0 · the test yard</p>
      <button class="btn primary big" data-a="play">Play the test yard</button>
      <button class="btn" data-a="help">How to play</button>
      <button class="btn" data-a="settings">Settings</button>
    </div>`, () => {
    ui.querySelector('[data-a=play]').onclick = () => startLevel('testroom');
    ui.querySelector('[data-a=help]').onclick = () => help(title);
    ui.querySelector('[data-a=settings]').onclick = () => settingsScreen(title);
  });
  if (!load().seenHelp) { load().seenHelp = true; save(); help(title); }
}

function help(back) {
  ui.hidden = false;
  renderHelp(ui, replay => { if (replay) { guide.replay(); } back(); });
}

function settingsScreen(back) {
  const s = settings();
  screen(`<div class="ui-panel">
    <h2>Settings</h2>
    <label class="set"><input type="checkbox" id="sCalm" ${s.calm ? 'checked' : ''}> Calm mode <small>No grain, shake or flashes. Fewer particles.</small></label>
    <label class="set"><input type="checkbox" id="sInv" ${s.invertY ? 'checked' : ''}> Invert camera up/down</label>
    <label class="set">Camera speed <input type="range" id="sSens" min="0.4" max="2" step="0.1" value="${s.sens}"></label>
    <button class="btn primary" data-a="back">Back</button></div>`, () => {
    $('#sCalm').onchange = e => { s.calm = e.target.checked; save(); };
    $('#sInv').onchange = e => { s.invertY = e.target.checked; save(); };
    $('#sSens').oninput = e => { s.sens = +e.target.value; save(); };
    ui.querySelector('[data-a=back]').onclick = back;
  });
}

function pause() {
  if (!G.running) return;
  G.paused = true; document.exitPointerLock?.();
  screen(`<div class="ui-panel"><h2>Paused</h2>
    <button class="btn primary" data-a="resume">Resume</button>
    <button class="btn" data-a="restart">Restart from checkpoint</button>
    <button class="btn" data-a="help">How to play</button>
    <button class="btn" data-a="settings">Settings</button>
    <button class="btn" data-a="quit">Quit to title</button></div>`, () => {
    const b = a => ui.querySelector(`[data-a=${a}]`);
    b('resume').onclick = resume;
    b('restart').onclick = () => { G.level.onDeath(G.world); resume(); };
    b('help').onclick = () => help(pause);
    b('settings').onclick = () => settingsScreen(pause);
    b('quit').onclick = () => { G.running = false; title(); };
  });
}
function resume() { hideUI(); G.paused = false; G.acc = 0; guide.refresh(); }

addEventListener('keydown', e => { if (e.code === 'Escape' || e.code === 'KeyP') { if (G.running && !G.paused) pause(); else if (G.running && ui.querySelector('[data-a=resume]')) resume(); } });
$('#hud').addEventListener('click', e => { if (e.target.closest('.h-pause')) pause(); });

// ---------- level lifecycle ----------
async function startLevel(id, seed = (Date.now() >>> 0)) {
  // fresh scene each time
  view.scene.clear(); view.puppets.clear();
  const L = new LEVELS[id]();
  const world = new World(seed, L.arena);
  G.world = world; G.level = L; G.fx = new FX(view.scene, matchMedia('(pointer: coarse)').matches ? 128 : 256);
  await L.init({ view, hud, events: bus, guide });
  const h = L.start(world);
  cam.half = L.arena.half; cam.snapBehind(h, h.facing);
  G.startPos = { x: h.x, z: h.z }; G.camTurn = 0; G.prev = new Map(); G.deadT = 0; G.slow = false;
  hud.waveText = 'Wave 1'; $('#hud').hidden = false; hideUI();
  guide.start('yard', YARD_STEPS);
  G.running = true; G.paused = false; G.acc = 0;
  return world;
}
bus.on('wave', n => { hud.waveText = 'Wave ' + (n + 1); });
bus.on('slow', on => { G.slow = on; });
bus.on('cleared', () => {
  hud.toast('Yard clear!', 3);
  setTimeout(() => { if (!G.running) return; G.paused = true; document.exitPointerLock?.();
    screen(`<div class="ui-panel"><h2>Yard clear</h2><p>That's the core fight. The four film levels build on it, each with its own TIME trick.</p>
      <button class="btn primary" data-a="again">Fight again</button><button class="btn" data-a="quit">Back to title</button></div>`, () => {
      ui.querySelector('[data-a=again]').onclick = () => startLevel('testroom');
      ui.querySelector('[data-a=quit]').onclick = () => { G.running = false; title(); };
    }); }, 1800);
});

// ---------- the fixed-step loop ----------
function simTick(cmd) {
  const w = G.world, L = G.level, h = w.heroes()[0];
  if (G.recording) G.recording.push(cmd);
  // TIME button routing to the level
  if (h && h.state !== 'dead') {
    if (cmd.timeTap) L.onTimeTap(w, h);
    if (cmd.timeHold) L.onTimeHold(w, h, cmd.holdT);
    else if (G.slow) L.onTimeRelease(w, h);
  }
  L.tick(w, [cmd]);
  G.prev = new Map(w.ents.map(e => [e.id, { x: e.x, y: e.y, z: e.z, facing: e.facing }]));
  w.step([cmd]);
  L.afterTick(w, w.events);
  // hero down => restart from checkpoint after a beat
  if (w.events.some(e => e.type === 'heroDown')) { G.deadT = 75; hud.toast('Down! Back to the checkpoint…', 1.4); }
  if (G.deadT > 0 && --G.deadT === 0) { L.onDeath(w); G.prev = new Map(); }
}

function handleEvents(evs) {
  const w = G.world;
  for (const e of evs) {
    if (e.type === 'hit') {
      const heroHit = w.get(e.t)?.kind === 'hero';
      G.fx.burst(e.x, e.y, e.z, e.heavy ? 22 : 10, heroHit ? 0xffffff : view.accent, e.heavy ? 7 : 5);
      G.fx.burst(e.x, e.y, e.z, e.heavy ? 8 : 4, 0xe9e4d6, 3);
      if (!settings().calm) cam.shake = Math.max(cam.shake, e.heavy ? 1 : heroHit ? 0.7 : 0.35);
      if (e.heavy || e.ko) view.flash = Math.max(view.flash, 0.5);
      if (e.heavy && w.get(e.a)?.kind === 'hero') uiEvents.push({ type: 'heavyHit' });
    }
    if (e.type === 'parry') { G.fx.burst(e.x, e.y, e.z, 26, 0xffffff, 8); view.flash = 0.8; hud.toast('Parry!', 0.8); }
    if (e.type === 'block') G.fx.burst(e.x, e.y, e.z, 6, 0x9aa0ad, 3);
    if (e.type === 'rewind') { view.flash = Math.max(view.flash, 0.6); G.prev = new Map(); }
  }
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dtReal = Math.min(0.1, (now - last) / 1000); last = now;
  if (G.running && !G.paused && !G.manual) {
    G.acc += Math.min(dtReal, 0.25);
    let n = 0;
    const evs = [];
    while (G.acc >= DT && n < 5) {
      const cmd = G.replay ? (G.replay.shift() || nullCmd()) : input.poll(cam.yaw);
      simTick(cmd); evs.push(...G.world.events); G.acc -= DT; n++;
    }
    if (n === 5) G.acc = 0;
    handleEvents(evs);
    const h = hero();
    guide.update(evs.concat(uiEvents), { near: h && G.world.enemies().some(e => Math.hypot(e.x - h.x, e.z - h.z) < 7), meter: h?.meter || 0 });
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
      cam.update(dtReal, hp, G.paused ? { dx: 0, dy: 0 } : c, { x: h.vx / h.speed, z: h.vz / h.speed }, behind);
    }
    view.sync(w, G.prev, Math.min(1, alpha), dtReal);
    G.fx?.update(dtReal);
    view.post.material.uniforms.desat.value += ((G.slow ? 0.65 : 0) - view.post.material.uniforms.desat.value) * Math.min(1, dtReal * 8);
    hud.update(dtReal, w, view.camera, G.slow);
    view.render(dtReal);
  }
}
const nullCmd = () => ({ mx: 0, mz: 0, btn: 0, pressed: 0, released: 0, timeTap: false, timeHold: false, holdT: 0 });

// ---------- test hooks: window.__ts ----------
window.__ts = {
  async loadLevel(id = 'testroom', seed = 42) { await startLevel(id, seed); G.paused = true; return true; },
  pause() { G.paused = true; }, resume() { G.paused = false; },
  step(n = 1, cmd = null) { for (let i = 0; i < n; i++) { const c = cmd ? { ...nullCmd(), ...cmd } : (G.replay ? (G.replay.shift() || nullCmd()) : nullCmd()); simTick(c); handleEvents(G.world.events); } return G.world.tick; },
  state() { const w = G.world; return { tick: w.tick, hero: hero(), enemies: w.enemies().map(e => ({ id: e.id, arch: e.arch, state: e.state, hp: e.hp, x: e.x, z: e.z })), tokens: w.tokens, wave: G.level.wave, slow: G.slow }; },
  input(cmd, ticks = 1) { input.override = { cmd, ticks }; },
  recordStart() { G.recording = []; }, recordStop() { const r = G.recording; G.recording = null; return r; },
  replay(track) { G.replay = track.map(c => ({ ...c })); },
  fingerprint() { return fingerprint(G.world); },
  setCalm(b) { settings().calm = !!b; save(); },
  drawCalls() { return view.drawCalls(); },
  guideStep() { return guide.i; },
};

title();
requestAnimationFrame(frame);
