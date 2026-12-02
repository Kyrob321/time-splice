// mulberry32 seeded RNG. The only randomness the sim may use. State is one uint32, stored in the world.
export function rnd(w) {
  let t = (w.rng = (w.rng + 0x6D2B79F5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const rndRange = (w, a, b) => a + (b - a) * rnd(w);
