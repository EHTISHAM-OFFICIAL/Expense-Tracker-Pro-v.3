// Shared harness for the browser tests: serves the site locally and replaces
// Firebase with an in-memory stand-in, so no real account or data is touched.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
// The policy the real site is served with
const policy = JSON.parse(fs.readFileSync(path.join(root, 'firebase.json'), 'utf8')).hosting.headers[0].headers
    .find(h => h.key === 'Content-Security-Policy').value;
const chartFile = path.join(root, 'node_modules', 'chart.js', 'dist', 'chart.umd.js');

module.exports = async port => {
    const srv = http.createServer((q, r) => {
        let u = q.url.split('?')[0];
        if (u === '/') u = '/index.html';
        fs.readFile(path.join(root, u), (e, d) => {
            r.writeHead(e ? 404 : 200, { 'content-type': types[path.extname(u)] || 'text/plain', 'content-security-policy': policy });
            r.end(e ? '' : d);
        });
    });
    const fake = {
        'firebase-app': 'export const initializeApp=()=>({});',
        'firebase-app-check': 'export const initializeAppCheck=()=>({});export class ReCaptchaV3Provider{}export class ReCaptchaEnterpriseProvider{}',
        'firebase-auth': `export const getAuth=()=>({});export const onAuthStateChanged=(a,cb)=>{window.__listeners=(window.__listeners||0)+1;(window.__cbs=window.__cbs||[]).push(cb);setTimeout(()=>cb(localStorage.getItem('__out')?null:{uid:'u',email:'t@x.com'}),60)};export const signOut=async()=>localStorage.setItem('__out','1');
export const signInWithEmailAndPassword=0,createUserWithEmailAndPassword=0,sendPasswordResetEmail=0,deleteUser=0,setPersistence=0,browserLocalPersistence=0,browserSessionPersistence=0;`,
        'firebase-firestore': require('./fakefs')
    };
    await new Promise(r => srv.listen(port, r));
    const b = await chromium.launch();
    const errs = [];
    const url = `http://localhost:${port}/index.html`;
    const fresh = async (cloud, sub, opts = {}) => {
        // Tests start past the first-time setup unless they are about it
        if (!opts.firstRun) cloud = { ...cloud, finance: { setupDone: true, ...cloud.finance } };
        delete opts.firstRun;
        const ctx = await b.newContext({ acceptDownloads: true, serviceWorkers: 'block', ...opts });
        await ctx.route(u => !u.href.startsWith('http://localhost'), r => {
            const u = r.request().url(), k = Object.keys(fake).find(k => u.includes(`${k}.js`));
            r.fulfill({
                headers: { 'access-control-allow-origin': '*' },
                contentType: u.includes('css') ? 'text/css' : 'text/javascript',
                body: k ? fake[k] : /\/npm\/chart\.js/.test(u) ? fs.readFileSync(chartFile, 'utf8') : ''
            });
        });
        await ctx.addInitScript(([c, s]) => {
            if (!sessionStorage.getItem('__i')) { sessionStorage.setItem('__i', '1'); sessionStorage.setItem('etp_tab', '1'); }
            if (!localStorage.getItem('__cloud')) { localStorage.setItem('__cloud', c); localStorage.setItem('__sub', s); }
        }, [JSON.stringify(cloud), JSON.stringify(sub || {})]);
        const p = await ctx.newPage();
        p.on('pageerror', e => errs.push(e.message));
        p.on('console', m => { if (/Content Security Policy/i.test(m.text())) errs.push(m.text()); });
        p.on('dialog', d => { (p.__dialogs = p.__dialogs || []).push(d.message()); d.accept(); });
        return p;
    };
    const ready = async p => {
        await p.goto(url);
        await p.waitForFunction(() => window.tracker?.cloudReady && !document.documentElement.classList.contains('auth-pending'), null, { timeout: 15000 });
        await p.waitForTimeout(800);
    };
    return { b, srv, fresh, ready, errs, url };
};
