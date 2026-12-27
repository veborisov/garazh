(function () {
  'use strict';
  const G = window.Game;
  const KEY = 'service-call-save';
  const $ = q => document.querySelector(q);
  const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const usd = v => (v < 0 ? '−$' : '$') + Math.abs(Math.round(v)).toLocaleString('ru-RU');

  let s = load();
  let tab = 'tickets';
  let toastTimer;

  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      return d && d.v === G.VERSION ? d : null;
    } catch (e) { return null; }
  }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* приватный режим */ } };

  function toast(text) {
    const el = $('#toast');
    el.textContent = text; el.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.style.display = 'none'; }, 2600);
  }

  const bar = (v, color) => `<div class="bar"><i style="width:${Math.round(v)}%${color ? ';background:' + color : ''}"></i></div>`;
  const btn = (act, label, id, extra, off) => `<button data-act="${act}" data-id="${id || ''}" data-x="${extra || ''}"${off ? ' disabled' : ''}>${label}</button>`;

  function header() {
    const weekday = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт'][(s.day - 1) % 5];
    const tabs = [['tickets', `Заявки (${s.tickets.length})`], ['staff', 'Мастера'], ['store', 'Склад'], ['firm', 'Фирма'], ['log', 'Журнал']];
    $('header').innerHTML = `<div class="row"><b class="name">${esc(s.company)}</b><span class="dim">Кливленд, Огайо · v${G.VERSION}</span></div>
      <div class="stats"><span>Неделя <b>${Math.ceil(s.day / 5)}</b>, ${weekday}</span>
      <span>Деньги <b class="${s.cash < 0 ? 'bad' : 'good'}">${usd(s.cash)}</b></span>
      <span>Репутация <b>${Math.round(s.rep)}</b>/100</span>
      <span>Мастеров <b>${s.staff.length}</b>/${G.OFFICES[s.office].staff}</span>
      <span>Фургонов <b>${s.vans}</b></span>${s.loan ? `<span>Долг <b class="bad">${usd(s.loan)}</b></span>` : ''}</div>
      <nav>${tabs.map(([k, n]) => `<button data-act="tab" data-id="${k}" class="${tab === k ? 'on' : ''}">${n}</button>`).join('')}</nav>`;
  }

  function ticketCard(t) {
    const left = t.due - s.day;
    const options = s.staff.map(p => {
      const no = p.course ? 'на учёбе' : !G.hasVan(s, p) ? 'без фургона' : t.cert && !p.cert ? 'нет сертификата' : '';
      const info = no || `${Math.round(G.chance(p, t) * 100)}% · ${G.jobHours(s, p, t).toFixed(1)} ч · занят ${G.queuedHours(s, p).toFixed(1)} ч`;
      return `<option value="${p.id}"${t.tech === p.id ? ' selected' : ''}${no ? ' disabled' : ''}>${esc(p.name)} — ${info}</option>`;
    }).join('');
    const part = t.part ? (t.left != null ? '' : `<div class="dim ${s.parts[t.part] ? '' : 'bad'}">Деталь: ${G.PARTS[t.part].name} (на складе ${s.parts[t.part]})</div>`) : '';
    return `<div class="card">
      <div class="row"><h3>${esc(t.client)}</h3><b class="good">${usd(t.pay)}</b></div>
      <div><span class="tag">${t.dev === 'ATM' ? 'Банкомат' : 'POS'}</span> ${t.fault}</div>
      <div class="dim">${G.SKILLS[t.skill]} · сложность ${'★'.repeat(t.diff)}${'☆'.repeat(4 - t.diff)} · миль до клиента: ${t.miles}</div>
      <div class="dim ${left <= 0 ? 'bad' : ''}">${left <= 0 ? 'Срок: сегодня' : 'Срок: ещё ' + (left + 1) + ' дн.'}${t.contract ? ' · по контракту, штраф $250' : ''}${t.cert ? ' · нужен сертификат' : ''}</div>
      ${part}
      <div class="acts"><select data-ticket="${t.id}"><option value="0">— не назначено —</option>${options}</select></div>
    </div>`;
  }

  function personCard(p, hired) {
    const course = p.course ? G.COURSES.find(c => c.id === p.course.id) : null;
    const skills = Object.entries(G.SKILLS).map(([k, n]) => `<div class="skill"><span>${n}</span>${bar(p[k])}<b>${Math.round(p[k])}</b></div>`).join('');
    let body = `<div class="card"><div class="row"><h3>${esc(p.name)}</h3><span class="dim">${usd(p.salary)}/нед.</span></div>${p.cert ? '<span class="tag">сертификат</span>' : ''}${skills}`;
    if (!hired) return body + `<div class="acts">${btn('hire', 'Нанять ($400)', p.id)}</div></div>`;
    body += `<div class="skill"><span>Настрой</span>${bar(p.morale, p.morale < 40 ? 'var(--bad)' : 'var(--good)')}<b>${Math.round(p.morale)}</b></div>
      <div class="skill"><span>Усталость</span>${bar(p.fatigue, 'var(--acc)')}<b>${Math.round(p.fatigue)}</b></div>
      <div class="dim">${course ? `Учится: ${course.name}, осталось ${p.course.left} дн.` : !G.hasVan(s, p) ? '<span class="bad">Нет фургона — не выезжает</span>' : `Заявок в очереди: ${p.queue.length} (${G.queuedHours(s, p).toFixed(1)} ч)`} · выполнено: ${p.done}</div>
      <div class="acts"><select data-train="${p.id}"${p.course ? ' disabled' : ''}><option value="">Отправить на курс…</option>${G.COURSES.filter(c => !(c.cert && p.cert)).map(c => `<option value="${c.id}">${c.name} — ${usd(c.cost)}, ${c.days} дн.</option>`).join('')}</select></div>
      <div class="acts">${btn('raise', 'Зарплата +10%', p.id)}${btn('fire', 'Уволить', p.id)}</div></div>`;
    return body;
  }

  const views = {
    tickets() {
      const list = [...s.tickets].sort((a, b) => (a.tech ? 1 : 0) - (b.tech ? 1 : 0) || a.due - b.due || b.pay - a.pay);
      const hint = s.day <= 2 ? '<p class="dim">Выберите мастера в каждой заявке (рядом шанс успеха и время), затем жмите «Рабочий день». В дне 8 часов. Детали заказывайте на складе заранее: везут один день.</p>' : '';
      return hint + (list.length ? `<div class="grid">${list.map(ticketCard).join('')}</div>` : '<p class="dim">Заявок нет — спокойный день.</p>');
    },
    staff() {
      return `<h2>Ваши люди</h2><div class="grid">${s.staff.map(p => personCard(p, true)).join('')}</div>
        <h2>Кандидаты <span class="dim">(новые по пятницам)</span></h2><div class="grid">${s.market.map(p => personCard(p, false)).join('') || '<p class="dim">Пока никого.</p>'}</div>`;
    },
    store() {
      return `<div class="grid">${Object.entries(G.PARTS).map(([k, p]) => {
        const coming = s.orders.filter(o => o.part === k).length;
        const need = s.tickets.filter(t => t.part === k && t.left == null).length;
        return `<div class="card"><div class="row"><h3>${p.name}</h3><b>${s.parts[k]} шт.</b></div>
          <div class="dim">Едет: ${coming} · нужно по заявкам: <span class="${need > s.parts[k] + coming ? 'bad' : ''}">${need}</span></div>
          <div class="acts">${btn('buy', 'Заказать ' + usd(G.partPrice(s, k)), k)}${btn('buy3', '×3', k)}</div></div>`;
      }).join('')}</div>`;
    },
    firm() {
      const next = G.OFFICES[s.office + 1];
      const contracts = G.CONTRACTS.map(c => {
        const on = s.contracts.includes(c.id);
        const why = G.contractBlock(s, c);
        return `<div class="card"><div class="row"><h3>${c.name}</h3><b class="good">${usd(c.weekly)}/нед.</b></div>
          <div class="dim">Постоянные вызовы, за просрочку штраф.</div>
          <div class="acts">${on ? '<span class="good">Подписан</span>' : btn('sign', why ? 'Закрыто: ' + why : 'Подписать', c.id, '', !!why)}</div></div>`;
      }).join('');
      const ups = Object.entries(G.UPGRADES).map(([k, u]) => `<div class="card"><h3>${u.name}</h3><div class="dim">${u.desc}</div>
        <div class="acts">${s.upgrades[k] ? '<span class="good">Есть</span>' : btn('upg', 'Купить ' + usd(u.cost), k)}</div></div>`).join('');
      const lw = s.lastWeek;
      const max = Math.max(1, ...s.history.map(Math.abs));
      const chart = s.history.length ? `<div style="display:flex;align-items:flex-end;gap:3px;height:60px;margin-top:8px">${s.history.map(v => `<div title="${usd(v)}" style="flex:1;max-width:22px;height:${Math.max(3, Math.abs(v) / max * 100)}%;background:var(--${v < 0 ? 'bad' : 'good'})"></div>`).join('')}</div>` : '';
      return `<h2>Деньги</h2><div class="card">
          <div>${lw ? `Прошлая неделя: доход <b class="good">${usd(lw.income)}</b>, расход <b class="bad">${usd(lw.costs)}</b>` : '<span class="dim">Первая неделя ещё идёт.</span>'}</div>
          <div class="dim">Выполнено ${s.stats.done} · переделок ${s.stats.failed} · просрочено ${s.stats.late}</div>
          <div class="dim">Цель: ${usd(150000)} без учёта долга и репутация 80.</div>${chart}
          <div class="acts">${btn('loan', 'Кредит +$10 000 (1% в неделю)')}${s.loan ? btn('repay', 'Вернуть $10 000') : ''}</div></div>
        <h2>Контракты</h2><div class="grid">${contracts}</div>
        <h2>Расширение</h2><div class="grid">
          <div class="card"><h3>${G.OFFICES[s.office].name}</h3><div class="dim">Мест: ${G.OFFICES[s.office].staff} · аренда ${usd(G.OFFICES[s.office].rent)}/нед.</div>
            <div class="acts">${next ? btn('office', `Переехать: ${next.name} (${next.staff} мест) — ${usd(next.cost)}`) : '<span class="good">Самое большое помещение</span>'}</div></div>
          <div class="card"><h3>Фургоны: ${s.vans}</h3><div class="dim">Каждому выездному мастеру нужен свой. Обслуживание $90/нед.</div>
            <div class="acts">${btn('van', 'Купить ' + usd(G.VAN_PRICE))}</div></div>${ups}</div>
        <h2>Партия</h2><div class="acts">${btn('reset', 'Начать заново')}</div>`;
    },
    log() {
      return `<div class="log">${s.log.map(l => `<div class="${l.kind}"><span class="dim">н${Math.ceil(l.day / 5)} д${(l.day - 1) % 5 + 1}</span> ${esc(l.text)}</div>`).join('')}</div>`;
    },
  };

  function start() {
    $('header').innerHTML = '';
    $('.foot').style.display = 'none';
    $('main').innerHTML = `<div class="card" style="max-width:520px;margin:30px auto">
      <img src="img/logo.png" alt="Вызов принят" style="display:block;width:100%;height:auto;image-rendering:pixelated"><p class="dim" style="text-align:center;margin:4px 0">v${G.VERSION}</p>
      <p>Кливленд, Огайо. У вас гараж в Парме, один фургон, один мастер и $14 000. Банкоматы и кассовые терминалы ломаются каждый день — вырастите из этого сервисную фирму, которую знает весь штат.</p>
      <p class="dim">Название фирмы</p><input id="cname" maxlength="40" value="Lake Erie Terminal Service">
      <div class="acts">${btn('start', 'Открыть фирму')}</div></div>`;
  }

  function render() {
    if (!s) return start();
    $('.foot').style.display = 'flex';
    header();
    const over = s.over ? `<div class="card"><h2 class="bad">Банкротство</h2><p>Фирма продержалась ${Math.ceil(s.day / 5)} нед., выполнено заявок: ${s.stats.done}.</p>${btn('reset', 'Начать заново')}</div>` : '';
    $('main').innerHTML = over + views[tab]();
    $('#next').disabled = !!s.over;
  }

  function act(name, id, x) {
    const n = Number(id);
    const actions = {
      hire: () => G.hire(s, n),
      fire: () => confirm('Уволить мастера? Выплата — недельная зарплата.') ? G.fire(s, n) : null,
      raise: () => G.raise(s, n),
      buy: () => G.buyPart(s, id),
      buy3: () => G.buyPart(s, id) || G.buyPart(s, id) || G.buyPart(s, id),
      sign: () => G.sign(s, id),
      upg: () => G.upgrade(s, id),
      office: () => G.moveOffice(s),
      van: () => G.buyVan(s),
      loan: () => G.takeLoan(s),
      repay: () => G.repayLoan(s),
    };
    if (name === 'tab') { tab = id; scrollTo(0, 0); }
    else if (name === 'start') { s = G.newGame($('#cname').value.trim()); tab = 'tickets'; }
    else if (name === 'reset') { if (!s.over && !confirm('Стереть эту партию?')) return; s = null; localStorage.removeItem(KEY); }
    else if (actions[name]) { const err = actions[name](); if (err) toast(err); }
    if (s) save();
    render();
  }

  document.addEventListener('click', e => {
    const b = e.target.closest('button[data-act]');
    if (b) act(b.dataset.act, b.dataset.id, b.dataset.x);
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
  $('#next').addEventListener('click', () => {
    const before = s.cash;
    G.nextDay(s); save(); render();
    const diff = s.cash - before;
    const bad = s.log.filter(l => l.kind === 'bad' && l.day >= s.day - 1).length;
    toast(`За день: ${diff >= 0 ? '+' : ''}${usd(diff)}${bad ? ` · проблем: ${bad} (см. журнал)` : ''}`);
  });
  $('#auto').addEventListener('click', () => {
    const free = s.tickets.filter(t => !t.tech).length;
    G.autoAssign(s); save(); render();
    const n = free - s.tickets.filter(t => !t.tech).length;
    toast(n ? `Назначено заявок: ${n}` : 'Назначить некого: нет свободных часов, деталей или навыка');
  });

  window.__game = { get state() { return s; } };
  render();
})();
