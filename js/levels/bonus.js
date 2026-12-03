// Bonus modes and stages bought at the concession stand. Placeholders until built.
import { TestRoom } from './testroom.js';
const mk = (id, accent) => class extends TestRoom { constructor() { super(); this.id = id; this.accent = accent; this.guideSteps = []; } };
export const BONUS = {
  ghostrun: mk('ghostrun', 0x9aa0ad), threeclocks: mk('threeclocks', 0xd9a441), twoboats: mk('twoboats', 0x4ea8ff),
  sirens: mk('sirens', 0x7fd6c8), pincer: mk('pincer', 0xe23b2e),
};
