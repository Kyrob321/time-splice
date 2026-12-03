// The Projection Booth: a small room you walk around. Film doors, the concession stand, the training yard,
// the Backlot, the Final Reel and doors for bonus modes you bought. Walk up + Light to enter, or tap a shortcut.
import * as THREE from 'three';
import { Level } from './level.js';
import { BTN } from '../config.js';
import { register } from '../ui/help.js';
import { byId } from '../data/upgrades.js';

const W = 9, D = 7; // half sizes
register({ id: 'booth', title: 'The Projection Booth', body: `<p>Your home base. Each glowing frame is a door: walk up to it and press <b>Light</b>, or tap its name in the list at the top right.</p>
  <p>The four film doors can be played in any order. The <b>concession stand</b> sells upgrades for Tickets. The <b>Backlot</b> opens after your first film, and the <b>Final Reel</b> opens when all four films are finished.</p>` });

const STEPS = [
  { prompt: 'Welcome to the Projection Booth. Walk with {MOVE} to a glowing door and press {LIGHT} to go in, or tap a name in the list.', done: (st, c) => (c.enterDoor || 0) > 0 || (c.near || 0) > 0 },
];

function label(text, sub, color) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const g = cv.getContext('2d');
  g.fillStyle = '#0d0d10'; g.fillRect(0, 0, 512, 256);
  g.strokeStyle = '#' + color.toString(16).padStart(6, '0'); g.lineWidth = 10; g.strokeRect(8, 8, 496, 240);
  g.fillStyle = '#e9e4d6'; g.textAlign = 'center'; g.font = '900 78px "Big Shoulders Display", Impact, sans-serif'; g.fillText(text.toUpperCase(), 256, 128);
  g.font = '500 28px "IBM Plex Mono", monospace'; g.fillStyle = '#9a978e'; g.fillText(sub, 256, 190);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Hub extends Level {
  constructor() { super(); this.id = 'hub'; this.accent = 0xe23b2e; this.arena = { half: Math.max(W, D), boxes: [] }; this.guideSteps = STEPS; this.guideKey = 'booth'; this.near = null; }
  hudText() { return 'The Projection Booth'; }

  async init(ctx) {
    this.ctx = ctx;
    const s = ctx.save(), done = id => !!s.levels[id]?.done;
    const films = ['tenent', 'insception', 'momento', 'interstellah'];
    const allDone = films.every(done), anyDone = films.some(done);
    this.doors = [
      { id: 'tenent', name: 'Tenent', sub: done('tenent') ? 'finished · ' + (s.levels.tenent.best || '') : 'forward, then backward', color: 0xe23b2e, x: 6, z: D - 0.2, ry: Math.PI },
      { id: 'insception', name: 'Insception', sub: done('insception') ? 'finished' : 'four layers, four speeds', color: 0xd9a441, x: 2, z: D - 0.2, ry: Math.PI },
      { id: 'momento', name: 'Momento', sub: done('momento') ? 'finished' : 'last scene first', color: 0xf2f2f2, x: -2, z: D - 0.2, ry: Math.PI },
      { id: 'interstellah', name: 'Interstellah', sub: done('interstellah') ? 'finished' : 'gravity bends time', color: 0x4ea8ff, x: -6, z: D - 0.2, ry: Math.PI },
      { id: 'shop', name: 'Concessions', sub: 'spend Tickets', color: 0xf2c14e, x: W - 0.2, z: 1, ry: -Math.PI / 2 },
      { id: 'testroom', name: 'Training yard', sub: 'practice the moves', color: 0x9aa0ad, x: -W + 0.2, z: 1, ry: Math.PI / 2 },
      { id: 'backlot', name: 'The Backlot', sub: anyDone ? 'free roam' : 'opens after one film', color: 0xf2c14e, x: -W + 0.2, z: -4, ry: Math.PI / 2, locked: !anyDone },
      { id: 'finalreel', name: 'Final Reel', sub: allDone ? 'the ending' : 'finish all four films', color: 0xe9e4d6, x: 0, z: -D + 0.2, ry: 0, locked: !allDone },
    ];
    const bonusSpots = [[W - 0.2, -2.5], [W - 0.2, -5.5], [4.5, -D + 0.2], [-4.5, -D + 0.2], [W - 0.2, 4]];
    let bi = 0;
    for (const id of ['ghostrun', 'threeclocks', 'twoboats', 'sirens', 'pincer']) {
      if (!s.bought.includes(id) || bi >= bonusSpots.length) continue;
      const u = byId(id), [x, z] = bonusSpots[bi++];
      this.doors.push({ id, name: u.name, sub: u.type === 'mode' ? 'bonus mode' : 'bonus stage', color: 0xc9a0dc, x, z, ry: x > W - 1 ? -Math.PI / 2 : 0 });
    }

    const { view } = ctx, S = view.scene;
    view.setLevelLook({ fog: 0x1a1a20, fogDensity: 0.03, bg: 0x111115, accent: this.accent });
    const floorC = document.createElement('canvas'); floorC.width = floorC.height = 512; const fg = floorC.getContext('2d');
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { fg.fillStyle = (x + y) % 2 ? '#2a2a30' : '#1b1b20'; fg.fillRect(x * 64, y * 64, 64, 64); }
    const ft = new THREE.CanvasTexture(floorC); ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.repeat.set(4, 3); ft.colorSpace = THREE.SRGBColorSpace;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, D * 2), new THREE.MeshStandardMaterial({ map: ft, roughness: 0.6 }));
    floor.rotation.x = -Math.PI / 2; S.add(floor);
    const wallM = new THREE.MeshStandardMaterial({ color: 0x5a3238, roughness: 1 });
    for (const [x, z, w, ry] of [[0, D, W * 2, 0], [0, -D, W * 2, 0], [W, 0, D * 2, Math.PI / 2], [-W, 0, D * 2, Math.PI / 2]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 4.5), wallM); m.position.set(x, 2.25, z); m.rotation.y = ry; m.material.side = THREE.DoubleSide; S.add(m);
    }
    // the projector: a box on a stand with a light cone toward the north wall
    const proj = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 1.4), new THREE.MeshStandardMaterial({ color: 0x0d0d10 })); proj.position.set(0, 1.4, -2); S.add(proj);
    const beam = new THREE.Mesh(new THREE.ConeGeometry(2.4, 8.5, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff4e0, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide }));
    beam.rotation.x = -Math.PI / 2; beam.position.set(0, 2.2, 2.3); S.add(beam); this.beam = beam;
    const pl = new THREE.PointLight(0xfff0d0, 60, 24, 1.4); pl.position.set(0, 3.8, 0); S.add(pl); S.add(new THREE.AmbientLight(0x8a7f86, 1.2));
    this.frames = [];
    for (const d of this.doors) {
      const g = new THREE.Group(); g.position.set(d.x, 0, d.z); g.rotation.y = d.ry;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.3), new THREE.MeshBasicMaterial({ map: label(d.name, d.sub, d.locked ? 0x444444 : d.color), transparent: d.locked, opacity: d.locked ? 0.45 : 1 }));
      sign.position.set(0, 2.6, 0.02); g.add(sign);
      const fr = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.4), new THREE.MeshBasicMaterial({ color: d.locked ? 0x222226 : d.color, transparent: true, opacity: d.locked ? 0.5 : 0.85 }));
      fr.position.set(0, 1.2, 0.01); g.add(fr);
      const inner = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.2), new THREE.MeshBasicMaterial({ color: 0x050507 })); inner.position.set(0, 1.2, 0.015); g.add(inner);
      S.add(g); this.frames.push({ d, fr, inner });
    }
    // shortcuts (tap-to-go) in the HUD
    ctx.hud.setExtra(`<div class="shortcuts">${this.doors.map(d => `<button data-go="${d.id}" ${d.locked ? 'disabled' : ''}>${d.name}${d.locked ? ' 🔒' : ''}</button>`).join('')}</div>`);
    ctx.hud.extraEl().onclick = e => { const b = e.target.closest('[data-go]'); if (b && !b.disabled) this.enter(this.doors.find(d => d.id === b.dataset.go)); };
  }

  start(world) {
    const h = world.spawnHero(0, -4.5); h.facing = 0; h.meter = 0;
    return h;
  }

  enter(d) {
    if (!d || d.locked) { this.ctx.hud.toast(d ? d.sub : ''); return; }
    this.ctx.events.emit('enterDoor', d.id);
    if (d.id === 'shop') this.ctx.openShop(); else this.ctx.goto(d.id);
  }

  filterCmd(cmd, i, world) {
    if (i !== 0) return cmd;
    const h = world.heroes()[0]; if (!h) return cmd;
    let best = null, bd = 2.2;
    for (const d of this.doors) { const dist = Math.hypot(h.x - d.x, h.z - d.z); if (dist < bd) { bd = dist; best = d; } }
    if (best !== this.near) { this.near = best; if (best) { this.ctx.hud.toast(best.locked ? best.sub : best.name, 1.2); this.ctx.events.emit('near'); } }
    if (best && (cmd.pressed & (BTN.LIGHT | BTN.HEAVY))) { setTimeout(() => this.enter(best), 0); return { ...cmd, pressed: 0, btn: 0 }; }
    return { ...cmd, pressed: cmd.pressed & ~(BTN.LIGHT | BTN.HEAVY | BTN.DODGE), btn: cmd.btn & ~BTN.TIME, timeTap: false, timeHold: false };
  }
  render(dt) {
    const t = performance.now() / 1000;
    this.beam.material.opacity = 0.06 + Math.sin(t * 7) * 0.008 + Math.sin(t * 23) * 0.006;
    for (const f of this.frames) f.fr.material.opacity = f.d.locked ? 0.4 : (this.near === f.d ? 1 : 0.7 + Math.sin(t * 2 + f.d.x) * 0.1);
  }
}
