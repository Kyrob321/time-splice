// Phone controls: left-half floating stick, right-half drag = camera, 4-button fan + big TIME above.
import { BTN } from '../config.js';

export function setupTouch(input, root) {
  root.innerHTML = `
    <div class="t-stick" id="tStick"><i></i></div>
    <div class="t-fan">
      <button class="t-btn t-time" data-b="${BTN.TIME}" aria-label="Time">TIME</button>
      <button class="t-btn t-heavy" data-b="${BTN.HEAVY}" aria-label="Heavy or grab">HEAVY<br>GRAB</button>
      <button class="t-btn t-light" data-b="${BTN.LIGHT}" aria-label="Punch">PUNCH</button>
      <button class="t-btn t-jump" data-b="${BTN.JUMP}" aria-label="Jump">JUMP</button>
      <button class="t-btn t-dodge" data-b="${BTN.DODGE}" aria-label="Guard">GUARD</button>
    </div>`;
  const stick = root.querySelector('#tStick'), knob = stick.querySelector('i');
  let stickId = null, sx = 0, sy = 0, camId = null, cx = 0, cy = 0;
  const show = () => { root.hidden = false; input.source = 'touch'; };
  if (matchMedia('(pointer: coarse)').matches) show();

  addEventListener('touchstart', e => {
    show();
    for (const t of e.changedTouches) {
      if (t.target.closest && t.target.closest('.t-btn, .ui-panel, button')) continue;
      if (t.clientX < innerWidth * 0.45 && stickId === null) {
        stickId = t.identifier; sx = t.clientX; sy = t.clientY;
        stick.style.left = sx + 'px'; stick.style.top = sy + 'px'; stick.classList.add('on');
      } else if (camId === null) { camId = t.identifier; cx = t.clientX; cy = t.clientY; }
    }
  }, { passive: true });
  addEventListener('touchmove', e => {
    for (const t of e.changedTouches) {
      if (t.identifier === stickId) {
        let dx = t.clientX - sx, dy = t.clientY - sy; const R = 55, d = Math.hypot(dx, dy);
        if (d > R) { dx *= R / d; dy *= R / d; }
        knob.style.transform = `translate(${dx}px,${dy}px)`;
        input.touch.ax = dx / R; input.touch.ay = -dy / R;
      } else if (t.identifier === camId) {
        input.camDX += (t.clientX - cx) * 0.008; input.camDY += (t.clientY - cy) * 0.006;
        cx = t.clientX; cy = t.clientY;
      }
    }
  }, { passive: true });
  const end = e => {
    for (const t of e.changedTouches) {
      if (t.identifier === stickId) { stickId = null; input.touch.ax = 0; input.touch.ay = 0; knob.style.transform = ''; stick.classList.remove('on'); }
      if (t.identifier === camId) camId = null;
    }
  };
  addEventListener('touchend', end); addEventListener('touchcancel', end);

  for (const b of root.querySelectorAll('.t-btn')) {
    const bit = +b.dataset.b;
    b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); input.touch.btn |= bit; b.classList.add('on'); show(); });
    const up = () => { input.touch.btn &= ~bit; b.classList.remove('on'); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
  }
  return { highlight(name) { for (const b of root.querySelectorAll('.t-btn')) b.classList.toggle('hint', !!name && b.classList.contains('t-' + name.toLowerCase())); } };
}
