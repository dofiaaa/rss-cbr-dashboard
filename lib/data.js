'use strict';
// Модуль данных: курсы ЦБ РФ + погода (Open-Meteo) + произвольные RSS/Atom-ленты.
// Чистый Node.js без внешних зависимостей — работает везде, где есть Node.

const CBR_URL = 'https://www.cbr-xml-daily.ru/daily_json.js';
const UA = 'Mozilla/5.0 (compatible; rss-cbr-dashboard/1.0)';

async function fetchText(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: '*/*' },
    signal: AbortSignal.timeout(30000)
  });
  if (!res.ok) throw new Error('HTTP ' + res.status + ' — ' + url);
  return res.text();
}

// ---------------------------------------------------------------------------
// Центральный банк РФ: официальные ежедневные курсы валют к рублю.
// ---------------------------------------------------------------------------
async function fetchCbr() {
  const text = await fetchText(CBR_URL);
  const data = JSON.parse(text);
  const rates = Object.values(data.Valute)
    .map(function (v) {
      const change = +(v.Value - v.Previous).toFixed(4);
      const pct = v.Previous ? +(((v.Value - v.Previous) / v.Previous) * 100).toFixed(2) : 0;
      return {
        code: v.CharCode,
        name: v.Name,
        nominal: v.Nominal,
        value: v.Value,
        previous: v.Previous,
        change: change,
        changePct: pct
      };
    })
    .sort(function (a, b) { return a.code.localeCompare(b.code); });
  return { date: data.Date, timestamp: data.Timestamp, rates: rates };
}

// ---------------------------------------------------------------------------
// Погода (Open-Meteo, бесплатный API без ключа).
// ---------------------------------------------------------------------------
const GEO_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const WEATHER_URL = 'https://api.open-meteo.com/v1/forecast';

const WMO = {
  0: 'Ясно', 1: 'В основном ясно', 2: 'Переменная облачность', 3: 'Пасмурно',
  45: 'Туман', 48: 'Изморозь',
  51: 'Слабая морось', 53: 'Морось', 55: 'Сильная морось',
  56: 'Ледяная морось', 57: 'Сильная ледяная морось',
  61: 'Небольшой дождь', 63: 'Дождь', 65: 'Сильный дождь',
  66: 'Ледяной дождь', 67: 'Сильный ледяной дождь',
  71: 'Небольшой снег', 73: 'Снег', 75: 'Сильный снег', 77: 'Снежная крупа',
  80: 'Ливни', 81: 'Сильные ливни', 82: 'Очень сильные ливни',
  85: 'Снегопад', 86: 'Сильный снегопад',
  95: 'Гроза', 96: 'Гроза с градом', 99: 'Гроза с градом'
};

function describeWeather(code) {
  return WMO[code] || ('Погодный код ' + code);
}

async function geocodeCity(name) {
  const url = GEO_URL + '?name=' + encodeURIComponent(name) +
    '&count=1&language=ru&format=json';
  const text = await fetchText(url);
  const j = JSON.parse(text);
  if (!j.results || !j.results.length) throw new Error('Город не найден: ' + name);
  const r = j.results[0];
  return {
    name: r.name || name,
    country: r.country || '',
    latitude: r.latitude,
    longitude: r.longitude
  };
}

async function fetchWeather(location) {
  const q = 'latitude=' + location.latitude +
    '&longitude=' + location.longitude +
    '&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min' +
    '&timezone=auto&forecast_days=4';
  const text = await fetchText(WEATHER_URL + '?' + q);
  const j = JSON.parse(text);
  const c = j.current;
  const daily = (j.daily.time || []).map(function (t, i) {
    return {
      date: t,
      max: j.daily.temperature_2m_max[i],
      min: j.daily.temperature_2m_min[i],
      code: j.daily.weather_code[i],
      description: describeWeather(j.daily.weather_code[i])
    };
  });
  return {
    location: { name: location.name, latitude: location.latitude, longitude: location.longitude },
    current: {
      temperature: c.temperature_2m,
      apparent: c.apparent_temperature,
      humidity: c.relative_humidity_2m,
      wind: c.wind_speed_10m,
      code: c.weather_code,
      description: describeWeather(c.weather_code)
    },
    daily: daily
  };
}

async function fetchWeatherByCity(name) {
  const loc = await geocodeCity(name);
  return fetchWeather(loc);
}

// ---------------------------------------------------------------------------
// Лёгкий парсер RSS 2.0 / RSS 1.0 / Atom (без внешних библиотек).
// ---------------------------------------------------------------------------
const NAMED = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
  nbsp: ' ', mdash: '\u2014', ndash: '\u2013',
  laquo: '\u00ab', raquo: '\u00bb', hellip: '\u2026',
  copy: '\u00a9', reg: '\u00ae', trade: '\u2122',
  deg: '\u00b0', plusmn: '\u00b1', bull: '\u2022'
};

function fromCp(n) {
  try { return String.fromCodePoint(n); } catch (e) { return ''; }
}

function decodeEntities(s) {
  if (s.indexOf('&') === -1) return s;
  return s
    .replace(/&#x([0-9a-fA-F]+);/g, function (m, h) { return fromCp(parseInt(h, 16)); })
    .replace(/&#(\d+);/g, function (m, d) { return fromCp(parseInt(d, 10)); })
    .replace(/&([a-zA-Z][a-zA-Z0-9]*);/g, function (m, name) { return NAMED[name] || m; });
}

function stripCdata(s) {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
}

function stripTags(s) {
  return s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function clean(s) {
  return decodeEntities(stripCdata(String(s == null ? '' : s))).trim();
}

function tagText(inner, tag) {
  const re = new RegExp('<' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)<\\/' + tag + '>', 'i');
  const m = inner.match(re);
  return m ? clean(m[1]) : '';
}

function linkText(inner) {
  const m = inner.match(/<link(?:\s[^>]*)?>([\s\S]*?)<\/link>/i);
  if (m) return clean(m[1]);
  const a = inner.match(/<link\s[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>/i);
  if (a) return decodeEntities(a[1]);
  const g = inner.match(/<guid[^>]*>([\s\S]*?)<\/guid>/i);
  if (g) return clean(g[1]);
  return '';
}

function dateText(inner) {
  const m = inner.match(/<(pubDate|published|updated|dc:date)[^>]*>([\s\S]*?)<\/\1>/i);
  return m ? clean(m[2]) : '';
}

function descText(inner) {
  const m = inner.match(/<(description|summary|content:encoded|content)[^>]*>([\s\S]*?)<\/\1>/i);
  return m ? stripTags(clean(m[2])).slice(0, 400) : '';
}

function extractItems(xml) {
  const items = [];
  const re = /<(item|entry)(\s[^>]*)?>([\s\S]*?)<\/\1>/gi;
  let m;
  while ((m = re.exec(xml)) !== null) items.push(m[3]);
  return items;
}

function feedTitle(xml) {
  const m = xml.match(/<(channel|feed)(\s[^>]*)?>[\s\S]*?<title(?:\s[^>]*)?>([\s\S]*?)<\/title>/i);
  return m ? clean(m[3]) : '';
}

async function fetchRss(url) {
  const xml = await fetchText(url);
  const title = feedTitle(xml) || url;
  const items = extractItems(xml)
    .map(function (inner) {
      return {
        title: tagText(inner, 'title'),
        link: linkText(inner),
        pubDate: dateText(inner),
        description: descText(inner)
      };
    })
    .filter(function (it) { return it.title; })
    .slice(0, 40);
  return { url: url, title: title, items: items };
}

module.exports = {
  CBR_URL: CBR_URL,
  fetchCbr: fetchCbr,
  fetchRss: fetchRss,
  geocodeCity: geocodeCity,
  fetchWeather: fetchWeather,
  fetchWeatherByCity: fetchWeatherByCity
};
