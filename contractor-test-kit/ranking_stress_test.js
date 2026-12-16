/* ContRACtor ranking stress test — every rule, run the same way for EVERY territory.
     node ranking_stress_test.js /path/to/The_ContRACtor_Tool_vX.html
   Copies the page, adds a read-only test hook (the original file is not changed), loads the built-in reports in
   headless Chromium, and checks each rule once per territory: Devon, Konae, Hanif, Angela, Luis, Office, Unplaced.
   Prints a PASS/FAIL matrix with aggregate numbers only — no customer names leave the page.
   Exit code 1 if any check fails, so it can gate a release.
   Needs: node, playwright (preinstalled here), and SheetJS at ./lib/package (npm pack xlsx@0.18.5). */
const {chromium}=require('playwright'); const fs=require('fs'), path=require('path'), os=require('os');
const LIB=fs.readFileSync(path.join(__dirname,'lib/package/dist/xlsx.full.min.js'),'utf8');
const src=process.argv[2]; if(!src){ console.error('usage: node ranking_stress_test.js <tool.html>'); process.exit(2); }
let html=fs.readFileSync(src,'utf8');
const HOOK="\n})();</script>\n<script>";   // end of the main script (unique; v0.42 wrapped the Home Walk)
if(!html.includes('window.__T=')){ if(!html.includes(HOOK)){ console.error('Could not find where to add the test hook — the page layout changed. Update HOOK in this script.'); process.exit(2); }
  html=html.replace(HOOK,"\nwindow.__T={get ALL(){return ALL},current,score,get STATUS(){return STATUS},draw,TODAY,fuDue,renderSched,schedGo};"+HOOK); }
const tmp=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'ctr-')),'page.html'); fs.writeFileSync(tmp,html);
(async()=>{ const b=await chromium.launch(); const p=await b.newPage({viewport:{width:390,height:844}}); const errs=[];
  p.on('pageerror',e=>errs.push(e.message));
  await p.route('**/xlsx.full.min.js',r=>r.fulfill({contentType:'application/javascript',body:LIB}));
  await p.goto('file://'+tmp); await p.waitForFunction(()=>window.__T&&__T.ALL.length>0,null,{timeout:180000});
  const res=await p.evaluate(()=>{ const T=__T, today=T.TODAY(), out=[];
    const TERR=['Devon','Konae','Hanif','Angela','Luis','Office','?'], NAME=t=>t==='?'?'Unplaced':t, HSIS=['Devon','Konae','Hanif','Angela','Luis'];
    const q=s=>document.querySelectorAll(s);
    // one territory at a time; every list and pest on, so each territory is judged on all of its accounts
    const view=t=>{ q('#srcs input,#pests input').forEach(i=>i.checked=true); q('#opts input').forEach(i=>i.checked=i.defaultChecked);
      q('#owners input').forEach(i=>i.checked=i.value===t); document.getElementById('town').value=''; document.getElementById('pro').value='';
      document.getElementById('myname').value=''; document.getElementById('mynum').value=''; T.draw(); return T.current().rows; };
    const reach=r=>!!(r.phone||r.email);
    const add=(id,name,t,pass,detail)=>out.push({id,name,t:NAME(t),pass:pass===null?null:!!pass,detail});
    for(const t of TERR){
      let rows=view(t); const n=rows.length;
      if(!n){ add('R0','territory has accounts to test',t,null,'0 accounts'); continue; }
      add('R0','territory has accounts to test',t,true,`${n} accounts`);
      // R1 (refined 11/19): the whole list, not just the top 20 — no account without a phone or email ranks above one that has them
      const firstNo=rows.findIndex(r=>!reach(r)), lateYes=firstNo<0?-1:rows.slice(firstNo).findIndex(reach);
      add('R1','no unreachable account ranks above a reachable one',t,firstNo<0||lateYes<0,`${rows.filter(reach).length} reachable; ${firstNo<0?'all reachable':lateYes<0?'all unreachable ones are last':'unreachable at #'+(firstNo+1)+' above a reachable one'}`);
      const risk=rows.map((r,i)=>[r,i]).filter(([r])=>reach(r)&&r.vis.some(s=>s.src==='bl'&&s.blKind==='cxl')).map(([,i])=>i+1);
      add('R2','reachable starts at cancel risk are in the top 10',t,risk.every(i=>i<=10),risk.length?`#${risk.slice(0,4).join(', #')}`:'none');
      const stale=rows.map((r,i)=>[r,i]).filter(([r])=>r.vis.some(s=>s.pend&&today-s.pend.d>2)).map(([,i])=>i+1);
      add('R3','callbacks visited 3+ days ago are not pinned to the top',t,stale.every(i=>i>10),stale.length?`best #${Math.min(...stale)}`:'none');
      add('R4','every score is a number',t,rows.every(r=>Number.isFinite(r.score)),'');
      add('R5','same data, same order',t,T.current().rows.map(r=>r.id).join()===rows.map(r=>r.id).join(),'');
      add('R6','booked / not-interested stay hidden unless due',t,!rows.some(r=>['booked','rs','no'].includes(r.st)&&!r.due),'');
      // R9 (refined 11/19): two neighbours in the top 60 may be ordered by account number only when their evidence is identical
      // (same signals, same dates, same contact on file). Different evidence must be ordered by a stated reason.
      const ev=r=>JSON.stringify([r.sig.map(s=>[s.src,s.pest,s.tier,s.n,!!s.esc,s.blKind||'',s.d||0,s.age||0]).sort(),!!r.phone,!!r.email,r.flags.slice().sort(),(r.bl||[]).map(x=>x.val||0)]);
      const ord=r=>JSON.stringify(r.rk||[r.score]);   // the tool's own published sort key (rk); older versions: the score
      const t60=rows.slice(0,60); let arb=0, twins=0; for(let i=1;i<t60.length;i++) if(ord(t60[i])===ord(t60[i-1])){ if(ev(t60[i])===ev(t60[i-1])) twins++; else arb++; }
      add('R9','top 60: different evidence is never ordered by account number alone',t,arb===0,`${arb} arbitrary pairs; ${twins} identical-evidence twins`);
      // R7 attempts move the list
      // R7 (refined 11/19): only accounts that can actually be called are tried; n/a when the territory has none
      const callable=rows.filter(reach), k=Math.min(10,callable.length), topk=callable.slice(0,k).map(r=>r.id), saved=JSON.parse(JSON.stringify(T.STATUS));
      topk.forEach(id=>T.STATUS[id]={s:'na',d:Date.now()}); T.draw(); const after=T.current().rows.map(r=>r.id);
      const still=topk.filter(id=>{ const i=after.indexOf(id); return i>=0&&i<k; }).length;
      add('R7','"No answer" moves the top 10 callable down until retry day',t,callable.length<=k?null:still===0,callable.length<=k?`${callable.length} callable`:`${still}/${k} stayed`);
      for(const key of Object.keys(T.STATUS)) delete T.STATUS[key]; Object.assign(T.STATUS,saved);
      // R8 view changes must not reorder: drop the Material usage list, accounts still shown must keep their order
      const a1=view(t).map(r=>r.id); q('#srcs input[value=mu]').forEach(i=>i.checked=false); T.draw();
      const pos=new Map(T.current().rows.map((r,i)=>[r.id,i])), sh=a1.filter(id=>pos.has(id)).slice(0,200); let inv=0;
      for(let i=0;i<sh.length;i++) for(let j=i+1;j<sh.length;j++) if(pos.get(sh[i])>pos.get(sh[j])) inv++;
      add('R8','changing the view keeps the order of accounts still shown',t,inv===0,`${inv} flips`);
      // R10 scripts speak for the territory's own HSI when the name box is blank
      rows=view(t);
      if(HSIS.includes(t)){ const card=document.querySelector('#list .card .script'); const txt=card?card.textContent:'';
        add('R10',"scripts are signed with the territory's own HSI",t,txt.includes(`this is ${t}`),txt?(txt.match(/this is ([A-Z][a-z]+(?: [A-Z][a-z]+)?)/)||[])[1]||'?':'no card'); }
      else add('R10',"scripts are signed with the territory's own HSI",t,null,'no HSI owns this territory');
    }
    // R11 the Schedule built for each HSI is in that HSI's name, including the reinspection call scripts
    for(const t of HSIS){ view(t); document.getElementById('sTerr').value=t; T.schedGo(); const body=document.getElementById('sBody').textContent;
      const who=(body.match(/Schedule — [^\n]*?\d{4}\s*([A-Z][a-z]+(?: [A-Z][a-z]+)?) ·/)||[])[1]||'';
      const ri=[...body.matchAll(/this is ([A-Z][a-z]+(?: [A-Z][a-z]+)?), your Home Service Inspector/g)].map(m=>m[1]);
      add('R11',"Schedule and reinspection scripts are in the HSI's name",t,who.startsWith(t)&&ri.every(x=>x.startsWith(t)),`header: ${who||'?'}${ri.length?`; RI scripts: ${[...new Set(ri)].join(', ')}`:''}`); }
    // (R12, HSI full names and direct numbers, removed 11/19/2026 at the user's request: those numbers are intentionally not stored)
    // TARGET (not a pass/fail rule): at least 95% of each territory's accounts have a phone
    for(const t of TERR){ const A=T.ALL.filter(a=>a.owner===t); if(!A.length) continue; const pct=A.filter(a=>a.phone).length/A.length;
      out.push({id:'T1',name:'phone coverage at least 95% (target, needs a Contact list)',t:NAME(t),pass:pct>=.95,target:true,detail:`${Math.floor(pct*1000)/10}%`}); }
    view('Devon'); return out; });
  // print a matrix: rules down, territories across
  const terr=['Devon','Konae','Hanif','Angela','Luis','Office','Unplaced'], rules=[...new Map(res.map(r=>[r.id,r.name])).entries()];
  const cell=(id,t)=>{ const r=res.find(x=>x.id===id&&x.t===t); return !r?'·':r.target?r.detail:r.pass===null?'n/a':r.pass?'PASS':'FAIL'; };
  console.log('Rule'.padEnd(64)+terr.map(t=>t.padEnd(9)).join(''));
  for(const [id,name] of rules) console.log(`${id} ${name}`.slice(0,63).padEnd(64)+terr.map(t=>cell(id,t).padEnd(9)).join(''));
  console.log('\nFailures in detail:'); for(const r of res.filter(r=>r.pass===false&&!r.target)) console.log(`  ${r.id} ${r.t}: ${r.detail}`);
  const checks=res.filter(r=>r.pass!==null&&!r.target), fails=checks.filter(r=>!r.pass).length+(errs.length?1:0);
  if(errs.length) console.log('  JS errors: '+errs.join(' | '));
  console.log(`\n${checks.length-checks.filter(r=>!r.pass).length}/${checks.length} checks pass across ${terr.length} territories`);
  await b.close(); process.exit(fails?1:0); })();
