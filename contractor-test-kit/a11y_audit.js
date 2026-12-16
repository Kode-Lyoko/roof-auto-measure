// Accessibility audit (axe-core, WCAG 2.1 A/AA) of every tab at phone and desktop width. Aggregates only.
const {chromium}=require('playwright');const fs=require('fs');
const LIB=fs.readFileSync(__dirname+'/lib/package/dist/xlsx.full.min.js','utf8'), AXE=fs.readFileSync(__dirname+'/lib/axe/axe.min.js','utf8');
(async()=>{ const b=await chromium.launch(); const all={};
 for(const vp of [{width:390,height:844},{width:1280,height:900}]){ const p=await b.newPage({viewport:vp});
  await p.route('**/xlsx.full.min.js',r=>r.fulfill({contentType:'application/javascript',body:LIB}));
  await p.goto('file://'+process.argv[2]); await p.waitForFunction(()=>document.querySelectorAll('#list .card, #list .q').length>0,null,{timeout:180000});
  for(const m of ['pt','ct','hist','sched']){ await p.click(`#modebar [data-mode=${m}]`); await p.waitForTimeout(500); await p.addScriptTag({content:AXE});
    for(const dark of [false,true]){ await p.evaluate(d=>document.body.classList.toggle('dark',d),dark);
    const r=await p.evaluate(async()=>{ const res=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']},resultTypes:['violations']});
      return res.violations.map(v=>({id:v.id,impact:v.impact,n:v.nodes.length,help:v.help,eg:v.nodes.slice(0,2).map(n=>n.target.join(' ')).join(' | ')})); });
    for(const v of r){ const k=v.id; all[k]=all[k]||{impact:v.impact,help:v.help,where:new Set(),n:0,eg:v.eg}; all[k].where.add(`${vp.width}/${m}${dark?'/dark':''}`); all[k].n+=v.n; } }
    await p.evaluate(()=>document.body.classList.remove('dark')); }
  await p.close(); }
 const order={critical:0,serious:1,moderate:2,minor:3};
 for(const [k,v] of Object.entries(all).sort((a,b)=>order[a[1].impact]-order[b[1].impact]||b[1].n-a[1].n)) console.log(`${v.impact.padEnd(9)} ${k.padEnd(26)} ${String(v.n).padStart(5)} nodes · ${v.help} · ${[...v.where].slice(0,4).join(', ')}${v.where.size>4?' …':''}\n           e.g. ${v.eg.slice(0,150)}`);
 await b.close(); })();
