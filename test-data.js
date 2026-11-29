'use strict';
// Быстрая проверка модуля данных на живых источниках (без запуска Electron).
const { fetchCbr, fetchRss, fetchWeatherByCity } = require('./lib/data');

(async function () {
  const cbr = await fetchCbr();
  console.log('ЦБ РФ — дата:', cbr.date, '| валют:', cbr.rates.length);
  const usd = cbr.rates.find(function (r) { return r.code === 'USD'; });
  const eur = cbr.rates.find(function (r) { return r.code === 'EUR'; });
  console.log('USD =', usd && usd.value, '| EUR =', eur && eur.value, '| изменение USD:', usd && usd.changePct + '%');

  const feeds = [
    'https://tass.ru/rss/v2.xml',
    'https://ria.ru/export/rss2/archive/index.xml',
    'https://www.themoscowtimes.com/rss/news'
  ];
  for (const url of feeds) {
    const f = await fetchRss(url);
    console.log('RSS [' + f.title + '] -> новостей:', f.items.length,
      '| первая:', f.items[0] ? f.items[0].title.slice(0, 60) : '(нет)');
  }
  const w = await fetchWeatherByCity('Москва');
  console.log('Погода [' + w.location.name + ']:', w.current.temperature + '°C,',
    w.current.description, '| ощущается', w.current.apparent + '°C',
    '| ветер', w.current.wind + ' км/ч', '| дней:', w.daily.length);

  console.log('OK');
})().catch(function (e) {
  console.error('FAIL:', e && e.message ? e.message : e);
  process.exit(1);
});
