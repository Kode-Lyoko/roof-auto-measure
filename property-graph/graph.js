// Property graph, standalone (Dec 16 2026; split out of Customer Notes Builder at Devon's request).
// Trace a house on an aerial photo (Google Earth / Maps screenshot) or on a grid; lengths and areas are worked out in feet.
// Findings palette (Pest / Item / Issue / Treatment / Service); totals send linear ft and sq ft into the rate card quotes.
// Saved on this device under 'pgraph1'.
{
const KEY='pgraph1';
const TYPES=[
 {id:'wall',n:'Structure wall',c:'#ece8de',w:3.5,g:'Lines'},
 {id:'treat',n:'Termite treatment',c:'#b58cff',w:3,d:'9 6',g:'Lines'},
 {id:'excl',n:'Exclusion',c:'#ff5a3c',w:3,g:'Lines'},
 {id:'excl2',n:'Exclusion, 2nd story',c:'#ff9a7a',w:3,d:'3 5',g:'Lines'},
 {id:'gut1',n:'Gutter, 1 story',c:'#4cd07d',w:3,g:'Lines'},
 {id:'gut2',n:'Gutter, 2 story',c:'#2fa35c',w:3,d:'10 4',g:'Lines'},
 {id:'shield',n:'OrkinShield, foundation',c:'#e0a84a',w:3,g:'Lines'},
 {id:'shieldr',n:'OrkinShield, gutter line',c:'#ffd166',w:3,d:'10 4',g:'Lines'},
 {id:'ridge',n:'Ridgeguard',c:'#5ec8f2',w:3,g:'Lines'},
 {id:'drip',n:'Drip edge',c:'#3d9be0',w:3,d:'6 4',g:'Lines'},
 {id:'iwall',n:'Interior wall',c:'#8fa0b8',w:2,g:'Lines'},
 {id:'conn',n:'Connector (not counted)',c:'#a3a9ae',w:1.5,d:'3 4',g:'Lines',nc:1},
 {id:'attic',n:'Attic',c:'#d79a2b',a:1,g:'Areas'},
 {id:'crawl',n:'Crawl space',c:'#8bc34a',a:1,g:'Areas'},
 {id:'base',n:'Basement',c:'#4fa3d1',a:1,g:'Areas'},
 {id:'other',n:'Other area',c:'#a3a9ae',a:1,g:'Areas'}];
const TY=Object.fromEntries(TYPES.map(t=>[t.id,t]));
// Findings palette. Codes are the inspector's own shorthand; shapes and colours are this tool's.
const PAL={
 pest:{n:'Pest',c:'#3567c9',s:'c',L:[['AN','Ant'],['CA','Carpenter ant'],['BA','Bat'],['BB','Bed bug'],['BD','Bird'],['BE','Beetle'],['CE','Centipede'],['CR','Cockroach'],['CT','Cricket'],['FL','Flea'],['FY','Fly'],['MI','Mite'],['MO','Mosquito'],['MS','Miscellaneous'],['OI','Occasional invader'],['RO','Rodent'],['SB','Stink bug'],['SI','Stinging insect'],['SP','Stored product pest'],['SR','Spider'],['TM','Termite'],['WL','Wildlife']]},
 item:{n:'Item',c:'#59626b',s:'s',L:[['AC','AC unit'],['AA','Attic access'],['BT','Bathtub'],['DR','Door'],['DN','Drain'],['EP','Electric panel'],['GP','Gap'],['SH','Scuttle hole'],['SK','Sink'],['SU','Sump pump'],['ST','Stairs'],['TL','Toilet'],['WH','Water heater'],['VE','Vent exists'],['VN','Vent needed'],['WN','Window'],['CH','Chimney'],['DV','Dryer vent'],['HG','Hedge or shrub'],['TR','Tree'],['TS','Tree stump'],['FW','Firewood'],['GS','Gas shutoff'],['PR','Pier'],['WE','Well'],['TC','Trash can']]},
 issue:{n:'Issue',c:'#d9822b',s:'c',L:[['A','Active infestation'],['DR','Dry rot'],['EF','Excessive food debris'],['EM','Excessive moisture'],['FG','Faulty grade'],['IA','Inaccessible area'],['MS','Miscellaneous'],['P','Utility or penetration'],['WG','Wood-to-ground contact'],['X','Visible damage']]},
 treat:{n:'Treatment',c:'#1d8fbf',s:'c',L:[['01','Remove floor covering'],['01a','Scrape off tunnels'],['03','Drill and treat'],['05','Treat or vent bath trap'],['06','Vertically drill plumbing or cracks'],['08','Short rod soil treatment'],['09','Drill and treat hollow block or slab'],['10','Long rod soil treatment (plumbing)'],['11','Drill and treat exterior'],['12','Trench and rod'],['13','Remove cellulose debris'],['13a','Remove form board'],['16','Trench and treat piers, soil, pipes'],['17','Double brick treatment'],['18','Triple brick treatment'],['19','Stone treatment'],['21a','Treat void under porch'],['21b','Long rod soil treatment (porch)'],['21c','Drill and treat dirt-filled'],['21d','Short rod soil treatment (porch)'],['22','Treat chimney foundation'],['26','Brick veneer treatment'],['33','Treat crawl space'],['34','Unfinished basement'],['35','Finished basement'],['37','Infested wood'],['38','Pre-construction treatment'],['40','Foam treatment for wall voids'],['42','Bait station'],['43','Monitoring station'],['44','Above-ground bait station'],['56','Mask or caulk exit holes'],['57','Remove pellets'],['58','Cover stored items'],['59','Drill and treat point of infestation'],['60','Foam wall voids'],['61','Drill and treat door frames'],['62','Drill and treat window frames'],['63','Treat exposed wood in attic'],['64','Treat band sill or subfloor (crawl)'],['65','Treat soffits'],['66','Screen vents'],['D','Install dehumidifier'],['I','Install insulation'],['M','Install moisture barrier'],['R','Remove insulation'],['S','Install sump pump']]},
 svc:{n:'Service',c:'#a8321c',s:'h',L:[['PC','Pest Control'],['CA','Carpenter ant'],['BB','Bed bug'],['WL','Wildlife'],['EX','Exclusion'],['OS','OrkinShield'],['TC','Termite control'],['OT','OrkinTherm attic'],['OC','Crawl insulation'],['DZ','DryZone'],['CZ','ComfortZone'],['LS','Leaf Stopper'],['MQ','Mosquito']]}};
// What each measurement fills in the notes. lin: [service id, rate card line]; sq: services whose sq ft boxes get the area.
const SEND=[
 {k:'treat',lab:'Termite treatment',to:'Termite: liquid linear ft',f:B=>B.term('lft')},
 {k:'wall',lab:'Structure',to:'Termite: liquid linear ft (when no treatment line is drawn)',f:B=>B.term('lft'),skip:T=>T.lin.treat>0},
 {k:'excl',lab:'Exclusion',to:'Exclusion, 1st story (and crawl remediation)',f:B=>[B.lin('excl','ex'),B.lin('cremed','ex')]},
 {k:'excl2',lab:'Exclusion, 2nd story',to:'Exclusion, 2nd story',f:B=>B.lin('excl','ex2')},
 {k:'gut1',lab:'Gutter, 1 story',to:'Leaf Stopper, one story',f:B=>B.lin('leaf','lf1')},
 {k:'gut2',lab:'Gutter, 2 story',to:'Leaf Stopper, two story',f:B=>B.lin('leaf','lf2')},
 {k:'shield',lab:'OrkinShield, foundation',to:'OrkinShield at the foundation',f:B=>B.lin('shield','sh')},
 {k:'shieldr',lab:'OrkinShield, gutter line',to:'OrkinShield at the roofline',f:B=>B.lin('shieldr','sh')},
 {k:'ridge',lab:'Ridgeguard',to:'Roofline guards: Ridgeguard',f:B=>B.lin('roof','rg')},
 {k:'drip',lab:'Drip edge',to:'Roofline guards: drip edge',f:B=>B.lin('roof','de')},
 {k:'attic',sq:1,lab:'Attic',to:'Attic cleanup, insulation, remediation and ComfortZone quotes',f:B=>B.sq(['attic','atticsan','aremed','inrem','therm','cz'])},
 {k:'crawl',sq:1,lab:'Crawl space',to:'Crawl space cleanup, insulation, remediation and DryZone quotes',f:B=>B.sq(['crawlsan','cremed','crawl','dry'])},
 {k:'base',sq:1,lab:'Basement',to:'Basement clean out, drop ceiling and DryZone quotes',f:B=>B.sq(['clean','dceil','dry'])}];

const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Math.random().toString(36).slice(2,9);
const fmtL=f=>{const i=Math.round(f*12);return Math.floor(i/12)+"'"+(i%12?' '+(i%12)+'"':'')};
const n0=x=>Math.round(x).toLocaleString('en-US');
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const segs=p=>{const s=[];for(let i=1;i<p.pts.length;i++)s.push([p.pts[i-1],p.pts[i],i-1]);if(p.closed&&p.pts.length>2)s.push([p.pts[p.pts.length-1],p.pts[0],p.pts.length-1]);return s};
const plen=p=>segs(p).reduce((t,s)=>t+dist(s[0],s[1]),0);
const parea=p=>{if(!p.closed||p.pts.length<3)return 0;let a=0;p.pts.forEach((q,i)=>{const r=p.pts[(i+1)%p.pts.length];a+=q[0]*r[1]-r[0]*q[1]});return Math.abs(a/2)};
const cent=p=>{const n=p.pts.length;return [p.pts.reduce((t,q)=>t+q[0],0)/n,p.pts.reduce((t,q)=>t+q[1],0)/n]};
const segD=(p,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],L=dx*dx+dy*dy;let t=L?((p[0]-a[0])*dx+(p[1]-a[1])*dy)/L:0;t=Math.max(0,Math.min(1,t));return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)};

const blank=()=>({v:1,paths:[],marks:[],texts:[],photo:null,grid:2,snap:1,sq:1,view:null,type:'wall',name:'Main'});
let G=blank(),tool='sel',sel=null,draw=null,pend=null,cal=null,hover=null,undoS=[],redoS=[],backup=null,shown=false,palTab='pest',palPick=null;
try{const s=JSON.parse(localStorage.getItem(KEY));if(s&&s.v===1)G=Object.assign(blank(),s)}catch(e){}
G.grid=2; // fixed 2 ft grid (Devon, Dec 16: grid size control removed)
let saveT=0;
function save(){clearTimeout(saveT);saveT=setTimeout(()=>{try{localStorage.setItem(KEY,JSON.stringify(G));$('gwarn').hidden=true}catch(e){$('gwarn').hidden=false}},300)}
const snap=()=>JSON.stringify({...G,photo:G.photo?{...G.photo,src:'#'}:null});
function push(){undoS.push(snap());if(undoS.length>80)undoS.shift();redoS=[]}
function restore(s){const src=G.photo&&G.photo.src,o=JSON.parse(s);if(o.photo&&o.photo.src==='#')o.photo.src=src;G=o;sel=null;draw=null;render();save()}
function undo(){if(draw&&draw.pts.length){draw.pts.pop();if(!draw.pts.length)draw=null;return render()}if(!undoS.length)return;redoS.push(snap());restore(undoS.pop())}
function redo(){if(!redoS.length)return;undoS.push(snap());restore(redoS.pop())}

// ---------- DOM ----------
const ICON={sel:'<path d="M5 3l14 8-6 2-2 6z"/>',line:'<path d="M4 20L20 4"/><circle cx="4" cy="20" r="2"/><circle cx="20" cy="4" r="2"/>',rect:'<rect x="4" y="6" width="16" height="12" rx="1"/>',mark:'<circle cx="12" cy="12" r="8"/><path d="M9 12h6"/>',text:'<path d="M5 6V4h14v2M12 4v16M9 20h6"/>',meas:'<path d="M4 4l16 16M4 4v5M4 4h5M20 20v-5M20 20h-5"/>',scale:'<path d="M3 17h18M3 13v8M21 13v8M8 17v-2M12 17v-3M16 17v-2"/>',photo:'<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 8"/>'};
const svgI=k=>'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+ICON[k]+'</svg>';
const TOOLS=[['sel','Select'],['line','Line'],['rect','Box'],['mark','Finding'],['text','Text'],['meas','Measure'],['scale','Set scale']];
const css=`
#graph{display:none;height:calc(100dvh - 62px);position:relative;background:var(--bg);overflow:hidden}
body[data-view=graph] #graph{display:grid;grid-template-columns:76px minmax(0,1fr) 300px;grid-template-rows:auto minmax(0,1fr)}
body[data-view=graph] .shell,body[data-view=graph] .sticky,body[data-view=graph] #newi{display:none}
.gbar{grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:6px 10px;background:var(--card);border-bottom:1px solid var(--line)}
.gbar button,.gbar label.gb{min-height:40px;padding:0 12px;font-size:14px}
.gbar .gsp{flex:1}
.gbar .gname{width:10em;flex:none;min-height:40px!important;font-size:15px!important;padding:6px 10px!important}
.gstep{display:inline-flex;align-items:center;gap:4px;font-size:14px;color:var(--mute)}.gstep button{width:40px;padding:0}.gstep b{color:var(--ink);min-width:3.2em;text-align:center}
.grail{display:flex;flex-direction:column;gap:4px;padding:8px 6px;background:var(--card);border-right:1px solid var(--line);overflow:auto}
.grail button{display:flex;flex-direction:column;align-items:center;gap:2px;padding:8px 2px;min-height:58px;font-size:11.5px;font-weight:600;border:1px solid transparent;background:transparent;color:var(--mute)}
.grail button[aria-pressed=true]{background:var(--onbg);border-color:var(--acc);color:var(--on)}
.grail hr{border:0;border-top:1px solid var(--line);margin:4px 2px;width:100%}
.gstage{position:relative;overflow:hidden;touch-action:none;background:#16191c;user-select:none;-webkit-user-select:none}
#gsvg{position:absolute;inset:0;width:100%;height:100%;display:block}
.gtypes{position:absolute;left:8px;right:8px;top:8px;display:flex;gap:6px;overflow-x:auto;padding-bottom:4px;z-index:2;pointer-events:none}
.gtypes button{pointer-events:auto;flex:none;min-height:40px;padding:0 12px;border-radius:20px;font-size:13.5px;background:#1c2024e6;display:flex;align-items:center;gap:8px}
.gtypes button i{width:22px;height:0;border-top:4px solid;flex:none}.gtypes button i.ar{height:14px;border:2px solid;border-radius:3px;opacity:.9}
.gtypes button[aria-pressed=true]{border-color:var(--acc);background:var(--onbg);color:var(--on)}
.gtypes .gsep{flex:none;width:1px;background:var(--line);margin:4px 2px}
.ghint{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);max-width:calc(100% - 24px);background:#0b0d0fe6;border:1px solid var(--line);border-radius:12px;padding:8px 12px;font-size:14.5px;display:flex;flex-wrap:wrap;align-items:center;gap:8px;z-index:3}
.ghint:empty{display:none}.ghint button{min-height:40px;padding:0 12px;font-size:14px}.ghint input,.ghint select{min-height:40px;width:auto;padding:6px 10px;font-size:16px}.ghint input.gnum{width:6.5em;text-align:right}
.gside{background:var(--card);border-left:1px solid var(--line);overflow:auto;padding:12px 14px 40px}
.gside h3{font:700 18px "Barlow Condensed",Inter,sans-serif;text-transform:uppercase;letter-spacing:.06em;margin:4px 0 8px}
.gside h4{font-size:13px;color:var(--mute);text-transform:uppercase;letter-spacing:.06em;margin:16px 0 4px}
.gk{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}.gk div{background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:8px}
.gk b{display:block;font:700 24px "Barlow Condensed",Inter,sans-serif;color:var(--on);line-height:1.1}.gk small{font-size:12px;color:var(--mute)}
.grow{display:flex;align-items:center;gap:8px;padding:6px 0;border-top:1px solid var(--line);font-size:14.5px}.grow:first-child{border-top:0}.grow span{flex:1}.grow b{font-variant-numeric:tabular-nums}
.grow i{width:16px;height:0;border-top:4px solid;flex:none}.grow i.ar{height:12px;border:2px solid;border-radius:3px}
.gsend label{display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-top:1px solid var(--line);font-size:14px;cursor:pointer}.gsend label:first-child{border-top:0}
.gsend input{width:22px;height:22px;flex:none;margin-top:1px}.gsend small{display:block;color:var(--mute);font-size:12.5px}
.gside .gbtn{width:100%;margin-top:8px}
.gmk{display:flex;flex-wrap:wrap;gap:6px}.gmk span{background:var(--chip);border-radius:14px;padding:2px 10px;font-size:13px}
.gpal{position:absolute;left:84px;top:54px;width:min(520px,calc(100% - 100px));max-height:calc(100% - 70px);display:flex;flex-direction:column;background:var(--card);border:1px solid var(--acc);border-radius:14px;box-shadow:0 10px 30px #000c;z-index:6}
.gpal[hidden]{display:none}
.gpal header{all:unset;display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid var(--line)}
.gpal header b{flex:1;font:700 18px "Barlow Condensed",Inter,sans-serif;text-transform:uppercase;letter-spacing:.06em}
.gtabs{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px;padding:8px 10px}
.gtabs button{min-height:40px;padding:0 4px;font-size:13.5px}.gtabs button[aria-selected=true]{background:var(--deep);border-color:var(--deep);color:#ece8de}
.gplist{overflow:auto;padding:4px 10px 12px;display:grid;grid-template-columns:repeat(auto-fill,minmax(88px,1fr));gap:4px}
.gplist button{all:unset;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 4px;border-radius:10px;cursor:pointer;text-align:center;font-size:12px;line-height:1.2;color:var(--ink);min-height:44px}
.gplist button:hover,.gplist button:focus-visible{background:var(--chip);outline:none}.gplist button[aria-pressed=true]{background:var(--onbg);box-shadow:inset 0 0 0 2px var(--acc)}
.gplist svg{flex:none}
.gdlg{position:fixed;inset:0;z-index:40;background:#000a;display:grid;place-items:center;padding:16px}.gdlg[hidden]{display:none}
.gdlg form{background:var(--card);border:1px solid var(--acc);border-radius:14px;padding:16px;width:min(380px,100%)}
.gdlg p{margin:0 0 8px;font-weight:600}.gdlg small{display:block;color:var(--mute);font-weight:400;margin-top:2px}.gdlg .row{justify-content:flex-end;margin-top:12px}
.gwarn{background:var(--redbg);border:1px solid var(--red);border-radius:10px;padding:8px 10px;font-size:13.5px;margin-bottom:10px}
.gempty{position:absolute;inset:auto 0 70px 0;margin:auto;width:min(440px,calc(100% - 32px));text-align:center;background:#0b0d0fd9;border:1px solid var(--line);border-radius:14px;padding:16px;z-index:2}
.gempty p{margin:0 0 10px}.gempty .row{justify-content:center}
.gside .gx{display:none}
@media(max-width:1100px){
 body[data-view=graph] #graph{grid-template-columns:68px minmax(0,1fr);grid-template-rows:auto minmax(0,1fr)}
 .gside{position:absolute;right:0;top:0;bottom:0;width:min(340px,92%);z-index:7;box-shadow:-10px 0 30px #000b;transform:translateX(105%);transition:transform .2s}
 .gside.open{transform:none}.gside .gx{display:block;width:100%;margin-bottom:8px}
 .gpal{left:76px;width:calc(100% - 88px)}
}
.ghelp{background:var(--card);border:1px solid var(--acc);border-radius:14px;width:min(620px,100%);max-height:calc(100dvh - 32px);display:flex;flex-direction:column}
.ghtop{display:flex;align-items:center;gap:8px;padding:10px 14px;border-bottom:1px solid var(--line)}.ghtop b{flex:1;font:700 20px "Barlow Condensed",Inter,sans-serif;text-transform:uppercase;letter-spacing:.06em}
.ghbody{overflow:auto;padding:12px 16px 18px;font-size:15.5px}.ghbody figure{margin:0 0 6px}.ghbody img{width:100%;border-radius:10px;display:block}.ghbody figcaption{font-size:13.5px;color:var(--mute);margin-top:6px}
.ghbody h4{font:700 17px "Barlow Condensed",Inter,sans-serif;text-transform:uppercase;letter-spacing:.05em;color:var(--on);margin:16px 0 4px}.ghbody ol,.ghbody ul{margin:4px 0;padding-left:22px}.ghbody li{margin:4px 0}
@media(min-width:1101px){.gtot{display:none}}
body[data-view=graph] .toast{bottom:auto;top:130px}
@media(prefers-reduced-motion:reduce){.gside{transition:none}}
`;
const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
const sec=$('graph');
sec.innerHTML='<div class="gbar"><input type="text" class="gname" id="gname" aria-label="Graph name" placeholder="Graph name">'+
 '<button type="button" id="gundo" aria-label="Undo">Undo</button><button type="button" id="gredo" aria-label="Redo">Redo</button>'+
 
 '<label class="chk gb"><input type="checkbox" id="gsnap"> Snap</label><label class="chk gb"><input type="checkbox" id="gsq"> Square corners</label>'+
 '<span class="gsp"></span><button type="button" id="ghow">How to snap</button><button type="button" class="pri" id="gai" hidden>Auto-measure</button><button type="button" id="gfit">Fit</button><button type="button" id="gph">Photo…</button><button type="button" class="pri gtot" id="gtot">Totals</button></div>'+
 '<nav class="grail" aria-label="Graph tools">'+TOOLS.map(([k,l])=>'<button type="button" data-gt="'+k+'" aria-pressed="false">'+svgI(k==='rect'?'rect':k)+l+'</button>').join('')+'<hr><button type="button" id="gdel">'+'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>Delete</button></nav>'+
 '<div class="gstage" id="gstage"><svg id="gsvg" xmlns="http://www.w3.org/2000/svg"></svg><div class="gtypes" id="gtypes"></div><div class="gempty" id="gempty"></div><div class="ghint" id="ghint" aria-live="polite"></div>'+
 '<div class="gpal" id="gpal" hidden role="dialog" aria-label="Findings"><header><b>Findings</b><button type="button" class="sm" id="gpalx">Close</button></header><div class="gtabs" role="tablist" id="gtabs"></div><div class="gplist" id="gplist"></div></div></div>'+
 '<aside class="gside" id="gside" aria-label="Measurements"></aside>'+
 '<div class="gdlg" id="gdlg" hidden><form id="gdf"><p id="gdq"></p><input type="text" id="gdi" autocomplete="off"><div class="row"><button type="button" class="sm" id="gdc">Cancel</button><button class="sm pri" id="gdo">OK</button></div></form></div>'+
 '<div class="gdlg" id="ghelp" hidden><div class="ghelp" role="dialog" aria-labelledby="ghh"><div class="ghtop"><b id="ghh">Taking a good snapshot</b><button type="button" class="sm" id="ghx">Close</button></div><div class="ghbody"><figure><img src="example.jpg" alt="Example: straight-down Google Earth view of a hip-roof house, filling most of the screen, with the 30 ft scale bar showing at the bottom"><figcaption>A good snapshot: straight down, the whole roof filling most of the screen, and the scale bar in feet showing.</figcaption></figure><h4>1. Set Google Earth to feet (one time)</h4><ol><li>Open Google Earth and tap the menu (☰ or your profile picture).</li><li>Tap <b>Settings</b>, then <b>Formats and units</b>.</li><li>Under units of measurement, pick <b>Feet / Miles</b>.</li><li>Zoom in on any house: the scale bar at the bottom should now say <b>ft</b>, like the "30 ft" in the example.</li></ol><p class="hint">In Google Maps, it\'s Settings › Distance units › Miles. If your bar still shows meters, Auto-measure converts it, but feet is easier to check.</p><h4>2. Line up the shot</h4><ol><li>Search the address and switch to the <b>satellite</b> view.</li><li>Make it <b>flat, straight down</b>: turn off 3D, or tap the compass/tilt button until the roof looks like a flat shape with no walls showing.</li><li>Zoom until the roof fills about <b>two thirds of the screen</b>, with a little yard showing on every side.</li><li>Make sure the <b>scale bar is visible</b> and not covered. Tap the map once if it\'s hidden.</li><li>Take a screenshot (top button + volume up on iPad).</li></ol><h4>3. Measure it here</h4><ol><li>Tap <b>Photo…</b> and pick the screenshot.</li><li>Tap <b>Auto-measure</b>. It reads the scale bar and draws the roof edge (gutter line) and the structure 1.25 ft inside it.</li><li>Drag any corner that\'s off. Tap a side to type an exact length you measured.</li><li>No Auto-measure button? Tap <b>Set scale</b>, tap both ends of the scale bar and type its length.</li></ol><h4>Avoid</h4><ul><li>Tilted 3D views: walls show and sides measure long.</li><li>Zoomed too far out: the house is small and every pixel is a foot or more.</li><li>Trees covering an edge: trace that side by hand or check it on site.</li></ul><div class="row" style="margin-top:12px"><button type="button" class="pri" id="ghtry">Try it with this example</button></div></div></div></div><input type="file" id="gfile" accept="image/*" hidden>';
const svg=$('gsvg'),stage=$('gstage');

// ---------- dialog ----------
let dRes=null;
function ask(q,sub,val,num){return new Promise(r=>{dRes=r;$('gdq').innerHTML=esc(q)+(sub?'<small>'+esc(sub)+'</small>':'');const i=$('gdi');i.value=val??'';i.inputMode=num?'decimal':'text';$('gdlg').hidden=false;setTimeout(()=>{i.focus();i.select()},30)})}
const dEnd=v=>{$('gdlg').hidden=true;const r=dRes;dRes=null;r&&r(v)};
$('gdf').onsubmit=e=>{e.preventDefault();dEnd($('gdi').value)};$('gdc').onclick=()=>dEnd(null);
const parseFt=s=>{s=String(s||'').trim();if(!s)return null;const m=s.match(/^(\d+(?:\.\d+)?)\s*(?:'|ft)?\s*(?:(\d+(?:\.\d+)?)\s*(?:"|in)?)?$/i);if(!m)return null;const v=parseFloat(m[1])+(m[2]?parseFloat(m[2])/12:0);return v>0?v:null};

// ---------- view ----------
let W=800,H=600;
const V=()=>G.view||(G.view={x:-W/2/14,y:-H/2/14,k:14});
const toS=p=>{const v=V();return [(p[0]-v.x)*v.k,(p[1]-v.y)*v.k]};
const toW=s=>{const v=V();return [s[0]/v.k+v.x,s[1]/v.k+v.y]};
function fit(){const P=[];G.paths.forEach(p=>P.push(...p.pts));G.marks.forEach(m=>P.push([m.x,m.y]));G.texts.forEach(t=>P.push([t.x,t.y]));if(G.photo){const f=G.photo;P.push([f.x,f.y],[f.x+f.w,f.y+f.h])}
 if(!P.length){G.view={k:14,x:-W/2/14,y:-H/2/14};return render()}
 const x0=Math.min(...P.map(p=>p[0])),x1=Math.max(...P.map(p=>p[0])),y0=Math.min(...P.map(p=>p[1])),y1=Math.max(...P.map(p=>p[1]));
 const k=Math.max(1,Math.min(80,Math.min((W-80)/Math.max(x1-x0,10),(H-140)/Math.max(y1-y0,10))));G.view={k,x:(x0+x1)/2-W/2/k,y:(y0+y1)/2-(H+40)/2/k};render()}
function zoomAt(s,f){const v=V(),w=toW(s);v.k=Math.max(.5,Math.min(200,v.k*f));v.x=w[0]-s[0]/v.k;v.y=w[1]-s[1]/v.k}

// ---------- snapping ----------
function snapPt(sp,base,opt={}){const v=V();let best=null,bd=16;
 G.paths.forEach(p=>{if(opt.skip===p)return;p.pts.forEach((q,i)=>{if(opt.skipI===p&&opt.skipIdx===i)return;const d=dist(toS(q),sp);if(d<bd){bd=d;best=q}})});
 if(draw)draw.pts.forEach((q,i)=>{if(i===draw.pts.length-1&&!opt.first)return;const d=dist(toS(q),sp);if(d<bd){bd=d;best=q}});
 if(best)return {p:[best[0],best[1]],v:1};
 let w=toW(sp);
 if(base&&G.sq){const ang=Math.atan2(w[1]-base[1],w[0]-base[0]),ref=opt.ref||0,st=Math.PI/4,a=Math.round((ang-ref)/st)*st+ref;
  if(Math.abs(((ang-a+Math.PI*3)%(Math.PI*2))-Math.PI)<0.12){let L=dist(w,base);if(G.snap)L=Math.max(.5,Math.round(L*2)/2);return {p:[base[0]+Math.cos(a)*L,base[1]+Math.sin(a)*L],a:1}}}
 if(G.snap){const g=.5;w=[Math.round(w[0]/g)*g,Math.round(w[1]/g)*g]}
 return {p:w}}
const refAng=pts=>pts.length>1?Math.atan2(pts[1][1]-pts[0][1],pts[1][0]-pts[0][0]):0;

// ---------- totals ----------
function totals(){const lin={},ar={},cnt={};let foot=0;
 G.paths.forEach(p=>{const t=TY[p.t]||TY.wall;if(t.a)ar[p.t]=(ar[p.t]||0)+parea(p);else if(!t.nc)lin[p.t]=(lin[p.t]||0)+plen(p);if(p.t==='wall')foot+=parea(p)});
 G.marks.forEach(m=>{const k=m.tab+'|'+m.code;cnt[k]=(cnt[k]||0)+1});return {lin,ar,foot,cnt}}
window.cnbGraph={sum(){const T=totals(),s=T.lin.wall||0;const p=[];if(s)p.push(n0(s)+' structure LF');if(T.foot)p.push(n0(T.foot)+' sq ft');const a=Object.keys(T.ar).length;if(a)p.push(a+' area'+(a>1?'s':''));if(G.marks.length)p.push(G.marks.length+' finding'+(G.marks.length>1?'s':''));return p.join(' · ')},
 show(){shown=true;requestAnimationFrame(()=>{resize();if(!G.view)fit();else render()})},
 reset(clear){if(clear){backup=JSON.stringify(G);G=blank();undoS=[];redoS=[]}else if(backup){G=JSON.parse(backup);backup=null}sel=null;draw=null;save();render()}};

// ---------- render ----------
function markSVG(tab,code,x,y,r){const P=PAL[tab]||PAL.item,fs=code.length>2?r*.78:r*.9;let sh;
 if(P.s==='s')sh='<rect x="'+(x-r)+'" y="'+(y-r)+'" width="'+2*r+'" height="'+2*r+'" rx="'+r*.3+'" fill="'+P.c+'" stroke="#fff" stroke-width="1.5"/>';
 else if(P.s==='h')sh='<path d="M'+(x-r)+' '+(y+r)+'V'+(y-r*.2)+'L'+x+' '+(y-r*1.15)+'L'+(x+r)+' '+(y-r*.2)+'V'+(y+r)+'Z" fill="'+P.c+'" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>';
 else sh='<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+P.c+'" stroke="#fff" stroke-width="1.5"/>';
 return sh+'<text x="'+x+'" y="'+(y+fs*.36+(P.s==='h'?r*.15:0))+'" text-anchor="middle" font-size="'+fs+'" font-weight="700" fill="#fff" font-family="Inter,system-ui,sans-serif">'+esc(code)+'</text>'}
function gridSVG(){const v=V(),g=G.grid*v.k;if(g<4)return '';const ox=-((v.x*v.k)%g+g)%g,oy=-((v.y*v.k)%g+g)%g,M=g*5,ox5=-((v.x*v.k)%M+M)%M,oy5=-((v.y*v.k)%M+M)%M,op=G.photo?.35:1;
 return '<defs><pattern id="gp1" width="'+g+'" height="'+g+'" patternUnits="userSpaceOnUse" x="'+ox+'" y="'+oy+'"><path d="M'+g+' 0V'+g+'H0" fill="none" stroke="#2b3137" stroke-width="1"/></pattern><pattern id="gp5" width="'+M+'" height="'+M+'" patternUnits="userSpaceOnUse" x="'+ox5+'" y="'+oy5+'"><path d="M'+M+' 0V'+M+'H0" fill="none" stroke="#3b434b" stroke-width="1.2"/></pattern></defs><rect width="100%" height="100%" fill="url(#gp1)" opacity="'+op+'"/><rect width="100%" height="100%" fill="url(#gp5)" opacity="'+op+'"/>'+ruler()}
function ruler(){const v=V();let step=G.grid*5;while(step*v.k<70)step*=2;let o='<rect width="100%" height="20" fill="#0b0d0fb3"/><rect width="34" height="100%" fill="#0b0d0fb3"/>';const lab=(t,x,y,a)=>'<text x="'+x+'" y="'+y+'" text-anchor="'+a+'" font-size="11" font-weight="600" fill="#cfd3d6" font-family="Inter,sans-serif">'+t+'</text>';
 for(let f=Math.ceil(v.x/step)*step;f<=v.x+W/v.k;f+=step){const x=(f-v.x)*v.k;if(x<40)continue;o+='<path d="M'+x+' 14V20" stroke="#cfd3d6"/>'+lab(Math.round(f)+"'",x,12,'middle')}
 for(let f=Math.ceil(v.y/step)*step;f<=v.y+H/v.k;f+=step){const y=(f-v.y)*v.k;if(y<28)continue;o+='<path d="M28 '+y+'H34" stroke="#cfd3d6"/>'+lab(Math.round(f)+"'",26,y+4,'end')}
 return o}
function pathSVG(p,ghost){const t=TY[p.t]||TY.wall,S=p.pts.map(toS),on=sel&&sel.k==='p'&&sel.id===p.id;if(S.length<1)return '';
 const d='M'+S.map(s=>s[0].toFixed(1)+' '+s[1].toFixed(1)).join('L')+(p.closed?'Z':'');let o='';
 if(t.a&&p.closed)o+='<path d="'+d+'" fill="'+t.c+'" fill-opacity=".22" stroke="'+t.c+'" stroke-width="'+(on?3:2)+'" stroke-dasharray="7 4"/>';
 else{if(on)o+='<path d="'+d+'" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="'+(t.w+7)+'" stroke-linejoin="round"/>';
  if(p.t==='wall'&&p.closed)o+='<path d="'+d+'" fill="#ece8de" fill-opacity=".07" stroke="none"/>';
  o+='<path d="'+d+'" fill="none" stroke="'+t.c+'" stroke-width="'+t.w+'" stroke-linejoin="round" stroke-linecap="round"'+(t.d?' stroke-dasharray="'+t.d+'"':'')+(t.a?' stroke-dasharray="7 4"':'')+'/>'}
 // side lengths
 segs(p).forEach(([a,b,i])=>{const A=toS(a),B=toS(b),L=dist(A,B);if(L<34&&!ghost)return;const mx=(A[0]+B[0])/2,my=(A[1]+B[1])/2,nx=-(B[1]-A[1])/L,ny=(B[0]-A[0])/L,off=13;let ang=Math.atan2(B[1]-A[1],B[0]-A[0])*180/Math.PI;if(ang>90)ang-=180;if(ang<-90)ang+=180;
  const ss=on&&sel.seg===i;o+='<text x="'+(mx+nx*off)+'" y="'+(my+ny*off+4)+'" transform="rotate('+ang.toFixed(1)+' '+(mx+nx*off)+' '+(my+ny*off)+')" text-anchor="middle" font-size="'+(ss?14:12)+'" font-weight="'+(ss?800:600)+'" fill="'+(ss?'#ffd166':'#ece8de')+'" stroke="#0b0d0f" stroke-width="3" paint-order="stroke" font-family="Inter,system-ui,sans-serif">'+fmtL(dist(a,b))+'</text>'});
 if(p.closed&&p.pts.length>2&&(t.a||p.t==='wall')){const c=toS(cent(p)),ar=parea(p);o+='<text x="'+c[0]+'" y="'+c[1]+'" text-anchor="middle" font-size="14" font-weight="700" fill="'+(t.a?t.c:'#ece8de')+'" stroke="#0b0d0f" stroke-width="3" paint-order="stroke" font-family="Inter,system-ui,sans-serif">'+(t.a?esc(t.n)+' ':'')+n0(ar)+' sq ft</text>'}
 if(on||ghost)S.forEach((s,i)=>o+='<circle cx="'+s[0]+'" cy="'+s[1]+'" r="'+(on?8:5)+'" fill="'+(i===0&&ghost?'#ffd166':'#0b0d0f')+'" stroke="'+(on?'#ffd166':t.c)+'" stroke-width="2.5"/>');
 else S.forEach(s=>o+='<circle cx="'+s[0]+'" cy="'+s[1]+'" r="3" fill="'+t.c+'"/>');
 return o}
function render(){if(!shown)return;const v=V();let o='<rect width="100%" height="100%" fill="#16191c"/>';
 if(G.photo){const f=G.photo,a=toS([f.x,f.y]);o+='<image href="'+f.src+'" x="'+a[0]+'" y="'+a[1]+'" width="'+f.w*v.k+'" height="'+f.h*v.k+'" opacity="'+(f.op??1)+'" preserveAspectRatio="none"/>'}
 o+=gridSVG();
 G.paths.filter(p=>TY[p.t]?.a).forEach(p=>o+=pathSVG(p));G.paths.filter(p=>!TY[p.t]?.a).forEach(p=>o+=pathSVG(p));
 if(draw){const g={...draw,pts:draw.pts.concat(pend?[pend]:[])};o+=pathSVG(g,1);if(pend&&draw.pts.length){const a=toS(draw.pts[draw.pts.length-1]),b=toS(pend);o+='<text x="'+b[0]+'" y="'+(b[1]-34)+'" text-anchor="middle" font-size="18" font-weight="800" fill="#ffd166" stroke="#0b0d0f" stroke-width="4" paint-order="stroke" font-family="Inter,sans-serif">'+fmtL(dist(draw.pts[draw.pts.length-1],pend))+'</text>'}}
 if(tool==='rect'&&rectP){const a=toS(rectP[0]),b=toS(rectP[1]);o+='<rect x="'+Math.min(a[0],b[0])+'" y="'+Math.min(a[1],b[1])+'" width="'+Math.abs(b[0]-a[0])+'" height="'+Math.abs(b[1]-a[1])+'" fill="none" stroke="#ffd166" stroke-width="2" stroke-dasharray="6 4"/><text x="'+b[0]+'" y="'+(b[1]-30)+'" text-anchor="middle" font-size="17" font-weight="800" fill="#ffd166" stroke="#0b0d0f" stroke-width="4" paint-order="stroke" font-family="Inter,sans-serif">'+fmtL(Math.abs(rectP[1][0]-rectP[0][0]))+' × '+fmtL(Math.abs(rectP[1][1]-rectP[0][1]))+'</text>'}
 if(cal){cal.pts.concat(pend&&tool==='scale'?[pend]:[]).forEach((q,i,arr)=>{const s=toS(q);o+='<circle cx="'+s[0]+'" cy="'+s[1]+'" r="7" fill="none" stroke="#ff5a3c" stroke-width="3"/>';if(i){const a=toS(arr[0]);o+='<path d="M'+a[0]+' '+a[1]+'L'+s[0]+' '+s[1]+'" stroke="#ff5a3c" stroke-width="3" stroke-dasharray="6 4"/>'}})}
 if(meas&&tool==='meas'){const a=toS(meas[0]),b=toS(meas[1]),L=dist(meas[0],meas[1]);o+='<path d="M'+a[0]+' '+a[1]+'L'+b[0]+' '+b[1]+'" stroke="#ffd166" stroke-width="2.5" stroke-dasharray="8 5"/><circle cx="'+a[0]+'" cy="'+a[1]+'" r="6" fill="#ffd166"/><circle cx="'+b[0]+'" cy="'+b[1]+'" r="6" fill="#ffd166"/><text x="'+(a[0]+b[0])/2+'" y="'+((a[1]+b[1])/2-12)+'" text-anchor="middle" font-size="18" font-weight="800" fill="#ffd166" stroke="#0b0d0f" stroke-width="4" paint-order="stroke" font-family="Inter,sans-serif">'+fmtL(L)+'</text>'}
 G.texts.forEach(t=>{const s=toS([t.x,t.y]),on=sel&&sel.k==='t'&&sel.id===t.id;o+='<text x="'+s[0]+'" y="'+s[1]+'" text-anchor="middle" font-size="15" font-weight="700" fill="'+(on?'#ffd166':'#fff')+'" stroke="#0b0d0f" stroke-width="3.5" paint-order="stroke" font-family="Inter,system-ui,sans-serif">'+esc(t.s)+'</text>'});
 G.marks.forEach(m=>{const s=toS([m.x,m.y]),on=sel&&sel.k==='m'&&sel.id===m.id;if(on)o+='<circle cx="'+s[0]+'" cy="'+s[1]+'" r="20" fill="none" stroke="#ffd166" stroke-width="3"/>';o+=markSVG(m.tab,m.code,s[0],s[1],13);if(m.note)o+='<text x="'+s[0]+'" y="'+(s[1]+28)+'" text-anchor="middle" font-size="11.5" font-weight="600" fill="#fff" stroke="#0b0d0f" stroke-width="3" paint-order="stroke" font-family="Inter,sans-serif">'+esc(m.note.slice(0,24))+'</text>'});
 // scale bar
 {const target=120/v.k,steps=[1,2,5,10,20,25,50,100,200,500];const L=steps.find(s=>s>=target)||500,px=L*v.k;o+='<g transform="translate(14,'+(H-18)+')"><rect x="-6" y="-24" width="'+(px+64)+'" height="32" rx="6" fill="#0b0d0fcc"/><path d="M0 0H'+px+'M0 -6V0M'+px+' -6V0" stroke="#ece8de" stroke-width="2"/><text x="'+(px+8)+'" y="2" font-size="12.5" font-weight="600" fill="#ece8de" font-family="Inter,sans-serif">'+L+' ft</text><text x="0" y="-10" font-size="11" fill="#a3a9ae" font-family="Inter,sans-serif">1 block = '+G.grid+' ft</text></g>'}
 svg.innerHTML=o;renderBar();renderHint();renderSide();renderEmpty()}
function renderBar(){$('gsnap').checked=!!G.snap;$('gsq').checked=!!G.sq;if(document.activeElement!==$('gname'))$('gname').value=G.name||'';
 document.querySelectorAll('[data-gt]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.gt===tool));$('gundo').disabled=!undoS.length&&!(draw&&draw.pts.length);$('gredo').disabled=!redoS.length;$('gdel').disabled=!sel;
 const showT=tool==='line'||tool==='rect'||(sel&&sel.k==='p');const cur=sel&&sel.k==='p'?(G.paths.find(p=>p.id===sel.id)||{}).t:G.type;
 $('gtypes').innerHTML=showT?TYPES.map((t,i)=>(i&&TYPES[i-1].g!==t.g?'<span class="gsep"></span>':'')+'<button type="button" data-ty="'+t.id+'" aria-pressed="'+(cur===t.id)+'"><i'+(t.a?' class="ar"':'')+' style="border-color:'+t.c+(t.d&&!t.a?';border-top-style:dashed':'')+'"></i>'+esc(t.n)+'</button>').join(''):''}
function renderEmpty(){const e=$('gempty');if(G.paths.length||G.marks.length||G.photo||draw||tool!=='sel'){e.hidden=true;return}e.hidden=false;
 e.innerHTML='<p><b>Measure the property.</b> Load a top-down screenshot from Google Earth or Google Maps with the scale bar showing'+(aiOK?', then tap Auto-measure':' and set its scale')+', or draw straight on the grid.</p><div class="row"><button type="button" class="pri" data-ge="photo">Load aerial photo</button><button type="button" data-ge="grid">Draw on the grid</button><button type="button" data-ge="how">How to snap</button></div>'}
let rectP=null,meas=null;
function renderHint(){const h=$('ghint');if(h.contains(document.activeElement)&&/INPUT/.test(document.activeElement.tagName))return;let o='';
 if(tool==='line'){const t=TY[G.type];o=draw&&draw.pts.length?'<span><b>'+esc(t.n)+'</b>: '+fmtL(plen(draw))+'. Tap the next corner. Tap the first corner to close.</span>'+(draw.pts.length>1?'<button type="button" data-gh="len">Type next side</button>':'')+'<button type="button" data-gh="back">Undo point</button>'+(draw.pts.length>2?'<button type="button" data-gh="close">Close shape</button>':'')+'<button type="button" class="pri" data-gh="done">Done</button>':'<span>Tap where the <b>'+esc(t.n.toLowerCase())+'</b> starts.'+(t.a?' Tap each corner, then the first one to close.':'')+'</span>'}
 else if(tool==='rect')o='<span>Drag from one corner to the opposite corner. Draws a <b>'+esc(TY[G.type].n.toLowerCase())+'</b> box.</span>';
 else if(tool==='mark')o=palPick?'<span>Tap the graph to place <b>'+esc(palPick[1])+'</b>.</span><button type="button" data-gh="pal">Pick another</button>':'<span>Pick a finding.</span><button type="button" data-gh="pal">Open findings</button>';
 else if(tool==='text')o='<span>Tap where the label goes.</span>';
 else if(tool==='meas')o=meas&&dist(meas[0],meas[1])>0?'<span>Distance: <b>'+fmtL(dist(meas[0],meas[1]))+'</b>. Drag again to measure something else. Not saved or counted.</span>':'<span><b>Measure:</b> drag from one point to another, like house to fence or property line. Nothing is saved or counted.</span>';
 else if(tool==='scale')o=cal&&cal.pts.length===1?'<span>Now tap the other end of something you know the length of.</span>':'<span><b>Set scale:</b> tap both ends of something with a known length, like a wall you measured or the photo\'s scale bar.</span>';
 else if(sel&&sel.k==='p'){const p=G.paths.find(x=>x.id===sel.id);if(p){const t=TY[p.t];o='<span><b>'+esc(t.n)+'</b> · '+(t.a?n0(parea(p))+' sq ft · ':'')+fmtL(plen(p))+(p.t==='wall'&&p.closed?' · '+n0(parea(p))+' sq ft':'')+'</span>'+(sel.seg!=null&&segs(p)[sel.seg]?'<label>Side <input class="gnum" id="gseg" inputmode="decimal" value="'+fmtL(dist(segs(p)[sel.seg][0],segs(p)[sel.seg][1]))+'" aria-label="Side length in feet"></label><button type="button" data-gh="setseg">Set</button>':'<span style="color:var(--mute)">Tap a side to type its length.</span>')+(!p.closed&&p.pts.length>2?'<button type="button" data-gh="pclose">Close</button>':'')+'<button type="button" data-gh="cont">Add points</button><button type="button" data-gh="dup">Copy as…</button>'}}
 else if(sel&&sel.k==='m'){const m=G.marks.find(x=>x.id===sel.id);if(m){const it=(PAL[m.tab].L.find(x=>x[0]===m.code)||[m.code,m.code]);o='<span><b>'+esc(it[1])+'</b> ('+esc(PAL[m.tab].n)+')</span><input type="text" id="gmnote" placeholder="Note, e.g. species or room" value="'+esc(m.note||'')+'" aria-label="Note">'}}
 else if(sel&&sel.k==='t')o='<span>Label</span><button type="button" data-gh="tedit">Edit text</button>';
 else if(G.photo&&!G.photo.cal)o='<span>The photo isn\'t to scale yet.</span><button type="button" class="pri" data-gh="scale">Set scale</button>';
 if(h.dataset.o!==o){h.innerHTML=o;h.dataset.o=o}}
function renderSide(){const T=totals(),el=$('gside');const lin=TYPES.filter(t=>!t.a&&T.lin[t.id]),ar=TYPES.filter(t=>t.a&&T.ar[t.id]);
 const send=SEND.filter(s=>{const v=s.sq?T.ar[s.k]:T.lin[s.k];return v>0&&!(s.skip&&s.skip(T))});
 const mk=Object.keys(T.cnt).map(k=>{const [tab,code]=k.split('|'),it=PAL[tab]?.L.find(x=>x[0]===code);return '<span>'+esc(code)+' '+esc(it?it[1]:'')+' × '+T.cnt[k]+'</span>'});
 const keep=new Set([...el.querySelectorAll('[data-sk]')].filter(x=>!x.checked).map(x=>x.dataset.sk));
 el.innerHTML='<button type="button" class="gx" id="gsx">Close totals</button><div class="gwarn" id="gwarn" hidden>This device is out of room, so the graph didn\'t save. Remove the photo or use a smaller one.</div><h3>'+esc(G.name||'Graph')+'</h3>'+
 '<div class="gk"><div><b>'+n0(T.lin.wall||0)+'</b><small>Structure LF</small></div><div><b>'+n0(T.lin.treat||0)+'</b><small>Treatment LF</small></div><div><b>'+n0(T.foot)+'</b><small>Square ft</small></div></div>'+
 (G.photo&&!G.photo.cal?'<p class="gwarn" style="margin-top:10px">The photo hasn\'t been scaled, so these numbers aren\'t real feet yet. Use Set scale.</p>':'')+
 (lin.length?'<h4>Lines</h4>'+lin.map(t=>'<div class="grow"><i style="border-color:'+t.c+'"></i><span>'+esc(t.n)+'</span><b>'+n0(T.lin[t.id])+' LF</b></div>').join(''):'')+
 (ar.length?'<h4>Areas</h4>'+ar.map(t=>'<div class="grow"><i class="ar" style="border-color:'+t.c+'"></i><span>'+esc(t.n)+'</span><b>'+n0(T.ar[t.id])+' sq ft</b></div>').join(''):'')+
 (mk.length?'<h4>Findings on the graph</h4><div class="gmk">'+mk.join('')+'</div>':'')+
 (send.length?'<h4>For the quote</h4><div class="gsend">'+send.map(s=>{const v=Math.ceil((s.sq?T.ar[s.k]:T.lin[s.k])-.05);return '<label><input type="checkbox" data-sk="'+s.k+'"'+(keep.has(s.k)?'':' checked')+'><span><b>'+esc(s.lab)+': '+n0(v)+(s.sq?' sq ft':' LF')+'</b><small>'+esc(s.to)+'</small></span></label>'}).join('')+'</div><button type="button" class="pri gbtn" id="gsend">Copy for the notes</button><p class="hint" style="margin:6px 0 0;font-size:12.5px">Copies the checked numbers, rounded up to the next foot, with where each one goes in the Notes Builder quote.</p>':'<p class="hint" style="margin-top:14px">Draw structure walls, gutters, exclusion lines or attic and crawl areas, and their measurements can be sent to the quote.</p>')+
 ((T.lin.wall||0)>0?'<h4>Bait stations</h4><button type="button" class="gbtn" id="gbait">Place stations every 10 ft along the structure</button>':'')+
 '<h4>Share</h4><button type="button" class="gbtn" id="gcopyt">Copy measurements</button><button type="button" class="gbtn" id="gcopyi">Copy picture</button>'+
 '<h4>Graph</h4><button type="button" class="gbtn danger" id="gclear">Clear graph</button>'}

// ---------- input ----------
const ptrs=new Map();let gest=null,drag=null,down=null;
const sp=e=>{const r=stage.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]};
function hit(s){// marks, texts, then vertices of selected path, then path sides
 for(const m of [...G.marks].reverse())if(dist(toS([m.x,m.y]),s)<20)return {k:'m',id:m.id};
 for(const t of [...G.texts].reverse())if(dist(toS([t.x,t.y]),s)<24)return {k:'t',id:t.id};
 if(sel&&sel.k==='p'){const p=G.paths.find(x=>x.id===sel.id);if(p)for(let i=0;i<p.pts.length;i++)if(dist(toS(p.pts[i]),s)<20)return {k:'v',id:p.id,i}}
 let best=null,bd=16;G.paths.forEach(p=>segs(p).forEach(([a,b,i])=>{const d=segD(s,toS(a),toS(b));if(d<bd){bd=d;best={k:'p',id:p.id,seg:i}}}));
 if(!best)for(const p of [...G.paths].reverse())if(TY[p.t]?.a&&p.closed&&inPoly(toW(s),p.pts))return {k:'p',id:p.id};
 return best}
const inPoly=(q,P)=>{let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++)if((P[i][1]>q[1])!==(P[j][1]>q[1])&&q[0]<(P[j][0]-P[i][0])*(q[1]-P[i][1])/(P[j][1]-P[i][1])+P[i][0])c=!c;return c};
stage.addEventListener('pointerdown',e=>{if(e.target.closest('.ghint,.gtypes,.gpal,.gempty'))return;stage.setPointerCapture(e.pointerId);ptrs.set(e.pointerId,sp(e));
 if(ptrs.size===2){const [a,b]=[...ptrs.values()];gest={d:dist(a,b),m:[(a[0]+b[0])/2,(a[1]+b[1])/2]};drag=null;pend=null;rectP=null;down=null;render();return}
 if(ptrs.size>2)return;const s=sp(e);down={s,t:Date.now(),moved:0};
 if(tool==='sel'){const h=hit(s);if(h&&h.k==='v'){push();drag={k:'v',id:h.id,i:h.i}}else if(h&&(h.k==='m'||h.k==='t')){sel={k:h.k,id:h.id};push();drag={k:h.k,id:h.id,w0:toW(s)}}else if(h&&h.k==='p'){const was=sel&&sel.k==='p'&&sel.id===h.id;sel={k:'p',id:h.id,seg:h.seg};if(was){push();drag={k:'p',id:h.id,w0:toW(s),pts0:JSON.parse(JSON.stringify(G.paths.find(p=>p.id===h.id).pts))}}}else{sel=null;drag={k:'pan',s0:s,v0:{...V()}}}render()}
 else if(tool==='line'){const base=draw&&draw.pts.length?draw.pts[draw.pts.length-1]:null;pend=snapPt(s,base,{ref:draw?refAng(draw.pts):0,first:1}).p;render()}
 else if(tool==='rect'){const a=snapPt(s).p;rectP=[a,a];render()}
 else if(tool==='scale'){pend=toW(s);render()}
 else if(tool==='meas'){const a=snapPt(s).p;meas=[a,a];render()}});
stage.addEventListener('pointermove',e=>{if(!ptrs.has(e.pointerId))return;ptrs.set(e.pointerId,sp(e));
 if(gest&&ptrs.size===2){const [a,b]=[...ptrs.values()],d=dist(a,b),m=[(a[0]+b[0])/2,(a[1]+b[1])/2],v=V();v.x-=(m[0]-gest.m[0])/v.k;v.y-=(m[1]-gest.m[1])/v.k;zoomAt(m,d/gest.d);gest={d,m};render();return}
 if(!down)return;const s=sp(e);if(dist(s,down.s)>6)down.moved=1;
 if(tool==='sel'&&drag){if(drag.k==='pan'){const v=V();v.x=drag.v0.x-(s[0]-drag.s0[0])/v.k;v.y=drag.v0.y-(s[1]-drag.s0[1])/v.k}
  else if(drag.k==='v'){const p=G.paths.find(x=>x.id===drag.id);const n=p.pts.length,prev=p.pts[(drag.i-1+n)%n];p.pts[drag.i]=snapPt(s,drag.i>0||p.closed?prev:null,{skipI:p,skipIdx:drag.i,ref:refAng(p.pts)}).p}
  else if(drag.k==='m'||drag.k==='t'){const o=(drag.k==='m'?G.marks:G.texts).find(x=>x.id===drag.id),w=toW(s);o.x=w[0];o.y=w[1]}
  else if(drag.k==='p'&&down.moved){const p=G.paths.find(x=>x.id===drag.id),w=toW(s),dx=w[0]-drag.w0[0],dy=w[1]-drag.w0[1];p.pts=drag.pts0.map(q=>[q[0]+dx,q[1]+dy])}
  render()}
 else if(tool==='line'&&pend){const base=draw&&draw.pts.length?draw.pts[draw.pts.length-1]:null;pend=snapPt(s,base,{ref:draw?refAng(draw.pts):0,first:1}).p;render()}
 else if(tool==='rect'&&rectP){rectP[1]=snapPt(s).p;render()}
 else if(tool==='scale'&&pend){pend=toW(s);render()}
 else if(tool==='meas'&&meas){meas[1]=snapPt(s,meas[0]).p;render()}});
function up(e){if(!ptrs.has(e.pointerId))return;ptrs.delete(e.pointerId);if(gest){if(ptrs.size<2)gest=null;save();return}
 const d=down;down=null;if(!d)return;const s=sp(e);
 if(tool==='sel'){if(drag&&drag.k!=='pan'&&(d.moved||drag.k==='v'))save();else if(drag&&drag.k!=='pan')undoS.pop();
  if(drag&&drag.k==='t'&&!d.moved&&Date.now()-d.t<400&&sel)editText();drag=null;render()}
 else if(tool==='line'&&pend){const p=pend;pend=null;
  if(!draw)draw={id:uid(),t:G.type,pts:[],closed:false};
  if(draw.pts.length>2&&dist(toS(p),toS(draw.pts[0]))<16){finish(true);return}
  if(draw.pts.length&&dist(toS(p),toS(draw.pts[draw.pts.length-1]))<10){if(draw.pts.length>1)finish(false);else render();return}
  draw.pts.push(p);render()}
 else if(tool==='rect'&&rectP){const [a,b]=rectP;rectP=null;if(Math.abs(a[0]-b[0])>.4&&Math.abs(a[1]-b[1])>.4){push();G.paths.push({id:uid(),t:G.type,closed:true,pts:[a,[b[0],a[1]],b,[a[0],b[1]]]});save()}render()}
 else if(tool==='mark'){if(!palPick){openPal(true);return}push();const w=toW(s);G.marks.push({id:uid(),tab:palPick[2],code:palPick[0],x:w[0],y:w[1],note:''});save();render()}
 else if(tool==='text'){const w=toW(s);ask('Label text','e.g. Garage, Deck, Shed').then(v=>{if(!v||!v.trim())return;push();const t={id:uid(),x:w[0],y:w[1],s:v.trim().slice(0,60)};G.texts.push(t);sel={k:'t',id:t.id};save();render()})}
 else if(tool==='scale'&&pend){const p=pend;pend=null;cal=cal||{pts:[]};cal.pts.push(p);render();if(cal.pts.length===2)doScale()}}
stage.addEventListener('pointerup',up);stage.addEventListener('pointercancel',up);
stage.addEventListener('wheel',e=>{e.preventDefault();const s=sp(e),v=V();if(e.ctrlKey||e.metaKey||(e.deltaMode===0&&!e.deltaX&&Math.abs(e.deltaY)>=50))zoomAt(s,Math.exp(-e.deltaY*(e.ctrlKey?.01:.002)));else{v.x+=e.deltaX/v.k;v.y+=e.deltaY/v.k}render();save()},{passive:false});
function finish(close){if(!draw)return;if(close)draw.closed=true;if(draw.pts.length>=2&&(!TY[draw.t].a||draw.closed&&draw.pts.length>2)){push();G.paths.push(draw);sel={k:'p',id:draw.id};save()}else if(TY[draw.t].a&&draw.pts.length>2){draw.closed=true;push();G.paths.push(draw);save()}draw=null;pend=null;render()}
async function doScale(){const [a,b]=cal.pts,m=dist(a,b);if(m<=0){cal=null;return render()}
 const v=await ask('How long is the line you just marked?','Feet, or feet and inches like 32\' 6". Currently '+fmtL(m)+'.','',true);const L=parseFt(v);
 if(!L){cal=null;render();return}push();applyScale(a,b,L);cal=null;setTool('line');if(G.snap&&G.photo)G.snap=0;save();render();toast('Scale set. Now trace the house: tap each corner.')}
function applyScale(a,b,L){const m=dist(a,b),f=L/m;const sc=q=>[a[0]+(q[0]-a[0])*f,a[1]+(q[1]-a[1])*f];
 if(G.photo){const p=G.photo,o=sc([p.x,p.y]);p.x=o[0];p.y=o[1];p.w*=f;p.h*=f;p.cal=1}
 G.paths.forEach(p=>p.pts=p.pts.map(sc));G.marks.forEach(m=>{[m.x,m.y]=sc([m.x,m.y])});G.texts.forEach(t=>{[t.x,t.y]=sc([t.x,t.y])});
 const vv=V(),c=toW([W/2,H/2]),k2=vv.k/f;G.view={k:k2,x:sc(c)[0]-W/2/k2,y:sc(c)[1]-H/2/k2};
}
async function editText(){const t=G.texts.find(x=>x.id===sel.id);if(!t)return;const v=await ask('Label text','',t.s);if(v==null)return;push();if(!v.trim())G.texts=G.texts.filter(x=>x!==t);else t.s=v.trim().slice(0,60);save();render()}
function toast(m){const t=$('toast');if(!t)return;t.textContent=m;t.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('show'),2800)}
function setTool(t){tool=t;draw=null;pend=null;cal=null;rectP=null;meas=null;if(t!=='sel'&&t!=='mark')sel=null;if(t==='mark')openPal(!palPick);else $('gpal').hidden=true;if(t==='scale'&&!G.photo&&!G.paths.length)toast('Load a photo or draw something first, then set the scale.');render()}
function delSel(){if(!sel)return;push();if(sel.k==='p')G.paths=G.paths.filter(p=>p.id!==sel.id);if(sel.k==='m')G.marks=G.marks.filter(p=>p.id!==sel.id);if(sel.k==='t')G.texts=G.texts.filter(p=>p.id!==sel.id);sel=null;save();render()}

// ---------- palette ----------
function openPal(on){$('gpal').hidden=!on;if(!on)return;
 $('gtabs').innerHTML=Object.keys(PAL).map(k=>'<button type="button" role="tab" data-pt="'+k+'" aria-selected="'+(palTab===k)+'">'+PAL[k].n+'</button>').join('');
 $('gplist').innerHTML=PAL[palTab].L.map(([c,n])=>'<button type="button" data-pc="'+esc(c)+'" aria-pressed="'+(!!palPick&&palPick[0]===c&&palPick[2]===palTab)+'"><svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">'+markSVG(palTab,c,17,18,13)+'</svg>'+esc(n)+'</button>').join('')}

// ---------- photo ----------
function loadPhoto(file){if(!file||!/^image\//.test(file.type))return toast('That file isn\'t a picture.');const u=URL.createObjectURL(file),img=new Image();
 img.onload=()=>{const M=2000,r=Math.min(1,M/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.round(img.width*r);c.height=Math.round(img.height*r);c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(u);
  let src;try{src=c.toDataURL('image/jpeg',.8)}catch(e){return toast('Couldn\'t read that picture.')}
  const w=120,h=w*c.height/c.width,cc=toW([W/2,H/2]);push();G.photo={src,x:cc[0]-w/2,y:cc[1]-h/2,w,h,op:1,cal:0,iw:c.width,ih:c.height};save();fit();setTool('scale');toast(aiOK?'Photo loaded. Tap Auto-measure, or set the scale by hand.':'Photo loaded. Tap both ends of something you know the length of.')};
 img.onerror=()=>{URL.revokeObjectURL(u);toast('Couldn\'t open that picture. Try a PNG or JPEG screenshot.')};img.src=u}
async function photoMenu(){if(!G.photo){$('gfile').click();return}
 const v=await ask('Photo','Type: new (load another), scale (set scale again), fade (see-through), solid, or remove.','');if(!v)return;const w=v.trim().toLowerCase();
 if(w.startsWith('new'))$('gfile').click();else if(w.startsWith('sc'))setTool('scale');else if(w.startsWith('fa')){G.photo.op=.5;save();render()}else if(w.startsWith('so')){G.photo.op=1;save();render()}else if(w.startsWith('rem')){push();G.photo=null;save();render()}}
$('gfile').onchange=e=>{loadPhoto(e.target.files[0]);e.target.value=''};

// ---------- share ----------
function measText(){const T=totals(),L=[(G.name||'Graph')+' measurements'];L.push('Structure: '+n0(T.lin.wall||0)+' LF','Treatment: '+n0(T.lin.treat||0)+' LF','Square ft: '+n0(T.foot));
 TYPES.forEach(t=>{if(t.id==='wall'||t.id==='treat')return;if(!t.a&&T.lin[t.id])L.push(t.n+': '+n0(T.lin[t.id])+' LF');if(t.a&&T.ar[t.id])L.push(t.n+': '+n0(T.ar[t.id])+' sq ft')});
 const mk=Object.keys(T.cnt);if(mk.length)L.push('Findings: '+mk.map(k=>{const [tab,c]=k.split('|'),it=PAL[tab]?.L.find(x=>x[0]===c);return c+' '+(it?it[1]:'')+' ×'+T.cnt[k]}).join(', '));
 L.push('1 block = '+G.grid+' ft');return L.join('\n')}
async function copyText(t){try{await navigator.clipboard.writeText(t);return true}catch(e){const a=document.createElement('textarea');a.value=t;a.style.position='fixed';a.style.opacity='0';document.body.appendChild(a);a.select();let ok=false;try{ok=document.execCommand('copy')}catch(x){}a.remove();return ok}}
function picBlob(){return new Promise((res,rej)=>{const was=sel;sel=null;render();const s=new XMLSerializer().serializeToString(svg).replace('<svg ','<svg width="'+W+'" height="'+H+'" ');sel=was;render();
 const img=new Image();img.onload=()=>{const c=document.createElement('canvas'),r=2;c.width=W*r;c.height=H*r;const x=c.getContext('2d');x.scale(r,r);x.drawImage(img,0,0);c.toBlob(b=>b?res(b):rej(),'image/png')};img.onerror=rej;img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(s)})}
async function copyPic(){try{if(!window.ClipboardItem)throw 0;await navigator.clipboard.write([new ClipboardItem({'image/png':picBlob()})]);toast('Picture copied. Paste it into the report or a text.')}catch(e){toast('This browser blocked copying the picture. Take a screenshot instead.')}}
function placeBait(){const walls=G.paths.filter(p=>p.t==='wall');if(!walls.length)return;push();let n=0;const step=10,off=2;
 walls.forEach(p=>{const cw=p.closed?Math.sign(p.pts.reduce((t,q,i)=>{const r=p.pts[(i+1)%p.pts.length];return t+(q[0]*r[1]-r[0]*q[1])},0)):1;let carry=step/2;
  segs(p).forEach(([a,b])=>{const L=dist(a,b);if(!L)return;const ux=(b[0]-a[0])/L,uy=(b[1]-a[1])/L,nx=uy*cw,ny=-ux*cw;let d=carry;while(d<=L){G.marks.push({id:uid(),tab:'treat',code:'42',x:a[0]+ux*d+nx*off,y:a[1]+uy*d+ny*off,note:''});n++;d+=step}carry=d-L})});
 save();render();toast(n+' bait stations placed. Drag any that land on a driveway or patio, or delete them.')}


// ---------- auto-measure (Claude looks at the photo) ----------
let aiS=null,aiOK=false,aiBusy=false;
if(window.claude&&window.claude.use)window.claude.use('sample').then(async s=>{if(!s)return;try{const l=await s.limits();if(!l||!l.images)return}catch(e){return}aiS=s;aiOK=true;$('gai').hidden=false}).catch(()=>{});
const offsetIn=(P,d)=>{// move each side of a closed outline inward by d ft
 const n=P.length,sg=Math.sign(P.reduce((t,q,i)=>{const r=P[(i+1)%n];return t+(q[0]*r[1]-r[0]*q[1])},0))||1,L=[];
 for(let i=0;i<n;i++){const a=P[i],b=P[(i+1)%n],l=dist(a,b)||1,nx=-(b[1]-a[1])/l*sg,ny=(b[0]-a[0])/l*sg;L.push([[a[0]+nx*d,a[1]+ny*d],[b[0]+nx*d,b[1]+ny*d]])}
 return L.map((e,i)=>{const p=L[(i-1+n)%n],[x1,y1]=p[0],[x2,y2]=p[1],[x3,y3]=e[0],[x4,y4]=e[1],den=(x1-x2)*(y3-y4)-(y1-y2)*(x3-x4);if(Math.abs(den)<1e-9)return e[0];const t=((x1-x3)*(y3-y4)-(y1-y3)*(x3-x4))/den;return [x1+t*(x2-x1),y1+t*(y2-y1)]})};
async function autoMeasure(){if(!aiS||aiBusy)return;if(!G.photo){toast('Load a top-down screenshot first.');$('gfile').click();return}
 const p=G.photo;if(!p.iw){const im=new Image();await new Promise(r=>{im.onload=r;im.onerror=r;im.src=p.src});p.iw=im.naturalWidth;p.ih=im.naturalHeight}
 if(!p.iw)return toast('Couldn\'t read the photo.');
 aiBusy=true;const b=$('gai');b.disabled=true;b.textContent='Measuring…';
 try{const blob=await (await fetch(p.src)).blob();
  const prompt='This is a straight-down aerial screenshot (Google Earth or Google Maps) of a house, '+p.iw+' x '+p.ih+' pixels. Pixel (0,0) is the top-left corner; x goes right, y goes down.\n'+
   '1. Find the map scale bar (a line with a label like "30 ft" or "20 m"). Give the pixel coordinates of its two ends and its length in feet (convert meters to feet). If there is no scale bar, use null.\n'+
   '2. Trace the outer edge of the main house roof (the eave/drip line, including the overhang) as a polygon of its corners in order around the roof. Use only real corners; a rectangle has 4. Leave out the garage only if it is a separate building. Ignore cars, trees, driveways, decks and sheds.\n'+
   'Reply with JSON only: {"scale":{"x1":0,"y1":0,"x2":0,"y2":0,"feet":30} or null,"roof":[[x,y],...],"roofType":"hip|gable|flat|mixed","note":"one short sentence about anything uncertain"}';
  const r=await aiS.json(prompt,{images:[blob],modelTier:'complex'});
  const px=(q)=>[p.x+q[0]*p.w/p.iw,p.y+q[1]*p.h/p.ih];
  const roof=(r&&Array.isArray(r.roof)?r.roof:[]).filter(q=>Array.isArray(q)&&isFinite(q[0])&&isFinite(q[1]));
  if(roof.length<3)throw {message:'no roof'};
  push();
  const sc=r.scale,okS=sc&&[sc.x1,sc.y1,sc.x2,sc.y2,sc.feet].every(v=>isFinite(v))&&sc.feet>0&&Math.hypot(sc.x2-sc.x1,sc.y2-sc.y1)>10;
  if(okS)applyScale(px([sc.x1,sc.y1]),px([sc.x2,sc.y2]),+sc.feet);
  const P=roof.map(q=>px([+q[0],+q[1]]));
  const gid=uid(),wid=uid();G.paths.push({id:gid,t:'gut1',closed:true,pts:P,ai:1});
  if(P.length>=3)G.paths.push({id:wid,t:'wall',closed:true,pts:offsetIn(P,1.25),ai:1});
  sel={k:'p',id:gid};setTool('sel');sel={k:'p',id:gid};G.snap=0;save();fit();
  const T=totals();toast((okS?'':'No scale bar found: set the scale by hand. ')+'Roof edge '+n0(T.lin.gut1||0)+' LF. Structure estimated 1.25 ft inside it. Drag corners to fix.'+(r.note?' '+String(r.note).slice(0,140):''));
 }catch(e){if(e&&e.code==='not_granted'){aiOK=false;b.hidden=true;toast('Auto-measure was turned off for this page.')}else if(e&&e.code==='rate_limited')toast('Too many requests right now. Try again in a minute.');else toast('Couldn\'t find the house outline. Trace it by hand, or try a tighter screenshot with the scale bar showing.')}
 finally{aiBusy=false;b.disabled=false;b.textContent='Auto-measure';render()}}
// ---------- wiring ----------
sec.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;
 if(b.dataset.gt)return setTool(b.dataset.gt);
 if(b.dataset.ty){if(sel&&sel.k==='p'&&tool==='sel'){const p=G.paths.find(x=>x.id===sel.id);if(p){push();const was=TY[p.t].a;p.t=b.dataset.ty;if(TY[p.t].a&&!p.closed&&p.pts.length>2)p.closed=true;save()}}else{G.type=b.dataset.ty;if(draw){draw.t=G.type}save()}return render()}
 if(b.dataset.pt){palTab=b.dataset.pt;return openPal(true)}
 if(b.dataset.pc){palPick=[b.dataset.pc,PAL[palTab].L.find(x=>x[0]===b.dataset.pc)[1],palTab];$('gpal').hidden=true;tool='mark';return render()}
 if(b.dataset.ge){if(b.dataset.ge==='how'){$('ghelp').hidden=false;return}if(b.dataset.ge==='photo')$('gfile').click();else setTool('line');return}
 const g=b.dataset.gh;
 if(g==='done')return finish(false);if(g==='close')return finish(true);if(g==='back')return undo();if(g==='pal')return openPal(true);if(g==='scale')return setTool('scale');
 if(g==='len'&&draw&&draw.pts.length>1){const v=await ask('Length of the next side','Feet, or feet and inches like 22\' 6". It goes the same way as your finger last went.','',true),L=parseFt(v);if(!L)return;const p=draw.pts,a=p[p.length-2],c=p[p.length-1],ang=Math.atan2(c[1]-a[1],c[0]-a[0]);
  const t=await ask('Which way does it turn?','Type left, right or straight.','right');if(t==null)return;const w=t.trim().toLowerCase(),turn=w.startsWith('l')?-Math.PI/2:w.startsWith('s')?0:Math.PI/2;p.push([c[0]+Math.cos(ang+turn)*L,c[1]+Math.sin(ang+turn)*L]);return render()}
 if(g==='setseg'){const p=G.paths.find(x=>x.id===sel.id),L=parseFt($('gseg').value);if(!p||!L)return toast('Type a length like 22 or 22\' 6".');const s=segs(p)[sel.seg];if(!s)return;const [a,c,i]=s,cur=dist(a,c);if(!cur)return;push();const j=(i+1)%p.pts.length,dx=(c[0]-a[0])/cur*L-(c[0]-a[0]),dy=(c[1]-a[1])/cur*L-(c[1]-a[1]);
  if(p.closed)p.pts[j]=[c[0]+dx,c[1]+dy];else for(let k=j;k<p.pts.length;k++)p.pts[k]=[p.pts[k][0]+dx,p.pts[k][1]+dy];save();return render()}
 if(g==='pclose'){const p=G.paths.find(x=>x.id===sel.id);if(p){push();p.closed=true;save();render()}return}
 if(g==='cont'){const p=G.paths.find(x=>x.id===sel.id);if(!p)return;push();G.paths=G.paths.filter(x=>x!==p);G.type=p.t;tool='line';draw={...p,closed:false};sel=null;return render()}
 if(g==='dup'){const p=G.paths.find(x=>x.id===sel.id);if(!p)return;const v=await ask('Copy this line as which type?','e.g. gutter, exclusion, treatment, shield, ridge, drip. The copy sits on top of the original.','gutter');if(!v)return;const w=v.toLowerCase();const t=TYPES.find(x=>x.n.toLowerCase().startsWith(w))||TYPES.find(x=>x.n.toLowerCase().includes(w));if(!t)return toast('No line type matches "'+v+'".');push();const c={id:uid(),t:t.id,pts:JSON.parse(JSON.stringify(p.pts)),closed:p.closed};G.paths.push(c);sel={k:'p',id:c.id};save();return render()}
 if(g==='tedit')return editText();
 switch(b.id){case 'gundo':return undo();case 'gredo':return redo();case 'gfit':return fit();case 'gai':return autoMeasure();case 'ghow':$('ghelp').hidden=false;return;case 'ghx':$('ghelp').hidden=true;return;
  case 'ghtry':{$('ghelp').hidden=true;try{const bl=await (await fetch('example.jpg')).blob();loadPhoto(new File([bl],'example.jpg',{type:'image/jpeg'}))}catch(e){toast('Couldn\'t load the example.')}return}case 'gph':return photoMenu();case 'gdel':return delSel();
  case 'gpalx':$('gpal').hidden=true;return;case 'gtot':$('gside').classList.add('open');return;case 'gsx':$('gside').classList.remove('open');return;
  case 'gbait':return placeBait();
  case 'gcopyt':return toast(await copyText(measText())?'Measurements copied.':'Copy was blocked.');case 'gcopyi':return copyPic();
  case 'gclear':{const v=await ask('Clear this graph?','Type CLEAR to remove every line, area, finding and the photo. Undo can bring it back until you leave.','');if(v&&v.trim().toUpperCase()==='CLEAR'){push();const k={...G};G=blank();G.view=k.view;G.grid=k.grid;sel=null;save();render()}return}
  case 'gsend':{const T=totals(),on=new Set([...document.querySelectorAll('[data-sk]')].filter(x=>x.checked).map(x=>x.dataset.sk));const L=[(G.name||'Graph')+' measurements for the quote'];SEND.forEach(s=>{if(!on.has(s.k))return;const v=Math.ceil((s.sq?T.ar[s.k]:T.lin[s.k])-.05);if(v>0)L.push(s.lab+': '+n0(v)+(s.sq?' sq ft':' LF')+' → '+s.to)});return toast(L.length>1?(await copyText(L.join('\n'))?'Copied. Paste or type these into the Notes Builder quotes.':'Copy was blocked.'):'Nothing checked to copy.')}}});
sec.addEventListener('input',e=>{if(e.target.id==='gname'){G.name=e.target.value.slice(0,40);save();renderSide()}if(e.target.id==='gmnote'){const m=G.marks.find(x=>sel&&x.id===sel.id);if(m){m.note=e.target.value.slice(0,80);save();render()}}});
sec.addEventListener('change',e=>{if(e.target.id==='gsnap'){G.snap=e.target.checked?1:0;save()}if(e.target.id==='gsq'){G.sq=e.target.checked?1:0;save()}});
sec.addEventListener('keydown',e=>{if(e.target.id==='gseg'&&e.key==='Enter'){e.preventDefault();e.target.blur();sec.querySelector('[data-gh="setseg"]').click()}});
document.addEventListener('keydown',e=>{if(document.body.dataset.view!=='graph'||!$('gdlg').hidden||/INPUT|TEXTAREA/.test(document.activeElement?.tagName))return;
 if(e.key==='Escape'){if(draw)finish(false);else{sel=null;cal=null;render()}}else if((e.key==='Delete'||e.key==='Backspace')&&sel){e.preventDefault();delSel()}else if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redo():undo()}else if(e.key==='Enter'&&draw)finish(false)});
function resize(){const r=stage.getBoundingClientRect();if(!r.width)return;const ow=W,oh=H;W=r.width;H=r.height;if(G.view&&ow&&(ow!==W||oh!==H)){G.view.x+=(ow-W)/2/G.view.k;G.view.y+=(oh-H)/2/G.view.k}render()}
new ResizeObserver(resize).observe(stage);
window.cnbGraph.show();
}
