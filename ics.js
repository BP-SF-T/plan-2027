// Файл .ics для календаря телефона: він нагадає, навіть коли сайт закритий.
import { addDays, mins, splitLinks } from './logic.js';
const enc = new TextEncoder();
const esc = s => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
// рядок не довший за 75 байтів, продовження починається з пробілу
function fold(line) {
  let out = '', size = 0;
  for (const c of line) { const n = enc.encode(c).length; if (size + n > 74) { out += '\r\n '; size = 1; } out += c; size += n; }
  return out;
}
const RULE = { day: 'FREQ=DAILY', work: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', week: 'FREQ=WEEKLY', month: 'FREQ=MONTHLY' };
const d8 = d => d.replace(/-/g, '');
const at = (date, m) => `${d8(addDays(date, Math.floor(m / 1440)))}T${String(Math.floor(m % 1440 / 60)).padStart(2, '0')}${String(m % 60).padStart(2, '0')}00`;

// before: за скільки хвилин нагадати; daily: додати й щоденні справи з годиною
export function toIcs(state, today, { before = 10, daily = true } = {}) {
  const stampNow = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const list = [...state.entries.filter(e => e.date && (e.repeat || (e.date >= today && !e.done))), ...(daily ? state.daily.filter(x => x.time).map(x => ({ ...x, title: x.text, date: today, repeat: 'day', note: '' })) : [])];
  const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//plan-2027//UK', 'CALSCALE:GREGORIAN'];
  const changed = e => (e.repeat ? Object.keys(state.days).filter(d => d >= e.date && state.days[d].at[e.id]) : []);
  // день з іншою годиною: з правила прибираємо, додаємо окремою подією
  const moved = list.flatMap(e => changed(e).filter(d => d >= today && !state.days[d].at[e.id].skip).map(d => ({ ...e, ...state.days[d].at[e.id], id: `${e.id}-${d}`, date: d, repeat: '' })));
  for (const e of [...list, ...moved]) {
    const { text, links } = splitLinks(e.title);
    // правило «Пн–Пт» має починатися з буднього дня
    let date = e.date; if (e.repeat === 'work') while ([0, 6].includes(new Date(date + 'T12:00').getDay())) date = addDays(date, 1);
    out.push('BEGIN:VEVENT', `UID:${e.id}@plan-2027`, `DTSTAMP:${stampNow}`);
    if (e.time) out.push(`DTSTART:${at(date, mins(e.time))}`, `DTEND:${at(date, mins(e.time) + e.dur)}`);
    else out.push(`DTSTART;VALUE=DATE:${d8(date)}`, `DTEND;VALUE=DATE:${d8(addDays(date, 1))}`);
    if (e.repeat) out.push('RRULE:' + RULE[e.repeat]);
    for (const d of changed(e)) out.push(e.time ? `EXDATE:${at(d, mins(e.time))}` : `EXDATE;VALUE=DATE:${d8(d)}`);
    out.push('SUMMARY:' + esc(text || e.title));
    const note = [e.note, ...links].filter(Boolean).join('\n'); if (note) out.push('DESCRIPTION:' + esc(note));
    // запис на весь день: нагадати о 9 ранку
    out.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(text || e.title), `TRIGGER:${e.time ? `-PT${before}M` : 'PT9H'}`, 'END:VALARM', 'END:VEVENT');
  }
  return { text: [...out, 'END:VCALENDAR', ''].map(fold).join('\r\n'), count: list.length };
}
