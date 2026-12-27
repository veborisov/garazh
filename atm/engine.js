// Правила игры: только состояние и расчёты, без страницы (так же гоняется в node).
(function (root) {
  'use strict';

  const VERSION = '0.1';
  const DAY_HOURS = 8;

  const SKILLS = { atm: 'Банкоматы', pos: 'POS', net: 'Софт и сеть' };

  const PARTS = {
    reader:    { name: 'Картридер',         price: 140 },
    dispenser: { name: 'Диспенсер купюр',   price: 620 },
    printer:   { name: 'Термопринтер',      price: 90 },
    screen:    { name: 'Экран',             price: 180 },
    pinpad:    { name: 'PIN-пад',           price: 160 },
  };

  // dev: ATM или POS; skill: какой навык нужен; part: запчасть или null
  const FAULTS = [
    { dev: 'ATM', name: 'Замятие в картридере',     skill: 'atm', diff: 1, hours: 1,   pay: 160, part: null },
    { dev: 'ATM', name: 'Картридер не читает карты', skill: 'atm', diff: 2, hours: 1.5, pay: 340, part: 'reader' },
    { dev: 'ATM', name: 'Не выдаёт купюры',         skill: 'atm', diff: 3, hours: 2.5, pay: 1050, part: 'dispenser' },
    { dev: 'ATM', name: 'Не печатает чек',          skill: 'atm', diff: 1, hours: 1,   pay: 230, part: 'printer' },
    { dev: 'ATM', name: 'Разбит экран',             skill: 'atm', diff: 2, hours: 2,   pay: 420, part: 'screen' },
    { dev: 'ATM', name: 'Завис, ошибка софта',      skill: 'net', diff: 3, hours: 2,   pay: 390, part: null },
    { dev: 'ATM', name: 'Подозрение на скиммер',    skill: 'net', diff: 4, hours: 1.5, pay: 520, part: null, cert: true },
    { dev: 'POS', name: 'Терминал не включается',   skill: 'pos', diff: 2, hours: 1,   pay: 180, part: null },
    { dev: 'POS', name: 'Не печатает чек',          skill: 'pos', diff: 1, hours: 0.5, pay: 190, part: 'printer' },
    { dev: 'POS', name: 'Не принимает PIN',         skill: 'pos', diff: 2, hours: 1,   pay: 320, part: 'pinpad' },
    { dev: 'POS', name: 'Нет связи с банком',       skill: 'net', diff: 2, hours: 1,   pay: 210, part: null },
    { dev: 'POS', name: 'Настроить новую кассу',    skill: 'net', diff: 3, hours: 3,   pay: 460, part: null },
  ];

  const CLIENTS = [
    { name: 'Lakeside Diner',        dev: 'POS', miles: 6 },
    { name: 'Buckeye Gas & Go',      dev: 'any', miles: 11 },
    { name: 'Maple Street Market',   dev: 'any', miles: 4 },
    { name: 'Cuyahoga Credit Union', dev: 'ATM', miles: 9 },
    { name: 'Erie Pharmacy',         dev: 'POS', miles: 15 },
    { name: 'Parma Bowling Lanes',   dev: 'any', miles: 13 },
    { name: 'Akron Truck Stop',      dev: 'any', miles: 39 },
    { name: 'Lorain Savings Bank',   dev: 'ATM', miles: 30 },
    { name: 'Tower City Food Court', dev: 'POS', miles: 2 },
    { name: 'Sandusky Fun Park',     dev: 'any', miles: 61 },
  ];

  const COURSES = [
    { id: 'atm',  name: 'Железо банкоматов',      cost: 900,  days: 3, gain: { atm: 14 } },
    { id: 'pos',  name: 'POS-терминалы',          cost: 600,  days: 2, gain: { pos: 14 } },
    { id: 'net',  name: 'Софт и сети',            cost: 800,  days: 3, gain: { net: 14 } },
    { id: 'cert', name: 'Сертификат по защите карт', cost: 2400, days: 5, gain: { net: 6 }, cert: true, need: { net: 45 } },
  ];

  const OFFICES = [
    { name: 'Гараж в Парме', rent: 250,  staff: 3,  cost: 0 },
    { name: 'Офис на Euclid Ave', rent: 700,  staff: 7,  cost: 9000 },
    { name: 'Сервисный центр', rent: 1800, staff: 14, cost: 45000 },
  ];

  const UPGRADES = {
    dispatcher: { name: 'Диспетчер', desc: 'Сам раздаёт заявки по мастерам. Зарплата $650 в неделю.', cost: 1500, weekly: 650 },
    lab:        { name: 'Ремонтный стенд', desc: 'Чинит снятые узлы: запчасти дешевле на 35%.', cost: 7000, weekly: 0 },
    gps:        { name: 'GPS и маршруты', desc: 'Дорога занимает на треть меньше времени.', cost: 3500, weekly: 0 },
  };

  const CONTRACTS = [
    { id: 'gas',   name: 'Сеть АЗС Buckeye',       weekly: 900,  rep: 25, staff: 2, cert: 0, calls: 0.8 },
    { id: 'super', name: 'Супермаркеты Great Lakes', weekly: 2100, rep: 45, staff: 4, cert: 0, calls: 1.6 },
    { id: 'bank',  name: 'Банк First Erie',        weekly: 4800, rep: 65, staff: 6, cert: 2, calls: 2.5 },
  ];

  const FIRST = ['Mike', 'Sarah', 'Devon', 'Maria', 'Tyrone', 'Kevin', 'Priya', 'Luis', 'Hannah', 'Greg', 'Olga', 'Sam', 'Rachel', 'Andre', 'Wei', 'Dolores'];
  const LAST = ['Novak', 'Carter', 'Reyes', 'Kowalski', 'Brooks', 'Nguyen', 'Miller', 'Patel', 'Sullivan', 'Jackson', 'Horvat', 'Lee', 'Bennett', 'Diaz'];

  // Случайные числа с сохраняемым зерном: партию можно повторить.
  function rnd(s) {
    s.seed = (s.seed + 0x6D2B79F5) | 0;
    let t = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const rint = (s, a, b) => a + Math.floor(rnd(s) * (b - a + 1));
  const pick = (s, arr) => arr[Math.floor(rnd(s) * arr.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function makePerson(s, level) {
    const base = () => clamp(rint(s, 8, 32) + level, 5, 90);
    const p = {
      id: ++s.nextId,
      name: pick(s, FIRST) + ' ' + pick(s, LAST),
      atm: base(), pos: base(), net: base(),
      cert: false, morale: 75, fatigue: 0, busy: 0, queue: [], done: 0, course: null,
    };
    const main = pick(s, ['atm', 'pos', 'net']);
    p[main] = clamp(p[main] + rint(s, 12, 26), 5, 95);
    p.salary = Math.round((420 + (p.atm + p.pos + p.net) * 3.6) / 10) * 10;
    return p;
  }

  function newGame(company, seed) {
    const s = {
      v: VERSION, company: company || 'Lake Erie Terminal Service', seed: seed || (Date.now() % 2147483647),
      day: 1, cash: 14000, rep: 20, office: 0, vans: 1, upgrades: {}, contracts: [], loan: 0,
      parts: { reader: 1, dispenser: 0, printer: 2, screen: 0, pinpad: 1 }, orders: [],
      staff: [], market: [], tickets: [], log: [], nextId: 0, over: null,
      stats: { done: 0, failed: 0, late: 0, earned: 0 }, week: { income: 0, costs: 0 }, lastWeek: null,
      history: [],
    };
    const first = makePerson(s, 8);
    first.salary = 620;
    s.staff.push(first);
    refreshMarket(s);
    for (let i = 0; i < 3; i++) spawnTicket(s);
    note(s, 'Фирма «' + s.company + '» открылась. Первый мастер: ' + first.name + '.');
    return s;
  }

  function note(s, text, kind) {
    s.log.unshift({ day: s.day, text, kind: kind || '' });
    if (s.log.length > 80) s.log.length = 80;
  }

  function money(s, amount) {
    s.cash += amount;
    if (amount >= 0) s.week.income += amount; else s.week.costs -= amount;
  }

  function refreshMarket(s) {
    s.market = [];
    const level = Math.floor(s.rep / 5);
    for (let i = 0; i < 3; i++) s.market.push(makePerson(s, i === 0 ? 0 : level));
  }

  function spawnTicket(s, contract) {
    const client = contract
      ? { name: contract.name, dev: contract.id === 'bank' ? 'ATM' : 'any', miles: rint(s, 3, 35) }
      : pick(s, CLIENTS);
    // Новичку не несут сложное: трудность растёт вместе с репутацией.
    const maxDiff = s.rep < 20 ? 2 : s.rep < 40 ? 3 : 4;
    const pool = FAULTS.filter(f => (client.dev === 'any' || f.dev === client.dev) && f.diff <= maxDiff);
    const f = pick(s, pool);
    const sla = rint(s, 2, 4);
    const pay = contract ? Math.round(f.pay * 0.35) : Math.round(f.pay * (0.85 + rnd(s) * 0.3) * (1 + s.rep / 400));
    s.tickets.push({
      id: ++s.nextId, client: client.name, miles: client.miles, dev: f.dev, fault: f.name,
      skill: f.skill, diff: f.diff, hours: f.hours, left: null, pay, part: f.part, cert: !!f.cert,
      due: s.day + sla - 1, tech: null, contract: contract ? contract.id : null,
    });
  }

  const travelHours = (s, t) => (t.miles / 30) * (s.upgrades.gps ? 0.66 : 1) + 0.25;

  function chance(tech, t) {
    const c = 0.62 + (tech[t.skill] - t.diff * 18) / 80 - tech.fatigue / 400 + (tech.morale - 70) / 500;
    return clamp(c, 0.08, 0.98);
  }

  // Сколько часов займёт заявка у этого мастера вместе с дорогой.
  function jobHours(s, tech, t) {
    const speed = 1.35 - tech[t.skill] / 140;
    return travelHours(s, t) + t.hours * speed;
  }

  const queuedHours = (s, tech) => tech.queue.reduce((sum, id) => {
    const t = s.tickets.find(x => x.id === id);
    return sum + (t ? (t.left != null ? t.left : jobHours(s, tech, t)) : 0);
  }, 0);

  const mobile = s => Math.min(s.vans, s.staff.length);
  const hasVan = (s, tech) => s.staff.indexOf(tech) < s.vans;

  function assign(s, ticketId, techId) {
    const t = s.tickets.find(x => x.id === ticketId);
    if (!t) return 'Заявки уже нет';
    const old = s.staff.find(p => p.id === t.tech);
    if (old) old.queue = old.queue.filter(id => id !== t.id);
    t.tech = null; t.left = null;
    if (!techId) return null;
    const tech = s.staff.find(p => p.id === techId);
    if (!tech) return 'Нет такого мастера';
    if (tech.course) return tech.name + ' на учёбе';
    if (!hasVan(s, tech)) return 'У мастера нет фургона';
    if (t.cert && !tech.cert) return 'Нужен сертификат по защите карт';
    t.tech = tech.id;
    tech.queue.push(t.id);
    return null;
  }

  // Диспетчер: сначала горящие и дорогие, каждому мастеру не больше рабочего дня.
  function autoAssign(s) {
    const open = s.tickets.filter(t => !t.tech).sort((a, b) => a.due - b.due || b.pay - a.pay);
    for (const t of open) {
      if (t.part && s.parts[t.part] < 1) continue;
      let best = null, bestScore = 0;
      for (const p of s.staff) {
        if (p.course || !hasVan(s, p) || (t.cert && !p.cert)) continue;
        if (queuedHours(s, p) + jobHours(s, p, t) > DAY_HOURS + 1) continue;
        const c = chance(p, t);
        if (c < 0.45) continue;
        const score = c - queuedHours(s, p) / 40;
        if (score > bestScore) { bestScore = score; best = p; }
      }
      if (best) assign(s, t.id, best.id);
    }
  }

  const partPrice = (s, key) => Math.round(PARTS[key].price * (s.upgrades.lab ? 0.65 : 1));

  function buyPart(s, key) {
    const price = partPrice(s, key);
    if (s.cash < price) return 'Не хватает денег';
    money(s, -price);
    s.orders.push({ part: key, day: s.day + 1 });
    return null;
  }

  function hire(s, id) {
    const i = s.market.findIndex(p => p.id === id);
    if (i < 0) return 'Кандидат уже ушёл';
    if (s.staff.length >= OFFICES[s.office].staff) return 'Нет места: нужен офис побольше';
    const fee = 400;
    if (s.cash < fee) return 'Не хватает денег';
    money(s, -fee);
    const p = s.market.splice(i, 1)[0];
    s.staff.push(p);
    note(s, 'Новый сотрудник: ' + p.name + '.', 'good');
    return null;
  }

  function release(s, p) {
    for (const id of p.queue) {
      const t = s.tickets.find(x => x.id === id);
      if (t) { t.tech = null; t.left = null; }
    }
    p.queue = [];
  }

  function fire(s, id) {
    const p = s.staff.find(x => x.id === id);
    if (!p) return 'Нет такого мастера';
    release(s, p);
    s.staff = s.staff.filter(x => x !== p);
    money(s, -p.salary);
    for (const x of s.staff) x.morale = clamp(x.morale - 6, 0, 100);
    note(s, p.name + ': увольнение, выплата $' + p.salary + '.', 'bad');
    return null;
  }

  function raise(s, id) {
    const p = s.staff.find(x => x.id === id);
    if (!p) return 'Нет такого мастера';
    p.salary = Math.round(p.salary * 1.1 / 10) * 10;
    p.morale = clamp(p.morale + 15, 0, 100);
    return null;
  }

  function train(s, id, courseId) {
    const p = s.staff.find(x => x.id === id);
    const c = COURSES.find(x => x.id === courseId);
    if (!p || !c) return 'Нет такого курса';
    if (p.course) return p.name + ' уже учится';
    if (c.cert && p.cert) return 'Сертификат уже есть';
    if (c.need && Object.keys(c.need).some(k => p[k] < c.need[k])) return 'Нужно «Софт и сеть» не ниже ' + c.need.net;
    if (s.cash < c.cost) return 'Не хватает денег';
    money(s, -c.cost);
    release(s, p);
    p.course = { id: c.id, left: c.days };
    note(s, p.name + ' — на курсе «' + c.name + '» (' + c.days + ' дн.).');
    return null;
  }

  const VAN_PRICE = 4500;
  function buyVan(s) {
    if (s.cash < VAN_PRICE) return 'Не хватает денег';
    money(s, -VAN_PRICE);
    s.vans++;
    note(s, 'Куплен подержанный фургон.', 'good');
    return null;
  }

  function moveOffice(s) {
    const next = OFFICES[s.office + 1];
    if (!next) return 'Больше расширяться некуда';
    if (s.cash < next.cost) return 'Не хватает денег';
    money(s, -next.cost);
    s.office++;
    note(s, 'Переезд: ' + next.name + '.', 'good');
    return null;
  }

  function upgrade(s, key) {
    const u = UPGRADES[key];
    if (s.upgrades[key]) return 'Уже есть';
    if (s.cash < u.cost) return 'Не хватает денег';
    money(s, -u.cost);
    s.upgrades[key] = true;
    note(s, 'Куплено: ' + u.name + '.', 'good');
    return null;
  }

  function contractBlock(s, c) {
    if (s.rep < c.rep) return 'нужна репутация ' + c.rep;
    if (s.staff.length < c.staff) return 'нужно мастеров: ' + c.staff;
    if (s.staff.filter(p => p.cert).length < c.cert) return 'нужно сертифицированных: ' + c.cert;
    return null;
  }

  function sign(s, id) {
    const c = CONTRACTS.find(x => x.id === id);
    if (s.contracts.includes(id)) return 'Уже подписан';
    const why = contractBlock(s, c);
    if (why) return why;
    s.contracts.push(id);
    note(s, 'Подписан контракт: ' + c.name + ', $' + c.weekly + ' в неделю.', 'good');
    return null;
  }

  function takeLoan(s) {
    if (s.loan >= 30000) return 'Банк больше не даёт';
    s.loan += 10000; s.cash += 10000;
    note(s, 'Взят кредит $10 000.');
    return null;
  }

  function repayLoan(s) {
    if (!s.loan) return 'Долга нет';
    const sum = Math.min(10000, s.loan);
    if (s.cash < sum) return 'Не хватает денег';
    s.loan -= sum; s.cash -= sum;
    return null;
  }

  function work(s, p) {
    let hours = DAY_HOURS;
    let worked = 0;
    for (const id of [...p.queue]) {
      if (hours <= 0.01) break;
      const t = s.tickets.find(x => x.id === id);
      if (!t) { p.queue = p.queue.filter(x => x !== id); continue; }
      if (t.left == null) {
        // Без запчасти мастер не выезжает.
        if (t.part && s.parts[t.part] < 1) { note(s, p.name + ': нет детали «' + PARTS[t.part].name + '» для ' + t.client + '.', 'bad'); continue; }
        if (t.part) s.parts[t.part]--;
        t.left = jobHours(s, p, t);
      }
      const spent = Math.min(hours, t.left);
      t.left -= spent; hours -= spent; worked += spent;
      if (t.left > 0.01) break;
      finish(s, p, t);
    }
    money(s, -Math.round(worked * 4)); // бензин и расходники
    p.fatigue = clamp(p.fatigue + (worked - 5.5) * 5, 0, 100);
  }

  function finish(s, p, t) {
    p.queue = p.queue.filter(x => x !== t.id);
    if (rnd(s) < chance(p, t)) {
      money(s, t.pay);
      s.stats.done++; s.stats.earned += t.pay; p.done++;
      s.rep = clamp(s.rep + 0.5 + t.diff * 0.2, 0, 100);
      p[t.skill] = clamp(p[t.skill] + 0.4 + t.diff * 0.35 * (1 - p[t.skill] / 100), 0, 99);
      p.morale = clamp(p.morale + 1, 0, 100);
      s.tickets = s.tickets.filter(x => x !== t);
      note(s, 'Готово (' + p.name + '): ' + t.client + ', +$' + t.pay + '.', 'good');
    } else {
      s.stats.failed++;
      s.rep = clamp(s.rep - 1.5, 0, 100);
      p[t.skill] = clamp(p[t.skill] + 0.6, 0, 99);
      p.morale = clamp(p.morale - 3, 0, 100);
      t.tech = null; t.left = null;
      note(s, 'Не получилось (' + p.name + '): ' + t.client + ' («' + t.fault + '»). Нужен повторный выезд.', 'bad');
    }
  }

  function payday(s) {
    for (const id of s.contracts) money(s, CONTRACTS.find(c => c.id === id).weekly);
    const salaries = s.staff.reduce((a, p) => a + p.salary, 0);
    let fixed = OFFICES[s.office].rent + s.vans * 90;
    for (const k in s.upgrades) fixed += UPGRADES[k].weekly;
    const interest = Math.round(s.loan * 0.01);
    money(s, -(salaries + fixed + interest));
    note(s, 'Пятница: зарплата $' + salaries + ', аренда и прочее $' + (fixed + interest) + '.');
    for (const p of [...s.staff]) {
      const fair = 420 + (p.atm + p.pos + p.net) * 3.6;
      if (p.salary < fair * 0.85) p.morale = clamp(p.morale - 8, 0, 100);
      if (p.morale < 25 && rnd(s) < 0.5 && s.staff.length > 1) {
        release(s, p);
        s.staff = s.staff.filter(x => x !== p);
        note(s, p.name + ': заявление на стол. Следите за зарплатой и настроем.', 'bad');
      }
    }
    s.lastWeek = s.week;
    s.history.push(Math.round(s.cash));
    if (s.history.length > 26) s.history.shift();
    s.week = { income: 0, costs: 0 };
    refreshMarket(s);
  }

  function randomEvent(s) {
    if (s.day < 8 || rnd(s) > 0.05) return;
    const e = rint(s, 1, 4);
    if (e === 1) {
      for (let i = 0; i < 3; i++) spawnTicket(s);
      note(s, 'Гроза над озером Эри: в городе посыпались терминалы, заявок прибавилось.');
    } else if (e === 2) {
      const bill = rint(s, 300, 1200);
      money(s, -bill);
      note(s, 'Фургон сломался на I-90: ремонт $' + bill + '.', 'bad');
    } else if (e === 3) {
      s.rep = clamp(s.rep + 4, 0, 100);
      note(s, 'Про вас хорошо написала местная газета: репутация +4.', 'good');
    } else if (s.staff.length > 1) {
      const p = pick(s, s.staff);
      p.morale = clamp(p.morale - 20, 0, 100);
      note(s, 'Конкуренты переманивают: ' + p.name + ' подумывает уйти. Можно поднять зарплату.', 'bad');
    }
  }

  // Один рабочий день; суббота и воскресенье проскакиваются.
  function nextDay(s) {
    if (s.over) return;
    if (s.upgrades.dispatcher) autoAssign(s);

    for (const p of s.staff) {
      if (p.course) {
        if (--p.course.left <= 0) {
          const c = COURSES.find(x => x.id === p.course.id);
          for (const k in c.gain) p[k] = clamp(p[k] + c.gain[k], 0, 99);
          if (c.cert) p.cert = true;
          p.morale = clamp(p.morale + 8, 0, 100);
          p.course = null;
          note(s, p.name + ': курс «' + c.name + '» пройден.', 'good');
        }
        continue;
      }
      if (hasVan(s, p)) work(s, p);
    }

    for (const t of [...s.tickets]) {
      if (s.day < t.due) continue;
      const owner = s.staff.find(p => p.id === t.tech);
      if (owner) owner.queue = owner.queue.filter(x => x !== t.id);
      s.tickets = s.tickets.filter(x => x !== t);
      const fine = t.contract ? 250 : 0;
      if (fine) money(s, -fine);
      s.stats.late++;
      s.rep = clamp(s.rep - (t.contract ? 2.5 : 0.5), 0, 100);
      note(s, 'Просрочено: ' + t.client + (fine ? ', штраф $' + fine : ', клиент ушёл') + '.', 'bad');
    }

    if (s.day % 5 === 0) {
      payday(s);
      for (const p of s.staff) p.fatigue = clamp(p.fatigue - 30, 0, 100);
    }

    s.day++;
    for (const o of s.orders.filter(o => o.day <= s.day)) s.parts[o.part]++;
    s.orders = s.orders.filter(o => o.day > s.day);

    const demand = 1.6 + s.rep / 16;
    let n = Math.floor(demand * (0.6 + rnd(s) * 0.8));
    while (n-- > 0 && s.tickets.length < 30) spawnTicket(s);
    for (const id of s.contracts) {
      let k = CONTRACTS.find(c => c.id === id).calls;
      while (k > 0 && rnd(s) < k) { spawnTicket(s, CONTRACTS.find(c => c.id === id)); k--; }
    }
    randomEvent(s);

    if (s.cash < -8000) { s.over = 'lose'; note(s, 'Банк закрыл счета. Фирма обанкротилась.', 'bad'); }
    else if (!s.won && s.cash - s.loan >= 150000 && s.rep >= 80) { s.won = true; note(s, 'Вы — главная сервисная фирма Огайо! Цель достигнута, играть можно дальше.', 'good'); }
    if (s.upgrades.dispatcher) autoAssign(s);
  }

  const api = {
    VERSION, DAY_HOURS, SKILLS, PARTS, COURSES, OFFICES, UPGRADES, CONTRACTS, VAN_PRICE,
    newGame, nextDay, assign, autoAssign, chance, jobHours, queuedHours, hasVan, mobile,
    buyPart, partPrice, hire, fire, raise, train, buyVan, moveOffice, upgrade, sign, contractBlock, takeLoan, repayLoan,
  };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Game = api;
})(this);
