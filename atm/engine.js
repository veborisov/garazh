// Правила игры: только состояние и расчёты, без страницы (так же гоняется в node).
(function (root) {
  'use strict';

  const VERSION = '1.2';
  const verNum = v => { const m = /^(\d{1,3})\.(\d{1,4})$/.exec(v); return m ? m[1] * 10000 + Number(m[2]) : 0; };   // «0.90» → 90, «1.0» → 10000
  const DAY_HOURS = 8;

  const SKILLS = { atm: 'Банкоматы', pos: 'POS', net: 'Софт и сеть' };

  const PARTS = {
    reader:    { name: 'Картридер',         price: 140 },
    dispenser: { name: 'Диспенсер купюр',   price: 620 },
    printer:   { name: 'Термопринтер',      price: 90 },
    screen:    { name: 'Экран',             price: 180 },
    pinpad:    { name: 'PIN-пад',           price: 160 },
    // desk — детали рабочих мест и очереди: появляются на складе вместе с направлением (s.desk)
    psu:       { name: 'Блок питания ПК',   price: 70, desk: true },
    disk:      { name: 'Накопитель',        price: 110, desk: true },
    monitor:   { name: 'Монитор',           price: 130, desk: true },
    input:     { name: 'Клавиатура и мышь', price: 35, desk: true },
    tablo:     { name: 'Табло очереди',     price: 240, desk: true },
  };

  // dev: ATM или POS; skill: какой навык нужен; part: запчасть или null
  const FAULTS = [
    { ic: 'jam', dev: 'ATM', name: 'Замятие в картридере',     skill: 'atm', diff: 1, hours: 1,   pay: 160, part: null },
    { ic: 'reader', dev: 'ATM', name: 'Картридер не читает карты', skill: 'atm', diff: 2, hours: 1.5, pay: 340, part: 'reader' },
    { ic: 'dispenser', dev: 'ATM', name: 'Не выдаёт купюры',         skill: 'atm', diff: 3, hours: 2.5, pay: 1050, part: 'dispenser' },
    { ic: 'printer', dev: 'ATM', name: 'Не печатает чек',          skill: 'atm', diff: 1, hours: 1,   pay: 230, part: 'printer' },
    { ic: 'crack', dev: 'ATM', name: 'Разбит экран',             skill: 'atm', diff: 2, hours: 2,   pay: 420, part: 'screen' },
    { ic: 'bug', dev: 'ATM', name: 'Завис, ошибка софта',      skill: 'net', diff: 3, hours: 2,   pay: 390, part: null },
    { ic: 'skimmer', dev: 'ATM', name: 'Подозрение на скиммер',    skill: 'net', diff: 4, hours: 1.5, pay: 520, part: null, cert: true },
    { ic: 'plug', dev: 'POS', name: 'Терминал не включается',   skill: 'pos', diff: 2, hours: 1,   pay: 180, part: null },
    { ic: 'printer', dev: 'POS', name: 'Не печатает чек',          skill: 'pos', diff: 1, hours: 0.5, pay: 190, part: 'printer' },
    { ic: 'pinpad', dev: 'POS', name: 'Не принимает PIN',         skill: 'pos', diff: 2, hours: 1,   pay: 320, part: 'pinpad' },
    { ic: 'signal', dev: 'POS', name: 'Нет связи с банком',       skill: 'net', diff: 2, hours: 1,   pay: 210, part: null },
    { ic: 'gear', dev: 'POS', name: 'Настроить новую кассу',    skill: 'net', diff: 3, hours: 3,   pay: 460, part: null },
    // Рабочие места и очередь: только с направлением (s.desk). Дописывать в конец: горячие дни помнят номер поломки.
    { ic: 'psu', dev: 'PC', desk: true, name: 'Компьютер не включается',     skill: 'pos', diff: 2, hours: 1,   pay: 260, part: 'psu', chain: 'power' },
    { ic: 'disk', dev: 'PC', desk: true, name: 'Компьютер не загружается',   skill: 'net', diff: 3, hours: 2,   pay: 430, part: 'disk', chain: 'pcboot' },
    { ic: 'monitor', dev: 'PC', desk: true, noMed: true, name: 'Тёмный монитор у кассира', skill: 'pos', diff: 1, hours: 0.5, pay: 270, part: 'monitor', chain: 'screen' },
    { ic: 'input', dev: 'PC', desk: true, name: 'Не работают клавиатура и мышь', skill: 'pos', diff: 1, hours: 0.5, pay: 150, part: 'input', chain: 'input' },
    { ic: 'printer', dev: 'PC', desk: true, name: 'Принтер жуёт документы',  skill: 'pos', diff: 2, hours: 1,   pay: 200, part: null, chain: 'feed' },
    { ic: 'bug', dev: 'PC', desk: true, name: 'Вирус на рабочем месте',      skill: 'net', diff: 4, hours: 2,   pay: 470, part: null, chain: 'pcboot' },
    { ic: 'gear', dev: 'PC', desk: true, name: 'Собрать новое рабочее место', skill: 'net', diff: 2, hours: 3,  pay: 420, part: null, chain: 'seat' },
    { ic: 'printer', dev: 'QUEUE', desk: true, name: 'Киоск не печатает талоны', skill: 'atm', diff: 1, hours: 1, pay: 250, part: 'printer', chain: 'paper' },
    { ic: 'tablo', dev: 'QUEUE', desk: true, name: 'Погасло табло очереди',  skill: 'atm', diff: 2, hours: 1.5, pay: 520, part: 'tablo', chain: 'screen' },
    { ic: 'signal', dev: 'QUEUE', desk: true, name: 'Окна не вызывают следующего', skill: 'net', diff: 2, hours: 1, pay: 270, part: null, chain: 'qlink' },
    { ic: 'sound', dev: 'QUEUE', desk: true, name: 'Молчит голос, зовущий к окну', skill: 'atm', diff: 1, hours: 0.5, pay: 160, part: null, chain: 'voice' },
    { ic: 'gear', dev: 'QUEUE', desk: true, name: 'Настроить очередь под новые окна', skill: 'net', diff: 3, hours: 2, pay: 440, part: null, chain: 'qset' },
    // Только поликлиники и больницы (med). Приборы не трогаем: компьютеры, печать и очередь.
    { ic: 'pc', dev: 'PC', desk: true, med: true, name: 'Врачу не открываются карты пациентов', skill: 'net', diff: 3, hours: 1.5, pay: 310, part: null, chain: 'medrec' },
    { ic: 'printer', dev: 'PC', desk: true, med: true, name: 'Не печатаются наклейки на пробирки', skill: 'pos', diff: 2, hours: 1, pay: 210, part: 'printer', chain: 'paper' },
    { ic: 'queue', dev: 'QUEUE', desk: true, med: true, name: 'Инфомат не записывает к врачу', skill: 'net', diff: 3, hours: 1.5, pay: 300, part: null, chain: 'medkiosk' },
    { ic: 'tablo', dev: 'QUEUE', desk: true, med: true, name: 'Погасло табло у кабинета', skill: 'atm', diff: 2, hours: 1, pay: 380, part: 'tablo', chain: 'screen' },
  ];

  const CLIENTS = [
    { name: 'Lakeside Diner',        dev: 'POS', miles: 6, zone: 'east', kind: 'diner', slot: 0 },
    { name: 'Buckeye Gas & Go',      dev: 'any', miles: 11, zone: 'parma', kind: 'gas', slot: 0 },
    { name: 'Maple Street Market',   dev: 'any', miles: 4, zone: 'center', kind: 'shop', slot: 1 },
    { name: 'Cuyahoga Credit Union', dev: 'ATM', miles: 9, zone: 'east', kind: 'bank', slot: 1 },
    { name: 'Erie Pharmacy',         dev: 'POS', miles: 15, zone: 'east', kind: 'pharmacy', slot: 2 },
    { name: 'Parma Bowling Lanes',   dev: 'any', miles: 13, zone: 'parma', kind: 'bowling', slot: 1 },
    { name: 'Akron Truck Stop',      dev: 'any', miles: 39, zone: 'akron', kind: 'truck', slot: 0 },
    { name: 'Lorain Savings Bank',   dev: 'ATM', miles: 30, zone: 'lake', kind: 'bank', slot: 0 },
    { name: 'Tower City Food Court', dev: 'POS', miles: 2, zone: 'center', kind: 'mall', slot: 0 },
    { name: 'Sandusky Fun Park',     dev: 'any', miles: 61, zone: 'lake', kind: 'park', slot: 1 },
    // Эти приходят сами, когда о фирме заговорят: late — с какой репутации просятся. В партии — список s.joined.
    { name: 'Ridge Road Pharmacy',   dev: 'POS', miles: 16, zone: 'parma', kind: 'pharmacy', slot: 2, late: 40 },
    { name: 'Vermilion Harbor Diner', dev: 'POS', miles: 44, zone: 'lake', kind: 'diner', slot: 2, late: 60 },
    { name: 'Canton Savings Bank',   dev: 'ATM', miles: 28, zone: 'akron', kind: 'bank', slot: 1, late: 78 },
    // Эти двое звонят, только пока открыта мастерская в Акроне (s.branch).
    { name: 'Summit Mall Kiosks',    dev: 'POS', miles: 36, zone: 'akron', kind: 'mall', slot: 2, branch: true },
    { name: 'Portage Lakes Credit Union', dev: 'ATM', miles: 43, zone: 'akron', kind: 'bank', slot: 2, branch: true },
    // Эти звонят, только пока открыто направление «Рабочие места и очередь» (s.desk). DESK — и ПК, и очередь.
    { name: 'Harbor Post Office',    dev: 'DESK', miles: 7, zone: 'east', kind: 'post', slot: 3, desk: true },
    { name: 'Parma Post Office',     dev: 'DESK', miles: 14, zone: 'parma', kind: 'post', slot: 3, desk: true },
    { name: 'City Services Center',  dev: 'DESK', miles: 3, zone: 'center', kind: 'office', slot: 3, desk: true },
    // Поликлиники и больница: через неделю после открытия направления (s.desk.med).
    { name: 'Eastside Family Clinic', dev: 'DESK', miles: 8, zone: 'east', kind: 'clinic', slot: 3, desk: true, med: true },
    { name: 'Ridgewood Clinic',      dev: 'DESK', miles: 12, zone: 'parma', kind: 'clinic', slot: 3, desk: true, med: true },
    { name: 'Erie Shore Hospital',   dev: 'DESK', miles: 10, zone: 'east', kind: 'hospital', slot: 3, desk: true, med: true },
  ];
  // Новый клиент: ждёт ответа WAIT дней, после ответа следующий не раньше чем через AGAIN; CALLS — сколько заявок в день добавляет.
  const LEAD = { FROM: 12, WAIT: 4, AGAIN: 15, CALLS: 0.4, TRUST: 60, PROBE: 10, PAY: 0.1, REP: 2, STAY: 10, GRUDGE: 40, HARD: 5 };   // PROBE — испытательный срок: сроки строже, платит больше, просрочка — уходит
  const clientOn = (s, c) => c.med ? !!(s.desk && s.desk.med) : c.desk ? !!s.desk : c.branch ? !!s.branch : !c.late || (s.joined || []).includes(c.name);
  const fits = (c, f) => c.dev === 'DESK' ? !!f.desk && (c.med ? !f.noMed : !f.med) : !f.desk && (c.dev === 'any' || f.dev === c.dev);   // чью технику чинит клиент
  const partKeys = s => Object.keys(PARTS).filter(k => s.desk || !PARTS[k].desk);
  const liveClients = s => CLIENTS.filter(c => clientOn(s, c));

  // Районы: где клиент стоит на схеме. Вторая заявка мастера в том же районе — «по пути»: дорога короче (RULES.NEAR).
  const ZONES = {
    center: { name: 'Центр' }, east: { name: 'Ист-Сайд' }, lake: { name: 'Берег Эри' },
    parma: { name: 'Парма' }, akron: { name: 'Акрон' },
  };
  const zoneByMiles = m => m <= 5 ? 'center' : m <= 10 ? 'east' : m <= 16 ? 'parma' : m <= 34 ? 'lake' : 'akron';
  function zoneOf(t) {
    const c = CLIENTS.find(x => x.name === t.client);
    return c ? c.zone : zoneByMiles(t.miles);
  }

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
    dispatcher: { name: 'Диспетчер', desc: 'Каждое утро сам раздаёт заявки по вашему приказу, шлёт мастеров на осмотры в свободные часы и ведёт дни до пятницы. Зарплата $650 в неделю.', cost: 1500, weekly: 650 },
    lab:        { name: 'Ремонтный стенд', desc: 'Чинит снятые узлы: запчасти дешевле на 35%. На верстаке можно восстанавливать банкоматы.', cost: 7000, weekly: 0 },
    gps:        { name: 'GPS и маршруты', desc: 'Дорога занимает на треть меньше времени.', cost: 3500, weekly: 0 },
  };

  // Обустройство базы: каждая вещь видна в своей комнате и немного помогает. Купленное — s.comfort = { id: день }; пока ничего не куплено, поля нет и партия идёт как раньше.
  const COMFORT = [
    { id: 'coffee', room: 'crew',   ic: 'coffee', name: 'Кофемашина',           cost: 700,  text: 'За долгий день мастера устают на 15% меньше.', tired: 0.85 },
    { id: 'sofa',   room: 'crew',   ic: 'sofa',   name: 'Большой диван и телевизор', cost: 1200, text: 'Выходной снимает 65 усталости вместо 45.', rest: 65 },
    { id: 'cat',    room: 'crew',   ic: 'cat',    name: 'Кот Вольт',            cost: 150,  text: 'Прибился к гаражу, документы и прививки за вами. По пятницам настрой у всех +2.', mood: 2 },
    { id: 'tools',  room: 'garage', ic: 'wrench', name: 'Стена с инструментом', cost: 1800, text: 'Нужное всегда под рукой: работа у клиента быстрее на 7%.', work: 0.93 },
    { id: 'lift',   room: 'garage', ic: 'van',    name: 'Подъёмник',            cost: 1700, text: 'Фургоны изнашиваются на 40% медленнее.', wear: 0.6 },
    { id: 'rack',   room: 'store',  ic: 'box',    name: 'Стеллаж с ячейками',   cost: 1500, text: 'Детали берёте оптом: на 10% дешевле.', part: 0.9 },
    { id: 'screen', room: 'class',  ic: 'course', name: 'Проектор',             cost: 1200, text: 'Теорию разбирают на базе: любой курс на четверть дешевле.', course: 0.75 },
  ];
  // Что даёт вещь: значение, если куплена, иначе обычное.
  const comfy = (s, id, key, base) => (s.comfort && s.comfort[id] ? COMFORT.find(c => c.id === id)[key] : base);
  const courseCost = (s, c) => Math.round(c.cost * comfy(s, 'screen', 'course', 1));

  const CONTRACTS = [
    { id: 'gas',   name: 'Сеть АЗС Buckeye',       weekly: 900,  rep: 25, staff: 2, cert: 0, calls: 0.8 },
    { id: 'super', name: 'Супермаркеты Great Lakes', weekly: 2100, rep: 45, staff: 4, cert: 0, calls: 1.6 },
    { id: 'bank',  name: 'Банк First Erie',        weekly: 4800, rep: 65, staff: 6, cert: 2, calls: 2.5 },
    { id: 'post',  name: 'Почта Огайо: окна и очередь', weekly: 1100, rep: 45, staff: 3, cert: 0, calls: 1.2, desk: true },
    { id: 'med',   name: 'Больничная сеть Lakeshore', weekly: 1500, rep: 60, staff: 5, cert: 0, calls: 1.6, desk: true, med: true },
  ];

  const FIRST = ['Mike', 'Sarah', 'Devon', 'Maria', 'Tyrone', 'Kevin', 'Priya', 'Luis', 'Hannah', 'Greg', 'Olga', 'Sam', 'Rachel', 'Andre', 'Wei', 'Dolores'];
  const LAST = ['Novak', 'Carter', 'Reyes', 'Kowalski', 'Brooks', 'Nguyen', 'Miller', 'Patel', 'Sullivan', 'Jackson', 'Horvat', 'Lee', 'Bennett', 'Diaz'];

  // Правила в числах: ими пользуются и расчёт, и объяснения на экране.
  const RULES = { DEBT_LIMIT: -8000, WIN_CASH: 150000, WIN_REP: 80, REP_FAIL: 1.5, REP_LATE: 0.5, REP_LATE_CONTRACT: 2.5, FINE: 250, VAN_WEEKLY: 90, BOSS_RIDE: 0.15, NEAR: 0.3, RUSH: 1.6, EVENT_CHANCE: 0.14, EVENT_FROM: 5, EVENT_PAUSE: 40, EARLY_DAYS: 10, EARLY_FAIL: 0.5, EASY_DAYS: 5, GOAL_FROM: 11, GOAL_DAYS: 20, MIN_MAX: 6, SEASON_DAYS: 60, WX_FROM: 6, WX_HIT: 0.85, WX_FALSE: 0.05, REP_SLOW: 50, REP_TOP: 0.1 };
  const repGain = diff => 0.5 + diff * 0.2;
  // Имя надо подтверждать: выше REP_SLOW каждая удачная заявка прибавляет всё меньше, у 100 — только REP_TOP от обычного.
  const repK = s => s.rep <= RULES.REP_SLOW ? 1 : Math.max(RULES.REP_TOP, 1 - (s.rep - RULES.REP_SLOW) / (100 - RULES.REP_SLOW) * (1 - RULES.REP_TOP));
  // Новой фирме первые две недели переделки прощают легче.
  const repFail = s => (s.day <= RULES.EARLY_DAYS ? RULES.EARLY_FAIL : RULES.REP_FAIL) * softK(s);
  // Погода и времена года. Сезон длится 12 недель, партия начинается осенью. В непогоду дорога дольше (road),
  // а прогноз на завтра виден с вечера и сбывается примерно в четырёх случаях из пяти.
  const SEASONS = [
    { id: 'fall', name: 'Осень', bad: 'rain', p: 0.22 }, { id: 'winter', name: 'Зима', bad: 'snow', p: 0.26 },
    { id: 'spring', name: 'Весна', bad: 'rain', p: 0.18 }, { id: 'summer', name: 'Лето', bad: 'rain', p: 0.12 },
  ];
  const WEATHER = {
    clear: { name: 'ясно', road: 1, ic: 'sun' },
    rain: { name: 'ливень', road: 1.25, ic: 'rain', how: 'на четверть дольше' },
    snow: { name: 'снегопад', road: 1.5, ic: 'snow', how: 'в полтора раза дольше' },
  };
  const seasonOf = day => SEASONS[Math.floor((day - 1) / RULES.SEASON_DAYS) % 4];
  const wxOf = s => WEATHER[s.wx] || WEATHER.clear;
  // Погода на день day и прогноз на неё: { f — что обещают, real — что будет }.
  function wxRoll(s, day) {
    const S = seasonOf(day), real = day >= RULES.WX_FROM && rnd(s) < S.p ? S.bad : 'clear';
    const f = real === 'clear' ? (rnd(s) < RULES.WX_FALSE && day >= RULES.WX_FROM ? S.bad : 'clear') : (rnd(s) < RULES.WX_HIT ? real : 'clear');
    return { f, real };
  }
  function wxInfo(s) {
    const S = seasonOf(s.day), W = wxOf(s), N = WEATHER[(s.wxNext || {}).f] || WEATHER.clear, B = WEATHER[S.bad];
    const left = RULES.SEASON_DAYS - ((s.day - 1) % RULES.SEASON_DAYS), far = s.tickets.filter(t => t.miles >= 25);
    return {
      season: S.id, seasonName: S.name, seasonLeft: left, nextSeason: SEASONS[(SEASONS.indexOf(S) + 1) % 4].name,
      now: s.wx || 'clear', nowName: W.name, nowIc: W.ic, road: W.road, how: W.how || null,
      next: (s.wxNext || {}).f || 'clear', nextName: N.name, nextIc: N.ic, nextRoad: N.road, nextHow: N.how || null,
      badName: B.name, badHow: B.how, badPct: Math.round(S.p * 100), from: RULES.WX_FROM,
      far: far.length, farFree: far.filter(t => !t.tech).length,
    };
  }

  // Характер мастера: у каждого плюс и минус сравнимой силы. Числа отсюда идут и в расчёт, и в подписи.
  const pc = v => Math.round(Math.abs(v) * 100) + '%';
  const TRAITS = {
    pedant: { name: 'Педант', ic: 'check', c: 0.06, work: 1.15 },
    racer: { name: 'Гонщик', ic: 'van', road: 0.75, c: -0.04 },
    handy: { name: 'Рукастый', ic: 'wrench', save: 0.25, work: 1.15 },
    tough: { name: 'Двужильный', ic: 'zz', fat: 0.5, pay: 1.08 },
    learner: { name: 'Самоучка', ic: 'course', learn: 2, sad: 7 },
    talker: { name: 'Душа компании', ic: 'heart', rep: 0.2, work: 1.1 },
  };
  { const T = TRAITS;
    T.pedant.plus = 'шанс починить +' + pc(T.pedant.c); T.pedant.minus = 'работает на ' + pc(T.pedant.work - 1) + ' дольше';
    T.racer.plus = 'дорога на ' + pc(1 - T.racer.road) + ' быстрее'; T.racer.minus = 'спешит и в работе: шанс починить −' + pc(T.racer.c);
    T.handy.plus = 'в каждом четвёртом ремонте обходится без новой детали'; T.handy.minus = 'работает на ' + pc(T.handy.work - 1) + ' дольше';
    T.tough.plus = 'устаёт вдвое медленнее'; T.tough.minus = 'зарплата выше на ' + pc(T.tough.pay - 1);
    T.learner.plus = 'на заявках учится вдвое быстрее'; T.learner.minus = 'после переделки сильно падает настрой';
    T.talker.plus = 'клиенты довольны: репутация за заявку +0,2'; T.talker.minus = 'любит поговорить: работает на ' + pc(T.talker.work - 1) + ' дольше';
  }
  const tr = p => TRAITS[p.trait] || {};

  // Как делать заявку: обмен часов на надёжность. Обычный режим — без записи в заявке.
  const MODES = {
    fast: { name: 'Быстро', work: 0.7, c: -0.12 },
    norm: { name: 'Обычно', work: 1, c: 0 },
    care: { name: 'На совесть', work: 1.35, c: 0.12, rep: 0.3, trust: 3 },
  };
  const md = t => MODES[t.mode] || MODES.norm;
  const traitOf = p => TRAITS[p.trait] ? Object.assign({ id: p.trait }, TRAITS[p.trait]) : null;

  // Специализация: мастер, дотянувший навык до PERK.AT, выбирает одно из двух умений по этому навыку — навсегда. Вместе с ней растёт зарплата.
  const PERK = { AT: 70, RAISE: 1.05, WORK: 0.55, C: 0.12, REP: 0.3, TRUST: 5, FIELD: 0.6 };
  const PERKS = {
    iron: { skill: 'atm', name: 'Знаток железа', ic: 'atm', text: 'банкоматы чинит на ' + pc(1 - PERK.WORK) + ' быстрее' },
    field: { skill: 'atm', name: 'Полевой ремонт', ic: 'wrench', text: 'раз в день чинит и без детали, если её нет на складе: оживляет старую на месте, но возится на ' + pc(PERK.FIELD) + ' дольше' },
    quick: { skill: 'pos', name: 'Кассовый спринтер', ic: 'pos', text: 'POS-терминалы чинит на ' + pc(1 - PERK.WORK) + ' быстрее' },
    friend: { skill: 'pos', name: 'Свой человек', ic: 'heart', text: 'за каждую заявку по POS репутация +' + String(PERK.REP).replace('.', ',') + ' и доверие клиента +' + PERK.TRUST },
    remote: { skill: 'net', name: 'Удалённый доступ', ic: 'net', text: 'первую за день заявку по софту и сети чинит по сети — без дороги' },
    sure: { skill: 'net', name: 'Отладчик', ic: 'bug', text: 'шанс починить софт и сеть +' + pc(PERK.C) },
  };
  const perkOf = p => PERKS[p.perk] ? Object.assign({ id: p.perk }, PERKS[p.perk]) : null;
  // По какому навыку мастер готов выбрать специализацию (самый высокий из доросших), иначе null.
  function perkReady(p) {
    if (PERKS[p.perk]) return null;
    const k = Object.keys(SKILLS).filter(x => p[x] >= PERK.AT).sort((a, b) => p[b] - p[a])[0];
    return k || null;
  }
  const perkRaise = p => Math.round(p.salary * PERK.RAISE / 10) * 10;
  function perkView(s, id) {
    const p = s.staff.find(x => x.id === id), k = p && perkReady(p);
    if (!k) return null;
    return { id: p.id, name: p.name, skill: k, skillName: SKILLS[k], level: Math.floor(p[k]), salary: p.salary, raise: perkRaise(p), at: PERK.AT,
      opts: Object.keys(PERKS).filter(x => PERKS[x].skill === k).map(x => Object.assign({ id: x }, PERKS[x])) };
  }
  function perkPick(s, id, perk) {
    const v = perkView(s, id);
    if (!v) return 'Специализацию выбирать рано';
    if (!v.opts.some(o => o.id === perk)) return 'Такой специализации нет';
    const p = s.staff.find(x => x.id === id);
    p.perk = perk; p.salary = v.raise; p.morale = clamp(p.morale + 5, 0, 100); delete p.perkAsk;
    note(s, p.name + ' — специалист: ' + PERKS[perk].name.toLowerCase() + '. Зарплата $' + p.salary + ' в неделю.', 'good');
    return null;
  }
  const perkWaiting = s => s.staff.filter(p => perkReady(p)).map(p => ({ id: p.id, name: p.name }));
  // Заявка, которую «удалёнщик» сделает по сети: первая нетронутая заявка по софту в его очереди.
  function isRemote(s, tech, t) {
    if (tech.perk !== 'remote' || t.skill !== 'net' || t.left != null) return false;
    for (const id of tech.queue) {
      if (id === t.id) return true;
      const q = s.tickets.find(x => x.id === id);
      if (q && q.skill === 'net' && q.left == null) return false;
    }
    return true;
  }
  const perkWork = (tech, t) => (tech.perk === 'iron' && t.skill === 'atm') || (tech.perk === 'quick' && t.skill === 'pos') ? PERK.WORK : 1;

  const demand = s => 1.6 + s.rep / 16 + LEAD.CALLS * (s.joined || []).length;
  // Первую неделю фирме не несут сложное: новичок успевает понять заявки, детали и итог дня.
  const maxDiff = s => s.day <= RULES.EASY_DAYS && s.rep < 40 ? 2 : s.rep < 20 ? 2 : s.rep < 40 ? 3 : 4;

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
      cert: false, morale: 75, fatigue: 0, busy: 0, queue: [], done: 0, course: null, rest: false, van: false,
    };
    const main = pick(s, ['atm', 'pos', 'net']);
    p[main] = clamp(p[main] + rint(s, 12, 26), 5, 95);
    const tk = pick(s, Object.keys(TRAITS));
    p.trait = rnd(s) < 0.7 ? tk : null;   // у троих из десяти характера нет
    p.salary = Math.round((420 + (p.atm + p.pos + p.net) * 3.6) * (tr(p).pay || 1) / 10) * 10;
    return p;
  }

  // Чем начать. normal — партия как всегда; остальное меняет только начало и мягкость правил, случай партии тот же.
  const STARTS = {
    normal: { name: 'Гараж в Парме', ic: 'firm', text: 'Обычная игра. Один мастер, один фургон, $14 000.' },
    calm: { name: 'Тихий город', ic: 'heart', text: 'Легче. $20 000 на счету, репутация теряется вдвое медленнее, банк терпит долг до $16 000.', soft: 0.5, limit: -16000 },
    heir: { name: 'Наследство', ic: 'loan', text: 'Труднее. Дядя оставил двух мастеров и два усталых фургона, а ещё кредит $20 000 и подмоченное имя.' },
    week: { name: 'Вызов недели', ic: 'medal', text: 'Двенадцать недель на время. Город и клиенты одинаковы у всех, счёт — деньги, имя и верные клиенты.' },
  };
  const SPRINT = { DAYS: 60, REP: 300, LOYAL: 1000, DONE: 20, RANKS: [[0, 'Стажёр'], [15000, 'Мастер'], [40000, 'Бригадир'], [70000, 'Хозяин города'], [100000, 'Легенда недели']] };
  const softK = s => (STARTS[s.start] || {}).soft || 1;
  const debtLimit = s => (STARTS[s.start] || {}).limit || RULES.DEBT_LIMIT;
  function sprintView(s) {
    if (!s.sprint) return null;
    const worth = Math.round(s.cash - s.loan), loyal = loyalCount(s), rep = Math.floor(s.rep);
    const rows = [{ ic: 'money', name: 'Деньги без долга', n: worth, money: true, pts: worth }, { ic: 'rep', name: 'Репутация', n: rep, pts: rep * SPRINT.REP }, { ic: 'heart', name: 'Постоянные клиенты', n: loyal, pts: loyal * SPRINT.LOYAL }, { ic: 'check', name: 'Выполнено заявок', n: s.stats.done, pts: s.stats.done * SPRINT.DONE }];
    const score = Math.max(0, rows.reduce((a, r) => a + r.pts, 0)), i = SPRINT.RANKS.filter(r => score >= r[0]).length - 1, next = SPRINT.RANKS[i + 1];
    return { key: s.sprint.key, left: Math.max(0, SPRINT.DAYS - s.day + 1), rows, score, rank: SPRINT.RANKS[i][1], stars: i, next: next ? { name: next[1], need: next[0] } : null, end: s.over === 'time' };
  }

  function newGame(company, seed, start) {
    const s = {
      v: VERSION, company: company || 'Lake Erie Terminal Service', seed: seed || (Date.now() % 2147483647),
      day: 1, cash: 14000, rep: 20, office: 0, vans: 1, upgrades: {}, contracts: [], loan: 0,
      parts: { reader: 3, dispenser: 0, printer: 3, screen: 3, pinpad: 3, psu: 0, disk: 0, monitor: 0, input: 0, tablo: 0 }, orders: [], min: {}, calm: {},
      staff: [], market: [], tickets: [], log: [], nextId: 0, over: null,
      stats: { done: 0, failed: 0, late: 0, earned: 0 }, week: { income: 0, costs: 0 }, lastWeek: null,
      clients: {}, history: [], event: null, report: null, tut: null, boss: null, leads: 0, later: [], evlog: {}, wx: 'clear', wxNext: { f: 'clear', real: 'clear' },
      goal: null, goalOffer: null, goalNext: RULES.GOAL_FROM, goalsDone: 0,
      project: null, projOffer: null, projNext: PROJ.FROM,
      rival: null, rivalNext: RIVAL.FROM,
      joined: [], leadOffer: null, leadNext: LEAD.FROM, branch: null,
    };
    s.lots = s.seed;
    const first = makePerson(s, 8);
    for (const k in SKILLS) first[k] = Math.max(first[k], 32);   // первый мастер — опытный: простые заявки ему по силам
    first.salary = 620;
    s.staff.push(first);
    fillVans(s); s.fleet[0].wear = VAN.NEW;
    refreshMarket(s);
    for (let i = 0; i < 3; i++) spawnTicket(s);
    note(s, 'Фирма «' + s.company + '» открылась. Первый мастер: ' + first.name + '.');
    if (start && start !== 'normal' && STARTS[start]) startAs(s, start);
    s.book = bookNew(s);
    return s;
  }

  function startAs(s, id) {
    s.start = id;
    if (id === 'calm') s.cash = 20000;
    if (id === 'week') s.sprint = { key: null };
    if (id === 'heir') {
      const p = makePerson(s, 6);
      for (const k in SKILLS) p[k] = Math.max(p[k], 26);
      s.staff.push(p); s.vans = 2; fillVans(s);
      s.fleet.forEach((v, i) => { v.wear = i ? 58 : 46; });
      s.staff.forEach(x => { x.fatigue = 35; x.morale = 55; });
      Object.assign(s, { cash: 9000, loan: 20000, rep: 12 });
      for (let i = 0; i < 2; i++) spawnTicket(s);
      note(s, 'Дядя передал дела: два мастера, два фургона и кредит $20 000.');
    }
  }

  function note(s, text, kind) {
    s.log.unshift({ day: s.day, text, kind: kind || '' });
    if (s.log.length > 80) s.log.length = 80;
  }

  // cat — статья расхода для карточки недели: pay зарплата, rent аренда и взносы, parts детали, gas бензин, van сервис и буксир, fine штрафы, buy покупки/найм/учёба
  function money(s, amount, cat) {
    s.cash += amount;
    if (amount >= 0) s.week.income += amount;
    else { s.week.costs -= amount; if (cat) { const by = s.week.by || (s.week.by = {}); by[cat] = (by[cat] || 0) - amount; } }
  }

  function refreshMarket(s) {
    s.market = [];
    const level = Math.floor(s.rep / 5);
    for (let i = 0; i < 3; i++) s.market.push(makePerson(s, i === 0 ? 0 : level));
  }

  // ---------- Постоянные клиенты: у каждого заказчика своё доверие к фирме ----------
  // Сделали вовремя — растёт, переделка и просрочка — падает. Высокое: платит больше и звонит чаще. Кончилось — уходит на две недели.
  const TRUST = { START: 50, OK: 5, FAIL: 5, LATE: 15, LOYAL: 75, LOW: 30, GONE: 15, AWAY: 10, BACK: 40, KEEP: 6, BONUS: 0.05, MORE: 1, VISIT: 15, VISIT_COST: 60 };
  function clientOf(s, name) {
    if (!CLIENTS.some(c => c.name === name)) return null;
    if (!s.clients) s.clients = {};
    return s.clients[name] || (s.clients[name] = { t: TRUST.START, away: 0 });
  }
  // Постоянным клиент становится с LOYAL, а перестаёт только на KEEP ниже: одна неудача звание не отнимает.
  function isLoyal(x) {
    if (!x) return false;
    if (x.t >= TRUST.LOYAL) x.l = 1; else if (x.t < TRUST.LOYAL - TRUST.KEEP) delete x.l;
    return !!x.l && !x.away;
  }
  function trustAdd(s, name, d) {
    const c = clientOf(s, name);
    if (!c || c.away) return;
    const was = isLoyal(c), R = s.report;
    c.t = clamp(c.t + d, 0, 100);
    const now = isLoyal(c);
    const say = (ic, text, kind) => { note(s, text + '.', kind); if (R && R.notes) R.notes.push({ ic, text }); };
    if (c.t <= TRUST.GONE) { c.away = s.day + TRUST.AWAY; say('cross', name + ' больше не звонит: ушёл к другой фирме на две недели', 'bad'); }
    else if (!was && now) say('heart', name + ' — теперь постоянный клиент: платит на ' + pc(TRUST.BONUS) + ' больше и ждёт на день дольше', 'good');
    else if (was && !now) say('warn', name + ' больше не постоянный клиент', 'bad');
  }
  function trustDaily(s) {
    for (const name in s.clients || {}) {
      const c = s.clients[name];
      if (c.probe && s.day >= c.probe) {
        delete c.probe; delete c.back; c.t = clamp(c.t + LEAD.STAY, 0, 100);
        note(s, name + ': испытательный срок пройден, клиент остаётся с вами.', 'good');
        if (s.report && s.report.notes) s.report.notes.push({ ic: 'heart', good: true, text: name + ' доволен первыми неделями: остаётся с вами, доверие +' + LEAD.STAY });
      }
      if (c.away && s.day >= c.away) { c.away = 0; c.t = TRUST.BACK; note(s, name + ' снова звонит: даёт фирме второй шанс.', 'good'); if (s.report && s.report.notes) s.report.notes.push({ ic: 'heart', text: name + ' снова звонит: даёт второй шанс' }); }
    }
  }
  // ---------- Конкурент: чужая фирма на неделю приходит в один район и переманивает клиентов ----------
  // Без ответа клиенты района теряют доверие каждый день (кроме тех, кому сегодня сделали заявку), а часть звонков уходит сопернику.
  // Ответ — реклама (деньги сразу) или скидка району (меньше с каждой заявки). Удержали всех — репутация растёт.
  const RIVAL = { NAME: 'Шустрый ключ', FROM: 25, DAYS: 5, GAP: 12, GAP_RND: 9, DROP: 3, STEAL: 0.4, AD: 350, SALE: 0.15, REP: 2 };
  const RIVAL_DEF = {
    ad: { title: 'Реклама в районе', ic: 'news', text: 'Листовки и щит у дороги: клиенты района остаются с вами. $' + RIVAL.AD + ' сразу.', cost: RIVAL.AD },
    sale: { title: 'Скидка району', ic: 'money', text: 'Заявки района до конца недели дешевле на ' + Math.round(RIVAL.SALE * 100) + '%: клиенты остаются с вами.', cost: 0 },
  };
  const rivalZoneClients = (s, z) => liveClients(s).filter(c => c.zone === z && !((s.clients || {})[c.name] || {}).away);
  function rivalStart(s, R) {
    const zs = Object.keys(ZONES).filter(z => z !== s.rivalLast && rivalZoneClients(s, z).length);
    if (!zs.length) { s.rivalNext = s.day + 5; return; }
    const zone = pick(s, zs);
    s.rival = { zone, until: s.day + RIVAL.DAYS - 1, def: null, lost: 0 };
    s.rivalLast = zone;
    R.rival = zone;
    R.notes.push({ ic: 'rival', text: 'Фирма «' + RIVAL.NAME + '» пришла в район ' + ZONES[zone].name + ': переманивает клиентов' });
    note(s, 'Конкурент «' + RIVAL.NAME + '» на неделю пришёл в район ' + ZONES[zone].name + '.', 'bad');
  }
  function rivalEvening(s, R) {
    const rv = s.rival;
    if (!rv) return;
    if (!rv.def) for (const c of rivalZoneClients(s, rv.zone)) {
      if (R.trips.some(t => t.client === c.name && t.res === 'ok')) continue;
      const x = clientOf(s, c.name), was = x.t;
      trustAdd(s, c.name, -RIVAL.DROP);
      rv.lost += was - x.t;
    }
    if (s.day < rv.until) return;
    const zn = ZONES[rv.zone].name;
    if (rv.lost <= 0) {
      s.rep = clamp(s.rep + RIVAL.REP, 0, 100); R.why.ok += RIVAL.REP;
      R.notes.push({ ic: 'rival', text: '«' + RIVAL.NAME + '» ушёл из района ' + zn + ' ни с чем: репутация +' + RIVAL.REP, good: true });
      note(s, 'Конкурент ушёл из района ' + zn + ' ни с чем. Репутация +' + RIVAL.REP + '.', 'good');
    } else {
      R.notes.push({ ic: 'rival', text: '«' + RIVAL.NAME + '» ушёл из района ' + zn + ': доверие клиентов упало на ' + Math.round(rv.lost) });
      note(s, 'Конкурент ушёл из района ' + zn + '. Доверие клиентов упало на ' + Math.round(rv.lost) + '.');
    }
    s.rival = null;
    s.rivalNext = s.day + RIVAL.GAP + Math.floor(rnd(s) * RIVAL.GAP_RND);
  }
  function rivalView(s) {
    const rv = s.rival;
    if (!rv) return { active: false, name: RIVAL.NAME };
    const cl = clientList(s).filter(c => c.zone === rv.zone);
    return { active: true, name: RIVAL.NAME, zone: rv.zone, zoneName: ZONES[rv.zone].name, left: Math.max(1, rv.until - s.day + 1), def: rv.def, defTitle: rv.def ? RIVAL_DEF[rv.def].title : '', lost: Math.round(rv.lost), drop: RIVAL.DROP, steal: Math.round(RIVAL.STEAL * 100), clients: cl,
      options: Object.keys(RIVAL_DEF).map(id => { const d = RIVAL_DEF[id]; return { id, title: d.title, ic: d.ic, text: d.text, cost: d.cost, block: rv.def ? 'ответ уже выбран' : d.cost && s.cash < d.cost ? 'не хватает денег' : null }; }) };
  }
  function rivalDo(s, id) {
    const v = rivalView(s), o = v.active && v.options.find(x => x.id === id);
    if (!o) return 'Конкурента сейчас нет';
    if (o.block) return o.title + ': ' + o.block;
    if (o.cost) money(s, -o.cost);
    s.rival.def = id;
    note(s, 'Ответ конкуренту в районе ' + v.zoneName + ': ' + o.title.toLowerCase() + '.');
    return null;
  }

  // Список для экрана «Фирма»: сначала постоянные, ушедшие в конце.
  function clientList(s) {
    return CLIENTS.map((c, i) => {
      if (!clientOn(s, c)) return null;
      const x = (s.clients || {})[c.name] || { t: TRUST.START, away: 0 };
      return { i, isNew: !!c.late, probe: x.probe ? Math.max(1, x.probe - s.day) : 0, name: c.name, kind: c.kind, zone: c.zone, t: Math.round(x.t), away: x.away ? Math.max(1, x.away - s.day) : 0, loyal: isLoyal(x), low: !x.away && x.t <= TRUST.LOW };
    }).filter(Boolean).sort((a, b) => (a.away ? 1 : 0) - (b.away ? 1 : 0) || b.t - a.t);
  }
  function pickClient(s) {
    // Ушедший не звонит: половина его звонков пропадает, половина достаётся остальным.
    const gone = c => ((s.clients || {})[c.name] || {}).away;
    const CL = liveClients(s);
    if (gone(pick(s, CL)) && rnd(s) < 0.5) return null;
    const w = CL.map(c => gone(c) ? 0 : 1);
    const sum = w.reduce((a, b) => a + b, 0);
    if (!sum) return null;
    let r = rnd(s) * sum;
    for (let i = 0; i < w.length; i++) { r -= w[i]; if (r < 0) return CL[i]; }
    return CL[CL.length - 1];
  }

  // Новый клиент просится сам, когда репутация доросла до его планки. Взять — больше заявок каждый день (и новое здание на карте),
  // отказать — ничего не теряете. Решение в том, потянет ли команда: просрочки теперь бьют по имени всерьёз.
  // Ушедший на испытательном сроке помнит: GRUDGE дней не просится вовсе, а вернувшись, ставит условия жёстче (срок дольше на HARD, без надбавки).
  const leadGone = (s, name) => (s.gone || {})[name] || null;
  const leadSore = (s, name) => { const g = leadGone(s, name); return !!g && g.until > s.day; };
  function leadMorning(s, R) {
    if (s.leadOffer && s.day > s.leadOffer.until) {
      R.notes.push({ ic: 'info', text: s.leadOffer.name + ' не дождался ответа и ушёл к другим' });
      s.leadOffer = null; s.leadNext = s.day + LEAD.AGAIN;
    }
    if (s.leadOffer || s.over || s.day < (s.leadNext || LEAD.FROM)) return;
    const c = CLIENTS.find(c => c.late && !clientOn(s, c) && s.rep >= c.late && !leadSore(s, c.name));
    if (c) { s.leadOffer = { name: c.name, until: s.day + LEAD.WAIT - 1 }; R.lead = c.name; }
  }
  function leadView(s) {
    const o = s.leadOffer, c = o && CLIENTS.find(x => x.name === o.name);
    if (!c) return {};
    const now = demand(s) + s.contracts.reduce((a, id) => a + CONTRACTS.find(x => x.id === id).calls, 0);
    const crew = s.staff.filter(p => p.van).length, can = crew * 3;
    return { offer: { name: c.name, kind: c.kind, zone: c.zone, zoneName: ZONES[c.zone].name, miles: c.miles, dev: c.dev, wait: Math.max(1, o.until - s.day + 1),
      back: (leadGone(s, c.name) || {}).n || 0, probe: LEAD.PROBE + (leadGone(s, c.name) ? LEAD.HARD : 0), payPct: leadGone(s, c.name) ? 0 : Math.round(LEAD.PAY * 100), repLost: LEAD.REP, perWeek: Math.round(LEAD.CALLS * 5), now: Math.round(now * 10) / 10, after: Math.round((now + LEAD.CALLS) * 10) / 10, crew, can, tight: now + LEAD.CALLS > can, far: c.miles >= 25, trust: LEAD.TRUST, again: LEAD.AGAIN } };
  }
  function leadTake(s) {
    const o = s.leadOffer, c = o && CLIENTS.find(x => x.name === o.name);
    if (!c) return 'Предложения уже нет';
    if (!s.joined) s.joined = [];
    s.joined.push(c.name);
    if (!s.clients) s.clients = {};
    s.clients[c.name] = { t: LEAD.TRUST, away: 0, probe: s.day + LEAD.PROBE };
    if (leadGone(s, c.name)) { s.clients[c.name].probe += LEAD.HARD; s.clients[c.name].back = 1; }
    s.leadOffer = null; s.leadNext = s.day + LEAD.AGAIN;
    spawnTicket(s, null, c);   // первая заявка приходит сразу
    note(s, c.name + ' — ваш новый клиент (' + ZONES[c.zone].name + ', ' + c.miles + ' миль).', 'good');
    return null;
  }
  // Новый клиент на испытательном сроке не простил просрочку: уходит совсем и рассказывает об этом другим.
  function leadLost(s, name, R) {
    s.joined = (s.joined || []).filter(n => n !== name);
    delete s.clients[name];
    if (!s.gone) s.gone = {};
    s.gone[name] = { n: ((s.gone[name] || {}).n || 0) + 1, until: s.day + LEAD.GRUDGE };
    for (const t of s.tickets.filter(t => t.client === name && !t.contract)) {
      const owner = s.staff.find(p => p.id === t.tech);
      if (owner) owner.queue = owner.queue.filter(x => x !== t.id);
    }
    s.tickets = s.tickets.filter(t => t.client !== name || t.contract);
    s.rep = clamp(s.rep - LEAD.REP, 0, 100); R.why.late += LEAD.REP;
    s.leadNext = Math.max(s.leadNext || 0, s.day + LEAD.AGAIN);
    R.leadLost = name; s.stats.leadLost = (s.stats.leadLost || 0) + 1;
    R.notes.push({ ic: 'cross', bad: true, text: name + ' был на испытательном сроке и просрочку не простил: ушёл совсем, репутация −' + LEAD.REP + '. Раньше чем через ' + LEAD.GRUDGE + ' дней не вернётся' });
    note(s, name + ': новый клиент ушёл после просрочки. Репутация −' + LEAD.REP + '.', 'bad');
  }
  function leadDecline(s) {
    const o = s.leadOffer;
    if (!o) return 'Предложения уже нет';
    s.leadOffer = null; s.leadNext = s.day + LEAD.AGAIN;
    note(s, 'Отказали новому клиенту: ' + o.name + '. Может спросить ещё раз.');
    return null;
  }

  function spawnTicket(s, contract, forced) {
    const client = forced || (contract
      ? { name: contract.name, dev: contract.desk ? 'DESK' : contract.id === 'bank' ? 'ATM' : 'any', miles: rint(s, 3, 35), med: contract.med }
      : pickClient(s));
    if (!client) return;
    if (!contract && s.rival && !s.rival.def && client.zone === s.rival.zone && rnd(s) < RIVAL.STEAL) return;   // звонок ушёл конкуренту
    const loyal = !contract && isLoyal((s.clients || {})[client.name]);
    // Новичку не несут сложное: трудность растёт вместе с репутацией.
    const top = maxDiff(s);
    const pool = FAULTS.filter(f => fits(client, f) && f.diff <= top);
    const f = pick(s, pool);
    const probe = !contract && !!((s.clients || {})[client.name] || {}).probe;   // новый клиент присматривается: срок на день короче, платит щедрее
    const sla = Math.max(2, rint(s, 2, 4) + (loyal ? 1 : 0) - (probe ? 1 : 0));
    const pay = contract ? Math.round(f.pay * 0.35) : Math.round(f.pay * (0.85 + rnd(s) * 0.3) * (1 + s.rep / 400) * (loyal ? 1 + TRUST.BONUS : 1) * (probe && !s.clients[client.name].back ? 1 + LEAD.PAY : 1));
    s.tickets.push({
      id: ++s.nextId, client: client.name, miles: client.miles, dev: f.dev, fault: f.name,
      skill: f.skill, diff: f.diff, hours: f.hours, left: null, pay, part: f.part, cert: !!f.cert,
      due: s.day + sla - 1, tech: null, contract: contract ? contract.id : null,
      zone: client.zone || zoneByMiles(client.miles),
    });
    if (loyal) s.tickets[s.tickets.length - 1].loyal = true;
    if (probe) s.tickets[s.tickets.length - 1].probe = true;
    if (client.med) s.tickets[s.tickets.length - 1].med = true;
    if (f.dev === 'QUEUE') s.tickets[s.tickets.length - 1].hall = s.day;   // зал стоит: починить в день звонка — надбавка
  }

  // ---------- Направление «Рабочие места и очередь»: компьютеры сотрудников, периферия и электронная очередь в банках и на почте. ----------
  // Открывает игрок. Приходят две почты и городская приёмная, а банки, которые уже с нами, зовут ещё и к своим компьютерам.
  const DESK = { name: 'Рабочие места и очередь', cost: 3000, week: 250, from: 10, rep: 35, staff: 2, calls: 0.7, HALL: 0.25, KINDS: ['bank', 'post', 'office', 'clinic', 'hospital'], MED_IN: 5, MED_CALLS: 0.1, MED_HALL: 0.4 };
  // Когда откроется то, что ждёт дня from: на этой неделе — день, иначе неделя (четверг и пятница — её конец).
  function whenOpen(from, day) {
    const w = Math.ceil(from / 5), wd = (from - 1) % 5;
    if (day && w === Math.ceil(day / 5)) return from - day === 1 ? 'завтра' : ['в понедельник', 'во вторник', 'в среду', 'в четверг', 'в пятницу'][wd];
    return (wd > 2 ? 'в конце ' : 'с ') + w + '-й недели';
  }
  function deskBlock(s) {
    if (s.day < DESK.from) return 'откроется ' + whenOpen(DESK.from, s.day);
    if (s.rep < DESK.rep) return 'нужна репутация ' + DESK.rep;
    if (s.staff.length < DESK.staff) return 'нужно мастеров: ' + DESK.staff;
    return null;
  }
  const deskClients = s => liveClients(s).filter(c => DESK.KINDS.includes(c.kind) && !((s.clients || {})[c.name] || {}).away);
  const deskTicket = (s, c) => spawnTicket(s, null, Object.assign({}, c, { dev: 'DESK' }));
  function deskOpen(s) {
    if (s.desk) return 'Направление уже открыто';
    const why = deskBlock(s);
    if (why) return why[0].toUpperCase() + why.slice(1);
    if (s.cash < DESK.cost) return 'Не хватает денег';
    money(s, -DESK.cost, 'buy');
    s.desk = { day: s.day };
    for (const k of ['psu', 'monitor', 'input']) s.parts[k] = (s.parts[k] || 0) + 1;   // первый набор деталей входит в цену
    for (const c of CLIENTS) if (c.desk && !c.med) { clientOf(s, c.name); deskTicket(s, c); }
    note(s, 'Открыто направление «' + DESK.name + '»: почта, банки и городская приёмная зовут чинить компьютеры и электронную очередь. Поликлиники и больница присмотрятся и позвонят через неделю.', 'good');
    return null;
  }
  // Свернуть: новые клиенты и контракты направления уходят, заявки направления снимаются без штрафа.
  function deskClose(s) {
    if (!s.desk) return 'Направление не открыто';
    const gone = t => t.dev === 'PC' || t.dev === 'QUEUE';
    for (const t of s.tickets.filter(gone)) { const o = s.staff.find(p => p.id === t.tech); if (o) o.queue = o.queue.filter(x => x !== t.id); }
    s.tickets = s.tickets.filter(t => !gone(t));
    s.contracts = s.contracts.filter(id => !CONTRACTS.find(c => c.id === id).desk);
    for (const k in PARTS) if (PARTS[k].desk) delete s.min[k];
    if (s.projOffer && (PROJECTS.find(p => p.id === s.projOffer.id) || {}).desk) s.projOffer = null;
    s.desk = null; s.deskTold = 1;
    note(s, 'Направление «' + DESK.name + '» свёрнуто.');
    return null;
  }
  function deskMorning(s, R) {
    if (!s.desk) {
      if (!s.deskTold && !deskBlock(s)) { s.deskTold = s.day; R.notes.push({ ic: 'pc', good: true, text: 'Новое направление по силам: рабочие места и очередь в банках и на почте (раздел «Фирма»)' }); note(s, 'Можно открыть направление «' + DESK.name + '»: компьютеры сотрудников и электронная очередь. Раздел «Фирма».', 'good'); }
      return;
    }
    if (!s.desk.med && s.day >= s.desk.day + DESK.MED_IN) {
      s.desk.med = s.day;
      const med = CLIENTS.filter(c => c.med);
      for (const c of med) clientOf(s, c.name);
      deskTicket(s, med[0]); deskTicket(s, med[2]);
      R.notes.push({ ic: 'med', good: true, text: 'Позвонили поликлиники и больница: теперь чиним компьютеры и очередь и у них. Регистратура стоит — платят больше' });
      note(s, 'Новые клиенты: ' + med.map(c => c.name).join(', ') + '.', 'good');
    }
    const CL = deskClients(s);
    let k = DESK.calls + (s.desk.med ? DESK.MED_CALLS : 0);
    while (CL.length && k > 0 && rnd(s) < k && s.tickets.length < 30) { deskTicket(s, pick(s, CL)); k--; }
  }
  const hallPay = (s, t) => t.hall && s.day <= t.hall ? Math.round(t.pay * (t.med ? DESK.MED_HALL : DESK.HALL) / 5) * 5 : 0;
  function deskView(s) {
    const T = s.tickets.filter(t => t.dev === 'PC' || t.dev === 'QUEUE'), avg = k => { const n = s.staff.length || 1; return Math.round(s.staff.reduce((a, p) => a + p[k], 0) / n); };
    return { open: !!s.desk, block: s.desk ? null : deskBlock(s), cost: DESK.cost, week: DESK.week, calls: Math.round((DESK.calls + (s.desk && s.desk.med ? DESK.MED_CALLS : 0)) * 5), medHall: Math.round(DESK.MED_HALL * 100), med: !!(s.desk && s.desk.med), medIn: s.desk && !s.desk.med ? Math.max(1, s.desk.day + DESK.MED_IN - s.day) : 0, medNames: CLIENTS.filter(c => c.med).map(c => c.name), hall: Math.round(DESK.HALL * 100), pc: T.filter(t => t.dev === 'PC').length, queue: T.filter(t => t.dev === 'QUEUE').length, free: T.filter(t => !t.tech).length,
      clients: CLIENTS.filter(c => c.desk && !c.med).map(c => c.name), banks: liveClients(s).filter(c => c.kind === 'bank').map(c => c.name), skill: { pos: avg('pos'), net: avg('net'), atm: avg('atm') },
      faults: d => FAULTS.filter(f => f.dev === d), crew: s.staff.filter(p => p.van).length, load: Math.round((demand(s) + s.contracts.reduce((a, id) => a + CONTRACTS.find(x => x.id === id).calls, 0) + (s.branch ? BRANCH.calls : 0) + DESK.calls) * 10) / 10 };
  }

  // ---------- Мастерская в Акроне: вторая база. Мастер оттуда ездит по Акрону за минуты, а в Кливленд — через весь путь. ----------
  // Вместе с ней в Акроне появляются два клиента и свой поток заявок; мест в фирме становится больше.
  const BRANCH = { detour: 30, zone: 'akron', name: 'Мастерская в Акроне', cost: 5000, rent: 400, rep: 45, staff: 3, local: 4, far: 35, calls: 1.2, seats: 2, max: 4, from: 15 };
  const inBranch = (s, p) => !!(s.branch && p && p.at === BRANCH.zone);
  const milesFor = (s, tech, t) => !inBranch(s, tech) ? t.miles : t.zone === BRANCH.zone ? BRANCH.local : t.miles + BRANCH.far;
  const seats = s => OFFICES[s.office].staff + (s.branch ? BRANCH.seats : 0);
  function branchBlock(s) {
    if (s.day < BRANCH.from) return 'откроется ' + whenOpen(BRANCH.from, s.day);
    if (s.rep < BRANCH.rep) return 'нужна репутация ' + BRANCH.rep;
    if (s.staff.length < BRANCH.staff) return 'нужно мастеров: ' + BRANCH.staff;
    return null;
  }
  function branchOpen(s) {
    if (s.branch) return 'Мастерская уже открыта';
    const why = branchBlock(s);
    if (why) return why[0].toUpperCase() + why.slice(1);
    if (s.cash < BRANCH.cost) return 'Не хватает денег';
    money(s, -BRANCH.cost, 'buy');
    s.branch = { day: s.day };
    for (const c of CLIENTS) if (c.branch) { clientOf(s, c.name); spawnTicket(s, null, c); }
    note(s, 'Открыта мастерская в Акроне. Переведите туда мастера: по Акрону он ездит за ' + BRANCH.local + ' мили, а не за сорок.', 'good');
    return null;
  }
  // Закрыть: аренда уходит, люди возвращаются в Кливленд, клиенты мастерской перестают звонить.
  function branchClose(s) {
    if (!s.branch) return 'Мастерской нет';
    if (s.staff.length > OFFICES[s.office].staff) return 'Сначала найдите место людям: в ' + OFFICES[s.office].name.toLowerCase() + ' мест ' + OFFICES[s.office].staff;
    for (const p of s.staff) delete p.at;
    const mine = new Set(CLIENTS.filter(c => c.branch).map(c => c.name));
    for (const t of s.tickets.filter(t => mine.has(t.client))) { const o = s.staff.find(p => p.id === t.tech); if (o) o.queue = o.queue.filter(x => x !== t.id); }
    s.tickets = s.tickets.filter(t => !mine.has(t.client));
    s.branch = null;
    note(s, 'Мастерская в Акроне закрыта.');
    return null;
  }
  // Перевести мастера в Акрон или вернуть. Пара в разных городах не ездит.
  function branchMove(s, id) {
    const p = s.staff.find(x => x.id === id);
    if (!p) return 'Нет такого мастера';
    if (!s.branch) return 'Мастерская в Акроне не открыта';
    if (p.at) delete p.at;
    else {
      if (s.staff.filter(x => x.at).length >= BRANCH.max) return 'В мастерской только ' + BRANCH.max + ' места';
      p.at = BRANCH.zone;
    }
    if (p.with) delete p.with;
    for (const h of s.staff) if (h.with === p.id) delete h.with;
    pairSync(s);
    delete p.pm;
    // неначатые заявки снимаются: с новой базы дорога к ним другая, раздайте заново
    p.queue = p.queue.filter(q => { const t = s.tickets.find(x => x.id === q); if (t && t.left == null) { t.tech = null; delete t.remote; delete t.field; return false; } return true; });
    return null;
  }
  // Для экрана: условия, цена, кто там, сколько заявок в Акроне и сколько дороги экономит.
  function branchView(s) {
    const zt = s.tickets.filter(t => t.zone === BRANCH.zone), gps = s.upgrades.gps ? 0.66 : 1;
    const h = m => Math.round((m / 30 * gps + 0.25) * 10) / 10;
    return {
      open: !!s.branch, block: s.branch ? null : branchBlock(s), cost: BRANCH.cost, rent: BRANCH.rent, rep: BRANCH.rep, staff: BRANCH.staff, from: BRANCH.from,
      enough: s.cash >= BRANCH.cost, seats: BRANCH.seats, max: BRANCH.max, local: BRANCH.local, far: BRANCH.far, perWeek: Math.round(BRANCH.calls * 5),
      people: s.staff.filter(p => inBranch(s, p)).map(p => p.id), tickets: zt.length, free: zt.filter(t => !t.tech).length,
      clients: CLIENTS.filter(c => c.branch).map(c => ({ name: c.name, kind: c.kind, dev: c.dev })),
      roadNow: h(39), roadLocal: h(BRANCH.local), roadBack: h(10 + BRANCH.far),
      canClose: !!s.branch && s.staff.length <= OFFICES[s.office].staff, homeSeats: OFFICES[s.office].staff,
    };
  }

  // near — мастер уже едет в этот район по другой заявке: дорога общая.
  const travelHours = (s, t, near, tech) => (milesFor(s, tech, t) / 30) * (s.upgrades.gps ? 0.66 : 1) * (near ? RULES.NEAR : 1) * wxOf(s).road + 0.25;
  // «По пути»: в очереди мастера раньше этой заявки уже есть заявка того же района.
  function isNear(s, tech, t) {
    for (const id of tech.queue) {
      if (id === t.id) return false;
      const q = s.tickets.find(x => x.id === id);
      if (q && q.zone === t.zone) return true;
    }
    return false;
  }

  function chance(tech, t) {
    const c = 0.62 + (tech[t.skill] - t.diff * 18) / 80 - tech.fatigue / 400 + (tech.morale - 70) / 500 + (tech.boss ? (t.diag ? (t.diag > 0 ? DIAG.OK : 0) : RULES.BOSS_RIDE) : 0) + (tr(tech).c || 0) + md(t).c + (tech.mate ? PAIR.C : 0) + (tech.perk === 'sure' && t.skill === 'net' ? PERK.C : 0);
    return clamp(c, 0.08, 0.98);
  }

  // Сколько часов займёт заявка у этого мастера вместе с дорогой.
  function jobHours(s, tech, t, near, remote) {
    const speed = 1.35 - tech[t.skill] / 140;
    if (remote == null) remote = isRemote(s, tech, t);
    return (remote ? 0 : travelHours(s, t, near == null ? isNear(s, tech, t) : near, tech) * (tr(tech).road || 1)) + t.hours * perkWork(tech, t) * comfy(s, 'tools', 'work', 1) * speed * (tr(tech).work || 1) * md(t).work * (tech.mate ? PAIR.WORK : 1) * (tech.boss && t.diag > 0 ? DIAG.WORK : 1);
  }

  const queuedHours = (s, tech) => tech.queue.reduce((sum, id) => {
    const t = s.tickets.find(x => x.id === id);
    return sum + (t ? (t.left != null ? t.left : jobHours(s, tech, t)) : 0);
  }, 0) + (tech.pm ? pmHours(s, tech, pmPlace(tech.pm)) : 0) + (DAY_HOURS - dayHours(s, tech));   // фургон в сервисе съедает утро

  // ---------- Напарник: мастер ездит с другим в одном фургоне ----------
  // Наставник работает быстрее и надёжнее, напарник учится вдвое быстрее (до навыка наставника − GAP), но своих заявок не берёт.
  const PAIR = { C: 0.08, WORK: 0.8, LEARN: 2, GAP: 10 };
  const busy = p => !!(p.course || p.rest || p.proj);
  // p.with — у напарника (к кому приставлен), p.mate — у наставника (кто с ним едет сегодня). mate пересчитывается.
  function pairSync(s) {
    for (const p of s.staff) delete p.mate;
    for (const h of s.staff) {
      if (!h.with) continue;
      const m = s.staff.find(x => x.id === h.with);
      if (!m || m.with) { delete h.with; continue; }
      if (!busy(h) && !busy(m) && m.van && !m.mate) m.mate = h.id;
    }
  }
  const pairTargets = (s, h) => s.staff.filter(m => m !== h && !m.with && m.van && !m.at === !h.at && !s.staff.some(x => x !== h && x.with === m.id))
    .map(m => ({ id: m.id, name: m.name, top: Math.round(Math.max(...Object.keys(SKILLS).map(k => m[k]))) }));
  function pairSet(s, helperId, mentorId) {
    const h = s.staff.find(x => x.id === helperId);
    if (!h) return 'Нет такого мастера';
    if (!mentorId) { delete h.with; pairSync(s); return null; }
    if (s.staff.some(x => x.with === h.id)) return h.name + ': с этим мастером уже ездит напарник';
    const m = pairTargets(s, h).find(x => x.id === mentorId);
    if (!m) return 'С этим мастером поехать нельзя';
    release(s, h); h.with = m.id; pairSync(s);
    return null;
  }
  // Чему напарник ещё может научиться у наставника: навыки, где запас больше GAP.
  const pairLearn = (h, m) => Object.keys(SKILLS).filter(k => h[k] < m[k] - PAIR.GAP);

  // ---------- Профилактика: свободного мастера можно отправить на осмотр техники к клиенту или по контракту ----------
  // Осмотр идёт после заявок, если остались часы. Клиенту — доверие, по контракту — меньше вызовов на неделю.
  const PM = { HOURS: 1.5, PAY: 50, TRUST: 5, GAP: 10, CALM: 5, CALM_K: 0.6 };
  const PM_MILES = { gas: 14, super: 8, bank: 5 };
  // Куда ехать: id 'c3' — клиент по номеру в CLIENTS, 'kgas' — контракт.
  function pmPlace(id) {
    if (!id) return null;
    if (id[0] === 'c') { const c = CLIENTS[Number(id.slice(1))]; return c ? { id, client: c.name, miles: c.miles, zone: c.zone, kind: c.kind } : null; }
    const k = CONTRACTS.find(x => x.id === id.slice(1));
    return k ? { id, client: k.name, miles: PM_MILES[k.id], zone: zoneByMiles(PM_MILES[k.id]), contract: k.id } : null;
  }
  function pmHours(s, tech, pl, near) {
    if (!pl) return 0;
    if (near == null) near = tech.queue.some(id => { const q = s.tickets.find(x => x.id === id); return q && q.zone === pl.zone; });
    return travelHours(s, pl, near, tech) * (tr(tech).road || 1) + PM.HOURS * (tr(tech).work || 1);
  }
  // Сколько дней ещё нельзя: клиента осматривают не чаще раза в две недели, контракт — пока действует прошлый осмотр.
  function pmWait(s, pl) {
    if (pl.contract) { const c = (s.calm || {})[pl.contract]; return c ? Math.max(0, c - PM.CALM + PM.GAP - s.day) : 0; }
    const c = (s.clients || {})[pl.client];
    return c && c.pm ? Math.max(0, c.pm + PM.GAP - s.day) : 0;
  }
  // Список для выбора: куда этот мастер может поехать на осмотр сегодня.
  function pmTargets(s, tech) {
    const ids = CLIENTS.map((c, i) => clientOn(s, c) ? 'c' + i : null).filter(Boolean).concat(s.contracts.map(id => 'k' + id));
    return ids.map(pmPlace).filter(pl => pl.contract || !((s.clients || {})[pl.client] || {}).away).map(pl => {
      const c = pl.contract ? null : (s.clients || {})[pl.client] || { t: TRUST.START };
      const other = s.staff.find(p => p !== tech && p.pm === pl.id);
      return Object.assign(pl, { hours: pmHours(s, tech, pl), wait: pmWait(s, pl), taken: other ? other.name : null, trust: c ? Math.round(c.t) : null,
        near: tech.queue.some(id => { const q = s.tickets.find(x => x.id === id); return q && q.zone === pl.zone; }) });
    }).sort((a, b) => (a.wait ? 1 : 0) - (b.wait ? 1 : 0) || (a.contract ? 0 : 1) - (b.contract ? 0 : 1) || a.trust - b.trust);
  }
  function pmSet(s, techId, id) {
    const p = s.staff.find(x => x.id === techId);
    if (!p) return 'Нет такого мастера';
    if (!id) { delete p.pm; return null; }
    if (!canGo(p)) return p.name + (p.van ? ' сегодня не выезжает' : ': нет фургона');
    const pl = pmTargets(s, p).find(x => x.id === id);
    if (!pl) return 'Туда сейчас не поехать';
    if (pl.wait) return 'Там недавно были: ещё ' + pl.wait + ' дн.';
    if (pl.taken) return 'Туда уже едет ' + pl.taken;
    p.pm = id;
    return null;
  }
  // Что осмотр даст: для подписи на экране.
  function pmView(s, p) {
    const pl = pmPlace(p.pm);
    if (!pl) return null;
    const hours = pmHours(s, p, pl), all = queuedHours(s, p);
    return Object.assign(pl, { hours, fits: all <= DAY_HOURS + 0.01, pay: PM.PAY });
  }
  // Конец рабочего дня мастера: если часы остались — осмотр. Возвращает потраченные часы.
  function pmWork(s, p, hours, been) {
    const pl = pmPlace(p.pm);
    delete p.pm;
    if (!pl || pmWait(s, pl) || (!pl.contract && ((s.clients || {})[pl.client] || {}).away) || (pl.contract && !s.contracts.includes(pl.contract))) return 0;
    const need = pmHours(s, p, pl, been.has(pl.zone)), R = s.report;
    if (hours + 0.01 < need) { R.notes.push({ ic: 'clock', text: p.name + ': на осмотр (' + pl.client + ') не хватило дня' }); return 0; }
    money(s, PM.PAY); s.stats.earned += PM.PAY; R.jobs += PM.PAY;
    const trip = { tech: p.id, tid: 'pm' + p.id, client: pl.client, zone: pl.zone, miles: pl.miles, contract: pl.contract || null, res: 'ok', pay: PM.PAY, pm: true };
    R.trips.push(trip);
    if (pl.contract) {
      s.calm = s.calm || {}; s.calm[pl.contract] = s.day + PM.CALM;
      note(s, 'Осмотр (' + p.name + '): ' + pl.client + '. Техника проверена — неделю вызовов по контракту будет заметно меньше.', 'good');
    } else {
      note(s, 'Осмотр (' + p.name + '): ' + pl.client + ', +$' + PM.PAY + '. Клиент доволен.', 'good');
      trustAdd(s, pl.client, PM.TRUST);
      const c = clientOf(s, pl.client); if (c) c.pm = s.day;
    }
    return need;
  }

  // Один фургон — один выездной мастер. Кому достался фургон, записано у человека (van).
  const hasVan = (s, tech) => !!tech.van;
  const mobile = s => s.staff.filter(p => p.van).length;
  const freeVans = s => Math.max(0, s.vans - mobile(s));
  function fillVans(s) {
    let extra = mobile(s) - s.vans;
    for (let i = s.staff.length - 1; i >= 0 && extra > 0; i--) if (s.staff[i].van) { s.staff[i].van = false; release(s, s.staff[i]); extra--; }
    for (const p of s.staff) if (!p.van && freeVans(s) > 0) p.van = true;
    fleetSync(s);
  }
  // Фургоны изнашиваются. У каждого свой износ (fleet), у мастера записан номер его фургона (vid).
  // Изношенный может встать на линии: буксир, ремонт и потерянные часы. Плановый сервис дешевле и короче.
  const VAN = { WARN: 60, PER_HOUR: 0.35, RISK: 0.25, TOW: 600, TOW_HOURS: 5, AFTER: 40, EVENT: 35, AUTO_KEEP: 300, SERVICE: 180, HOURS: 3, MIN: 15, NEW: 25, USED: 15 };
  function fleetSync(s) {
    if (!Array.isArray(s.fleet)) s.fleet = [];
    s.vanSeq = s.vanSeq || 0;
    while (s.fleet.length < s.vans) s.fleet.push({ id: ++s.vanSeq, wear: 0, shop: 0 });
    while (s.fleet.length > s.vans) {
      const used = new Set(s.staff.filter(p => p.van).map(p => p.vid)), i = s.fleet.findIndex(v => !used.has(v.id));
      s.fleet.splice(i < 0 ? s.fleet.length - 1 : i, 1);
    }
    const taken = new Set();
    for (const p of s.staff) {
      if (!p.van) { p.vid = 0; continue; }
      if (s.fleet.some(v => v.id === p.vid) && !taken.has(p.vid)) taken.add(p.vid); else p.vid = 0;
    }
    for (const p of s.staff) if (p.van && !p.vid) {
      const v = s.fleet.filter(x => !taken.has(x.id)).sort((a, b) => (a.shop - b.shop) || (a.wear - b.wear))[0];
      if (v) { p.vid = v.id; taken.add(v.id); }
    }
  }
  const vanOf = (s, p) => p.van && p.vid && Array.isArray(s.fleet) ? s.fleet.find(v => v.id === p.vid) : null;
  const vanRisk = v => v.wear < VAN.WARN ? 0 : (v.wear - VAN.WARN) / (100 - VAN.WARN) * VAN.RISK;
  const vanIdle = p => !!(p.course || p.rest || p.proj || p.with);   // фургон сегодня всё равно стоит
  // Сервис на сегодня: фургон полдня в мастерской, к вечеру как новый. Повторный вызов отменяет запись.
  function vanService(s, vanId) {
    fleetSync(s);
    const v = s.fleet.find(x => x.id === vanId);
    if (!v) return 'Нет такого фургона';
    if (v.shop) { v.shop = 0; money(s, VAN.SERVICE); return null; }
    if (v.wear < VAN.MIN) return 'Фургон почти новый, сервис пока не нужен';
    if (s.cash < VAN.SERVICE) return 'Не хватает денег';
    money(s, -VAN.SERVICE, 'van'); v.shop = 1;
    // Есть запасной — мастер сегодня едет на нём и часов не теряет.
    const h = s.staff.find(p => p.van && p.vid === v.id), held = new Set(s.staff.filter(p => p.van).map(p => p.vid));
    const spare = h && !vanIdle(h) ? s.fleet.filter(x => !x.shop && !held.has(x.id)).sort((a, b) => a.wear - b.wear)[0] : null;
    if (spare) h.vid = spare.id;
    return null;
  }
  // Сколько часов у мастера сегодня: фургон в сервисе — выезд после обеда.
  const dayHours = (s, p) => { const v = vanOf(s, p); return DAY_HOURS - (v && v.shop ? VAN.HOURS : 0) - (p.late || 0); };   // p.late — отсыпается после ночного вызова
  // Отдать фургон мастеру: свободный или тот, что сейчас у другого (fromId).
  function giveVan(s, toId, fromId) {
    const to = s.staff.find(p => p.id === toId);
    if (!to) return 'Нет такого мастера';
    if (to.van) return 'Фургон уже есть';
    if (fromId) {
      const from = s.staff.find(p => p.id === fromId);
      if (!from || !from.van) return 'У этого мастера фургона нет';
      release(s, from); from.van = false; to.vid = from.vid; from.vid = 0;
    } else if (!freeVans(s)) return 'Свободных фургонов нет';
    to.van = true;
    fleetSync(s);
    return null;
  }

  function assign(s, ticketId, techId) {
    const t = s.tickets.find(x => x.id === ticketId);
    if (!t) return 'Заявки уже нет';
    const old = s.staff.find(p => p.id === t.tech);
    if (old) old.queue = old.queue.filter(id => id !== t.id);
    t.tech = null; t.left = null; delete t.remote; delete t.field;
    if (!techId) return null;
    const tech = s.staff.find(p => p.id === techId);
    if (!tech) return 'Нет такого мастера';
    if (tech.course) return tech.name + ' на учёбе';
    if (tech.rest) return tech.name + ': выходной';
    if (tech.proj) return tech.name + ' на большом заказе';
    if (tech.with) return tech.name + ' ездит напарником и своих заявок не берёт';
    if (!hasVan(s, tech)) return 'У мастера нет фургона';
    if (t.cert && !tech.cert) return 'Нужен сертификат по защите карт';
    t.tech = tech.id;
    tech.queue.push(t.id);
    return null;
  }

  // Прогноз: в какой день мастер закончит каждую заявку, если ехать по очереди и всё чинить с первого раза.
  // Считает те же часы, что и work(): дорога «по пути» внутри дня, детали со склада и едущие, выходные по графику.
  // add — примерить заявку к мастеру: { tech, ticket }, тогда считается только его очередь.
  // Ответ по id заявки: { d: через сколько дней (0 — сегодня), late, part: ждёт деталь }.
  function forecast(s, add) {
    const out = {}, parts = Object.assign({}, s.parts), crew = [];
    for (const p of s.staff) {
      if (add && add.tech !== p.id) continue;
      const q = p.queue.map(id => s.tickets.find(t => t.id === id)).filter(Boolean);
      if (add && !p.queue.includes(add.ticket)) q.push(s.tickets.find(t => t.id === add.ticket));
      if (q.length) crew.push({ p, q: q.map(t => ({ t, left: t.left })) });
    }
    for (let d = 0; d < 15 && crew.some(c => c.q.length); d++) {
      const day = s.day + d;
      if (d) for (const o of s.orders) if (d === 1 ? o.day <= day : o.day === day) parts[o.part]++;
      for (const c of crew) {
        const p = c.p;
        if (d ? offOn(p, day) : p.rest || p.course || p.proj || p.with || !hasVan(s, p)) continue;
        let hours = d ? DAY_HOURS : dayHours(s, p), fld = p.perk === 'field', rem = p.perk === 'remote';
        const been = new Set();
        for (const x of [...c.q]) {
          if (hours <= 0.01) break;
          const t = x.t;
          if (x.left == null) {
            const free = fld && !!t.part && parts[t.part] < 1;
            if (free) fld = false; else if (t.part) { if (parts[t.part] < 1) { x.part = true; continue; } parts[t.part]--; }
            x.far = rem && t.skill === 'net'; if (x.far) rem = false;
            x.left = jobHours(s, p, t, been.has(t.zone), x.far) + (free ? t.hours * PERK.FIELD : 0);
          }
          if (!x.far && !t.remote) been.add(t.zone);
          const spent = Math.min(hours, x.left);
          x.left -= spent; hours -= spent;
          if (x.left > 0.01) break;
          out[t.id] = { d, late: false, part: !!x.part };
          c.q = c.q.filter(y => y !== x);
        }
      }
      // вечером просроченное уходит из очереди и освобождает мастера, как в nextDay
      for (const c of crew) c.q = c.q.filter(x => { if (day < x.t.due) return true; out[x.t.id] = { d: null, late: true, part: !!x.part && x.left == null }; return false; });
    }
    for (const c of crew) for (const x of c.q) out[x.t.id] = { d: null, late: false, part: !!x.part };
    return out;
  }
  // Очередь мастера: одну заявку вперёд или все по срокам. Начатую работу это не портит.
  function queueFirst(s, ticketId) {
    const p = s.staff.find(x => x.queue.includes(ticketId));
    if (!p) return 'Заявка никому не отдана';
    p.queue = [ticketId].concat(p.queue.filter(id => id !== ticketId));
    return null;
  }
  function queueByDue(s, techId) {
    const p = s.staff.find(x => x.id === techId), due = id => (s.tickets.find(t => t.id === id) || { due: 1e9 }).due;
    if (!p) return 'Нет такого мастера';
    p.queue = p.queue.slice().sort((a, b) => due(a) - due(b));
    return null;
  }

  // Режим заявки меняется, пока мастер к ней не приступил.
  function setMode(s, ticketId, mode) {
    const t = s.tickets.find(x => x.id === ticketId);
    if (!t) return 'Заявки уже нет';
    if (!MODES[mode]) return 'Нет такого режима';
    if (t.left != null) return 'Мастер уже работает над заявкой';
    if (mode === 'norm') delete t.mode; else t.mode = mode;
    return null;
  }
  // Три режима для назначенной заявки: шанс и часы у её мастера, чтобы игрок видел обмен.
  function modeView(s, t) {
    const tech = s.staff.find(p => p.id === t.tech);
    if (!tech || t.left != null) return null;
    return Object.keys(MODES).map(id => {
      const x = Object.assign({}, t, { mode: id });
      return { id, name: MODES[id].name, pct: Math.round(chance(tech, x) * 100), hours: jobHours(s, tech, x), on: (t.mode || 'norm') === id };
    });
  }
  // Назначенные заявки, на которые мастер не выедет: детали нет на складе. Курьер решает это сегодня же.
  function partWarning(s) {
    const left = Object.assign({}, s.parts), miss = {}, tickets = [];
    for (const p of s.staff) {
      if (!canGo(p)) continue;
      let fld = p.perk === 'field';   // полевой ремонт: одну заявку в день сделает и без детали
      for (const id of p.queue) {
        const t = s.tickets.find(x => x.id === id);
        if (!t || !t.part || t.left != null) continue;
        if (left[t.part] > 0) left[t.part]--; else if (fld) fld = false; else { miss[t.part] = (miss[t.part] || 0) + 1; tickets.push({ id: t.id, client: t.client, part: t.part, tech: p.id, hot: t.due <= s.day }); }
      }
    }
    const parts = Object.keys(miss).map(k => ({ part: k, n: miss[k], cost: miss[k] * rushPrice(s, k) }));
    return tickets.length ? { tickets, parts, cost: parts.reduce((a, x) => a + x.cost, 0) } : null;
  }
  function rushMissing(s) {
    const w = partWarning(s);
    if (!w) return null;
    if (s.cash < w.cost) return 'Не хватает денег';
    for (const x of w.parts) for (let i = 0; i < x.n; i++) buyPart(s, x.part, true);
    return null;
  }

  // Диспетчер: сначала горящие и дорогие, каждому мастеру не больше рабочего дня.
  // ---------- Большой заказ: партия техники на стенде в мастерской. Мастера на заказе по заявкам не ездят, фургон им не нужен. ----------
  const PROJ = { FAIL_TRUST: 30, FROM: 12, GAP: 16, GAP_RND: 10, WAIT: 3, DAYS: 6, RATE: 85, REP_OK: 3, REP_FAIL: 4, MIN_REP: 28, MIN_STAFF: 2, FAT: 6, TRUST: 12 };
  const PROJECTS = [
    { id: 'pos', skill: 'pos', kinds: ['mall', 'shop', 'diner'], title: 'Партия кассовых терминалов', what: 'привозит коробки с терминалами: перепрошить и проверить каждый.' },
    { id: 'atm', skill: 'atm', kinds: ['bank'], title: 'Банкоматы для новых отделений', what: 'привозит банкоматы со склада: собрать, настроить и прогнать тесты.' },
    { id: 'net', skill: 'net', kinds: ['gas', 'truck', 'pharmacy', 'bowling', 'park'], title: 'Кассовая сеть под ключ', what: 'привозит кассы и роутеры: связать в одну сеть и проверить оплату картой.' },
    // Только с направлением «Рабочие места и очередь»
    { id: 'seats', desk: true, skill: 'net', kinds: ['bank', 'post', 'med'], title: 'Рабочие места для нового зала', what: 'привозит компьютеры, мониторы и принтеры: собрать, настроить и проверить каждое место.' },
    { id: 'queue', desk: true, skill: 'atm', kinds: ['bank', 'post', 'med'], title: 'Электронная очередь под ключ', what: 'привозит киоски, табло и колонки: собрать на стенде и прогнать вызов по всем окнам.' },
  ];
  // Сколько часов заказа мастер закрывает за день: решают навык и усталость.
  function projSpeed(p, pr) {
    return Math.round(DAY_HOURS * (0.45 + p[pr.skill] / 90) * (1 - p.fatigue / 250) * 10) / 10;
  }
  function projMake(s) {
    const list = PROJECTS.filter(x => !x.desk || deskStory(s)), P = list[Math.floor(rnd(s) * list.length)];
    const cls = liveClients(s).filter(c => P.kinds.includes(c.kind)), c = cls[Math.floor(rnd(s) * cls.length)];
    const hours = Math.round((14 + 9 * Math.min(s.staff.length, 6)) / 2) * 2;
    return { id: P.id, skill: P.skill, title: P.title, what: P.what, client: c.name, kind: c.kind, hours, days: PROJ.DAYS, pay: Math.round(hours * PROJ.RATE / 10) * 10, until: s.day + PROJ.WAIT - 1 };
  }
  function projTake(s) {
    const o = s.projOffer;
    if (!o) return 'Предложения уже нет';
    s.project = { id: o.id, skill: o.skill, title: o.title, client: o.client, kind: o.kind, hours: o.hours, left: o.hours, pay: o.pay, due: s.day + o.days - 1 };
    s.projOffer = null;
    note(s, 'Взят большой заказ: ' + o.title.toLowerCase() + ' (' + o.client + '), ' + o.hours + ' ч за $' + o.pay + '.', 'good');
    return null;
  }
  function projDecline(s) {
    if (!s.projOffer) return 'Предложения уже нет';
    s.projOffer = null; s.projNext = s.day + PROJ.GAP;
    return null;
  }
  // Поставить мастера на заказ или снять с него.
  function projToggle(s, id) {
    const p = s.staff.find(x => x.id === id);
    if (!p) return 'Нет такого мастера';
    if (!s.project) return 'Большого заказа сейчас нет';
    if (p.course) return p.name + ' на учёбе';
    p.proj = !p.proj;
    if (p.proj) { release(s, p); p.rest = false; }
    pairSync(s);
    return null;
  }
  function projWork(s, p, R) {
    const pr = s.project;
    if (pr.left <= 0.01) return;
    const h = Math.min(pr.left, projSpeed(p, pr));
    pr.left = Math.round((pr.left - h) * 10) / 10;
    R.proj = Math.round(((R.proj || 0) + h) * 10) / 10;
    p.fatigue = clamp(p.fatigue + PROJ.FAT * (tr(p).fat || 1), 0, 100);
    p[pr.skill] = clamp(p[pr.skill] + 0.2 * (tr(p).learn || 1), 0, 99);
  }
  function projEnd(s) {
    for (const p of s.staff) delete p.proj;
    s.project = null; s.projNext = s.day + PROJ.GAP + Math.floor(rnd(s) * PROJ.GAP_RND);
  }
  function projEvening(s, R) {
    const pr = s.project;
    if (!pr) return;
    if (pr.left <= 0.01) {
      money(s, pr.pay); s.stats.earned += pr.pay;
      s.rep = clamp(s.rep + PROJ.REP_OK, 0, 100);
      trustAdd(s, pr.client, PROJ.TRUST);
      R.projEnd = { ok: true, rep: PROJ.REP_OK, pay: pr.pay, title: pr.title, client: pr.client };
      R.notes.push({ ic: 'wrench', text: 'Большой заказ сдан в срок: ' + pr.client + ' платит $' + pr.pay + ', репутация +' + PROJ.REP_OK, good: true });
      note(s, 'Большой заказ сдан: ' + pr.client + ', +$' + pr.pay + '.', 'good');
      projEnd(s);
    } else if (s.day >= pr.due) {
      const pay = Math.round((pr.hours - pr.left) * PROJ.RATE / 2 / 10) * 10;
      if (pay) { money(s, pay); s.stats.earned += pay; }
      s.rep = clamp(s.rep - PROJ.REP_FAIL, 0, 100);
      trustAdd(s, pr.client, -PROJ.FAIL_TRUST);
      R.projEnd = { ok: false, rep: -PROJ.REP_FAIL, pay, title: pr.title, client: pr.client };
      R.notes.push({ ic: 'fire', text: 'Большой заказ сорван: срок вышел, не доделано ' + String(pr.left).replace('.', ',') + ' ч. ' + pr.client + (pay ? ' платит за сделанное половину — $' + pay : ' не платит') + ', репутация −' + PROJ.REP_FAIL });
      note(s, 'Большой заказ сорван: ' + pr.client + ' забирает технику.', 'bad');
      projEnd(s);
    }
  }
  // ---------- Горячие дни: город за три дня предупреждает о наплыве. Взял дежурство — в назначенный день придёт пачка срочных заявок. ----------
  // Случай партии (rnd) не трогаем: кто дежурство не берёт, у того всё идёт как шло. Заявки и детали известны заранее.
  const HOT = { FROM: 28, GAP: 34, RND: 9, AHEAD: 3, PAY: 1.5, MIN_REP: 28, GOOD: 0.8, BAD: 0.5, REP_OK: 4, REP_BAD: 3, MIN: 4, MAX: 12 };
  const HOTS = [
    { id: 'match', ic: 'medal', img: 'hot_match', zone: 'center', skill: 'pos', title: 'Матч на стадионе', where: 'у стадиона', text: 'В Центр съедется весь город. Кассы с хот-догами и шарфами будут стучать без остановки, и какие-то не выдержат.', cl: [['Stadium Gate Kiosk', 3], ['Arena Snack Bar', 3], ['Downtown Fan Shop', 2]] },
    { id: 'sale', ic: 'money', img: 'hot_sale', zone: 'east', skill: 'pos', title: 'Большая распродажа', where: 'в Ист-Сайде', text: 'Магазины Ист-Сайда открываются в шесть утра. Очередь займут с вечера, а кассы не меняли с прошлого века.', cl: [['Eastgate Outlet', 8], ['Shoe Barn Eastside', 9], ['Discount Corner', 7]] },
    { id: 'storm', ic: 'storm', img: 'ev_storm', zone: 'parma', skill: 'net', not: 'winter', title: 'Грозовой фронт', where: 'в Парме', text: 'Синоптики обещают грозу с озера. После молний в Парме всегда одно и то же: свет вернулся, а связь с банком нет.', cl: [['Ridge Motel', 13], ['Parma Car Wash', 12], ['Hilltop Grocery', 15]] },
    { id: 'weekend', ic: 'bank', img: 'hot_weekend', zone: 'center', skill: 'atm', title: 'Длинные выходные', where: 'в Центре', text: 'Город уезжает отдыхать и перед дорогой снимает наличные. Банкоматы в Центре опустеют, зажуют карты и встанут.', cl: [['Union Station ATM', 2], ['Main Avenue ATM', 3], ['Hotel Lobby ATM', 4]] },
    { id: 'fair', ic: 'news', img: 'hot_fair', zone: 'lake', skill: 'pos', not: 'winter', title: 'Ярмарка у озера', where: 'на Берегу Эри', text: 'Палатки, карусель и сотня продавцов, которые впервые видят кассовый терминал.', cl: [['Harbor Fair Booth', 20], ['Lakefront Food Truck', 18], ['Fair Ticket Office', 22]] },
  ];
  const hotOf = h => HOTS.find(x => x.id === h.id);
  const hotNext = s => s.hotNext || HOT.FROM + hash('горячо' + s.lots) % HOT.RND;
  // Какие именно поломки придут: решено в день предупреждения, поэтому прогноз по деталям честный.
  function hotMake(s) {
    const day = s.day + HOT.AHEAD, k = hash('наплыв' + s.lots + ':' + s.day), sea = seasonOf(day).id, last = s.hotLast;
    const L = HOTS.filter(h => h.not !== sea && h.id !== last), H = L[k % L.length], crew = s.staff.filter(p => p.van).length;
    const n = clamp(2 + Math.round(crew * 1.3), HOT.MIN, HOT.MAX), pool = FAULTS.filter(f => !f.desk && f.diff <= maxDiff(s) && !f.cert && f.hours <= 2);
    const own = pool.filter(f => f.skill === H.skill), jobs = [];
    for (let i = 0; i < n; i++) {
      const z = hash(k + '/' + i), A = own.length && z % 10 < 7 ? own : pool, f = A[(z >>> 5) % A.length], c = H.cl[(z >>> 12) % H.cl.length];
      jobs.push({ f: FAULTS.indexOf(f), c: H.cl.indexOf(c), pay: Math.round(f.pay * HOT.PAY * (1 + s.rep / 400) / 5) * 5 });
    }
    return { id: H.id, day, n, jobs, take: false, ok: 0 };
  }
  function hotTake(s) {
    const h = s.hot;
    if (!h || h.take || s.day >= h.day) return 'Предложения уже нет';
    h.take = true;
    note(s, 'Взяли дежурство: ' + hotOf(h).title.toLowerCase() + ', заявок будет ' + h.n + '.', 'good');
    return null;
  }
  function hotSkip(s) {
    if (!s.hot || s.hot.take) return 'Предложения уже нет';
    hotClose(s);
    return null;
  }
  function hotClose(s) { s.hotLast = s.hot.id; s.hotNext = s.hot.day + HOT.GAP + hash('пауза' + s.lots + ':' + s.hot.day) % HOT.RND; s.hot = null; }
  // Чего не хватит: детали под наплыв плюс под уже открытые заявки минус склад и всё, что едет.
  function hotParts(s) {
    const need = {}, list = [];
    if (s.hot && s.day < s.hot.day) for (const j of s.hot.jobs) { const k = FAULTS[j.f].part; if (k) need[k] = (need[k] || 0) + 1; }
    for (const k in need) {
      const busy = s.tickets.filter(t => t.part === k && t.left == null).length, have = s.parts[k] + s.orders.filter(o => o.part === k).length - busy;   // бывает и меньше нуля: деталей нет даже на открытые заявки
      list.push({ part: k, need: need[k], have: clamp(have, 0, need[k]), n: Math.max(0, need[k] - have) });
    }
    return { list, n: list.reduce((a, x) => a + x.n, 0), cost: list.reduce((a, x) => a + x.n * partPrice(s, x.part), 0) };
  }
  function hotBuy(s) {
    const v = hotParts(s);
    if (!s.hot || !s.hot.take) return 'Сначала возьмите дежурство';
    if (!v.n) return 'Всё уже есть';
    if (s.cash < v.cost) return 'Не хватает денег: нужно $' + v.cost;
    for (const x of v.list) for (let i = 0; i < x.n; i++) buyPart(s, x.part, false);
    return null;
  }
  // Утро: предупреждение, а в назначенный день — сами заявки.
  function hotMorning(s, R) {
    if (s.over) return;
    if (s.hot && !s.hot.take && s.day >= s.hot.day) hotClose(s);
    const h = s.hot;
    if (!h) {
      if (s.day >= hotNext(s) && s.rep >= HOT.MIN_REP && s.staff.some(p => p.van)) { s.hot = hotMake(s); R.hotNew = s.hot.id; }
      return;
    }
    if (!h.take || h.came || s.day < h.day) return;
    const H = hotOf(h);
    h.came = true;
    for (const [i, j] of h.jobs.entries()) {   // половина ждёт только до вечера: без готовых деталей её не успеть
      const f = FAULTS[j.f], c = H.cl[j.c];
      s.tickets.push({ id: ++s.nextId, client: c[0], miles: c[1], dev: f.dev, fault: f.name, skill: f.skill, diff: f.diff, hours: f.hours, left: null, pay: j.pay, part: f.part, cert: false, due: s.day + i % 2, tech: null, contract: null, zone: H.zone, hot: h.id });
    }
    R.hotCame = h.id;
    note(s, H.title + ': пришло горячих заявок ' + h.n + '. Половина ждёт до вечера, остальные до завтра.');
  }
  // Вечер: когда горячих заявок не осталось (сделаны или вышел срок), город подводит итог.
  function hotEvening(s, R) {
    const h = s.hot;
    if (!h || !h.came || s.tickets.some(t => t.hot)) return;
    const H = hotOf(h), part = h.ok / h.n, good = part >= HOT.GOOD - 1e-9, bad = part < HOT.BAD, was = s.rep;
    s.rep = clamp(s.rep + (good ? HOT.REP_OK : bad ? -HOT.REP_BAD : 0), 0, 100);
    if (good) s.stats.hot = (s.stats.hot || 0) + 1;
    R.hotEnd = { id: h.id, title: H.title, ok: h.ok, n: h.n, good, bad, rep: s.rep - was };
    const text = H.title + ': сделано ' + h.ok + ' из ' + h.n + (good ? '. Город благодарит, репутация +' + HOT.REP_OK : bad ? '. Дежурство провалено, репутация −' + HOT.REP_BAD : '. Терпимо: ни похвалы, ни жалоб');
    R.notes.push({ ic: H.ic, text, good, bad });
    note(s, text + '.', good ? 'good' : bad ? 'bad' : '');
    hotClose(s);
  }
  function hotView(s) {
    const h = s.hot;
    if (!h) return {};
    const H = hotOf(h), P = hotParts(s), crew = s.staff.filter(p => p.van && !p.course).length;
    return { id: h.id, title: H.title, text: H.text, where: H.where, zone: ZONES[H.zone].name, ic: H.ic, img: H.img, skill: SKILLS[H.skill], n: h.n, day: h.day, wait: h.day - s.day, take: h.take, came: !!h.came, ok: h.ok,
      left: s.tickets.filter(t => t.hot).length, free: s.tickets.filter(t => t.hot && !t.tech).length, need: Math.ceil(h.n * HOT.GOOD - 1e-9), pay: h.jobs.reduce((a, j) => a + j.pay, 0),
      hours: h.jobs.reduce((a, j) => a + FAULTS[j.f].hours, 0), crew, parts: P.list, miss: P.n, cost: P.cost, last: h.came ? Math.max(0, ...s.tickets.filter(t => t.hot).map(t => t.due)) - s.day : null };
  }

  // ---------- Чемпионат мастеров: раз в сезон в понедельник приходит приглашение, в пятницу вечером заканчивается подготовка, в субботу три раунда. ----------
  // Мастер всю неделю работает как обычно: важны навыки, усталость к вечеру пятницы и вечерние тренировки. Случай партии (rnd) не трогаем.
  const CUP = { FROM: 41, GAP: 60, FEE: 200, DRILL: 2, TIRE: 6, FOES: 5, PRIZE: [2500, 1000, 400], REP: [5, 2, 1], MOOD: [20, 10, 6, 2], LEARN: 1.5,
    MODES: { care: { name: 'Аккуратно', k: 15, pts: 60, miss: 40 }, even: { name: 'Ровно', k: 0, pts: 80, miss: 40 }, push: { name: 'На рекорд', k: -22, pts: 115, miss: 0 } } };
  const CUP_ROUNDS = [
    { skill: 'atm', tasks: ['Замятая купюра', 'Банкомат с тремя неисправностями', 'Сборка диспенсера вслепую'] },
    { skill: 'pos', tasks: ['Касса после пролитого кофе', 'Терминал без инструкции', 'Пять терминалов подряд'] },
    { skill: 'net', tasks: ['Обрыв в стене', 'Связь с банком на время', 'Чужая стойка с проводами'] },
  ];
  const CUP_FIRMS = ['Erie Cash Service', 'Buckeye Terminal', 'Toledo Repair Co', 'Canton Fixers', 'Dayton Cash Lab'];
  const cupMan = s => s.cup && s.staff.find(p => p.id === s.cup.who);
  function cupMake(s) {
    const n = (s.cups || []).length + (s.cupMiss || 0), foes = [];
    for (let i = 0; i < CUP.FOES; i++) {
      const h = hash('соперник' + s.lots + ':' + n + '/' + i), L = 63 + Math.min(n, 5) * 3 + h % 17 - 8;
      foes.push({ firm: CUP_FIRMS[i], name: FIRST[(h >>> 6) % FIRST.length], pts: CUP_ROUNDS.map((_, r) => clamp(L + hash(h + 'р' + r) % 45 - 22, 10, 115)) });
    }
    return { n, fri: s.day + 4, st: 'offer', who: 0, on: true, drill: 0, form: null, foes, diff: CUP_ROUNDS.map((_, r) => hash('задание' + s.lots + ':' + n + r) % 3), own: [] };
  }
  const cupFat = (s, p) => s.cup.form ? s.cup.form.fatigue : p.fatigue, cupMood = (s, p) => s.cup.form ? s.cup.form.morale : p.morale;
  function cupChance(s, p, r, mode) {
    return Math.round(clamp(50 + p[CUP_ROUNDS[r].skill] * 0.5 - s.cup.diff[r] * 5 + s.cup.drill * CUP.DRILL - cupFat(s, p) * 0.25 + (cupMood(s, p) - 60) * 0.1 + CUP.MODES[mode].k, 5, 97));
  }
  function cupEnter(s, id) {
    const c = s.cup, p = s.staff.find(x => x.id === id);
    if (!c || c.st !== 'offer') return 'Запись закончена';
    if (!p) return 'Такого мастера нет';
    if (s.cash < CUP.FEE) return 'Не хватает денег: взнос $' + CUP.FEE;
    money(s, -CUP.FEE); c.who = id; c.st = 'prep';
    note(s, p.name + ': заявка на чемпионат мастеров подана, взнос $' + CUP.FEE + '.', 'good');
    return null;
  }
  function cupSkip(s) {
    if (!s.cup || s.cup.st !== 'offer') return 'Приглашения уже нет';
    s.cupMiss = (s.cupMiss || 0) + 1; cupClose(s);
    return null;
  }
  function cupClose(s) { s.cupNext = s.cup.fri - 4 + CUP.GAP; s.cup = null; }
  function cupDrill(s) { if (!s.cup || s.cup.st !== 'prep') return 'Тренировки закончились'; s.cup.on = !s.cup.on; return null; }
  // Мастер ушёл из фирмы раньше чемпионата — выступать некому.
  function cupLost(s, R) {
    if (!s.cup || (s.cup.st !== 'prep' && s.cup.st !== 'live') || cupMan(s)) return false;
    const text = 'Чемпионат мастеров пройдёт без нас: участника больше нет в фирме';
    if (R) R.notes.push({ ic: 'medal', text, bad: true });
    note(s, text + '.', 'bad'); s.cupMiss = (s.cupMiss || 0) + 1; cupClose(s);
    return true;
  }
  // Вечер буднего дня: тренировка. В пятницу запоминаем, в какой форме мастер едет на чемпионат.
  function cupEvening(s, R) {
    const c = s.cup;
    if (!c || c.st !== 'prep' || cupLost(s, R)) return;
    const p = cupMan(s);
    if (c.on && !R.rest.includes(p.id)) { c.drill++; p.fatigue = clamp(p.fatigue + CUP.TIRE, 0, 100); }
    if (s.day >= c.fri) c.form = { fatigue: p.fatigue, morale: p.morale };
  }
  function cupMorning(s, R) {
    if (s.over) return;
    const c = s.cup;
    if (c && c.st === 'offer' && s.day > c.fri) cupSkip(s);
    else if (c && c.st === 'prep' && !cupLost(s, R) && s.day > c.fri) { c.st = 'live'; R.cupLive = true; }
    if (!s.cup && s.day % 5 === 1 && s.day >= (s.cupNext || CUP.FROM) && s.staff.length) { s.cup = cupMake(s); R.cupNew = true; }
  }
  const cupSum = a => a.reduce((x, y) => x + y, 0);
  function cupPlay(s, mode) {
    const c = s.cup, p = cupMan(s), M = CUP.MODES[mode];
    if (!c || c.st !== 'live' || !p || !M) return 'Сейчас не ваш выход';
    const r = c.own.length, ok = hash('выход' + s.lots + ':' + c.n + ':' + r + ':' + p.id) % 100 < cupChance(s, p, r, mode);   // бросок один на раунд: темп меняет шанс, а не везение
    c.own.push({ mode, ok, pts: ok ? M.pts : M.miss });
    if (c.own.length < CUP_ROUNDS.length) return null;
    const sum = cupSum(c.own.map(x => x.pts)), place = 1 + c.foes.filter(f => cupSum(f.pts) > sum).length, i = place - 1, was = s.rep;
    c.st = 'done'; c.place = place; c.prize = CUP.PRIZE[i] || 0;
    if (c.prize) money(s, c.prize);
    s.rep = clamp(s.rep + (CUP.REP[i] || 0), 0, 100); c.rep = s.rep - was;
    p.morale = clamp(p.morale + CUP.MOOD[Math.min(i, 3)], 0, 100);
    for (const R of CUP_ROUNDS) p[R.skill] = clamp(p[R.skill] + CUP.LEARN, 0, 99);
    if (place <= 3) (p.medals = p.medals || []).push(place);
    if (place === 1) s.stats.cup = (s.stats.cup || 0) + 1;
    (s.cups = s.cups || []).push({ d: c.fri, name: p.name, place, sum });
    if (s.cups.length > 40) { s.cups.shift(); s.cupMiss = (s.cupMiss || 0) + 1; }
    note(s, 'Чемпионат мастеров: ' + p.name + ', место ' + place + ' из ' + (CUP.FOES + 1) + (c.prize ? ', приз $' + c.prize : '') + '.', place <= 3 ? 'good' : '');
    return null;
  }
  // Начали новый день, не доиграв: оставшиеся раунды мастер проходит ровно.
  function cupFinish(s, R) {
    if (!s.cup) return;
    if (s.cup.st === 'live' && !cupLost(s, R)) while (s.cup.st === 'live') cupPlay(s, 'even');
    if (s.cup && s.cup.st === 'done') { const c = s.cup, m = cupMan(s); R.cupEnd = { place: c.place, name: (m || s.cups[s.cups.length - 1]).name, prize: c.prize, rep: c.rep }; cupClose(s); }
  }
  function cupView(s) {
    const c = s.cup, past = (s.cups || []).slice().reverse();
    if (!c) return { past, next: s.cupNext || CUP.FROM };
    const p = cupMan(s), r = c.own.length, odds = q => CUP_ROUNDS.map((R, i) => ({ skill: R.skill, name: SKILLS[R.skill], c: cupChance(s, q, i, 'even') }));
    const table = c.foes.map(f => ({ name: f.name, firm: f.firm, pts: f.pts.slice(0, r), sum: cupSum(f.pts.slice(0, r)) }));
    if (p) table.push({ me: true, name: p.name, firm: s.company, pts: c.own.map(x => x.pts), sum: cupSum(c.own.map(x => x.pts)) });
    table.sort((a, b) => b.sum - a.sum || !!b.me - !!a.me);
    const lead = Math.max(0, ...table.filter(x => !x.me).map(x => x.sum)), T = CUP_ROUNDS[r];
    return { st: c.st, n: c.n, past, fee: CUP.FEE, tech: p || null, left: c.fri - s.day + 1, drill: c.drill, on: c.on, fatigue: p ? Math.round(cupFat(s, p)) : 0, morale: p ? Math.round(cupMood(s, p)) : 0, odds: p ? odds(p) : null,
      list: c.st === 'offer' ? s.staff.map(q => { const o = odds(q); return { id: q.id, odds: o, avg: Math.round(cupSum(o.map(x => x.c)) / 3) }; }).sort((a, b) => b.avg - a.avg) : [],
      tasks: CUP_ROUNDS.map((R, i) => ({ skill: R.skill, name: R.tasks[c.diff[i]], diff: c.diff[i] })), round: r, own: c.own, table, gap: p ? cupSum(c.own.map(x => x.pts)) - lead : 0,
      modes: c.st === 'live' && p && T ? Object.keys(CUP.MODES).map(m => ({ id: m, name: CUP.MODES[m].name, c: cupChance(s, p, r, m), pts: CUP.MODES[m].pts, miss: CUP.MODES[m].miss })) : [], place: c.place, prize: c.prize, rep: c.rep };
  }

  // Утро нового дня: предложение приходит раз в несколько недель и ждёт ответа три дня.
  function projMorning(s, R) {
    if (s.projOffer && s.day > s.projOffer.until) {
      R.notes.push({ ic: 'info', text: 'Большой заказ ушёл к другим: ' + s.projOffer.client + ' не дождался ответа' });
      s.projOffer = null; s.projNext = s.day + PROJ.GAP;
    }
    if (!s.project && !s.projOffer && !s.over && s.day >= (s.projNext || PROJ.FROM) && s.rep >= PROJ.MIN_REP && s.staff.length >= PROJ.MIN_STAFF) s.projOffer = projMake(s);
  }
  // Всё о заказе для экрана: кто на нём, сколько делают в день, успевают ли.
  function projView(s) {
    const o = s.projOffer, pr = s.project, x = pr || o;
    if (!x) return {};
    const staff = s.staff.map(p => ({ id: p.id, name: p.name, on: !!p.proj, speed: projSpeed(p, x), course: !!p.course, van: !!p.van, queue: p.queue.length, skill: Math.round(p[x.skill]) }));
    if (o) {
      const top = staff.filter(p => !p.course).map(p => p.speed).sort((a, b) => b - a);
      let need = 0, sum = 0;
      while (need < top.length && sum * o.days < o.hours) sum += top[need++];
      return { offer: Object.assign({ wait: Math.max(1, o.until - s.day + 1), need: sum * o.days >= o.hours ? need : 0, best: top[0] || 0 }, o), staff };
    }
    const perDay = Math.round(staff.filter(p => p.on).reduce((a, p) => a + p.speed, 0) * 10) / 10, daysLeft = pr.due - s.day + 1;
    const eta = perDay > 0 ? Math.ceil(pr.left / perDay - 0.001) : null;
    return { project: pr, staff, crew: staff.filter(p => p.on).length, perDay, daysLeft, eta, ok: eta != null && eta <= daysLeft, left: pr.left, done: Math.round((pr.hours - pr.left) * 10) / 10, pct: Math.round((1 - pr.left / pr.hours) * 100), needPerDay: Math.round(pr.left / daysLeft * 10) / 10 };
  }

  // Приказ диспетчеру: что для него главное, когда он раздаёт заявки. Без приказа (кнопка «Раздать заявки») — по срокам.
  const ORDERS = {
    due: { name: 'Сроки', ic: 'clock', text: 'Сначала то, что горит. Каждой заявке — тот, у кого выше шанс починить.' },
    money: { name: 'Деньги', ic: 'money', text: 'Сначала горящие, потом самые дорогие. Дешёвые заявки ждут до последнего дня.' },
    care: { name: 'Беречь людей', ic: 'heart', hours: 6, tired: 50, text: 'Не больше 6 часов на мастера; уставшим — только то, что горит. Заявок закроете меньше, зато люди не выматываются.' },
    teach: { name: 'Учить', ic: 'course', min: 0.55, text: 'Несрочное достаётся самому неопытному, кто справится: навыки растут у всей команды, но переделок больше.' },
  };
  const orderOf = s => ORDERS[s.order] ? s.order : 'due';
  function setOrder(s, id) {
    if (!ORDERS[id]) return 'Нет такого приказа';
    s.order = id;
    return null;
  }
  // Сколько таких деталей ещё никем не занято: по одной держим на каждую розданную, но не начатую заявку.
  const partFree = (s, k) => s.parts[k] - s.tickets.filter(t => t.part === k && t.left == null && t.tech && s.staff.some(p => p.id === t.tech && canGo(p))).length;
  function autoAssign(s, order) {
    const O = ORDERS[order] || {}, hot = t => t.due <= s.day ? 0 : 1;
    const open = s.tickets.filter(t => !t.tech).sort(order === 'money' ? (a, b) => hot(a) - hot(b) || b.pay - a.pay || a.due - b.due : (a, b) => a.due - b.due || b.pay - a.pay);
    const cap = O.hours || DAY_HOURS + 1;
    // Две базы: несрочную заявку не везут через весь штат, если на ближней базе есть кому выехать — она подождёт своих.
    const able = p => !p.course && !p.rest && !p.proj && !p.with && hasVan(s, p);
    const crew = { home: s.staff.some(p => able(p) && !inBranch(s, p)), away: s.staff.some(p => able(p) && inBranch(s, p)) };
    const detour = (p, t) => { const b = inBranch(s, p), other = b ? t.miles : t.zone === BRANCH.zone ? BRANCH.local : t.miles + BRANCH.far; return crew[b ? 'home' : 'away'] && milesFor(s, p, t) - other >= BRANCH.detour; };
    for (const t of open) {
      if (t.part && partFree(s, t.part) < 1) continue;
      let best = null, bestScore = -9;
      for (const p of s.staff) {
        if (p.course || p.rest || p.proj || p.with || !hasVan(s, p) || (t.cert && !p.cert)) continue;
        if (s.branch && hot(t) && detour(p, t)) continue;
        if (queuedHours(s, p) + jobHours(s, p, t) > (hot(t) ? cap : DAY_HOURS + 1)) continue;
        if (O.tired && hot(t) && p.fatigue >= O.tired) continue;
        const c = chance(p, t);
        if (c < 0.45) continue;
        let score = c - queuedHours(s, p) / 40 + (isNear(s, p, t) ? 0.08 : 0);   // по пути — чуть охотнее
        if (O.min && hot(t) && c >= O.min) score = 2 - p[t.skill] / 100 - queuedHours(s, p) / 40;   // учим: несрочное — тому, у кого навык ниже
        if (s.branch) score -= travelHours(s, t, false, p) / 8;   // две базы: заявка идёт тому, кому ближе
        if (score > bestScore) { bestScore = score; best = p; }
      }
      if (best) assign(s, t.id, best.id);
    }
  }
  // Как успеть к сроку: перебирает порядок очереди, другого мастера и «Быстро», берёт шаг, который спасает больше заявок.
  // Без go только показывает план и возвращает всё как было; с go применяет, snap — для отмены.
  const RESCUE = { STEPS: 12, CHANCE: 0.5 };
  const rescueSnap = s => ({ q: s.staff.map(p => [p.id, p.queue.slice()]), t: s.tickets.map(t => [t.id, { tech: t.tech, left: t.left, mode: t.mode, remote: t.remote, field: t.field }]) });
  function rescueBack(s, snap) {
    for (const [id, q] of snap.q) { const p = s.staff.find(x => x.id === id); if (p) p.queue = q.slice(); }
    for (const [id, o] of snap.t) { const t = s.tickets.find(x => x.id === id); if (t) for (const k in o) if (o[k] === undefined) delete t[k]; else t[k] = o[k]; }
  }
  function rescue(s, go) {
    const first = rescueSnap(s), late = () => { const F = forecast(s); return s.tickets.filter(t => (F[t.id] || {}).late); };
    let L = late(), steps = [];
    const was = L.length;
    for (let i = 0; i < RESCUE.STEPS && L.length; i++) {
      const base = rescueSnap(s), tries = [];
      for (const id of new Set(L.map(t => t.tech))) tries.push({ k: 'due', tech: id, run: () => queueByDue(s, id) });
      for (const t of L) {
        tries.push({ k: 'first', t, run: () => queueFirst(s, t.id) });
        if (t.left != null) continue;
        const fast = p => t.mode !== 'fast' && chance(p, Object.assign({}, t, { mode: 'fast' })) >= RESCUE.CHANCE;
        for (const p of s.staff) {
          if (p.id !== t.tech && (p.course || p.rest || p.proj || p.with || !hasVan(s, p) || (t.cert && !p.cert) || chance(p, t) < RESCUE.CHANCE)) continue;
          const give = () => p.id === t.tech ? null : assign(s, t.id, p.id);
          if (p.id !== t.tech) tries.push({ k: 'give', t, tech: p.id, run: give }, { k: 'give', t, tech: p.id, run: () => give() || queueFirst(s, t.id) });
          if (fast(p)) tries.push({ k: p.id === t.tech ? 'fast' : 'give', fast: true, t, tech: p.id, run: () => give() || queueFirst(s, t.id) || setMode(s, t.id, 'fast') });
        }
      }
      let best = null;
      for (const x of tries) { if (!x.run()) { const n = late().length; if (n < (best ? best.n : L.length)) best = { x, n }; } rescueBack(s, base); }
      if (!best) break;
      best.x.run(); steps.push(best.x); L = late();
    }
    // по одной строке на заявку: последний шаг главнее
    const seen = new Set(), list = steps.reverse().filter(x => { const k = x.t ? x.t.id : 'q' + x.tech; return !seen.has(k) && seen.add(k); }).reverse().map(x => {
      const p = s.staff.find(q => q.id === (x.t ? x.t.tech : x.tech));
      return { k: x.k, id: x.t ? x.t.id : 0, client: x.t ? x.t.client : '', tech: p.id, name: p.name, fast: !!x.t && x.t.mode === 'fast', pct: x.t ? Math.round(chance(p, x.t) * 100) : 0 };
    });
    const out = { was, left: L.length, saved: was - L.length, steps: list, snap: first };
    if (!go) rescueBack(s, first);
    return out;
  }
  // Почему заявки остались без мастера: первая причина, которую надо снять. Состояние не меняет.
  function whyLeft(s) {
    const crew = s.staff.filter(p => !p.course && !p.rest && !p.proj && !p.with), go = crew.filter(p => hasVan(s, p)), out = { n: 0, part: 0, crew: 0, van: 0, cert: 0, skill: 0, hours: 0 };
    for (const t of s.tickets) {
      if (t.tech) continue;
      out.n++;
      const ok = go.filter(p => !t.cert || p.cert);
      out[t.part && partFree(s, t.part) < 1 ? 'part' : !crew.length ? 'crew' : !go.length ? 'van' : !ok.length ? 'cert' : !ok.some(p => chance(p, t) >= 0.45) ? 'skill' : 'hours']++;
    }
    return out;
  }
  // Купленный диспетчер: раздаёт по приказу и, если велено, занимает свободные часы осмотрами.
  function autoPm(s) {
    let n = 0;
    for (const p of s.staff) {
      if (!canGo(p) || p.pm) continue;
      const q = queuedHours(s, p);
      const t = pmTargets(s, p).find(x => !x.wait && !x.taken && q + x.hours <= DAY_HOURS - 0.5);
      if (t && !pmSet(s, p.id, t.id)) n++;
    }
    return n;
  }
  function dispatch(s) {
    autoAssign(s, orderOf(s));
    if (!s.autoPm) return;
    for (const p of s.staff) if (p.pm && queuedHours(s, p) > DAY_HOURS) delete p.pm;   // заявок прибавилось — осмотр подождёт
    autoPm(s);
  }
  // Для экрана: приказы и что диспетчер сделал бы прямо сейчас.
  function orderView(s) {
    return { has: !!s.upgrades.dispatcher, order: orderOf(s), pm: !!s.autoPm, serv: !!s.autoServ, servAt: VAN.WARN, servCost: VAN.SERVICE, list: Object.keys(ORDERS).map(id => ({ id, name: ORDERS[id].name, ic: ORDERS[id].ic, text: ORDERS[id].text, on: orderOf(s) === id })) };
  }

  const partPrice = (s, key) => Math.round(PARTS[key].price * (s.upgrades.lab ? 0.65 : 1) * comfy(s, 'rack', 'part', 1));

  const rushPrice = (s, key) => Math.round(partPrice(s, key) * RULES.RUSH);
  // Обычный заказ едет день. rush — курьером сегодня же, но дороже.
  function buyPart(s, key, rush) {
    const price = rush ? rushPrice(s, key) : partPrice(s, key);
    if (s.cash < price) return 'Не хватает денег';
    money(s, -price, 'parts');
    if (rush) s.parts[key]++; else s.orders.push({ part: key, day: s.day + 1 });
    return null;
  }

  // Чего и сколько не хватает на открытые заявки: заказать обычным (с учётом едущего) и привезти курьером сегодня.
  function partNeed(s, key) {
    const list = s.tickets.filter(t => t.part === key && t.left == null), have = s.parts[key], coming = s.orders.filter(o => o.part === key).length;
    const today = Math.max(0, list.length - have), later = Math.max(0, today - coming);
    const hotN = Math.max(0, list.filter(t => t.due <= s.day).length - have), rest = Math.max(0, later - hotN);   // hotN — только курьером, rest — успеют к завтрашнему утру
    return { list, have, coming, today, later, hot: hotN > 0, hotN, rest, costMix: hotN * rushPrice(s, key) + rest * partPrice(s, key), costLater: later * partPrice(s, key), costToday: today * rushPrice(s, key) };
  }
  // Перед началом дня: каких деталей не хватает и они не заказаны. rest — успеют обычным заказом, hot — срок сегодня, только курьером.
  function partShort(s) {
    const list = partKeys(s).map(k => Object.assign({ part: k }, partNeed(s, k))).filter(x => x.hotN + x.rest > 0), sum = f => list.reduce((a, x) => a + f(x), 0);
    return list.length ? { list, rest: sum(x => x.rest), hot: sum(x => x.hotN), costRest: sum(x => x.rest * partPrice(s, x.part)), costAll: sum(x => x.costMix) } : null;
  }
  // Отмена только что сделанного заказа: деньги возвращаются целиком. list — [{ part, rush, price }], всё или ничего.
  function unbuy(s, list, day) {
    if (day !== s.day) return 'Поздно: заказ уже в пути';
    const n = {};
    for (const x of list) { const k = x.part + (x.rush ? '!' : ''); n[k] = (n[k] || 0) + 1; }
    for (const x of list) {
      const have = x.rush ? s.parts[x.part] : s.orders.filter(o => o.part === x.part && o.day === s.day + 1).length;
      if (have < n[x.part + (x.rush ? '!' : '')]) return 'Детали уже нет на складе';
    }
    for (const x of list) {
      if (x.rush) s.parts[x.part]--; else s.orders.splice(s.orders.map(o => o.part === x.part && o.day === s.day + 1).lastIndexOf(true), 1);
      s.cash += x.price; s.week.costs -= x.price;
      if (s.week.by && s.week.by.parts) s.week.by.parts -= x.price;
    }
    return null;
  }

  // Неснижаемый запас: склад сам дозаказывает утром, пока «есть + едет» меньше заданного. В долг не берёт.
  const lowName = k => /^[A-Z]{2}/.test(PARTS[k].name) ? PARTS[k].name : PARTS[k].name.toLowerCase();
  function setMin(s, key, d) {
    if (!PARTS[key]) return 'Нет такой детали';
    s.min[key] = clamp((s.min[key] || 0) + d, 0, RULES.MIN_MAX);
    return null;
  }
  // Из окна «нет детали»: одним касанием велеть складу держать по штуке того, чего не хватило.
  function keepMissing(s) {
    const w = partWarning(s);
    if (!w) return [];
    const got = w.parts.map(x => x.part).filter(k => !(s.min[k] > 0));
    got.forEach(k => { s.min[k] = 1; });
    return got.map(lowName);
  }
  // Утром: чего не хватает на открытые заявки (с учётом едущего), сколько стоит дозаказать и где ещё нет запаса.
  function partsFix(s) {
    const list = [];
    for (const k of partKeys(s)) {
      const need = s.tickets.filter(t => t.part === k && t.left == null).length;
      const n = need - s.parts[k] - s.orders.filter(o => o.part === k).length;
      if (n > 0 || (need > s.parts[k] && !(s.min[k] > 0))) list.push({ part: k, n: Math.max(0, n), keep: !(s.min[k] > 0) });
    }
    const cost = list.reduce((a, x) => a + x.n * partPrice(s, x.part), 0);
    return { list, cost, n: list.reduce((a, x) => a + x.n, 0), keep: list.some(x => x.keep), can: s.cash >= cost };
  }
  // Одним касанием: дозаказать недостающее (приедет завтра) и велеть складу держать по штуке таких деталей.
  function partsFixDo(s) {
    const f = partsFix(s);
    if (!f.list.length) return 'Всё уже заказано';
    if (!f.can) return 'Не хватает денег: нужно $' + f.cost;
    for (const x of f.list) { for (let i = 0; i < x.n; i++) buyPart(s, x.part, false); if (x.keep) s.min[x.part] = 1; }
    return null;
  }
  function restock(s, R) {
    R.restock = []; R.restockShort = false;
    for (const k of partKeys(s)) {
      let n = (s.min[k] || 0) - s.parts[k] - s.orders.filter(o => o.part === k).length, got = 0;
      const price = partPrice(s, k);
      while (n-- > 0) {
        if (s.cash < price) { R.restockShort = true; break; }
        money(s, -price, 'parts'); s.orders.push({ part: k, day: s.day + 1 }); got++;
      }
      if (got) R.restock.push({ part: k, n: got, cost: got * price });
    }
    if (R.restock.length) note(s, 'Склад дозаказал сам: ' + R.restock.map(x => lowName(x.part) + ' ×' + x.n).join(', ') + '.');
  }

  function hire(s, id) {
    const i = s.market.findIndex(p => p.id === id);
    if (i < 0) return 'Кандидат уже ушёл';
    if (s.staff.length >= seats(s)) return 'Нет места: нужен офис побольше';
    const fee = 400;
    if (s.cash < fee) return 'Не хватает денег';
    money(s, -fee, 'buy');
    const p = s.market.splice(i, 1)[0];
    s.staff.push(p);
    fillVans(s);
    note(s, 'Новый сотрудник: ' + p.name + '.', 'good');
    return null;
  }

  function release(s, p) {
    for (const id of p.queue) {
      const t = s.tickets.find(x => x.id === id);
      if (t) { t.tech = null; t.left = null; delete t.remote; delete t.field; }
    }
    p.queue = []; delete p.pm;
  }

  function fire(s, id) {
    const p = s.staff.find(x => x.id === id);
    if (!p) return 'Нет такого мастера';
    release(s, p);
    s.staff = s.staff.filter(x => x !== p);
    pairSync(s);
    fillVans(s);
    money(s, -p.salary, 'buy');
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
    if (s.cash < courseCost(s, c)) return 'Не хватает денег';
    money(s, -courseCost(s, c), 'buy');
    release(s, p);
    p.course = { id: c.id, left: c.days }; p.rest = false; p.proj = false; pairSync(s);
    note(s, p.name + ' — на курсе «' + c.name + '» (' + c.days + ' дн.).');
    return null;
  }

  // Выходной на завтра: мастер не выезжает, зато отдыхает.
  function rest(s, id) {
    const p = s.staff.find(x => x.id === id);
    if (!p) return 'Нет такого мастера';
    if (p.course) return p.name + ' на учёбе';
    p.rest = !p.rest;
    if (p.rest) { release(s, p); p.proj = false; }
    pairSync(s);
    return null;
  }

  // ---------- График: выходные наперёд. p.off — разовые дни, p.offW — день недели (0–4), который повторяется. ----------
  const offOn = (p, day) => p.offW === (day - 1) % 5 ? 'week' : (p.off || []).includes(day) ? 'once' : '';
  // Касание клетки: пусто → выходной в этот день → каждую неделю → пусто. Сегодняшняя клетка — обычный выходной.
  function planOff(s, id, day) {
    const p = s.staff.find(x => x.id === id);
    if (!p) return 'Нет такого мастера';
    if (!(day >= s.day)) return 'Этот день уже прошёл';
    if (day === s.day) return rest(s, id);
    const st = offOn(p, day), off = (p.off || []).filter(d => d > s.day && d !== day);
    if (!st) off.push(day); else if (st === 'once') p.offW = (day - 1) % 5; else delete p.offW;
    if (off.length) p.off = off; else delete p.off;
    return null;
  }
  // Всем по одному дню в неделю, по очереди, чтобы не отдыхать толпой; в понедельник новых заявок больше, начинаем с конца недели.
  function planSpread(s) { s.staff.forEach((p, i) => { p.offW = [4, 2, 3, 1, 0][i % 5]; delete p.off; }); }
  function planClear(s) { for (const p of s.staff) { delete p.off; delete p.offW; } }
  function planMorning(s, R) {
    const out = [];
    for (const p of s.staff) {
      const st = offOn(p, s.day);
      if (p.off) { p.off = p.off.filter(d => d > s.day); if (!p.off.length) delete p.off; }
      if (!st || p.course || p.rest) continue;
      p.rest = true; release(s, p); out.push(p.name);   // место в большом заказе остаётся за мастером: завтра вернётся туда же
    }
    if (out.length) { R.planOff = out; pairSync(s); }
  }
  // ---------- Ночное дежурство: по дням недели, s.duty = [номер мастера или 0, …]. ----------
  // Ночью звонят банки, заправки и магазины. Платят больше, но мастер устаёт и назавтра выходит позже; деталь нужна со своего склада.
  const NIGHT = { FROM: 15, WAGE: 60, CALL: 45, PAY: 1.4, TIRE: 4, CALL_TIRE: 12, LATE: 2, SLEEPY: 0.05, TRUST: 3, KINDS: ['bank', 'gas', 'truck', 'shop'] };
  const dutyOpen = s => s.day >= NIGHT.FROM || !!s.duty;
  const dutyMan = (s, wd) => (s.duty && s.staff.find(p => p.id === s.duty[wd])) || null;
  function dutySet(s, wd, id) {
    if (!dutyOpen(s)) return 'Ночные вызовы начнутся ' + whenOpen(NIGHT.FROM, s.day);
    if (!(wd >= 0 && wd < 5)) return 'Нет такого дня';
    if (id && !s.staff.some(p => p.id === id)) return 'Нет такого мастера';
    const d = s.duty || [0, 0, 0, 0, 0];
    d[wd] = id || 0;
    if (d.some(Boolean)) s.duty = d; else delete s.duty;
    return null;
  }
  // Касание клетки: никто → первый мастер → следующий → … → никто.
  function dutyNext(s, wd) {
    const now = dutyMan(s, wd), i = now ? s.staff.indexOf(now) : -1, next = s.staff[i + 1];
    return dutySet(s, wd, next ? next.id : 0);
  }
  // По очереди: сначала те, у кого назавтра выходной по графику, дальше по кругу.
  function dutySpread(s) {
    if (!dutyOpen(s) || !s.staff.length) return dutySet(s, 0, 0);
    const used = {}, d = [0, 1, 2, 3, 4].map(wd => {
      const p = [...s.staff].filter(x => x.offW !== wd).sort((a, b) => (used[a.id] || 0) - (used[b.id] || 0) || (b.offW === (wd + 1) % 5) - (a.offW === (wd + 1) % 5))[0] || s.staff[0];
      used[p.id] = (used[p.id] || 0) + 1; return p.id;
    });
    s.duty = d; return null;
  }
  function dutyBlock(s, p, R) {
    return p.course ? 'на учёбе' : R && R.rest.includes(p.id) || !R && p.rest ? 'на выходном' : !p.van ? 'без фургона' : '';
  }
  function dutyCall(s, p) {
    const h = k => hash('ночь' + s.lots + ':' + s.day + ':' + k);
    if (h('звонок') % 100 >= NIGHT.CALL) return null;
    const who = liveClients(s).filter(c => NIGHT.KINDS.includes(c.kind) && !((s.clients || {})[c.name] || {}).away);
    if (!who.length) return null;
    const c = who[h('кто') % who.length], F = FAULTS.filter(f => fits(c, f) && f.diff <= maxDiff(s) && f.ic !== 'gear'), f = F[h('что') % F.length];
    const x = { day: s.day, tech: p.name, client: c.name, fault: f.name, pay: 0, res: 'ok' };
    if (f.part && !(s.parts[f.part] > 0)) { x.res = 'part'; x.part = f.part; return x; }
    if (f.part) s.parts[f.part]--;
    x.pct = Math.round(clamp(chance(p, { skill: f.skill, diff: f.diff }) - NIGHT.SLEEPY, 0.08, 0.98) * 100);
    if (h('итог') % 100 >= x.pct) x.res = 'fail'; else x.pay = Math.round(f.pay * NIGHT.PAY * (1 + s.rep / 400));
    x.skill = f.skill; x.diff = f.diff;
    return x;
  }
  function dutyEvening(s, R) {
    for (const p of s.staff) if (p.late) delete p.late;
    if (s.day === NIGHT.FROM - 1 && !s.duty) R.notes.push({ ic: 'moon', good: true, text: 'Банки, заправки и магазины готовы звонить и ночью. Дежурных назначают в графике: касание дня в шапке' });
    const p = dutyMan(s, (s.day - 1) % 5);
    if (!p || !dutyOpen(s)) return;
    const why = dutyBlock(s, p, R);
    if (why) { R.night = { day: s.day, tech: p.name, res: 'off', why, pay: 0 }; return; }
    money(s, -NIGHT.WAGE, 'pay');
    p.fatigue = clamp(p.fatigue + NIGHT.TIRE, 0, 100);
    const x = dutyCall(s, p) || { day: s.day, tech: p.name, res: 'calm', pay: 0 };
    if (x.client) {
      if (x.res !== 'part') { p.fatigue = clamp(p.fatigue + NIGHT.CALL_TIRE, 0, 100); if (s.day % 5) p.late = NIGHT.LATE; }   // после пятницы отсыпаются в выходные
      if (x.res === 'ok') {
        money(s, x.pay); s.stats.earned += x.pay; s.stats.night = (s.stats.night || 0) + 1;
        const up = repGain(x.diff) * repK(s); s.rep = clamp(s.rep + up, 0, 100); R.why.ok += up;
        p[x.skill] = clamp(p[x.skill] + 0.4 + x.diff * 0.35 * (1 - p[x.skill] / 100), 0, 99);
        trustAdd(s, x.client, TRUST.OK + NIGHT.TRUST);
        note(s, 'Ночной вызов (' + p.name + '): ' + x.client + ', +$' + x.pay + '.', 'good');
      } else {
        trustAdd(s, x.client, -NIGHT.TRUST);
        note(s, 'Ночной вызов (' + p.name + '): ' + x.client + (x.res === 'part' ? ', нет детали «' + PARTS[x.part].name + '».' : ', починить не вышло.'), 'bad');
      }
    }
    delete x.skill; delete x.diff;
    R.night = x; x.wage = NIGHT.WAGE;
    s.nights = [x].concat(s.nights || []).slice(0, 10);
  }
  function dutyView(s) {
    const list = s.nights || [], calls = list.filter(x => x.client);
    return { open: dutyOpen(s), from: NIGHT.FROM, on: !!s.duty, days: [0, 1, 2, 3, 4].map(wd => { const p = dutyMan(s, wd); return { wd, id: p ? p.id : 0, name: p ? p.name : '', clash: !!p && p.offW === wd, sleep: !!p && p.offW === (wd + 1) % 5 }; }),
      tonight: dutyMan(s, (s.day - 1) % 5), list, calls: calls.length, sum: list.reduce((a, x) => a + x.pay - (x.wage || 0), 0), total: s.stats.night || 0 };
  }

  // Пять рабочих дней с from: что случится и кто работает.
  function planView(s, from) {
    const days = [], days0 = s.day + (from || 0), C = cashInfo(s), h = s.hot, c = s.cup, P = s.project;
    for (let d = days0; d < days0 + 5; d++) {
      const M = [], add = (ic, text, kind, go) => M.push({ ic, text, kind: kind || '', go: go || '' });
      const due = s.tickets.filter(t => t.due === d || (d === s.day && t.due < d)), free = due.filter(t => !t.tech).length;
      if (due.length) add('ticket', 'Срок заявок: ' + due.length + (free ? ', без мастера ' + free : ''), free && d === s.day ? 'bad' : '', 'tickets');
      if (h && h.day === d && !h.came) add('fire', hotOf(h).title + ': ' + (h.take ? 'горячих заявок ' + h.n : 'дежурство не взято'), h.take ? 'bad' : '', 'hot');
      if (P && P.due === d) add('wrench', 'Последний день большого заказа: ' + P.client, 'bad', 'proj');
      if (s.projOffer && s.projOffer.until === d) add('wrench', 'Последний день ответить на большой заказ', '', 'proj');
      if (s.leadOffer && s.leadOffer.until === d) add('heart', 'Последний день ответить новому клиенту: ' + s.leadOffer.name, '', 'lead');
      if (c && c.fri === d && (c.st === 'offer' || c.st === 'prep')) add('medal', 'Завтра чемпионат мастеров' + (cupMan(s) ? ': ' + cupMan(s).name : ''), 'acc', 'cup');
      if (s.goal && s.goal.until === d) add('medal', 'Последний день цели на месяц', '', 'goal');
      if (s.rival && s.rival.until === d) add('person', RIVAL.NAME + ' уезжает из района ' + ZONES[s.rival.zone].name, 'good', 'rival');
      const box = s.orders.filter(o => o.day === d).length;
      if (box) add('box', 'Приедут детали: ' + box, 'good', 'store');
      for (const p of s.staff) if (p.course && s.day + p.course.left === d) add('course', p.name + ': возвращается с учёбы', 'good', 'staff');
      if (d % 5 === 0) add('money', 'Расчёт недели: −$' + sp(Math.round(C.costs)) + (C.contracts ? ', по контрактам +$' + sp(C.contracts) : ''), d - s.day < 5 && !C.enough ? 'bad' : '', 'cash');
      if (d > s.day && seasonOf(d).id !== seasonOf(d - 1).id) add('sun', 'Меняется сезон: ' + seasonOf(d).name.toLowerCase());
      if (s.sprint && d === SPRINT.DAYS) add('clock', 'Последний день вызова недели', 'acc', 'sprint');
      const cells = s.staff.map(p => p.course && d < s.day + p.course.left ? 'course' : (d === s.day ? (p.rest ? 'once' : '') : offOn(p, d)) || (p.proj && P && d <= P.due ? 'proj' : ''));
      days.push({ day: d, wd: (d - 1) % 5, week: Math.ceil(d / 5), today: d === s.day, marks: M, cells, hands: s.staff.filter((p, i) => p.van && !cells[i]).length });
    }
    return { days, staff: s.staff.map(p => ({ id: p.id, name: p.name, fatigue: Math.round(p.fatigue), van: !!p.van })), planned: s.staff.some(p => p.offW != null || p.off) };
  }

  const VAN_PRICE = 4500;
  function buyVan(s) {
    if (s.cash < VAN_PRICE) return 'Не хватает денег';
    money(s, -VAN_PRICE, 'buy');
    s.vans++;
    fleetSync(s); s.fleet[s.fleet.length - 1].wear = VAN.USED;
    fillVans(s);
    note(s, 'Куплен подержанный фургон.', 'good');
    return null;
  }

  function moveOffice(s) {
    const next = OFFICES[s.office + 1];
    if (!next) return 'Больше расширяться некуда';
    if (s.cash < next.cost) return 'Не хватает денег';
    money(s, -next.cost, 'buy');
    s.office++;
    note(s, 'Переезд: ' + next.name + '.', 'good');
    return null;
  }

  function upgrade(s, key) {
    const u = UPGRADES[key];
    if (s.upgrades[key]) return 'Уже есть';
    if (s.cash < u.cost) return 'Не хватает денег';
    money(s, -u.cost, 'buy');
    s.upgrades[key] = true;
    note(s, 'Куплено: ' + u.name + '.', 'good');
    return null;
  }

  function comfortBuy(s, id) {
    const c = COMFORT.find(x => x.id === id);
    if (!c) return 'Нет такой вещи';
    if (s.comfort && s.comfort[id]) return 'Уже есть';
    if (s.cash < c.cost) return 'Не хватает денег';
    money(s, -c.cost, 'buy');
    (s.comfort = s.comfort || {})[id] = s.day;
    note(s, 'Для базы: ' + c.name + '.', 'good');
    return null;
  }
  const comfortView = s => COMFORT.map(c => ({ id: c.id, room: c.room, ic: c.ic, name: c.name, text: c.text, cost: c.cost, day: (s.comfort || {})[c.id] || 0, can: s.cash >= c.cost }));

  function contractBlock(s, c) {
    if (c.desk && !s.desk) return 'нужно направление «' + DESK.name + '»';
    if (c.med && !s.desk.med) return 'больницы пока присматриваются к вам';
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
    const van = vanOf(s, p);
    let hours = dayHours(s, p);
    let worked = 0;
    const been = new Set();   // районы, где мастер сегодня уже был
    if (van && !van.shop && (p.queue.length || p.pm) && rnd(s) < vanRisk(van)) {
      // Изношенный фургон встал на линии: буксир, ремонт, выезд только к вечеру.
      hours -= VAN.TOW_HOURS; money(s, -VAN.TOW, 'van'); van.wear = VAN.AFTER;
      s.report.broke = (s.report.broke || 0) + 1; s.report.towed = (s.report.towed || 0) + VAN.TOW;
      note(s, p.name + ': изношенный фургон встал на линии. Буксир и ремонт $' + VAN.TOW + '.', 'bad');
      s.report.notes.push({ ic: 'van', bad: true, text: p.name + ': фургон встал на линии — буксир и ремонт $' + VAN.TOW + ', потеряно ' + VAN.TOW_HOURS + ' ч. Плановый сервис стоит $' + VAN.SERVICE });
    }
    let fld = p.perk === 'field', rem = p.perk === 'remote';   // умения специалиста: по разу в день
    for (const id of [...p.queue]) {
      if (hours <= 0.01) break;
      const t = s.tickets.find(x => x.id === id);
      if (!t) { p.queue = p.queue.filter(x => x !== id); continue; }
      if (t.left == null) {
        // Без запчасти мастер не выезжает.
        const free = fld && !!t.part && s.parts[t.part] < 1; if (free) { fld = false; t.field = true; }
        if (t.part && !free && s.parts[t.part] < 1) {
          note(s, p.name + ': нет детали «' + PARTS[t.part].name + '» для ' + t.client + '.', 'bad');
          s.report.trips.push({ tech: p.id, tid: t.id, client: t.client, zone: t.zone, miles: t.miles, contract: t.contract, res: 'part', part: t.part });
          continue;
        }
        if (t.part && !free) s.parts[t.part]--;
        const far = rem && t.skill === 'net'; if (far) { rem = false; t.remote = true; }
        t.left = jobHours(s, p, t, been.has(t.zone), far) + (free ? t.hours * PERK.FIELD : 0);
        if (been.has(t.zone) && !far) t.near = true;
      }
      if (!t.remote) been.add(t.zone);
      const spent = Math.min(hours, t.left);
      t.left -= spent; hours -= spent; worked += spent;
      const trip = { tech: p.id, tid: t.id, client: t.client, zone: t.zone, miles: t.miles, contract: t.contract, res: 'go', pay: 0 };
      if (t.mode) trip.mode = t.mode;
      if (t.remote) trip.remote = true;
      if (t.field) trip.field = true;
      s.report.trips.push(trip);
      if (t.left > 0.01) break;
      trip.pct = Math.round(chance(p, t) * 100);
      if (p.boss && t.diag) trip.diag = t.diag;
      if (finish(s, p, t)) { trip.res = 'ok'; trip.pay = t.pay; if (s.report.saved) { trip.saved = s.report.saved; s.report.saved = null; } } else trip.res = 'fail';
    }
    if (p.pm) { const h = pmWork(s, p, hours, been); hours -= h; worked += h; }
    const gas = Math.round(worked * 4); // бензин и расходники
    money(s, -gas, 'gas'); s.report.gas += gas;
    if (van) van.wear = clamp(van.wear + worked * VAN.PER_HOUR * comfy(s, 'lift', 'wear', 1), 0, 100);
    const tired = (worked - 5.5) * 5 * (worked > 5.5 ? comfy(s, 'coffee', 'tired', 1) : 1);
    p.fatigue = clamp(p.fatigue + (tired > 0 ? tired * (tr(p).fat || 1) : tired), 0, 100);
    const h = p.mate && s.staff.find(x => x.id === p.mate);
    if (h) {
      h.fatigue = clamp(h.fatigue + (tired > 0 ? tired * (tr(h).fat || 1) : tired), 0, 100);
      const g = (s.report.learn || {})[h.id];
      if (g) s.report.notes.push({ ic: 'course', text: h.name + ' учится у ' + p.name + ': навыки +' + (Math.round(g * 10) / 10).toString().replace('.', ',') });
      else if (worked > 0 && !pairLearn(h, p).length) s.report.notes.push({ ic: 'info', text: h.name + ': у ' + p.name + ' учиться больше нечему — пора на свои заявки' });
    }
  }

  function finish(s, p, t) {
    p.queue = p.queue.filter(x => x !== t.id);
    if (rnd(s) < chance(p, t)) {
      if (s.rival && s.rival.def === 'sale' && !t.contract && t.zone === s.rival.zone && !t.sale) { t.pay = Math.round(t.pay * (1 - RIVAL.SALE)); t.sale = true; }
      const hall = hallPay(s, t);
      if (hall) { t.pay += hall; s.report.hall = (s.report.hall || 0) + hall; }
      money(s, t.pay);
      s.stats.done++; s.stats.earned += t.pay; p.done++;
      const T = tr(p), M = md(t), F = p.perk === 'friend' && t.skill === 'pos', up = (repGain(t.diff) + (T.rep || 0) + (M.rep || 0) + (F ? PERK.REP : 0)) * repK(s);
      s.rep = clamp(s.rep + up, 0, 100); s.report.why.ok += up; s.report.jobs += t.pay;
      p[t.skill] = clamp(p[t.skill] + (0.4 + t.diff * 0.35 * (1 - p[t.skill] / 100)) * (T.learn || 1), 0, 99);
      const h = p.mate && s.staff.find(x => x.id === p.mate);
      if (h && h[t.skill] < p[t.skill] - PAIR.GAP) {
        const g = Math.min(p[t.skill] - PAIR.GAP - h[t.skill], (0.4 + t.diff * 0.35 * (1 - h[t.skill] / 100)) * (tr(h).learn || 1) * PAIR.LEARN);
        h[t.skill] += g; const L = s.report.learn = s.report.learn || {}; L[h.id] = (L[h.id] || 0) + g;
      }
      if (T.save && t.part && !t.field && rnd(s) < T.save) { s.parts[t.part]++; s.report.saved = t.part; note(s, p.name + ': починено без новой детали, ' + lowName(t.part) + ' — обратно на склад.', 'good'); }
      p.morale = clamp(p.morale + 1, 0, 100);
      s.tickets = s.tickets.filter(x => x !== t);
      if (t.hot && s.hot) s.hot.ok++;
      goalCount(s, 'ok', t);
      note(s, 'Готово (' + p.name + '): ' + t.client + ', +$' + t.pay + (hall ? ' (из них $' + hall + ' за срочность: зал стоял)' : '') + '.', 'good');
      trustAdd(s, t.client, TRUST.OK + (T.rep ? 3 : 0) + (M.trust || 0) + (F ? PERK.TRUST : 0));
      return true;
    } else {
      s.stats.failed++; goalCount(s, 'fail', t);
      const drop = repFail(s); s.rep = clamp(s.rep - drop, 0, 100); s.report.why.fail += drop;
      p[t.skill] = clamp(p[t.skill] + 0.6 * (tr(p).learn || 1), 0, 99);
      p.morale = clamp(p.morale - (tr(p).sad || 3), 0, 100);
      t.tech = null; t.left = null; delete t.near; delete t.mode; delete t.remote; delete t.field;
      note(s, 'Не получилось (' + p.name + '): ' + t.client + ' («' + t.fault + '»). Нужен повторный выезд.', 'bad');
      trustAdd(s, t.client, -TRUST.FAIL);
      return false;
    }
  }

  // ---------- Цели на месяц: раз в четыре недели игрок выбирает одну из трёх. Провал ничего не стоит. ----------
  // need — сколько нужно (считается от размера фирмы в день предложения), row — счёт идёт подряд и обнуляется сбоем.
  const far = t => t.zone === 'lake' || t.zone === 'akron';
  const GOALS = {
    clean: { ic: 'fire', row: true, need: n => clamp(4 + n * 9, 12, 160), title: g => 'Сделать ' + g.need + ' заявок без единой просрочки',
      hint: 'Любая просрочка обнуляет счёт. Не берите лишнего и следите за сроками.', reward: 'репутация +4 и $800' },
    far: { ic: 'van', need: n => clamp(3 + n * 8, 8, 120), title: g => 'Закрыть ' + g.need + ' дальних заявок: Берег Эри и Акрон',
      hint: 'Дальняя дорога съедает день. Выгоднее отдавать соседние заявки одному мастеру.', reward: '$1\u00a0500 от благодарных клиентов' },
    first: { ic: 'check', row: true, need: n => clamp(4 + n * 4, 8, 45), title: g => 'Починить ' + g.need + ' заявок подряд с первого раза',
      hint: 'Переделка обнуляет счёт. Смотрите на проценты, когда выбираете мастера.', reward: 'все навыки каждого мастера +3' },
    earn: { ic: 'money', money: true, need: n => 3000 + n * 6000, title: g => 'Заработать на заявках $' + String(g.need).replace(/\B(?=(\d{3})+$)/g, '\u00a0'),
      hint: 'Считается плата за сделанные заявки, без контрактных платежей по пятницам.', reward: 'премия команде: настрой +15, усталость снята' },
    hard: { ic: 'wrench', need: n => clamp(2 + n * 6, 6, 90), title: g => 'Сделать ' + g.need + ' сложных заявок (★★★ и выше)',
      hint: 'Сложные поломки требуют навыка и часто детали. Подтяните людей на курсах.', reward: 'поставщик дарит по одной детали каждого вида', ok: s => maxDiff(s) >= 3 },
    mood: { ic: 'heart', row: true, need: () => 15, title: g => g.need + ' дней подряд без уставших и недовольных',
      hint: 'День не засчитан, если у кого-то сильная усталость или плохой настрой. Помогают выходные и прибавки.', reward: '$1\u00a0000 и репутация +2', ok: s => s.staff.length >= 2 },
  };
  function goalOffer(s) {
    const ids = Object.keys(GOALS).filter(id => !GOALS[id].ok || GOALS[id].ok(s));
    const out = [];
    while (out.length < 3 && ids.length) { const id = ids.splice(Math.floor(rnd(s) * ids.length), 1)[0]; out.push({ id, need: GOALS[id].need(s.staff.length) }); }
    return out;
  }
  function goalPick(s, id) {
    const o = (s.goalOffer || []).find(x => x.id === id);
    if (!o) return 'Такой цели сейчас нет';
    s.goal = { id, need: o.need, n: 0, until: s.day + RULES.GOAL_DAYS - 1 };
    s.goalOffer = null;
    note(s, 'Цель на месяц: ' + GOALS[id].title(s.goal).toLowerCase() + '.');
    return null;
  }
  // Счёт цели: ev — 'ok' (заявка сделана), 'fail' (переделка), 'late' (просрочка).
  function goalCount(s, ev, t) {
    const g = s.goal;
    if (!g) return;
    if (ev === 'ok') {
      if (g.id === 'clean' || g.id === 'first') g.n++;
      else if (g.id === 'far' && far(t)) g.n++;
      else if (g.id === 'hard' && t.diff >= 3) g.n++;
      else if (g.id === 'earn') g.n += t.pay;
    } else if ((ev === 'fail' && g.id === 'first') || (ev === 'late' && g.id === 'clean')) { if (g.n < g.need) g.n = 0; }
  }
  // Вечером: засчитать день без уставших, выдать награду или закрыть цель по сроку.
  function goalEvening(s, R) {
    const g = s.goal;
    if (!g) return;
    const G = GOALS[g.id];
    if (g.id === 'mood') g.n = s.staff.some(p => p.fatigue >= 70 || p.morale < 40) ? 0 : g.n + 1;
    if (g.n >= g.need) {
      if (g.id === 'clean') { s.rep = clamp(s.rep + 4, 0, 100); money(s, 800); R.bonus = 800; }
      else if (g.id === 'far') { money(s, 1500); R.bonus = 1500; }
      else if (g.id === 'first') for (const p of s.staff) for (const k in SKILLS) p[k] = clamp(p[k] + 3, 0, 99);
      else if (g.id === 'earn') for (const p of s.staff) { p.morale = clamp(p.morale + 15, 0, 100); p.fatigue = 0; }
      else if (g.id === 'hard') for (const k of partKeys(s)) s.parts[k]++;
      else if (g.id === 'mood') { money(s, 1000); R.bonus = 1000; s.rep = clamp(s.rep + 2, 0, 100); }
      s.goalsDone = (s.goalsDone || 0) + 1;
      note(s, 'Цель месяца выполнена! Награда: ' + G.reward + '.', 'good');
      R.notes.push({ ic: 'medal', text: 'Цель месяца выполнена: ' + G.reward, good: true });
      s.goalNext = g.until + 1; s.goal = null;
    } else if (s.day >= g.until) {
      note(s, 'Цель месяца не выполнена: срок вышел. Штрафа нет, завтра предложат новую.');
      R.notes.push({ ic: 'medal', text: 'Цель месяца не выполнена: срок вышел. Штрафа нет' });
      s.goal = null; s.goalNext = s.day + 1;
    }
  }
  // ---------- Награды фирмы: таблички на стене. Ничего не дают, кроме гордости и подсказки, куда расти. ----------
  const cityNeed = s => CLIENTS.filter(c => !c.desk || clientOn(s, c)).length;   // кто не открывал рабочие места, тому почта для вершины не нужна
  const loyalCount = s => CLIENTS.filter(c => (!c.desk || clientOn(s, c)) && isLoyal((s.clients || {})[c.name])).length;
  const AWARDS = [
    { id: 'first', name: 'Первый вызов', text: 'Выполнить первую заявку', n: s => s.stats.done, need: 1 },
    { id: 'd50', name: 'Полсотни', text: 'Выполнить 50 заявок', n: s => s.stats.done, need: 50 },
    { id: 'd250', name: 'Рабочая лошадка', text: 'Выполнить 250 заявок', n: s => s.stats.done, need: 250 },
    { id: 'd1000', name: 'Тысяча вызовов', text: 'Выполнить 1000 заявок', n: s => s.stats.done, need: 1000 },
    { id: 'clean', name: 'Неделя без промаха', text: 'Пять рабочих дней подряд без переделок и просрочек', n: s => s.streak || 0, need: 5 },
    { id: 'team5', name: 'Бригада', text: 'Пять мастеров в штате', n: s => s.staff.length, need: 5 },
    { id: 'spec', name: 'Свой специалист', text: 'Мастер со специализацией', n: s => s.staff.filter(p => p.perk).length, need: 1 },
    { id: 'home', name: 'Как дома', text: 'Обустроить базу полностью', n: s => Object.keys(s.comfort || {}).length, need: COMFORT.length },
    { id: 'loyal3', name: 'Свои люди', text: 'Три постоянных клиента сразу', n: loyalCount, need: 3 },
    { id: 'loyal8', name: 'Город за нас', text: 'Восемь постоянных клиентов сразу', n: loyalCount, need: 8 },
    { id: 'rep50', name: 'На слуху', text: 'Репутация 50', n: s => Math.floor(s.rep), need: 50 },
    { id: 'rep80', name: 'Знает весь штат', text: 'Репутация 80', n: s => Math.floor(s.rep), need: 80 },
    { id: 'cash50', name: 'Подушка', text: '$50 000 на счету без учёта долга', n: s => Math.round(s.cash - s.loan), need: 50000, money: true },
    { id: 'goal3', name: 'Слово держим', text: 'Выполнить три цели на месяц', n: s => s.goalsDone || 0, need: 3 },
    { id: 'proj', name: 'Сдано в срок', text: 'Сдать большой заказ', n: s => s.projOk || 0, need: 1 },
    { id: 'office', name: 'Новоселье', text: 'Переехать в помещение побольше', n: s => s.office, need: 1 },
    { id: 'desk', name: 'Следующий, пожалуйста', text: 'Открыть направление «Рабочие места и очередь»', n: s => s.desk ? 1 : 0, need: 1 },
    { id: 'branch', name: 'Два города', text: 'Открыть мастерскую в Акроне', n: s => s.branch ? 1 : 0, need: 1 },
    { id: 'win', name: 'Главная фирма Огайо', text: 'Достичь цели игры', n: s => s.won || (s.cash - s.loan >= RULES.WIN_CASH && s.rep >= RULES.WIN_REP) ? 1 : 0, need: 1 },
    { id: 'diag', name: 'Глаз-алмаз', text: 'Поставить 10 верных диагнозов в поездках с мастером', n: s => s.stats.diag || 0, need: 10 },
    { id: 'people', name: 'Знает людей', text: 'Узнать характер восьми клиентов в разговорах', n: s => Object.keys(s.know || {}).filter(k => k[0] !== '#' && s.know[k].k).length, need: 8 },
    { id: 'bench', name: 'Золотые руки', text: 'Вернуть к жизни пять аппаратов на верстаке', n: s => s.stats.bench || 0, need: 5 },
    { id: 'hot', name: 'В самый разгар', text: 'Выстоять три горячих дня', n: s => s.stats.hot || 0, need: 3 },
    { id: 'night', name: 'Ночной дозор', text: 'Выполнить 15 ночных вызовов', n: s => s.stats.night || 0, need: 15 },
    { id: 'tales', name: 'Плечо рядом', text: 'Довести до хорошей развязки три личные истории', n: s => s.stats.tales || 0, need: 3 },
    { id: 'cup', name: 'Золотая отвёртка', text: 'Выиграть чемпионат мастеров', n: s => s.stats.cup || 0, need: 1 },
    { id: 'legend', name: 'Легенда Огайо', text: 'Взять все три вершины', n: s => Object.keys(s.stars || {}).length, need: 3 },
  ];
  // Вечером: серия чистых дней и новые награды. В перенесённой партии первые награды приходят одной строкой.
  function awardEvening(s, R) {
    if (!s.awards) s.awards = {};
    const fail = R.trips.some(t => t.res === 'fail') || R.late.length > 0;
    if (fail) s.streak = 0; else if (R.trips.some(t => t.res === 'ok')) s.streak = (s.streak || 0) + 1;
    if (R.projEnd && R.projEnd.ok) s.projOk = (s.projOk || 0) + 1;
    const got = AWARDS.filter(a => !s.awards[a.id] && a.n(s) >= a.need);
    if (!got.length) return;
    got.forEach(a => { s.awards[a.id] = s.day - 1; });
    R.awards = got.map(a => a.id);
    const text = got.length > 2 ? 'Новые награды фирмы: ' + got.length + ' — смотрите в разделе «Фирма»' : 'Награда фирмы: «' + got.map(a => a.name).join('» и «') + '»';
    R.notes.push({ ic: 'medal', good: true, text });
    note(s, text + '.', 'good');
  }
  function awardView(s) {
    const have = s.awards || {};
    const list = AWARDS.map(a => ({ id: a.id, name: a.name, text: a.text, day: have[a.id] || 0, n: Math.max(0, Math.min(a.n(s), a.need)), need: a.need, money: !!a.money }));
    return { list, got: list.filter(a => a.day).length, all: list.length };
  }

  // ---------- Три вершины: поздняя игра. К званию главной фирмы ведут три дороги, каждая требует своего стиля. ----------
  // Открываются с репутации WIN_REP или с дня STAR.FROM; до этого цель одна — капитал. Первая взятая вершина — победа, остальные — на потом.
  const STAR = { FROM: 60, SPEC: 10, CERT: 6, DAYS: 40 };
  const STARS = [
    { id: 'cash', ic: 'money', name: 'Капитал', text: 'Накопить $' + String(RULES.WIN_CASH).replace(/\B(?=(\d{3})+$)/g, '\u00a0') + ' без учёта долга',
      hint: 'Копить: меньше трат, больше контрактов и больших заказов.',
      parts: s => [{ label: 'Деньги без долга', n: Math.round(s.cash - s.loan), need: RULES.WIN_CASH, money: true }] },
    { id: 'team', ic: 'wrench', name: 'Школа мастеров', text: STAR.SPEC + ' мастеров со специализацией и ' + STAR.CERT + ' сертификатов по защите карт',
      hint: 'Вкладывать в людей: курсы и напарник-наставник. Специализацию мастер выбирает, когда навык дорос до ' + PERK.AT + '.',
      parts: s => [{ label: 'Специалисты', n: s.staff.filter(p => PERKS[p.perk]).length, need: STAR.SPEC }, { label: 'Сертификаты', n: s.staff.filter(p => p.cert).length, need: STAR.CERT }] },
    { id: 'city', ic: 'heart', name: 'Весь штат наш', text: 'Все клиенты штата — постоянные, и так ' + STAR.DAYS + ' рабочих дней подряд',
      hint: 'Расти вширь: брать новых клиентов, открыть мастерскую в Акроне (там ещё двое) и никого не подводить. Доверие растят осмотры и заявки в срок.',
      parts: s => [{ label: 'Постоянные клиенты', n: loyalCount(s), need: cityNeed(s) }, { label: 'Дней подряд со всеми', n: s.cityDays || 0, need: STAR.DAYS }] },
  ];
  const starHas = (s, S) => s.rep >= RULES.WIN_REP && S.parts(s).every(p => p.n >= p.need);
  // Вечером: открыть вершины, засчитать взятые. Первая взятая — победа (s.won), как раньше при капитале.
  function starEvening(s, R) {
    if (s.over || s.cash < debtLimit(s)) return;
    if (!s.stars) {
      if (s.day < STAR.FROM && s.rep < RULES.WIN_REP && !s.won) return;
      s.stars = {};
      if (R.wonBefore) s.stars.cash = s.day;   // партия, выигранная до появления вершин: капитал засчитан
      const text = 'К званию главной фирмы Огайо теперь три дороги: капитал, школа мастеров или весь штат в постоянных клиентах';
      R.starsOpen = true; R.notes.push({ ic: 'medal', good: true, starsOpen: true, text: text + ' — раздел «Фирма»' }); note(s, text + '. Хватит любой одной. Раздел «Фирма».', 'good');
    }
    s.cityDays = loyalCount(s) >= cityNeed(s) ? (s.cityDays || 0) + 1 : 0;
    const got = STARS.filter(S => !s.stars[S.id] && starHas(s, S));
    if (!got.length) return;
    for (const S of got) s.stars[S.id] = s.day;
    const n = STARS.filter(S => s.stars[S.id]).length, names = '«' + got.map(S => S.name).join('» и «') + '»';
    R.star = got.map(S => S.id);
    if (!s.won) { s.won = true; note(s, 'Вы — главная сервисная фирма Огайо! Вершина ' + names + ' взята, играть можно дальше.', 'good'); }
    else if (R.wonBefore) note(s, 'Взята вершина ' + names + ': ' + n + ' из ' + STARS.length + '.', 'good');
    R.notes.push({ ic: 'medal', good: true, star: true, text: 'Взята вершина ' + names + ': ' + n + ' из ' + STARS.length + (n === STARS.length ? '. Фирма — легенда Огайо!' : '') });
    if (n === STARS.length) note(s, 'Все три вершины ваши. Фирма — легенда Огайо!', 'good');
  }
  function starView(s) {
    const have = s.stars || {};
    const list = STARS.map(S => {
      const parts = S.parts(s).map(p => ({ label: p.label, n: p.n, need: p.need, money: !!p.money, ok: p.n >= p.need, pct: Math.round(clamp(p.n / p.need, 0, 1) * 100) }));
      return { id: S.id, ic: S.ic, name: S.name, text: S.text, hint: S.hint, day: have[S.id] || 0, parts, pct: Math.round(parts.reduce((a, p) => a + p.pct, 0) / parts.length) };
    });
    return { open: !!s.stars, rep: Math.round(s.rep), repNeed: RULES.WIN_REP, repOk: s.rep >= RULES.WIN_REP, list, got: list.filter(x => x.day).length, all: list.length, from: STAR.FROM };
  }

  // Для экрана: что предлагают, что выбрано и сколько осталось.
  function goalView(s) {
    const card = g => { const G = GOALS[g.id]; return { id: g.id, ic: G.ic, title: G.title(g), hint: G.hint, reward: G.reward, row: !!G.row, money: !!G.money, need: g.need }; };
    const g = s.goal;
    return {
      offer: s.goalOffer ? s.goalOffer.map(card) : null,
      goal: g ? Object.assign(card(g), { n: Math.min(g.n, g.need), left: g.until - s.day + 1, pct: Math.round(Math.min(1, g.n / g.need) * 100) }) : null,
      from: RULES.GOAL_FROM, wait: !g && !s.goalOffer ? Math.max(1, (s.goalNext || RULES.GOAL_FROM) - s.day) : 0, done: s.goalsDone || 0,
    };
  }

  function payday(s) {
    let income = 0;
    for (const id of s.contracts) { const w = CONTRACTS.find(c => c.id === id).weekly; income += w; money(s, w); }
    const salaries = s.staff.reduce((a, p) => a + p.salary, 0);
    let fixed = OFFICES[s.office].rent + s.vans * RULES.VAN_WEEKLY + (s.branch ? BRANCH.rent : 0) + (s.desk ? DESK.week : 0);
    for (const k in s.upgrades) fixed += UPGRADES[k].weekly;
    const interest = Math.round(s.loan * 0.01);
    money(s, -salaries, 'pay'); money(s, -(fixed + interest), 'rent');
    note(s, 'Пятница: зарплата $' + salaries + ', аренда и прочее $' + (fixed + interest) + '.');
    s.report.pay = { salaries, fixed: fixed + interest, contracts: income, quit: [] };
    for (const p of [...s.staff]) {
      const fair = 420 + (p.atm + p.pos + p.net) * 3.6;
      if (p.salary < fair * 0.85) p.morale = clamp(p.morale - 8, 0, 100);
      if (p.morale < 25 && !p.bond && rnd(s) < 0.5 && s.staff.length > 1) {
        release(s, p);
        s.staff = s.staff.filter(x => x !== p);
        fillVans(s);
        note(s, p.name + ': заявление на стол. Следите за зарплатой и настроем.', 'bad');
        s.report.pay.quit.push(p.name);
      }
    }
    { const st = s.stats, w0 = s.weekStats || { done: 0, failed: 0, late: 0 }, lw = s.lastWeek;
      s.report.pay.week = { income: Math.round(s.week.income), costs: Math.round(s.week.costs), done: st.done - w0.done, failed: st.failed - w0.failed, late: st.late - w0.late, by: Object.assign({}, s.week.by || {}), lw: Object.assign({}, s.week.lw || {}), prev: lw ? Math.round(lw.income - lw.costs) : null, n: Math.round(s.day / 5) };
      s.weekStats = { done: st.done, failed: st.failed, late: st.late }; }
    s.lastWeek = s.week;
    s.history.push(Math.round(s.cash));
    if (s.history.length > 26) s.history.shift();
    s.week = { income: 0, costs: 0 };
    refreshMarket(s);
  }

  // События с выбором. def — что случится, если игрок не решил до следующего дня.
  const EVENTS = {
    storm: {
      img: 'ev_storm', ic: 'storm', title: 'Гроза над озером Эри', def: 0,
      text: () => 'В городе посыпались терминалы, телефон не умолкает.',
      opts: [
        { label: () => 'Берём всё: +3 заявки', run(s) { for (let i = 0; i < 3; i++) spawnTicket(s); note(s, 'Гроза: взяли три срочные заявки.'); } },
        { label: () => 'Только одну, остальным отказать', run(s) { spawnTicket(s); note(s, 'Гроза: взяли одну заявку, остальным отказали.'); } },
      ],
    },
    van: {
      img: 'ev_van', ic: 'van', title: 'Фургон встал на I-90', def: 0,
      need: s => (s.fleet || []).some(v => !v.shop && v.wear >= VAN.EVENT),
      init(s, d) {
        const v = s.fleet.filter(x => !x.shop).sort((a, b) => b.wear - a.wear)[0], h = s.staff.find(p => p.van && p.vid === v.id);
        d.van = v.id; d.wear = Math.round(v.wear); d.bill = Math.round((250 + v.wear * 7) / 10) * 10;
        if (h) d.tech = h.id;
      },
      text: d => (d.wear ? 'Износ ' + d.wear + '% — не выдержал. ' : '') + 'Автосервис просит $' + d.bill + ' за ремонт' + (d.wear ? ' и заодно переберёт ходовую. Чем свежее фургоны, тем реже такое.' : '.'),
      opts: [
        { label: d => 'Оплатить сервис: $' + d.bill + (d.wear > VAN.MIN ? ', износ сбросят' : ''), run(s, d) { money(s, -d.bill); const v = (s.fleet || []).find(x => x.id === d.van); if (v) v.wear = Math.min(v.wear, VAN.MIN); note(s, 'Фургон сломался на I-90: ремонт $' + d.bill + '.', 'bad'); } },
        { label: d => 'Чинить самим: $' + Math.round(d.bill * 0.3) + ', мастер устанет', run(s, d) {
          const p = s.staff.find(x => x.id === d.tech) || s.staff[0];
          money(s, -Math.round(d.bill * 0.3));
          if (p) p.fatigue = clamp(p.fatigue + 30, 0, 100);
          note(s, 'Фургон починили своими руками' + (p ? ' (' + p.name + ')' : '') + ': $' + Math.round(d.bill * 0.3) + '.');
        } },
      ],
    },
    mice: {
      img: 'ev_mice', ic: 'net', title: 'Мыши в подсобке', def: 1,
      text: () => 'В пиццерии перегрызен сетевой кабель, и жильцы явно не ушли.',
      opts: [
        { label: () => 'Проложить заново в коробе: +$200, репутация +1, мастер устанет', run(s, d) { money(s, 200); addRep(s, 1); tweak(s, d, 0, 12); note(s, 'Кабель в пиццерии проложили в коробе (' + who(s, d) + '): +$200, репутация +1.', 'good'); } },
        { label: () => 'Срастить и уехать: +$120, могут перегрызть снова', run(s) { money(s, 120); s.later.push({ day: s.day + 5, p: 0.5, rep: -3, text: 'Мыши в пиццерии перегрызли сращённый кабель: репутация −3' }); note(s, 'Кабель в пиццерии срастили: +$120.'); } },
      ],
    },
    frost: {
      img: 'wx_snow', ic: 'snow', title: 'Минус двадцать', def: 2, need: s => seasonOf(s.day).id === 'winter',
      text: () => 'В уличном тамбуре банкомат замерзает и давится купюрами.',
      opts: [
        { label: () => 'Обогреватель за свой счёт: $150, репутация +3', run(s) { if (s.cash < 150) return 'Не хватает денег'; money(s, -150); addRep(s, 3); note(s, 'Поставили клиенту обогреватель в тамбур: $150, репутация +3.', 'good'); } },
        { label: () => 'Обогреватель в счёт клиенту: +$90, репутация −1', run(s) { money(s, 90); addRep(s, -1); note(s, 'Обогреватель в тамбур продали клиенту: +$90, репутация −1.'); } },
        { label: () => 'Приезжать отогревать: +$180, мастер устанет', run(s, d) { money(s, 180); tweak(s, d, 0, 12); note(s, 'Замёрзший банкомат отогрели (' + who(s, d) + '): +$180.'); } },
      ],
    },
    printer: {
      img: 'ev_printer', ic: 'printer', title: 'Чужой принтер', def: 2,
      text: () => 'Клиент просит заодно починить офисный принтер: «Вы же по технике».',
      opts: [
        { label: () => 'Починить даром: мастер устанет, завтра +1 заявка', run(s, d) { tweak(s, d, 0, 8); s.leads += 1; note(s, 'Починили клиенту принтер даром (' + who(s, d) + '): он расскажет соседям.', 'good'); } },
        { label: () => 'За $80: +$80, репутация −1', run(s) { money(s, 80); addRep(s, -1); note(s, 'Чужой принтер починили за $80: клиент ждал, что даром.'); } },
        { label: () => 'Вежливо отказать: репутация −1', run(s, d) { addRep(s, -1); tweak(s, d, 2, 0); note(s, 'От чужого принтера отказались: репутация −1.'); } },
      ],
    },
    relocate: {
      img: 'ev_relocate', ic: 'atm', title: 'Переезд в другой угол', def: 2,
      text: () => 'Хозяин лавки просит своими руками перетащить банкомат в другой угол.',
      opts: [
        { label: () => 'Помочь: +$250, мастер сильно устанет', run(s, d) { money(s, 250); tweak(s, d, 0, 22); note(s, 'Перетащили банкомат в лавке (' + who(s, d) + '): +$250.', 'good'); } },
        { label: () => 'Позвать грузчиков: +$90', run(s) { money(s, 90); note(s, 'Банкомат в лавке переставили грузчики: +$90.'); } },
        { label: () => 'Это не наша работа: репутация −2', run(s) { addRep(s, -2); note(s, 'Отказались двигать банкомат: репутация −2.'); } },
      ],
    },
    school: {
      img: 'ev_school', ic: 'course', title: 'Школьники на экскурсии', def: 2,
      text: () => 'Учитель информатики просит показать классу, что внутри банкомата — пустого, учебного.',
      opts: [
        { label: () => 'Провести: репутация +2, настрой +8, мастер устанет', run(s, d) { addRep(s, 2); tweak(s, d, 8, 10); note(s, who(s, d) + ': экскурсия для школьников, репутация +2.', 'good'); } },
        { label: () => 'Прислать наклейки: $50, репутация +1', run(s) { if (s.cash < 50) return 'Не хватает денег'; money(s, -50); addRep(s, 1); note(s, 'Школьникам отправили наклейки: $50, репутация +1.'); } },
        { label: () => 'Некогда: репутация −1', run(s) { addRep(s, -1); note(s, 'Школьникам отказали в экскурсии: репутация −1.'); } },
      ],
    },
    sick: {
      img: 'ev_sick', ic: 'zz', title: 'Мастер с простудой', def: 1,
      text: (d, s) => who(s, d) + ': кашель с утра, но на выезд рвётся.',
      opts: [
        { label: () => 'Отправить домой: выходной сегодня, настрой +4', run(s, d) { const p = s.staff.find(x => x.id === d.tech); if (p && !p.course) { release(s, p); p.rest = true; } tweak(s, d, 4, 0); note(s, who(s, d) + ': отлёживается дома с простудой.'); } },
        { label: () => 'Пусть едет: сильно устанет, может заразить', run(s, d) {
          tweak(s, d, 0, 20);
          const o = s.staff.filter(x => x.id !== d.tech);
          if (o.length && rnd(s) < 0.3) { const q = pick(s, o); q.fatigue = clamp(q.fatigue + 15, 0, 100); note(s, who(s, d) + ' работает с простудой — следом слёг ' + q.name + '.', 'bad'); }
          else note(s, who(s, d) + ' работает с простудой.');
        } },
        { label: () => 'Лекарства и чай: $40, настрой +3, немного устанет', run(s, d) { if (s.cash < 40) return 'Не хватает денег'; money(s, -40); tweak(s, d, 3, 8); note(s, who(s, d) + ': лекарства за счёт фирмы, $40.'); } },
      ],
    },
    paper: {
      img: 'ev_paper', ic: 'news', title: 'Звонит местная газета', def: 0,
      text: () => 'Хотят написать про фирму, которая чинит всё за день.',
      opts: [
        { label: () => 'Дать интервью: репутация +4', run(s) { s.rep = clamp(s.rep + 4, 0, 100); note(s, 'Про вас хорошо написала местная газета: репутация +4.', 'good'); } },
        { label: () => 'Заодно купить рекламу за $600: репутация +8', run(s) {
          if (s.cash < 600) return 'Не хватает денег';
          money(s, -600); s.rep = clamp(s.rep + 8, 0, 100); note(s, 'Статья и реклама в газете: репутация +8.', 'good');
        } },
      ],
    },
    poach: {
      img: 'ev_poach', ic: 'poach', title: 'Конкуренты переманивают', def: 2,
      text: (d, s) => { const p = s.staff.find(x => x.id === d.tech); return (p ? p.name : 'Мастер') + ': пришло предложение от другой фирмы.'; },
      opts: [
        { label: () => 'Поднять зарплату на 10%', run(s, d) { if (raise(s, d.tech)) return null; const p = s.staff.find(x => x.id === d.tech); note(s, p.name + ': зарплата выше, остаётся с вами.', 'good'); } },
        { label: () => 'Поговорить по душам (как повезёт)', run(s, d) {
          const p = s.staff.find(x => x.id === d.tech); if (!p) return null;
          if (rnd(s) < 0.5) { p.morale = clamp(p.morale + 6, 0, 100); note(s, p.name + ': разговор помог, остаётся.', 'good'); }
          else { p.morale = clamp(p.morale - 20, 0, 100); note(s, p.name + ': разговор не помог, настрой упал.', 'bad'); }
        } },
        { label: () => 'Пусть решает сам', run(s, d) {
          const p = s.staff.find(x => x.id === d.tech); if (!p) return null;
          p.morale = clamp(p.morale - 20, 0, 100);
          note(s, 'Конкуренты переманивают: ' + p.name + ' подумывает уйти. Можно поднять зарплату.', 'bad');
        } },
      ],
    },
    night: {
      img: 'ev_night', ic: 'moon', title: 'Ночной вызов', def: 1,
      text: () => 'В боулинге посреди турнира встала касса. Платят втройне, но ехать надо сейчас.',
      opts: [
        { label: () => 'Отправить мастера: +$420, устанет', run(s, d) {
          const p = s.staff.find(x => x.id === d.tech) || s.staff[0]; if (!p) return null;
          money(s, 420); p.fatigue = clamp(p.fatigue + 25, 0, 100); s.rep = clamp(s.rep + 0.5, 0, 100);
          note(s, 'Ночной вызов закрыт (' + p.name + '): +$420.', 'good');
        } },
        { label: () => 'Отказаться', run(s) { note(s, 'От ночного вызова отказались.'); } },
      ],
    },
    lock: {
      img: 'ev_lock', ic: 'bank', title: 'Заперт в тамбуре', def: 0,
      text: (d, s) => who(s, d) + ': замок сервисной комнаты банка захлопнулся за спиной. Телефон на 4%.',
      opts: [
        { label: () => 'Вызвать слесаря: $220', run(s, d) { if (s.cash < 220) return 'Не хватает денег'; money(s, -220); note(s, 'Слесарь открыл сервисную комнату (' + who(s, d) + '): $220.'); } },
        { label: () => 'Ждать охрану банка: мастер устанет и расстроится', run(s, d) { tweak(s, d, -6, 15); note(s, who(s, d) + ': три часа взаперти до прихода охраны.', 'bad'); } },
        { label: () => 'Звонить 911: бесплатно, но попадёте в новости (репутация −2)', run(s, d) { addRep(s, -2); note(s, 'Мастера из банка доставали спасатели. В новостях посмеялись: репутация −2.', 'bad'); } },
      ],
    },
    plug: {
      img: 'ev_plug', ic: 'plug', title: 'Выдернутая вилка', def: 1,
      text: () => 'Приехали на «мёртвый терминал», а уборщица просто выдернула шнур.',
      opts: [
        { label: () => 'Выставить полный вызов: +$120, репутация −2', run(s) { money(s, 120); addRep(s, -2); note(s, 'За воткнутую вилку взяли как за ремонт: +$120, репутация −2.'); } },
        { label: () => 'Не брать денег: репутация +2', run(s, d) { addRep(s, 2); tweak(s, d, 0, 5); note(s, 'Вилку воткнули бесплатно. Хозяин магазина запомнил: репутация +2.', 'good'); } },
      ],
    },
    latte: {
      img: 'ev_latte', ic: 'pinpad', title: 'Латте в PIN-паде', def: 2,
      text: () => 'Бариста пролил на клавиатуру большой латте с сиропом.',
      opts: [
        { label: (d, s) => 'Поставить новый со склада: +$320' + (s.parts.pinpad < 1 ? ' (PIN-пада нет)' : ''), run(s) { if (s.parts.pinpad < 1) return 'На складе нет PIN-пада'; s.parts.pinpad--; money(s, 320); note(s, 'Залитый PIN-пад заменили новым: +$320.', 'good'); } },
        { label: () => 'Отмыть и просушить: +$150, может вернуться', run(s, d) { money(s, 150); tweak(s, d, 0, 8); s.later.push({ day: s.day + 3, p: 0.35, rep: -3, text: 'Отмытый PIN-пад в кафе снова залип: репутация −3' }); note(s, 'PIN-пад отмыли от сиропа: +$150.'); } },
        { label: () => 'Отказать, пока не купят свой: репутация −1', run(s) { addRep(s, -1); note(s, 'Кафе осталось с залитым PIN-падом: репутация −1.'); } },
      ],
    },
    used: {
      img: 'ev_used', ic: 'reader', title: 'Детали «с рук»', def: 2,
      text: () => 'Знакомый предлагает пять картридеров без гарантии по $60.',
      opts: [
        { label: () => 'Взять все пять: $300', run(s) { if (s.cash < 300) return 'Не хватает денег'; money(s, -300); s.parts.reader += 5; s.later.push({ day: s.day + 7, p: 0.4, rep: -4, text: 'Картридер «с рук» отказал у клиента: репутация −4' }); note(s, 'Куплено пять картридеров с рук: $300.'); } },
        { label: () => 'Взять два проверенных: $180', run(s) { if (s.cash < 180) return 'Не хватает денег'; money(s, -180); s.parts.reader += 2; note(s, 'Куплено два проверенных картридера: $180.'); } },
        { label: () => 'Не связываться', run(s) { note(s, 'От деталей «с рук» отказались.'); } },
      ],
    },
    fine: {
      img: 'ev_fine', ic: 'van', title: 'Штраф на лобовом', def: 0,
      text: (d, s) => 'Пока ' + who(s, d) + ' в банке, фургон получил квитанцию за пожарный гидрант: $150.',
      opts: [
        { label: () => 'Платит фирма: $150, настрой +3', run(s, d) { money(s, -150); tweak(s, d, 3, 0); note(s, 'Штраф за парковку оплатила фирма: $150.'); } },
        { label: () => 'Пополам: $75, настрой −5', run(s, d) { money(s, -75); tweak(s, d, -5, 0); note(s, 'Штраф за парковку поделили пополам: $75.'); } },
        { label: () => 'Платит мастер: настрой −14', run(s, d) { tweak(s, d, -14, 0); note(s, who(s, d) + ': штраф за парковку из своего кармана. Обида надолго.', 'bad'); } },
      ],
    },
    bday: {
      img: 'ev_bday', ic: 'heart', title: 'День рождения', def: 2,
      text: (d, s) => who(s, d) + ': сегодня праздник, а заявок полно.',
      opts: [
        { label: () => 'Отпустить: выходной сегодня, настрой +12', run(s, d) { const p = s.staff.find(x => x.id === d.tech); if (p && !p.course) { release(s, p); p.rest = true; } tweak(s, d, 12, 0); note(s, who(s, d) + ': выходной в день рождения.', 'good'); } },
        { label: () => 'Торт вечером и премия: $120, настрой +7', run(s, d) { if (s.cash < 120) return 'Не хватает денег'; money(s, -120); tweak(s, d, 7, 0); note(s, 'Торт и премия имениннику (' + who(s, d) + '): $120.', 'good'); } },
        { label: () => 'Обычный день: настрой −8', run(s, d) { tweak(s, d, -8, 0); note(s, who(s, d) + ': про день рождения никто не вспомнил.', 'bad'); } },
      ],
    },
    review: {
      img: 'ev_review', ic: 'rep', title: 'Отзыв в одну звезду', def: 2,
      text: () => 'Владелец боулинга пишет в сети, что мастер «только перезагрузил и взял деньги».',
      opts: [
        { label: () => 'Вернуть деньги: $180, репутация +1', run(s) { if (s.cash < 180) return 'Не хватает денег'; money(s, -180); addRep(s, 1); note(s, 'Боулингу вернули $180, отзыв исправлен: репутация +1.'); } },
        { label: () => 'Ответить по пунктам (как повезёт: +3 или −4)', run(s) { if (rnd(s) < 0.5) { addRep(s, 3); note(s, 'Ваш спокойный ответ на отзыв понравился людям: репутация +3.', 'good'); } else { addRep(s, -4); note(s, 'Спор под отзывом затянулся и выглядел некрасиво: репутация −4.', 'bad'); } } },
        { label: () => 'Промолчать: репутация −2', run(s) { addRep(s, -2); note(s, 'Отзыв в одну звезду остался без ответа: репутация −2.', 'bad'); } },
      ],
    },
    defer: {
      img: 'ev_defer', ic: 'gas', title: 'Клиент платит потом', def: 1,
      text: () => 'Заправка просит отсрочку по крупному счёту на $650.',
      opts: [
        { label: () => 'Дать две недели: $650 потом (могут и не заплатить)', run(s) { s.later.push({ day: s.day + 10, p: 0.8, cash: 650, text: 'Заправка оплатила старый счёт: +$650', miss: 'Заправка так и не оплатила счёт на $650' }); note(s, 'Заправке дали отсрочку на две недели.'); } },
        { label: () => 'Взять сейчас половину: +$300', run(s) { money(s, 300); note(s, 'Заправка заплатила половину счёта: +$300.'); } },
        { label: () => 'Требовать всё: +$650, репутация −4', run(s) { money(s, 650); addRep(s, -4); note(s, 'Заправка заплатила всё, но со скандалом: +$650, репутация −4.'); } },
      ],
    },
    update: {
      img: 'ev_update', ic: 'moon', title: 'Ночное обновление', def: 1,
      text: () => 'Сеть аптек просит обновить софт на кассах, пока закрыто.',
      opts: [
        { label: () => 'Согласиться: +$500, мастер сильно устанет', run(s, d) { money(s, 500); tweak(s, d, 0, 30); note(s, 'Ночное обновление в аптеках (' + who(s, d) + '): +$500.', 'good'); } },
        { label: () => 'Днём по обычной цене: заявка, репутация −1', run(s) { addRep(s, -1); spawnTicket(s); note(s, 'Аптекам предложили дневное время: недовольны, но заявку оставили.'); } },
        { label: () => 'Отдать субподрядчику: +$150', run(s) { money(s, 150); note(s, 'Ночное обновление отдали субподрядчику: +$150.'); } },
      ],
    },
    fair: {
      img: 'ev_fair', ic: 'news', title: 'Ярмарка бизнеса', def: 2,
      text: () => 'Стенд на городской выставке, один день.',
      opts: [
        { label: () => 'Поставить стенд: $300, репутация +4, завтра +2 заявки', run(s, d) { if (s.cash < 300) return 'Не хватает денег'; money(s, -300); addRep(s, 4); s.leads += 2; tweak(s, d, 0, 10); note(s, 'Стенд на ярмарке бизнеса: $300, репутация +4.', 'good'); } },
        { label: () => 'Раздать визитки: $100, завтра +1 заявка', run(s) { if (s.cash < 100) return 'Не хватает денег'; money(s, -100); s.leads += 1; note(s, 'На ярмарке раздали визитки: $100.'); } },
        { label: () => 'Пропустить', run(s) { note(s, 'Ярмарку бизнеса пропустили.'); } },
      ],
    },
    // Круг B4: события из ideas_night.md (№ 17, 16, 9, 22) — у каждого ответа своя цена.
    squabble: {
      img: 'ev_squabble', ic: 'box', title: 'Спор на складе', def: 1, need: s => s.staff.length >= 2,
      init(s, d) {
        const sum = p => p.atm + p.pos + p.net;
        const a = s.staff.find(x => x.id === d.tech), o = s.staff.filter(x => x !== a), b = o.length ? pick(s, o) : a;
        const hi = sum(a) >= sum(b) ? a : b, lo = hi === a ? b : a;
        d.tech = hi.id; d.other = lo.id;
      },
      text: (d, s) => who(s, d) + ' и ' + who2(s, d) + ' не поделили последнюю деталь и фургон с исправной печкой.',
      opts: [
        { label: (d, s) => 'Встать на сторону опытного. ' + who(s, d) + ': настрой +6, ' + who2(s, d) + ': −10', run(s, d) { tweak(s, d, 6, 0); tweak(s, { tech: d.other }, -10, 0); note(s, 'Спор на складе решили в пользу опытного (' + who(s, d) + '). ' + who2(s, d) + ': обида.'); } },
        { label: () => 'Бросить монетку: обоим настрой −3', run(s, d) { tweak(s, d, -3, 0); tweak(s, { tech: d.other }, -3, 0); note(s, 'Спор на складе решила монетка: недовольны оба.'); } },
        { label: () => 'Обед на всех и правила на доске: $90, обоим настрой +4, полдня потеряно (оба устанут)', run(s, d) { if (s.cash < 90) return 'Не хватает денег'; money(s, -90); tweak(s, d, 4, 8); tweak(s, { tech: d.other }, 4, 8); note(s, 'Спор на складе: обед на всех и правила на доске, $90.', 'good'); } },
      ],
    },
    moonlight: {
      img: 'ev_moonlight', ic: 'wrench', title: 'Своя подработка', def: 1,
      text: (d, s) => who(s, d) + ' по выходным чинит кассы знакомым. Клиенты не ваши, но рядом.',
      opts: [
        { label: () => 'Запретить: настрой −12', run(s, d) { tweak(s, d, -12, 0); note(s, who(s, d) + ': подработку запретили. Обида.', 'bad'); } },
        { label: () => 'Разрешить: настрой +6, без выходных устанет, может выйти боком', run(s, d) { tweak(s, d, 6, 10); s.later.push({ day: s.day + 10, p: 0.4, rep: -2, text: 'Подработка мастера вышла боком: его знакомый ругает фирму. Репутация −2' }); note(s, who(s, d) + ': подработку разрешили.'); } },
        { label: () => 'Забрать этих клиентов в фирму: $200 мастеру, завтра +3 заявки', run(s, d) { if (s.cash < 200) return 'Не хватает денег'; money(s, -200); s.leads += 3; note(s, who(s, d) + ' привёл своих знакомых в фирму: $200 ему, завтра больше звонков.', 'good'); } },
      ],
    },
    dinner: {
      img: 'ev_dinner', ic: 'pos', title: 'Аншлаг в стейкхаусе', def: 2,
      text: () => 'Вечер, полный зал, и в стейкхаусе встали все кассы. Просят приехать сию минуту.',
      opts: [
        { label: (d, s) => 'Бросить всё и ехать: +$600, ' + who(s, d) + ' сильно устанет', run(s, d) { money(s, 600); tweak(s, d, 0, 28); addRep(s, 1); note(s, 'Стейкхаус спасён посреди ужина (' + who(s, d) + '): +$600, репутация +1.', 'good'); } },
        { label: () => 'Вести по телефону: +$150, как повезёт (репутация +2 или −4)', run(s) { money(s, 150); if (rnd(s) < 0.5) { addRep(s, 2); note(s, 'Кассы стейкхауса подняли по телефону: +$150, репутация +2.', 'good'); } else { addRep(s, -4); note(s, 'По телефону кассы стейкхауса не поднялись, вечер сорван: +$150, репутация −4.', 'bad'); } } },
        { label: () => 'Отказать: репутация −2', run(s) { addRep(s, -2); note(s, 'Стейкхаусу отказали в срочном выезде: репутация −2.'); } },
      ],
    },
    snow: {
      img: 'ev_snow', ic: 'snow', title: 'Снегопад', def: 1, need: s => seasonOf(s.day).id === 'winter' && s.tickets.some(t => t.miles >= 20),
      text: (d, s) => 'Утром I-90 стоит. Дальних заявок: ' + s.tickets.filter(t => t.miles >= 20).length + ', клиенты ждут.',
      opts: [
        { label: () => 'Ехать всем как есть: все устанут, репутация +2', run(s) { for (const p of s.staff) p.fatigue = clamp(p.fatigue + 12, 0, 100); addRep(s, 2); note(s, 'В снегопад выехали все: люди вымотались, клиенты оценили. Репутация +2.', 'good'); } },
        { label: () => 'Только по городу: дальним заявкам срок +1 день, репутация −2', run(s) { for (const t of s.tickets) if (t.miles >= 20) t.due += 1; addRep(s, -2); note(s, 'В снегопад работали только по городу: дальние заявки сдвинуты на день, репутация −2.'); } },
        { label: (d, s) => 'Зимняя резина сегодня же: $' + 90 * s.vans + ' за все фургоны, устанут немного', run(s) { const c = 90 * s.vans; if (s.cash < c) return 'Не хватает денег'; money(s, -c); for (const p of s.staff) p.fatigue = clamp(p.fatigue + 3, 0, 100); note(s, 'Фургоны переобули в зимнюю резину: $' + c + '.'); } },
      ],
    },
    oldatm: {
      img: 'ev_oldatm', ic: 'atm', title: 'Старый банкомат', def: 2,
      need: s => s.rep >= 30 && liveClients(s).some(c => c.dev === 'ATM' && !((s.clients || {})[c.name] || {}).away),
      init(s, d) { const l = liveClients(s).filter(c => c.dev === 'ATM' && !((s.clients || {})[c.name] || {}).away); d.client = (l.length ? pick(s, l) : CLIENTS.find(c => c.dev === 'ATM')).name; },
      text: d => (d.client || 'Клиент') + ': умоляют оживить музейную модель, на которую деталей давно нет.',
      opts: [
        { label: () => 'Взяться: заявка на $900, очень сложная (★★★★), срок 4 дня', run(s, d) {
          const c = CLIENTS.find(x => x.name === d.client) || liveClients(s)[0];
          s.tickets.push({ id: ++s.nextId, client: c.name, miles: c.miles, dev: 'ATM', fault: 'Музейный банкомат без деталей', skill: 'atm', diff: 4, hours: 3, left: null, pay: 900, part: null, cert: false, due: s.day + 3, tech: null, contract: null, zone: c.zone || zoneByMiles(c.miles) });
          note(s, c.name + ': взялись оживить старый банкомат. $900, если получится в срок.');
        } },
        { label: () => 'Уговорить на замену: +$200, репутация −1', run(s) { money(s, 200); addRep(s, -1); note(s, 'Клиента уговорили заменить старый банкомат: +$200 за совет, репутация −1.'); } },
        { label: () => 'Отказаться', run(s) { note(s, 'От музейного банкомата отказались.'); } },
      ],
    },
    // Истории направления «Рабочие места и очередь». В вызове недели их нет: у всех должна быть одна и та же партия.
    talon: {
      img: 'cl_post', ic: 'queue', title: 'Талон №000', def: 1, need: s => deskStory(s),
      text: () => 'На почте киоск выдал всем один и тот же талон. В зале сорок человек, и у каждого очередь первая.',
      opts: [
        { label: () => 'Приехать и наладить сейчас же: +$240, репутация +1, мастер устанет', run(s, d) { money(s, 240); addRep(s, 1); tweak(s, d, 0, 15); note(s, 'Очередь на почте наладили на месте (' + who(s, d) + '): +$240, репутация +1.', 'good'); } },
        { label: () => 'Объяснить по телефону, как перезапустить: +$60, может сбиться снова', run(s) { money(s, 60); s.later.push({ day: s.day + 3, p: 0.35, rep: -2, text: 'Киоск на почте снова раздаёт одинаковые талоны: репутация −2' }); note(s, 'Киоск на почте перезапустили по телефону: +$60.'); } },
      ],
    },
    sticker: {
      img: 'desk', ic: 'pc', title: 'Пароль на стикере', def: 2, need: s => deskStory(s),
      text: (d, s) => 'Банк, окно номер два. На мониторе жёлтый листок с паролем, его видно из очереди. ' + who(s, d) + ' звонит: что делать?',
      opts: [
        { label: () => 'Сказать управляющему и сменить пароли: репутация +2, мастер устанет', run(s, d) { addRep(s, 2); tweak(s, d, 0, 10); note(s, 'В банке сменили пароли и сняли листок (' + who(s, d) + '): репутация +2.', 'good'); } },
        { label: () => 'Продать банку час обучения: +$180, настрой мастера −4', run(s, d) { money(s, 180); tweak(s, d, -4, 0); note(s, 'Провели для банка час обучения про пароли: +$180.'); } },
        { label: () => 'Не наше дело: чиним и уходим', run(s) { s.later.push({ day: s.day + 4, p: 0.4, rep: -3, text: 'Пароль с листка в банке кто-то записал, вспомнили и про вас: репутация −3' }); note(s, 'Листок с паролем в банке оставили на месте.'); } },
      ],
    },
    registry: {
      img: 'cl_clinic', ic: 'med', title: 'Регистратура встала', def: 1, need: s => deskStory(s) && !!s.desk.med,
      text: () => 'Семь утра, поликлиника. Компьютеры не видят расписание, в коридоре полно людей с талонами.',
      opts: [
        { label: () => 'Выехать до открытия: +$320, репутация +2, мастер сильно устанет', run(s, d) { money(s, 320); addRep(s, 2); tweak(s, d, 0, 25); note(s, 'Регистратуру подняли до открытия (' + who(s, d) + '): +$320, репутация +2.', 'good'); } },
        { label: () => 'Подсказать, как вести приём по бумаге, и взять заявку', run(s) { deskCall(s, 'clinic'); note(s, 'Поликлиника полдня записывала на бумаге, заявка у нас.'); } },
        { label: () => 'Сегодня некому: репутация −2', run(s) { addRep(s, -2); note(s, 'Поликлинике отказали: репутация −2.', 'bad'); } },
      ],
    },
    oldpc: {
      img: 'ev_oldpc', ic: 'pc', title: 'Списанные компьютеры', def: 2, need: s => deskStory(s),
      text: () => 'Городская приёмная меняет технику. Два десятка старых компьютеров отдают даром, но вывезти их надо сегодня.',
      opts: [
        { label: () => 'Разобрать на детали: вывоз $80, на склад 2 накопителя и блок питания', run(s) { if (s.cash < 80) return 'Не хватает денег'; money(s, -80); s.parts.disk = (s.parts.disk || 0) + 2; s.parts.psu = (s.parts.psu || 0) + 1; note(s, 'Старые компьютеры разобрали: на складе +2 накопителя и блок питания.', 'good'); } },
        { label: () => 'Собрать класс для школы: вывоз $80, репутация +3, мастер устанет', run(s, d) { if (s.cash < 80) return 'Не хватает денег'; money(s, -80); addRep(s, 3); tweak(s, d, 4, 18); note(s, 'Из старых компьютеров собрали класс для школы (' + who(s, d) + '): репутация +3.', 'good'); } },
        { label: () => 'Отказаться: возиться некогда', run(s) { note(s, 'От списанных компьютеров отказались.'); } },
      ],
    },
    board: {
      img: 'cl_bank', ic: 'queue', title: 'Окно номер ноль', def: 1, need: s => deskStory(s),
      text: () => 'Табло в банке с утра зовёт клиентов к окну №0. Такого окна нет, но очередь к нему уже есть.',
      opts: [
        { label: () => 'Приехать и настроить табло: +$220, репутация +1, мастер устанет', run(s, d) { money(s, 220); addRep(s, 1); tweak(s, d, 0, 12); note(s, 'Табло в банке снова зовёт к настоящим окнам (' + who(s, d) + '): +$220, репутация +1.', 'good'); } },
        { label: () => 'Взять обычной заявкой', run(s) { deskCall(s, 'bank'); note(s, 'Банк повесил листок «Окно 0 не работает» и ждёт мастера.'); } },
        { label: () => 'Посоветовать открыть окно №0: репутация +1, но могут и обидеться', run(s) { addRep(s, 1); s.later.push({ day: s.day + 2, p: 0.35, rep: -3, text: 'В банке шутку про окно №0 не оценили: репутация −3' }); note(s, 'Банку посоветовали открыть окно №0. В зале смеялись: репутация +1.'); } },
      ],
    },
    vacuum: {
      img: 'cl_office', ic: 'pc', title: 'Каждый вечер в семь', def: 1, need: s => deskStory(s),
      text: (d, s) => 'В городской приёмной ровно в семь гаснут все компьютеры. ' + who(s, d) + ' находит причину: из розетки каждый вечер выдёргивают вилку, чтобы включить пылесос.',
      opts: [
        { label: () => 'Поставить отдельную розетку: материалы $60, репутация +2', run(s) { if (s.cash < 60) return 'Не хватает денег'; money(s, -60); addRep(s, 2); note(s, 'В приёмной теперь две розетки: пылесосу и компьютерам. Репутация +2.', 'good'); } },
        { label: () => 'Подписать вилку «Не трогать»: +$90, поможет не всем', run(s) { money(s, 90); s.later.push({ day: s.day + 3, p: 0.35, rep: -2, text: 'Табличку на вилке не заметили, приёмная снова погасла: репутация −2' }); note(s, 'Вилку в приёмной подписали: +$90.'); } },
      ],
    },
    mouse: {
      img: 'desk', ic: 'input', title: 'Мышь на троих', def: 1, need: s => deskStory(s),
      text: () => 'На почте три окна и одна живая мышь. Её передают из рук в руки, и очередь следит за ней, как за мячом.',
      opts: [
        { label: (d, s) => 'Отдать комплект со склада: +$150, репутация +1 (есть ' + (s.parts.input || 0) + ')', run(s) { if (!((s.parts.input || 0) > 0)) return 'На складе нет клавиатур и мышей'; s.parts.input--; money(s, 150); addRep(s, 1); note(s, 'Почте отдали клавиатуру с мышью со склада: +$150, репутация +1.', 'good'); } },
        { label: () => 'Взять обычной заявкой', run(s) { deskCall(s, 'post'); note(s, 'Почта пока делит одну мышь на три окна, заявка у нас.'); } },
        { label: () => 'Научить работать с клавиатуры: репутация +1, мастер устанет', run(s, d) { addRep(s, 1); tweak(s, d, 0, 12); note(s, 'На почте освоили работу без мыши (' + who(s, d) + '): репутация +1.', 'good'); } },
      ],
    },
    tallkiosk: {
      img: 'cl_hospital', ic: 'med', title: 'Не дотянуться', def: 1, need: s => deskStory(s) && !!s.desk.med,
      text: () => 'Киоск в больнице прикрутили слишком высоко. С кресла-коляски до экрана не достать, люди просят соседей нажать за них.',
      opts: [
        { label: () => 'Опустить киоск сегодня, бесплатно: репутация +4, мастер сильно устанет', run(s, d) { addRep(s, 4); tweak(s, d, 5, 22); note(s, 'Киоск в больнице опустили, теперь достают все (' + who(s, d) + '): репутация +4.', 'good'); } },
        { label: () => 'Опустить по счёту: +$260, мастер устанет', run(s, d) { money(s, 260); tweak(s, d, 0, 18); note(s, 'Киоск в больнице опустили по счёту (' + who(s, d) + '): +$260.', 'good'); } },
        { label: () => 'Вешали не мы: репутация −2', run(s) { addRep(s, -2); note(s, 'Больнице ответили, что киоск вешали не мы: репутация −2.', 'bad'); } },
      ],
    },
  };
  const deskStory = s => !!s.desk && !s.sprint;
  const deskCall = (s, kind) => { const l = s.desk ? deskClients(s).filter(c => c.kind === kind) : []; if (l.length) deskTicket(s, l[0]); };
  const who = (s, d) => { const p = s.staff.find(x => x.id === d.tech); return p ? p.name : 'Мастер'; };
  const who2 = (s, d) => who(s, { tech: d.other });
  const addRep = (s, v) => { s.rep = clamp(s.rep + v, 0, 100); };
  function tweak(s, d, morale, fatigue) {
    const p = s.staff.find(x => x.id === d.tech);
    if (p) { p.morale = clamp(p.morale + morale, 0, 100); p.fatigue = clamp(p.fatigue + fatigue, 0, 100); }
  }

  // Событие не чаще раза в два дня; одно и то же — не раньше чем через EVENT_PAUSE дней.
  function randomEvent(s) {
    if (s.day < RULES.EVENT_FROM || s.event || !s.staff.length || s.evlast === s.day - 1 || rnd(s) > RULES.EVENT_CHANCE) return;
    const ids = Object.keys(EVENTS).filter(id => !(s.evlog[id] && s.day - s.evlog[id] < RULES.EVENT_PAUSE) && !(id === 'poach' && s.staff.length < 2) && !(EVENTS[id].need && !EVENTS[id].need(s)));
    if (!ids.length) return;
    const id = pick(s, ids);
    const p = pick(s, s.staff);
    s.event = { id, d: { bill: rint(s, 300, 1200), tech: p.id } };
    if (EVENTS[id].init) EVENTS[id].init(s, s.event.d);
    s.evlog[id] = s.day; s.evlast = s.day;
  }

  // ---------- Цвета фирмы: кузов, полоса и эмблема фургонов. Только вид, на работу не влияют. ----------
  const LIVERY = { COST: 40,
    b: { w: 'Белый', e: 'Песочный', y: 'Жёлтый', b: 'Голубой', B: 'Синий', N: 'Зелёный', R: 'Красный', P: 'Лиловый', d: 'Графит' },
    s: { o: 'Оранжевая', y: 'Жёлтая', r: 'Красная', n: 'Зелёная', b: 'Голубая', p: 'Лиловая', w: 'Белая', k: 'Чёрная' },
    m: { none: ['Без эмблемы'], bolt: ['Молния'], wrench: ['Ключ'], heart: ['Сердце'], star: ['Звезда'],
      paw: ['Лапа', 'история «Пёс с заправки» с хорошим концом', s => (s.tales || []).some(x => x.good && x.id === 'dog')],
      note: ['Нота', 'история «Короткое замыкание» с хорошим концом', s => (s.tales || []).some(x => x.good && x.id === 'band')],
      house: ['Дом', 'история «Дом у озера» с хорошим концом', s => (s.tales || []).some(x => x.good && x.id === 'house')],
      cup: ['Кубок', 'победа на чемпионате мастеров', s => !!s.stats.cup] } };
  const liveryOf = s => Object.assign({ b: 'w', s: 'o', m: 'none' }, s && s.livery);
  const markOpen = (s, m) => { const x = Object.prototype.hasOwnProperty.call(LIVERY.m, m) && LIVERY.m[m]; return !!x && (!x[2] || x[2](s)); };
  const liveryCost = s => LIVERY.COST * Math.max(1, s.vans);
  function setLivery(s, o) {
    const own = (k, v) => Object.prototype.hasOwnProperty.call(LIVERY[k], v), c = liveryCost(s), was = liveryOf(s);
    if (!o || !own('b', o.b) || !own('s', o.s) || !own('m', o.m)) return 'Такой краски нет';
    if (!markOpen(s, o.m)) return 'Эта эмблема ещё закрыта';
    if (o.b === was.b && o.s === was.s && o.m === was.m) return 'Фургоны уже такие';
    if (s.cash < c) return 'Не хватает денег';
    money(s, -c, 'buy'); s.livery = { b: o.b, s: o.s, m: o.m };
    note(s, 'Фургоны перекрашены: теперь фирму узнают издалека.', 'good');
    return null;
  }

  // ---------- Личные истории мастеров: три главы, в каждой решение начальника. ----------
  // o — варианты [текст, участие 0–2, последствия]; набралось TALE.GOOD участия — хорошая развязка: мастер остаётся с фирмой насовсем (p.bond).
  // Последствия: cash, m и f — настрой и усталость мастера, all — настрой всей бригады, allf — усталость бригады, off — завтра выходной, rep, up — навыки, trust, cert.
  // {n} — имя; о мастерах пишем без рода.
  const TALE = { FROM: 22, NEW: 12, GAP: 8, WAIT: 5, GOOD: 4 };
  const TALES = {
    house: { name: 'Дом у озера', img: 'tale_house', ch: [
      ['{n} мечтает о старом доме на берегу Эри. Банк готов дать ссуду, но просит первый взнос побольше.', [['Выписать премию на взнос', 2, { cash: -600, m: 8 }], ['Написать в банк хорошее письмо', 1, { m: 4 }], ['Сейчас не лучшее время', 0, { m: -4 }]]],
      ['Дом куплен, но крыша течёт. До дождей её надо перекрыть, а рук мало.', [['Приехать всей бригадой', 2, { m: 8, allf: 8 }], ['Дать свободный день', 1, { m: 4, off: 1 }], ['Посоветовать кровельщиков', 0, {}]]],
      ['Осталось провести свет в сарай, там будет мастерская. Старая проводка не внушает доверия.', [['Купить кабель и щиток', 2, { cash: -250, m: 6 }], ['Заехать вечером и проверить вместе', 1, { m: 4, f: 5 }], ['Пусть смотрит электрик', 0, {}]]]],
      good: ['Новоселье на всю бригаду. С крыльца видно озеро, и {n} говорит, что уезжать отсюда не собирается.', { all: 5 }], plain: ['Дом стоит, крыша держит. На новоселье зовут только соседей.', { m: 4 }] },
    college: { name: 'Вечерний колледж', img: 'tale_college', ch: [
      ['{n} хочет на вечернее отделение: сети и безопасность. Занятия четыре раза в неделю.', [['Оплатить половину учёбы', 2, { cash: -500, m: 8 }], ['Отпускать пораньше', 1, { m: 5 }], ['Сначала работа', 0, { m: -4 }]]],
      ['Послезавтра экзамен, а в голове каша после недели выездов.', [['Дать завтра выходной', 2, { off: 1, m: 5 }], ['Позаниматься вместе вечером', 1, { up: { net: 2 }, f: 6 }], ['Обойтись без поблажек', 0, { m: -3 }]]],
      ['Для диплома нужен настоящий проект. {n} предлагает заново собрать сеть нашей базы.', [['Купить оборудование', 2, { cash: -300, up: { net: 2 } }], ['Разрешить по вечерам', 1, { up: { net: 1 }, f: 6 }], ['Работающую сеть не трогать', 0, {}]]]],
      good: ['Диплом с отличием. Рядом с ним в рамке стоит фото нашей бригады.', { up: { net: 8 }, cert: 1 }], plain: ['Диплом получен. Праздник вышел тихий, зато знания остались.', { up: { net: 3 } }] },
    band: { name: 'Короткое замыкание', img: 'tale_band', ch: [
      ['{n} играет на басу, а группе негде репетировать. Наш гараж после смены пустует.', [['Отдать гараж на вечера', 2, { m: 8 }], ['Пускать по пятницам', 1, { m: 4 }], ['Гараж только для фургонов', 0, { m: -4 }]]],
      ['Первый концерт в закусочной, а билеты почти не берут.', [['Купить билеты всей бригаде', 2, { cash: -180, all: 4 }], ['Раздать афиши клиентам', 1, { m: 4 }], ['Пожелать удачи', 0, {}]]],
      ['Группу зовут на фестиваль в Сандаски. Играть надо завтра, в рабочий день.', [['Отпустить и оплатить дорогу', 2, { cash: -120, off: 1, m: 8 }], ['Отпустить на день', 1, { off: 1, m: 4 }], ['Слишком много работы', 0, { m: -6 }]]]],
      good: ['Песню про ночной вызов крутит местное радио, и в припеве звучит название фирмы.', { rep: 4 }], plain: ['Группа играет по выходным для друзей. Бас стоит в углу комнаты отдыха.', { m: 4 }] },
    dog: { name: 'Пёс с заправки', img: 'tale_dog', ch: [
      ['У заправки живёт рыжий пёс. {n} каждый раз возит ему бутерброды.', [['Пусть ездит в фургоне', 2, { m: 8 }], ['Дать денег на корм', 1, { cash: -60, m: 4 }], ['Фургон не будка', 0, { m: -4 }]]],
      ['Пёс хромает. Ветеринар называет сумму, и {n} молча пересчитывает купюры.', [['Оплатить лечение', 2, { cash: -350, m: 8 }], ['Скинуться пополам', 1, { cash: -175, m: 4 }], ['Это личные расходы', 0, { m: -5 }]]],
      ['Хозяин квартиры против собаки. Псу негде ночевать.', [['Поселить на базе', 2, { all: 3 }], ['Дать день на поиски жилья', 1, { off: 1, m: 4 }], ['Предложить приют', 0, { m: -6 }]]]],
      good: ['Пса зовут Винтик. На заправке машут нашему фургону ещё с дороги.', { all: 3, trust: ['Buckeye Gas & Go', 15] }], plain: ['Пёс живёт у соседей, по пятницам его навещают с бутербродом.', { m: 4 }] },
    teacher: { name: 'Старая мастерская', img: 'tale_teacher', ch: [
      ['Первый наставник, у которого {n} берёт советы до сих пор, закрывает мастерскую. Завтра переезд.', [['Дать день и оплатить грузовик', 2, { cash: -150, off: 1, m: 6 }], ['Отпустить на день', 1, { off: 1, m: 4 }], ['Для этого есть выходные', 0, { m: -3 }]]],
      ['Инструменты наставника собираются сдать в лом. {n} просит их выкупить.', [['Выкупить всё', 2, { cash: -450, m: 6 }], ['Взять только осциллограф', 1, { cash: -150, m: 3 }], ['У нас есть свои', 0, { m: -3 }]]],
      ['Наставник скучает без дела и готов вести кружок пайки, если найдётся место.', [['Открыть кружок на базе', 2, { rep: 1, allf: 3 }], ['Пускать раз в месяц', 1, { m: 3 }], ['База не школа', 0, { m: -3 }]]]],
      good: ['По средам на базе пахнет канифолью. Старые приёмы пошли в дело, и руки работают увереннее.', { up: { atm: 6, pos: 4 } }], plain: ['Наставник шлёт открытки из Флориды. Одна висит над верстаком.', { up: { atm: 2 } }] },
    run: { name: 'Сорок два километра', img: 'tale_run', ch: [
      ['{n} бегает по утрам и хочет одолеть марафон в Кливленде.', [['Подарить хорошие кроссовки', 2, { cash: -160, m: 6 }], ['Составить план тренировок вместе', 1, { m: 4 }], ['Главное не опаздывать', 0, {}]]],
      ['Колено ноет. Врач советует хотя бы день покоя.', [['Дать завтра выходной', 2, { off: 1, m: 4 }], ['Помочь донести инструмент', 1, { m: 3 }], ['Бегать никто не заставляет', 0, { m: -5 }]]],
      ['В воскресенье старт. Бригада спорит, ехать ли болеть.', [['Ехать всем с плакатом', 2, { cash: -90, all: 3 }], ['Встретить на финише', 1, { m: 5 }], ['Посмотреть по телевизору', 0, {}]]]],
      good: ['Финиш! На майке название фирмы, медаль висит у кофеварки, и её видит каждый клиент.', { rep: 2, m: 10, f: -40 }], plain: ['Финиш пройден пешком, но пройден. Дата следующего забега уже обведена в календаре.', { m: 4 }] },
  };
  const taleTech = s => (s.tale && s.staff.find(p => p.id === s.tale.pid)) || null;
  // Что написать на кнопке: последствия словами.
  function taleHint(fx) {
    const H = [], sg = v => (v > 0 ? '+' : '−') + Math.abs(v);
    if (fx.cash) H.push('−$' + -fx.cash);
    if (fx.m) H.push('настрой ' + sg(fx.m));
    if (fx.f) H.push('усталость ' + sg(fx.f));
    if (fx.all) H.push('настрой бригады ' + sg(fx.all));
    if (fx.allf) H.push('усталость бригады ' + sg(fx.allf));
    if (fx.off) H.push('завтра выходной');
    if (fx.rep) H.push('репутация ' + sg(fx.rep));
    for (const k in fx.up || {}) H.push(SKILLS[k][0].toLowerCase().replace('p', 'P') + SKILLS[k].slice(1) + ' ' + sg(fx.up[k]));
    if (fx.cert) H.push('сертификат по безопасности');
    if (fx.trust) H.push(fx.trust[0] + ': доверие ' + sg(fx.trust[1]));
    return H.join(' · ');
  }
  function taleApply(s, p, fx) {
    const m = (x, v) => { x.morale = clamp(x.morale + v, 0, 100); }, f = (x, v) => { x.fatigue = clamp(x.fatigue + v, 0, 100); };
    if (fx.cash) money(s, fx.cash, 'buy');
    if (fx.m) m(p, fx.m);
    if (fx.f) f(p, fx.f);
    for (const x of s.staff) { if (fx.all) m(x, fx.all); if (fx.allf) f(x, fx.allf); }
    if (fx.off && !(p.off || []).includes(s.day + 1)) p.off = (p.off || []).concat(s.day + 1);
    if (fx.rep) addRep(s, fx.rep);
    for (const k in fx.up || {}) p[k] = clamp(p[k] + fx.up[k], 0, 99);
    if (fx.cert) p.cert = true;
    if (fx.trust) trustAdd(s, fx.trust[0], fx.trust[1]);
  }
  // Глава закрыта: копим участие; после третьей — развязка. Без участия начальника история проходит мимо фирмы.
  function taleStep(s, p, k) {
    const a = p.tale, T = TALES[a.id];
    s.tale = null; a.k += k; a.ch++; a.next = s.day + TALE.GAP;
    if (a.ch < T.ch.length) return null;
    const good = a.k >= TALE.GOOD, e = good ? T.good : T.plain;
    a.end = good ? 'good' : 'plain'; a.day = s.day; delete a.next;
    if (a.k) taleApply(s, p, e[1]);
    if (good) { p.bond = true; s.stats.tales = (s.stats.tales || 0) + 1; }
    (s.tales = s.tales || []).push({ id: a.id, name: p.name, day: s.day, good });
    note(s, '«' + T.name + '», ' + p.name + ': ' + e[0].replace('{n}', p.name), good ? 'good' : undefined);
    return { good, text: e[0].replace('{n}', p.name), hint: a.k ? taleHint(e[1]) : '' };
  }
  function talePick(s, i) {
    const p = taleTech(s);
    if (!p) return { err: 'Сейчас никто ничего не просит' };
    const o = TALES[p.tale.id].ch[p.tale.ch][1][i];
    if (!o) return { err: 'Нет такого ответа' };
    if (o[2].cash && s.cash < -o[2].cash) return { err: 'Не хватает денег' };
    const id = p.tale.id, ch = p.tale.ch;
    taleApply(s, p, o[2]);
    note(s, '«' + TALES[id].name + '», ' + p.name + ': ' + o[0][0].toLowerCase() + o[0].slice(1) + '.', o[1] ? 'good' : undefined);
    return { id, ch, pid: p.id, name: p.name, said: o[0], hint: taleHint(o[2]), k: o[1], end: taleStep(s, p, o[1]) };
  }
  function taleMorning(s, R) {
    if (s.over) return;
    if (s.tale) { const p = taleTech(s); if (!p) s.tale = null; else if (s.day - s.tale.day >= TALE.WAIT) taleStep(s, p, 0); }
    if (s.tale) return;
    let p = s.staff.find(x => x.tale && !x.tale.end && !x.course && s.day >= x.tale.next);
    if (!p && s.day >= (s.taleNext || TALE.FROM)) {
      const free = s.staff.filter(x => !x.tale && !x.course), used = (s.tales || []).map(x => x.id).concat(s.staff.filter(x => x.tale).map(x => x.tale.id));
      const ids = Object.keys(TALES).filter(id => !used.includes(id));   // каждая история в партии одна
      if (free.length && ids.length) {
        const h = hash('история' + s.lots + ':' + s.day);
        p = free[h % free.length]; p.tale = { id: ids[(h >>> 8) % ids.length], ch: 0, k: 0, next: s.day };
        s.taleNext = s.day + TALE.NEW;
      }
    }
    if (p) { s.tale = { pid: p.id, day: s.day }; R.tale = p.name; }
  }
  function taleView(s) {
    const p = taleTech(s);
    if (!p) return null;
    const T = TALES[p.tale.id], c = T.ch[p.tale.ch];
    return { pid: p.id, name: p.name, id: p.tale.id, title: T.name, img: T.img, ch: p.tale.ch, of: T.ch.length, left: s.tale.day + TALE.WAIT - s.day, text: c[0].replace('{n}', p.name),
      opts: c[1].map(o => ({ text: o[0], hint: taleHint(o[2]) || 'без последствий', poor: !!o[2].cash && s.cash < -o[2].cash })) };
  }
  const taleOf = p => p && p.tale ? { title: TALES[p.tale.id].name, ch: p.tale.ch, of: TALES[p.tale.id].ch.length, end: p.tale.end || '', bond: !!p.bond } : null;

  // Отложенные последствия решений: сбываются с шансом p, попадают в итог дня.
  function runLater(s, R) {
    const due = s.later.filter(l => l.day <= s.day);
    s.later = s.later.filter(l => l.day > s.day);
    for (const l of due) {
      if (rnd(s) >= l.p) { if (l.miss) { note(s, l.miss + '.', 'bad'); R.notes.push({ ic: 'cross', text: l.miss }); } continue; }
      if (l.cash) money(s, l.cash);
      if (l.rep) addRep(s, l.rep);
      const good = (l.cash || 0) >= 0 && (l.rep || 0) >= 0;
      note(s, l.text + '.', good ? 'good' : 'bad');
      R.notes.push({ ic: good ? 'check' : 'warn', text: l.text });
    }
  }

  // Почему ответ сейчас недоступен: пробуем его на копии партии, сама партия не меняется.
  function eventOff(s, o) { const c = JSON.parse(JSON.stringify(s)); return o.run(c, c.event.d) || null; }
  function eventView(s) {
    if (!s.event) return null;
    const E = EVENTS[s.event.id];
    return { id: s.event.id, img: E.img || null, ic: E.ic, title: E.title, text: E.text(s.event.d, s), opts: E.opts.map(o => o.label(s.event.d, s)), offs: E.opts.map(o => eventOff(s, o)) };
  }

  function choose(s, i) {
    if (!s.event) return 'Решать нечего';
    const E = EVENTS[s.event.id];
    const o = E.opts[i == null ? E.def : i];
    if (!o) return 'Нет такого варианта';
    let err = o.run(s, s.event.d);
    // Решили не отвечать, а на обычный ответ нет денег: берём первый доступный, событие не должно повиснуть.
    if (err && i == null) for (const x of E.opts) if (x !== o && !(err = x.run(s, s.event.d) || null)) break;
    if (err) return err;
    s.event = null;
    return null;
  }

  const weeklyCosts = s => s.staff.reduce((a, p) => a + p.salary, 0) + OFFICES[s.office].rent + s.vans * RULES.VAN_WEEKLY + (s.branch ? BRANCH.rent : 0) + (s.desk ? DESK.week : 0) +
    Object.keys(s.upgrades).reduce((a, k) => a + UPGRADES[k].weekly, 0) + Math.round(s.loan * 0.01);

  // Где мастер и чем занят: для схемы.
  function techState(s, p) {
    if (p.course) return { st: 'course' };
    if (p.rest) return { st: 'rest' };
    if (p.proj && s.project) return { st: 'proj' };
    if (p.with) return { st: 'mate', with: p.with };
    if (!hasVan(s, p)) return { st: 'novan' };
    const t = p.queue.map(id => s.tickets.find(x => x.id === id)).find(Boolean);
if (!t && p.pm && pmPlace(p.pm)) return { st: 'pm', zone: pmPlace(p.pm).zone, place: pmPlace(p.pm) };
    return t ? { st: 'job', zone: t.zone, ticket: t.id } : { st: 'idle' };
  }

  // Что сейчас не так. bad — срочно, иначе просто стоит заметить.
  function problems(s) {
    const out = [];
    const add = (k, ic, text, tab, bad, extra) => out.push(Object.assign({ k, ic, text, tab, bad }, extra));
    if (cashInfo(s).after < 0) {
      const a = payAhead(s);
      add('cash', 'money', a.left < 0 ? 'К пятнице не хватит $' + sp(Math.round(-a.left)) : 'К пятнице хватит, если успеть по плану', 'firm', a.left < 0);
    }
    for (const z in ZONES) {
      const list = s.tickets.filter(t => t.zone === z);
      if (!list.length) continue;
      const hot = list.filter(t => t.due <= s.day);
      const hotFree = hot.filter(t => !t.tech).length;
      if (hot.length) add('due', 'fire', ZONES[z].name + ': срок сегодня — ' + hot.length + (hotFree ? ', без мастера ' + hotFree : ''), 'tickets', true, { zone: z });
      if (!list.some(t => t.tech)) add('nobody', 'pin', ZONES[z].name + ': заявок ' + list.length + ', никто не едет', 'tickets', false, { zone: z });
    }
    for (const k of partKeys(s)) {
      const need = s.tickets.filter(t => t.part === k && t.left == null).length;
      if (need <= s.parts[k]) continue;
      const coming = s.orders.filter(o => o.part === k).length;
      add('part', k, 'Не хватает: ' + PARTS[k].name + ' (нужно ' + need + ', есть ' + s.parts[k] + (coming ? ', едет ' + coming : '') + ')', 'store', need > s.parts[k] + coming, { part: k });
    }
    const pv = projView(s);
    if (pv.project && !pv.ok) add('proj', 'wrench', 'Большой заказ: ' + (pv.crew ? 'не успеваете, осталось ' + pv.left + ' ч и ' + pv.daysLeft + ' дн.' : 'никто не назначен, осталось ' + pv.daysLeft + ' дн.'), 'proj', true);
    const free = s.tickets.some(t => !t.tech);
    for (const p of s.staff) {
      const st = techState(s, p).st;
      if (p.fatigue >= 70 && !p.rest && !p.course) add('tired', 'zz', p.name + ': сильная усталость', 'staff', true, { tech: p.id });
      if (p.morale < 40) add('sad', 'heart', p.name + ': плохой настрой', 'staff', true, { tech: p.id });
      if (st === 'novan') add('novan', 'van', p.name + ': нет фургона', 'firm', false, { tech: p.id });
      const v = vanOf(s, p);
      if (v && v.wear >= VAN.WARN && !v.shop) add('wear', 'van', 'Фургон (' + p.name + '): износ ' + Math.round(v.wear) + '% — может встать на линии', 'vans', v.wear >= 85, { van: v.id });
      if (v && v.shop && !vanIdle(p)) add('shop', 'van', p.name + ': фургон до обеда в сервисе, на заявки ' + (DAY_HOURS - VAN.HOURS) + ' ч', 'vans', false, { van: v.id });
      if (st === 'idle' && free) add('idle', 'person', p.name + ': без заявок', 'tickets', false, { tech: p.id });
    }
    return out;
  }

  // ---------- Объяснения с живыми числами ----------
  function repInfo(s) {
    const d = demand(s), next = CONTRACTS.filter(c => !s.contracts.includes(c.id) && (!c.desk || s.desk)).sort((a, b) => a.rep - b.rep)[0];
    const step = s.rep < 20 ? 20 : s.rep < 40 ? 40 : null;
    return {
      rep: s.rep, perDay: [Math.floor(d * 0.6), Math.floor(d * 1.4)], bonusPct: Math.round(s.rep / 4), maxDiff: maxDiff(s),
      easyLeft: maxDiff(s) < maxDiff({ rep: s.rep }) ? RULES.EASY_DAYS - s.day + 1 : 0, easyDiff: maxDiff({ rep: s.rep }),
      nextDiff: step ? { rep: step, diff: maxDiff({ rep: step }) } : null,
      nextContract: next ? { name: next.name, rep: next.rep, need: Math.max(0, Math.ceil(next.rep - s.rep)), weekly: next.weekly, block: contractBlock(s, next) } : null,
      gain: [repGain(1) * repK(s), repGain(4) * repK(s)], slowFrom: RULES.REP_SLOW, slowPct: Math.round(repK(s) * 100), fail: repFail(s), failLater: RULES.REP_FAIL * softK(s), earlyLeft: Math.max(0, RULES.EARLY_DAYS - s.day + 1), late: RULES.REP_LATE * softK(s), lateContract: RULES.REP_LATE_CONTRACT * softK(s),
      winRep: RULES.WIN_REP, winCash: RULES.WIN_CASH,
    };
  }
  function cashInfo(s) {
    const salaries = s.staff.reduce((a, p) => a + p.salary, 0), upgrades = Object.keys(s.upgrades).reduce((a, k) => a + UPGRADES[k].weekly, 0);
    const costs = weeklyCosts(s), income = s.contracts.reduce((a, id) => a + CONTRACTS.find(c => c.id === id).weekly, 0);
    return {
      cash: s.cash, limit: debtLimit(s), room: s.cash - debtLimit(s), daysToPay: 5 - ((s.day - 1) % 5) - 1,
      costs, salaries, rent: OFFICES[s.office].rent + (s.branch ? BRANCH.rent : 0) + (s.desk ? DESK.week : 0), vans: s.vans * RULES.VAN_WEEKLY, upgrades, interest: Math.round(s.loan * 0.01),
      contracts: income, after: s.cash + income - costs, enough: s.cash + income >= costs, loan: s.loan, fine: RULES.FINE,
      winCash: RULES.WIN_CASH, worth: s.cash - s.loan,
    };
  }
  // Хватит ли к пятнице: выплаты против кассы, контрактов и заявок, которые по плану успеют (с поправкой на шанс).
  function payAhead(s) {
    const c = cashInfo(s), F = forecast(s), out = { days: c.daysToPay, costs: c.costs, have: s.cash, contracts: c.contracts, lack: Math.max(0, -c.after), n: 0, plan: 0, free: 0, freePay: 0 };
    let sum = 0;
    for (const t of s.tickets) {
      const p = s.staff.find(x => x.queue.includes(t.id)), f = F[t.id];
      if (!p) { out.free++; out.freePay += t.pay; } else if (f && !f.late && f.d != null && f.d <= c.daysToPay) { out.n++; sum += t.pay * chance(p, t); }
    }
    out.plan = Math.round(sum / 10) * 10; out.left = c.after + out.plan;
    return out;
  }
  // У кого взять стоящий фургон: дольше всех не понадобится, не в сервисе, меньше изношен.
  function vanSpare(s) {
    const away = p => p.course ? 10 + p.course.left : p.proj ? 5 : p.with ? 0 : 1;
    return s.staff.filter(p => p.van && vanIdle(p) && !(vanOf(s, p) || {}).shop).sort((a, b) => away(b) - away(a) || ((vanOf(s, a) || {}).wear || 0) - ((vanOf(s, b) || {}).wear || 0));
  }
  function vanInfo(s) {
    fleetSync(s);
    const fleet = s.fleet.map((v, i) => {
      const h = s.staff.find(p => p.van && p.vid === v.id);
      return { id: v.id, n: i + 1, wear: Math.round(v.wear), shop: !!v.shop, tech: h ? h.id : 0, name: h ? h.name : '', idle: !h || vanIdle(h), warn: v.wear >= VAN.WARN, risk: Math.round(vanRisk(v) * 100), can: v.wear >= VAN.MIN };
    });
    return { fleet, service: VAN.SERVICE, hours: VAN.HOURS, tow: VAN.TOW, towHours: VAN.TOW_HOURS, warnAt: VAN.WARN, worst: fleet.reduce((a, v) => Math.max(a, v.shop ? 0 : v.wear), 0), vans: s.vans, free: freeVans(s), withVan: s.staff.filter(p => p.van).map(p => p.id), without: s.staff.filter(p => !p.van).map(p => p.id), price: VAN_PRICE, weekly: RULES.VAN_WEEKLY };
  }

  // ---------- Личное дело начальника: одно в день, у каждого своя цена ----------
  const canGo = p => p.van && !p.course && !p.rest && !p.proj && !p.with;
  const BOSS = [
    { id: 'ride', ic: 'van', title: 'Поехать с мастером',
      text: 'Вдвоём надёжнее: +' + Math.round(RULES.BOSS_RIDE * 100) + '% к успеху всех его заявок сегодня. Но работать под присмотром начальника никто не любит: настрой −3.',
      targets: s => s.staff.filter(p => canGo(p) && p.queue.length).map(p => ({ id: p.id, name: p.name })),
      none: 'Сначала назначьте кого-нибудь на заявку.',
      run(s, id) { const p = s.staff.find(x => x.id === id); p.boss = true; p.morale = clamp(p.morale - 3, 0, 100); return 'Едете вместе: ' + p.name + '.'; } },
    { id: 'delay', ic: 'clock', title: 'Выпросить отсрочку',
      text: 'Клиент подождёт ещё день, но заплатит на 15% меньше. Одну заявку можно отсрочить один раз.',
      targets: s => s.tickets.filter(t => t.due - s.day <= 1 && !t.delayed).map(t => ({ id: t.id, name: t.client + ' — ' + t.fault + (knowOf(s, t.client) ? ' (' + knowOf(s, t.client) + ')' : '') })),
      none: 'Горящих заявок нет.',
      run(s, id) { const t = s.tickets.find(x => x.id === id); t.due += 1; t.delayed = true; t.pay = Math.round(t.pay * 0.85); return 'Отсрочка на день: ' + t.client + '.'; } },
    { id: 'talk', ic: 'heart', title: 'Поговорить по душам',
      text: 'Обед за счёт фирмы: настрой +12, усталость −15. Стоит $40.', cost: 40,
      targets: s => s.staff.filter(p => p.morale < 60 || p.fatigue >= 45).map(p => ({ id: p.id, name: p.name })),
      none: 'Все бодры и довольны.',
      run(s, id) { const p = s.staff.find(x => x.id === id); p.morale = clamp(p.morale + 12, 0, 100); p.fatigue = clamp(p.fatigue - 15, 0, 100); return 'Поговорили: ' + p.name + '.'; } },
    { id: 'sales', ic: 'news', title: 'Поискать клиентов',
      text: 'Объехать магазины и заправки: завтра одна лишняя заявка. Бензин и визитки — $90.', cost: 90,
      run(s) { s.leads += 1; return 'Вы в разъездах: завтра ждите новых клиентов.'; } },
    { id: 'visit', ic: 'heart', title: 'Заехать к клиенту', pick: '— к кому —',
      text: 'Кофе и разговор: доверие клиента +' + TRUST.VISIT + '. С ' + TRUST.LOYAL + ' он постоянный: платит больше и ждёт дольше. Стоит $' + TRUST.VISIT_COST + '.', cost: TRUST.VISIT_COST,
      targets: s => clientList(s).filter(c => !c.away && !c.loyal).map(c => ({ id: c.i, name: c.name + ' — доверие ' + c.t + (knowOf(s, c.name) ? ', ' + knowOf(s, c.name) : '') })),
      none: 'Все клиенты уже постоянные.',
      run(s, id) { const c = CLIENTS[id]; trustAdd(s, c.name, TRUST.VISIT); return 'Заехали: ' + c.name + '.'; } },
    { id: 'bench', ic: 'wrench', title: 'Встать к верстаку',
      text: 'Сломанный аппарат можно купить, починить своими руками и продать. Лоты меняются каждую неделю.',
      ready: s => s.day < BENCH.FROM ? 'первые лоты появятся на второй неделе' : s.bench ? null : 'на верстаке пусто: сначала купите лот',
      run(s) { s.bench.left = s.upgrades.lab ? BENCH.LAB_MIN : BENCH.MIN; return 'вы у верстака.'; } },
  ];
  function bossOptions(s) {
    return BOSS.map(b => {
      const targets = b.targets ? b.targets(s) : null;
      const block = s.boss ? 'на сегодня уже выбрано' : targets && !targets.length ? b.none : b.ready && b.ready(s) ? b.ready(s) : b.cost && s.cash < b.cost ? 'не хватает денег' : null;
      return { id: b.id, ic: b.ic, title: b.title, text: b.text, cost: b.cost || 0, targets, block, pick: b.pick };
    });
  }
  function bossDo(s, id, target) {
    const b = BOSS.find(x => x.id === id), o = bossOptions(s).find(x => x.id === id);
    if (!b) return 'Нет такого дела';
    if (o.block) return b.title + ': ' + o.block;
    if (o.targets && !o.targets.some(t => t.id === target)) return 'Выберите, к кому';
    if (b.cost) money(s, -b.cost);
    const tk = id === 'delay' && s.tickets.find(x => x.id === target), pay0 = tk ? tk.pay : 0;
    const text = b.run(s, target);
    s.boss = { id, target: target || null, title: b.title };
    talkStart(s, id, target, pay0);
    if (id === 'ride') diagStart(s, s.staff.find(p => p.id === target));
    note(s, 'Личное дело: ' + text);
    return null;
  }

  // ---------- Диагностика: в поездке с мастером начальник сам ищет виновный узел в одной заявке ----------
  // Узлы стоят цепочкой, виноват один. Замер после узла говорит, дошло ли до этой точки: дошло — виновный дальше, нет — он здесь или раньше.
  // Время ограничено, поэтому важно, где мерить. Случай берётся от номера заявки и дня, а не из rnd(s): ход партии мини-игра не сдвигает.
  const DIAG = { OK: 0.30, WORK: 0.75, TIME: { 5: 25, 6: 25, 7: 25, 8: 30 } };
  // ok / bad — что показывает замер; узлы: [название, минут на замер]
  const CHAINS = {
    jam: { ok: 'карта дошла', bad: 'карта не дошла', n: [['Прорезь', 5], ['Шторка', 5], ['Входные ролики', 10], ['Ремень', 15], ['Датчик карты', 10], ['Мотор', 15], ['Лоток изъятых карт', 10]] },
    reader: { ok: 'сигнал есть', bad: 'сигнала нет', n: [['Головка чтения', 5], ['Усилитель', 15], ['Плата ридера', 10], ['Шлейф', 10], ['Контроллер', 15], ['Порт компьютера', 5], ['Драйвер', 10]] },
    dispenser: { ok: 'купюра дошла', bad: 'купюра не дошла', n: [['Кассета', 5], ['Захват', 10], ['Входные ролики', 10], ['Датчик сдвоенных купюр', 15], ['Лента', 15], ['Накопитель', 10], ['Выходные ролики', 10], ['Шторка выдачи', 5]] },
    paper: { ok: 'бумага дошла', bad: 'бумага не дошла', n: [['Рулон', 5], ['Датчик бумаги', 10], ['Валик', 10], ['Термоголовка', 15], ['Нож', 10], ['Направляющая', 10], ['Щель выдачи', 5]] },
    screen: { ok: 'картинка есть', bad: 'картинки нет', n: [['Видеовыход', 5], ['Разъём', 5], ['Шлейф', 10], ['Плата экрана', 15], ['Подсветка', 10], ['Матрица', 15], ['Сенсорный слой', 10]] },
    boot: { ok: 'этап проходит', bad: 'тут уже висит', n: [['Блок питания', 5], ['Прошивка платы', 10], ['Диск', 10], ['Система', 15], ['Драйверы', 15], ['Служба устройств', 10], ['Программа банкомата', 10], ['Связь с банком', 5]] },
    clean: { ok: 'данные чистые', bad: 'данные утекли', n: [['Накладка прорези', 5], ['Ридер', 10], ['Шлейф ридера', 15], ['Плата ридера', 15], ['Кабель к компьютеру', 10], ['Порт', 5], ['Программа', 15], ['Роутер', 10]] },
    power: { ok: 'ток есть', bad: 'тока нет', n: [['Розетка', 5], ['Блок питания', 5], ['Кабель', 10], ['Разъём', 10], ['Предохранитель', 15], ['Кнопка включения', 10], ['Плата питания', 15]] },
    pin: { ok: 'нажатие видно', bad: 'нажатия нет', n: [['Клавиши', 5], ['Мембрана', 10], ['Шлейф', 15], ['Плата PIN-пада', 15], ['Кабель', 5], ['Порт терминала', 10], ['Программа', 10]] },
    link: { ok: 'запрос прошёл', bad: 'запрос пропал', n: [['Терминал', 5], ['Кабель', 5], ['Сетевая розетка', 10], ['Коммутатор', 15], ['Роутер', 10], ['Модем', 10], ['Шлюз банка', 15]] },
    setup: { ok: 'шаг проходит', bad: 'тут уже ошибка', n: [['Адрес в сети', 5], ['Ключи банка', 15], ['Профиль магазина', 10], ['Список товаров', 10], ['Налоги', 15], ['Печать чека', 5], ['Связь с банком', 10], ['Возврат', 10]] },
    pcboot: { ok: 'этап проходит', bad: 'тут уже висит', n: [['Плата компьютера', 10], ['Память', 5], ['Накопитель', 10], ['Загрузчик', 5], ['Система', 15], ['Драйверы', 10], ['Защита от вирусов', 15], ['Рабочая программа', 10]] },
    input: { ok: 'нажатие видно', bad: 'нажатия нет', n: [['Клавиши', 5], ['Кабель', 5], ['Разветвитель', 10], ['Порт', 10], ['Драйвер', 15], ['Рабочая программа', 10]] },
    feed: { ok: 'лист дошёл', bad: 'лист не дошёл', n: [['Лоток', 5], ['Ролик захвата', 10], ['Датчик листа', 10], ['Барабан', 15], ['Печка', 15], ['Выходные ролики', 10], ['Крышка', 5]] },
    seat: { ok: 'шаг проходит', bad: 'тут уже ошибка', n: [['Питание', 5], ['Сеть', 10], ['Учётная запись', 5], ['Права доступа', 15], ['Рабочая программа', 15], ['Принтер', 10], ['Сканер', 10]] },
    qlink: { ok: 'вызов прошёл', bad: 'вызов пропал', n: [['Кнопка вызова', 5], ['Компьютер окна', 10], ['Сетевая розетка', 5], ['Коммутатор', 15], ['Сервер очереди', 15], ['Табло', 10]] },
    medrec: { ok: 'карта открылась', bad: 'карта не открылась', n: [['Учётная запись', 5], ['Права доступа', 10], ['Рабочая программа', 10], ['Сетевая розетка', 5], ['Коммутатор', 15], ['Сервер карт', 15], ['Архив', 10]] },
    medkiosk: { ok: 'запись прошла', bad: 'запись пропала', n: [['Сенсорный слой', 5], ['Считыватель карты', 10], ['Программа записи', 15], ['Сеть', 5], ['Расписание врачей', 10], ['Сервер очереди', 15], ['Печать талона', 5]] },
    voice: { ok: 'звук есть', bad: 'звука нет', n: [['Запись голоса', 5], ['Сервер очереди', 15], ['Усилитель', 10], ['Кабель', 10], ['Колонка', 5]] },
    qset: { ok: 'шаг проходит', bad: 'тут уже ошибка', n: [['Список окон', 5], ['Виды услуг', 10], ['Номера талонов', 10], ['Приоритеты', 15], ['Киоск', 10], ['Табло', 10], ['Голос', 5]] },
  };
  const CHAIN_OF = { jam: 'jam', reader: 'reader', dispenser: 'dispenser', printer: 'paper', crack: 'screen', bug: 'boot', skimmer: 'clean', plug: 'power', pinpad: 'pin', signal: 'link', gear: 'setup' };
  // Самая трудная заявка из тех, что мастер успеет закончить сегодня.
  function diagTicket(s, p) {
    let h = dayHours(s, p), best = null, first = null;
    for (const id of p.queue) {
      const t = s.tickets.find(x => x.id === id);
      if (!t || (t.part && t.left == null && s.parts[t.part] < 1)) continue;
      if (!first) first = t;
      h -= t.left == null ? jobHours(s, p, t) : t.left;
      if (h < 0) break;
      if (!best || chance(p, t) < chance(p, best)) best = t;
    }
    return best || first;
  }
  function diagStart(s, p) {
    const t = diagTicket(s, p);
    if (!t) return;
    let z = (t.id * 7919 + s.day * 104729 + 12345) >>> 0;
    const R = () => { z = (z + 0x6D2B79F5) >>> 0; let x = Math.imul(z ^ (z >>> 15), 1 | z); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
    const f = FAULTS.find(x => x.dev === t.dev && x.name === t.fault), kind = (f && (f.chain || CHAIN_OF[f.ic])) || (t.dev === 'ATM' ? 'dispenser' : 'link');
    const nodes = CHAINS[kind].n.map((x, i) => i), n = Math.min(nodes.length, 4 + clamp(t.diff, 1, 4));
    while (nodes.length > n) nodes.splice(Math.floor(R() * nodes.length), 1);
    const bad = Math.floor(R() * n), trust = Math.round(clamp(55 + p[t.skill] * 0.35, 55, 90)), hint = [];
    if (R() * 100 < trust) hint.push(bad);
    while (hint.length < (n > 6 ? 3 : 2)) { const i = Math.floor(R() * n); if (i !== bad && !hint.includes(i)) hint.push(i); }
    s.boss.diag = { tid: t.id, kind, nodes, bad, hint: hint.sort((a, b) => a - b), trust, left: DIAG.TIME[n], lo: 0, hi: n - 1, seen: {} };
  }
  const diagLive = s => { const d = s.boss && s.boss.diag, t = d && s.tickets.find(x => x.id === d.tid); return t && t.tech === s.boss.target ? { d, t, p: s.staff.find(x => x.id === t.tech) } : null; };
  // Всё для экрана; виновный узел виден только после диагноза.
  function diagView(s) {
    const L = diagLive(s);
    if (!L || !L.p) return null;
    const { d, t, p } = L, C = CHAINS[d.kind], at = k => Math.round(chance(p, Object.assign({}, t, { diag: k })) * 100);
    return { ticket: t, tech: p, ok: C.ok, no: C.bad, quick: t.left == null, left: d.left, trust: d.trust, done: d.done || 0, pick: d.pick, bad: d.done ? d.bad : null, pct: { ok: at(1), bad: at(-1), skip: at(0) }, sure: d.lo === d.hi,
      nodes: d.nodes.map((k, i) => ({ name: C.n[k][0], min: C.n[k][1], hint: d.hint.includes(i), out: i < d.lo || i > d.hi, seen: i in d.seen ? (d.seen[i] ? 1 : -1) : 0, say: i in d.seen ? (d.seen[i] ? C.ok : C.bad) : '',
        can: !d.done && !(i in d.seen) && i >= d.lo && i < d.hi && C.n[k][1] <= d.left })) };
  }
  function diagProbe(s, i) {
    const v = diagView(s);
    if (!v || v.done) return 'Диагностика уже закончена';
    if (!v.nodes[i]) return 'Сначала выберите узел';
    if (!v.nodes[i].can) return v.nodes[i].min > v.left ? 'На этот замер не хватает времени' : 'Этот замер ничего нового не скажет';
    const d = s.boss.diag, good = i < d.bad;
    d.left -= v.nodes[i].min; d.seen[i] = good;
    if (good) d.lo = i + 1; else d.hi = i;
    return null;
  }
  function diagName(s, i) {
    const L = diagLive(s);
    if (!L || L.d.done) return 'Диагностика уже закончена';
    if (L.d.nodes[i] === undefined) return 'Сначала выберите узел';
    if (i < L.d.lo || i > L.d.hi) return 'Замеры показали: этот узел исправен';
    L.d.pick = i; L.d.done = L.t.diag = i === L.d.bad ? 1 : -1;
    if (L.d.done > 0) s.stats.diag = (s.stats.diag || 0) + 1;
    return null;
  }

  // ---------- Разговор: торг за отсрочку, визит к клиенту, беседа с мастером ----------
  // Условия личного дела уже действуют; разговором их можно улучшить или испортить. Три реплики из шести.
  // Ответ = характер собеседника (постоянный, запоминается в s.know) + его сегодняшнее дело. Оба слышны в первых словах.
  const TALK = {
    TURNS: 3, GOOD: 2, GREAT: 4,
    DELAY: { good: 0.05, days: 1, bad: -6 }, VISIT: { good: 5, great: 10, bad: -5 }, SOUL: { good: 5, great: 10, bad: -6 },
    client: {
      args: {
        plan: { ic: 'clock', name: 'Назвать точный день и час', good: 'Вот это разговор. Записываю.', mid: 'Час так час, посмотрим.', bad: 'Опять графики. Я же не о том!' },
        honest: { ic: 'person', name: 'Признаться: рук не хватает', good: 'Спасибо, что без уловок. Бывает.', mid: 'Понятно. У всех так.', bad: 'А мне-то что с того?' },
        past: { ic: 'list', name: 'Напомнить о сделанном', good: 'Что верно, то верно: работаете вы честно.', mid: 'Было дело, да.', bad: 'Вчерашним ремонтом сегодняшний не починишь.' },
        gift: { ic: 'wrench', name: 'Пообещать лишний осмотр', good: 'Бесплатно? Тогда другое дело!', mid: 'Ну, лишним не будет.', bad: 'Не надо меня задабривать.' },
        joke: { ic: 'heart', name: 'Пошутить, спросить о делах', good: 'Ха! Умеете поднять настроение.', mid: 'Да ничего, работаем.', bad: 'Мне сейчас не до шуток.' },
        listen: { ic: 'info', name: 'Выслушать до конца', good: 'Хоть кто-то дослушал! Полегчало.', mid: 'Ну вот, собственно, и всё.', bad: 'Что вы молчите? Время идёт!' },
      },
      types: {
        busy: { name: 'вечно спешит', v: { plan: 2, honest: 1, joke: -1, listen: -1 }, cue: ['Так, быстро: что у вас?', 'У меня две минуты. Говорите.'] },
        thrift: { name: 'считает каждый доллар', v: { plan: 1, honest: -1, gift: 2 }, cue: ['И во сколько мне это обойдётся?', 'Я ведь каждый цент записываю.'] },
        warm: { name: 'душа нараспашку', v: { plan: -1, honest: 2, joke: 1, listen: 1 }, cue: ['О, какие люди! Заходите, кофе горячий.', 'Вот кому тут всегда рады!'] },
        strict: { name: 'любит порядок', v: { plan: 1, honest: -1, past: 2, joke: -1, listen: 1 }, cue: ['Добрый день. У меня всё записано по пунктам.', 'Давайте по порядку. Пункт первый.'] },
      },
      days: {
        rush: { v: { plan: 1, joke: -1, listen: -1 }, cue: ['Тут очередь до дверей.', 'Сегодня как назло толпа.'] },
        good: { v: { joke: 1, past: 1 }, cue: ['А неделя, между прочим, отличная!', 'Вчера была лучшая выручка за месяц.'] },
        upset: { v: { listen: 2, past: -1, gift: -1 }, cue: ['Вы не представляете, что тут утром творилось…', 'День с самого утра наперекосяк, сил нет.'] },
        bills: { v: { gift: 1, honest: -1 }, cue: ['Ещё и счёт за свет пришёл, видели бы вы его.', 'Аренду опять подняли.'] },
      },
    },
    tech: {
      args: {
        praise: { ic: 'medal', name: 'Похвалить за работу', good: 'Приятно, что это видно.', mid: 'Да ладно, работа как работа.', bad: 'Не стоит. Похвалой делу не поможешь.' },
        ask: { ic: 'help', name: 'Спросить, что мешает', good: 'Раз уж спросили… Есть пара вещей.', mid: 'Да вроде всё терпимо.', bad: 'Допрос какой-то.' },
        plans: { ic: 'firm', name: 'Рассказать о планах фирмы', good: 'Вот это интересно. Я в деле!', mid: 'Поживём — увидим.', bad: 'Планы… А сейчас-то как жить?' },
        joke: { ic: 'heart', name: 'Пошутить', good: 'Ха-ха! Надо запомнить.', mid: 'Угу, смешно.', bad: 'Не смешно, если честно.' },
        teach: { ic: 'course', name: 'Разобрать трудный случай', good: 'А ведь точно! Так и надо было.', mid: 'Да, похожее уже попадалось.', bad: 'Давайте хоть за обедом не о работе.' },
        listen: { ic: 'info', name: 'Просто послушать', good: 'Спасибо. Надо было выговориться.', mid: 'Ну, как-то так.', bad: 'Что-то неловко молчим.' },
      },
      types: {
        proud: { name: 'гордится своей работой', v: { praise: 2, plans: 1, teach: -1 }, cue: ['Видели, как стоит тот банкомат? Как часы!', 'После меня переделывать не приходится.'] },
        quiet: { name: 'не любит лишних слов', v: { listen: 2, ask: 1, joke: -1, praise: -1 }, cue: ['Ага. Привет.', 'Ну… обед так обед.'] },
        curious: { name: 'хочет во всём разобраться', v: { teach: 2, plans: 1, listen: -1 }, cue: ['А вы знаете, как устроен новый картридер?', 'Мне вот что непонятно в этих терминалах…'] },
        jolly: { name: 'с шуткой по жизни', v: { joke: 2, praise: 1, teach: -1 }, cue: ['Банкомат заходит в бар… Ладно, потом расскажу.', 'Обед от начальника? Кого увольняем?'] },
      },
      days: {
        tired: { v: { listen: 1, ask: 1, teach: -1, plans: -1 }, cue: ['Извините, зеваю: неделя была длинная.', 'Ноги гудят, сил нет.'] },
        sad: { v: { ask: 1, praise: 1, plans: -1, joke: -1 }, cue: ['Честно? Радости в последнее время мало.', 'Что-то руки опускаются.'] },
        fine: { v: { joke: 1, plans: 1 }, cue: ['А вообще всё неплохо.', 'Погода сегодня хорошая!'] },
      },
    },
  };
  const hash = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); return (h ^ (h >>> 13)) >>> 0; };
  const knowOf = (s, key) => { const k = (s.know || {})[key]; return k && k.k ? TALK[key[0] === '#' ? 'tech' : 'client'].types[k.t].name : null; };
  function talkStart(s, id, target, pay0) {
    if (id !== 'delay' && id !== 'visit' && id !== 'talk') return;
    const kind = id === 'talk' ? 'tech' : 'client', K = TALK[kind];
    const t = id === 'delay' ? s.tickets.find(x => x.id === target) : null, key = id === 'talk' ? '#' + target : t ? t.client : CLIENTS[target].name;
    if (!s.know) s.know = {};
    const h = hash(key + '|' + s.day + '|' + s.nextId), T = Object.keys(K.types);
    const k = s.know[key] || (s.know[key] = { t: T[h % T.length], k: 0 });
    const p = id === 'talk' && s.staff.find(x => x.id === target), D = Object.keys(K.days);
    const day = p ? (p.morale < 50 ? 'sad' : p.fatigue >= 30 ? 'tired' : 'fine') : D[(h >>> 8) % D.length];
    s.boss.talk = { id, kind, key, tid: t ? t.id : 0, pid: p ? p.id : 0, pay0: pay0 || 0, day, cue: h >>> 16 & 3, known: !!k.k, said: [] };
  }
  const talkScore = d => d.said.reduce((a, x) => a + x.v, 0);
  const talkTier = n => n >= TALK.GREAT ? 'great' : n >= TALK.GOOD ? 'good' : n < 0 ? 'bad' : 'base';
  // Что даст разговор при таком исходе — словами, для экрана.
  function talkGain(d, tier) {
    if (d.id === 'delay') { const t = pay => '$' + Math.round(pay); return { great: 'полная цена ' + t(d.pay0) + ' и ещё день сверху', good: t(d.pay0 * (1 - TALK.DELAY.good)) + ' вместо ' + t(d.pay0 * 0.85), base: 'как договорились: день за −15%', bad: 'отсрочка остаётся, но доверие ' + TALK.DELAY.bad }[tier].replace('-', '−'); }
    if (d.id === 'visit') return { great: 'ещё +' + TALK.VISIT.great + ' доверия', good: 'ещё +' + TALK.VISIT.good + ' доверия', base: 'без добавки', bad: 'доверие −' + -TALK.VISIT.bad }[tier];
    return { great: 'ещё настрой +' + TALK.SOUL.great + ' и усталость −' + TALK.SOUL.great, good: 'ещё настрой +' + TALK.SOUL.good + ' и усталость −' + TALK.SOUL.good, base: 'без добавки', bad: 'настрой −' + -TALK.SOUL.bad }[tier];
  }
  const talkLive = s => { const d = s.boss && s.boss.talk; return d && (!d.tid || s.tickets.some(t => t.id === d.tid)) && (!d.pid || s.staff.some(p => p.id === d.pid)) ? d : null; };
  function talkView(s) {
    const d = talkLive(s);
    if (!d) return null;
    const K = TALK[d.kind], k = s.know[d.key], T = K.types[k.t], n = talkScore(d), c = CLIENTS.find(x => x.name === d.key), tier = talkTier(n);
    return { id: d.id, tech: d.pid ? s.staff.find(p => p.id === d.pid) : null, client: c ? c.name : null, art: c ? 'cl_' + c.kind : null, cue: T.cue[d.cue & 1] + ' ' + K.days[d.day].cue[d.cue >> 1],
      type: d.known || d.done ? T.name : null, fresh: !d.known, done: !!d.done, score: n, tier, turns: TALK.TURNS - d.said.length, gain: talkGain(d, tier), gains: { good: talkGain(d, 'good'), great: talkGain(d, 'great') },
      said: d.said.map(x => ({ name: K.args[x.a].name, v: x.v, text: K.args[x.a][x.v > 0 ? 'good' : x.v < 0 ? 'bad' : 'mid'] })),
      args: d.done ? [] : Object.keys(K.args).filter(a => !d.said.some(x => x.a === a)).map(a => ({ id: a, ic: K.args[a].ic, name: K.args[a].name })) };
  }
  function talkSay(s, a) {
    const d = talkLive(s);
    if (!d || d.done) return 'Разговор уже закончен';
    const K = TALK[d.kind];
    if (!K.args[a] || d.said.some(x => x.a === a)) return 'Об этом уже говорили';
    d.said.push({ a, v: clamp((K.types[s.know[d.key].t].v[a] || 0) + (K.days[d.day].v[a] || 0), -2, 2) });
    return d.said.length >= TALK.TURNS ? talkEnd(s) : null;
  }
  function talkEnd(s) {
    const d = talkLive(s);
    if (!d || d.done) return 'Разговор уже закончен';
    if (!d.said.length) return 'Сначала скажите что-нибудь';
    d.done = true; s.know[d.key].k = 1;
    const tier = talkTier(talkScore(d));
    if (d.id === 'delay') {
      const t = s.tickets.find(x => x.id === d.tid);
      if (tier === 'great') { t.pay = d.pay0; t.due += TALK.DELAY.days; } else if (tier === 'good') t.pay = Math.round(d.pay0 * (1 - TALK.DELAY.good)); else if (tier === 'bad') trustAdd(s, d.key, TALK.DELAY.bad);
    } else if (d.id === 'visit') { if (tier !== 'base') trustAdd(s, d.key, TALK.VISIT[tier]); }
    else if (tier !== 'base') { const p = s.staff.find(x => x.id === d.pid), v = TALK.SOUL[tier]; p.morale = clamp(p.morale + v, 0, 100); if (v > 0) p.fatigue = clamp(p.fatigue - v, 0, 100); }
    const who = d.pid ? s.staff.find(p => p.id === d.pid).name : d.key;
    note(s, 'Разговор (' + who + '): ' + talkGain(d, tier) + '.', tier === 'bad' ? 'bad' : tier === 'base' ? undefined : 'good');
    return null;
  }

  // Свободные руки при посильных заявках: о чём стоит спросить перед стартом дня.
  function idleWarning(s) {
    const techs = [], tickets = new Set();
    for (const p of s.staff) {
      if (!canGo(p) || queuedHours(s, p) > DAY_HOURS / 2) continue;
      const can = s.tickets.filter(t => !t.tech && !(t.part && partFree(s, t.part) < 1) && !(t.cert && !p.cert) && chance(p, t) >= 0.45 && queuedHours(s, p) + jobHours(s, p, t) <= DAY_HOURS + 1);
      if (can.length) { techs.push(p.id); can.forEach(t => tickets.add(t.id)); }
    }
    return techs.length ? { techs, tickets: [...tickets] } : null;
  }

  // Утренняя сводка: новости ночи и всё, что просит внимания. Каждая строка знает, куда вести.
  function morning(s) {
    const out = [], R = s.report;
    if (R && R.day === s.day - 1) {
      if (R.parts > 0) out.push({ k: 'parts', ic: 'box', text: 'Приехали детали: ' + R.parts, tab: 'store' });
    }
    const wx = wxInfo(s);
    if ((s.day - 1) % RULES.SEASON_DAYS === 0 && s.day > 1) out.push({ k: 'wx', ic: 'cal', text: 'Новый сезон — ' + wx.seasonName.toLowerCase() + '. Бывает ' + wx.badName + ': дорога ' + wx.badHow, tab: 'wx' });
    if (wx.how) out.push({ k: 'wx', ic: wx.nowIc, text: 'Сегодня ' + wx.nowName + ': дорога ' + wx.how, tab: 'wx', bad: false });
    if (wx.nextHow) out.push({ k: 'wx', ic: wx.nextIc, text: 'Прогноз на завтра: ' + wx.nextName + (wx.far ? '. Дальних заявок: ' + wx.far : ''), tab: 'wx' });
    { const R = s.report; if (R && R.day === s.day - 1 && R.restock && (R.restock.length || R.restockShort)) out.push({ k: 'restock', ic: 'box', text: (R.restock.length ? 'Склад дозаказал сам: ' + R.restock.map(x => lowName(x.part) + ' ×' + x.n).join(', ') + ' — $' + R.restock.reduce((a, x) => a + x.cost, 0) : 'Склад не дозаказал') + (R.restockShort ? '. На весь запас не хватило денег' : ''), tab: 'store', bad: R.restockShort }); }
    if (s.day % 5 === 0) { const c = cashInfo(s); out.push({ k: 'payday', ic: 'cal', text: 'Пятница: вечером уйдёт $' + c.costs + (c.enough ? '' : ' — не хватает'), tab: 'cash', bad: !c.enough }); }
    // Утром план ещё не роздан, поэтому однотипное сводится в одну строку: сроки, нерозданное, детали.
    const P = problems(s), hot = s.tickets.filter(t => t.due <= s.day), free = s.tickets.filter(t => !t.tech).length;
    if (hot.length) { const hf = hot.filter(t => !t.tech).length; out.push({ k: 'due', ic: 'fire', text: 'Срок сегодня: ' + hot.length + (hf ? ', без мастера ' + hf : ', все розданы'), tab: 'tickets', bad: hf > 0 }); }
    const fresh = R && R.day === s.day - 1 && R.fresh > 0 ? R.fresh : 0;   // новые и нерозданные — одной строкой: утром это одно и то же дело
    if (free) out.push({ k: 'nobody', ic: 'ticket', text: (fresh ? 'Заявки: новых ' + fresh + ', не роздано ' : 'Не роздано заявок: ') + free + ' из ' + s.tickets.length, tab: 'tickets' });
    else if (fresh) out.push({ k: 'fresh', ic: 'ticket', text: 'Новых заявок: ' + fresh + ', все розданы', tab: 'tickets' });
    const parts = P.filter(p => p.k === 'part');
    if (parts.length) out.push({ k: 'part', ic: 'box', text: 'Не хватает деталей: ' + parts.map(p => lowName(p.part)).join(', '), tab: 'store', bad: parts.some(p => p.bad) });
    for (const p of P) if (!['due', 'nobody', 'part', 'idle', 'wx'].includes(p.k)) out.push(p);
    const gv = goalView(s);
    if (gv.offer) out.push({ k: 'goal', ic: 'medal', text: 'Цель на месяц: выбрать одну из трёх', tab: 'goal' });
    else if (gv.goal) out.push({ k: 'goal', ic: 'medal', text: 'Цель месяца: ' + (gv.goal.money ? '$' + gv.goal.n + ' из $' + gv.goal.need : gv.goal.n + ' из ' + gv.goal.need) + ', осталось ' + gv.goal.left + ' дн.', tab: 'goal' });
    // поздняя игра: по понедельникам и когда вершина близко — какая из трёх дорог ближе всего
    if (s.stars) { const sv = starView(s), next = sv.list.filter(x => !x.day).sort((a, b) => b.pct - a.pct)[0];
      if (next && (s.day % 5 === 1 || next.pct >= 80)) out.push({ k: 'star', ic: 'medal', tab: 'firm', text: (sv.got ? 'До легенды Огайо: вершина' : 'Ближе всех вершина') + ' «' + next.name + '» — ' + next.pct + '%' + (sv.repOk ? '' : '. Репутация ' + sv.rep + ', нужна ' + sv.repNeed) }); }
    const pv = projView(s);
    if (pv.offer) out.push({ k: 'proj', ic: 'wrench', text: 'Предлагают большой заказ на ' + pv.offer.hours + ' ч за $' + pv.offer.pay + ' — ответить за ' + pv.offer.wait + ' дн.', tab: 'proj' });
    else if (pv.project && pv.ok) out.push({ k: 'proj', ic: 'wrench', text: 'Большой заказ: осталось ' + pv.left + ' ч, ' + pv.daysLeft + ' дн. — успеваете', tab: 'proj' });
    { const hv = hotView(s), d = hv.wait === 1 ? 'завтра' : 'через ' + hv.wait + ' дн.';
      if (hv.came) out.push({ k: 'hot', ic: 'fire', text: hv.title + ': сделано ' + hv.ok + ' из ' + hv.n + (hv.free ? ', не роздано ' + hv.free : '') + (hv.last > 0 ? '. Половина — до вечера' : '. Срок — сегодня'), tab: 'hot', bad: hv.free > 0 });
      else if (hv.take) out.push({ k: 'hot', ic: 'fire', text: hv.title + ' ' + d + ': ' + (hv.miss ? 'не хватает деталей: ' + hv.miss : 'детали готовы'), tab: 'hot', bad: hv.miss > 0 && hv.wait === 1 });
      else if (hv.id) out.push({ k: 'hot', ic: 'fire', text: hv.title + ' ' + d + ': взять дежурство?', tab: 'hot' }); }
    if (s.report && s.report.planOff && s.report.day === s.day - 1) out.push({ k: 'plan', ic: 'rest', text: 'По графику отдыхают: ' + s.report.planOff.join(', '), tab: 'plan' });
    { const v = taleView(s); if (v) out.push({ k: 'tale', ic: 'heart', text: v.name + ' хочет поговорить: «' + v.title + '»' + (v.left <= 1 ? '. Сегодня последний день' : ''), tab: 'tale' }); }
    { const x = s.report && s.report.day === s.day - 1 && s.report.night;
      if (x) out.push({ k: 'night', ic: 'moon', tab: 'night', bad: x.res === 'part' || x.res === 'fail', text: 'Ночь, ' + x.tech + ': ' + ({ calm: 'звонков не было', ok: x.client + ', +$' + x.pay, fail: x.client + ', починить не вышло', part: x.client + ', не было детали', off: 'дежурства не было, мастер ' + x.why })[x.res] }); }
    { const c = cupView(s), who = c.tech ? c.tech.name : '';
      if (c.st === 'offer') out.push({ k: 'cup', ic: 'medal', text: 'Чемпионат мастеров в субботу: кого отправим?', tab: 'cup' });
      else if (c.st === 'prep' && who) out.push({ k: 'cup', ic: 'medal', text: 'Чемпионат мастеров: ' + who + ', ' + (c.left === 1 ? 'последний день подготовки' : 'на подготовку дней: ' + c.left) + (c.fatigue >= 50 ? '. Усталость ' + c.fatigue + '%, дайте выходной' : ''), tab: 'cup', bad: c.fatigue >= 50 && c.left <= 2 });
      else if (c.st === 'live' && who) out.push({ k: 'cup', ic: 'medal', text: 'Чемпионат мастеров: ' + who + ' ждёт вашей команды', tab: 'cup' }); }
    { const lv = leadView(s); if (lv.offer) out.push({ k: 'lead', ic: 'heart', text: 'Новый клиент: ' + lv.offer.name + ' просит взять его — ответить за ' + lv.offer.wait + ' дн.', tab: 'lead' }); }
    { const rv = rivalView(s); if (rv.active) out.push({ k: 'rival', ic: 'rival', text: '«' + rv.name + '» в районе ' + rv.zoneName + ', ещё ' + rv.left + ' дн.: ' + (rv.def ? rv.defTitle.toLowerCase() : 'ответ не выбран'), tab: 'rival', bad: !rv.def }); }
    if (!s.branch && s.branchTold && s.day - s.branchTold < 3) out.push({ k: 'branch', ic: 'firm', text: 'Можно открыть мастерскую в Акроне: $' + BRANCH.cost, tab: 'branch' });
    if (!s.desk && s.deskTold && s.day - s.deskTold < 3 && !deskBlock(s)) out.push({ k: 'desk', ic: 'pc', text: 'Можно открыть направление «' + DESK.name + '»: $' + DESK.cost, tab: 'desk' });
    if (s.branch) { const bv = branchView(s); if (!bv.people.length) out.push({ k: 'branch', ic: 'firm', text: 'В мастерской в Акроне никого нет' + (bv.tickets ? ', а заявок там ' + bv.tickets : ''), tab: 'branch' }); }
    // Просрочки идут подряд, а заявок больше, чем выездные успевают: прямо сказать, что нужен ещё человек.
    { const lateN = (s.lateLog || []).reduce((x, y) => x + y, 0), crew = s.staff.filter(p => p.van).length, cap = crew * 3;
      if (lateN >= 2 && s.tickets.length > cap && !s.staff.some(p => !p.van)) {
        const full = s.staff.length >= seats(s), van = freeVans(s) > 0;
        out.push({ k: 'hands', ic: 'person', bad: true, tab: full ? 'firm' : 'staff', text: 'Рук не хватает: за три дня просрочено ' + lateN + ', открыто заявок ' + s.tickets.length + '. ' + (full ? 'Мест в офисе нет — нужен офис побольше' : van ? 'Наймите ещё мастера' : 'Наймите мастера и купите ему фургон') });
      } }
    for (const w of perkWaiting(s)) out.push({ k: 'perk', ic: 'medal', text: w.name + ': выбрать специализацию', tab: 'perk', tech: w.id });
    if (s.day % 5 === 1 && !s.bench && s.day >= BENCH.FROM) out.push({ k: 'lots', ic: 'wrench', text: s.stats.bench ? 'Новые лоты для верстака' : 'Для верстака есть сломанная техника: починить и продать', tab: 'bench' });
    if (!s.boss) out.push({ k: 'boss', ic: 'rep', text: 'Личное дело начальника не выбрано', tab: 'boss' });
    return out;
  }

  // Тихий день: всё, что поехало, сделано; ни просрочек, ни пятницы, ни новостей. Такой итог не стоит отдельного окна.
  function quietDay(s) {
    const R = s.report;
    if (!R || R.day !== s.day - 1 || s.over || s.event || R.won || R.pay) return false;
    return !R.late.length && !R.notes.length && R.trips.length > 0 && R.trips.every(t => (t.res === 'ok' || t.res === 'go') && !t.diag);
  }

  // Контракт в числах: сколько вызовов добавит и потянет ли их нынешняя команда.
  function contractInfo(s, c) {
    const calls = Math.round(c.calls * 5), now = demand(s) + s.contracts.reduce((a, id) => a + CONTRACTS.find(x => x.id === id).calls, 0);
    const crew = s.staff.filter(p => p.van).length, can = crew * 3;   // мастер закрывает около трёх заявок в день
    return { calls, share: 35, fine: RULES.FINE, rep: RULES.REP_LATE_CONTRACT, perDay: Math.round((now + c.calls) * 10) / 10, crew, can, tight: now + c.calls > can };
  }

  // ---------- Верстак: купить сломанный аппарат, найти и заменить неисправные узлы, продать ----------
  // Та же цепочка, что в диагностике, но виновных может быть несколько, подсказок мастера нет, а замена исправного узла — деньги на ветер.
  // Лоты недели зависят только от зерна партии и номера недели: rnd(s) не трогаем.
  const BENCH = {
    FROM: 6, MIN: 45, LAB_MIN: 60, SWAP: 10, LAB_PART: 0.65, UNTESTED: 0.3, REP: 1, GIFT: 12,
    KINDS: [
      { id: 'pos', dev: 'POS', name: 'Кассовый терминал', faults: [1, 1], n: 6, buy: [130, 210], sell: [490, 660], part: 8, chains: ['power', 'paper', 'pin', 'link'], text: 'Неисправность одна.' },
      { id: 'atm', dev: 'ATM', name: 'Банкомат', faults: [2, 2], n: 8, buy: [950, 1250], sell: [2050, 2500], part: 20, chains: ['jam', 'reader', 'dispenser', 'boot', 'screen'], text: 'Неисправностей две.', lab: true },
      { id: 'dark', dev: 'ATM', name: 'Банкомат без бумаг', faults: [1, 3], n: 8, buy: [480, 760], sell: [1500, 1950], part: 20, chains: ['jam', 'reader', 'dispenser', 'boot', 'screen'], text: 'Неисправностей от одной до трёх, продавец сам не знает.', lab: true },
      // Только с направлением «Рабочие места и очередь». Дописывать в конец: лот ищут по номеру.
      { id: 'pc', dev: 'PC', desk: true, name: 'Компьютер сотрудника', faults: [1, 2], n: 7, buy: [170, 250], sell: [650, 850], part: 8, chains: ['pcboot', 'power', 'input'], text: 'Неисправностей одна или две.', froms: ['Стоял в кассе банка, пока не поставили новый', 'Двенадцать лет на почте, весь в наклейках', 'Списан из бухгалтерии вместе со стулом', 'Из регистратуры, пароль приклеен к крышке'] },
      { id: 'kiosk', dev: 'QUEUE', desk: true, name: 'Киоск очереди', faults: [1, 2], n: 7, buy: [560, 760], sell: [1450, 1800], part: 16, chains: ['paper', 'screen', 'power'], text: 'Неисправностей одна или две.', lab: true, signs: { paper: 'талон не выходит' }, froms: ['Из отделения, которое переехало', 'Стоял на почте, выдавал всем талон А001', 'Списан после ремонта в банке', 'Из зала, где теперь пекарня'] },
    ],
    FROMS: ['Стоял в прачечной, пока её не закрыли', 'Десять лет в придорожной закусочной', 'Списан из гостиницы у озера', 'Пережил потоп в подвале магазина', 'Из боулинга, внутри нашли жетон', 'Забрали из закрытого кинотеатра', 'Пылился на складе с прошлого века', 'Из аптеки, где делали ремонт'],
    SIGNS: { power: 'не включается', paper: 'чек не выходит', pin: 'не видит нажатий', link: 'нет связи с банком', jam: 'не берёт карту', reader: 'не читает карту', dispenser: 'не выдаёт купюры', boot: 'не загружается', screen: 'тёмный экран', pcboot: 'не загружается', input: 'не видит клавиш' },
  };
  const weekOf = s => Math.ceil(s.day / 5);
  const benchSign = (K, kind) => (K.signs || {})[kind] || BENCH.SIGNS[kind];
  function benchLots(s) {
    if (s.day < BENCH.FROM) return [];
    return BENCH.KINDS.filter(K => !K.desk || deskStory(s)).map(K => {
      const i = BENCH.KINDS.indexOf(K), F = K.froms || BENCH.FROMS;
      let z = hash(s.lots + ':' + s.company + ':' + weekOf(s) + ':' + K.id);
      const R = () => { z = (z + 0x6D2B79F5) >>> 0; let x = Math.imul(z ^ (z >>> 15), 1 | z); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
      const span = ([a, b]) => Math.round((a + R() * (b - a)) / 10) * 10, pick = a => a[Math.floor(R() * a.length)];
      const kind = pick(K.chains), nodes = CHAINS[kind].n.map((x, j) => j), buy = span(K.buy), price = span(K.sell);
      while (nodes.length > K.n) nodes.splice(Math.floor(R() * nodes.length), 1);
      const want = K.faults[0] + Math.floor(R() * (K.faults[1] - K.faults[0] + 1)), bad = [];
      while (bad.length < want) { const j = Math.floor(R() * nodes.length); if (!bad.includes(j)) bad.push(j); }
      const ok = nodes.map((x, j) => j).filter(j => !bad.includes(j));
      return { i, id: K.id, kind, nodes, bad, fresh: pick(ok), buy, price, sign: benchSign(K, kind), from: F[(weekOf(s) * 3 + i) % F.length] };
    });
  }
  const benchBlock = (s, K) => K.lab && !s.upgrades.lab ? 'нужен ремонтный стенд' : s.bench ? 'верстак занят' : s.benchWeek === weekOf(s) ? 'на этой неделе уже покупали' : null;
  function benchBuy(s, i) {
    const l = benchLots(s)[i];
    if (!l) return 'Такого лота нет';
    const why = benchBlock(s, BENCH.KINDS[i]) || (s.cash < l.buy ? 'не хватает денег' : null);
    if (why) return why[0].toUpperCase() + why.slice(1);
    money(s, -l.buy, 'buy');
    s.benchWeek = weekOf(s);
    s.bench = { id: l.id, kind: l.kind, nodes: l.nodes, bad: l.bad, from: l.from, price: l.price, spent: l.buy, lo: 0, seen: {}, done: { [l.fresh]: 0 }, left: 0 };
    note(s, 'На верстаке: ' + BENCH.KINDS[i].name.toLowerCase() + ' за $' + l.buy + '.');
    return null;
  }
  const benchKind = b => BENCH.KINDS.find(k => k.id === b.id);
  const benchOpen = s => !!(s.bench && s.boss && s.boss.id === 'bench');
  const benchCost = (s, b, i) => Math.round(CHAINS[b.kind].n[b.nodes[i]][1] * benchKind(b).part * (s.upgrades.lab ? BENCH.LAB_PART : 1) / 5) * 5;
  const benchPoor = s => clientList(s).filter(c => !c.away && !c.loyal).sort((a, b) => a.t - b.t)[0] || null;
  // Всё для экрана. Сколько узлов ещё неисправно, экран не знает: только что показал последний замер.
  function benchView(s) {
    const b = s.bench;
    if (!b) return null;
    const C = CHAINS[b.kind], n = b.nodes.length, on = benchOpen(s), left = on ? b.left : 0, sure = b.lo >= n, no = Math.min(n, ...Object.keys(b.seen).filter(k => !b.seen[k]).map(Number)), poor = benchPoor(s);
    return { kind: benchKind(b), from: b.from, sign: benchSign(benchKind(b), b.kind), ok: C.ok, no: C.bad, on, left, sure, price: b.price, spent: b.spent, risk: Math.round(b.price * BENCH.UNTESTED), last: b.last || null, poor: poor && poor.name,
      nodes: b.nodes.map((k, i) => ({ name: C.n[k][0], min: C.n[k][1], cost: benchCost(s, b, i), swap: i in b.done ? b.done[i] : null, out: i < b.lo || i in b.done, hot: no < n && i >= b.lo && i <= no && !(i in b.done),
        seen: i in b.seen ? (b.seen[i] ? 1 : -1) : 0, say: i in b.seen ? (b.seen[i] ? C.ok : C.bad) : '',
        can: on && !(i in b.seen) && i >= b.lo && i < no && C.n[k][1] <= left, canSwap: on && i >= b.lo && !(i in b.done) && left >= BENCH.SWAP && s.cash >= benchCost(s, b, i) })) };
  }
  function benchProbe(s, i) {
    const v = benchView(s);
    if (!v) return 'На верстаке пусто';
    if (!v.on) return 'Сегодня вы не у верстака';
    if (!v.nodes[i]) return 'Сначала выберите узел';
    if (!v.nodes[i].can) return v.nodes[i].min > v.left ? 'На этот замер сегодня не хватает времени' : 'Этот замер ничего нового не скажет';
    const b = s.bench, good = !b.bad.some(x => x <= i);
    b.left -= v.nodes[i].min; b.last = null;
    if (good) { b.lo = i + 1; for (const k in b.seen) if (k < i) delete b.seen[k]; }
    b.seen[i] = good;
    return null;
  }
  function benchSwap(s, i) {
    const v = benchView(s);
    if (!v) return 'На верстаке пусто';
    if (!v.on) return 'Сегодня вы не у верстака';
    const x = v.nodes[i];
    if (!x) return 'Сначала выберите узел';
    if (!x.canSwap) return x.out ? 'Этот узел исправен' : v.left < BENCH.SWAP ? 'На замену нужно ' + BENCH.SWAP + ' минут' : 'Не хватает денег на узел';
    const b = s.bench, was = b.bad.includes(i);
    money(s, -x.cost, 'parts');
    b.left -= BENCH.SWAP; b.spent += x.cost; b.done[i] = was ? 1 : -1; b.last = i;
    if (was) { b.bad = b.bad.filter(y => y !== i); for (const k in b.seen) if (!b.seen[k]) delete b.seen[k]; }   // старые «не дошло» после ремонта ничего не значат
    return null;
  }
  // how: sell — продать, gift — отдать клиенту с самым низким доверием (только проверенный)
  function benchOut(s, how) {
    const b = s.bench;
    if (!b) return 'На верстаке пусто';
    const K = benchKind(b), sure = b.lo >= b.nodes.length, fine = !b.bad.length, name = K.name.toLowerCase();
    let res;
    if (how === 'gift') {
      const c = benchPoor(s);
      if (!sure) return 'Сначала проверьте аппарат до конца';
      if (!c) return 'Все клиенты и так довольны';
      trustAdd(s, c.name, BENCH.GIFT);
      res = { ok: true, gift: c.name, got: 0 };
    } else {
      const got = fine ? b.price : Math.round(b.price * BENCH.UNTESTED);
      money(s, got);
      if (!fine) s.rep = clamp(s.rep - BENCH.REP, 0, 100);
      res = { ok: fine, got };
    }
    res.net = res.got - b.spent; res.spent = b.spent; res.name = K.name; res.dev = K.dev; res.day = s.day; res.left = b.bad.map(i => CHAINS[b.kind].n[b.nodes[i]][0]);
    if (fine) s.stats.bench = (s.stats.bench || 0) + 1;
    s.bench = null; s.benchRes = res;
    note(s, res.gift ? 'Верстак: ' + name + ' отдан клиенту ' + res.gift + ', доверие +' + BENCH.GIFT + '.' : fine ? 'Верстак: ' + name + ' продан за $' + res.got + '.' : 'Верстак: ' + name + ' сломался у покупателя, вернули почти всё. Репутация −' + BENCH.REP + '.', fine ? 'good' : 'bad');
    return null;
  }

  // Перенос сохранений любой прошлой версии: недостающие поля получают значения по умолчанию. Незнакомое — null.
  function migrate(d) {
    if (!d || typeof d !== 'object' || !Array.isArray(d.staff) || !Array.isArray(d.tickets)) return null;
    if (d.v === VERSION) return d;
    if (!verNum(d.v) || verNum(d.v) > verNum(VERSION)) return null;
    const from = d.v;
    for (const t of d.tickets) if (!t.zone) t.zone = zoneOf(t);
    for (const p of d.staff.concat(d.market || [])) if (p.rest == null) p.rest = false;
    for (const k of ['event', 'report', 'tut', 'boss']) if (d[k] === undefined) d[k] = null;
    if (d.leads == null) d.leads = 0;
    if (!d.clients) d.clients = {};
    if (!Array.isArray(d.later)) d.later = [];
    if (!d.evlog) d.evlog = {};
    if (!d.min) d.min = {};
    if (!d.calm) d.calm = {};
    if (d.wx === undefined) { d.wx = 'clear'; d.wxNext = { f: 'clear', real: 'clear' }; }
    if (d.goal === undefined) Object.assign(d, { goal: null, goalOffer: null, goalNext: Math.max(RULES.GOAL_FROM, d.day + 1), goalsDone: 0 });
    if (d.project === undefined) Object.assign(d, { project: null, projOffer: null, projNext: Math.max(PROJ.FROM, d.day + 3) });
    if (d.rival === undefined) Object.assign(d, { rival: null, rivalNext: Math.max(RIVAL.FROM, d.day + 4) });
    if (!Array.isArray(d.joined)) Object.assign(d, { joined: [], leadOffer: null, leadNext: Math.max(LEAD.FROM, d.day + 2) });
    if (d.report && !d.report.why) Object.assign(d.report, { why: { ok: 0, fail: 0, late: 0 }, gas: 0, jobs: 0, fines: 0 });
    if (d.staff.every(p => p.van == null)) d.staff.forEach((p, i) => { p.van = i < d.vans; });
    for (const p of d.staff.concat(d.market || [])) if (p.van == null) p.van = false;
    if (d.branch === undefined) d.branch = null;
    if (d.desk === undefined) d.desk = null;
    for (const k in PARTS) if (d.parts[k] == null) d.parts[k] = 0;
    if (d.lots == null) d.lots = d.seed;
    if (!d.weekStats && d.stats) d.weekStats = { done: d.stats.done || 0, failed: d.stats.failed || 0, late: d.stats.late || 0 };   // недельный итог считает с этого места
    if (!Array.isArray(d.fleet)) { fleetSync(d); d.fleet.forEach((v, i) => { v.wear = Math.min(50, 20 + i * 8); }); }   // фургоны старых партий уже поездили
    if (from === '0.1' || from === '0.2') d.tutOffer = true;   // обучения в этих версиях не было
    if (!d.book) bookOld(d);
    d.v = VERSION;
    note(d, 'Партия перенесена из версии ' + from + ' в ' + VERSION + '.');
    return d;
  }

  // ---------- Летопись: что было за всю жизнь фирмы. Пишется вечером сравнением с прошлым вечером, партию не меняет и rnd(s) не трогает. ----------
  // s.book = { seen — что уже записано, w — недели [номер, деньги, репутация, доход, расход, сделано, сбоев, людей], e — события { d, ic, t, k, big }, ... }
  const BOOK = { MAX: 160, WEEKS: 520 };
  const bookSeen = s => ({ staff: s.staff.map(p => [p.id, p.name]), office: s.office, contracts: s.contracts.slice(), ups: Object.keys(s.upgrades), home: Object.keys(s.comfort || {}), vans: s.vans, branch: !!s.branch, desk: !!s.desk, med: !!(s.desk && s.desk.med), joined: (s.joined || []).slice(), goals: s.goalsDone || 0, loan: s.loan, neg: s.cash < 0 });
  function bookNew(s) { return { from: s.day, seen: bookSeen(s), w: [], e: [], hired: 0, left: 0, low: Math.round(s.cash), day: null, loyal: loyalCount(s) ? clientList(s).filter(c => c.loyal).map(c => c.name) : [], lost: [] }; }
  // Партия до 0.49: недели известны только по деньгам, из дней — награды, вершины и мастерская.
  function bookOld(s) {
    const b = s.book = bookNew(s), n = Math.floor((s.day - 1) / 5), H = s.history || [];
    H.forEach((c, i) => b.w.push([n - H.length + 1 + i, c, null, null, null, null, null, null]));
    const E = [];
    for (const a of AWARDS) if ((s.awards || {})[a.id]) E.push({ d: s.awards[a.id], ic: 'medal', t: 'Награда «' + a.name + '»', k: 'good' });
    for (const S of STARS) if ((s.stars || {})[S.id]) E.push({ d: s.stars[S.id], ic: 'medal', t: 'Взята вершина «' + S.name + '»', k: 'good', big: 1 });
    if (s.branch && s.branch.day) E.push({ d: s.branch.day, ic: 'firm', t: 'Открыта мастерская в Акроне', k: 'good', big: 1 });
    b.e = E.sort((x, y) => x.d - y.d);
  }
  function bookEvening(s, R) {
    if (!s.book) bookOld(s);
    const b = s.book, was = b.seen, now = bookSeen(s), D = R.day;
    const add = (ic, t, k, big) => { const e = { d: D, ic, t }; if (k) e.k = k; if (big) e.big = 1; b.e.push(e); };
    const fresh = (a, c) => a.filter(x => !c.includes(x));
    for (const [id, name] of now.staff) if (!was.staff.some(x => x[0] === id)) { b.hired++; add('person', 'В команде новое лицо: ' + name); }
    const quit = (R.pay && R.pay.quit) || [];
    for (const [id, name] of was.staff) if (!now.staff.some(x => x[0] === id)) { b.left++; add('person', name + (quit.includes(name) ? ': заявление на стол' : ': прощание с фирмой'), 'bad'); }
    if (now.office > was.office) add('firm', 'Переезд: ' + OFFICES[now.office].name, 'good', 1);
    for (const id of fresh(now.contracts, was.contracts)) add('ticket', 'Подписан контракт: ' + CONTRACTS.find(c => c.id === id).name, 'good', 1);
    for (const id of fresh(was.contracts, now.contracts)) add('ticket', 'Контракт закончился: ' + CONTRACTS.find(c => c.id === id).name, 'bad', 1);
    for (const k of fresh(now.ups, was.ups)) add('wrench', 'Появилось: ' + UPGRADES[k].name.replace(/^[А-ЯЁ](?=[а-яё])/, x => x.toLowerCase()), 'good');
    for (const k of fresh(now.home, was.home || [])) { const c = COMFORT.find(x => x.id === k); add(c.ic, k === 'cat' ? 'На базе поселился кот Вольт' : 'На базе новое: ' + c.name[0].toLowerCase() + c.name.slice(1), 'good'); }
    if (now.vans > was.vans) add('van', 'Фургонов стало ' + now.vans);
    if (now.branch !== was.branch) add('firm', now.branch ? 'Открыта мастерская в Акроне' : 'Мастерская в Акроне закрыта', now.branch ? 'good' : 'bad', 1);
    if (now.desk !== !!was.desk) add('pc', now.desk ? 'Открыто направление «' + DESK.name + '»' : 'Направление «' + DESK.name + '» свёрнуто', now.desk ? 'good' : 'bad', 1);
    if (now.med && !was.med) add('med', 'Нас позвали поликлиники и больница', 'good', 1);
    for (const n of fresh(now.joined, was.joined)) add('ticket', 'Новый клиент: ' + n, 'good');
    if (now.goals > was.goals) add('medal', 'Выполнена цель месяца', 'good');
    if (now.loan > was.loan) add('money', 'Взят кредит, долг банку $' + now.loan, 'bad');
    else if (was.loan > 0 && !now.loan) add('money', 'Долг банку закрыт', 'good');
    if (now.neg && !was.neg) add('money', 'Счёт ушёл в минус: −$' + Math.abs(Math.round(s.cash)), 'bad', 1);
    if (R.projEnd) add('wrench', 'Большой заказ ' + (R.projEnd.ok ? 'сдан: ' : 'сорван: ') + R.projEnd.client, R.projEnd.ok ? 'good' : 'bad', 1);
    if (R.hotEnd) add('fire', R.hotEnd.title + ': ' + R.hotEnd.ok + ' из ' + R.hotEnd.n, R.hotEnd.good ? 'good' : R.hotEnd.bad ? 'bad' : '', 1);
    for (const x of s.tales || []) if (x.good && !x.log) { x.log = 1; add('heart', '«' + TALES[x.id].name + '»: ' + x.name + ' остаётся с фирмой', 'good'); }
    if (R.cupEnd) add('medal', 'Чемпионат мастеров: ' + R.cupEnd.name + ', место ' + R.cupEnd.place, R.cupEnd.place <= 3 ? 'good' : '', R.cupEnd.place === 1);
    for (const c of clientList(s)) {
      if (c.loyal && !b.loyal.includes(c.name)) { b.loyal.push(c.name); add('heart', 'Постоянный клиент: ' + c.name, 'good'); }
      const gone = c.away > 0, k = b.lost.indexOf(c.name);
      if (gone && k < 0) { b.lost.push(c.name); add('cross', c.name + ': клиент ушёл', 'bad'); } else if (!gone && k >= 0) b.lost.splice(k, 1);
    }
    for (const id of R.awards || []) add('medal', 'Награда «' + AWARDS.find(a => a.id === id).name + '»', 'good');
    for (const id of R.star || []) add('medal', 'Взята вершина «' + STARS.find(a => a.id === id).name + '»', 'good', 1);
    if (s.over === 'lose') add('cross', 'Банк закрыл счета', 'bad', 1);
    if (R.jobs > (b.day ? b.day[1] : 0)) b.day = [D, Math.round(R.jobs)];
    b.low = Math.min(b.low, Math.round(s.cash));
    if (R.pay && R.pay.week) { const W = R.pay.week; b.w.push([W.n, s.history[s.history.length - 1], Math.round(s.rep), W.income, W.costs, W.done, W.failed + W.late, s.staff.length]); if (b.w.length > BOOK.WEEKS) b.w.shift(); }
    // переполнилось — уходит самая старая мелочь, крупное остаётся
    while (b.e.length > BOOK.MAX) { const i = b.e.findIndex(e => !e.big); b.e.splice(i < 0 ? 0 : i, 1); }
    b.seen = now;
  }
  const sp = n => String(n).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
  // Итоги: ряды для графиков, рекорды и «какая это была фирма» — по цифрам, а не по случаю.
  function bookView(s) {
    const b = s.book || bookNew(s), st = s.stats, all = st.done + st.failed + st.late, w = b.w, full = w.filter(x => x[3] != null);
    const best = full.reduce((a, x) => !a || x[3] - x[4] > a[3] - a[4] ? x : a, null), worst = full.reduce((a, x) => !a || x[3] - x[4] < a[3] - a[4] ? x : a, null);
    const top = s.staff.slice().sort((a, c) => (c.done || 0) - (a.done || 0))[0];
    const rec = [];
    if (b.day) rec.push({ ic: 'money', name: 'Лучший день', text: 'неделя ' + Math.ceil(b.day[0] / 5), n: b.day[1], money: true });
    if (best && full.length > 1) rec.push({ ic: 'cal', name: 'Лучшая неделя', text: 'неделя ' + best[0], n: best[3] - best[4], money: true }, { ic: 'storm', name: 'Самая дорогая неделя', text: 'неделя ' + worst[0], n: worst[3] - worst[4], money: true });
    if (top && top.done) rec.push({ ic: 'wrench', name: 'Больше всех заявок', text: top.name, n: top.done, tech: top.id });
    const traits = [], T = (ic, good, name, text) => traits.push({ ic, good, name, text });
    if (all >= 20) {
      const late = st.late / all * 100, fail = st.failed / all * 100, p = x => (x < 1 && x > 0 ? 'меньше 1' : Math.round(x)) + '%';
      if (late <= 2) T('clock', true, 'Слово держали', st.late ? 'просрочек ' + p(late) : 'ни одной просрочки'); else if (late >= 10) T('clock', false, 'Сроки горели', 'просрочек ' + p(late));
      if (fail <= 8) T('check', true, 'Чинили с первого раза', 'переделок ' + p(fail)); else if (fail >= 20) T('cross', false, 'Часто переделывали', 'переделок ' + p(fail));
      if (s.day - b.from >= 40) { if (!b.left && s.staff.length >= 3) T('person', true, 'Люди не уходят', 'за всё время ни одного прощания'); else if (b.left >= 4 && b.left >= b.hired * 0.4) T('person', false, 'Текучка', 'прощаний с людьми: ' + b.left); }
      if (b.low < 0) T('money', !s.over, s.over === 'lose' ? 'Не хватило запаса' : 'Прошли по краю', 'на счету бывало −$' + sp(Math.abs(b.low))); else if (s.day > 40 && !s.loan && b.low >= 3000) T('money', true, 'С запасом', 'на счету всегда было больше $' + sp(Math.floor(b.low / 1000) * 1000));
      if (b.loyal.length >= 4) T('heart', true, 'Своих берегут', 'клиентов, ставших постоянными: ' + b.loyal.length);
    }
    return { weeks: w.map(x => ({ n: x[0], cash: x[1], rep: x[2], net: x[3] == null ? null : x[3] - x[4], done: x[5], bad: x[6], staff: x[7] })), events: b.e, rec, traits, from: b.from, age: Math.ceil(s.day / 5), done: st.done, earned: Math.round(st.earned || 0), hired: b.hired, left: b.left };
  }

  // Один рабочий день; суббота и воскресенье проскакиваются.
  // Почему заявка просрочена: одна причина, которую можно исправить в следующий раз.
  function lateWhy(s, t, p, R) {
    const last = R.trips.filter(x => x.tid === t.id).pop(), none = t.part && t.left == null && s.parts[t.part] < 1;
    if (last && last.res === 'go') last.lost = true;   // в итоге дня это не «закончит завтра»
    if (last && last.res === 'fail') return ['fail', 'ремонт не удался'];
    if (last && last.res === 'part' || !p && none) return ['part', 'не было детали'];
    if (!p) return ['none', 'мастер не был назначен'];
    if (p.course || R.rest.includes(p.id)) return ['off', p.name.split(' ')[0] + (p.course ? ': учёба' : ': выходной')];
    return ['time', last || t.left != null ? 'не хватило рабочего дня' : 'не дошла очередь'];
  }
  function nextDay(s) {
    if (s.over) return;
    if (s.event) choose(s);
    pairSync(s);
    if (s.upgrades.dispatcher) dispatch(s);
    const R = s.report = { wonBefore: !!s.won, day: s.day, cash0: s.cash, rep0: s.rep, trips: [], late: [], notes: [], rest: [], pay: null, why: { ok: 0, fail: 0, late: 0 }, gas: 0, jobs: 0, fines: 0, boss: s.boss, wx: s.wx || 'clear' };
    cupFinish(s, R);
    fillVans(s);
    runLater(s, R);

    for (const p of s.staff) {
      if (p.course) {
        if (--p.course.left <= 0) {
          const c = COURSES.find(x => x.id === p.course.id);
          for (const k in c.gain) p[k] = clamp(p[k] + c.gain[k], 0, 99);
          if (c.cert) p.cert = true;
          p.morale = clamp(p.morale + 8, 0, 100);
          p.course = null;
          note(s, p.name + ': курс «' + c.name + '» пройден.', 'good');
          R.notes.push({ ic: 'course', text: p.name + ': курс «' + c.name + '» пройден' });
        }
        continue;
      }
      if (p.rest) {
        p.rest = false;
        p.fatigue = clamp(p.fatigue - comfy(s, 'sofa', 'rest', 45), 0, 100);
        p.morale = clamp(p.morale + 3, 0, 100);
        R.rest.push(p.id);
        continue;
      }
      if (p.proj && s.project) { projWork(s, p, R); continue; }
      if (hasVan(s, p) && !s.staff.some(m => m.mate === p.id)) work(s, p);   // напарник едет в чужом фургоне: его день считает work() наставника
    }

    for (const v of s.fleet) if (v.shop) {
      v.shop = 0; v.wear = 0;
      const h = s.staff.find(p => p.van && p.vid === v.id);
      R.notes.push({ ic: 'van', good: true, text: (h ? 'Фургон (' + h.name + ')' : 'Запасной фургон') + ' прошёл сервис: износ 0%' });
    }

    for (const t of [...s.tickets]) {
      if (s.day < t.due || !s.tickets.includes(t)) continue;
      const owner = s.staff.find(p => p.id === t.tech);
      if (owner) owner.queue = owner.queue.filter(x => x !== t.id);
      s.tickets = s.tickets.filter(x => x !== t);
      if (t.hot) continue;   // горячие заявки судят все вместе, в hotEvening
      const fine = t.contract ? RULES.FINE : 0;
      if (fine) { money(s, -fine, 'fine'); R.fines += fine; }
      s.stats.late++; goalCount(s, 'late', t);
      const drop = (t.contract ? RULES.REP_LATE_CONTRACT : RULES.REP_LATE) * softK(s);
      s.rep = clamp(s.rep - drop, 0, 100); R.why.late += drop;
      const [wk, why] = lateWhy(s, t, owner, R), lw = s.week.lw = s.week.lw || {}; lw[wk] = (lw[wk] || 0) + 1;
      R.late.push({ client: t.client, zone: t.zone, fine, why });
      note(s, 'Просрочено: ' + t.client + (fine ? ', штраф $' + fine : ', заказ отменён') + ' — ' + why + '.', 'bad');
      trustAdd(s, t.client, -TRUST.LATE);
      if (!t.contract && ((s.clients || {})[t.client] || {}).probe) leadLost(s, t.client, R);
    }

    projEvening(s, R);
    hotEvening(s, R);
    cupEvening(s, R);
    dutyEvening(s, R);

    if (s.day % 5 === 0) {
      payday(s);
      for (const p of s.staff) { p.fatigue = clamp(p.fatigue - 30, 0, 100); p.morale = clamp(p.morale + comfy(s, 'cat', 'mood', 0), 0, 100); }
    }

    rivalEvening(s, R);
    trustDaily(s);
    goalEvening(s, R);

    s.day++;
    s.wx = (s.wxNext || {}).real || 'clear'; s.wxNext = wxRoll(s, s.day + 1);
    R.parts = s.orders.filter(o => o.day <= s.day).length;
    for (const o of s.orders.filter(o => o.day <= s.day)) s.parts[o.part]++;
    const had = s.tickets.length;
    s.orders = s.orders.filter(o => o.day > s.day);
    restock(s, R);

    let n = Math.max(0, Math.floor(demand(s) * (0.6 + rnd(s) * 0.8)) + (s.leads || 0));
    s.leads = 0; s.boss = null;
    for (const p of s.staff) { delete p.boss; delete p.pm; }
    for (const t of s.tickets) delete t.diag;
    pairSync(s);
    while (n-- > 0 && s.tickets.length < 30) spawnTicket(s);
    for (const id of s.contracts) {
      let k = CONTRACTS.find(c => c.id === id).calls * ((s.calm || {})[id] >= s.day ? PM.CALM_K : 1);
      while (k > 0 && rnd(s) < k) { spawnTicket(s, CONTRACTS.find(c => c.id === id)); k--; }
    }
    if (s.branch) {
      const gone = c => ((s.clients || {})[c.name] || {}).away, CL = liveClients(s).filter(c => c.zone === BRANCH.zone && !gone(c));
      let k = s.staff.some(p => p.at) ? BRANCH.calls : 0;   // без людей на месте клиенты мастерской не звонят
      while (CL.length && k > 0 && rnd(s) < k && s.tickets.length < 30) { spawnTicket(s, null, pick(s, CL)); k--; }
    } else if (!s.branchTold && !branchBlock(s)) { s.branchTold = s.day; R.notes.push({ ic: 'firm', good: true, text: 'Фирме по силам вторая база: мастерская в Акроне (раздел «Фирма»)' }); note(s, 'Можно открыть мастерскую в Акроне: свои клиенты и короткая дорога по югу. Раздел «Фирма».', 'good'); }
    deskMorning(s, R);
    randomEvent(s);
    for (const p of s.staff) if (!p.perkAsk && perkReady(p)) { p.perkAsk = true; R.perk = true; R.notes.push({ ic: 'medal', text: p.name + ': ' + SKILLS[perkReady(p)].toLowerCase() + ' — ' + PERK.AT + '. Пора выбрать специализацию', good: true }); note(s, p.name + ' дорос до специалиста: выберите специализацию.', 'good'); }
    if (!s.goal && !s.goalOffer && s.day >= (s.goalNext || RULES.GOAL_FROM)) s.goalOffer = goalOffer(s);
    projMorning(s, R);
    leadMorning(s, R);
    planMorning(s, R);
    hotMorning(s, R);
    cupMorning(s, R);
    taleMorning(s, R);
    if (!s.rival && s.day >= (s.rivalNext || RIVAL.FROM) && !s.over) rivalStart(s, R);

    s.lateLog = (s.lateLog || []).concat(R.late.length).slice(-3);   // для утренней подсказки «рук не хватает»
    starEvening(s, R);
    awardEvening(s, R);
    if (s.cash < debtLimit(s)) { s.over = 'lose'; note(s, 'Банк закрыл счета. Фирма обанкротилась.', 'bad'); }
    else if (!s.won && s.cash - s.loan >= RULES.WIN_CASH && s.rep >= RULES.WIN_REP) { s.won = true; note(s, 'Вы — главная сервисная фирма Огайо! Цель достигнута, играть можно дальше.', 'good'); }
    if (!s.over && s.sprint && s.day > SPRINT.DAYS) { s.over = 'time'; note(s, 'Вызов недели окончен: ' + sprintView(s).score + ' очков.', 'good'); }
    if (s.upgrades.dispatcher && s.autoServ && !s.over) {   // диспетчер сам записывает в сервис самый изношенный фургон — не больше одного в день
      const v = s.fleet.filter(x => !x.shop && x.wear >= VAN.WARN).sort((a, b) => b.wear - a.wear)[0];
      if (v && s.cash >= VAN.SERVICE + VAN.AUTO_KEEP && !vanService(s, v.id)) {
        const h = s.staff.find(p => p.van && (p.vid === v.id || p.vidWas === v.id));
        const text = 'Диспетчер записал фургон в сервис' + (h ? ' (' + h.name + ')' : '') + ': $' + VAN.SERVICE;
        R.notes.push({ ic: 'van', text }); note(s, text + '.');
      }
    }
    if (s.upgrades.dispatcher) dispatch(s);
    R.fresh = s.tickets.length - had; R.cash1 = s.cash; R.rep1 = s.rep; R.won = !!s.won && !R.wonBefore;
    bookEvening(s, R);
  }

  // Перемотка при диспетчере: дни идут подряд до пятницы включительно и встают раньше, если нужно решение хозяина.
  function runWeek(s) {
    const out = { days: [], why: '', bad: false };
    if (!s.upgrades.dispatcher) return out;
    while (!s.over && out.days.length < 5) {
      const offered = !!s.goalOffer, offeredP = !!s.projOffer, offeredL = !!s.leadOffer;
      nextDay(s);
      const R = s.report, ok = R.trips.filter(t => t.res === 'ok').length;
      out.days.push({ day: R.day, wx: R.wx, cash: R.cash1 - R.cash0, rep: R.rep1 - R.rep0, ok, miss: R.trips.filter(t => t.res === 'fail' || t.res === 'part').length, late: R.late.length, pay: !!R.pay });
      const short = problems(s).filter(p => p.k === 'part' && p.bad);
      const stop = (why, bad) => { out.why = why; out.bad = !!bad; };
      if (s.over) stop('Банк закрыл счета', true);
      else if (R.won) stop('Цель игры достигнута');
      else if (s.event) stop('Случилось событие — нужно ваше решение');
      else if (R.late.length) stop('Просрочка: ' + R.late[0].client + (R.late.length > 1 ? ' и ещё ' + (R.late.length - 1) : ''), true);
      else if (R.pay && R.pay.quit && R.pay.quit.length) stop(R.pay.quit[0] + ': заявление на стол', true);
      else if (s.cash < 0) stop('Деньги ушли в минус', true);
      else if (R.broke) stop('Изношенный фургон встал на линии — запишите его в сервис', true);
      else if (short.length) stop('Не хватает детали: ' + lowName(short[0].part) + ' — заказ не успеет к сроку', true);
      else if (R.leadLost) stop('Новый клиент ушёл после просрочки', true);
      else if (R.projEnd) stop(R.projEnd.ok ? 'Большой заказ сдан' : 'Большой заказ сорван', !R.projEnd.ok);
      else if (R.hotCame) stop(hotOf(s.hot).title + ': пришли горячие заявки');
      else if (R.hotNew) stop('Город предупреждает о горячих днях — нужен ваш ответ');
      else if (R.hotEnd) stop(R.hotEnd.title + ': сделано ' + R.hotEnd.ok + ' из ' + R.hotEnd.n, R.hotEnd.bad);
      else if (R.cupLive) stop('Суббота, чемпионат мастеров — выбирайте темп');
      else if (R.tale) stop(R.tale + ' хочет поговорить о личном');
      else if (R.cupNew) stop('Приглашение на чемпионат мастеров — нужен ваш ответ');
      else if (R.rival) stop('В район ' + ZONES[R.rival].name + ' пришёл конкурент — решите, чем ответить');
      else if (R.perk) stop('Мастер дорос до специалиста — выберите специализацию');
      else if (s.goalOffer && !offered) stop('Пора выбрать цель на месяц');
      else if (s.projOffer && !offeredP) stop('Предлагают большой заказ — нужен ваш ответ');
      else if (s.leadOffer && !offeredL) stop('Новый клиент просит взять его на обслуживание — нужен ваш ответ');
      else if (R.pay) stop('Пятница: неделя закрыта');
      if (out.why) break;
    }
    return out;
  }

  const api = {
    DESK, deskOpen, deskClose, deskView, hallPay, partKeys,
    VERSION, DAY_HOURS, SKILLS, PARTS, FAULTS, CLIENTS, LEAD, clientOn, liveClients, leadView, leadTake, leadDecline, ZONES, COURSES, OFFICES, UPGRADES, COMFORT, comfortBuy, comfortView, courseCost, CONTRACTS, VAN_PRICE,
    newGame, nextDay, bookView, assign, forecast, queueFirst, queueByDue, autoAssign, partFree, whyLeft, rescue, rescueBack, chance, jobHours, queuedHours, hasVan, mobile,
    buyPart, partNeed, unbuy, partPrice, rushPrice, isNear, EVENTS, hire, fire, raise, train, buyVan, moveOffice, upgrade, sign, contractBlock, takeLoan, repayLoan,
    LIVERY, liveryOf, liveryCost, markOpen, setLivery, TALE, TALES, talePick, taleView, taleOf, NIGHT, dutySet, dutyNext, dutySpread, dutyView, planOff, planSpread, planClear, planView, CUP, cupEnter, cupSkip, cupDrill, cupPlay, cupView, HOT, HOTS, hotTake, hotSkip, hotBuy, hotView, spawnTicket, rest, choose, RULES, giveVan, fillVans, freeVans, VAN, vanService, vanOf, dayHours, repInfo, cashInfo, payAhead, vanInfo, vanSpare, vanIdle, whenOpen, bossOptions, bossDo, STARTS, SPRINT, sprintView, debtLimit, BENCH, benchLots, benchBlock, benchBuy, benchView, benchProbe, benchSwap, benchOut, DIAG, diagView, diagProbe, diagName, TALK, talkView, talkSay, talkEnd, knowOf, idleWarning, morning, eventView, quietDay, contractInfo, SEASONS, WEATHER, seasonOf, wxInfo, setMin, partShort, runWeek, RULES_MIN_MAX: RULES.MIN_MAX, keepMissing, partsFix, partsFixDo, AWARDS, awardView, GOALS, TRAITS, MODES, setMode, modeView, PROJ, PROJECTS, projView, projTake, projDecline, projToggle, projSpeed, partWarning, rushMissing, traitOf, TRUST, isLoyal, trustAdd, clientList, clientOf, goalView, goalPick, PAIR, pairSet, pairTargets, pairLearn, pairSync, PM, pmTargets, pmSet, pmView, pmPlace, PERK, PERKS, perkOf, perkReady, perkView, perkPick, perkWaiting, isRemote, ORDERS, setOrder, orderView, dispatch, autoPm, weeklyCosts, techState, problems, migrate, zoneOf, RIVAL, rivalView, rivalDo, STAR, STARS, starView, BRANCH, branchView, branchOpen, branchClose, branchMove, inBranch, milesFor, seats,
  };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Game = api;
})(this);
