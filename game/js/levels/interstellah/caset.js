// CASE-T: a box-shaped robot buddy with a T-shaped visor. Built from boxes (no puppet), plus its jokes.
import * as THREE from 'three';

export const JOKES = [
  'I set my humor to 60 percent. The other 40 is bolts.',
  'Gravity is so strong here, even my jokes land slower.',
  'I would hug you, but I am mostly corners.',
  'My visor is T-shaped. T for Terrific. On bad days, T for Toaster.',
  'Time is relative. So is my cousin. He is a vending machine.',
  'Every minute down here is years at home. Please punch briskly.',
  'I do not sleep. I just close my visor and think about stars.',
  'Knock knock. Who is there? A black hole. A black hole wh... sorry, it ate the punchline.',
  'I ran the numbers. Then the numbers ran away from me.',
  'Fun fact: I am waterproof. Less fun fact: I am not wave-proof.',
  'If I had a garden, I would grow microchips. Very small potatoes.',
  'Do not worry about the tree. Trees are patient. I asked one. It did not answer, which proves it.',
  'My favorite planet? The one we are leaving.',
  'I tried to tell a time travel joke, but you did not like it yet.',
  'Space is big. I measured it with my arm. It took a while.',
  'I am programmed for honesty, so: that punch was excellent.',
  'Why are robots never scared? Nerves of steel. Mine are mostly aluminum.',
  'Beep. That was a laugh. I am still working on the volume.',
  'This ice world is cool. I am legally required to say that.',
  'Somewhere out there is a planet made of lost socks. That is where they go.',
  'My battery is at 98 percent. My confidence is at 140.',
  'A gravity well is just the universe giving someone a very heavy hug.',
  'T-shaped visor, L-shaped sense of humor. It comes at you sideways.',
  'If anyone asks, I meant to fall over earlier.',
  'I asked the black hole for directions. It kept them.',
  'I am a box with feelings. Mostly the feeling of being a box.',
  'Good news: we are winning. Bad news: I also said that last time.',
];

const edgeMat = new THREE.LineBasicMaterial({ color: 0x4ea8ff });
const bodyMat = new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.7, metalness: 0.3 });
const visorMat = new THREE.MeshBasicMaterial({ color: 0x9fd2ff });

function box(parent, w, h, d, x, y, z, mat = bodyMat, edges = true) {
  const geo = new THREE.BoxGeometry(w, h, d), m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m);
  if (edges) { const l = new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat); m.add(l); }
  return m;
}

export function buildCaseT() {
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  box(body, 0.62, 1.05, 0.42, 0, 0.95, 0);
  // T-shaped visor on the front face
  box(body, 0.46, 0.08, 0.02, 0, 1.32, 0.22, visorMat, false);
  box(body, 0.08, 0.34, 0.02, 0, 1.13, 0.22, visorMat, false);
  const armL = new THREE.Group(), armR = new THREE.Group();
  armL.position.set(-0.4, 1.3, 0); armR.position.set(0.4, 1.3, 0); body.add(armL, armR);
  box(armL, 0.14, 0.62, 0.14, 0, -0.31, 0); box(armR, 0.14, 0.62, 0.14, 0, -0.31, 0);
  // two blocky legs
  const legL = box(body, 0.18, 0.42, 0.2, -0.16, 0.21, 0), legR = box(body, 0.18, 0.42, 0.2, 0.16, 0.21, 0);
  const sh = new THREE.Mesh(new THREE.CircleGeometry(0.45, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.4, depthWrite: false }));
  sh.position.y = 0.012; root.add(sh);
  return { root, body, armL, armR, legL, legR, walk: 0 };
}

export function poseCaseT(c, e, dt, x, y, z, facing) {
  c.root.position.set(x, y, z); c.root.rotation.y = facing;
  const sp = Math.hypot(e.vx, e.vz);
  c.walk += sp * dt * 2.6;
  const s = Math.sin(c.walk) * Math.min(1, sp / 2);
  c.legL.rotation.x = s * 0.6; c.legR.rotation.x = -s * 0.6;
  c.body.position.y = Math.abs(Math.cos(c.walk)) * 0.04 * Math.min(1, sp / 2);
  let aL = -s * 0.4, aR = s * 0.4;
  if (e.state === 'attack') { const t = Math.min(1, e.stateT / 6); if (e.atk === 'light2') aL = -1.6 * t; else aR = -1.6 * t; }
  c.armL.rotation.x += (aL - c.armL.rotation.x) * Math.min(1, dt * 18);
  c.armR.rotation.x += (aR - c.armR.rotation.x) * Math.min(1, dt * 18);
  c.body.rotation.z = e.state === 'hitstun' ? 0.25 : 0;
}
