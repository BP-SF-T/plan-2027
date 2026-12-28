// Графік: години зліва, дні зверху, справи блоками. Те, що без години, у смузі зверху, без дня у «Потім».
import { state } from './store.js';
import { CATS, uid, iso, parse, addDays, monday, mins, hhmm, newDay, occurrences, later, lanes, place, setDone, dayLoad, FULL_ENOUGH } from './logic.js';
import { h, row, tick, linked, adder, commit, persist, redraw } from './ui.js';
import { addEntry, addVideo, editOcc } from './entries.js';

// висота години і найнижчий блок, px
const SIZE = { day: [80, 36], week: [64, 24] };
let mode = matchMedia('(min-width:900px)').matches ? 'week' : 'day';
let shown, last; // показана дата; яким «сьогодні» було минулого разу
let scroll = {}; // де стояла сітка: перемальовування її не зсуває
let stopDrag = null, dragging = false;

export const showDate = date => { shown = date; mode = 'day'; };
const fmt = (d, o = { weekday: 'long', day: 'numeric', month: 'long' }) => parse(d).toLocaleDateString('uk-UA', o);
const range = o => `${o.time}–${hhmm((mins(o.time) + o.dur) % 1440)}`;
const color = o => 'c-' + CATS[o.cat][1];
const keyBtn = (text, label, k, onclick) => h('button', { type: 'button', textContent: text, 'aria-label': label, 'data-k': k, onclick });

function block(o, cls = '', style = '') {
  const [text, ...links] = linked(o.title), title = text.trim() || o.title, k = `${o.date}/${o.id}`;
  const el = h('div', { className: `block ${color(o)} ${cls}${o.done ? ' done' : ''}`, style, title: [title, o.note].filter(Boolean).join('\n'),
    onpointerdown: e => grab(e, o, title), oncontextmenu: e => { if (stopDrag) e.preventDefault(); } },
  tick('t' + k, 'Готово: ' + title, o.done, v => setDone(state, o, v), ''),
  h('button', { type: 'button', className: 'what', 'data-k': 'b' + k, 'aria-describedby': o.time ? 'keys' : null,
    'aria-label': [title, o.date && fmt(o.date), o.time ? range(o) : o.date ? 'без години' : 'потім', CATS[o.cat][0], o.done && 'зроблено'].filter(Boolean).join(', '),
    onclick: () => editOcc(o, 'b' + k), onkeydown: e => nudge(e, o) },
  h('b', {}, title), o.time && h('small', {}, range(o), h('span', {}, ' · ' + CATS[o.cat][0])), o.time && h('i', { className: 'grip' })),
  links, linked(o.note).slice(1));
  // без passive:false телефон не дасть зупинити прокрутку під час перетягування
  el.addEventListener('touchmove', e => { if (dragging && e.cancelable) e.preventDefault(); }, { passive: false });
  return el;
}

function nudge(e, o) {
  const by = { ArrowUp: -15, ArrowDown: 15 }[e.key];
  if (!by || !o.time) return;
  e.preventDefault();
  place(state, o, e.shiftKey ? { dur: Math.min(1440, Math.max(15, o.dur + by)) } : { time: hhmm(Math.min(1425, Math.max(0, mins(o.time) + by))) });
  commit();
  queueMicrotask(() => document.activeElement.closest('.block')?.scrollIntoView({ block: 'nearest' }));
}

// ---- перетягування
function grab(e, o, title) {
  if (e.button || !e.isPrimary || e.target.closest('a')) return;
  stopDrag?.();
  const el = e.currentTarget, col = el.closest('.col'), mouse = e.pointerType === 'mouse', resize = e.target.className === 'grip';
  const [px] = SIZE[mode], hours = document.querySelector('.mat'), x0 = e.clientX, y0 = e.clientY;
  const from = col && y0 - col.getBoundingClientRect().top, inBlock = col ? y0 - el.getBoundingClientRect().top : 10;
  let x = x0, y = y0, to = null, ghost, over, raf;
  const timer = mouse ? 0 : setTimeout(start, 350);

  function start() {
    dragging = true;
    hush();
    if (mouse) el.setPointerCapture(e.pointerId); else navigator.vibrate?.(12);
    ghost = h('div', { className: `block ghost ${color(o)}` }, h('div', { className: 'what' }, h('b', {}, title), h('small')));
    el.classList.add('lifted');
    document.body.classList.add('dragging');
    loop();
  }
  function aim() {
    const box = hours.getBoundingClientRect(), inside = x > box.left && x < box.right && y > box.top && y < box.bottom;
    // над лінійкою годин і смугою прокрутки рахуємо найближчий день
    const zone = resize ? col : document.elementFromPoint(inside ? Math.min(Math.max(x, box.left + 50), box.right - 20) : x, y)?.closest('[data-date]');
    const timed = zone?.classList.contains('col'), date = zone?.dataset.date;
    const at = timed && y - zone.getBoundingClientRect().top;
    if (resize) {
      const steps = Math.round((at - from) / px * 4), left = 1440 - mins(o.time);
      to = { dur: steps ? Math.max(15, Math.min(left, Math.min(o.dur, left) + steps * 15)) : o.dur };
    } else to = !zone ? null : { date, time: timed ? hhmm(Math.min(1425, Math.max(0, Math.round((at - inBlock) / px * 4) * 15))) : '' };
    over?.classList.remove('over');
    over = zone;
    over?.classList.add('over');
    const next = { ...o, ...to };
    ghost.classList.toggle('fly', !timed);
    ghost.style = timed ? spot(next) : `left:${Math.min(x + 12, innerWidth - 190)}px;top:${y - 50}px`;
    ghost.querySelector('small').textContent = timed ? range(next) : !zone ? 'Лишиться на місці' : date ? 'Без години' : 'Потім';
    const parent = timed ? zone : document.body;
    if (ghost.parentNode !== parent) parent.append(ghost);
  }
  function loop() {
    // край рухає сітку або сторінку, лише якщо палець іде в той бік
    const edge = (p, p0, a, b) => (p < a + 44 && p < p0 ? -8 : p > b - 44 && p > p0 ? 8 : 0);
    const nav = document.getElementById('nav').getBoundingClientRect().top, was = scrollY;
    scrollBy(0, edge(y, y0, 0, nav > innerHeight / 2 ? nav : innerHeight));
    const box = hours.getBoundingClientRect(), top = box.top + (hours.querySelector('.heads')?.offsetHeight || 0);
    if (scrollY === was && x > box.left && x < box.right && y > box.top && y < box.bottom) hours.scrollBy(resize ? 0 : edge(x, x0, box.left + 46, box.right), y > top ? edge(y, y0, top, box.bottom) : 0);
    aim();
    raf = requestAnimationFrame(loop);
  }
  const onMove = ev => {
    if (ev.pointerId !== e.pointerId) return;
    x = ev.clientX; y = ev.clientY;
    if (dragging) return aim();
    const far = Math.hypot(x - x0, y - y0);
    if (mouse && far > 5) start();
    else if (!mouse && far > 10) stop(); // це звичайна прокрутка
  };
  const onUp = ev => {
    if (ev.pointerId !== e.pointerId) return;
    const drop = dragging && to;
    stop();
    if (drop && Object.keys(drop).some(k => drop[k] !== o[k])) { place(state, o, drop); commit(); }
  };
  const onKey = ev => { if (ev.key === 'Escape' && dragging) { ev.preventDefault(); stop(); } };
  const listeners = [['pointermove', onMove], ['pointerup', onUp], ['pointercancel', stop], ['keydown', onKey]];
  function stop() {
    clearTimeout(timer); cancelAnimationFrame(raf);
    ghost?.remove(); over?.classList.remove('over'); el.classList.remove('lifted');
    document.body.classList.remove('dragging');
    for (const [name, fn] of listeners) document.removeEventListener(name, fn);
    dragging = false; stopDrag = null;
  }
  for (const [name, fn] of listeners) document.addEventListener(name, fn);
  stopDrag = stop;
}
// після перетягування браузер ще надсилає click: він не має відкрити вікно
function hush() {
  const eat = e => { e.stopPropagation(); e.preventDefault(); };
  const end = () => setTimeout(() => { for (const n of ['pointerup', 'pointercancel']) removeEventListener(n, end, true); removeEventListener('click', eat, true); }, 50);
  addEventListener('click', eat, true);
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, end, true);
}

// ---- сітка
function spot(o) {
  const [px, min] = SIZE[mode], top = Math.min(mins(o.time) / 60 * px, 24 * px - min);
  return `top:${top}px;height:${Math.max(min, Math.min(o.dur / 60 * px, 24 * px - top)) - 1}px;`;
}
const newAt = (date, time = '') => addEntry({ date, time, done: v => { if (v.date) shown = v.date; } });

function column(date, list) {
  const [px, min] = SIZE[mode], timed = list.filter(o => o.time);
  // низький блок на екрані вищий за свою тривалість, тож і сусідів розводимо за видимою висотою
  const lane = lanes(timed.map(o => ({ ...o, dur: Math.max(o.dur, min / px * 60) })));
  const col = h('div', { className: 'col', 'data-date': date, onclick: e => {
    if (e.target === col) newAt(date, hhmm(Math.min(47, Math.max(0, Math.floor((e.clientY - col.getBoundingClientRect().top) / px * 2))) * 30));
  } }, timed.map(o => {
    const [i, n] = lane[o.id];
    return block(o, Math.min(o.dur, 1440 - mins(o.time)) / 60 * px < 48 ? 'low' : '', `${spot(o)}left:${i / n * 100}%;width:calc(${100 / n}% - 2px)`);
  }), h('i', { className: 'now-line', hidden: true }));
  return col;
}
function moveNow() {
  const now = new Date(), m = now.getHours() * 60 + now.getMinutes();
  for (const el of document.querySelectorAll('.now-line')) { el.hidden = el.parentNode.dataset.date !== iso(now); el.style.top = m / 14.4 + '%'; }
}
setInterval(moveNow, 60e3);

function hoursBox(dates, lists, day) {
  const [px] = SIZE[mode], week = mode === 'week', key = mode + dates[0], load = lists.map(l => dayLoad(l).part);
  const box = h('div', { className: 'mat ' + mode, role: 'region', 'aria-label': 'Години', style: `--h:${px}px;--n:${dates.length}`, onscroll: () => { scroll = { key, top: box.scrollTop, left: box.scrollLeft }; } },
    week && h('div', { className: 'heads line' }, h('small', { className: 'ruler' }, 'без години'), dates.map((d, i) => h('div', { className: 'head-day' + (d === day ? ' now' : ''), 'data-date': d },
      h('button', { type: 'button', 'data-k': 'd' + d, title: `Зайнято ${load[i]}% дня`, 'aria-label': `Відкрити ${fmt(d)}, зайнято ${load[i]}% дня`, 'aria-current': d === day ? 'date' : null, onclick: () => { showDate(d); redraw(); } }, fmt(d, { weekday: 'short' }), ' ', h('b', {}, String(+d.slice(8))), loadBar(load[i])),
      h('div', { className: 'strip' }, lists[i].filter(o => !o.time).map(o => block(o, 'low')))))),
    h('div', { className: 'line' }, h('div', { className: 'ruler', 'aria-hidden': 'true' }, Array.from({ length: 24 }, (_, i) => h('span', {}, hhmm(i * 60)))), dates.map((d, i) => column(d, lists[i]))));
  // мікрозадача виконається, коли екран уже вставлено, але ще не намальовано
  queueMicrotask(() => {
    moveNow();
    if (scroll.key !== key) {
      const now = new Date(), starts = lists.flat().filter(o => o.time).map(o => mins(o.time));
      const first = dates.includes(iso(now)) ? now.getHours() * 60 + now.getMinutes() : starts.length ? Math.min(...starts) : 480;
      scroll = { key, top: (first - 60) / 60 * px, left: week ? dates.indexOf(shown) * box.querySelector('.head-day').offsetWidth : 0 };
    }
    box.scrollTo(scroll.left, scroll.top);
  });
  return box;
}

// смужка зайнятості дня з рискою на 70%
const loadBar = part => h('span', { className: 'load' + (part > FULL_ENOUGH ? ' much' : ''), 'aria-hidden': 'true' }, h('i', { style: `width:${Math.min(100, part)}%` }), h('b', { style: `left:${FULL_ENOUGH}%` }));
const long = m => [Math.floor(m / 60) && `${Math.floor(m / 60)} год`, m % 60 && `${m % 60} хв`].filter(Boolean).join(' ') || '0 хв';
function dayFill(list) {
  const { min, part, left } = dayLoad(list);
  return h('div', { className: 'fill' }, loadBar(part), h('p', { className: 'mute' }, `Зайнято ${long(min)}, це ${part}% дня. `,
    left < 0 ? `Це більше за ${FULL_ENOUGH}%: щось на ${long(-left)} краще перенести в «Потім».` : `До ${FULL_ENOUGH}% є ще ${long(left)}, решту лиши вільною.`));
}

function dayTop(date, list, isToday) {
  const easy = !!state.days[date]?.easy, done = list.filter(o => o.done).length, free = list.filter(o => !o.time);
  const status = !list.length ? 'Тут поки вільно.' : done === list.length ? (isToday ? 'На сьогодні все. Далі день твій.' : 'Усе зроблено.') : done ? `Зроблено ${done} з ${list.length}.` : `Справ на день: ${list.length}.`;
  return [
    h('div', { className: 'sec' },
      h('label', { className: 'switch' }, h('input', { type: 'checkbox', role: 'switch', checked: easy, 'data-k': 'easy', onchange: e => { (state.days[date] ||= newDay()).easy = e.target.checked; commit(); } }), h('span', {}, 'Легкий день')),
      h('p', { className: 'mute', role: 'status' }, status)),
    easy && h('p', { className: 'mute easy' }, 'Малі справи замість щоденних. Зробиш їх, і день зараховано повністю.'),
    dayFill(list),
    h('div', { className: 'free', 'data-date': date }, h('h2', {}, 'Без години'),
      free.length ? h('div', { className: 'strip' }, free.map(o => block(o))) : h('p', { className: 'mute' }, 'Порожньо. Сюди можна перетягнути справу, якій не потрібна година.')),
  ];
}

export function scheduleView({ day, timeline }) {
  stopDrag?.(); // екран міг перемалюватися сам, наприклад після синхронізації
  if (!shown || shown === last) shown = day;
  last = day;
  const date = shown, week = mode === 'week', start = monday(date);
  const dates = week ? Array.from({ length: 7 }, (_, i) => addDays(start, i)) : [date], lists = dates.map(d => occurrences(state, d));
  const title = week ? new Intl.DateTimeFormat('uk-UA', { day: 'numeric', month: 'long' }).formatRange(parse(start), parse(dates[6])).replace(/\s*рр?\.$/, '') : fmt(date);
  const to = d => () => { shown = d; redraw(); };
  const modeBtn = (m, name) => h('button', { type: 'button', textContent: name, 'aria-pressed': String(mode === m), 'data-k': 'mode-' + m, onclick: () => { mode = m; redraw(); } });
  const wait = later(state).sort((a, b) => a.done - b.done);
  const note = !week && h('textarea', { id: 'note', rows: 3, 'data-k': 'note', placeholder: 'Як минув день, що запамʼятати', value: state.days[date]?.note || '', oninput: () => { (state.days[date] ||= newDay()).note = note.value; persist(); } });
  return [
    h('div', { className: 'sec sched-head' }, h('h1', { tabIndex: -1 }, title),
      row(keyBtn('←', week ? 'Попередній тиждень' : 'Попередній день', 'prev', to(addDays(date, week ? -7 : -1))), keyBtn('Сьогодні', null, 'today', to(day)), keyBtn('→', week ? 'Наступний тиждень' : 'Наступний день', 'next', to(addDays(date, week ? 7 : 1))),
        h('div', { className: 'modes', role: 'group', 'aria-label': 'Вигляд' }, modeBtn('day', 'День'), modeBtn('week', 'Тиждень')))),
    !week && timeline(),
    h('p', { id: 'keys', hidden: true }, 'Стрілки вгору і вниз пересувають на 15 хвилин, із Shift міняють тривалість.'),
    h('div', { className: 'sched ' + mode },
      h('div', { className: 'plan' }, !week && dayTop(date, lists[0], date === day), hoursBox(dates, lists, day)),
      h('div', { className: 'side' },
        h('button', { type: 'button', className: 'p', textContent: '+ запис', 'data-k': 'e-add', onclick: () => newAt(date) }),
        h('button', { type: 'button', textContent: '+ відео етапами', 'data-k': 'e-video', onclick: () => addVideo({ date, k: 'e-video', done: v => { if (v.date) shown = v.date; } }) }),
        h('section', { className: 'later', 'data-date': '' }, h('h2', {}, 'Потім'), h('p', { className: 'mute' }, 'Справи без дня. Перетягни на графік, коли дійде черга.'),
          h('div', { className: 'strip' }, wait.map(o => block(o))),
          adder('later-add', 'Що не забути', text => state.entries.push({ id: uid(), title: text, date: '', time: '', dur: 30, cat: 'other', note: '', repeat: '', done: false }))),
        note && h('section', {}, h('h2', {}, h('label', { htmlFor: 'note' }, 'Нотатка дня')), note))),
  ];
}
