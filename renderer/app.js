'use strict';
(function () {
  var settings = { feeds: [], intervalMs: 300000 };
  var cbrRates = [];
  var refreshTimer = null;

  var el = {
    feedInput: document.getElementById('feed-input'),
    addFeed: document.getElementById('add-feed'),
    interval: document.getElementById('interval'),
    refreshAll: document.getElementById('refresh-all'),
    cbrDate: document.getElementById('cbr-date'),
    cbrStatus: document.getElementById('cbr-status'),
    cbrFilter: document.getElementById('cbr-filter'),
    cbrTable: document.getElementById('cbr-table').querySelector('tbody'),
    cbrEmpty: document.getElementById('cbr-empty'),
    feeds: document.getElementById('feeds'),
    feedsEmpty: document.getElementById('feeds-empty'),
    feedsStatus: document.getElementById('feeds-status'),
    cityInput: document.getElementById('city-input'),
    cityApply: document.getElementById('city-apply'),
    weatherStatus: document.getElementById('weather-status'),
    weatherCity: document.getElementById('weather-city'),
    weatherTemp: document.getElementById('weather-temp'),
    weatherDesc: document.getElementById('weather-desc'),
    weatherFeels: document.getElementById('weather-feels'),
    weatherWind: document.getElementById('weather-wind'),
    weatherHumidity: document.getElementById('weather-humidity'),
    weatherDaily: document.getElementById('weather-daily')
  };

  function setStatus(node, text, ok) {
    node.textContent = text;
    node.className = 'status ' + (ok === false ? 'err' : (ok === true ? 'ok' : ''));
  }

  function fmtNum(n) {
    return (typeof n === 'number') ? n.toFixed(4) : '—';
  }
  function round1(n) {
    return (typeof n === 'number') ? Math.round(n * 10) / 10 : '—';
  }

  function iconFor(code) {
    if (code === 0) return '☀️';
    if (code === 1) return '🌤';
    if (code === 2) return '⛅';
    if (code === 3) return '☁️';
    if (code === 45 || code === 48) return '🌫';
    if (code >= 51 && code <= 57) return '🌦';
    if (code >= 61 && code <= 67) return '🌧';
    if (code >= 71 && code <= 77) return '🌨';
    if (code >= 80 && code <= 82) return '🌧';
    if (code >= 85 && code <= 86) return '❄️';
    if (code >= 95) return '⛈';
    return '🌡';
  }

  function fmtDay(iso) {
    var p = String(iso).split('-');
    if (p.length !== 3) return iso;
    var d = new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
    return d.toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'short' });
  }


  // ---------------- ЦБ РФ ----------------
  async function loadCbr() {
    setStatus(el.cbrStatus, 'загрузка…');
    try {
      var data = await window.api.fetchCbr();
      cbrRates = data.rates;
      el.cbrDate.textContent = 'на ' + String(data.date || '').replace('T', ' ');
      setStatus(el.cbrStatus, cbrRates.length + ' валют', true);
      renderCbr();
    } catch (e) {
      setStatus(el.cbrStatus, 'ошибка: ' + (e && e.message ? e.message : e), false);
    }
  }

  function renderCbr() {
    var q = el.cbrFilter.value.trim().toLowerCase();
    var rows = cbrRates.filter(function (r) {
      if (!q) return true;
      return r.code.toLowerCase().indexOf(q) !== -1 ||
             r.name.toLowerCase().indexOf(q) !== -1;
    });
    el.cbrTable.textContent = '';
    el.cbrEmpty.hidden = rows.length > 0;

    rows.forEach(function (r) {
      var tr = document.createElement('tr');
      if (r.code === 'USD' || r.code === 'EUR') tr.className = 'major';

      var tdCode = document.createElement('td');
      tdCode.textContent = r.code;
      tdCode.className = 'code';

      var tdName = document.createElement('td');
      tdName.textContent = r.name;

      var tdNom = document.createElement('td');
      tdNom.textContent = r.nominal;
      tdNom.className = 'num';

      var tdVal = document.createElement('td');
      tdVal.textContent = fmtNum(r.value);
      tdVal.className = 'num';

      var tdChg = document.createElement('td');
      tdChg.textContent = (r.change >= 0 ? '+' : '') + fmtNum(r.change);
      tdChg.className = 'num ' + (r.change >= 0 ? 'up' : 'down');

      var tdPct = document.createElement('td');
      tdPct.textContent = (r.changePct >= 0 ? '+' : '') + r.changePct.toFixed(2) + '%';
      tdPct.className = 'num ' + (r.changePct >= 0 ? 'up' : 'down');

      tr.append(tdCode, tdName, tdNom, tdVal, tdChg, tdPct);
      el.cbrTable.appendChild(tr);
    });
  }

  // ---------------- Погода ----------------
  async function loadWeather() {
    setStatus(el.weatherStatus, 'загрузка…');
    try {
      var payload = settings.weatherLocation || { city: settings.city };
      var data = await window.api.fetchWeather(payload);
      settings.weatherLocation = data.location;
      persistSettings();
      renderWeather(data);
      setStatus(el.weatherStatus, 'готово', true);
    } catch (e) {
      setStatus(el.weatherStatus, 'ошибка: ' + (e && e.message ? e.message : e), false);
    }
  }

  function renderWeather(data) {
    el.weatherCity.textContent = data.location.name +
      (data.location.country ? ', ' + data.location.country : '');
    el.weatherTemp.textContent = round1(data.current.temperature) + '°C';
    el.weatherDesc.textContent = data.current.description;
    el.weatherFeels.textContent = round1(data.current.apparent) + '°C';
    el.weatherWind.textContent = round1(data.current.wind) + ' км/ч';
    el.weatherHumidity.textContent = data.current.humidity + '%';
    renderDaily(data.daily);
  }

  function renderDaily(daily) {
    el.weatherDaily.textContent = '';
    (daily || []).forEach(function (d) {
      var chip = document.createElement('div');
      chip.className = 'day-chip';

      var dt = document.createElement('div');
      dt.className = 'day-date';
      dt.textContent = fmtDay(d.date);

      var ic = document.createElement('div');
      ic.className = 'day-icon';
      ic.textContent = iconFor(d.code);

      var tp = document.createElement('div');
      tp.className = 'day-temp';
      tp.textContent = round1(d.max) + '° / ' + round1(d.min) + '°';

      chip.append(dt, ic, tp);
      el.weatherDaily.appendChild(chip);
    });
  }

  function applyCity() {
    var city = el.cityInput.value.trim();
    if (!city) return;
    settings.city = city;
    settings.weatherLocation = null;
    persistSettings();
    loadWeather();
  }

  // ---------------- RSS ----------------
  function renderFeeds() {
    el.feeds.textContent = '';
    el.feedsEmpty.hidden = settings.feeds.length > 0;
    settings.feeds.forEach(function (feed) {
      el.feeds.appendChild(buildFeedCard(feed));
    });
  }

  function buildFeedCard(feed) {
    var card = document.createElement('article');
    card.className = 'feed-card';
    card.dataset.url = feed.url;

    var head = document.createElement('div');
    head.className = 'feed-head';

    var title = document.createElement('h3');
    title.textContent = feed.title || feed.url;

    var actions = document.createElement('div');
    actions.className = 'feed-actions';

    var refreshBtn = document.createElement('button');
    refreshBtn.textContent = '\u21BB';
    refreshBtn.title = 'Обновить ленту';
    refreshBtn.addEventListener('click', function () { loadFeed(feed); });

    var removeBtn = document.createElement('button');
    removeBtn.textContent = '\u2715';
    removeBtn.title = 'Удалить ленту';
    removeBtn.addEventListener('click', function () {
      settings.feeds = settings.feeds.filter(function (f) { return f.url !== feed.url; });
      persistSettings();
      renderFeeds();
    });

    actions.append(refreshBtn, removeBtn);
    head.append(title, actions);

    var list = document.createElement('ul');
    list.className = 'feed-items';

    card.append(head, list);
    return card;
  }

  function findCard(url) {
    var cards = el.feeds.children;
    for (var i = 0; i < cards.length; i++) {
      if (cards[i].dataset.url === url) return cards[i];
    }
    return null;
  }

  async function loadFeed(feed) {
    var card = findCard(feed.url);
    if (!card) return;
    var list = card.querySelector('.feed-items');
    list.textContent = '';
    var li = document.createElement('li');
    li.className = 'loading';
    li.textContent = 'Загрузка…';
    list.appendChild(li);

    try {
      var data = await window.api.fetchRss(feed.url);
      feed.title = data.title;
      var h3 = card.querySelector('h3');
      if (h3) h3.textContent = data.title;
      renderFeedItems(list, data.items);
    } catch (e) {
      li.textContent = 'Ошибка: ' + (e && e.message ? e.message : e);
      li.className = 'error';
    }
  }

  function renderFeedItems(list, items) {
    list.textContent = '';
    if (!items.length) {
      var empty = document.createElement('li');
      empty.className = 'loading';
      empty.textContent = 'Новостей нет';
      list.appendChild(empty);
      return;
    }
    items.forEach(function (it) {
      var li = document.createElement('li');

      var a = document.createElement('a');
      a.textContent = it.title;
      a.href = it.link || '#';
      a.title = it.link || '';
      a.addEventListener('click', function (e) {
        e.preventDefault();
        if (it.link) window.api.openLink(it.link);
      });

      li.appendChild(a);

      if (it.pubDate) {
        var small = document.createElement('span');
        small.className = 'pubdate';
        small.textContent = it.pubDate;
        li.appendChild(small);
      }
      list.appendChild(li);
    });
  }

  function loadAllFeeds() {
    if (!settings.feeds.length) { setStatus(el.feedsStatus, '', null); return; }
    setStatus(el.feedsStatus, 'обновление…');
    var pending = settings.feeds.length;
    var done = function () {
      pending -= 1;
      if (pending <= 0) setStatus(el.feedsStatus, 'готово', true);
    };
    settings.feeds.forEach(function (feed) {
      loadFeed(feed).then(done, done);
    });
  }

  // ---------------- Настройки ----------------
  function persistSettings() {
    window.api.setSettings(settings);
  }

  function addFeed(url) {
    url = url.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url)) {
      setStatus(el.feedsStatus, 'Введите полный URL (http:// или https://)', false);
      return;
    }
    var exists = settings.feeds.some(function (f) { return f.url === url; });
    if (exists) { setStatus(el.feedsStatus, 'Эта лента уже добавлена', false); return; }
    settings.feeds.push({ url: url, title: '' });
    persistSettings();
    renderFeeds();
    el.feedInput.value = '';
    setStatus(el.feedsStatus, 'добавлена, загружаю…');
    loadFeed(settings.feeds[settings.feeds.length - 1]);
  }

  function applyInterval() {
    var ms = parseInt(el.interval.value, 10) || 0;
    settings.intervalMs = ms;
    persistSettings();
    if (refreshTimer) { clearInterval(refreshTimer); refreshTimer = null; }
    if (ms > 0) refreshTimer = setInterval(refreshAll, ms);
  }

  function refreshAll() {
    loadCbr();
    loadWeather();
    loadAllFeeds();
  }

  async function init() {
    settings = await window.api.getSettings();
    el.interval.value = String(settings.intervalMs);
    el.cityInput.value = settings.city || 'Москва';
    renderFeeds();

    el.cbrFilter.addEventListener('input', renderCbr);
    el.addFeed.addEventListener('click', function () { addFeed(el.feedInput.value); });
    el.feedInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') addFeed(el.feedInput.value);
    });
    el.refreshAll.addEventListener('click', refreshAll);
    el.interval.addEventListener('change', applyInterval);
    el.cityApply.addEventListener('click', applyCity);
    el.cityInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') applyCity();
    });

    loadCbr();
    loadWeather();
    settings.feeds.forEach(function (feed) { loadFeed(feed); });
    applyInterval();
  }

  init();
})();
