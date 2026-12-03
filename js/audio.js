// Synthesized sounds (no files). Each attack family has its own tell sound so you can hear what is coming.
let ctx = null, master = null;
function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination); } catch (e) { return null; } }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
addEventListener('pointerdown', () => ac(), { once: true });
addEventListener('keydown', () => ac(), { once: true });

function tone({ f = 440, f2 = f, t = 0.12, type = 'sine', g = 0.3, delay = 0 }) {
  const c = ac(); if (!c) return;
  const o = c.createOscillator(), v = c.createGain(), t0 = c.currentTime + delay;
  o.type = type; o.frequency.setValueAtTime(f, t0); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + t);
  v.gain.setValueAtTime(0.0001, t0); v.gain.exponentialRampToValueAtTime(g, t0 + 0.008); v.gain.exponentialRampToValueAtTime(0.0001, t0 + t);
  o.connect(v); v.connect(master); o.start(t0); o.stop(t0 + t + 0.02);
}
function noise({ t = 0.15, g = 0.3, hp = 400, lp = 6000, delay = 0 }) {
  const c = ac(); if (!c) return;
  const n = c.createBufferSource(), b = c.createBuffer(1, Math.ceil(c.sampleRate * t), c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  n.buffer = b;
  const h = c.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = hp;
  const l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = lp;
  const v = c.createGain(); v.gain.value = g;
  n.connect(h); h.connect(l); l.connect(v); v.connect(master); n.start(c.currentTime + delay);
}

export const SFX = {
  tell(family) {
    if (family === 'smash') { tone({ f: 70, f2: 140, t: 0.45, type: 'sawtooth', g: 0.22 }); }            // orange: low rising groan
    else if (family === 'lunge') { tone({ f: 1400, f2: 2600, t: 0.18, type: 'triangle', g: 0.15 }); }     // blue: sharp rising whistle
    else { tone({ f: 900, t: 0.05, type: 'square', g: 0.08 }); tone({ f: 900, t: 0.05, type: 'square', g: 0.08, delay: 0.09 }); } // white: double tick
  },
  hit(heavy) { noise({ t: heavy ? 0.22 : 0.1, g: heavy ? 0.5 : 0.35, hp: 80, lp: heavy ? 1200 : 2500 }); tone({ f: heavy ? 90 : 140, f2: 50, t: 0.15, g: 0.35 }); },
  ko() { noise({ t: 0.25, g: 0.45, hp: 60, lp: 900 }); tone({ f: 120, f2: 40, t: 0.3, g: 0.4 }); },
  parry() { tone({ f: 2200, f2: 1700, t: 0.35, type: 'triangle', g: 0.25 }); tone({ f: 3300, f2: 2600, t: 0.25, type: 'sine', g: 0.15 }); noise({ t: 0.06, g: 0.25, hp: 3000 }); },
  clash() { tone({ f: 1500, f2: 900, t: 0.3, type: 'sawtooth', g: 0.14 }); noise({ t: 0.12, g: 0.35, hp: 1500 }); },
  slip() { noise({ t: 0.3, g: 0.22, hp: 500, lp: 3000 }); tone({ f: 600, f2: 200, t: 0.3, g: 0.08 }); },
  block() { noise({ t: 0.08, g: 0.25, hp: 300, lp: 2000 }); },
  guardbreak() { tone({ f: 200, f2: 60, t: 0.3, type: 'square', g: 0.2 }); noise({ t: 0.2, g: 0.3, hp: 100, lp: 1500 }); },
  limb() { noise({ t: 0.08, g: 0.4, hp: 1200, lp: 5000 }); tone({ f: 300, f2: 120, t: 0.12, type: 'square', g: 0.15 }); },
  grab() { noise({ t: 0.08, g: 0.2, hp: 200, lp: 1500 }); },
  throw() { noise({ t: 0.25, g: 0.18, hp: 400, lp: 2500 }); },
  slam() { noise({ t: 0.35, g: 0.6, hp: 40, lp: 700 }); tone({ f: 60, f2: 30, t: 0.4, g: 0.5 }); },
  splash() { noise({ t: 0.6, g: 0.35, hp: 300, lp: 4000 }); },
  whoosh() { noise({ t: 0.18, g: 0.12, hp: 900, lp: 4000 }); },
};
