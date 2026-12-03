// Upgrade effects (styles, modifiers, cosmetics). main.js calls these hooks every level.
// Hooks: onStart(world, ctx, levelId), preTick(world, cmds, ctx), postTick(world, events, ctx), onHeroDown(world, ctx) -> true if handled, ticketMul()
import { load } from './save.js';
import { byId } from './data/upgrades.js';

const on = id => { const s = load(); return s.style === id || s.mods.includes(id); };
export const isOn = on;

export function onStart(world, ctx, levelId) {
  const s = load();
  ctx.view.heroOutfit = s.style ? byId(s.style)?.outfit : null;
  ctx.view.heroScale = on('tiny') ? 0.55 : 1;
  if (levelId === 'hub') ctx.hud.setTickets(s.tickets); else ctx.hud.setTickets(null);
}
export function preTick(world, cmds, ctx) {}
export function postTick(world, events, ctx) {}
export function onHeroDown(world, ctx) { return false; }
export function ticketMul() { return (on('midnight') ? 1.5 : 1) * (on('doubles') ? 1.25 : 1); }
