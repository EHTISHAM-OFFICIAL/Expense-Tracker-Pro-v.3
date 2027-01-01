// Two devices, two tabs and stale data
const H=require('./h'),assert=require('assert');
const pad=n=>String(n).padStart(2,'0'),now=new Date();
const today=`${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}`;
const results=[];
const t=async(name,fn)=>{try{await fn();results.push('PASS '+name)}catch(e){results.push('FAIL '+name+': '+e.message.split('\n').slice(0,4).join(' | '))}};
const exp=(id,x={})=>({id,description:'Tea',amount:10,category:'food',date:today,paymentMethod:'cash',notes:'',...x});
(async()=>{
const h=await H(8781);
const open=async(sub={'users/u/expenses/1':exp(1)},finance={})=>{const p=await h.fresh({schemaVersion:2,currency:'PKR',theme:'dark',budget:0,finance:{lastYearSeen:now.getFullYear(),...finance}},sub);await h.ready(p);return p};
const cloud=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('__sub')));
const other=(p,path,value)=>p.evaluate(([k,v])=>{const s=JSON.parse(localStorage.getItem('__sub'));if(v)s[k]=v;else delete s[k];localStorage.setItem('__sub',JSON.stringify(s))},[path,value]);
const back=p=>p.evaluate(()=>{tracker.lastRead=0;document.dispatchEvent(new Event('visibilitychange'))});
const outbox=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('etp_outbox_u')||'null'));
const reload=async p=>{await p.reload();await p.waitForFunction(()=>window.tracker?.cloudReady);await p.waitForTimeout(1200)};

await t('a new year is noticed on load',async()=>{const p=await open(undefined,{lastYearSeen:now.getFullYear()-1});await p.waitForTimeout(600);assert.equal(await p.evaluate(()=>tracker.finance.lastYearSeen),now.getFullYear())});
await t('an auto-added payment is stored once however many devices add it',async()=>{const item={id:7,description:'Rent',amount:100,category:'other',frequency:'monthly',startDate:today,nextDueDate:today,autoAdd:true,paymentMethod:'cash',status:'active',schedule:2};
 const p=await open({'users/u/recurringExpenses/7':item});const first=await p.evaluate(()=>tracker.expenses[0].id);
 const second=await p.evaluate(i=>{tracker.expenses=[];tracker.recurringExpenses=[{...i}];tracker.addDueRecurring();return tracker.expenses[0].id},item);assert.equal(second,first);await p.waitForTimeout(900);assert.equal(Object.keys(await cloud(p)).filter(k=>k.startsWith('users/u/expenses/')).length,1)});
await t('a leftover from a confirmed save does not come back',async()=>{const p=await open();await p.evaluate(e=>localStorage.setItem('etp_outbox_u',JSON.stringify({changes:[{name:'expenses',key:'1',record:e,base:null,tab:'gone'}],settings:{}})),exp(1));
 await reload(p);assert.equal(await outbox(p),null);await other(p,'users/u/expenses/1',exp(1,{amount:30}));await reload(p);assert.deepEqual(await p.evaluate(()=>tracker.expenses.map(e=>e.amount)),[30])});
await t('a recurring payment changed on two devices is joined, not doubled',async()=>{const item={id:7,description:'Rent',amount:100,category:'other',frequency:'monthly',startDate:'2026-01-01',nextDueDate:'2099-01-01',autoAdd:true,paymentMethod:'cash',status:'active',schedule:2};
 const p=await open({'users/u/recurringExpenses/7':item});await p.evaluate(()=>{localStorage.setItem('__fail','batch');tracker.recurringExpenses[0].amount=120;tracker.saveAllData()});await p.waitForTimeout(900);
 await other(p,'users/u/recurringExpenses/7',{...item,lastAdded:today});await p.evaluate(()=>{tracker.savePending=false;localStorage.removeItem('__fail')});await reload(p);
 assert.deepEqual(await p.evaluate(()=>tracker.recurringExpenses.map(r=>[r.amount,r.lastAdded])),[[120,today]])});
await t('a second tab does not drop the first tab\'s unsent changes',async()=>{const p=await open();await p.evaluate(e=>{localStorage.setItem('etp_outbox_u',JSON.stringify({changes:[{name:'expenses',key:'2',record:e,base:null,tab:'other'}],settings:{budget:50},base:{budget:0},tabs:{budget:'other'}}));localStorage.setItem('__fail','batch');tracker.expenses.unshift({...e,id:3,amount:3});tracker.saveAllData()},exp(2,{amount:2}));await p.waitForTimeout(900);
 const o=await outbox(p);assert.deepEqual(o.changes.map(c=>c.key).sort(),['2','3']);assert.equal(o.settings.budget,50);await p.evaluate(()=>{localStorage.removeItem('__fail');return tracker.saveToFirebase()});await p.waitForTimeout(500);assert.deepEqual((await outbox(p)).changes.map(c=>c.key),['2'])});
await t('coming back to an old tab shows what another device saved',async()=>{const p=await open();await other(p,'users/u/expenses/2',exp(2,{description:'Phone add'}));await back(p);await p.waitForFunction(()=>tracker.expenses.length===2,null,{timeout:4000})});
await t('an old tab with unsent changes keeps them',async()=>{const p=await open();await p.evaluate(()=>{localStorage.setItem('__fail','batch');tracker.expenses[0].amount=55;tracker.saveAllData()});await p.waitForTimeout(900);await back(p);await p.waitForTimeout(500);assert.equal(await p.evaluate(()=>tracker.expenses[0].amount),55);await p.evaluate(()=>{tracker.savePending=false;localStorage.removeItem('__fail')})});
await t('reset all also removes what another device added',async()=>{const p=await open();await other(p,'users/u/expenses/2',exp(2));await p.evaluate(()=>tracker.openResetAll());await p.fill('#mf-word','DELETE EVERYTHING');const [d]=await Promise.all([p.waitForEvent('download'),p.click('#moneyModal [type=submit]')]);
 assert.equal(JSON.parse(require('fs').readFileSync(await d.path(),'utf8')).expenses.length,2);await p.waitForTimeout(1200);assert.deepEqual(Object.keys(await cloud(p)).filter(k=>k.startsWith('users/u/expenses/')),[])});
console.log(results.join('\n'));if(results.some(r=>r.startsWith('FAIL'))||h.errs.length)process.exitCode=1;console.log('page errors:',h.errs);await h.b.close();h.srv.close();
})();
