const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const shell = [...read('sw.js').match(/const SHELL = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);

test('every file the service worker stores exists', () => {
    shell.filter(file => file !== './').forEach(file => assert.ok(fs.existsSync(path.join(root, file)), file));
});

test('every local script and stylesheet of both pages is stored', () => {
    ['index.html', 'login.html'].forEach(page => {
        [...read(page).matchAll(/(?:src|href)="(assets\/[^"]+\.(?:js|css))"/g)].forEach(([, file]) =>
            assert.ok(shell.includes(file), `${file} is missing from sw.js`));
    });
});

test('the manifest is valid and its icons exist', () => {
    const manifest = JSON.parse(read('manifest.webmanifest'));
    assert.ok(shell.includes(manifest.start_url.replace('./', '')));
    manifest.icons.forEach(icon => assert.ok(fs.existsSync(path.join(root, icon.src)), icon.src));
});
