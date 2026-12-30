const H=require('./h'),assert=require('assert'),fs=require('fs');
const pad=n=>String(n).padStart(2,'0'), now=new Date();
const month=b=>{const d=new Date(now.getFullYear(),now.getMonth()-b,1);return `${d.getFullYear()}-${pad(d.getMonth()+1)}`};
const results=[];
const t=async(name,fn)=>{try{await fn();results.push('PASS '+name)}catch(e){results.push('FAIL '+name+': '+e.message.split('\n').slice(0,4).join(' | '))}};
const sub={};const put=(n,r)=>sub[`users/u/${n}/${r.id}`]=r;
[[1,'05',200,'<img src=x onerror=window.pwned=1>'],[2,'06',200,'<img src=x onerror=window.pwned=1>'],[3,'07',9000,'A very long description that could never fit on one line of the picture at all']]
 .forEach(([id,d,amount,description])=>put('expenses',{id,date:`${month(1)}-${d}`,amount,description,category:'food',paymentMethod:'cash'}));
(async()=>{
const h=await H(8779);
const p=await h.fresh({schemaVersion:2,currency:'PKR',finance:{lastYearSeen:now.getFullYear()}},sub);await h.ready(p);
const label=()=>p.locator('#recapModal canvas').getAttribute('aria-label');
await t('opens from History with a drawn picture, and text stays text',async()=>{await p.evaluate(()=>tracker.switchPage('history'));await p.click('#historyPage [data-recap]');await p.selectOption('#recapMonth',month(1));assert.match(await label(),/spent ₨\s?9,400/);assert.equal(await p.evaluate(()=>window.pwned),undefined);assert.deepEqual(await p.evaluate(()=>{const c=document.querySelector('#recapModal canvas');return[c.width,c.height]}),[1080,1350])});
await t('hiding amounts removes them from the picture',async()=>{await p.check('#recapHide');const l=await label();assert.match(l,/amounts hidden/);assert.doesNotMatch(l,/9,400/)});
await t('saves a PNG named after the month',async()=>{const [d]=await Promise.all([p.waitForEvent('download'),p.click('#recapModal [data-save]')]);assert.equal(d.suggestedFilename(),`recap ${month(1)}.png`);const bytes=fs.readFileSync(await d.path());assert.equal(bytes.subarray(1,4).toString(),'PNG')});
await t('Escape closes it, Analytics opens it too',async()=>{await p.keyboard.press('Escape');assert.equal(await p.locator('#recapModal').count(),0);await p.evaluate(()=>tracker.switchPage('analytics'));await p.click('#analyticsPage [data-recap]');assert.ok(await p.isVisible('#recapModal'));await p.keyboard.press('Escape')});
console.log(results.join('\n'));if(results.some(r=>r.startsWith('FAIL'))||h.errs.length)process.exitCode=1;console.log('page errors:',h.errs);await h.b.close();h.srv.close();
})();
