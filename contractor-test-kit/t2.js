const {chromium}=require('playwright');const fs=require('fs');
const LIB=fs.readFileSync(__dirname+'/lib/package/dist/xlsx.full.min.js','utf8');
(async()=>{ const f=process.argv[2]; const b=await chromium.launch(); const out=[];
 // A. offline: load a spreadsheet by hand -> clear message, nothing breaks
 { const p=await b.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await p.route(/cdnjs|jsdelivr|unpkg/,r=>r.abort());
   await p.goto('file://'+f); await p.waitForTimeout(3000); await p.evaluate(()=>document.getElementById('setup').open=true);
   await p.setInputFiles('#file',__dirname+'/test.csv'); await p.waitForTimeout(1500);
   out.push(['offline upload message', (await p.innerText('#loaded')).split('\n').find(l=>/test\.csv/.test(l))]); out.push(['offline upload errors',errs]);
   out.push(['accounts still listed', await p.innerText('#tCalls b')]); await p.close(); }
 // B. tax + Home Walk + calling hours at 10 PM + Escape
 { const p=await b.newPage({viewport:{width:390,height:844}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
   await p.clock.install({time:new Date('2026-11-18T22:15:00')});
   await p.route('**/xlsx.full.min.js',r=>r.fulfill({contentType:'application/javascript',body:LIB}));
   await p.goto('file://'+f); await p.clock.runFor(4000); await p.waitForTimeout(500);
   out.push(['taxOf(1000)', await p.evaluate(()=>taxOf(1000))]);
   const dialogs=[]; p.on('dialog',async d=>{ dialogs.push(d.message()); await d.dismiss(); });
   const href=await p.getAttribute('#list .card .contact a.pri','href');
   await p.evaluate(()=>document.querySelector('#list .card .contact a.pri').click()); await p.waitForTimeout(300);
   out.push(['10:15 PM call tap dialog',dialogs[0]]); out.push(['call link',href]);
   await p.evaluate(()=>document.querySelector('#list .card [data-walk]').click()); await p.waitForTimeout(200);
   await p.evaluate(()=>document.getElementById('xyes').click()); await p.waitForTimeout(400);
   out.push(['mode after transfer', await p.evaluate(()=>[...document.querySelectorAll('#modebar button')].find(b=>b.classList.contains('on')).textContent)]);
   out.push(['customer filled', await p.inputValue('#cName')]);
   await p.evaluate(()=>{ go('walk'); }); await p.waitForTimeout(200);
   await p.evaluate(()=>{ document.querySelector('#walkList input[type=checkbox]').click(); }); await p.waitForTimeout(200);
   await p.evaluate(()=>go('opps')); await p.waitForTimeout(200);
   const priceSel=await p.evaluate(()=>{ const i=[...document.querySelectorAll('#oppList input')].find(x=>/price/i.test(x.id+' '+JSON.stringify(x.dataset)+' '+((x.closest('label')||{}).textContent||''))); if(!i) return [...document.querySelectorAll('#oppList input')].map(x=>x.outerHTML.slice(0,90)).slice(0,8); i.value='1000'; i.dispatchEvent(new Event('input',{bubbles:true})); i.dispatchEvent(new Event('change',{bubbles:true})); return i.outerHTML.slice(0,120); });
   out.push(['price input',priceSel]); await p.waitForTimeout(300);
   const txt=await p.evaluate(()=>document.getElementById('ct').innerText);
   out.push(['tax lines', [...new Set(txt.split('\n').filter(l=>/tax/i.test(l)))].slice(0,8)]);
   out.push(['any 6.35 left', /6\.35/.test(txt)]);
   await p.evaluate(()=>go('sum')); await p.waitForTimeout(200); out.push(['summary header', await p.evaluate(()=>document.getElementById('sumTable').rows[0].innerText.replace(/\s+/g,' '))]);
   await p.evaluate(()=>showMode('sched')); await p.waitForTimeout(400); await p.click('#sAdd'); const vis1=await p.isVisible('#apbox'); await p.keyboard.press('Escape'); out.push(['apbox open then Escape', vis1, await p.isVisible('#apbox')]);
   out.push(['errors',errs]); await p.close(); }
 console.log(out.map(x=>JSON.stringify(x)).join('\n')); await b.close(); })();
