const {chromium}=require('playwright');const fs=require('fs');
const LIB=fs.readFileSync(__dirname+'/lib/package/dist/xlsx.full.min.js','utf8');
(async()=>{
 const f=process.argv[2]; const b=await chromium.launch();
 for (const vp of [{width:1280,height:900},{width:390,height:844}]){
 const p=await b.newPage({viewport:vp});
 await p.route('**/xlsx.full.min.js',r=>r.fulfill({contentType:'application/javascript',body:LIB}));
 await p.goto('file://'+f,{waitUntil:'load'}); await p.waitForFunction(()=>document.querySelectorAll('#list .card, #list .q').length>0,{timeout:60000});
 const inpage=sel=>p.evaluate(async sel=>{ const el=document.querySelector(sel); const t=performance.now(); el.click(); await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))); return Math.round(performance.now()-t); },sel);
 const r=[];
 r.push(['owner toggle',await inpage('#owners input[value=Konae]')]);
 r.push(['owner toggle back',await inpage('#owners input[value=Konae]')]);
 if(vp.width<1000) r.push(['status tap',await inpage('#list .card button[data-st=vm]')]); else { await inpage('#list .q:nth-of-type(3)'); r.push(['status tap',await inpage('#detail button[data-st=na]')]); }
 console.log(vp.width, JSON.stringify(r));
 await p.close(); }
 await b.close();})();
