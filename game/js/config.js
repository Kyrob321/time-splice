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

// ---- Combat v2 (gate-1 picks): attack families, parry-counter, slip, clash, one-shot grunts, limb damage, grabs ----
// Attack families, each with its own color tell and sound. strike = parry it (or clash/slip). smash = can't be guarded: slip it.
// lunge = can't be guarded: clash it (punch into it) or slip it.
export const FAMILY = {
  strike: { color: 0xf4f1e8, name: 'white', answer: 'Guard just before it lands to parry' },
  smash: { color: 0xff8a1e, name: 'orange', answer: 'Can\'t be guarded. Slip it: Guard + a direction, just before it lands' },
  lunge: { color: 0x3aa0ff, name: 'blue', answer: 'Can\'t be guarded. Punch into it to clash, or slip it' },
};
// Timing windows in sim ticks (60 per second). Phones get +4 ticks (about 65 ms).
export const DIFF = {
  story: { label: 'Story', win: 18, tokens: 1, windup: 1.4, dmg: 0.5, grunts: 0.75 },
  normal: { label: 'Normal', win: 9, tokens: 2, windup: 1, dmg: 1, grunts: 1 },
  hard: { label: 'Hard', win: 6, tokens: 3, windup: 0.8, dmg: 1.4, grunts: 1.2 },
};
export const TOUCH_WIN_BONUS = 4;
Object.assign(ATTACKS, {
  g_jab: { family: 'strike', startup: 30, active: 4, recovery: 22, dmg: 8, kb: 3, hitstop: 5, stun: 18, range: 1.1, radius: 0.7, lunge: 3 },
  h_hook: { family: 'strike', startup: 30, active: 5, recovery: 28, dmg: 14, kb: 5, hitstop: 7, stun: 24, range: 1.3, radius: 0.9, lunge: 2 },
  h_smash: { family: 'smash', startup: 42, active: 6, recovery: 36, dmg: 22, kb: 8, hitstop: 9, stun: 30, range: 1.5, radius: 1.35, lunge: 1.5, knockdown: true },
  h_lunge: { family: 'lunge', startup: 36, active: 7, recovery: 32, dmg: 16, kb: 6, hitstop: 8, stun: 26, range: 1.5, radius: 0.85, lunge: 11 },
  h_shove: { family: 'strike', startup: 34, active: 5, recovery: 30, dmg: 6, kb: 4, hitstop: 5, stun: 16, range: 1.2, radius: 0.8, lunge: 2 },
  counter: { startup: 3, active: 4, recovery: 16, dmg: 40, kb: 9, hitstop: 8, stun: 30, range: 1.35, radius: 1.0, lunge: 6, knockdown: true },
});
Object.assign(ARCH, {
  grunt: { hp: 1, speed: 4.3, radius: 0.42, attack: 'g_jab', scale: 0.95, oneShot: true },
  heavy: { hp: 60, speed: 2.5, radius: 0.66, attack: 'h_hook', moves: ['h_hook', 'h_smash', 'h_lunge'], scale: 1.32, limbs: { arms: 3, legs: 4 } },
});

export const LEVEL_COLORS = { testroom: 0xe23b2e, tenent: 0xe23b2e, insception: 0xd9a441, momento: 0xf2f2f2, interstellah: 0x4ea8ff };

export const PERF = { maxFighters: 24, maxFightersPhone: 12, particles: 256, particlesPhone: 128 };
