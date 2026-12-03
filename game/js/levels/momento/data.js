// MOMENTO data: cast, the four color stages (listed in PLAY order: scene 4 first), sparring scenes, clues.
// All writing is original. Nobody here is from the real film.
import * as THREE from 'three';
import { ARCH, ATTACKS } from '../../config.js';
import { OUTFITS } from '../../render/puppet.js';

// ----- engine additions (config tables are mutable; namespaced to avoid clashing with other levels) -----
Object.assign(ARCH, {
  mo_spar1: { hp: 46, speed: 4.4, radius: 0.45, attack: 'jab', scale: 1 },
  mo_spar2: { hp: 64, speed: 5.0, radius: 0.45, attack: 'mo_quick', scale: 1 },
  mo_spar3: { hp: 84, speed: 5.6, radius: 0.45, attack: 'mo_quick', scale: 1 },
  mo_boss: { hp: 220, speed: 4.6, radius: 0.5, attack: 'mo_hook', scale: 1.12 },
  mo_bossS: { hp: 220, speed: 4.6, radius: 0.5, attack: 'slam', scale: 1.12 },
});
Object.assign(ATTACKS, {
  mo_quick: { startup: 10, active: 3, recovery: 14, dmg: 8, kb: 2.8, hitstop: 4, stun: 16, range: 1.15, radius: 0.75, lunge: 4 },
  mo_hook: { startup: 13, active: 4, recovery: 16, dmg: 11, kb: 4.5, hitstop: 6, stun: 20, range: 1.3, radius: 0.85, lunge: 5 },
});
// hero look for this film: a short zip jacket with a bone collar (cap stays)
const mk = (key, pts) => { const s = new THREE.Shape(); s.moveTo(...pts[0]); for (const p of pts.slice(1)) s.lineTo(...p); const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }); g.translate(0, 0, -0.025); return g; };
let jacketG, collarG, faceG, zipG;
OUTFITS.mo_jacket = (p) => {
  jacketG ||= mk('jk', [[-0.2, 0.02], [0.2, 0.02], [0.31, 0.6], [-0.31, 0.6]]);
  collarG ||= mk('cl', [[-0.2, 0.62], [0.2, 0.62], [0.08, 0.44], [0, 0.5], [-0.08, 0.44]]);
  zipG ||= mk('zp', [[-0.012, 0.44], [0.012, 0.44], [0.012, 0.04], [-0.012, 0.04]]);
  const jm = new THREE.Mesh(jacketG, new THREE.MeshStandardMaterial({ color: 0x1a1a1f, roughness: 0.8 })); jm.position.z = 0.03; jm.scale.z = 1.4; p.torso.add(jm);
  const bone = new THREE.MeshBasicMaterial({ color: 0xf2f2f2 });
  const c = new THREE.Mesh(collarG, bone); c.position.z = 0.07; p.torso.add(c);
  const z = new THREE.Mesh(zipG, bone); z.position.z = 0.07; p.torso.add(z);
};
// the faceless sparring partner: a blank bone oval where the face should be
OUTFITS.mo_faceless = (p) => {
  faceG ||= new THREE.CircleGeometry(0.13, 20);
  const m = new THREE.Mesh(faceG, new THREE.MeshBasicMaterial({ color: 0xf2f2f2 })); m.scale.y = 1.2; m.position.z = 0.035; p.head.add(m);
  const b = new THREE.Mesh(faceG, new THREE.MeshBasicMaterial({ color: 0xf2f2f2 })); b.scale.y = 1.2; b.position.z = -0.035; b.rotation.y = Math.PI; p.head.add(b);
};

// ----- the cast -----
// label = what the game writes on your photo. truth = what is really going on.
export const CAST = {
  buddy: { name: 'Buddy', desc: 'the man in the long coat', outfit: 'coat', label: 'FRIEND', hp: 70 },
  clerk: { name: 'the Clerk', desc: 'the desk clerk in the tie', outfit: 'suit', label: "DON'T TRUST", hp: 60 },
  inker: { name: 'the Inker', desc: 'the ink artist in the cloak', outfit: 'cloak', label: 'FRIEND', hp: 60 },
};
export const CULPRIT = 'buddy';

// ----- color stages, in PLAY order (last scene first) -----
// foes: [arch, x, z, outfit?]; allies: [castKey, x, z]; items: freeze-frame checklist (meet 2 of 3)
export const STAGES = [
  { num: 4, name: 'The Ink Shop', set: 'ink', order: 'plays first', start: { x: 0, z: -6.5, f: 0 },
    foes: [['runner', -3, 2], ['runner', 3, 3], ['runner', 0, 5.5], ['brute', 5, -1]], allies: [['inker', -2.5, -4.5]], wave2: [['runner', -7, 7], ['runner', 7, 7], ['runner', 0, 8]],
    freeze: { hero: { spot: 'chair', f: 0.5, hp: 0.8 }, figs: [{ who: 'inker', x: -1.8, z: 3.6, f: 0.6 }, { arch: 'brute', x: 2.2, z: 2.4, down: true }, { arch: 'runner', x: -3.2, z: 1.2, down: true }] },
    items: [
      { t: 'zone', spot: 'chair', r: 1.5, text: 'End standing under the lamp by the ink chair' },
      { t: 'up', who: 'inker', text: 'The Inker (cloak) is still standing' },
      { t: 'hpAbove', v: 0.5, text: 'Your health is above half' },
    ] },
  { num: 3, name: 'The Warehouse', set: 'warehouse', order: 'plays second', start: { x: 0, z: -10, f: 0 },
    foes: [['runner', -4, 0], ['runner', 4, 1], ['runner', -2, 5], ['runner', 3, 6], ['brute', 0, 3]], allies: [['clerk', 2, -8]], wave2: [['runner', -11, -10], ['runner', 11, -10], ['brute', 10, 0], ['runner', -10, 2]],
    freeze: { hero: { spot: 'dock', f: Math.PI, hp: 0.35 }, figs: [{ who: 'clerk', x: 2.2, z: 9.6, f: -2.6 }, { arch: 'brute', x: -1.8, z: 8.8, down: true }] },
    items: [
      { t: 'zone', spot: 'dock', r: 2.2, text: 'End on the striped loading dock' },
      { t: 'up', who: 'clerk', text: 'The Clerk (tie) is still standing' },
      { t: 'hpBelow', v: 0.5, text: 'Your health is below half' },
    ] },
  { num: 2, name: 'The Parking Lot', set: 'lot', order: 'plays third', start: { x: 0, z: -2, f: Math.PI / 2 },
    foes: [['runner', -8, 0, 'coat'], ['runner', 8, 2, 'coat'], ['runner', 4, -4], ['brute', -3, 3]], allies: [['buddy', 1.5, -3]], wave2: [['runner', -12, 0, 'coat'], ['runner', 12, -4], ['brute', 0, -11], ['runner', 12, 4, 'coat']], turncoat: 'buddy',
    freeze: { hero: { spot: 'white', f: 0, hp: 0.75 }, figs: [{ who: 'buddy', x: -0.2, z: 3.4, down: true }, { arch: 'runner', x: -4.2, z: 4.6, down: true, outfit: 'coat' }] },
    items: [
      { t: 'zone', spot: 'white', r: 1.8, text: 'End beside the white car' },
      { t: 'down', who: 'buddy', text: 'Buddy (long coat) is down' },
      { t: 'hpAbove', v: 0.5, text: 'Your health is above half' },
    ] },
  { num: 1, name: 'The Motel Room', set: 'motel', order: 'plays last', start: { x: 0, z: -7, f: 0 },
    foes: [['runner', -3, 2], ['runner', 3, 2], ['brute', 0, 5], ['brute', -5, -2]], allies: [['buddy', -1.5, -6], ['clerk', 2, -6]], wave2: [['runner', -7, -7], ['runner', 7, 7], ['runner', -7, 7]],
    freeze: { hero: { spot: 'sign', f: -0.8, hp: 0.4 }, figs: [{ who: 'buddy', x: 1.6, z: -2.6, f: 2.4 }, { who: 'clerk', x: 5.4, z: -5.4, f: -0.8 }, { arch: 'brute', x: 1, z: 2.4, down: true }] },
    items: [
      { t: 'zone', spot: 'sign', r: 1.8, text: 'End standing on the fallen VACANCY sign' },
      { t: 'photo', who: 'buddy', text: "Buddy's photo is on your wall (snap him with TIME)" },
      { t: 'hpBelow', v: 0.5, text: 'Your health is below half' },
    ] },
];

// ----- the black-and-white thread: same faceless partner, better every time, one clue each -----
export const SPARS = [
  { arch: 'mo_spar1', dmgMul: 1.0, cool: 1.0, parry: 0, intro: 'Black and white. A dim motel room, earlier. A faceless partner wants to spar.',
    clue: 'Note 1: "The guy who calls you <b>buddy</b> paid for this room. You never asked him to."' },
  { arch: 'mo_spar2', dmgMul: 1.2, cool: 0.7, parry: 0.15, intro: 'The same room. The same blank face. He has been practising, and sometimes he reads your swing and turns it aside. Hit him right after he misses.',
    clue: 'Note 2: "The <b>clerk</b> slid a slip under your door: LEAVE TONIGHT. People who want you hurt don\'t warn you."' },
  { arch: 'mo_spar3', dmgMul: 1.4, cool: 0.45, parry: 0.3, intro: 'Again. He knows your moves now, and parries a lot more of them. Let him swing first, dodge, then punish.',
    clue: 'Note 3: "Every fight started right after a <b>long coat</b> walked in. Count them. Your photo of him says FRIEND. Your photos can lie."' },
];

export const FINAL = {
  intro: 'The black-and-white thread has caught up with the color one. This is the very first moment, the one every scene came from. Read your notes. Who set you up?',
  right: 'The faceless partner takes off his blank mask. It was Buddy all along. The Clerk steps in beside you.',
  wrongLine: who => `${CAST[who].name} raises both hands: "Not me. Look behind you." Buddy walks in with his crowd, and you are on your own.`,
};
