// Turns keyboard/mouse, gamepad and touch into one per-tick command for player 1.
// Command: {mx,mz (world, camera-relative), btn, pressed, released, timeTap, timeHold, holdT}
import { BTN } from '../config.js';
import { settings } from '../save.js';

const KEYMAP = { Space: BTN.JUMP, KeyJ: BTN.LIGHT, KeyK: BTN.HEAVY, ShiftLeft: BTN.DODGE, ShiftRight: BTN.DODGE, KeyL: BTN.DODGE, KeyE: BTN.TIME, KeyQ: BTN.TIME };

// Turns raw stick + buttons into a sim command (edges, TIME tap vs hold). One per player.
export class CmdBuilder {
  constructor() { this.lastBtn = 0; this.holdT = 0; }
  build(ax, ay, btn, camYaw, invert = false) {
    const len = Math.hypot(ax, ay); if (len > 1) { ax /= len; ay /= len; }
    if (invert) { ax = -ax; ay = -ay; }
    const c = Math.cos(camYaw), s = Math.sin(camYaw);
    const pressed = btn & ~this.lastBtn, released = ~btn & this.lastBtn;
    this.lastBtn = btn;
    let timeTap = false, timeHold = false;
    if (btn & BTN.TIME) { this.holdT++; if (this.holdT >= 15) timeHold = true; }
    else { if (released & BTN.TIME && this.holdT < 15) timeTap = true; this.holdT = 0; }
    return { mx: -ax * c + ay * s, mz: ax * s + ay * c, btn, pressed: pressed & ~BTN.TIME, released, timeTap, timeHold, holdT: this.holdT, ax, ay };
  }
}

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouseBtn = 0;
    this.camDX = 0; this.camDY = 0;
    this.touch = { ax: 0, ay: 0, btn: 0 };
    this.cb = new CmdBuilder();
    this.source = 'keyboard';           // last used: keyboard | gamepad | touch
    this.override = null;               // debug injection {cmd, ticks}
    this.enabled = true;
    addEventListener('keydown', e => { if (e.repeat) return; this.keys.add(e.code); this.source = 'keyboard'; if (KEYMAP[e.code] || e.code === 'Space') e.preventDefault(); });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.mouseBtn = 0; });
    canvas.addEventListener('mousedown', e => {
      if (e.pointerType === 'touch') return;
      if (document.pointerLockElement !== canvas && this.enabled) { canvas.requestPointerLock?.(); return; }
      this.mouseBtn |= e.button === 0 ? BTN.LIGHT : e.button === 2 ? BTN.HEAVY : 0; this.source = 'keyboard';
    });
    addEventListener('mouseup', e => { this.mouseBtn &= ~(e.button === 0 ? BTN.LIGHT : e.button === 2 ? BTN.HEAVY : 0); });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('mousemove', e => {
      if (document.pointerLockElement === canvas) { this.camDX += e.movementX * 0.0032; this.camDY += e.movementY * 0.0032; }
    });
  }

  gamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p) continue;
      const dz = v => Math.abs(v) < 0.18 ? 0 : v;
      const b = i => p.buttons[i] && p.buttons[i].pressed;
      let btn = 0;
      if (b(0)) btn |= BTN.JUMP; if (b(2)) btn |= BTN.LIGHT; if (b(3)) btn |= BTN.HEAVY;
      if (b(1) || b(5)) btn |= BTN.DODGE; if (b(4) || b(7) || b(6)) btn |= BTN.TIME;
      const g = { ax: dz(p.axes[0] || 0), ay: -dz(p.axes[1] || 0), cx: dz(p.axes[2] || 0), cy: dz(p.axes[3] || 0), btn };
      if (btn || g.ax || g.ay || g.cx || g.cy) this.source = 'gamepad';
      return g;
    }
    return null;
  }

  // Called once per sim tick. camYaw = current camera yaw.
  poll(camYaw) {
    if (this.override && this.override.ticks > 0) { this.override.ticks--; return this.build(this.override.cmd.ax || 0, this.override.cmd.ay || 0, this.override.cmd.btn || 0, camYaw); }
    let ax = 0, ay = 0, btn = 0;
    if (this.enabled) {
      const K = c => this.keys.has(c);
      ax = (K('KeyD') || K('ArrowRight') ? 1 : 0) - (K('KeyA') || K('ArrowLeft') ? 1 : 0);
      ay = (K('KeyW') || K('ArrowUp') ? 1 : 0) - (K('KeyS') || K('ArrowDown') ? 1 : 0);
      for (const c of this.keys) btn |= KEYMAP[c] || 0;
      btn |= this.mouseBtn;
      const g = this.gamepad();
      if (g) { ax += g.ax; ay += g.ay; btn |= g.btn; this.camDX += g.cx * 0.05; this.camDY += g.cy * 0.035; }
      ax += this.touch.ax; ay += this.touch.ay; btn |= this.touch.btn;
    }
    return this.build(ax, ay, btn, camYaw);
  }

  build(ax, ay, btn, camYaw) {
    if (this.remote0) { ax += this.remote0.ax || 0; ay += this.remote0.ay || 0; btn |= this.remote0.btn || 0; if (this.remote0.cx) { this.camDX += this.remote0.cx; this.remote0.cx = 0; } }
    return this.cb.build(ax, ay, btn, camYaw, this.invertControls);
  }

  takeCam() {
    const sens = settings().sens || 1, inv = settings().invertY ? -1 : 1;
    const d = { dx: this.camDX * sens, dy: this.camDY * sens * inv };
    this.camDX = 0; this.camDY = 0;
    return d;
  }
}
