// Paper-puppet rig: flat extruded cut-out parts on hinges, black with a one-color rim.
import * as THREE from 'three';
import { ATTACKS } from '../config.js';

const DEPTH = 0.05;
const geoCache = new Map();
function ext(key, build) {
  if (!geoCache.has(key)) {
    const s = new THREE.Shape(); build(s);
    const g = new THREE.ExtrudeGeometry(s, { depth: DEPTH, bevelEnabled: false, curveSegments: 10 });
    g.translate(0, 0, -DEPTH / 2);
    geoCache.set(key, g);
  }
  return geoCache.get(key);
}
// rounded limb hanging down from its joint (0,0) to (0,-len)
const limb = (w, len) => ext(`limb${w}_${len}`, s => { const r = w / 2; s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r * 0.85, -len + r); s.absarc(0, -len + r, r * 0.85, 0, -Math.PI, true); s.lineTo(-r, 0); });
const circle = r => ext(`c${r}`, s => s.absarc(0, 0, r, 0, Math.PI * 2, false));
const torsoG = ext('torso', s => { s.moveTo(-0.17, 0); s.lineTo(0.17, 0); s.lineTo(0.27, 0.56); s.quadraticCurveTo(0, 0.66, -0.27, 0.56); s.lineTo(-0.17, 0); });
const capG = ext('cap', s => { s.moveTo(-0.17, 0.12); s.quadraticCurveTo(-0.16, 0.3, 0, 0.31); s.quadraticCurveTo(0.16, 0.3, 0.17, 0.12); s.lineTo(0.3, 0.1); s.lineTo(0.3, 0.06); s.lineTo(-0.19, 0.06); s.lineTo(-0.17, 0.12); });
const footG = ext('foot', s => { s.moveTo(-0.07, 0); s.lineTo(0.07, 0); s.lineTo(0.07, -0.07); s.lineTo(-0.07, -0.07); });
const bandG = ext('band', s => { s.moveTo(-0.075, 0); s.lineTo(0.075, 0); s.lineTo(0.075, -0.06); s.lineTo(-0.075, -0.06); });
const hornG = ext('brute', s => { s.moveTo(-0.32, 0.5); s.lineTo(0.32, 0.5); s.lineTo(0.36, 0.62); s.lineTo(-0.36, 0.62); });

const black = new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.95, metalness: 0 });
const rimMats = new Map();
const rimMat = c => { if (!rimMats.has(c)) rimMats.set(c, new THREE.MeshBasicMaterial({ color: c, side: THREE.BackSide })); return rimMats.get(c); };
const accentMats = new Map();
const accentMat = c => { if (!accentMats.has(c)) accentMats.set(c, new THREE.MeshBasicMaterial({ color: c })); return accentMats.get(c); };

const ghostBlack = new THREE.MeshBasicMaterial({ color: 0x15151a, transparent: true, opacity: 0.45, depthWrite: false });
let bodyMat = black;
function part(parent, geo, rim, x = 0, y = 0, z = 0) {
  const pivot = new THREE.Group(); pivot.position.set(x, y, z); parent.add(pivot);
  const m = new THREE.Mesh(geo, bodyMat); pivot.add(m);
  const r = new THREE.Mesh(geo, rimMat(rim)); r.scale.set(1.13, 1.07, 1.0); r.position.z = 0; pivot.add(r);
  return pivot;
}

export class Puppet {
  constructor({ rim = 0xe23b2e, accent = rim, kind = 'hero', scale = 1, ghost = false, outfit = null } = {}) {
    bodyMat = ghost ? ghostBlack : black;
    this.root = new THREE.Group();
    this.outfit = outfit;
    this.root.scale.setScalar(scale);
    const body = this.body = new THREE.Group(); body.position.y = 0.95; this.root.add(body);
    const torso = this.torso = part(body, torsoG, rim);
    this.head = part(torso, circle(0.15), rim, 0, 0.8);
    if (kind === 'hero') { const cap = new THREE.Mesh(capG, accentMat(accent)); cap.position.y = -0.02; cap.position.z = 0.004; this.head.add(cap); }
    if (kind === 'brute') { const h = new THREE.Mesh(hornG, black); torso.add(h); }
    this.lSh = part(torso, limb(0.11, 0.33), rim, -0.25, 0.55); this.lEl = part(this.lSh, limb(0.1, 0.31), rim, 0, -0.31);
    this.rSh = part(torso, limb(0.11, 0.33), rim, 0.25, 0.55); this.rEl = part(this.rSh, limb(0.1, 0.31), rim, 0, -0.31);
    part(this.lEl, circle(0.07), rim, 0, -0.33); part(this.rEl, circle(0.07), rim, 0, -0.33);
    if (kind === 'hero') { // rolled sleeves: accent bands
      for (const sh of [this.lSh, this.rSh]) { const b = new THREE.Mesh(bandG, accentMat(0xd8d2c4)); b.position.set(0, -0.24, 0.006); sh.add(b); }
    }
    this.lHip = part(body, limb(0.14, 0.45), rim, -0.1, 0.02); this.lKn = part(this.lHip, limb(0.12, 0.45), rim, 0, -0.43);
    this.rHip = part(body, limb(0.14, 0.45), rim, 0.1, 0.02); this.rKn = part(this.rHip, limb(0.12, 0.45), rim, 0, -0.43);
    part(this.lKn, footG, rim, 0, -0.43); part(this.rKn, footG, rim, 0, -0.43);
    if (outfit && OUTFITS[outfit]) OUTFITS[outfit](this, rim, accent);
    bodyMat = black;
    this.cur = {}; this.walk = 0;
    // blob shadow
    const sh = new THREE.Mesh(Puppet.shadowGeo || (Puppet.shadowGeo = new THREE.CircleGeometry(0.45, 20).rotateX(-Math.PI / 2)), Puppet.shadowMat || (Puppet.shadowMat = new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.45, depthWrite: false })));
    sh.position.y = 0.01; this.shadow = sh;
  }

  // e: sim entity (interpolated pos handled by caller)
  update(e, dtReal, speed) {
    const t = e.state === 'attack' ? attackPose(e) : POSES[e.state] ? POSES[e.state](e, this) : POSES.idle(e, this);
    if (e.state === 'move') this.walk += speed * dtReal * 2.4;
    const snap = e.state === 'attack' || e.state === 'dodge' ? 0.55 : 0.22;
    const a = 1 - Math.pow(1 - snap, dtReal * 60);
    for (const k in t) this.cur[k] = (this.cur[k] ?? t[k]) + (t[k] - (this.cur[k] ?? t[k])) * a;
    const c = this.cur;
    // stop-motion boil: tiny pose jitter re-rolled 12 times a second, like hand-moved paper
    const stepT = Math.floor(performance.now() / 83);
    if (stepT !== this.boilT && !Puppet.calm) { this.boilT = stepT; this.boil = [Math.random() - .5, Math.random() - .5, Math.random() - .5]; }
    const b = this.boil || [0, 0, 0], j = 0.035;
    this.root.position.y += b[2] * 0.012;
    this.body.rotation.set(c.lean || 0, c.twist || 0, c.roll || 0);
    this.body.position.y = 0.95 - (c.drop || 0);
    this.head.rotation.x = (c.head || 0) + b[2] * j; this.head.rotation.z = b[0] * j;
    this.lSh.rotation.set((c.lSh || 0) + b[0] * j, 0, -(c.lShZ || 0)); this.lEl.rotation.x = c.lEl || 0;
    this.rSh.rotation.set((c.rSh || 0) + b[1] * j, 0, c.rShZ || 0); this.rEl.rotation.x = c.rEl || 0;
    this.lHip.rotation.x = c.lHip || 0; this.lKn.rotation.x = c.lKn || 0;
    this.rHip.rotation.x = c.rHip || 0; this.rKn.rotation.x = c.rKn || 0;
  }
}

// Extra cut-out pieces per outfit / enemy look. Levels and styles can add their own: OUTFITS.name = (puppet, rim, accent) => {}
export const OUTFITS = {
  coat(p) { const g = ext('coat', s => { s.moveTo(-0.3, 0.6); s.lineTo(0.3, 0.6); s.lineTo(0.36, -0.55); s.lineTo(-0.36, -0.55); }); const m = new THREE.Mesh(g, black); m.position.z = -0.03; p.torso.add(m); },
  mask(p, rim) { const g = circle(0.09); const m = new THREE.Mesh(g, accentMat(0x9aa0ad)); m.position.set(0, -0.05, 0.03); p.head.add(m); },
  tophat(p, rim, accent) { const g = ext('tophat', s => { s.moveTo(-0.12, 0.1); s.lineTo(0.12, 0.1); s.lineTo(0.12, 0.42); s.lineTo(-0.12, 0.42); }); p.head.add(new THREE.Mesh(g, black)); const b = new THREE.Mesh(ext('brim', s => { s.moveTo(-0.22, 0.08); s.lineTo(0.22, 0.08); s.lineTo(0.22, 0.13); s.lineTo(-0.22, 0.13); }), accentMat(accent)); p.head.add(b); },
  cloak(p) { const g = ext('cloak', s => { s.moveTo(-0.32, 0.62); s.lineTo(0.32, 0.62); s.lineTo(0.5, -0.7); s.lineTo(-0.5, -0.7); }); const m = new THREE.Mesh(g, black); m.position.z = -0.05; p.torso.add(m); },
  suit(p, rim) { const t = new THREE.Mesh(ext('tie', s => { s.moveTo(-0.03, 0.55); s.lineTo(0.03, 0.55); s.lineTo(0.05, 0.2); s.lineTo(0, 0.12); s.lineTo(-0.05, 0.2); }), accentMat(rim)); t.position.z = 0.03; p.torso.add(t); },
  helmet(p) { const g = circle(0.19); const m = new THREE.Mesh(g, accentMat(0xd8d2c4)); m.scale.set(1, 1, 0.5); m.position.z = -0.01; p.head.add(m); },
};

// Angles: negative x swings a limb forward (+z). Positive lean = falls back.
const GUARD = { lSh: -0.35, lEl: -1.7, rSh: -0.25, rEl: -1.8, lShZ: 0.15, rShZ: 0.15 };
const POSES = {
  idle: (e) => ({ ...GUARD, drop: 0.04 + Math.sin(performance.now() / 420 + e.id) * 0.02, lHip: -0.15, rHip: 0.15, lKn: 0.25, rKn: 0.2, lean: -0.08 }),
  move: (e, p) => { const s = Math.sin(p.walk), c = Math.cos(p.walk); return { ...GUARD, lHip: s * 0.75, rHip: -s * 0.75, lKn: Math.max(0, -c) * 1.1 + 0.1, rKn: Math.max(0, c) * 1.1 + 0.1, lSh: -0.3 - s * 0.35, rSh: -0.3 + s * 0.35, drop: Math.abs(c) * 0.05, lean: -0.18 }; },
  jump: () => ({ ...GUARD, lHip: -0.9, rHip: -0.5, lKn: 1.5, rKn: 1.2, lean: -0.1, lSh: -0.9, rSh: -0.9 }),
  dodge: () => ({ ...GUARD, lean: -0.75, drop: 0.3, lHip: -0.6, rHip: 0.5, lKn: 1.2, rKn: 0.6, lSh: 0.6, rSh: 0.6, lEl: -0.3, rEl: -0.3 }),
  block: () => ({ lSh: -1.4, lEl: -2.0, rSh: -1.5, rEl: -2.0, lShZ: -0.35, rShZ: -0.35, lean: -0.15, drop: 0.12, lHip: -0.3, rHip: 0.3, lKn: 0.5, rKn: 0.4, head: 0.2 }),
  hitstun: (e) => ({ lean: 0.5, head: 0.5, lSh: 0.7, rSh: 0.5, lEl: -0.4, rEl: -0.6, lHip: 0.3, rHip: -0.2, lKn: 0.4, rKn: 0.3, roll: (e.id % 2 ? 0.2 : -0.2) }),
  knockdown: (e) => ({ lean: e.ground ? 1.5 : 0.9 + Math.min(0.6, e.stateT / 30), drop: e.ground ? 0.78 : 0.2, lSh: -2.6, rSh: -2.4, lHip: -0.4, rHip: -0.1, lKn: 0.6, rKn: 0.3, head: 0.3 }),
  dead: (e) => ({ lean: e.ground ? 1.52 : 1.0, drop: e.ground ? 0.8 : 0.2, lSh: -2.8, rSh: -2.2, lHip: -0.2, rHip: 0.1, lKn: 0.2, rKn: 0.5, head: 0.4 }),
  getup: (e) => { const k = Math.min(1, e.stateT / 18); return { lean: 1.5 * (1 - k) - 0.3 * k, drop: 0.78 * (1 - k) + 0.15 * k, lHip: -1.2 * k, rHip: -0.4, lKn: 1.6 * k, rKn: 0.8, ...{ lSh: -0.5, rSh: -0.5, lEl: -1, rEl: -1 } }; },
};

function attackPose(e) {
  const A = ATTACKS[e.atk], t = e.stateT;
  const wind = Math.min(1, t / A.startup), act = t >= A.startup, rec = Math.max(0, (t - A.startup - A.active) / A.recovery);
  const legs = { lHip: -0.5, rHip: 0.35, lKn: 0.4, rKn: 0.15, drop: 0.08 };
  switch (e.atk) {
    case 'light1': case 'jab':
      return act ? { ...GUARD, ...legs, rSh: -1.55 + rec * 1.2, rEl: -0.05 - rec * 1.6, rShZ: 0.05, twist: -0.35 + rec * 0.3, lean: -0.2 }
                 : { ...GUARD, ...legs, rSh: 0.3 * wind, rEl: -2.0, twist: 0.25 * wind };
    case 'light2':
      return act ? { ...GUARD, ...legs, lSh: -1.55 + rec * 1.2, lEl: -0.05 - rec * 1.6, lShZ: 0.05, twist: 0.35 - rec * 0.3, lean: -0.2 }
                 : { ...GUARD, ...legs, lSh: 0.3 * wind, lEl: -2.0, twist: -0.25 * wind };
    case 'light3': {
      const spin = act || rec > 0 ? -Math.PI * 2 * Math.min(1, (t - A.startup) / (A.active + 6)) : 0.6 * wind;
      return { ...legs, twist: spin, rSh: -1.4, rShZ: 1.2, rEl: -0.2, lSh: -0.4, lEl: -1.6, lean: -0.25, drop: 0.15 };
    }
    case 'heavy': case 'slam':
      return act || rec > 0 ? { ...legs, lSh: -0.9 + rec * 0.6, rSh: -0.9 + rec * 0.6, lEl: -0.2, rEl: -0.2, lean: -0.55 + rec * 0.4, drop: 0.3 - rec * 0.2, lKn: 1.0, rKn: 0.4 }
                            : { ...legs, lSh: -3.0 * wind, rSh: -3.0 * wind, lEl: -0.5 * wind, rEl: -0.5 * wind, lean: 0.3 * wind, drop: 0.02 };
  }
  return GUARD;
}
