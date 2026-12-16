// Hand-loaded spreadsheets: a full Cross Marketing .xlsx (no 999-row cut-off) and a Backlog .xlsx on the Schedule's Starts button.
// Test files are rebuilt from the page's own saved-reports.json; they never leave the test folder.
const {chromium}=require('playwright');const fs=require('fs'),path=require('path'),os=require('os');
const XLSXN=require(__dirname+'/lib/package'); const LIB=fs.readFileSync(__dirname+'/lib/package/dist/xlsx.full.min.js','utf8');
const page=process.argv[2], data=JSON.parse(fs.readFileSync(process.argv[3],'utf8'));
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'up-'));
const mk=(file,name)=>{ const grid=data.files[file], wb=XLSXN.utils.book_new(); XLSXN.utils.book_append_sheet(wb,XLSXN.utils.aoa_to_sheet(grid),'Sheet1'); const f=path.join(dir,name); XLSXN.writeFile(wb,f); return {f,rows:grid.length-1}; };
const cm=mk('cross-marketing.json','1371__CrossMarketingReport-new.xlsx'), bl=mk('backlog.json','1489_PestTermiteBacklogReport-new.xlsx');
(async()=>{ const b=await chromium.launch(); const out=[]; const ok=(n,p,d)=>out.push(`${p?'PASS':'FAIL'}  ${n}${d?'  — '+d:''}`);
 const p=await b.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await p.route('**/xlsx.full.min.js',r=>r.fulfill({contentType:'application/javascript',body:LIB}));
 await p.goto('file://'+page); await p.waitForFunction(()=>document.querySelectorAll('#list .card, #list .q').length>0,null,{timeout:180000});
 await p.evaluate(()=>document.getElementById('setup').open=true);
 await p.setInputFiles('#file',cm.f); await p.waitForFunction(()=>/CrossMarketingReport-new/.test(document.getElementById('loaded').textContent),null,{timeout:120000}).catch(()=>{});
 const line=await p.evaluate(()=>[...document.querySelectorAll('#loaded li')].map(l=>l.textContent).find(t=>/CrossMarketingReport-new/.test(t))||'');
 const n=+((line.match(/([\d,]+) rows/)||[])[1]||'0').replace(/,/g,'');
 ok(`a full Cross Marketing .xlsx loads every row (${cm.rows.toLocaleString()}), no 999 cut-off`, n===cm.rows&&!/couldn't read/.test(line), line.slice(0,140));
 await p.click('#modebar [data-mode=sched]'); await p.waitForTimeout(500);
 await p.setInputFiles('#sStarts',bl.f); await p.waitForFunction(()=>/starts read|couldn't read|no Backlog rows/i.test(document.getElementById('sMsg').textContent),null,{timeout:120000}).catch(()=>{});
 const msg=await p.textContent('#sMsg');
 ok(`the Schedule's Starts button reads a Backlog .xlsx (${bl.rows} rows)`, new RegExp(`${bl.rows} starts read`).test(msg), msg.slice(0,140));
 ok('no JS errors', !errs.length, errs.join(' | '));
 console.log(out.join('\n')); await b.close(); })();
