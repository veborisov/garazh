// Окно приложения: карта 2ГИС, список туалетов, фильтры и редактирование.
const VORONEZH = [51.6608, 39.2003];
const narrow = () => matchMedia('(max-width: 700px)').matches;

// Фильтры, вид карты и своё место переживают перезапуск.
// На moyto.ru хранилище общее со всем сайтом — ключам нужна приставка.
const KEY = api.geo ? 'wc.' : '';
const store = {
  get(k, d) {
    try {
      return JSON.parse(localStorage.getItem(KEY + k)) ?? d;
    } catch {
      return d;
    }
  },
  set: (k, v) => localStorage.setItem(KEY + k, JSON.stringify(v)),
};
const view = store.get('view', { center: VORONEZH, zoom: 13 });
const map = L.map('map', { zoomControl: true }).setView(view.center, view.zoom);
map.on('moveend', () => store.set('view', { center: map.getCenter(), zoom: map.getZoom() }));
L.tileLayer('https://tile{s}.maps.2gis.com/tiles?x={x}&y={y}&z={z}', {
  subdomains: '0123',
  maxZoom: 18,
  attribution: '© 2ГИС, данные © OpenStreetMap',
}).addTo(map);

const $ = (id) => document.getElementById(id);
const markers = L.layerGroup().addTo(map);
let osmElements = [];
let extraPoints = [];
let shared = {}; // общая база: точки, подтверждения и скрытые
let edits = { overrides: {}, added: [] };
let points = [];
let selectedId = null;
let pickMode = null; // 'add' | 'here' — что сделает следующий клик по карте
let here = store.get('here', null);
let hereMarker = null;
let editingId = null;
let pendingLatLng = null;

// ---------- Данные ----------

// Кафе и ТЦ: туалет внутри, но в OSM он отдельно не отмечен.
const CHAINS = [
  [/вкусно|макдоналдс/i, 'Вкусно — и точка'],
  [/бургер кинг|burger king/i, 'Бургер Кинг'],
  [/rostic|ростикс|kfc/i, 'Rostic’s'],
];

// Пригороды: по адресу в списке и поиске видно, что это не Воронеж (прямоугольники их границ).
const TOWNS = [
  ['Новая Усмань', 51.5935, 39.3528, 51.691, 39.5012],
  ['Семилуки', 51.6514, 38.976, 51.7171, 39.0692],
];
const townAt = (lat, lon) => TOWNS.find(([, s, w, n, e]) => lat >= s && lat <= n && lon >= w && lon <= e)?.[0];

// Название, пометка и обычная плата по типу места.
function venue(t) {
  const known = CHAINS.find(([re]) => re.test(t.name || ''))?.[1];
  if (t.amenity === 'fuel') return { name: `АЗС ${t.brand || t.name || ''}`.trim(), note: 'Туалет на заправке.', fuel: true };
  if (t.railway === 'station') return { name: `Вокзал «${t.name}»`, note: 'Туалет в здании вокзала.', paid: true };
  if (t.amenity === 'bus_station') return { name: /вокзал/i.test(t.name) ? t.name : `Автовокзал «${t.name}»`, note: 'Туалет на автовокзале.', paid: true };
  if (t.shop === 'supermarket' || t.shop === 'wholesale')
    // В «Ленте», «Метро» и «О’Кей» туалет есть точно, остальные гипермаркеты под вопросом.
    return { name: `Гипермаркет «${t.name}»`, note: 'Туалет в гипермаркете.', sure: /лента|metro|о.{0,3}кей/i.test(t.name) };
  if (known || /^(fast_food|cafe|restaurant)$/.test(t.amenity)) return { name: known || t.name, note: 'Туалет внутри заведения, может понадобиться код с чека.' };
  if (t.shop === 'mall') return { name: venueName(t), note: 'Туалет внутри торгового центра.' };
  return { name: t.name || '', note: 'Туалет внутри, так отмечено в OpenStreetMap.' };
}

function venueName(t) {
  return /^тц|торгов|центр|пассаж|дом|ярмарка/i.test(t.name) ? t.name : `ТЦ «${t.name}»`;
}

// Одна сеть в 200 м (старая и новая вывеска в OSM) — одна точка, у заправок в 60 м: они бывают по обе стороны дороги; остаётся та, где больше сведений.
function dropDoubles(list) {
  const info = (p) => (p.hours ? 2 : 0) + (p.address ? 1 : 0);
  const kept = [];
  for (const p of list.slice().sort((a, b) => info(b) - info(a)))
    if (!p.venue || !kept.some((k) => k.venue && k.name === p.name && distM(k, p) < (p.fuel ? 60 : 200))) kept.push(p);
  return kept;
}

function fromOsm(el) {
  const t = el.tags || {};
  const lat = el.lat ?? el.center?.lat;
  const lon = el.lon ?? el.center?.lon;
  const street = [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(', ');
  const charge = (t.charge || '').match(/\d+/);
  return {
    id: `osm-${el.type}-${el.id}`,
    osmUrl: `https://www.openstreetmap.org/${el.type}/${el.id}`,
    lat,
    lon,
    name: t.name || t.operator || '',
    address: [townAt(lat, lon), street || t.description].filter(Boolean).join(', '),
    hours: t.opening_hours || '',
    fee: t.fee === 'yes' || t.fee === 'no' ? t.fee : '',
    price: charge ? charge[0] : '',
    wheelchair: t.wheelchair || '',
    access: t.access || '',
    note: '',
    user: false,
    // У заведения цена и доступность в тегах относятся не к туалету.
    ...(t.amenity !== 'toilets' && {
      ...venue(t),
      venue: true,
      likely: t.toilets !== 'yes' && !venue(t).sure,
      confirmed: !!venue(t).sure,
      fee: '',
      price: '',
      wheelchair: t['toilets:wheelchair'] || '',
      access: '',
    }),
    sources: [{ name: 'OpenStreetMap', url: `https://www.openstreetmap.org/${el.type}/${el.id}` }],
  };
}

function distM(a, b) {
  const k = 111320;
  return Math.hypot((a.lat - b.lat) * k, (a.lon - b.lon) * k * Math.cos((a.lat * Math.PI) / 180));
}

// Точка из справочника рядом (<35 м) с точкой OSM дополняет её пустые поля, иначе добавляется отдельно.
// Точки с priority (свежие датированные источники) перекрывают и заполненные поля.
function mergeExtra(base) {
  const result = base.slice();
  for (const x of extraPoints) {
    const near = result.find((p) => !p.id.startsWith('ext-') && !p.venue && distM(p, x) < 35);
    if (!near) {
      result.push({ ...x, sources: [...x.sources] });
      continue;
    }
    for (const k of ['name', 'address', 'hours', 'fee', 'price', 'wheelchair', 'access', 'note']) if (x[k] && (!near[k] || x.priority)) near[k] = x[k];
    near.sources = [...near.sources, ...x.sources];
  }
  return result;
}

function rebuild() {
  const real = osmElements.filter((el) => el.tags?.toilets !== 'no' || el.tags.amenity === 'toilets');
  points = mergeExtra(dropDoubles(real.map(fromOsm).filter((p) => p.lat != null)));
  // Проверенные отметки пользователей из общей базы.
  points = points.filter((p) => !shared.hidden?.includes(p.id));
  points = points.map((p) => ({ ...p, ...shared.overrides?.[p.id], ...(shared.confirmed?.includes(p.id) && { likely: false, confirmed: true }) }));
  points = points.map((p) => (edits.overrides[p.id] ? { ...p, ...edits.overrides[p.id], edited: true } : p));
  points.push(...edits.added.map((p) => ({ ...p, user: true })));
  points.forEach((p) => (p.open = Hours.isOpen(p.hours)));
  render();
}

function priceText(p) {
  if (p.price) return `${p.price} ₽`;
  if (p.fee === 'no') return 'бесплатно';
  if (p.fee === 'yes') return 'платно, цена неизвестна';
  return p.venue && !p.paid ? 'обычно бесплатно' : 'стоимость неизвестна';
}

function isFree(p) {
  return p.fee === 'no' || p.price === '0';
}

function title(p) {
  return p.name || (p.user ? 'Моя точка' : 'Общественный туалет');
}

const ACCESS = { customers: 'только для клиентов', private: 'частный', no: 'закрыт для посещения', permissive: 'по разрешению' };
const WHEEL = { yes: '♿ доступно', limited: '♿ частично', no: 'недоступно для колясок' };

// ---------- Отрисовка ----------

function statusClass(p) {
  return p.open === true ? 'open' : p.open === false ? 'closed' : 'unknown';
}

function distText(p) {
  if (!here) return '';
  const m = distM(here, p);
  return (m < 950 ? Math.max(10, Math.round(m / 10) * 10) + ' м' : (m / 1000).toFixed(1).replace('.', ',') + ' км') + ' · ';
}

// Пешком: по прямой с запасом 30% на дворы и переходы, 80 м в минуту.
function walkText(p) {
  if (!here) return '';
  const min = Math.max(1, Math.round((distM(here, p) * 1.3) / 80));
  return min <= 60 ? `🚶 ≈${min} мин пешком` : '';
}

function routeUrl(p) {
  const from = here ? `${here.lon},${here.lat}` : '';
  return `https://2gis.ru/voronezh/directions/points/${encodeURIComponent(`${from}|${p.lon},${p.lat}`)}`;
}

async function share(p) {
  const text = `${title(p)}${p.address ? ', ' + p.address : ''}\n${Hours.describe(p.hours)}, ${priceText(p)}`;
  const url = `https://2gis.ru/voronezh/geo/${p.lon},${p.lat}`;
  if (await api.share(text, url)) toast('Адрес скопирован');
}

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (t.hidden = true), 3500);
}

// Отметка уходит владельцу на проверку; после подтверждения попадает всем через общую базу.
const REPORT_URL = 'https://matrix.162-35-116-92.sslip.io:8448/tualety/r/';
const SHARED_URL = 'https://moyto.ru/tualety/app/data/toilets-extra.json';

async function report(kind, p) {
  const body = { kind };
  for (const k of ['id', 'lat', 'lon', 'name', 'address', 'hours', 'fee', 'price', 'wheelchair', 'note']) body[k] = p[k] ?? '';
  body.name = title(p);
  try {
    // Строка без заголовков — браузер обходится без предварительного запроса.
    const res = await fetch(REPORT_URL, { method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
    if (res.status === 429) return toast('Слишком много отметок, попробуйте позже');
    if (!res.ok) throw new Error(res.status);
    toast('Спасибо! Отправлено на проверку');
  } catch {
    toast('Не отправилось. Проверьте интернет');
  }
}

async function loadShared() {
  try {
    const db = await (await fetch(SHARED_URL, { cache: 'no-cache', signal: AbortSignal.timeout(8000) })).json();
    if (!db.points?.length || db.generated < shared.generated) return;
    shared = db;
    extraPoints = db.points;
    rebuild();
  } catch {
    // Без сети остаётся встроенная база.
  }
}

// Узкий экран: карта и список показываются по очереди.
function showList(on) {
  document.body.classList.toggle('show-list', on);
  $('btn-view').textContent = on ? '🗺 Карта' : '☰ Список';
  map.invalidateSize();
}

// Поиск без знаков препинания: «лизюкова 4» находит «Лизюкова, 4Г», «вкусно и точка» — «Вкусно — и точка».
const plain = (s) => s.toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/g, ' ').trim();

function visible() {
  const q = plain($('search').value);
  return points.filter((p) => {
    if (!$('f-private').checked && ['customers', 'private', 'no'].includes(p.access)) return false;
    if ($('f-sure').checked && p.likely) return false;
    if ($('f-open').checked && p.open !== true) return false;
    if ($('f-free').checked && !isFree(p)) return false;
    if ($('f-wheel').checked && p.wheelchair !== 'yes' && p.wheelchair !== 'limited') return false;
    if (q && !plain(`${title(p)} ${p.address} ${p.note}`).includes(q)) return false;
    return true;
  }).sort((a, b) => (here ? distM(here, a) - distM(here, b) : 0));
}

function popupHtml(p) {
  const div = document.createElement('div');
  div.className = 'popup';
  const st = Hours.status(p.hours);
  div.innerHTML = `
    <h3></h3>
    <div class="addr"></div>
    <div><span class="badge ${statusClass(p)}">${st}</span></div>
    <div>${p.likely ? '❓ Туалет скорее всего есть' : p.confirmed ? '✅ Туалет подтверждён' : ''}</div>
    <div>${walkText(p)}</div>
    <div>🕒 <span class="hours"></span></div>
    <div>💰 <span class="price"></span></div>
    ${p.wheelchair ? `<div>${WHEEL[p.wheelchair] || ''}</div>` : ''}
    ${ACCESS[p.access] ? `<div>🔒 ${ACCESS[p.access]}</div>` : ''}
    <div class="note"></div>
    <div class="popup-buttons">
      <button data-act="route" class="primary">➜ Маршрут</button>
      <button data-act="share">Поделиться</button>
      <button data-act="2gis">2ГИС</button>
      <button data-act="yandex">Яндекс</button>
      <button data-act="edit">✎ Изменить</button>
    </div>
    <div class="popup-buttons">${
      p.user || p.edited
        ? '<button data-act="send">📤 Отправить всем</button>'
        : '<button data-act="yes">👍 Туалет есть</button><button data-act="no">👎 Туалета нет</button>'
    }</div>
    <div class="sources"></div>
    ${p.edited ? '<small>Есть ваши правки</small>' : ''}`;
  const src = div.querySelector('.sources');
  if (p.sources?.length) {
    src.append('Источники: ');
    p.sources.forEach((s, i) => {
      const a = document.createElement('a');
      a.href = '#';
      a.textContent = s.name;
      a.addEventListener('click', (e) => {
        e.preventDefault();
        api.openExternal(s.url);
      });
      src.append(a, i < p.sources.length - 1 ? '; ' : '');
    });
  }
  // Текстовые поля вставляем через textContent, чтобы не исполнить чужой HTML из данных.
  div.querySelector('h3').textContent = title(p);
  div.querySelector('.price').textContent = priceText(p);
  div.querySelector('.addr').textContent = p.address;
  div.querySelector('.hours').textContent = Hours.describe(p.hours);
  div.querySelector('.note').textContent = p.note || '';
  div.addEventListener('click', (e) => {
    const act = e.target.dataset.act;
    if (act === 'edit') openEditor(p.id);
    if (act === 'route') api.openExternal(routeUrl(p));
    if (act === 'share') share(p);
    if (act === 'yes') report('yes', p);
    if (act === 'no' && confirm('Сообщить, что туалета здесь нет?')) report('no', p);
    if (act === 'send') report(p.user ? 'add' : 'edit', p);
    if (act === '2gis') api.openExternal(`https://2gis.ru/voronezh/geo/${p.lon},${p.lat}?m=${p.lon},${p.lat}/18`);
    if (act === 'yandex') api.openExternal(`https://yandex.ru/maps/?pt=${p.lon},${p.lat}&z=18&l=map`);
  });
  return div;
}

function render() {
  markers.clearLayers();
  points.forEach((p) => (p.marker = p.li = null));
  const list = $('list');
  const scroll = list.scrollTop; // перерисовка раз в минуту не должна уводить список в начало
  list.innerHTML = '';
  const shown = visible();
  for (const p of shown) {
    const m = L.circleMarker([p.lat, p.lon], {
      radius: p.id === selectedId ? 11 : 8,
      weight: 2,
      color: '#fff',
      fillOpacity: p.likely ? 0.55 : 0.95,
      className: 'marker ' + statusClass(p) + (p.user ? ' user' : ''),
    })
      .bindPopup(() => popupHtml(p), { maxWidth: 280, maxHeight: Math.max(160, map.getSize().y - 90), autoPanPadding: [12, 12] })
      .on('click', () => select(p.id, false));
    m.addTo(markers);
    p.marker = m;

    const li = document.createElement('li');
    li.className = p.id === selectedId ? 'selected' : '';
    li.innerHTML = `<span class="dot ${statusClass(p)}"></span><div><b></b><small></small></div>`;
    li.querySelector('b').textContent = title(p);
    li.querySelector('small').textContent = `${distText(p)}${Hours.status(p.hours)} · ${priceText(p)}`;
    li.addEventListener('click', () => select(p.id, true));
    list.appendChild(li);
    p.li = li;
  }
  list.scrollTop = scroll;
  $('status').textContent = `Показано ${shown.length} из ${points.length}`;
  if (!shown.length) list.innerHTML = '<li class="empty">Ничего не найдено — снимите часть фильтров.</li>';
}

// Только подсветка выбранной точки: без перерисовки, чтобы не закрывать открытую карточку.
function select(id, fly) {
  selectedId = id;
  const p = points.find((x) => x.id === id);
  for (const x of points) {
    x.marker?.setRadius(x.id === id ? 11 : 8);
    x.li?.classList.toggle('selected', x.id === id);
  }
  if (p?.li) p.li.scrollIntoView({ block: 'nearest' });
  if (p && fly) {
    showList(false);
    map.setView([p.lat, p.lon], Math.max(map.getZoom(), 16), { animate: false });
    p.marker.openPopup();
  }
}

// ---------- Редактирование ----------

const form = $('edit-form');

function openEditor(id, latlng) {
  editingId = id;
  pendingLatLng = latlng || null;
  const p = id ? points.find((x) => x.id === id) : { name: '', address: '', hours: '', fee: '', price: '', wheelchair: '', note: '' };
  for (const k of ['name', 'address', 'hours', 'fee', 'price', 'wheelchair', 'note']) form.elements[k].value = p[k] || '';
  $('edit-title').textContent = id ? 'Редактирование' : 'Новая точка';
  // Удалить можно свою точку целиком или сбросить правки к точке из OSM.
  $('btn-delete').hidden = !(p.user || p.edited);
  $('btn-delete').textContent = p.user ? 'Удалить точку' : 'Сбросить мои правки';
  $('dialog-backdrop').hidden = false;
  form.elements.name.focus();
}

function closeEditor() {
  $('dialog-backdrop').hidden = true;
  editingId = null;
  pendingLatLng = null;
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const v = Object.fromEntries(new FormData(form));
  if (v.hours && !Hours.parse(v.hours)) {
    alert('Не удалось разобрать режим работы. Пример: Mo-Fr 08:00-20:00; Sa,Su 10:00-18:00');
    return;
  }
  if (v.price && Number(v.price) > 0) v.fee = 'yes';
  if (v.price === '0') v.fee = 'no';
  if (!editingId) {
    const id = 'user-' + Date.now();
    edits.added.push({ id, lat: pendingLatLng.lat, lon: pendingLatLng.lng, ...v });
    selectedId = id;
  } else if (editingId.startsWith('user-')) {
    const i = edits.added.findIndex((x) => x.id === editingId);
    edits.added[i] = { ...edits.added[i], ...v };
  } else {
    edits.overrides[editingId] = v;
  }
  await api.saveEdits(edits);
  closeEditor();
  rebuild();
});

$('btn-delete').addEventListener('click', async () => {
  if (!confirm('Точно?')) return;
  if (editingId.startsWith('user-')) edits.added = edits.added.filter((x) => x.id !== editingId);
  else delete edits.overrides[editingId];
  await api.saveEdits(edits);
  closeEditor();
  rebuild();
});

$('btn-cancel').addEventListener('click', closeEditor);
$('dialog-backdrop').addEventListener('click', (e) => e.target === e.currentTarget && closeEditor());
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeEditor();
    setMode(null);
  }
});

const MODES = {
  add: { btn: 'btn-add', idle: '＋ Добавить точку' },
  here: { btn: 'btn-here', idle: '📍 Я здесь' },
};

function setMode(mode) {
  pickMode = mode;
  if (mode) showList(false);
  for (const [k, m] of Object.entries(MODES)) {
    $(m.btn).classList.toggle('active', k === mode);
    $(m.btn).textContent = k === mode ? 'Кликните по карте (Esc)' : m.idle;
  }
  map.getContainer().style.cursor = mode ? 'crosshair' : '';
}

function drawHere() {
  hereMarker?.remove();
  if (!here) return;
  hereMarker = L.circleMarker(here, { radius: 9, weight: 4, color: '#fff', fillOpacity: 1, className: 'here' })
    .bindTooltip('Вы здесь')
    .addTo(map);
}

function setHere(latlng) {
  here = { lat: latlng.lat, lon: latlng.lng };
  store.set('here', here);
  drawHere();
  render();
  $('list').scrollTop = 0;
}

function askOnMap(nearestAfter) {
  wantNearest = nearestAfter;
  setMode('here');
  toast('Покажите на карте, где вы');
}

function locate(nearestAfter) {
  if (!api.geo || !navigator.geolocation) return askOnMap(nearestAfter);
  toast('Определяю, где вы…');
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      // Дальше 40 км от центра — человек не в городе или место определено неверно.
      const pos = { lat: coords.latitude, lng: coords.longitude };
      if (distM({ lat: pos.lat, lon: pos.lng }, { lat: VORONEZH[0], lon: VORONEZH[1] }) > 40000) return askOnMap(nearestAfter);
      $('toast').hidden = true;
      setMode(null);
      setHere(pos);
      if (nearestAfter) nearest(true);
      else map.setView(pos, Math.max(map.getZoom(), 16));
    },
    () => askOnMap(nearestAfter),
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
  );
}

// Ближайшая открытая из прошедших фильтры; без своего места сначала просим его показать.
let wantNearest = false;
function nearest(located) {
  // С геолокацией место каждый раз свежее: человек мог уйти.
  if (located !== true && (api.geo || !here)) return locate(true);
  showList(false);
  // У многих кафе и ТЦ в OSM нет режима, а с 10 до 21 они почти всегда открыты; заправки сетей — круглые сутки.
  const hour = new Date().getHours();
  const p = visible().find((x) => x.open === true || (x.venue && !x.hours && (x.fuel || (hour >= 10 && hour < 21))));
  if (!p) return alert('Среди показанных точек сейчас нет открытых. Снимите часть фильтров.');
  select(p.id, false);
  map.fitBounds([[here.lat, here.lon], [p.lat, p.lon]], { padding: [60, 60], maxZoom: 17, animate: false });
  p.marker.openPopup();
}

$('btn-add').addEventListener('click', () => setMode(pickMode === 'add' ? null : 'add'));
$('btn-here').addEventListener('click', () => {
  if (pickMode === 'here') return setMode(null);
  locate(false);
});
$('btn-view').addEventListener('click', () => showList(!document.body.classList.contains('show-list')));
// Кнопка «Назад» на Android: закрыть то, что открыто; false — можно выходить.
window.handleBack = () => {
  if (!$('dialog-backdrop').hidden) closeEditor();
  else if (pickMode) setMode(null);
  else if (document.querySelector('.leaflet-popup')) map.closePopup();
  else if (document.body.classList.contains('show-list')) showList(false);
  else return false;
  return true;
};
$('btn-nearest').addEventListener('click', nearest);
map.on('click', (e) => {
  const mode = pickMode;
  if (!mode) return;
  setMode(null);
  if (mode === 'add') return openEditor(null, e.latlng);
  setHere(e.latlng);
  if (wantNearest) nearest(true);
  wantNearest = false;
});

// ---------- Фильтры и загрузка ----------

if (narrow()) map.zoomControl.remove();
const FILTERS = ['f-open', 'f-free', 'f-wheel', 'f-sure', 'f-private'];
const saved = store.get('filters', {});
for (const id of FILTERS) $(id).checked = !!saved[id];
for (const id of FILTERS) {
  $(id).addEventListener('input', () => {
    store.set('filters', Object.fromEntries(FILTERS.map((f) => [f, $(f).checked])));
    render();
  });
}
$('search').addEventListener('input', () => {
  render();
  $('list').scrollTop = 0;
});

// quiet — обновление само при запуске: о неудаче молчим, карта уже показана из сохранённых данных.
async function refresh(quiet) {
  const btn = $('btn-refresh');
  btn.disabled = true;
  btn.textContent = '⟳ Загрузка…';
  try {
    const { data } = await api.refreshOsm();
    osmElements = data.elements;
    rebuild();
  } catch {
    if (!quiet) toast('OpenStreetMap не отвечает, показываю сохранённые данные');
  } finally {
    btn.disabled = false;
    btn.textContent = '⟳ Обновить';
  }
}

$('btn-refresh').addEventListener('click', () => refresh());
document.querySelectorAll('[data-ext]').forEach((a) =>
  a.addEventListener('click', (e) => {
    e.preventDefault();
    api.openExternal(a.dataset.ext);
  }),
);

// Раз в минуту обновляем статусы; пока открыта карточка, перерисовку откладываем.
function tick() {
  if (document.hidden) return;
  for (const p of points) p.open = Hours.isOpen(p.hours);
  if (!document.querySelector('.leaflet-popup')) render();
}
setInterval(tick, 60000);
document.addEventListener('visibilitychange', tick); // свернули и вернулись — статусы сразу свежие

(async () => {
  edits = await api.loadEdits();
  shared = await api.loadExtra();
  extraPoints = shared.points;
  const { data } = await api.loadOsm();
  osmElements = data.elements;
  $('version').textContent = 'v' + (await api.version());
  rebuild();
  drawHere();
  loadShared();
  // Свежие данные сами качаем, только если имеющимся больше недели: сервер OpenStreetMap медленный и общий.
  const age = Date.now() - Date.parse(data.osm3s?.timestamp_osm_base);
  if (!(age < 7 * 86400000)) refresh(true);
})();
