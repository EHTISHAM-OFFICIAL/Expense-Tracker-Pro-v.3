// The receipt scanner with a pretend camera and a pretend text reader.
const H = require('./h'), assert = require('assert');
const results = [];
const t = async (name, fn) => { try { await fn(); results.push('PASS ' + name); } catch (e) { results.push('FAIL ' + name + ': ' + e.message.split('\n').slice(0, 4).join(' | ')); } };

const TEXT = 'AL FATAH SUPER STORE\nDate: 28/12/2026\nMilk 290.00\nBread 180.00\nGRAND TOTAL 470.00\nCash 500.00';
function pretend() {
    window.__scene = 'good';
    window.__tracks = [];
    window.__ocr = { runs: 0, ended: 0, text: null };
    const paint = () => {
        const c = document.createElement('canvas');
        c.width = 720; c.height = 960;
        const g = c.getContext('2d');
        g.fillStyle = '#33291f'; g.fillRect(0, 0, 720, 960);
        g.fillStyle = '#efede7'; g.fillRect(130, 90, 460, 780);
        g.fillStyle = '#1c1c1c'; g.font = 'bold 30px monospace';
        for (let i = 0; i < 16; i++) g.fillText('ITEM NAME    ' + (100 + i * 7) + '.00', 160, 150 + i * 44);
        if (window.__scene === 'dark') { g.fillStyle = 'rgba(0,0,0,.85)'; g.fillRect(0, 0, 720, 960); }
        return c;
    };
    navigator.mediaDevices.getUserMedia = async () => {
        if (window.__scene === 'denied') throw new DOMException('no', 'NotAllowedError');
        const c = document.createElement('canvas');
        c.width = 720; c.height = 960;
        const g = c.getContext('2d');
        const draw = () => g.drawImage(paint(), 0, 0);
        draw();
        setInterval(draw, 100);
        const stream = c.captureStream(10);
        window.__tracks.push(...stream.getTracks());
        return stream;
    };
    window.__photo = () => paint().toDataURL('image/png');
    window.Tesseract = {
        createWorker: async () => ({
            setParameters: async () => {},
            recognize: async () => { window.__ocr.runs++; return { data: { text: window.__ocr.text, confidence: 91 } }; },
            terminate: async () => { window.__ocr.ended++; }
        })
    };
}

(async () => {
    const h = await H(8781);
    const p = await h.fresh({ schemaVersion: 2, currency: 'PKR', finance: { lastYearSeen: new Date().getFullYear() } }, {},
        { viewport: { width: 390, height: 800 } });
    await p.addInitScript(pretend);
    await h.ready(p);
    await p.evaluate(text => { window.__ocr.text = text.replace('28/12/2026', `01/01/${new Date().getFullYear()}`); }, TEXT);
    const view = () => p.getAttribute('#receiptScannerModal', 'data-view');
    const live = () => p.evaluate(() => window.__tracks.filter(x => x.readyState === 'live').length);
    const says = async pattern => p.waitForFunction(s => new RegExp(s).test(document.getElementById('scanMessage').textContent), pattern, { timeout: 8000 });
    const value = id => p.inputValue(`#${id}`);
    const scan = async () => { await p.evaluate(() => tracker.openAddModal()); await p.click('#scanReceiptBtn'); };

    await t('a good view is captured by itself, read and reviewed', async () => {
        await scan();
        await p.waitForFunction(() => document.getElementById('receiptScannerModal').dataset.view === 'results', null, { timeout: 15000 });
        assert.strictEqual(await value('scanMerchant'), 'Al Fatah Super Store');
        assert.strictEqual(await value('scanAmount'), '470');
        assert.strictEqual(await value('scanCategory'), 'shopping');
        assert.strictEqual(await live(), 0, 'camera left on');
    });
    await t('corrected details reach the form, with the items and photo', async () => {
        await p.fill('#scanAmount', '465.5');
        await p.check('#scanAddItems');
        await p.click('#useExtractedDataBtn');
        assert.strictEqual(await value('amount'), '465.50');
        assert.strictEqual(await value('description'), 'Al Fatah Super Store');
        assert.strictEqual(await value('paymentMethod'), 'cash');
        assert.match(await value('notes'), /Milk: .*290/);
        await p.click('#expenseForm button[type="submit"]');
        const saved = await p.evaluate(() => tracker.expenses[0]);
        assert.strictEqual(saved.amount, 465.5);
        assert.ok(saved.receiptImage.startsWith('data:image/jpeg'));
        assert.ok(saved.receiptImage.length < 300000);
        assert.strictEqual(saved.ocrData.merchant, 'Al Fatah Super Store');
    });
    await t('a dark view warns and is not captured', async () => {
        await p.evaluate(() => { window.__scene = 'dark'; });
        await scan();
        await says('Too dark');
        await p.waitForTimeout(2500);
        assert.strictEqual(await view(), 'camera');
        await p.click('#closeScannerBtn');
        assert.strictEqual(await live(), 0, 'camera left on');
        await p.evaluate(() => tracker.closeModal());
    });
    await t('with Auto off the photo waits for the button, and a bad one is flagged before reading', async () => {
        await scan();
        await p.uncheck('#scanAuto');
        await says('Too dark');
        const before = await p.evaluate(() => window.__ocr.runs);
        await p.click('#captureBtn');
        assert.strictEqual(await view(), 'review');
        assert.match(await p.textContent('#scanWarnings'), /dark/);
        assert.strictEqual(await p.evaluate(() => window.__ocr.runs), before);
        await p.click('#scanRetake');
        assert.strictEqual(await view(), 'camera');
        await p.click('#closeScannerBtn');
        await p.evaluate(() => { localStorage.removeItem('etp_scan_auto'); window.__scene = 'good'; tracker.closeModal(); });
    });
    await t('a blocked camera still allows an uploaded photo', async () => {
        const photo = await p.evaluate(() => window.__photo());
        await p.evaluate(() => { window.__scene = 'denied'; });
        await scan();
        await says('permission');
        await p.setInputFiles('#receiptUpload', { name: 'r.png', mimeType: 'image/png', buffer: Buffer.from(photo.split(',')[1], 'base64') });
        await p.waitForFunction(() => document.getElementById('receiptScannerModal').dataset.view === 'results', null, { timeout: 15000 });
        await p.click('#closeScannerBtn');
        await p.evaluate(() => tracker.closeModal());
    });
    await t('a file that is not a picture is refused politely', async () => {
        await scan();
        await p.setInputFiles('#receiptUpload', { name: 'r.png', mimeType: 'image/png', buffer: Buffer.from('nonsense') });
        await says('could not be opened');
        await p.click('#closeScannerBtn');
        await p.evaluate(() => { window.__scene = 'good'; tracker.closeModal(); });
    });
    await t('scanning while editing changes that expense instead of adding one', async () => {
        const count = await p.evaluate(() => tracker.expenses.length);
        await p.evaluate(() => { tracker.openEditModal(tracker.expenses[0].id); document.getElementById('notes').value = 'keep me'; });
        await p.click('#scanReceiptBtn');
        await p.waitForFunction(() => document.getElementById('receiptScannerModal').dataset.view === 'results', null, { timeout: 15000 });
        await p.click('#useExtractedDataBtn');
        assert.strictEqual(await value('notes'), 'keep me');
        await p.click('#expenseForm button[type="submit"]');
        assert.strictEqual(await p.evaluate(() => tracker.expenses.length), count);
        assert.strictEqual(await p.evaluate(() => tracker.expenses[0].amount), 470);
    });
    await t('text from a receipt is shown as text, never run', async () => {
        await p.evaluate(() => { window.__ocr.text = '<img src=x onerror=window.__pwned=1> Shop\nTea <img src=x onerror=window.__pwned=1> 50.00\nTotal 50.00'; });
        await scan();
        await p.waitForFunction(() => document.getElementById('receiptScannerModal').dataset.view === 'results', null, { timeout: 15000 });
        await p.waitForTimeout(300);
        assert.strictEqual(await p.evaluate(() => window.__pwned || document.querySelectorAll('#ocrData img').length), 0);
        await p.click('#closeScannerBtn');
    });

    console.log(results.join('\n'));
    if (results.some(r => r.startsWith('FAIL')) || h.errs.length) process.exitCode = 1;
    console.log('page errors:', h.errs);
    await h.b.close();
    h.srv.close();
})();
