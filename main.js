'use strict';
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { fetchCbr, fetchRss, fetchWeather, fetchWeatherByCity } = require('./lib/data');

let mainWindow = null;

function settingsPath() {
  return path.join(app.getPath('userData'), 'settings.json');
}

function loadSettings() {
  try {
    const s = JSON.parse(fs.readFileSync(settingsPath(), 'utf8'));
    if (!Array.isArray(s.feeds)) s.feeds = [];
    if (typeof s.intervalMs !== 'number' || s.intervalMs < 0) s.intervalMs = 300000;
    if (typeof s.city !== 'string' || !s.city) s.city = 'Москва';
    if (!s.weatherLocation || typeof s.weatherLocation !== 'object') s.weatherLocation = null;
    return s;
  } catch (e) {
    return { feeds: [], intervalMs: 300000, city: 'Москва', weatherLocation: null };
  }
}

function saveSettings(settings) {
  fs.mkdirSync(path.dirname(settingsPath()), { recursive: true });
  fs.writeFileSync(settingsPath(), JSON.stringify(settings, null, 2), 'utf8');
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 940,
    minHeight: 600,
    title: 'Дашборд: RSS + ЦБ РФ + погода',
    backgroundColor: '#0f1220',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.removeMenu();
  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  mainWindow.webContents.setWindowOpenHandler(function (details) {
    shell.openExternal(details.url);
    return { action: 'deny' };
  });

  mainWindow.on('closed', function () { mainWindow = null; });
}

// Все сетевые запросы выполняются здесь (в main), поэтому CORS не мешает.
ipcMain.handle('cbr:fetch', function () { return fetchCbr(); });
ipcMain.handle('rss:fetch', function (event, url) {
  if (typeof url !== 'string') throw new Error('Некорректный URL ленты');
  return fetchRss(url);
});
ipcMain.handle('weather:fetch', function (event, payload) {
  payload = payload || {};
  if (typeof payload.city === 'string' && payload.city.trim()) {
    return fetchWeatherByCity(payload.city.trim());
  }
  if (payload.latitude != null && payload.longitude != null) {
    return fetchWeather({
      name: payload.name || '',
      latitude: payload.latitude,
      longitude: payload.longitude
    });
  }
  throw new Error('Нужен город или координаты');
});
ipcMain.handle('settings:get', function () { return loadSettings(); });
ipcMain.handle('settings:set', function (event, settings) { saveSettings(settings); return true; });
ipcMain.handle('link:open', function (event, url) {
  if (typeof url === 'string' && /^https?:\/\//i.test(url)) shell.openExternal(url);
  return true;
});

app.whenReady().then(function () {
  createWindow();
  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit();
});
