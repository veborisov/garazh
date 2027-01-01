// Телефон и браузер: то же, что в Windows-версии даёт preload.js. Там window.api уже есть.
(function () {
  if (window.api) return;

  const OVERPASS_URLS = ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
  const QUERY =
    '[out:json][timeout:60];area["name"="Воронеж"]["place"="city"]->.a;(nwr["amenity"="toilets"](area.a);nwr["amenity"~"^(fast_food|cafe|restaurant)$"]["name"~"Вкусно.*точка|Бургер Кинг|Burger King|Rostic|Ростикс|KFC|Макдоналдс",i](area.a);nwr["shop"="mall"]["name"](area.a);nwr["amenity"="fuel"]["brand"~"Роснефть|Лукойл|Татнефть|Teboil|Газпром|Shell",i](area.a);nwr["amenity"="fuel"]["name"~"Роснефть|Лукойл|Татнефть|Teboil|Газпром|Shell",i](area.a);nwr["railway"="station"]["name"~"^Воронеж"](area.a);nwr["amenity"="bus_station"]["name"~"вокзал|Юго-Западная",i](area.a);nwr["shop"~"^(supermarket|wholesale)$"]["name"~"Лента|METRO|О.{0,3}КЕЙ|Ашан|Линия",i](area.a);nwr["toilets"="yes"](area.a););out center tags;';

  const read = (key, fallback) => {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch {
      return fallback;
    }
  };
  const file = async (name) => (await fetch('data/' + name, { cache: 'no-cache' })).json();
  const stamp = (d) => d?.osm3s?.timestamp_osm_base || '';

  window.api = {
    geo: true,
    version: async () => window.APP_VERSION || '',
    loadOsm: async () => {
      const cached = read('wc.osm-cache', null);
      const bundled = await file('toilets-osm.json');
      if (cached && stamp(cached) >= stamp(bundled)) return { data: cached, source: 'cache' };
      return { data: bundled, source: 'bundled' };
    },
    refreshOsm: async () => {
      let error;
      for (const url of OVERPASS_URLS) {
        try {
          const res = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: QUERY }), signal: AbortSignal.timeout(30000) });
          if (!res.ok) throw new Error('Overpass ответил ' + res.status);
          const data = await res.json();
          if (!data.elements?.length) throw new Error('Overpass вернул пустой список');
          localStorage.setItem('wc.osm-cache', JSON.stringify(data));
          return { data, source: 'online' };
        } catch (e) {
          error = e;
        }
      }
      throw error;
    },
    loadExtra: () => file('toilets-extra.json'),
    loadEdits: async () => read('wc.user-edits', { overrides: {}, added: [] }),
    saveEdits: async (edits) => localStorage.setItem('wc.user-edits', JSON.stringify(edits)),
    openExternal: (url) => {
      if (!/^https:\/\//.test(url)) return;
      // В APK переход по чужому адресу перехватывает приложение и отдаёт системе.
      if (window.Android) location.href = url;
      else window.open(url, '_blank', 'noopener');
    },
    // true — адрес положен в буфер и об этом надо сказать.
    share: async (text, url) => {
      if (window.Android) return window.Android.share(text + '\n' + url), false;
      if (navigator.share) return navigator.share({ text, url }).then(() => false, () => false);
      await navigator.clipboard.writeText(text + '\n' + url);
      return true;
    },
  };
})();
