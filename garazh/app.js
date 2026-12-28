'use strict';
/* Гараж: личная сервисная книжка. Приложение не знает ни одной цифры о машинах — всё вписывает владелец. */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = n => Number(n).toLocaleString('ru-RU');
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
function status(rule, log, curKm, now) {
  const last = lastDone(rule, log);
  const parts = [], need = [];
  let level = 'none';
  const raise = l => { const order = ['none', 'ok', 'soon', 'bad']; if (order.indexOf(l) > order.indexOf(level)) level = l; };
  let nextDate = '';
  if (rule.km) {
    if (last.km === null) need.push('пробег прошлой замены');
    else if (curKm === null) need.push('пробег сейчас');
    else {
      const left = last.km + rule.km - curKm;
      raise(left <= 0 ? 'bad' : left <= Math.min(1000, rule.km * .2) ? 'soon' : 'ok');
      parts.push(left > 0 ? 'через ' + nf(left) + ' км' : left === 0 ? 'пробег подошёл' : 'пробег превышен на ' + nf(-left) + ' км');
    }
  }
  if (rule.months) {
    if (!last.date) need.push('дата прошлого раза');
    else {
      nextDate = addMonths(last.date, rule.months);
      const left = days(now, nextDate);
      raise(left <= 0 ? 'bad' : left <= 30 ? 'soon' : 'ok');
      parts.push((left < 0 ? 'срок прошёл ' : left === 0 ? 'срок сегодня, ' : 'до ') + ru(nextDate));
    }
  }
  return { level, parts, need, last, nextDate };
}

/* ---------- хранение ---------- */
const empty = () => ({ car: { name: '', km: null }, rules: [], log: [], hood: { img: '', marks: [] } });
const num = v => (v === '' || v === null || v === undefined || !Number.isFinite(+v) || +v < 0) ? null : Math.round(+v);
const date = v => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : '';
const str = (v, n = 200) => typeof v === 'string' ? v.slice(0, n) : '';
const img = v => typeof v === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : '';
/* копия из файла — чужие данные: берём только известные поля нужного вида */
function clean(x) {
  if (!x || typeof x !== 'object' || !Array.isArray(x.rules) || !Array.isArray(x.log)) throw new Error('не та копия');
  return {
    car: { name: str(x.car?.name, 60), km: num(x.car?.km) },
    rules: x.rules.map(r => ({ id: str(r.id, 30) || uid(), name: str(r.name, 80), km: num(r.km), months: num(r.months), lastKm: num(r.lastKm), lastDate: date(r.lastDate) })),
    log: x.log.map(e => ({ id: str(e.id, 30) || uid(), date: date(e.date) || today(), km: num(e.km), what: str(e.what, 120), cost: num(e.cost), note: str(e.note, 500), rule: str(e.rule, 30), photo: img(e.photo) })),
    hood: { img: img(x.hood?.img), marks: (Array.isArray(x.hood?.marks) ? x.hood.marks : []).map(m => ({ x: Math.min(100, Math.max(0, +m.x || 0)), y: Math.min(100, Math.max(0, +m.y || 0)), text: str(m.text, 80) })) }
  };
}
let db, S = empty();
function open() {
  return new Promise((res, rej) => {
    const q = indexedDB.open('garazh', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('kv');
    q.onsuccess = () => res(q.result);
    q.onerror = () => rej(q.error);
  });
}
function read() {
  return new Promise((res, rej) => {
    const q = db.transaction('kv').objectStore('kv').get('state');
    q.onsuccess = () => res(q.result);
    q.onerror = () => rej(q.error);
  });
}
function save() {
  render();
  if (!db) return;
  const t = db.transaction('kv', 'readwrite');
  t.objectStore('kv').put(S, 'state');
  t.onabort = () => alert('Не получилось сохранить: в браузере не хватает места. Сохраните копию и удалите лишние фото.');
}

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
function render() {
  $('carTitle').textContent = S.car.name || 'Моя машина';
  if (document.activeElement !== $('carName')) $('carName').value = S.car.name;
  if (document.activeElement !== $('carKm')) $('carKm').value = S.car.km ?? '';

  const rank = { bad: 0, soon: 1, ok: 2, none: 3 };
  const label = { bad: 'пора', soon: 'скоро', ok: 'в порядке', none: 'нет данных' };
  const list = S.rules.map(r => ({ r, s: status(r, S.log, S.car.km, today()) })).sort((a, b) => rank[a.s.level] - rank[b.s.level]);
  $('rules').innerHTML = list.map(({ r, s }) => {
    const info = [...s.parts, ...(s.need.length ? ['впишите: ' + s.need.join(', ')] : [])];
    if (!r.km && !r.months) info.push('впишите срок в км или месяцах');
    return `<div class="card ${s.level}"><div class="row"><div><b>${esc(r.name)}</b><span class="muted">${esc(info.join(' · '))}</span></div><span class="st ${s.level}">${label[s.level]}</span></div>
<div class="actions"><button class="small" data-done="${esc(r.id)}">Сделано</button><button class="small" data-rule="${esc(r.id)}">Изменить</button></div></div>`;
  }).join('');
  $('rulesEmpty').hidden = S.rules.length > 0;
  $('chips').innerHTML = IDEAS.filter(n => !S.rules.some(r => r.name === n)).map(n => `<button data-idea="${esc(n)}">+ ${esc(n)}</button>`).join('');
  $('ics').hidden = !list.some(x => x.s.nextDate);

  const log = [...S.log].sort((a, b) => b.date.localeCompare(a.date) || (b.km ?? 0) - (a.km ?? 0));
  const sum = year => log.filter(e => !year || e.date.startsWith(year)).reduce((a, e) => a + (e.cost || 0), 0);
  const y = today().slice(0, 4);
  $('total').textContent = log.length ? `Расходы: за ${y} год ${nf(sum(y))} ₽, всего ${nf(sum())} ₽` : 'Записей пока нет.';
  $('entries').innerHTML = log.map(e => `<div class="card"><div class="row"><div><b>${esc(e.what)}</b><span class="muted">${ru(e.date)}${e.km !== null ? ' · ' + nf(e.km) + ' км' : ''}${e.cost !== null ? ' · ' + nf(e.cost) + ' ₽' : ''}</span></div><button class="small" data-log="${esc(e.id)}">Изменить</button></div>
${e.note ? `<p class="muted">${esc(e.note)}</p>` : ''}${e.photo ? `<img class="photo" src="${e.photo}" alt="Фото к записи">` : ''}</div>`).join('');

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
  $('copyInfo').textContent = `Сейчас: пунктов ${S.rules.length}, записей ${S.log.length}, меток на фото ${S.hood.marks.length}.`;
}

/* ---------- формы ---------- */
let onOk, onDel;
function dialog(title, html, ok, del) {
  $('dlgTitle').textContent = title;
  $('fields').innerHTML = html;
  onOk = ok; onDel = del;
  $('del').hidden = !del;
  $('dlg').showModal();
}
const field = (label, name, value, attrs = '') => `<label>${label}<input name="${name}" value="${esc(value ?? '')}" ${attrs}></label>`;
const NUM = 'type="number" inputmode="numeric" min="0" step="1"';

function editRule(rule, name = '') {
  const r = rule || { id: uid(), name, km: null, months: null, lastKm: null, lastDate: '' };
  dialog(rule ? 'Пункт' : 'Новый пункт',
    field('За чем следим', 'name', r.name, 'required maxlength="80"') +
    '<p class="muted">Как часто, по вашей сервисной книжке. Можно заполнить одно из двух.</p><div class="two">' +
    field('Каждые, км', 'km', r.km, NUM) + field('Каждые, месяцев', 'months', r.months, NUM) + '</div><p class="muted">Когда делали в последний раз</p><div class="two">' +
    field('Пробег, км', 'lastKm', r.lastKm, NUM) + field('Дата', 'lastDate', r.lastDate, `type="date" max="${today()}"`) + '</div>',
    f => {
      Object.assign(r, { name: f.name.trim(), km: num(f.km) || null, months: num(f.months) || null, lastKm: num(f.lastKm), lastDate: date(f.lastDate) });
      if (!rule) S.rules.push(r);
    },
    rule && (() => { S.rules = S.rules.filter(x => x !== rule); }));
}

function editLog(entry, ruleId = '') {
  const linked = S.rules.find(r => r.id === ruleId);
  const e = entry || { id: uid(), date: today(), km: S.car.km, what: linked ? linked.name : '', cost: null, note: '', rule: ruleId, photo: '' };
  const options = '<option value="">не из списка</option>' + S.rules.map(r => `<option value="${esc(r.id)}"${r.id === e.rule ? ' selected' : ''}>${esc(r.name)}</option>`).join('');
  dialog(entry ? 'Запись' : 'Новая запись',
    field('Что сделано или куплено', 'what', e.what, 'required maxlength="120"') +
    `<label>Пункт из «Что пора»<select name="rule">${options}</select></label><div class="two">` +
    field('Дата', 'date', e.date, `type="date" required max="${today()}"`) + field('Пробег, км', 'km', e.km, NUM) + '</div>' +
    field('Сколько стоило, ₽', 'cost', e.cost, NUM) + field('Заметка: где делали, что брали', 'note', e.note, 'maxlength="500"') +
    '<label>Фото чека<input name="photo" type="file" accept="image/*"></label>' + (e.photo ? '<label><input type="checkbox" name="drop" style="width:auto"> убрать прежнее фото</label>' : ''),
    async f => {
      let photo = f.drop ? '' : e.photo;
      if (f.photo && f.photo.size) photo = await shrink(f.photo, 1200);
      Object.assign(e, { what: f.what.trim(), rule: f.rule, date: date(f.date) || today(), km: num(f.km), cost: num(f.cost), note: f.note.trim(), photo });
      if (!entry) S.log.push(e);
      if (e.km !== null && (S.car.km === null || e.km > S.car.km)) S.car.km = e.km;
    },
    entry && (() => { S.log = S.log.filter(x => x !== entry); }));
}

function editMark(i, pos) {
  const m = i === null ? { ...pos, text: '' } : S.hood.marks[i];
  dialog('Что здесь?', field('Подпись', 'text', m.text, 'required maxlength="80" placeholder="например, омыватель"'),
    f => { m.text = f.text.trim(); if (i === null) S.hood.marks.push(m); },
    i !== null && (() => { S.hood.marks.splice(i, 1); }));
}

$('form').addEventListener('submit', async e => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  try { await onOk(data); } catch { alert('Это фото не открылось. Попробуйте другое (JPG или PNG).'); return; }
  $('dlg').close();
  save();
});
$('cancel').onclick = () => $('dlg').close();
$('del').onclick = () => { if (confirm('Удалить?')) { onDel(); $('dlg').close(); save(); } };

/* ---------- действия ---------- */
document.querySelectorAll('[role=tab]').forEach(t => t.onclick = () => {
  document.querySelectorAll('[role=tab]').forEach(x => x.setAttribute('aria-selected', x === t));
  document.querySelectorAll('main section').forEach(s => s.hidden = s.id !== t.dataset.tab);
});
document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.done) editLog(null, d.done);
  else if (d.rule) editRule(S.rules.find(r => r.id === d.rule));
  else if (d.idea) editRule(null, d.idea);
  else if (d.log) editLog(S.log.find(x => x.id === d.log));
  else if (d.editMark) editMark(+d.editMark);
  else if (d.show || d.mark) {
    const i = d.show ?? d.mark;
    document.querySelectorAll('.spot').forEach(s => s.classList.toggle('on', s.dataset.mark === i));
    if (d.show) $('hoodBox').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    else document.querySelector(`[data-show="${i}"]`).scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
});
$('addRule').onclick = () => editRule(null);
$('addLog').onclick = () => editLog(null);
$('carName').oninput = e => { S.car.name = e.target.value; save(); };
$('carKm').oninput = e => { S.car.km = num(e.target.value); save(); };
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
$('ics').onclick = () => {
  const t = s => s.replace(/[\\;,]/g, '\\$&').replace(/[\r\n]+/g, ' ');
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const events = S.rules.map(r => ({ r, s: status(r, S.log, S.car.km, today()) })).filter(x => x.s.nextDate).map(({ r, s }) => {
    const d = s.nextDate.replace(/-/g, '');
    return ['BEGIN:VEVENT', `UID:${r.id}@garazh`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d}`, `SUMMARY:${t((S.car.name || 'Машина') + ': ' + r.name)}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Гараж', 'TRIGGER:-P7D', 'END:VALARM', 'END:VEVENT'].join('\r\n');
  });
  download('garazh.ics', ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//moyto.ru//garazh//RU', ...events, 'END:VCALENDAR', ''].join('\r\n'), 'text/calendar');
};
$('save').onclick = () => download(`garazh-${today()}.json`, JSON.stringify(S), 'application/json');
$('load').onchange = async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const next = clean(JSON.parse(await f.text()));
    if (!confirm('Заменить нынешние записи записями из копии?')) return;
    S = next; save();
  } catch { alert('Этот файл не похож на копию Гаража. Записи не тронуты.'); }
};
$('wipe').onclick = () => { if (confirm('Стереть все записи и фото? Вернуть можно будет только из копии.')) { S = empty(); save(); } };

(async () => {
  try {
    db = await open();
    const saved = await read();
    if (saved) S = clean(saved);
  } catch {
    db = null;
    alert('Браузер не даёт хранить данные (возможно, приватный режим). Записи пропадут после закрытия.');
  }
  render();
  navigator.storage?.persist?.().catch(() => {});
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
