// How to Play pages. Every feature registers its page here (keep in sync with the guide).
import { GLYPHS } from './guide.js';

const pages = [];
export const register = p => { const i = pages.findIndex(q => q.id === p.id); if (i >= 0) pages[i] = p; else pages.push(p); };

register({ id: 'controls', title: 'Controls', body: () => {
  const row = k => `<tr><th>${k.label}</th>${['keyboard', 'gamepad', 'touch'].map(s => `<td>${GLYPHS[s][k.key]}</td>`).join('')}</tr>`;
  return `<table class="ctl"><thead><tr><th></th><th>Keyboard</th><th>Gamepad</th><th>Phone</th></tr></thead><tbody>
    ${[['Move', 'MOVE'], ['Camera', 'CAM'], ['Light attack', 'LIGHT'], ['Heavy attack', 'HEAVY'], ['Dodge / block', 'DODGE'], ['Jump', 'JUMP'], ['TIME', 'TIME']].map(([label, key]) => row({ label, key })).join('')}
    </tbody></table><p>Pause with <b>Esc</b>, <b>Start</b> or the <b>II</b> button.</p>`;
} });
register({ id: 'fight', title: 'Fighting', body: `
  <p><b>Light</b> three times in a row is a 3-hit combo. The third hit spins and knocks enemies down.</p>
  <p><b>Heavy</b> is slow but breaks blocks and launches. You can also end a light combo with it.</p>
  <p>Attacks <b>aim themselves</b> at the closest enemy in the direction you push. There is no lock-on.</p>
  <p><b>Dodge</b>: press Dodge while moving. You are untouchable for a moment.</p>
  <p><b>Block</b>: hold Dodge while standing still. Blocking stops light hits but not heavy smashes.</p>
  <p><b>Parry</b>: start a block just before a hit lands. The attacker staggers and you gain TIME.</p>
  <p>Enemies take turns: only two swing at once. A <b>red arrow</b> at the screen edge means someone off-screen is about to hit you.</p>` });
register({ id: 'settings', title: 'Calm mode', body: `<p>Calm mode (in Settings) turns off film grain, screen shake and flashes, and cuts particles in half. Use it if motion or flashing bothers you.</p>` });

export function renderHelp(root, onClose) {
  let cur = 0;
  const draw = () => {
    const p = pages[cur];
    root.innerHTML = `<div class="ui-panel help">
      <h2>How to play</h2>
      <nav>${pages.map((q, i) => `<button class="${i === cur ? 'on' : ''}" data-i="${i}">${q.title}</button>`).join('')}</nav>
      <div class="help-body">${typeof p.body === 'function' ? p.body() : p.body}</div>
      <div class="row"><button class="btn" data-a="replay">Replay tutorial</button><button class="btn primary" data-a="close">Back</button></div></div>`;
    root.querySelectorAll('nav button').forEach(b => b.onclick = () => { cur = +b.dataset.i; draw(); });
    root.querySelector('[data-a=close]').onclick = () => onClose(false);
    root.querySelector('[data-a=replay]').onclick = () => onClose(true);
  };
  draw();
}
