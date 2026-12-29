(function () {
  'use strict';
  const G = window.Game, X = window.Gfx;
  const KEY = 'service-call-save';
  // Две независимые партии: своя фирма (KEY) и «Вызов недели». Какая открыта — помнит slot.
  const LS = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* приватный режим */ } }, del(k) { try { localStorage.removeItem(k); } catch (e) { /* приватный режим */ } } };
  let slot = LS.get(KEY + '-slot') === 'week' ? 'week' : 'main';
  const slotKey = () => slot === 'week' ? KEY + '-week' : KEY;
  const $ = q => document.querySelector(q);
  const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const usd = v => (v < 0 ? '−$' : '$') + Math.abs(Math.round(v)).toLocaleString('ru-RU');
  const signed = v => (v >= 0 ? '+' : '') + usd(v);
  const ic = X.icon;
  const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт'];
  const whyIdle = p => p.course ? 'на учёбе' : p.proj ? 'на большом заказе' : p.rest ? 'выходной' : 'ездит напарником';
  const takeVan = (p, d) => `<button data-act="takevan" data-id="${p.id}:${d.id}" class="main">Взять фургон: ${esc(d.name)}, ${whyIdle(d)}</button>`;
  const up = t => t[0].toUpperCase() + t.slice(1);
  const dayName = d => WEEKDAYS[(d - 1) % 5] + ', неделя ' + Math.ceil(d / 5);

  X.installCSS();
  let badSave = false;
  let s = load();
  let tab = 'map';
  let sheet = null;      // { kind, ... } — нижняя карточка с подробностями
  let zoneFilter = null;
  let anim = null;       // идёт показ рабочего дня
  let frame = 0, ticker = null, tickMs = 0, toastTimer;

  // Календарная неделя: по ней город вызова одинаков у всех.
  function weekKey(now) {
    const d = new Date(now || Date.now()), x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    x.setUTCDate(x.getUTCDate() + 4 - (x.getUTCDay() || 7));
    return x.getUTCFullYear() + '-' + String(Math.ceil(((x - Date.UTC(x.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7)).padStart(2, '0');
  }
  const weekName = key => 'неделя ' + Number(key.slice(5)) + ' · ' + key.slice(0, 4);
  const bests = () => { try { return JSON.parse(LS.get(KEY + '-best')) || {}; } catch (e) { return {}; } };
  function setSlot(to) { if (s) save(); slot = to; LS.set(KEY + '-slot', to); sheet = null; tab = 'map'; foldAll(); s = load(); }
  function weekNew() {
    const key = weekKey(), name = s && slot === 'main' ? s.company : ($('#cname') || {}).value || (s && s.company) || '';
    if (slot !== 'week') setSlot('week');
    foldAll(); s = G.newGame(name.trim(), 1 + Number(key.slice(0, 4)) * 100 + Number(key.slice(5)), 'week'); s.sprint.key = key; tab = 'map'; sheet = { kind: 'sprint', fresh: true };
  }
  const weekOn = () => { try { const w = JSON.parse(LS.get(KEY + '-week')); return !!w && w.sprint.key === weekKey() && !w.over; } catch (e) { return false; } };
  // Прошлая партия: начав заново, её можно вернуть, пока не начата ещё одна.
  const prevGame = () => { try { const p = G.migrate(JSON.parse(LS.get(KEY + '-prev'))); return p && p.staff ? p : null; } catch (e) { return null; } };
  const keepPrev = () => s.day <= 5 && !!prevGame();   // едва начатая фирма не вытесняет отложенную
  // Установка на телефон: Android и компьютер дают своё окно (beforeinstallprompt), на айфоне — подсказка словами.
  let setup = null;
  const inApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const apple = /iPhone|iPad/.test(navigator.userAgent);
  const setupCard = () => inApp() || !(setup || apple) ? '' : `<div class="card" id="setup"><div class="row top">${ic('phone', 36)}<div class="grow"><b>Игра на экран телефона</b><div class="dim">${setup ? 'Откроется как приложение и будет работать без интернета. Партия останется.' : 'В Safari нажмите «Поделиться», потом «На экран “Домой”». Партия там начнётся своя.'}</div></div></div>${setup ? `<div class="acts">${btn('setup', 'Установить')}</div>` : ''}</div>`;
  const fillSetup = () => document.querySelectorAll('.setupslot').forEach(x => { x.innerHTML = setupCard(); });
  const prevBtn = () => { const p = slot === 'main' && prevGame(); return p ? `<div class="card prevc"><div class="row top">${ic('book', 36)}<div class="grow"><b>Прошлая партия цела</b><div class="dim">${esc(p.company)}, день ${p.day}, ${usd(p.cash)}</div></div></div><div class="acts">${btn('prevback', 'Вернуться к ней')}</div></div>` : ''; };
  function weekPlay() {   // вызов этой недели уже есть (идёт или окончен) — открыть его, иначе начать под именем своей фирмы
    let w = null; try { w = JSON.parse(LS.get(KEY + '-week')); } catch (e) { /* испорчено — начнём заново */ }
    if (w && w.sprint && w.sprint.key === weekKey()) setSlot('week'); else weekNew();
  }
  function weekScore() {   // записать рекорд, как только время вышло
    if (!s || !s.sprint || s.over !== 'time' || s.sprint.saved) return;
    const v = G.sprintView(s), b = bests(); s.sprint.was = b[v.key] || 0; s.sprint.saved = 1;
    if (v.score > s.sprint.was) { b[v.key] = v.score; LS.set(KEY + '-best', JSON.stringify(b)); }
  }

  // Партия, которую не удалось открыть, не пропадает: копия остаётся под ключом -bad.
  function load() {
    const raw = LS.get(slotKey()); if (!raw) return null;
    let g = null; try { g = G.migrate(JSON.parse(raw)); } catch (e) { /* испорчено */ }
    if (!g) { badSave = true; LS.set(KEY + '-bad', raw); }
    return g;
  }
  // Партия файлом: перенести на другой телефон или сохранить копию.
  const FILE = 'atm-save';
  function saveFile() {
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([JSON.stringify({ game: FILE, state: s })], { type: 'application/json' }));
    a.href = url; a.download = 'vyzov-prinyat-den-' + s.day + '.json'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
    toast('Файл партии отдан браузеру, ищите в загрузках', 'good');
  }
  // Файл мог прийти от кого угодно: разметку из строк убираем, партию пробуем целиком и только потом берём.
  function readFile(txt) {
    const d = JSON.parse(txt, (k, v) => { if (/[<>"]/.test(k)) throw new Error('ключ'); return typeof v === 'string' ? v.replace(/</g, '‹').replace(/>/g, '›').replace(/"/g, '”') : v; });
    if (!d || d.game !== FILE) return null;
    const g = G.migrate(d.state); if (!g || g.sprint) return null;
    G.nextDay(JSON.parse(JSON.stringify(g))); G.problems(g); G.bookView(g); G.starView(g);
    return g;
  }
  function takeFile(txt) {
    let g = null; try { g = readFile(txt); } catch (e) { /* не партия */ }
    if (!g) { toast('Это не файл партии, или он испорчен'); return false; }
    const old = s, oldTab = tab;
    s = g; sheet = null; tab = 'map';
    try { for (const t of Object.keys(views)) views[t](); render(); } catch (e) { s = old; tab = oldTab; render(); toast('Партия из файла не открылась, ваша на месте'); return false; }
    if (old && !old.over && !(old.day <= 5 && prevGame())) LS.set(KEY + '-prev', JSON.stringify(old));
    foldAll(); if (s.event) open({ kind: 'event', modal: true }); save(); render(); toast('Партия открыта: ' + s.company, 'good'); return true;
  }
  function pickFile() {
    const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json'; i.style.display = 'none'; document.body.append(i);
    i.onchange = () => { const f = i.files[0]; i.remove(); if (!f) return; if (f.size > 5e6) return toast('Это не файл партии, или он испорчен'); f.text().then(takeFile, () => toast('Файл не читается')); };
    i.oncancel = () => i.remove(); i.click();
  }
  const save = () => { try { localStorage.setItem(slotKey(), JSON.stringify(s)); } catch (e) { /* приватный режим */ } };

  // Звук: за одно касание звучит что-то одно — отклик кнопки или итог действия.
  let snd = null;
  const sfx = name => { if (window.Sfx) window.Sfx.play(name); };
  const sndFlush = () => { if (snd) sfx(snd); snd = null; };
  const sndSet = name => { snd = name; Promise.resolve().then(sndFlush); };
  // Плашка не ложится на окно обучения: оно внизу — встаёт над ним, оно вверху — под ним.
  function placeToast() {
    const el = $('#toast'), tut = $('#tut'), tb = tut.style.display === 'block' && tut.querySelector('.tb');
    el.style.top = el.style.bottom = '';
    if (!tb) return;
    const r = tb.getBoundingClientRect();
    if (tut.className === 'top') { el.style.top = Math.round(r.bottom + 8) + 'px'; el.style.bottom = 'auto'; } else { el.style.bottom = Math.round(innerHeight - r.top + 8) + 'px'; el.style.top = 'auto'; }
  }
  function toast(text, kind, undo, go) {   // go — кнопка в плашке: { act, id, text }
    sndSet(kind === 'good' ? 'good' : 'bad');
    const el = $('#toast');
    el.textContent = text; el.className = kind || 'bad'; el.style.display = 'block';
    const b0 = undo ? { act: 'undo', text: 'Отменить' } : go;
    if (b0) { const x = document.createElement('span'), b = document.createElement('button'); x.textContent = text; b.dataset.act = b0.act; if (b0.id != null) b.dataset.id = b0.id; b.textContent = b0.text; el.replaceChildren(x, b); el.style.display = 'flex'; }
    placeToast();
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.style.display = 'none'; }, b0 ? 6000 : 2600);
  }
  // Просрочки: готовый план, который можно принять одним касанием.
  let lastPlan = null;
  function rescueHTML() {
    const R = G.rescue(s), nm = n => esc(n.split(' ')[0]);
    if (!R.was) return '';
    if (!R.saved) return `<p class="dim">Перестановкой не спасти: не хватает рук или часов. Наймите мастера, отложите выходной или выберите, что важнее.</p>`;
    const row = x => x.k === 'due' ? `Очередь по срокам: <b>${nm(x.name)}</b>` : `${esc(x.client)} → <b>${x.k === 'give' ? nm(x.name) : 'первой'}</b><br><span class="dim small">${x.fast ? '«Быстро», ' : ''}шанс ${x.pct}%</span>`;
    return `<div class="pmbox rescue"><b>${ic('check', 18)}${R.left ? 'Можно успеть: ' + R.saved + ' из ' + R.was : R.was > 1 ? 'Можно успеть всё' : 'Можно успеть'}</b>${R.steps.map(x => `<div class="res">${ic(x.k === 'due' ? 'ticket' : x.k === 'give' ? 'person' : 'clock', 18)}<span class="grow">${row(x)}</span></div>`).join('')}<div class="acts">${btn('rescue', 'Сделать так', '', '', false, 'main')}</div></div>`;
  }
  // Итог раздачи: сколько отдано, что мешает остальным и кнопка, которая это решает.
  const WHY = { part: 'нет детали', hours: 'мало часов', skill: 'мало навыка', cert: 'нужен сертификат', van: 'нет фургона', crew: 'все заняты' };
  function autoToast(n) {
    const w = G.whyLeft(s), why = Object.keys(WHY).filter(k => w[k]).sort((a, b) => w[b] - w[a]), f = w.part ? G.partsFix(s) : null;
    if (!w.n) return toast(n ? 'Назначено заявок: ' + n : s.tickets.length ? 'Все заявки уже розданы' : 'Новых заявок нет', 'good');
    const hot = w.part ? G.problems(s).findIndex(p => p.k === 'part' && G.partNeed(s, p.part).hot) : -1;   // срок сегодня: завтрашний заказ не спасёт, в окне детали есть курьер
    const go = hot >= 0 ? { act: 'prob', id: hot, text: 'Как успеть' } : f && f.n && f.can ? { act: 'partsfix', text: 'Заказать ' + usd(f.cost) } : why[0] === 'part' ? { act: 'go', id: 'store', text: 'Склад' } : { act: 'go', id: 'staff', text: 'Мастера' };
    const rest = why.slice(2).reduce((a, k) => a + w[k], 0);   // две главные причины, остальное одним числом
    toast(`${n ? 'Отдано: ' + n + '. ' : ''}Без мастера: ${w.n} — ${why.slice(0, 2).map(k => WHY[k] + (why.length > 1 ? ' ' + w[k] : '')).join(', ')}${rest ? ', другое ' + rest : ''}`, n ? 'good' : 'bad', false, go);
  }
  // Покупка деталей с отменой: list — [{ part, n, rush }]. Не хватает на всё — берём, на сколько хватает.
  function buyList(list) {
    const got = []; let err = null, want = 0;
    for (const x of list) for (let i = 0; i < x.n; i++) {
      want++;
      const price = x.rush ? G.rushPrice(s, x.part) : G.partPrice(s, x.part), e = G.buyPart(s, x.part, x.rush);
      if (e) err = e; else got.push({ part: x.part, rush: !!x.rush, price });
    }
    if (!got.length) { toast(err || 'Всё уже заказано'); return false; }
    const sum = got.reduce((a, x) => a + x.price, 0), one = got.length === 1;
    lastBuy = { list: got, day: s.day, game: s };
    const fast = got.filter(x => x.rush).length;
    toast((fast && fast < got.length ? 'Курьер привёз: ' + fast + ', завтра приедут: ' + (got.length - fast) : got[0].rush ? (one ? 'Курьер привёз деталь' : 'Курьер привёз деталей: ' + got.length) : (one ? 'Заказано, приедет завтра' : 'Заказано деталей: ' + got.length + ', приедут завтра')) + ' (' + usd(sum) + ')' + (got.length < want ? '. На все ' + want + ' не хватило денег' : ''), 'good', true);
    return true;
  }
  let lastBuy = null;

  const bar = (v, color) => `<div class="bar"><i style="width:${Math.round(v)}%${color ? ';background:' + color : ''}"></i></div>`;
  // Поздняя игра: три вершины вместо одной цели (движок: starView). Пока вершины не открыты — пусто, остаётся прежняя карточка цели.
  const starsCard = s => {
    const v = G.starView(s);
    if (!v.open) return '';
    const H = s.history, back = Math.min(4, H.length - 1), pace = back > 0 ? (H[H.length - 1] - H[H.length - 1 - back]) / back : 0;
    const rows = v.list.map(x => {
      const left = x.id === 'cash' && !x.day && pace > 50 ? Math.ceil((x.parts[0].need - x.parts[0].n) / pace) : 0;
      return `<div class="star${x.day ? ' got' : ''}">${art({ cash: 'capital', team: 'school_own', city: 'team' }[x.id], 'strip')}<div class="line">${ic(x.ic, 18)}<b class="grow">${x.name}</b>${x.day ? `<span class="good small nowrap">${ic('check', 18)}взята</span>` : `<span class="dim small nowrap">${x.pct}%</span>`}</div>
        <div class="dim small">${x.text}</div>${x.day ? '' : x.parts.map(p => `<div class="line small"><span class="grow">${p.label}</span><b class="${p.ok ? 'good' : ''}">${p.money ? usd(p.n) : p.n}</b><span class="dim">&nbsp;из ${p.money ? usd(p.need) : p.need}</span></div>${bar(Math.max(0, p.pct), p.ok ? '' : 'var(--acc)')}`).join('')
          + `<div class="dim small">${x.hint}${left > 0 ? ' При темпе последних недель — через ' + left + ' нед.' : ''}</div>`}</div>`;
    }).join('');
    return `<div class="card wincard starcard"><div class="row">${ic('medal', 36)}<div class="grow"><b>Цель игры: главная фирма Огайо</b><div class="dim">${v.got === v.all ? '<span class="good">Все три вершины взяты. Фирма — легенда Огайо!</span>' : s.won ? '<span class="good">Звание ваше.</span> Вершин взято: ' + v.got + ' из ' + v.all + ' — остальные для легенды.' : 'Три дороги к званию, хватит любой одной. Каждая требует своей игры.'}</div></div></div>
      <div class="line small">${ic('rep', 18)}<span class="grow">${v.repOk ? 'Репутация: держать от ' + v.repNeed : 'Репутация: нужна для любой вершины'}</span><b class="${v.repOk ? 'good' : 'bad'}">${v.rep}</b><span class="dim">&nbsp;из ${v.repNeed}</span></div>${rows}${finalLevel() ? `<div class="acts">${btn('final', ic('medal', 18) + 'Итоги победы')}</div>` : ''}</div>`;
  };
  const btn = (act, label, id, extra, off, cls) => `<button data-act="${act}" data-id="${id == null ? '' : id}" data-x="${extra || ''}"${cls ? ` class="${cls}"` : ''}${off ? ' disabled' : ''}>${label}</button>`;
  const faultIcon = t => (G.FAULTS.find(f => f.name === t.fault && f.dev === t.dev) || {}).ic || 'wrench';
  const art = (name, cls) => `<img class="art px ${cls || ''}" src="art/${name}.png" alt="" width="160" height="90">`;
  // «Рук не хватает»: та же строка, что в утренней сводке, картинкой наверху «Мастеров» и «Фирмы» (куда сводка и ведёт).
  const handsCard = where => { const l = G.morning(s).find(x => x.k === 'hands'); return l && l.tab === where ? `<div class="card handscard">${art('hands', 'strip')}<div class="line bad">${ic('warn', 18)}<span class="grow">${esc(l.text)}.</span></div>${handsActs(where)}</div>` : ''; };
  // Совет сразу с делом: лучший из кандидатов под нынешние заявки одной кнопкой; мест нет — к офисам.
  const handsActs = where => {
    if (where === 'firm') return `<div class="acts">${btn('go', 'Выбрать офис побольше', 'firm', 'sbase')}</div>`;
    const open = s.tickets.filter(t => t.left == null), rate = p => open.reduce((a, t) => a + G.chance(p, t), 0), p = s.market.slice().sort((a, b) => rate(b) - rate(a))[0];
    if (!p) return '<p class="dim small">Кандидатов сейчас нет, новые придут в пятницу.</p>';
    const van = G.freeVans(s) <= 0, sum = 400 + (van ? G.VAN_PRICE : 0), fit = open.filter(t => G.chance(p, t) >= 0.6).length;
    return `<p class="small handsbest">Лучше всех подходит <b>${esc(p.name)}</b>: уверенно починит ${fit} из ${open.length} нынешних заявок, ${usd(p.salary)} в неделю.</p><div class="acts col">${btn(van ? 'hirevan' : 'hire', (van ? 'Нанять с фургоном ' : 'Нанять ') + usd(sum), p.id, '', s.cash < sum, 'main')}${btn('go', 'Все кандидаты', 'staff', 'p' + s.market[0].id)}</div>${s.cash < sum ? `<p class="dim small">В кассе ${usd(s.cash)}.</p>` : ''}`;
  };
  const clientKind = t => { const c = G.CLIENTS.find(x => x.name === t.client); return c ? c.kind : null; };
  const devIcon = t => ({ ATM: 'atm', PC: 'pc', QUEUE: 'queue' })[t.dev] || 'pos';
  const techOf = t => s.staff.find(p => p.id === t.tech);
  // Специализация: выбранная — строкой, доступная — заметной кнопкой.
  const perkLine = p => { const P = G.perkOf(p); if (P) return `<div class="trait perk">${ic('medal', 18)}<span><b>Специалист: ${P.name}</b><br><span class="good">＋ ${P.text}</span></span></div>`;
    return s.staff.includes(p) && G.perkReady(p) ? `<div class="acts">${btn('perk', ic('medal', 18) + 'Выбрать специализацию', p.id, '', false, 'main')}</div>` : ''; };
  const traitLine = p => { const T = G.traitOf(p); return T ? `<div class="trait">${ic(T.ic, 18)}<span><b>${T.name}</b><br><span class="good">＋ ${T.plus}</span><br><span class="bad">− ${T.minus}</span></span></div>` : ''; };
  const knowLine = p => { const k = G.knowOf(s, '#' + p.id); return k ? `<div class="dim small">В разговоре: ${k}</div>` : ''; };

  // Разница денег и репутации всплывает у своей плашки и держится полторы секунды, даже если экран перерисовался.
  const seen = {}, pops = {};
  function delta(k, now, fmt) {
    const key = s.seed + '|' + s.company;
    if (seen[k + 'key'] === key && seen[k] !== now && !anim) pops[k] = { txt: fmt(now - seen[k]), good: now > seen[k], t: Date.now() };
    if (!anim) { seen[k + 'key'] = key; seen[k] = now; }
    const p = pops[k], age = p ? Date.now() - p.t : 9e9;
    return age < 1500 ? `<i class="delta ${p.good ? 'good' : 'bad'}" style="animation-delay:-${age}ms">${p.txt}</i>` : '';
  }
  function header() {
    const tabs = [['map', 'Карта', 'map'], ['tickets', 'Заявки', 'ticket'], ['staff', 'Мастера', 'person'], ['store', 'Склад', 'box'], ['firm', 'Фирма', 'firm'], ['log', 'Журнал', 'log']];
    const hot = s.tickets.filter(t => t.due <= s.day).length;
    $('header').innerHTML = `<div class="row"><b class="name">${esc(s.company)}</b><span class="dim nowrap"><small>v${G.VERSION}</small> <button class="newb" data-act="reset">Новая игра</button><button class="helpb sndb" data-act="snd" aria-label="Звук" title="Звук">${ic(window.Sfx && window.Sfx.on ? 'sound' : 'mute', 18)}</button><button class="helpb" data-act="help" aria-label="Помощь">?</button></span></div>
      <div class="stats">
        <button class="stat" data-act="plan" id="st-day">${ic('cal', 18)}<b>${WEEKDAYS[(s.day - 1) % 5]}</b><span class="wk">, нед. </span><span class="wks">·</span>${Math.ceil(s.day / 5)}</button>
        <button class="stat" data-act="info" data-id="cash" id="st-cash">${ic('money', 18)}<b class="${s.cash < 0 ? 'bad' : 'good'}">${usd(s.cash)}</b>${delta('cash', Math.round(s.cash), signed)}</button>
        <button class="stat" data-act="info" data-id="rep">${ic('rep', 18)}<b>${Math.round(s.rep)}</b>${delta('rep', Math.round(s.rep), d => (d > 0 ? '+' : '−') + Math.abs(d))}</button>
        <button class="stat" data-act="tab" data-id="staff">${ic('person', 18)}<b>${s.staff.length}</b>/${G.seats(s)}</button>
        <button class="stat${G.vanInfo(s).without.length || G.vanInfo(s).worst >= G.VAN.WARN ? ' warn' : ''}" data-act="info" data-id="vans">${ic('van', 18)}<b>${G.mobile(s)}</b>/${s.vans}</button>
        ${s.loan ? `<button class="stat" data-act="info" data-id="cash">${ic('loan', 18)}<b class="bad">${usd(s.loan)}</b></button>` : ''}
      </div>
      <nav>${tabs.map(([k, n, i]) => `<button data-act="tab" data-id="${k}" class="${tab === k ? 'on' : ''}">${ic(i)}<span>${n}</span>${k === 'tickets' ? `<em class="${hot ? 'hot' : ''}">${s.tickets.length}</em>` : ''}</button>`).join('')}</nav>`;
  }

  const dueText = t => { const d = t.due - s.day; return d <= 0 ? 'срок сегодня' : d === 1 ? 'срок завтра' : 'ещё ' + d + ' дн.'; };   // то же число, что на метке карты
  const dueHTML = t => {
    const left = t.due - s.day;
    return left <= 0 ? `<span class="bad nowrap">${ic('fire', 18)}срок сегодня</span>` : `<span class="nowrap">${ic('clock', 18)}${dueText(t)}</span>`;
  };

  // Когда будет готово — словами; одинаково в списке мастеров, в заявке и в плане мастера.
  const DIFF = ['лёгкая', 'средняя', 'сложная', 'очень сложная'], DIFF2 = ['лёгких', 'средних', 'сложных', 'очень сложных'];
  const whenText = f => !f ? '' : f.late ? 'не успеет' : f.d == null ? 'ждёт деталь' : f.d === 0 ? 'сегодня' : f.d === 1 ? 'завтра' : 'через ' + f.d + ' дн.';
  // План мастера: очередь по порядку, что к какому дню и что не успеть. Порядок меняется касанием.
  function planHTML(p) {
    const list = p.queue.map(id => s.tickets.find(t => t.id === id)).filter(Boolean);
    if (!list.length) return '';
    const F = G.forecast(s), late = list.filter(t => (F[t.id] || {}).late).length, sorted = list.every((t, i) => !i || list[i - 1].due <= t.due);
    return `<div class="pmbox qplan"><b>${ic('ticket', 18)}План: едет по порядку</b>${list.map((t, i) => { const f = F[t.id]; return `<div class="res"><span class="qn">${i + 1}</span><span class="grow">${esc(t.client)}<br><span class="${f && f.late ? 'bad' : 'dim'} small">${f && f.late ? 'не успеет, ' : 'сделает ' + whenText(f) + ' · '}${dueText(t).replace('ещё', 'до срока')}</span></span>${i ? btn('qfirst', 'Первой', t.id) : ''}</div>`; }).join('').replace(/сделает ждёт деталь/g, 'ждёт деталь')}
      ${late ? `<div class="small bad">${ic('warn', 18)}К сроку не успеть: ${late}</div>` : ''}${sorted && !late ? '' : `<div class="acts">${late ? btn('latelist', 'Как успеть', '', '', false, 'main') : ''}${sorted ? '' : btn('qdue', 'Сначала срочные', p.id)}</div>`}</div>`;
  }

  // Очередь встала — зал ждёт: за ремонт в день звонка доплачивают.
  const hallLine = (t, plan) => { const h = G.hallPay(s, t); return h ? `<div class="line acc">${ic('queue', 18)}<span class="grow">зал стоит: почините сегодня — ещё <b class="good">+${usd(h)}</b>${plan ? plan.d === 0 ? ', по плану успеваете' : ', но по плану сегодня не выйдет' : ''}</span></div>` : ''; };
  // Коротко имя мастера; если тёзки — полностью.
  const shortName = p => { const n = p.name.split(' ')[0]; return s.staff.some(q => q !== p && q.name.split(' ')[0] === n) ? p.name : n; };
  function ticketCard(t) {
    const tech = techOf(t);
    const plan = tech ? G.forecast(s)[t.id] : null;
    let give = null;   // кому отдать одним касанием: кто успеет раньше, при равенстве — у кого выше шанс
    const options = s.staff.map(p => {
      const no = p.course ? 'на учёбе' : p.rest ? 'выходной' : !G.hasVan(s, p) ? 'без фургона' : t.cert && !p.cert ? 'нет сертификата' : '';
      const near = t.tech !== p.id && p.queue.some(q => { const x = s.tickets.find(y => y.id === q); return x && x.zone === t.zone; });
      const fc = no ? null : t.tech === p.id ? plan : G.forecast(s, { tech: p.id, ticket: t.id })[t.id], when = whenText(fc), c = no ? 0 : G.chance(p, t);
      if (!tech && fc && !fc.late && fc.d != null && c >= 0.6 && !p.proj && !p.with && (!give || fc.d < give.d || fc.d === give.d && c > give.c)) give = { p, d: fc.d, c, when };
      const info = no || `${when} · ${Math.round(c * 100)}% · ${f1(G.jobHours(s, p, t, t.tech === p.id ? null : near))} ч${G.isRemote(s, p, t) ? ' · по сети' : near || (t.tech === p.id && G.isNear(s, p, t)) ? ' · по пути' : ''}`;
      return `<option value="${p.id}"${t.tech === p.id ? ' selected' : ''}${no ? ' disabled' : ''}>${esc(shortName(p))}${p.at ? ' (Акрон)' : ''}: ${info}</option>`;
    }).join('');
    let part = '';
    if (t.part && t.left == null) {
      const have = s.parts[t.part], coming = s.orders.filter(o => o.part === t.part).length;
      const need = s.tickets.filter(x => x.part === t.part && x.left == null).length, short = have < need;
      part = `<div class="line ${short ? 'bad' : 'dim'}">${ic(t.part, 18)}${G.PARTS[t.part].name}: на складе ${have}${short ? ', нужно ' + need : ''}${coming ? ', едет ' + coming : ''}</div>`;
      if (have < 1 && tech && tech.perk === 'field') part += `<div class="line good">${ic('wrench', 18)}полевой ремонт: ${esc(tech.name)} раз в день справится и без детали, но провозится дольше</div>`;
      if (short) part += `<div class="acts partbuy"><span class="dim">Заказать:</span>${have + coming < need ? btn('buy', 'завтра ' + usd(G.partPrice(s, t.part)), t.part, '', s.cash < G.partPrice(s, t.part)) : ''}${btn('rush', 'сегодня ' + usd(G.rushPrice(s, t.part)), t.part, '', s.cash < G.rushPrice(s, t.part))}</div>`;
    }
    const cl = (s.clients || {})[t.client], T = G.TRUST;
    const loyal = t.probe && cl && cl.probe ? `<div class="line acc">${ic('warn', 18)}новый клиент на испытательном сроке: платит больше, но просрочите — уйдёт совсем</div>` : t.loyal ? '' : cl && !cl.away && cl.t <= T.LOW ? `<div class="line bad">${ic('warn', 18)}доверие на исходе: просрочите — уйдёт на две недели</div>` : '';
    const near = tech && t.left == null && G.isNear(s, tech, t) ? `<span class="nowrap good" title="Дорога втрое короче">${ic('van', 18)}по пути</span>` : '';
    // Готовность уже написана на кнопке режима: отдельная строка нужна, только если есть что исправить.
    const modes = modesHTML(t), showPlan = plan && (!modes || plan.late || plan.d == null || plan.part || tech.queue.indexOf(t.id) > 0);
    return `<div class="card tk${t.due <= s.day ? ' hot' : ''}" id="t${t.id}">
      <div class="row top">${ic(devIcon(t), 36)}
        <div class="grow"><h3>${esc(t.client)}</h3><div class="line">${ic(faultIcon(t), 18)}${t.fault}</div></div>
        <b class="good pay">${usd(t.pay)}</b></div>
      <div class="meta">${dueHTML(t)}<span class="nowrap">${ic('pin', 18)}${G.ZONES[t.zone].name}</span>
        <span class="nowrap" title="Навык: ${G.SKILLS[t.skill]}">${ic(t.skill, 18)}${DIFF[t.diff - 1]}</span>${near}${t.loyal && !(t.probe && cl && cl.probe) ? `<span class="nowrap good" title="Платит больше, ждёт дольше">${ic('heart', 18)}постоянный клиент</span>` : ''}${t.contract ? `<span class="nowrap dim">${ic('ticket', 18)}контракт, просрочка −$250</span>` : ''}${t.cert ? `<span class="nowrap dim">${ic('cert', 18)}нужен сертификат</span>` : ''}</div>
      ${t.hot ? `<div class="line acc">${ic('fire', 18)}горячая заявка: платят в полтора раза, отвечаете за весь наплыв сразу</div>` : ''}${hallLine(t, plan)}${part}${loyal}
      ${t.left != null && tech ? `<div class="line dim">${ic('wrench', 18)}в работе, осталось ${f1(t.left)} ч</div>` : ''}
      <div class="assign">${tech ? X.portrait(tech, 32) : `<span class="noface">${ic('person')}</span>`}<select data-ticket="${t.id}"><option value="0">— мастер не назначен —</option>${options}</select></div>
      ${give && !s.over ? `<button class="give" data-act="giveto" data-id="${t.id}" data-x="${give.p.id}">${X.portrait(give.p, 32)}<span class="grow">Отдать: <b>${esc(give.p.name.split(' ')[0])}</b><small>готово ${give.when} · шанс ${Math.round(give.c * 100)}%</small></span></button>` : ''}
      ${showPlan ? `<div class="line plan ${plan.late ? 'bad' : plan.d == null || plan.part ? 'acc' : 'good'}">${ic(plan.late ? 'warn' : plan.d == null ? 'box' : 'check', 18)}<span class="grow">${plan.late ? (plan.part ? 'К сроку не успеть: нет детали' : tech.queue.indexOf(t.id) > 0 ? 'К сроку не успеть: в очереди она ' + (tech.queue.indexOf(t.id) + 1) + '-я' : 'К сроку не успеть, хоть она и первая') : plan.d == null ? 'Ждёт деталь' : 'По плану готово ' + whenText(plan) + (plan.part ? ', когда приедет деталь' : '')}</span>${tech.queue.indexOf(t.id) > 0 ? btn('qfirst', 'Сделать первой', t.id) : ''}</div>` : ''}
      ${modes}
    </div>`;
  }

  // Отданная заявка, у которой всё по плану, — одной строкой; касание раскрывает карточку.
  function ticketRow(t, f) {
    const p = techOf(t), c = Math.round(G.chance(p, t) * 100);
    return `<button class="tkrow" id="t${t.id}" data-act="pmore" data-id="tk_${t.id}" aria-expanded="false">${X.portrait(p, 32)}<span class="grow"><b>${esc(t.client)}</b><small>${esc(p.name.split(' ')[0])}: ${whenText(f)} · шанс ${c}%</small></span><span class="good nowrap">${usd(t.pay)}</span><span class="dim">›</span></button>`;
  }
  // Итог недели: из-за чего чаще всего срывались сроки и что поменять. Один случай — ещё не привычка.
  const LATE_TIP = { part: ['не было детали', 'Задайте запас ходовых деталей на складе — он дозакажет сам.'], none: ['мастер не был назначен', 'Раздавайте заявки каждое утро. Если отдать некому — пора нанимать.'], fail: ['ремонт не удался', 'Трудные заявки отдавайте тому, у кого шанс выше, или ставьте «На совесть».'], time: ['не хватило рабочих часов', 'Ставьте срочные первыми. Если не помогает — нужен ещё мастер.'], off: ['мастер был на отдыхе или учёбе', 'Перед выходным и курсом передайте срочные заявки другому.'] };
  const lateTip = W => { const [k, n] = Object.entries(W.lw || {}).sort((a, b) => b[1] - a[1])[0] || []; return k && n > 1 && LATE_TIP[k] ? `<div class="wk-r latetip"><span class="grow">Просрочки: ${LATE_TIP[k][0]} — ${n} из ${W.late}.<br><span class="dim">${LATE_TIP[k][1]}</span></span></div>` : ''; };
  // Список вкладки: без мастера, под угрозой, всё по плану. Короткий список показываем целиком.
  function ticketGroups(list) {
    const F = G.forecast(s), late = list.filter(t => t.tech && (F[t.id] || {}).late).length;
    if (list.length <= 4) return (late ? `<div class="tkh bad">${ic('clock', 18)}<b class="grow">Не успеть к сроку: ${late}</b>${btn('latelist', 'Как успеть')}</div>` : '') + list.map(ticketCard).join('');
    const risky = t => { const f = F[t.id]; return !f || f.late || f.d == null || !!f.part || G.chance(techOf(t), t) < 0.6; };
    const free = list.filter(t => !t.tech), risk = list.filter(t => t.tech && risky(t)), fine = list.filter(t => t.tech && !risky(t));
    // Длинный кусок: первые три карточками, остальные строками с тем, что мешает.
    const openCard = t => ticketCard(t).replace(/<\/div>$/, `<div class="acts"><button data-act="pmore" data-id="tk_${t.id}" aria-expanded="true">Свернуть</button></div></div>`);
    const brief = t => {
      const f = F[t.id], h = G.hallPay(s, t), no = t.part && t.left == null && s.parts[t.part] < 1, why = [no ? 'нет детали' : '', t.tech && f && f.late ? 'не успеет' : '', h ? 'зал стоит: +' + usd(h) + ' сегодня' : ''].filter(Boolean).join(' · ');
      return `<button class="tkrow" id="t${t.id}" data-act="pmore" data-id="tk_${t.id}" aria-expanded="false">${ic(devIcon(t), 32)}<span class="grow"><b>${esc(t.client)}</b><small><span class="${t.due <= s.day ? 'bad' : ''}">${dueText(t)}</span> · ${G.ZONES[t.zone].name}${why ? ` · <span class="acc">${why}</span>` : ''}</small></span><span class="good nowrap">${usd(t.pay)}</span><span class="dim">›</span></button>`;
    };
    const some = l => l.length <= 4 ? l.map(ticketCard).join('') : l.map((t, i) => i < 3 ? ticketCard(t) : moreOpen['tk_' + t.id] ? openCard(t) : brief(t)).join('');
    const head = (icon, name, l, cls, more) => l.length ? `<div class="tkh ${cls}">${ic(icon, 18)}<b class="grow">${name}: ${l.length}</b>${more || ''}</div>` : '';
    return head('person', 'Без мастера', free, 'acc') + some(free) + head('warn', 'Стоит проверить', risk, 'bad', late ? btn('latelist', 'Как успеть') : '') + some(risk)
      + head('check', 'Идут по плану', fine, 'good') + fine.map(t => moreOpen['tk_' + t.id] ? openCard(t) : ticketRow(t, F[t.id])).join('');
  }

  // Как делать заявку: три кнопки с шансом и часами у назначенного мастера.
  function modesHTML(t) {
    const mv = G.modeView(s, t);
    if (!mv) return '';
    // под каждым режимом — успеет ли мастер к сроку: примеряем режим и считаем прогноз заново
    const was = t.mode, end = {};
    for (const m of mv) { t.mode = m.id; end[m.id] = G.forecast(s)[t.id]; }
    if (was === undefined) delete t.mode; else t.mode = was;
    return `<div class="modes" role="group" aria-label="Как делать">${mv.map(m => `<button data-act="mode" data-id="${t.id}" data-x="${m.id}" class="${m.on ? 'on' : ''}">${m.name}<small>${m.pct}% · ${m.hours.toFixed(1).replace('.', ',')} ч</small><small class="${end[m.id] && end[m.id].late ? 'bad' : ''}">${whenText(end[m.id])}</small></button>`).join('')}</div>`;
  }

  const f1 = v => String(Math.round(v * 10) / 10).replace('.', ',');
  // Загрузка: часы на всю очередь переводим в дни, чтобы «20 ч» не читалось как один день.
  const loadText = p => { const h = G.queuedHours(s, p); return h <= G.DAY_HOURS ? 'сегодня работы на ' + f1(h) + ' ч из ' + G.DAY_HOURS : 'работы на ' + f1(h / G.DAY_HOURS) + ' дня'; };
  // Мастеру нужен фургон: взять стоящий, выдать свободный или купить.
  const vanFix = m => { const free = G.freeVans(s) > 0, d = !free && !G.vanIdle(m) && G.vanSpare(s)[0]; return (d ? takeVan(m, d) : '') + (free ? btn('givevan', 'Выдать свободный фургон', m.id, '', false, 'main') : d && s.cash < G.VAN_PRICE ? '' : btn('van', 'Купить фургон ' + usd(G.VAN_PRICE), '', '', s.cash < G.VAN_PRICE, d ? '' : 'main')); };
  const noVan = p => G.techState(s, p).st === 'novan';
  function stateLine(p) {
    const st = G.techState(s, p);
    if (st.st === 'course') { const c = G.COURSES.find(x => x.id === p.course.id); return `${ic('course', 18)}учится: ${c.name}, ещё ${p.course.left} дн.`; }
    if (st.st === 'rest') return `${ic('rest', 18)}сегодня выходной`;
    if (st.st === 'proj') return `${ic('wrench', 18)}на стенде: большой заказ, ${f1(G.projSpeed(p, s.project))} ч в день`;
    if (st.st === 'mate') { const m = s.staff.find(x => x.id === st.with); return m && m.mate === p.id ? `${ic('person', 18)}ездит напарником: с ${esc(m.name)}` : `${ic('info', 18)}напарник у ${esc(m ? m.name : '—')}, но сегодня пара не едет`; }
    if (st.st === 'novan') return `<span class="bad">${ic('van', 18)}нет фургона — не выезжает</span>`;
    if (st.st === 'pm') return `${ic('check', 18)}едет на осмотр: ${esc(st.place.client)}`;
    if (st.st === 'job') { const t = s.tickets.find(x => x.id === st.ticket); return `${ic('wrench', 18)}заявок: ${p.queue.length}, ${loadText(p)}, первая: ${esc(t.client)}${p.pm ? ', потом осмотр' : ''}${mateName(p)}`; }
    return `${ic('info', 18)}${p.at ? 'в мастерской в Акроне' : 'на базе'}, заявок нет${mateName(p)}`;
  }
  const mateName = p => { const h = p.mate && s.staff.find(x => x.id === p.mate); return h ? ' · с напарником: ' + esc(h.name) : ''; };

  // Приказ диспетчеру: что для него главное и занимать ли свободные часы осмотрами.
  function ordersHTML() {
    const v = G.orderView(s), on = v.list.find(o => o.on);
    return `<h2>${ic('dispatcher')} Диспетчер</h2><p class="dim">Каждое утро раздаёт заявки сам. Скажите, что для него главное:</p>
      <div class="modes orders" role="group" aria-label="Приказ диспетчеру">${v.list.map(o => `<button data-act="order" data-id="${o.id}" class="${o.on ? 'on' : ''}">${ic(o.ic, 18)}${o.name}</button>`).join('')}</div>
      <p class="ordtext">${ic(on.ic, 18)}<b>${on.name}.</b> ${on.text}</p>
      <button class="tog${v.pm ? ' on' : ''}" data-act="autopm">${ic(v.pm ? 'check' : 'cross', 18)}<span class="grow"><b>Осмотры в свободные часы: ${v.pm ? 'да' : 'нет'}</b><small>Кому заявок не хватило на день, едет на осмотр: сперва по контрактам, потом к клиентам, где доверие ниже.</small></span></button>
      <button class="tog${v.serv ? ' on' : ''}" data-act="autoserv">${ic(v.serv ? 'check' : 'cross', 18)}<span class="grow"><b>Фургоны в сервис сам: ${v.serv ? 'да' : 'нет'}</b><small>Износ дошёл до ${v.servAt}% — утром записывает фургон в сервис за ${usd(v.servCost)}. Не больше одного в день и только если в кассе останется запас.</small></span></button>
      <p class="dim small">Заявки, которые вы раздали сами, диспетчер не трогает. Режим «быстро / на совесть», напарников и большой заказ решаете вы.</p>
      <div class="acts">${btn('go', 'К заявкам', 'tickets')}</div>`;
  }

  // Осмотр у клиента: чем занять свободные часы мастера.
  function pmHTML(p) {
    if (!p.van || p.course || p.rest || p.proj || p.with) return '';
    const P = G.PM, list = G.pmTargets(s, p), v = G.pmView(s, p);
    const opt = t => {
      const off = t.wait || (t.taken && p.pm !== t.id);
      const info = t.wait ? 'были недавно, ещё ' + t.wait + ' дн.' : t.taken && p.pm !== t.id ? 'едет ' + t.taken : f1(t.hours) + ' ч' + (t.near ? ' · по пути' : '') + (t.contract ? ' · контракт' : ' · доверие ' + t.trust);
      return `<option value="${t.id}"${p.pm === t.id ? ' selected' : ''}${off ? ' disabled' : ''}>${esc(t.client)} — ${info}</option>`;
    };
    const line = !v ? `<div class="dim small">Мастер заедет после заявок, если останутся часы. Клиент платит ${usd(P.PAY)}, его доверие +${P.TRUST}; осмотр по контракту — неделю меньше вызовов.</div>`
      : `<div class="small ${v.fits ? 'good' : 'acc'}">${ic(v.fits ? 'check' : 'warn', 18)}${v.fits ? 'Успеет: осмотр с дорогой ' + f1(v.hours) + ' ч, всего на день ' + f1(G.queuedHours(s, p)) + ' ч' : 'Может не успеть: с осмотром на день ' + f1(G.queuedHours(s, p)) + ' ч из ' + G.DAY_HOURS}</div>`;
    return `<div class="pmbox"><b>${ic('check', 18)}Осмотр у клиента</b><select data-pm="${p.id}"><option value="">— не ехать —</option>${list.map(opt).join('')}</select>${line}</div>`;
  }

  // Напарник: мастер ездит с другим в одном фургоне и учится у него.
  function mateHTML(p) {
    if (s.staff.length < 2 || p.course) return '';
    const P = G.PAIR, head = `<b>${ic('person', 18)}Напарник</b>`;
    const h = s.staff.find(x => x.with === p.id);
    if (h) return `<div class="pmbox">${head}<div class="small good">${ic('check', 18)}С этим мастером ездит ${esc(h.name)}: работа на ${Math.round((1 - P.WORK) * 100)}% быстрее, шанс починить +${Math.round(P.C * 100)}%</div></div>`;
    const list = G.pairTargets(s, p), m = p.with && s.staff.find(x => x.id === p.with);
    if (!list.length && !m) return '';
    const learn = m ? G.pairLearn(p, m).map(k => G.SKILLS[k]) : [];
    const line = m ? `<div class="small ${learn.length ? 'good' : 'acc'}">${ic(learn.length ? 'course' : 'warn', 18)}${learn.length ? 'Учится вдвое быстрее: ' + learn.join(', ') : 'У этого наставника учиться больше нечему — пора на свои заявки'}</div>`
      : `<div class="dim small">Напарник едет в фургоне наставника и своих заявок не берёт. Наставнику работа на ${Math.round((1 - P.WORK) * 100)}% быстрее и шанс +${Math.round(P.C * 100)}%, напарник учится вдвое быстрее — пока его навык ниже навыка наставника больше чем на ${P.GAP}.</div>`;
    return `<div class="pmbox">${head}<select data-mate="${p.id}"><option value="">— без пары, свои заявки —</option>${list.map(t => `<option value="${t.id}"${p.with === t.id ? ' selected' : ''}>с: ${esc(t.name)} · навык до ${t.top}</option>`).join('')}</select>${line}</div>`;
  }

  // Что даст кандидат прямо сейчас: сколько открытых заявок ему по силам и будет ли на чём ездить.
  function candHint(p) {
    const open = s.tickets.filter(t => t.left == null), fit = open.filter(t => G.chance(p, t) >= 0.6).length;
    const free = s.vans - s.staff.filter(q => q.van).length, full = s.staff.length >= G.seats(s);
    const rows = [];
    if (open.length) rows.push(`<div class="${fit ? 'good' : 'dim'}">${ic('wrench', 18)}Уверенно починит ${fit} из ${open.length} нынешних заявок</div>`);
    if (full) rows.push(`<div class="bad">${ic('firm', 18)}Мест в фирме нет: нужен офис побольше</div>`);
    else if (free <= 0) rows.push(`<div class="acc">${ic('van', 18)}Свободного фургона нет, без него не выезжает</div>`);
    else rows.push(`<div class="dim">${ic('van', 18)}Свободный фургон есть — выедет завтра же</div>`);
    return `<div class="chint">${rows.join('')}</div>`;
  }
  // Вся команда одной строкой: лицо и чем занят; касание ведёт к карточке.
  function teamStrip() {
    if (s.staff.length < 2) return '';
    const mark = { course: 'course', rest: 'rest', proj: 'wrench', mate: 'person', novan: 'van', pm: 'check', job: 'wrench', idle: 'zz' };
    return `<div class="team">${s.staff.map(p => { const st = G.techState(s, p).st, bad = st === 'novan' || p.morale < 40 || p.fatigue >= 70;
      return `<button class="tm${bad ? ' bad' : st === 'idle' ? ' idle' : ''}" data-act="go" data-id="staff" data-x="p${p.id}" title="${esc(p.name)}">${X.portrait(p, 32)}<em>${ic(mark[st] || 'info', 18)}</em><span>${esc(p.name.split(' ')[0])}</span></button>`; }).join('')}</div>`;
  }
  function personCard(p, hired) {
    const tile = (icn, n, v, color) => `<div class="sk">${ic(icn, 18)}<b>${Math.round(v)}</b><span>${n}</span>${bar(v, color)}</div>`;
    const skills = `<div class="sk3">${Object.entries(G.SKILLS).map(([k, n]) => tile(k, n, p[k])).join('')}</div>`;
    let body = `<div class="card" id="p${p.id}"><div class="row top">${X.portrait(p, 64)}
      <div class="grow"><h3>${esc(p.name)}${p.cert ? ' ' + ic('cert', 18) : ''}</h3><div class="dim">${usd(p.salary)} в неделю${hired ? ' · выполнено ' + p.done : ''}${hired && p.at ? ' · Акрон' : ''}</div>
      ${hired ? `<div class="line">${stateLine(p)}</div>` : ''}</div></div>${traitLine(p)}${knowLine(p)}${perkLine(p)}${skills}`;
    if (!hired) {
      // Нет свободного фургона, и никто из своих его не ждёт — предлагаем сразу купить вместе с наймом.
      const pack = s.staff.length < G.seats(s) && G.freeVans(s) <= 0 && !G.vanInfo(s).without.length, sum = 400 + G.VAN_PRICE;
      return body + candHint(p) + `<div class="acts">${pack ? btn('hirevan', 'Нанять с фургоном ' + usd(sum), p.id, '', s.cash < sum) : ''}${btn('hire', pack ? 'Только нанять $400' : 'Нанять ($400)', p.id, '', s.cash < 400)}</div></div>`;
    }
    body += `<div class="sk3 two">${tile('heart', 'Настрой', p.morale, p.morale < 40 ? 'var(--bad)' : 'var(--good)')}${tile('zz', 'Усталость', p.fatigue, p.fatigue >= 70 ? 'var(--bad)' : 'var(--acc)')}</div>
      ${planHTML(p)}`;
    // На виду — навыки, план и выходной; остальное под кнопкой. Включённое (осмотр, пара) и больной фургон не прячем.
    const van = G.vanOf(s, p), wear = van ? Math.round(van.wear) : 0, vanBad = !p.van && !p.with || van && wear >= G.VAN.WARN && !van.shop, all = !!moreOpen[p.id], pair = p.with || s.staff.some(x => x.with === p.id);
    const vanBtn = btn('info', ic('van', 18) + (!p.van ? 'Без фургона' : van && van.shop ? 'Фургон в сервисе' : van ? 'Фургон: износ ' + wear + '%' : 'Фургон есть'), 'vans', '', false, vanBad ? 'badb' : '');
    if (noVan(p)) body += `<div class="acts vanfix">${vanFix(p)}</div>`;
    body += `${all || p.pm ? pmHTML(p) : ''}${all || pair ? mateHTML(p) : ''}<div class="acts">${btn('rest', p.rest ? 'Отменить выходной' : 'Дать выходной', p.id, '', !!p.course)}${vanBad && !all ? vanBtn : ''}<button data-act="pmore" data-id="${p.id}" aria-expanded="${all}">${all ? 'Свернуть' : 'Ещё…'}</button></div>
      ${all ? `<div class="acts"><select data-train="${p.id}"${p.course ? ' disabled' : ''}><option value="">Отправить на курс…</option>${G.COURSES.filter(c => !(c.cert && p.cert)).map(c => `<option value="${c.id}">${c.name} — ${usd(G.courseCost(s, c))}, ${c.days} дн.</option>`).join('')}</select></div><div class="acts">${vanBtn}${btn('raise', 'Зарплата +10%', p.id)}${s.branch ? btn('bmove', p.at ? 'Вернуть в Кливленд' : 'Перевести в Акрон', p.id) : ''}${btn('fire', 'Уволить', p.id)}</div>` : ''}</div>`;
    return body;
  }

  // ---------- Карта ----------
  function sceneSize() {
    const big = innerWidth >= 1700 && innerHeight >= 850, avail = Math.min(document.documentElement.clientWidth - 24, big ? 960 : 760);
    const k = big ? 4 : avail >= 640 ? 3 : 2;   // на большом экране карта крупнее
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
    const groups = probGroups(probs), pchip = g => g.list.length === 1 ? `<button class="chip ${g.bad ? 'bad' : 'warn'}" data-act="prob" data-id="${g.list[0].i}">${ic(g.list[0].p.ic, 18)}${esc(chipText(g.list[0].p))}</button>`
      : `<button class="chip ${g.bad ? 'bad' : 'warn'}" data-act="probs" data-id="${g.k}">${ic(PROBS[g.k][1], 18)}${PROBS[g.k][0]}: ${g.n}</button>`;
    const urgent = groups.filter(g => g.bad).map(pchip).join(''), chips = groups.length ? groups.filter(g => !g.bad).map(pchip).join('') : `<span class="chip ok">${ic('check', 18)}Всё спокойно</span>`;
    const mrects = [];
    const marks = clusters(L, k).map(c => {
      const left = Math.min(...c.list.map(t => t.due - s.day)), free = c.list.filter(t => !t.tech).length;
      const devs = new Set(c.list.map(t => t.dev));
      const x = Math.max(0, Math.min(L.W * k - 38, c.x * k - 19)), y = Math.max(0, (c.y - 14) * k - 38);
      mrects.push([x - 8, y - 8, x + 46, y + 46]);
      return `<button class="mark${left <= 0 ? ' hot' : left === 1 ? ' soon' : ''}${c.list.some(t => t.hot) ? ' blz' : ''}${free ? '' : ' done'}" style="left:${x}px;top:${y}px;--tx:${Math.max(12, Math.min(26, Math.round(c.x * k - x))) - 3}px" data-act="mark" data-id="${c.list.map(t => t.id).join(',')}" title="${esc(c.list[0].client)}">
        ${ic(devs.size > 1 ? 'ticket' : devIcon(c.list[0]))}${c.list.some(t => t.hot) ? `<b>${ic('fire', 18)}</b>` : ''}${c.list.length > 1 ? `<em>${c.list.length}</em>` : ''}<u>${left <= 0 ? '!' : left}</u>${free ? '' : '<s></s>'}</button>`;
    }).join('');
    const lrects = s.branch || s.branchTold ? [[(L.br.x - 8) * k, (L.br.y - 16) * k, (L.br.x + 8) * k, (L.br.y + 3) * k]] : [];   // подписи районов не ложатся и друг на друга
    const hotZ = !s.over && s.hot ? G.HOTS.find(h => h.id === s.hot.id).zone : null;
    const zones = Object.keys(G.ZONES).sort((a, b) => (b === 'akron') - (a === 'akron')).map(z => {   // Акрону теснее всех — его подпись ставим первой
      const n = s.tickets.filter(t => t.zone === z).length, q = L.zlabel(z);
      // Подпись района не должна прятаться под меткой заявки: ищем рядом свободное место.
      const w = G.ZONES[z].name.length * 6.6 * (innerWidth >= 1000 ? 1.2 : 1) + (n ? 14 : 0) + (hotZ === z ? 18 : 0) + 14, x0 = Math.max(w / 2 + 2, Math.min(L.W * k - w / 2 - 2, q.x * k));
      const hit = y => mrects.concat(lrects).some(r => x0 - w / 2 < r[2] && x0 + w / 2 > r[0] && y - 10 < r[3] && y + 10 > r[1]);
      const y0 = q.y * k, dy = [0, 26, -26, 40, -40, 54, -54].find(d => y0 + d > 12 && y0 + d < L.mapH * k - 12 && !hit(y0 + d)) || 0;
      lrects.push([x0 - w / 2, y0 + dy - 12, x0 + w / 2, y0 + dy + 12]);
      const rv = !s.over && s.rival && s.rival.zone === z ? `<button class="rvan${s.rival.def ? ' held' : ''}" style="left:${x0}px;top:${y0 + dy + (y0 + dy > 40 ? -24 : 24)}px" data-act="rival" title="Конкурент">${ic('rival', 18)}</button>` : '';
      return `<button class="zl${rv ? ' rv' : ''}" style="left:${x0}px;top:${y0 + dy}px" data-act="zone" data-id="${z}">${G.ZONES[z].name}${n ? ` <b>${n}</b>` : ''}${hotZ === z ? ic('fire', 18) : ''}</button>${rv}`;
    }).join('');
    const brMark = s.branch || s.branchTold ? `<button class="who br" style="left:${(L.br.x - 7) * k}px;top:${(L.br.y - 15) * k}px;width:${14 * k}px;height:${17 * k}px" data-act="branch" title="Мастерская в Акроне"></button>` : '';
    const who = brMark + X.place(L, s).map(w => `<button class="who" style="left:${(w.x - 2) * k}px;top:${(w.y - 2) * k}px;width:${13 * k}px;height:${17 * k}px" data-act="who" data-id="${w.p.id}" title="${esc(w.p.name)}"></button>`).join('');
    const rooms = X.ROOMS.map(([key, name]) => {
      const r = L.rooms[key];
      const label = key === 'garage' ? `Гараж · ${s.vans} фург.` : key === 'crew' ? 'Отдых' : name;
      return `<button class="room" style="left:${r.x * k}px;top:${r.y * k}px;width:${r.w * k}px;height:${r.h * k}px" data-act="room" data-id="${key}"><span>${label}</span></button>`;
    }).join('');
    const bossChip = s.over ? '' : s.boss ? `<button class="chip ok" data-act="boss">${ic('check', 18)}${esc(s.boss.title)}</button>`
      : `<button class="chip boss" data-act="boss">${ic('rep', 18)}Личное дело: выбрать</button>`;
    const gv = G.goalView(s), gg = gv.goal;
    const goalChip = s.over ? '' : gv.offer ? `<button class="chip boss" data-act="goal">${ic('medal', 18)}Цель на месяц: выбрать</button>`
      : gg ? `<button class="chip${gg.left <= 3 ? ' warn' : ''}" data-act="goal">${ic('medal', 18)}Цель: ${goalNum(gg)} · ${gg.left} дн.</button>` : '';
    const pw = s.over ? [] : G.perkWaiting(s), perkChip = pw.length ? `<button class="chip boss" data-act="perk" data-id="${pw[0].id}">${ic('medal', 18)}Специализация: выбрать</button>` : '';
    const rvv = G.rivalView(s), rivalChip = s.over || !rvv.active ? '' : `<button class="chip ${rvv.def ? 'ok' : 'bad'}" data-act="rival">${ic('rival', 18)}Конкурент: ${rvv.zoneName} · ${rvv.left} дн.</button>`;
    const lv = G.leadView(s), lq = lv.offer && !s.over ? L.pos({ client: lv.offer.name, miles: lv.offer.miles, zone: lv.offer.zone }) : null;
    const leadChip = lq ? `<button class="chip boss" data-act="lead">${ic('heart', 18)}Новый клиент: ответить</button>` : '';
    const leadMark = lq ? `<button class="leadq" style="left:${lq.x * k}px;top:${(lq.y - 20) * k}px" data-act="lead" title="Новый клиент">?</button>` : '';
    const pv = G.projView(s);
    const projChip = s.over ? '' : pv.offer ? `<button class="chip boss" data-act="proj">${ic('wrench', 18)}Большой заказ: ответить</button>`
      : pv.project ? `<button class="chip${pv.ok ? '' : ' bad'}" data-act="proj">${ic('wrench', 18)}Заказ: ${pv.pct}% · ${pv.daysLeft} дн.</button>` : '';
    const hv = G.hotView(s), hd = hv.wait === 1 ? 'завтра' : 'через ' + hv.wait + ' дн.';
    const hotChip = s.over || !hv.id ? '' : `<button class="chip ${hv.came ? (hv.free ? 'bad' : 'ok') : !hv.take ? 'boss' : hv.miss ? 'warn' : 'ok'}" data-act="hot">${ic('fire', 18)}${hv.title}: ${hv.came ? hv.ok + ' из ' + hv.n : hv.take ? hd : 'взять?'}</button>`;
    const wx = G.wxInfo(s);
    const wxChip = wx.how ? `<button class="chip wx" data-act="info" data-id="wx">${ic(wx.nowIc, 18)}${wx.nowName[0].toUpperCase() + wx.nowName.slice(1)}</button>`
      : wx.nextHow ? `<button class="chip wx" data-act="info" data-id="wx">${ic(wx.nextIc, 18)}Завтра ${wx.nextName}</button>` : '';
    const sv = G.sprintView(s), sprintChip = sv && !s.over ? `<button class="chip${sv.left <= 5 ? ' warn' : ''}" data-act="sprint">${ic('clock', 18)}Вызов: ${sv.left} дн. · ${sv.score.toLocaleString('ru-RU')}</button>` : '';
    const cv = G.cupView(s), cupChip = s.over || !cv.st || cv.st === 'done' || (cv.st !== 'offer' && !cv.tech) ? '' : `<button class="chip ${cv.st === 'prep' ? (cv.fatigue >= 50 ? 'warn' : 'ok') : 'boss'}" data-act="cup">${ic('medal', 18)}Чемпионат: ${cv.st === 'offer' ? 'кого отправим?' : cv.st === 'live' ? 'ваш выход' : cv.left === 1 ? 'завтра' : 'через ' + cv.left + ' дн.'}</button>`;
    const tv = !s.over && G.taleView(s), taleChip = tv ? `<button class="chip boss" data-act="tale">${ic('heart', 18)}${esc(tv.name)}: есть разговор</button>` : '';
    const FC = G.forecast(s), late = s.over ? [] : s.tickets.filter(t => (FC[t.id] || {}).late), lateChip = late.length ? `<button class="chip bad" data-act="latelist">${ic('clock', 18)}Не успеть к сроку: ${late.length}</button>` : '';
    // Широкий экран: рядом с картой список заявок, срочные сверху. На телефоне скрыт (CSS).
    const tl = innerWidth < 1100 ? [] : [...s.tickets].sort((a, b) => !!a.tech - !!b.tech || a.due - b.due || a.id - b.id), tmax = 9;
    const side = innerWidth < 1100 ? '' : `<div class="mapside"><h3>Заявки: ${tl.length}</h3>${tl.slice(0, tmax).map(t => { const p = s.staff.find(q => q.id === t.tech), lack = !p && t.part && t.left == null && G.partFree(s, t.part) < 1;
      return `<button class="tkrow" data-act="mark" data-id="${t.id}">${p ? X.portrait(p, 32) : ic(devIcon(t), 32)}<span class="grow"><b>${esc(t.client)}</b><small><span class="${t.due <= s.day ? 'bad' : ''}">${dueText(t)}</span> · ${p ? esc(p.name.split(' ')[0]) : lack ? '<span class="acc">нет детали</span>' : '<span class="acc">без мастера</span>'}</small></span><span class="good nowrap">${usd(t.pay)}</span><span class="dim">›</span></button>`; }).join('') || '<p class="dim">Открытых заявок нет.</p>'}${tl.length > tmax ? btn('go', 'Все заявки: ' + tl.length, 'tickets') : ''}</div>`;
    return `<div class="mapwrap"><div class="chips">${lateChip}${urgent}${sprintChip}${taleChip}${cupChip}${hotChip}${rivalChip}${leadChip}${projChip}${perkChip}${wxChip}${chips}${bossChip}${goalChip}<button class="chip" data-act="morning">${ic('sun', 18)}Сводка</button></div>
      <div class="scene" style="width:${L.W * k}px;height:${L.H * k}px"><canvas id="scene" width="${L.W}" height="${L.H}"></canvas>
        <span class="lake" style="top:${3 * k}px">озеро Эри</span>${zones}${rooms}
        <span class="sign" style="top:${L.mapH * k}px;height:${L.roof * k}px">${esc(G.OFFICES[s.office].name)}</span>${who}${marks}${leadMark}</div>${side}
      ${s.day > 15 ? '' : `<p class="dim center hint">Метки — заявки: цифра слева — через сколько дней срок. Красная с «!» — сегодня, жёлтая — завтра, зелёная — мастер назначен. Касайтесь меток, людей и комнат.</p>`}</div>`;
  }
  // Одинаковые тревоги — одной плашкой с числом: раньше каждый район, деталь и мастер шли отдельной.
  const PROBS = { due: ['Срок сегодня', 'fire'], nobody: ['Никто не едет, заявок', 'pin'], part: ['Не хватает деталей', 'box'], tired: ['Сильно устали', 'zz'], sad: ['Плохой настрой', 'heart'], novan: ['Без фургона', 'van'], wear: ['Изношены фургоны', 'van'], shop: ['Фургоны в сервисе', 'van'], idle: ['Без заявок', 'person'], cash: ['Деньги', 'money'] };
  function probGroups(probs) {
    const by = {}, out = [];
    probs.forEach((p, i) => { if (p.k === 'proj') return; const k = p.k; if (!by[k]) out.push(by[k] = { k, list: [], bad: false }); by[k].list.push({ p, i }); if (p.bad) by[k].bad = true; });
    out.forEach(g => { g.n = g.k === 'due' || g.k === 'nobody' ? probTickets(g).length : g.k === 'part' ? g.list.reduce((a, { p }) => { const N = G.partNeed(s, p.part); return a + Math.max(0, N.list.length - N.have); }, 0) : g.list.length; });
    return out;
  }
  const probTickets = g => { const z = g.list.map(x => x.p.zone); return s.tickets.filter(t => z.includes(t.zone) && (g.k === 'nobody' || t.due <= s.day)).sort((a, b) => !!a.tech - !!b.tech || a.due - b.due); };
  const goalNum = g => g.money ? usd(g.n) + ' из ' + usd(g.need) : g.n + ' из ' + g.need;
  const chipText = p => p.k === 'part' && p.part ? (n => 'Не хватает: ' + (/^[А-Я][а-я]/.test(n) ? n[0].toLowerCase() + n.slice(1) : n))(G.PARTS[p.part].name) : p.text.length > 34 ? p.text.slice(0, 33) + '…' : p.text;

  function drawMap() {
    const c = $('#scene');
    if (!c || !s) return;
    const { L } = sceneSize();
    X.drawScene(c.getContext('2d'), L, s, frame, null);
  }
  // Комната крупно и мастерская в листах: те же люди и вещи, что на схеме.
  const roomView = key => { const r = X.layout(204).rooms[key]; return `<canvas class="art live" data-live="${key}" width="${r.w}" height="${r.h}"></canvas>`; };
  const branchScene = () => `<canvas class="art live" data-live="akron" width="${X.AKR.W}" height="${X.AKR.H}"></canvas>`;
  function drawLive() {
    if (s) document.querySelectorAll('canvas[data-live]').forEach(c => { const k = c.dataset.live, x = c.getContext('2d'); if (k === 'van') X.drawVanBig(x, sheet && sheet.paint || G.liveryOf(s)); else if (k === 'akron') X.drawBranch(x, s, frame); else X.drawRoom(x, X.layout(204), s, frame, k); });
  }
  // Сцена оживает только когда её видно: вкладка активна, холст на экране, нет просьбы «меньше движения».
  function tick() {
    const c = $('#scene');
    if (!document.hidden && !anim && $('canvas[data-live]')) { if (!c) frame++; drawLive(); }
    if (!c || document.hidden || anim) return;
    const r = c.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return;
    frame++; drawMap();
  }
  function setTicker() {
    const need = !calm && !document.hidden && !!$('#scene, canvas[data-live]'), ms = need && s && s.wx && s.wx !== 'clear' ? 250 : 500;   // осадки идут плавнее
    if (ticker && (!need || tickMs !== ms)) { clearInterval(ticker); ticker = null; }
    if (need && !ticker) { ticker = setInterval(tick, ms); tickMs = ms; }
  }

  // Разделы «Фирмы»: что раскрыто. Ссылка из другого места открывает нужный сама.
  const devIc = d => ({ POS: 'pos', PC: 'pc', QUEUE: 'kiosk' }[d] || 'atm');
  const firmOpen = {}, moreOpen = {};   // moreOpen — у кого из мастеров раскрыта вся карточка
  const foldAll = () => { for (const o of [firmOpen, moreOpen]) for (const k in o) delete o[k]; };   // новая партия — всё свёрнуто
  const views = {
    map: mapView,
    tickets() {
      let list = [...s.tickets].sort((a, b) => (a.tech ? 1 : 0) - (b.tech ? 1 : 0) || a.due - b.due || b.pay - a.pay);
      const all = list.length;
      if (zoneFilter) list = list.filter(t => t.zone === zoneFilter);
      const filter = zoneFilter ? `<div class="chips"><button class="chip warn" data-act="nozone">${ic('pin', 18)}${G.ZONES[zoneFilter].name}: ${list.length} из ${all} · показать все</button></div>` : '';
      return filter + (list.length ? `<div class="grid">${ticketGroups(list)}</div>` : '<p class="dim">Заявок нет — спокойный день.</p>');
    },
    staff() {
      return `${handsCard('staff')}<h2>Ваши люди</h2>${teamStrip()}<div class="grid">${s.staff.map(p => personCard(p, true)).join('')}</div>
        <h2>Кандидаты <span class="dim">(новые по пятницам)</span></h2>${s.market.length ? art('hire', 'strip') : ''}<div class="grid">${s.market.map(p => personCard(p, false)).join('') || '<p class="dim">Пока никого.</p>'}</div>`;
    },
    store() { return `${art('store', 'strip')}<div class="team">${G.partKeys(s).map(k => { const need = s.tickets.filter(t => t.part === k && t.left == null).length, coming = s.orders.filter(o => o.part === k).length, lack = need > s.parts[k] + coming;
      return `<button class="tm pt${lack ? ' bad' : need > s.parts[k] ? ' idle' : ''}" data-act="go" data-id="store" data-x="pt_${k}" title="${G.PARTS[k].name}">${ic(k, 36)}<b>${s.parts[k]}${coming ? `<span class="dim">+${coming}</span>` : ''}</b><span>${lack ? 'нужно ' + need : need ? 'заявок ' + need : s.min[k] ? 'запас ' + s.min[k] : '&nbsp;'}</span></button>`; }).join('')}</div>
      ${(() => { const pf = G.partsFix(s); return pf.list.length && pf.n ? `<button class="mfix storefix" data-act="partsfix"${pf.can ? '' : ' disabled'}>${ic('box', 18)}<span class="grow">Дозаказать всё недостающее: ${pf.n} шт. за ${usd(pf.cost)}<br><span class="dim small">${pf.can ? 'приедут завтра' + (pf.keep ? '; дальше склад сам держит по штуке' : '') : 'не хватает денег'}</span></span></button>` : ''; })()}
      ${s.cash < Math.max(...G.partKeys(s).map(k => G.partPrice(s, k))) ? `<button class="mfix storefix poornote" data-act="info" data-id="cash">${ic('money', 18)}<span class="grow">В кассе ${usd(s.cash)}: хватит не на всё<br><span class="dim small">${s.loan < 30000 ? 'Куда уходят деньги и кредит' : 'Куда уходят деньги'}</span></span><span class="dim">›</span></button>` : ''}
      <p class="dim small">Заказ приезжает завтра. Под «Ещё…» — курьер на сегодня и запас, который склад держит сам.</p><div class="grid">${G.partKeys(s).map(partCard).join('')}</div>`; },
    firm() {
      const next = G.OFFICES[s.office + 1];
      const cic = { gas: 'gas', super: 'cart', bank: 'bank', post: 'queue', med: 'med' }, uic = { dispatcher: 'dispatcher', lab: 'lab', gps: 'gps' };
      const shut = []; let canSign = 0;
      const contracts = G.CONTRACTS.filter(c => !c.desk || s.desk).map(c => {
        const on = s.contracts.includes(c.id), why = G.contractBlock(s, c), ci = G.contractInfo(s, c), f1 = v => String(v).replace('.', ',');
        if (!on && why) { shut.push(`<div class="res">${ic(cic[c.id], 18)}<span class="grow">${c.name}<br><span class="dim small">${usd(c.weekly)} в неделю</span></span><span class="acc small right">${why}</span></div>`); return ''; }
        if (!on) canSign++;
        return `<div class="card"><div class="row top">${ic(cic[c.id], 36)}<div class="grow"><h3>${c.name}</h3></div><b class="good pay">${usd(c.weekly)}<br><span class="dim">в неделю</span></b></div><p class="dim cterms">Около ${ci.calls} вызовов в неделю сверх обычных; за сам вызов платят ${ci.share}% цены. Просрочка: штраф ${usd(ci.fine)} и репутация −${f1(ci.rep)}.</p>
          ${!on && !why && ci.tight ? `<div class="line acc ctight">${ic('warn', 18)}С ним выйдет около ${f1(ci.perDay)} заявок в день, а ${ci.crew === 1 ? 'ваш один выездной мастер закрывает' : 'ваши выездные мастера (' + ci.crew + ') закрывают'} примерно ${ci.can}. Сначала наймите людей, иначе штрафы съедят доход.</div>` : ''}
          <div class="acts">${on ? `<span class="good">${ic('check', 18)}Подписан</span>` : btn('sign', 'Подписать', c.id)}</div></div>`;
      }).join('');
      const ups = Object.entries(G.UPGRADES).map(([k, u]) => `<div class="card"><div class="row top">${ic(uic[k], 36)}<div class="grow"><h3>${u.name}</h3><div class="dim">${u.desc}</div></div></div>
        <div class="acts">${s.upgrades[k] ? `<span class="good">${ic('check', 18)}Есть</span>` + (k === 'dispatcher' ? btn('room', 'Приказ: ' + G.ORDERS[G.orderView(s).order].name.toLowerCase(), 'disp') : '') : btn('upg', 'Купить ' + usd(u.cost), k, '', s.cash < u.cost)}</div></div>`).join('');
      const T = G.TRUST, row = c => `<div class="cl"><div class="row"><span class="grow">${esc(c.name)}${c.away ? `<br><span class="small bad">ушёл на ${c.away} дн.</span>` : c.probe ? `<br><span class="small acc">новый · испытание ${c.probe} дн.</span>` : ''}</span>${c.away || c.probe ? '' : c.loyal ? `<span class="small good">${ic('heart', 18)}постоянный</span>` : c.low ? '<span class="small bad">на грани</span>' : c.isNew ? '<span class="small dim">новый</span>' : ''}<b>${c.away ? '—' : c.t}</b></div>${bar(c.away ? 0 : c.t, c.loyal ? 'var(--good)' : c.low ? 'var(--bad)' : '')}${G.knowOf(s, c.name) ? `<div class="small dim">${G.knowOf(s, c.name)}</div>` : ''}</div>`,
        list0 = G.clientList(s), usual = list0.filter(c => !c.away && !c.probe && !c.loyal && !c.low && !c.isNew && !G.knowOf(s, c.name)), few = usual.length < 4,
        clients = list0.filter(c => few || !usual.includes(c)).map(row).join('') + (few ? '' : `<details class="hsec usual"><summary>${ic('person', 18)}<b>${usual.length === list0.length ? 'Все клиенты' : 'Остальные'}</b><span class="dim">${usual.length}, доверие ${[...new Set([Math.min(...usual.map(c => c.t)), Math.max(...usual.map(c => c.t))])].join('–')}</span></summary>${usual.map(row).join('')}</details>`);
      const lw = s.lastWeek, max = Math.max(1, ...s.history.map(Math.abs));
      // Цель игры: две шкалы и срок при нынешнем темпе (среднее за последние недели, не больше четырёх).
      const worth = Math.round(s.cash - s.loan), WC = G.RULES.WIN_CASH, WR = G.RULES.WIN_REP, H = s.history, back = Math.min(4, H.length - 1);
      const pace = back > 0 ? (H[H.length - 1] - H[H.length - 1 - back]) / back : 0, weeks = worth >= WC ? 0 : pace > 50 ? Math.ceil((WC - worth) / pace) : null;
      // Что ускорит: не больше трёх дел, каждое ведёт туда, где его делают. Только когда темпа не хватает.
      const steps = [];
      if (!s.won && back >= 1 && weeks !== 0 && (weeks == null || weeks > 12)) {
        const hands = G.morning(s).find(x => x.k === 'hands'), W = lw || {}, [lk, ln] = Object.entries(W.lw || {}).sort((a, b) => b[1] - a[1])[0] || [];
        const deal = G.CONTRACTS.filter(c => !s.contracts.includes(c.id) && !G.contractBlock(s, c) && !G.contractInfo(s, c).tight).sort((a, b) => b.weekly - a.weekly)[0];
        if (hands) steps.push(['person', hands.tab === 'firm' ? 'Мест в офисе нет, а людей не хватает: нужен офис побольше' : 'Наймите мастера: заявки срываются, потому что ехать некому', hands.tab, hands.tab === 'firm' ? 'sbase' : '']);
        if (deal) steps.push(['ticket', 'Подпишите контракт «' + deal.name + '»: ' + usd(deal.weekly) + ' каждую неделю', 'firm', 'sdeals']);
        if (ln > 1 && LATE_TIP[lk] && !(hands && (lk === 'none' || lk === 'time'))) steps.push(['fire', 'Просрочки за неделю: ' + ln + ', ' + LATE_TIP[lk][0] + '. ' + LATE_TIP[lk][1], lk === 'part' ? 'store' : lk === 'off' ? 'staff' : 'tickets', '']);
        if (!s.desk && !G.deskView(s).block && s.cash >= G.DESK.cost) steps.push(['pc', 'Откройте «' + G.DESK.name + '»: новые заявки от тех же клиентов', 'firm', 'sgrow']);
        if (W.by && W.by.buy > W.costs / 2) steps.push(['info', 'Больше половины расходов недели — покупки и найм. Они разовые, дальше пойдёт быстрее', '', '']);
        const nx = G.repInfo(s).nextContract;
        if (!steps.length && nx && nx.need) steps.push(['rep', 'Поднимите репутацию до ' + nx.rep + ': откроется контракт «' + nx.name + '», ' + usd(nx.weekly) + ' в неделю', 'tickets', '']);
        if (!steps.length) steps.push(['ticket', 'Берите больше заявок в день: раздавайте всё утром и ставьте рядом те, что по пути', 'tickets', '']);
      }
      const stepsHTML = steps.length ? `<div class="goalsteps"><b class="small">Что ускорит</b>${steps.slice(0, 3).map(([i, t, tb, x]) => tb ? `<button class="mline" data-act="go" data-id="${tb}" data-x="${x}">${ic(i, 18)}<span class="grow">${esc(t)}</span><span class="dim">›</span></button>` : `<div class="res">${ic(i, 18)}<span class="grow dim">${esc(t)}</span></div>`).join('')}</div>` : '';
      const goalCard = `<div class="card wincard"><div class="row">${ic('medal', 36)}<div class="grow"><b>Цель игры: главная фирма Огайо</b><div class="dim">${s.won ? '<span class="good">Достигнута. Играть можно дальше.</span>' : 'Накопить ' + usd(WC) + ' без учёта долга и держать репутацию от ' + WR + '.'}</div></div></div>
          <div class="grow2"><div class="line">${ic('money', 18)}<span class="grow">Деньги</span><b class="${worth >= WC ? 'good' : worth < 0 ? 'bad' : ''}">${usd(worth)}</b><span class="dim">&nbsp;из ${usd(WC)}</span></div>${bar(Math.max(0, Math.min(100, worth / WC * 100)), worth >= WC ? '' : 'var(--acc)')}
          <div class="line">${ic('rep', 18)}<span class="grow">Репутация</span><b class="${s.rep >= WR ? 'good' : ''}">${Math.round(s.rep)}</b><span class="dim">&nbsp;из ${WR}</span></div>${bar(Math.min(100, s.rep / WR * 100), s.rep >= WR ? '' : 'var(--acc)')}</div>
          ${s.won ? '' : `<div class="dim small">${back < 1 ? 'Темп станет виден после второй пятницы.' : weeks === 0 ? 'Денег хватает — дело за репутацией.' : weeks == null ? 'За последние недели денег не прибавилось.' : 'При темпе последних недель (' + signed(Math.round(pace)) + ' в неделю) денег хватит через ' + weeks + ' нед.'}</div>`}${stepsHTML}</div>`;
      const chart = s.history.length ? `<div class="dim small chartcap">Деньги по пятницам${s.history.length > 1 ? ': от ' + usd(Math.min(...s.history)) + ' до ' + usd(Math.max(...s.history)) : ''}</div><div class="chart">${s.history.map(v => `<div title="${usd(v)}" style="height:${Math.max(3, Math.abs(v) / max * 100)}%;background:var(--${v < 0 ? 'bad' : 'good'})"></div>`).join('')}</div>` : '';
      // Разделы: в строке видно главное, подробности — по касанию. Что открыто, помнит firmOpen.
      const sec = (id, icon, name, note, hot, body) => `<div class="fsec${firmOpen[id] ? ' on' : ''}" id="s${id}"><button class="fhead" data-act="fsec" data-id="${id}" aria-expanded="${!!firmOpen[id]}">${ic(icon)}<span class="grow"><b>${name}</b><br><span class="small ${hot || 'dim'}">${note}</span></span></button>${firmOpen[id] ? `<div class="fbody">${body}</div>` : ''}</div>`;
      const soon = (id, icon, name, why, act) => `<button class="mline" id="${id}" data-act="${act}">${ic(icon, 18)}<span class="grow">${name}<br><span class="dim small">Пока рано: ${why}</span></span><span class="dim">›</span></button>`;
      const CL = G.clientList(s), low = CL.filter(c => c.low && !c.away).length, gone = CL.filter(c => c.away).length, loyal = CL.filter(c => c.loyal && !c.away).length;
      const dv = G.deskView(s), bv = G.branchView(s), av = G.awardView(s), kv = G.bookView(s), last = kv.events[kv.events.length - 1], full = s.staff.length >= G.seats(s);
      const deskCard = (v => `<div class="card" id="deskcard"><div class="row top">${ic('pc', 36)}<div class="grow"><h3>${G.DESK.name}</h3><div class="dim">${v.open ? 'Заявок: ПК — ' + v.pc + ', очередь — ' + v.queue + (v.free ? ' · без мастера ' + v.free : '') + ' · программы ' + usd(v.week) + ' в неделю' : 'Компьютеры сотрудников и электронная очередь: банки, почта, поликлиники и больница. ' + (v.block ? 'Пока рано: ' + v.block + '.' : 'Открыть — ' + usd(v.cost) + '.')}</div></div></div>
            <div class="acts">${btn('desk', 'Подробнее', '', '', false, !v.open && !v.block ? 'main' : '')}</div></div>`)(dv), branchCard = (v => `<div class="card" id="branchcard"><div class="row top">${ic('firm', 36)}<div class="grow"><h3>${G.BRANCH.name}</h3><div class="dim">${v.open ? 'Мастеров там: ' + v.people.length + ' из ' + v.max + ' · заявок в Акроне: ' + v.tickets + ' · аренда ' + usd(v.rent) + ' в неделю' : v.block ? 'Вторая база. Пока рано: ' + v.block + '.' : 'Вторая база: по Акрону мастер ездит за минуты. Открыть — ' + usd(v.cost) + '.'}</div></div></div>
            <div class="acts">${btn('branch', v.open ? 'Кто в Акроне' : 'Подробнее', '', '', false, !v.open && !v.block ? 'main' : '')}</div></div>`)(bv);
      const newOnes = [[dv, G.DESK.name], [bv, G.BRANCH.name]], ready = newOnes.filter(([v]) => !v.open && !v.block), works = newOnes.filter(([v]) => v.open);
      const firstRep = Math.min(...G.CONTRACTS.filter(c => (!c.desk || s.desk) && !s.contracts.includes(c.id) && c.rep > s.rep).map(c => c.rep), 999) % 999;
      const list = (n, word) => n ? ' · ' + word + ' ' + n : '';
      return `${handsCard('firm')}${starsCard(s) || goalCard}
        ${sec('money', 'money', 'Деньги', 'в пятницу уйдёт ' + usd(G.weeklyCosts(s)) + (s.loan ? ' · долг ' + usd(s.loan) : ''), s.cash < G.weeklyCosts(s) ? 'bad' : '', `<div class="card">
          <div class="line">${ic('money', 18)}${lw ? `Прошлая неделя: доход <b class="good">${usd(lw.income)}</b>, расход <b class="bad">${usd(lw.costs)}</b>` : '<span class="dim">Первая неделя ещё идёт.</span>'}</div>
          <div class="line dim">${ic('cal', 18)}В пятницу уйдёт ${usd(G.weeklyCosts(s))}: зарплаты, аренда, фургоны.</div>
          <div class="line dim">${ic('check', 18)}Выполнено ${s.stats.done} · переделок ${s.stats.failed} · просрочено ${s.stats.late}</div>
${chart}
          <div class="acts">${btn('loan', 'Кредит +$10 000 (1% в неделю)', '', '', s.loan >= 30000)}${s.loan ? btn('repay', 'Вернуть $10 000', '', '', s.cash < 10000) : ''}</div></div>`)}
        ${sec('deals', 'ticket', 'Контракты', 'подписано ' + s.contracts.length + (canSign ? ' · можно подписать ' + canSign : firstRep ? ' · следующий с репутации ' + firstRep : ''), canSign ? 'acc' : '', `<div class="grid">${contracts}</div>${shut.length ? `<div class="card"><b>Откроются позже</b>${shut.join('')}</div>` : ''}`)}
        ${sec('clients', 'heart', 'Клиенты', 'всего ' + CL.length + list(loyal, 'постоянных') + list(low, 'на грани') + list(gone, 'ушли на время:'), low || gone ? 'bad' : '', `<div class="card clients"><div class="dim">Сделали в срок — доверие растёт, переделка и просрочка его роняют. С ${T.LOYAL} клиент постоянный: платит на ${Math.round(T.BONUS * 100)}% больше и ждёт на день дольше. Упадёт до ${T.GONE} — уйдёт на две недели.</div>${clients}
          <div class="acts">${btn('boss', 'Заехать к клиенту: доверие +' + T.VISIT)}</div></div>`)}
        ${sec('base', 'firm', 'База и улучшения', 'места ' + s.staff.length + ' из ' + G.seats(s) + ' · фургонов ' + s.vans, full ? 'acc' : '', `<div class="grid">
          <div class="card">${art('office' + s.office, 'strip')}<div class="row top">${ic('firm', 36)}<div class="grow"><h3>${G.OFFICES[s.office].name}</h3><div class="dim">Мест: ${G.OFFICES[s.office].staff} · аренда ${usd(G.OFFICES[s.office].rent)} в неделю</div></div></div>
            <div class="acts">${next ? btn('move', `Переехать: ${next.name} (${next.staff} мест) — ${usd(next.cost)}`) : '<span class="good">Самое большое помещение</span>'}</div></div>
          <div class="card"><div class="row top">${ic('van', 36)}<div class="grow"><h3>Фургоны: ${s.vans}</h3><div class="dim">Каждому выездному мастеру нужен свой. Обслуживание ${usd(G.RULES.VAN_WEEKLY)} в неделю.</div></div></div>
            <div class="acts">${btn('van', 'Купить ' + usd(G.VAN_PRICE))}${btn('info', 'Кому какой', 'vans')}${btn('livery', 'Цвета фирмы')}</div></div>${ups}
          ${(() => { const v = G.comfortView(s), n = v.filter(c => c.day).length; return `<div class="card" id="homecard"><div class="row top">${ic('sofa', 36)}<div class="grow"><h3>Обустройство базы: ${n} из ${v.length}</h3><div class="dim">Кофемашина, инструмент, подъёмник и даже кот. Разовые покупки: видны в комнатах и немного помогают.</div></div></div>
            <div class="acts">${btn('home', n === v.length ? 'Посмотреть' : 'Выбрать')}</div></div>`; })()}</div>`)}
        ${sec('grow', 'pc', 'Новые направления', ready.length ? 'можно открыть: ' + ready.map(x => x[1]).join(', ') : works.length ? 'работает: ' + works.map(x => x[1]).join(', ') : 'откроются, когда фирма подрастёт', ready.length ? 'acc' : '', `${dv.open || !dv.block ? deskCard : soon('deskcard', 'pc', G.DESK.name, dv.block, 'desk')}${bv.open || !bv.block ? branchCard : soon('branchcard', 'firm', G.BRANCH.name, bv.block, 'branch')}`)}
        ${sec('past', 'medal', 'Награды и летопись', 'наград ' + av.got + ' из ' + av.all + ' · записей ' + kv.events.length, '', `${(v => `<div class="card" id="awardcard"><div class="row top">${ic('medal', 36)}<div class="grow"><h3>Получено ${v.got} из ${v.all}</h3><div class="dim">Таблички висят на стене в комнате отдыха. Денег не дают — показывают, чего фирма добилась.</div></div></div>
          <div class="awstrip">${v.list.map(a => `<span class="aw${a.day ? '' : ' off'}" title="${esc(a.name)}">${ic('medal', 18)}</span>`).join('')}</div>
          <div class="acts">${btn('awards', 'Все награды')}</div></div>`)(av)}${((v, e) => `<div class="card" id="bookcard"><div class="row top">${ic('book', 36)}<div class="grow"><h3>Записано дел: ${v.events.length}</h3><div class="dim">${e ? 'Последнее — ' + esc(e.t) + ' (неделя ' + Math.ceil(e.d / 5) + ').' : 'Первые записи появятся вечером.'}</div></div></div>
          <div class="acts">${btn('book', 'Графики, рекорды, важные дни')}</div></div>`)(kv, last)}`)}
        ${sec('party', 'cal', 'Партия', slot === 'week' ? 'идёт «Вызов недели»' : 'вызов недели, обучение, новая игра', '', `<div class="card weekc"><div class="row">${ic('medal', 36)}<div class="grow"><b>${slot === 'week' ? 'Идёт «Вызов недели»' : 'Вызов недели'}</b><div class="dim">${slot === 'week' ? 'Ваша фирма ждёт в отдельном сохранении.' : G.STARTS.week.text + ' Эта партия сохранится.'}</div></div></div>
          <div class="acts">${slot === 'week' ? btn('sprint', 'Счёт') + btn('tomain', 'Вернуться к своей фирме') : btn('toweek', weekOn() ? 'Продолжить вызов' : 'Принять вызов')}</div></div>
        <p class="dim">Начало: ${(G.STARTS[s.start] || G.STARTS.normal).name}.</p>
        <div class="acts">${btn('tutstart', 'Пройти обучение')}${btn('reset', 'Новая игра')}</div>`)}`;
    },
    log() {
      // Журнал по дням: шапка дня с итогом (сделано, сбои, заработано), под ней записи без повторов даты.
      const days = []; for (const l of s.log) { let d = days[days.length - 1]; if (!d || d.day !== l.day) days.push(d = { day: l.day, rows: [] }); d.rows.push(l); }
      return `<div class="log">${days.map(d => {
        const ok = d.rows.filter(l => /^Готово/.test(l.text)), bad = d.rows.filter(l => l.kind === 'bad').length, sum = ok.reduce((a, l) => a + Number(((l.text.match(/\+\$(\d+)/) || [])[1]) || 0), 0);
        return `<div class="lday${d.day === s.day ? ' now' : ''}"><div class="lhead"><b>${d.day === s.day ? 'Сегодня · ' : ''}${dayName(d.day)}</b><span class="grow"></span>${ok.length ? `<span class="good nowrap">${ic('check', 18)}${ok.length}${sum ? ' · +' + usd(sum) : ''}</span>` : ''}${bad ? `<span class="bad nowrap">${ic('cross', 18)}${bad}</span>` : ''}</div>
          ${d.rows.map(l => `<div class="lrow ${l.kind}">${ic(l.kind === 'good' ? 'check' : l.kind === 'bad' ? 'cross' : 'info', 18)}<span>${esc(l.text)}</span></div>`).join('')}</div>`;
      }).join('')}</div>`;
    },
  };

  function partCard(k) {
    const p = G.PARTS[k];
    const coming = s.orders.filter(o => o.part === k).length;
    const need = s.tickets.filter(t => t.part === k && t.left == null).length, lack = need > s.parts[k] + coming, all = !!moreOpen['pt_' + k];
    const uses = G.FAULTS.filter(f => f.part === k && (s.desk || !f.desk)).map(f => ({ ATM: 'банкомат', PC: 'ПК', QUEUE: 'очередь' }[f.dev] || 'POS') + ' — ' + (/^.[А-ЯЁA-Z]/.test(f.name) ? f.name : f.name[0].toLowerCase() + f.name.slice(1)));
    return `<div class="card" id="pt_${k}"><div class="row top">${ic(k, 36)}<div class="grow"><h3>${p.name}</h3>
      <div class="dim small">${[need ? `нужно по заявкам <b class="${lack ? 'bad' : ''}">${need}</b>` : 'по заявкам не нужно', coming ? 'едет ' + coming : '', s.min[k] ? 'запас ' + s.min[k] : ''].filter(Boolean).join(' · ')}</div></div><b class="pay">${s.parts[k]} шт.</b></div>
      ${all && uses.length ? `<div class="dim small puse">Чинит: ${uses.join('; ')}</div>` : ''}
      <div class="acts pbuy">${btn('buy', 'Заказать ' + usd(G.partPrice(s, k)), k, '', s.cash < G.partPrice(s, k))}${all ? btn('buy3', '×3', k, '', s.cash < 3 * G.partPrice(s, k)) : ''}${all || lack ? btn('rush', 'Сегодня ' + usd(G.rushPrice(s, k)), k, '', s.cash < G.rushPrice(s, k)) : ''}${all ? '' : `<button data-act="pmore" data-id="pt_${k}" aria-expanded="false">Ещё…</button>`}</div>
      ${all ? `<div class="minrow"><span class="grow${s.min[k] ? '' : ' dim'}">${s.min[k] ? 'Склад сам держит не меньше' : 'Держать запас: нет'}</span>${btn('min', '−', k, -1, !s.min[k])}<b>${s.min[k] || 0}</b>${btn('min', '+', k, 1, (s.min[k] || 0) >= G.RULES_MIN_MAX)}</div><div class="dim small">Недостающее до запаса склад дозаказывает утром по обычной цене, в долг не берёт.</div><div class="acts"><button data-act="pmore" data-id="pt_${k}" aria-expanded="true">Свернуть</button></div>` : ''}</div>`;
  }

  // ---------- Нижняя карточка ----------
  const taleLine = p => { const t = G.taleOf(p); return t ? `<div class="line${t.bond ? ' good' : ' dim'}">${ic('heart', 18)}<span>«${t.title}»: ${t.bond ? 'остаётся с фирмой, что бы ни случилось' : t.end ? 'история закончилась' : s.tale && s.tale.pid === p.id ? 'ждёт разговора' : 'глава ' + Math.min(t.ch, t.of) + ' из ' + t.of}</span></div>` : ''; };
  const medalLine = p => p.medals && p.medals.length ? `<div class="line acc">${ic('medal', 18)}${p.medals.includes(1) ? 'Чемпион штата' : 'Призовые места на чемпионате'}: ${p.medals.map(m => m + '-е').join(', ')}</div>` : '';
  const person = p => `<button class="pline" data-act="who" data-id="${p.id}">${X.portrait(p, 32)}<span><b>${esc(p.name)}</b><br><span class="dim">${stateLine(p)}</span></span></button>`;

  // Вещи для базы: одна строка — одна покупка. head — с заголовком, для листа комнаты.
  const comfortRows = (room, head) => (head ? '<h3>Обустроить</h3>' : '') + G.comfortView(s).filter(c => c.room === room).map(c => `<div class="res cmf" data-cmf="${c.id}">${ic(c.ic, 36)}<span class="grow"><b>${c.name}</b><br><span class="dim">${c.text}</span></span>${c.day ? `<span class="good nowrap">${ic('check', 18)}есть</span>` : btn('comfort', usd(c.cost), c.id, '', !c.can)}</div>`).join('');
  const sheets = {
    tickets(o) {
      const list = o.ids.map(id => s.tickets.find(t => t.id === id)).filter(Boolean);
      if (!list.length) return `<h2>${o.title || 'Заявки'}</h2>${o.people || ''}<p class="dim">Здесь сейчас заявок нет.</p>`;
      const title = o.title || (list.length === 1 ? 'Заявка' : new Set(list.map(t => t.client)).size === 1 ? esc(list[0].client) + ': ' + list.length : 'Рядом заявок: ' + list.length);
      const kinds = new Set(list.map(clientKind)), kind = kinds.size === 1 ? [...kinds][0] : null;
      return `<h2>${title}</h2>${o.rescue ? rescueHTML() : ''}${kind ? art('cl_' + kind, 'strip') : ''}${o.people || ''}${o.auto && list.some(t => !t.tech) ? `<div class="acts">${btn('probauto', 'Раздать все заявки')}</div>` : ''}<div class="grid">${list.map(ticketCard).join('')}</div>`;
    },
    who(o) {
      const p = s.staff.find(x => x.id === o.id);
      if (!p) return '<p class="dim">Этот человек у вас больше не работает.</p>';
      return `<div class="row top">${X.portrait(p, 64)}<div class="grow"><h2>${esc(p.name)}</h2><div class="line">${stateLine(p)}</div>${p.late && !p.rest ? `<div class="line acc">${ic('moon', 18)}после ночного вызова выйдет на ${p.late} ч позже</div>` : ''}</div></div>${traitLine(p)}${knowLine(p)}${perkLine(p)}${medalLine(p)}${taleLine(p)}${s.tale && s.tale.pid === p.id ? `<div class="acts">${btn('tale', 'Поговорить', '', '', false, 'main')}</div>` : ''}${noVan(p) ? `<div class="acts vanfix">${vanFix(p)}</div>` : ''}
        ${Object.entries(G.SKILLS).map(([k, n]) => `<div class="skill">${ic(k, 18)}<span>${n}</span>${bar(p[k])}<b>${Math.round(p[k])}</b></div>`).join('')}
        <div class="skill">${ic('heart', 18)}<span>Настрой</span>${bar(p.morale, p.morale < 40 ? 'var(--bad)' : 'var(--good)')}<b>${Math.round(p.morale)}</b></div>
        <div class="skill">${ic('zz', 18)}<span>Усталость</span>${bar(p.fatigue, p.fatigue >= 70 ? 'var(--bad)' : 'var(--acc)')}<b>${Math.round(p.fatigue)}</b></div>
        ${planHTML(p)}${pmHTML(p)}${mateHTML(p)}<div class="acts">${btn('go', 'К мастеру', 'staff', 'p' + p.id)}${btn('rest', p.rest ? 'Отменить выходной' : 'Дать выходной', p.id, '', !!p.course)}${s.branch ? btn('bmove', p.at ? 'Вернуть в Кливленд' : 'Перевести в Акрон', p.id, 'who') : ''}</div>`;
    },
    home() {
      const v = G.comfortView(s), n = v.filter(c => c.day).length, rn = { crew: 'Комната отдыха', garage: 'Гараж', store: 'Склад', class: 'Учёба' };
      return `<h2>${ic('sofa')} Обустройство базы</h2><p class="dim">Вещи покупаются один раз, видны в комнатах и переезжают вместе с фирмой. Стоит ${n ? 'уже ' + n + ' из ' + v.length : 'пока пусто'}.</p>
        ${Object.keys(rn).map(k => `<h3>${rn[k]}</h3>${roomView(k)}${comfortRows(k)}`).join('')}`;
    },
    room(o) {
      const k = o.id, by = st => s.staff.filter(p => G.techState(s, p).st === st);
      if (k === 'garage') {
        const no = by('novan');
        return `<h2>${ic('van')} Гараж</h2>${roomView(k)}<p>Фургонов: <b>${s.vans}</b>, мастеров: <b>${s.staff.length}</b>. Без фургона мастер на вызов не уедет.</p>
          ${no.length ? '<p class="bad">Сидят без фургона:</p>' + no.map(person).join('') : ''}${by('idle').length ? '<p class="dim">Свободны, ждут заявок. Коснитесь мастера — его можно отправить на осмотр к клиенту:</p>' + by('idle').map(person).join('') : ''}
          ${(() => { const v = G.vanInfo(s), w = v.fleet.filter(f => f.warn && !f.shop).length, sh = v.fleet.filter(f => f.shop).length; return `<p class="${w ? 'bad' : 'dim'}">${ic('wrench', 18)}${w ? 'Изношенных фургонов: ' + w + ' — могут встать на линии, запишите в сервис' : 'Самый изношенный фургон: ' + v.worst + '%. После ' + v.warnAt + '% нужен сервис'}${sh ? '. В сервисе сегодня: ' + sh : ''}</p>`; })()}
          <div class="acts">${btn('info', 'Фургоны и сервис', 'vans')}${btn('van', 'Купить фургон ' + usd(G.VAN_PRICE))}</div>${comfortRows(k, true)}`;
      }
      if (k === 'crew') { const r = by('rest'), aw = G.awardView(s); return `<h2>${ic('rest')} Комната отдыха</h2>${roomView(k)}${r.length ? r.map(person).join('') : '<p class="dim">Сегодня никто не отдыхает. Выходной снимает усталость: дайте его тому, кто вымотался.</p>'}<p class="dim">${ic('medal', 18)}На стене наград: ${aw.got} из ${aw.all}.${s.stats.cup ? ' Кубков на полке: ' + s.stats.cup + '.' : ''}</p><div class="acts">${btn('awards', 'Все награды')}${s.cup || (s.cups || []).length ? btn('cup', 'Чемпионат') : ''}</div>${comfortRows(k, true)}`; }
      if (k === 'store') return `<h2>${ic('box')} Склад</h2><p class="dim">Деталь едет один день. Красным — не хватает по заявкам.</p><div class="grid">${G.partKeys(s).map(partCard).join('')}</div>${comfortRows(k, true)}`;
      if (k === 'class') { const c = by('course'); return `<h2>${ic('course')} Учёба</h2>${roomView(k)}${c.length ? c.map(person).join('') : '<p class="dim">Никто не учится. Курсы поднимают навык и дают сертификат.</p>'}<div class="acts">${btn('go', 'К мастерам', 'staff')}</div>${comfortRows(k, true)}`; }
      const uk = k === 'disp' ? 'dispatcher' : 'lab', u = G.UPGRADES[uk], pj = k === 'lab' && (s.project || s.projOffer) ? `<p>${s.project ? 'На стенде идёт большой заказ.' : 'Вам предлагают большой заказ.'}</p>${by('proj').map(person).join('')}<div class="acts">${btn('proj', 'Большой заказ', '', '', false, 'main')}</div>` : '';
      if (k === 'disp' && s.upgrades.dispatcher) return ordersHTML();
      if (k === 'lab') return `<h2>${ic(uk)} ${s.upgrades.lab ? u.name : 'Верстак'}</h2>${pj}<p>${s.bench ? 'На верстаке ' + G.benchView(s).kind.name.toLowerCase() + ': ' + G.benchView(s).sign + '.' : 'На верстаке пусто. Сломанную технику можно купить, починить и продать.'}</p><div class="acts">${btn('bench', s.bench ? 'К верстаку' : 'Лоты недели', '', '', false, pj ? '' : 'main')}</div>
        <p class="dim">${s.upgrades.lab ? '' : 'Ремонтный стенд. '}${u.desc}</p><div class="acts">${s.upgrades.lab ? `<span class="good">${ic('check', 18)}Уже работает</span>` : btn('upg', 'Купить стенд ' + usd(u.cost), uk, '', s.cash < u.cost)}</div>`;
      return `<h2>${ic(uk)} ${u.name}</h2>${pj}<p>${u.desc}</p><div class="acts">${s.upgrades[uk] ? `<span class="good">${ic('check', 18)}Уже работает</span>` : btn('upg', 'Купить ' + usd(u.cost), uk, '', s.cash < u.cost)}</div>`;
    },
    // Несколько одинаковых тревог списком; строка ведёт к той же починке, что и отдельная плашка.
    probs(o) {
      const g = probGroups(G.problems(s)).find(q => q.k === o.k);
      if (!g) return `<h2 class="good">${ic('check')} Решено</h2><div class="acts">${btn('close', 'Готово', '', '', false, 'main')}</div>`;
      const pf = o.k === 'part' ? G.partsFix(s) : null;
      // Одна кнопка на всех: сервис, выходной, раздача заявок.
      let all = '';
      if (o.k === 'wear') {
        const V = G.vanInfo(s), w = V.fleet.filter(f => f.warn && !f.shop).length, can = Math.min(w, Math.floor(Math.max(0, s.cash) / V.service));
        all = `<p class="dim">До обеда фургон в сервисе, вечером он как новый. На заявки в этот день ${G.DAY_HOURS - V.hours} ч вместо ${G.DAY_HOURS}.</p><div class="acts">${can ? btn('vservall', 'В сервис ' + (can < w ? can + ' самых изношенных: ' : 'сразу ' + can + ': ') + usd(can * V.service), '', '', false, 'main') : '<span class="bad">На сервис не хватает денег: он стоит ' + usd(V.service) + '</span>'}</div>`;
      } else if (o.k === 'tired') {
        const left = s.staff.filter(m => m.fatigue < 70 && !m.rest && !m.course && !m.proj && m.van).length;
        all = `<p class="dim">Уставший мастер чаще ошибается. Если отпустить всех, их заявки вернутся в общий список, а на смене останется: ${left}.</p><div class="acts">${btn('restall', 'Дать выходной всем: ' + g.n, '', '', false, left ? 'main' : '')}</div>`;
      } else if (o.k === 'idle') all = `<div class="acts">${btn('probauto', 'Раздать заявки', '', '', false, 'main')}</div>`;
      return `<h2 class="${g.bad ? 'bad' : 'acc'}">${ic(PROBS[o.k][1])} ${PROBS[o.k][0]}: ${g.n}</h2>${pf && pf.list.length && pf.n ? `<button class="mfix storefix" data-act="partsfix"${pf.can ? '' : ' disabled'}>${ic('box', 18)}<span class="grow">Дозаказать всё: ${pf.n} шт. за ${usd(pf.cost)}<br><span class="dim small">${pf.can ? 'приедут завтра' + (pf.keep ? '; дальше склад сам держит по штуке' : '') : 'не хватает денег'}</span></span></button>` : ''}
        ${all}${g.list.map(({ p, i }) => `<button class="mline${p.bad ? ' bad' : ''}" data-act="prob" data-id="${i}">${ic(p.ic, 18)}<span class="grow">${esc(p.text.replace(/^Не хватает: /, ''))}</span><span class="dim">›</span></button>`).join('')}`;
    },
    // Окно проблемы: чинится прямо здесь, без похода в другой раздел.
    prob(o) {
      const same = q => q.k === o.p.k && q.part === o.p.part && q.tech === o.p.tech && q.zone === o.p.zone && q.van === o.p.van;
      const now = G.problems(s).find(same), p = now || o.p;
      const m = p.tech && s.staff.find(x => x.id === p.tech), face = m ? `<div class="res">${X.portrait(m, 48)}<span class="grow"><b>${esc(m.name)}</b><br><span class="dim">усталость ${Math.round(m.fatigue)}% · настрой ${Math.round(m.morale)}%</span></span></div>` : '';
      const more = (id, label) => btn('go', label, id, p.tech ? 'p' + p.tech : '', false, 'lnk');
      if (p.k === 'part') {
        const N = G.partNeed(s, p.part), P = G.PARTS[p.part], ok = !N.today, fine = !ok && !N.later;
        const list = N.list.slice().sort((a, b) => a.due - b.due), left = [`Есть <b>${N.have}</b>`, `нужно <b>${N.list.length}</b>`].concat(N.coming ? [`едет <b>${N.coming}</b>`] : []).join(', ');
        const mix = N.hotN > 0 && N.hotN < N.today, pay = (rush, n, one) => { const can = Math.min(n, Math.floor(Math.max(0, s.cash) / one)), k = can || n; return `<button data-act="need${rush ? 'rush' : 'buy'}" data-id="${p.part}" class="needb${(rush ? N.hot && !mix : !N.hot) && !fine ? ' main' : ''}"${can ? '' : ' disabled'}><b>${mix ? 'Все ' : ''}${rush ? (mix ? 'сегодня' : 'Сегодня') + ', курьером' : mix ? 'завтра утром' : 'Завтра утром'}</b><span>${k} шт. за ${usd(k * one)}</span>${can ? '' : '<small>не хватает денег</small>'}</button>`; };
        return `<h2 class="${ok ? 'good' : N.later ? 'bad' : 'acc'}">${ic(p.part)} ${ok ? 'Деталей хватает' : N.later ? 'Не хватает детали' : 'Деталь едет'}</h2><p><b>${P.name}</b>. ${left}.${fine ? ' Приедет завтра утром.' : ''}</p>
          ${list.map(t => `<div class="res">${ic(devIcon(t), 18)}<span class="grow">${esc(t.client)}</span><span class="${t.due <= s.day ? 'bad' : 'dim'}">${dueText(t)}</span></div>`).join('')}
          ${mix ? `<div class="needs"><button data-act="needmix" data-id="${p.part}" class="needb main"${s.cash >= N.costMix ? '' : ' disabled'}><b>${N.hotN > 1 ? 'Срочные' : 'Срочную'} сегодня</b><span>курьером ${N.hotN}${N.rest ? ', завтра ' + N.rest : ''} · ${usd(N.costMix)}</span>${s.cash >= N.costMix ? '' : '<small>не хватает денег</small>'}</button></div>` : ''}
          ${ok ? '' : `<div class="needs">${N.later ? pay(false, N.later, G.partPrice(s, p.part)) : ''}${pay(true, N.today, G.rushPrice(s, p.part))}</div>${N.hot ? `<p class="acc small">Срок сегодня у заявок: ${N.list.filter(t => t.due <= s.day).length}. К ним успеет только курьер.</p>` : ''}`}
          <div class="minrow"><span class="grow${s.min[p.part] ? '' : ' dim'}">${s.min[p.part] ? 'Склад сам держит не меньше' : 'Держать запас: нет'}</span>${btn('min', '−', p.part, -1, !s.min[p.part])}<b>${s.min[p.part] || 0}</b>${btn('min', '+', p.part, 1, (s.min[p.part] || 0) >= G.RULES_MIN_MAX)}</div>
          <div class="acts">${ok || fine ? btn('close', 'Готово', '', '', false, 'main') : ''}${btn('go', 'Весь склад', 'store', '', false, 'lnk')}</div>`;
      }
      if (!now && !(p.k === 'tired' && m && (m.rest || m.course))) return `<h2 class="good">${ic('check')} Решено</h2>${face}<p>${esc(o.p.text)}</p><div class="acts">${btn('close', 'Готово', '', '', false, 'main')}</div>`;
      let acts = '', tip = '', info = '';
      if (p.k === 'tired' && m) { if (m.course) tip = 'Сейчас мастер на учёбе и не ездит.'; else { tip = m.rest ? 'Сегодня у мастера выходной, к завтра станет легче.' : 'Уставший мастер чаще ошибается. Его заявки на сегодня вернутся в общий список.'; acts = btn('rest', m.rest ? 'Вернуть на смену' : 'Дать выходной сегодня', m.id, '', false, m.rest ? '' : 'main'); } acts += more('staff', 'К мастеру'); }
      else if (p.k === 'sad' && m) { tip = 'С плохим настроем мастер может уйти. Прибавка сразу поднимает настрой.'; acts = btn('raise', 'Прибавить: ' + usd(Math.round(m.salary * 1.1 / 10) * 10) + ' в неделю вместо ' + usd(m.salary), m.id, '', false, 'main') + more('staff', 'К мастеру'); }
      else if (p.k === 'novan' && m) { acts = vanFix(m) + (s.staff.length > 1 ? btn('who', 'Сделать напарником', m.id) : ''); }
      else if (p.k === 'wear' || p.k === 'shop') { const shop = p.k === 'shop'; tip = shop ? '' : 'До обеда фургон в сервисе, вечером он как новый.'; acts = btn('vserv', shop ? 'Отменить сервис' : 'В сервис ' + usd(G.VAN.SERVICE), p.van, '', !shop && s.cash < G.VAN.SERVICE, shop ? '' : 'main') + btn('info', 'Все фургоны', 'vans', '', false, 'lnk'); }
      else if (p.k === 'idle' && m) acts = btn('probauto', 'Раздать заявки', '', '', false, 'main') + btn('who', 'Отправить на осмотр', m.id);
      else if (p.k === 'cash') { const can = s.loan < 30000, a = G.payAhead(s), r = (i, t, v, c) => `<div class="res">${ic(i, 18)}<span class="grow">${t}</span><b class="${c || ''}">${v}</b></div>`;
        info = `<div class="payahead">${r('cal', a.days ? 'Уйдёт в пятницу' : 'Уйдёт сегодня вечером', '−' + usd(a.costs), 'bad')}${r('money', 'В кассе', usd(a.have), a.have < 0 ? 'bad' : '')}${a.contracts ? r('ticket', 'Контракты', '+' + usd(a.contracts), 'good') : ''}${r('check', a.n ? 'По плану, заявок: ' + a.n : 'По плану пока ничего', a.n ? 'около +' + usd(a.plan) : '$0', a.n ? 'good' : 'dim')}${r(a.left < 0 ? 'warn' : 'check', a.left < 0 ? 'Не хватит' : 'Останется около', usd(Math.abs(a.left)), a.left < 0 ? 'bad' : 'good')}</div>`;
        tip = (a.free ? 'Без мастера заявок: ' + a.free + ', за них дают ' + usd(a.freePay) + '. ' : '') + (a.left >= 0 ? 'Кредит не нужен, если всё пойдёт по плану.' : can ? 'Кредит $10 000 стоит $100 в неделю.' : 'Банк больше не даёт, выручат только оплаченные заявки.');
        acts = (a.free ? btn('probauto', 'Раздать заявки', '', '', false, 'main') : '') + (can && a.left < 0 ? btn('loan', 'Взять $10 000', '', '', false, a.free ? '' : 'main') : '') + btn('info', 'Все расходы', 'cash'); }
      else acts = btn('go', { tickets: 'К заявкам', staff: 'К мастеру', store: 'На склад' }[p.tab] || 'В раздел «Фирма»', p.tab, p.tech ? 'p' + p.tech : p.zone ? 'z' + p.zone : '');
      const off = p.k === 'tired' && m && (m.rest || m.course);   // уже отдыхает — тревоги нет
      return `<h2 class="${off ? 'good' : p.bad ? 'bad' : 'acc'}">${ic(off ? 'check' : p.ic)} ${off ? (m.rest ? 'Отдыхает' : 'На учёбе') : p.bad ? 'Проблема' : 'Стоит заметить'}</h2>${face}${off ? '' : `<p>${esc(p.text)}</p>`}${info}${tip ? `<p class="dim">${tip}</p>` : ''}<div class="acts">${acts}</div>`;
    },
    summary(o) {
      const r = s.report, techName = id => { const p = s.staff.find(x => x.id === id); return p ? p : null; };
      const row = t => {
        const p = techName(t.tech), face = p ? X.portrait(p, 32) : `<span class="noface">${ic('person')}</span>`;
        const res = t.res === 'ok' ? `<b class="good">+${usd(t.pay)}</b>` : t.res === 'fail' ? `<b class="bad">не вышло</b>` : t.res === 'part' ? `<b class="bad">нет детали</b>` : t.lost ? '<b class="bad">срок вышел</b>' : '<span class="acc">закончит завтра</span>';
        return `<div class="res">${ic(t.res === 'ok' ? 'check' : t.res === 'go' && !t.lost ? 'clock' : 'cross', 18)}${face}<span class="grow">${t.pm ? '<span class="dim">осмотр:</span> ' : ''}${esc(t.client)}${t.mode && G.MODES[t.mode] ? ` <span class="dim small nowrap">· ${G.MODES[t.mode].name.toLowerCase()}</span>` : ''}${t.saved ? `<br><span class="good small">${ic('wrench', 18)}без новой детали</span>` : ''}${t.field ? `<br><span class="good small">${ic('wrench', 18)}полевой ремонт: без детали</span>` : ''}${t.remote ? `<br><span class="good small">${ic('net', 18)}по сети, без дороги</span>` : ''}${t.diag ? `<br><span class="${t.diag > 0 ? 'good' : 'dim'} small">${ic('wrench', 18)}${t.diag > 0 ? 'ваш диагноз был верный' : 'ваш диагноз был ошибочный'}</span>` : ''}${t.res === 'fail' && t.pct ? `<br><span class="dim small">шанс ${t.pct}%: ${t.pct < 60 ? 'мало навыка' : 'не повезло'} · вернулась в список</span>` : ''}</span>${res}</div>`;
      };
      // Сбои и ваши диагнозы — строками сверху; обычные удачные выезды, если их больше трёх, — одной строкой по касанию.
      const plain = r.trips.filter(t => t.res === 'ok' && !t.diag), fold = plain.length > 3, main = fold ? r.trips.filter(t => !plain.includes(t)) : r.trips, all = !!(o && o.all);
      const rank = { fail: 0, part: 0, go: 2, ok: 1 }, who = [...new Set(plain.map(t => t.tech))].map(techName).filter(Boolean);
      const rows = [...main].sort((a, b) => rank[a.res] - rank[b.res]).map(row).join('') + (fold ? `<button class="res resall${all ? ' on' : ''}" data-act="sumall" aria-expanded="${all}">${ic('check', 18)}<span class="grow">${main.some(t => t.res === 'ok') ? 'Остальные заявки' : 'Сделано заявок'}: ${plain.length}<br><span class="dim small">${who.length > 3 ? 'мастеров: ' + who.length : who.map(p => esc(p.name.split(' ')[0])).join(', ')}</span></span><b class="good">+${usd(plain.reduce((a, t) => a + t.pay, 0))}</b></button>${all ? `<div class="reslist">${plain.map(row).join('')}</div>` : ''}` : '');
      const late = r.late.map(l => `<div class="res">${ic('fire', 18)}<span class="grow">Просрочено: ${esc(l.client)}${l.why ? `<br><span class="dim small">${esc(l.why)}</span>` : ''}</span><b class="bad">${l.fine ? '−' + usd(l.fine) : 'заказ отменён'}</b></div>`).join('');
      const W = r.pay && r.pay.week, wnet = W ? W.income - W.costs : 0, H = s.history.slice(-8), hmax = Math.max(1, ...H.map(Math.abs));
      const WB = [['pay', 'зарплата', 'person'], ['rent', 'аренда и взносы', 'firm'], ['parts', 'детали', 'box'], ['gas', 'бензин', 'van'], ['van', 'сервис фургонов', 'wrench'], ['fine', 'штрафы', 'fire'], ['buy', 'покупки, найм, учёба', 'money']];
      const wrows = W && W.by ? WB.map(([k, n, i]) => [n, i, Math.round(W.by[k] || 0)]).filter(x => x[2] > 0) : [];
      if (wrows.length) { const rest = W.costs - wrows.reduce((a, x) => a + x[2], 0); if (rest > 0) wrows.push(['прочее', 'cal', rest]); wrows.sort((a, b) => b[2] - a[2]); }
      const wby = wrows.length ? `<div class="wk-by"><div class="dim small">Куда ушло</div>${wrows.map(([n, i, v]) => `<div class="wk-b">${ic(i, 18)}<span class="grow">${n}</span><span class="wk-bar"><i style="width:${Math.max(4, Math.round(v / wrows[0][2] * 100))}%"></i></span><b>${usd(v)}</b></div>`).join('')}</div>` : '';
      const week = W ? `<div class="weekcard">${art('week', 'strip')}<div class="wk-h">${ic('cal', 18)}<b>Неделя ${W.n} закрыта</b><b class="${wnet >= 0 ? 'good' : 'bad'}">${signed(wnet)}</b></div>
        <div class="wk-r"><span>пришло <b class="good">+${usd(W.income)}</b></span><span>ушло <b class="bad">−${usd(W.costs)}</b></span>${W.prev != null ? `<span class="dim">прошлая ${signed(W.prev)}</span>` : ''}</div>${wby}
        <div class="wk-r"><span>${ic('check', 18)}сделано ${W.done}</span>${W.failed ? `<span>${ic('cross', 18)}переделок ${W.failed}</span>` : ''}${W.late ? `<span class="bad">${ic('fire', 18)}просрочено ${W.late}</span>` : ''}${!W.failed && !W.late && W.done ? '<span class="good">без сбоев</span>' : ''}</div>${lateTip(W)}
        ${H.length > 1 ? `<div class="wk-c">${H.map((v, i) => `<i class="${v < 0 ? 'neg' : ''}${i === H.length - 1 ? ' now' : ''}" style="height:${Math.max(3, Math.round(Math.abs(v) / hmax * 34))}px"></i>`).join('')}</div><div class="dim small">Деньги на счету по пятницам — последний столбик сегодня: ${usd(H[H.length - 1])}</div>` : ''}</div>` : '';
      const SP = { cash: 'capital', team: 'school_own', city: 'team' };
      const peaks = (r.star || []).map(id => G.STARS.find(x => x.id === id)).filter(Boolean).map(x => `<div class="awcard peak">${art(SP[x.id], 'strip')}<div class="line">${ic('medal', 32)}<span class="grow"><span class="dim small">Вершина взята${Object.keys(s.stars || {}).length > 1 ? ' · ' + Object.keys(s.stars).length + ' из ' + G.STARS.length : ''}</span><br><b>${esc(x.name)}</b><br><span class="small">${esc(x.text)}</span></span></div></div>`).join('');
      const SV = r.starsOpen ? G.starView(s) : null;
      const roads = SV && SV.open ? `<div class="awcard peak roads"><div class="line">${ic('medal', 32)}<span class="grow"><span class="dim small">Новая глава</span><br><b>Три дороги к званию главной фирмы</b><br><span class="small">Хватит любой одной. Каждая требует своей игры${SV.repOk ? '' : ', и для каждой нужна репутация ' + SV.repNeed}.</span></span></div>
        ${SV.list.map(x => `<div class="road${x.day ? ' got' : ''}">${art(SP[x.id], 'thumb')}<span class="grow"><b>${ic(x.ic, 18)}${esc(x.name)}</b><span class="small">${esc(x.text)}</span>${bar(Math.max(2, x.pct), x.day ? '' : 'var(--acc)')}</span><em class="${x.day ? 'good' : 'dim'} small nowrap">${x.day ? 'взята' : x.pct + '%'}</em></div>`).join('')}
        ${s.event ? '<div class="dim small roadhint">Шкалы всех трёх — в разделе «Фирма».</div>' : `<div class="acts">${btn('go', 'Смотреть дороги в «Фирме»', 'firm', '', false, 'main')}</div>`}</div>` : '';
      const AW = (r.awards || []).length && (r.awards || []).length <= 2 ? r.awards.map(id => G.AWARDS.find(a => a.id === id)).filter(Boolean) : [];
      const awards = (AW.length ? art('award', 'strip') : '') + AW.map(a => `<div class="awcard">${ic('medal', 32)}<span class="grow"><span class="dim small">Награда фирмы</span><br><b>${esc(a.name)}</b><br><span class="small">${esc(a.text)}</span></span></div>`).join('');
      const pay = r.pay ? `<div class="res">${ic('cal', 18)}<span class="grow">Пятница: зарплата и аренда${r.pay.contracts ? ', контракты +' + usd(r.pay.contracts) : ''}</span><b class="bad">−${usd(r.pay.salaries + r.pay.fixed)}</b></div>${r.pay.quit.map(n => `<div class="res">${ic('cross', 18)}<span class="grow bad">${esc(n)}: заявление на стол</span></div>`).join('')}` : '';
      const notes = r.notes.filter(n => !(AW.length && n.ic === 'medal' && /^Награда фирмы/.test(n.text)) && !(peaks && (n.star || /^Взята вершина/.test(n.text))) && !(roads && n.starsOpen)).map(n => `<div class="res">${ic(n.ic, 18)}<span class="grow${n.good ? ' good' : n.bad ? ' bad' : ''}">${esc(n.text)}</span></div>`).join('') + r.rest.map(id => { const p = techName(id); return p ? `<div class="res">${ic('rest', 18)}<span class="grow">${esc(p.name)}: выходной, сил прибавилось</span></div>` : ''; }).join('');
      const dRep = Math.round((r.rep1 - r.rep0) * 10) / 10, f1 = v => String(Math.round(v * 10) / 10).replace('.', ',');
      const dCash = r.cash1 - r.cash0, payNet = r.pay ? r.pay.contracts - r.pay.salaries - r.pay.fixed : 0;
      const nightSum = r.night ? (r.night.pay || 0) - (r.night.wage || 0) : 0, pe = r.projEnd ? r.projEnd.pay : 0, other = dCash - (r.jobs || 0) + (r.gas || 0) + (r.fines || 0) - payNet - (r.bonus || 0) - pe + (r.towed || 0) - nightSum;
      const part = (label, v, fmt) => v ? `<span class="nowrap">${label} <b class="${v > 0 ? 'good' : 'bad'}">${fmt(v)}</b></span>` : '';
      const sg = v => (v > 0 ? '+' : '−') + f1(Math.abs(v));
      const whyCash = [part('работа', r.jobs || 0, signed), part('бензин', -(r.gas || 0), signed), part('штрафы', -(r.fines || 0), signed), part('буксир и ремонт', -(r.towed || 0), signed), part('пятница', payNet, signed), part('ночь', nightSum, signed), part('большой заказ', pe, signed), part('награда за цель', r.bonus || 0, signed), part('прочее', other, signed)].filter(Boolean).join(' · ');
      const w = r.why || { ok: 0, fail: 0, late: 0 }, pr = r.projEnd ? r.projEnd.rep || 0 : 0, hr = r.hotEnd ? r.hotEnd.rep : 0, capped = Math.abs((w.ok - w.fail - w.late + pr + hr) - (r.rep1 - r.rep0)) > 0.05;
      const whyRep = [part('сделано', w.ok, sg), part('переделки', -w.fail, sg), part('просрочки', -w.late, sg), part('большой заказ', pr, sg), part('горячий день', hr, sg)].filter(Boolean).join(' · ') + (capped && (w.ok || w.fail || w.late || pr || hr) ? ' <span class="dim">(упёрлась в край шкалы или вмешалось событие)</span>' : '');
      return `<h2>${ic('sun')} Итог: ${dayName(r.day)}</h2>
        <div class="totals"><div>${ic('money')}<b class="${r.cash1 - r.cash0 >= 0 ? 'good' : 'bad'}">${signed(r.cash1 - r.cash0)}</b></div>
          <div>${ic('rep')}<b class="${dRep >= 0 ? 'good' : 'bad'}">${dRep >= 0 ? '+' : '−'}${f1(Math.abs(dRep))}</b></div></div>
        ${r.hotEnd ? art(G.HOTS.find(h => h.id === r.hotEnd.id).img, 'strip') : ''}${whyCash ? `<div class="why">${ic('money', 18)}<span>${whyCash}</span></div>` : ''}${whyRep ? `<div class="why">${ic('rep', 18)}<span>${whyRep}</span></div>` : ''}
        ${r.wx && r.wx !== 'clear' ? `<div class="res">${ic(G.WEATHER[r.wx].ic, 18)}<span class="grow">Весь день ${G.WEATHER[r.wx].name}: дорога ${G.WEATHER[r.wx].how}</span></div>` : ''}
        ${r.boss ? `<div class="res">${ic('rep', 18)}<span class="grow">Ваше личное дело: ${esc(r.boss.title.toLowerCase())}</span></div>` : ''}
        ${roads}${peaks}${awards}${week}
        ${rows || late || pay || r.proj ? '' : '<p class="dim">Никто никуда не выезжал. Назначьте мастеров на заявки: без выездов фирма только тратит.</p>'}
        ${late}${rows}${r.proj && !r.projEnd ? `<div class="res">${ic('wrench', 18)}<span class="grow">Большой заказ: за день сделано</span><b>${f1(r.proj)} ч</b></div>` : ''}${pay}${notes}
        ${r.night ? `<div class="res">${ic('moon', 18)}<span class="grow">Ночью ${{ calm: 'было тихо, дежурил мастер ' + esc(r.night.tech), off: 'никто не дежурил: ' + esc(r.night.tech) + ' ' + r.night.why, ok: 'выезжал мастер ' + esc(r.night.tech) + ': ' + esc(r.night.client || ''), fail: esc(r.night.tech) + ', ' + esc(r.night.client || '') + ': починить не вышло', part: 'звонили, но не было детали: ' + esc(r.night.client || '') }[r.night.res]}</span>${r.night.pay ? `<b class="good">+${usd(r.night.pay)}</b>` : ''}</div>` : ''}
        ${r.parts ? `<div class="res">${ic('box', 18)}<span class="grow">Приехали детали: ${r.parts}</span></div>` : ''}
        ${r.fresh > 0 ? `<div class="res">${ic('ticket', 18)}<span class="grow">Новых заявок: ${r.fresh}</span></div>` : ''}
        ${r.won ? art('end_win') : ''}${r.won ? `<div class="res">${ic('rep', 18)}<span class="grow good">Вы — главная сервисная фирма Огайо! Цель достигнута, играть можно дальше.</span></div>` : ''}
        ${s.over === 'time' ? '<p class="good"><b>Двенадцать недель позади. Сейчас посчитаем очки.</b></p>' : ''}${s.over === 'lose' ? art('end_lose') : ''}${s.over === 'lose' ? `<p class="bad">Банк закрыл счета. Фирма обанкротилась.</p>` : ''}
        <div class="acts">${btn('close', s.over ? 'Дальше' : 'К утру', '', '', false, 'main')}</div>`;
    },
    ff(o) {
      const r = o.res, f1 = v => String(Math.round(Math.abs(v) * 10) / 10).replace('.', ','), sg = v => (v >= 0 ? '+' : '−') + f1(v);
      const cash = r.days.reduce((a, d) => a + d.cash, 0), rep = Math.round(r.days.reduce((a, d) => a + d.rep, 0) * 10) / 10;
      const rows = r.days.map(d => `<div class="res">${ic(G.WEATHER[d.wx || 'clear'].ic, 18)}<span class="grow">${dayName(d.day).split(',')[0]} <span class="dim">сделано ${d.ok}${d.miss ? ', впустую ' + d.miss : ''}${d.late ? ', просрочено ' + d.late : ''}${d.pay ? ' · выплаты' : ''}</span></span><b class="${d.cash >= 0 ? 'good' : 'bad'}">${signed(d.cash)}</b></div>`).join('');
      return `<h2>${ic('ff')} Диспетчер провёл дней: ${r.days.length}</h2>
        <div class="totals"><div>${ic('money')}<b class="${cash >= 0 ? 'good' : 'bad'}">${signed(cash)}</b></div><div>${ic('rep')}<b class="${rep >= 0 ? 'good' : 'bad'}">${sg(rep)}</b></div></div>
        ${rows}
        <p class="${r.bad ? 'bad' : ''}">${ic(r.bad ? 'warn' : 'info', 18)}Остановка: ${esc(r.why || 'неделя закрыта')}.</p>
        <div class="acts">${btn('ffday', 'Итог последнего дня')}${btn('close', s.over ? 'Дальше' : 'К утру', '', '', false, 'main')}</div>`;
    },
    morning() {
      const lines = G.morning(s), calm = !lines.some(l => l.k !== 'fresh' && l.k !== 'parts' && l.k !== 'boss' && l.k !== 'lots' && l.k !== 'goal' && l.k !== 'perk' && l.k !== 'wx' && l.k !== 'night' && l.k !== 'plan' && l.k !== 'tale');
      const r = s.report, y = r && r.day === s.day - 1 ? r : null, dRep = y ? Math.round((y.rep1 - y.rep0) * 10) / 10 : 0;
      const okN = y ? y.trips.filter(t => t.res === 'ok').length : 0, badN = y ? y.trips.filter(t => t.res === 'fail' || t.res === 'part').length + y.late.length : 0;
      const yest = y ? `<button class="mline yest" data-act="summary">${ic('moon', 18)}<span class="grow">Вчера: <b class="${y.cash1 - y.cash0 >= 0 ? 'good' : 'bad'}">${signed(y.cash1 - y.cash0)}</b> · репутация <b class="${dRep >= 0 ? 'good' : 'bad'}">${dRep >= 0 ? '+' : '−'}${String(Math.abs(dRep)).replace('.', ',')}</b><br><span class="dim">${okN ? 'сделано заявок: ' + okN : 'ничего не сделано'}${badN ? ', не вышло: ' + badN : okN ? ', без сбоев' : ''}</span></span><span class="dim">итог ›</span></button>` : '';
      // Сначала то, что горит, потом остальные дела; новости без решения — мелкими строками внизу.
      const isFyi = l => !l.bad && (l.k === 'parts' || l.k === 'wx' || l.k === 'fresh' || l.k === 'night' || l.k === 'restock' || l.k === 'payday' || (l.k === 'goal' && !/выбрать/.test(l.text)) || (l.k === 'proj' && /успеваете/.test(l.text)) || l.k === 'plan' || (l.k === 'cup' && /подготов/.test(l.text)) || (l.k === 'hot' && /готовы$|не роздано|сделано/.test(l.text)));
      const all = lines.map((l, i) => ({ l, i })), todo = all.filter(x => !isFyi(x.l)).sort((a, b) => (b.l.bad ? 1 : 0) - (a.l.bad ? 1 : 0)), fyi = all.filter(x => isFyi(x.l));
      // Предложения, которые спокойно подождут: при длинном списке сворачиваем, чтобы были видны заявки.
      const canWait = l => !l.bad && (['goal', 'star', 'desk', 'lots', 'perk', 'wear', 'shop'].includes(l.k) || (l.k === 'branch' && /^Можно/.test(l.text)) || (l.k === 'rival' && !/не выбран/.test(l.text)));
      const wait = todo.filter(x => canWait(x.l)), fold = todo.length > 5 && wait.length > 1, now = fold ? todo.filter(x => !canWait(x.l)) : todo;
      const pf = G.partsFix(s), fix = pf.list.length ? `<button class="mfix" data-act="partsfix"${pf.can ? '' : ' disabled'}>${ic('box', 18)}<span class="grow">${pf.n ? 'Дозаказать ' + pf.n + ' шт. за ' + usd(pf.cost) + (pf.keep ? ' и держать запас' : '') : 'Держать запас таких деталей'}<br><span class="dim small">${pf.can ? (pf.n ? 'приедут завтра' : 'едущего хватит') + (pf.keep ? '; дальше склад сам докупает по штуке' : '') : 'не хватает денег'}</span></span></button>` : '';
      const row = ({ l, i }) => `<button class="mline${l.bad ? ' bad' : ''}${isFyi(l) ? ' note' : ''}" data-act="mline" data-id="${i}" data-k="${l.k || 'prob'}">${ic(l.ic, 18)}<span class="grow">${esc(l.k === 'boss' ? 'Ваше личное дело на сегодня: выбрать' : l.text)}</span><span class="dim">›</span></button>${l.k === 'part' ? fix : ''}`;
      return `<h2>${ic('sun')} Утро: ${dayName(s.day)}</h2>${yest}
        ${calm ? `<p class="good">${ic('check', 18)}Спокойное утро: ничего не горит.</p>` : '<p class="dim">Что просит внимания — касание ведёт туда, где это решается.</p>'}
        ${now.map(row).join('')}${fold ? `<details class="hsec later"><summary>${ic('ticket', 18)}<b>Не срочно</b><span class="dim">${wait.length}</span></summary>${wait.map(row).join('')}</details>` : ''}${fyi.length ? `<div class="fyi"><div class="dim small">К сведению</div>${fyi.map(row).join('')}</div>` : ''}
        ${s.boss ? `<div class="res">${ic('check', 18)}<span class="grow">Личное дело: ${esc(s.boss.title.toLowerCase())}</span></div>` : ''}
        <div class="acts">${btn('close', 'За работу', '', '', false, 'main')}</div>`;
    },
    // График: пять дней вперёд, кто отдыхает и что случится.
    plan(o) {
      const from = o.from || 0, v = G.planView(s, from), N = G.dutyView(s), one = n => n.split(' ')[0], first = n => s.staff.filter(p => one(p.name) === one(n)).length > 1 ? n.replace(/ (\S).*/, '\u00a0$1.') : one(n);
      const cell = { '': '', once: ic('rest', 18), week: ic('rest', 18) + '<b>↻</b>', course: ic('course', 18), proj: ic('wrench', 18) };
      const names = { '': 'работает', once: 'выходной', week: 'выходной каждую неделю', course: 'учёба', proj: 'большой заказ' };
      return `<h2>${ic('cal')} График</h2>
        <div class="pgrid"><div class="ph"></div>${v.days.map(d => `<div class="ph${d.today ? ' now' : ''}"><b>${WEEKDAYS[d.wd]}</b><small>${d.today ? 'сегодня' : 'нед. ' + d.week}</small><span>${d.marks.slice(0, 3).map(m => ic(m.ic, 18)).join('')}</span></div>`).join('')}
        ${v.staff.map((p, i) => `<button class="pn" data-act="who" data-id="${p.id}">${X.portrait(s.staff[i], 32)}<span>${esc(first(p.name))}<small class="${p.fatigue >= 70 ? 'bad' : p.fatigue >= 45 ? 'acc' : ''}">${ic('zz', 18)}${p.fatigue}%</small></span></button>${v.days.map(d => `<button class="pc ${d.cells[i]}" data-act="planoff" data-id="${p.id}" data-x="${d.day}" aria-label="${esc(p.name)}, ${WEEKDAYS[d.wd]}: ${names[d.cells[i]]}"${d.cells[i] === 'course' ? ' disabled' : ''}>${cell[d.cells[i]]}</button>`).join('')}`).join('')}
        <div class="pn sum">Выездных</div>${v.days.map(d => `<div class="ps ${d.hands ? '' : 'bad'}">${d.hands}</div>`).join('')}
        ${N.open ? `<button class="pn" data-act="night">${ic('moon', 32)}<span>Ночь<small>подробно</small></span></button>${v.days.map(d => { const w = N.days[d.wd], p = w.id && s.staff.find(x => x.id === w.id); return `<button class="pc duty${w.clash ? ' clash' : ''}" data-act="dutynext" data-id="${d.wd}" aria-label="Ночь, ${WEEKDAYS[d.wd]}: ${p ? esc(p.name) : 'никто не дежурит'}">${p ? X.portrait(p, 32) : ''}</button>`; }).join('')}` : ''}</div>
        <p class="dim small">Коснитесь клетки: выходной в этот день, второй раз: каждую неделю (↻), третий: снять.${N.open ? ' В строке «Ночь» касание меняет дежурного.' : ''}</p>
        <div class="acts">${from ? btn('planto', '← Ближайшие', 0) : btn('planto', 'Следующие пять →', 5)}${btn('planall', 'Всем по дню в неделю')}${v.planned ? btn('planno', 'Очистить') : ''}</div>
        <h3>Что впереди</h3>${v.days.map(d => d.marks.length ? `<div class="pday"><b>${d.today ? 'Сегодня' : WEEKDAYS[d.wd] + ', неделя ' + d.week}</b>${d.marks.map(m => `<button class="mline${m.kind === 'bad' ? ' bad' : ''}" data-act="plango" data-id="${m.go}">${ic(m.ic, 18)}<span class="grow ${m.kind}">${esc(m.text)}</span>${m.go ? '<span class="dim">›</span>' : ''}</button>`).join('')}</div>` : '').join('') || '<p class="dim">Пять спокойных дней.</p>'}`;
    },
    // Цвета фирмы: примерка на большом фургоне, потом покраска всех сразу.
    livery(o) {
      const l = o.paint = o.paint || G.liveryOf(s), was = G.liveryOf(s), V = G.LIVERY, same = ['b', 's', 'm'].every(k => l[k] === was[k]), c = G.liveryCost(s);
      const sw = k => `<div class="sws">${Object.keys(V[k]).map(q => `<button class="sw${l[k] === q ? ' on' : ''}" data-act="paint" data-id="${k}" data-x="${q}" aria-pressed="${l[k] === q}" aria-label="${V[k][q]}" title="${V[k][q]}"><i style="background:${X.PAL[q]}"></i></button>`).join('')}</div>`;
      const shut = Object.keys(V.m).filter(m => !G.markOpen(s, m));
      return `<h2>${ic('van')} Цвета фирмы</h2><canvas class="art live" data-live="van" width="96" height="54"></canvas>
        <h3>Кузов: ${V.b[l.b].toLowerCase()}</h3>${sw('b')}<h3>Полоса: ${V.s[l.s].toLowerCase()}</h3>${sw('s')}
        <h3>Эмблема</h3><div class="marks">${Object.keys(V.m).filter(m => G.markOpen(s, m)).map(m => `<button class="${l.m === m ? 'on' : ''}" data-act="paint" data-id="m" data-x="${m}" aria-pressed="${l.m === m}">${V.m[m][0]}</button>`).join('')}</div>
        ${shut.length ? `<p class="dim small">Ещё откроются: ${shut.map(m => V.m[m][0].toLowerCase() + ' (' + V.m[m][1] + ')').join(', ')}.</p>` : ''}
        <div class="acts">${btn('paintgo', same ? 'Фургоны уже такие' : 'Покрасить все за ' + usd(c), '', '', same || s.cash < c, 'main')}</div><p class="dim small">Только для красоты: на работу цвет не влияет. Новые фургоны сразу приходят в ваших цветах.</p>`;
    },
    final() {
      const all = finalLevel() > 1, v = G.bookView(s), S = G.starView(s), got = Math.max(1, S.got), city = S.list.find(x => x.id === 'city').parts[0].n;
      const cell = (i, n, t) => `<div>${ic(i, 18)}<b>${n}</b><span class="dim small">${t}</span></div>`, good = v.traits.filter(t => t.good);
      return `<div class="final">${art('end_win')}<h2 class="good">${all ? 'Легенда Огайо' : 'Главная фирма Огайо'}</h2>
        <p>${s.start === 'heir' ? 'Начиналось всё с двух мастеров, двух усталых фургонов и дядиного долга.' : 'Начиналось всё с гаража, одного фургона и одного мастера.'} ${all ? 'Теперь «' + esc(s.company) + '» взяла все три вершины: выше в штате никого нет.' : 'Теперь «' + esc(s.company) + '» знает весь штат.'}</p>
        <div class="fgrid">${cell('cal', v.age, 'недель работы')}${cell('check', v.done.toLocaleString('ru-RU'), 'заявок сделано')}${cell('money', usd(v.earned), 'заработано на заявках')}${cell('rep', Math.round(s.rep), 'репутация')}${cell('heart', city, 'постоянных клиентов')}${cell('medal', Object.keys(s.awards || {}).length + ' из ' + G.AWARDS.length, 'наград')}</div>
        ${s.staff.length ? `<p class="dim small center">Команда, с которой вы победили</p><div class="fteam">${s.staff.map(p => `<span>${X.portrait(p, 48)}<small>${esc(p.name.split(' ')[0])}</small></span>`).join('')}</div>` : ''}
        ${good.length ? `<p class="small">${good.map(t => `<span class="nowrap">${ic(t.ic, 18)}${t.name}</span>`).join(' ')}</p>` : ''}
        <p class="dim">${all ? 'Спасибо за игру! Фирма работает дальше, а новое испытание ждёт в «Вызове недели» и на старте «Наследство».' : S.open && got < S.all ? 'Можно играть дальше: до звания «Легенда Огайо» осталось вершин — ' + (S.all - got) + '.' : 'Можно играть дальше.'}</p>
        <div class="acts">${btn('close', 'Играть дальше', '', '', false, 'main')}${btn('copybook', 'Скопировать итоги')}</div></div>`;
    },
    newgame() {
      const w = slot === 'week';
      return `<h2>${ic('firm')} Начать игру с начала?</h2><p>${w ? 'Вызов недели начнётся с первого дня. Набранный счёт этой попытки пропадёт, рекорд останется.' : `Сейчас у вас «${esc(s.company)}»: день ${s.day}, ${usd(s.cash)}, мастеров ${s.staff.length}. Новая фирма начнётся с первого дня.`}</p>
        ${w || keepPrev() ? '' : '<p class="dim">Эту партию игра отложит: к ней можно будет вернуться, пока вы не начнёте ещё одну.</p>'}
        <div class="acts col">${btn('newgo', 'Начать с начала', '', '', false, 'main')}${btn('close', 'Играть дальше')}</div>${prevBtn()}`;
    },
    // Личная история мастера: глава и три ответа, потом что из этого вышло.
    tale(o) {
      const r = o.res, v = r ? null : G.taleView(s), id = r ? r.id : v && v.id;
      if (!id) return `<h2>${ic('heart')} Разговор</h2><p class="dim">Сейчас никто ничего не просит.</p>`;
      const T = G.TALES[id], p = s.staff.find(x => x.id === (r || v).pid), n = r ? r.ch : v.ch, end = r && r.end;
      const dots = `<span class="tdots" aria-label="Глава ${n + 1} из ${T.ch.length}">${T.ch.map((c, i) => `<i class="${i < n || r && i === n ? 'on' : i === n ? 'now' : ''}"></i>`).join('')}</span>`;
      const head = `${art(T.img)}<div class="row top">${p ? X.portrait(p, 48) : ''}<div class="grow"><h2>${T.name}</h2><div class="line dim">${esc((r || v).name)} ${dots}</div></div></div>`;
      if (r) return `${head}<p><b>${esc(r.said)}.</b>${r.hint ? `<br><span class="dim small">${esc(r.hint)}</span>` : ''}</p>
        ${end ? `<div class="tend${end.good ? ' good' : ''}"><p>${esc(end.text)}</p>${end.hint ? `<p class="dim small">${esc(end.hint)}</p>` : ''}${end.good ? `<p class="good">${ic('heart', 18)}${esc(r.name)} остаётся с фирмой, что бы ни случилось.</p>` : ''}</div>` : `<p class="dim">Продолжение этой истории дней через ${G.TALE.GAP}.</p>`}
        <div class="acts">${btn('close', 'Дальше', '', '', false, 'main')}</div>`;
      return `${head}<p>${esc(v.text)}</p><div class="topts">${v.opts.map((q, i) => `<button class="topt" data-act="talepick" data-id="${i}"${q.poor ? ' disabled' : ''}><b>${esc(q.text)}</b><span class="dim small">${esc(q.hint)}${q.poor ? ' · не хватает денег' : ''}</span></button>`).join('')}</div>
        <p class="dim small">Можно ответить позже: ${v.left <= 1 ? 'сегодня последний день' : 'дней в запасе: ' + v.left}. Чем больше участия, тем лучше кончится история.</p>`;
    },
    // Ночное дежурство: кто когда, что платят, последние ночи.
    night() {
      const v = G.dutyView(s), n = G.NIGHT, head = `<h2>${ic('moon')} Ночное дежурство</h2>`;
      if (!v.open) return `${head}<p class="dim">Ночные вызовы начнутся ${G.whenOpen(v.from, s.day)}.</p>`;
      const res = { ok: x => `<b class="good">+${usd(x.pay)}</b>`, fail: () => '<b class="bad">не вышло</b>', part: () => '<b class="bad">нет детали</b>', calm: () => '<span class="dim">тихо</span>' };
      return `${head}${art('night_duty', v.on || v.list.length ? 'strip' : '')}<p>Банкоматы и кассы ломаются и ночью. Банки, заправки и магазины звонят дежурному и платят больше, чем днём.</p>
        <h3>Кто дежурит</h3>${v.days.map(d => { const p = d.id && s.staff.find(x => x.id === d.id); return `<button class="mline dutyrow" data-act="dutynext" data-id="${d.wd}"><b class="wd">${WEEKDAYS[d.wd]}</b>${p ? X.portrait(p, 32) : ic('moon', 18)}<span class="grow">${p ? esc(p.name) : '<span class="dim">никто</span>'}${d.clash ? '<br><small class="bad">в этот день выходной, дежурства не будет</small>' : d.sleep ? '<br><small class="good">назавтра выходной, выспится</small>' : ''}</span><span class="dim">сменить</span></button>`; }).join('')}
        <div class="acts">${btn('dutyall', 'По очереди')}${v.on ? btn('dutyno', 'Никого') : ''}</div>
        <h3>Условия</h3>
        <div class="res">${ic('money', 18)}<span class="grow">Дежурному за ночь</span><b>${usd(n.WAGE)}</b></div>
        <div class="res">${ic('ticket', 18)}<span class="grow">Звонят примерно в ${n.CALL} ночей из ста, платят в ${f1(n.PAY)} раза больше</span></div>
        <div class="res">${ic('box', 18)}<span class="grow">Деталь берут со своего склада. Нет детали: клиент недоволен</span></div>
        <div class="res">${ic('zz', 18)}<span class="grow">После вызова мастер устаёт (+${n.TIRE + n.CALL_TIRE}%) и утром выходит на ${n.LATE} ч позже. После пятницы высыпается в выходные</span></div>
        ${v.list.length ? `<h3>Последние ночи</h3>${v.list.map(x => `<div class="res">${ic(x.client ? 'ticket' : 'moon', 18)}<span class="grow">${WEEKDAYS[(x.day - 1) % 5]}, ${esc(x.tech)}${x.client ? `<br><span class="dim">${esc(x.client)}: ${esc(x.fault.toLowerCase())}</span>` : ''}</span>${res[x.res](x)}</div>`).join('')}
        <p class="dim small">За эти ночи с учётом платы дежурным: ${signed(v.sum)}.${v.total ? ' Всего ночных вызовов выполнено: ' + v.total + '.' : ''}</p>` : ''}
        <div class="acts">${btn('plan', 'К графику')}</div>`;
    },
    // Чемпионат мастеров: кого отправить, неделя подготовки, три раунда, итог.
    cup() {
      const v = G.cupView(s), head = `<h2>${ic('medal')} Чемпионат мастеров</h2>`, pc = c => `<b class="${c >= 75 ? 'good' : c < 55 ? 'bad' : ''}">${c}%</b>`;
      const past = v.past.length ? `<h3>Наши выступления</h3>${v.past.slice(0, 6).map(c => `<div class="res">${ic('medal', 18)}<span class="grow">${esc(c.name)} <span class="dim">день ${c.d}</span></span><b class="${c.place <= 3 ? 'good' : ''}">место ${c.place}</b></div>`).join('')}` : '';
      if (!v.st || (v.st !== 'offer' && !v.tech)) return `${head}<p class="dim">Сейчас чемпионата нет. Приглашение приходит раз в сезон, по понедельникам.</p>${past}`;
      const odds = o => `<span class="odds">${o.map(x => `<span>${ic(x.skill, 18)}${pc(x.c)}</span>`).join('')}</span>`;
      if (v.st === 'offer') return `${head}${art('cup_hall')}<p>В субботу лучшие мастера штата чинят технику на время: банкомат, касса, связь. От каждой фирмы один человек.</p>
        <div class="res">${ic('money', 18)}<span class="grow">Призы за первые три места</span><b class="good">${G.CUP.PRIZE.map(usd).join(' · ')}</b></div>
        <h3>Кого отправим?</h3><p class="dim small">Проценты: шанс справиться с каждым заданием в ровном темпе, если поехать прямо сегодня.</p>
        ${v.list.map(c => { const p = s.staff.find(x => x.id === c.id); return `<div class="res cupman">${X.portrait(p, 32)}<span class="grow"><b>${esc(p.name)}</b><br>${odds(c.odds)}</span>${btn('cupgo', 'Отправить', c.id, '', s.cash < v.fee)}</div>`; }).join('')}
        <p class="dim small">Взнос ${usd(v.fee)}. Всю неделю мастер работает как обычно и вечерами тренируется.</p>
        <div class="acts">${btn('cupno', 'В этот раз без нас')}</div>${past}`;
      const face = `<div class="row top">${X.portrait(v.tech, 64)}<div class="grow"><b>${esc(v.tech.name)}</b>${v.st === 'prep' ? `<div class="dim">${v.left === 1 ? 'чемпионат завтра' : 'до чемпионата дней: ' + v.left}</div>${odds(v.odds)}` : `<div class="dim">усталость ${v.fatigue}% · настрой ${v.morale} · тренировок ${v.drill}</div>`}</div></div>`;
      if (v.st === 'prep') return `${head}${face}
        <h3>Задания</h3>${v.tasks.map((t, i) => `<div class="res">${ic(t.skill, 18)}<span class="grow">${t.name}</span><span class="${t.diff > 1 ? 'bad' : t.diff ? 'acc' : 'good'}">${['простое', 'среднее', 'трудное'][t.diff]}</span></div>`).join('')}
        <h3>Подготовка</h3>
        <div class="res">${ic('course', 18)}<span class="grow">Вечерние тренировки: ${v.drill}<br><span class="dim">каждая даёт +${G.CUP.DRILL}% к шансам и +${G.CUP.TIRE}% усталости</span></span>${btn('cupdrill', v.on ? 'Идут' : 'Выключены', '', '', false, v.on ? 'on' : '')}</div>
        <div class="res">${ic('zz', 18)}<span class="grow">Усталость ${v.fatigue}%<br><span class="dim">сейчас отнимает ${Math.round(v.fatigue / 4)}% от шансов</span></span>${v.tech.course ? '<span class="dim">на учёбе</span>' : btn('rest', v.tech.rest ? 'Отменить выходной' : 'Дать выходной', v.tech.id)}</div>
        <p class="dim small">В день отдыха тренировки нет. В зачёт идёт усталость на вечер пятницы.</p>${past}`;
      const table = `<div class="cuptab"><div class="ct head"><span></span><span></span>${v.tasks.map(t => `<span>${ic(t.skill, 18)}</span>`).join('')}<span>Всего</span></div>${v.table.map((r, i) => `<div class="ct${r.me ? ' me' : ''}"><span>${v.round ? i + 1 : ''}</span><span class="nm"><b>${esc(r.name)}</b><small>${esc(r.firm)}</small></span>${v.tasks.map((_, k) => `<span>${r.pts[k] == null ? '·' : r.pts[k]}</span>`).join('')}<b>${r.sum}</b></div>`).join('')}</div>`;
      const last = v.own[v.own.length - 1], did = last ? `<p class="${last.ok ? 'good' : 'bad'}">${ic(last.ok ? 'check' : 'cross', 18)}${v.tasks[v.own.length - 1].name}: ${last.ok ? 'чисто, +' + last.pts : last.pts ? 'с ошибкой, только +' + last.pts : 'риск не оправдался, 0'}</p>` : '';
      if (v.st === 'done') { const n = v.place; return `${head}${art(n === 1 ? 'cup_win' : 'cup_hall')}${did}
        <h3 class="${n <= 3 ? 'good' : ''}">${n === 1 ? 'Первое место! Кубок едет к нам' : n <= 3 ? 'Место ' + n + ', мы на пьедестале' : 'Место ' + n + ' из ' + v.table.length}</h3>
        ${v.prize ? `<div class="res">${ic('money', 18)}<span class="grow">Приз</span><b class="good">+${usd(v.prize)}</b></div><div class="res">${ic('rep', 18)}<span class="grow">Репутация</span><b class="good">+${f1(v.rep)}</b></div>` : ''}
        <div class="res">${ic('course', 18)}<span class="grow">Опыт: каждый навык</span><b class="good">+${f1(G.CUP.LEARN)}</b></div>${table}<div class="acts">${btn('close', 'Вернуться к работе', '', '', false, 'main')}</div>`; }
      const t = v.tasks[v.round], g = v.gap;
      return `${head}${v.round ? '' : art('cup_hall', 'strip')}${face}${did}
        <h3>Раунд ${v.round + 1} из ${v.tasks.length}: ${t.name.toLowerCase()}</h3>
        ${v.round ? `<p class="${g >= 0 ? 'good' : 'acc'}">${g > 0 ? 'Мы впереди на ' + g : g < 0 ? 'До лидера ' + -g : 'Идём вровень с лидером'}${v.round === v.tasks.length - 1 ? '. Это последний раунд' : ''}.</p>` : '<p>Какой взять темп?</p>'}
        <div class="cupmodes">${v.modes.map(m => `<button data-act="cupplay" data-id="${m.id}"><b>${m.name}</b><span>шанс ${pc(m.c)}</span><span class="good">+${m.pts}</span><small>ошибка: ${m.miss ? '+' + m.miss : '0'}</small></button>`).join('')}</div>${table}`;
    },
    hot() {
      const v = G.hotView(s);
      if (!v.id) return `<h2>${ic('fire')} Горячие дни</h2><p class="dim">Сейчас в городе спокойно. Раз в месяц-другой бывает наплыв: матч, распродажа, гроза. О нём предупредят за три дня.</p>`;
      const head = `<h2>${ic('fire')} ${v.title}</h2>`, when = v.wait === 1 ? 'завтра' : 'через ' + v.wait + ' дн.';
      if (v.came) return `${head}${art(v.img, 'strip')}
        <div class="bar gbar"><i style="width:${Math.round(v.ok / v.n * 100)}%"></i></div>
        <div class="res">${ic('check', 18)}<span class="grow">Сделано</span><b>${v.ok} из ${v.n}</b></div>
        <div class="res">${ic('rep', 18)}<span class="grow">Для благодарности города нужно</span><b class="${v.ok >= v.need ? 'good' : ''}">${v.need}</b></div>
        ${v.free ? `<p class="bad">${ic('warn', 18)}Без мастера: ${v.free}. Отдайте их первыми.</p>` : `<p class="good">${ic('check', 18)}Все горячие заявки розданы.</p>`}
        <div class="acts">${btn('hotgo', 'К заявкам', '', '', false, 'main')}</div>`;
      const parts = v.parts.map(x => `<div class="res">${ic(x.part, 18)}<span class="grow">${G.PARTS[x.part].name}: ${x.need}</span><b class="${x.n ? 'bad' : 'good'}">${x.n ? 'докупить ' + x.n : 'хватает'}</b></div>`).join('');
      const info = `<div class="res">${ic('cal', 18)}<span class="grow">Начало</span><b>${when}</b></div>
        <div class="res">${ic('ticket', 18)}<span class="grow">Горячих заявок</span><b>${v.n}</b></div>
        <div class="res">${ic(v.skill === G.SKILLS.atm ? 'atm' : v.skill === G.SKILLS.net ? 'net' : 'pos', 18)}<span class="grow">Чаще всего понадобится</span><b>${esc(v.skill)}</b></div>
        <div class="res">${ic('clock', 18)}<span class="grow">Работы без дороги, выездных ${v.crew}</span><b>${f1(v.hours)} ч</b></div>
        <div class="res">${ic('money', 18)}<span class="grow">За все заявки, в полтора раза больше обычного</span><b class="good">${usd(v.pay)}</b></div>`;
      if (v.take) return `${head}${art(v.img, 'strip')}${info}
        <h3>Детали под наплыв</h3>${parts || '<p class="dim">Детали не понадобятся.</p>'}
        ${v.miss ? `<div class="acts">${btn('hotbuy', 'Докупить ' + v.miss + ' за ' + usd(v.cost), '', '', s.cash < v.cost, 'main')}</div><p class="dim small">Приедут завтра утром. Счёт уже с учётом открытых заявок.</p>` : `<p class="good">${ic('check', 18)}Склад готов.</p>`}
        <p class="dim">Половина заявок ждёт только до вечера, остальные до следующего. Дайте уставшим выходной заранее и разгрузите план к этому дню.</p>`;
      return `${head}${art(v.img)}<p>${esc(v.text)} Нужна дежурная фирма.</p>${info}
        <div class="res">${ic('rep', 18)}<span class="grow">Сделали ${v.need} и больше</span><b class="good">репутация +${G.HOT.REP_OK}</b></div>
        <div class="res">${ic('fire', 18)}<span class="grow">Меньше половины</span><b class="bad">репутация −${G.HOT.REP_BAD}</b></div>
        <div class="acts">${btn('hottake', 'Взять дежурство', '', '', false, 'main')}${btn('hotno', 'Пропустить')}</div>
        <p class="dim small">За отказ ничего не будет.</p>`;
    },
    proj() {
      const v = G.projView(s), o = v.offer, pr = v.project;
      if (!o && !pr) return `<h2>${ic('wrench')} Большой заказ</h2><p class="dim">Сейчас большого заказа нет. Такие предлагают раз в несколько недель фирмам с репутацией от ${G.PROJ.MIN_REP} и хотя бы двумя мастерами.</p>`;
      const x = o || pr, sk = G.SKILLS[x.skill];
      const row = p => `<div class="res projrow${p.on ? ' on' : ''}">${X.portrait(s.staff.find(q => q.id === p.id), 32)}<span class="grow"><b>${esc(p.name)}</b><br><span class="dim">${p.course ? 'на учёбе' : `${f1(p.speed)} ч в день${p.on ? '' : p.queue ? ' · заявок: ' + p.queue : p.van ? '' : ' · без фургона'}`}</span></span>${pr ? btn('projtog', p.on ? 'Снять' : 'На заказ', p.id, '', p.course, p.on ? 'on' : '') : ''}</div>`;
      if (o) return `<h2>${ic('wrench')} Большой заказ</h2>${art('order')}
        <p><b>${esc(o.title)}.</b> ${esc(o.client)} ${esc(o.what)}</p>
        <div class="res">${ic('clock', 18)}<span class="grow">Работы на стенде</span><b>${o.hours} ч</b></div>
        <div class="res">${ic('cal', 18)}<span class="grow">Срок</span><b>${o.days} рабочих дней</b></div>
        <div class="res">${ic('money', 18)}<span class="grow">Оплата, когда сдадите</span><b class="good">${usd(o.pay)}</b></div>
        <div class="res">${ic('rep', 18)}<span class="grow">Сдали в срок</span><b class="good">репутация +${G.PROJ.REP_OK}</b></div>
        <div class="res">${ic('fire', 18)}<span class="grow">Не успели: половина за сделанное</span><b class="bad">репутация −${G.PROJ.REP_FAIL}</b></div>
        <p class="dim">Мастер на заказе по заявкам не ездит, зато фургон ему не нужен. Важен навык «${sk}». ${o.need ? `По силам: хватит ${['', 'одного мастера', 'двух мастеров', 'трёх мастеров', 'четырёх мастеров'][o.need] || 'мастеров: ' + o.need} на все ${o.days} дней.` : '<span class="bad">Всей командой за срок не успеть.</span>'}</p>
        ${v.staff.map(row).join('')}
        <div class="acts">${btn('projtake', 'Взять заказ', '', '', false, 'main')}${btn('projno', 'Отказаться')}</div>
        <p class="dim small">Предложение ждёт ещё ${o.wait} дн. За отказ ничего не будет.</p>`;
      const verdict = !v.crew ? `<p class="bad">${ic('warn', 18)}На заказе никого нет. Чтобы успеть, нужно ${f1(v.needPerDay)} ч в день.</p>`
        : v.ok ? `<p class="good">${ic('check', 18)}Делаете ${f1(v.perDay)} ч в день — закончите за ${v.eta} дн., в срок.${v.eta < v.daysLeft && v.crew > 1 ? ' Есть запас: кого-то можно вернуть на заявки.' : ''}</p>`
        : `<p class="bad">${ic('warn', 18)}Делаете ${f1(v.perDay)} ч в день, а нужно ${f1(v.needPerDay)}. Добавьте мастеров, иначе не успеть.</p>`;
      return `<h2>${ic('wrench')} Большой заказ</h2>${art('order', 'strip')}
        <p><b>${esc(pr.title)}</b> · ${esc(pr.client)} · ${usd(pr.pay)}</p>
        <div class="bar gbar"><i style="width:${v.pct}%"></i></div>
        <div class="res">${ic('clock', 18)}<span class="grow">Сделано</span><b>${f1(v.done)} из ${pr.hours} ч</b></div>
        <div class="res">${ic('cal', 18)}<span class="grow">Осталось дней, считая сегодня</span><b class="${v.daysLeft <= 2 ? 'bad' : ''}">${v.daysLeft}</b></div>
        ${verdict}
        <p class="dim">Кто работает на стенде (важен навык «${sk}»). Мастер на заказе по заявкам не ездит, фургон ему не нужен.</p>
        ${v.staff.map(row).join('')}
        <div class="acts">${btn('close', 'Готово', '', '', false, 'main')}</div>`;
    },
    perk(o) {
      const v = G.perkView(s, o.id), p = s.staff.find(x => x.id === o.id);
      if (!v) return `<h2>${ic('medal')} Специализация</h2><p class="dim">Выбор уже сделан.</p>`;
      return `<div class="row top">${X.portrait(p, 64)}<div class="grow"><h2>${esc(v.name)}</h2><div class="line">${ic(v.skill, 18)}${v.skillName}: <b>${v.level}</b> — мастер стал специалистом</div></div></div>
        <p>Выберите одно умение — <b>навсегда</b>. Специалист стоит дороже: зарплата ${usd(v.salary)} → <b>${usd(v.raise)}</b> в неделю.</p>
        ${v.opts.map(x => `<div class="card bossc"><div class="row">${ic(x.ic, 36)}<div class="grow"><b>${x.name}</b><div class="good">＋ ${x.text}</div></div></div><div class="acts">${btn('perkpick', 'Выбрать', v.id, x.id)}</div></div>`).join('')}
        <p class="dim small">Можно отложить: закройте окно, кнопка останется в карточке мастера.</p>`;
    },
    lead() {
      const o = G.leadView(s).offer;
      if (!o) return `<h2>${ic('heart')} Новый клиент</h2><p class="dim">Сейчас никто не просится. Новые клиенты приходят сами, когда репутация дорастает до их планки.</p>`;
      const dev = o.dev === 'ATM' ? 'банкоматы' : o.dev === 'POS' ? 'POS-терминалы' : 'банкоматы и POS';
      return `<h2>${ic('heart')} Новый клиент</h2>${art('lead')}
        <p>${o.back ? `В <b>${esc(o.name)}</b> помнят, как вы их подвели, но готовы попробовать ещё раз — на условиях жёстче.` : `В <b>${esc(o.name)}</b> слышали о вас хорошее и просят взять их технику на обслуживание.`}</p>
        <div class="res">${ic('map', 18)}<span class="grow">Где</span><b>${esc(o.zoneName)}, дорога около ${f1(o.miles / 30 + 0.25)} ч</b></div>
        <div class="res">${ic('wrench', 18)}<span class="grow">Техника</span><b>${dev}</b></div>
        <div class="res">${ic('ticket', 18)}<span class="grow">Заявок прибавится</span><b class="good">около ${o.perWeek} в неделю</b></div>
        <div class="res">${ic('heart', 18)}<span class="grow">Доверие с первого дня</span><b>${o.trust}</b></div>
        <div class="line acc probe">${ic('clock', 18)}Первые ${o.probe} дней присматривается: срок заявок на день короче${o.payPct ? ', платит на ' + o.payPct + '% больше' : ', надбавки в этот раз нет'}. Просрочите его заявку — уйдёт совсем, репутация −${o.repLost}.</div>
        ${o.tight ? `<div class="line acc">${ic('warn', 18)}С ним выйдет около ${f1(o.after)} заявок в день, а ${o.crew === 1 ? 'ваш один выездной мастер закрывает' : 'ваши выездные мастера (' + o.crew + ') закрывают'} примерно ${o.can}. Не успеете — просрочки ударят по репутации. Сначала наймите людей или откажите.</div>` : `<div class="line good">${ic('check', 18)}Команда потянет: выйдет около ${f1(o.after)} заявок в день, выездных мастеров ${o.crew}.</div>`}
        ${o.far ? `<p class="dim">Дорога дальняя: удобно тому, кто уже едет в район «${esc(o.zoneName)}».</p>` : ''}
        <div class="acts">${btn('leadtake', 'Взять клиента', '', '', false, 'main')}${btn('leadno', 'Отказать')}</div>
        <p class="dim small">Ждёт ответа ещё ${o.wait} дн. За отказ ничего не будет: спросит снова через ${o.again} рабочих дней.</p>`;
    },
    rival() {
      const v = G.rivalView(s);
      if (!v.active) return `<h2>${ic('rival')} Конкурент</h2><p class="dim">Сейчас «${v.name}» в ваши районы не лезет.</p>`;
      return `<h2>${ic('rival')} Конкурент: ${v.zoneName}</h2>${art('rival', v.def ? 'strip' : '')}
        <p>Фирма «${v.name}» ещё <b>${v.left} дн.</b> переманивает клиентов района.</p>
        ${v.def ? `<p class="good">${ic('check', 18)}Ваш ответ: <b>${v.defTitle.toLowerCase()}</b>. Клиенты остаются с вами.</p>`
          : `<p class="dim">Без ответа: доверие каждого клиента района −${v.drop} в день, кроме тех, кому сегодня сделали заявку. Около ${v.steal}% звонков района уходит сопернику.${v.lost ? ` Уже потеряно доверия: <b class="bad">${v.lost}</b>.` : ''}</p>
          ${v.options.map(o => `<div class="card bossc"><div class="row">${ic(o.ic, 36)}<div class="grow"><b>${o.title}</b><div class="dim">${o.text}</div></div></div><div class="acts">${o.block ? `<span class="dim">${o.block}</span>` : btn('rivaldo', o.cost ? 'Заплатить ' + usd(o.cost) : 'Дать скидку', o.id)}</div></div>`).join('')}
          <p class="dim small">Можно и не отвечать: делайте заявки района в срок, шлите мастеров на осмотры, заезжайте к клиентам сами.</p>`}
        <h3>Клиенты района</h3>
        ${v.clients.map(c => `<div class="res">${ic(c.away ? 'cross' : c.loyal ? 'heart' : 'pin', 18)}<span class="grow">${esc(c.name)}</span><b class="${c.away || c.low ? 'bad' : c.loyal ? 'good' : ''}">${c.away ? 'ушёл' : 'доверие ' + c.t}</b></div>`).join('')}
        ${v.lost ? '' : `<p class="dim small">Не потеряете доверия до конца недели — репутация +${G.RIVAL.REP}.</p>`}`;
    },
    awards() {
      const v = G.awardView(s), num = (a, x) => a.money ? usd(x) : x;
      return `<h2>${ic('medal')} Награды: ${v.got} из ${v.all}</h2>
        ${v.list.map(a => `<div class="res aw${a.day ? '' : ' off'}">${ic('medal', 18)}<span class="grow"><b>${esc(a.name)}</b><br><span class="dim">${esc(a.text)}</span></span>${a.day ? `<span class="good small nowrap">${ic('check', 18)}нед. ${Math.ceil(a.day / 5)}</span>` : `<span class="dim small nowrap">${a.need > 1 ? num(a, a.n) + ' из ' + num(a, a.need) : 'ещё нет'}</span>`}</div>`).join('')}`;
    },
    goal() {
      const v = G.goalView(s), g = v.goal;
      const head = `<h2>${ic('medal')} Цель на месяц</h2>`;
      if (v.offer) return `${head}<p class="dim">Выберите одну из трёх на ближайшие четыре недели. За выполненную — награда, за невыполненную штрафа нет.</p>
        ${v.offer.map(o => `<div class="card bossc goalc"><div class="row">${ic(o.ic, 36)}<div class="grow"><b>${esc(o.title)}</b><div class="dim">${esc(o.hint)}</div><div class="good">${ic('medal', 18)}Награда: ${esc(o.reward)}</div></div></div>
          <div class="acts">${btn('goalpick', 'Выбрать', o.id)}</div></div>`).join('')}`;
      if (g) return `${head}<div class="row">${ic(g.ic, 36)}<div class="grow"><b>${esc(g.title)}</b><div class="dim">${esc(g.hint)}</div></div></div>
        <div class="bar gbar"><i style="width:${g.pct}%"></i></div>
        <div class="res">${ic('check', 18)}<span class="grow">${g.row ? 'Подряд сейчас' : 'Сделано'}</span><b>${goalNum(g)}</b></div>
        <div class="res">${ic('cal', 18)}<span class="grow">Осталось рабочих дней, считая сегодня</span><b class="${g.left <= 3 ? 'acc' : ''}">${g.left}</b></div>
        <div class="res">${ic('medal', 18)}<span class="grow">Награда: ${esc(g.reward)}</span></div>
        <p class="dim">Не успеете — штрафа нет, на следующий день предложат новые цели.</p>
        <div class="acts">${btn('close', 'Понятно', '', '', false, 'main')}</div>`;
      return `${head}<p>${s.day < v.from ? 'Первые недели фирма просто встаёт на ноги. С третьей недели каждый месяц можно выбирать одну цель из трёх — за неё дают награду.' : 'Цель этого месяца закрыта.'}</p>
        <div class="res">${ic('cal', 18)}<span class="grow">Новые цели предложат через</span><b>${v.wait} дн.</b></div>
        ${v.done ? `<div class="res">${ic('medal', 18)}<span class="grow">Выполнено целей</span><b class="good">${v.done}</b></div>` : ''}
        <div class="acts">${btn('close', 'Понятно', '', '', false, 'main')}</div>`;
    },
    boss() {
      // Сверху то, что можно сделать сейчас; остальное — одной строкой с причинами.
      const all = G.bossOptions(s), can = o => !o.block || o.id === 'bench' && s.day >= G.BENCH.FROM, opts = all.filter(can), off = all.filter(o => !can(o)), cap = t => esc(t[0].toUpperCase() + t.slice(1));
      return `<h2>${ic('rep')} Личное дело начальника</h2>
        <p class="dim">${s.boss ? 'На сегодня выбрано: ' + esc(s.boss.title.toLowerCase()) + '. Завтра выберете снова.' : 'У вас тоже один рабочий день. На что его потратить? Можно и ни на что.'}</p>
        ${G.diagView(s) ? `<div class="acts">${btn('diag', G.diagView(s).done ? 'Посмотреть диагноз' : 'К диагностике', '', '', false, 'main')}</div>` : ''}
        ${G.talkView(s) ? `<div class="acts">${btn('talk', G.talkView(s).done ? 'Вспомнить разговор' : 'К разговору', '', '', false, 'main')}</div>` : ''}
        ${opts.map(o => `<div class="card bossc${o.block ? ' off' : ''}"><div class="row">${ic(o.ic, 36)}<div class="grow"><b>${esc(o.title)}</b>${o.cost ? ` <span class="acc nowrap">${usd(o.cost)}</span>` : ''}<div class="dim">${esc(o.text)}</div></div></div>
          ${o.id === 'bench' && s.day >= G.BENCH.FROM && (o.block || s.bench) ? (o.block ? `<div class="dim blk">${esc(o.block[0].toUpperCase() + o.block.slice(1))}</div>` : '') + `<div class="acts">${btn('bench', !s.bench ? 'Лоты недели' : o.block ? 'Посмотреть верстак' : 'К верстаку')}</div>`
            : o.block ? `<div class="dim blk">${esc(o.block[0].toUpperCase() + o.block.slice(1))}</div>`
            : o.targets ? `<select data-boss="${o.id}"><option value="">${o.pick || (o.id === 'delay' ? '— какую заявку —' : '— с кем —')}</option>${o.targets.map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select>`
            : `<div class="acts">${btn('bossdo', 'Выбрать', o.id)}</div>`}</div>`).join('')}
        ${off.length ? `<details class="hsec bossoff"><summary>${ic('clock', 18)}<b>${s.boss ? 'Другие дела' : 'Сейчас нельзя'}</b><span class="dim">${off.length}</span></summary>${off.map(o => `<div class="res">${ic(o.ic, 18)}<span class="grow">${esc(o.title)}<br><span class="dim">${cap(o.block)}</span></span></div>`).join('')}</details>` : ''}`;
    },
    talk() {
      const v = G.talkView(s);
      if (!v) return `<h2>${ic('person')} Разговор</h2><p class="dim">Говорить уже не о чем.</p><div class="acts">${btn('close', 'Понятно', '', '', false, 'main')}</div>`;
      const title = { delay: 'Торг за отсрочку', visit: 'В гостях у клиента', talk: 'Разговор по душам' }[v.id], cls = n => n > 0 ? 'good' : n < 0 ? 'bad' : 'dim';
      const head = `${v.art && (v.done || !v.said.length) ? art(v.art, 'strip') : ''}<h2>${ic(v.id === 'delay' ? 'clock' : 'heart')} ${title}</h2>
        <div class="row">${v.tech ? X.portrait(v.tech, 48) : ''}<div class="grow"><b>${esc(v.tech ? v.tech.name : v.client)}</b><div class="${v.type ? 'acc' : 'dim'}">${v.type ? 'Характер: ' + v.type : 'Характер пока неизвестен'}</div></div></div>`;
      const said = `<div class="say">${esc(v.cue)}</div>` + v.said.map(x => `<div class="say me">${esc(x.name)}</div><div class="say ${cls(x.v)}">${ic(x.v > 0 ? 'check' : x.v < 0 ? 'cross' : 'clock', 18)}<span>${esc(x.text)}</span></div>`).join('');
      const pips = `<div class="pips">${[1, 2, 3, 4].map(i => `<i class="${v.score >= i ? 'on' : ''}"></i>`).join('')}<span class="${cls(v.score)}">${v.score < 0 ? 'разговор не клеится' : v.score >= 4 ? 'полное взаимопонимание' : v.score >= 2 ? 'разговор ладится' : 'пока прохладно'}</span></div>`;
      if (v.done) return `${head}<div class="talk">${said}</div>${pips}
        <p class="${{ great: 'good', good: 'good', base: 'dim', bad: 'bad' }[v.tier]}"><b>${{ great: 'Лучше не бывает', good: 'Хороший разговор', base: 'Ничего не изменилось', bad: 'Разговор не удался' }[v.tier]}:</b> ${v.gain}.</p>
        ${v.fresh ? `<p class="dim small">${ic('info', 18)} Теперь вы знаете характер: ${v.type}. В следующий раз это поможет.</p>` : ''}
        <div class="acts">${btn('close', 'Дальше', '', '', false, 'main')}</div>`;
      return `${head}<div class="talk">${said}</div>${pips}
        <p class="dim small">${v.said.length ? 'Реплик осталось: ' + v.turns + '.' : 'Договорённость уже действует, три реплики могут её улучшить или испортить. Вслушайтесь: первые слова выдают характер и то, чем занята голова сегодня.'} Две отметки — ${v.gains.good}; четыре — ${v.gains.great}.</p>
        <div class="says">${v.args.map(a => btn('tsay', ic(a.ic, 18) + '<span>' + esc(a.name) + '</span>', a.id)).join('')}</div>
        ${v.said.length ? `<div class="acts">${btn('tend', 'Закончить: ' + v.gain, '', '', false, 'wide')}</div>` : ''}`;
    },
    // Летопись: четыре графика, выбранная неделя, характер фирмы, рекорды и важные дни.
    book() {
      const v = G.bookView(s), k = (sheet && sheet.id) || 'cash', C = BOOKS.find(x => x[0] === k), all = !!(sheet && sheet.all);
      const pts = v.weeks.filter(w => w[k] != null), i = pts.length ? Math.min(pts.length - 1, sheet && sheet.w != null ? sheet.w : pts.length - 1) : -1, w = pts[i];
      const ev = v.events.filter(e => all || e.big), by = []; for (let j = ev.length; j--;) { const e = ev[j], n = Math.ceil(e.d / 5); let g = by[by.length - 1]; if (!g || g.n !== n) by.push(g = { n, rows: [] }); g.rows.push(e); }
      const num = x => k === 'cash' ? usd(x) : x;
      return `<h2>${ic('book')} Летопись фирмы</h2>
        <p class="dim">«${esc(s.company)}»: неделя ${v.age}, выполнено заявок ${v.done}, заработано на них ${usd(v.earned)}.</p>
        <div class="bktabs" role="tablist">${BOOKS.map(x => `<button data-act="bookk" data-id="${x[0]}" role="tab" aria-selected="${x[0] === k}" class="${x[0] === k ? 'on' : ''}">${x[1]}</button>`).join('')}</div>
        ${pts.length < 2 ? '<p class="dim">График появится после второй пятницы.</p>' : `${bookChart(pts, k, i, v.events)}
        <div class="bkw"><button data-act="bookw" data-id="${i - 1}" aria-label="Неделя раньше"${i ? '' : ' disabled'}>‹</button><div class="grow"><b>Неделя ${w.n}: ${num(w[k])}</b><div class="dim small">${w.net == null ? 'Подробностей по этой неделе нет: летопись началась позже.' : `итог ${signed(w.net)} · сделано ${w.done}${w.bad ? ' · сбоев ' + w.bad : ''}`}</div></div><button data-act="bookw" data-id="${i + 1}" aria-label="Неделя позже"${i < pts.length - 1 ? '' : ' disabled'}>›</button></div>`}
        ${v.traits.length ? `<h3>Какая это фирма</h3><div class="bktr">${v.traits.map(x => `<div class="${x.good ? 'good' : 'bad'}">${ic(x.ic, 18)}<span><b>${x.name}</b><br><span class="dim small">${x.text}</span></span></div>`).join('')}</div>` : ''}
        ${v.rec.length ? `<h3>Рекорды</h3>${v.rec.map(r => `<div class="res">${ic(r.ic, 18)}<span class="grow">${r.name}<br><span class="dim small">${esc(r.text)}</span></span><b class="${r.n < 0 ? 'bad' : ''}">${r.money ? usd(r.n) : r.n}</b></div>`).join('')}` : ''}
        <h3>Важные дни</h3>
        ${by.length ? by.map(g => `<div class="bkd"><div class="dim small">Неделя ${g.n}</div>${g.rows.map(e => `<div class="lrow ${e.k || ''}">${ic(e.ic, 18)}<span>${esc(e.t)}</span></div>`).join('')}</div>`).join('') : `<p class="dim">${all ? 'Пока ничего не случилось.' : 'Крупных событий ещё не было.'}</p>`}
        <div class="acts">${v.events.length > v.events.filter(e => e.big).length ? btn('bookall', all ? 'Только главное' : 'Показать всё: ' + v.events.length) : ''}${btn('copybook', 'Скопировать итоги')}${btn('close', 'Закрыть', '', '', false, 'main')}</div>`;
    },
    sprint() {
      const v = G.sprintView(s);
      if (!v) return `<h2>${ic('medal')} Вызов недели</h2><p class="dim">Эта партия без счёта.</p>`;
      const b = bests()[v.key] || 0, f = x => x.toLocaleString('ru-RU');
      return `<h2>${ic('medal')} Вызов недели</h2>
        <p class="dim">${weekName(v.key || weekKey())}. Город, люди и заявки у всех одни и те же. ${v.end ? 'Время вышло.' : `Осталось рабочих дней: <b class="acc">${v.left}</b> из ${G.SPRINT.DAYS}.`}</p>
        ${v.rows.map(r => `<div class="res">${ic(r.ic, 18)}<span class="grow">${r.name}: ${r.money ? usd(r.n) : r.n}</span><b class="${r.pts < 0 ? 'bad' : ''}">${r.pts < 0 ? '−' : ''}${f(Math.abs(r.pts))}</b></div>`).join('')}
        <div class="res"><span class="grow"><b>Очки сейчас</b></span><b class="good">${f(v.score)}</b></div>
        <p>Звание: <b class="acc">${v.rank}</b>${v.next ? `. До звания «${v.next.name}» — ${f(v.next.need - v.score)}` : ''}.</p>
        ${b ? `<p class="dim">Ваш рекорд этой недели: ${f(b)}.</p>` : ''}
        <p class="dim small">Репутация — по ${G.SPRINT.REP} очков за единицу, постоянный клиент — ${f(G.SPRINT.LOYAL)}, заявка — ${G.SPRINT.DONE}. Своя фирма сохранена отдельно, к ней можно вернуться в разделе «Фирма».</p>
        <div class="acts">${btn('close', 'Понятно', '', '', false, 'main')}</div>`;
    },
    bench() {
      const v = G.benchView(s), R = !v && sheet && sheet.res ? s.benchRes : null, close = main => btn('close', main ? 'Дальше' : 'Закрыть', '', '', false, main ? 'main' : '');
      if (R) return `<h2>${ic(devIc(R.dev))} ${R.gift ? 'Подарок с верстака' : R.ok ? 'Продано' : 'Вернули'}</h2>
        <p class="${R.ok ? 'good' : 'bad'}"><b>${R.gift ? esc(R.gift) + ': доверие +' + G.BENCH.GIFT : R.ok ? 'Аппарат работает как новый' : 'У покупателя аппарат не заработал'}.</b> ${R.ok ? '' : 'Почти все деньги пришлось вернуть, репутация −' + G.BENCH.REP + '. Неисправным оставалось: ' + R.left.join(', ').toLowerCase() + '.'}</p>
        ${R.gift ? '' : `<div class="res">${ic('money', 18)}<span class="grow">Получено</span><b>${usd(R.got)}</b></div>`}
        <div class="res">${ic('box', 18)}<span class="grow">Покупка и узлы</span><b>−${usd(R.spent)}</b></div>
        ${R.gift ? '' : `<div class="res">${ic('check', 18)}<span class="grow">Итого</span><b class="${R.net < 0 ? 'bad' : 'good'}">${signed(R.net)}</b></div>`}
        <div class="acts">${close(true)}</div>`;
      if (!v) {
        const lots = G.benchLots(s);
        return `<h2>${ic('wrench')} Верстак</h2>
          <p class="dim">Купите сломанный аппарат, найдите неисправные узлы, замените их и продайте. Один лот в неделю. Работа у верстака занимает ваше личное дело: ${s.upgrades.lab ? G.BENCH.LAB_MIN : G.BENCH.MIN} минут за день.</p>
          ${lots.length ? lots.map(l => { const K = G.BENCH.KINDS[l.i], why = G.benchBlock(s, K), poor = s.cash < l.buy;
            return `<div class="card bossc${why ? ' off' : ''}"><div class="row">${ic(devIc(K.dev), 36)}<div class="grow"><b>${K.name}</b>: ${l.sign}<div class="dim">${l.from}. ${K.text}</div><div class="good">Исправный стоит ${usd(l.price)}</div></div></div>
              ${why ? `<div class="dim blk">${why[0].toUpperCase() + why.slice(1)}</div>` : `<div class="acts">${btn('lotbuy', poor ? 'Не хватает: ' + usd(l.buy) : 'Купить за ' + usd(l.buy), l.i, '', poor)}</div>`}</div>`; }).join('')
            : '<p>Первые лоты появятся на второй неделе.</p>'}
          ${s.upgrades.lab ? '' : `<p class="dim small">${ic('lab', 18)} Ремонтный стенд откроет банкоматы${s.desk && !s.sprint ? ' и киоски очереди' : ''}, добавит ${G.BENCH.LAB_MIN - G.BENCH.MIN} минут и удешевит узлы на 35%.</p>`}`;
      }
      const N = v.nodes, hot = N.filter(x => x.hot).length, sel = sheet.sel == null ? -1 : sheet.sel, S = N[sel];
      const list = N.map((x, i) => {
        const tag = x.swap === 1 ? '<span class="good">заменён, был неисправен</span>' : x.swap === -1 ? '<span class="dim">заменён зря</span>' : x.swap === 0 ? '<span class="good">новый, меняли до вас</span>'
          : x.out ? '<span class="good">исправен</span>' : x.hot ? `<span class="acc">${ic('help', 18)}${hot === 1 ? 'виноват он' : 'под подозрением'}</span>` : '';
        return `<button class="dn ${x.out ? 'fix' : ''} ${i === sel ? 'sel' : ''}" data-act="dsel" data-id="${i}"><span class="grow">${esc(x.name)}</span>${tag}</button>`
          + (i < N.length - 1 || x.say ? `<div class="dw${x.seen > 0 ? ' ok' : x.seen < 0 ? ' no' : ''}">${x.say ? ic(x.seen > 0 ? 'check' : 'cross', 18) + esc(x.say) : ''}</div>` : '');
      }).join('');
      const L = v.last == null ? null : N[v.last], can = !!s.boss || s.over;
      const tip = v.sure ? 'Последний замер прошёл: аппарат исправен целиком.' : L ? (L.swap === 1 ? `«${L.name}» и правда был неисправен. Проверьте, нет ли обрыва дальше.` : `«${L.name}» был исправен: деньги потрачены зря.`)
        : `Замер после узла покажет: «${v.ok}» или «${v.no}». Он обрывается на первом неисправном узле, поэтому после замены мерьте дальше. ${v.kind.text}`;
      const bar = v.sure ? '' : !v.on ? `<div class="acts">${can ? '' : btn('benchgo', 'Встать к верстаку на сегодня', '', '', false, 'main')}</div>${can ? '<div class="dim">Личное дело на сегодня уже выбрано. Аппарат подождёт до завтра.</div>' : ''}`
        : S ? `<div class="acts">${btn('bprobe', S.can ? 'Замер · ' + S.min + ' мин' : S.seen ? 'Уже замерено' : S.out && !S.can && S.min <= v.left ? 'Замер не поможет' : S.min > v.left ? 'Нет времени: ' + S.min + ' мин' : 'Замер не поможет', sel, '', !S.can)}${btn('bswap', S.out ? 'Менять незачем' : v.left < G.BENCH.SWAP ? 'Нет времени' : 'Заменить · ' + usd(S.cost), sel, '', !S.canSwap, 'main')}</div>`
        : '<div class="dim">Коснитесь узла: его можно замерить или заменить.</div>';
      return `<h2>${ic(devIc(v.kind.dev))} ${v.kind.name}</h2>
        <div class="row"><div class="grow"><b>${v.sign[0].toUpperCase() + v.sign.slice(1)}</b><div class="dim">${v.from}</div></div>${v.on ? `<span class="nowrap dleft">${ic('clock', 18)}<b>${v.left}</b> мин</span>` : ''}</div>
        <p class="${v.sure || L && L.swap === 1 ? 'good' : L ? 'bad' : 'dim'}">${tip}</p>
        <div class="dchain">${list}</div>
        <div class="acts">${btn('benchout', 'Продать за ' + usd(v.price), 'sell', '', false, v.sure ? 'main' : '')}${v.sure && v.poor ? btn('benchout', 'Подарить: ' + esc(v.poor) + ', доверие +' + G.BENCH.GIFT, 'gift') : ''}</div>
        <p class="dim small">Вложено ${usd(v.spent)}. ${v.sure ? '' : `Проверен не до конца: если внутри остался неисправный узел, выручите только ${usd(v.risk)} и потеряете репутацию.`}</p>
        ${v.sure ? '' : `<div class="dbar">${bar}${v.on ? `<div class="dim small">Замена узла занимает ${G.BENCH.SWAP} минут. Не успеете сегодня — продолжите в другой день.</div>` : ''}</div>`}`;
    },
    diag() {
      const v = G.diagView(s);
      if (!v) return `<h2>${ic('wrench')} Диагностика</h2><p class="dim">Заявка уже не у этого мастера: диагноз ставить некому.</p><div class="acts">${btn('close', 'Понятно', '', '', false, 'main')}</div>`;
      const t = v.ticket, sel = v.done ? -1 : v.sure ? v.nodes.findIndex(x => !x.out) : sheet.sel == null ? -1 : sheet.sel, S = v.nodes[sel];
      const list = v.nodes.map((x, i) => {
        const cls = v.done ? (i === v.bad ? 'bust' : i === v.pick ? 'miss' : 'out') : x.out ? 'out' : i === sel ? 'sel' : '';
        const tag = v.done ? (i === v.bad ? '<b class="bad">виноват он</b>' : i === v.pick ? '<span class="dim">исправен</span>' : '')
          : x.out ? '<span class="good">исправен</span>' : x.hint ? `<span class="acc">${ic('help', 18)}под подозрением</span>` : '';
        return `<button class="dn ${cls}" data-act="dsel" data-id="${i}"${v.done || x.out ? ' disabled' : ''}><span class="grow">${esc(x.name)}</span>${tag}</button>`
          + (i < v.nodes.length - 1 || x.say ? `<div class="dw${x.seen > 0 ? ' ok' : x.seen < 0 ? ' no' : ''}">${x.say ? ic(x.seen > 0 ? 'check' : 'cross', 18) + esc(x.say) : ''}</div>` : '');
      }).join('');
      const head = `<h2>${ic('wrench')} Диагностика</h2><div class="row">${X.portrait(v.tech, 32)}<div class="grow"><b>${esc(t.client)}</b><div class="dim">${esc(t.fault)}</div></div>${v.done ? '' : `<span class="nowrap dleft">${ic('clock', 18)}<b>${v.left}</b> мин</span>`}</div>`;
      if (v.done) return `${head}
        <p class="${v.done > 0 ? 'good' : 'bad'}"><b>${v.done > 0 ? 'Диагноз верный!' : 'Мимо: виноват другой узел.'}</b> ${v.done > 0 ? 'Шанс починить с первого раза' : 'Время ушло зря, ваша помощь на этой заявке не считается. Шанс'}: ${v.done > 0 ? v.pct.ok : v.pct.bad}%${v.done > 0 && v.pct.ok > v.pct.skip ? ` вместо ${v.pct.skip}%` : ''}.${v.done > 0 && v.quick ? ' Работа на четверть короче: искать уже не надо.' : ''}</p>
        <div class="dchain">${list}</div><div class="acts">${btn('close', 'Дальше', '', '', false, 'main')}</div>`;
      return `${head}
        <p class="dim">Цепочка идёт сверху вниз и обрывается на одном узле. Замер после узла покажет: «${v.ok}» или «${v.no}». Мастер подозревает отмеченное и бывает прав в ${v.trust}% случаев.</p>
        <div class="dchain">${list}</div>
        <div class="dbar">${S ? `<div class="acts">${v.sure ? '' : btn('dprobe', S.can ? 'Замер · ' + S.min + ' мин' : S.seen ? 'Уже замерено' : S.min > v.left ? 'Нет времени: ' + S.min + ' мин' : 'Замер не поможет', sel, '', !S.can)}${btn('dname', 'Виноват он', sel, '', false, 'main')}</div>` : '<div class="dim">Коснитесь узла: его можно замерить или назвать виновным.</div>'}
          <div class="dim small">Верно — шанс ${v.pct.ok}%${v.quick ? ' и работа на четверть короче' : ''}, ошибётесь — ${v.pct.bad}%, без диагноза — ${v.pct.skip}%</div></div>`;
    },
    nopart() {
      const w = G.partWarning(s);
      if (!w) return `<h2>${ic('check')} Детали на месте</h2><p class="dim">Все назначенные заявки обеспечены.</p><div class="acts">${btn('partgo', 'Начать день', '', '', false, 'main')}</div>`;
      const poor = s.cash < w.cost;
      return `<h2 class="acc">${ic('box')} Нет детали</h2>
        <p>Без детали мастер на эту заявку не выедет${w.tickets.some(t => t.hot) ? ', а срок у неё сегодня' : ''}. Обычный заказ приедет только завтра, курьер привезёт сейчас, но в ${String(G.RULES.RUSH).replace('.', ',')} раза дороже.</p>
        ${w.tickets.map(t => { const p = s.staff.find(x => x.id === t.tech); return `<div class="res">${ic(t.part, 18)}${p ? X.portrait(p, 32) : ''}<span class="grow"><b>${esc(t.client)}</b><br><span class="${t.hot ? 'bad' : 'dim'}">${G.PARTS[t.part].name}${t.hot ? ' · срок сегодня' : ''}</span></span></div>`; }).join('')}
        <div class="acts">${btn('rushrun', 'Курьер ' + usd(w.cost) + ' и начать', '', '', poor, 'main')}${btn('go', 'Вернуться к плану', 'tickets')}${btn('partgo', 'Начать всё равно')}</div>${poor ? '<p class="dim">На курьера не хватает денег.</p>' : ''}
        ${w.parts.some(x => !(s.min[x.part] > 0)) ? `<p class="dim small">Чтобы не повторялось: пусть склад сам держит по штуке таких деталей и дозаказывает их каждый вечер.</p><div class="acts">${btn('keepmiss', 'Держать запас')}${btn('go', 'На склад', 'store')}</div>` : `<p class="dim small">Склад держит запас этих деталей и дозакажет вечером. На сегодня — курьер или без детали. ${btn('go', 'На склад', 'store')}</p>`}`;
    },
    short() {
      const w = G.partShort(s);
      if (!w) return `<h2>${ic('check')} Детали заказаны</h2><div class="acts">${btn('partgo', 'Начать день', '', '', false, 'main')}</div>`;
      return `<h2 class="acc">${ic('box')} Не хватает деталей</h2>
        <p>Без них заявки останутся стоять. Обычный заказ приедет завтра утром${w.hot ? ', а где срок сегодня, успеет только курьер — он в ' + String(G.RULES.RUSH).replace('.', ',') + ' раза дороже' : ''}.</p>
        ${w.list.map(x => `<div class="res">${ic(x.part, 18)}<span class="grow"><b>${G.PARTS[x.part].name}: ${x.hotN + x.rest} шт.</b><br><span class="${x.hotN ? 'bad' : 'dim'}">${x.hotN ? 'срок сегодня: ' + x.hotN : 'успеет к сроку'}</span></span></div>`).join('')}
        <div class="acts">${w.rest ? btn('shortrun', 'Заказать ' + w.rest + ' шт. за ' + usd(w.costRest) + ' и начать', 'rest', '', s.cash < w.costRest, 'main') : ''}${w.hot ? btn('shortrun', (w.rest ? 'Всё, срочное курьером, ' : 'Курьером, ') + usd(w.costAll) + ': раздать и начать', 'all', '', s.cash < w.costAll, w.rest ? '' : 'main') : ''}${btn('partgo', 'Начать без заказа')}${btn('go', 'На склад', 'store')}</div>${s.cash < (w.rest ? w.costRest : w.costAll) ? '<p class="dim">Не хватает денег на заказ.</p>' : ''}`;
    },
    idle(o) {
      const w = o.w, ppl = w.techs.map(id => s.staff.find(p => p.id === id)).filter(Boolean);
      return `<h2 class="acc">${ic('warn')} Свободные руки</h2>
        <p>${ppl.length === 1 ? 'Мастер простоит' : 'Мастера простоят'} полдня и больше, а ${w.tickets.length === 1 ? 'есть заявка' : 'есть заявки (' + w.tickets.length + ')'} по силам. Простой стоит денег: зарплата идёт. Если заявок не хватает, отправьте мастера на осмотр к клиенту — выбирается в его карточке.</p>
        ${ppl.map(p => `<div class="res">${X.portrait(p, 32)}<span class="grow"><b>${esc(p.name)}</b><br><span class="dim">${p.queue.length ? 'заявок: ' + p.queue.length : 'без заявок'}</span></span></div>`).join('')}
        <div class="acts">${btn('go', 'Вернуться к плану', 'tickets', '', false, 'main')}${btn('autorun', 'Раздать и начать')}${btn('forceday', 'Начать всё равно')}</div>`;
    },
    info(o) {
      const row = (i, text, val, cls) => `<div class="res">${ic(i, 18)}<span class="grow">${text}</span>${val != null ? `<b class="${cls || ''}">${val}</b>` : ''}</div>`;
      if (o.id === 'cash') {
        const c = G.cashInfo(s);
        return `<h2>${ic('money')} Деньги</h2>
          <p>На счету <b class="${c.cash < 0 ? 'bad' : 'good'}">${usd(c.cash)}</b>. В минус уйти можно, но не глубже <b>${usd(c.limit)}</b>: ниже банк закрывает счета — это банкротство.</p>
          ${c.cash < 0 ? `<p class="bad">${ic('warn', 18)}До предела осталось ${usd(c.room)}.</p>` : `<p class="dim">Запас до предела: ${usd(c.room)}.</p>`}
          <h3>${ic('cal', 18)}${c.daysToPay ? 'Пятница через ' + c.daysToPay + ' дн.' : 'Сегодня пятница'}: выплаты</h3>
          ${row('person', 'Зарплаты', '−' + usd(c.salaries))}${row('firm', 'Аренда', '−' + usd(c.rent))}${row('van', 'Фургоны, ' + s.vans + ' × ' + usd(G.RULES.VAN_WEEKLY), '−' + usd(c.vans))}
          ${c.upgrades ? row('lab', 'Улучшения', '−' + usd(c.upgrades)) : ''}${c.interest ? row('loan', 'Проценты по кредиту ' + usd(c.loan), '−' + usd(c.interest)) : ''}
          ${c.contracts ? row('ticket', 'Контракты платят', '+' + usd(c.contracts), 'good') : ''}
          ${row(c.enough ? 'check' : 'warn', c.enough ? 'После выплат останется' : 'Не хватает: после выплат будет', usd(c.after), c.enough ? 'good' : 'bad')}
          ${(a => a.n ? row('clock', 'До пятницы по плану успеют заявок: ' + a.n, 'около +' + usd(a.plan), 'good') : '')(G.payAhead(s))}
          <p class="dim">Ещё деньги уходят на детали, бензин и штрафы по контрактам (${usd(c.fine)} за просрочку). Цель — ${usd(c.winCash)} без учёта долга, сейчас ${usd(c.worth)}.</p>
          <div class="acts">${btn('loan', 'Кредит +$10 000', '', '', s.loan >= 30000)}${s.loan ? btn('repay', 'Вернуть $10 000', '', '', s.cash < 10000) : ''}${btn('go', 'Раздел «Фирма»', 'firm', 'smoney')}</div>`;
      }
      if (o.id === 'rep') {
        const r = G.repInfo(s), stars = n => DIFF2[n - 1], f = v => String(Math.round(v * 10) / 10).replace('.', ','), f2 = v => String(Math.round(v * 100) / 100).replace('.', ',');
        const nc = r.nextContract;
        return `<h2>${ic('rep')} Репутация: ${Math.round(r.rep)} из 100</h2>
          <p>Чем о вас лучше говорят, тем больше работы и тем она дороже.</p>
          ${row('ticket', 'Новых заявок в день', 'от ' + r.perDay[0] + ' до ' + r.perDay[1])}
          ${row('money', 'Надбавка к цене разовой заявки', '+' + r.bonusPct + '%', 'good')}
          ${row('wrench', 'Вам доверяют поломки', `<span class="acc">до ${stars(r.maxDiff)}</span>`)}
          ${r.easyLeft ? row('info', 'Первая неделя щадящая: через ' + r.easyLeft + ' дн. понесут и сложное', `<span class="dim">до ${stars(r.easyDiff)}</span>`) : ''}
          ${r.nextDiff ? row('clock', 'С репутации ' + r.nextDiff.rep + ' — сложнее и дороже', `<span class="dim">до ${stars(r.nextDiff.diff)}</span>`) : ''}
          ${nc ? row('ticket', 'Следующий контракт: ' + nc.name + ', ' + usd(nc.weekly) + ' в неделю', nc.need ? 'ещё ' + nc.need : nc.block ? esc(nc.block) : 'можно подписать', nc.need || nc.block ? 'acc' : 'good') : row('check', 'Все контракты подписаны')}
          <h3>Что её меняет</h3>
          ${row('check', 'Заявка сделана (сложные дают больше)', '+' + f2(r.gain[0]) + '…' + f2(r.gain[1]), 'good')}
          ${r.slowPct < 100 ? `<div class="line acc repslow">${ic('info', 18)}Выше ${r.slowFrom} имя надо подтверждать: удачная заявка сейчас даёт ${r.slowPct}% от обычного, а промахи бьют в полную силу. Держать высокую репутацию — значит почти не ошибаться.</div>` : `<p class="dim">Выше ${r.slowFrom} репутация растёт всё медленнее, а теряется по-прежнему.</p>`}
          ${row('cross', 'Не починили, нужен повторный выезд' + (r.earlyLeft ? ' — новой фирме прощают, ещё ' + r.earlyLeft + ' дн.; потом −' + f(r.failLater) : ''), '−' + f(r.fail), 'bad')}
          ${row('fire', 'Просрочка разовой заявки', '−' + f(r.late), 'bad')}
          ${row('fire', 'Просрочка по контракту (и штраф ' + usd(G.RULES.FINE) + ')', '−' + f(r.lateContract), 'bad')}
          <p class="dim">Для победы нужна репутация ${r.winRep} и ${usd(r.winCash)}.</p>
          <div class="acts">${btn('go', 'К контрактам', 'firm', 'sdeals')}</div>`;
      }
      if (o.id === 'wx') {
        const w = G.wxInfo(s), S = G.SEASONS, nx = S[(S.findIndex(x => x.id === w.season) + 1) % 4], nb = G.WEATHER[nx.bad];
        const pic = w.now === 'rain' ? 'wx_rain' : w.now === 'snow' || w.season === 'winter' ? 'wx_snow' : w.season === 'fall' ? 'wx_fall' : 'wx_day';
        const tip = s.day < w.from - 1 ? 'Первую неделю синоптики обещают ясную погоду.'
          : w.nextHow ? (w.far ? `Дальних заявок (от 25 миль): <b>${w.far}</b>${w.farFree ? ', без мастера ' + w.farFree : ''}. Отправьте туда сегодня: завтра та же дорога займёт ${w.nextHow.replace(' дольше', ' больше')}.` : 'Дальних заявок сейчас нет. Завтра берите ближние и «по пути», а уставшим можно дать выходной.')
          : w.how ? 'Сегодня выгоднее ближние заявки и «по пути»: дальняя дорога съест полдня. GPS помогает и в непогоду.'
          : 'В непогоду дорога дольше, поэтому дальние заявки лучше закрывать в ясные дни.';
        const wrow = (i, text, val, cls) => `<div class="res">${ic(i, 18)}<span class="grow">${text}${val ? `<br><b class="${cls || ''}">${val}</b>` : ''}</span></div>`;
        return `<h2>${ic(w.nowIc)} Погода: ${w.seasonName.toLowerCase()}</h2>${art(pic, 'strip wxart')}
          ${wrow(w.nowIc, 'Сегодня ' + w.nowName, w.how ? 'дорога ' + w.how : 'дорога обычная', w.how ? 'acc' : 'good')}
          ${wrow(w.nextIc, 'Прогноз на завтра: ' + w.nextName, w.nextHow ? 'дорога ' + w.nextHow : 'дорога обычная', w.nextHow ? 'acc' : '')}
          <p>${tip}</p>
          <h3>Чего ждать</h3>
          ${wrow('info', 'Прогноз сбывается примерно в четырёх случаях из пяти')}
          ${wrow(G.WEATHER[S.find(x => x.id === w.season).bad].ic, w.seasonName + ': ' + w.badName + ' бывает примерно раз в ' + Math.round(100 / w.badPct) + ' дн.', 'дорога ' + w.badHow)}
          ${wrow('cal', 'Через ' + w.seasonLeft + ' раб. дн. — ' + nx.name.toLowerCase() + ': ' + nb.name, 'дорога ' + nb.how)}
          <div class="acts">${btn('go', 'К заявкам', 'tickets', '', false, 'main')}</div>`;
      }
      const v = G.vanInfo(s), holders = s.staff.filter(p => p.van), spare = G.vanSpare(s);

      const line = p => {
        const st = G.techState(s, p).st, idle = p.van && (st === 'course' || st === 'rest' || st === 'proj');
        const ctl = p.van ? `<span class="${idle ? 'acc' : 'good'}">${ic('van', 18)}${idle ? 'фургон простаивает' : 'с фургоном'}</span>`
          : v.free ? btn('givevan', 'Дать фургон', p.id)
          : '';
        const n = s.staff.filter(x => !x.van).indexOf(p), d = spare[n];   // каждому без фургона — свой стоящий
        const take = p.van || v.free || !holders.length ? '' : `<div class="vantake">${d && !G.vanIdle(p) ? takeVan(p, d) : ''}<select data-van="${p.id}" aria-label="Забрать фургон"><option value="">${d && !G.vanIdle(p) ? 'У кого-то другого…' : 'Забрать фургон у…'}</option>${holders.map(h => `<option value="${h.id}">${esc(h.name)}${G.vanIdle(h) ? ' · стоит' : ' · заявок ' + h.queue.length}</option>`).join('')}</select></div>`;
        return `<div class="res vanrow">${X.portrait(p, 32)}<span class="grow"><b>${esc(p.name)}</b><br><span class="dim">${st === 'course' ? 'на учёбе' : st === 'rest' ? 'выходной' : st === 'proj' ? 'на большом заказе' : st === 'pm' ? 'едет на осмотр' : st === 'mate' ? 'ездит напарником' : p.queue.length ? 'заявок: ' + p.queue.length : 'без заявок'}</span></span>${ctl}${take}</div>`;
      };
      const worn = v.fleet.filter(f => f.warn && !f.shop), can = Math.min(worn.length, Math.floor(Math.max(0, s.cash) / v.service)), bulk = can > 1;
      const fleetRow = f => `<div class="res vanrow fleetrow"><span class="grow"><b>${ic('van', 18)}№${f.n} · ${f.name ? esc(f.name) : 'запасной'}</b>
          ${bar(f.wear, f.wear >= v.warnAt ? 'var(--bad)' : f.wear >= 40 ? 'var(--acc)' : 'var(--good)')}
          <span class="${f.shop ? 'good' : f.warn ? 'bad' : 'dim'}">${f.shop ? 'в сервисе: вечером износ 0%' + (f.idle ? '' : ', на заявки ' + (G.DAY_HOURS - v.hours) + ' ч') : 'износ ' + f.wear + '%' + (f.warn ? ' · риск встать ' + Math.max(1, f.risk) + '% в день' : '')}</span></span>
          ${f.shop ? btn('vserv', 'Отменить', f.id) : btn('vserv', 'В сервис ' + usd(v.service), f.id, '', !f.can, f.warn && !bulk ? 'main' : '')}</div>`;
      return `<h2>${ic('van')} Фургоны: ${v.vans}</h2>${art('van_buy', 'strip')}
        <p>Один фургон возит одного мастера: без фургона заявок не взять. Каждый стоит ${usd(v.weekly)} в неделю.</p>
        ${v.without.length ? `<p class="bad">${ic('warn', 18)}Без фургона: ${v.without.length}. Купите ещё один или пересадите людей.</p>` : v.free ? `<p class="dim">Свободных фургонов: ${v.free} — пригодятся новым мастерам и как запасные на день сервиса.</p>` : '<p class="good">У каждого мастера свой фургон.</p>'}
        ${v.without.length ? s.staff.map(line).join('') : ''}
        <h3>${ic('wrench', 18)}Износ и сервис</h3>
        ${bulk ? `<p class="dim">Пора в сервис: ${worn.length}. Кто поедет на таком фургоне, выедет после обеда: ${G.DAY_HOURS - v.hours} ч вместо ${G.DAY_HOURS}.</p><div class="acts">${btn('vservall', 'В сервис ' + (can < worn.length ? can + ' самых изношенных: ' : 'сразу ' + can + ': ') + usd(can * v.service), '', '', false, 'main')}</div>` : ''}
        ${[...v.fleet].sort((a, b) => b.wear - a.wear).map(fleetRow).join('')}
        <details class="hsec vanwhy"><summary>${ic('info', 18)}<b>Зачем нужен сервис</b></summary><p class="dim">На выездах фургон изнашивается. После ${v.warnAt}% он может встать на линии: буксир и ремонт ${usd(v.tow)}, мастер теряет ${v.towHours} ч. Сервис — ${usd(v.service)} и ${v.hours} ч утром; мастер на учёбе, выходном или большом заказе часов не теряет, а при запасном фургоне пересядет на него.</p></details>
        ${v.without.length ? '' : `<details class="hsec vanwho"><summary>${ic('person', 18)}<b>Чем заняты мастера</b></summary>${s.staff.map(line).join('')}</details>`}
        <div class="acts">${btn('van', 'Купить фургон ' + usd(v.price))}</div>`;
    },
    desk() {
      const v = G.deskView(s), D = G.DESK, lack = v.cost - s.cash;
      const list = d => v.faults(d).map(f => `<div class="res">${ic(f.ic, 18)}<span class="grow">${f.name}<br><span class="dim small">${G.SKILLS[f.skill]}${f.part ? ' · ' + G.PARTS[f.part].name.replace(/^[А-ЯЁ](?=[а-яё])/, x => x.toLowerCase()) : ''}</span></span><b>${usd(f.pay)}</b></div>`).join('');
      const jobs = `<details class="hsec"><summary>${ic('pc', 18)}<b>Рабочие места</b></summary>${list('PC')}</details><details class="hsec"><summary>${ic('queue', 18)}<b>Электронная очередь</b></summary>${list('QUEUE')}</details>`;
      const facts = `<div class="res">${ic('ticket', 18)}<span class="grow">Заявок прибавится</span><b>около ${v.calls} в неделю</b></div>
        <div class="res">${ic('clock', 18)}<span class="grow">Очередь починили в день звонка</span><b class="good">+${v.hall}% к цене</b></div>
        <div class="res">${ic('med', 18)}<span class="grow">${v.med ? 'Поликлиники и больница: очередь починили в день звонка' : v.open ? 'Поликлиники и больница позвонят через ' + v.medIn + ' дн.; очередь у них в день звонка' : 'Через неделю позвонят поликлиники и больница; очередь у них в день звонка'}</span><b class="good">+${v.medHall}%</b></div>
        <div class="res">${ic('cal', 18)}<span class="grow">Программы и лицензии в неделю</span><b class="bad">${usd(v.week)}</b></div>
        <div class="res">${ic('person', 18)}<span class="grow">Средний навык ваших людей:<br><b>POS ${v.skill.pos} · софт ${v.skill.net} · банкоматы ${v.skill.atm}</b></span></div>`;
      const who = '<p class="dim">Новой профессии не нужно: железо компьютеров чинит тот, кто силён в POS, программы и сеть — «Софт и сеть», киоски и табло — «Банкоматы».</p>';
      if (!v.open) return `<h2>${ic('pc')} ${D.name}</h2>${art('desk')}
        <p>Компьютеры сотрудников, мониторы, клавиатуры и принтеры, а ещё киоски с талонами и табло, которые зовут к окну. Придут ${v.clients.map(esc).join(', ')}${v.banks.length ? ', а знакомые банки позовут и к своим компьютерам' : ''}.</p>${facts}
        <div class="res">${ic('money', 18)}<span class="grow">Открыть стоит, первые детали внутри</span><b class="${lack > 0 ? 'bad' : ''}">${usd(v.cost)}</b></div>
        ${v.load > v.crew * 3 ? `<div class="line acc">${ic('warn', 18)}<span>Выйдет около ${f1(v.load)} заявок в день, а ваши выездные мастера закрывают примерно ${v.crew * 3}. Сначала лучше нанять людей.</span></div>` : ''}
        <p class="dim">${v.block ? 'Пока рано: ' + v.block + '.' : lack > 0 ? 'Не хватает ' + usd(lack) + '.' : 'После открытия останется ' + usd(s.cash - v.cost) + '.'}</p>
        <div class="acts">${btn('deskopen', 'Открыть за ' + usd(v.cost), '', '', !!v.block || lack > 0, 'main')}</div>${who}${jobs}`;
      return `<h2>${ic('pc')} ${D.name}</h2>${art('desk')}
        <div class="res">${ic('pc', 18)}<span class="grow">Заявок по рабочим местам</span><b>${v.pc}</b></div><div class="res">${ic('queue', 18)}<span class="grow">Заявок по очереди</span><b>${v.queue}</b></div>${v.free ? `<div class="res">${ic('warn', 18)}<span class="grow">Из них без мастера</span><b class="acc">${v.free}</b></div>` : ''}${facts}${who}${jobs}
        <div class="acts">${btn('deskclose', 'Свернуть направление')}</div><p class="dim small">Свернёте — почта, приёмная и больницы уйдут, их заявки снимутся без штрафа, деньги за открытие не вернутся.</p>`;
    },
    branch() {
      const v = G.branchView(s), B = G.BRANCH, lack = v.cost - s.cash;
      const facts = `<div class="res">${ic('van', 18)}<span class="grow">Дорога до заявки в Акроне</span><b>${f1(v.roadNow)} ч → <span class="good">${f1(v.roadLocal)} ч</span></b></div>
        <div class="res">${ic('person', 18)}<span class="grow">Мест в фирме</span><b>${v.open ? G.seats(s) : v.homeSeats + ' → <span class="good">' + (v.homeSeats + v.seats) + '</span>'}</b></div>
        <div class="res">${ic('heart', 18)}<span class="grow">Новые клиенты рядом</span><b>${v.clients.length}</b></div>
        <div class="res">${ic('cal', 18)}<span class="grow">Аренда в неделю</span><b class="bad">${usd(v.rent)}</b></div>`;
      if (!v.open) return `<h2>${ic('firm')} ${B.name}</h2>${art('akron')}
        <p>Вторая база на юге. Мастер оттуда ездит по Акрону за минуты, а не через полштата — и успевает за день вдвое больше дальних заявок.</p>${facts}
        <div class="res">${ic('money', 18)}<span class="grow">Открыть стоит</span><b class="${lack > 0 ? 'bad' : ''}">${usd(v.cost)}</b></div>
        <p class="dim">${v.block ? 'Пока рано: ' + v.block + '.' : lack > 0 ? 'Не хватает ' + usd(lack) + '.' : 'После открытия останется ' + usd(s.cash - v.cost) + '.'} Вместе с мастерской придут ${v.clients.map(c => esc(c.name)).join(' и ')}: заявок в Акроне станет больше примерно на ${v.perWeek} в неделю. Пока в мастерской никого нет, её клиенты не звонят — остаётся одна аренда.</p>
        <div class="acts">${btn('bopen', 'Открыть за ' + usd(v.cost), '', '', !!v.block || lack > 0, 'main')}</div>`;
      const row = p => `<div class="res">${X.portrait(p, 32)}<span class="grow"><b>${esc(p.name)}</b><br><span class="dim">${p.at ? (p.queue.length ? 'заявок: ' + p.queue.length : 'свободен') : 'в Кливленде'}${G.hasVan(s, p) ? '' : ' · без фургона'}</span></span>${btn('bmove', p.at ? 'Вернуть' : 'В Акрон', p.id, '', !p.at && v.people.length >= v.max)}</div>`;
      const there = s.staff.filter(p => p.at), here = s.staff.filter(p => !p.at);
      return `<h2>${ic('firm')} ${B.name}</h2>${branchScene()}
        <div class="res">${ic('ticket', 18)}<span class="grow">Заявок в Акроне сейчас</span><b class="${v.free ? 'acc' : ''}">${v.tickets}${v.free ? ', без мастера ' + v.free : ''}</b></div>${facts}
        <h3>Работают в Акроне: ${there.length} из ${v.max}</h3>${there.length ? there.map(row).join('') : '<p class="bad">Никого. Клиенты мастерской не звонят, а аренда идёт.</p>'}
        ${here.length ? '<h3>Перевести из Кливленда</h3>' + here.map(row).join('') : ''}
        <p class="dim">Отсюда в Кливленд — ${f1(v.roadBack)} ч в один конец: мастерам Акрона оставляйте заявки Акрона. Пара ездит только из одного города.</p>
        <div class="acts">${btn('bclose', 'Закрыть мастерскую', '', '', !v.canClose)}</div>${v.canClose ? '' : '<p class="dim">Закрыть нельзя: людей больше, чем мест в Кливленде (' + v.homeSeats + ').</p>'}`;
    },
    move() {
      const cur = G.OFFICES[s.office], next = G.OFFICES[s.office + 1];
      if (!next) return `<h2>${ic('firm')} ${cur.name}</h2>${art('office' + s.office)}<p class="good">Это самое большое помещение — расширяться некуда.</p>`;
      const more = next.rent - cur.rent, lack = next.cost - s.cash;
      return `<h2>${ic('firm')} Переезд: ${next.name}</h2>${art('office' + (s.office + 1))}
        <div class="res">${ic('person', 18)}<span class="grow">Мест для мастеров</span><b>${cur.staff} → <span class="good">${next.staff}</span></b></div>
        <div class="res">${ic('cal', 18)}<span class="grow">Аренда в неделю</span><b>${usd(cur.rent)} → <span class="bad">${usd(next.rent)}</span></b></div>
        <div class="res">${ic('money', 18)}<span class="grow">Переезд стоит</span><b class="${lack > 0 ? 'bad' : ''}">${usd(next.cost)}</b></div>
        <p class="dim">${lack > 0 ? 'Не хватает ' + usd(lack) + '.' : 'После переезда останется ' + usd(s.cash - next.cost) + '. Каждая пятница станет дороже на ' + usd(more) + ' — места должны окупиться новыми мастерами.'}${s.staff.length < cur.staff ? ' Сейчас свободных мест: ' + (cur.staff - s.staff.length) + '.' : ''}</p>
        <div class="acts">${btn('office', 'Переехать за ' + usd(next.cost), '', '', lack > 0, 'main')}</div>`;
    },
    help() {
      return `<h2>${ic('help')} Как тут всё устроено</h2>
        <p>Клиенты присылают заявки, вы решаете, кто из мастеров куда едет, и жмёте «Рабочий день». За готовую работу платят, за просрочки и переделки страдает репутация.</p><div class="setupslot">${setupCard()}</div>
        <div class="res">${ic('rep', 18)}<span class="grow">Репутация выше ${G.RULES.REP_SLOW} растёт всё медленнее, а теряется как раньше: высокое имя держится только на работе без промахов</span></div>
        <details class="hsec keys"><summary>${ic('info', 18)}<b>Клавиши</b></summary>${[['1–6', 'разделы: карта, заявки, мастера и дальше по порядку'], ['Enter', 'рабочий день, а в открытом окне «Дальше»'], ['1 2 4', 'пока идёт рабочий день: скорость показа'], ['A', 'раздать заявки'], ['S', 'утренняя сводка'], ['G', 'график'], ['1–9', 'в разговорах и событиях: выбрать ответ по номеру'], ['Esc', 'закрыть окно']].map(([k, n]) => `<div class="res"><kbd>${k}</kbd><span class="grow">${n}</span></div>`).join('')}</details>
        <details class="hsec" open><summary>${ic('map', 18)}<b>Экран и шапка</b></summary><div class="res">${ic('map', 18)}<span class="grow">Карта — заявки по районам и база: кто где и чем занят</span></div><div class="res">${ic('money', 18)}<span class="grow">Касание денег, репутации и фургонов в шапке объясняет их с цифрами</span></div><div class="res">${ic('warn', 18)}<span class="grow">Плашки над картой — что требует внимания; касание ведёт к решению</span></div></details>
        <details class="hsec"><summary>${ic('ticket', 18)}<b>Заявки и дорога</b></summary><div class="res">${ic('ticket', 18)}<span class="grow">Мастер едет по заявкам по порядку, в день у него ${G.DAY_HOURS} часов. Под заявкой написано, когда она будет готова. Не успевает к сроку — нажмите «Сделать первой», выберите «Быстро» или другого мастера</span></div><div class="res">${ic('van', 18)}<span class="grow">Заявки одного района отдавайте одному мастеру: вторая и следующие «по пути», дорога втрое короче</span></div><div class="res">${ic('clock', 18)}<span class="grow">У назначенной заявки три режима: «Быстро» — меньше часов, но чаще переделка; «На совесть» — дольше, зато надёжнее, а клиент доволен больше. Есть свободные часы — делайте на совесть</span></div><div class="res">${ic('box', 18)}<span class="grow">Нет детали — закажите прямо в заявке: обычная приедет завтра, курьер везёт сегодня, но дороже</span></div><div class="res">${ic('rain', 18)}<span class="grow">В ливень и снегопад дорога дольше. Прогноз на завтра виден над картой и в утренней сводке — дальние заявки закрывайте заранее</span></div><div class="res">${ic('wrench', 18)}<span class="grow">Фургоны изнашиваются. После 60% фургон может встать на линии — это буксир, ремонт и потерянные часы. Сервис в листе «Фургоны» дешевле; записывайте фургон в день, когда мастер учится или отдыхает</span></div></details>
        <details class="hsec"><summary>${ic('person', 18)}<b>Мастера</b></summary><div class="res">${ic('heart', 18)}<span class="grow">У мастеров есть своя жизнь. ${up(G.whenOpen(G.TALE.FROM))} кто-нибудь зайдёт поговорить: три разговора, в каждом решаете вы. Поможете всерьёз, и мастер останется с фирмой навсегда</span></div><div class="res">${ic('moon', 18)}<span class="grow">${up(G.whenOpen(G.NIGHT.FROM))} можно назначать ночных дежурных: касание дня в шапке, строка «Ночь». Платят больше, но нужны свои детали и мастер потом не высыпается</span></div><div class="res">${ic('lab', 18)}<span class="grow">Верстак (личное дело): купите сломанный аппарат, найдите обрыв замерами, замените узел и мерьте дальше. Продавайте, когда прошёл последний замер</span></div><div class="res">${ic('wrench', 18)}<span class="grow">Поехали с мастером (личное дело) — помогите найти неисправный узел. Мерьте ближе к середине подозрительного участка: каждый замер отсекает лишнее. Верный диагноз поднимает шанс починить вдвое сильнее, чем просто ваше присутствие, и сокращает работу на четверть</span></div><div class="res">${ic('person', 18)}<span class="grow">У мастеров бывает характер: у каждого свой плюс и свой минус. Он написан в карточке — смотрите до найма</span></div><div class="res">${ic('person', 18)}<span class="grow">Новичка можно приставить напарником к опытному (в карточке мастера): едут в одном фургоне, наставник работает быстрее и надёжнее, новичок учится вдвое быстрее, но своих заявок не берёт</span></div><div class="res">${ic('medal', 18)}<span class="grow">Мастер, дотянувший навык до ${G.PERK.AT}, становится специалистом: вы выбираете ему одно из двух умений — навсегда. Зарплата при этом немного вырастет</span></div><div class="res">${ic('check', 18)}<span class="grow">Свободного мастера можно отправить на осмотр к клиенту (в его карточке): небольшая плата и доверие клиента. Осмотр по контракту на неделю убавляет вызовы. К одному клиенту — не чаще раза в ${G.PM.GAP} рабочих дней</span></div></details>
        <details class="hsec"><summary>${ic('heart', 18)}<b>Клиенты и город</b></summary><div class="res">${ic('pc', 18)}<span class="grow">${up(G.whenOpen(G.DESK.from))} можно открыть «${G.DESK.name}» (раздел «Фирма»): компьютеры сотрудников и электронная очередь в банках, на почте, в поликлиниках и больнице. Очередь выгодно чинить в день звонка</span></div><div class="res">${ic('person', 18)}<span class="grow">За отсрочку можно поторговаться, а визит и обед с мастером — провести с толком: три реплики из шести. У каждого свой характер, он не меняется и запоминается после первого разговора. А настроение у собеседника каждый день своё: слушайте первые слова</span></div><div class="res">${ic('heart', 18)}<span class="grow">Когда репутация растёт, в город приходят новые клиенты и просят взять их. Это больше заявок каждый день — берите, если команда потянет. Первые 10 дней новый клиент на испытательном сроке: платит больше, ждёт меньше, а просрочку не прощает — уходит совсем</span></div><div class="res">${ic('heart', 18)}<span class="grow">У каждого клиента своё доверие к фирме (раздел «Фирма»). Постоянные платят больше и ждут дольше, обиженные уходят на две недели</span></div><div class="res">${ic('firm', 18)}<span class="grow">Окрепшей фирме по силам вторая база — мастерская в Акроне (раздел «Фирма»). Мастера оттуда ездят по Акрону за минуты, рядом появляются новые клиенты, а мест в фирме становится больше</span></div><div class="res">${ic('rival', 18)}<span class="grow">С пятой недели в районы заглядывает конкурент: неделю переманивает клиентов. Ответьте рекламой или скидкой — или просто не подводите этот район</span></div><div class="res">${ic('wrench', 18)}<span class="grow">Раз в несколько недель клиент предлагает большой заказ: партию техники привозят к вам на стенд. Мастера на заказе по заявкам не ездят, зато и фургон им не нужен. Сдали в срок — крупная оплата и репутация, не успели — половина за сделанное и минус к репутации</span></div><div class="res">${ic('medal', 18)}<span class="grow">С третьей недели раз в месяц выбираете цель из трёх: за выполненную — награда, провал ничего не стоит</span></div></details>
        <details class="hsec"><summary>${ic('dispatcher', 18)}<b>Диспетчер</b></summary><div class="res">${ic('dispatcher', 18)}<span class="grow">Купленному диспетчеру дают приказ: что главное — сроки, деньги, отдых людей или учёба — и занимать ли свободные часы осмотрами. Коснитесь комнаты «Диспетчер» на базе</span></div></details>
        <details class="hsec"><summary>${ic('box', 18)}<b>Партия и копия</b></summary><p class="small">Партия сохраняется сама в этом браузере. Чтобы перенести её на другой телефон или компьютер, сохраните файл и откройте его там.</p><div class="acts">${slot === 'main' && s ? btn('savefile', 'Сохранить в файл') + btn('loadfile', 'Открыть файл') : '<span class="dim small">Доступно в своей фирме, не в «Вызове недели».</span>'}</div></details>
        <div class="acts">${btn('tutstart', 'Пройти обучение', '', '', false, 'main')}</div>`;
    },
    event() {
      const e = G.eventView(s);
      if (!e) return '';
      return `${e.img ? art(e.img) : ''}<h2>${ic(e.ic)} ${e.title}</h2><p>${esc(e.text)}</p><div class="acts col">${e.opts.map((o, i) => btn('choose', esc(o) + (e.offs[i] ? `<br><span class="dim small">${e.offs[i] === 'Не хватает денег' ? `Не хватает денег: в кассе ${usd(s.cash)}` : esc(e.offs[i])}</span>` : ''), i, '', !!e.offs[i])).join('')}</div>`;
    },
  };

  let sheetWas = null;
  function renderSheet() {
    const el = $('#sheet');
    if (sheet && sheet.kind === 'event' && !s.event) sheet = null;
    if (!sheet || !s) { sheetWas = null; el.style.display = 'none'; el.innerHTML = ''; document.body.classList.remove('sheeted'); return; }
    const keep = el.querySelector('.box') ? el.querySelector('.box').scrollTop : 0;
    el.classList.toggle('in', !!sheet.fresh && sheetWas !== sheet.kind); sheetWas = sheet.kind;
    el.innerHTML = `<div class="box">${sheet.modal ? '' : '<button class="x" data-act="close" aria-label="Закрыть">×</button>'}${sheets[sheet.kind](sheet)}</div>`;
    el.style.display = 'flex';
    el.querySelector('.box').scrollTop = sheet.fresh ? 0 : keep;
    sheet.fresh = false;
    document.body.classList.add('sheeted');
  }
  const open = o => { sheet = Object.assign({ fresh: true }, o); };
  // Финал: 1 — звание получено, 2 — взяты все вершины. Каждый показывается один раз, после итога дня.
  const finalLevel = () => { if (!s || !s.won || s.sprint || s.over) return 0; const v = G.starView(s); return v.open && v.got === v.all ? 2 : 1; };

  // ---------- Обучение: шаги на настоящих экранах; шаг засчитывается за действие игрока ----------
  const canGo = () => s.staff.some(p => p.van && !p.course && !p.rest);
  const TUT = [
    { text: () => `Цель — ${usd(G.RULES.WIN_CASH)} и репутация ${G.RULES.WIN_REP}. Коснитесь денег вверху: там видно, сколько уйдёт в пятницу.`,
      hl: '#st-cash', done: (e, id) => e === 'info' && id === 'cash' },
    { text: () => 'Метки на карте — заявки. Цифра — через сколько дней срок, красная с «!» — сегодня. Коснитесь любой.',
      tab: 'map', hl: '.mark', done: e => e === 'mark', skip: () => !s.tickets.length },
    { text: () => 'Отдайте заявку мастеру: кнопкой «Отдать» или в списке. Проценты — шанс починить с первого раза.',
      sheet: 'tickets', back: '.mark', hl: '#sheet select[data-ticket]', done: e => e === 'assign', skip: () => !s.tickets.length || !canGo() || s.tickets.some(t => t.tech) },
    { text: () => 'Для части поломок нужна деталь, а едет она один день. Закажите любую про запас.',
      tab: 'store', hl: '[data-act=buy]', done: e => e === 'buy' || e === 'buy3', skip: () => s.cash < Math.min(...G.partKeys(s).map(k => G.partPrice(s, k))) },
    { text: () => 'План готов. Жмите «Рабочий день». Показ дня можно ускорить кнопками 2× и 4×.',
      hl: '#next', done: e => e === 'day', skip: () => !!s.over, sheetOk: 'idle' },
    { text: () => 'Итог дня: что сделано и почему изменились деньги и репутация. Посмотрите и жмите «К утру».',
      sheet: 'summary', hl: '#sheet [data-act=close]', done: (e, id) => e === 'close' && id === 'summary', skip: () => !sheet || sheet.kind !== 'summary' },
    { text: () => 'Утром видно, что просит внимания. У вас самих одно личное дело в день: коснитесь этой строки.',
      sheet: 'morning', back: '.chip[data-act=boss]', hl: '#sheet [data-k=boss]', done: e => (e === 'boss' || e === 'mline') && !!sheet && sheet.kind === 'boss', skip: () => !!s.boss },
    { text: () => 'Заявок скоро станет больше, чем рук. Нанимают во вкладке «Мастера». Откройте её.',
      hl: 'nav [data-id=staff]', done: (e, id) => e === 'tab' && id === 'staff' },
    { text: () => 'Внизу карты ваша база: комнаты и люди. Коснитесь любой комнаты или человечка.',
      tab: 'map', hl: '.scene .room, .scene .who', done: e => e === 'room' || e === 'who' },
    { text: () => 'Плашки над картой — срочные дела. Касание ведёт туда, где это решается. Остальное — под кнопкой «?». Удачи!', last: true },
  ];
  function tutNext() {
    if (!s || !s.tut) return;
    do s.tut.i++; while (TUT[s.tut.i] && TUT[s.tut.i].skip && TUT[s.tut.i].skip());
    if (!TUT[s.tut.i]) { s.tut = null; toast('Обучение пройдено. Повторить — кнопка «?» вверху', 'good'); }
  }
  function tutEvent(e, id) {
    if (!s || !s.tut) return;
    const st = TUT[s.tut.i];
    if (st && st.done && st.done(e, id)) tutNext();
  }
  function renderTut() {
    const el = $('#tut');
    document.querySelectorAll('.tut-hl').forEach(x => x.classList.remove('tut-hl'));
    if (s && s.tut && TUT[s.tut.i] && TUT[s.tut.i].skip && TUT[s.tut.i].skip()) { tutNext(); save(); }
    if (!s || !s.tut || anim) { el.style.display = 'none'; placeToast(); return; }
    const st = TUT[s.tut.i];
    // Куда показать: сначала убрать мешающую карточку, потом нужная вкладка, потом сама цель.
    let hl = st.hl, pre = '';
    if (sheet && sheet.kind === 'event') { hl = null; pre = 'Сначала решите, что делать с событием. '; }
    else if (sheet && sheet.kind === 'nopart' && st.sheetOk) { hl = '#sheet [data-act=rushrun]'; pre = 'Мастер назначен на заявку, для которой нет детали. Курьер привезёт её сразу, или начните без неё. '; }
    else if (sheet && sheet.kind === 'short' && st.sheetOk) { hl = '#sheet [data-act=shortrun]'; pre = 'На часть заявок нет деталей. Закажите их здесь же — приедут завтра. '; }
    else if (sheet && sheet.kind === st.sheetOk) { hl = '#sheet [data-act=autorun]'; pre = 'Игра заметила свободного мастера и посильные заявки. Можно вернуться, а можно раздать и начать. '; }
    else if (sheet && sheet.kind !== st.sheet && !(st.hl && st.hl.indexOf('#sheet') === 0 && $(st.hl))) {
      if (st.sheet || st.tab || (st.hl && st.hl.indexOf('#sheet') < 0)) { hl = sheet.kind === 'summary' ? '#sheet [data-act=close]' : '#sheet .x'; pre = 'Закройте карточку. '; }
    } else if (st.tab && tab !== st.tab && !sheet) { hl = `nav [data-id=${st.tab}]`; }
    else if (st.sheet && !sheet) { hl = st.back || null; }
    if (hl) document.querySelectorAll(hl).forEach(x => x.classList.add('tut-hl'));
    const first = hl && $(hl);
    if (first && !first.closest('header, .foot, #sheet')) { const r = first.getBoundingClientRect(); if (r.top < 60 || r.bottom > innerHeight - 180) first.scrollIntoView({ block: 'center' }); }
    el.className = sheet ? 'top' : '';
    el.innerHTML = `<div class="tb"><div class="row"><b class="acc">${ic('help', 18)}Обучение · ${s.tut.i + 1} из ${TUT.length}</b><button data-act="tutoff" class="lnk">Закрыть</button></div>
      <p>${pre}${st.text()}</p>
      <div class="row">${st.last ? btn('tutskip', 'Играть', '', '', false, 'main') : '<button data-act="tutskip" class="lnk">Пропустить шаг</button>'}</div></div>`;
    el.style.display = 'block'; placeToast();
  }

  let startAs = 'normal', startName = 'Lake Erie Terminal Service';
  function start() {
    const more = $('#startmore'), open = !!more && more.open;   // раскрытый блок переживает перерисовку
    $('header').innerHTML = '';
    $('.foot').style.display = 'none'; $('#tut').style.display = 'none';
    $('main').innerHTML = `<div class="card startcard">
      <img class="logo" src="img/logo.png" alt="Вызов принят" width="387" height="200">
      <img class="art px" src="art/start_wide.png" alt="" width="320" height="180">
      <p>Кливленд, Огайо. Гараж, фургон, один мастер. Банкоматы и терминалы ломаются каждый день — чините их и вырастите фирму, которую знает весь штат.</p>
      <div class="acts">${btn('start', 'Открыть фирму', '', '', false, 'main')}${btn('toweek', 'Вызов недели')}</div>
      ${prevBtn()}<div class="setupslot">${setupCard()}</div>
      <details class="hsec" id="startmore"${open ? ' open' : ''}><summary>${ic(G.STARTS[startAs].ic, 18)}<b>Название и сложность</b><span class="dim">${G.STARTS[startAs].name}</span></summary>
      <p class="dim">Название фирмы</p><input id="cname" maxlength="40" value="${esc(startName)}">
      <div class="starts">${['normal', 'calm', 'heir'].map(k => `<button class="st${startAs === k ? ' on' : ''}" data-act="startas" data-id="${k}" aria-pressed="${startAs === k}">${ic(G.STARTS[k].ic, 18)}<span><b>${G.STARTS[k].name}</b><br><span class="dim">${G.STARTS[k].text}</span></span></button>`).join('')}</div></details>
      <p class="dim small"><b>Вызов недели.</b> ${G.STARTS.week.text}</p>
      <p class="dim center"><button class="lnk" data-act="loadfile">Открыть партию из файла</button><br>версия ${G.VERSION}</p></div>`;
  }

  const BOOKS = [['cash', 'Деньги', 'money'], ['rep', 'Репутация', 'rep'], ['done', 'Заявки', 'check'], ['staff', 'Люди', 'person']];
  // Линия по неделям. Точки сверху — крупные события, выбранная неделя — вертикаль.
  function bookChart(pts, k, sel, events) {
    const W = 340, H = 130, L = 4, R = 4, T = 16, B = 16, vs = pts.map(p => p[k]), lo = Math.min(0, ...vs), hi = Math.max(1, ...vs), n = pts.length;
    const x = i => L + (W - L - R) * i / (n - 1), y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo)), f = v => v.toFixed(1), num = v => k === 'cash' ? usd(v) : v;
    const line = pts.map((p, i) => (i ? 'L' : 'M') + f(x(i)) + ' ' + f(y(p[k]))).join(''), step = (W - L - R) / (n - 1);
    const big = new Map(); for (const e of events) if (e.big) { const i = pts.findIndex(p => p.n === Math.ceil(e.d / 5)); if (i >= 0 && (!big.has(i) || e.k === 'bad')) big.set(i, e.k); }
    return `<svg class="bkc" viewBox="0 0 ${W} ${H}" role="img" aria-label="${BOOKS.find(b => b[0] === k)[1]} по неделям: от ${num(Math.min(...vs))} до ${num(Math.max(...vs))}">
      <path class="ar" d="${line}L${f(x(n - 1))} ${f(y(0))}L${f(x(0))} ${f(y(0))}Z"/><path class="ax" d="M${L} ${f(y(0))}H${W - R}"/><path class="sl" d="M${f(x(sel))} ${T}V${H - B}"/><path class="ln" d="${line}"/>
      ${[...big].map(([i, c]) => `<circle class="${c === 'bad' ? 'b' : 'g'}" cx="${f(Math.max(3, Math.min(W - 3, x(i))))}" cy="5" r="2.6"/>`).join('')}
      <circle class="pt" cx="${f(x(sel))}" cy="${f(y(pts[sel][k]))}" r="4"/>
      <text x="${L}" y="${T - 2}">${num(hi)}</text><text x="${L}" y="${H - 3}">нед. ${pts[0].n}</text><text x="${W - R}" y="${H - 3}" text-anchor="end">нед. ${pts[n - 1].n}</text>
      ${pts.map((p, i) => `<rect data-act="bookw" data-id="${i}" x="${f(x(i) - step / 2)}" y="0" width="${f(step)}" height="${H}"/>`).join('')}</svg>`;
  }
  const bookText = () => { const v = G.bookView(s); return `«Вызов принят», фирма «${s.company}»: недель ${v.age}, заявок ${v.done}, репутация ${Math.round(s.rep)}, без долга ${usd(Math.round(s.cash - s.loan))}.${v.traits.length ? ' ' + v.traits.map(x => x.name.toLowerCase()).join(', ').replace(/^./, c => c.toUpperCase()) + '.' : ''} https://moyto.ru/atm/`; };
  // Банкротство: на чём потеряли — по последним трём неделям.
  function overLose() {
    const v = G.bookView(s), l = v.weeks.filter(w => w.net != null).slice(-3), net = l.reduce((a, w) => a + w.net, 0), bad = v.traits.filter(x => !x.good);
    return `<div class="card overcard">${art('end_lose')}<h2 class="bad">Банкротство</h2><p>Фирма продержалась ${v.age} нед., выполнено заявок: ${s.stats.done}.</p>
      ${l.length > 1 && net < 0 ? `<p>За последние недели (${l.length}) потеряно <b class="bad">${usd(-net)}</b>.</p>` : ''}${bad.length ? `<p class="dim">Что подвело: ${bad.map(x => `${x.name.toLowerCase()} (${x.text})`).join('; ')}.</p>` : ''}
      <div class="acts">${btn('reset', 'Новая игра', '', '', false, 'main')}${btn('book', 'Летопись фирмы')}${slot === 'week' ? btn('tomain', 'К своей фирме') : ''}</div></div>`;
  }

  function overWeek() {
    const v = G.sprintView(s), was = s.sprint.was || 0, f = x => x.toLocaleString('ru-RU');
    return `<div class="card overcard">${art('end_win')}<h2 class="good">Вызов недели окончен</h2>
      <p class="big">${f(v.score)} очков</p><p>Звание: <b class="acc">${v.rank}</b>. ${!was ? 'Первый результат этой недели записан.' : v.score > was ? 'Новый рекорд! Было ' + f(was) + '.' : 'Рекорд недели: ' + f(was) + '.'}</p>
      ${v.rows.map(r => `<div class="res">${ic(r.ic, 18)}<span class="grow">${r.name}: ${r.money ? usd(r.n) : r.n}</span><b>${r.pts < 0 ? '−' : ''}${f(Math.abs(r.pts))}</b></div>`).join('')}
      <div class="acts">${btn('toweeknew', 'Ещё раз', '', '', false, 'main')}${btn('copyres', 'Скопировать результат')}${btn('book', 'Летопись')}${btn('tomain', 'К своей фирме')}</div></div>`;
  }

  let tabWas = null;
  function render() {
    renderSheet();
    if (!s) { start(); setTicker(); return; }
    if (s.over && s.tut) s.tut = null;
    $('.foot').style.display = s.over ? 'none' : 'flex';
    header();
    weekScore();
    const over = s.over === 'time' ? overWeek() : s.over ? overLose() : '';
    const offer = s.tutOffer && !s.tut ? `<div class="card offer">${ic('help', 36)}<div class="grow"><b>Игра обновилась до версии ${G.VERSION}</b><div class="dim">Появились карта, схема фирмы и объяснения. Показать, что где?</div>
      <div class="acts">${btn('tutstart', 'Пройти обучение')}${btn('tutno', 'Не надо')}</div></div></div>` : '';
    $('main').innerHTML = over + offer + views[tab]();
    if (tabWas !== tab) { const m = $('main'); m.classList.remove('tabin'); void m.offsetWidth; m.classList.add('tabin'); tabWas = tab; }
    $('#next').disabled = !!s.over;
    const ffOn = canFF(); $('#auto').innerHTML = ffOn ? 'До пятницы ▶▶' : 'Раздать заявки'; $('#auto').title = ffOn ? 'Диспетчер ведёт дни сам до пятницы или до первой неприятности' : 'Раздать свободные заявки'; $('#auto').classList.toggle('ff', ffOn);
    drawMap(); drawLive(); setTicker(); renderTut();
  }

  const canFF = () => !!(s && s.upgrades.dispatcher && !s.tut && !s.over);
  function runFF() {
    if (anim || !canFF()) return;
    const res = G.runWeek(s); save();
    if (!res.days.length) return;
    tab = 'map'; open({ kind: 'ff', res, modal: true }); tutEvent('day'); render();
  }

  // ---------- Рабочий день ----------
  const SPEEDS = [1, 2, 4];
  let speed = SPEEDS.find(v => v === Number(LS.get('service-call-speed'))) || 1;
  function setSpeed(v) {
    speed = v; LS.set('service-call-speed', String(v));
    document.querySelectorAll('#day [data-spd]').forEach(b => { const on = b.dataset.spd === String(v); b.classList.toggle('on', on); if (b.dataset.spd !== 'end') b.setAttribute('aria-pressed', on); });
  }
  function runDay(force) {
    if (anim || !s || s.over) return;
    // Свободные руки при посильных заявках: спросить один раз, а не гнать день молча. Диспетчер раздаёт сам.
    if (!force && G.partWarning(s)) { open({ kind: 'nopart' }); return render(); }
    if (!force && G.partShort(s)) { open({ kind: 'short' }); return render(); }
    const idle = force !== true && !s.upgrades.dispatcher && G.idleWarning(s);
    if (idle) { open({ kind: 'idle', w: idle }); tutEvent('idle'); return render(); }
    const snap = JSON.parse(JSON.stringify(s));
    G.nextDay(s); save();
    sheet = null;
    const done = () => {
      const R = s.report || {};
      sndSet(s.over === 'time' ? 'win' : s.over ? 'lose' : R.star || R.starsOpen ? 'peak' : R.won || R.awards ? 'win' : s.event ? 'event' : R.pay ? 'week' : null);
      // Тихий день обходится без окна итога: он одной строкой стоит в утренней сводке.
      if (G.quietDay(s) && !s.tut) { tab = 'map'; open({ kind: 'morning' }); } else open({ kind: 'summary', modal: true });
      tutEvent('day'); save(); render();
    };
    $('#tut').style.display = 'none';
    const { k, L } = sceneSize();
    const a = X.makeAnim(L, snap, s.report);
    if (calm || !a.vans.length) return done();
    const el = $('#day');
    const kd = Math.min(k, Math.max(1, (innerHeight - 200) / L.H));   // показ дня целиком на экране вместе с кнопками
    el.innerHTML = `<div class="cap">${ic(G.WEATHER[snap.wx || 'clear'].ic)} ${dayName(snap.day)}${snap.wx && snap.wx !== 'clear' ? ' · ' + G.WEATHER[snap.wx].name : ''}</div>
      <div class="dayclock"><span>${ic('clock', 18)}<b id="dclk">9:00</b></span><span>${ic('money', 18)}<b id="dsum" class="good">+$0</b></span></div>
      <div class="scene" style="width:${L.W * kd}px;height:${L.H * kd}px"><canvas width="${L.W}" height="${L.H}"></canvas></div>
      <div class="spd"><span class="dim">Скорость</span>${SPEEDS.map(v => `<button data-spd="${v}" class="${v === speed ? 'on' : ''}" aria-pressed="${v === speed}">${v}×</button>`).join('')}<button data-spd="end" class="main">К итогу</button></div>`;
    el.style.display = 'flex';
    const ctx = el.querySelector('canvas').getContext('2d'), t0 = performance.now(), dur = 2400 + Math.min(1600, a.vans.length * 400);
    anim = { stop: () => { if (!anim) return; anim = null; el.style.display = 'none'; el.innerHTML = ''; done(); } };
    let last = t0, ran = 0;   // скорость можно менять на ходу: копим пройденное, а не считаем от начала
    const shown = { clk: '9:00', sum: 0, n: 0 };
    sfx('day');
    const step = now => {
      if (!anim) return;
      ran += Math.max(0, now - last) * speed; last = Math.max(last, now); a.u = Math.min(1, ran / dur);
      X.drawScene(ctx, L, snap, Math.floor((now - t0) / 250), a);
      const mins = Math.floor(a.u * 16) * 30, clk = (9 + Math.floor(mins / 60)) + ':' + (mins % 60 ? '30' : '00'), sum = a.events.reduce((n, e) => n + (a.u >= e.at ? e.pay : 0), 0);
      if (clk !== shown.clk) { shown.clk = clk; const e = $('#dclk'); if (e) e.textContent = clk; }
      if (sum !== shown.sum) { shown.sum = sum; const e = $('#dsum'); if (e) { e.textContent = '+' + usd(sum); e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); } }
      const passed = a.events.filter(e => a.u >= e.at);
      if (passed.length !== shown.n) { shown.n = passed.length; sfx(passed.sort((x, y) => x.at - y.at)[passed.length - 1].bad ? 'miss' : 'coin'); }
      if (a.u >= 1) return setTimeout(() => anim && anim.stop(), 500 / speed);
      requestAnimationFrame(step);
    };
    X.drawScene(ctx, L, snap, 0, a);
    requestAnimationFrame(step);
  }

  function act(name, id, x) {
    const n = Number(id);
    const actions = {
      hire: () => G.hire(s, n),
      hirevan: () => { if (s.cash < 400 + G.VAN_PRICE) return 'Не хватает денег'; const e = G.hire(s, n) || G.buyVan(s); if (!e) toast('Новый мастер в команде, фургон куплен', 'good'); return e; },
      fire: () => confirm('Уволить мастера? Выплата — недельная зарплата.') ? G.fire(s, n) : null,
      raise: () => G.raise(s, n),
      rest: () => G.rest(s, n),
      restall: () => { const l = s.staff.filter(p => p.fatigue >= 70 && !p.rest && !p.course); l.forEach(p => G.rest(s, p.id)); toast('Выходной сегодня: ' + l.length, 'good'); return null; },
      ffday: () => { open({ kind: 'summary', modal: true }); },
      min: () => G.setMin(s, id, Number(x)),
      sign: () => G.sign(s, id),
      upg: () => G.upgrade(s, id),
      comfort: () => G.comfortBuy(s, id),
      office: () => G.moveOffice(s),
      van: () => G.buyVan(s),
      loan: () => G.takeLoan(s),
      repay: () => G.repayLoan(s),
      givevan: () => G.giveVan(s, n),
      takevan: () => G.giveVan(s, ...String(id).split(':').map(Number)),
      giveto: () => { const e = G.assign(s, n, Number(x)); if (!e) tutEvent('assign'); return e; },
      vservall: () => { const l = G.vanInfo(s).fleet.filter(f => f.warn && !f.shop).sort((a, b) => b.wear - a.wear); let k = 0; for (const f of l) if (!G.vanService(s, f.id)) k++; if (k) toast('Фургонов в сервисе: ' + k + '. Вечером будут как новые', 'good'); return k ? null : 'Не хватает денег'; },
      vserv: () => { const was = (s.fleet.find(v => v.id === n) || {}).shop; const e = G.vanService(s, n); if (!e) toast(was ? 'Запись в сервис отменена, деньги вернули' : 'Фургон в сервисе: вечером будет как новый', 'good'); return e; },
    };
    const good = { hire: 'Принят на работу', sign: 'Контракт подписан', upg: 'Куплено', comfort: 'Уже на базе', office: 'Переехали!', van: 'Фургон куплен', givevan: 'Фургон выдан', takevan: 'Фургон пересел к другому мастеру', raise: 'Зарплата поднята, настрой лучше', loan: 'Кредит получен', repay: 'Часть долга возвращена' };
    let after = null;
    if (name === 'tab') { tab = id; zoneFilter = null; sheet = null; scrollTo(0, 0); }
    else if (name === 'start') { foldAll(); s = G.newGame($('#cname').value.trim(), 0, startAs); tab = 'map'; s.tut = { i: 0 }; }
    else if (name === 'startas') { startName = $('#cname').value; startAs = id; }
    else if (name === 'sprint') open({ kind: 'sprint' });
    else if (name === 'toweek') weekPlay();
    else if (name === 'toweeknew') weekNew();
    else if (name === 'tomain') setSlot('main');
    else if (name === 'copyres') { const v = G.sprintView(s), txt = `«Вызов принят», ${weekName(v.key)}: ${v.score.toLocaleString('ru-RU')} очков, звание «${v.rank}». https://moyto.ru/atm/`; try { navigator.clipboard.writeText(txt).then(() => toast('Результат скопирован', 'good'), () => toast(txt)); } catch (e) { toast(txt); } }
    else if (name === 'info') open({ kind: 'info', id });
    else if (name === 'boss') open({ kind: 'boss' });
    else if (name === 'diag') open({ kind: 'diag' });
    else if (name === 'talk') open({ kind: 'talk' });
    else if (name === 'tsay' || name === 'tend') {
      const err = name === 'tsay' ? G.talkSay(s, id) : G.talkEnd(s), v = G.talkView(s);
      if (err) toast(err); else if (v.done) { sheet.fresh = true; sndSet(v.tier === 'bad' ? 'bad' : v.tier === 'base' ? 'miss' : v.tier === 'great' ? 'win' : 'good'); }
      else { const x = v.said[v.said.length - 1].v; sndSet(x > 0 ? 'probe' : x < 0 ? 'dead' : 'tab'); }
    }
    else if (name === 'bench') open({ kind: 'bench' });
    else if (name === 'lotbuy') { const err = G.benchBuy(s, n); if (err) toast(err); else { sheet.fresh = true; sndSet('coin'); } }
    else if (name === 'benchgo') { const err = G.bossDo(s, 'bench'); if (err) toast(err); else tutEvent('bossdo'); }
    else if (name === 'bprobe') { const err = G.benchProbe(s, n); if (err) toast(err); else { sheet.sel = null; sndSet(G.benchView(s).sure ? 'win' : G.benchView(s).nodes[n].seen > 0 ? 'probe' : 'dead'); } }
    else if (name === 'bswap') { const err = G.benchSwap(s, n); if (err) toast(err); else { sheet.sel = null; sndSet(G.benchView(s).nodes[n].swap > 0 ? 'good' : 'bad'); } }
    else if (name === 'benchout') { const err = G.benchOut(s, id); if (err) toast(err); else { sheet.res = true; sheet.fresh = true; sndSet(s.benchRes.ok ? 'win' : 'bad'); } }
    else if (name === 'dsel') { if (sheet) sheet.sel = n; }
    else if (name === 'dprobe') { const err = G.diagProbe(s, n); if (err) toast(err); else { sheet.sel = null; sndSet(G.diagView(s).nodes[n].seen > 0 ? 'probe' : 'dead'); } }
    else if (name === 'dname') { const err = G.diagName(s, n); if (err) toast(err); else { sheet.fresh = true; sndSet(s.boss.diag.done > 0 ? 'win' : 'bad'); } }
    else if (name === 'morning') open({ kind: 'morning' });
    else if (name === 'goal') open({ kind: 'goal' });
    else if (name === 'awards') open({ kind: 'awards' });
    else if (name === 'book') open({ kind: 'book', id: 'cash' });
    else if (name === 'bookk') { sheet.id = id; sheet.w = null; }
    else if (name === 'bookw') sheet.w = n;
    else if (name === 'bookall') sheet.all = !sheet.all;
    else if (name === 'copybook') { const txt = bookText(); try { navigator.clipboard.writeText(txt).then(() => toast('Итоги скопированы', 'good'), () => toast(txt)); } catch (e) { toast(txt); } }
    else if (name === 'rival') open({ kind: 'rival' });
    else if (name === 'rivaldo') { const err = G.rivalDo(s, id); if (err) toast(err); else { toast('Ответ конкуренту выбран', 'good'); open({ kind: 'rival' }); } }
    else if (name === 'perk') open({ kind: 'perk', id: n });
    else if (name === 'perkpick') { const err = G.perkPick(s, n, x); if (err) toast(err); else { toast('Теперь специалист: ' + G.PERKS[x].name.toLowerCase(), 'good'); const w = G.perkWaiting(s)[0]; if (w) open({ kind: 'perk', id: w.id }); else sheet = null; } }
    else if (name === 'lead') open({ kind: 'lead' });
    else if (name === 'leadtake') { const err = G.leadTake(s); sheet = null; tab = 'map'; toast(err || 'Новый клиент на карте — первая заявка уже пришла', err ? '' : 'good'); }
    else if (name === 'leadno') { G.leadDecline(s); sheet = null; toast('Отказали. Спросит снова позже'); }
    else if (name === 'plan') open({ kind: 'plan' });
    else if (name === 'night') open({ kind: 'night' });
    else if (name === 'livery') open({ kind: 'livery' });
    else if (name === 'paint') { if (sheet && sheet.kind === 'livery') sheet.paint = Object.assign({}, sheet.paint, { [id]: x }); }
    else if (name === 'paintgo') { const err = G.setLivery(s, sheet && sheet.paint); toast(err || 'Фургоны блестят свежей краской', err ? '' : 'good'); }
    else if (name === 'tale') open({ kind: 'tale' });
    else if (name === 'talepick') { const r = G.talePick(s, n); if (r.err) toast(r.err); else { open({ kind: 'tale', res: r }); sndSet(r.end && r.end.good ? 'peak' : r.k ? 'good' : 'tap'); } }
    else if (name === 'dutynext') { const err = G.dutyNext(s, n); if (err) toast(err); }
    else if (name === 'dutyall') { const err = G.dutySpread(s); toast(err || 'Дежурят по очереди', err ? '' : 'good'); }
    else if (name === 'dutyno') { for (let i = 0; i < 5; i++) G.dutySet(s, i, 0); toast('Ночью никто не дежурит'); }
    else if (name === 'planto') { sheet.from = n; }
    else if (name === 'planoff') { const err = G.planOff(s, n, +x); if (err) toast(err); }
    else if (name === 'planall') { G.planSpread(s); toast('Каждому свой выходной раз в неделю', 'good'); }
    else if (name === 'planno') { G.planClear(s); toast('Выходные по графику сняты'); }
    else if (name === 'plango') { if (id === 'cash') open({ kind: 'info', id: 'cash' }); else if (['hot', 'proj', 'lead', 'cup', 'goal', 'rival', 'sprint'].includes(id)) open({ kind: id }); else if (id) { tab = id; sheet = null; scrollTo(0, 0); } }
    else if (name === 'cup') open({ kind: 'cup' });
    else if (name === 'cupgo') { const err = G.cupEnter(s, n); toast(err || 'Заявка подана. Впереди неделя подготовки', err ? '' : 'good'); open({ kind: 'cup' }); }
    else if (name === 'cupno') { G.cupSkip(s); sheet = null; toast('Пропускаем. Следующий чемпионат через сезон'); }
    else if (name === 'cupdrill') { const err = G.cupDrill(s); if (err) toast(err); }
    else if (name === 'cupplay') { const err = G.cupPlay(s, id); if (err) toast(err); else { const v = G.cupView(s); sheet.fresh = true; sndSet(v.st === 'done' ? (v.place === 1 ? 'peak' : v.place <= 3 ? 'win' : 'miss') : v.own[v.own.length - 1].ok ? 'good' : 'bad'); } }
    else if (name === 'hot') open({ kind: 'hot' });
    else if (name === 'hottake') { const err = G.hotTake(s); toast(err || 'Дежурство за нами. Проверьте детали', err ? '' : 'good'); open({ kind: 'hot' }); }
    else if (name === 'hotno') { G.hotSkip(s); sheet = null; toast('Пропускаем. Следующий горячий день будет через месяц-другой'); }
    else if (name === 'hotbuy') { const err = G.hotBuy(s); toast(err || 'Детали приедут завтра утром', err ? '' : 'good'); }
    else if (name === 'hotgo') { tab = 'tickets'; sheet = null; scrollTo(0, 0); }
    else if (name === 'proj') open({ kind: 'proj' });
    else if (name === 'projtake') { const err = G.projTake(s); if (err) toast(err); else toast('Заказ взят — поставьте на него мастеров', 'good'); open({ kind: 'proj' }); }
    else if (name === 'projno') { G.projDecline(s); sheet = null; toast('Отказались. Предложат снова через несколько недель'); }
    else if (name === 'projtog') { const err = G.projToggle(s, n); if (err) toast(err); }
    else if (name === 'move') open({ kind: 'move' });
    else if (name === 'branch') open({ kind: 'branch' });
    else if (name === 'desk') open({ kind: 'desk' });
    else if (name === 'deskopen') { const err = G.deskOpen(s); if (err) toast(err); else { if (s.upgrades.dispatcher) G.dispatch(s); toast('Направление открыто: первые заявки уже пришли', 'good'); open({ kind: 'desk' }); } }
    else if (name === 'deskclose') { if (confirm('Свернуть «' + G.DESK.name + '»? Почта, приёмная и больницы уйдут, деньги за открытие не вернут.')) { const err = G.deskClose(s); if (err) toast(err); else { toast('Направление свёрнуто', 'good'); sheet = null; } } }
    else if (name === 'bopen') { const err = G.branchOpen(s); if (err) toast(err); else { toast('Мастерская открыта — переведите туда мастера', 'good'); open({ kind: 'branch' }); } }
    else if (name === 'bclose') { if (confirm('Закрыть мастерскую в Акроне? Её клиенты уйдут, деньги за открытие не вернут.')) { const err = G.branchClose(s); if (err) toast(err); else { toast('Мастерская закрыта'); sheet = null; } } }
    else if (name === 'bmove') { const p = s.staff.find(q => q.id === n), err = G.branchMove(s, n); if (err) toast(err); else { if (s.upgrades.dispatcher) G.dispatch(s); toast(p.name + (p.at ? ' теперь работает в Акроне' : ' снова в Кливленде') + (s.upgrades.dispatcher ? '' : ' — раздайте заявки заново'), 'good'); if (sheet && sheet.kind === 'who' && x !== 'who') sheet = null; } }
    else if (name === 'goalpick') { const err = G.goalPick(s, id); if (err) toast(err); else { toast('Цель выбрана — счёт виден над картой', 'good'); open({ kind: 'goal' }); } }
    else if (name === 'summary') open({ kind: 'summary', modal: true });
    else if (name === 'mline') {
      const l = G.morning(s)[n];
      if (!l) sheet = null; else if (l.k === 'boss') open({ kind: 'boss' }); else if (l.k === 'lots') open({ kind: 'bench' }); else if (l.k === 'goal') open({ kind: 'goal' }); else if (l.k === 'rival') open({ kind: 'rival' }); else if (l.k === 'lead') open({ kind: 'lead' }); else if (l.k === 'hot') open({ kind: 'hot' }); else if (l.k === 'cup') open({ kind: 'cup' }); else if (l.k === 'tale') open({ kind: 'tale' }); else if (l.k === 'plan') open({ kind: 'plan' }); else if (l.k === 'night') open({ kind: 'night' }); else if (l.k === 'branch') open({ kind: 'branch' }); else if (l.k === 'desk') open({ kind: 'desk' }); else if (l.k === 'perk') open({ kind: 'perk', id: l.tech }); else if (l.k === 'proj') open({ kind: 'proj' }); else if (l.k === 'wx') open({ kind: 'info', id: 'wx' }); else if (l.tab === 'vans') open({ kind: 'info', id: 'vans' }); else if (l.tab === 'cash') open({ kind: 'info', id: 'cash' });
      else if (l.k === 'part' && G.problems(s).filter(p => p.k === 'part').length === 1) open({ kind: 'prob', p: G.problems(s).find(p => p.k === 'part') });
      else if (['fresh', 'parts', 'payday', 'due', 'nobody', 'part', 'hands', 'star'].includes(l.k)) { if (l.k === 'hands' && l.tab === 'firm') firmOpen.base = true; tab = l.tab; sheet = null; scrollTo(0, 0); }
      else open({ kind: 'prob', p: l });
    }
    else if (name === 'bossdo') { const err = G.bossDo(s, id); if (err) toast(err); else { toast('Решено: ' + s.boss.title.toLowerCase(), 'good'); sheet = null; } }
    else if (name === 'forceday' || name === 'autorun') { if (name === 'autorun') G.autoAssign(s); sheet = null; save(); render(); return runDay(true); }
    else if (name === 'order') { const err = G.setOrder(s, id); if (err) toast(err); else { G.dispatch(s); toast('Приказ принят: ' + G.ORDERS[id].name.toLowerCase(), 'good'); } }
    else if (name === 'autoserv') { s.autoServ = !s.autoServ; toast(s.autoServ ? 'Диспетчер следит за износом фургонов' : 'Фургоны в сервис записываете сами', 'good'); }
    else if (name === 'autopm') { s.autoPm = !s.autoPm; if (s.autoPm) { G.dispatch(s); const n = s.staff.filter(p => p.pm).length; toast(n ? 'На осмотр сегодня едут: ' + n : 'Сегодня свободных часов на осмотр нет', 'good'); } else toast('Осмотры назначаете сами'); }
    else if (name === 'mode') { const err = G.setMode(s, n, x); if (err) toast(err); }
    else if (name === 'shortrun') {
      const w = G.partShort(s), all = id === 'all';
      if (w) { if (s.cash < (all ? w.costAll : w.costRest)) { toast('Не хватает денег'); return render(); } for (const x of w.list) { if (all) for (let i = 0; i < x.hotN; i++) G.buyPart(s, x.part, true); for (let i = 0; i < x.rest; i++) G.buyPart(s, x.part); } if (all) G.autoAssign(s); }
      sheet = null; save(); render(); return runDay('part');
    }
    else if (name === 'rushrun' || name === 'partgo') { if (name === 'rushrun') { const err = G.rushMissing(s); if (err) { toast(err); return render(); } } sheet = null; save(); render(); return runDay('part'); }
    else if (name === 'buy' || name === 'buy3' || name === 'rush') { if (!buyList([{ part: id, n: name === 'buy3' ? 3 : 1, rush: name === 'rush' }])) name = ''; }
    else if (name === 'needmix') { const N = G.partNeed(s, id); name = buyList([{ part: id, n: N.hotN, rush: true }, { part: id, n: N.rest, rush: false }]) ? 'buy' : ''; }
    else if (name === 'needbuy' || name === 'needrush') { const N = G.partNeed(s, id), r = name === 'needrush'; name = buyList([{ part: id, n: r ? N.today : N.later, rush: r }]) ? 'buy' : ''; }
    else if (name === 'undo') { const L = lastBuy; lastBuy = null; const err = !L || L.game !== s ? 'Отменять нечего' : G.unbuy(s, L.list, L.day); toast(err || 'Заказ отменён, деньги вернули', err ? '' : 'good'); }
    else if (name === 'qfirst') { const err = G.queueFirst(s, n); toast(err || 'Эта заявка теперь первая', err ? '' : 'good'); }
    else if (name === 'qdue') { const err = G.queueByDue(s, n); toast(err || 'Очередь выстроена по срокам', err ? '' : 'good'); }
    else if (name === 'latelist') { const F = G.forecast(s); open({ kind: 'tickets', title: ic('clock') + ' Не успеть к сроку', rescue: true, ids: s.tickets.filter(t => (F[t.id] || {}).late).map(t => t.id) }); }
    else if (name === 'rescue') {
      const R = G.rescue(s, true), F = G.forecast(s);
      lastPlan = { snap: R.snap, day: s.day, game: s };
      if (sheet) { if (R.left) sheet.ids = s.tickets.filter(t => (F[t.id] || {}).late).map(t => t.id); else sheet = null; }
      toast(R.left ? 'Успеем: ' + R.saved + ', не успеть: ' + R.left : 'Теперь всё по срокам', 'good', false, { act: 'unrescue', text: 'Отменить' });
    }
    else if (name === 'unrescue') { const P = lastPlan; lastPlan = null; const ok = P && P.game === s && P.day === s.day; if (ok) G.rescueBack(s, P.snap); toast(ok ? 'Вернули прежний план' : 'Отменять нечего', ok ? 'good' : ''); }
    else if (name === 'probauto') { const f = () => s.tickets.filter(t => !t.tech).length, was = f(); G.autoAssign(s); const k = was - f(); autoToast(k); }
    else if (name === 'partsfix') { const f = G.partsFix(s), err = G.partsFixDo(s); if (err) toast(err); else toast((f.n ? 'Заказано деталей: ' + f.n + ' — приедут завтра' : 'Запас поставлен') + (f.keep && f.n ? '. Склад будет держать запас' : ''), 'good'); }
    else if (name === 'keepmiss') { const got = G.keepMissing(s); if (got.length) toast('Склад будет держать запас: ' + got.join(', '), 'good'); }
    else if (name === 'help') open({ kind: 'help' });
    else if (name === 'snd') { if (window.Sfx) { toast(window.Sfx.toggle() ? 'Звук включён' : 'Звук выключен', 'good'); } }
    else if (name === 'tutstart') { s.tut = { i: 0 }; s.tutOffer = false; sheet = null; tab = 'map'; scrollTo(0, 0); }
    else if (name === 'tutskip') tutNext();
    else if (name === 'tutoff' || name === 'tutno') { const was = s.tut; s.tut = null; s.tutOffer = false; if (was) toast('Обучение можно пройти заново: кнопка «?» вверху', 'good'); }
    else if (name === 'reset' && !s.over) open({ kind: 'newgame' });
    else if (name === 'reset' || name === 'newgo') {
      if (slot === 'week') weekNew(); else { if (s && !s.over && !keepPrev()) LS.set(KEY + '-prev', JSON.stringify(s)); s = null; sheet = null; LS.del(KEY); scrollTo(0, 0); }
    }
    else if (name === 'setup') { if (setup) { const p = setup; setup = null; fillSetup(); p.prompt(); } }
    else if (name === 'prevback') { const p = prevGame(); if (p) { if (s && !s.over) LS.set(KEY + '-prev', JSON.stringify(s)); else LS.del(KEY + '-prev'); s = p; sheet = s.event ? { kind: 'event', modal: true, fresh: true } : null; tab = 'map'; toast('С возвращением: ' + s.company, 'good'); } }
    else if (name === 'close') { const was = sheet; sheet = null; if (was && (was.kind === 'summary' || was.kind === 'ff' || (was.kind === 'final' && was.then))) { if (was.kind === 'summary') id = 'summary'; if (was.kind !== 'final' && finalLevel() > (s.finale || 0)) { s.finale = finalLevel(); open({ kind: 'final', modal: true, then: true }); sndSet('win'); } else if (s.event) open({ kind: 'event', modal: true }); else if (!s.over) { tab = 'map'; open({ kind: 'morning' }); } } }
    else if (name === 'choose') { const err = G.choose(s, n); if (err) toast(err); else { sheet = null; if (!s.over && s.report && s.report.day === s.day - 1) { tab = 'map'; open({ kind: 'morning' }); } } }
    else if (name === 'final') open({ kind: 'final' });
    else if (name === 'savefile') saveFile();
    else if (name === 'loadfile') pickFile();
    else if (name === 'mark') open({ kind: 'tickets', ids: id.split(',').map(Number) });
    else if (name === 'who') open({ kind: 'who', id: n });
    else if (name === 'home') open({ kind: 'home' });
    else if (name === 'room') open({ kind: 'room', id });
    else if (name === 'zone') {
      const here = X.place(sceneSize().L, s).filter(w => w.zone === id).map(w => w.p);
      open({ kind: 'tickets', title: ic('pin') + ' ' + G.ZONES[id].name, ids: s.tickets.filter(t => t.zone === id).map(t => t.id), people: here.length ? '<p class="dim">Сюда едут:</p>' + here.map(person).join('') : s.tickets.some(t => t.zone === id) ? '<p class="acc">Сюда пока никто не едет.</p>' : '' });
    }
    else if (name === 'prob' && (G.problems(s)[n] || {}).k === 'proj') open({ kind: 'proj' });
    else if (name === 'prob' && ['due', 'nobody'].includes((G.problems(s)[n] || {}).k)) {   // сразу сами заявки: мастера можно выбрать тут же
      const p = G.problems(s)[n], list = s.tickets.filter(t => t.zone === p.zone && (p.k === 'nobody' || t.due <= s.day)).sort((a, b) => !!a.tech - !!b.tech || a.due - b.due);
      open({ kind: 'tickets', title: ic(p.ic) + ' ' + G.ZONES[p.zone].name + (p.k === 'due' ? ': срок сегодня' : ': никто не едет'), ids: list.map(t => t.id), auto: true });
    }
    else if (name === 'probs') {
      const g = probGroups(G.problems(s)).find(q => q.k === id);
      if (g && (id === 'due' || id === 'nobody')) open({ kind: 'tickets', title: ic(PROBS[id][1]) + ' ' + (id === 'due' ? 'Срок сегодня' : 'Никто не едет'), ids: probTickets(g).map(t => t.id), auto: true });
      else open({ kind: 'probs', k: id });
    }
    else if (name === 'prob') open({ kind: 'prob', p: G.problems(s)[n] || { ic: 'check', text: 'Уже решено.', tab: 'map' } });
    else if (name === 'nozone') zoneFilter = null;
    else if (name === 'sumall') { if (sheet) sheet.all = !sheet.all; }
    else if (name === 'pmore') moreOpen[id] = !moreOpen[id];
    else if (name === 'fsec') firmOpen[id] = !firmOpen[id];
    else if (name === 'go') {
      if (id === 'staff' && x && x[0] === 'p' && sheet) moreOpen[x.slice(1)] = true;
      if (id === 'store' && x) moreOpen[x] = true;
      if (id === 'firm' && x && x[0] === 's') firmOpen[x.slice(1)] = true;
      tab = id; sheet = null; zoneFilter = x && x[0] === 'z' ? x.slice(1) : null;
      after = () => { const el = x && (x[0] === 'p' || id === 'firm') && document.getElementById(x); if (el) { el.scrollIntoView({ block: id === 'firm' ? 'start' : 'center' }); el.classList.add('flash'); } else scrollTo(0, 0); };
    }
    else if (actions[name]) { const err = actions[name](); if (err) { toast(err); name = ''; } else { if (good[name]) toast(good[name], 'good'); if (name === 'office') sheet = null; if (name === 'upg' && id === 'dispatcher') open({ kind: 'room', id: 'disp' }); } }
    if (s && name) tutEvent(name === 'close' ? 'close' : name, id);
    if (s) save();
    render();
    if (after) after();
  }

  document.addEventListener('click', e => {
    if (anim) { const b = e.target.closest('[data-spd]'); if (b && b.dataset.spd !== 'end') setSpeed(Number(b.dataset.spd)); else if (b || !e.target.closest('.spd')) anim.stop(); return; }
    const b = e.target.closest('button[data-act],rect[data-act]');
    if (b) { sndSet(b.dataset.act === 'tab' ? 'tab' : 'tap'); return act(b.dataset.act, b.dataset.id, b.dataset.x); }
    if (e.target.id === 'sheet' && sheet && !sheet.modal) act('close');
  });
  document.addEventListener('change', e => {
    const el = e.target;
    let err = null;
    if (el.dataset.ticket) { err = G.assign(s, Number(el.dataset.ticket), Number(el.value)); if (!err && Number(el.value)) tutEvent('assign'); }
    else if (el.dataset.boss && el.value) { err = G.bossDo(s, el.dataset.boss, Number(el.value)); if (!err) { toast('Решено: ' + s.boss.title.toLowerCase(), 'good'); sheet = null; tutEvent('bossdo'); if (G.diagView(s)) open({ kind: 'diag' }); else if (G.talkView(s)) open({ kind: 'talk' }); } }
    else if (el.dataset.van && el.value) { err = G.giveVan(s, Number(el.dataset.van), Number(el.value)); if (!err) toast('Фургон пересел к другому мастеру', 'good'); }
    else if (el.dataset.train && el.value) err = G.train(s, Number(el.dataset.train), el.value);
    else if (el.dataset.mate) { err = G.pairSet(s, Number(el.dataset.mate), Number(el.value)); if (!err && el.value) toast('Пара собрана: едут в одном фургоне', 'good'); }
    else if (el.dataset.pm) { err = G.pmSet(s, Number(el.dataset.pm), el.value); if (!err && el.value) toast('Осмотр назначен: мастер заедет после заявок', 'good'); }
    else return;
    if (err) toast(err);
    save(); render();
  });
  // Клавиши: те же кнопки, что и на экране; печать в полях и сочетания с Ctrl не трогаем. По коду клавиши, чтобы раскладка не мешала.
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
    const c = e.code, at = document.activeElement, enter = c === 'Enter' || c === 'NumpadEnter' || c === 'Space';
    if (at && /^(INPUT|SELECT|TEXTAREA|SUMMARY)$/.test(at.tagName) && c !== 'Escape') return;
    if (!s) return;
    if (anim && /^(Digit|Numpad)[124]$/.test(c)) { e.preventDefault(); return setSpeed(Number(c.slice(-1))); }
    if (anim) { if (enter || c === 'Escape') { e.preventDefault(); if (!e.repeat) anim.stop(); } return; }
    const press = b => { e.preventDefault(); if (b && !b.disabled && !e.repeat) b.click(); };
    const num = /^(?:Digit|Numpad)([1-9])$/.exec(c);
    if (sheet) {
      if (c === 'Escape') { if (!sheet.modal || $('#sheet .main[data-act=close]')) { e.preventDefault(); if (!e.repeat) act('close'); } return; }
      if (num) { const l = document.querySelectorAll('#sheet .topt, #sheet [data-act=choose]'); if (l[num[1] - 1]) press(l[num[1] - 1]); return; }
      if (enter && !(at && at.closest('#sheet') && at.tagName === 'BUTTON')) press($('#sheet .main[data-act=close]'));   // платные кнопки Enter сам не нажимает
      return;
    }
    if (num) return press(document.querySelectorAll('nav [data-act=tab]')[num[1] - 1]);
    if (c === 'KeyA') return press($('#auto'));
    if (c === 'KeyS' && !s.over) { e.preventDefault(); return act('morning'); }
    if (c === 'KeyG' && !s.over) { e.preventDefault(); return act('plan'); }
    if (enter && (!at || at === document.body || at.id === 'next')) press($('#next'));
  });
  $('#next').addEventListener('click', e => { e.stopPropagation(); sndSet('tap'); runDay(); });
  $('#auto').addEventListener('click', () => {
    sndSet('tap');
    if (canFF()) return runFF();
    const free = s.tickets.filter(t => !t.tech).length;
    G.autoAssign(s); save(); render();
    const n = free - s.tickets.filter(t => !t.tech).length;
    autoToast(n);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && anim) anim.stop(); setTicker(); });
  let rz;
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (!anim) render(); }, 200); });

  window.__game = { get state() { return s; }, get anim() { return !!anim; }, get sheet() { return sheet && sheet.kind; }, get tut() { return s && s.tut ? s.tut.i : null; }, get tab() { return tab; }, render, show(o) { open(o); render(); }, set state(v) { if (v !== s) foldAll(); s = v; save(); render(); } };
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); setup = e; fillSetup(); });
  addEventListener('appinstalled', () => { setup = null; fillSetup(); toast('Игра установлена, ищите её на экране телефона', 'good'); });
  if (/^https?:/.test(location.protocol) && navigator.serviceWorker) navigator.serviceWorker.register('sw.js').catch(() => {});
  X.onart = () => { if (s && !anim) { drawMap(); drawLive(); } };
  if (s && s.event) open({ kind: 'event', modal: true });
  try { render(); } catch (e) {   // сохранение прочиталось, но не рисуется: копию в сторону, игра начинается с заставки
    LS.set(KEY + '-bad', LS.get(slotKey()) || ''); badSave = true; s = null; sheet = null; render(); console.error(e);
  }
  if (badSave) toast('Сохранённая партия не открылась. Её копия осталась в браузере');
})();
