const H=require('./h'),assert=require('assert');
const pad=n=>String(n).padStart(2,'0'), ymd=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const now=new Date(), ago=n=>ymd(new Date(now.getFullYear(),now.getMonth(),now.getDate()-n,12)), today=ago(0);
const results=[];
const t=async(name,fn)=>{try{await fn();results.push('PASS '+name)}catch(e){results.push('FAIL '+name+': '+e.message.split('\n').slice(0,4).join(' | '))}};
const sub={};const put=(n,r)=>sub[`users/u/${n}/${r.id}`]=r;
[[1,3,'Canteen lunch',200,'food'],[2,5,'Canteen lunch',180,'food'],[3,8,'canteen lunch',180,'food'],[4,2,'Rickshaw',100,'transport'],[5,6,'Rickshaw',100,'transport'],[6,200,'Old thing',999,'other'],[7,4,'<img src=x onerror=window.pwned=1>',5,'other']]
 .forEach(([id,d,description,amount,category])=>put('expenses',{id,date:ago(d),description,amount,category,paymentMethod:'cash'}));
put('loans',{id:900,type:'owed',personName:'Hamza',amount:3000,currentBalance:1000,date:ago(80),dueDate:ago(2),purpose:'Trip',status:'partial',paymentHistory:[]});
put('loans',{id:901,type:'lent',personName:'Ali',amount:500,currentBalance:500,date:ago(10),dueDate:ago(-5),purpose:'Books',status:'active',paymentHistory:[]});
put('loans',{id:902,type:'lent',personName:'Paid Person',amount:500,currentBalance:0,date:ago(10),dueDate:ago(1),status:'paid',paymentHistory:[]});
put('recurringExpenses',{id:700,description:'Mobile package',amount:900,category:'utilities',paymentMethod:'cash',frequency:'monthly',startDate:ago(28),nextDueDate:ago(-2),autoAdd:false,status:'active'});
put('savingsGoals',{id:1,name:'Laptop',category:'Laptop',target:1000,targetDate:ago(-20),status:'active',createdAt:'a'});
(async()=>{
const h=await H(8774);
const p=await h.fresh({schemaVersion:2,currency:'PKR',finance:{lastYearSeen:now.getFullYear()}},sub);await p.setViewportSize({width:390,height:800});await h.ready(p); // the + button is for phones
const state=()=>p.evaluate(()=>({n:tracker.expenses.length,first:tracker.expenses[0],cloud:Object.values(JSON.parse(localStorage.getItem('__sub'))).length,keys:Object.keys(JSON.parse(localStorage.getItem('__sub'))).filter(k=>k.includes('/expenses/')).length}));
const wait=()=>p.waitForTimeout(900);
await t('usual items come from the last 90 days, most frequent first, with last price',async()=>{const u=await p.evaluate(()=>tracker.usualExpenses());assert.equal(u[0].description,'Canteen lunch');assert.equal(u[0].amount,200);assert.equal(u[0].count,3);assert.ok(!u.some(x=>x.description==='Old thing'))});
await t('two taps save a usual item and text stays text',async()=>{const b=await state();await p.click('#quickFab');assert.equal(await p.evaluate(()=>window.pwned),undefined);assert.equal(await p.locator('#quickModal .qa-usual img').count(),0);await p.click('#quickModal [data-usual="0"]');await wait();const s=await state();assert.equal(s.n,b.n+1);assert.equal(s.keys,b.keys+1);assert.equal(s.first.date,today);assert.equal(s.first.amount,200);assert.equal(await p.locator('#quickModal').count(),0)});
await t('undo removes it from the cloud too',async()=>{const b=await state();await p.click('#undoToast button');await wait();const s=await state();assert.equal(s.n,b.n-1);assert.equal(s.keys,b.keys-1)});
await t('amount then category saves; no amount is refused',async()=>{const b=await state();await p.click('#quickFab');await p.click('#quickModal [data-cat="transport"]');assert.ok(await p.isVisible('#quickModal .mf-error'));assert.equal((await state()).n,b.n);await p.fill('#qaAmount','75.5');await p.click('#quickModal [data-cat="transport"]');await wait();const s=await state();assert.equal(s.n,b.n+1);assert.equal(s.first.amount,75.5);assert.equal(s.first.category,'transport');assert.equal(s.first.description,'Transport')});
await t('full form opens; Escape closes quick add; + hides behind dialogs',async()=>{await p.click('#quickFab');assert.ok(!(await p.isVisible('#quickFab')));await p.keyboard.press('Escape');assert.equal(await p.locator('#quickModal').count(),0);await p.click('#quickFab');await p.click('#quickModal [data-full]');assert.ok(await p.isVisible('#expenseModal'));await p.keyboard.press('Escape')});
const titles=()=>p.locator('#reminders li b').allTextContents();
await t('reminders list what is due, overdue first, and skip paid loans',async()=>{await p.evaluate(()=>tracker.switchPage('dashboard'));assert.match((await titles())[0],/You owe Hamza/);await p.click('#reminders [data-more]');const all=(await titles()).join('|');assert.match(all,/Ali owes you/);assert.match(all,/Mobile package/);assert.match(all,/Laptop still needs/);assert.doesNotMatch(all,/Paid Person/)});
await t('hiding a reminder is remembered after reload',async()=>{await p.locator('#reminders [data-hide]').first().click();assert.doesNotMatch((await titles()).join(),/Hamza/);await h.ready(p);assert.doesNotMatch((await titles()).join(),/Hamza/)});
await t('a reminder opens its page',async()=>{await p.locator('#reminders .rm-open',{hasText:'Ali'}).click();assert.ok(await p.isVisible('#loansPage'))});
await t('streak reminder only near month end and only with a streak',async()=>{const r=await p.evaluate(d=>{const before=tracker.reminders().some(x=>x.id.startsWith('streak'));tracker.savingsTransactions.push({id:5,goalId:1,type:'deposit',amount:1,date:d});const after=tracker.reminders().find(x=>x.id.startsWith('streak'));tracker.savingsTransactions.pop();return{before,after:!!after}},ymd(new Date(now.getFullYear(),now.getMonth()-1,5,12)));assert.equal(r.before,false);assert.equal(r.after,new Date(now.getFullYear(),now.getMonth()+1,0).getDate()-now.getDate()<=10)});
console.log(results.join('\n'));if(results.some(r=>r.startsWith('FAIL'))||h.errs.length)process.exitCode=1;console.log('page errors:',h.errs);await h.b.close();h.srv.close();
})();
