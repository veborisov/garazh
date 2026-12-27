(function () {
  'use strict';
  const G = window.Game, X = window.Gfx;
  const KEY = 'service-call-save';
  const $ = q => document.querySelector(q);
  const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const usd = v => (v < 0 ? '−$' : '$') + Math.abs(Math.round(v)).toLocaleString('ru-RU');
  const signed = v => (v >= 0 ? '+' : '') + usd(v);
  const ic = X.icon;
  const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт'];
  const dayName = d => WEEKDAYS[(d - 1) % 5] + ', неделя ' + Math.ceil(d / 5);

  X.installCSS();
  let s = load();
  let tab = 'map';
  let sheet = null;      // { kind, ... } — нижняя карточка с подробностями
  let zoneFilter = null;
  let anim = null;       // идёт показ рабочего дня
  let frame = 0, ticker = null, toastTimer;

  function load() {
    try { return G.migrate(JSON.parse(localStorage.getItem(KEY))); } catch (e) { return null; }
  }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* приватный режим */ } };

  function toast(text, kind) {
    const el = $('#toast');
    el.textContent = text; el.className = kind || 'bad'; el.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.style.display = 'none'; }, 2600);
  }

  const bar = (v, color) => `<div class="bar"><i style="width:${Math.round(v)}%${color ? ';background:' + color : ''}"></i></div>`;
  const btn = (act, label, id, extra, off, cls) => `<button data-act="${act}" data-id="${id == null ? '' : id}" data-x="${extra || ''}"${cls ? ` class="${cls}"` : ''}${off ? ' disabled' : ''}>${label}</button>`;
  const faultIcon = t => (G.FAULTS.find(f => f.name === t.fault && f.dev === t.dev) || {}).ic || 'wrench';
  const devIcon = t => t.dev === 'ATM' ? 'atm' : 'pos';
  const techOf = t => s.staff.find(p => p.id === t.tech);

  function header() {
    const tabs = [['map', 'Карта', 'map'], ['tickets', 'Заявки', 'ticket'], ['staff', 'Мастера', 'person'], ['store', 'Склад', 'box'], ['firm', 'Фирма', 'firm'], ['log', 'Журнал', 'log']];
    const hot = s.tickets.filter(t => t.due <= s.day).length;
    $('header').innerHTML = `<div class="row"><b class="name">${esc(s.company)}</b><span class="dim nowrap">Кливленд · v${G.VERSION}</span></div>
      <div class="stats">
        <span class="stat">${ic('cal', 18)}<b>${WEEKDAYS[(s.day - 1) % 5]}</b>, нед. ${Math.ceil(s.day / 5)}</span>
        <span class="stat">${ic('money', 18)}<b class="${s.cash < 0 ? 'bad' : 'good'}">${usd(s.cash)}</b></span>
        <span class="stat">${ic('rep', 18)}<b>${Math.round(s.rep)}</b></span>
        <span class="stat">${ic('person', 18)}<b>${s.staff.length}</b>/${G.OFFICES[s.office].staff}</span>
        <span class="stat">${ic('van', 18)}<b>${s.vans}</b></span>
        ${s.loan ? `<span class="stat">${ic('loan', 18)}<b class="bad">${usd(s.loan)}</b></span>` : ''}
      </div>
      <nav>${tabs.map(([k, n, i]) => `<button data-act="tab" data-id="${k}" class="${tab === k ? 'on' : ''}">${ic(i)}<span>${n}</span>${k === 'tickets' ? `<em class="${hot ? 'hot' : ''}">${s.tickets.length}</em>` : ''}</button>`).join('')}</nav>`;
  }

  const dueHTML = t => {
    const left = t.due - s.day;
    return left <= 0 ? `<span class="bad nowrap">${ic('fire', 18)}срок сегодня</span>` : `<span class="nowrap">${ic('clock', 18)}ещё ${left + 1} дн.</span>`;
  };

  function ticketCard(t) {
    const tech = techOf(t);
    const options = s.staff.map(p => {
      const no = p.course ? 'на учёбе' : p.rest ? 'выходной' : !G.hasVan(s, p) ? 'без фургона' : t.cert && !p.cert ? 'нет сертификата' : '';
      const info = no || `${Math.round(G.chance(p, t) * 100)}% · ${G.jobHours(s, p, t).toFixed(1)} ч · занят ${G.queuedHours(s, p).toFixed(1)} ч`;
      return `<option value="${p.id}"${t.tech === p.id ? ' selected' : ''}${no ? ' disabled' : ''}>${esc(p.name)} — ${info}</option>`;
    }).join('');
    const part = t.part && t.left == null ? `<div class="line ${s.parts[t.part] ? 'dim' : 'bad'}">${ic(t.part, 18)}${G.PARTS[t.part].name}: на складе ${s.parts[t.part]}</div>` : '';
    return `<div class="card tk${t.due <= s.day ? ' hot' : ''}" id="t${t.id}">
      <div class="row top">${ic(devIcon(t), 36)}
        <div class="grow"><h3>${esc(t.client)}</h3><div class="line">${ic(faultIcon(t), 18)}${t.fault}</div></div>
        <b class="good pay">${usd(t.pay)}</b></div>
      <div class="meta">${dueHTML(t)}<span class="nowrap">${ic('pin', 18)}${G.ZONES[t.zone].name}, ${t.miles} миль</span>
        <span class="nowrap">${ic(t.skill, 18)}<span class="acc">${'★'.repeat(t.diff)}</span><span class="dim">${'★'.repeat(4 - t.diff)}</span></span></div>
      ${part}${t.contract ? `<div class="line dim">${ic('ticket', 18)}по контракту, за просрочку штраф $250</div>` : ''}${t.cert ? `<div class="line dim">${ic('cert', 18)}нужен сертификат</div>` : ''}
      ${t.left != null && tech ? `<div class="line dim">${ic('wrench', 18)}в работе, осталось ${t.left.toFixed(1)} ч</div>` : ''}
      <div class="assign">${tech ? X.portrait(tech, 32) : `<span class="noface">${ic('person')}</span>`}<select data-ticket="${t.id}"><option value="0">— мастер не назначен —</option>${options}</select></div>
    </div>`;
  }

  function stateLine(p) {
    const st = G.techState(s, p);
    if (st.st === 'course') { const c = G.COURSES.find(x => x.id === p.course.id); return `${ic('course', 18)}учится: ${c.name}, ещё ${p.course.left} дн.`; }
    if (st.st === 'rest') return `${ic('rest', 18)}сегодня выходной`;
    if (st.st === 'novan') return `<span class="bad">${ic('van', 18)}нет фургона — не выезжает</span>`;
    if (st.st === 'job') { const t = s.tickets.find(x => x.id === st.ticket); return `${ic('wrench', 18)}заявок: ${p.queue.length} (${G.queuedHours(s, p).toFixed(1)} ч), первая — ${esc(t.client)}`; }
    return `${ic('info', 18)}на базе, заявок нет`;
  }

  function personCard(p, hired) {
    const skills = Object.entries(G.SKILLS).map(([k, n]) => `<div class="skill">${ic(k, 18)}<span>${n}</span>${bar(p[k])}<b>${Math.round(p[k])}</b></div>`).join('');
    let body = `<div class="card" id="p${p.id}"><div class="row top">${X.portrait(p, 64)}
      <div class="grow"><h3>${esc(p.name)}${p.cert ? ' ' + ic('cert', 18) : ''}</h3><div class="dim">${usd(p.salary)} в неделю${hired ? ' · выполнено ' + p.done : ''}</div>
      ${hired ? `<div class="line">${stateLine(p)}</div>` : ''}</div></div>${skills}`;
    if (!hired) return body + `<div class="acts">${btn('hire', 'Нанять ($400)', p.id)}</div></div>`;
    body += `<div class="skill">${ic('heart', 18)}<span>Настрой</span>${bar(p.morale, p.morale < 40 ? 'var(--bad)' : 'var(--good)')}<b>${Math.round(p.morale)}</b></div>
      <div class="skill">${ic('zz', 18)}<span>Усталость</span>${bar(p.fatigue, p.fatigue >= 70 ? 'var(--bad)' : 'var(--acc)')}<b>${Math.round(p.fatigue)}</b></div>
      <div class="acts"><select data-train="${p.id}"${p.course ? ' disabled' : ''}><option value="">Отправить на курс…</option>${G.COURSES.filter(c => !(c.cert && p.cert)).map(c => `<option value="${c.id}">${c.name} — ${usd(c.cost)}, ${c.days} дн.</option>`).join('')}</select></div>
      <div class="acts">${btn('raise', 'Зарплата +10%', p.id)}${btn('rest', p.rest ? 'Отменить выходной' : 'Дать выходной', p.id, '', !!p.course)}${btn('fire', 'Уволить', p.id)}</div></div>`;
    return body;
  }

  // ---------- Карта ----------
  function sceneSize() {
    const avail = Math.min(document.documentElement.clientWidth - 24, 760);
    const k = avail >= 640 ? 3 : 2;
    return { k, L: X.layout(Math.max(150, Math.min(240, Math.floor(avail / k)))) };
  }

  // Близкие метки сливаются в одну, чтобы палец не промахивался.
  function clusters(L, k) {
    const out = [];
    for (const t of [...s.tickets].sort((a, b) => a.due - b.due || a.id - b.id)) {
      const q = L.pos(t);
      const c = out.find(c => Math.hypot(c.x - q.x, c.y - q.y) * k < 46);
      if (c) c.list.push(t); else out.push({ x: q.x, y: q.y, list: [t] });
    }
    return out;
  }

  function mapView() {
    const { k, L } = sceneSize();
    const probs = G.problems(s);
    const chips = probs.length
      ? probs.map((p, i) => `<button class="chip ${p.bad ? 'bad' : 'warn'}" data-act="prob" data-id="${i}">${ic(p.ic, 18)}${esc(chipText(p))}</button>`).join('')
      : `<span class="chip ok">${ic('check', 18)}Всё спокойно</span>`;
    const marks = clusters(L, k).map(c => {
      const left = Math.min(...c.list.map(t => t.due - s.day)), free = c.list.filter(t => !t.tech).length;
      const devs = new Set(c.list.map(t => t.dev));
      const x = Math.max(0, Math.min(L.W * k - 38, c.x * k - 19)), y = Math.max(0, (c.y - 14) * k - 38);
      return `<button class="mark${left <= 0 ? ' hot' : left === 1 ? ' soon' : ''}${free ? '' : ' done'}" style="left:${x}px;top:${y}px" data-act="mark" data-id="${c.list.map(t => t.id).join(',')}" title="${esc(c.list[0].client)}">
        ${ic(devs.size > 1 ? 'ticket' : devIcon(c.list[0]))}${c.list.length > 1 ? `<em>${c.list.length}</em>` : ''}<u>${left <= 0 ? '!' : left + 1}</u>${free ? '' : '<s></s>'}</button>`;
    }).join('');
    const zones = Object.keys(G.ZONES).map(z => {
      const n = s.tickets.filter(t => t.zone === z).length, q = L.zlabel(z);
      return `<button class="zl" style="left:${q.x * k}px;top:${q.y * k}px" data-act="zone" data-id="${z}">${G.ZONES[z].name}${n ? ` <b>${n}</b>` : ''}</button>`;
    }).join('');
    const who = X.place(L, s).map(w => `<button class="who" style="left:${(w.x - 2) * k}px;top:${(w.y - 2) * k}px;width:${13 * k}px;height:${17 * k}px" data-act="who" data-id="${w.p.id}" title="${esc(w.p.name)}"></button>`).join('');
    const rooms = X.ROOMS.map(([key, name]) => {
      const r = L.rooms[key];
      const label = key === 'garage' ? `Гараж · ${s.vans} фург.` : key === 'crew' ? 'Отдых' : name;
      return `<button class="room" style="left:${r.x * k}px;top:${r.y * k}px;width:${r.w * k}px;height:${r.h * k}px" data-act="room" data-id="${key}"><span>${label}</span></button>`;
    }).join('');
    return `<div class="chips">${chips}</div>
      <div class="scene" style="width:${L.W * k}px;height:${L.H * k}px"><canvas id="scene" width="${L.W}" height="${L.H}"></canvas>
        <span class="lake" style="top:${3 * k}px">озеро Эри</span>${zones}${rooms}
        <span class="sign" style="top:${L.mapH * k}px;height:${L.roof * k}px">${esc(G.OFFICES[s.office].name)}</span>${who}${marks}</div>
      <p class="dim center">Метки — заявки: цифра — сколько дней осталось, зелёная точка — мастер назначен. Касайтесь меток, людей и комнат.</p>`;
  }
  const chipText = p => p.text.length > 34 ? p.text.slice(0, 33) + '…' : p.text;

  function drawMap() {
    const c = $('#scene');
    if (!c || !s) return;
    const { L } = sceneSize();
    X.drawScene(c.getContext('2d'), L, s, frame, null);
  }
  // Сцена оживает только когда её видно: вкладка активна, холст на экране, нет просьбы «меньше движения».
  function tick() {
    const c = $('#scene');
    if (!c || document.hidden || anim) return;
    const r = c.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return;
    frame++; drawMap();
  }
  function setTicker() {
    const need = !calm && !document.hidden && !!$('#scene');
    if (need && !ticker) ticker = setInterval(tick, 500);
    if (!need && ticker) { clearInterval(ticker); ticker = null; }
  }

  const views = {
    map: mapView,
    tickets() {
      let list = [...s.tickets].sort((a, b) => (a.tech ? 1 : 0) - (b.tech ? 1 : 0) || a.due - b.due || b.pay - a.pay);
      const all = list.length;
      if (zoneFilter) list = list.filter(t => t.zone === zoneFilter);
      const filter = zoneFilter ? `<div class="chips"><button class="chip warn" data-act="nozone">${ic('pin', 18)}${G.ZONES[zoneFilter].name}: ${list.length} из ${all} · показать все</button></div>` : '';
      return filter + (list.length ? `<div class="grid">${list.map(ticketCard).join('')}</div>` : '<p class="dim">Заявок нет — спокойный день.</p>');
    },
    staff() {
      return `<h2>Ваши люди</h2><div class="grid">${s.staff.map(p => personCard(p, true)).join('')}</div>
        <h2>Кандидаты <span class="dim">(новые по пятницам)</span></h2><div class="grid">${s.market.map(p => personCard(p, false)).join('') || '<p class="dim">Пока никого.</p>'}</div>`;
    },
    store() { return `<div class="grid">${Object.keys(G.PARTS).map(partCard).join('')}</div>`; },
    firm() {
      const next = G.OFFICES[s.office + 1];
      const cic = { gas: 'gas', super: 'cart', bank: 'bank' }, uic = { dispatcher: 'dispatcher', lab: 'lab', gps: 'gps' };
      const contracts = G.CONTRACTS.map(c => {
        const on = s.contracts.includes(c.id), why = G.contractBlock(s, c);
        return `<div class="card"><div class="row top">${ic(cic[c.id], 36)}<div class="grow"><h3>${c.name}</h3><div class="dim">Постоянные вызовы, за просрочку штраф.</div></div><b class="good pay">${usd(c.weekly)}<br><span class="dim">в неделю</span></b></div>
          <div class="acts">${on ? `<span class="good">${ic('check', 18)}Подписан</span>` : btn('sign', why ? 'Закрыто: ' + why : 'Подписать', c.id, '', !!why)}</div></div>`;
      }).join('');
      const ups = Object.entries(G.UPGRADES).map(([k, u]) => `<div class="card"><div class="row top">${ic(uic[k], 36)}<div class="grow"><h3>${u.name}</h3><div class="dim">${u.desc}</div></div></div>
        <div class="acts">${s.upgrades[k] ? `<span class="good">${ic('check', 18)}Есть</span>` : btn('upg', 'Купить ' + usd(u.cost), k)}</div></div>`).join('');
      const lw = s.lastWeek, max = Math.max(1, ...s.history.map(Math.abs));
      const chart = s.history.length ? `<div class="chart">${s.history.map(v => `<div title="${usd(v)}" style="height:${Math.max(3, Math.abs(v) / max * 100)}%;background:var(--${v < 0 ? 'bad' : 'good'})"></div>`).join('')}</div>` : '';
      return `<h2>Деньги</h2><div class="card">
          <div class="line">${ic('money', 18)}${lw ? `Прошлая неделя: доход <b class="good">${usd(lw.income)}</b>, расход <b class="bad">${usd(lw.costs)}</b>` : '<span class="dim">Первая неделя ещё идёт.</span>'}</div>
          <div class="line dim">${ic('cal', 18)}В пятницу уйдёт ${usd(G.weeklyCosts(s))}: зарплаты, аренда, фургоны.</div>
          <div class="line dim">${ic('check', 18)}Выполнено ${s.stats.done} · переделок ${s.stats.failed} · просрочено ${s.stats.late}</div>
          <div class="line dim">${ic('rep', 18)}Цель: ${usd(150000)} без учёта долга и репутация 80.</div>${chart}
          <div class="acts">${btn('loan', 'Кредит +$10 000 (1% в неделю)')}${s.loan ? btn('repay', 'Вернуть $10 000') : ''}</div></div>
        <h2>Контракты</h2><div class="grid">${contracts}</div>
        <h2>Расширение</h2><div class="grid">
          <div class="card"><div class="row top">${ic('firm', 36)}<div class="grow"><h3>${G.OFFICES[s.office].name}</h3><div class="dim">Мест: ${G.OFFICES[s.office].staff} · аренда ${usd(G.OFFICES[s.office].rent)} в неделю</div></div></div>
            <div class="acts">${next ? btn('office', `Переехать: ${next.name} (${next.staff} мест) — ${usd(next.cost)}`) : '<span class="good">Самое большое помещение</span>'}</div></div>
          <div class="card"><div class="row top">${ic('van', 36)}<div class="grow"><h3>Фургоны: ${s.vans}</h3><div class="dim">Каждому выездному мастеру нужен свой. Обслуживание $90 в неделю.</div></div></div>
            <div class="acts">${btn('van', 'Купить ' + usd(G.VAN_PRICE))}</div></div>${ups}</div>
        <h2>Партия</h2><div class="acts">${btn('reset', 'Начать заново')}</div>`;
    },
    log() {
      return `<div class="log">${s.log.map(l => `<div class="${l.kind}">${ic(l.kind === 'good' ? 'check' : l.kind === 'bad' ? 'cross' : 'info', 18)}<span class="dim">н${Math.ceil(l.day / 5)} ${WEEKDAYS[(l.day - 1) % 5]}</span> ${esc(l.text)}</div>`).join('')}</div>`;
    },
  };

  function partCard(k) {
    const p = G.PARTS[k];
    const coming = s.orders.filter(o => o.part === k).length;
    const need = s.tickets.filter(t => t.part === k && t.left == null).length;
    return `<div class="card"><div class="row top">${ic(k, 36)}<div class="grow"><h3>${p.name}</h3>
      <div class="dim">едет ${coming} · нужно по заявкам <b class="${need > s.parts[k] + coming ? 'bad' : ''}">${need}</b></div></div><b class="pay">${s.parts[k]} шт.</b></div>
      <div class="acts">${btn('buy', 'Заказать ' + usd(G.partPrice(s, k)), k)}${btn('buy3', '×3', k)}</div></div>`;
  }

  // ---------- Нижняя карточка ----------
  const person = p => `<button class="pline" data-act="who" data-id="${p.id}">${X.portrait(p, 32)}<span><b>${esc(p.name)}</b><br><span class="dim">${stateLine(p)}</span></span></button>`;

  const sheets = {
    tickets(o) {
      const list = o.ids.map(id => s.tickets.find(t => t.id === id)).filter(Boolean);
      if (!list.length) return `<h2>${esc(o.title || 'Заявки')}</h2><p class="dim">Здесь сейчас заявок нет.</p>`;
      const title = o.title || (list.length === 1 ? 'Заявка' : new Set(list.map(t => t.client)).size === 1 ? esc(list[0].client) + ': ' + list.length : 'Рядом заявок: ' + list.length);
      return `<h2>${title}</h2>${o.people || ''}<div class="grid">${list.map(ticketCard).join('')}</div>`;
    },
    who(o) {
      const p = s.staff.find(x => x.id === o.id);
      if (!p) return '<p class="dim">Этот человек у вас больше не работает.</p>';
      return `<div class="row top">${X.portrait(p, 64)}<div class="grow"><h2>${esc(p.name)}</h2><div class="line">${stateLine(p)}</div></div></div>
        ${Object.entries(G.SKILLS).map(([k, n]) => `<div class="skill">${ic(k, 18)}<span>${n}</span>${bar(p[k])}<b>${Math.round(p[k])}</b></div>`).join('')}
        <div class="skill">${ic('heart', 18)}<span>Настрой</span>${bar(p.morale, p.morale < 40 ? 'var(--bad)' : 'var(--good)')}<b>${Math.round(p.morale)}</b></div>
        <div class="skill">${ic('zz', 18)}<span>Усталость</span>${bar(p.fatigue, p.fatigue >= 70 ? 'var(--bad)' : 'var(--acc)')}<b>${Math.round(p.fatigue)}</b></div>
        <div class="acts">${btn('go', 'К мастеру', 'staff', 'p' + p.id)}${btn('rest', p.rest ? 'Отменить выходной' : 'Дать выходной', p.id, '', !!p.course)}</div>`;
    },
    room(o) {
      const k = o.id, by = st => s.staff.filter(p => G.techState(s, p).st === st);
      if (k === 'garage') {
        const no = by('novan');
        return `<h2>${ic('van')} Гараж</h2><p>Фургонов: <b>${s.vans}</b>, мастеров: <b>${s.staff.length}</b>. Без фургона мастер на вызов не уедет.</p>
          ${no.length ? '<p class="bad">Сидят без фургона:</p>' + no.map(person).join('') : ''}${by('idle').length ? '<p class="dim">Свободны, ждут заявок:</p>' + by('idle').map(person).join('') : ''}
          <div class="acts">${btn('van', 'Купить фургон ' + usd(G.VAN_PRICE))}</div>`;
      }
      if (k === 'crew') { const r = by('rest'); return `<h2>${ic('rest')} Комната отдыха</h2>${r.length ? r.map(person).join('') : '<p class="dim">Сегодня никто не отдыхает. Выходной снимает усталость: дайте его тому, кто вымотался.</p>'}`; }
      if (k === 'store') return `<h2>${ic('box')} Склад</h2><p class="dim">Деталь едет один день. Красным — не хватает по заявкам.</p><div class="grid">${Object.keys(G.PARTS).map(partCard).join('')}</div>`;
      if (k === 'class') { const c = by('course'); return `<h2>${ic('course')} Учёба</h2>${c.length ? c.map(person).join('') : '<p class="dim">Никто не учится. Курсы поднимают навык и дают сертификат.</p>'}<div class="acts">${btn('go', 'К мастерам', 'staff')}</div>`; }
      const uk = k === 'disp' ? 'dispatcher' : 'lab', u = G.UPGRADES[uk];
      return `<h2>${ic(uk)} ${u.name}</h2><p>${u.desc}</p><div class="acts">${s.upgrades[uk] ? `<span class="good">${ic('check', 18)}Уже работает</span>` : btn('upg', 'Купить ' + usd(u.cost), uk)}</div>`;
    },
    prob(o) {
      const p = o.p, where = { tickets: 'К заявкам', staff: 'К мастеру', store: 'На склад', firm: 'В раздел «Фирма»' }[p.tab];
      return `<h2 class="${p.bad ? 'bad' : 'acc'}">${ic(p.ic)} ${p.bad ? 'Проблема' : 'Стоит заметить'}</h2><p>${esc(p.text)}</p>
        <div class="acts">${btn('go', where, p.tab, p.tech ? 'p' + p.tech : p.zone ? 'z' + p.zone : '')}</div>`;
    },
    summary() {
      const r = s.report, techName = id => { const p = s.staff.find(x => x.id === id); return p ? p : null; };
      const rows = r.trips.map(t => {
        const p = techName(t.tech), face = p ? X.portrait(p, 32) : `<span class="noface">${ic('person')}</span>`;
        const res = t.res === 'ok' ? `<b class="good">+${usd(t.pay)}</b>` : t.res === 'fail' ? '<b class="bad">не вышло</b>' : t.res === 'part' ? `<b class="bad">нет детали</b>` : '<span class="acc">закончит завтра</span>';
        return `<div class="res">${ic(t.res === 'ok' ? 'check' : t.res === 'go' ? 'clock' : 'cross', 18)}${face}<span class="grow">${esc(t.client)}</span>${res}</div>`;
      }).join('');
      const late = r.late.map(l => `<div class="res">${ic('fire', 18)}<span class="grow">Просрочено: ${esc(l.client)}</span><b class="bad">${l.fine ? '−' + usd(l.fine) : 'клиент ушёл'}</b></div>`).join('');
      const pay = r.pay ? `<div class="res">${ic('cal', 18)}<span class="grow">Пятница: зарплата и аренда${r.pay.contracts ? ', контракты +' + usd(r.pay.contracts) : ''}</span><b class="bad">−${usd(r.pay.salaries + r.pay.fixed)}</b></div>${r.pay.quit.map(n => `<div class="res">${ic('cross', 18)}<span class="grow bad">${esc(n)}: заявление на стол</span></div>`).join('')}` : '';
      const notes = r.notes.map(n => `<div class="res">${ic(n.ic, 18)}<span class="grow">${esc(n.text)}</span></div>`).join('') + r.rest.map(id => { const p = techName(id); return p ? `<div class="res">${ic('rest', 18)}<span class="grow">${esc(p.name)}: выходной, сил прибавилось</span></div>` : ''; }).join('');
      const dRep = Math.round((r.rep1 - r.rep0) * 10) / 10;
      return `<h2>${ic('sun')} Итог: ${dayName(r.day)}</h2>
        <div class="totals"><div>${ic('money')}<b class="${r.cash1 - r.cash0 >= 0 ? 'good' : 'bad'}">${signed(r.cash1 - r.cash0)}</b></div>
          <div>${ic('rep')}<b class="${dRep >= 0 ? 'good' : 'bad'}">${dRep >= 0 ? '+' : '−'}${Math.abs(dRep)}</b></div></div>
        ${rows || late || pay ? '' : '<p class="dim">Никто никуда не выезжал. Назначьте мастеров на заявки: без выездов фирма только тратит.</p>'}
        ${rows}${late}${pay}${notes}
        ${r.parts ? `<div class="res">${ic('box', 18)}<span class="grow">Приехали детали: ${r.parts}</span></div>` : ''}
        ${r.fresh > 0 ? `<div class="res">${ic('ticket', 18)}<span class="grow">Новых заявок: ${r.fresh}</span></div>` : ''}
        ${r.won ? `<div class="res">${ic('rep', 18)}<span class="grow good">Вы — главная сервисная фирма Огайо! Цель достигнута, играть можно дальше.</span></div>` : ''}
        ${s.over ? `<p class="bad">Банк закрыл счета. Фирма обанкротилась.</p>` : ''}
        <div class="acts">${btn('close', 'Дальше', '', '', false, 'main')}</div>`;
    },
    event() {
      const e = G.eventView(s);
      if (!e) return '';
      return `<h2>${ic(e.ic)} ${e.title}</h2><p>${esc(e.text)}</p><div class="acts col">${e.opts.map((o, i) => btn('choose', esc(o), i)).join('')}</div>`;
    },
  };

  function renderSheet() {
    const el = $('#sheet');
    if (sheet && sheet.kind === 'event' && !s.event) sheet = null;
    if (!sheet || !s) { el.style.display = 'none'; el.innerHTML = ''; document.body.classList.remove('sheeted'); return; }
    const keep = el.querySelector('.box') ? el.querySelector('.box').scrollTop : 0;
    el.innerHTML = `<div class="box">${sheet.modal ? '' : '<button class="x" data-act="close" aria-label="Закрыть">×</button>'}${sheets[sheet.kind](sheet)}</div>`;
    el.style.display = 'flex';
    el.querySelector('.box').scrollTop = sheet.fresh ? 0 : keep;
    sheet.fresh = false;
    document.body.classList.add('sheeted');
  }
  const open = o => { sheet = Object.assign({ fresh: true }, o); };

  function start() {
    $('header').innerHTML = '';
    $('.foot').style.display = 'none';
    $('main').innerHTML = `<div class="card startcard">
      <img class="logo" src="img/logo.png" alt="Вызов принят" width="387" height="200">
      <canvas id="demo" class="px"></canvas>
      <p>Кливленд, Огайо. У вас гараж в Парме, один фургон, один мастер и $14 000. Банкоматы и кассовые терминалы ломаются каждый день — вырастите из этого сервисную фирму, которую знает весь штат.</p>
      <p class="dim">Название фирмы</p><input id="cname" maxlength="40" value="Lake Erie Terminal Service">
      <div class="acts">${btn('start', 'Открыть фирму', '', '', false, 'main')}</div>
      <p class="dim center">версия ${G.VERSION}</p></div>`;
    const c = $('#demo'), L = X.layout(168), demo = G.newGame('', 7);
    c.width = L.W; c.height = L.H;
    X.drawScene(c.getContext('2d'), L, demo, 0, null);
  }

  function render() {
    renderSheet();
    if (!s) { start(); setTicker(); return; }
    $('.foot').style.display = 'flex';
    header();
    const over = s.over ? `<div class="card"><h2 class="bad">Банкротство</h2><p>Фирма продержалась ${Math.ceil(s.day / 5)} нед., выполнено заявок: ${s.stats.done}.</p>${btn('reset', 'Начать заново')}</div>` : '';
    $('main').innerHTML = over + views[tab]();
    $('#next').disabled = !!s.over;
    drawMap(); setTicker();
  }

  // ---------- Рабочий день ----------
  function runDay() {
    if (anim || !s || s.over) return;
    const snap = JSON.parse(JSON.stringify(s));
    G.nextDay(s); save();
    sheet = null;
    const done = () => { open({ kind: 'summary', modal: true }); render(); };
    const { k, L } = sceneSize();
    const a = X.makeAnim(L, snap, s.report);
    if (calm || !a.vans.length) return done();
    const el = $('#day');
    el.innerHTML = `<div class="cap">${ic('sun')} ${dayName(snap.day)}</div>
      <div class="scene" style="width:${L.W * k}px;height:${L.H * k}px"><canvas width="${L.W}" height="${L.H}"></canvas></div>
      <div class="dim">Коснитесь, чтобы пропустить</div>`;
    el.style.display = 'flex';
    const ctx = el.querySelector('canvas').getContext('2d'), t0 = performance.now(), dur = 2400 + Math.min(1600, a.vans.length * 400);
    anim = { stop: () => { if (!anim) return; anim = null; el.style.display = 'none'; el.innerHTML = ''; done(); } };
    const step = now => {
      if (!anim) return;
      a.u = Math.min(1, (now - t0) / dur);
      X.drawScene(ctx, L, snap, Math.floor((now - t0) / 250), a);
      if (a.u >= 1) return setTimeout(() => anim && anim.stop(), 500);
      requestAnimationFrame(step);
    };
    X.drawScene(ctx, L, snap, 0, a);
    requestAnimationFrame(step);
  }

  function act(name, id, x) {
    const n = Number(id);
    const actions = {
      hire: () => G.hire(s, n),
      fire: () => confirm('Уволить мастера? Выплата — недельная зарплата.') ? G.fire(s, n) : null,
      raise: () => G.raise(s, n),
      rest: () => G.rest(s, n),
      buy: () => G.buyPart(s, id),
      buy3: () => G.buyPart(s, id) || G.buyPart(s, id) || G.buyPart(s, id),
      sign: () => G.sign(s, id),
      upg: () => G.upgrade(s, id),
      office: () => G.moveOffice(s),
      van: () => G.buyVan(s),
      loan: () => G.takeLoan(s),
      repay: () => G.repayLoan(s),
      choose: () => G.choose(s, n),
    };
    const good = { hire: 'Принят на работу', buy: 'Заказано, приедет завтра', buy3: 'Заказано 3 шт., приедут завтра', sign: 'Контракт подписан', upg: 'Куплено', office: 'Переехали!', van: 'Фургон куплен', raise: 'Зарплата поднята, настрой лучше', loan: 'Кредит получен', repay: 'Часть долга возвращена' };
    let after = null;
    if (name === 'tab') { tab = id; zoneFilter = null; sheet = null; scrollTo(0, 0); }
    else if (name === 'start') { s = G.newGame($('#cname').value.trim()); tab = 'map'; }
    else if (name === 'reset') { if (!s.over && !confirm('Стереть эту партию?')) return; s = null; sheet = null; localStorage.removeItem(KEY); }
    else if (name === 'close') { const was = sheet; sheet = null; if (was && was.kind === 'summary' && s.event) open({ kind: 'event', modal: true }); }
    else if (name === 'mark') open({ kind: 'tickets', ids: id.split(',').map(Number) });
    else if (name === 'who') open({ kind: 'who', id: n });
    else if (name === 'room') open({ kind: 'room', id });
    else if (name === 'zone') {
      const here = X.place(sceneSize().L, s).filter(w => w.zone === id).map(w => w.p);
      open({ kind: 'tickets', title: ic('pin') + ' ' + G.ZONES[id].name, ids: s.tickets.filter(t => t.zone === id).map(t => t.id), people: here.length ? '<p class="dim">Сюда едут:</p>' + here.map(person).join('') : s.tickets.some(t => t.zone === id) ? '<p class="acc">Сюда пока никто не едет.</p>' : '' });
    }
    else if (name === 'prob') open({ kind: 'prob', p: G.problems(s)[n] || { ic: 'check', text: 'Уже решено.', tab: 'map' } });
    else if (name === 'nozone') zoneFilter = null;
    else if (name === 'go') {
      tab = id; sheet = null; zoneFilter = x && x[0] === 'z' ? x.slice(1) : null;
      after = () => { const el = x && x[0] === 'p' && document.getElementById(x); if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); } else scrollTo(0, 0); };
    }
    else if (actions[name]) { const err = actions[name](); if (err) toast(err); else if (good[name]) toast(good[name], 'good'); }
    if (s) save();
    render();
    if (after) after();
  }

  document.addEventListener('click', e => {
    if (anim) { anim.stop(); return; }
    const b = e.target.closest('button[data-act]');
    if (b) return act(b.dataset.act, b.dataset.id, b.dataset.x);
    if (e.target.id === 'sheet' && sheet && !sheet.modal) act('close');
  });
  document.addEventListener('change', e => {
    const el = e.target;
    let err = null;
    if (el.dataset.ticket) err = G.assign(s, Number(el.dataset.ticket), Number(el.value));
    else if (el.dataset.train && el.value) err = G.train(s, Number(el.dataset.train), el.value);
    else return;
    if (err) toast(err);
    save(); render();
  });
  $('#next').addEventListener('click', e => { e.stopPropagation(); runDay(); });
  $('#auto').addEventListener('click', () => {
    const free = s.tickets.filter(t => !t.tech).length;
    G.autoAssign(s); save(); render();
    const n = free - s.tickets.filter(t => !t.tech).length;
    toast(n ? `Назначено заявок: ${n}` : 'Назначить некого: нет свободных часов, деталей или навыка', n ? 'good' : 'bad');
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && anim) anim.stop(); setTicker(); });
  let rz;
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (!anim) render(); }, 200); });

  window.__game = { get state() { return s; }, get anim() { return !!anim; }, get sheet() { return sheet && sheet.kind; }, render, set state(v) { s = v; save(); render(); } };
  if (s && s.event) open({ kind: 'event', modal: true });
  render();
})();
