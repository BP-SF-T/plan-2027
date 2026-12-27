// Дані лишаються в браузері, у localStorage. Ключ не збігається з іншими сайтами на домені.
import { cleanState, toBackup } from './logic.js';
import { seed } from './seed.js';
const KEY = 'plan2027-v1', BROKEN = KEY + '-broken';
let locked = false; // непрочитане не вдалося відкласти, тож поверх нього не пишемо

function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
    return { data: raw ? cleanState(JSON.parse(raw)) : seed(), problem: '' };
  } catch {
    // пошкоджене не перезаписуємо мовчки, а відкладаємо
    try { if (raw && !localStorage.getItem(BROKEN)) localStorage.setItem(BROKEN, raw); } catch { locked = true; }
    return { data: seed(), problem: raw ? 'Збережені дані не прочиталися. Показую початковий план. Старі дані можна завантажити в розділі «Дані».' : 'Браузер не дає зберігати дані (приватний режим?). Зміни зникнуть після закриття.' };
  }
}
export const { data: state, problem } = load();

// перевірка перед записом: зіпсований стан не потрапить у сховище й не зітре добрий
export function save() {
  if (locked) return false;
  try { localStorage.setItem(KEY, JSON.stringify(cleanState(state))); return true; } catch { return false; }
}
export const brokenRaw = () => { try { return localStorage.getItem(BROKEN) || (locked && localStorage.getItem(KEY)); } catch { return null; } };
export const exportAll = () => toBackup(state);
// спершу пише в сховище: якщо не влізло, старі дані лишаються
export function replaceAll(next) {
  localStorage.setItem(KEY, JSON.stringify(next));
  locked = false;
  Object.assign(state, next);
}
export const resetAll = () => replaceAll(seed());
export const onOtherTab = fn => addEventListener('storage', e => { if (e.key === KEY) fn(); });
