'use strict';
const { contextBridge, ipcRenderer } = require('electron');

// Безопасный мост между renderer и main (contextIsolation включён).
contextBridge.exposeInMainWorld('api', {
  fetchCbr: function () { return ipcRenderer.invoke('cbr:fetch'); },
  fetchRss: function (url) { return ipcRenderer.invoke('rss:fetch', url); },
  fetchWeather: function (payload) { return ipcRenderer.invoke('weather:fetch', payload); },
  getSettings: function () { return ipcRenderer.invoke('settings:get'); },
  setSettings: function (settings) { return ipcRenderer.invoke('settings:set', settings); },
  openLink: function (url) { return ipcRenderer.invoke('link:open', url); }
});
