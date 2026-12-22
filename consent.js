/* Яндекс.Метрика включается только после согласия. Выбор хранится в браузере. */
(function () {
  var KEY = 'mt-consent', ID = 115261009, me = document.currentScript.src;
  function get() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function set(v) { try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch (e) {} }
  function metrika() {
    var w = window;
    w.ym = w.ym || function () { (w.ym.a = w.ym.a || []).push(arguments); };
    w.ym.l = 1 * new Date();
    var s = document.createElement('script'); s.async = 1; s.src = 'https://mc.yandex.ru/metrika/tag.js';
    document.head.appendChild(s);
    w.ym(ID, 'init', { clickmap: true, trackLinks: true, accurateTrackBounce: true });
  }
  function banner() {
    var en = document.documentElement.classList.contains('en') || document.documentElement.lang === 'en';
    var d = document.createElement('div');
    d.setAttribute('role', 'region'); d.setAttribute('aria-label', 'Cookie');
    d.setAttribute('data-noi18n', '');
    d.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;z-index:1000;margin:0 auto;max-width:640px;padding:12px 14px;border-radius:10px;background:#14365a;color:#fff;font:14px/1.4 system-ui,sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.3);display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center';
    var url = new URL('privacy.html', me).href;
    d.innerHTML = '<span style="flex:1 1 260px">' + (en
      ? 'May we count visits with Yandex.Metrica (cookies)? <a style="color:#ffb703" href="' + url + '#en">Details</a>'
      : 'Можно считать посещения Яндекс.Метрикой (cookie)? <a style="color:#ffb703" href="' + url + '">Подробнее</a>') + '</span>';
    [['yes', en ? 'Accept' : 'Согласен', '#ffb703', '#14365a'], ['no', en ? 'Decline' : 'Отказаться', 'transparent', '#fff']].forEach(function (b) {
      var x = document.createElement('button'); x.type = 'button'; x.textContent = b[1];
      x.style.cssText = 'font:inherit;padding:8px 14px;border-radius:8px;border:1px solid #ffb703;cursor:pointer;background:' + b[2] + ';color:' + b[3];
      x.onclick = function () { set(b[0]); d.remove(); if (b[0] === 'yes') metrika(); };
      d.appendChild(x);
    });
    document.body.appendChild(d);
  }
  function start() {
    var reset = document.getElementById('consent-reset');
    if (reset) reset.onclick = function () { set(null); location.reload(); };
    var v = get();
    if (v === 'yes') metrika(); else if (v !== 'no') banner();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
