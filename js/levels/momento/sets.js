// MOMENTO sets: four color stages + the black-and-white motel room. Each builder returns
// { group, arena:{half, boxes}, look:{bg, fog, density}, spots:{name:{x,z}} }. All original designs.
import * as THREE from 'three';

const texCache = new Map();
function canvasTex(key, w, h, draw, repeat = 1) {
  if (texCache.has(key)) return texCache.get(key);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat !== 1) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
  texCache.set(key, t); return t;
}
const grime = (g, w, h, n = 700, a = 0.14) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * a})`; g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 7, 2 + Math.random() * 7); } };
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.95, ...o });
const INK = mat(0x0d0d10);

function floor(G, half, map, color = 0xffffff) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, half * 2), mat(color, { map }));
  m.rotation.x = -Math.PI / 2; G.add(m);
  const out = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), mat(0x2c2a22)); out.rotation.x = -Math.PI / 2; out.position.y = -0.02; G.add(out);
}
function walls(G, half, h = 0.8, m = INK) {
  for (const [x, z, w, d] of [[0, half, half * 2, 0.4], [0, -half, half * 2, 0.4], [half, 0, 0.4, half * 2], [-half, 0, 0.4, half * 2]]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, h / 2, z); G.add(b);
  }
}
function box(G, boxes, x, z, hx, hz, h, m = INK, edge = null, solid = true) {
  const geo = new THREE.BoxGeometry(hx * 2, h, hz * 2);
  const b = new THREE.Mesh(geo, m); b.position.set(x, h / 2, z); G.add(b);
  if (edge) { const l = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: edge })); l.position.copy(b.position); G.add(l); }
  if (solid) boxes.push({ x, z, hx, hz });
  return b;
}
// glowing sign with original lettering
function sign(G, text, x, y, z, ry, w, h, color = '#f2f2f2', bg = '#141418', key = text) {
  const t = canvasTex('sign' + key, 512, Math.round(512 * h / w), (g, W, H) => {
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.strokeStyle = color; g.lineWidth = 8; g.strokeRect(10, 10, W - 20, H - 20);
    g.font = `900 ${Math.round(H * 0.5)}px Impact, Arial Black, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = color; g.shadowBlur = 24; g.fillStyle = color; g.fillText(text, W / 2, H / 2 + 4);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, fog: true, side: THREE.DoubleSide }));
  m.position.set(x, y, z); m.rotation.y = ry; G.add(m); return m;
}
function skyline(G, n, r0, r1, m = INK) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, r = r0 + Math.random() * (r1 - r0), h = 3 + Math.random() * 7;
    const b = new THREE.Mesh(new THREE.BoxGeometry(4 + Math.random() * 6, h, 4 + Math.random() * 5), m);
    b.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r); G.add(b);
  }
}

// ---------- Scene 4: the ink shop ----------
function inkShop() {
  const G = new THREE.Group(), boxes = [], half = 9;
  floor(G, half, canvasTex('inkfloor', 512, 512, (g, W) => {
    const s = W / 8; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = (i + j) % 2 ? '#3f6b62' : '#cfc69a'; g.fillRect(i * s, j * s, s, s); }
    grime(g, W, W, 1100, 0.2);
  }));
  walls(G, half, 1.0, mat(0x24403a));
  const chair = mat(0x6e1f22);
  box(G, boxes, 0, 5.5, 0.6, 0.9, 0.7, chair, 0xf2f2f2);                  // the ink chair
  const lamp = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.35, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xf2f2f2, side: THREE.DoubleSide }));
  lamp.position.set(0, 3.3, 5.5); G.add(lamp);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(1.8, 28), new THREE.MeshBasicMaterial({ color: 0xfff6c8, transparent: true, opacity: 0.18, depthWrite: false }));
  pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.02, 5.5); G.add(pool);
  box(G, boxes, -6.5, 2, 0.6, 2.4, 1.0, mat(0x2a2a2e), 0xc8c08a);          // counter
  box(G, boxes, 6.5, -2, 0.6, 1.4, 1.6, mat(0x3a2f26));                      // cabinet
  box(G, boxes, 5.5, 6.5, 0.8, 0.5, 1.1, mat(0x3a2f26));
  // flash-art boards on the back wall: original doodles (stars, daggers, swallows as plain shapes)
  const art = canvasTex('flash', 1024, 256, (g, W, H) => {
    g.fillStyle = '#e6dfc4'; g.fillRect(0, 0, W, H);
    const C = ['#6e1f22', '#3f6b62', '#b08a2e', '#141418'];
    for (let i = 0; i < 14; i++) {
      const x = 40 + i * 70, y = 60 + (i % 2) * 110; g.fillStyle = C[i % 4]; g.beginPath();
      if (i % 3 === 0) { for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5, r = k % 2 ? 14 : 32; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } }
      else if (i % 3 === 1) { g.moveTo(x, y - 34); g.lineTo(x + 9, y + 20); g.lineTo(x, y + 34); g.lineTo(x - 9, y + 20); }
      else { g.arc(x, y, 24, 0, Math.PI * 2); g.moveTo(x + 10, y); g.arc(x, y, 10, 0, Math.PI * 2); }
      g.fill('evenodd');
    }
  });
  const board = new THREE.Mesh(new THREE.PlaneGeometry(14, 3.5), new THREE.MeshBasicMaterial({ map: art, fog: true }));
  board.position.set(0, 2.8, half + 0.3); board.rotation.y = Math.PI; G.add(board);
  sign(G, 'FRESH INK', -4, 4.8, half + 0.4, Math.PI, 5, 1.2, '#7fe0c8');
  sign(G, 'OPEN LATE', 5, 4.8, half + 0.4, Math.PI, 4, 1, '#f2d36b');
  skyline(G, 30, 16, 26);
  return { group: G, arena: { half, boxes }, look: { bg: 0x6f7458, fog: 0x7d8060, density: 0.035 }, spots: { chair: { x: 0, z: 4.2 } } };
}

// ---------- Scene 3: abandoned warehouse ----------
function warehouse() {
  const G = new THREE.Group(), boxes = [], half = 13;
  floor(G, half, canvasTex('wfloor', 1024, 1024, (g, W) => {
    g.fillStyle = '#7d7a64'; g.fillRect(0, 0, W, W);
    g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 3; for (let i = 0; i <= W; i += 128) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, W); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(W, i); g.stroke(); }
    // loading dock stripes near the north edge
    // canvas top = z -half, so the dock (z 9.8..12.8, x -3..3) sits near the bottom of the canvas
    const zy = z => (z + 13) / 26 * W, xx = x => (x + 13) / 26 * W;
    g.save(); g.beginPath(); g.rect(xx(-3), zy(9.8), xx(3) - xx(-3), zy(12.8) - zy(9.8)); g.clip();
    for (let i = -10; i < 60; i++) { g.fillStyle = i % 2 ? '#d9b335' : '#141418'; g.beginPath(); g.moveTo(i * 24, zy(9.8)); g.lineTo(i * 24 + 24, zy(9.8)); g.lineTo(i * 24 - 76, W); g.lineTo(i * 24 - 100, W); g.fill(); }
    g.restore();
    grime(g, W, W, 1600, 0.2);
  }));
  walls(G, half, 1.0, mat(0x34342c));
  const crate = mat(0x5a4a2c), edge = 0xc8c08a;
  for (const [x, z, s, h] of [[-6, 4, 0.9, 1.3], [-4.6, 4.6, 0.7, 0.9], [7, 3, 1.1, 1.6], [6, -5, 0.8, 1.2], [-7, -6, 1.2, 1.0], [2, -2, 0.7, 1.1], [-9.6, 10.9, 0.9, 2.0], [-11.2, 9.4, 0.9, 2.0], [10, 9, 1.0, 1.5]]) box(G, boxes, x, z, s, s, h, crate, edge);
  // rolling door + roof beams beyond the walls
  const door = new THREE.Mesh(new THREE.PlaneGeometry(8, 5), mat(0x4a4e45)); door.position.set(0, 2.5, half + 0.4); door.rotation.y = Math.PI; G.add(door);
  for (let i = 0; i < 9; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 5), INK); l.position.set(0, 0.6 + i * 0.5, half + 0.35); l.rotation.y = Math.PI / 2; l.scale.z = 1.6; G.add(l); }
  sign(G, 'DOCK 4', 0, 5.6, half + 0.3, Math.PI, 3.2, 0.9, '#f2d36b');
  for (let i = -2; i <= 2; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(30, 0.3, 0.3), INK); b.position.set(0, 7, i * 5); G.add(b); }
  skyline(G, 26, 18, 30);
  return { group: G, arena: { half, boxes }, look: { bg: 0x5f6150, fog: 0x6c6d58, density: 0.032 }, spots: { dock: { x: 0, z: 11.2 }, hat: { x: -11.7, z: 11.9 } } };
}

// ---------- Scene 2: the parking lot ----------
function lot() {
  const G = new THREE.Group(), boxes = [], half = 14;
  floor(G, half, canvasTex('lotfloor', 1024, 1024, (g, W) => {
    g.fillStyle = '#4b4a44'; g.fillRect(0, 0, W, W);
    g.strokeStyle = '#e8e2c8'; g.lineWidth = 6;
    for (let row of [0.22, 0.78]) for (let i = 0; i <= 8; i++) { const x = W * (0.1 + i * 0.1); g.beginPath(); g.moveTo(x, W * row - 90); g.lineTo(x, W * row + 90); g.stroke(); }
    grime(g, W, W, 2000, 0.22);
    for (let i = 0; i < 12; i++) { g.fillStyle = 'rgba(20,18,10,.35)'; g.beginPath(); g.ellipse(Math.random() * W, Math.random() * W, 30 + Math.random() * 40, 15 + Math.random() * 20, Math.random() * 3, 0, 7); g.fill(); }
  }));
  walls(G, half, 0.5, mat(0x7a7560));
  const car = (x, z, color, rot = 0) => {
    const hx = rot ? 2 : 1, hz = rot ? 1 : 2;
    const body = box(G, boxes, x, z, hx, hz, 0.9, mat(color, { roughness: 0.6 }));
    const cab = new THREE.Mesh(new THREE.BoxGeometry(hx * 1.6, 0.6, hz * 1.0), mat(0x1a1c1e, { roughness: 0.3 })); cab.position.set(x, 1.2, z); G.add(cab);
    return body;
  };
  const cars = [[-6, -8, 0x8a6f2a], [-2, -8, 0x3f6b62], [6, -8, 0x6e1f22], [-6, 8, 0x3f6b62], [2, 8, 0x8a6f2a], [6, 8, 0x5a5a52]];
  for (const [x, z, c] of cars) car(x, z, c);
  car(-2, 8, 0xf2efe4); // the white car
  // motel facade beyond the north wall
  const fac = new THREE.Mesh(new THREE.BoxGeometry(26, 4, 1), mat(0x7f6a4a)); fac.position.set(0, 2, half + 2.5); G.add(fac);
  for (let i = -5; i <= 5; i++) { const d = new THREE.Mesh(new THREE.PlaneGeometry(1, 2.1), mat(i % 2 ? 0x3f6b62 : 0x6e1f22)); d.position.set(i * 2.2, 1.05, half + 1.98); d.rotation.y = Math.PI; G.add(d); }
  sign(G, 'SLEEP INN-ISH', 0, 6.2, half + 2.4, Math.PI, 6, 1.4, '#f28a5b');
  for (const [x, z] of [[-12, 0], [12, 0], [0, -12.6]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 5, 6), INK); p.position.set(x, 2.5, z); G.add(p); }
  skyline(G, 24, 22, 34, mat(0x2a2820));
  return { group: G, arena: { half, boxes }, look: { bg: 0x8a8a62, fog: 0x95926a, density: 0.026 }, spots: { white: { x: -2, z: 5.2 } } };
}

// ---------- Scene 1 + the black-and-white thread: the motel room ----------
function motel(bw = false) {
  const G = new THREE.Group(), boxes = [], half = bw ? 7.5 : 9;
  floor(G, half, canvasTex('carpet', 512, 512, (g, W) => {
    g.fillStyle = '#7a5a33'; g.fillRect(0, 0, W, W);
    for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { g.fillStyle = (i * 3 + j) % 5 ? 'rgba(110,31,34,.35)' : 'rgba(63,107,98,.45)'; g.beginPath(); g.arc(i * 32 + 16, j * 32 + 16, 7, 0, 7); g.fill(); }
    grime(g, W, W, 900, 0.18);
  }));
  walls(G, half, 1.1, mat(0x6b6a4a));
  box(G, boxes, bw ? -4.6 : -5.6, bw ? 3 : 4, 1.3, 1.9, 0.6, mat(0xd8d0b0), 0x6e1f22);   // bed
  box(G, boxes, bw ? 5 : 6.5, bw ? 4 : 5, 0.5, 1.0, 1.1, mat(0x3a2f26));               // dresser
  const tv = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, 0.5), mat(0x222222)); tv.position.set(bw ? 5 : 6.5, 1.4, bw ? 4 : 5); G.add(tv);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.42), new THREE.MeshBasicMaterial({ color: 0x9fd6c8 })); scr.position.set((bw ? 5 : 6.5) - 0.36, 1.4, bw ? 4 : 5); scr.rotation.y = -Math.PI / 2; G.add(scr);
  // the wall of notes behind the bed: paper scraps + string
  const wallTex = canvasTex('notewall', 1024, 512, (g, W, H) => {
    g.fillStyle = '#8a7a52'; g.fillRect(0, 0, W, H);
    const pts = [];
    for (let i = 0; i < 9; i++) { const x = 80 + i * 105 + (i % 2) * 20, y = 120 + (i % 3) * 120; pts.push([x, y]); g.fillStyle = i % 3 ? '#f2f2f2' : '#e9e2c8'; g.fillRect(x - 40, y - 50, 80, 96); g.fillStyle = '#2a2a2e'; g.fillRect(x - 32, y - 42, 64, 56); g.fillStyle = '#141418'; for (let k = 0; k < 2; k++) g.fillRect(x - 30, y + 22 + k * 10, 40 + (k * 13 % 20), 4); }
    g.strokeStyle = '#a8262b'; g.lineWidth = 3; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y - 50) : g.moveTo(x, y - 50)); g.stroke();
  });
  const nw = new THREE.Mesh(new THREE.PlaneGeometry(10, 5), new THREE.MeshBasicMaterial({ map: wallTex, fog: true }));
  nw.position.set(0, 2.6, half + 0.3); nw.rotation.y = Math.PI; G.add(nw);
  const door = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.6), mat(0x6e1f22)); door.position.set(0, 1.3, -half - 0.21); G.add(door);
  const num = sign(G, '19', 0, 2.2, -half - 0.24, 0, 0.5, 0.3, '#f2f2f2', '#6e1f22'); void num;
  if (!bw) {
    // the fallen neon sign on the floor, lettering face up
    const s = sign(G, 'VACANCY', 3.5, 0.05, -4, 0, 3.4, 1.0, '#ff7a6b', '#141418', 'vac');
    s.rotation.set(-Math.PI / 2, 0, 0.35);
  }
  skyline(G, 20, 14, 22);
  return { group: G, arena: { half, boxes }, look: bw ? { bg: 0x3c3c3c, fog: 0x444444, density: 0.05 } : { bg: 0x7c6f4e, fog: 0x8a7c58, density: 0.034 }, spots: { sign: { x: 3.5, z: -4 } } };
}

export const SETS = { ink: inkShop, warehouse, lot, motel: () => motel(false), bw: () => motel(true) };

// small hidden top hat prop
export function topHatMesh() {
  const g = new THREE.Group();
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.34, 14), INK); crown.position.y = 0.2; g.add(crown);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.03, 18), INK); brim.position.y = 0.03; g.add(brim);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.172, 0.172, 0.06, 14), new THREE.MeshBasicMaterial({ color: 0xf2f2f2 })); band.position.y = 0.09; g.add(band);
  return g;
}
// ground ring that marks the freeze-frame spot
export function spotRing() {
  const g = new THREE.Group();
  const r = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.35, 40), new THREE.MeshBasicMaterial({ color: 0xf2f2f2, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
  r.rotation.x = -Math.PI / 2; r.position.y = 0.03; g.add(r);
  const c = new THREE.Mesh(new THREE.CircleGeometry(1.15, 40), new THREE.MeshBasicMaterial({ color: 0xf2f2f2, transparent: true, opacity: 0.12, depthWrite: false }));
  c.rotation.x = -Math.PI / 2; c.position.y = 0.025; g.add(c);
  return g;
}
