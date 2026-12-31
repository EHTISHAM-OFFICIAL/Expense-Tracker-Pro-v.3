const test = require('node:test'), assert = require('node:assert');
const Receipt = require('../assets/js/app/app-receipt.js');
const today = '2026-12-31';
const read = (text, currency) => Receipt.read(text, { today, currency });

test('a shop receipt gives shop, total, date, payment, category and items', () => {
    const r = read(`AL FATAH SUPER STORE
Main Boulevard, Gulberg, Lahore
Tel: 042-35761234
Date: 28/12/2026 18:42
Invoice No: 0045821
Milk Pack 1L        290.00
2 Brown Bread       180.00
Subtotal            470.00
GST 18%              84.60
GRAND TOTAL         554.60
Cash                600.00
Change               45.40`);
    assert.strictEqual(r.merchant, 'Al Fatah Super Store');
    assert.strictEqual(r.amount, 554.6);
    assert.ok(r.sure);
    assert.strictEqual(r.date, '2026-12-28');
    assert.strictEqual(r.payment, 'cash');
    assert.strictEqual(r.category, 'shopping');
    assert.deepStrictEqual(r.items, [{ name: 'Milk Pack 1L', amount: 290 }, { name: 'Brown Bread', amount: 180 }]);
});

test('the total is found without decimals, on the next line or with a gap in it', () => {
    assert.strictEqual(read('Cafe\nTotal Rs 1,250/-\nCash 2000').amount, 1250);
    assert.strictEqual(read('Cafe\nNET PAYABLE\n980\nTendered 1000').amount, 980);
    assert.strictEqual(read('Cafe\nGRAND TOTAL 5, 074.00').amount, 5074);
    assert.strictEqual(read('Cafe\nTota1: 45O.OO').amount, 450);
    assert.strictEqual(read('Cafe\nSub Total 900\nTotal Items 3\nTotal 1050').amount, 1050);
});

test('phone, card, time and tax numbers are not taken for money', () => {
    const r = read('Shop\nTel 03001234567\nNTN 1234567-8\nTea 120\nCard No 4111111111111111\nTime 14:35');
    assert.strictEqual(r.amount, 120);
    assert.ok(!r.sure);
});

test('dates: day first here, month first for dollars, never in the future', () => {
    assert.strictEqual(read('03/04/2026').date, '2026-04-03');
    assert.strictEqual(read('03/04/2026', 'USD').date, '2026-03-04');
    assert.strictEqual(read('12 Dec 2026').date, '2026-12-12');
    assert.strictEqual(read('Dec 5, 2026').date, '2026-12-05');
    assert.strictEqual(read('2026-11-09').date, '2026-11-09');
    assert.strictEqual(read('05/05/2027').date, '');
    assert.strictEqual(read('31/02/2026').date, '');
});

test('nothing is invented from unreadable text', () => {
    assert.deepStrictEqual(read('~~ | . ,'), { merchant: '', amount: 0, sure: false, others: [], date: '', payment: '', category: '', items: [] });
});

// A picture of a receipt: light paper on a dark table with rows of print
function picture({ paper = [50, 30, 140, 260], table = 45, white = 240, spot = false, lean = 0 } = {}) {
    const width = 240, height = 320, data = new Uint8ClampedArray(width * height * 4);
    const [px, py, pw, ph] = paper, t = Math.tan(lean * Math.PI / 180);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const u = x + (y - 160) * t, v = y - (x - 120) * t;
        let g = table;
        if (u >= px && u < px + pw && v >= py && v < py + ph) {
            g = white;
            if (v > py + 10 && v < py + ph - 10 && (v - py) % 12 < 4 && u > px + 12 && u < px + pw - 12 && (u | 0) % 7 < 4) g = 30;
            if (spot && (x - 120) ** 2 + (y - 160) ** 2 < 40 ** 2) g = 255;
        }
        data.set([g, g, g, 255], (y * width + x) * 4);
    }
    return { data, width, height };
}
const advice = (options, extra) => Receipt.advise(Receipt.measure(picture(options)), extra).code;

test('the guide names what is wrong with a picture', () => {
    assert.strictEqual(advice(), 'ready');
    assert.strictEqual(advice({ table: 10, white: 70 }), 'dark');
    assert.strictEqual(advice({ paper: [0, 0, 0, 0], table: 130 }), 'none');
    assert.strictEqual(advice({ paper: [90, 120, 60, 90] }), 'far');
    assert.strictEqual(advice({ paper: [50, 0, 140, 320] }), 'cut');
    assert.strictEqual(advice({ paper: [6, 60, 130, 200] }), 'aside');
    assert.strictEqual(advice({ lean: 18, paper: [60, 40, 120, 240] }), 'tilt');
    assert.strictEqual(advice({ spot: true }), 'glare');
    assert.strictEqual(advice({}, { moved: 20 }), 'moving');
    assert.strictEqual(advice({}, { crisp: 0.02 }), 'blur');
});

test('sharpness falls when a picture is blurred, and lean is measured', () => {
    const sharp = picture(), soft = picture();
    for (let n = 0; n < 4; n++) {
        const from = soft.data.slice();
        for (let i = 4; i < soft.data.length - 4; i++) soft.data[i] = (from[i - 4] + from[i] * 2 + from[i + 4]) / 4;
    }
    assert.ok(Receipt.sharpness(soft) < Receipt.sharpness(sharp) / 2);
    const leaning = Receipt.skew(Receipt.clean(picture({ lean: -5, paper: [20, 20, 200, 280] }), true));
    assert.ok(Math.abs(Math.abs(leaning) - 5) <= 1, `lean ${leaning}`);
});
