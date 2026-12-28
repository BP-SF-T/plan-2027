// Злиття пристроїв. План розкладається на дрібні ключі, у кожного свій час зміни, перемагає новіше.
// Видалене лишається міткою null, щоб інший пристрій його не повернув.
const KIDS = ['steps', 'notes', 'widgets', 'logs', 'items'];
const PLAIN = ['daily', 'easy', 'entries', 'boards', 'dashes'];

export function flatten(s) {
  const out = { hint: s.hint };
  const list = (path, arr) => {
    out[path + '#'] = arr.map(x => x.id);
    for (const { id, ...self } of arr) {
      for (const k of KIDS) if (Array.isArray(self[k])) { list(`${path}/${id}/${k}`, self[k]); delete self[k]; }
      out[`${path}/${id}`] = self;
    }
  };
  for (const k of PLAIN) list(k, s[k]);
  s.months.forEach((m, i) => { out[`months/${i}`] = { focus: m.focus, goal: m.goal }; list(`months/${i}/steps`, m.steps); });
  for (const [d, x] of Object.entries(s.days)) {
    for (const k of ['easy', 'full', 'note']) out[`days/${d}/${k}`] = x[k];
    for (const k of ['done', 'at']) for (const [id, v] of Object.entries(x[k])) out[`days/${d}/${k}/${id}`] = v;
  }
  for (const [d, x] of Object.entries(s.reviews)) out[`reviews/${d}`] = x;
  return out;
}

export function unflatten(f) {
  const under = {}; // шлях списку -> id живих елементів
  for (const k in f) if (f[k] !== null && !k.endsWith('#')) { const i = k.lastIndexOf('/'); (under[k.slice(0, i)] ||= []).push(k.slice(i + 1)); }
  const list = path => {
    const order = new Map((f[path + '#'] || []).map((id, i) => [id, i]));
    return (under[path] || []).sort((a, b) => (order.get(a) ?? 1e9) - (order.get(b) ?? 1e9) || (a < b ? -1 : 1)).map(id => {
      const x = { id, ...f[`${path}/${id}`] };
      const kids = path === 'boards' ? ['notes'] : path === 'dashes' ? ['widgets'] : { number: ['logs'], list: ['items'] }[path.endsWith('/widgets') && x.type] || [];
      for (const k of kids) x[k] = list(`${path}/${id}/${k}`);
      if (path === 'boards') { const ids = new Set(x.notes.map(n => n.id)); x.links = x.links.filter(l => l.every(i => ids.has(i))); }
      return x;
    });
  };
  const s = { hint: f.hint, days: {}, reviews: {}, months: Array.from({ length: 12 }, (_, i) => ({ ...f[`months/${i}`], steps: list(`months/${i}/steps`) })) };
  for (const k of PLAIN) s[k] = list(k);
  // на двох пристроях могли прибрати різні «останні» сторінки
  if (!s.boards.length) s.boards = [{ id: 'b0', name: 'Дошка', notes: [], links: [] }];
  if (!s.dashes.length) s.dashes = [{ id: 'd0', name: 'Дашборд', widgets: [] }];
  for (const k in f) {
    if (f[k] === null) continue;
    const [kind, d, field, id] = k.split('/');
    if (kind === 'reviews') s.reviews[d] = f[k];
    if (kind !== 'days') continue;
    const day = (s.days[d] ||= { easy: false, full: false, note: '', done: {}, at: {} });
    if (id === undefined) day[field] = f[k]; else day[field][id] = f[k];
  }
  return s;
}

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// нові часи зміни: що відрізняється від попереднього стану, те змінено зараз
export function stamp(times, was, now, at) {
  const out = { ...times };
  for (const k of new Set([...Object.keys(was), ...Object.keys(now)])) if (!eq(was[k], now[k])) out[k] = Math.max(at, (out[k] || 0) + 1);
  return out;
}
export const pack = (flat, times) => Object.fromEntries([...new Set([...Object.keys(flat), ...Object.keys(times)])].map(k => [k, [flat[k] ?? null, times[k] || 1]]));
const good = x => Array.isArray(x) && x.length === 2 && Number.isFinite(x[1]);
export function mergePacks(a, b) {
  const out = { ...a };
  for (const k in b) if (good(b[k])) { const x = out[k], y = b[k]; if (!x || y[1] > x[1] || (y[1] === x[1] && JSON.stringify(y[0]) > JSON.stringify(x[0]))) out[k] = y; }
  return out;
}
export const samePack = (a, b) => { const k = Object.keys(a); return k.length === Object.keys(b).length && k.every(x => b[x] && a[x][1] === b[x][1] && eq(a[x][0], b[x][0])); };
export const values = p => Object.fromEntries(Object.entries(p).map(([k, x]) => [k, x[0]]));
export const timesOf = p => Object.fromEntries(Object.entries(p).map(([k, x]) => [k, x[1]]));
