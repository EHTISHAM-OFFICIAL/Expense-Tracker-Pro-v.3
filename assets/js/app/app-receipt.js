// app-receipt.js — Reading receipts: judging the picture, cleaning it up and
// picking out the shop, total, date and items from the text.
// Pure functions: they take numbers and text and touch nothing, so they can be tested on their own.

(function (root) {
    // ================= The picture =================
    // `image` is { data (RGBA), width, height }, as a canvas gives it.

    const toGray = ({ data, width, height }) => {
        const gray = new Uint8ClampedArray(width * height);
        for (let i = 0, j = 0; i < gray.length; i++, j += 4)
            gray[i] = (data[j] * 77 + data[j + 1] * 150 + data[j + 2] * 29) >> 8;
        return gray;
    };

    const histogram = gray => {
        const counts = new Array(256).fill(0);
        for (let i = 0; i < gray.length; i++) counts[gray[i]]++;
        return counts;
    };
    const percentile = (counts, total, share) => {
        let seen = 0;
        for (let v = 0; v < 256; v++) { seen += counts[v]; if (seen >= total * share) return v; }
        return 255;
    };
    // Otsu: the brightness that best separates dark from light
    const otsu = counts => {
        const total = counts.reduce((a, b) => a + b, 0);
        const sum = counts.reduce((a, c, v) => a + c * v, 0);
        let below = 0, belowSum = 0, best = 0, cut = 127;
        for (let v = 0; v < 256; v++) {
            below += counts[v];
            belowSum += v * counts[v];
            if (!below || below === total) continue;
            const gap = belowSum / below - (sum - belowSum) / (total - below);
            const score = below * (total - below) * gap * gap;
            if (score > best) { best = score; cut = v; }
        }
        return cut;
    };

    // The largest light, colourless patch: that is where a receipt is
    function findPaper(image, gray) {
        const { data, width, height } = image;
        const cut = Math.max(90, otsu(histogram(gray)));
        const light = new Uint8Array(width * height);
        for (let i = 0; i < light.length; i++) {
            const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
            light[i] = gray[i] >= cut && Math.max(r, g, b) - Math.min(r, g, b) < 70 ? 1 : 0;
        }
        const label = new Int32Array(width * height), queue = new Int32Array(width * height);
        let best = null, mark = 0;
        for (let start = 0; start < light.length; start++) {
            if (!light[start] || label[start]) continue;
            label[start] = ++mark;
            let head = 0, tail = 0;
            queue[tail++] = start;
            let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, minX = width, minY = height, maxX = 0, maxY = 0;
            while (head < tail) {
                const i = queue[head++], x = i % width, y = (i - x) / width;
                sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y;
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
                const near = [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width];
                for (const n of near)
                    if (n >= 0 && n < light.length && light[n] && !label[n]) { label[n] = mark; queue[tail++] = n; }
            }
            if (!best || tail > best.count) best = { count: tail, sx, sy, sxx, syy, sxy, minX, minY, maxX, maxY };
        }
        if (!best) return null;
        const { count } = best, cx = best.sx / count, cy = best.sy / count;
        const vx = best.sxx / count - cx * cx, vy = best.syy / count - cy * cy, vxy = best.sxy / count - cx * cy;
        const spread = Math.sqrt((vx - vy) ** 2 + 4 * vxy * vxy);
        // Lean of the long side away from upright or flat, in degrees. Square shapes have none.
        const axis = 0.5 * Math.atan2(2 * vxy, vx - vy) * 180 / Math.PI;
        const lean = (vx + vy + spread) / Math.max(1, vx + vy - spread) > 1.6 ? ((axis + 45 + 180) % 90) - 45 : 0;
        return {
            area: count / (width * height),
            x: best.minX / width, y: best.minY / height,
            w: (best.maxX - best.minX + 1) / width, h: (best.maxY - best.minY + 1) / height,
            cx: cx / width, cy: cy / height, lean
        };
    }

    // Share of pixels on a sharp edge inside a box given as fractions. Print makes many.
    function edgeShare(gray, width, height, box) {
        const x0 = Math.max(0, Math.floor(box.x * width)), x1 = Math.min(width - 1, Math.ceil((box.x + box.w) * width));
        const y0 = Math.max(0, Math.floor(box.y * height)), y1 = Math.min(height - 1, Math.ceil((box.y + box.h) * height));
        let edges = 0, total = 0;
        for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
                const i = y * width + x;
                if (Math.abs(gray[i] - gray[i + 1]) + Math.abs(gray[i] - gray[i + width]) > 45) edges++;
                total++;
            }
        }
        return total ? edges / total : 0;
    }

    // How crisp the fine detail is, measured against the contrast there is. Blur lowers it.
    function sharpness(image) {
        const gray = toGray(image), { width, height } = image;
        let n = 0, lap = 0, lap2 = 0, sum = 0, sum2 = 0;
        for (let y = 1; y < height - 1; y++) {
            for (let x = 1; x < width - 1; x++) {
                const i = y * width + x;
                const v = 4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - width] - gray[i + width];
                lap += v; lap2 += v * v; sum += gray[i]; sum2 += gray[i] * gray[i]; n++;
            }
        }
        if (!n) return 0;
        const contrast = sum2 / n - (sum / n) ** 2;
        return contrast < 60 ? 0 : (lap2 / n - (lap / n) ** 2) / contrast;
    }

    const motion = (gray, before) => {
        if (!before || before.length !== gray.length) return 0;
        let sum = 0;
        for (let i = 0; i < gray.length; i++) sum += Math.abs(gray[i] - before[i]);
        return sum / gray.length;
    };

    // Everything the guide needs to know about one frame
    function measure(image) {
        const gray = toGray(image), { width, height } = image;
        const counts = histogram(gray), total = gray.length;
        const paper = findPaper(image, gray);
        let paperMid = 0, blown = 0;
        if (paper) {
            const box = new Array(256).fill(0);
            let n = 0;
            for (let y = Math.floor(paper.y * height); y < (paper.y + paper.h) * height; y++)
                for (let x = Math.floor(paper.x * width); x < (paper.x + paper.w) * width; x++) { box[gray[y * width + x]]++; n++; }
            paperMid = percentile(box, n, 0.5);
            blown = n ? (box[253] + box[254] + box[255]) / n : 0;
        }
        const band = 0.04;
        const sides = paper ? {
            left: paper.x < 0.015 && edgeShare(gray, width, height, { x: 0, y: paper.y, w: band, h: paper.h }) > 0.05,
            right: paper.x + paper.w > 0.985 && edgeShare(gray, width, height, { x: 1 - band, y: paper.y, w: band, h: paper.h }) > 0.05,
            top: paper.y < 0.015 && edgeShare(gray, width, height, { x: paper.x, y: 0, w: paper.w, h: band }) > 0.05,
            bottom: paper.y + paper.h > 0.985 && edgeShare(gray, width, height, { x: paper.x, y: 1 - band, w: paper.w, h: band }) > 0.05
        } : {};
        return {
            gray, paper, sides,
            light: percentile(counts, total, 0.98),
            dim: percentile(counts, total, 0.5),
            paperMid, blown,
            text: paper ? edgeShare(gray, width, height, paper) : 0
        };
    }

    const PROBLEMS = {
        dark: ['light', 'Too dark. Move into the light or turn on the torch.'],
        bright: ['light', 'Too bright. Move out of direct light.'],
        none: ['frame', 'Receipt not visible. Place it on a darker surface, inside the frame.'],
        far: ['frame', 'Too far away. Move closer until the receipt fills the frame.'],
        cut: ['frame', 'Part of the receipt is cut off. Move back a little.'],
        tilt: ['frame', 'Receipt is tilted. Line it up with the frame.'],
        aside: ['frame', 'Receipt is out of range. Move it to the middle of the frame.'],
        glare: ['glare', 'Light reflection on the receipt. Tilt the phone or move the light.'],
        moving: ['focus', 'Hold the phone still.'],
        blur: ['focus', 'Picture is blurry. Hold still, about a hand’s length away.']
    };

    // The one thing to tell the person now, most important first. `crisp` and
    // `moved` come from sharpness() and motion(); leave them out for a still photo.
    function advise(seen, { crisp, moved } = {}) {
        const found = [];
        const p = seen.paper;
        if (seen.light < 110) found.push('dark');
        if (seen.dim > 240 && seen.text < 0.02) found.push('bright');
        if (!p || p.area < 0.06 || seen.text < 0.015) found.push('none');
        else {
            if (p.w < 0.38 && p.h < 0.6) found.push('far');
            if (Object.values(seen.sides).some(Boolean)) found.push('cut');
            if (Math.abs(p.lean) > 11) found.push('tilt');
            if (Math.abs(p.cx - 0.5) > 0.2 || Math.abs(p.cy - 0.5) > 0.24) found.push('aside');
            // A hot spot far brighter than the rest of the paper
            if (seen.blown > 0.04 && seen.paperMid < 248) found.push('glare');
        }
        if (moved > 9) found.push('moving');
        if (crisp !== undefined && crisp < 0.16) found.push('blur');
        const code = found[0] || 'ready';
        const failed = new Set(found.map(key => PROBLEMS[key][0]));
        return {
            code,
            message: PROBLEMS[code]?.[1] || 'Looks good. Hold still…',
            problems: found,
            checks: { light: !failed.has('light'), glare: !failed.has('glare'), focus: !failed.has('focus'), frame: !failed.has('frame') }
        };
    }

    // ---- Cleaning a picture up for reading ----

    // Evens out shadows: each pixel against the average around it. With `hard`,
    // the result is pure black and white.
    function clean(image, hard = false) {
        const gray = toGray(image), { width, height } = image;
        const sums = new Float64Array((width + 1) * (height + 1));
        for (let y = 0; y < height; y++) {
            let row = 0;
            for (let x = 0; x < width; x++) {
                row += gray[y * width + x];
                sums[(y + 1) * (width + 1) + x + 1] = sums[y * (width + 1) + x + 1] + row;
            }
        }
        const r = Math.max(8, Math.round(width / 40));
        const out = new Uint8ClampedArray(width * height * 4);
        for (let y = 0; y < height; y++) {
            const y0 = Math.max(0, y - r), y1 = Math.min(height, y + r + 1);
            for (let x = 0; x < width; x++) {
                const x0 = Math.max(0, x - r), x1 = Math.min(width, x + r + 1);
                const mean = (sums[y1 * (width + 1) + x1] - sums[y0 * (width + 1) + x1]
                    - sums[y1 * (width + 1) + x0] + sums[y0 * (width + 1) + x0]) / ((x1 - x0) * (y1 - y0));
                const i = y * width + x;
                let v = hard ? (gray[i] < mean * 0.86 ? 0 : 255) : Math.round(255 - (mean - gray[i]) * 1.6);
                if (!hard && gray[i] >= mean) v = 255;
                out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = v;
                out[i * 4 + 3] = 255;
            }
        }
        return { data: out, width, height };
    }

    // How far the lines of print lean, in degrees. Upright rows give the sharpest profile.
    function skew(image) {
        const gray = toGray(image), { width, height } = image;
        const cut = otsu(histogram(gray));
        const dots = [];
        for (let y = 0; y < height; y += 2)
            for (let x = 0; x < width; x += 2)
                if (gray[y * width + x] <= cut) dots.push(x, y);
        if (dots.length < 200 || dots.length > width * height * 0.25) return 0;
        const score = degrees => {
            const slope = Math.tan(degrees * Math.PI / 180);
            const rows = new Float64Array(height * 2);
            // Only every other dot was taken, so rows are counted two at a time: an upright
            // picture must not look sharper merely because its rows are all even
            for (let i = 0; i < dots.length; i += 2) rows[Math.floor((dots[i + 1] - dots[i] * slope + height / 2) / 2)]++;
            let sum = 0;
            for (const n of rows) if (n) sum += n * n;
            return sum;
        };
        let best = 0, top = score(0);
        const flat = top;
        for (let d = -10; d <= 10; d += 0.5) {
            const s = score(d);
            if (s > top) { top = s; best = d; }
        }
        return top > flat * 1.04 ? best : 0;
    }

    // ================= The words =================

    const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    const pad = n => String(n).padStart(2, '0');

    // Money on a line: "Rs 1,250", "1,250.00", "450/-". Letters that OCR mistakes for digits are put back.
    function amountsOn(line) {
        // "5, 074.00" is one figure that was read with a gap
        const fixed = line.replace(/(\d)\s?,\s?(\d{3})(?!\d)/g, '$1,$2').replace(/(?<![A-Za-z])[\dOoIlS][\dOoIlS.,]*\d[\dOoIlS]*(?![A-Za-z])/g,
            word => word.replace(/[Oo]/g, '0').replace(/[Il]/g, '1').replace(/S/g, '5'));
        const found = [];
        const pattern = /(?<![\d.,:/-])(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:[.,]\d{2})?|\d+)(?![\d:%]|[.,]\d|[/-]\d)/g;
        let match;
        while ((match = pattern.exec(fixed))) {
            const raw = match[1];
            const decimal = /^\d+,\d{2}$/.test(raw) ? raw.replace(',', '.') : raw.replace(/,/g, '');
            const value = Number(decimal);
            // Long bare numbers are phone, tax or card numbers
            if (value > 0 && value < 10000000 && !(/^\d{7,}$/.test(raw)))
                found.push({ value, money: /[.,]\d/.test(raw) || /(rs\.?|pkr|₨|\$|€|£|₹|aed|sar)\s*$/i.test(fixed.slice(0, match.index)) });
        }
        return found;
    }

    const TOTALS = [
        [100, /grand\s*t[o0]ta[l1i]|net\s*payable|total\s*payable|amount\s*payable|(amount|total|balance)\s*due/i],
        [85, /net\s*(total|amount|bill)|bill\s*(total|amount)|total\s*(amount|bill|incl)/i],
        [70, /\bt[o0]ta[l1i]\b|\btota?l\s*[:=]/i],
        [40, /\bamount\b|\bpayable\b/i]
    ];
    const NOT_TOTAL = /sub\s*-?\s*t[o0]ta|total\s*(item|qty|quantity|disc|sav|tax|gst|vat|pcs|units)|(tax|gst|vat|discount)\s*(amount|total)|you\s*saved/i;
    const PAID = /\b(cash|change|tender(ed)?|received|paid|balance\s*return)\b/i;
    const NOISE = /\b(tel|ph|phone|mobile|contact|ntn|strn|gst\s*(no|#)|invoice|receipt\s*(no|#)|bill\s*(no|#)|order|table|token|date|time|card\s*(no|#)|a\/c|account|ref|txn|auth)\b|x{3,}|\*{3,}/i;

    function findTotal(lines) {
        let best = null;
        lines.forEach((line, index) => {
            if (NOT_TOTAL.test(line)) return;
            const rank = TOTALS.find(([, pattern]) => pattern.test(line))?.[0];
            if (!rank) return;
            // The figure can sit on the line below its label
            const amounts = amountsOn(line).length ? amountsOn(line) : amountsOn(lines[index + 1] || '');
            if (!amounts.length) return;
            const value = amounts[amounts.length - 1].value;
            if (!best || rank > best.rank || (rank === best.rank && value >= best.value)) best = { value, rank, index };
        });
        return best;
    }

    function findDate(text, { today, monthFirst }) {
        const year = Number(today.slice(0, 4));
        const make = (y, m, d) => {
            if (y < 100) y += 2000;
            const date = `${y}-${pad(m)}-${pad(d)}`;
            const real = new Date(y, m - 1, d, 12);
            return real.getMonth() === m - 1 && date <= today && y >= year - 3 ? date : null;
        };
        const names = MONTHS.join('|');
        const patterns = [
            [/\b(20\d\d)[-/.](\d{1,2})[-/.](\d{1,2})\b/g, m => make(+m[1], +m[2], +m[3])],
            [/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b/g, m => {
                const a = +m[1], b = +m[2];
                const dayFirst = make(+m[3], b, a), other = make(+m[3], a, b);
                return monthFirst ? other || dayFirst : dayFirst || other;
            }],
            [new RegExp(`\\b(\\d{1,2})[\\s.\\-/]*(${names})[a-z]*[\\s.,\\-/']*(\\d{4}|\\d{2})\\b`, 'gi'),
                m => make(+m[3], MONTHS.indexOf(m[2].toLowerCase()) + 1, +m[1])],
            [new RegExp(`\\b(${names})[a-z]*[\\s.\\-/]*(\\d{1,2})(?:st|nd|rd|th)?[\\s.,\\-/']+(\\d{4}|\\d{2})\\b`, 'gi'),
                m => make(+m[3], MONTHS.indexOf(m[1].toLowerCase()) + 1, +m[2])]
        ];
        for (const [pattern, read] of patterns) {
            for (const match of text.matchAll(pattern)) {
                const date = read(match);
                if (date) return date;
            }
        }
        return '';
    }

    const titleCase = text => text === text.toUpperCase()
        ? text.toLowerCase().replace(/(^|[\s&(-])(\p{L})/gu, (_, gap, letter) => gap + letter.toUpperCase())
        : text;

    function findMerchant(lines) {
        const skip = /receipt|invoice|welcome|thank|copy|customer|cashier|address|road|street|block|phase|boulevard|avenue|chowk|colony|town\b|lahore|karachi|islamabad|rawalpindi|sector|floor|www\.|\.com|@|\b(tel|ph|phone|date|time|ntn|strn|gst)\b|total|qty|price|amount/i;
        let best = null;
        lines.slice(0, 7).forEach((line, index) => {
            const name = line.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}).]+$/gu, '').trim();
            const letters = (name.match(/\p{L}/gu) || []).length;
            if (letters < 3 || letters / name.replace(/\s/g, '').length < 0.6 || skip.test(name)) return;
            // Words of real length, near the top, win over stray marks
            const solid = (name.match(/\p{L}{3,}/gu) || []).join('').length;
            // An address has commas; a shop's sign rarely does
            const score = solid * 2 - index * 14 - (name.match(/,/g) || []).length * 10
                + (/mart|store|super|restaurant|cafe|bakery|pharmacy|sweets|foods|traders|electronics|station/i.test(name) ? 20 : 0);
            if (solid && (!best || score > best.score)) best = { name, score };
        });
        return best ? titleCase(best.name).slice(0, 50) : '';
    }

    function findItems(lines, end) {
        const items = [];
        lines.slice(0, end).forEach(line => {
            if (NOISE.test(line) || PAID.test(line) || TOTALS.some(([, p]) => p.test(line)) || NOT_TOTAL.test(line)
                || /\b(tax|gst|vat|discount|service|tip)\b/i.test(line)) return;
            const match = line.match(/^(.*?\p{L}{2,}.*?)[\s.:-]+(?:rs\.?|pkr|₨|\$)?\s*(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\s*(?:\/-)?$/iu);
            if (!match) return;
            const amount = Number(match[2].replace(/,/g, ''));
            // Drop the quantity and unit price columns from the name
            const name = match[1].replace(/(\s+(\d+(\.\d+)?|[x@×]))+\s*$/i, '').replace(/^\s*\d+\s*[x×.)]?\s+/i, '').trim();
            if (amount > 0 && amount < 1000000 && name.length >= 2 && !/^\d+$/.test(name) && !/\d{1,2}[/-]\d{1,2}/.test(line))
                items.push({ name: name.replace(/\b0(?=[a-z]{2})/g, 'O').slice(0, 40), amount });
        });
        return items.slice(0, 30);
    }

    const CATEGORIES = [
        ['health', /pharma|medic|chemist|clinic|hospital|\blab(s|oratory)?\b|tablet|syrup|capsule|panadol|drug/i],
        ['transport', /petrol|diesel|fuel|\bpso\b|shell|total\s*parco|\bcng\b|uber|careem|indrive|yango|bykea|parking|toll|metro\s*bus|railway/i],
        ['utilities', /electric|k-?electric|lesco|iesco|sngpl|ssgc|gas\s*bill|water\s*bill|internet|ptcl|jazz|zong|telenor|ufone|recharge/i],
        ['education', /book|station|school|college|university|academy|tuition|photocop|print(ing)?\b/i],
        ['entertainment', /cinema|cinepax|movie|game|netflix|spotify|bowling|park\s*ticket/i],
        ['food', /restaurant|cafe|café|coffee|pizza|burger|biryani|bakery|sweets|hotel|tikka|karahi|shawarma|broast|foods?\b|canteen|dhaba|chai|kfc|mcdonald|subway|juice/i],
        ['shopping', /mart|store|super|cash\s*&?\s*carry|mall|garments|fashion|shoes|electronics|mobile|traders|emporium|bazar|bazaar/i]
    ];

    // Everything worth keeping from the text of a receipt. Fields that were not
    // found come back empty rather than guessed, except a clearly marked total.
    function read(text, { today, currency = 'PKR' } = {}) {
        const lines = String(text || '').split('\n').map(l => l.replace(/[|_~]+/g, ' ').replace(/\s+/g, ' ').trim()).filter(l => l.length > 1);
        const all = lines.join('\n');
        const total = findTotal(lines);
        const figures = [];
        lines.forEach(line => {
            if (NOISE.test(line) || PAID.test(line) || findDate(line, { today }) || /\d{1,2}:\d{2}/.test(line)) return;
            amountsOn(line).forEach(a => figures.push(a));
        });
        let amount = total?.value || 0, sure = Boolean(total && total.rank >= 70);
        if (!amount && figures.length) {
            // No total line: the largest figure written like money, else the largest figure
            const money = figures.filter(a => a.money);
            amount = Math.max(...(money.length ? money : figures).map(a => a.value));
        }
        const others = [...new Set(figures.map(a => a.value))].filter(v => v !== amount && v >= amount * 0.2)
            .sort((a, b) => b - a).slice(0, 3);
        const merchant = findMerchant(lines);
        const date = findDate(all, { today, monthFirst: currency === 'USD' });
        const payment = /\b(visa|master\s*card|debit|credit\s*card|card)\b/i.test(all) ? 'card'
            : /bank\s*transfer|raast|\biban\b/i.test(all) ? 'bank'
                : /easy\s*paisa|jazz\s*cash|sada\s*pay|naya\s*pay|\bupi\b/i.test(all) ? 'other'
                    : /\bcash\b(?!\s*(&|and)?\s*carry)(?!ier)/i.test(all) ? 'cash' : '';
        // The shop's own name says more about the category than one item on the list
        const category = (CATEGORIES.find(([, p]) => p.test(merchant)) || CATEGORIES.find(([, p]) => p.test(all)))?.[0] || '';
        const items = findItems(lines, total ? total.index : lines.length).filter(i => !amount || i.amount <= amount);
        return { merchant, amount, sure, others, date, payment, category, items };
    }

    const Receipt = { toGray, otsu, findPaper, sharpness, motion, measure, advise, clean, skew, amountsOn, findDate, read };
    root.Receipt = Receipt;
    if (typeof module !== 'undefined') module.exports = Receipt;
})(typeof window !== 'undefined' ? window : globalThis);
