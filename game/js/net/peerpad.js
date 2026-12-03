// Phone co-op, DADMO BOWL style: the laptop shows a QR + 4-letter room code; each phone opens pad.html
// and becomes a gamepad. PeerJS's free cloud only introduces the devices; button data then goes direct.
// Phone in slot 1 drives player 1 (merged with the laptop's own keys); phone in slot 2 is player 2.
import { CmdBuilder } from '../input/input.js';

const PREFIX = 'time-splice-26-';
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
let peer = null, code = null, input = null, statusCb = null;
const slots = { 1: null, 2: null }, conns = {}, raw = { 1: null, 2: null };
const builder = new CmdBuilder();

function loadScript(src) { return new Promise((res, rej) => { if ([...document.scripts].some(s => s.src === src)) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }

export function init(inp) { input = inp; }
export const count = () => (slots[2] && conns[slots[2]] ? 1 : 0);
export function polls(camYaw) {
  if (input) input.remote0 = raw[1];
  if (!count()) return [];
  const r = raw[2] || {};
  return [builder.build(r.ax || 0, r.ay || 0, r.btn || 0, camYaw, input?.invertControls)];
}

function padUrl() { return location.href.replace(/[^/]*([?#].*)?$/, '') + 'pad.html?room=' + code; }

async function open() {
  if (peer) return;
  await loadScript('https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js');
  let saved = null; try { saved = localStorage.getItem('ts-room'); } catch (e) {}
  const tryOpen = tries => {
    code = saved && tries < 12 ? saved : Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
    peer = new window.Peer(PREFIX + code);
    peer.on('open', () => { try { localStorage.setItem('ts-room', code); } catch (e) {} statusCb?.(); });
    peer.on('connection', onConn);
    peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) {} });
    peer.on('error', err => {
      if (err.type === 'unavailable-id') { peer.destroy(); peer = null; if (saved && tries < 12) setTimeout(() => tryOpen(tries + 1), 2500); else { saved = null; tryOpen(99); } return; }
      console.warn('peer', err); statusCb?.(String(err.type || err));
    });
  };
  tryOpen(0);
}

function onConn(conn) {
  conn.on('data', msg => {
    if (!msg || typeof msg !== 'object') return;
    if (msg.t === 'hello') {
      let s = [1, 2].find(k => slots[k] === msg.id) || [1, 2].find(k => !slots[k] || !conns[slots[k]]);
      if (!s) { conn.send({ t: 'full' }); return; }
      if (conns[msg.id] && conns[msg.id] !== conn) conns[msg.id].close();
      slots[s] = msg.id; conns[msg.id] = conn; conn._slot = s; conn._id = msg.id; raw[s] = {};
      conn.send({ t: 'welcome', slot: s }); statusCb?.();
    } else if (msg.t === 'in' && conn._slot) {
      if (msg.q != null) { if (conn._q != null && msg.q <= conn._q) return; conn._q = msg.q; }
      raw[conn._slot] = msg.k || {};
    } else if (msg.t === 'bye' && conn._slot) { leave(conn); }
  });
  conn.on('close', () => { if (conn._slot && conns[slots[conn._slot]] === conn) { delete conns[slots[conn._slot]]; raw[conn._slot] = null; statusCb?.(); } });
}
function leave(conn) { const s = conn._slot; slots[s] = null; raw[s] = null; delete conns[conn._id]; statusCb?.(); }

export async function openLobby(root, back) {
  root.hidden = false;
  const draw = err => {
    const st = s => slots[s] && conns[slots[s]] ? 'Connected' : 'Scan to join';
    root.innerHTML = `<div class="ui-panel lobby"><h2>Two players, two phones</h2>
      <p>Both players scan the code (or open the link) on their phones. Each phone becomes a controller, and this screen is the TV.</p>
      <div class="lobby-row"><div id="qr" class="qr"></div><div>
        <div class="room">${code ? code : '····'}</div><p class="tiny">${code ? padUrl().replace(/^https?:\/\//, '') : 'Opening a room…'}</p>
        <p><b>Phone 1</b> (Player 1, red): ${st(1)}</p><p><b>Phone 2</b> (Player 2, blue): ${st(2)}</p>
        ${err ? `<p class="tiny">Connection problem: ${err}. Check both devices are online, then reopen this screen.</p>` : ''}
        <p class="tiny">Phones and this computer should be on the same Wi-Fi. The laptop keyboard keeps working for Player 1.</p></div></div>
      <button class="btn primary" data-a="go">${count() ? 'Play together' : 'Done'}</button></div>`;
    if (code && window.QRCode) new window.QRCode(root.querySelector('#qr'), { text: padUrl(), width: 180, height: 180 });
    root.querySelector('[data-a=go]').onclick = () => { statusCb = null; back(); };
  };
  statusCb = draw; draw();
  try { await loadScript('https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js'); await open(); draw(); }
  catch (e) { draw('could not load the connection library'); }
}
