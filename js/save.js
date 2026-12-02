// Versioned localStorage save. Everything wrapped: storage can be missing.
const KEY = 'time-splice-save';
const DEFAULT = { v: 1, settings: { calm: false, sens: 1, invertY: false }, guide: {}, tickets: 0, bought: [] };
let data = null;

export function load() {
  if (data) return data;
  try { data = { ...DEFAULT, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; data.settings = { ...DEFAULT.settings, ...data.settings }; }
  catch (e) { data = structuredClone(DEFAULT); }
  return data;
}
export function save() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {} }
export const settings = () => load().settings;
