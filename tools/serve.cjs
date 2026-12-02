'use strict';

// Простой локальный сервер для запуска сайта в обычном браузере.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { resolveAssetPath } = require('../desktop/paths.cjs');
const root = path.join(__dirname, '..');
const port = 8765;
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((request, response) => {
  const file = resolveAssetPath('strawberry://shop' + request.url, root);
  if (!file || !['GET', 'HEAD'].includes(request.method)) { response.writeHead(404); response.end('Не найдено'); return; }
  fs.readFile(file, (error, data) => {
    if (error) { response.writeHead(404); response.end('Не найдено'); return; }
    response.writeHead(200, { 'Content-Type': types[path.extname(file)], 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    response.end(request.method === 'HEAD' ? undefined : data);
  });
});
server.on('error', error => {
  console.error(error.code === 'EADDRINUSE' ? 'Порт 8765 уже занят. Закройте прежний локальный сервер и повторите запуск.' : error.message);
  process.exitCode = 1;
});
server.listen(port, '127.0.0.1', () => console.log(`Магазин работает: http://127.0.0.1:${port}\nДля остановки нажмите Ctrl+C.`));
