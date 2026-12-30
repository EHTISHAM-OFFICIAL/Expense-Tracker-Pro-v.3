// app-lock.js — An optional PIN in front of the app on this device.
// It is a screen lock, not encryption: the account password is what protects the data.
(function () {
    const EET = EnhancedExpenseTracker.prototype;
    const PREFIX = 'etp_lock_';
    const ROUNDS = 310000;
    const FREE_TRIES = 5, MAX_TRIES = 10;
    const root = document.documentElement;

    const read = uid => {
        try { return JSON.parse(localStorage.getItem(PREFIX + uid)); } catch (error) { return null; }
    };
    const write = (uid, lock) => localStorage.setItem(PREFIX + uid, JSON.stringify(lock));
    const hex = bytes => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');

    // Only a slow, salted hash is stored, never the PIN
    const hash = async (pin, salt) => {
        const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
        const bytes = new Uint8Array(salt.match(/../g).map(pair => parseInt(pair, 16)));
        return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes, iterations: ROUNDS }, key, 256));
    };

    const weak = pin => /^(\d)\1+$/.test(pin) || '01234567890'.includes(pin) || '09876543210'.includes(pin);

    EET.hasPin = function () { return Boolean(read(this.cloudUid)); };

    EET.setPin = async function (pin) {
        const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
        const after = read(this.cloudUid)?.after ?? 1;
        write(this.cloudUid, { salt, hash: await hash(pin, salt), length: pin.length, after, fails: 0, until: 0 });
    };

    // Wrong guesses are counted before checking, so reloading does not give free ones
    EET.tryPin = async function (pin) {
        const lock = read(this.cloudUid);
        if (!lock) return { ok: true };
        if (Date.now() < lock.until) return { wait: Math.ceil((lock.until - Date.now()) / 1000) };
        lock.fails++;
        if (lock.fails >= FREE_TRIES) lock.until = Date.now() + 30000 * 2 ** (lock.fails - FREE_TRIES);
        write(this.cloudUid, lock);
        if (await hash(pin, lock.salt) === lock.hash) {
            write(this.cloudUid, { ...lock, fails: 0, until: 0 });
            return { ok: true };
        }
        return { out: lock.fails >= MAX_TRIES, left: MAX_TRIES - lock.fails, wait: Math.max(0, Math.ceil((lock.until - Date.now()) / 1000)) };
    };

    // ---- The lock screen ----
    let entered = '', checking = false, countdown = null;
    const screen = () => document.getElementById('pinLock');

    const unlock = () => {
        clearInterval(countdown);
        screen()?.remove();
        root.classList.remove('pin-locked');
    };

    // Signing out is the way past a forgotten PIN: the password is then needed
    const forget = async () => {
        const note = screen().querySelector('.pin-note');
        note.textContent = 'Signing you out…';
        const uid = window.tracker.cloudUid;
        const kept = read(uid);
        localStorage.removeItem(PREFIX + uid);
        if (!await window.authManager.signOutKeepingChanges()) {
            write(uid, kept);
            note.textContent = 'Could not sign out without losing unsent changes. Check your connection and try again.';
        }
    };

    const dots = () => {
        const lock = read(window.tracker.cloudUid);
        screen().querySelector('.pin-dots').innerHTML = Array.from({ length: lock.length }, (_, i) => `<i class="${i < entered.length ? 'on' : ''}"></i>`).join('');
        screen().querySelector('.pin-dots').setAttribute('aria-label', `${entered.length} of ${lock.length} digits entered`);
    };

    const waiting = seconds => {
        const note = screen().querySelector('.pin-note');
        clearInterval(countdown);
        const end = Date.now() + seconds * 1000;
        const tick = () => {
            const left = Math.ceil((end - Date.now()) / 1000);
            if (left > 0) note.textContent = `Too many tries. Wait ${left} second${left === 1 ? '' : 's'}.`;
            else { note.textContent = 'Try again.'; clearInterval(countdown); }
        };
        tick();
        countdown = setInterval(tick, 500);
    };

    const press = async key => {
        const lock = read(window.tracker.cloudUid);
        if (!lock || checking) return;
        if (key === 'back') entered = entered.slice(0, -1);
        else if (entered.length < lock.length) entered += key;
        dots();
        if (entered.length < lock.length) return;
        checking = true;
        const result = await window.tracker.tryPin(entered);
        checking = false;
        entered = '';
        if (!screen()) return;
        if (result.ok) return unlock();
        dots();
        if (result.out) return forget();
        if (result.wait) return waiting(result.wait);
        screen().querySelector('.pin-note').textContent = `Wrong PIN. ${result.left} tries left.`;
    };

    EET.lockNow = function () {
        const lock = read(this.cloudUid);
        if (!lock) return unlock();
        root.classList.add('pin-locked');
        if (screen()) return;
        entered = '';
        const box = document.createElement('div');
        box.id = 'pinLock';
        box.setAttribute('role', 'dialog');
        box.setAttribute('aria-modal', 'true');
        box.setAttribute('aria-labelledby', 'pinTitle');
        box.innerHTML = `
            <div class="pin-box">
                <i class="fas fa-lock" aria-hidden="true"></i>
                <h2 id="pinTitle">Enter your PIN</h2>
                <div class="pin-dots" role="status"></div>
                <p class="pin-note" role="alert"></p>
                <div class="pin-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, 'back'].map(k => k === '' ? '<span></span>'
                    : `<button type="button" data-key="${k}" ${k === 'back' ? 'aria-label="Delete"' : ''}>${k === 'back' ? '<i class="fas fa-delete-left" aria-hidden="true"></i>' : k}</button>`).join('')}
                </div>
                <button type="button" class="pin-forgot">Forgot PIN?</button>
                <div class="pin-confirm" hidden>
                    <p>You will be signed out and can log in with your password. The PIN is removed; changes not yet uploaded stay on this device.</p>
                    <button type="button" class="btn btn-primary" data-signout>Sign out</button>
                </div>
            </div>`;
        box.addEventListener('click', event => {
            const key = event.target.closest('[data-key]');
            if (key) return press(key.dataset.key);
            if (event.target.closest('.pin-forgot')) box.querySelector('.pin-confirm').hidden = false;
            if (event.target.closest('[data-signout]')) forget();
        });
        document.body.appendChild(box);
        dots();
        if (Date.now() < lock.until) waiting(Math.ceil((lock.until - Date.now()) / 1000));
        box.querySelector('[data-key="1"]').focus();
    };

    // While locked, keys go to the lock screen and never to the app's shortcuts
    window.addEventListener('keydown', event => {
        if (!screen()) return;
        event.stopImmediatePropagation();
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (/^\d$/.test(event.key) || event.key === 'Backspace') {
            event.preventDefault();
            press(event.key === 'Backspace' ? 'back' : event.key);
        }
    }, true);

    let hiddenAt = 0;
    document.addEventListener('visibilitychange', () => {
        const tracker = window.tracker;
        const lock = tracker?.cloudReady && read(tracker.cloudUid);
        if (!lock) return;
        if (document.hidden) {
            hiddenAt = Date.now();
            if (!lock.after) tracker.lockNow();
        } else if (hiddenAt && Date.now() - hiddenAt >= lock.after * 60000) {
            tracker.lockNow();
        }
    });
    window.addEventListener('userDataLoaded', () => window.tracker.lockNow());

    // ---- Settings ----
    EET.lockRow = function () {
        if (!window.crypto?.subtle) return '';
        const lock = read(this.cloudUid);
        return `<div class="st-row"><span>App lock<small>${lock ? 'A PIN is asked when the app is opened on this device.' : 'Ask for a PIN when the app is opened on this device.'}</small></span>
                <span class="st-inline">${lock ? `<button type="button" class="btn btn-secondary" data-lock="set">Change PIN</button>
                    <button type="button" class="btn btn-secondary" data-lock="off">Turn off</button>`
                    : '<button type="button" class="btn btn-secondary" data-lock="set">Set a PIN</button>'}</span></div>
            ${lock ? `<label class="st-row"><span>Lock again after leaving</span><select class="form-select" data-lock-after>
                ${[[0, 'Immediately'], [1, '1 minute'], [5, '5 minutes'], [15, '15 minutes']].map(([v, label]) => `<option value="${v}" ${v === lock.after ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
            <div class="st-row"><span>Lock the app now</span><button type="button" class="btn btn-secondary" data-lock="now">Lock</button></div>` : ''}`;
    };

    const current = { name: 'current', label: 'Current PIN', type: 'password', inputmode: 'numeric', required: true, wide: true };
    // Returns what is wrong with the current PIN, or nothing
    const wrong = async (tracker, pin) => {
        const result = await tracker.tryPin(pin);
        if (result.ok) return '';
        return result.wait ? `Too many tries. Wait ${result.wait} seconds.` : 'The current PIN is not right.';
    };

    EET.openPinForm = function (remove) {
        const has = this.hasPin();
        this.openForm({
            title: remove ? 'Turn off app lock' : has ? 'Change PIN' : 'Set a PIN',
            intro: remove ? '' : 'Use 4 to 6 digits. This hides the app from people who pick up your device. It does not encrypt the data, so keep your password strong and your device locked too.',
            submit: remove ? 'Turn off' : 'Save PIN',
            fields: [...(has ? [current] : []), ...(remove ? [] : [
                { name: 'pin', label: 'New PIN', type: 'password', inputmode: 'numeric', required: true },
                { name: 'again', label: 'Repeat new PIN', type: 'password', inputmode: 'numeric', required: true }
            ])],
            onSubmit: async data => {
                if (!remove) {
                    if (!/^\d{4,6}$/.test(data.pin)) return 'The PIN must be 4 to 6 digits.';
                    if (weak(data.pin)) return 'That PIN is too easy to guess.';
                    if (data.pin !== data.again) return 'The two PINs are not the same.';
                }
                if (has) {
                    const problem = await wrong(this, data.current);
                    if (problem) return problem;
                }
                if (remove) localStorage.removeItem(PREFIX + this.cloudUid);
                else await this.setPin(data.pin);
                this.renderSettings();
                this.showNotice(remove ? 'App lock is off.' : 'PIN saved.');
            }
        });
    };

    document.addEventListener('click', event => {
        const act = event.target.closest('[data-lock]')?.dataset.lock;
        if (!act) return;
        if (act === 'now') window.tracker.lockNow();
        else window.tracker.openPinForm(act === 'off');
    });
    document.addEventListener('change', event => {
        if (!event.target.matches('[data-lock-after]')) return;
        const uid = window.tracker.cloudUid;
        write(uid, { ...read(uid), after: Number(event.target.value) });
    });
})();
