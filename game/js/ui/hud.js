// HP, TIME meter, wave info, toasts, and edge arrows for off-screen attackers.
import * as THREE from 'three';
import { HERO } from '../config.js';

export class HUD {
  constructor(root) {
    this.root = root;
    root.innerHTML = `
      <div class="h-bars">
        <div class="h-name">PROJECTIONIST</div>
        <div class="h-hp"><i></i></div>
        <div class="h-time"><i></i><span>TIME</span></div>
      </div>
      <div class="h-wave"></div>
      <div class="h-toast"></div>
      <div class="h-arrows"></div>
      <div class="h-extra"></div>
      <div class="h-tix"></div>
      <button class="h-pause iconbtn" aria-label="Pause">II</button>`;
    this.hp = root.querySelector('.h-hp i'); this.tm = root.querySelector('.h-time i'); this.tmBox = root.querySelector('.h-time');
    this.waveEl = root.querySelector('.h-wave'); this.toastEl = root.querySelector('.h-toast'); this.arrows = root.querySelector('.h-arrows');
    this.toastT = 0; this.v = new THREE.Vector3(); this.arrowEls = [];
  }
  // Level-owned HUD area (top-right under pause). Levels put meters, timers, checklists here.
  setExtra(html) { const el = this.root.querySelector('.h-extra'); if (el._h !== html) { el._h = html; el.innerHTML = html; } }
  extraEl() { return this.root.querySelector('.h-extra'); }
  setTickets(n) { this.root.querySelector('.h-tix').textContent = n == null ? '' : `🎟 ${n}`; }
  toast(msg, t = 1.6) { this.toastEl.textContent = msg; this.toastEl.classList.add('on'); this.toastT = t; }
  update(dt, world, cam, slow) {
    const h = world.heroes()[0];
    if (h) {
      this.hp.style.width = (h.hp / h.maxHp * 100) + '%';
      this.tm.style.width = (h.meter / HERO.timeMax * 100) + '%';
      this.tmBox.classList.toggle('ready', h.meter >= HERO.tapCost);
      this.tmBox.classList.toggle('slow', !!slow);
    }
    const n = world.enemies().filter(e => e.state !== 'dead').length;
    this.waveEl.textContent = this.waveText == null ? '' : this.waveText.includes('{n}') ? this.waveText.replace('{n}', n) : this.waveText;
    if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) this.toastEl.classList.remove('on'); }
    // edge arrows: enemies winding up an attack that you cannot see
    let i = 0;
    for (const e of world.ents) {
      if (e.kind !== 'enemy' || !e.alive || e.state !== 'attack' || e.stateT > 30) continue;
      this.v.set(e.x, e.y + 1.2, e.z).project(cam);
      const behind = this.v.z > 1, off = behind || Math.abs(this.v.x) > 0.92 || Math.abs(this.v.y) > 0.9;
      if (!off) continue;
      let x = this.v.x, y = this.v.y; if (behind) { x = -x; y = -1; }
      const a = Math.atan2(y, x), r = 0.86;
      const el = this.arrowEls[i] || (this.arrowEls[i] = this.arrows.appendChild(document.createElement('i')));
      el.style.display = 'block';
      el.style.left = (50 + Math.cos(a) * r * 50) + '%'; el.style.top = (50 - Math.sin(a) * r * 46) + '%';
      el.style.transform = `translate(-50%,-50%) rotate(${-a}rad)`;
      i++;
    }
    for (; i < this.arrowEls.length; i++) this.arrowEls[i].style.display = 'none';
  }
}
