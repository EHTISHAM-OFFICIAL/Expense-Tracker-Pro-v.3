// Urdu: switching, right to left, stored data untouched
const H=require('./h'),assert=require('assert');
const results=[];
const t=async(name,fn)=>{try{await fn();results.push('PASS '+name)}catch(e){results.push('FAIL '+name+': '+e.message.split('\n').slice(0,4).join(' | '))}};
const today=new Date().toISOString().slice(0,10);
const sub={'users/u/expenses/1':{id:1,date:today,amount:100,category:'food',description:'Savings',paymentMethod:'cash',notes:''}};
const cloud={schemaVersion:2,currency:'PKR',budget:5000,finance:{lastYearSeen:new Date().getFullYear(),setupDone:true}};
(async()=>{
const h=await H(8782);
const p=await h.fresh(cloud,sub);await h.ready(p);
const ready=async()=>{await p.waitForFunction(()=>window.tracker?.cloudReady&&!document.documentElement.classList.contains('auth-pending'));await p.waitForTimeout(900)};
await t('choosing Urdu in Settings turns the app right to left',async()=>{await p.evaluate(()=>tracker.switchPage('settings'));await Promise.all([p.waitForNavigation(),p.selectOption('[data-language]','ur')]);await ready();assert.equal(await p.getAttribute('html','dir'),'rtl');assert.match(await p.textContent('.nav-tabs, nav'),/ڈیش بورڈ/)});
await t('what you typed is never translated',async()=>{assert.equal((await p.textContent('.expense-description')).trim(),'Savings')});
await t('forms still save the English values',async()=>{await p.evaluate(()=>tracker.openAddModal());await p.fill('#expenseForm input[type="number"]','40');await p.fill('#description','Chai');await p.selectOption('#category','transport');await p.selectOption('#paymentMethod','cash');await p.click('#expenseForm [type="submit"]');await p.waitForTimeout(900);const e=await p.evaluate(()=>tracker.expenses.find(x=>x.description==='Chai'));assert.equal(e.category,'transport');assert.equal(e.paymentMethod,'cash')});
await t('no page spills sideways on a phone',async()=>{await p.setViewportSize({width:360,height:740});for(const pg of ['dashboard','savings','analytics','history','challenges','recurring','loans','settings']){await p.evaluate(x=>tracker.switchPage(x),pg);await p.waitForTimeout(500);assert.equal(await p.evaluate(()=>Math.max(0,document.documentElement.scrollWidth-innerWidth)),0,pg)}});
await t('English comes back',async()=>{await Promise.all([p.waitForNavigation(),p.selectOption('[data-language]','en')]);await ready();assert.notEqual(await p.getAttribute('html','dir'),'rtl')});
console.log(results.join('\n'));if(results.some(r=>r.startsWith('FAIL'))||h.errs.length)process.exitCode=1;console.log('page errors:',h.errs);await h.b.close();h.srv.close();
})();
