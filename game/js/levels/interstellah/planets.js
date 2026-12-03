// Planet data, gravity fields, star-map legs, and the extra enemy types/attacks Interstellah adds.
import { ARCH, ATTACKS } from '../../config.js';

// Interstellah-only enemies and moves (unique keys, so adding them to the shared tables is safe).
Object.assign(ATTACKS, {
  is_surf:  { startup: 12, active: 4, recovery: 20, dmg: 8, kb: 4, hitstop: 5, stun: 18, range: 1.2, radius: 0.8, lunge: 7 },
  is_shove: { startup: 16, active: 4, recovery: 18, dmg: 4, kb: 13, hitstop: 4, stun: 20, range: 1.2, radius: 0.85, lunge: 3.5 },
  is_crush: { startup: 30, active: 6, recovery: 34, dmg: 9, kb: 9, hitstop: 9, stun: 30, range: 2.0, radius: 1.7, lunge: 2.5, knockdown: true, guardBreak: true },
});
Object.assign(ARCH, {
  is_scout:   { hp: 20, speed: 5.4, radius: 0.4, attack: 'jab', scale: 0.85 },
  is_rider:   { hp: 38, speed: 4.4, radius: 0.5, attack: 'is_surf', scale: 1.0 },
  is_shell:   { hp: 44, speed: 2.6, radius: 0.55, attack: 'slam', scale: 1.1 },
  is_shard:   { hp: 12, speed: 6.0, radius: 0.36, attack: 'jab', scale: 0.7 },
  is_drifter: { hp: 34, speed: 3.6, radius: 0.48, attack: 'is_shove', scale: 1.0 },
  is_brute:   { hp: 70, speed: 2.9, radius: 0.6, attack: 'slam', scale: 1.25 },
  is_horizon: { hp: 640, speed: 1.7, radius: 1.1, attack: 'is_crush', scale: 2.4 },
});
export const LOOK = {
  is_scout: { outfit: 'is_scout' }, is_rider: { outfit: 'is_rider' }, is_shell: { outfit: 'is_shell', kind: 'brute' },
  is_shard: { outfit: 'is_scout' }, is_drifter: { outfit: 'is_drifter' }, is_brute: { kind: 'brute', outfit: 'is_shell' },
  is_horizon: { kind: 'brute', outfit: 'is_horizon', scale: 2.4 },
};

// rate: home years per real second at normal time (divided by local time rate at the hero).
// masses: {x,z,r,min}: time runs at `min` at the centre, back to `far` at radius r. far > 1: enemies out there are fast.
export const PLANETS = {
  deck: {
    name: 'The Long Haul', short: 'Cargo deck', half: 11, rate: 0.012, far: 1.0, fog: 0x0a0d14, bg: 0x06080d, ground: '#2a2e36',
    masses: [{ x: 0, z: 2, r: 4.5, min: 0.45 }], spawn: [0, -8],
    waves: [['is_scout', 'is_scout', 'is_scout']],
    boxes: [{ x: -7, z: 6, hx: 1, hz: 1 }, { x: 7, z: -4, hx: 1.2, hz: 0.8 }],
  },
  tide: {
    name: 'Tidewell', short: 'Tidewell', desc: 'An ankle-deep ocean. A wave as tall as a mountain rolls through. Jump or dodge it, or slow it near the mass.',
    half: 15, rate: 0.038, far: 1.25, fog: 0x1b2a36, bg: 0x22384a, ground: '#1d3444', sky: { color: 0x8fb8d0, x: -30, y: 34, z: 70, r: 26 },
    masses: [{ x: 0, z: 2, r: 7.5, min: 0.4 }], spawn: [0, -11], hazard: 'wave', part: 'the coolant',
    waves: [['is_scout', 'is_scout', 'is_rider', 'is_scout'], ['is_rider', 'is_rider', 'is_scout', 'is_scout', 'is_rider']],
    boxes: [],
  },
  ice: {
    name: 'Rimefall', short: 'Rimefall', desc: 'Frozen clouds drift over a world of ice. Ice shells crack open into fast shards.',
    half: 15, rate: 0.03, far: 1.2, fog: 0x9aa6b4, bg: 0xb6c2cc, ground: '#c9d3dc', sky: { color: 0xeef4fa, x: 40, y: 30, z: 60, r: 18 },
    masses: [{ x: -6, z: 4, r: 5.5, min: 0.5 }, { x: 7, z: -4, r: 4.5, min: 0.55 }], spawn: [0, -11], part: 'the nav crystal',
    waves: [['is_shell', 'is_scout', 'is_shell', 'is_scout'], ['is_shell', 'is_shell', 'is_brute', 'is_scout', 'is_scout']],
    boxes: [{ x: -11, z: 9, hx: 1.6, hz: 1.2 }, { x: 4, z: 7, hx: 1.4, hz: 1 }, { x: 10, z: 3, hx: 1, hz: 1.6 }, { x: -3, z: -6, hx: 1.2, hz: 0.9 }],
    tophat: [-13.3, 13.3],
  },
  brink: {
    name: 'Brinkmoor', short: 'Brinkmoor', desc: 'A dusty world in a tight orbit around a giant black mass. The north edge crawls; the south edge races.',
    half: 15, rate: 0.045, far: 1.3, fog: 0x1a1612, bg: 0x0c0a08, ground: '#3b3226', sky: { color: 0x050505, x: 0, y: 18, z: 75, r: 40, disk: true },
    masses: [{ x: 0, z: 30, r: 34, min: 0.3 }], pull: { x: 0, z: 30, v: 0.5 }, spawn: [0, -12], part: 'the drive',
    waves: [['is_drifter', 'is_drifter', 'is_scout', 'is_scout'], ['is_drifter', 'is_drifter', 'is_brute', 'is_scout', 'is_scout']],
    boxes: [{ x: -8, z: -2, hx: 1.3, hz: 1.3 }, { x: 8, z: 5, hx: 1.3, hz: 1.3 }],
  },
  horizon: {
    name: 'The Horizon', short: 'The Horizon', desc: 'The edge of the giant black mass. Something huge waits where time almost stops.',
    half: 15, rate: 0.034, far: 1.3, fog: 0x050508, bg: 0x020203, ground: '#16161c', sky: { color: 0x000000, x: 0, y: 26, z: 80, r: 34, disk: true },
    masses: [{ x: 0, z: 0, r: 15, min: 0.28 }], pull: { x: 0, z: 0, v: 0.6 }, spawn: [0, -12], boss: true,
    waves: [[]], boxes: [],
  },
};

export function fieldAt(P, x, z) {
  let f = P.far;
  for (const m of P.masses) {
    const d = Math.hypot(x - m.x, z - m.z);
    if (d >= m.r) continue;
    const t = d / m.r, s = t * t * (3 - 2 * t);
    f = Math.min(f, m.min + (P.far - m.min) * s);
  }
  return f;
}

// Star map. Travel legs cost home years. Nearest-first is NOT the cheapest route.
export const NODES = {
  deck: { name: 'The Long Haul', x: 46, y: 196 },
  ice: { name: 'Rimefall', x: 96, y: 150 },
  tide: { name: 'Tidewell', x: 160, y: 206 },
  brink: { name: 'Brinkmoor', x: 222, y: 118 },
  horizon: { name: 'The Horizon', x: 262, y: 50 },
  home: { name: 'Home', x: 30, y: 40 },
};
const LEG = { 'deck-tide': 2, 'deck-ice': 1.5, 'brink-deck': 14, 'ice-tide': 3, 'brink-tide': 12, 'brink-ice': 3.5, 'horizon-tide': 16, 'horizon-ice': 11, 'brink-horizon': 1.5 };
export const leg = (a, b) => LEG[[a, b].sort().join('-')] ?? 0;
export const HOME_LEG = 1.5;
export const PLANET_IDS = ['tide', 'ice', 'brink'];
function perms(a) { return a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map(p => [x, ...p])); }
export function routeCost(order) { let c = 0, at = 'deck'; for (const p of [...order, 'horizon']) { c += leg(at, p); at = p; } return c; }
export const ROUTES = perms(PLANET_IDS).map(o => ({ order: o, cost: routeCost(o) })).sort((a, b) => a.cost - b.cost);
export const CHEAPEST = ROUTES[0];
