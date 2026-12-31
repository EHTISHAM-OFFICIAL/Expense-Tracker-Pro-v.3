const test = require('node:test');
const assert = require('node:assert');
const Backup = require('../assets/js/app/app-backup.js');

const text = JSON.stringify({ expenses: [{ description: 'چائے secret-shop', amount: 120.5 }] });

test('a protected backup opens only with its password and hides what it holds', async () => {
    const locked = await Backup.encrypt(text, 'correct horse ۱');
    assert.doesNotMatch(locked, /secret-shop|120\.5|expenses/);
    const file = JSON.parse(locked);
    assert.ok(Backup.isProtected(file));
    assert.equal(await Backup.decrypt(file, 'correct horse ۱'), text);
    await assert.rejects(Backup.decrypt(file, 'correct horse 1'), { message: 'password' });
});

test('each backup gets a new salt and IV', async () => {
    const [a, b] = (await Promise.all([Backup.encrypt(text, 'password1'), Backup.encrypt(text, 'password1')])).map(JSON.parse);
    assert.notEqual(a.salt, b.salt);
    assert.notEqual(a.iv, b.iv);
    assert.notEqual(a.data, b.data);
});

test('damaged or tampered files are refused', async () => {
    const file = JSON.parse(await Backup.encrypt(text, 'password1'));
    const flipped = (file.data[0] === 'A' ? 'B' : 'A') + file.data.slice(1);
    await assert.rejects(Backup.decrypt({ ...file, data: flipped }, 'password1'), { message: 'password' });
    for (const change of [{ data: '%%' }, { data: undefined }, { iv: 'AAAA' }, { iterations: 1 }, { iterations: 1e12 }, { version: 2 }]) {
        await assert.rejects(Backup.decrypt({ ...file, ...change }, 'password1'), { message: 'damaged' });
    }
    assert.ok(!Backup.isProtected({ expenses: [] }));
    assert.ok(!Backup.isProtected([]));
});
