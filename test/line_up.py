"""The building outline is slid (never resized) onto the roof in Google's roof image, and Move outline drags it whole. Google is faked.
Run: python3 test/line_up.py   (needs playwright with Chromium/Chrome)"""
import os, sys
SRC = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'side_labels.py'), encoding='utf-8').read()
__file__ = os.path.abspath(__file__)
exec(SRC[SRC.index('import os'):SRC.index('with sync_playwright')])
# polygons that can be dragged, so the test can play a drag
exec_maps = MAPS.replace("setOptions(){}addListener(){}}", "setOptions(o){this.o=Object.assign(this.o||{},o)}addListener(k,f){(this.l=this.l||{})[k]=f}}"); assert exec_maps != MAPS; MAPS = exec_maps
rect = lambda x0, y0, x1, y1: [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
A = 30; T = lambda P: turn(P, A)
def case(true, off, others=()):  # true roof in metres before turning, outline drawn off by `off` metres (east, north)
    f = [(x + off[0], y + off[1]) for x, y in T(rect(true[0] + .3, true[1] + .3, true[2] - .3, true[3] - .3))]
    xs, ys = [p[0] for p in f], [p[1] for p in f]
    return dict(bi=solar((min(xs), min(ys)), (max(xs), max(ys)), 66), foot={'destinations': [{'primary': bld(f)}]}, roofs=[T(rect(*true))] + [T(rect(*o)) for o in others])
MID = "(()=>{const k=[111320*Math.cos(%r*Math.PI/180),111320],m=a=>{const n=a.length;return[a.reduce((t,p)=>t+(p.lng()-(%r))*k[0],0)/n,a.reduce((t,p)=>t+(p.lat()-%r)*k[1],0)/n]},G=__am.G;return{wall:m(G.wall.getPath().getArray()),roof:m(G.roof.getPath().getArray()),slide:__am.S.res.slide||null,kind:__am.S.res.kind,lf:__am.last.wallLF,rlf:__am.last.roofLF,fp:__am.S.res.fp?__am.perim(__am.S.res.fp)*__am.S.f:0,text:document.getElementById('out').innerText}})()" % (LAT, LNG, LAT)
gap = lambda a, b: math.hypot(a[0] - b[0], a[1] - b[1])
unit = (-5.5, -3, 5.5, 3); row = [(-5.5, -9, 5.5, -3), (-5.5, -15, 5.5, -9)]   # an end house and two more attached to it
import math
u = lambda x, y: T([(x, y)])[0]
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox']); errs = []
    def go(c, **k):
        page = b.new_context(viewport={'width': 390, 'height': 844}).new_page(); page.on('pageerror', lambda e: errs.append(str(e))); measure(page, **c, **k); return page
    r0 = go(case(unit, (0, 0))).evaluate(MID); check('already lined up: not moved', r0['slide'] is None and gap(r0['wall'], (0, 0)) < .1, r0['wall'])
    r = go(case(unit, (1.2, -1.3))).evaluate(MID); check('single house, 6 ft off: lined up', gap(r['wall'], (0, 0)) < .35 and 'to line up with the roof photo' in r['text'], [r['wall'], r['kind']])
    check('the slide does not resize the outline; walls come from the roof edge', abs(r['fp'] - r0['fp']) < .05 and abs(r['lf'] - r0['lf']) < 2, [r['fp'], r0['fp'], r['lf'], r0['lf']])
    r = go(case(unit, u(0, -1.8), row)).evaluate(MID); check('end row house, 6 ft toward its neighbour: lined up', gap(r['wall'], (0, 0)) < .4 and gap(r['roof'], (0, 0)) < .5, [r['wall'], r['roof'], r['kind']])
    r = go(case(unit, u(1.5, 0), row + [(-5.5, 3, 5.5, 9)])).evaluate(MID); check('middle row house: front and back lined up, no slide along the row', gap(r['wall'], (0, 0)) < .4, [r['wall'], r['kind']])
    off = u(0, -1.8); r = go(case(unit, off, row + [(-5.5, 3, 5.5, 9)])).evaluate(MID); check('middle row house off along the row: no edge to go by, left alone', gap(r['wall'], off) < .1, r['wall'])
    r = go(case(unit, (9, 0))).evaluate(MID); check('nothing close: left alone or moved 10 ft at most', gap(r['wall'], (9, 0)) < 3.1, r['wall'])
    r = go(case(unit, (1, 1)), layers=False).evaluate(MID); check('no roof image: not moved', r['slide'] is None, '')
    # Move outline
    page = go(case(unit, off, row + [(-5.5, 3, 5.5, 9)])); a = page.evaluate(MID); page.click('#t-slide')
    check('Move outline: both can be dragged, edge shows', page.evaluate("__am.G.roof.o.draggable&&__am.G.wall.o.draggable&&__am.G.roof.o.strokeOpacity===1"), page.inner_text('#maphint'))
    page.evaluate("(()=>{const r=__am.G.roof;r.l.dragstart();const P=r.getPath();P.getArray().forEach((q,i)=>P.setAt(i,new google.maps.LatLng(q.lat()+.00001,q.lng()+.00001)));r.l.dragend()})()"); page.wait_for_timeout(100)
    m = page.evaluate(MID); d = [[m[k][i] - a[k][i] for i in (0, 1)] for k in ('wall', 'roof')]
    check('roof edge dragged: walls go with it', gap(*d) < .001 and abs(d[0][1] - 1.1132) < .01, d)
    check('sizes and marks do not change', abs(m['lf'] - a['lf']) < .01 and abs(m['rlf'] - a['rlf']) < .01 and page.evaluate("!__am.G.edited&&!__am.G.wallSet&&__am.G.moved&&!__am.G.moving"), [m['lf'], a['lf']])
    page.click('#t-slide'); check('tool off: not draggable', not page.evaluate("__am.G.roof.o.draggable||__am.G.roof.o.strokeOpacity"), '')
    page.wait_for_timeout(1300); page.evaluate("document.getElementById('go').click()"); page.wait_for_function("!document.getElementById('go').disabled")
    z = page.evaluate(MID); check('opened again from the archive: stays where you put it', gap(z['wall'], m['wall']) < .03 and gap(z['roof'], m['roof']) < .03, z['wall'])
    if len(sys.argv) > 1: page.locator('#mapbox').screenshot(path=sys.argv[1])
    b.close()
print('page errors:', errs); raise SystemExit(0 if ok_all and not errs else 1)
