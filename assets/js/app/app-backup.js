// app-backup.js — Backups locked with a password. Everything happens on this
// device: the password is never stored or sent, so it cannot be recovered.
(function (root) {
    const FORMAT = 'etp-encrypted-backup';
    const ROUNDS = 600000;
    const MIN_PASSWORD = 8;

    const toBase64 = bytes => {
        let binary = '';
        for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        return btoa(binary);
    };
    const fromBase64 = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));

    const key = async (password, salt, iterations) => {
        const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
        return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, material,
            { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    };

    const Backup = {
        MIN_PASSWORD,
        isProtected: value => value?.format === FORMAT,

        async encrypt(text, password) {
            const salt = crypto.getRandomValues(new Uint8Array(16));
            const iv = crypto.getRandomValues(new Uint8Array(12));
            const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(password, salt, ROUNDS), new TextEncoder().encode(text));
            return JSON.stringify({
                format: FORMAT, version: 1, iterations: ROUNDS,
                salt: toBase64(salt), iv: toBase64(iv), data: toBase64(new Uint8Array(data))
            });
        },

        // Throws 'damaged' for a file that cannot be read, 'password' when it does not open
        async decrypt(file, password) {
            let salt, iv, data;
            try {
                if (file.version !== 1 || !Number.isInteger(file.iterations) || file.iterations < 100000 || file.iterations > 5000000) throw 0;
                [salt, iv, data] = [file.salt, file.iv, file.data].map(fromBase64);
                if (salt.length < 8 || iv.length !== 12 || data.length < 16) throw 0;
            } catch (error) {
                throw new Error('damaged');
            }
            const secret = await key(password, salt, file.iterations);
            try {
                return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, secret, data));
            } catch (error) {
                throw new Error('password');
            }
        }
    };
    root.Backup = Backup;
    if (typeof module !== 'undefined') module.exports = Backup;
    if (typeof EnhancedExpenseTracker === 'undefined') return;

    const EET = EnhancedExpenseTracker.prototype;
    const secret = (name, label) => ({ name, label, type: 'password', required: true, wide: true });
    const unsupported = 'This browser cannot lock or open protected backups here. Try an up-to-date browser over https.';

    EET.openProtectedBackup = function () {
        if (!root.crypto?.subtle) return this.showNotice(unsupported);
        this.openForm({
            title: 'Download with password',
            intro: 'The file can only be opened with this password. It is not saved anywhere and nobody can reset it, so a forgotten password means the file cannot be restored.',
            fields: [secret('password', 'Password'), secret('again', 'Repeat password')],
            submit: 'Download',
            onSubmit: async ({ password, again }) => {
                if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
                if (password !== again) return 'The two passwords are not the same.';
                const locked = await Backup.encrypt(this.backupText(), password);
                this.downloadFile(locked, `expense_tracker_${localDate()}_protected.json`, 'application/json');
                this.showNotice('Protected backup downloaded.');
            }
        });
    };

    EET.askBackupPassword = function (file) {
        if (!root.crypto?.subtle) return alert(unsupported);
        this.openForm({
            title: 'Open protected backup',
            intro: 'This backup is locked. Enter the password it was saved with. Nothing changes until you choose how to restore it.',
            fields: [secret('password', 'Password')],
            submit: 'Open backup',
            onSubmit: async ({ password }) => {
                let text;
                try {
                    text = await Backup.decrypt(file, password);
                } catch (error) {
                    return error.message === 'password'
                        ? 'That password did not open the file. Check it and try again.'
                        : 'This file is damaged or incomplete. Nothing was imported.';
                }
                this.reviewImport(JSON.parse(text));
            }
        });
    };
})(typeof window !== 'undefined' ? window : globalThis);
