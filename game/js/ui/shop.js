// The concession stand: buy upgrades with Tickets, wear one style, switch on up to 3 modifiers. No refunds.
import { UPGRADES, available } from '../data/upgrades.js';
import { load, save } from '../save.js';

const TYPE = { style: 'Style · wear one', modifier: 'Modifier · up to 3 on', cosmetic: 'Cosmetic', mode: 'Mode · new door in the booth', stage: 'Bonus stage · new door in the booth' };

export function openShop(root, onClose) {
  let filter = 'all';
  const draw = () => {
    const s = load();
    const list = UPGRADES.filter(u => filter === 'all' || u.type === filter || (filter === 'owned' && s.bought.includes(u.id)));
    root.hidden = false;
    root.innerHTML = `<div class="ui-panel shop">
      <div class="shop-head"><h2>Concession stand</h2><div class="tix-big">🎟 ${s.tickets}</div></div>
      <p class="tiny">Starter items are always on the shelf. Others appear when you earn them. No refunds. Modifiers on: ${s.mods.length}/3</p>
      <nav>${['all', 'style', 'modifier', 'cosmetic', 'mode', 'stage', 'owned'].map(f => `<button class="${f === filter ? 'on' : ''}" data-f="${f}">${f}</button>`).join('')}</nav>
      <div class="shelf">${list.map(u => card(u, s)).join('')}</div>
      <button class="btn primary" data-a="close">Back to the booth</button></div>`;
    root.querySelectorAll('nav button').forEach(b => b.onclick = () => { filter = b.dataset.f; draw(); });
    root.querySelector('[data-a=close]').onclick = onClose;
    root.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => {
      const u = UPGRADES.find(x => x.id === b.dataset.buy);
      if (s.tickets < u.price || s.bought.includes(u.id)) return;
      s.tickets -= u.price; s.bought.push(u.id);
      if (u.type === 'style') s.style = u.id;
      else if (u.type === 'modifier' && s.mods.length < 3) s.mods.push(u.id);
      else if (u.type === 'cosmetic') s.mods.push(u.id);
      save(); draw();
    });
    root.querySelectorAll('[data-eq]').forEach(b => b.onclick = () => {
      const u = UPGRADES.find(x => x.id === b.dataset.eq);
      if (u.type === 'style') s.style = s.style === u.id ? null : u.id;
      else { const i = s.mods.indexOf(u.id); if (i >= 0) s.mods.splice(i, 1); else if (u.type === 'cosmetic' || s.mods.filter(m => UPGRADES.find(x => x.id === m)?.type === 'modifier').length < 3) s.mods.push(u.id); }
      save(); draw();
    });
  };
  draw();
}

function card(u, s) {
  const owned = s.bought.includes(u.id), on = s.style === u.id || s.mods.includes(u.id), avail = available(u, s);
  const action = owned
    ? (u.type === 'mode' || u.type === 'stage' ? '<span class="own">Owned · door open in the booth</span>' : `<button class="btn small ${on ? 'primary' : ''}" data-eq="${u.id}">${on ? (u.type === 'style' ? 'Wearing' : 'On') : (u.type === 'style' ? 'Wear' : 'Switch on')}</button>`)
    : avail ? `<button class="btn small ${s.tickets >= u.price ? 'primary' : ''}" data-buy="${u.id}" ${s.tickets >= u.price ? '' : 'disabled'}>Buy · 🎟 ${u.price}</button>`
    : `<span class="lock">🔒 ${u.hint}</span>`;
  return `<div class="item ${owned ? 'owned' : ''} ${avail ? '' : 'locked'}"><div class="can">${u.film}</div><b>${avail || owned ? u.name : '???'}</b>
    <span class="type">${TYPE[u.type]} · ${u.tier}</span><p>${avail || owned ? u.desc : 'Not on the shelf yet.'}</p>${action}</div>`;
}
