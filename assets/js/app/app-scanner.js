// app-scanner.js — Receipt scanner: guided camera, picture checks, OCR (Tesseract.js) and review.
// Everything happens on this device; the photo is not sent anywhere to be read.

(() => {
    // Loaded only when a receipt is first read. Exact versions, so the files can never change under us.
    const OCR = {
        script: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',
        integrity: 'sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F',
        workerPath: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js',
        corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1'
    };
    const EET = EnhancedExpenseTracker.prototype;
    const $ = id => document.getElementById(id);
    const canvasOf = (width, height) => {
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(width));
        canvas.height = Math.max(1, Math.round(height));
        return canvas;
    };
    const context = canvas => canvas.getContext('2d', { willReadFrequently: true });
    const pixels = canvas => context(canvas).getImageData(0, 0, canvas.width, canvas.height);
    // Part of a picture or video, drawn at a chosen width
    const cut = (source, x, y, w, h, width = w) => {
        const canvas = canvasOf(width, h * width / w);
        context(canvas).drawImage(source, x, y, w, h, 0, 0, canvas.width, canvas.height);
        return canvas;
    };
    const autoWanted = () => { try { return localStorage.getItem('etp_scan_auto') !== '0'; } catch (e) { return true; } };

    let session = 0;        // goes up whenever the scanner opens, closes or starts over
    let shot = null;        // the photo being reviewed, at full size
    let photoWarnings = [];
    let timer = null;
    let worker = null;
    let loading = null;
    let onProgress = null;

    // ---- Which part of the scanner is showing ----
    function show(view) {
        const modal = $('receiptScannerModal');
        if (!modal) return;
        modal.dataset.view = view;
        $('cameraPreview').style.display = view === 'camera' ? 'block' : 'none';
        $('receiptPreview').style.display = view === 'review' || view === 'reading' ? 'block' : 'none';
        $('scanProgress').hidden = view !== 'reading';
        $('ocrResults').style.display = view === 'results' ? 'block' : 'none';
        $('processReceiptBtn').style.display = view === 'review' ? '' : 'none';
        $('useExtractedDataBtn').style.display = view === 'results' ? '' : 'none';
        $('scanRetake').hidden = view !== 'review' && view !== 'results';
        $('scanRotate').hidden = view !== 'review';
        $('scanUpload').hidden = view === 'reading' || view === 'results';
        if (view !== 'review') $('scanWarnings').hidden = true;
    }

    function note(text, tone = 'wait') {
        const box = $('scanMessage');
        if (!box || box.textContent === text) return;
        box.textContent = text;
        box.dataset.tone = tone;
    }

    // ---- The camera and the live guide ----
    const stopGuide = () => { clearInterval(timer); timer = null; };

    // The part of the video that can actually be seen in the frame
    function visible(video) {
        const stage = $('cameraPreview');
        const vw = video.videoWidth, vh = video.videoHeight;
        const scale = Math.max(stage.clientWidth / vw, stage.clientHeight / vh);
        const w = Math.min(vw, stage.clientWidth / scale) || vw, h = Math.min(vh, stage.clientHeight / scale) || vh;
        return { x: (vw - w) / 2, y: (vh - h) / 2, w, h };
    }

    function startGuide(tracker, video) {
        stopGuide();
        const mine = session, armedAt = Date.now() + 1500;
        let before = null, good = 0, last = '', same = 0;
        const ring = $('captureBtn');
        ring.style.setProperty('--hold', 0);
        timer = setInterval(() => {
            if (mine !== session || !$('receiptScannerModal').classList.contains('active')) return stopGuide();
            if (!video.videoWidth) return;
            const area = visible(video);
            const seen = Receipt.measure(pixels(cut(video, area.x, area.y, area.w, area.h, 240)));
            const p = seen.paper && seen.paper.area > 0.06 ? seen.paper : { x: 0.2, y: 0.2, w: 0.6, h: 0.6 };
            const inside = cut(video, area.x + p.x * area.w, area.y + p.y * area.h, p.w * area.w, p.h * area.h,
                Math.min(520, Math.round(p.w * area.w)));
            const advice = Receipt.advise(seen, { crisp: Receipt.sharpness(pixels(inside)), moved: Receipt.motion(seen.gray, before) });
            before = seen.gray;

            // A message has to hold for two looks before it replaces the last one, so it does not flicker
            same = advice.code === last ? same + 1 : 1;
            last = advice.code;
            if (same >= 2) note(advice.message, advice.code === 'ready' ? 'good' : 'warn');
            document.querySelectorAll('#scanChecks li').forEach(li => li.classList.toggle('ok', advice.checks[li.dataset.check]));
            $('cameraPreview').classList.toggle('ready', advice.code === 'ready');

            good = advice.code === 'ready' && autoWanted() && Date.now() > armedAt ? good + 1 : 0;
            ring.style.setProperty('--hold', Math.min(1, good / 4));
            if (good >= 4) { stopGuide(); tracker.captureReceipt(); }
        }, 280);
    }

    EET.openReceiptScanner = function () {
        const modal = $('receiptScannerModal');
        if (!modal) return;
        this.stopCamera();
        session++;
        shot = null;
        this.currentReceiptImage = null;
        this.currentOCRData = null;
        $('receiptUpload').value = '';
        $('scanAuto').checked = autoWanted();
        modal.classList.add('active');
        this.startCamera();
    };

    EET.closeReceiptScanner = function () {
        const modal = $('receiptScannerModal');
        // Escape and other screens call this too; only an open scanner has something to clear
        if (!modal?.classList.contains('active')) return this.stopCamera();
        session++;
        this.stopCamera();
        shot = null;
        modal.classList.remove('active');
        this.currentReceiptImage = null;
        this.currentOCRData = null;
        worker?.terminate().catch(() => {});
        worker = null;
    };

    EET.startCamera = async function () {
        const mine = ++session;
        shot = null;
        show('camera');
        note('Starting the camera…');
        document.querySelectorAll('#scanChecks li').forEach(li => li.classList.remove('ok'));
        $('cameraPreview').classList.remove('ready');
        $('scanTorch').hidden = true;
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }
            });
            // Closed while the permission prompt was open: release the camera
            if (mine !== session || !$('receiptScannerModal').classList.contains('active')) {
                stream.getTracks().forEach(track => track.stop());
                return;
            }
            this.stopCamera();
            this.cameraStream = stream;
            const video = $('cameraVideo');
            video.srcObject = stream;
            video.play?.()?.catch(() => {});
            const track = stream.getVideoTracks()[0];
            const can = track.getCapabilities?.() || {};
            if (can.focusMode?.includes('continuous')) track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
            $('scanTorch').hidden = !can.torch;
            $('scanTorch').setAttribute('aria-pressed', 'false');
            note('Fit the whole receipt inside the frame.');
            startGuide(this, video);
        } catch (error) {
            if (mine !== session) return;
            console.warn('Camera unavailable:', error?.name || error);
            show('upload');
            note(error?.name === 'NotAllowedError'
                ? 'Camera permission is off. Allow it in your browser settings, or upload a photo.'
                : 'No camera could be opened. Upload a photo of the receipt instead.', 'warn');
        }
    };

    EET.stopCamera = function () {
        stopGuide();
        if (this.cameraStream) {
            this.cameraStream.getTracks().forEach(track => track.stop());
            this.cameraStream = null;
        }
    };

    EET.captureReceipt = function () {
        const video = $('cameraVideo');
        if (!video?.videoWidth) return;
        const area = visible(video);
        const photo = cut(video, area.x, area.y, area.w, area.h);
        this.stopCamera();
        navigator.vibrate?.(60);
        review(this, photo);
    };

    // ---- Looking over the photo ----
    function review(tracker, photo) {
        session++;
        shot = photo;
        tracker.currentReceiptImage = tracker.shrinkImage(photo, photo.width, photo.height);
        $('receiptPreview').src = tracker.currentReceiptImage;
        show('review');

        const seen = Receipt.measure(pixels(cut(photo, 0, 0, photo.width, photo.height, 240)));
        const p = seen.paper && seen.paper.area > 0.06 ? seen.paper : { x: 0, y: 0, w: 1, h: 1 };
        const inside = cut(photo, p.x * photo.width, p.y * photo.height, p.w * photo.width, p.h * photo.height,
            Math.min(520, Math.round(p.w * photo.width)));
        const advice = Receipt.advise(seen, { crisp: Receipt.sharpness(pixels(inside)) });
        // A chosen photo need not be framed like a camera shot, so only what spoils reading counts
        const serious = advice.problems.filter(code => ['dark', 'bright', 'none', 'glare', 'blur', 'cut'].includes(code));
        photoWarnings = serious;
        const list = $('scanWarnings');
        const said = {
            dark: 'The photo is very dark.',
            bright: 'The photo is washed out.',
            none: 'No receipt could be seen clearly.',
            glare: 'There is a light reflection on the receipt.',
            blur: 'The photo looks blurry.',
            cut: 'The receipt may be cut off at an edge.'
        };
        list.innerHTML = serious.map(code => `<li>${said[code]}</li>`).join('');
        list.hidden = !serious.length;
        note(serious.length ? 'Retake it for a better result, or read it as it is.' : 'Photo looks good.', serious.length ? 'warn' : 'good');
        $('processReceiptBtn').innerHTML = serious.length ? '<i class="fas fa-magic" aria-hidden="true"></i> Read anyway'
            : '<i class="fas fa-magic" aria-hidden="true"></i> Process Receipt';
        // Nothing to warn about: get on with it
        if (!serious.length) tracker.processReceiptOCR();
    }

    EET.handleReceiptUpload = function (event) {
        const file = event.target.files[0];
        if (!file) return;
        event.target.value = '';
        this.stopCamera();
        const mine = ++session;
        const address = URL.createObjectURL(file);
        const image = new Image();
        const failed = () => {
            URL.revokeObjectURL(address);
            if (mine !== session) return;
            show('upload');
            note('That file could not be opened as a picture. Try a JPG or PNG.', 'warn');
        };
        image.onload = () => {
            if (mine !== session) return URL.revokeObjectURL(address);
            if (!image.width || !image.height) return failed();
            const scale = Math.min(1, 2600 / Math.max(image.width, image.height));
            const photo = cut(image, 0, 0, image.width, image.height, image.width * scale);
            URL.revokeObjectURL(address);
            review(this, photo);
        };
        image.onerror = failed;
        image.src = address;
    };

    function rotate(tracker) {
        if (!shot) return;
        const turned = canvasOf(shot.height, shot.width);
        const g = context(turned);
        g.translate(turned.width, 0);
        g.rotate(Math.PI / 2);
        g.drawImage(shot, 0, 0);
        review(tracker, turned);
    }

    // ---- Reading ----
    function loadLibrary() {
        if (window.Tesseract) return Promise.resolve();
        loading ||= new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = OCR.script;
            script.integrity = OCR.integrity;
            script.crossOrigin = 'anonymous';
            script.onload = () => window.Tesseract ? resolve() : reject(new Error('OCR library missing'));
            script.onerror = () => reject(new Error('OCR library could not be downloaded'));
            document.head.appendChild(script);
        }).catch(error => { loading = null; throw error; });
        return loading;
    }

    async function getWorker() {
        await loadLibrary();
        if (worker) return worker;
        const made = await Tesseract.createWorker('eng', 1, {
            workerPath: OCR.workerPath,
            corePath: OCR.corePath,
            logger: m => onProgress?.(m)
        });
        // One column of text in varying sizes, keeping the gap before prices
        await made.setParameters({ tessedit_pageseg_mode: '4', preserve_interword_spaces: '1' });
        worker = made;
        return worker;
    }

    // Crop to the paper, size it for reading, straighten it
    function prepare(photo) {
        const seen = Receipt.measure(pixels(cut(photo, 0, 0, photo.width, photo.height, 320)));
        let x = 0, y = 0, w = photo.width, h = photo.height;
        const p = seen.paper;
        if (p && p.area > 0.12 && p.area < 0.9 && p.w > 0.25) {
            x = Math.max(0, (p.x - 0.02) * photo.width);
            y = Math.max(0, (p.y - 0.02) * photo.height);
            w = Math.min(photo.width - x, (p.w + 0.04) * photo.width);
            h = Math.min(photo.height - y, (p.h + 0.04) * photo.height);
        }
        // Small print reads best when the receipt is about 1500 dots wide
        const scale = Math.min(2.5, 1500 / w, 3600 / h);
        let picture = cut(photo, x, y, w, h, w * scale);
        const small = cut(picture, 0, 0, picture.width, picture.height, Math.min(500, picture.width));
        // Measured on a black and white copy, so shadows and the table do not count as print
        const lean = Receipt.skew(Receipt.clean(pixels(small), true));
        if (lean) {
            const straight = canvasOf(picture.width, picture.height);
            const g = context(straight);
            g.fillStyle = '#fff';
            g.fillRect(0, 0, straight.width, straight.height);
            g.translate(straight.width / 2, straight.height / 2);
            g.rotate(-lean * Math.PI / 180);
            g.drawImage(picture, -picture.width / 2, -picture.height / 2);
            picture = straight;
        }
        return picture;
    }

    function cleaned(picture, hard) {
        const out = canvasOf(picture.width, picture.height);
        const result = Receipt.clean(pixels(picture), hard);
        context(out).putImageData(new ImageData(result.data, result.width, result.height), 0, 0);
        return out;
    }

    function progress(share, label) {
        const bar = $('scanProgress');
        bar.querySelector('i').style.width = `${Math.round(share * 100)}%`;
        bar.setAttribute('aria-valuenow', String(Math.round(share * 100)));
        note(label);
    }

    EET.parseReceiptText = function (text, confidence) {
        const found = Receipt.read(text, { today: localDate(), currency: this.currency });
        return { ...found, confidence: Number(confidence) || 0 };
    };

    const score = r => (r.sure ? 60 : r.amount ? 20 : 0) + (r.date ? 15 : 0) + (r.merchant ? 8 : 0) + r.items.length * 2 + r.confidence * 0.4;

    EET.processReceiptOCR = async function () {
        if (!shot) {
            note('Take or upload a photo of the receipt first.', 'warn');
            return;
        }
        const mine = session, photo = shot;
        const stale = () => mine !== session;
        show('reading');
        progress(0.05, 'Getting the reader ready…');
        let pass = 0;
        onProgress = m => {
            if (stale() || m.status !== 'recognizing text') return;
            progress(0.35 + pass * 0.3 + m.progress * 0.3, 'Reading the receipt…');
        };
        try {
            const reader = await getWorker();
            if (stale()) return;
            progress(0.25, 'Cleaning up the picture…');
            // Let the screen catch up before the heavy work
            await new Promise(resolve => setTimeout(resolve, 30));
            const picture = prepare(photo);
            const attempt = async hard => {
                const { data } = await reader.recognize(cleaned(picture, hard));
                return { ...this.parseReceiptText(data.text, data.confidence), text: data.text };
            };
            let best = await attempt(false);
            if (stale()) return;
            // Hard to read: try again in pure black and white, and keep what each found
            if (best.confidence < 75 || !best.sure || !best.date) {
                pass = 1;
                const second = await attempt(true);
                if (stale()) return;
                const [first, other] = score(second) > score(best) ? [second, best] : [best, second];
                ['merchant', 'date', 'payment', 'category'].forEach(key => { first[key] ||= other[key]; });
                if (!first.sure && other.sure) { first.amount = other.amount; first.sure = true; }
                first.amount ||= other.amount;
                if (!first.items.length) first.items = other.items;
                best = first;
            }
            results(this, best);
        } catch (error) {
            if (stale()) return;
            console.error('OCR Error:', error);
            worker?.terminate().catch(() => {});
            worker = null;
            show('review');
            note(navigator.onLine === false
                ? 'Reading needs internet the first time. Connect and try again, or type the details yourself.'
                : 'The receipt could not be read. Try again, or retake the photo.', 'warn');
            $('processReceiptBtn').innerHTML = '<i class="fas fa-redo" aria-hidden="true"></i> Try again';
        } finally {
            if (!stale()) onProgress = null;
        }
    };

    function results(tracker, data) {
        tracker.currentOCRData = data;
        const esc = value => tracker.escapeHtml(String(value ?? ''));
        const options = (map, chosen) => Object.entries(map)
            .map(([key, v]) => `<option value="${key}" ${key === chosen ? 'selected' : ''}>${v.icon} ${v.name}</option>`).join('');
        const found = data.amount > 0 || data.merchant || data.date;
        const doubt = !data.sure || data.confidence < 60 || photoWarnings.length;
        $('ocrData').innerHTML = `
            <p class="scan-verdict ${!found || doubt ? 'warn' : 'good'}">${!found ? 'Nothing useful could be read. Retake the photo, or fill these in yourself.'
                : doubt ? 'Please check these against your receipt before using them.' : 'All read. Check and adjust if needed.'}</p>
            <label>Shop or description
                <input type="text" class="form-input" id="scanMerchant" maxlength="60" value="${esc(data.merchant)}"></label>
            <label>Total
                <input type="number" class="form-input" id="scanAmount" min="0" step="0.01" inputmode="decimal" value="${data.amount || ''}" placeholder="Not found"></label>
            ${data.others.length ? `<div class="scan-others"><span>Other figures</span>${data.others.map(v => `<button type="button" data-amount="${v}">${esc(tracker.formatAmount(v))}</button>`).join('')}</div>` : ''}
            <label>Date
                <input type="date" class="form-input" id="scanDate" max="${localDate()}" value="${data.date || localDate()}"></label>
            ${data.date ? '' : '<p class="scan-hint">No date was found, so today is filled in.</p>'}
            <div class="scan-pair">
                <label>Category<select class="form-select" id="scanCategory"><option value="">Choose later</option>${options(tracker.categories, data.category)}</select></label>
                <label>Paid with<select class="form-select" id="scanPayment"><option value="">Choose later</option>${options(tracker.paymentMethods, data.payment)}</select></label>
            </div>
            ${data.items.length ? `
                <details class="scan-items"><summary>Items found (${data.items.length})</summary>
                    <ul translate="no">${data.items.map(i => `<li><span>${esc(i.name)}</span><b>${esc(tracker.formatAmount(i.amount))}</b></li>`).join('')}</ul></details>
                <label class="scan-check"><input type="checkbox" id="scanAddItems"> Add the item list to the notes</label>` : ''}
            <label class="scan-check"><input type="checkbox" id="scanKeep" checked> Keep the photo with this expense</label>
            <details class="scan-items"><summary>Text that was read</summary><pre translate="no">${esc((data.text || '').trim()) || 'Nothing'}</pre></details>`;
        show('results');
        note(found ? 'Done. Review the details.' : 'Could not read this one.', found && !doubt ? 'good' : 'warn');
    }

    EET.useExtractedData = function () {
        const read = this.currentOCRData;
        if (!read || !$('scanAmount')) return;
        const chosen = {
            description: $('scanMerchant').value.trim(),
            amount: Number($('scanAmount').value),
            date: $('scanDate').value,
            category: $('scanCategory').value,
            paymentMethod: $('scanPayment').value
        };
        const items = $('scanAddItems')?.checked ? read.items.map(i => `${i.name}: ${this.formatAmount(i.amount)}`).join('\n') : '';
        const image = $('scanKeep').checked ? this.currentReceiptImage : null;
        const kept = { merchant: chosen.description, amount: chosen.amount || 0, date: chosen.date, confidence: read.confidence };

        this.closeReceiptScanner();
        // Scanning from a half-filled or existing expense must not wipe it
        if (!$('expenseModal').classList.contains('active')) this.openAddModal();
        this.currentReceiptImage = image;
        this.currentOCRData = image ? kept : null;

        const put = (id, value) => { if (value) $(id).value = value; };
        put('description', chosen.description);
        if (chosen.amount > 0) put('amount', chosen.amount.toFixed(2));
        put('date', chosen.date);
        put('category', chosen.category);
        put('paymentMethod', chosen.paymentMethod);
        if (items) $('notes').value = [$('notes').value.trim(), items].filter(Boolean).join('\n');
        this.syncCategoryChips?.();
    };

    // The copy kept with the expense: readable, but small enough to sit in the database
    EET.shrinkImage = function (source, width, height) {
        let out = '';
        for (const [side, quality] of [[1400, 0.6], [1200, 0.55], [1000, 0.55], [800, 0.5]]) {
            const scale = Math.min(1, side / Math.max(width, height));
            out = cut(source, 0, 0, width, height, width * scale).toDataURL('image/jpeg', quality);
            if (out.length < 220000) break;
        }
        return out;
    };

    document.addEventListener('DOMContentLoaded', () => {
        const modal = $('receiptScannerModal');
        if (!modal) return;
        $('scanRetake').addEventListener('click', () => window.tracker.startCamera());
        $('scanRotate').addEventListener('click', () => rotate(window.tracker));
        $('scanAuto').addEventListener('change', event => {
            try { localStorage.setItem('etp_scan_auto', event.target.checked ? '1' : '0'); } catch (e) { /* private mode */ }
        });
        $('scanTorch').addEventListener('click', () => {
            const track = window.tracker.cameraStream?.getVideoTracks()[0];
            const on = $('scanTorch').getAttribute('aria-pressed') !== 'true';
            track?.applyConstraints({ advanced: [{ torch: on }] })
                .then(() => $('scanTorch').setAttribute('aria-pressed', String(on))).catch(() => {});
        });
        $('ocrData').addEventListener('click', event => {
            const button = event.target.closest('[data-amount]');
            if (!button) return;
            const field = $('scanAmount'), before = field.value;
            field.value = button.dataset.amount;
            // The figure it replaces stays within reach
            if (before) { button.dataset.amount = before; button.textContent = window.tracker.formatAmount(Number(before)); }
            else button.remove();
        });
        // Leaving the app switches the camera off; coming back starts it again
        document.addEventListener('visibilitychange', () => {
            if (!modal.classList.contains('active') || modal.dataset.view !== 'camera') return;
            if (document.hidden) window.tracker.stopCamera();
            else window.tracker.startCamera();
        });
    });
})();
