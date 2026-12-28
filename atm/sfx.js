// Звуки: короткие «восьмибитные» сигналы, собираются кодом (Web Audio), файлов нет.
// Включаются первым касанием; выключатель в шапке, выбор хранится отдельно от партии.
(function () {
  'use strict';
  const KEY = 'service-call-sound';
  let on = true, ctx = null, last = 0;
  try { on = localStorage.getItem(KEY) !== '0'; } catch (e) { /* приватный режим */ }
  const AC = window.AudioContext || window.webkitAudioContext;
  // нота: [частота, начало с, длина с, громкость, форма]
  const S = {
    tap: [[520, 0, 0.035, 0.5, 'square']],
    tab: [[390, 0, 0.03, 0.4, 'square']],
    good: [[660, 0, 0.07, 0.6, 'square'], [880, 0.07, 0.1, 0.6, 'square']],
    bad: [[220, 0, 0.09, 0.6, 'sawtooth'], [165, 0.09, 0.14, 0.6, 'sawtooth']],
    coin: [[988, 0, 0.05, 0.6, 'square'], [1319, 0.05, 0.13, 0.6, 'square']],
    probe: [[740, 0, 0.05, 0.5, 'square'], [740, 0.08, 0.06, 0.5, 'square']],
    dead: [[185, 0, 0.16, 0.5, 'square']],
    miss: [[196, 0, 0.12, 0.5, 'triangle']],
    day: [[262, 0, 0.07, 0.5, 'square'], [330, 0.08, 0.07, 0.5, 'square'], [392, 0.16, 0.12, 0.5, 'square']],
    week: [[523, 0, 0.08, 0.5, 'square'], [392, 0.09, 0.08, 0.5, 'square'], [523, 0.18, 0.16, 0.5, 'square']],
    event: [[440, 0, 0.08, 0.5, 'triangle'], [554, 0.1, 0.08, 0.5, 'triangle'], [440, 0.2, 0.12, 0.5, 'triangle']],
    win: [[523, 0, 0.1, 0.6, 'square'], [659, 0.1, 0.1, 0.6, 'square'], [784, 0.2, 0.1, 0.6, 'square'], [1047, 0.3, 0.3, 0.6, 'square']],
    peak: [[392, 0, 0.09, 0.6, 'square'], [523, 0.1, 0.09, 0.6, 'square'], [659, 0.2, 0.09, 0.6, 'square'], [784, 0.3, 0.12, 0.6, 'square'], [659, 0.44, 0.08, 0.5, 'square'], [1047, 0.54, 0.4, 0.6, 'square'], [523, 0.54, 0.4, 0.35, 'triangle']],
    lose: [[330, 0, 0.16, 0.6, 'sawtooth'], [262, 0.16, 0.16, 0.6, 'sawtooth'], [196, 0.32, 0.4, 0.6, 'sawtooth']],
  };
  function play(name) {
    if (!on || !AC || !S[name] || document.hidden) return;
    try {
      if (!ctx) ctx = new AC();
      if (ctx.state === 'suspended') ctx.resume();
      const now = performance.now();
      if (name === 'tap' && now - last < 60) return;   // двойное касание не трещит
      last = now;
      const t0 = ctx.currentTime + 0.005;
      for (const [f, at, len, vol, type] of S[name]) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t0 + at);
        g.gain.linearRampToValueAtTime(vol * 0.06, t0 + at + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + len);
        o.connect(g); g.connect(ctx.destination);
        o.start(t0 + at); o.stop(t0 + at + len + 0.02);
      }
    } catch (e) { /* звук не обязателен */ }
  }
  window.Sfx = {
    play,
    get on() { return on; },
    get count() { return ctx ? 1 : 0; },
    toggle() { on = !on; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) { /* приватный режим */ } return on; },
  };
})();
