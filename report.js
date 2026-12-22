/* Адрес для сообщений об ошибках. Собирается здесь, чтобы его не было в HTML. */
(function () {
  var mail = ['bvovik', 'yandex.ru'].join('@');
  function en() { return document.documentElement.classList.contains('en') || document.documentElement.lang === 'en'; }
  document.querySelectorAll('.report').forEach(function (box) {
    var a = box.querySelector('.rp-mail'), b = box.querySelector('.rp-copy');
    a.textContent = mail;
    function link() {
      var page = en() && box.dataset.page === 'главная' ? 'home' : box.dataset.page;
      var subject = (en() ? 'Moyto: mistake on page ' : 'Моё ТО: ошибка на странице ') + page;
      var body = (en() ? 'What is wrong:' : 'Что не так:') + '\n\n\n' + location.href;
      a.href = 'mailto:' + mail + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
    }
    link(); a.addEventListener('click', link);
    function done() { b.textContent = en() ? 'Copied' : 'Скопировано'; }
    function fallback() {
      var r = document.createRange(); r.selectNodeContents(a);
      var s = getSelection(); s.removeAllRanges(); s.addRange(r);
      try { if (document.execCommand('copy')) done(); } catch (e) {}
    }
    b.addEventListener('click', function () {
      if (navigator.clipboard) navigator.clipboard.writeText(mail).then(done, fallback); else fallback();
    });
  });
})();
