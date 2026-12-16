const {chromium}=require('playwright');const fs=require('fs');
const LIB=fs.readFileSync(__dirname+'/lib/package/dist/xlsx.full.min.js','utf8');
(async()=>{ const b=await chromium.launch();
 for(let run=0;run<1;run++) for(const f of process.argv.slice(2)){
   const p=await b.newPage({viewport:{width:390,height:844}});
   await p.route('**/xlsx.full.min.js',r=>r.fulfill({contentType:'application/javascript',body:LIB}));
   const cdp=await p.context().newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});   // roughly a mid-range phone
   const t0=Date.now(); await p.goto('file://'+f,{waitUntil:'load',timeout:120000}); const tl=Date.now()-t0;
   await p.waitForFunction(()=>document.querySelectorAll('#list .card').length>0,null,{timeout:120000,polling:50}); const tc=Date.now()-t0;
   console.log(f.split('/').pop(),'load event',tl,'ms · first card',tc,'ms (4x CPU throttle)'); await p.close(); }
 await b.close(); })();
