'use strict';

// Оболочка приложения: локальные страницы, отдельное окно и сохранение данных.
const { app, BrowserWindow, Menu, dialog, net, protocol, session, shell } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { resolveAssetPath } = require('./paths.cjs');
const root = path.join(__dirname, '..');
let window;

app.setName('Клубничная мечта');
app.setPath('userData', path.join(app.getPath('appData'), 'StrawberryDream'));
protocol.registerSchemesAsPrivileged([
  { scheme: 'strawberry', privileges: { standard: true, secure: true, supportFetchAPI: true } }
]);

function openExternal(address) {
  try {
    const url = new URL(address);
    if (['https:', 'mailto:'].includes(url.protocol)) shell.openExternal(url.href).catch(() => {});
  } catch { /* Неверную ссылку не открываем. */ }
}

function createWindow() {
  window = new BrowserWindow({
    title: 'Клубничная мечта', width: 1250, height: 850, minWidth: 390, minHeight: 600,
    backgroundColor: '#fffafb', icon: path.join(__dirname, 'berry.png'),
    autoHideMenuBar: true,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true }
  });
  window.webContents.setWindowOpenHandler(({ url }) => { openExternal(url); return { action: 'deny' }; });
  window.webContents.on('will-navigate', (event, address) => {
    if (!resolveAssetPath(address, root)) { event.preventDefault(); openExternal(address); }
  });
  window.on('closed', () => { window = null; });
  window.loadURL('strawberry://shop/index.html');
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (window) { if (window.isMinimized()) window.restore(); window.focus(); }
  });
  app.whenReady().then(() => {
    protocol.handle('strawberry', request => {
      const file = resolveAssetPath(request.url, root);
      if (!file || !['GET', 'HEAD'].includes(request.method)) return new Response('Не найдено', { status: 404 });
      return net.fetch(pathToFileURL(file).href).catch(() => new Response('Не найдено', { status: 404 }));
    });
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      { label: 'Файл', submenu: [{ label: 'Обновить окно', role: 'reload' }, { type: 'separator' }, { label: 'Выход', role: 'quit' }] },
      { label: 'Правка', submenu: [{ label: 'Копировать', role: 'copy' }, { label: 'Вставить', role: 'paste' }, { label: 'Выделить всё', role: 'selectAll' }] }
    ]));
    createWindow();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  }).catch(error => { dialog.showErrorBox('Не удалось открыть магазин', error.message); app.quit(); });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
