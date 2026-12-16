// v0.22 behaviour tests: retry rhythm, follow-up beats retry, booked-callback wait, find-contact note, History version, screenshots.
const {chromium}=require('playwright');const fs=require('fs'),path=require('path'),os=require('os');
const LIB=fs.readFileSync(__dirname+'/lib/package/dist/xlsx.full.min.js','utf8');
let html=fs.readFileSync(process.argv[2],'utf8'); const HOOK="\n})();</script>\n<script>";   // end of the main script (unique; v0.42 wrapped the Home Walk)
html=html.replace(HOOK,"\nwindow.__T={current,draw,get STATUS(){return STATUS},get LOG(){return LOG},logAct,actMeta,prioritize,setCallField};"+HOOK);
const tmp=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'ctr-')),'p.html'); fs.writeFileSync(tmp,html);
(async()=>{ const b=await chromium.launch(); const out=[]; const ok=(name,pass,detail)=>out.push(`${pass?'PASS':'FAIL'}  ${name}${detail?'  — '+detail:''}`);
 for(const vp of [{width:390,height:844},{width:1280,height:900}]){
 const p=await b.newPage({viewport:vp}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await p.route('**/xlsx.full.min.js',r=>r.fulfill({contentType:'application/javascript',body:LIB}));
 await p.goto('file://'+tmp); await p.waitForFunction(()=>window.__T&&__T.current().rows.length>0,null,{timeout:120000}); await p.waitForTimeout(800);
 if(vp.width===390){
  const r=await p.evaluate(()=>{ const T=__T, R={}; const rows=()=>T.current().rows, find=id=>rows().find(x=>x.id===id), idx=id=>rows().findIndex(x=>x.id===id);
   const callable=rows().filter(r=>r.phone);
   // 1. voicemail -> lane 8 with a retry date 2 days out
   const a=callable[0].id; document.querySelector(`#list .card[data-id="${a}"] button[data-st=vm]`).click(); let x=find(a);
   R.vm={lane:x.lane,why:x.why.join(' · '),rank:idx(a)+1,badge:document.querySelector(`#list .card[data-id="${a}"] .prio`)?.textContent};
   // 2. three tries in two weeks -> rests 14 days and says switch channel
   const c=callable[1].id; for(let k=0;k<3;k++){ T.STATUS[c]={s:'na',d:Date.now()}; T.logAct('Call result','test',"No answer",{id:c,act:'na'}); } T.draw(); x=find(c);
   R.threeTries={lane:x.lane,why:x.why.join(' · ')};
   // 3. a follow-up date that is due beats the retry wait
   T.setCallField(c,'fu','2026-01-01'); T.draw(); x=find(c); R.followUpDue={lane:x.lane,rank:idx(c)+1};
   // 4. History events carry the ranking version
   R.historyVersion=T.LOG[0]&&T.LOG[0].rv;
   // 5. "To call" counts only lanes 0-3
   R.toCall=+document.querySelector('#tCalls b').textContent; R.lanes03=rows().filter(r=>r.lane<=3).length;
   // 6. every row has a reason; unreachable rows say how to find them
   R.allHaveWhy=rows().every(r=>r.why&&r.why.length);
   document.querySelectorAll('#owners input').forEach(i=>i.checked=i.value==='?'); T.draw();
   R.unplacedNote=(document.querySelector('#list .card .warn')||{}).textContent||'';
   document.querySelectorAll('#owners input').forEach(i=>i.checked=i.defaultChecked); T.draw();
   // 7. booked callback before the visit waits in lane 8 (synthetic: move one pending visit into the future)
   const acc=T.current().rows.find(r=>r.phone&&!r.vis.some(s=>s.pend)&&r.sig.some(s=>s.src==='sc'));
   if(acc){ const s=acc.sig.find(s=>s.src==='sc'); const saved=s.pend; s.pend={d:Math.floor(Date.now()/864e5)+3,status:'Pending',route:'311-15',ins:''}; const P=T.prioritize(acc,[]); R.futureVisit={lane:P.lane,why:P.why.join(' · ')}; s.pend=saved; }
   return R; });
  ok('Left VM moves the account to "Try again later" with a date 2 days out', r.vm.lane===8&&/try again/.test(r.vm.why), `lane ${r.vm.lane}, now #${r.vm.rank}, badge "${r.vm.badge}", why: ${r.vm.why}`);
  ok('3 tries in 2 weeks rests the account 14 days and says switch channel', r.threeTries.lane===8&&/switch to email/.test(r.threeTries.why), r.threeTries.why);
  ok('a due follow-up beats the retry wait (lane 1)', r.followUpDue.lane===1, `lane ${r.followUpDue.lane}, #${r.followUpDue.rank}`);
  ok('History events record ranking version 2', r.historyVersion==='2', `rv=${r.historyVersion}`);
  ok('"To call" counts only accounts ready now (lanes 0-3)', r.toCall===r.lanes03, `${r.toCall} vs ${r.lanes03}`);
  ok('every account carries a reason for its rank', r.allHaveWhy, '');
  ok('Unplaced cards say how to find the contact and who assigns the territory', /CRM/.test(r.unplacedNote)&&/Oladipo/.test(r.unplacedNote), r.unplacedNote.slice(0,140));
  ok('a booked callback before the Service Pro visit waits until after it', r.futureVisit&&r.futureVisit.lane===8&&/call after it/.test(r.futureVisit.why), r.futureVisit?r.futureVisit.why:'no test account');
 }
 await p.evaluate(()=>{ document.getElementById('filt').open=false; window.scrollTo(0,0); }); await p.waitForTimeout(300);
 const firstCard=vp.width===390?'#list .card':'#detail .card';
 await p.locator(firstCard).first().scrollIntoViewIfNeeded(); await p.waitForTimeout(400);
 await p.screenshot({path:`shots/v22-${vp.width}-card.png`});
 for(const m of ['ct','hist','sched','pt']){ await p.click(`#modebar [data-mode=${m}]`); await p.waitForTimeout(500); }
 ok(`no JS errors on any tab at ${vp.width}px`, !errs.length, errs.join(' | ')); ok(`no sideways scroll at ${vp.width}px`, await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth), '');
 await p.close(); }
 console.log(out.join('\n')); await b.close(); })();
