// Which accounts are in the previous version's export but not this one's? Aggregates only (lane, owner, why).
const {chromium}=require('playwright');const fs=require('fs');
const LIB=fs.readFileSync(__dirname+'/lib/package/dist/xlsx.full.min.js','utf8');
const [oldF,newF]=process.argv.slice(2);
const parse=s=>s.replace(/^﻿/,'').split('\r\n').map(line=>{ const o=[]; let c='',q=false; for(let i=0;i<line.length;i++){ const ch=line[i]; if(q){ if(ch=='"'&&line[i+1]=='"'){c+='"';i++;} else if(ch=='"') q=false; else c+=ch; } else if(ch=='"') q=true; else if(ch==','){o.push(c);c='';} else c+=ch; } o.push(c); return o; });
async function csv(b,f,save){ const p=await b.newPage({viewport:{width:390,height:844},acceptDownloads:true}); await p.route('**/xlsx.full.min.js',r=>r.fulfill({contentType:'application/javascript',body:LIB}));
  await p.goto('file://'+f); await p.waitForFunction(()=>document.querySelectorAll('#list .card, #list .q').length>0,null,{timeout:180000});
  if(save) await p.evaluate(()=>{ const b=[...document.querySelectorAll('button')].find(x=>/Save accounts/.test(x.textContent)); if(b) b.click(); });
  await p.evaluate(()=>{ document.querySelectorAll('#srcs input,#pests input,#owners input,#opts input').forEach(i=>i.checked=true); document.querySelector('#owners input').dispatchEvent(new Event('change',{bubbles:true})); (document.getElementById('exportsPanel')||document.getElementById('exports')).open=true; });
  const [d]=await Promise.all([p.waitForEvent('download'),p.click('#csv')]); const t=fs.readFileSync(await d.path(),'utf8'); await p.close(); return parse(t).filter(r=>r.length>1); }
(async()=>{ const b=await chromium.launch(); const A=await csv(b,oldF), B=await csv(b,newF), S=await csv(b,newF,true);
 const ia=A[0].indexOf('Account'), ib=B[0].indexOf('Account'), il=A[0].indexOf('Lane'), io=A[0].indexOf('Territory');
 const kb=new Set(B.slice(1).map(r=>r[ib])), ks=new Set(S.slice(1).map(r=>r[S[0].indexOf('Account')]));
 const lost=A.slice(1).filter(r=>!kb.has(r[ia])); const by={}; lost.forEach(r=>{ const k=`${r[il]} | ${r[io]}`; by[k]=(by[k]||0)+1; });
 console.log(`old ${A.length-1}, new ${B.length-1}, new with Save button on ${S.length-1}; lost ${lost.length}; lost but in the Save-on export ${lost.filter(r=>ks.has(r[ia])).length}`);
 console.log(JSON.stringify(by,null,0)); await b.close(); })();
