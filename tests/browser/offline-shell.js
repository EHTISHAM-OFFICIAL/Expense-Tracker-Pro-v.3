// real service worker: installs, serves the shell offline, stores no account traffic
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS='1';
const H=require('./h'),assert=require('assert');
(async()=>{const h=await H(8775);
const p=await h.fresh({schemaVersion:2},{},{serviceWorkers:'allow'});await h.ready(p);
await p.evaluate(()=>navigator.serviceWorker.ready);await h.ready(p);
assert.ok(await p.evaluate(()=>!!navigator.serviceWorker.controller),'controlled');
const stored=await p.evaluate(async()=>(await (await caches.open('etp-v1')).keys()).map(r=>r.url));
console.log('stored',stored.length,stored.filter(u=>!u.startsWith('http://localhost')).length,'from libraries');
assert.ok(!stored.some(u=>/firestore\.googleapis|identitytoolkit|securetoken/.test(u)));
const cdp=await p.context().newCDPSession(p);
h.srv.close();h.srv.closeAllConnections();
await p.context().setOffline(true);
await p.reload();await p.waitForTimeout(2500);
console.log('offline:',await p.title(),'| tracker',await p.evaluate(()=>!!window.tracker),'| styled',await p.evaluate(()=>getComputedStyle(document.querySelector('#quickFab')).borderRadius));
await p.goto(h.url.replace('index','login'));await p.waitForTimeout(1500);console.log('offline login page:',await p.title());
console.log('PASS service worker',h.errs);if(h.errs.length)process.exitCode=1;await h.b.close()})().catch(e=>{console.log('FAIL',e.message);process.exit(1)});
