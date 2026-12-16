// version number visible on the tool
const {chromium}=require('playwright');const fs=require('fs');
const LIB=fs.readFileSync(__dirname+'/lib/package/dist/xlsx.full.min.js','utf8');
const V=(fs.readFileSync(process.argv[2],'utf8').match(/APP_VERSION='([^']+)'/)||[])[1]||'?', VR=V.replace(/\./g,'\\.');
(async()=>{ const b=await chromium.launch(); const out=[]; const ok=(n,p,d)=>out.push(`${p?'PASS':'FAIL'}  ${n}${d?'  — '+d:''}`);
 for(const vp of [{width:390,height:844},{width:1280,height:900}]){
  const p=await b.newPage({viewport:vp,acceptDownloads:true}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.route('**/xlsx.full.min.js',r=>r.fulfill({contentType:'application/javascript',body:LIB}));
  await p.goto('file://'+process.argv[2]); await p.waitForFunction(()=>document.querySelectorAll('#list .card, #list .q').length>0,null,{timeout:180000}); await p.waitForTimeout(600);
  const w=vp.width, sl=await p.innerText('#syncline');
  ok(`${w}px: status line starts with the version`, new RegExp('^'+VR+' ·').test(sl), sl.slice(0,70));
  const vis=await p.evaluate(()=>{ const s=document.querySelector('#syncline .sv').getBoundingClientRect(); return s.width>0&&s.right<=innerWidth; });
  ok(`${w}px: the version is fully on screen`, vis, '');
  const bv=await p.isVisible('#topbar .bver');
  ok(`${w}px: title shows the version ${w<600?'(hidden on phones, the status line has it)':''}`, w<600?!bv:bv&&new RegExp(VR).test(await p.innerText('#topbar .brand')), await p.innerText('#topbar .brand'));
  ok(`${w}px: Reports & setup shows the version`, new RegExp('The ContRACtor '+VR).test(await p.textContent('#setup .sub')), '');
  for(const m of ['ct','hist','sched','pt']){ await p.click(`#modebar [data-mode=${m}]`); await p.waitForTimeout(300); }
  ok(`${w}px: version stays on every tab`, new RegExp('^'+VR).test(await p.innerText('#syncline')), '');
  if(w===1280){ await p.evaluate(()=>(document.getElementById('exportsPanel')||document.getElementById('exports')).open=true);
    const [d]=await Promise.all([p.waitForEvent('download'),p.click('#html')]); const h=fs.readFileSync(await d.path(),'utf8');
    ok('saved web page names the version', new RegExp('The ContRACtor '+VR+' · Saved').test(h), '');
    await p.click('#modebar [data-mode=hist]'); const [d2]=await Promise.all([p.waitForEvent('download'),p.click('#hExport')]); const j=JSON.parse(fs.readFileSync(await d2.path(),'utf8'));
    ok('call-log backup records the version', j.tool===V, `tool: ${j.tool}`); }
  await p.click('#modebar [data-mode=pt]'); await p.evaluate(()=>window.scrollTo(0,0)); await p.waitForTimeout(300); await p.screenshot({path:`shots/v31-${w}.png`,clip:{x:0,y:0,width:w,height:140}});
  ok(`${w}px: no JS errors`, !errs.length, errs.join(' | ')); await p.close(); }
 console.log(out.join('\n')); await b.close(); })();
