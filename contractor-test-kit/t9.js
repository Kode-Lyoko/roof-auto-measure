// the 11/17 live features still work in the merged build: search, office leads, schedule reasons
const {chromium}=require('playwright');const fs=require('fs');
const LIB=fs.readFileSync(__dirname+'/lib/package/dist/xlsx.full.min.js','utf8');
(async()=>{ const b=await chromium.launch(); const out=[]; const ok=(n,p,d)=>out.push(`${p?'PASS':'FAIL'}  ${n}${d?'  — '+d:''}`);
 const p=await b.newPage({viewport:{width:390,height:844}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await p.route('**/xlsx.full.min.js',r=>r.fulfill({contentType:'application/javascript',body:LIB}));
 await p.goto('file://'+process.argv[2]); await p.waitForFunction(()=>document.querySelectorAll('#list .card').length>0,null,{timeout:120000});
 // search by an account number taken from the 5th card, then by part of the street
 const id=await p.getAttribute('#list .card:nth-of-type(5)','data-id'), addr=await p.innerText('#list .card:nth-of-type(5) .addr');
 await p.fill('#find',id); await p.press('#find','Enter'); await p.waitForTimeout(400);
 const first=await p.getAttribute('#list .card','data-id'), msg=await p.innerText('#findMsg');
 ok('search by account number puts that customer first', first===id, msg.replace(id,'[acct]').slice(0,90));
 ok('search results still show the rank reason', await p.locator('#list .card .whyrank').count()>0, '');
 const word=(addr.match(/[A-Za-z]{4,}/)||[''])[0]; await p.fill('#find',word); await p.press('#find','Enter'); await p.waitForTimeout(400);
 ok('search by a street word finds customers', (await p.locator('#list .card').count())>0, '');
 await p.click('#findX'); await p.waitForTimeout(400);
 ok('clearing the search brings the ranked list back', await p.getAttribute('#list .card','data-id')!==null&&!(await p.isVisible('#findMsg')), '');
 // office leads (bed bug starts) still tagged, schedule reasons still in Comments
 const ol=await p.evaluate(()=>{ document.querySelectorAll('#srcs input,#pests input,#owners input,#opts input').forEach(i=>i.checked=true); document.querySelector('#owners input').dispatchEvent(new Event('change',{bubbles:true}));
   return document.documentElement.innerHTML.includes('Office lead (O)'); });
 ok('office-lead feature present (bed bug starts tagged)', ol, '');
 await p.click('#modebar [data-mode=sched]'); await p.waitForTimeout(600);
 const sb=await p.innerText('#sBody');
 ok('Schedule Comments still give the reason for each stop', /Reinspection —|New start —|Call list —|Bed bug inspection —/.test(sb), '');
 ok('no JS errors', !errs.length, errs.join(' | '));
 console.log(out.join('\n')); await b.close(); })();
