// Scenery per planet (one Group each, toggled), star field, gravity rings, and the cut-out outfits.
import * as THREE from 'three';
import { OUTFITS } from '../../render/puppet.js';
import { fieldAt } from './planets.js';

const ACC = 0x4ea8ff;
const black = new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.95 });
const flat = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m; };
const shapeGeo = (build, depth = 0.05) => { const s = new THREE.Shape(); build(s); const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 12 }); g.translate(0, 0, -depth / 2); return g; };
const basic = c => new THREE.MeshBasicMaterial({ color: c });

// ---- outfits (cut-out add-ons) ----
let heroStyle = () => null;
export function setHeroStyleGetter(f) { heroStyle = f; }
OUTFITS.is_astro = (p, rim, accent) => {
  const st = heroStyle(); if (st && OUTFITS[st]) OUTFITS[st](p, rim, accent);
  const bubble = new THREE.Mesh(new THREE.CircleGeometry(0.24, 24), new THREE.MeshBasicMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.28, depthWrite: false }));
  bubble.position.set(0, 0.01, 0.05); p.head.add(bubble);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.235, 0.27, 24), basic(0xd8d2c4)); ring.position.z = 0.051; p.head.add(ring);
  const visor = flat(shapeGeo(s => { s.moveTo(-0.1, 0.02); s.lineTo(0.12, 0.02); s.lineTo(0.12, 0.09); s.lineTo(-0.1, 0.09); }), basic(accent)); visor.position.z = 0.055; p.head.add(visor);
  const pack = flat(new THREE.BoxGeometry(0.36, 0.42, 0.18), black, 0, 0.36, -0.12); p.torso.add(pack);
  const light = flat(new THREE.BoxGeometry(0.06, 0.06, 0.02), basic(accent), 0.12, 0.5, -0.22); p.torso.add(light);
};
OUTFITS.is_scout = (p) => {
  const ant = flat(new THREE.BoxGeometry(0.02, 0.22, 0.02), black, 0.06, 0.24, 0); p.head.add(ant);
  const eye = flat(new THREE.CircleGeometry(0.06, 12), basic(0x9fd2ff), 0, 0, 0.04); p.head.add(eye);
};
OUTFITS.is_rider = (p) => {
  const fin = flat(shapeGeo(s => { s.moveTo(0, 0.2); s.lineTo(0.08, 0.62); s.lineTo(-0.08, 0.2); }), basic(0x8fb8d0), 0, 0, -0.04); p.torso.add(fin);
};
OUTFITS.is_shell = (p) => {
  const plate = flat(shapeGeo(s => { s.moveTo(-0.3, 0.05); s.lineTo(0.3, 0.05); s.lineTo(0.36, 0.5); s.lineTo(0, 0.7); s.lineTo(-0.36, 0.5); }), new THREE.MeshBasicMaterial({ color: 0xdff0ff, transparent: true, opacity: 0.55 }), 0, 0, 0.04); p.torso.add(plate);
};
OUTFITS.is_drifter = (p) => {
  for (const x of [-0.12, 0.12]) { const j = flat(new THREE.CylinderGeometry(0.06, 0.08, 0.3, 8), black, x, 0.3, -0.1); p.torso.add(j); const f = flat(new THREE.CircleGeometry(0.05, 8), basic(0xffb46a), x, 0.12, -0.1); f.rotation.x = Math.PI / 2; p.torso.add(f); }
};
OUTFITS.is_horizon = (p) => {
  const halo = flat(shapeGeo(s => { s.absarc(0, 0, 0.62, 0, Math.PI * 2, false); const h = new THREE.Path(); h.absarc(0, 0, 0.5, 0, Math.PI * 2, true); s.holes.push(h); }), basic(0xe9f3ff), 0, 0.7, -0.08); p.torso.add(halo);
  const eye = flat(new THREE.CircleGeometry(0.07, 16), basic(ACC), 0, 0, 0.04); p.head.add(eye);
};

// ---- shared bits ----
export function buildStars(S) {
  const n = 700, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u); pos.set([Math.cos(a) * r * 150, Math.abs(u) * 150 * 0.9 + 4, Math.sin(a) * r * 150], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xe9f0ff, size: 0.6, sizeAttenuation: true, fog: false }));
  S.add(pts); return pts;
}

function groundTex(P) {
  const N = 512, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d');
  g.fillStyle = P.ground; g.fillRect(0, 0, N, N);
  for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.06})`; g.fillRect(Math.random() * N, Math.random() * N, 2 + Math.random() * 7, 2 + Math.random() * 3); }
  // heavy gravity glows blue on the floor
  const cell = 8;
  for (let y = 0; y < N; y += cell) for (let x = 0; x < N; x += cell) {
    const wx = (x / N - 0.5) * P.half * 2, wz = (0.5 - y / N) * P.half * 2;
    const f = Math.min(1, fieldAt(P, wx, wz)), a = Math.max(0, (1 - f)) * 0.55;
    if (a > 0.01) { g.fillStyle = `rgba(78,168,255,${a.toFixed(3)})`; g.fillRect(x, y, cell, cell); }
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// Builds one planet's group. Returns {group, update(dt, t)} plus named parts the level animates.
export function buildPlanet(id, P) {
  const G = new THREE.Group(); G.visible = false;
  const out = { group: G, rings: [], wave: null, tophat: null, spin: [] };
  const water = id === 'tide';
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(P.half * 2, P.half * 2), new THREE.MeshStandardMaterial({ map: groundTex(P), roughness: water ? 0.25 : 1, metalness: water ? 0.25 : 0 }));
  ground.rotation.x = -Math.PI / 2; G.add(ground);
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), new THREE.MeshStandardMaterial({ color: new THREE.Color(P.ground).multiplyScalar(0.7), roughness: water ? 0.3 : 1, metalness: water ? 0.2 : 0 }));
  outer.rotation.x = -Math.PI / 2; outer.position.y = -0.03; G.add(outer);
  // arena edge: thin accent posts (no walls in space)
  const postM = basic(ACC);
  for (let i = -P.half; i <= P.half; i += 3) for (const [x, z] of [[i, -P.half], [i, P.half], [-P.half, i], [P.half, i]]) G.add(flat(new THREE.BoxGeometry(0.08, 0.5, 0.08), postM, x, 0.25, z));
  // gravity rings that pulse at each mass inside the arena
  for (const m of P.masses) {
    if (Math.abs(m.x) > P.half + 2 || Math.abs(m.z) > P.half + 2) continue;
    for (let k = 0; k < 3; k++) {
      const r = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: ACC, transparent: true, opacity: 0.5, depthWrite: false }));
      r.position.set(m.x, 0.03, m.z); r.userData = { m, k }; G.add(r); out.rings.push(r);
    }
  }
  // crates / clouds
  const boxMat = id === 'ice' ? new THREE.MeshStandardMaterial({ color: 0xe6eef6, roughness: 0.4 }) : black;
  for (const b of P.boxes) {
    const geo = new THREE.BoxGeometry(b.hx * 2, id === 'ice' ? 1.6 : 1.3, b.hz * 2), m = flat(geo, boxMat, b.x, id === 'ice' ? 0.8 : 0.65, b.z); G.add(m);
    m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: ACC })));
  }
  // sky body
  if (P.sky) {
    const s = P.sky, body = flat(new THREE.SphereGeometry(s.r, 40, 20), new THREE.MeshBasicMaterial({ color: s.color, fog: false }), s.x, s.y, s.z); G.add(body);
    if (s.disk) {
      const disk = flat(new THREE.RingGeometry(s.r * 1.15, s.r * 2.1, 96), new THREE.MeshBasicMaterial({ color: 0xdfeeff, side: THREE.DoubleSide, transparent: true, opacity: 0.75, fog: false }), s.x, s.y, s.z);
      disk.rotation.x = Math.PI / 2 - 0.18; G.add(disk); out.spin.push(disk);
      const glow = flat(new THREE.RingGeometry(s.r * 1.0, s.r * 1.12, 96), new THREE.MeshBasicMaterial({ color: ACC, fog: false }), s.x, s.y, s.z - 0.5); G.add(glow);
    } else {
      const band = flat(new THREE.RingGeometry(s.r * 1.3, s.r * 1.45, 64), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.3, fog: false }), s.x, s.y, s.z);
      band.rotation.x = 1.2; G.add(band);
    }
  }
  if (id === 'deck') {
    // cargo deck: ribs overhead and a big window on the stars
    const rib = black;
    for (let z = -10; z <= 10; z += 5) { G.add(flat(new THREE.BoxGeometry(23, 0.3, 0.3), rib, 0, 6, z)); G.add(flat(new THREE.BoxGeometry(0.3, 6, 0.3), rib, -11.2, 3, z)); G.add(flat(new THREE.BoxGeometry(0.3, 6, 0.3), rib, 11.2, 3, z)); }
    const plan = flat(new THREE.SphereGeometry(12, 32, 16), new THREE.MeshBasicMaterial({ color: 0x6f8fb0, fog: false }), 30, 10, 60); G.add(plan);
  }
  if (water) {
    // the mountain wave: a tall dark wall with a white crest, rolled along x by the level
    const w = new THREE.Group();
    const wall = flat(new THREE.BoxGeometry(2.2, 9, P.half * 2 + 30), new THREE.MeshStandardMaterial({ color: 0x1c3a50, roughness: 0.3, metalness: 0.3, transparent: true, opacity: 0.92 }), 0, 4.5, 0);
    const crest = flat(new THREE.BoxGeometry(2.6, 0.5, P.half * 2 + 30), basic(0xe9f3ff), 0.2, 9, 0);
    const foot = flat(new THREE.BoxGeometry(4.5, 0.5, P.half * 2 + 30), basic(0xbfe0ff), 0.8, 0.2, 0);
    w.add(wall, crest, foot); w.visible = false; G.add(w); out.wave = w;
  }
  if (P.tophat) {
    const h = new THREE.Group();
    h.add(flat(new THREE.CylinderGeometry(0.18, 0.18, 0.36, 16), black, 0, 0.5, 0));
    h.add(flat(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 16), black, 0, 0.32, 0));
    h.add(flat(new THREE.CylinderGeometry(0.185, 0.185, 0.07, 16), basic(ACC), 0, 0.38, 0));
    h.position.set(P.tophat[0], 0, P.tophat[1]); G.add(h); out.tophat = h;
  }
  return out;
}

// Pool of rings for gravity wells and boss pulses.
export function buildRingPool(S, n, color) {
  const pool = [];
  for (let i = 0; i < n; i++) {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false }));
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.15, depthWrite: false }));
    ring.position.y = 0.05; disc.position.y = 0.04; g.add(ring, disc); g.visible = false; S.add(g); pool.push({ g, ring, disc });
  }
  return pool;
}
