// Дані лишаються в браузері, у localStorage. Ключ не збігається з іншими сайтами на домені.
// Поруч із планом лежать часи змін (_t): за ними зливаються пристрої.
import { cleanState, upgrade, toBackup } from './logic.js';
import { flatten, unflatten, stamp, pack, mergePacks, samePack, values, timesOf } from './merge.js';
import { seed } from './seed.js';
const KEY = 'plan2027-v1', BROKEN = KEY + '-broken';
const fresh = () => cleanState(seed());
let locked = false; // непрочитане не вдалося відкласти, тож поверх нього не пишемо
let flat, times;

function load() {
  let raw = null;
  const base = flatten(fresh());
  const start = (data, t) => { flat = flatten(data); times = t || stamp(Object.fromEntries(Object.keys(base).map(k => [k, 1])), base, flat, 2); return data; };
  try {
    raw = localStorage.getItem(KEY);
    if (!raw) return { data: start(fresh()), problem: '' };
    const x = JSON.parse(raw);
    return { data: start(cleanState(upgrade(x)), goodTimes(x._t)), problem: '' };
  } catch {
    // пошкоджене не перезаписуємо мовчки, а відкладаємо
    try { if (raw && !localStorage.getItem(BROKEN)) localStorage.setItem(BROKEN, raw); } catch { locked = true; }
    return { data: start(fresh()), problem: raw ? 'Збережені дані не прочиталися. Показую початковий план. Старі дані можна завантажити в розділі «Дані».' : 'Браузер не дає зберігати дані (приватний режим?). Зміни зникнуть після закриття.' };
  }
}
const goodTimes = t => (t && typeof t === 'object' && Object.values(t).every(Number.isFinite) ? t : null);
export const { data: state, problem } = load();

let onSave = () => {};
export const afterSave = fn => { onSave = fn; };
const put = (clean, t) => localStorage.setItem(KEY, JSON.stringify({ ...clean, _t: t }));
// перевірка перед записом: зіпсований стан не потрапить у сховище й не зітре добрий
export function save() {
  if (locked) return false;
  try {
    const clean = cleanState(state), now = flatten(clean), t = stamp(times, flat, now, Date.now());
    put(clean, t); flat = now; times = t;
  } catch { return false; }
  onSave();
  return true;
}
export const brokenRaw = () => { try { return localStorage.getItem(BROKEN) || (locked && localStorage.getItem(KEY)); } catch { return null; } };
export const exportAll = photos => toBackup(state, photos);
// спершу пише в сховище: якщо не влізло, старі дані лишаються
export function replaceAll(next) {
  const now = flatten(next), t = stamp(times, flat, now, Date.now());
  put(next, t); flat = now; times = t; locked = false;
  Object.assign(state, next);
  onSave();
}
export const resetAll = () => replaceAll(fresh());
export const onOtherTab = fn => addEventListener('storage', e => { if (e.key === KEY) fn(); });

// зливає чуже зі своїм; got: на цьому пристрої щось змінилося, differs: у сховищі треба оновити
export function mergeRemote(remote) {
  const mine = pack(flat, times), all = mergePacks(mine, remote);
  if (samePack(all, mine)) return { merged: mine, differs: !samePack(mine, remote), got: false };
  const next = cleanState(unflatten(values(all))), now = flatten(next), t = timesOf(all);
  if (locked) throw new Error('спершу забери непрочитані дані');
  put(next, t); flat = now; times = t;
  Object.assign(state, next);
  const merged = pack(flat, times);
  return { merged, differs: !samePack(merged, remote), got: true };
}
// нотатки з фото, яких уже нема: їхні фото можна прибрати
export const goneNotes = () => Object.keys(times).filter(k => /\/notes\/[^/#]+$/.test(k) && !(k in flat)).map(k => k.slice(k.lastIndexOf('/') + 1));
