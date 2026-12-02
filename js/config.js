// Tunables. Frame counts are sim ticks at 60 Hz.
export const DT = 1 / 60;
export const TICK_HZ = 60;

export const BTN = { JUMP: 1, LIGHT: 2, HEAVY: 4, DODGE: 8, TIME: 32 };

export const HERO = {
  hp: 100, speed: 6.2, accel: 40, jumpV: 7.2, gravity: 22, radius: 0.45,
  dodgeSpeed: 13, dodgeTicks: 16, dodgeInvuln: [2, 13],
  timeMax: 100, timeRegen: 5 /* per s */, timeOnHit: 7, tapCost: 30, holdCostPerS: 28,
  rewindTicks: 60, slowScale: 0.35,
};

// Attack data. range = forward offset of hit sphere, radius = its size.
export const ATTACKS = {
  light1: { startup: 5, active: 3, recovery: 11, cancel: [7, 19], dmg: 6, kb: 2.2, hitstop: 4, stun: 16, range: 1.15, radius: 0.75, lunge: 4.5 },
  light2: { startup: 5, active: 3, recovery: 12, cancel: [7, 20], dmg: 7, kb: 2.6, hitstop: 4, stun: 17, range: 1.15, radius: 0.75, lunge: 4.5 },
  light3: { startup: 8, active: 4, recovery: 18, cancel: [12, 30], dmg: 11, kb: 6.5, hitstop: 7, stun: 26, range: 1.25, radius: 0.95, lunge: 6, knockdown: true },
  heavy:  { startup: 15, active: 4, recovery: 22, cancel: [19, 41], dmg: 17, kb: 9, hitstop: 9, stun: 30, range: 1.35, radius: 1.15, lunge: 5, knockdown: true, guardBreak: true, launch: 5.5 },
  // enemy moves
  jab:    { startup: 14, active: 3, recovery: 18, dmg: 7, kb: 2.5, hitstop: 4, stun: 16, range: 1.1, radius: 0.7, lunge: 3 },
  slam:   { startup: 30, active: 5, recovery: 30, dmg: 16, kb: 7, hitstop: 8, stun: 28, range: 1.4, radius: 1.2, lunge: 2.5, knockdown: true, guardBreak: true },
};

export const ARCH = {
  runner: { hp: 28, speed: 4.6, radius: 0.42, attack: 'jab', scale: 0.92 },
  brute:  { hp: 70, speed: 2.9, radius: 0.6, attack: 'slam', scale: 1.25 },
};

export const AI = { tokens: 2, ringMin: 3.2, ringMax: 4.6, cooldown: 40, engageDist: 7 };

export const LEVEL_COLORS = { testroom: 0xe23b2e, tenent: 0xe23b2e, insception: 0xd9a441, momento: 0xf2f2f2, interstellah: 0x4ea8ff };

export const PERF = { maxFighters: 24, maxFightersPhone: 12, particles: 256, particlesPhone: 128 };
