// Opening without internet: the device copy, queued changes, merging and cleanup
const H=require('./h'),assert=require('assert');
const pad=n=>String(n).padStart(2,'0'), now=new Date(), today=`${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}`;
const results=[];
const t=async(name,fn)=>{try{await fn();results.push('PASS '+name)}catch(e){results.push('FAIL '+name+': '+e.message.split('\n').slice(0,4).join(' | '))}};
const ex=(id,description,amount)=>({id,date:today,amount,category:'food',description,paymentMethod:'cash',notes:''});
const sub={};[ex(1,'Lunch',100),ex(2,'Tea',50)].forEach(e=>sub[`users/u/expenses/${e.id}`]=e);
sub['users/u/recurringExpenses/7']={id:7,description:'Rent',amount:10,category:'other',paymentMethod:'cash',frequency:'monthly',startDate:'2026-01-01',nextDueDate:today,autoAdd:false,status:'active',schedule:2};
const cloud={schemaVersion:2,currency:'PKR',budget:5000,finance:{lastYearSeen:now.getFullYear(),setupDone:true}};
(async()=>{
const h=await H(8780);
const open=async(keep,opts)=>{const p=await h.fresh(cloud,sub,opts);if(keep)await p.addInitScript(()=>{if(!sessionStorage.getItem('__k')){sessionStorage.setItem('__k','1');localStorage.setItem('etp_keep','1')}});await h.ready(p);return p};
const copy=p=>p.evaluate(()=>new Promise(res=>{const o=indexedDB.open('etp-offline',1);o.onupgradeneeded=()=>o.result.createObjectStore('copies');o.onsuccess=()=>{const db=o.result;const r=db.transaction('copies').objectStore('copies').get('u');r.onsuccess=()=>{db.close();res(r.result||null)}}}));
const cut=p=>p.evaluate(()=>localStorage.setItem('__fail','down'));
const restore=p=>p.evaluate(()=>localStorage.removeItem('__fail'));
const subs=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('__sub')));
const wait=p=>p.waitForTimeout(900);
const reloaded=async p=>{await p.reload();await p.waitForFunction(()=>window.tracker?.cloudReady&&!document.documentElement.classList.contains('auth-pending'),null,{timeout:15000});await wait(p)};

await t('no copy is kept without "Keep me signed in"',async()=>{const p=await open(false);await wait(p);assert.equal(await copy(p),null);await cut(p);await p.reload();await p.waitForSelector('#authError',{timeout:15000})});

const p=await open(true);
await t('a copy is kept after loading',async()=>{await wait(p);const c=await copy(p);assert.equal(c.records.expenses.length,2)});
await t('opens without internet and says so',async()=>{await cut(p);await reloaded(p);assert.equal(await p.evaluate(()=>tracker.offlineMode),true);assert.equal(await p.evaluate(()=>tracker.expenses.length),2);assert.match(await p.textContent('#offlineBanner'),/offline/i)});
await t('offline changes stay on the device and survive closing',async()=>{await p.evaluate(()=>{tracker.recordQuickExpense({description:'Offline snack',amount:30,category:'food',paymentMethod:'cash'});tracker.expenses.find(e=>e.id===1).amount=120;tracker.expenses=tracker.expenses.filter(e=>e.id!==2);tracker.saveAllData()});await wait(p);assert.equal(Object.keys(await subs(p)).filter(k=>k.includes('/expenses/')).length,2);await reloaded(p);assert.equal(await p.evaluate(()=>tracker.expenses.map(e=>`${e.description}:${e.amount}`).sort().join()),'Lunch:120,Offline snack:30')});
await t('resets are refused offline',async()=>{assert.match(await p.evaluate(()=>tracker.prepareReset()),/nothing/i)});
await t('reconnecting merges with what another device did',async()=>{await p.evaluate(e=>{const s=JSON.parse(localStorage.getItem('__sub'));s['users/u/expenses/9']=e;s['users/u/expenses/1']={...s['users/u/expenses/1'],amount:105};localStorage.setItem('__sub',JSON.stringify(s))},ex(9,'From laptop',70));await restore(p);await Promise.all([p.waitForNavigation(),p.evaluate(()=>{dispatchEvent(new Event('online'))})]);await p.waitForFunction(()=>window.tracker?.cloudReady&&!tracker.offlineMode);await p.waitForTimeout(1500);const rows=Object.entries(await subs(p)).filter(([k])=>k.includes('/expenses/')).map(([,e])=>`${e.description}:${e.amount}`).sort();assert.deepEqual(rows,['From laptop:70','Lunch:105','Lunch:120','Offline snack:30']);assert.equal(await p.locator('#offlineBanner').count(),0);assert.equal(await p.evaluate(()=>localStorage.getItem('etp_outbox_u')),null)});
await t('an open form is not thrown away on reconnect',async()=>{await cut(p);await reloaded(p);await p.setViewportSize({width:390,height:800});await p.click('#quickFab');await restore(p);await p.evaluate(()=>tracker.reconnect());assert.ok(await p.isVisible('#quickModal'));assert.match(await p.textContent('#offlineBanner'),/back online/i);await p.keyboard.press('Escape');await Promise.all([p.waitForNavigation(),p.click('#offlineBanner button')])});
await t('turning it off in Settings removes the copy',async()=>{await p.waitForFunction(()=>window.tracker?.cloudReady);await wait(p);await p.evaluate(()=>tracker.switchPage('settings'));await p.uncheck('[data-offline-copy]');await wait(p);assert.equal(await copy(p),null);await p.check('[data-offline-copy]');await wait(p);assert.ok(await copy(p))});
await t('logout removes the copy',async()=>{await p.evaluate(()=>authManager.logout());await p.waitForURL(/login/);await wait(p);assert.equal(await copy(p),null)});
console.log(results.join('\n'));if(results.some(r=>r.startsWith('FAIL'))||h.errs.length)process.exitCode=1;console.log('page errors:',h.errs);await h.b.close();h.srv.close();
})();
