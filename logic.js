// Чиста логіка (без DOM), щоб перевіряти через node.
import { seed } from './seed.js';
export const YEAR = 2027;
export const MONTHS = ['Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень', 'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'];
export const COLORS = { yellow: 'Жовтий', blue: 'Блакитний', green: 'Зелений', orange: 'Помаранчевий', pink: 'Рожевий', violet: 'Бузковий', grey: 'Сірий' };
// категорія: [назва, колір]
export const CATS = { edit: ['Монтаж', 'blue'], study: ['Навчання', 'yellow'], craft: ['Крафт', 'orange'], event: ['Подія', 'pink'], rest: ['Відпочинок', 'green'], body: ['Здоровʼя', 'violet'], other: ['Інше', 'grey'] };
export const WIDGETS = { month: 'Прогрес місяця', days: 'Дні цього місяця', next: 'Найближчі записи', time: 'Час за тиждень', review: 'Підсумки тижнів', number: 'Число з ціллю', list: 'Список', note: 'Нотатка' };

export const REPEATS = { '': 'Не повторювати', day: 'Щодня', work: 'Пн–Пт', week: 'Щотижня', month: 'Щомісяця' };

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
  const d = state.days[date], list = activeList(state, date).filter(x => !d?.at?.[x.id]?.skip);
  return list.length > 0 && list.every(x => d?.done[x.id]);
}
export function monthDays(days, ym) {
  const list = Object.entries(days).filter(([d]) => d.startsWith(ym)).map(([, x]) => x);
  return { full: list.filter(x => x.full).length, some: list.filter(x => !x.full && Object.values(x.done).some(Boolean)).length };
}
export const byTime = (a, b) => (a.date + a.time).localeCompare(b.date + b.time);
export function upcoming(state, date, n = 5) {
  const once = state.entries.filter(e => !e.repeat && e.date >= date && !e.done);
  // від кожного повтору лише найближчий раз; довше року вперед не шукаємо
  const again = state.entries.filter(e => e.repeat).map(e => {
    for (let i = 0; i < 366; i++) { const o = occurrences(state, addDays(date, i)).find(o => o.ref === e); if (o && !o.done) return o; }
  }).filter(Boolean);
  return [...once, ...again].sort(byTime).slice(0, n);
}
export const latest = logs => [...logs].sort((a, b) => a.date.localeCompare(b.date)).at(-1);

// ---- графік: усе, що стоїть на дні, в одному вигляді
export const addDays = (date, n) => { const d = parse(date); d.setDate(d.getDate() + n); return iso(d); };
export const monday = date => addDays(date, -((parse(date).getDay() + 6) % 7));
export const mins = t => +t.slice(0, 2) * 60 + +t.slice(3);
export const hhmm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const newDay = () => ({ easy: false, full: false, note: '', done: {}, at: {} });
const dayOf = (state, date) => (state.days[date] ||= newDay());
export function repeatsOn(e, date) {
  if (!e.repeat || date < e.date) return false;
  const wd = parse(date).getDay();
  return e.repeat === 'day' || (e.repeat === 'work' && wd > 0 && wd < 6) || (e.repeat === 'week' && wd === parse(e.date).getDay()) || (e.repeat === 'month' && date.slice(8) === e.date.slice(8));
}
// kind: entry (разовий запис), repeat (повтор), daily і easy (справи дня). time '' = того дня, але без години
export function occurrences(state, date) {
  const d = state.days[date], one = (kind, x) => ({ kind, id: x.id, ref: x, date, title: kind === 'daily' || kind === 'easy' ? x.text : x.title, time: x.time || '', dur: x.dur || 60, cat: x.cat || 'other', note: x.note || '', done: kind === 'entry' ? x.done : !!d?.done[x.id] });
  const regular = [...activeList(state, date).map(x => one(d?.easy ? 'easy' : 'daily', x)), ...state.entries.filter(e => repeatsOn(e, date)).map(e => one('repeat', e))]
    .filter(o => !d?.at[o.id]?.skip).map(o => ({ ...o, ...d?.at[o.id] })); // зміна лише на цей день
  return [...regular, ...state.entries.filter(e => !e.repeat && e.date === date).map(e => one('entry', e))].sort((a, b) => (a.time || '~').localeCompare(b.time || '~'));
}
export const later = state => state.entries.filter(e => !e.date).map(e => ({ kind: 'entry', id: e.id, ref: e, date: '', title: e.title, time: '', dur: e.dur, cat: e.cat, note: e.note, done: e.done }));
// чи день повний, записується одразу: пізніша зміна списку справ минулого не перерахує
const count = (state, date) => { state.days[date].full = isFull(state, date); };
export function setDone(state, o, v) {
  if (o.kind === 'entry') o.ref.done = v;
  else { dayOf(state, o.date).done[o.id] = v; count(state, o.date); }
}
export const skip = (state, o) => { dayOf(state, o.date).at[o.id] = { skip: true }; count(state, o.date); };
// переставити: щоденне й повторне зсувається лише на цей день; на інший день іде копія, решта днів не міняються
export function place(state, o, { date = o.date, time = o.time, dur = o.dur }) {
  if (!date) time = '';
  if (o.kind === 'entry') return void Object.assign(o.ref, { date, time, dur });
  const day = dayOf(state, o.date);
  if (date === o.date) { day.at[o.id] = { time, dur }; return; }
  skip(state, o);
  state.entries.push({ id: uid(), date, title: o.title, time, dur, cat: o.cat, note: o.note, repeat: '', done: o.done });
}
// блоки, що перетинаються в часі, стають поруч: id -> [колонка, скільки колонок]
export function lanes(list) {
  const out = {}; let group = [], end = -1;
  const close = () => { const n = Math.max(0, ...group.map(g => g[1])) + 1; for (const [id, lane] of group) out[id] = [lane, n]; group = []; };
  const ends = [];
  for (const o of list.filter(o => o.time).sort((a, b) => mins(a.time) - mins(b.time) || b.dur - a.dur)) {
    const from = mins(o.time), to = from + Math.max(o.dur, 15);
    if (from >= end) { close(); ends.length = 0; end = -1; }
    let lane = ends.findIndex(e => e <= from); if (lane < 0) lane = ends.length;
    ends[lane] = to; end = Math.max(end, to); group.push([o.id, lane]);
  }
  close(); return out;
}
// хвилини за тиждень по категоріях: [заплановано, зроблено]
export function weekTime(state, date) {
  const out = {}, start = monday(date);
  for (let i = 0; i < 7; i++) for (const o of occurrences(state, addDays(start, i))) if (o.time) { const t = (out[o.cat] ||= [0, 0]); t[0] += o.dur; if (o.done) t[1] += o.dur; }
  return out;
}

// скільки дня вже зайнято, %: накладені справи рахуються один раз, справи без години теж займають час
// shortcut: день завжди 7:00–23:30, зробити налаштування, якщо режим зміниться
const AWAKE = 990;
export const FULL_ENOUGH = 70;
export function dayLoad(list) {
  let sum = 0, end = 0;
  for (const o of list.filter(o => o.time).sort((a, b) => mins(a.time) - mins(b.time))) {
    const from = Math.max(mins(o.time), end), to = mins(o.time) + o.dur;
    if (to > from) { sum += to - from; end = to; }
  }
  for (const o of list) if (!o.time) sum += o.dur;
  return { min: sum, part: Math.round(sum / AWAKE * 100), left: Math.round(AWAKE * FULL_ENOUGH / 100) - sum };
}

// ---- монтаж етапами: один етап на один день, замість звичайного монтажу того дня
export const STAGES = ['Чорнова нарізка', 'Структура', 'Музика', 'Основний монтаж', 'Колір', 'Звук'];
export const editSlot = state => { const { time, dur } = state.daily.find(x => x.cat === 'edit') || { time: '10:00', dur: 120 }; return { time, dur }; };
export function addStages(state, { title, date, time, dur }) {
  for (const stage of STAGES) {
    // день, де вже стоїть разовий монтаж, лишається йому
    while (date && state.entries.some(e => !e.repeat && e.date === date && e.cat === 'edit')) date = addDays(date, 1);
    if (date) for (const o of occurrences(state, date)) if (o.kind !== 'entry' && o.cat === 'edit' && !o.done) skip(state, o);
    state.entries.push({ id: uid(), date, title: `${stage}: ${title}`, time: date && time, dur, cat: 'edit', note: '', repeat: '', done: false });
  }
}

// ---- «Форма» на цьому ж домені: тренування зроблене, якщо записані всі основні вправи дня
// shortcut: набір вправ переписано з forma/logic.js, оновити тут, якщо там зміниться DAYS
const FORMA = { 1: ['push', 'triceps', 'pike', 'core'], 2: ['squat', 'bridge', 'birddog', 'plank'], 3: ['back', 'birddog', 'core'], 4: ['row', 'curl', 'back', 'plank'], 5: ['push', 'squat', 'row', 'bridge'] };
export function formaDone(raw, date) {
  try { const e = JSON.parse(raw), need = FORMA[parse(date).getDay()]; return !!need && need.every(id => e[`logs/${date}/${id}`]?.[0]); } catch { return false; }
}
// відмічає тренування за останній тиждень; зняту вручну галочку не повертає
export function tickForma(state, raw, date) {
  let hit = false;
  for (let i = 0; raw && i < 7; i++) {
    const d = addDays(date, -i), list = occurrences(state, d).filter(o => o.kind !== 'entry' && isForma(o.title) && state.days[d]?.done[o.id] === undefined);
    if (list.length && formaDone(raw, d)) { for (const o of list) setDone(state, o, true); hit = true; }
  }
  return hit;
}
export const isForma = text => /\/forma\/?(\s|$)/.test(text);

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
  need(list.every(x => /^[a-z0-9][\w-]{0,60}$/i.test(str(x.id, what))), what + ', неправильний id');
  const ids = new Set(list.map(x => x.id));
  need(ids.size === list.length, what + ', однакові id');
  return list.map(x => ({ id: x.id, ...fn(x) }));
}
const steps = (list, what) => items(list, what, x => ({ text: str(x.text, what), done: !!x.done }));

const time = x => { need(x === '' || (typeof x === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(x)), 'час запису'); return x; };
const dur = x => { need(Number.isInteger(x) && x >= 5 && x <= 1440, 'тривалість'); return x; };
// ?? : у копіях, збережених до появи графіка, цих полів ще нема
const slot = x => ({ time: time(x.time ?? ''), dur: dur(x.dur ?? 60), cat: known(CATS, x.cat ?? 'other', 'категорія запису') });

// план із першої версії сайту не мав годин і нових блоків. Незмінене отримує їх із початкового плану,
// інакше злиття прийняло б їхню відсутність за правку і стерло б години на інших пристроях
export function upgrade(s) {
  if (!isObj(s) || s.reviews) return s;
  const base = seed(), dash = base.dashes[0];
  const fill = k => Array.isArray(s[k]) ? s[k].map(x => ({ ...base[k].find(b => b.id === x?.id && b.text === x.text), ...x })) : s[k];
  return { ...s, daily: fill('daily'), easy: fill('easy'), reviews: {},
    dashes: Array.isArray(s.dashes) ? s.dashes.map(d => d?.id === dash.id && Array.isArray(d.widgets) ? { ...d, widgets: [...d.widgets, ...dash.widgets.filter(w => w.type === 'time' || w.type === 'review')] } : d) : s.dashes };
}
export function cleanState(s) {
  need(isObj(s), 'немає даних');
  need(isObj(s.days), 'дні');
  need(Array.isArray(s.months) && s.months.length === 12 && s.months.every(isObj), 'має бути 12 місяців');
  const out = {
    hint: s.hint !== false,
    daily: items(s.daily, 'справи дня', x => ({ text: str(x.text, 'справи дня'), ...slot(x) })),
    easy: items(s.easy, 'легкий день', x => ({ text: str(x.text, 'легкий день'), ...slot(x) })),
    days: Object.fromEntries(Object.entries(s.days).map(([k, d]) => {
      need(isObj(d) && isObj(d.done), 'дні');
      return [date(k), { easy: !!d.easy, full: !!d.full, note: str(d.note, 'нотатка дня'), done: Object.fromEntries(Object.entries(d.done).map(([id, v]) => [id, !!v])),
        at: Object.fromEntries(Object.entries(d.at ?? {}).map(([id, a]) => { need(isObj(a), 'дні'); return [id, a.skip ? { skip: true } : { time: time(a.time), dur: dur(a.dur) }]; })) }];
    })),
    entries: items(s.entries, 'календар', x => {
      const repeat = known(REPEATS, x.repeat ?? '', 'повтор');
      return { date: x.date === '' && !repeat ? '' : date(x.date), title: str(x.title, 'календар'), ...slot(x), note: str(x.note, 'календар'), repeat, done: !!x.done };
    }),
    months: s.months.map(m => ({ focus: str(m.focus, 'місяці'), goal: str(m.goal, 'місяці'), steps: steps(m.steps, 'кроки місяця') })),
    boards: items(s.boards, 'дошки', b => {
      const notes = items(b.notes, 'нотатки дошки', n => ({ x: num(n.x, 'дошки'), y: num(n.y, 'дошки'), text: str(n.text, 'дошки'), color: known(COLORS, n.color, 'колір нотатки'), ...(n.photo && { photo: true }) }));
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
  out.reviews = Object.fromEntries(Object.entries(isObj(s.reviews) ? s.reviews : {}).map(([k, x]) => { need(isObj(x), 'підсумки'); return [date(k), { good: str(x.good, 'підсумки'), hard: str(x.hard, 'підсумки'), next: str(x.next, 'підсумки') }]; }));
  need(out.boards.length && out.dashes.length, 'має бути хоча б одна дошка і один дашборд');
  return out;
}
export const toBackup = (state, photos = {}) => JSON.stringify({ app: 'plan-2027', state, photos }, null, 1);
export const isPhoto = x => typeof x === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(x);
export function parseBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('Це не файл JSON.'); }
  if (data?.app !== 'plan-2027') throw new Error('Це не файл копії цього сайту.');
  return { state: cleanState(upgrade(data.state)), photos: Object.fromEntries(Object.entries(isObj(data.photos) ? data.photos : {}).filter(([, v]) => isPhoto(v))) };
}
