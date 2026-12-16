// v0.24: reinspection-due customers on the call list, phones from notes, export comparison with v0.23 (aggregates only)
const {chromium}=require('playwright');const fs=require('fs');
const LIB=fs.readFileSync(__dirname+'/lib/package/dist/xlsx.full.min.js','utf8');
const [oldF,newF]=process.argv.slice(2);
async function open(b,f,vp){ const p=await b.newPage({viewport:vp||{width:390,height:844},acceptDownloads:true}); p.errs=[]; p.on('pageerror',e=>p.errs.push(e.message));
  await p.route('**/xlsx.full.min.js',r=>r.fulfill({contentType:'application/javascript',body:LIB}));
  await p.goto('file://'+f); await p.waitForFunction(()=>document.querySelectorAll('#list .card, #list .q').length>0,null,{timeout:180000}); return p; }
async function csv(p){ await p.evaluate(()=>{ document.querySelectorAll('#srcs input,#pests input,#owners input,#opts input').forEach(i=>i.checked=true); document.querySelector('#owners input').dispatchEvent(new Event('change',{bubbles:true})); (document.getElementById('exportsPanel')||document.getElementById('exports')).open=true; });
  const [d]=await Promise.all([p.waitForEvent('download'),p.click('#csv')]); return fs.readFileSync(await d.path(),'utf8'); }
const parse=s=>s.replace(/^﻿/,'').split('\r\n').map(line=>{ const o=[]; let c='',q=false; for(let i=0;i<line.length;i++){ const ch=line[i]; if(q){ if(ch=='"'&&line[i+1]=='"'){c+='"';i++;} else if(ch=='"') q=false; else c+=ch; } else if(ch=='"') q=true; else if(ch==','){o.push(c);c='';} else c+=ch; } o.push(c); return o; });
(async()=>{ const b=await chromium.launch(); const out=[]; const ok=(n,pass,d)=>out.push(`${pass?'PASS':'FAIL'}  ${n}${d?'  — '+d:''}`);
 const A=parse(await csv(await open(b,oldF))), p=await open(b,newF), B=parse(await csv(p));
 const hA=A[0], hB=B[0], ia=hA.indexOf('Account'), ib=hB.indexOf('Account'), il=hB.indexOf('Lists'), iph=hB.indexOf('Phone');
 const mA=new Map(A.slice(1).filter(r=>r.length>1).map(r=>[r[ia],r])), mB=new Map(B.slice(1).filter(r=>r.length>1).map(r=>[r[ib],r]));
 const lost=[...mA.keys()].filter(k=>!mB.has(k)), added=[...mB.keys()].filter(k=>!mA.has(k));
 ok('every account from the earlier version is still in the export', !lost.length, `${mA.size} -> ${mB.size}`);
 out.push(`INFO  ${added.length} accounts added; ${added.filter(k=>/Reinspection due/.test(mB.get(k)[il])).length} of them are on the reinspection list`);
 out.push(`INFO  added accounts with a phone: ${added.filter(k=>mB.get(k)[iph]).length}/${added.length}`);
 const rank=new Set(['Rank','Score','Lane','Why Ranked']), cols={}; let accts=0;
 for(const [k,ra] of mA){ const rb=mB.get(k); if(!rb) continue; let ch=false; hA.forEach((h,i)=>{ if(rank.has(h)) return; const j=hB.indexOf(h); if(ra[i]!==rb[j]){ cols[h]=(cols[h]||0)+1; ch=true; } }); if(ch) accts++; }
 out.push(`INFO  existing accounts with changed (non-ranking) columns: ${accts} — ${JSON.stringify(cols)}`);
 // the reinspection list on screen
 const r=await p.evaluate(()=>{ const R={}; document.querySelectorAll('#srcs input').forEach(i=>i.checked=i.value==='ri'); document.querySelectorAll('#pests input,#owners input').forEach(i=>i.checked=true);
   document.querySelector('#owners input').dispatchEvent(new Event('change',{bubbles:true}));
   const c=document.querySelector('#list .card'); R.n=document.querySelectorAll('#list .card').length; R.tag=c&&c.querySelector('.tags').textContent.replace(/\s+/g,' ');
   R.lane=c&&c.querySelector('.tag.lane').textContent; R.script=c&&[...c.querySelectorAll('details summary')].map(s=>s.textContent).find(t=>/^Script/.test(t));
   R.angle=c&&[...c.querySelectorAll('.angle')].map(x=>x.textContent).find(t=>/Reinspection due:/.test(t))||'';
   R.box=!!document.querySelector('#srcs input[value=ri]');
   document.querySelector('#srcs input[value=ri]').checked=false; document.querySelector('#owners input').dispatchEvent(new Event('change',{bubbles:true}));
   R.afterUntick=document.querySelectorAll('#list .card').length;
   document.querySelectorAll('#srcs input').forEach(i=>i.checked=true); document.querySelector('#owners input').dispatchEvent(new Event('change',{bubbles:true}));
   // a card whose phone came from the notes
   const all=[...document.querySelectorAll('#list .where')].map(x=>x.textContent).find(t=>/Phone number written in the/.test(t));
   R.note=all||''; return R; });
 ok('"Reinspection due" box under Lists', r.box, '');
 ok('reinspection customers show on the call list', r.n>0, `${r.n} cards on the first page`);
 ok('they rank in the Need lane with the reinspection reason', r.lane==='Need'&&/Reinspection due/.test(r.tag), `${r.lane} · ${r.tag.slice(0,90)}`);
 ok('their script is the reinspection script', /Reinspection due/.test(r.script||''), r.script);
 ok('the card explains the reinspection', /Yearly reinspection/.test(r.angle), r.angle.slice(0,110));
 ok('unticking the box hides them', r.afterUntick===0, `${r.afterUntick} left`);
 // note-phone label (search all accounts by expanding)
 const note=await p.evaluate(()=>{ document.querySelectorAll('#srcs input,#pests input,#owners input,#opts input').forEach(i=>i.checked=true); document.querySelector('#owners input').dispatchEvent(new Event('change',{bubbles:true}));
   let guard=0; while(document.getElementById('more')&&guard++<8) document.getElementById('more').click();
   const w=[...document.querySelectorAll('#list .where')].map(x=>x.textContent); return {svc:w.filter(t=>/job instructions|callback instructions|Material Usage|Service Calls/.test(t)&&/^Phone/.test(t)).length, cards:document.querySelectorAll('#list .card').length}; });
 ok('no phone number comes from Material Usage, Service Calls or Callbacks To Do', note.svc===0, `${note.svc} such phones across ${note.cards} cards`);
 ok('no JS errors', !p.errs.length, p.errs.join(' | '));
 console.log(out.join('\n')); await b.close(); })();
