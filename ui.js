// Спільні деталі інтерфейсу: елементи, олівець, вікно редагування, список справ.
import { COLORS, uid, move, splitLinks } from './logic.js';
import { save } from './store.js';

// h() вставляє тексти лише як текст, тому введене користувачем не стає HTML
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (v != null) k in el ? (el[k] = v) : el.setAttribute(k, v);
  el.append(...kids.flat().filter(x => x !== null && x !== false && x !== undefined));
  return el;
}
export const btn = (text, onclick, className = '') => h('button', { type: 'button', textContent: text, onclick, className });
export const row = (...k) => h('div', { className: 'row' }, ...k);
export const pencil = () => h('span', { className: 'pencil', 'aria-hidden': 'true', innerHTML: '<svg viewBox="0 0 20 20" width="18" height="18"><path d="M3 17l1-4L14 3l3 3L7 16zM12 5l3 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>' });
export const pen = (what, k, onclick) => h('button', { type: 'button', className: 'pen', title: 'Змінити', 'aria-label': 'Змінити: ' + what, 'data-k': k, onclick }, pencil());

export function persist() {
  const ok = save();
  const warn = document.getElementById('warn');
  warn.hidden = ok;
  if (!ok) warn.textContent = 'Останні зміни не збереглися: пам’ять браузера переповнена або заблокована. Збережи копію в розділі «Дані».';
  return ok;
}
let before, draw;
export const onCommit = (prepare, render) => { before = prepare; draw = render; };
export const redraw = () => draw();
export const commit = () => { before(); persist(); draw(); };

export function focusKey(k) {
  const el = k && document.querySelector(`#app [data-k="${CSS.escape(k)}"]`);
  (el || document.querySelector('#app h1'))?.focus();
}

export function linked(text) {
  const { text: t, links } = splitLinks(text);
  return [t && t + ' ', ...links.map(l => h('a', { className: 'link', href: l, target: '_blank', rel: 'noopener noreferrer', textContent: 'Відкрити ↗', title: l, 'aria-label': 'Відкрити ' + l }))];
}

// Одне вікно на всі олівці. fields: [ключ, підпис, тип, { required, options }]
export function openForm({ title, fields, value = {}, k, save: onSave, del, moveBy, extra }) {
  const back = k || document.activeElement?.dataset.k;
  const read = {};
  const rows = fields.map(([key, label, type = 'text', o = {}]) => {
    const v = value[key] ?? '';
    if (type === 'color') {
      const radios = Object.entries(COLORS).map(([c, name]) => h('label', { className: `swatch c-${c}` }, h('input', { type: 'radio', name: key, value: c, checked: c === v, 'aria-label': name })));
      read[key] = () => radios.find(r => r.firstChild.checked)?.firstChild.value ?? v;
      return h('fieldset', {}, h('legend', {}, label), radios);
    }
    const el = type === 'select'
      ? h('select', {}, Object.entries(o.options).map(([val, name]) => h('option', { value: val, textContent: name, selected: val === v })))
      : type === 'textarea' ? h('textarea', { rows: 3, value: v })
      : h('input', { type, value: v, ...(type === 'number' && { step: 'any', inputMode: o.whole ? 'numeric' : 'decimal', min: o.min ?? '', max: o.max ?? '' }), ...(type === 'date' && { min: '2000-01-01', max: '2099-12-31' }) });
    if (o.required) el.required = true;
    read[key] = () => {
      if (type === 'number') return o.whole ? Math.round(+el.value) : +el.value;
      if (o.required) el.value = el.value.trim(); // самі пробіли не вважаємо назвою
      return el.value.trim();
    };
    return h('label', { className: 'field' }, h('span', {}, label), el);
  });
  const dlg = h('dialog', { 'aria-label': title });
  const close = () => { if (dlg.isConnected) { dlg.close(); dlg.remove(); focusKey(back); } };
  const form = h('form', { noValidate: true, onsubmit: e => {
    e.preventDefault();
    const out = Object.fromEntries(Object.entries(read).map(([key, fn]) => [key, fn()]));
    if (!form.reportValidity()) return;
    onSave(out); commit(); close();
  } },
    h('h2', {}, title), rows,
    extra?.(() => close()),
    moveBy && row(btn('Вище', () => { moveBy(-1); commit(); }), btn('Нижче', () => { moveBy(1); commit(); })),
    h('div', { className: 'row end' },
      del && btn('Видалити', () => { if (confirm('Видалити?')) { del(); commit(); close(); } }, 'quiet'),
      btn('Скасувати', close, 'quiet'),
      h('button', { className: 'p', textContent: 'Зберегти' })));
  dlg.append(form);
  dlg.onclose = close; // Escape
  document.body.append(dlg);
  dlg.showModal();
}

// поле «додати»: чернетка переживає перемальовування екрана
const drafts = {};
export function adder(k, label, onAdd, props = {}) {
  const input = h('input', { 'aria-label': label, placeholder: label, 'data-k': k, value: drafts[k] || '', oninput: () => { drafts[k] = input.value; }, ...props });
  return h('form', { className: 'add', onsubmit: e => {
    e.preventDefault();
    const v = input.value.trim();
    if (!v) return;
    delete drafts[k]; onAdd(v); commit(); focusKey(k);
  } }, input, h('button', { textContent: 'Додати' }));
}

export function tick(k, label, checked, onchange, text = label) {
  return h('label', { className: 'tick' }, h('input', { type: 'checkbox', checked, 'aria-label': label, 'data-k': k, onchange: e => { onchange(e.target.checked); commit(); } }), h('span', {}, text));
}

// список із галочками: справи дня, кроки місяця, список на дашборді
export function checklist(list, k, { isDone = x => x.done, setDone = (x, v) => { x.done = v; }, fresh = { done: false }, add = 'Нова справа' } = {}) {
  return [
    h('ul', { className: 'checks' }, list.map(x => {
      const [text, ...links] = linked(x.text);
      return h('li', {}, tick('t' + x.id, text || x.text, isDone(x), v => setDone(x, v)), links, pen(text || x.text, 'p' + x.id, () => openForm({
        title: 'Змінити', k: 'p' + x.id, fields: [['text', 'Текст (посилання теж можна)', 'textarea', { required: true }]], value: x,
        save: v => Object.assign(x, v), del: () => list.splice(list.indexOf(x), 1), moveBy: by => move(list, x, by),
      })));
    })),
    adder(k, add, text => list.push({ id: uid(), text, ...fresh })),
  ];
}

// вибір і редагування іменованих сторінок (дошки, дашборди)
export function switcher(list, current, pick, { one, make }) {
  const sel = h('select', { 'aria-label': 'Вибрати: ' + one, 'data-k': 'sw', onchange: () => { pick(sel.value); draw(); } }, list.map(x => h('option', { value: x.id, textContent: x.name, selected: x === current })));
  const fields = [['name', 'Назва', 'text', { required: true }]];
  return [sel,
    pen(current.name, 'sw-pen', () => openForm({ title: 'Змінити: ' + one, fields, value: current, save: v => Object.assign(current, v), del: list.length > 1 && (() => list.splice(list.indexOf(current), 1)) })),
    btn('+ ' + one, () => openForm({ title: (one === 'дошка' ? 'Нова ' : 'Новий ') + one, fields, k: 'sw', save: v => { const x = make(v.name); list.push(x); pick(x.id); } }))];
}
