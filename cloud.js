// Коли й що синхронізувати. Фото дошки лежать на пристрої в IndexedDB, у спільне сховище йдуть окремими файлами.
import { state, afterSave, mergeRemote, goneNotes } from './store.js';
import { isPhoto } from './logic.js';
import * as sync from './sync.js';
const ON = 'plan2027-sync-on';
export const cloud = { ready: false, on: false, busy: false, at: 0, error: '' };
export const photos = new Map(); // id нотатки -> data:image

const db = new Promise((res, rej) => {
  const r = indexedDB.open('plan2027', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('photos');
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
db.catch(() => {}); // помилку покаже перша ж дія з фото
async function tx(mode, fn) {
  const t = (await db).transaction('photos', mode), q = fn(t.objectStore('photos'));
  return new Promise((res, rej) => { t.oncomplete = () => res(q.result); t.onerror = t.onabort = () => rej(t.error); });
}
export async function putPhoto(id, url) { await tx('readwrite', s => s.put(url, id)); photos.set(id, url); }
export async function dropPhoto(id) { photos.delete(id); await tx('readwrite', s => s.delete(id)); }
const photoNotes = () => state.boards.flatMap(b => b.notes).filter(n => n.photo).map(n => n.id);
// зменшити: повний знімок із телефона важить у десятки разів більше
export async function shrink(file) {
  const im = await createImageBitmap(file), k = Math.min(1, 1100 / Math.max(im.width, im.height));
  const c = Object.assign(document.createElement('canvas'), { width: Math.max(1, im.width * k), height: Math.max(1, im.height * k) }), x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', .82);
}

let timer, notify = () => {}, busyUi = () => false;
const schedule = (ms = 0) => { clearTimeout(timer); timer = setTimeout(syncNow, ms); };
const redraw = () => (busyUi() ? setTimeout(redraw, 1000) : notify(true)); // не збити перетягування чи набір тексту
class Wait extends Error {}
export async function syncNow() {
  if (!cloud.on || cloud.busy) return;
  if (busyUi()) return schedule(4000);
  cloud.busy = true; clearTimeout(timer);
  let again = 0;
  try {
    await sync.syncState(remote => {
      if (busyUi()) throw new Wait(); // відкрите вікно або текст у полі тримається за старі дані
      const r = mergeRemote(remote);
      if (r.got) notify(true); // одразу: екран не має триматися за старі дані
      return r;
    });
    if (await syncPhotos()) redraw();
    Object.assign(cloud, { at: Date.now(), error: '' });
  } catch (e) {
    if (e instanceof Wait) again = 4000;
    else { cloud.error = e.message || 'невідома помилка'; again = e.kind === 'limit' ? 120e3 : e.kind === 'offline' ? 20e3 : 0; }
  }
  cloud.busy = false; notify(false);
  if (dirty) { dirty = false; again = 500; }
  if (again) schedule(again);
}
let dirty = false;
async function syncPhotos() {
  const live = photoNotes(), gone = goneNotes().filter(id => !live.includes(id));
  for (const id of gone) if (photos.has(id)) await dropPhoto(id);
  if (!live.length && !gone.length) return false;
  const there = await sync.listPhotos(); let got = false;
  for (const id of gone) if (there.has(id)) await sync.dropPhoto(id, there.get(id));
  for (const id of live) {
    if (!there.has(id)) { if (photos.has(id)) await sync.pushPhoto(id, photos.get(id)); }
    else if (!photos.has(id)) { const url = await sync.pullPhoto(id); if (isPhoto(url)) { await putPhoto(id, url); got = true; } }
  }
  return got;
}
const flag = v => { try { v ? localStorage.setItem(ON, '1') : localStorage.removeItem(ON); } catch {} };
export async function turnOn() { cloud.on = true; flag(true); await syncNow(); }
export function turnOff() { cloud.on = false; cloud.error = ''; flag(false); clearTimeout(timer); }
export async function join(code, password) { await sync.connectByCode(code, password); cloud.ready = true; await turnOn(); }

export async function startCloud({ changed, busy }) {
  notify = changed; busyUi = busy;
  afterSave(() => { if (cloud.busy) dirty = true; else if (cloud.on) schedule(2500); });
  try { const d = await db; await new Promise((res, rej) => {
    const q = d.transaction('photos').objectStore('photos').openCursor();
    q.onsuccess = () => { const c = q.result; if (!c) return res(); photos.set(c.key, c.value); c.continue(); }; q.onerror = () => rej(q.error);
  }); } catch {}
  try { cloud.ready = await sync.restore(); } catch {}
  try { cloud.on = cloud.ready && localStorage.getItem(ON) === '1'; } catch {}
  if (photos.size) redraw(); else changed(false);
  syncNow();
  addEventListener('online', () => schedule());
  document.addEventListener('visibilitychange', () => schedule());
  setInterval(() => { if (!document.hidden) syncNow(); }, 60e3);
}
