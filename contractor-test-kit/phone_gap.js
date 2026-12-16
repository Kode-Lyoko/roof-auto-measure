// Where are the accounts without a phone? Aggregates only.
const {chromium}=require('playwright');const fs=require('fs'),path=require('path'),os=require('os');
const LIB=fs.readFileSync(__dirname+'/lib/package/dist/xlsx.full.min.js','utf8');
const HOOK="\n})();</script>\n<script>";   // end of the main script (unique; v0.42 wrapped the Home Walk)
(async()=>{ let html=fs.readFileSync(process.argv[2],'utf8').replace(HOOK,"\nwindow.__T={get ALL(){return ALL},get REPORTS(){return REPORTS}};"+HOOK);
  const tmp=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'ctr-')),'p.html'); fs.writeFileSync(tmp,html);
  const b=await chromium.launch(), p=await b.newPage(); await p.route('**/xlsx.full.min.js',r=>r.fulfill({contentType:'application/javascript',body:LIB}));
  await p.goto('file://'+tmp); await p.waitForFunction(()=>window.__T&&__T.ALL.length>0,null,{timeout:120000});
  console.log(JSON.stringify(await p.evaluate(()=>{ const A=__T.ALL, R=__T.REPORTS, N={mu:'Material Usage',sc:'Service Calls',cc:'Customer Concerns',cm:'Cross Marketing',bl:'Backlog',ri:'Unreinspected List',td:'Callbacks To Do'};
    const no=A.filter(a=>!a.phone), combos={};
    for(const a of no){ const k=a.reports.slice().sort().map(x=>N[x]||x).join(' + '); combos[k]=(combos[k]||0)+1; }
    const need=Math.ceil(A.length*.95)-A.filter(a=>a.phone).length;
    const lanes={}; no.forEach(a=>{ const s=a.sig.map(x=>x.src+(x.tier==='watch'?'(watch)':'')).sort().join(','); lanes[s]=(lanes[s]||0)+1; });
    return {accounts:A.length,withPhone:A.filter(a=>a.phone).length,pct:Math.round(A.filter(a=>a.phone).length/A.length*1000)/10,
      phonesNeededFor95:need, missingByReports:Object.fromEntries(Object.entries(combos).sort((a,b)=>b[1]-a[1]).slice(0,8)),
      missingBySignal:Object.fromEntries(Object.entries(lanes).sort((a,b)=>b[1]-a[1]).slice(0,8)),
      reportRows:Object.fromEntries(R.map(r=>[N[r.type],r.rows.length])),
      distinctAccountsPerReport:Object.fromEntries(R.map(r=>{ const c={mu:'Account ID',sc:'accountid',td:'accountid',cc:'AccountNumber',cm:'accountnumber',bl:'accountnum',ri:'accountnum'}[r.type]; return [N[r.type],new Set(r.rows.map(x=>String(x[c]).trim())).size]; })) }; }),null,1));
  await b.close(); })();
