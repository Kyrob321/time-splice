// TENENT set dressing: one long freeport strip (Freeport, Turbine Sea, Two-Way Highway, Hall of Mirrors).
// Pure render. The level owns the sim state; this module reads it and animates gates, crates and props.
import * as THREE from 'three';

// tiny merge for indexed geometries with position/normal/uv (no addons in the import map)
function mergeGeometries(list) {
  const pos = [], nor = [], uv = [], idx = []; let off = 0;
  for (const g of list) {
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); uv.push(u.getX(i), u.getY(i)); }
    const ix = g.index ? g.index.array : [...Array(p.count).keys()];
    for (const i of ix) idx.push(i + off);
    off += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(idx); return out;
}

export function buildTenentWorld(S, { RED, BLUE, HALF, GATES, CRATES, TOPHAT, showHat }) {
  let seed = 7;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const ink = new THREE.MeshStandardMaterial({ color: 0x17181c, roughness: 0.95 });
  const edgeMat = new THREE.LineBasicMaterial({ color: RED });
  const accentMat = new THREE.MeshBasicMaterial({ color: RED });
  const gateMat = new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false });
  const tele = new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide });
  const flipMat = new THREE.MeshBasicMaterial({ color: BLUE, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide });
  const walls = [{ x: -9.2, z: 0, hx: 1.2, hz: HALF }, { x: 9.2, z: 0, hx: 1.2, hz: HALF }];

  // ---- ground: one canvas, four stage floors ----
  const W = 256, H = 2048, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const zy = z => (z + HALF) / (HALF * 2) * H, xx = x => (x + 9) / 18 * W;
  g.fillStyle = '#b8b5ad'; g.fillRect(0, 0, W, H);
  // Freeport: poured slabs
  g.strokeStyle = 'rgba(40,40,46,.35)'; g.lineWidth = 2;
  for (let z = -44; z < -14; z += 4) { g.beginPath(); g.moveTo(0, zy(z)); g.lineTo(W, zy(z)); g.stroke(); }
  g.beginPath(); g.moveTo(W / 2, zy(-44)); g.lineTo(W / 2, zy(-14)); g.stroke();
  // Turbine Sea: pier planks
  g.fillStyle = '#9b9286'; g.fillRect(0, zy(-14), W, zy(10) - zy(-14));
  for (let z = -14; z < 10; z += 0.5) { g.fillStyle = `rgba(30,26,22,${0.12 + rand() * 0.12})`; g.fillRect(0, zy(z), W, 2); }
  // Two-Way Highway: asphalt, lanes, arrows both ways
  g.fillStyle = '#56585e'; g.fillRect(0, zy(10), W, zy(28) - zy(10));
  g.fillStyle = '#e9e4d6';
  for (let z = 10.5; z < 28; z += 3) { g.fillRect(xx(-2.7) - 2, zy(z), 4, zy(z + 1.5) - zy(z)); g.fillRect(xx(2.7) - 2, zy(z), 4, zy(z + 1.5) - zy(z)); }
  g.fillRect(xx(-0.08), zy(10), 3, zy(28) - zy(10));
  const arrow = (x, z, dir) => { g.beginPath(); const y = zy(z), s = 14 * dir; g.moveTo(xx(x), y + s); g.lineTo(xx(x) - 10, y - s * 0.2); g.lineTo(xx(x) + 10, y - s * 0.2); g.closePath(); g.fill(); };
  for (const z of [14, 20, 25]) { arrow(-5, z, 1); arrow(5, z, -1); arrow(-1.4, z + 1.5, -1); arrow(1.4, z + 1.5, 1); }
  // Hall of Mirrors: palindrome rings and the halfway line
  g.fillStyle = '#cfccc4'; g.fillRect(0, zy(28), W, H - zy(28));
  g.save(); g.translate(W / 2, zy(36)); g.scale(1, (H / 88) / (W / 18));
  for (let r = 7; r > 0; r -= 1) { g.beginPath(); g.arc(0, 0, r * (W / 18), 0, Math.PI * 2); g.fillStyle = r % 2 ? '#bdb9b0' : '#d8d5cd'; g.fill(); }
  g.restore();
  for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(0,0,0,${rand() * 0.1})`; g.fillRect(rand() * W, rand() * H, 1 + rand() * 3, 1 + rand() * 3); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(18, HALF * 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; S.add(ground);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), new THREE.MeshStandardMaterial({ color: 0x6f7883, roughness: 0.7 }));
  sea.rotation.x = -Math.PI / 2; sea.position.y = -0.6; S.add(sea);
  const strip = (z, d, mat, y = 0.015) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(16, d), mat); m.rotation.x = -Math.PI / 2; m.position.set(0, y, z); S.add(m); return m; };
  strip(-41, 0.45, accentMat);        // the start line (and the finish of the inverted pass)
  strip(36, 0.12, accentMat);         // halfway line in the Hall of Mirrors

  // ---- static boxes (instanced) with merged accent edges ----
  const boxes = [], edgePts = [];
  const addBox = (x, y, z, sx, sy, sz, edges = true) => {
    boxes.push([x, y, z, sx, sy, sz]);
    if (!edges) return;
    const hx = sx / 2, hy = sy / 2, hz = sz / 2, c = [];
    for (const a of [-1, 1]) for (const b of [-1, 1]) for (const d of [-1, 1]) c.push([x + a * hx, y + b * hy, z + d * hz]);
    for (const [i, j] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) edgePts.push(...c[i], ...c[j]);
  };
  for (const side of [-1, 1]) {
    // Freeport: stacked containers
    for (let z = -41; z < -14; z += 6) { const n = 1 + Math.floor(rand() * 3); for (let k = 0; k < n; k++) addBox(side * 9.4, 1.3 + k * 2.6, z, 2.4, 2.55, 5.8); }
    // Turbine Sea: pier railing
    for (let z = -13; z < 10; z += 2) addBox(side * 8.15, 0.5, z, 0.12, 1, 0.12, false);
    addBox(side * 8.15, 1.0, -2, 0.1, 0.1, 24, false);
    // Two-Way Highway: barriers and overpass pillars
    addBox(side * 8.5, 0.5, 19, 0.7, 1, 18);
    for (const z of [14, 24]) addBox(side * 11, 3.5, z, 1, 7, 1, false);
    // Hall of Mirrors: vault walls
    addBox(side * 9.4, 3, 36, 2.4, 6, 16);
    // cranes over the Freeport
    for (const z of [-38, -26, -18]) { addBox(side * 17, 9, z, 1, 18, 1, false); addBox(side * 12, 18, z, 11, 0.7, 0.7, false); addBox(side * 18.5, 17, z, 2, 2, 2, false); }
    // turbine towers
    for (const z of [-10, -2, 6]) { addBox(side * 16, 7, z, 0.6, 14, 0.6, false); addBox(side * 16, 14, z, 0.9, 0.9, 1.8, false); }
  }
  for (const z of [14, 24]) addBox(0, 7.4, z, 24, 0.9, 2.2);
  addBox(0, 3, HALF + 0.6, 22, 6, 1.2); addBox(0, 1, -HALF - 0.6, 22, 2, 1.2);
  // distant skyline lost in the haze
  for (let i = 0; i < 26; i++) { const side = i % 2 ? 1 : -1, h = 6 + rand() * 14; addBox(side * (30 + rand() * 18), h / 2, -44 + rand() * 88, 5 + rand() * 6, h, 5 + rand() * 6, false); }
  const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), ink, boxes.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v3 = new THREE.Vector3(), sc = new THREE.Vector3();
  boxes.forEach(([x, y, z, sx, sy, sz], i) => inst.setMatrixAt(i, m4.compose(v3.set(x, y, z), q.identity(), sc.set(sx, sy, sz))));
  S.add(inst);
  const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(edgePts, 3));
  S.add(new THREE.LineSegments(eg, edgeMat));

  // ---- turbines (rotors spin one way forward, the other way inverted) ----
  const blade = new THREE.BoxGeometry(0.12, 6.5, 0.5).translate(0, 3.25, 0);
  const rotorGeo = mergeGeometries([0, 1, 2].map(i => blade.clone().rotateX(i * Math.PI * 2 / 3)));
  const rotors = [];
  for (const side of [-1, 1]) for (const z of [-10, -2, 6]) { const r = new THREE.Mesh(rotorGeo, ink); r.position.set(side * 15.3, 14, z); r.rotation.x = rand() * 6; S.add(r); rotors.push(r); }

  // ---- traffic outside the barriers (lanes swap direction when inverted) ----
  const carGeo = mergeGeometries([new THREE.BoxGeometry(1.8, 0.8, 4).translate(0, 0.6, 0), new THREE.BoxGeometry(1.5, 0.6, 2).translate(0, 1.3, -0.3)]);
  const cars = [];
  for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(carGeo, ink); const side = i % 2 ? 1 : -1; c.position.set(side * 13, 0, 8 + i * 6); c.userData.dir = side; S.add(c); cars.push(c); }

  // ---- gates (turnstile shutters between stages) ----
  const gates = GATES.map(z => {
    const grp = new THREE.Group(); grp.position.z = z; S.add(grp);
    const slab = new THREE.Mesh(new THREE.PlaneGeometry(16, 2.6), gateMat); slab.position.y = 1.3; grp.add(slab);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(16, 0.12, 0.12), accentMat); bar.position.y = 2.6; grp.add(bar);
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.4, 0.3), ink); p.position.set(s * 8.1, 1.7, 0); grp.add(p); }
    return { slab, bar, t: 1 };
  });

  // ---- breakable crates + one instanced debris pool ----
  const crateGeo = new Map();
  const crates = CRATES.map(([x, z, hx, hz, h, car]) => {
    const key = `${hx}_${hz}_${h}_${car ? 1 : 0}`;
    if (!crateGeo.has(key)) crateGeo.set(key, car ? mergeGeometries([new THREE.BoxGeometry(hx * 2, h * 0.6, hz * 2).translate(0, -h * 0.2, 0), new THREE.BoxGeometry(hx * 1.7, h * 0.4, hz).translate(0, h * 0.3, -hz * 0.15)]) : new THREE.BoxGeometry(hx * 2, h, hz * 2));
    const geo = crateGeo.get(key);
    const grp = new THREE.Group(); grp.position.set(x, h / 2, z); S.add(grp);
    grp.add(new THREE.Mesh(geo, ink)); grp.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat));
    const pieces = [];
    for (let k = 0; k < 8; k++) {
      const hx2 = (k & 1 ? 0.5 : -0.5) * hx, hy2 = (k & 2 ? 0.75 : 0.25) * h, hz2 = (k & 4 ? 0.5 : -0.5) * hz;
      const a = rand() * Math.PI * 2, r = 1 + rand() * 1.8;
      pieces.push({ home: [x + hx2, hy2, z + hz2], out: [x + Math.cos(a) * r, 0.15, z + Math.sin(a) * r], rot: [rand() * 3, rand() * 3, rand() * 3], s: [hx * 0.9, h * 0.45, hz * 0.9] });
    }
    return { grp, pieces, t: 0 };
  });
  const debris = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), ink, crates.length * 8);
  debris.frustumCulled = false; S.add(debris);
  const e3 = new THREE.Euler();
  const drawDebris = () => {
    crates.forEach((c, i) => c.pieces.forEach((p, k) => {
      const t = c.t, e = t * t * (3 - 2 * t);
      if (t <= 0.001) m4.makeScale(0, 0, 0);
      else m4.compose(v3.set(p.home[0] + (p.out[0] - p.home[0]) * e, p.home[1] + (p.out[1] - p.home[1]) * e + Math.sin(Math.PI * t) * 1.3, p.home[2] + (p.out[2] - p.home[2]) * e),
        q.setFromEuler(e3.set(p.rot[0] * e, p.rot[1] * e, p.rot[2] * e)), sc.set(p.s[0], p.s[1], p.s[2]));
      debris.setMatrixAt(i * 8 + k, m4);
    }));
    debris.instanceMatrix.needsUpdate = true;
  };
  drawDebris();

  // ---- turnstile at the far end of the hall ----
  const turnstile = new THREE.Group(); turnstile.position.set(0, 2.8, 42.6); S.add(turnstile);
  turnstile.add(new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.1, 8, 48), accentMat));
  for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.12, 4.6, 0.12), accentMat); b.rotation.z = i * Math.PI / 4; turnstile.add(b); }

  // ---- boss telegraph + flip marker ----
  const teleRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2), tele); teleRing.position.y = 0.03; teleRing.visible = false; S.add(teleRing);
  const teleDisc = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), tele); teleDisc.position.y = 0.025; teleDisc.visible = false; S.add(teleDisc);
  const fRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.7, 32).rotateX(-Math.PI / 2), flipMat); fRing.position.y = 0.04; fRing.visible = false; S.add(fRing);

  // ---- the hidden top hat ----
  let hat = null;
  if (showHat) {
    hat = new THREE.Group(); hat.position.set(TOPHAT.x, 0.6, TOPHAT.z);
    hat.add(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.32, 14).translate(0, 0.16, 0), new THREE.MeshStandardMaterial({ color: 0x0b0b0d })));
    hat.add(new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.03, 18), new THREE.MeshBasicMaterial({ color: 0xe9e4d6 })));
    S.add(hat);
  }

  let inv = false, clock = 0;
  const ATT = { tn_sweep: 1, tn_slam: 1 };
  return {
    walls,
    setInverted(on) {
      inv = on;
      const c = on ? BLUE : RED;
      edgeMat.color.set(c); accentMat.color.set(c); gateMat.color.set(c);
      if (S.fog) S.fog.color.set(on ? 0x8e9aab : 0x9aa0a8);
      if (S.background) S.background.set(on ? 0x9aa6b6 : 0xa4a9b0);
    },
    snapState(st) { gates.forEach((gt, i) => { gt.t = st.gates[i] ? 1 : 0; }); crates.forEach((c, i) => { c.t = st.crates[i] ? 1 : 0; }); this.update(0, st); },
    update(dt, st) {
      clock += dt;
      const dir = inv ? -1 : 1;
      for (const r of rotors) r.rotation.x += dir * dt * 0.9;
      for (const c of cars) { c.position.z += c.userData.dir * dir * dt * 9; if (c.position.z > 32) c.position.z = 6; if (c.position.z < 6) c.position.z = 32; c.rotation.y = c.userData.dir * dir > 0 ? 0 : Math.PI; }
      turnstile.rotation.z += dir * dt * (st.pass === 'turn' ? 7 : 0.6);
      gates.forEach((gt, i) => {
        const tgt = st.gates[i] ? 1 : 0; gt.t += Math.sign(tgt - gt.t) * Math.min(Math.abs(tgt - gt.t), dt * 2);
        gt.slab.scale.y = Math.max(0.001, gt.t); gt.slab.position.y = 1.3 * gt.t; gt.slab.visible = gt.bar.visible = gt.t > 0.01; gt.bar.position.y = 2.6 * gt.t;
      });
      let moved = dt === 0;
      crates.forEach((c, i) => {
        const tgt = st.crates[i] ? 1 : 0;
        if (c.t !== tgt) { c.t += Math.sign(tgt - c.t) * Math.min(Math.abs(tgt - c.t), dt * (tgt ? 3 : 1.4)); moved = true; }
        c.grp.visible = c.t <= 0.001;
      });
      if (moved) drawDebris();
      if (hat) { hat.rotation.y += dt * 1.5; hat.position.y = 0.55 + Math.sin(clock * 2.4) * 0.08; }
    },
    telegraph(boss) {
      const A = boss && boss.state === 'attack' && ATT[boss.atk] ? boss : null;
      teleRing.visible = teleDisc.visible = !!A;
      if (!A) return;
      const t = boss.stateT, cfg = boss.atk === 'tn_sweep' ? { r: 2.95, off: 0, su: 34, ac: 10 } : { r: 1.8, off: 1.8, su: 40, ac: 5 };
      if (t > cfg.su + cfg.ac) { teleRing.visible = teleDisc.visible = false; return; }
      const x = boss.x + Math.sin(boss.facing) * cfg.off, z = boss.z + Math.cos(boss.facing) * cfg.off;
      teleRing.position.set(x, 0.03, z); teleRing.scale.setScalar(cfg.r);
      const k = Math.min(1, t / cfg.su);
      teleDisc.position.set(x, 0.025, z); teleDisc.scale.setScalar(cfg.r * k);
      tele.opacity = t >= cfg.su ? 0.85 : 0.3 + 0.4 * k;
    },
    flipRing(e) {
      fRing.visible = !!e;
      if (e) { fRing.position.set(e.x, 0.04, e.z); fRing.scale.setScalar(1 + Math.sin(clock * 10) * 0.12); fRing.rotation.y = -clock * 3; }
    },
    hideHat() { if (hat) { S.remove(hat); hat = null; } },
    dispose() {},
  };
}
