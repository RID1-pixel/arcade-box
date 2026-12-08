const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('arcadeBoxDesktop', {
  platform: process.platform,
  runtime: 'electron',
});
