// Time API every level uses: global scale, per-entity scale, rewind ring buffer.
import { HERO } from '../config.js';
import { cloneEnt } from '../sim/world.js';

const RING = 600; // 10 s at 60 Hz

export class Timeline {
  constructor(world) {
    this.w = world;
    this.scale = 1;           // global time scale
    this.enemyScale = 1;      // extra scale on team 1 (TIME hold slow)
    this.ring = new Array(RING);
    this.head = 0; this.count = 0;
  }
  // effective time step multiplier for an entity
  k(e) { return this.scale * e.timeScale * (e.team === 1 ? this.enemyScale : 1); }

  afterStep() {
    // compact per-tick record: just the fields rewind needs
    this.ring[this.head] = this.w.ents.map(cloneEnt);
    this.head = (this.head + 1) % RING;
    this.count = Math.min(RING, this.count + 1);
  }
  ago(ticks) {
    if (ticks >= this.count) ticks = this.count - 1;
    if (ticks < 0) return null;
    return this.ring[(this.head - 1 - ticks + RING * 2) % RING];
  }
  // Rewind one entity (or all) by n ticks. Returns true if it worked.
  rewind(ticks, who = null) {
    const past = this.ago(ticks);
    if (!past) return false;
    if (who == null) {
      this.w.ents = past.map(cloneEnt);
    } else {
      const old = past.find(e => e.id === who), cur = this.w.get(who);
      if (!old || !cur) return false;
      const meter = cur.meter;
      Object.assign(cur, cloneEnt(old), { meter, hitstop: 0 });
    }
    // drop history newer than the rewind point so a second tap goes further back
    this.head = (this.head - ticks + RING) % RING; this.count -= ticks;
    this.w.events.push({ type: 'rewind', who, ticks });
    return true;
  }
  reset() { this.head = 0; this.count = 0; this.scale = 1; this.enemyScale = 1; }
}
export { HERO };
