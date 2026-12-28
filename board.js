// Дошка: нотатки на полотні, яке тягнеться й масштабується мишею або пальцями.
import { state } from './store.js';
import { uid } from './logic.js';
import { photos, putPhoto, dropPhoto, shrink } from './cloud.js';
import { h, btn, pen, persist, commit, openForm, switcher } from './ui.js';

let current;
const views = {}; // положення полотна, поки сайт відкритий
let linking = false, from = null;
const clamp = z => Math.min(2.5, Math.max(.25, z));

export function boardView() {
  const board = state.boards.find(b => b.id === current) || state.boards[0];
  if (current !== board.id) { current = board.id; linking = false; from = null; }

  const lines = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  lines.setAttribute('aria-hidden', 'true');
  const world = h('div', { className: 'world' }, lines);
  const port = h('div', { className: 'port', role: 'region', 'aria-label': 'Полотно дошки' }, world);
  const status = h('p', { className: 'status', role: 'status' });
  const els = {};

  const place = () => {
    const v = views[board.id];
    world.style.transform = `translate(${v.x}px,${v.y}px) scale(${v.z})`;
    port.style.backgroundPosition = `${v.x}px ${v.y}px`;
    port.style.backgroundSize = `${v.z * 120}px ${v.z * 120}px, ${v.z * 120}px ${v.z * 120}px, ${v.z * 24}px ${v.z * 24}px, ${v.z * 24}px ${v.z * 24}px`;
  };
  const middle = n => [n.x + els[n.id].offsetWidth / 2, n.y + els[n.id].offsetHeight / 2];
  const drawLines = () => {
    const byId = Object.fromEntries(board.notes.map(n => [n.id, n]));
    lines.replaceChildren(...board.links.map(([a, b]) => {
      const l = document.createElementNS(lines.namespaceURI, 'line');
      const [x1, y1] = middle(byId[a]), [x2, y2] = middle(byId[b]);
      for (const [k, v] of Object.entries({ x1, y1, x2, y2 })) l.setAttribute(k, v);
      return l;
    }));
  };
  const put = n => { els[n.id].style.left = n.x + 'px'; els[n.id].style.top = n.y + 'px'; };
  const zoom = (k, cx = port.clientWidth / 2, cy = port.clientHeight / 2) => {
    const v = views[board.id], z = clamp(v.z * k);
    v.x = cx - (cx - v.x) * z / v.z; v.y = cy - (cy - v.y) * z / v.z; v.z = z;
    place();
  };
  const fit = (least = .25) => {
    const boxes = board.notes.map(n => [n.x, n.y, n.x + els[n.id].offsetWidth, n.y + els[n.id].offsetHeight]);
    const [x0, y0] = [0, 1].map(i => Math.min(...boxes.map(b => b[i])));
    const [x1, y1] = [2, 3].map(i => Math.max(...boxes.map(b => b[i])));
    if (!boxes.length) views[board.id] = { x: 0, y: 0, z: 1 };
    else {
      const z = Math.max(least, Math.min(1, (port.clientWidth - 32) / (x1 - x0), (port.clientHeight - 32) / (y1 - y0)));
      views[board.id] = { z, x: Math.max(16 - x0 * z, (port.clientWidth - (x0 + x1) * z) / 2), y: Math.max(16 - y0 * z, (port.clientHeight - (y0 + y1) * z) / 2) };
    }
    place();
  };

  const say = () => {
    status.textContent = !linking ? '' : from ? 'Тепер торкнись другої. Якщо лінія вже є, вона зникне.' : 'Торкнись першої нотатки.';
    linkBtn.setAttribute('aria-pressed', linking);
    for (const n of board.notes) els[n.id].classList.toggle('picked', n.id === from);
  };
  const pick = n => {
    if (!linking) return;
    if (!els[from]) from = n.id;
    else if (from === n.id) from = null;
    else {
      const same = l => l.includes(from) && l.includes(n.id);
      if (board.links.some(same)) board.links = board.links.filter(l => !same(l));
      else board.links.push([from, n.id]);
      from = null; linking = false;
      persist(); drawLines();
    }
    say();
  };
  const linkBtn = btn('З’єднати', () => { linking = !linking; from = null; say(); });

  const fields = n => [['text', n?.photo ? 'Підпис (можна без нього)' : 'Текст', 'textarea', { required: !n?.photo }], ['color', 'Колір', 'color']];
  const edit = n => openForm({ title: n.photo ? 'Фото' : 'Нотатка', fields: fields(n), value: n, k: 'n' + n.id, save: v => Object.assign(n, v), del: () => {
    board.notes = board.notes.filter(x => x !== n);
    board.links = board.links.filter(l => !l.includes(n.id));
    if (from === n.id) from = null;
    if (n.photo) dropPhoto(n.id).catch(() => {});
  } });
  const push = val => {
    // дошку шукаємо наново: поки зменшувалось фото, синхронізація могла оновити план
    const notes = (state.boards.find(b => b.id === board.id) || board).notes, v = views[board.id], step = notes.length % 6 * 22; // щоб нові не лягали точно одна на одну
    notes.push({ id: uid(), x: Math.round((port.clientWidth / 2 - v.x) / v.z - 80 + step), y: Math.round((port.clientHeight / 2 - v.y) / v.z - 40 + step), ...val });
  };
  const add = () => openForm({ title: 'Нова нотатка', fields: fields(), value: { color: 'yellow' }, k: 'n-add', save: push });
  const file = h('input', { type: 'file', accept: 'image/*', multiple: true, className: 'sr', tabIndex: -1, 'aria-hidden': 'true', onchange: async () => {
    let bad = '';
    for (const f of file.files) {
      const id = uid();
      try { await putPhoto(id, await shrink(f)); } catch { bad = f.name; continue; }
      push({ id, text: '', color: 'grey', photo: true });
      persist();
    }
    commit();
    if (bad) setTimeout(() => document.querySelector('.v-board .status')?.append(`Не вдалося додати «${bad}»: це не фото або в браузері мало місця.`)); // після перемальовування дошки
  } });

  for (const n of board.notes) {
    const el = els[n.id] = h('div', { className: `note c-${n.color}`, tabIndex: 0, role: 'group', 'aria-label': `${n.photo ? 'Фото' : 'Нотатка'}: ${n.text}. Стрілки рухають, Enter відкриває`, 'data-k': 'note' + n.id, ondblclick: () => { if (!linking) edit(n); } },
      n.photo && (photos.has(n.id) ? h('img', { src: photos.get(n.id), alt: '', draggable: false, onload: drawLines }) : h('small', {}, 'Фото ще не завантажилось')), n.text && h('span', {}, n.text), pen(n.text || 'фото', 'n' + n.id, () => edit(n)));
    el.dataset.id = n.id;
    el.onkeydown = e => {
      if (e.target !== el) return;
      const by = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[e.key];
      if (by) { e.preventDefault(); n.x += by[0]; n.y += by[1]; put(n); drawLines(); persist(); }
      if (e.key === 'Enter') { e.preventDefault(); linking ? pick(n) : edit(n); }
    };
    put(n);
    world.append(el);
  }

  // один палець або миша: тягнути нотатку чи полотно; два пальці: масштаб
  const points = new Map();
  let act = null;
  const at = e => { const r = port.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  port.onpointerdown = e => {
    if (e.button || e.target.closest('button')) return;
    points.set(e.pointerId, at(e));
    const id = e.target.closest('.note')?.dataset.id;
    if (points.size > 1 && act?.moved) persist();
    act = { note: points.size === 1 ? board.notes.find(n => n.id === id) : null, start: at(e), moved: false };
  };
  port.onpointermove = e => {
    const old = points.get(e.pointerId);
    if (!old) return;
    const p = at(e), v = views[board.id];
    if (points.size === 2) {
      for (const id of points.keys()) port.setPointerCapture(id);
      const [, other] = [...points].find(([id]) => id !== e.pointerId);
      points.set(e.pointerId, p);
      v.x += (p.x - old.x) / 2; v.y += (p.y - old.y) / 2;
      zoom(Math.hypot(p.x - other.x, p.y - other.y) / (Math.hypot(old.x - other.x, old.y - other.y) || 1), (p.x + other.x) / 2, (p.y + other.y) / 2);
      return;
    }
    if (points.size > 2 || (!act.moved && Math.hypot(p.x - act.start.x, p.y - act.start.y) < 5)) return;
    if (!act.moved) port.setPointerCapture(e.pointerId); // не раніше: інакше подвійний клік не дійде до нотатки
    act.moved = true;
    points.set(e.pointerId, p);
    if (act.note) { act.note.x += (p.x - old.x) / v.z; act.note.y += (p.y - old.y) / v.z; put(act.note); drawLines(); }
    else { v.x += p.x - old.x; v.y += p.y - old.y; place(); }
  };
  port.onpointerup = port.onpointercancel = e => {
    if (!points.delete(e.pointerId)) return;
    if (act.note && act.moved) persist();
    else if (act.note && e.type === 'pointerup') pick(act.note);
    act = { note: null, start: at(e), moved: true }; // палець, що лишився, далі рухає тільки полотно
  };
  port.onpointerleave = e => { if (!port.hasPointerCapture(e.pointerId)) points.delete(e.pointerId); };
  port.addEventListener('wheel', e => { e.preventDefault(); const p = at(e); zoom(Math.exp(-e.deltaY / 500), p.x, p.y); }, { passive: false });

  port.append(h('div', { className: 'zoom' },
    h('button', { type: 'button', 'aria-label': 'Зменшити', textContent: '−', onclick: () => zoom(1 / 1.25) }),
    h('button', { type: 'button', 'aria-label': 'Збільшити', textContent: '+', onclick: () => zoom(1.25) }),
    btn('Усе', () => fit())));

  // розміри нотаток відомі лише після вставки на сторінку
  queueMicrotask(() => {
    if (!port.isConnected) return;
    views[board.id] ? place() : fit(.75); // спершу так, щоб текст читався
    drawLines(); say();
  });

  return [
    h('h1', { className: 'sr', tabIndex: -1 }, 'Дошка'),
    h('div', { className: 'row tools' }, switcher(state.boards, board, id => { current = id; linking = false; from = null; }, { one: 'дошка', make: name => ({ id: uid(), name, notes: [], links: [] }) })),
    h('div', { className: 'row tools' }, h('button', { type: 'button', className: 'p', textContent: '+ нотатка', 'data-k': 'n-add', onclick: add }), btn('+ фото', () => file.click()), file, linkBtn),
    status, port,
  ];
}
