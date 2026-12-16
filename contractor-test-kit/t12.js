// v0.26 contact list round trip with FAKE 555-01xx numbers (test only, never published)
const {chromium}=require('playwright');const fs=require('fs'),path=require('path'),os=require('os');
const LIB=fs.readFileSync(__dirname+'/lib/package/dist/xlsx.full.min.js','utf8');
const parse=s=>s.replace(/^﻿/,'').split('\r\n').map(line=>{ const o=[]; let c='',q=false; for(let i=0;i<line.length;i++){ const ch=line[i]; if(q){ if(ch=='"'&&line[i+1]=='"'){c+='"';i++;} else if(ch=='"') q=false; else c+=ch; } else if(ch=='"') q=true; else if(ch==','){o.push(c);c='';} else c+=ch; } o.push(c); return o; });
const csvq=v=>`"${String(v).replace(/"/g,'""')}"`;
(async()=>{ const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ct-')); const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:390,height:844},acceptDownloads:true});
 const out=[]; const ok=(n,p,d)=>out.push(`${p?'PASS':'FAIL'}  ${n}${d?'  — '+d:''}`);
 const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await ctx.route('**/xlsx.full.min.js',r=>r.fulfill({contentType:'application/javascript',body:LIB}));
 const load=async()=>{ await p.goto('file://'+process.argv[2]); await p.waitForFunction(()=>document.querySelectorAll('#list .card').length>0,null,{timeout:180000}); await p.evaluate(()=>document.getElementById('setup').open=true); };
 await load();
 const cov=async()=>(await p.textContent('#loadCheck')).match(/Phone coverage: ([\d.]+)%[^.]*\./)||['',''];
 const c0=await cov(); ok('coverage meter shows on load', !!c0[1], c0[0]);
 ok('"Save accounts missing a phone" button is shown', await p.isVisible('#nophone'), '');
 const [d]=await Promise.all([p.waitForEvent('download'),p.click('#nophone')]); const rows=parse(fs.readFileSync(await d.path(),'utf8')).filter(r=>r.length>1);
 const H=rows[0], body=rows.slice(1), iA=H.indexOf('Account Number'), iP=H.indexOf('Phone');
 ok('the file lists every account missing a phone, with an empty Phone column', body.length>0&&body.every(r=>r[iP]===''), `${body.length} accounts · columns: ${H.join(', ')}`);
 // fill exactly enough rows to reach 95% (fake numbers 201-555-0100..0199)
 const total=+(await p.evaluate(()=>document.getElementById('loadCheck').textContent.match(/of ([\d,]+) accounts have a phone/)[1].replace(/,/g,'')));
 const have=total-body.length, need=Math.max(Math.ceil(total*0.95)-have, Math.min(40,body.length-2));   // target already met: still prove the loop fills 40 phones
 body.slice(0,need).forEach((r,i)=>{ r[iP]=`(201) 555-01${String(i%100).padStart(2,'0')}`; });
 const f1=path.join(dir,'contractor-311-accounts-missing-a-phone-filled.csv'); fs.writeFileSync(f1,'﻿'+[H,...body].map(r=>r.map(csvq).join(',')).join('\r\n'));
 await p.setInputFiles('#file',f1); await p.waitForTimeout(2500);
 const c1=await cov(); ok('loading the filled file back reaches the 95% target and adds every filled phone', parseFloat(c1[1])>=95&&new RegExp((have+need).toLocaleString('en-US')+' of').test(c1[0]), c1[0]);
 ok('it is recognised as a Contact list', /Contact list/.test(await p.innerText('#loaded')), (await p.innerText('#loaded')).split('\n').find(l=>/Contact list/.test(l))||'');
 const lbl=await p.evaluate(()=>{ document.querySelectorAll('#srcs input,#pests input,#owners input,#opts input').forEach(i=>i.checked=true); document.querySelector('#owners input').dispatchEvent(new Event('change',{bubbles:true}));
   let g=0; while(document.getElementById('more')&&g++<8) document.getElementById('more').click();
   return ([...document.querySelectorAll('#list .where')].map(x=>x.textContent).find(t=>/Contact list/.test(t))||''); });
 ok('cards say the phone came from the Contact list', /account number, Contact list/.test(lbl), lbl.slice(0,90));
 // persistence
 await load(); const c2=await cov(); ok('coverage is kept after reopening the tool', parseFloat(c2[1])>=95, c2[0]);
 // a CRM-style export with other column names; mobile beats home
 const acct=body[need][iA], acct2=body[need+1][iA];
 const f2=path.join(dir,'crm-customers.csv'); fs.writeFileSync(f2,['"Customer #","Name","Home Phone","Mobile Phone","Email Address"',`"${acct}","Test One","(201) 555-0150","(201) 555-0151","test1@example.com"`,`"${acct2}","Test Two","201.555.0152","","test2@example.com"`].join('\r\n'));
 await p.setInputFiles('#file',f2); await p.waitForTimeout(2500);
 const got=await p.evaluate(([a1,a2])=>{ const s=document.getElementById('find'); return [a1,a2]; },[acct,acct2]);
 const ph=async id=>{ await p.fill('#find',id); await p.press('#find','Enter'); await p.waitForTimeout(400); return (await p.innerText('#list .card .num').catch(()=>'')).trim(); };
 const p1=await ph(acct), p2=await ph(acct2); await p.click('#findX');
 ok('a CRM export with other column names is matched by account number', /555-0151/.test(p1)&&/555-0152/.test(p2), `${p1} | ${p2}`);
 ok('mobile is preferred over home', /555-0151/.test(p1)&&!/555-0150/.test(p1), '');
 const c3=await cov(); ok('a second, smaller contact list adds to the first instead of replacing it', parseFloat(c3[1])>=95&&new RegExp((need+2).toLocaleString('en-US')+' from a Contact list').test(c3[0]), c3[0]);
 ok('the combined contact list is the one in use', /Contact list/.test(await p.textContent('#verList')), ((await p.textContent('#verList')).match(/Contact list.{0,160}/)||[''])[0]);
 ok('no JS errors', !errs.length, errs.join(' | '));
 console.log(out.join('\n')); await b.close(); })();
