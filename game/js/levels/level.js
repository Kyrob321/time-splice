// Base level plugin. main.js owns the loop and calls these hooks; levels never run their own loop.
export class Level {
  constructor() { this.id = 'base'; this.accent = 0xe23b2e; this.checkpoint = null; this.guideSteps = []; this.helpPages = []; this.done = false; }
  async init(ctx) {}            // build arena, spawn, register guide steps + help pages
  tick(world, cmds) {}          // before world.step: rules, zones, spawning
  afterTick(world, events) {}   // win/lose checks, checkpoints
  onTimeTap(world, hero) {}
  onTimeHold(world, hero, holdT) {}
  onTimeRelease(world, hero) {}
  saveCheckpoint(world, label) { this.checkpoint = world.snapshot(); this.ctx?.hud.toast(label || 'Checkpoint'); }
  onDeath(world) { if (this.checkpoint) { world.restore(this.checkpoint); world.time.reset(); } }
  dispose() {}
}
