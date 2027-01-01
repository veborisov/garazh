// Разбор режима работы в формате OSM (упрощённо): "24/7", "Mo-Fr 08:00-20:00; Sa,Su 10:00-18:00", "Su off".
(function () {
  const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
  const RU = { Mo: 'Пн', Tu: 'Вт', We: 'Ср', Th: 'Чт', Fr: 'Пт', Sa: 'Сб', Su: 'Вс' };

  function toMin(t) {
    const [h, m] = t.split(':').map(Number);
    return h * 60 + m;
  }

  function parseDays(spec) {
    const set = new Set();
    for (const part of spec.split(',')) {
      const [a, b] = part.trim().split('-');
      const i = DAYS.indexOf(a);
      const j = b ? DAYS.indexOf(b) : i;
      if (i < 0 || j < 0) return null;
      for (let k = i; ; k = (k + 1) % 7) {
        set.add(k);
        if (k === j) break;
      }
    }
    return set;
  }

  // Возвращает массив из 7 элементов (Пн..Вс), каждый — список интервалов [начало, конец] в минутах, или null.
  function parse(str) {
    if (!str) return null;
    const s = str.trim();
    if (s === '24/7') return DAYS.map(() => [[0, 1440]]);
    const week = DAYS.map(() => []);
    // Праздники (PH) не считаем; «09:00 - 22:00» читаем как «09:00-22:00».
    const rules = s.replace(/\s*-\s*/g, '-').replace(/\s*,\s*PH\b/g, '').split(';').map((r) => r.trim());
    for (const rule of rules.filter((r) => r && !r.startsWith('PH'))) {
      const m = rule.match(/^(?:([A-Za-z,\- ]+?)\s+)?(off|closed|[\d:,\- ]+)$/);
      if (!m) return null;
      const days = m[1] ? parseDays(m[1].replace(/\s/g, '')) : new Set([0, 1, 2, 3, 4, 5, 6]);
      if (!days) return null;
      let spans = [];
      if (!/^(off|closed)$/.test(m[2])) {
        for (const span of m[2].split(',')) {
          const t = span.trim().match(/^(\d{1,2}:\d{2})-(\d{1,2}:\d{2})$/);
          if (!t) return null;
          spans.push([toMin(t[1]), toMin(t[2])]);
        }
      }
      for (const d of days) week[d] = spans; // более позднее правило перекрывает раннее, как в OSM
    }
    return week;
  }

  function isOpen(str, date = new Date()) {
    const week = parse(str);
    if (!week) return null;
    const day = (date.getDay() + 6) % 7;
    const now = date.getHours() * 60 + date.getMinutes();
    const prev = (day + 6) % 7;
    for (const [a, b] of week[day]) {
      if (b > a ? now >= a && now < b : now >= a) return true; // b<=a — работает за полночь
    }
    for (const [a, b] of week[prev]) {
      if (b <= a && now < b) return true; // хвост интервала со вчерашнего дня
    }
    return false;
  }

  function fmt(m) {
    if (m === 1440) return '24:00';
    return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  }

  // Человекочитаемый вид: "Пн–Пт 08:00–20:00, Сб–Вс выходной".
  function describe(str) {
    if (!str) return 'режим работы неизвестен';
    if (str.trim() === '24/7') return 'круглосуточно';
    const week = parse(str);
    if (!week) return str;
    const key = (spans) => (spans.length ? spans.map(([a, b]) => fmt(a) + '–' + fmt(b)).join(', ') : 'выходной');
    const groups = [];
    week.forEach((spans, i) => {
      const k = key(spans);
      const last = groups[groups.length - 1];
      if (last && last.k === k) last.to = i;
      else groups.push({ from: i, to: i, k });
    });
    if (groups.length === 1) return groups[0].k === '00:00–24:00' ? 'круглосуточно' : 'ежедневно ' + groups[0].k;
    return groups
      .map((g) => RU[DAYS[g.from]] + (g.to > g.from ? '–' + RU[DAYS[g.to]] : '') + ' ' + g.k)
      .join(', ');
  }

  // Когда статус сменится: ближайшая минута за 7 суток, где isOpen даёт другой ответ.
  function nextChange(str, date = new Date()) {
    const week = parse(str);
    if (!week) return null;
    const now = isOpen(str, date);
    const marks = new Set([0]);
    for (const spans of week) for (const [a, b] of spans) marks.add(a % 1440).add(b % 1440);
    const sorted = [...marks].sort((a, b) => a - b);
    for (let d = 0; d <= 7; d++) {
      for (const m of sorted) {
        const t = new Date(date.getFullYear(), date.getMonth(), date.getDate() + d, 0, m);
        if (t > date && isOpen(str, t) !== now) return t;
      }
    }
    return null;
  }

  function status(str, date = new Date()) {
    const open = isOpen(str, date);
    if (open === null) return 'Режим неизвестен';
    const t = nextChange(str, date);
    if (!t) return open ? 'Открыто круглосуточно' : 'Закрыто';
    const min = Math.ceil((t - date) / 60000);
    const at = fmt(t.getHours() * 60 + t.getMinutes());
    if (open) return min <= 60 ? `Закроется через ${min} мин` : `Открыто до ${at}`;
    if (min <= 60) return `Откроется через ${min} мин`;
    const days = Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date(date).setHours(0, 0, 0, 0)) / 86400000);
    const when = days === 0 ? '' : days === 1 ? 'завтра ' : RU[DAYS[(t.getDay() + 6) % 7]] + ' ';
    return `Закрыто, откроется ${when}в ${at}`;
  }

  const api = { parse, isOpen, describe, nextChange, status };
  if (typeof module !== 'undefined') module.exports = api;
  else window.Hours = api;
})();
