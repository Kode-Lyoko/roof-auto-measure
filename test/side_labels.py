"""Side lengths on the lines: roof edge lengths outside the green line, wall lengths inside the white one, on the photo and on
the live map; sides under 10 ft get no label. The house has a 6 ft jog. Google is faked; no key needed.
Run: python3 test/side_labels.py   (needs playwright with Chromium/Chrome)"""
import os, re
SRC = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'partial_building.py'), encoding='utf-8').read()
# the fake map gets a minimal OverlayView, drawn into #gmap (1 degree = 4,000,000 px)
SRC = SRC.replace("window.google=g;CB", "g.maps.OverlayView=class{setMap(m){this._m=m;if(m){this.onAdd();this.draw()}else this.onRemove()}getMap(){return this._m}getPanes(){return{overlayLayer:document.getElementById('gmap')}}getProjection(){return{fromLatLngToDivPixel:p=>({x:(p.lng()+74.5)*4e6,y:-(p.lat()-40.8)*4e6})}}};window.google=g;CB")
exec(SRC[:SRC.index('near = lambda')])
from playwright.sync_api import sync_playwright

walls = [(-30, -15), (30, -15), (30, 15), (6, 15), (6, 21), (-30, 21)]              # sides 60, 30, 24, 6 (the jog), 36, 36 ft
eaves = [(-31.25, -16.25), (31.25, -16.25), (31.25, 16.25), (7.25, 16.25), (7.25, 22.25), (-31.25, 22.25)]
W, R = ([(x / FT, y / FT) for x, y in turn(P, 20)] for P in (walls, eaves))
HOUSE = dict(bi=solar((-11, -6), (11, 8), 175), foot={'destinations': [{'primary': bld(W)}]}, roofs=[R])
ft = lambda t: int(re.match(r"(\d+)'", t).group(1)) + (int(re.search(r'(\d+)"', t).group(1)) / 12 if '"' in t else 0)
ok_all = True
def check(name, cond, info):
    global ok_all; ok_all &= bool(cond); print('PASS' if cond else 'FAIL', name, '|', info)
with sync_playwright() as p:
    chrome = '/usr/bin/google-chrome'; b = p.chromium.launch(args=['--no-sandbox'], executable_path=chrome if os.path.exists(chrome) else None); errs = []
    # live map
    page = b.new_context().new_page(); page.on('pageerror', lambda e: errs.append(str(e)))
    measure(page, **HOUSE)
    L = page.evaluate("[...document.querySelectorAll('#gmap .mmlab span')].map(s=>[s.className,s.textContent])")
    roof, wall = [ft(t) for c, t in L if c in 'gn'], [ft(t) for c, t in L if c == 'w']
    check('map: 5 roof labels, the 6 ft jog left off', len(roof) == 5 and min(roof) >= 10, sorted(round(x, 1) for x in roof))
    check('map: 5 wall labels, matching the walls', len(wall) == 5 and sorted(round(x) for x in wall) == [24, 30, 36, 36, 60], sorted(round(x, 1) for x in wall))
    check('map: roof labels sit outside, wall labels inside', page.evaluate("""(()=>{const S=[...document.querySelectorAll('#gmap .mmlab span')].map(s=>[s.className,parseFloat(s.style.left),parseFloat(s.style.top)]),
      c=S.reduce((t,s)=>[t[0]+s[1]/S.length,t[1]+s[2]/S.length],[0,0]),d=s=>Math.hypot(s[1]-c[0],s[2]-c[1]),avg=a=>a.reduce((t,x)=>t+x,0)/a.length;
      return avg(S.filter(s=>s[0]!=='w').map(d))>avg(S.filter(s=>s[0]==='w').map(d))})()"""), '')
    # a roof corner dragged: labels follow
    page.evaluate("(()=>{const G=window.__am.G,a=G.roof.getPath(),q=a.getArray()[1];a.setAt(1,new google.maps.LatLng(q.lat()+0.00003,q.lng()+0.00003))})()")
    L2 = page.evaluate("[...document.querySelectorAll('#gmap .mmlab span')].filter(s=>s.className!=='w').map(s=>s.textContent)")
    check('map: labels update after a corner is moved', sorted(L2) != sorted(t for c, t in L if c in 'gn'), L2)
    # photo view (no map script): canvas labels
    page = b.new_context().new_page(); page.on('pageerror', lambda e: errs.append(str(e)))
    page.add_init_script("window.__txt=[];const di=CanvasRenderingContext2D.prototype.drawImage;CanvasRenderingContext2D.prototype.drawImage=function(){if(this.canvas.id==='cv')window.__txt=[];return di.apply(this,arguments)};const f=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(t,x,y){window.__txt.push([String(t),this.fillStyle]);return f.apply(this,arguments)}")
    measure(page, maps=False, **HOUSE)
    T = page.evaluate("window.__txt")  # the last draw of the photo
    T = [(t, c) for t, c in T if "'" in t]; roofP, wallP = [ft(t) for t, c in T if c != '#ffffff'], [ft(t) for t, c in T if c == '#ffffff']
    check('photo: 5 roof labels, none under 10 ft', len(roofP) == 5 and min(roofP) >= 10, sorted(round(x, 1) for x in roofP))
    check('photo: 5 wall labels', len(wallP) == 5 and min(wallP) >= 10, sorted(round(x, 1) for x in wallP))
    b.close()
print('page errors:', errs); raise SystemExit(0 if ok_all and not errs else 1)
