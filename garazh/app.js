'use strict';
/* Гараж: личная сервисная книжка. Приложение не знает ни одной цифры о машинах — всё вписывает владелец. */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = n => Number(n).toLocaleString('ru-RU');
const fx = (n, d) => (Number(n) + 1e-9).toLocaleString('ru-RU', { minimumFractionDigits: d, maximumFractionDigits: d });
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const today = () => iso(new Date());
const ru = s => s.split('-').reverse().join('.');
const IDEAS = ['Моторное масло', 'Воздушный фильтр', 'Салонный фильтр', 'Тормозная жидкость', 'Антифриз', 'Свечи', 'Страховка', 'Техосмотр', 'Смена шин'];

/* ---------- расчёт ---------- */
function addMonths(date, m) {
  const [y, mo, d] = date.split('-').map(Number);
  const last = new Date(y, mo - 1 + m + 1, 0).getDate(); // 31.01 + 1 мес = конец февраля
  return iso(new Date(y, mo - 1 + m, Math.min(d, last)));
}
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

/* когда делали в последний раз: самое позднее из вписанного в пункт и записей журнала */
function lastDone(rule, log) {
  const all = log.filter(e => e.rule === rule.id).map(e => ({ date: e.date, km: e.km }));
  if (rule.lastDate || rule.lastKm !== null) all.push({ date: rule.lastDate, km: rule.lastKm });
  all.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.km ?? -1) - (a.km ?? -1));
  return all[0] || { date: '', km: null };
}
const near = left => left < 0 ? ` (${nf(-left)}\u00a0дн.\u00a0назад)` : left > 0 && left <= 30 ? ` (осталось ${left}\u00a0дн.)` : '';
/* намеченная смена шин: пора, скоро или ещё далеко */
const seasonOf = t => t.season && !t.name.toLowerCase().includes(SEASON[t.season]) ? SEASON[t.season] : ''; // «Зимние» и так говорит сама за себя
const swapsOf = (tires, now) => tires.filter(t => !t.on && t.swap).map(t => { const left = days(now, t.swap); return { t, left, lv: left <= 0 ? 'bad' : left <= 30 ? 'soon' : '' }; });
function status(rule, log, curKm, now) {
  const last = lastDone(rule, log);
  const parts = [], need = [];
  let level = 'none';
  const raise = l => { const order = ['none', 'ok', 'soon', 'bad']; if (order.indexOf(l) > order.indexOf(level)) level = l; };
  let nextDate = '', leftKm = null;
  if (rule.km) {
    if (last.km === null) need.push('пробег прошлого раза');
    else if (curKm === null) need.push('пробег сейчас');
    else {
      const left = leftKm = last.km + rule.km - curKm;
      raise(left <= 0 ? 'bad' : left <= Math.min(1000, rule.km * .2) ? 'soon' : 'ok');
      parts.push(left > 0 ? 'через ' + nf(left) + ' км' : left === 0 ? 'пробег подошёл' : 'пробег превышен на ' + nf(-left) + ' км');
    }
  }
  if (rule.until) { // срок с точной датой окончания: полис, техосмотр
    nextDate = rule.until;
    const left = days(now, nextDate);
    raise(left <= 0 ? 'bad' : left <= 30 ? 'soon' : 'ok');
    parts.push((left < 0 ? 'срок прошёл ' : left === 0 ? 'срок сегодня, ' : 'действует до ') + ru(nextDate) + near(left));
  } else if (rule.months) {
    if (!last.date) need.push('дату прошлого раза');
    else {
      nextDate = addMonths(last.date, Math.min(rule.months, 1200));
      const left = days(now, nextDate);
      raise(left <= 0 ? 'bad' : left <= 30 ? 'soon' : 'ok');
      parts.push((left < 0 ? 'срок прошёл ' : left === 0 ? 'срок сегодня, ' : 'до ') + ru(nextDate) + near(left));
    }
  }
  return { level, parts, need, last, nextDate, leftKm };
}

/* Темп езды — только из своих цифр владельца: от самой ранней записи с пробегом за последний год до нынешнего пробега.
   Нужна дата, когда нынешний пробег вписан, и хотя бы 30 дней между точками. */
function pace(log, car) {
  if (car.km === null) return null;
  const pts = log.filter(e => e.km !== null).map(e => ({ date: e.date, km: e.km }));
  const same = pts.filter(p => p.km === car.km).map(p => p.date).sort().pop();
  const at = car.kmDate || same;
  if (!at) return null;
  const before = pts.filter(p => p.date < at && p.km < car.km).sort((a, b) => a.date.localeCompare(b.date) || a.km - b.km);
  const start = before.find(p => days(p.date, at) <= 365) || before[0];
  if (!start) return null;
  const span = days(start.date, at);
  if (span < 30) return null;
  return { perDay: (car.km - start.km) / span, at, span };
}
const MONTHS = ['январе', 'феврале', 'марте', 'апреле', 'мае', 'июне', 'июле', 'августе', 'сентябре', 'октябре', 'ноябре', 'декабре'];
const foreDate = (left, p) => !p || left === null || left <= 0 || !(p.perDay > 0) ? '' : iso(new Date(Date.parse(p.at + 'T12:00') + Math.round(left / p.perDay) * 864e5));
function forecast(left, p, now) {
  const when = foreDate(left, p);
  if (!when) return '';
  const d = new Date(when + 'T12:00');
  const n = days(now, when);
  if (n <= 0) return 'при вашем темпе срок мог уже подойти: обновите пробег';
  if (n < 21) return 'при вашем темпе — примерно через ' + n + '\u00a0дн.';
  return 'при вашем темпе — примерно в ' + MONTHS[d.getMonth()] + (when.slice(0, 4) !== now.slice(0, 4) ? ' ' + when.slice(0, 4) : '');
}

/* Расход считаем только между двумя заправками до полного с пробегом: литры, залитые после первой, сгорели на этом отрезке.
   Нет таких пар или владелец отметил пропуск — не считаем вовсе. */
function fuelStats(log) {
  const fills = log.filter(e => e.liters !== null).sort((a, b) => a.date.localeCompare(b.date) || (a.km ?? Infinity) - (b.km ?? Infinity));
  const segs = [], per = {};
  let anchor = null, l = 0, cost = 0, costOk = true, order = false;
  for (const f of fills) {
    if (f.missed) anchor = null;
    if (anchor) {
      l += f.liters;
      if (f.cost === null) costOk = false; else cost += f.cost;
      if (f.full && f.km !== null) {
        const dist = f.km - anchor.km;
        if (dist > 0 && l > 0) { segs.push({ dist, l, cost: costOk ? cost : null }); per[f.id] = l / dist * 100; }
        else order = true;
      }
    }
    if (f.full && f.km !== null) { anchor = f; l = 0; cost = 0; costOk = true; }
  }
  const sum = (a, k) => a.reduce((x, s) => x + s[k], 0);
  const priced = segs.filter(s => s.cost !== null);
  const dist = sum(segs, 'dist'), pDist = sum(priced, 'dist');
  return {
    n: fills.length, segs: segs.length, dist, order, per,
    avg: dist ? sum(segs, 'l') / dist * 100 : null,
    last: segs.length ? segs[segs.length - 1].l / segs[segs.length - 1].dist * 100 : null,
    rubKm: pDist ? sum(priced, 'cost') / pDist : null, pDist
  };
}
/* Стоимость километра: все записанные расходы за период, делённые на пробег за тот же период. */
function kmCost(log, curKm, now) {
  const pts = log.filter(e => e.km !== null).sort((a, b) => a.date.localeCompare(b.date) || a.km - b.km);
  if (!pts.length) return null;
  const start = pts[0];
  const top = pts.reduce((a, e) => e.km > a.km ? e : a, start);
  const end = curKm !== null && curKm > top.km ? { km: curKm, date: now } : top;
  const dist = end.km - start.km;
  if (dist <= 0 || end.date < start.date) return null;
  const inside = log.filter(e => e.cost !== null && e.date >= start.date && e.date <= end.date);
  if (!inside.length) return null;
  const total = inside.reduce((a, e) => a + e.cost, 0);
  const fuel = inside.filter(e => e.liters !== null).reduce((a, e) => a + e.cost, 0);
  return { dist, from: start.date, to: end.date, total, fuel, perKm: total / dist };
}

/* Расходы по месяцам или годам: только суммы из журнала. */
const MON = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
function spend(log, byYear, now) {
  const len = byYear ? 4 : 7, keys = [];
  if (byYear) { const ys = log.filter(e => e.cost !== null).map(e => +e.date.slice(0, 4)); for (let y = Math.max(Math.min(...ys), +now.slice(0, 4) - 7); y <= +now.slice(0, 4); y++) keys.push(String(y)); }
  else for (let i = 11; i >= 0; i--) { const d = new Date(+now.slice(0, 4), +now.slice(5, 7) - 1 - i, 1); keys.push(iso(d).slice(0, 7)); }
  return keys.map(k => {
    const es = log.filter(e => e.cost !== null && e.date.slice(0, len) === k);
    const fuel = es.filter(e => e.liters !== null).reduce((a, e) => a + e.cost, 0);
    return { k, label: byYear ? k : MON[+k.slice(5) - 1], fuel, work: es.reduce((a, e) => a + e.cost, 0) - fuel };
  });
}
function chartHTML(log, byYear, now) {
  const months = new Set(log.filter(e => e.cost !== null).map(e => e.date.slice(0, 7)));
  if (months.size < 2) return '';
  const years = new Set([...months].map(m => m.slice(0, 4))).size > 1;
  if (!years) byYear = false;
  const rows = spend(log, byYear, now), max = Math.max(...rows.map(r => r.fuel + r.work));
  if (!max) return '';
  const W = 360, H = 150, base = 118, top = 16, slot = W / rows.length, bw = Math.min(34, slot * .66);
  const h = v => v / max * (base - top);
  const bars = rows.map((r, i) => {
    const x = i * slot + (slot - bw) / 2, hw = h(r.work), hf = h(r.fuel), sum = r.fuel + r.work;
    return `<g><title>${r.label}: ${nf(sum)} ₽</title>${hw ? `<rect class="w" x="${x.toFixed(1)}" y="${(base - hw).toFixed(1)}" width="${bw.toFixed(1)}" height="${hw.toFixed(1)}" rx="2"/>` : ''}${hf ? `<rect class="f" x="${x.toFixed(1)}" y="${(base - hw - hf).toFixed(1)}" width="${bw.toFixed(1)}" height="${hf.toFixed(1)}" rx="2"/>` : ''}<text x="${(x + bw / 2).toFixed(1)}" y="${base + 14}" text-anchor="middle">${r.label}</text>${sum === max ? `<text x="${Math.min(W - 30, Math.max(30, x + bw / 2)).toFixed(1)}" y="${top - 5}" text-anchor="middle">${nf(sum)} ₽</text>` : ''}</g>`;
  }).join('');
  const filled = rows.filter(r => r.fuel + r.work), total = rows.reduce((a, r) => a + r.fuel + r.work, 0), best = rows.find(r => r.fuel + r.work === max);
  const hasFuel = rows.some(r => r.fuel);
  const text = `${byYear ? 'По годам' : 'За 12 месяцев'}: ${nf(total)} ₽. Больше всего: ${best.label}${byYear ? '' : ' ' + best.k.slice(0, 4)}, ${nf(max)} ₽.${filled.length > 1 ? ` В среднем ${nf(Math.round(total / filled.length))} ₽ за ${byYear ? 'год' : 'месяц'} с записями.` : ''}`;
  return `<div class="row"><b>Расходы</b>${years ? `<button class="small" data-years="${byYear ? '' : '1'}">${byYear ? 'По месяцам' : 'По годам'}</button>` : ''}</div>
<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(text)}"><line x1="0" x2="${W}" y1="${base + .5}" y2="${base + .5}" stroke="var(--line)"/>${bars}</svg>
<p class="muted">${hasFuel ? '<span class="key" style="margin-left:0;background:var(--signal)"></span>работы и покупки<span class="key" style="background:var(--muted)"></span>топливо<br>' : ''}${esc(text)}</p>`;
}

/* ---------- хранение ---------- */
const FMT = 5; // номер формата записей: старый код не должен открывать и перезаписывать записи нового
const empty = () => ({ fmt: FMT, others: [], pos: 0, car: { name: '', km: null, kmDate: '' }, rules: [], log: [], hood: { img: '', marks: [] }, parts: [], tires: [], lists: [], backup: { date: '', dirty: false, snooze: '' } });
const dec = v => (v === '' || v === null || v === undefined || typeof v === 'boolean' || !Number.isFinite(+v) || +v <= 0) ? null : Math.round(+v * 100) / 100;
const obj = a => (Array.isArray(a) ? a : []).filter(v => v && typeof v === 'object');
const num = v => (v === '' || v === null || v === undefined || !Number.isFinite(+v) || +v < 0) ? null : Math.round(+v);
const date = v => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : '';
const str = (v, n = 200) => typeof v === 'string' ? v.slice(0, n) : '';
const img = v => typeof v === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : '';
/* photo — первое фото, как в прежних версиях; photos — остальные */
const photosOf = e => ({ photo: img(e.photo), photos: (Array.isArray(e.photos) ? e.photos : []).map(img).filter(Boolean).slice(0, MAXPH - 1) });
/* копия из файла — чужие данные: берём только известные поля нужного вида */
function clean(x, nested) {
  if (!x || typeof x !== 'object' || !Array.isArray(x.rules) || !Array.isArray(x.log)) throw new Error('не та копия');
  if (num(x.fmt) > FMT) throw new Error('новее'); // молча выбросили бы поля, которых этот код не знает
  /* others — остальные машины, pos — место открытой в общем списке; сама открытая лежит сверху, как в старых копиях */
  const others = nested ? [] : obj(x.others).filter(c => Array.isArray(c.rules) && Array.isArray(c.log)).map(c => pick(clean(c, true)));
  return {
    fmt: FMT, others, pos: Math.min(others.length, num(x.pos) || 0),
    parts: obj(x.parts).map(p => ({ id: str(p.id, 30) || uid(), name: str(p.name, 80), code: str(p.code, 80), note: str(p.note, 300), ...photosOf(p) })),
    tires: obj(x.tires).map(t => ({ id: str(t.id, 30) || uid(), name: str(t.name, 80), season: ['summer', 'winter', 'all'].includes(t.season) ? t.season : '', size: str(t.size, 80), place: str(t.place, 120), km: num(t.km) || 0, on: t.on === true, onKm: t.on === true ? num(t.onKm) : null, note: str(t.note, 300), swap: t.on === true ? '' : date(t.swap) })), // swap — дата, к которой владелец сам наметил поставить комплект
    car: { name: str(x.car?.name, 60), km: num(x.car?.km), kmDate: date(x.car?.kmDate) },
    rules: obj(x.rules).map(r => ({ id: str(r.id, 30) || uid(), name: str(r.name, 80), km: num(r.km), months: num(r.months), lastKm: num(r.lastKm), lastDate: date(r.lastDate), until: date(r.until) })),
    log: obj(x.log).map(e => {
      const liters = dec(e.liters); // литры есть только у заправок; у записей старого формата их нет
      return { id: str(e.id, 30) || uid(), date: date(e.date) || today(), km: num(e.km), what: str(e.what, 120), cost: num(e.cost), note: str(e.note, 500), rule: str(e.rule, 30), ...photosOf(e),
        liters, full: liters !== null && e.full === true, missed: liters !== null && e.missed === true };
    }),
    /* списки проверок общие для всех машин, лежат рядом с отметкой о копии */
    lists: nested ? [] : obj(x.lists).map(l => ({ id: str(l.id, 30) || uid(), name: str(l.name, 80), items: obj(l.items).map(i => ({ id: str(i.id, 30) || uid(), text: str(i.text, 200), done: i.done === true })) })),
    hood: { img: img(x.hood?.img), marks: obj(x.hood?.marks).map(m => ({ x: Math.min(100, Math.max(0, +m.x || 0)), y: Math.min(100, Math.max(0, +m.y || 0)), text: str(m.text, 80) })) },
    /* в старых записях отметки о копии нет: считаем, что копию пора сделать */
    backup: { date: date(x.backup?.date), dirty: x.backup?.dirty !== false, snooze: date(x.backup?.snooze) }
  };
}
const MAXPH = 6;
const pics = e => [e.photo, ...(e.photos || [])].filter(Boolean);
const pick = c => ({ car: c.car, rules: c.rules, log: c.log, hood: c.hood, parts: c.parts || [], tires: c.tires || [] });
const garage = () => { const all = [...S.others]; all.splice(S.pos, 0, pick(S)); return all; };
function openCar(all, i) { Object.assign(S, all[i], { pos: i, others: all.filter((_, k) => k !== i) }); filter = 'all'; query = ''; $('q').value = ''; }
let db, S = empty(), demo = null; // demo — свои записи, отложенные на время примера
function open() {
  return new Promise((res, rej) => {
    const q = indexedDB.open('garazh', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('kv');
    q.onsuccess = () => res(q.result);
    q.onerror = () => rej(q.error);
  });
}
/* rev лежит рядом с записями и меняется при каждой записи; known — те, что эта вкладка прочла или записала сама.
   Незнакомый rev в базе значит, что другая вкладка записала новее. */
const known = new Set();
let lateTimer = 0, trouble = '';
const other = 'BroadcastChannel' in window ? new BroadcastChannel('garazh') : null;
function save(kept, late) {
  if (undoSnap) dropUndo(); // «Вернуть» откатывает записи целиком: после любой новой правки снимок устарел
  if (demo) { render(); return; } // пример живёт только на экране
  if (!kept) S.backup.dirty = true;
  render();
  clearTimeout(lateTimer);
  if (late) lateTimer = setTimeout(() => write(), 300); else write(); // пока набирают пробег, не переписываем всю базу на каждую цифру
}
function write(leaving) {
  clearTimeout(lateTimer);
  lateTimer = 0;
  if (!db) return;
  const mine = demo || S, next = uid();
  known.add(next);
  let foreign = false;
  const t = db.transaction('kv', 'readwrite'), kv = t.objectStore('kv');
  const both = () => { kv.put(mine, 'state'); kv.put(next, 'rev'); };
  if (leaving === true) { both(); t.commit?.(); } // страница закрывается: ответа на чтение она уже не дождётся
  else kv.get('rev').onsuccess = e => {
    if (!known.has(e.target.result ?? null)) { foreign = true; t.abort(); return; } // не затираем то, что записала другая вкладка
    both();
  };
  t.oncomplete = () => { other?.postMessage(next); if (trouble) { trouble = ''; render(); } };
  t.onabort = () => {
    if (foreign) { refresh().then(() => alert('Записи только что изменились в другой вкладке. Здесь показаны свежие, повторите последнее действие.')); return; }
    trouble = 'Последние изменения не сохранились: в браузере не хватает места. Сохраните копию, потом уберите лишние фото. Пока страница открыта, записи целы.';
    render();
    scrollTo(0, 0);
  };
}
const flush = leaving => { if (lateTimer) write(leaving); };
const kvGet = key => new Promise((res, rej) => { const q = db.transaction('kv').objectStore('kv').get(key); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
/* подтянуть записи, если их изменила другая вкладка; открытая здесь машина остаётся открытой. false — её больше нет */
async function refresh() {
  if (!db || trouble) return true;
  flush();
  const r = await kvGet('rev') ?? null;
  if (known.has(r)) return true;
  const saved = await kvGet('state');
  if (!saved || lateTimer) return true;
  const now = demo || S, was = { pos: now.pos, n: now.others.length, name: now.car.name };
  let next;
  try { next = clean(saved); } catch { db = null; trouble = 'Записи изменила более новая версия Гаража. Обновите страницу.'; render(); return false; }
  known.add(r);
  dropUndo();
  const keep = S;
  S = next;
  const all = garage(), i = next.others.length === was.n ? was.pos : all.findIndex(c => c.car.name === was.name);
  if (i >= 0 && i !== S.pos) Object.assign(S, all[i], { pos: i, others: all.filter((_, k) => k !== i) });
  if (demo) { demo = S; S = keep; }
  render();
  return i >= 0;
}
if (other) other.onmessage = () => { if (!$('dlg').open) refresh(); };
addEventListener('pagehide', () => flush(true));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) flush(true);
  else if (!$('dlg').open) refresh().then(render); // заодно пересчитать сроки: приложение могло пролежать открытым несколько дней
});

/* фото уменьшаем, чтобы не забить память телефона */
async function shrink(file, side) {
  const url = URL.createObjectURL(file);
  try {
    const im = new Image();
    im.src = url;
    await im.decode();
    const k = Math.min(1, side / Math.max(im.width, im.height));
    const c = document.createElement('canvas');
    c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', .75);
  } finally { URL.revokeObjectURL(url); }
}

/* ---------- экран ---------- */
const PAGE = 40;
let logMax = PAGE;
const thumbs = (list, key, name) => list.length ? `<div class="pics">${list.map((ph, i) => `<button class="pic" data-pic="${esc(key)}:${i}" aria-label="Открыть фото ${i + 1} из ${list.length}: ${esc(name)}"><img class="photo" src="${ph}" alt=""></button>`).join('')}</div>` : '';
const opened = new Set(); // какие строки развёрнуты: экран перерисовывается целиком
document.addEventListener('toggle', e => { const k = e.target.dataset?.key; if (k && e.target.isConnected) opened[e.target.open ? 'add' : 'delete'](k); }, true);
/* после перерисовки возвращаем фокус на ту же кнопку: иначе с клавиатуры каждый раз начинать сначала */
function render() {
  const f = document.activeElement, own = f && f.closest('main') && !f.id && Object.entries(f.dataset)[0];
  draw();
  if (own && !f.isConnected) document.querySelector(`main [data-${own[0].replace(/[A-Z]/g, c => '-' + c.toLowerCase())}="${CSS.escape(own[1])}"]`)?.focus({ preventScroll: true });
}
function draw() {
  const all = garage();
  const fresh = !demo && all.length === 1 && !S.rules.length && !S.log.length && !S.car.name && S.car.km === null && !S.hood.img;
  $('intro').hidden = !fresh;
  $('dueBody').hidden = fresh;
  $('demoBar').hidden = !demo;
  $('trouble').hidden = !trouble;
  $('troubleText').textContent = trouble;
  $('troubleSave').hidden = !!demo || fresh;
  $('demoOn2').hidden = !!demo;
  $('carTitle').textContent = S.car.name || 'Моя машина';
  $('cars').hidden = all.length < 2;
  $('cars').innerHTML = all.map((c, i) => {
    const due = c.rules.some(r => status(r, c.log, c.car.km, today()).level === 'bad') || swapsOf(c.tires, today()).some(x => x.lv === 'bad');
    return `<button data-car="${i}" aria-pressed="${i === S.pos}">${esc(c.car.name || 'Машина ' + (i + 1))}${due ? ' · пора' : ''}</button>`;
  }).join('');
  $('dropCar').hidden = all.length < 2;
  $('logTitle').textContent = all.length > 1 ? 'Журнал: ' + (S.car.name || 'Машина ' + (S.pos + 1)) : 'Журнал';
  if (document.activeElement !== $('carName')) $('carName').value = S.car.name;
  if (document.activeElement !== $('carKm')) $('carKm').value = S.car.km ?? '';

  const rank = { bad: 0, soon: 1, none: 2, ok: 3 };
  const label = { bad: 'пора', soon: 'скоро', ok: 'в порядке', none: 'нет данных' };
  const list = S.rules.map(r => ({ r, s: status(r, S.log, S.car.km, today()) })).sort((a, b) => rank[a.s.level] - rank[b.s.level]);
  const swaps = swapsOf(S.tires, today());
  const p = pace(S.log, S.car), cnt = l => list.filter(x => x.s.level === l).length + swaps.filter(x => x.lv === l).length;
  const sumBits = [cnt('bad') ? `<span class="bad">Пора: ${cnt('bad')}</span>` : '', cnt('soon') ? `<span class="soon">Скоро: ${cnt('soon')}</span>` : '', cnt('ok') ? `<span class="ok">В порядке: ${cnt('ok')}</span>` : '', cnt('none') ? `<span class="none">Нет данных: ${cnt('none')}</span>` : ''].filter(Boolean);
  /* когда ничего не пора — говорим это прямо и называем ближайшее дело: по дате срока или по прогнозу из темпа */
  const calm = !cnt('bad') && !cnt('soon') && cnt('ok') > 0;
  const next = list.filter(x => x.s.level === 'ok').map(x => { const f = foreDate(x.s.leftKm, p); const byKm = f && (!x.s.nextDate || f < x.s.nextDate); return { name: x.r.name, d: byKm ? f : x.s.nextDate, t: byKm ? forecast(x.s.leftKm, p, today()).replace('при вашем темпе — ', '') : 'до ' + ru(x.s.nextDate) }; }).concat(swaps.map(x => ({ name: 'смена шин «' + x.t.name + '»', d: x.t.swap, t: ru(x.t.swap) }))).filter(x => x.d && x.d > today()).sort((a, b) => a.d.localeCompare(b.d))[0];
  $('sum').innerHTML = calm ? `<span class="ok" style="white-space:normal">Сейчас ничего не пора.</span>${next ? ` Ближайшее: ${esc(next.name)}, ${next.t}.` : ''}${cnt('none') ? ` <span class="none">Нет данных: ${cnt('none')}</span>` : ''}` : sumBits.join(' ');
  $('sum').hidden = !calm && list.length + swaps.filter(x => x.lv).length < 2;
  const hint = [];
  const kmAge = S.car.kmDate ? days(S.car.kmDate, today()) : null;
  if (S.car.km === null && S.rules.some(r => r.km)) hint.push('Впишите пробег: по нему считаются сроки в километрах.');
  else if (kmAge !== null && kmAge >= 14) hint.push(`Пробег вписан ${ru(S.car.kmDate)}. Обновите его, и сроки посчитаются точнее.`);
  const topKm = S.log.reduce((m, e) => Math.max(m, e.km ?? 0), 0);
  if (S.car.km !== null && S.car.km < topKm) hint.push(`В журнале есть пробег больше: ${nf(topKm)} км. Проверьте, где опечатка.`);
  else if (p && p.perDay > 0) hint.push(`Ваш темп: около ${nf(Math.round(p.perDay * 30.4 / 10) * 10)} км в месяц, по записям за ${p.span}\u00a0дн.`);
  $('kmHint').textContent = hint.join(' ');
  $('kmHint').hidden = !hint.length;
  $('tireDue').innerHTML = swaps.filter(x => x.lv).map(({ t, left, lv }) => {
    return `<div class="card ${lv}"><div class="row"><div><b>Смена шин: ${esc(t.name)}</b><span class="muted">${left < 0 ? 'вы наметили на ' + ru(t.swap) + ', дата прошла' : left === 0 ? 'вы наметили на сегодня' : 'вы наметили на ' + ru(t.swap) + ', осталось ' + left + '\u00a0дн.'}</span></div><span class="st ${lv}">${label[lv]}</span></div>
<div class="actions"><button class="small" data-puton="${esc(t.id)}">Поставили на машину</button><button class="small" data-tire="${esc(t.id)}">Изменить</button></div></div>`;
  }).join('');
  /* то, что в порядке, при длинном списке сворачиваем в строки: сверху остаётся только нужное сейчас */
  const slim = list.length > 3;
  $('rules').innerHTML = list.map(({ r, s }, i) => {
    const info = [...s.parts, ...(s.need.length ? ['впишите ' + s.need.join(' и ')] : [])];
    const fore = s.leftKm === null ? '' : forecast(s.leftKm, p, today());
    if (!r.km && !r.months && !r.until) info.push('впишите срок: км, месяцы или дату');
    const text = `<span class="muted">${esc(info.join(' · '))}</span>${fore ? `<span class="fore">${fore}</span>` : ''}`;
    const btns = `<div class="actions"><button class="small" data-done="${esc(r.id)}">Сделано</button><button class="small" data-rule="${esc(r.id)}">Изменить</button></div>`;
    if (slim && s.level === 'ok') return `${i && list[i - 1].s.level === 'ok' ? '' : '<h3>В порядке</h3>'}<details class="card slim" data-key="${esc(r.id)}"${opened.has(r.id) ? ' open' : ''}><summary><b>${esc(r.name)}</b><span class="muted">${esc(s.parts[0])}</span></summary>${text}${btns}</details>`;
    return `<div class="card ${s.level}"><div class="row"><div><b>${esc(r.name)}</b>${text}</div><span class="st ${s.level}">${label[s.level]}</span></div>
${btns}</div>`;
  }).join('');
  $('rulesEmpty').hidden = S.rules.length > 0;
  $('chips').innerHTML = IDEAS.filter(n => !S.rules.some(r => r.name === n)).map(n => `<button data-idea="${esc(n)}">+ ${esc(n)}</button>`).join('');
  $('chipsHead').hidden = $('chips').hidden = !$('chips').innerHTML || S.rules.length > 2; // дальше подсказки живут в окне «Новый пункт»
  $('addRule').classList.toggle('main', !S.rules.length);
  $('quick').hidden = !S.rules.length && !S.log.length;
  $('ics').hidden = !calendar().length;

  const log = [...S.log].sort((a, b) => b.date.localeCompare(a.date) || (b.km ?? 0) - (a.km ?? 0));
  const sum = (year, fuel) => log.filter(e => (!year || e.date.startsWith(year)) && (!fuel || e.liters !== null)).reduce((a, e) => a + (e.cost || 0), 0);
  const y = today().slice(0, 4);
  const hasFuel = log.some(e => e.liters !== null);
  const part = year => nf(sum(year)) + ' ₽' + (sum(year, true) ? ` (из них топливо ${nf(sum(year, true))} ₽)` : '');
  $('moneySum').textContent = `Расходы за ${y} год: ${nf(sum(y))}\u00a0₽`;
  $('total').textContent = `За ${y} год ${part(y)}, всего по журналу ${part()}.`;
  $('money').hidden = !log.length;
  $('noLog').hidden = !!log.length;
  $('report').hidden = !log.length && !S.rules.length;

  const fs = fuelStats(S.log), kc = kmCost(S.log, S.car.km, today());
  const lines = [];
  if (fs.avg !== null) {
    lines.push(`<p><span class="big">${fx(fs.avg, 1)} л/100 км</span><span class="muted">средний расход по ${nf(fs.dist)} км между заправками до полного${fs.segs > 1 ? `; на последнем отрезке ${fx(fs.last, 1)} л/100 км` : ''}</span></p>`);
    if (fs.rubKm !== null) lines.push(`<p class="muted">Топливо на километр: ${fx(fs.rubKm, 2)} ₽${fs.pDist < fs.dist ? ` (по ${nf(fs.pDist)} км, где у заправок вписана сумма)` : ''}.</p>`);
  } else if (fs.n) lines.push(`<p class="muted">Заправок записано: ${fs.n}. Расход посчитается, когда будут две заправки до полного бака с пробегом: литры между ними делятся на километры между ними.</p>`);
  if (fs.order) lines.push('<p class="muted">У части заправок пробег не больше, чем у предыдущей до полного. Такие отрезки не считаются, проверьте пробег.</p>');
  if (kc) lines.push(`<p><span class="big">${fx(kc.perKm, 2)} ₽ за км</span><span class="muted">с ${ru(kc.from)} по ${ru(kc.to)} пройдено ${nf(kc.dist)} км, записано расходов на ${nf(kc.total)} ₽${kc.fuel ? `, из них топливо ${nf(kc.fuel)} ₽` : ''}. ${hasFuel ? '' : 'Заправки не записаны, топливо в сумму не входит. '}Считается только то, что есть в журнале.</span></p>`);
  else if (log.length) lines.push('<p class="muted">Стоимость километра посчитается, когда в журнале будут записи с суммой и с разным пробегом.</p>');
  $('stats').innerHTML = lines.join('');
  $('stats').hidden = !lines.length;

  $('chart').innerHTML = chartHTML(S.log, byYear, today());
  $('chart').hidden = !$('chart').innerHTML;
  if (!hasFuel) filter = 'all';
  $('filter').hidden = !hasFuel;
  $('filter').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.filter === filter));
  $('q').hidden = log.length < 4 && !query;
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hay = e => (e.what + ' ' + e.note + ' ' + ru(e.date) + ' ' + (e.km ?? '') + ' ' + (e.cost ?? '')).toLowerCase();
  const shown = log.filter(e => (filter === 'all' || (filter === 'fuel') === (e.liters !== null)) && words.every(w => hay(e).includes(w)));
  $('noHits').hidden = !(log.length && !shown.length);
  /* длинный журнал рисуем порциями, годы разделяем заголовками */
  const page = shown.slice(0, logMax), manyYears = new Set(shown.map(e => e.date.slice(0, 4))).size > 1;
  $('more').hidden = shown.length <= logMax;
  $('more').textContent = `Показать ещё (осталось ${nf(shown.length - page.length)})`;
  $('entries').innerHTML = page.map((e, i) => {
    const year = e.date.slice(0, 4), bits = [ru(e.date)];
    if (e.km !== null) bits.push(nf(e.km) + ' км');
    if (e.cost !== null) bits.push(nf(e.cost) + ' ₽');
    if (e.liters !== null) {
      if (e.cost !== null) bits.push(fx(e.cost / e.liters, 2) + ' ₽/л');
      if (e.full) bits.push('до полного');
      if (e.missed) bits.push('до неё были незаписанные');
      if (fs.per[e.id]) bits.push('расход ' + fx(fs.per[e.id], 1) + ' л/100 км');
    }
    return `${manyYears && (!i || page[i - 1].date.slice(0, 4) !== year) ? `<h3>${year}</h3>` : ''}<div class="card"><div class="row"><div><b>${esc(e.what)}${e.liters !== null ? ' · ' + fx(e.liters, 2).replace(/,?0+$/, '') + ' л' : ''}</b><span class="muted">${bits.map(x => x.replace(/ /g, '\u00a0')).join(' · ')}</span></div><button class="small" data-log="${esc(e.id)}">Изменить</button></div>
${e.note ? `<p class="muted">${esc(e.note)}</p>` : ''}${thumbs(pics(e), 'log:' + e.id, e.what)}</div>`;
  }).join('');

  $('parts').innerHTML = S.parts.map(p => `<div class="card"><div class="row"><div><b>${esc(p.name)}</b>${p.code ? `<span class="code">${esc(p.code)}</span>` : ''}${p.note ? `<span class="muted">${esc(p.note)}</span>` : ''}</div><button class="small" data-part="${esc(p.id)}">Изменить</button></div>
${p.code ? `<div class="actions"><button class="small" data-copy="${esc(p.code)}">Скопировать артикул</button></div>` : ''}${thumbs(pics(p), 'parts:' + p.id, p.name)}</div>`).join('');
  $('tires').innerHTML = S.tires.map(t => {
    const run = tireRun(t), bits = [seasonOf(t), t.size].filter(Boolean);
    const info = [run ? 'прошли ' + nf(run) + ' км' : '', t.on ? (t.onKm === null || S.car.km === null ? 'впишите пробег машины, чтобы считался пробег комплекта' : '') : t.place ? 'лежат: ' + t.place : '', !t.on && t.swap ? 'наметили поставить ' + ru(t.swap) : ''].filter(Boolean);
    return `<div class="card${t.on ? ' ok' : ''}"><div class="row"><div><b>${esc(t.name)}</b>${bits.length ? `<span>${esc(bits.join(' · '))}</span>` : ''}${info.length ? `<span class="muted">${esc(info.join(' · '))}</span>` : ''}${t.note ? `<span class="muted">${esc(t.note)}</span>` : ''}</div>${t.on ? '<span class="st ok">стоят сейчас</span>' : ''}</div>
<div class="actions">${t.on ? '' : `<button class="small" data-puton="${esc(t.id)}">Поставили на машину</button>`}<button class="small" data-tire="${esc(t.id)}">Изменить</button></div></div>`;
  }).join('');
  $('lists').innerHTML = S.lists.map(l => {
    const done = l.items.filter(i => i.done).length;
    return `<div class="card list"><div class="row"><div><b>${esc(l.name)}</b><span class="muted">${l.items.length ? `отмечено ${done} из ${l.items.length}` : 'пунктов пока нет'}</span></div><button class="small" data-list="${esc(l.id)}">Изменить</button></div>
${l.items.map(i => `<label class="check${i.done ? ' done' : ''}"><input type="checkbox" data-item="${esc(l.id)}:${esc(i.id)}"${i.done ? ' checked' : ''}><span>${esc(i.text)}</span></label>`).join('')}
${done ? `<div class="actions"><button class="small" data-reset="${esc(l.id)}">Снять все отметки</button></div>` : ''}</div>`;
  }).join('');
  $('listIdeas').innerHTML = LIST_IDEAS.filter(n => !S.lists.some(l => l.name === n)).map(n => `<button data-list-idea="${esc(n)}">+ ${esc(n)}</button>`).join('');

  $('hoodBox').hidden = !S.hood.img;
  if (S.hood.img) $('hoodImg').src = S.hood.img;
  $('hoodBox').querySelectorAll('.spot').forEach(b => b.remove());
  S.hood.marks.forEach((m, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'spot'; b.textContent = i + 1; b.dataset.mark = i;
    b.style.left = m.x + '%'; b.style.top = m.y + '%';
    b.setAttribute('aria-label', (i + 1) + '. ' + m.text);
    $('hoodBox').append(b);
  });
  $('marks').innerHTML = S.hood.marks.map((m, i) => `<div class="card row"><button class="small" data-show="${i}">${i + 1}. ${esc(m.text)}</button><button class="small" data-edit-mark="${i}">Изменить</button></div>`).join('');
  const count = f => all.reduce((n, c) => n + f(c), 0);
  const bytes = count(c => c.hood.img.length + [...c.log, ...c.parts].reduce((n, e) => n + pics(e).reduce((m, ph) => m + ph.length, 0), 0));
  $('copyInfo').textContent = `Сейчас: ${all.length > 1 ? 'машин ' + all.length + ', ' : ''}пунктов ${count(c => c.rules.length)}, записей ${count(c => c.log.length)}, меток на фото ${count(c => c.hood.marks.length)}, расходников ${count(c => c.parts.length)}, комплектов шин ${count(c => c.tires.length)}, списков проверок ${S.lists.length}.${bytes > 3e5 ? ` Копия займёт около ${fx(bytes / 1e6, 1)} МБ: почти всё это фото.` : ''}`;

  const b = S.backup, items = all.reduce((n, c) => n + c.rules.length + c.log.length + c.hood.marks.length + c.parts.length + c.tires.length, 0) + S.lists.length;
  $('copyDate').textContent = !items ? '' : b.date ? `Последняя копия сохранена ${ru(b.date)}${b.dirty ? ', с тех пор записи менялись' : ', с тех пор записи не менялись'}.` : 'С этого устройства копия ещё не сохранялась.';
  const old = !b.date || days(b.date, today()) >= 30, quiet = b.snooze && days(b.snooze, today()) < 7;
  $('remind').hidden = !(b.dirty && items >= 3 && old && !quiet);
  $('remindText').textContent = b.date ? `Последняя копия записей сохранена ${ru(b.date)}, с тех пор они менялись.` : 'Записи хранятся только в этом браузере. Сохраните копию в файл, чтобы не потерять их.';
  if (!$('reportView').hidden) renderReport();
}

/* ---------- отчёт: только то, что вписал владелец ---------- */
function renderReport() {
  const cost = $('repCost').checked, photos = $('repPhoto').checked, extra = $('repParts').checked;
  const row = e => `<div class="rep"><div>${ru(e.date)}<span class="muted">${e.km !== null ? nf(e.km) + ' км' : 'пробег не записан'}</span></div><div><b>${esc(e.what)}</b>${cost && e.cost !== null ? `<span>${nf(e.cost)} ₽</span>` : ''}${e.note ? `<span class="muted">${esc(e.note)}</span>` : ''}${photos ? pics(e).map(ph => `<img class="photo" src="${ph}" alt="Фото к записи">`).join('') : ''}</div></div>`;
  const kms = S.log.filter(e => e.km !== null).map(e => e.km), dates = S.log.map(e => e.date).sort();
  const span = dates.length > 1 ? `Записи ведутся с ${ru(dates[0])} по ${ru(dates[dates.length - 1])}${kms.length > 1 && Math.max(...kms) > Math.min(...kms) ? `, пробег в записях от ${nf(Math.min(...kms))} до ${nf(Math.max(...kms))} км` : ''}.` : '';
  const partsHTML = extra && S.parts.length ? `<h3>Расходники, записанные владельцем</h3>${S.parts.map(p => `<div class="rep"><div>${esc(p.name)}</div><div>${esc(p.code) || 'артикул не записан'}${p.note ? `<span class="muted">${esc(p.note)}</span>` : ''}</div></div>`).join('')}` : '';
  const tiresHTML = extra && S.tires.length ? `<h3>Шины</h3>${S.tires.map(t => `<div class="rep"><div>${esc(t.name)}</div><div>${esc([seasonOf(t), t.size].filter(Boolean).join(' · ')) || 'без описания'}<span class="muted">${[t.on ? 'стоят сейчас' : '', tireRun(t) ? 'прошли ' + nf(tireRun(t)) + ' км по записям владельца' : ''].filter(Boolean).join(', ')}</span></div></div>`).join('')}` : '';
  const works = S.log.filter(e => e.liters === null).sort((a, b) => b.date.localeCompare(a.date) || (b.km ?? 0) - (a.km ?? 0));
  const years = [...new Set(works.map(e => e.date.slice(0, 4)))];
  document.querySelectorAll('[data-rep]').forEach(b => b.setAttribute('aria-pressed', !!b.dataset.rep === repBuyer));
  const fs = fuelStats(S.log);
  const total = works.reduce((a, e) => a + (e.cost || 0), 0);
  const rules = S.rules.map(r => {
    const last = lastDone(r, S.log);
    const every = [r.km ? 'каждые ' + nf(r.km) + ' км' : '', r.until ? 'действует до ' + ru(r.until) : r.months ? 'каждые ' + r.months + ' мес.' : ''].filter(Boolean).join(' или ');
    const was = [last.date ? ru(last.date) : '', last.km !== null ? nf(last.km) + ' км' : ''].filter(Boolean).join(', ');
    return `<div class="rep"><div>${esc(r.name)}</div><div>${every || 'срок не вписан'}<span class="muted">последний раз: ${was || 'нет записи'}</span></div></div>`;
  }).join('');
  $('repBody').innerHTML = `<h2>${repBuyer ? 'Сервисная история автомобиля' : 'Сервисная история: ' + esc(S.car.name || 'автомобиль')}</h2>
${repBuyer ? `<p class="big">${esc(S.car.name || 'Автомобиль')}</p>` : ''}
<p>Составлено ${ru(today())}.${S.car.km !== null ? ' Пробег со слов владельца: ' + nf(S.car.km) + ' км.' : ''} ${span}</p>
${repBuyer ? (works.length ? `<p>Работ записано: ${works.length}${years.length > 1 ? ', за ' + years.length + ' ' + (years.length < 5 ? 'года' : 'лет') + ' с записями' : ''}.</p>` : '') : `<h3>Работы и расходы${works.length ? ': записей ' + works.length : ''}</h3>`}
${works.length ? (repBuyer ? years.map(y => `<h3>${y} год: записей ${works.filter(e => e.date.startsWith(y)).length}</h3>` + works.filter(e => e.date.startsWith(y)).map(row).join('')).join('') : works.map(row).join('')) : '<p class="muted">Записей о работах нет.</p>'}
${cost && total ? `<p>Всего по этим записям: ${nf(total)} ₽.</p>` : ''}
${rules ? `<h3>Регулярное обслуживание</h3><p class="muted">Сроки вписаны владельцем.</p>${rules}` : ''}
${fs.avg !== null ? `<h3>Топливо</h3><p>Средний расход ${fx(fs.avg, 1)} л/100 км: посчитан по ${nf(fs.dist)} км между заправками до полного бака, заправок записано ${fs.n}.</p>` : ''}
${partsHTML}${tiresHTML}
${repBuyer ? '<p style="margin-top:28px">Владелец: ____________________ Подпись: ______________</p>' : ''}
<p class="muted">Отчёт составлен владельцем по его собственным записям в приложении «Гараж». Приложение записи не проверяет и ничего от себя не добавляет.</p>`;
}

/* ---------- формы ---------- */
let repBuyer = false, onOk, onDel, busy = false, filter = 'all', query = '', byYear = false, undoSnap = '', undoTimer = 0;
function dialog(title, html, ok, del) {
  $('dlgTitle').textContent = title;
  $('fields').innerHTML = html;
  onOk = ok; onDel = del;
  $('del').hidden = !del;
  $('dlg').showModal();
  /* на телефоне клавиатура не должна выскакивать на уже заполненном поле: чаще всего остаётся нажать «Сохранить» */
  const first = document.querySelector('#fields [data-first]');
  if (first) first.focus();
  else if (matchMedia('(pointer: coarse)').matches && document.querySelector('#fields input')?.value) document.querySelector('#form button.main').focus({ preventScroll: true });
}
const field = (label, name, value, attrs = '') => `<label>${label}<input name="${name}" value="${esc(value ?? '')}" ${attrs}></label>`;
const NUM = 'type="number" inputmode="numeric" min="0" step="1" max="99999999"';
/* пока форма открыта, записи могла обновить другая вкладка, поэтому кладём и удаляем по id */
const put = (key, x) => { const i = S[key].findIndex(y => y.id === x.id); if (i < 0) S[key].push(x); else S[key][i] = x; };
const drop = (key, x) => { S[key] = S[key].filter(y => y.id !== x.id); };
/* пробег машины поднимается по записи; если потом в записи исправили опечатку, предлагаем исправить и пробег машины */
function raiseKm(e, was) {
  if (e.km === null || (was === e.km && S.car.km !== null)) return; // пробег в записи не трогали — вписанный владельцем пробег машины не меняем
  if (S.car.km === null || e.km > S.car.km) { S.car.km = e.km; S.car.kmDate = e.date; countTires(); return; }
  if (was === null || was !== S.car.km || e.km >= was) return;
  return () => offerUndo(`Пробег машины остался ${nf(was)} км.`, '', { label: `Исправить на ${nf(e.km)}`, fn: () => { S.car.km = e.km; S.car.kmDate = e.date; save(); } });
}
const check = (label, name, on) => `<label class="check"><input type="checkbox" name="${name}"${on ? ' checked' : ''}>${label}</label>`;

function editRule(rule, name = '') {
  const r = rule || { id: uid(), name, km: null, months: null, lastKm: null, lastDate: '', until: '' };
  dialog(rule ? 'Пункт' : 'Новый пункт',
    field('За чем следим', 'name', r.name, 'required maxlength="80"') +
    (rule || name ? '' : `<div class="chips">${IDEAS.filter(n => !S.rules.some(x => x.name === n)).map(n => `<button type="button" data-idea="${esc(n)}">${esc(n)}</button>`).join('')}</div>`) +
    '<p class="muted">Как часто, по вашей сервисной книжке. Заполните то, что подходит.</p><div class="two">' +
    field('Каждые, км', 'km', r.km, NUM) + field('Каждые, месяцев', 'months', r.months, NUM) + '</div>' +
    field('Или действует до даты (полис, техосмотр)', 'until', r.until, 'type="date"') + '<p class="muted">Когда делали в последний раз</p><div class="two">' +
    field('Пробег, км', 'lastKm', r.lastKm, NUM) + field('Дата', 'lastDate', r.lastDate, `type="date" min="1950-01-01" max="${today()}"`) + '</div>',
    f => {
      Object.assign(r, { name: f.name.trim(), km: num(f.km) || null, months: num(f.months) || null, lastKm: num(f.lastKm), lastDate: date(f.lastDate), until: date(f.until) });
      put('rules', r);
    },
    rule && (() => drop('rules', rule)));
}

const photoField = (label, e) => `<label>${label}, до ${MAXPH}<input name="photo" type="file" accept="image/*" multiple></label>` +
  pics(e).map((ph, i) => `<label class="check" style="margin-bottom:8px"><input type="checkbox" name="drop${i}"><img class="thumb" src="${ph}" alt="Фото ${i + 1}">убрать это фото</label>`).join('');
async function photoTake(e, f) {
  const all = pics(e).filter((_, i) => !f['drop' + i]);
  const files = [...document.querySelector('#dlg [name=photo]').files].filter(x => x.size);
  if (all.length + files.length > MAXPH) throw new Error('много');
  for (const file of files) all.push(await shrink(file, 1200));
  return { photo: all[0] || '', photos: all.slice(1) };
}
function editLog(entry, ruleId = '', like = null) {
  const linked = S.rules.find(r => r.id === ruleId);
  const e = entry || { id: uid(), date: today(), km: S.car.km, what: like ? like.what : linked ? linked.name : '', cost: like ? like.cost : null, note: like ? like.note : '', rule: linked ? ruleId : '', photo: '', photos: [], liters: null, full: false, missed: false };
  const options = '<option value="">не из списка</option>' + S.rules.map(r => `<option value="${esc(r.id)}"${r.id === e.rule ? ' selected' : ''}>${esc(r.name)}</option>`).join('');
  dialog(entry ? 'Запись' : 'Новая запись',
    field('Что сделано или куплено', 'what', e.what, 'required maxlength="120"') +
    (linked && linked.until && !entry ? field('Новый срок действует до', 'until', '', 'type="date"') + '<p class="muted">Без новой даты в «Что пора» останется прежний срок.</p>' : '') +
    `<label>Пункт из «Что пора»<select name="rule">${options}</select></label><div class="two">` +
    field('Дата', 'date', e.date, `type="date" required min="1950-01-01" max="${today()}"`) + field('Пробег, км', 'km', e.km, NUM) + '</div>' +
    field('Сколько стоило, ₽', 'cost', e.cost, NUM) + field('Заметка: где делали, что брали', 'note', e.note, 'maxlength="500"') +
    photoField('Фото чека или детали', e) +
    (entry ? `<p><button type="button" class="small" data-again="${esc(e.id)}">Записать такую же сегодня</button></p>` : ''),
    async f => {
      const ph = await photoTake(e, f), was = entry ? e.km : null;
      Object.assign(e, { what: f.what.trim(), rule: f.rule, date: date(f.date) || today(), km: num(f.km), cost: num(f.cost), note: f.note.trim(), ...ph });
      put('log', e);
      const now = linked && S.rules.find(x => x.id === linked.id);
      if (now && date(f.until)) now.until = date(f.until);
      return raiseKm(e, was);
    },
    entry && (() => drop('log', entry)));
}

/* пробег у новой заправки не подставляем: по чужой цифре расход вышел бы выдуманным */
function editFuel(entry) {
  const e = entry || { id: uid(), date: today(), km: null, what: 'Заправка', cost: null, note: '', rule: '', photo: '', photos: [], liters: null, full: false, missed: false };
  dialog(entry ? 'Заправка' : 'Новая заправка', '<div class="two">' +
    field('Дата', 'date', e.date, `type="date" required min="1950-01-01" max="${today()}"`) + field('Пробег на заправке, км', 'km', e.km, NUM + (entry ? '' : ' data-first')) +
    field('Залито, л', 'liters', String(e.liters ?? '').replace('.', ','), 'inputmode="decimal" autocomplete="off" maxlength="9" required') + field('Сумма, ₽', 'cost', e.cost, NUM) + '</div>' +
    check('Залит полный бак', 'full', e.full) + check('Перед этой были незаписанные заправки', 'missed', e.missed) +
    '<p class="muted">Расход считается от одной заправки до полного до следующей такой же, и только если у обеих вписан пробег.</p>' +
    field('Заметка', 'note', e.note, 'maxlength="500"'),
    f => {
      const liters = dec(f.liters.replace(/\s/g, '').replace(',', '.'));
      if (liters === null) throw new Error('литры');
      const was = entry ? e.km : null;
      Object.assign(e, { date: date(f.date) || today(), km: num(f.km), liters, cost: num(f.cost), full: !!f.full, missed: !!f.missed, note: f.note.trim() });
      put('log', e);
      return raiseKm(e, was);
    },
    entry && (() => drop('log', entry)));
}

/* ---------- расходники и шины: только то, что вписал владелец ---------- */
const SEASON = { summer: 'летние', winter: 'зимние', all: 'всесезонные', '': '' };
const tireRun = t => t.km + (t.on && t.onKm !== null && S.car.km !== null && S.car.km > t.onKm ? S.car.km - t.onKm : 0);
/* комплект поставили раньше, чем вписали пробег машины: считаем с первого вписанного */
const countTires = () => S.tires.forEach(t => { if (t.on && t.onKm === null) t.onKm = S.car.km; });
function putOn(t) {
  S.tires.forEach(o => { if (o.on && o !== t) { o.km = tireRun(o); o.on = false; o.onKm = null; } });
  if (!t.on) { t.on = true; t.onKm = S.car.km; }
  t.swap = '';
}
function editPart(part) {
  const p = part || { id: uid(), name: '', code: '', note: '', photo: '', photos: [] };
  dialog(part ? 'Расходник' : 'Новый расходник',
    field('Что это', 'name', p.name, 'required maxlength="80" placeholder="например, масляный фильтр"') +
    field('Артикул или точное название', 'code', p.code, 'maxlength="80" autocapitalize="characters"') +
    field('Заметка: где брали, сколько стоил', 'note', p.note, 'maxlength="300"') + photoField('Фото упаковки или этикетки', p) +
    '<p class="muted">Артикул спишите с упаковки или из заказ-наряда: приложение его не подсказывает.</p>',
    async f => { const ph = await photoTake(p, f); Object.assign(p, { name: f.name.trim(), code: f.code.trim(), note: f.note.trim(), ...ph }); put('parts', p); },
    part && (() => drop('parts', part)));
}
function editTire(tire) {
  const t = tire || { id: uid(), name: '', season: '', size: '', place: '', km: 0, on: false, onKm: null, note: '', swap: '' };
  const opt = Object.entries({ '': 'не указан', summer: 'летние', winter: 'зимние', all: 'всесезонные' }).map(([v, l]) => `<option value="${v}"${v === t.season ? ' selected' : ''}>${l}</option>`).join('');
  dialog(tire ? 'Комплект шин' : 'Новый комплект шин',
    field('Название', 'name', t.name, 'required maxlength="80" placeholder="как зовёте сами"') +
    `<label>Сезон<select name="season">${opt}</select></label>` +
    field('Модель и размер, как на боковине', 'size', t.size, 'maxlength="80"') +
    field('Где лежат, когда сняты', 'place', t.place, 'maxlength="120" placeholder="гараж, балкон, шинный склад"') +
    field(t.on ? 'Прошли до последней установки, км' : 'Уже прошли, км', 'km', t.km || '', NUM) +
    check('Стоят на машине сейчас', 'on', t.on) + field('Напомнить поставить этот комплект, дата', 'swap', t.swap, 'type="date"') +
    '<p class="muted">Дату выбираете сами. За 30 дней до неё напоминание появится в «Что пора».</p>' + field('Заметка', 'note', t.note, 'maxlength="300"'),
    f => {
      Object.assign(t, { name: f.name.trim(), season: f.season, size: f.size.trim(), place: f.place.trim(), km: num(f.km) || 0, note: f.note.trim(), swap: date(f.swap) });
      put('tires', t);
      if (f.on) putOn(t); else if (t.on) { t.km = tireRun(t); t.on = false; t.onKm = null; }
    },
    tire && (() => drop('tires', tire)));
}

/* списки проверок: названия-подсказки без содержания, пункты пишет владелец */
const LIST_IDEAS = ['Перед дальней дорогой', 'Перед зимой', 'Перед продажей'];
function editList(list, name = '') {
  const l = list || { id: uid(), name, items: [] };
  dialog(list ? 'Список проверок' : 'Новый список',
    field('Название', 'name', l.name, 'required maxlength="80"') +
    `<label>Пункты, каждый с новой строки<textarea name="items" maxlength="6000">${esc(l.items.map(i => i.text).join('\n'))}</textarea></label>` +
    '<p class="muted">Что проверять, решаете вы: приложение пунктов не подсказывает.</p>',
    f => {
      const old = l.items;
      l.name = f.name.trim();
      l.items = [...new Set(f.items.split(/\r?\n/).map(t => t.trim().slice(0, 200)).filter(Boolean))].slice(0, 100).map(text => old.find(i => i.text === text) || { id: uid(), text, done: false });
      put('lists', l);
    },
    list && (() => drop('lists', list)));
}
document.addEventListener('change', e => {
  const key = e.target.dataset?.item;
  if (!key) return;
  const [lid, iid] = key.split(':'), item = S.lists.find(l => l.id === lid)?.items.find(i => i.id === iid);
  if (item) { item.done = e.target.checked; save(); }
});

function editMark(i, pos) {
  const m = i === null ? { ...pos, text: '' } : S.hood.marks[i], at = () => S.hood.marks.findIndex(k => k.x === m.x && k.y === m.y);
  dialog('Что здесь?', field('Подпись', 'text', m.text, 'required maxlength="80" placeholder="например, омыватель"'),
    f => { m.text = f.text.trim(); const k = at(); if (k < 0) S.hood.marks.push(m); else S.hood.marks[k] = m; },
    i !== null && (() => { const k = at(); if (k >= 0) S.hood.marks.splice(k, 1); }));
}

$('form').addEventListener('submit', async e => {
  e.preventDefault();
  if (busy) return; // второе нажатие, пока уменьшается фото, записало бы работу дважды
  const blank = [...e.target.querySelectorAll('input[required]')].find(i => !i.value.trim());
  if (blank) { blank.value = ''; blank.reportValidity(); return; } // одни пробелы — не название
  const data = Object.fromEntries(new FormData(e.target));
  busy = true;
  /* большие фото уменьшаются несколько секунд: видно, что форма занята, и закрыть её на полпути нельзя */
  const acts = e.target.querySelectorAll('.actions button'), slow = setTimeout(() => { acts.forEach(b => b.disabled = true); acts[0].textContent = 'Сохраняю…'; }, 250);
  let after;
  try { if (!await refresh()) throw new Error('нет машины'); after = await onOk(data); } catch (err) { alert(err.message === 'нет машины' ? 'Эту машину убрали в другой вкладке. Запись не сохранена.' : err.message === 'литры' ? 'Впишите, сколько литров залито.' : err.message === 'много' ? `Сюда можно приложить до ${MAXPH} фото. Уберите лишние.` : 'Это фото не открылось. Попробуйте другое (JPG или PNG).'); return; } finally { busy = false; clearTimeout(slow); acts.forEach(b => b.disabled = false); acts[0].textContent = 'Сохранить'; }
  $('dlg').close();
  save();
  after?.();
});
$('cancel').onclick = () => { if (!busy) $('dlg').close(); };
$('dlg').addEventListener('cancel', e => { if (busy) e.preventDefault(); });
/* вместо вопроса «Удалить?» — кнопка «Вернуть»: держим снимок записей до удаления */
function offerUndo(text, snap, act) {
  undoSnap = snap;
  $('toastAct').hidden = !act;
  if (act) { $('toastAct').textContent = act.label; $('toastAct').onclick = () => { $('toast').hidden = true; act.fn(); }; }
  $('undo').hidden = !snap;
  $('toastText').textContent = text;
  $('toast').hidden = false;
  clearTimeout(undoTimer);
  undoTimer = setTimeout(() => { $('toast').hidden = true; undoSnap = ''; }, snap || act ? 9000 : Math.max(2500, text.length * 80));
}
function dropUndo() { undoSnap = ''; clearTimeout(undoTimer); $('toast').hidden = true; }
$('undo').onclick = () => {
  if (!undoSnap) return;
  const wasDemo = !!demo;
  S = clean(JSON.parse(undoSnap));
  dropUndo();
  if (wasDemo) render(); else save();
};
$('del').onclick = async () => { if (!await refresh()) { $('dlg').close(); return; } const snap = JSON.stringify(S); onDel(); $('dlg').close(); save(); offerUndo('Удалено.', snap); };
$('q').oninput = e => { query = e.target.value.trim(); logMax = PAGE; render(); };
$('more').onclick = () => {
  const n = logMax;
  logMax += PAGE * 2;
  render();
  $('entries').querySelectorAll('[data-log]')[n]?.focus({ preventScroll: true }); // кнопка могла исчезнуть, продолжаем с первой новой записи
};
/* фото крупно: листается кнопками, стрелками и пальцем, закрывается Esc или «Назад» */
let view = [], viewAt = 0;
function showPic(i) {
  viewAt = (i + view.length) % view.length;
  $('viewImg').src = view[viewAt];
  $('viewImg').alt = `Фото ${viewAt + 1} из ${view.length}`;
  $('viewN').textContent = view.length > 1 ? `${viewAt + 1} из ${view.length}` : '';
  $('viewPrev').hidden = $('viewNext').hidden = view.length < 2;
}
function openPic(key) {
  const [kind, id, i] = key.split(':');
  view = pics(S[kind].find(x => x.id === id));
  showPic(+i);
  $('view').showModal();
}
$('viewPrev').onclick = () => showPic(viewAt - 1);
$('viewNext').onclick = () => showPic(viewAt + 1);
$('viewClose').onclick = () => $('view').close();
$('view').onclick = e => { if (e.target === $('view')) $('view').close(); };
$('view').onclose = () => { $('viewImg').removeAttribute('src'); view = []; };
$('view').onkeydown = e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d && view.length > 1) showPic(viewAt + d); };
let touchX = null;
$('viewImg').addEventListener('touchstart', e => { touchX = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
$('viewImg').addEventListener('touchend', e => {
  const dx = touchX === null ? 0 : e.changedTouches[0].clientX - touchX;
  touchX = null;
  if (Math.abs(dx) > 50 && view.length > 1 && (visualViewport?.scale ?? 1) < 1.05) showPic(viewAt + (dx < 0 ? 1 : -1)); // при увеличении палец двигает снимок
});

/* ---------- действия ---------- */
/* «Назад» на телефоне ведёт к «Что пора», а не закрывает приложение */
let tabNow = 'due';
addEventListener('popstate', e => show(e.state?.tab || 'due', true));
function show(id, back) {
  if (!back && id !== tabNow) history[tabNow === 'due' || id === 'reportView' ? 'pushState' : 'replaceState']({ tab: id }, '');
  tabNow = id;
  document.querySelectorAll('[role=tab]').forEach(x => x.setAttribute('aria-selected', x.dataset.tab === id));
  document.querySelectorAll('main section').forEach(s => s.hidden = s.id !== id);
  scrollTo(0, 0);
}
document.querySelectorAll('[role=tab]').forEach(t => t.onclick = () => show(t.dataset.tab));
$('home').onclick = e => { e.preventDefault(); show('due'); };
document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.done) editLog(null, d.done);
  else if (d.rule) editRule(S.rules.find(r => r.id === d.rule));
  else if (d.idea) { if ($('dlg').open) document.querySelector('#dlg [name=name]').value = d.idea; else editRule(null, d.idea); }
  else if (d.log) { const x = S.log.find(x => x.id === d.log); (x.liters !== null ? editFuel : editLog)(x); }
  else if (d.car) { logMax = PAGE; openCar(garage(), +d.car); save(true); }
  else if (d.pic) openPic(d.pic);
  else if (d.filter) { filter = d.filter; logMax = PAGE; render(); }
  else if (d.rep !== undefined) { repBuyer = !!d.rep; $('repCost').checked = !repBuyer; renderReport(); }
  else if (d.years !== undefined) { byYear = !!d.years; render(); }
  else if (d.again) { const x = S.log.find(x => x.id === d.again); $('dlg').close(); if (x) editLog(null, x.rule, x); }
  else if (d.part) editPart(S.parts.find(p => p.id === d.part));
  else if (d.tire) editTire(S.tires.find(t => t.id === d.tire));
  else if (d.puton) { const t = S.tires.find(t => t.id === d.puton), snap = JSON.stringify(S); putOn(t); save(); offerUndo(`«${t.name}» теперь стоят на машине.`, snap, { label: 'Записать в журнал', fn: () => editLog(null, '', { what: 'Смена шин: ' + t.name, cost: null, note: '' }) }); }
  else if (d.copy) navigator.clipboard?.writeText(d.copy).then(() => offerUndo('Артикул скопирован.', ''), () => {});
  else if (d.list) editList(S.lists.find(l => l.id === d.list));
  else if (d.listIdea) editList(null, d.listIdea);
  else if (d.reset) { const snap = JSON.stringify(S); S.lists.find(l => l.id === d.reset).items.forEach(i => { i.done = false; }); save(); offerUndo('Отметки сняты.', snap); }
  else if (d.editMark) editMark(+d.editMark);
  else if (d.show || d.mark) {
    const i = d.show ?? d.mark;
    document.querySelectorAll('.spot').forEach(s => s.classList.toggle('on', s.dataset.mark === i));
    if (d.show) $('hoodBox').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    else document.querySelector(`[data-show="${i}"]`).scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
});
$('addCar').onclick = () => {
  if (noDemo()) return;
  dialog('Ещё одна машина', field('Название', 'name', '', 'required maxlength="60" placeholder="как зовёте сами"'),
    f => { const all = garage(); all.push({ ...pick(empty()), car: { name: f.name.trim(), km: null, kmDate: '' } }); openCar(all, all.length - 1); });
};
$('dropCar').onclick = () => {
  if (!confirm(`Убрать «${S.car.name || 'эту машину'}» со всеми её записями и фото? Вернуть можно будет только из копии.`)) return;
  const snap = JSON.stringify(S);
  const all = garage();
  all.splice(S.pos, 1);
  openCar(all, 0);
  save();
  offerUndo('Машина убрана.', snap);
};
/* ---------- первый запуск и пример ---------- */
$('start').onclick = () => {
  dialog('Моя машина', field('Название', 'name', '', 'required maxlength="60" placeholder="как зовёте сами"') + field('Пробег сейчас, км', 'km', '', NUM) +
    '<p class="muted">Пробег можно вписать позже. Дальше добавьте первое, за чем следить.</p>',
    f => { S.car = { name: f.name.trim(), km: num(f.km), kmDate: num(f.km) === null ? '' : today() }; });
};
/* Пример: всё выдумано и нарочно некруглое. В хранилище не пишется, свои записи лежат в demo и возвращаются одной кнопкой. */
function demoState() {
  const ago = n => iso(new Date(Date.now() - n * 864e5));
  const d = empty();
  const rule = (id, name, km, months, lastKm, lastDate, until = '') => ({ id, name, km, months, lastKm, lastDate, until });
  const rec = (id, n, km, what, cost, rule = '', note = '') => ({ id, date: ago(n), km, what, cost, note, rule, photo: '', photos: [], liters: null, full: false, missed: false });
  const fuel = (id, n, km, liters, cost) => ({ ...rec(id, n, km, 'Заправка', cost), liters, full: true });
  d.car = { name: 'Пример: выдуманная машина', km: 54321, kmDate: today() };
  d.rules = [rule('d1', 'Моторное масло', 7777, 11, 46200, ago(320)), rule('d2', 'Салонный фильтр', 5555, null, 49500, ago(150)), rule('d3', 'Воздушный фильтр', 9999, null, 50100, ago(120)),
    rule('d4', 'Страховка', null, null, null, '', ago(-200)), rule('d5', 'Тормозная жидкость', null, 33, null, ago(400))];
  d.log = [rec('l1', 320, 46200, 'Моторное масло', 5555, 'd1', 'Пример заметки: где делали и что брали'), rec('l2', 150, 49500, 'Салонный фильтр', 777, 'd2'), rec('l3', 120, 50100, 'Воздушный фильтр', 999, 'd3'),
    fuel('f1', 80, 51900, 41.1, 2333), fuel('f2', 60, 52500, 44.4, 2555), fuel('f3', 40, 53100, 43.3, 2444), fuel('f4', 20, 53700, 45.5, 2666), fuel('f5', 2, 54300, 42.2, 2477)];
  d.parts = [{ id: 'p1', name: 'Масляный фильтр', code: 'ПРИМЕР-0001', note: 'Пример: магазин у дома' }, { id: 'p2', name: 'Щётки стеклоочистителя', code: 'ПРИМЕР-0002', note: '' }];
  d.tires = [{ id: 't1', name: 'Зимние (пример)', season: 'winter', size: '', place: '', km: 11111, on: true, onKm: 52500, note: '', swap: '' }, { id: 't2', name: 'Летние (пример)', season: 'summer', size: '', place: 'в гараже, на верхней полке', km: 22222, on: false, onKm: null, note: '', swap: ago(-20) }];
  d.lists = [{ id: 'c1', name: 'Перед дальней дорогой (пример)', items: ['Пример пункта: документы с собой', 'Пример пункта: зарядка для телефона', 'Пример пункта: вода в дорогу'].map((text, i) => ({ id: 'i' + i, text, done: i === 0 })) }];
  d.backup = { date: '', dirty: false, snooze: today() };
  return clean(d);
}
$('demoOn').onclick = $('demoOn2').onclick = () => { if (demo) return; dropUndo(); demo = S; S = demoState(); filter = 'all'; show('due'); render(); };
$('demoOff').onclick = () => { dropUndo(); /* снимок примера не должен попасть в свои записи */ S = demo; demo = null; filter = 'all'; show('due'); render(); };
const noDemo = () => { if (demo) alert('Сейчас открыт пример с выдуманными записями. Сначала уберите его кнопкой вверху.'); return !!demo; };

$('addRule').onclick = () => editRule(null);
$('addPart').onclick = () => editPart(null);
$('addTire').onclick = () => editTire(null);
$('addList').onclick = () => editList(null);
$('addLog').onclick = $('addLog2').onclick = () => editLog(null);
$('addFuel').onclick = $('addFuel2').onclick = () => editFuel(null);
$('report').onclick = () => { show('reportView'); renderReport(); };
$('repBack').onclick = () => history.back();
$('repPrint').onclick = () => print();
$('repCost').onchange = $('repPhoto').onchange = $('repParts').onchange = renderReport;
$('remindLater').onclick = () => { S.backup.snooze = today(); save(true); };
$('carName').oninput = e => { S.car.name = e.target.value; save(false, true); };
$('carKm').oninput = e => { S.car.km = num(e.target.value); S.car.kmDate = S.car.km === null ? '' : today(); save(false, true); };
$('carKm').onchange = () => { if (S.car.km !== null && S.tires.some(t => t.on && t.onKm === null)) { countTires(); save(); } };
$('hoodImg').onclick = e => {
  const r = e.target.getBoundingClientRect();
  editMark(null, { x: (e.clientX - r.left) / r.width * 100, y: (e.clientY - r.top) / r.height * 100 });
};
$('hoodFile').onchange = async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f || (S.hood.marks.length && !confirm('Метки со старого фото удалятся. Заменить фото?'))) return;
  try { S.hood = { img: await shrink(f, 1600), marks: [] }; save(); }
  catch { alert('Это фото не открылось. Попробуйте другое (JPG или PNG).'); }
};

function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
/* будущие даты всех машин: сроки по датам и намеченная смена шин. Сроки по пробегу сюда не идут — точной даты у них нет */
function calendar() {
  const now = today();
  return garage().flatMap((c, i, all) => {
    const car = c.car.name || (all.length > 1 ? 'Машина ' + (i + 1) : 'Машина');
    return [...c.rules.map(r => ({ id: r.id, d: status(r, c.log, c.car.km, now).nextDate, t: car + ': ' + r.name })),
      ...swapsOf(c.tires, now).map(({ t }) => ({ id: t.id + '-swap', d: t.swap, t: car + ': поставить шины «' + t.name + '»' }))];
  }).filter(x => x.d && x.d >= now);
}
$('ics').onclick = () => {
  const t = s => s.replace(/[\\;,]/g, '\\$&').replace(/[\r\n]+/g, ' ');
  const fold = line => { // строка календаря — не длиннее 75 байт
    const out = [], enc = new TextEncoder(); let cur = '', n = 0;
    for (const ch of line) { const b = enc.encode(ch).length; if (n + b > 73) { out.push(cur); cur = ''; n = 0; } cur += ch; n += b; }
    return [...out, cur].join('\r\n ');
  };
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, ''), list = calendar();
  const events = list.map(x => ['BEGIN:VEVENT', `UID:${x.id}@garazh`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${x.d.replace(/-/g, '')}`, fold(`SUMMARY:${t(x.t)}`),
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Гараж', 'TRIGGER:-P7D', 'END:VALARM', 'END:VEVENT'].join('\r\n'));
  download('garazh.ics', ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//moyto.ru//garazh//RU', ...events, 'END:VCALENDAR', ''].join('\r\n'), 'text/calendar');
  offerUndo(`Дат в файле: ${list.length}. Откройте его, и календарь предложит их добавить.`, '');
};
/* json в «Поделиться» браузеры не пропускают, поэтому тот же текст уходит как .txt */
const shareFile = text => new File([text], `garazh-${today()}.json.txt`, { type: 'text/plain' });
$('share').hidden = !navigator.canShare?.({ files: [shareFile('{}')] });
$('share').onclick = async () => {
  if (noDemo()) return;
  const next = { date: today(), dirty: false, snooze: '' };
  try { await navigator.share({ files: [shareFile(JSON.stringify({ ...S, backup: next }))] }); }
  catch (e) { if (e.name !== 'AbortError') alert('Не получилось отправить. Нажмите «Сохранить копию».'); return; }
  S.backup = next;
  save(true);
};
$('save').onclick = $('remindSave').onclick = $('troubleSave').onclick = () => {
  if (noDemo()) return;
  S.backup = { date: today(), dirty: false, snooze: '' };
  download(`garazh-${today()}.json`, JSON.stringify(S), 'application/json');
  save(true);
};
function about(s) {
  const all = [s, ...s.others], log = all.flatMap(c => c.log), last = log.map(e => e.date).sort().pop();
  if (!log.length && all.every(c => !c.rules.length && !c.car.name)) return 'записей нет';
  return `${all.length > 1 ? 'машин ' + all.length : s.car.name || 'одна машина'}, пунктов ${all.reduce((n, c) => n + c.rules.length, 0)}, записей в журнале ${log.length}${last ? ', последняя ' + ru(last) : ''}`;
}
$('load').onchange = async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f || noDemo()) return;
  try {
    const next = clean(JSON.parse(await f.text()));
    if (!confirm(`В копии: ${about(next)}.\n\nСейчас здесь: ${about(S)}.\n\nЗаменить нынешние записи записями из копии?`)) return;
    const snap = JSON.stringify(S);
    S = next;
    S.backup = { date: today(), dirty: false, snooze: '' }; // записи совпадают с файлом, который у владельца на руках
    filter = 'all'; query = ''; $('q').value = '';
    save(true);
    offerUndo('Записи восстановлены из копии.', snap);
  } catch (err) { alert(err.message === 'новее' ? 'Эта копия сделана в более новой версии Гаража. Обновите страницу и попробуйте снова. Записи не тронуты.' : 'Этот файл не похож на копию Гаража. Записи не тронуты.'); }
};
$('wipe').onclick = () => { if (!noDemo() && confirm('Стереть все записи и фото? Вернуть можно будет только из копии.')) { const snap = JSON.stringify(S); S = empty(); save(true); offerUndo('Всё стёрто.', snap); } };

(async () => {
  try {
    db = await open();
    const saved = await kvGet('state');
    known.add(await kvGet('rev') ?? null);
    if (saved) S = clean(saved);
  } catch (err) {
    db = null;
    trouble = err.message === 'новее' ? 'Открылась старая версия Гаража. Обновите страницу, записи целы.' : 'Браузер не даёт хранить записи. Они пропадут, когда вы закроете страницу.';
    alert(err.message === 'новее' ? 'Записи сохранены более новой версией Гаража, а открылась старая. Обновите страницу. Пока она не обновится, записи не показываются и не меняются.' : 'Браузер не даёт хранить данные (возможно, приватный режим). Записи пропадут после закрытия.');
  }
  if (history.state?.tab && history.state.tab !== 'reportView') show(history.state.tab, true);
  render();
  /* ярлыки значка на телефоне: долгое нажатие → «Заправка» или «Записать работу» */
  const todo = new URLSearchParams(location.search).get('do');
  if (todo) {
    history.replaceState(history.state, '', location.pathname);
    if (db && todo === 'fuel') editFuel(null); else if (db && todo === 'log') editLog(null);
  }
  navigator.storage?.persist?.().catch(() => {});
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
