const {chromium}=require('playwright');const fs=require('fs');
const LIB=fs.readFileSync(__dirname+'/lib/package/dist/xlsx.full.min.js','utf8'), AXE=fs.readFileSync(__dirname+'/lib/axe/axe.min.js','utf8');
(async()=>{ const b=await chromium.launch(); const agg={};
 for(const dark of [false,true]){ const p=await b.newPage({viewport:{width:390,height:844}}); await p.route('**/xlsx.full.min.js',r=>r.fulfill({contentType:'application/javascript',body:LIB}));
  await p.goto('file://'+process.argv[2]); await p.waitForFunction(()=>document.querySelectorAll('#list .card').length>0,null,{timeout:180000});
  for(const m of ['pt','ct','hist','sched']){ await p.click(`#modebar [data-mode=${m}]`); await p.waitForTimeout(400); await p.addScriptTag({content:AXE}); await p.evaluate(d=>document.body.classList.toggle('dark',d),dark);
   const r=await p.evaluate(async()=>{ const res=await axe.run(document,{runOnly:['color-contrast'],resultTypes:['violations']}); return (res.violations[0]||{nodes:[]}).nodes.map(n=>{ const d=(n.any[0]||{}).data||{}; const el=document.querySelector(n.target[0]); return {sel:(el?el.tagName.toLowerCase()+(el.className&&typeof el.className==='string'?'.'+el.className.trim().split(/\s+/).join('.'):''):n.target[0]).slice(0,40),fg:d.fgColor,bg:d.bgColor,ratio:d.contrastRatio,need:d.expectedContrastRatio}; }); });
   for(const x of r){ const k=`${dark?'dark':'light'} ${x.sel} ${x.fg} on ${x.bg}`; agg[k]=agg[k]||{n:0,ratio:x.ratio,need:x.need}; agg[k].n++; } }
  await p.close(); }
 for(const [k,v] of Object.entries(agg).sort((a,b)=>b[1].n-a[1].n).slice(0,22)) console.log(`${String(v.n).padStart(4)}  ${v.ratio}:1 (needs ${v.need})  ${k}`);
 await b.close(); })();
