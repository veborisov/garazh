// Запрос к OpenStreetMap — общий для Windows (main.js) и браузера с Android (web-api.js).
(function () {
  const FUEL = 'Роснефть|Лукойл|Татнефть|Teboil|Газпром|Shell';
  const FILTERS = [
    '["amenity"="toilets"]',
    '["amenity"~"^(fast_food|cafe|restaurant)$"]["name"~"Вкусно.*точка|Бургер Кинг|Burger King|Rostic|Ростикс|KFC|Макдоналдс",i]',
    '["shop"="mall"]["name"]',
    `["amenity"="fuel"]["brand"~"${FUEL}",i]`,
    `["amenity"="fuel"]["name"~"${FUEL}",i]`,
    '["railway"="station"]["name"~"^(Воронеж|Семилуки)"]',
    '["amenity"="bus_station"]["name"~"вокзал|Юго-Западная|Семилуки|Усмань",i]',
    '["shop"~"^(supermarket|wholesale)$"]["name"~"Лента|METRO|О.{0,3}КЕЙ|Ашан|Линия",i]',
    '["toilets"="yes"]',
  ];
  // Воронеж, Новая Усмань и Семилуки (номера областей — границы городов в OpenStreetMap).
  const QUERY =
    '[out:json][timeout:60];(area["name"="Воронеж"]["place"="city"];area(id:3605121759,3605377389);)->.a;(' +
    FILTERS.map((f) => `nwr${f}(area.a);`).join('') +
    ');out center tags;';
  if (typeof module !== 'undefined') module.exports = QUERY;
  else window.OVERPASS_QUERY = QUERY;
})();
