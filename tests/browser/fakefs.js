// In-memory Firestore kept in localStorage. __cloud = users/u, __sub = subcollection docs.
// __fail: 'batch' | 'read' | 'write' | 'offline' | 'down' (no connection) forces that operation to fail; 'hang' never acknowledges until cleared.
module.exports=`export const getFirestore=()=>({});
const get=(k)=>JSON.parse(localStorage.getItem(k)||'{}'), put=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
const down=()=>{if(localStorage.getItem('__fail')==='down')throw Object.assign(new Error('client is offline'),{code:'unavailable'})};
const fail=(op)=>{down();const f=localStorage.getItem('__fail');if(f===op||(f==='offline'&&op!=='read'))throw new Error('forced '+op+' failure')};
export const doc=(db,...p)=>({path:p.join('/')}), collection=(db,...p)=>({path:p.join('/')});
const hang=async()=>{while(localStorage.getItem('__fail')==='hang')await new Promise(r=>setTimeout(r,100))};
const DEL='__delete__'; export const deleteField=()=>DEL;
export const getDoc=async(r)=>{down();const d=!r||r.path==='users/u'?get('__cloud'):get('__sub')[r.path];return{exists:()=>!!d,data:()=>d}};
export const query=(c,...p)=>Object.assign({},c,...p),orderBy=()=>({}),documentId=()=>'__name__',limit=(n)=>({n}),startAfter=(s)=>({after:s.id});
export const updateDoc=async(r,d)=>{await hang();fail('write');const c={...get('__cloud')};for(const[k,v]of Object.entries(d)){const[h,t]=k.split('.');if(t){c[h]={...(c[h]||{}),[t]:v}}else if(v===DEL)delete c[k];else c[k]=v}
 if(get('__cloud').schemaVersion===2&&['expenses','recurringExpenses','loans','challenges','merchantHistory'].some(k=>k in c))throw new Error('rules: old arrays refused');
 window.__writes=(window.__writes||0)+1;put('__cloud',c)};
export const setDoc=async(r,d)=>{fail('write');const s=get('__sub');s[r.path]=d;put('__sub',s)};
export const getDocs=async(c)=>{fail('read');const denied=()=>Object.assign(new Error('denied'),{code:'permission-denied'});if((localStorage.getItem('__deny')||'').split(',').includes(c.path.split('/').pop()))throw denied();window.__reads=(window.__reads||0)+1;let rows=Object.entries(get('__sub')).filter(([k])=>k.startsWith(c.path+'/')).map(([k,v])=>({id:k.slice(c.path.length+1),data:()=>v})).sort((a,b)=>a.id<b.id?-1:1);
 if(c.after!==undefined)rows=rows.filter(r=>r.id>c.after);if(c.n)rows=rows.slice(0,c.n);return{docs:rows,size:rows.length,metadata:{fromCache:localStorage.getItem('__fail')==='cache'},forEach:(f)=>rows.forEach(f)}};
export const writeBatch=()=>{const ops=[];return{set:(r,d)=>ops.push([r.path,d]),delete:(r)=>ops.push([r.path]),commit:async()=>{await hang();fail('batch');window.__batches=(window.__batches||[]).concat(JSON.stringify(ops).length);if(ops.length>500)throw new Error('batch too big');
 const s=get('__sub');for(const[k,v]of ops){if(v===undefined)delete s[k];else s[k]=v}put('__sub',s);window.__ops=(window.__ops||[]).concat(ops.map(o=>(o[1]?'set ':'del ')+o[0]))}}};
export const deleteDoc=0,where=0,Timestamp=0,serverTimestamp=0;`;
