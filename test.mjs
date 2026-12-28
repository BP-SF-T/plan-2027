// node test.mjs [файл-копії.json]
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { today, monthGrid, shiftMonth, monthIndex, yearPos, progress, isFull, monthDays, upcoming, latest, move, splitLinks, isDate, toBackup, parseBackup } from './logic.js';
import { occurrences, place, skip, setDone, lanes, repeatsOn, weekTime, later, tickForma, cleanState, upgrade, dayLoad, addStages, editSlot } from './logic.js';
import { flatten, unflatten, stamp, pack, mergePacks, samePack, values } from './merge.js';
import { toIcs } from './ics.js';
import { seed } from './seed.js';

// календар
const feb = monthGrid(2027, 1); // починається в понеділок, рівно 4 тижні
assert.deepEqual([feb.length, feb[0], feb.at(-1)], [28, '2027-02-01', '2027-02-28']);
const dec = monthGrid(2026, 11);
assert.deepEqual([dec.length, dec[0], dec[1], dec.at(-1)], [35, '2026-11-30', '2026-12-01', '2027-01-03']);
assert.equal(monthGrid(2027, 4).length, 42);
for (let m = 0; m < 12; m++) {
  const g = monthGrid(2027, m);
  assert.equal(new Set(g).size, g.length); // перехід на літній час не дублює днів
  assert.equal(new Date(g[0] + 'T12:00').getDay(), 1);
}
assert.equal(shiftMonth('2026-12', 1), '2027-01');
assert.equal(shiftMonth('2027-01', -1), '2026-12');
assert.deepEqual(['2026-12-27', '2027-01-01', '2027-12-31', '2028-01-01'].map(monthIndex), [-1, 0, 11, 12]);
assert.equal(yearPos('2026-12-27'), 0);
assert.equal(yearPos('2027-07-01'), .5);
assert.ok(isDate('2028-02-29') && !isDate('2027-02-29') && !isDate('2027-13-01'));

// прогрес
assert.deepEqual(progress([]), { done: 0, total: 0, part: 0 });
assert.deepEqual(progress([{ done: true }, { done: false }]), { done: 1, total: 2, part: .5 });
const s = seed(), d = '2027-01-05';
assert.equal(isFull(s, d), false);
s.days[d] = { easy: true, full: false, note: '', done: Object.fromEntries(s.easy.map(x => [x.id, true])) };
assert.equal(isFull(s, d), true); // легкий день = повний день
s.days[d].easy = false;
assert.equal(isFull(s, d), false);
assert.equal(isFull({ ...s, daily: [] }, d), false);
assert.deepEqual(monthDays({ '2027-01-01': { full: true, done: { a: true } }, '2027-01-02': { full: false, done: { a: true } }, '2027-01-03': { full: false, done: { a: false } }, '2027-02-01': { full: true, done: {} } }, '2027-01'), { full: 1, some: 1 });
assert.deepEqual(upcoming(s, '2027-01-05').map(e => e.date), ['2027-06-05', '2027-06-06']);
assert.equal(latest([{ date: '2027-02-01', value: 2 }, { date: '2027-01-01', value: 9 }, { date: '2027-02-01', value: 3 }]).value, 3);
const l = ['a', 'b', 'c']; move(l, 'c', -1); move(l, 'a', -1); assert.deepEqual(l, ['a', 'c', 'b']);
assert.deepEqual(splitLinks('Тренування https://a.ua/x javascript:alert(1)'), { text: 'Тренування  javascript:alert(1)', links: ['https://a.ua/x'] });

// день триває до 4 ранку
assert.equal(today(new Date(2027, 0, 5, 1, 30).getTime()), '2027-01-04');
assert.equal(today(new Date(2027, 0, 5, 4, 0).getTime()), '2027-01-05');

// копія
assert.deepEqual(parseBackup(toBackup(seed())).state, seed());
const bad = (change, re) => { const x = seed(); change(x); assert.throws(() => parseBackup(toBackup(x)), re); };
assert.throws(() => parseBackup('{'), /JSON/);
assert.throws(() => parseBackup('null'), /копії/);
assert.throws(() => parseBackup('{"app":"forma","state":{}}'), /копії/);
assert.throws(() => parseBackup('{"app":"plan-2027"}'), /немає даних/);
bad(x => x.months.pop(), /12 місяців/);
bad(x => { x.entries[0].date = '2027-02-30'; }, /дата/);
bad(x => { x.entries[0].time = '25:00'; }, /час/);
bad(x => { x.entries[0].cat = 'constructor'; }, /категорія/);
bad(x => { x.entries[0].title = { a: 1 }; }, /календар/);
bad(x => { x.daily[1].id = x.daily[0].id; }, /однакові/);
bad(x => { x.boards[0].links.push(['s1', 'нема']); }, /лінії/);
bad(x => { x.boards[0].notes[0].x = '5'; }, /дошки/);
bad(x => { x.dashes[0].widgets[0].type = 'html'; }, /тип/);
bad(x => { x.dashes = []; }, /хоча б одна/);
bad(x => { x.days['2027-01-01'] = { done: [], note: '' }; }, /дні/);
const extra = seed(); extra.evil = 1; extra.daily[0].html = '<b>';
assert.deepEqual(parseBackup(toBackup(extra)).state, seed()); // невідомі поля відкидаються

// графік: щоденне зсувається лише на цей день, на інший день іде копія
{
  const s = seed(), mon = '2027-01-04', at = (d, t) => occurrences(s, d).find(o => o.title.startsWith(t));
  place(s, at(mon, 'Сніданок'), { time: '09:00' });
  assert.deepEqual([at(mon, 'Сніданок').time, at('2027-01-05', 'Сніданок').time], ['09:00', '07:30']);
  place(s, at(mon, 'Монтаж'), { date: '2027-01-05', time: '18:00' });
  assert.equal(at(mon, 'Монтаж'), undefined);
  assert.equal(occurrences(s, '2027-01-05').filter(o => o.title.startsWith('Монтаж')).length, 2);
  place(s, at('2027-06-05', 'Фанкон'), { date: '' });
  assert.deepEqual(later(s).map(o => o.title), ['Фанкон']);
  for (const o of occurrences(s, mon)) setDone(s, o, true);
  assert.equal(s.days[mon].full, true); // прибране з дня не заважає дню бути повним
  assert.deepEqual(cleanState(s), cleanState(unflatten(flatten(cleanState(s)))));
  const e = { date: '2027-01-31', repeat: 'month' };
  assert.deepEqual(['2027-01-30', '2027-02-28', '2027-03-31'].map(d => repeatsOn(e, d)), [false, false, true]);
  assert.deepEqual(['2027-01-08', '2027-01-09'].map(d => repeatsOn({ date: mon, repeat: 'work' }, d)), [true, false]);
  assert.deepEqual(lanes([{ id: 'a', time: '10:00', dur: 60 }, { id: 'b', time: '10:30', dur: 60 }, { id: 'c', time: '11:00', dur: 30 }, { id: 'd', time: '12:00', dur: 30 }]), { a: [0, 2], b: [1, 2], c: [0, 2], d: [0, 1] });
  assert.equal(weekTime(seed(), mon).edit[0], 840);
}
// зайнятість дня й монтаж етапами
{
  const one = (time, dur) => ({ time, dur });
  assert.equal(dayLoad([]).part, 0);
  assert.equal(dayLoad([one('10:00', 120), one('10:30', 30), one('11:00', 120), one('', 30)]).min, 210); // накладення один раз
  assert.deepEqual([dayLoad([one('08:00', 693)]).left, dayLoad([one('08:00', 700)]).left], [0, -7]);
  const s = seed(), edits = d => occurrences(s, d).filter(o => o.cat === 'edit').map(o => o.title);
  s.entries.push({ id: 'x1', date: '2027-01-05', title: 'Інше відео', time: '', dur: 60, cat: 'edit', note: '', repeat: '', done: false });
  addStages(s, { title: 'Кліп', date: '2027-01-04', ...editSlot(s) });
  assert.deepEqual(edits('2027-01-04'), ['Чорнова нарізка: Кліп']); // звичайний монтаж поступився
  assert.ok(!edits('2027-01-05').some(t => t.includes('Кліп')));
  assert.deepEqual([edits('2027-01-06'), edits('2027-01-10'), edits('2027-01-11')], [['Структура: Кліп'], ['Звук: Кліп'], ['Монтаж, 2 години']]);
  addStages(s, { title: 'Б', date: '', time: '10:00', dur: 60 });
  assert.equal(later(s).length, 6);
  assert.deepEqual(cleanState(s).entries, s.entries);
}
// «Форма»: зняту вручну галочку не повертає
{
  const s = seed(), d = '2027-01-04', raw = JSON.stringify(Object.fromEntries(['push', 'triceps', 'pike', 'core'].map(x => [`logs/${d}/${x}`, [{ reps: [5] }, 1]])));
  assert.equal(tickForma(s, raw.replace('pike', 'x'), d), false);
  assert.equal(tickForma(s, raw, d), true);
  const o = occurrences(s, d).find(o => o.title.startsWith('Тренування')); assert.equal(o.done, true);
  setDone(s, o, false); assert.equal(tickForma(s, raw, d), false);
  assert.equal(tickForma(s, 'сміття', d), false);
}
// злиття двох пристроїв
{
  const base = cleanState(seed()), f0 = flatten(base), t0 = stamp({}, {}, f0, 1);
  const device = (change, at) => { const s = structuredClone(base); change(s); const f = flatten(cleanState(s)); return pack(f, stamp(t0, f0, f, at)); };
  const a = device(s => { s.daily.splice(0, 1); s.entries.push({ id: 'a1', date: '2027-02-01', title: 'A', time: '', dur: 30, cat: 'edit', note: '', repeat: '', done: false }); s.months[0].steps[0].done = true; }, 100);
  const b = device(s => { s.daily[1].time = '08:00'; s.entries.push({ id: 'b1', date: '2027-02-02', title: 'B', time: '', dur: 30, cat: 'edit', note: '', repeat: '', done: false }); s.boards[0].notes.splice(0, 1); s.boards[0].links.splice(0, 1); }, 200);
  const ab = mergePacks(a, b); assert.ok(samePack(ab, mergePacks(b, a)));
  const m = cleanState(unflatten(values(ab)));
  assert.equal(m.daily.length, 6); assert.equal(m.daily[0].time, '08:00'); assert.ok(m.months[0].steps[0].done);
  assert.deepEqual(m.entries.slice(-2).map(e => e.title).sort(), ['A', 'B']); assert.equal(m.boards[0].notes.length, 7);
  const gone = mergePacks(device(s => { s.boards = [{ id: 'x', name: 'X', notes: [], links: [] }]; }, 5), device(s => { s.boards[0].notes[0].text = 'змінено'; }, 3));
  cleanState(unflatten(values(gone))); // нотатки видаленої дошки не ламають план
}
// календар телефона
{
  const s = seed(); s.entries.push({ id: 'w1', date: '2027-01-09', title: 'Курс; домашка, 1\nрядок', time: '23:30', dur: 90, cat: 'study', note: '', repeat: 'work', done: false });
  skip(s, occurrences(s, '2027-01-05').find(o => o.title === 'Сніданок'));
  const { text, count } = toIcs(s, '2027-01-02'), flat = text.replace(/\r\n /g, '');
  assert.equal(count, 11); assert.ok(text.split('\r\n').every(l => Buffer.byteLength(l) <= 75));
  assert.ok(flat.includes('DTSTART:20270111T233000\r\nDTEND:20270112T010000\r\nRRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR')); // субота -> понеділок, кінець після опівночі
  assert.ok(flat.includes('SUMMARY:Курс\\; домашка\\, 1\\nрядок') && flat.includes('EXDATE:20270105T073000'));
}

// план із першої версії сайту не стирає години на іншому пристрої, а його власні правки доходять
{
  const old = seed(); delete old.reviews;
  for (const x of [...old.daily, ...old.easy]) { delete x.time; delete x.dur; delete x.cat; }
  old.dashes[0].widgets = old.dashes[0].widgets.filter(w => w.type !== 'time' && w.type !== 'review');
  assert.deepEqual(cleanState(upgrade(structuredClone(old))), cleanState(seed()));
  old.daily[1].text = 'Каша'; old.daily.pop();
  const f0 = flatten(cleanState(seed())), t0 = stamp({}, {}, f0, 1), f = flatten(cleanState(upgrade(old)));
  const m = cleanState(unflatten(values(mergePacks(pack(f0, t0), pack(f, stamp(t0, f0, f, 2))))));
  assert.deepEqual(m.daily.map(x => x.time), ['07:00', '', '17:00', '12:30', '10:00', '19:00']);
  assert.equal(m.daily[1].text, 'Каша'); assert.equal(m.dashes[0].widgets.length, 7);
}
// інша година лише на один день потрапляє в календар
{
  const s = seed(); place(s, occurrences(s, '2027-01-05').find(o => o.title === 'Сніданок'), { time: '09:00' });
  const { text } = toIcs(s, '2027-01-02');
  assert.ok(text.includes('EXDATE:20270105T073000') && text.includes('DTSTART:20270105T090000'));
  assert.ok(!toIcs(s, '2027-01-06').text.includes('20270105'));
}

if (process.argv[2]) { parseBackup(readFileSync(process.argv[2], 'utf8')); console.log('Файл копії підходить:', process.argv[2]); }
console.log('OK');
