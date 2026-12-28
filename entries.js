// Вікна для справ і записів: одні й ті самі в графіку, календарі та на дашборді.
import { state } from './store.js';
import { CATS, REPEATS, uid, place, skip, STAGES, editSlot, addStages } from './logic.js';
import { h, openForm, row, btn, commit } from './ui.js';

const cats = Object.fromEntries(Object.entries(CATS).map(([k, [n]]) => [k, n]));
const TIME = ['time', 'Час (порожньо: без години)', 'time'], CAT = ['cat', 'Сфера', 'select', { options: cats }];
const DUR = ['dur', 'Скільки хвилин', 'number', { min: 5, max: 1440, whole: true, required: true }];
const FIELDS = [['title', 'Назва', 'text', { required: true }], ['date', 'Дата (порожньо: потім)', 'date'], TIME, DUR, CAT, ['repeat', 'Повторювати', 'select', { options: REPEATS }], ['note', 'Нотатка (посилання теж можна)', 'textarea']];
const tidy = v => (v.date ? v : { ...v, time: '', repeat: '' });

export const addEntry = ({ date = '', time = '', k = 'e-add', done = () => {} } = {}) => openForm({ title: date ? 'Новий запис' : 'Нова справа на потім', k, fields: FIELDS, value: { date, time, dur: 60, cat: 'edit', repeat: '' }, save: v => {
  state.entries.push({ id: uid(), done: false, ...tidy(v) }); done(v);
} });

export const addVideo = ({ date, k, done }) => openForm({ title: 'Відео етапами', k, value: { date, ...editSlot(state) },
  fields: [['title', 'Назва відео', 'text', { required: true }], ['date', 'Перший день (порожньо: усе в «Потім»)', 'date'], TIME, DUR],
  extra: () => h('p', { className: 'mute' }, `${STAGES.join(', ')}. По одному етапу на день замість звичайного монтажу.`),
  save: v => { addStages(state, v); done(v); } });

// олівець на блоці: разовий запис міняється цілком, у щоденного й повторного є ще «лише цей день»
export function editOcc(o, k) {
  const one = o.kind === 'entry', list = { easy: state.easy, daily: state.daily }[o.kind];
  const only = close => row(btn('Лише цей день…', () => { close(); editDay(o, k); }), btn('Прибрати з цього дня', () => { skip(state, o); commit(); close(); }));
  const common = { k, value: o.ref, extra: one ? null : only, save: v => Object.assign(o.ref, list ? v : tidy(v)) };
  if (list) return openForm({ ...common, title: o.kind === 'easy' ? 'Справа легкого дня' : 'Щоденна справа', fields: [['text', 'Текст (посилання теж можна)', 'textarea', { required: true }], TIME, DUR, CAT], del: () => list.splice(list.indexOf(o.ref), 1) });
  openForm({ ...common, title: one ? 'Змінити запис' : 'Змінити всі повтори', fields: FIELDS, del: () => { state.entries = state.entries.filter(x => x !== o.ref); } });
}
const editDay = (o, k) => openForm({ title: 'Лише цей день', k, value: o, fields: [['date', 'Дата', 'date', { required: true }], TIME, DUR], save: v => place(state, o, v) });
