// Greybox 3D mannequins (capsule limbs on the same joints as the old puppet). Placeholder until real characters.
// Tells: an attacking enemy's arms glow in its attack-family color during the wind-up.
import * as THREE from 'three';
import { ATTACKS, FAMILY } from '../config.js';

const geo = {};
const cap = (r, len) => geo[`c${r}${len}`] || (geo[`c${r}${len}`] = new THREE.CapsuleGeometry(r, len, 4, 10).translate(0, -len / 2 - r * 0.6, 0));
const box = (w, h, d) => geo[`b${w}${h}${d}`] || (geo[`b${w}${h}${d}`] = new THREE.BoxGeometry(w, h, d));
const sph = r => geo[`s${r}`] || (geo[`s${r}`] = new THREE.SphereGeometry(r, 16, 12));

const LOOKS = {
  hero: { body: 0x45536a, skin: 0xc9a487, accent: 0xb33a2e },
  grunt: { body: 0x8c9196, skin: 0xb59a86, accent: 0x5f6469 },
  heavy: { body: 0x626872, skin: 0xa48770, accent: 0x2f3237 },
  ghost: { body: 0x6f86a8, skin: 0x8fa6c8, accent: 0x6f86a8 },
};

export class Mannequin {
  constructor(kind = 'grunt', { scale = 1, ghost = false } = {}) {
    const L = LOOKS[ghost ? 'ghost' : kind] || LOOKS.grunt;
    const mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, metalness: 0, transparent: ghost, opacity: ghost ? 0.45 : 1 });
    this.mBody = mat(L.body); this.mSkin = mat(L.skin); this.mAcc = mat(L.accent);
    this.armMat = mat(L.body); // its own material so the tell can glow
    this.root = new THREE.Group(); this.root.scale.setScalar(scale);
    const body = this.body = new THREE.Group(); body.position.y = 0.95; this.root.add(body);
    const add = (parent, g, m, x = 0, y = 0, z = 0) => { const p = new THREE.Group(); p.position.set(x, y, z); parent.add(p); if (g) { const mesh = new THREE.Mesh(g, m); mesh.castShadow = true; p.add(mesh); } return p; };
    this.torso = add(body, null, null);
    const t = new THREE.Mesh(box(0.46, 0.6, 0.26), this.mBody); t.position.y = 0.32; t.castShadow = true; this.torso.add(t);
    const hips = new THREE.Mesh(box(0.38, 0.2, 0.24), this.mBody); hips.position.y = 0.02; hips.castShadow = true; this.torso.add(hips);
    this.head = add(this.torso, sph(0.14), this.mSkin, 0, 0.78);
    if (kind === 'hero') { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.08, 16), this.mAcc); c.position.y = 0.1; this.head.add(c); const b = new THREE.Mesh(box(0.16, 0.02, 0.14), this.mAcc); b.position.set(0, 0.07, 0.12); this.head.add(b); }
    if (kind === 'heavy') { const n = new THREE.Mesh(box(0.62, 0.18, 0.32), this.mBody); n.position.y = 0.6; n.castShadow = true; this.torso.add(n); }
    this.lSh = add(this.torso, cap(0.06, 0.24), this.armMat, -0.3, 0.58); this.lEl = add(this.lSh, cap(0.055, 0.22), this.armMat, 0, -0.33);
    this.rSh = add(this.torso, cap(0.06, 0.24), this.armMat, 0.3, 0.58); this.rEl = add(this.rSh, cap(0.055, 0.22), this.armMat, 0, -0.33);
    add(this.lEl, sph(0.065), this.mSkin, 0, -0.33); add(this.rEl, sph(0.065), this.mSkin, 0, -0.33);
    this.lHip = add(body, cap(0.08, 0.32), this.mBody, -0.11, 0); this.lKn = add(this.lHip, cap(0.07, 0.32), this.mBody, 0, -0.45);
    this.rHip = add(body, cap(0.08, 0.32), this.mBody, 0.11, 0); this.rKn = add(this.rHip, cap(0.07, 0.32), this.mBody, 0, -0.45);
    add(this.lKn, box(0.11, 0.07, 0.24), this.mAcc, 0, -0.45, 0.05); add(this.rKn, box(0.11, 0.07, 0.24), this.mAcc, 0, -0.45, 0.05);
    this.cur = {}; this.walk = 0; this.glow = 0;
    this.shadow = new THREE.Mesh(Mannequin.sg || (Mannequin.sg = new THREE.CircleGeometry(0.42, 20).rotateX(-Math.PI / 2)), Mannequin.sm || (Mannequin.sm = new THREE.MeshBasicMaterial({ color: 0x1e2430, transparent: true, opacity: 0.35, depthWrite: false })));
    this.shadow.position.y = 0.01;
  }

  update(e, dt, speed) {
    const t = pose(e, this);
    if (e.state === 'move') this.walk += speed * dt * 2.4;
    const snap = ['attack', 'dodge', 'ragdoll', 'thrown', 'takedown'].includes(e.state) ? 0.5 : 0.22;
    const a = 1 - Math.pow(1 - snap, dt * 60);
    for (const k in t) this.cur[k] = (this.cur[k] ?? t[k]) + (t[k] - (this.cur[k] ?? t[k])) * a;
    const c = this.cur;
    this.body.rotation.set(c.lean || 0, c.twist || 0, c.roll || 0);
    this.body.position.y = 0.95 - (c.drop || 0);
    this.head.rotation.x = c.head || 0;
    this.lSh.rotation.set(c.lSh || 0, 0, -(c.lShZ || 0)); this.lEl.rotation.x = c.lEl || 0;
    this.rSh.rotation.set(c.rSh || 0, 0, c.rShZ || 0); this.rEl.rotation.x = c.rEl || 0;
    this.lHip.rotation.x = c.lHip || 0; this.lKn.rotation.x = c.lKn || 0;
    this.rHip.rotation.x = c.rHip || 0; this.rKn.rotation.x = c.rKn || 0;
    // tumbling bodies spin
    if (e.state === 'ragdoll' || e.state === 'thrown') { this.root.rotation.x = e.ext.spin || 0; } else this.root.rotation.x = 0;
    // the tell: arms glow in the attack family's color through the wind-up
    let glow = 0, col = 0xffffff;
    if (e.kind === 'enemy' && e.state === 'attack') {
      const A = ATTACKS[e.atk], s = e.su ?? A.startup;
      if (e.stateT < s + A.active) { glow = Math.min(1, e.stateT / (s * 0.6)); col = FAMILY[A.family || 'strike'].color; }
    }
    this.glow += (glow - this.glow) * Math.min(1, dt * 18);
    this.armMat.emissive.setHex(col); this.armMat.emissiveIntensity = this.glow * 1.6;
  }
}

const GUARD = { lSh: -0.55, lEl: -1.9, rSh: -0.45, rEl: -2.0, lShZ: 0.15, rShZ: 0.15 };
function pose(e, p) {
  const limp = e.ext.limbs && e.ext.limbs.arms <= 0 ? { lSh: 0.1, rSh: 0.15, lEl: -0.1, rEl: -0.1, lShZ: 0.05, rShZ: 0.05 } : null;
  switch (e.state) {
    case 'idle': return { ...GUARD, ...limp, drop: 0.04 + Math.sin(performance.now() / 420 + e.id) * 0.015, lHip: -0.15, rHip: 0.15, lKn: 0.25, rKn: 0.2, lean: -0.06 };
    case 'move': { const s = Math.sin(p.walk), c = Math.cos(p.walk); return { ...GUARD, ...limp, lHip: s * 0.75, rHip: -s * 0.75, lKn: Math.max(0, -c) * 1.1 + 0.1, rKn: Math.max(0, c) * 1.1 + 0.1, lSh: -0.4 - s * 0.3, rSh: -0.4 + s * 0.3, drop: Math.abs(c) * 0.04, lean: -0.15 }; }
    case 'jump': return { ...GUARD, lHip: -0.9, rHip: -0.5, lKn: 1.5, rKn: 1.2, lean: -0.1 };
    case 'dodge': return { lean: -0.8, drop: 0.35, lHip: -0.7, rHip: 0.6, lKn: 1.3, rKn: 0.6, lSh: 0.5, rSh: 0.5, lEl: -0.4, rEl: -0.4, twist: e.ext.longRoll ? e.stateT * 0.35 : 0 };
    case 'block': return { lSh: -1.5, lEl: -2.1, rSh: -1.55, rEl: -2.1, lShZ: -0.3, rShZ: -0.3, lean: -0.12, drop: 0.12, lHip: -0.3, rHip: 0.3, lKn: 0.5, rKn: 0.4, head: 0.2 };
    case 'hitstun': return { lean: 0.45, head: 0.45, lSh: 0.6, rSh: 0.5, lEl: -0.5, rEl: -0.6, lHip: 0.3, rHip: -0.2, lKn: 0.4, rKn: 0.3, roll: (e.id % 2 ? 0.18 : -0.18) };
    case 'knockdown': case 'dead': case 'ragdoll': case 'thrown': return { lean: e.ground && e.state !== 'thrown' ? 1.5 : 0.6, drop: e.ground && e.state !== 'thrown' ? 0.8 : 0.2, lSh: -2.4, rSh: -2.0, lEl: -0.3, rEl: -0.6, lHip: -0.5, rHip: 0.1, lKn: 0.8, rKn: 0.3, head: 0.4, roll: 0.2 };
    case 'getup': { const k = Math.min(1, e.stateT / 18); return { lean: 1.5 * (1 - k), drop: 0.78 * (1 - k) + 0.1 * k, lHip: -1.2 * k, rHip: -0.4, lKn: 1.6 * k, rKn: 0.8, lSh: -0.5, rSh: -0.5, lEl: -1, rEl: -1 }; }
    case 'kneel': return { ...(limp || GUARD), drop: 0.48, lHip: -1.5, lKn: 1.6, rHip: 0.2, rKn: 1.9, lean: 0.12, head: 0.25 };
    case 'grab': return { lSh: -1.4, rSh: -1.4, lEl: -0.6, rEl: -0.6, lShZ: -0.2, rShZ: -0.2, lean: -0.25, drop: 0.12, lHip: -0.4, rHip: 0.4, lKn: 0.6, rKn: 0.4 };
    case 'held': return { lean: 0.3, drop: 0.25, lSh: -0.2, rSh: 0.3, lEl: -0.2, rEl: -0.4, lHip: -0.6, rHip: -0.2, lKn: 0.9, rKn: 0.6, head: 0.5, roll: 0.3 };
    case 'takedown': { const k = Math.min(1, e.stateT / 40); return { lean: 0.4 + k * 1.0, drop: 0.3 + k * 0.5, lSh: -2.2, rSh: -1.8, lHip: -0.8, rHip: 0.2, lKn: 1.2, rKn: 0.5, head: 0.6, roll: k * 0.4 }; }
    case 'attack': return attackPose(e);
  }
  return GUARD;
}

function attackPose(e) {
  const A = ATTACKS[e.atk], t = e.stateT, s = e.su ?? A.startup;
  const wind = Math.min(1, t / s), act = t >= s, rec = Math.max(0, (t - s - A.active) / A.recovery);
  const legs = { lHip: -0.55, rHip: 0.4, lKn: 0.45, rKn: 0.15, drop: 0.08 };
  switch (e.atk) {
    case 'light1': case 'jab': case 'g_jab': case 'h_shove':
      return act ? { ...GUARD, ...legs, rSh: -1.6 + rec * 1.2, rEl: -0.05 - rec * 1.6, twist: -0.4 + rec * 0.3, lean: -0.22 }
                 : { ...GUARD, ...legs, rSh: 0.35 * wind, rEl: -2.1, twist: 0.35 * wind, lean: 0.12 * wind };
    case 'light2':
      return act ? { ...GUARD, ...legs, lSh: -1.6 + rec * 1.2, lEl: -0.05 - rec * 1.6, twist: 0.4 - rec * 0.3, lean: -0.22 }
                 : { ...GUARD, ...legs, lSh: 0.35 * wind, lEl: -2.1, twist: -0.35 * wind };
    case 'light3': case 'h_hook': case 'counter': {
      const spin = act ? -1.2 * Math.min(1, (t - s) / (A.active + 4)) : 0.7 * wind;
      return { ...legs, twist: spin, rSh: -1.35, rShZ: 1.1 * (act ? 1 : wind), rEl: -0.3, lSh: -0.5, lEl: -1.7, lean: -0.25, drop: 0.12 };
    }
    case 'heavy': case 'slam': case 'h_smash':
      return act || rec > 0 ? { ...legs, lSh: -0.9 + rec * 0.6, rSh: -0.9 + rec * 0.6, lEl: -0.2, rEl: -0.2, lean: -0.6 + rec * 0.4, drop: 0.32 - rec * 0.2, lKn: 1.0, rKn: 0.4 }
                            : { ...legs, lSh: -3.0 * wind, rSh: -3.0 * wind, lEl: -0.5 * wind, rEl: -0.5 * wind, lean: 0.35 * wind, drop: 0.02 };
    case 'h_lunge':
      return act ? { lSh: -1.6, rSh: -1.6, lEl: -0.1, rEl: -0.1, lean: -0.9, drop: 0.3, lHip: -1.0, rHip: 0.8, lKn: 0.9, rKn: 0.2 }
                 : { ...GUARD, lean: 0.25 * wind, drop: 0.25 * wind, lHip: -0.4 * wind, rHip: 0.6 * wind, lKn: 1.1 * wind, rKn: 0.9 * wind };
  }
  return GUARD;
}
