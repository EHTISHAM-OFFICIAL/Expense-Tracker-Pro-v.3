// Summaries that lead to their details
const H=require('./h'),assert=require('assert');
const pad=n=>String(n).padStart(2,'0'),now=new Date();
const today=`${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}`;
const results=[];
const t=async(name,fn)=>{try{await fn();results.push('PASS '+name)}catch(e){results.push('FAIL '+name+': '+e.message.split('\n').slice(0,3).join(' | '))}};
const sub={};[[1,'food'],[2,'food'],[3,'transport']].forEach(([id,category])=>sub[`users/u/expenses/${id}`]={id,description:'Tea',amount:10,category,date:today,paymentMethod:'cash'});
sub['users/u/recurringExpenses/7']={id:7,description:'Rent',amount:100,category:'bills',frequency:'monthly',startDate:today,nextDueDate:'2099-01-01',autoAdd:false,paymentMethod:'cash',status:'active',schedule:2};
(async()=>{const h=await H(8782);
const p=await h.fresh({schemaVersion:2,currency:'PKR',finance:{lastYearSeen:now.getFullYear()}},sub);await h.ready(p);
const go=n=>p.evaluate(x=>tracker.switchPage(x),n);
await t('a category on History filters the list',async()=>{await go('history');await p.click('.hs-cat >> nth=0');await p.waitForTimeout(300);assert.equal(await p.evaluate(()=>tracker.history.category),'food')});
await t('a category on Recurring marks its bills',async()=>{await go('recurring');await p.click('.share-list > li >> nth=0');await p.waitForTimeout(200);assert.equal(await p.locator('.rc-row.interaction-highlight').count(),1)});
await t('an Analytics item opens its panel and stays on Analytics',async()=>{await go('analytics');await p.click('#categoryCompare .cmp-list li >> nth=0');await p.waitForSelector('#detailPanel .dp-sheet',{state:'visible'});assert.equal(await p.evaluate(()=>document.querySelector('.page.active').id),'analyticsPage')});
console.log(results.join('\n'));if(results.some(r=>r.startsWith('FAIL'))||h.errs.length)process.exitCode=1;console.log('page errors:',h.errs);await h.b.close();h.srv.close();
})();
