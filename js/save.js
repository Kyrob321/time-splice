// Versioned localStorage save. Everything wrapped: storage can be missing.
const KEY = 'time-splice-save';
const DEFAULT = () => ({
  v: 2, settings: { calm: false, sens: 1, invertY: false, humor: 60, quality: 'auto' }, guide: {},
  tickets: 0, bought: [], style: null, mods: [], levels: {}, stats: { kills: 0 }, flags: {}, backlot: { best: {} },
});
let data = null;

export function load() {
  if (data) return data;
  const d = DEFAULT();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    data = { ...d, ...raw };
    for (const k of ['settings', 'stats', 'flags', 'backlot', 'levels', 'guide']) data[k] = { ...d[k], ...(raw[k] || {}) };
  } catch (e) { data = d; }
  return data;
}
export function save() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {} }
export const settings = () => load().settings;
export const flag = (k, v) => { const s = load(); if (v === undefined) return s.flags[k]; s.flags[k] = v; save(); };
