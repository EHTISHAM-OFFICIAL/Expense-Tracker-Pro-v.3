// app-lang.js — Urdu, laid out right to left. A choice made per device.
// Only the screen is translated: stored records and backups are never touched.
(function () {
    const KEY = 'etp_lang';
    const EET = EnhancedExpenseTracker.prototype;
    let chosen = 'en';
    try { chosen = localStorage.getItem(KEY) === 'ur' ? 'ur' : 'en'; } catch (error) { /* English */ }

    EET.languageRow = function () {
        return `<label class="st-row"><span>Language / زبان<small>${chosen === 'ur' ? 'کچھ تفصیلی جملے ابھی انگریزی میں ہیں۔' : 'Urdu covers menus, buttons and headings.'}</small></span>
            <select class="form-select" data-language translate="no">
                <option value="en" ${chosen === 'en' ? 'selected' : ''}>English</option>
                <option value="ur" ${chosen === 'ur' ? 'selected' : ''}>اردو</option>
            </select></label>`;
    };
    document.addEventListener('change', event => {
        if (!event.target.matches('[data-language]')) return;
        localStorage.setItem(KEY, event.target.value);
        window.location.reload(); // start clean, so no screen is left half translated
    });

    if (chosen !== 'ur') return;

    document.documentElement.lang = 'ur';
    document.documentElement.dir = 'rtl';
    const font = document.createElement('link');
    font.rel = 'stylesheet';
    font.href = 'https://fonts.googleapis.com/css2?family=Noto+Naskh+Arabic:wght@400;500;600;700&display=swap';
    document.head.appendChild(font);

    const words = new Map((window.ETP_URDU || '').split('\n').filter(line => line.includes('|'))
        .map(line => line.split('|')));

    // Amounts, names and numbers keep their own direction inside an Urdu sentence
    const keep = value => `\u2068${value}\u2069`;
    const word = text => words.get(text) ?? text;

    // Sentences with a changing part
    const patterns = [
        [/^(.+) owes you (.+)$/, (a, b) => `${keep(a)} نے آپ کو ${keep(b)} دینے ہیں`],
        [/^You owe (.+?) (\S*[\d,.]+)$/, (a, b) => `آپ نے ${keep(a)} کو ${keep(b)} دینے ہیں`],
        [/^Due in (\d+) days?$/, n => `${n} دن بعد ادائیگی`],
        [/^Due (today|tomorrow)$/, d => (d === 'today' ? 'آج ادائیگی' : 'کل ادائیگی')],
        [/^In (\d+) days?$/, n => `${n} دن بعد`],
        [/^(\d+) days? ago$/, n => `${n} دن پہلے`],
        [/^(\d+) days?$/, n => `${n} دن`],
        [/^Last (\d+) days$/, n => `پچھلے ${n} دن`],
        [/^Last (\d+) months$/, n => `پچھلے ${n} مہینے`],
        [/^Next (\d+) months$/, n => `اگلے ${n} مہینے`],
        [/^Balance (.+)$/, a => `بقایا ${keep(a)}`],
        [/^Budget: (.+)$/, a => `بجٹ: ${keep(a)}`],
        [/^Target (.+?), (\d+%)$/, (a, p) => `ہدف ${keep(a)}، ${keep(p)}`],
        [/^This year \((.+)\)$/, y => `اس سال (${keep(y)})`],
        [/^Last year \((.+)\)$/, y => `پچھلا سال (${keep(y)})`],
        [/^(.+) used ·$/, p => `${keep(p)} استعمال ·`],
        [/^([\d.]+%) vs last month$/, p => `پچھلے مہینے سے ${keep(p)}`],
        [/^(\d+) records?( · .+)?$/, (n, total) => `${n} اندراجات${total ? keep(total) : ''}`],
        [/^Added (.+) for (.+)$/, (a, b) => `${keep(b)} کے لیے ${keep(a)} درج ہو گیا`],
        [/^Too many tries\. Wait (\d+) seconds?\.$/, n => `بہت زیادہ کوششیں۔ ${n} سیکنڈ انتظار کریں۔`],
        [/^Wrong PIN\. (\d+) tries left\.$/, n => `غلط پن۔ ${n} کوششیں باقی ہیں۔`],
        [/^Saved to (.+)$/, a => `${keep(a)} میں جمع`],
        [/^Showing (\d+) expenses?$/, n => `${n} اخراجات دکھائے جا رہے ہیں`],
        [/^Total: (.+)$/, a => `کل: ${keep(a)}`],
        [/^Spent in (.+)$/, y => `${keep(y)} کا خرچ`],
        [/^Until (.+)$/, d => `${translate(d)} تک`],
        [/^(.+) moved to savings$/, a => `${keep(a)} بچت میں منتقل`],
        [/^Items found \((\d+)\)$/, n => `ملی ہوئی اشیا (${n})`],
        [/^left in your balance for the last day$/, () => 'آخری دن کے لیے آپ کے پاس باقی رقم'],
        [/^safe to spend a day, from your balance$/, () => 'آپ کی رقم سے روزانہ خرچ کی محفوظ حد'],
        [/^At your recent (.+) a day, it lasts\.$/, a => `حالیہ ${keep(a)} روزانہ خرچ سے رقم کافی رہے گی۔`],
        [/^(.+) that day$/, a => `اس دن ${keep(a)}`],
        [/^(.+) so far$/, a => `اب تک ${keep(a)}`],
        [/^of (\d+) so far this month$/, n => `اس مہینے کے ${n} دنوں میں سے`],
        [/^vs week before$/, () => 'پچھلے ہفتے کے مقابلے میں'],
        [/^([\d.]+%) of budget used$/, p => `بجٹ کا ${keep(p)} استعمال`],
        [/^(.+) in debt$/, a => `${keep(a)} قرض`],
        [/^(.+) saved$/, a => `${keep(a)} کی بچت`],
        [/^(\d+) months in a row$/, n => `${n} مہینے مسلسل`],
        [/^(.+) left of (.+)$/, (a, b) => `${keep(b)} میں سے ${keep(a)} باقی`],
        [/^left of (.+)$/, a => `${keep(a)} میں سے باقی`],
        [/^Your (.+) in review is ready$/, y => `آپ کا ${keep(y)} کا سالانہ جائزہ تیار ہے`],
        [/^Show more \((\d+) left\)$/, n => `مزید دکھائیں (${n} باقی)`],
        [/^Save targets for (.+)$/, y => `${keep(y)} کے ہدف محفوظ کریں`],
        [/^(\d+) recorded transactions$/, n => `${n} درج اندراجات`],
        [/^(.+) total$/, a => `کل ${keep(a)}`],
        [/^(\d+) purchases?$/, n => `${n} خریداریاں`],
        [/^(\d+) times?$/, n => `${n} بار`],
        [/^(\d+) times, about (.+) each$/, (n, a) => `${n} بار، ہر بار تقریباً ${keep(a)}`],
        [/^(\d+)% of spending, was (.+)$/, (p, a) => `خرچ کا ${p}%، پہلے ${keep(a)}`],
        [/^was (.+)$/, a => `پہلے ${keep(a)}`],
        [/^That is about (.+?) a week(?: and (.+) a month)?\.$/, (a, b) => `یعنی تقریباً ${keep(a)} ہفتہ وار${b ? ` اور ${keep(b)} ماہانہ` : ''}۔`],
        [/^(.+), against (.+)$/, (a, b) => `${keep(a)}، بمقابلہ ${keep(b)}`],
        [/^([\d.]+) months$/, n => `${n} مہینے`],
        [/^Over by (.+)$/, a => `${keep(a)} زیادہ`],
        [/^Estimate: used up around (.+) at this pace$/, d => `اندازہ: اسی رفتار سے ${translate(d)} کے قریب ختم ہو جائے گا`],
        [/^Estimate: lasts the month at this pace, (.+) left now$/, a => `اندازہ: اسی رفتار سے مہینہ نکل جائے گا، ابھی ${keep(a)} باقی`],
        [/^Spending in (.+) against (.+)$/, (a, b) => `${translate(a)} کا خرچ، ${translate(b)} کے مقابلے میں`],
        [/^(.+) saved, at your average monthly spending$/, a => `${keep(a)} بچت، آپ کے اوسط ماہانہ خرچ کے حساب سے`],
        [/^of (.+)$/, a => `${keep(a)} میں سے`],
        [/^(\d+) of (\d+)$/, (a, b) => `${b} میں سے ${a}`],
        [/^Showing your records as of (.+)\. Changes are saved on this device and sync when you are back\.$/,
            t => `${keep(t)} تک کا ریکارڈ دکھایا جا رہا ہے۔ تبدیلیاں اس آلے پر محفوظ ہوتی ہیں اور انٹرنیٹ آنے پر اپلوڈ ہوں گی۔`]
    ];

    const MONTH = '(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
    const dates = [
        [new RegExp(`^${MONTH} (\\d{4})$`), (m, y) => `${word(m)} ${y}`],
        [new RegExp(`^${MONTH} (\\d{1,2})(?:, (\\d{4}))?$`), (m, d, y) => `${d} ${word(m)}${y ? ` ${y}` : ''}`],
        [new RegExp(`^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), ${MONTH} (\\d{1,2})(?:, (\\d{4}))?$`), (w, m, d, y) => `${word(w)}، ${d} ${word(m)}${y ? ` ${y}` : ''}`]
    ];

    const translate = text => {
        if (words.has(text)) return words.get(text);
        for (const [pattern, make] of [...patterns, ...dates]) {
            const found = text.match(pattern);
            if (found) return make(...found.slice(1));
        }
        // "🍔 Food": keep the picture, translate the word
        const icon = text.match(/^([\p{Extended_Pictographic}\u200d\ufe0f]+\s+)(.+)$/u);
        if (icon && words.has(icon[2])) return icon[1] + words.get(icon[2]);
        for (const joint of [' · ', ': ']) {
            if (!text.includes(joint)) continue;
            const parts = text.split(joint);
            const out = parts.map(translate);
            if (out.some((part, i) => part !== parts[i])) return out.join(joint);
        }
        return text;
    };

    // What people typed themselves is left exactly as written
    const OWN = '[translate="no"], script, style, textarea, .expense-description, .recent-description, .dp-bar-label, .up-name, .freq-name, .tl-name, .ch-desc, .sv-note, .sv-goal h3, .qa-usual b';
    const ATTRIBUTES = ['placeholder', 'title', 'aria-label', 'label'];

    const text = node => {
        const parent = node.parentElement;
        if (!parent || parent.closest(OWN)) return;
        const trimmed = node.nodeValue.trim().replace(/\s+/g, ' ');
        if (!/[A-Za-z]/.test(trimmed)) return;
        const out = translate(trimmed);
        if (out === trimmed) return;
        // A choice with no value of its own must keep sending the English one
        if (parent.tagName === 'OPTION' && !parent.hasAttribute('value')) parent.value = trimmed;
        node.nodeValue = node.nodeValue.match(/^\s*/)[0] + out + node.nodeValue.match(/\s*$/)[0];
    };
    const attributes = element => {
        if (element.closest(OWN)) return;
        ATTRIBUTES.forEach(name => {
            const value = element.getAttribute(name);
            if (!value) return;
            const out = translate(value);
            if (out !== value) element.setAttribute(name, out);
        });
    };
    const sweep = root => {
        if (root.nodeType === Node.TEXT_NODE) return text(root);
        if (root.nodeType !== Node.ELEMENT_NODE) return;
        attributes(root);
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            if (node.nodeType === Node.TEXT_NODE) text(node);
            else attributes(node);
        }
    };

    const start = () => {
        sweep(document.body);
        new MutationObserver(changes => changes.forEach(change => {
            if (change.type === 'childList') change.addedNodes.forEach(sweep);
            else if (change.type === 'characterData') text(change.target);
            else attributes(change.target);
        })).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTES });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
