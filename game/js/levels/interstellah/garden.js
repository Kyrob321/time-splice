// The garden tree back home. Drawn on a 2D canvas from "years away": it grows, blooms, fruits, ages.
// Late arrivals are bittersweet but warm: the old tree is propped up, watered, and a cutting grows beside it.

export function gardenState(y) {
  if (y < 25) return { key: 'blooming', name: 'In full bloom', text: 'Young and blooming. You made it back while it was still in flower.' };
  if (y < 38) return { key: 'full', name: 'Tall and full', text: 'Tall and full, heavy with blossom. It grew up without you, but not by much.' };
  if (y < 52) return { key: 'fruiting', name: 'Wide and fruiting', text: 'Grown wide and fruiting. The bench under it is worn smooth from someone sitting there, waiting.' };
  if (y < 70) return { key: 'old', name: 'Old, well kept', text: 'Old now, some branches bare, but every one is pruned with care. Someone never stopped looking after it.' };
  return { key: 'ancient', name: 'Ancient, still loved', text: 'Ancient and bent, propped up with a careful stake. Someone watered it every day for decades, and planted a cutting beside it so it would never be alone.' };
}

function lcg(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

// g: CanvasRenderingContext2D. w,h: size. years: home years. small: icon mode (no ground props detail).
export function drawTree(g, w, h, years, small = false) {
  const r = lcg(7), a = Math.min(1, years / 90);
  // warm amber home sky
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, small ? '#3a2a1a' : '#f2c38a'); sky.addColorStop(1, small ? '#1e160e' : '#b8743e');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  if (!small) { g.fillStyle = 'rgba(255,236,190,.55)'; g.beginPath(); g.arc(w * 0.8, h * 0.22, h * 0.09, 0, 7); g.fill(); }
  const gy = h * 0.86;
  g.fillStyle = small ? '#2c2214' : '#5b4a2a'; g.fillRect(0, gy, w, h - gy);
  // trunk grows then thickens; old trees lean
  const grow = Math.min(1, 0.35 + years / 30), lean = years > 55 ? Math.min(0.22, (years - 55) / 120) : 0;
  const th = h * 0.42 * grow, tw = w * (0.03 + 0.05 * a);
  const bx = w / 2, topX = bx + th * lean, topY = gy - th;
  g.strokeStyle = '#2b1d12'; g.lineCap = 'round'; g.lineWidth = tw;
  g.beginPath(); g.moveTo(bx, gy); g.quadraticCurveTo(bx, gy - th * 0.6, topX, topY); g.stroke();
  // branches
  const nb = 5 + Math.floor(a * 4);
  const tips = [];
  for (let i = 0; i < nb; i++) {
    const t = 0.45 + r() * 0.55, sx = bx + (topX - bx) * t, sy = gy - th * t;
    const ang = -Math.PI / 2 + (r() - 0.5) * 2.2, len = h * (0.12 + 0.12 * grow) * (0.6 + r() * 0.5);
    const ex = sx + Math.cos(ang) * len, ey = sy + Math.sin(ang) * len + (years > 60 ? len * 0.25 : 0);
    g.lineWidth = Math.max(1, tw * 0.4); g.beginPath(); g.moveTo(sx, sy); g.lineTo(ex, ey); g.stroke();
    tips.push([ex, ey]);
  }
  tips.push([topX, topY]);
  // leaves: lush when young, thinning with age (but never gone)
  const leafN = Math.round((small ? 40 : 160) * (years < 50 ? 1 : Math.max(0.35, 1 - (years - 50) / 60)));
  const green = years < 40 ? ['#5fae5a', '#78c26a', '#4a9450'] : years < 65 ? ['#6f9a4a', '#8aa64e', '#b49a46'] : ['#9a9a4e', '#b8913e', '#7c8a44'];
  const cr = h * (0.1 + 0.1 * grow);
  for (let i = 0; i < leafN; i++) {
    const [tx, ty] = tips[i % tips.length], ang = r() * 6.28, d = r() * cr;
    g.fillStyle = green[i % 3]; g.beginPath(); g.arc(tx + Math.cos(ang) * d, ty + Math.sin(ang) * d * 0.8, (small ? 2.2 : 5) * (0.6 + r() * 0.6), 0, 7); g.fill();
  }
  // blossom peaks in the early years, fruit in the middle
  const bloom = years < 45 ? Math.round((small ? 14 : 60) * (1 - Math.abs(years - 20) / 30)) : years < 75 ? (small ? 3 : 10) : (small ? 2 : 6);
  for (let i = 0; i < bloom; i++) {
    const [tx, ty] = tips[i % tips.length], ang = r() * 6.28, d = r() * cr;
    g.fillStyle = i % 2 ? '#ffd6e4' : '#fff4f0'; g.beginPath(); g.arc(tx + Math.cos(ang) * d, ty + Math.sin(ang) * d * 0.8, small ? 1.6 : 3.6, 0, 7); g.fill();
  }
  if (years >= 38 && years < 70) for (let i = 0; i < (small ? 4 : 14); i++) {
    const [tx, ty] = tips[i % tips.length], ang = r() * 6.28, d = r() * cr * 0.8;
    g.fillStyle = '#e2763a'; g.beginPath(); g.arc(tx + Math.cos(ang) * d, ty + Math.sin(ang) * d * 0.8, small ? 1.8 : 4.2, 0, 7); g.fill();
  }
  if (small) return;
  // fallen petals / leaves on the ground
  for (let i = 0; i < 30; i++) { g.fillStyle = years < 45 ? 'rgba(255,214,228,.7)' : 'rgba(200,150,70,.6)'; g.fillRect(w * 0.2 + r() * w * 0.6, gy + r() * (h - gy) * 0.8, 4, 2); }
  // signs of care that appear as the years pile up
  if (years >= 38) { // bench
    g.fillStyle = '#3a2716'; g.fillRect(w * 0.08, gy - h * 0.06, w * 0.22, h * 0.02); g.fillRect(w * 0.1, gy - h * 0.06, w * 0.015, h * 0.06); g.fillRect(w * 0.27, gy - h * 0.06, w * 0.015, h * 0.06);
  }
  if (years >= 52) { // stone ring + watering can
    for (let i = 0; i < 9; i++) { g.fillStyle = '#8c8472'; g.beginPath(); g.ellipse(bx - w * 0.16 + i * w * 0.04, gy + 4, 7, 4, 0, 0, 7); g.fill(); }
    g.fillStyle = '#6e8ca0'; g.fillRect(w * 0.72, gy - 16, 22, 16); g.fillRect(w * 0.72 + 20, gy - 14, 12, 3);
  }
  if (years >= 70) { // stake, ribbon, and a young cutting beside the old tree
    g.strokeStyle = '#c9a46a'; g.lineWidth = 4; g.beginPath(); g.moveTo(bx + w * 0.12, gy); g.lineTo(topX + 2, gy - th * 0.55); g.stroke();
    g.fillStyle = '#4ea8ff'; g.fillRect(topX - 6 - th * lean * 0.4, gy - th * 0.55, 12, 5);
    g.strokeStyle = '#2b1d12'; g.lineWidth = 3; g.beginPath(); g.moveTo(w * 0.3, gy); g.lineTo(w * 0.3, gy - h * 0.12); g.stroke();
    for (let i = 0; i < 12; i++) { g.fillStyle = i % 3 ? '#78c26a' : '#ffd6e4'; g.beginPath(); g.arc(w * 0.3 + (r() - 0.5) * 22, gy - h * 0.12 + (r() - 0.5) * 16, 4, 0, 7); g.fill(); }
  }
}

const iconCache = new Map();
export function treeIcon(years) {
  const b = Math.floor(years / 4);
  if (!iconCache.has(b)) { const c = document.createElement('canvas'); c.width = c.height = 48; drawTree(c.getContext('2d'), 48, 48, b * 4 + 2, true); iconCache.set(b, c.toDataURL()); }
  return iconCache.get(b);
}
export function treeImage(years, w = 360, h = 240) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; drawTree(c.getContext('2d'), w, h, years); return c.toDataURL();
}
