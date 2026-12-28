import { YEAR, MONTHS, CATS, REPEATS, WIDGETS, today, parse, uid, isDate, monthGrid, shiftMonth, monthIndex, clampMonth, yearPos, progress, isFull, monthDays, upcoming, occurrences, setDone, place, latest, move, parseBackup } from './logic.js';
import { monday, addDays, weekTime, tickForma } from './logic.js';
import { cloud, photos, putPhoto, startCloud, syncNow, turnOn, turnOff, join } from './cloud.js';
import { toIcs } from './ics.js';
import { state, problem, brokenRaw, exportAll, replaceAll, resetAll, onOtherTab } from './store.js';
import { h, btn, row, pencil, pen, persist, onCommit, commit, linked, openForm, adder, tick, checklist, switcher } from './ui.js';
import { boardView } from './board.js';
import { scheduleView } from './schedule.js';
import { addEntry, editOcc } from './entries.js';

const app = document.getElementById('app');
const fmt = (s, o = { weekday: 'long', day: 'numeric', month: 'long' }) => parse(s).toLocaleDateString('uk-UA', o);
const short = s => fmt(s, { day: 'numeric', month: 'short' });
const h1 = text => h('h1', { tabIndex: -1 }, text);

let tab = 'today';
let day = today();
let ym = day.slice(0, 7), picked = day; // календар: місяць і вибраний день
let dash;
const wide = matchMedia('(min-width:900px)').matches;
const openMonths = new Set(wide ? MONTHS.keys() : [clampMonth(monthIndex(day))]);

function render() {
  const y = scrollY, k = app.contains(document.activeElement) && document.activeElement.dataset.k;
  day = today();
  const [, view, more] = VIEWS[tab];
  document.body.className = 'v-' + tab;
  app.replaceChildren(...[!more && state.hint && hint(), view()].flat(2).filter(Boolean));
  document.getElementById('nav').replaceChildren(...Object.entries(VIEWS).filter(([, v]) => !v[2]).map(([id, [name]]) => {
    const b = btn(name, () => go(id));
    if (id === tab) b.setAttribute('aria-current', 'page');
    return b;
  }));
  document.getElementById('data').toggleAttribute('aria-current', tab === 'data');
  scrollTo(0, y);
  if (k) app.querySelector(`[data-k="${CSS.escape(k)}"]`)?.focus({ preventScroll: true });
}
function go(id) {
  tab = id; render(); scrollTo(0, 0);
  if (!document.activeElement || document.activeElement === document.body) app.querySelector('h1')?.focus({ preventScroll: true });
}

const hint = () => h('p', { className: 'hint' }, pencil(), h('span', {}, 'Олівець стоїть біля всього, що можна змінити під себе.'), btn('Зрозуміло', () => { state.hint = false; commit(); }, 'quiet'));
const bar = (part, label) => h('span', { className: 'bar', role: 'img', 'aria-label': label }, h('i', { style: `width:${Math.round(Math.min(1, Math.max(0, part)) * 100)}%` }));

// рік як монтажна стрічка: кліпи-місяці, нижче записи календаря, повзунок на сьогодні
function timeline() {
  const now = monthIndex(day);
  return h('div', { className: 'reel' },
    h('div', { className: 'clips' }, MONTHS.map((name, i) => {
      const p = progress(state.months[i].steps);
      return h('button', { type: 'button', 'aria-label': `${name}: ${p.done} з ${p.total}`, title: state.months[i].focus, className: i === now ? 'now' : '', 'data-k': 'reel' + i,
        onclick: () => { openMonths.add(i); go('year'); const el = document.getElementById('m' + i); el.scrollIntoView({ block: 'start' }); el.querySelector('summary').focus({ preventScroll: true }); } },
      h('i', { style: `width:${p.part * 100}%` }), h('span', {}, name.slice(0, 3)));
    })),
    h('div', { className: 'track', 'aria-hidden': 'true' }, state.entries.filter(e => +e.date.slice(0, 4) === YEAR).map(e => h('i', { className: 'c-' + CATS[e.cat][1], style: `left:${yearPos(e.date) * 100}%` }))),
    h('div', { className: 'head', 'aria-hidden': 'true', style: `left:${yearPos(day) * 100}%` }));
}

// ---- записи календаря
const showDay = v => { if (tab === 'cal' && v.date) { picked = v.date; ym = v.date.slice(0, 7); } };
const calList = date => occurrences(state, date).filter(o => o.kind === 'entry' || o.kind === 'repeat');
function dayEntries(date) {
  const list = calList(date);
  return [
    list.length ? h('ul', { className: 'entries' }, list.map(o => h('li', { className: 'c-' + CATS[o.cat][1] },
      h('div', {}, tick('te' + o.id, o.title, o.done, v => setDone(state, o, v)), h('small', {}, [o.time && `${o.time}, ${o.dur} хв`, CATS[o.cat][0], o.kind === 'repeat' && REPEATS[o.ref.repeat].toLowerCase()].filter(Boolean).join(' · ')), o.note && h('p', {}, linked(o.note))),
      pen(o.title, 'e' + o.id, () => editOcc(o, 'e' + o.id))))) : h('p', { className: 'mute' }, 'Записів нема.'),
    h('button', { type: 'button', textContent: '+ запис', 'data-k': 'e-add', onclick: () => addEntry({ date, done: showDay }) }),
  ];
}

// ---- підсумок тижня
const ASK = [['good', 'Що вийшло?'], ['hard', 'Що заважало?'], ['next', 'Що одне робимо наступного тижня?']];
const emptyReview = { good: '', hard: '', next: '' };
const weekName = m => `${short(m)} – ${short(addDays(m, 6))}`;
const reviewForm = () => h('section', {}, h('h2', {}, 'Підсумок тижня'), h('p', { className: 'mute' }, 'Можна по кілька слів. Пропустити теж можна.'),
  ASK.map(([k, q]) => { const el = h('textarea', { rows: 2, value: state.reviews[monday(day)]?.[k] || '', oninput: () => { (state.reviews[monday(day)] ||= { ...emptyReview })[k] = el.value; persist(); } }); return h('label', { className: 'field' }, h('span', {}, q), el); }),
  btn('Зберегти копію', backup));
function weekFocus() {
  const next = state.reviews[addDays(monday(day), -7)]?.next;
  return next && h('p', { className: 'focus' }, h('b', {}, 'Цього тижня: '), next);
}
const editReview = m => openForm({ title: 'Тиждень ' + weekName(m), k: 'r' + m, value: state.reviews[m] || emptyReview, fields: ASK.map(([k, q]) => [k, q, 'textarea']), save: v => { state.reviews[m] = v; }, del: state.reviews[m] && (() => { delete state.reviews[m]; }) });

// ---- Календар
function calView() {
  const [y, m] = [+ym.slice(0, 4), +ym.slice(5) - 1];
  const cells = monthGrid(y, m).map(date => {
    const list = calList(date);
    return h('div', { className: ['cell', !date.startsWith(ym) && 'out', date === day && 'now', date === picked && 'on'].filter(Boolean).join(' '),
      ondragover: e => { if (e.dataTransfer.types.includes('text/entry')) e.preventDefault(); },
      ondrop: e => {
        e.preventDefault();
        const [from, id] = e.dataTransfer.getData('text/entry').split('/');
        const o = isDate(from) && from !== date && calList(from).find(o => o.id === id);
        if (o) { place(state, o, { date }); picked = date; commit(); }
      } },
    h('button', { type: 'button', textContent: +date.slice(8), 'aria-label': `${fmt(date)}, записів: ${list.length}`, 'aria-pressed': date === picked, 'data-k': 'd' + date, onclick: () => { picked = date; render(); } }),
    list.slice(0, 3).map(e => h('span', { className: `chip c-${CATS[e.cat][1]}${e.done ? ' done' : ''}`, 'aria-hidden': 'true', draggable: true, textContent: e.title, title: e.title,
      ondragstart: ev => ev.dataTransfer.setData('text/entry', `${date}/${e.id}`), onclick: () => { picked = date; render(); } })),
    list.length > 3 && h('small', { 'aria-hidden': 'true' }, '+' + (list.length - 3)));
  });
  const step = n => () => { ym = shiftMonth(ym, n); render(); };
  return [
    h('div', { className: 'sec' }, h1(fmt(ym + '-01', { month: 'long', year: 'numeric' }).replace(/\s*р\.$/, '')),
      row(h('button', { type: 'button', textContent: '←', 'aria-label': 'Попередній місяць', 'data-k': 'prev', onclick: step(-1) }), btn('Сьогодні', () => { picked = day; ym = day.slice(0, 7); render(); }), h('button', { type: 'button', textContent: '→', 'aria-label': 'Наступний місяць', 'data-k': 'next', onclick: step(1) }))),
    h('div', { className: 'cols cal' },
      h('div', { className: 'grid' }, ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'].map(x => h('b', { 'aria-hidden': 'true' }, x)), cells),
      h('section', {}, h('h2', {}, fmt(picked)), dayEntries(picked))),
  ];
}

// ---- Рік
function yearView() {
  const now = monthIndex(day);
  return [
    h1('Рік ' + YEAR), timeline(),
    h('div', { className: 'months' }, state.months.map((m, i) => {
      const p = progress(m.steps);
      const box = h('details', { id: 'm' + i, open: openMonths.has(i), className: i === now ? 'now' : '', ontoggle: () => { openMonths[box.open ? 'add' : 'delete'](i); } },
        h('summary', { 'data-k': 'sum' + i }, h('span', { className: 'no', 'aria-hidden': 'true' }, String(i + 1).padStart(2, '0')),
          h('span', { className: 'name' }, h('b', {}, MONTHS[i]), i === now && h('em', {}, 'зараз'), h('span', {}, m.focus)), h('small', {}, `${p.done} з ${p.total}`), bar(p.part, `Зроблено ${p.done} з ${p.total}`)),
        h('div', { className: 'goal' }, h('p', {}, h('small', {}, 'Готово, коли'), m.goal), pen(`${MONTHS[i]}, фокус і мета`, 'm' + i, () => openForm({
          title: MONTHS[i], k: 'm' + i, fields: [['focus', 'Фокус місяця', 'text', { required: true }], ['goal', 'Готово, коли…', 'text', { required: true }]], value: m, save: v => Object.assign(m, v) }))),
        checklist(m.steps, 'add-m' + i, { add: 'Новий крок' }));
      return box;
    })),
  ];
}

// ---- Дашборд
const widgetBody = {
  month: () => {
    const i = clampMonth(monthIndex(day)), p = progress(state.months[i].steps);
    return [h('p', { className: 'big' }, String(p.done), h('small', {}, ` з ${p.total}`)), bar(p.part, `Зроблено ${p.done} з ${p.total}`), h('p', {}, `${MONTHS[i]}: ${state.months[i].focus}`)];
  },
  days: () => {
    const { full, some } = monthDays(state.days, day.slice(0, 7));
    return [h('p', { className: 'big' }, String(full), h('small', {}, ' · повні дні')), h('p', { className: 'mute' }, `Ще днів, коли щось зроблено: ${some}. Легкі дні теж тут.`)];
  },
  next: () => {
    const list = upcoming(state, day);
    return list.length ? h('ul', { className: 'next' }, list.map(e => h('li', {}, h('button', { type: 'button', className: 'quiet', onclick: () => { picked = e.date; ym = e.date.slice(0, 7); go('cal'); } }, h('i', { className: 'dot c-' + CATS[e.cat][1] }), h('b', {}, short(e.date)), ' ', e.title)))) : h('p', { className: 'mute' }, 'Попереду записів нема.');
  },
  time: () => {
    const all = Object.entries(weekTime(state, day)).sort((a, b) => b[1][0] - a[1][0]), top = all[0]?.[1][0], hrs = m => (m / 60).toLocaleString('uk-UA', { maximumFractionDigits: 1 });
    return all.length ? [h('p', { className: 'mute' }, 'Годин зроблено із запланованих'), h('ul', { className: 'hours' }, all.map(([cat, [plan, done]]) => h('li', { className: 'c-' + CATS[cat][1] }, h('span', {}, CATS[cat][0]), h('small', {}, `${hrs(done)} з ${hrs(plan)}`),
      h('span', { className: 'span', 'aria-hidden': 'true', style: `width:${plan / top * 100}%` }, h('i', { style: `width:${done / plan * 100}%` })))))] : h('p', { className: 'mute' }, 'Цього тижня ще нічого не стоїть на годинах.');
  },
  review: () => {
    const now = monday(day), list = Object.keys(state.reviews).filter(m => m !== now).sort().reverse();
    const one = m => h('li', {}, h('div', {}, h('b', {}, weekName(m)), ASK.map(([k, q]) => state.reviews[m][k] && h('p', {}, h('small', {}, q + ' '), state.reviews[m][k]))), pen(weekName(m), 'r' + m, () => editReview(m)));
    return [state.reviews[now] ? h('ul', { className: 'reviews' }, one(now)) : h('button', { type: 'button', textContent: 'Записати цей тиждень', 'data-k': 'r' + now, onclick: () => editReview(now) }),
      list.length > 0 && h('details', { className: 'logs' }, h('summary', {}, `Минулі тижні: ${list.length}`), h('ul', { className: 'reviews' }, list.map(one)))];
  },
  number: w => {
    const now = latest(w.logs)?.value ?? 0;
    const logs = [...w.logs].sort((a, b) => b.date.localeCompare(a.date));
    return [h('p', { className: 'big' }, now.toLocaleString('uk-UA'), w.target > 0 && h('small', {}, ` з ${w.target.toLocaleString('uk-UA')}`)),
      w.target > 0 && bar(now / w.target, `${now} з ${w.target}`),
      adder('add-w' + w.id, 'Скільки зараз', v => w.logs.push({ id: uid(), date: day, value: +v }), { type: 'number', step: 'any', inputMode: 'decimal' }),
      logs.length > 0 && h('details', { className: 'logs' }, h('summary', {}, `Записи: ${logs.length}`), h('ul', {}, logs.map(l => h('li', {}, `${short(l.date)}: ${l.value.toLocaleString('uk-UA')}`, pen(`запис ${short(l.date)}`, 'l' + l.id, () => openForm({
        title: 'Змінити запис', k: 'l' + l.id, fields: [['value', 'Число', 'number', { required: true }], ['date', 'Дата', 'date', { required: true }]], value: l, save: v => Object.assign(l, v), del: () => w.logs.splice(w.logs.indexOf(l), 1) }))))))];
  },
  list: w => checklist(w.items, 'add-w' + w.id, { add: 'Новий пункт' }),
  note: w => {
    const el = h('textarea', { rows: 4, value: w.text, 'aria-label': w.title, oninput: () => { w.text = el.value; persist(); } });
    return el;
  },
};
const editWidget = (d, w) => openForm({
  title: 'Змінити блок', k: 'w' + w.id, value: w, fields: [['title', 'Назва', 'text', { required: true }], ...(w.type === 'number' ? [['target', 'Ціль (0, якщо без цілі)', 'number']] : [])],
  save: v => Object.assign(w, v), del: () => d.widgets.splice(d.widgets.indexOf(w), 1), moveBy: by => move(d.widgets, w, by) });
function dashView() {
  const d = state.dashes.find(x => x.id === dash) || state.dashes[0];
  const add = () => openForm({ title: 'Новий блок', k: 'w-add', value: { type: 'number' }, fields: [['type', 'Що показувати', 'select', { options: WIDGETS }], ['title', 'Назва (можна пізніше)']], save: v => {
    const w = { id: uid(), type: v.type, title: v.title || WIDGETS[v.type], ...{ number: { target: 0, logs: [] }, list: { items: [] }, note: { text: '' } }[v.type] };
    d.widgets.push(w);
    if (w.type === 'number') setTimeout(() => editWidget(d, w)); // одразу спитати ціль
  } });
  return [
    h1('Дашборд'),
    h('div', { className: 'row tools' }, switcher(state.dashes, d, id => { dash = id; }, { one: 'дашборд', make: name => ({ id: uid(), name, widgets: [] }) })),
    d.widgets.length ? h('div', { className: 'widgets' }, d.widgets.map(w => h('section', { className: 'w-' + w.type }, h('div', { className: 'sec' }, h('h2', {}, w.title), pen(w.title, 'w' + w.id, () => editWidget(d, w))), widgetBody[w.type](w))))
      : h('p', { className: 'mute' }, 'Тут порожньо. Додай перший блок: число, список, нотатку або прогрес місяця.'),
    h('button', { type: 'button', className: 'p', textContent: '+ блок', 'data-k': 'w-add', onclick: add }),
  ];
}

// ---- Дані
function download(text, name, type = 'application/json') {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function backup() {
  const ids = new Set(state.boards.flatMap(b => b.notes).filter(n => n.photo).map(n => n.id));
  download(exportAll(Object.fromEntries([...photos].filter(([id]) => ids.has(id)))), `plan-2027-${day}.json`);
}
const clock = t => new Date(t).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
let note = '';
function syncSection() {
  const act = async (fn, wait) => { note = wait; render(); try { await fn(); note = ''; } catch (e) { note = `Не вийшло: ${e.message}.`; } render(); };
  const say = h('p', { role: 'status' }, note || (cloud.error ? `Синхронізація зупинилась: ${cloud.error}.` : cloud.on ? (cloud.at ? `Працює. Останній раз о ${clock(cloud.at)}.` : 'Зʼєднуюсь…') : ''));
  if (cloud.on) return [h('p', {}, 'План на твоїх пристроях однаковий. У сховищі він зашифрований.'), say, row(btn('Оновити зараз', () => syncNow()), btn('Вимкнути тут', () => { turnOff(); note = ''; render(); }, 'quiet'))];
  if (cloud.ready) return [h('p', {}, '«Форма» на цьому пристрої вже підключена, тож ключ і пароль не потрібні. План ляже зашифрованим файлом у те саме приватне сховище на GitHub.'), say, btn('Увімкнути синхронізацію', () => act(turnOn, 'Зʼєднуюсь…'), 'p')];
  const code = h('input', { autocomplete: 'off', autocapitalize: 'none', spellcheck: false, required: true }), pass = h('input', { type: 'password', autocomplete: 'off', required: true });
  return [h('p', {}, 'Найпростіше: підключи в цьому ж браузері «Форму» (вкладка «Дані»), потім онови цю сторінку.'), h('a', { href: '../forma/', className: 'link' }, 'Відкрити «Форму»'), say,
    h('details', { className: 'logs', open: !!note }, h('summary', {}, 'Підключити кодом'), h('p', { className: 'mute' }, 'Код бери на підключеному пристрої: «Форма» → «Дані» → «Камера не працює» → «Скопіювати код».'),
      h('form', { onsubmit: e => { e.preventDefault(); act(() => join(code.value, pass.value.trim()), 'Підключаю, це кілька секунд…'); } }, h('label', { className: 'field' }, h('span', {}, 'Код'), code), h('label', { className: 'field' }, h('span', {}, 'Пароль від синхронізації «Форми»'), pass), h('button', { className: 'p', textContent: 'Підключити' })))];
}
function icsSection() {
  const before = h('select', {}, [[5, 'за 5 хвилин'], [10, 'за 10 хвилин'], [30, 'за 30 хвилин'], [60, 'за годину']].map(([v, t]) => h('option', { value: v, textContent: t, selected: v === 10 })));
  const daily = h('input', { type: 'checkbox', role: 'switch', checked: true }), said = h('p', { role: 'status' });
  const save = async () => {
    const { text, count } = toIcs(state, day, { before: +before.value, daily: daily.checked }), name = 'plan-2027.ics';
    const file = new File([text], name, { type: 'text/calendar' });
    said.textContent = `У файлі справ і записів: ${count}.`;
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    download(text, name, 'text/calendar');
  };
  return [h('p', {}, 'Сам сайт нагадати не може, коли він закритий. Тому нагадує календар телефона: збережи файл і додай його туди.'),
    h('label', { className: 'field' }, h('span', {}, 'Нагадати'), before), h('label', { className: 'switch' }, daily, 'Додати й щоденні справи'), btn('Зберегти файл для календаря', save, 'p'), said,
    h('details', { className: 'logs' }, h('summary', {}, 'Як додати'), h('p', {}, 'iPhone: відкрий файл і натисни «Додати все».'), h('p', {}, 'Google Календар: на компʼютері відкрий calendar.google.com, «Налаштування», «Імпорт та експорт». Події зʼявляться і в телефоні.'), h('p', {}, 'Зміни в плані самі туди не переходять. Зроби для плану окремий календар: перед новим файлом його легко видалити й не матимеш подвійних подій.'))];
}
const everywhere = () => (cloud.on ? ' Синхронізація ввімкнена, тож це зміниться на всіх пристроях.' : '');
function dataView() {
  const said = h('p', { role: 'status' });
  const attempt = (fn, ok) => {
    try { fn(); document.getElementById('warn').hidden = true; render(); app.querySelector('[role=status]').textContent = ok; }
    catch (e) { said.textContent = e.name === 'QuotaExceededError' ? 'Не вдалося: у браузері мало місця. Старі дані на місці.' : 'Не вдалося. ' + e.message; }
  };
  const file = h('input', { type: 'file', accept: '.json,application/json', onchange: async () => {
    const f = file.files[0];
    if (!f) return;
    let next;
    try { next = parseBackup(await f.text()); } catch (e) { said.textContent = e.message + ' Твої дані не змінено.'; file.value = ''; return; }
    file.value = '';
    if (confirm(`Замінити все, що зараз на сайті, даними з файлу «${f.name}»? Записів календаря: ${next.state.entries.length}, дощок: ${next.state.boards.length}, дашбордів: ${next.state.dashes.length}.${everywhere()}`)) {
      attempt(() => replaceAll(next.state), 'Відновлено з копії.');
      try { for (const [id, url] of Object.entries(next.photos)) await putPhoto(id, url); } catch { document.querySelector('#app [role=status]').textContent = 'План відновлено, але не всі фото вмістилися в памʼять браузера.'; }
    }
  } });
  return [
    h1('Дані'), said,
    h('section', {}, h('h2', {}, 'Телефон і компʼютер'), syncSection()),
    h('section', {}, h('h2', {}, 'Нагадування'), icsSection()),
    h('section', {}, h('h2', {}, 'Резервна копія'), h('p', {}, 'Файл з усім планом і фото, без шифрування. Нікому його не надсилай.' + (cloud.on ? '' : ' Без синхронізації план є лише в цьому браузері, тому час від часу зберігай копію.')),
      btn('Зберегти копію', backup, 'p'),
      brokenRaw() && btn('Завантажити непрочитані дані', () => download(brokenRaw(), 'plan-2027-broken.json'))),
    h('section', {}, h('h2', {}, 'Відновити з копії'), h('label', { className: 'field' }, h('span', {}, 'Вибери файл .json. Перед заміною сайт перепитає.'), file)),
    h('section', {}, h('h2', {}, 'Почати спочатку'), h('p', {}, 'Поверне початковий план і прибере всі твої зміни.'),
      btn('Скинути все', () => { if (confirm('Прибрати всі зміни й повернути початковий план? Скасувати це не можна.' + everywhere())) attempt(resetAll, 'Повернуто початковий план.'); })),
  ];
}

// третє поле: не показувати в нижньому меню
const VIEWS = {
  today: ['Графік', () => [weekFocus(), scheduleView({ day, timeline }), parse(day).getDay() === 0 && reviewForm()].flat()],
  cal: ['Календар', calView],
  year: ['Рік', yearView],
  board: ['Дошка', boardView],
  dash: ['Дашборд', dashView],
  data: ['Дані', dataView, true],
};
onCommit(() => { if (state.days[day]) state.days[day].full = isFull(state, day); }, render);
document.getElementById('data').onclick = () => go('data');
onOtherTab(() => location.reload()); // інша вкладка вже зберегла новіше
const forma = () => { try { return localStorage.getItem('forma-v2'); } catch { return null; } };
let down = false; // палець або кнопка миші натиснуті: щось саме тягнуть
addEventListener('pointerdown', () => { down = true; }, true);
for (const x of ['pointerup', 'pointercancel']) addEventListener(x, () => { down = false; }, true);
addEventListener('blur', e => { if (e.target === window) down = false; }); // лише вікно, не кнопка, що втратила фокус
const typing = () => !document.hidden && document.activeElement?.matches('textarea,input:not([type=checkbox],[type=radio],[type=file])');
const busy = () => !!document.querySelector('dialog') || down || typing();
// новий день або тренування, закінчене у «Формі»
const refresh = () => { if (document.hidden || busy()) return; if (tickForma(state, forma(), today())) { persist(); render(); } else if (day !== today()) render(); };
document.addEventListener('visibilitychange', refresh);
addEventListener('storage', e => { if (e.key === 'forma-v2') refresh(); });
setInterval(refresh, 60e3);
addEventListener('pageshow', e => { if (e.persisted) location.reload(); }); // сторінка з «Назад» могла застаріти
render(); refresh();
if (problem) Object.assign(document.getElementById('warn'), { hidden: false, textContent: problem });
startCloud({ busy, changed: got => { if (got || (tab === 'data' && !busy())) render(); } });
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
