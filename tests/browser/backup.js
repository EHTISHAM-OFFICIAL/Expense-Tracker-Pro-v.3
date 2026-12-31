const H=require('./h'),assert=require('assert'),fs=require('fs'),path=require('path'),os=require('os');
const year=new Date().getFullYear();
const results=[];
const t=async(name,fn)=>{try{await fn();results.push('PASS '+name)}catch(e){results.push('FAIL '+name+': '+e.message.split('\n').slice(0,4).join(' | '))}};
const sub={};const put=(n,r)=>sub[`users/u/${n}/${r.id}`]=r;
[[1,`${year-1}-03-05`,500,'Books'],[2,`${year-1}-07-09`,9000,'secret-laptop'],[3,`${year-1}-07-10`,100,'Books']]
 .forEach(([id,date,amount,description])=>put('expenses',{id,date,amount,description,category:'food',paymentMethod:'cash'}));
const file=path.join(os.tmpdir(),'protected.json');
(async()=>{
const h=await H(8780);
const p=await h.fresh({schemaVersion:2,currency:'PKR',finance:{lastYearSeen:year}},sub);await h.ready(p);
const go=name=>p.evaluate(n=>tracker.switchPage(n),name);
const submit=()=>p.click('#moneyModal [type="submit"]');
const error=async pattern=>{await p.waitForSelector('#moneyModal .mf-error:not([hidden])');assert.match(await p.textContent('#moneyModal .mf-error'),pattern)};
await t('a weak or mistyped password downloads nothing',async()=>{await go('settings');await p.click('[data-act="backup-locked"]');await p.fill('#mf-password','short');await p.fill('#mf-again','short');await submit();await error(/at least 8/);await p.fill('#mf-password','long enough 1');await p.fill('#mf-again','long enough 2');await submit();await error(/not the same/)});
await t('downloads a locked file with no readable records',async()=>{await p.fill('#mf-again','long enough 1');const [d]=await Promise.all([p.waitForEvent('download'),submit()]);assert.match(d.suggestedFilename(),/_protected\.json$/);await d.saveAs(file);assert.doesNotMatch(fs.readFileSync(file,'utf8'),/secret-laptop|expenses/)});
await t('a wrong password changes nothing',async()=>{await p.setInputFiles('#stRestore',file);await p.fill('#mf-password','not the one');await submit();await error(/did not open/);assert.equal(await p.locator('#importConfirmModal').count(),0)});
await t('the right password reaches the usual review, and merge adds no duplicates',async()=>{await p.fill('#mf-password','long enough 1');await submit();await p.waitForSelector('#importConfirmModal');assert.match(await p.textContent('#importConfirmModal'),/Found 3 expenses/);await p.click('#importConfirmModal [data-import]');await p.waitForTimeout(500);assert.equal(await p.evaluate(()=>tracker.expenses.length),3)});
await t('year in review opens on last year in January, this year otherwise, and saves a picture',async()=>{await go('history');await p.click('#historyPage [data-recap="year"]');const january=new Date().getMonth()===0;assert.equal(await p.inputValue('#recapMonth'),`y${january?year-1:year}`);await p.selectOption('#recapMonth',`y${year-1}`);const label=await p.getAttribute('#recapModal canvas','aria-label');assert.match(label,new RegExp(`${year-1} in review`));assert.match(label,/spent ₨\s?9,600/);assert.match(label,/biggest month July/);await p.check('#recapHide');assert.doesNotMatch(await p.getAttribute('#recapModal canvas','aria-label'),/9,600/);const [d]=await Promise.all([p.waitForEvent('download'),p.click('#recapModal [data-save]')]);assert.equal(d.suggestedFilename(),`recap ${year-1}.png`)});
console.log(results.join('\n'));if(results.some(r=>r.startsWith('FAIL'))||h.errs.length)process.exitCode=1;console.log('page errors:',h.errs);await h.b.close();h.srv.close();
})();
