"""The roof edge is not drawn over the house until a tool that changes it is on; nothing is green. Photo and live map. Lidar and Google are faked.
Run: python3 test/no_green.py   (needs playwright with Chromium/Chrome)"""
import os, sys
SRC = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'side_labels.py'), encoding='utf-8').read()
__file__ = os.path.abspath(__file__)
exec(SRC[SRC.index('import os'):SRC.index('with sync_playwright')])
SHOT = sys.argv[1] if len(sys.argv) > 1 else ''
COUNT = """()=>{const c=document.getElementById('cv'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let g=0,y=0,o=0;const n=(i,r,gg,b)=>Math.abs(d[i]-r)+Math.abs(d[i+1]-gg)+Math.abs(d[i+2]-b)<12;
  for(let i=0;i<d.length;i+=4){if(n(i,76,208,125))g++;if(n(i,255,209,102))y++;if(n(i,255,159,67))o++}return{g,y,o}}"""
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox']); errs = []
    page = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2).new_page(); page.on('pageerror', lambda e: errs.append(str(e)))
    measure(page, maps=False, **HOUSE); lf = page.evaluate("document.getElementById('out').innerText")
    a = page.evaluate(COUNT); check('photo: no green, no tool on', a['g'] == 0 and page.locator('.tools [aria-pressed=true]:visible').count() == 1, a)
    if SHOT: page.locator('#cv').screenshot(path=SHOT + '/after.png')
    P0 = page.evaluate("JSON.stringify(__am.S.P)"); bx = page.locator('#cv').bounding_box(); q = page.evaluate("(()=>{const c=document.getElementById('cv'),p=__am.S.P[0];return[p[0]/c.width,p[1]/c.height]})()")
    X, Y = bx['x'] + q[0] * bx['width'], bx['y'] + q[1] * bx['height']
    def drag(): page.mouse.move(X, Y); page.mouse.down(); page.mouse.move(X - 15, Y - 15, steps=3); page.mouse.up()
    page.locator('#cv').scroll_into_view_if_needed(); bx = page.locator('#cv').bounding_box(); X, Y = bx['x'] + q[0] * bx['width'], bx['y'] + q[1] * bx['height']
    drag(); check('photo: a drag with no tool on changes nothing', page.evaluate("JSON.stringify(__am.S.P)") == P0, '')
    page.click('#m-move'); m = page.evaluate(COUNT); check('photo: Fix corners shows the edge in yellow', m['g'] == 0 and m['y'] > a['y'] * 2, m)
    bx = page.locator('#cv').bounding_box(); X, Y = bx['x'] + q[0] * bx['width'], bx['y'] + q[1] * bx['height']
    drag(); check('photo: corners still drag', page.evaluate("JSON.stringify(__am.S.P)") != P0, '')
    page.click('#reset'); page.click('#m-move'); z = page.evaluate(COUNT); check('photo: tapping Fix corners again hides it', z == a, z)
    page.evaluate("(()=>{const P=__am.S.P,L=P.map((a,i)=>{const b=P[(i+1)%P.length];return Math.hypot(b[0]-a[0],b[1]-a[1])});__am.S.gut[L.indexOf(Math.max(...L))]=false})()"); page.click('#m-meas'); o = page.evaluate(COUNT); check('photo: an edge with no gutter stays orange', o['o'] > a['o'] + 50 and o['g'] == 0, o)  # its longest side: a short one has too little orange to count
    page = b.new_context().new_page(); page.on('pageerror', lambda e: errs.append(str(e)))
    page.add_init_script("window.__o=[]"); measure(page, **HOUSE)
    page.evaluate("(()=>{const r=__am.G.roof,f=r.setOptions;r.setOptions=function(o){window.__o.push(o);return f&&f.apply(this,arguments)}})()")
    seen = {}
    for t in ('roof', 'roof', 'wall', 'gut', 'del', 'meas'): page.click('#t-' + t); seen.setdefault(t, []).append(page.evaluate("window.__o[window.__o.length-1]"))
    ops = {k: [v['strokeOpacity'] for v in x] for k, x in seen.items()}; check('map: edge shows only for Roof edge, Gutters and Remove corner', ops == {'roof': [1, 0], 'wall': [0], 'gut': [1], 'del': [1], 'meas': [0]}, ops)
    b.close()
print('page errors:', errs); raise SystemExit(0 if ok_all and not errs else 1)
