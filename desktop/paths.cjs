'use strict';

const path = require('node:path');
const PAGES = new Set(['index.html', 'app.js', 'products.js', 'styles.css']);

// Приложение открывает только свои страницы и изображения.
function resolveAssetPath(address, root) {
  try {
    const url = new URL(address);
    if (url.protocol !== 'strawberry:' || url.hostname !== 'shop' || url.username || url.password || url.port) return null;
    const name = decodeURIComponent(url.pathname).replace(/^\//, '') || 'index.html';
    if (!PAGES.has(name) && !/^assets\/[a-z-]+\.(png|svg)$/.test(name)) return null;
    return path.join(root, ...name.split('/'));
  } catch { return null; }
}

module.exports = { resolveAssetPath };
