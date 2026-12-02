'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { resolveAssetPath } = require('./paths.cjs');
const root = path.resolve('test-shop');

test('главная страница и изображения доступны без интернета', () => {
  assert.equal(resolveAssetPath('strawberry://shop/', root), path.join(root, 'index.html'));
  assert.equal(resolveAssetPath('strawberry://shop/assets/hero.png', root), path.join(root, 'assets', 'hero.png'));
  assert.equal(resolveAssetPath('strawberry://shop/app.js?v=1#x', root), path.join(root, 'app.js'));
});

test('служебные файлы, другие адреса и выход за папку недоступны', () => {
  for (const address of [
    'https://example.com/index.html', 'strawberry://other/index.html',
    'strawberry://shop/package.json', 'strawberry://shop/.git/config',
    'strawberry://shop/desktop/main.cjs', 'strawberry://shop/../package.json',
    'strawberry://shop/assets/%2e%2e%2fpackage.json',
    'strawberry://shop/assets/..%5cpackage.json', 'strawberry://shop/%zz',
    'strawberry://user:password@shop/index.html'
  ]) assert.equal(resolveAssetPath(address, root), null, address);
});
