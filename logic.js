// Чиста логіка (без DOM), щоб перевіряти через node.
export const YEAR = 2027;
export const MONTHS = ['Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень', 'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'];
export const COLORS = { yellow: 'Жовтий', blue: 'Блакитний', green: 'Зелений', orange: 'Помаранчевий', pink: 'Рожевий', grey: 'Сірий' };
// категорія: [назва, колір]
export const CATS = { edit: ['Монтаж', 'blue'], study: ['Навчання', 'yellow'], craft: ['Крафт', 'orange'], event: ['Подія', 'pink'], rest: ['Відпочинок', 'green'], other: ['Інше', 'grey'] };
export const WIDGETS = { month: 'Прогрес місяця', days: 'Дні цього місяця', next: 'Найближчі записи', number: 'Число з ціллю', list: 'Список', note: 'Нотатка' };

export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// день плану триває до 4 ранку: вечірні справи після опівночі ще йдуть у той самий день
export const today = (now = Date.now()) => iso(new Date(now - 4 * 3600e3));
export const parse = s => new Date(s + 'T12:00:00');
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// повні тижні від понеділка, що накривають місяць (m: 0–11)
export function monthGrid(y, m) {
  const first = (new Date(y, m, 1).getDay() + 6) % 7;
  const cells = Math.ceil((first + new Date(y, m + 1, 0).getDate()) / 7) * 7;
  return Array.from({ length: cells }, (_, i) => iso(new Date(y, m, 1 - first + i, 12)));
}
export const shiftMonth = (ym, n) => iso(new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1, 12)).slice(0, 7);

// місяць плану для дати: -1 до початку року, 12 після
export const monthIndex = date => (+date.slice(0, 4) < YEAR ? -1 : +date.slice(0, 4) > YEAR ? 12 : +date.slice(5, 7) - 1);
export const clampMonth = i => Math.min(11, Math.max(0, i));
// місце дати на стрічці року, 0–1; усі місяці на стрічці однакової ширини
export function yearPos(date) {
  const i = monthIndex(date);
  if (i < 0) return 0;
  if (i > 11) return 1;
  return (i + (+date.slice(8) - 1) / new Date(YEAR, i + 1, 0).getDate()) / 12;
}

export function progress(steps) {
  const done = steps.filter(s => s.done).length;
  return { done, total: steps.length, part: steps.length ? done / steps.length : 0 };
}
export const activeList = (state, date) => (state.days[date]?.easy ? state.easy : state.daily);
// легкий день рахується так само, як звичайний
export function isFull(state, date) {
  const list = activeList(state, date);
  return list.length > 0 && list.every(x => state.days[date]?.done[x.id]);
}
export function monthDays(days, ym) {
  const list = Object.entries(days).filter(([d]) => d.startsWith(ym)).map(([, x]) => x);
  return { full: list.filter(x => x.full).length, some: list.filter(x => !x.full && Object.values(x.done).some(Boolean)).length };
}
export const byTime = (a, b) => (a.date + a.time).localeCompare(b.date + b.time);
export const upcoming = (entries, date, n = 5) => entries.filter(e => e.date >= date && !e.done).sort(byTime).slice(0, n);
export const latest = logs => [...logs].sort((a, b) => a.date.localeCompare(b.date)).at(-1);

export function move(list, item, by) {
  const i = list.indexOf(item), j = i + by;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
}

// текст окремо, посилання окремо; лише http(s), тому javascript: не стане посиланням
export function splitLinks(text) {
  const links = text.match(/https?:\/\/[^\s<>"]+/g) || [];
  return { text: links.reduce((t, l) => t.replace(l, ''), text).trim(), links };
}

// Перевірка даних: бере тільки відомі поля й кидає помилку, якщо щось не так.
const need = (ok, what) => { if (!ok) throw new Error('Файл не підходить: ' + what + '.'); };
const isObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const str = (x, what) => { need(typeof x === 'string', what); return x; };
const num = (x, what) => { need(Number.isFinite(x), what); return x; };
export const isDate = x => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x) && !isNaN(parse(x)) && iso(parse(x)) === x;
const date = x => { need(isDate(x), 'неправильна дата'); return x; };
const known = (map, x, what) => { need(typeof x === 'string' && Object.hasOwn(map, x), what); return x; };
function items(list, what, fn) {
  need(Array.isArray(list) && list.every(isObj), what);
  const ids = new Set(list.map(x => str(x.id, what)));
  need(ids.size === list.length, what + ', однакові id');
  return list.map(x => ({ id: x.id, ...fn(x) }));
}
const steps = (list, what) => items(list, what, x => ({ text: str(x.text, what), done: !!x.done }));

export function cleanState(s) {
  need(isObj(s), 'немає даних');
  need(isObj(s.days), 'дні');
  need(Array.isArray(s.months) && s.months.length === 12 && s.months.every(isObj), 'має бути 12 місяців');
  const out = {
    hint: s.hint !== false,
    daily: items(s.daily, 'справи дня', x => ({ text: str(x.text, 'справи дня') })),
    easy: items(s.easy, 'легкий день', x => ({ text: str(x.text, 'легкий день') })),
    days: Object.fromEntries(Object.entries(s.days).map(([k, d]) => {
      need(isObj(d) && isObj(d.done), 'дні');
      return [date(k), { easy: !!d.easy, full: !!d.full, note: str(d.note, 'нотатка дня'), done: Object.fromEntries(Object.entries(d.done).map(([id, v]) => [id, !!v])) }];
    })),
    entries: items(s.entries, 'календар', x => {
      need(str(x.time, 'час запису') === '' || /^([01]\d|2[0-3]):[0-5]\d$/.test(x.time), 'час запису');
      return { date: date(x.date), title: str(x.title, 'календар'), time: x.time, cat: known(CATS, x.cat, 'категорія запису'), note: str(x.note, 'календар'), done: !!x.done };
    }),
    months: s.months.map(m => ({ focus: str(m.focus, 'місяці'), goal: str(m.goal, 'місяці'), steps: steps(m.steps, 'кроки місяця') })),
    boards: items(s.boards, 'дошки', b => {
      const notes = items(b.notes, 'нотатки дошки', n => ({ x: num(n.x, 'дошки'), y: num(n.y, 'дошки'), text: str(n.text, 'дошки'), color: known(COLORS, n.color, 'колір нотатки') }));
      const ids = new Set(notes.map(n => n.id));
      need(Array.isArray(b.links) && b.links.every(l => Array.isArray(l) && l.length === 2 && l.every(id => ids.has(id))), 'лінії дошки');
      return { name: str(b.name, 'дошки'), notes, links: b.links.map(l => [...l]) };
    }),
    dashes: items(s.dashes, 'дашборди', d => ({
      name: str(d.name, 'дашборди'),
      widgets: items(d.widgets, 'блоки дашборда', w => {
        const type = known(WIDGETS, w.type, 'тип блока');
        const base = { type, title: str(w.title, 'блоки дашборда') };
        if (type === 'number') return { ...base, target: num(w.target, 'ціль'), logs: items(w.logs, 'записи числа', l => ({ date: date(l.date), value: num(l.value, 'записи числа') })) };
        if (type === 'list') return { ...base, items: steps(w.items, 'список') };
        if (type === 'note') return { ...base, text: str(w.text, 'нотатка') };
        return base;
      }),
    })),
  };
  need(out.boards.length && out.dashes.length, 'має бути хоча б одна дошка і один дашборд');
  return out;
}
export const toBackup = state => JSON.stringify({ app: 'plan-2027', state }, null, 1);
export function parseBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('Це не файл JSON.'); }
  if (data?.app !== 'plan-2027') throw new Error('Це не файл копії цього сайту.');
  return cleanState(data.state);
}
