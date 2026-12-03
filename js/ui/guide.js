// Step-by-step in-game guide. Each step waits for `when`, shows a prompt, completes on `done`.
// Prompts use glyphs for the device you last touched. Finished steps are remembered in the save.
import { load, save } from '../save.js';

export const GLYPHS = {
  keyboard: { MOVE: 'W A S D', CAM: 'the mouse (click the game to lock it)', LIGHT: 'J or left click', HEAVY: 'K or right click', DODGE: 'Shift (Guard)', JUMP: 'Space', TIME: 'E' },
  gamepad: { MOVE: 'the left stick', CAM: 'the right stick', LIGHT: 'X', HEAVY: 'Y', DODGE: 'B (Guard)', JUMP: 'A', TIME: 'LB' },
  touch: { MOVE: 'your left thumb', CAM: 'a drag on the right side', LIGHT: 'PUNCH', HEAVY: 'HEAVY / GRAB', DODGE: 'GUARD', JUMP: 'JUMP', TIME: 'TIME' },
};
export const fill = (txt, src) => txt.replace(/\{(\w+)\}/g, (_, k) => `<b>${(GLYPHS[src] || GLYPHS.keyboard)[k] || k}</b>`);

export class Guide {
  constructor(root, getSource, touchUI) {
    this.root = root; this.getSource = getSource; this.touchUI = touchUI;
    this.steps = []; this.i = 0; this.active = false; this.counters = {};
    this.key = '';
  }
  start(key, steps) {
    this.key = key; this.steps = steps; this.counters = {};
    const doneList = load().guide[key] || 0;
    this.i = doneList >= steps.length ? steps.length : 0;
    this.active = false; this.render();
  }
  replay() { load().guide[this.key] = 0; save(); this.start(this.key, this.steps); }
  skip() { this.i = this.steps.length; load().guide[this.key] = this.i; save(); this.render(); }
  // ev: sim/ui events this tick; st: state the predicates read
  update(evs, st) {
    if (this.i >= this.steps.length) return;
    const s = this.steps[this.i];
    for (const e of evs) this.counters[e.type] = (this.counters[e.type] || 0) + 1;
    if (!this.active) {
      if (!s.when || (typeof s.when === 'string' ? evs.some(e => e.type === s.when) : s.when(st))) { this.active = true; this.counters = {}; this.shownAt = performance.now(); this.render(); }
      return;
    }
    if (typeof s.done === 'string' ? (this.counters[s.done] || 0) >= (s.count || 1) : s.done(st, this.counters)) {
      this.i++; this.active = false; load().guide[this.key] = this.i; save();
      this.root.classList.add('good'); setTimeout(() => this.root.classList.remove('good'), 350);
      this.render();
    }
  }
  render() {
    const s = this.steps[this.i];
    if (!s || !this.active) { this.root.classList.remove('on'); this.touchUI?.highlight(null); return; }
    this.root.innerHTML = `<div class="g-step">${this.i + 1} / ${this.steps.length}</div><div class="g-txt">${fill(s.prompt, this.getSource())}</div><button class="g-skip" aria-label="Skip tutorial">Skip</button>`;
    this.root.querySelector('.g-skip').onclick = () => this.skip();
    this.root.classList.add('on');
    this.touchUI?.highlight(s.highlight || null);
  }
  refresh() { if (this.active) this.render(); }
}
