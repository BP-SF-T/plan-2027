// node test.mjs [файл-копії.json]
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { today, monthGrid, shiftMonth, monthIndex, yearPos, progress, isFull, monthDays, upcoming, latest, move, splitLinks, isDate, toBackup, parseBackup } from './logic.js';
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
assert.deepEqual(upcoming(s.entries, '2027-01-05').map(e => e.date), ['2027-06-05', '2027-06-06']);
assert.equal(latest([{ date: '2027-02-01', value: 2 }, { date: '2027-01-01', value: 9 }, { date: '2027-02-01', value: 3 }]).value, 3);
const l = ['a', 'b', 'c']; move(l, 'c', -1); move(l, 'a', -1); assert.deepEqual(l, ['a', 'c', 'b']);
assert.deepEqual(splitLinks('Тренування https://a.ua/x javascript:alert(1)'), { text: 'Тренування  javascript:alert(1)', links: ['https://a.ua/x'] });

// день триває до 4 ранку
assert.equal(today(new Date(2027, 0, 5, 1, 30).getTime()), '2027-01-04');
assert.equal(today(new Date(2027, 0, 5, 4, 0).getTime()), '2027-01-05');

// копія
assert.deepEqual(parseBackup(toBackup(seed())), seed());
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
assert.deepEqual(parseBackup(toBackup(extra)), seed()); // невідомі поля відкидаються

if (process.argv[2]) { parseBackup(readFileSync(process.argv[2], 'utf8')); console.log('Файл копії підходить:', process.argv[2]); }
console.log('OK');
