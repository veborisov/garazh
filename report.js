/* Окно «неточность на сайте»: анонимная форма Яндекса с одним полем. До нажатия на кнопку к Яндексу ничего не уходит. */
(function () {
  var FORM = 'https://forms.yandex.ru/u/6b2a7c222c4f8915d1d8b08b/', FIELD = 'answer_short_text_9008997201202892';
  document.querySelectorAll('.report').forEach(function (box) {
    var b = box.querySelector('.rp-open');
    b.addEventListener('click', function () {
      var old = box.querySelector('iframe');
      if (old) { old.remove(); return; }
      var f = document.createElement('iframe');
      f.title = b.textContent;
      f.src = FORM + '?iframe=1&' + FIELD + '=' + encodeURIComponent('Страница: ' + box.dataset.page + '\n');
      box.appendChild(f);
      f.scrollIntoView({ block: 'nearest' });
    });
  });
})();
