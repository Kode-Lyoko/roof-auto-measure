"""The outline covers the roof in the photo, all of it and nothing else (Devon, Dec 26 2026: "The areas marked red is not a roof. The areas
marked in white should be the roof."). Google's building outline comes from its map. Where it takes in yard or cuts off roof, the photo wins
and the score says so; where it is right, or a tree or a neighbor only makes it look wrong, it stays. Houses are made up, Google is faked.
Run: python3 test/photo_roof.py [screenshot folder]   (needs playwright with Chromium/Chrome)"""
import json, os, sys, tempfile
SRC = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'partial_building.py'), encoding='utf-8').read()
exec(SRC[:SRC.index('with sync_playwright')])
# besides roofs, the fake pictures can show trees (raised, not marked as roof), a sloped lot, ragged roof edges (by so many metres), or have no height map
A, B = "on=q.roofs.some(P=>inP(X,Y,P));", "q.k==='dsm'?(on?106:100)"; assert A in TIFF and B in TIFF
TIFF = TIFF.replace(A, "tree=q.roofs.some(P=>P.tree&&inP(X,Y,P.tree)),rag=(q.roofs.find(P=>P.ragged)||{ragged:0}).ragged,j=(a,b)=>{const t=Math.sin(Math.floor(X*2)*a+Math.floor(Y*2)*b)*43758.5;return(t-Math.floor(t)-.5)*rag},on=!tree&&q.roofs.some(P=>P.length&&inP(X+j(13,78.2),Y+j(39.3,11.1),P)),up=(q.roofs.find(P=>P.slope)||{slope:[0,0]}).slope;if(q.k==='dsm'&&q.roofs.some(P=>P.nodsm))throw Error('no height map');")
TIFF = TIFF.replace(B, "q.k==='dsm'?(on?106:(tree?104:100)+up[0]*X+up[1]*Y)")
for old, new in (("n=Math.round(q.r*20)", "co=q.k==='dsm'&&q.roofs.some(P=>P.coarse)?2:1,n=Math.round(q.r*20/co)"), ("(x+.5-n/2)/10", "(x+.5-n/2)/10*co"), ("(y+.5-n/2)/10", "(y+.5-n/2)/10*co"), ("[.1,-.1]", "[.1*co,-.1*co]")): assert old in TIFF; TIFF = TIFF.replace(old, new)  # a height map in larger squares
SHOTS = sys.argv[1] if len(sys.argv) > 1 else ''
rect = lambda x0, y0, x1, y1: [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
def place(P, d, mid): return [(x / FT, y / FT) for x, y in turn([(x - mid[0], y - mid[1]) for x, y in P], d)]  # feet on the house -> metres around the pin
def case(outline, seen, d=0, ga=None, mid=(17, 27)):  # outline: Google's building outline, seen: what the photo shows; both in feet
    put = lambda s: {'tree': place(s['tree'], d, mid)} if isinstance(s, dict) and 'tree' in s else s if isinstance(s, dict) else place(s, d, mid)
    F = place(outline, d, mid); xs, ys = zip(*F); return dict(bi=solar((min(xs), min(ys)), (max(xs), max(ys)), ga or abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(F, F[1:] + F[:1]))) / 2 / 1.1), foot={'destinations': [{'primary': bld(F)}]}, roofs=[put(s) for s in seen])
LOOK = """(()=>{const a=__am.last,r=__am.S.res,s=__am.shapeFt(),A=P=>Math.abs(P.reduce((t,p,i)=>{const q=P[(i+1)%P.length];return t+p[0]*q[1]-q[0]*p[1]},0)/2);return{roof:a.roofLF,sf:A(s.roof),wall:a.wallLF,wallSF:A(s.wall),fp:a.wallFP,
  k:a.lfK,off:!!r.fpOff,miss:!!r.fpMiss,score:a.conf.score,tier:a.conf.tier,why:a.conf.why,sides:s.roof.length,text:document.getElementById('out').innerText,status:document.getElementById('status').innerText,restored:/Opened from your archive/.test(document.getElementById('status').innerText)}})()"""
ok_all = True
def check(name, cond, r):
    global ok_all; ok_all &= bool(cond); print('PASS' if cond else 'FAIL', name, '|', {k: (round(v, 1) if isinstance(v, float) else v) for k, v in r.items() if k not in ('text', 'status')} if isinstance(r, dict) else r)
# a 33.6 x 53.2 ft roof. Google's outline has a bump at the back and one at the front that are yard and driveway, and leaves out 3.6 ft of roof at the back left
ROOF = rect(0, 0, 33.6, 53.2); ROOF_LF, ROOF_SF, WALL = 173.6, 1787.5, 163.6
WRONG = [(-2.4, -4.4), (20.4, -4.4), (20.4, -13), (33, -13), (33, 64.4), (15.5, 64.4), (15.5, 49.6), (-2.4, 49.6)]
BUSH = {'tree': [(24, -15), (36, -14), (37, -5), (26, -4)]}  # taller than 6 ft, over the front bump
RIGHT = rect(1.25, 1.25, 32.35, 51.95)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox']); errs = []
    def go(c, **k):
        page = b.new_context(viewport={'width': 390, 'height': 844}).new_page(); page.on('pageerror', lambda e: errs.append(str(e))); measure(page, **c, **k); return page
    for d in (0, 21, 45, 80):
        r = go(case(WRONG, [ROOF, BUSH], d)).evaluate(LOOK)
        check('wrong outline, house turned %d°: the roof in the photo' % d, r['off'] and near(r['roof'], ROOF_LF, 2) and near(r['sf'], ROOF_SF, 2) and near(r['wall'], WALL, 2) and not r['fp'] and r['sides'] == 4, r)
    check('... never without a site check, and it says why', r['tier'] != 'auto' and r['score'] <= 60 and "building outline doesn't match the roof" in r['text'] and 'of it is open ground' in r['text'] and 'the roof in the photo was measured instead' in r['status'] and 'gray building on Map view.' not in r['status'], r['status'])
    page = go(case(WRONG, [ROOF, BUSH], 21), maps=False); r = page.evaluate(LOOK); check('... the same on the photo view', r['off'] and near(r['roof'], ROOF_LF, 2) and near(r['wall'], WALL, 2), r)
    if SHOTS: page.click('#m-move'); page.locator('#cv').screenshot(path=SHOTS + '/wrong-outline.png')
    r = go(case(RIGHT, [ROOF, BUSH], 21)).evaluate(LOOK); check('right outline, bush in front: kept', not r['off'] and not r['miss'] and r['fp'] and near(r['wall'], WALL, 1) and near(r['roof'], ROOF_LF, 2), r)
    r = go(case(RIGHT, [ROOF, {'tree': [(-9, 36), (12, 36), (12, 62), (-9, 62)]}], 21)).evaluate(LOOK); check('right outline, tree over a corner of the roof: kept', not r['off'] and not r['miss'] and r['fp'] and near(r['wall'], WALL, 1) and near(r['roof'], ROOF_LF, 3) and near(r['sf'], ROOF_SF, 3), r)
    r = go(case(WRONG, [ROOF, {'tree': [(-9, 40), (9, 40), (9, 62), (-9, 62)]}], 21)).evaluate(LOOK); check('wrong outline and a tree over a corner: the corner is filled in', r['off'] and near(r['roof'], ROOF_LF, 3) and near(r['sf'], ROOF_SF, 5), r)
    r = go(case(RIGHT, [ROOF, rect(33.4, 3, 70, 50), rect(-40, -2, -4, 55)], 21)).evaluate(LOOK); check('attached neighbor and one 4 ft away: no strip of their roof', not r['off'] and r['fp'] and near(r['roof'], ROOF_LF, 3) and near(r['sf'], ROOF_SF, 3), r)
    r = go(case(WRONG, [ROOF, {'slope': [.05, .12]}], 0)).evaluate(LOOK); check('wrong outline on a sloped lot: the high side is not roof', r['off'] and near(r['roof'], ROOF_LF, 2), r)
    r = go(case(RIGHT, [ROOF, {'slope': [.05, .12]}], 0)).evaluate(LOOK); check('right outline on a sloped lot: kept', not r['off'] and not r['miss'] and r['fp'] and near(r['roof'], ROOF_LF, 2), r)
    PORCH = [(0, 0), (33.6, 0), (33.6, 53.2), (24, 53.2), (24, 65), (6, 65), (6, 53.2), (0, 53.2)]; r = go(case(RIGHT, [PORCH], 21)).evaluate(LOOK); check('roof goes on 12 ft past the outline: all of it', r['off'] and near(r['roof'], per(PORCH), 2) and 'of roof is left out' in r['text'], r)
    for name, F in (('wrong', WRONG), ('right', RIGHT)): r = go(case(F, [ROOF, {'ragged': .8}], 21)).evaluate(LOOK); check(name + ' outline, ragged roof image: straight sides, no extra feet', r['off'] == (name == 'wrong') and near(r['roof'], ROOF_LF, 3) and near(r['sf'], ROOF_SF, 4) and r['sides'] <= 6, r)
    SLANT = [(0, 0), (33.6, 19), (33.6, 53.2), (0, 53.2)]; r = go(case([(1.25, 2.14), (32.35, 19.73), (32.35, 51.95), (1.25, 51.95)], [SLANT, {'ragged': .8}], 21)).evaluate(LOOK); check('roof with a slanted side: measured along the slant, not in steps', not r['off'] and near(r['roof'], per(SLANT), 3), r)
    r = go(case(RIGHT, [ROOF, {'nodsm': 1}], 21)).evaluate(LOOK); check('no height map: measured as before', not r['off'] and not r['miss'] and r['fp'] and near(r['wall'], WALL, 1) and near(r['roof'], ROOF_LF, 2), r)
    # no usable height map (missing, or Google's yard level makes no sense): the roof image alone still has to overrule a wrong outline (the first real house, Dec 26)
    r = go(case(WRONG, [ROOF, {'nodsm': 1}], 21)).evaluate(LOOK); check('no height map, wrong outline: the roof in the photo', r['off'] and near(r['roof'], ROOF_LF, 2) and near(r['sf'], ROOF_SF, 2) and near(r['wall'], WALL, 2) and r['score'] <= 60 and "building outline doesn't match the roof" in r['text'] and 'of it is not roof' in r['text'] and 'a tree may hide some of it' in r['text'], r)
    r = go(case(RIGHT, [ROOF, {'nodsm': 1}, {'tree': [(-9, 26), (18, 26), (18, 62), (-9, 62)]}], 21)).evaluate(LOOK); check('no height map, right outline, tree over a fourth of the roof: kept, but not without a site check', not r['off'] and r['fp'] and near(r['roof'], ROOF_LF, 2) and r['tier'] == 'check' and "can't be seen in the photo" in r['text'], r)
    r = go(case(RIGHT, [ROOF, {'nodsm': 1}, rect(33.4, 3, 70, 50)], 21)).evaluate(LOOK); check('no height map, attached neighbor: no strip of their roof', not r['off'] and r['fp'] and near(r['roof'], ROOF_LF, 3), r)
    r = go(case(WRONG, [ROOF, BUSH, {'coarse': 1}], 21)).evaluate(LOOK); check('height map in another size than the roof image: still used', r['off'] and 'open ground' in r['text'] and near(r['roof'], ROOF_LF, 2), r)
    check('every result says which version measured it', 'Version ' in r['text'], r['text'][:200])
    r = go(case(RIGHT, [rect(80, 0, 113, 53)], 21)).evaluate(LOOK); check('no roof where the outline is: measure by hand', r['miss'] and r['tier'] == 'manual' and r['score'] <= 40 and "doesn't match what the photo shows" in r['status'], r)
    r = go(case(rect(1.25, 1.25, 79, 51.95), [ROOF, rect(46, 0, 80, 53.2)], 21, mid=(40, 27))).evaluate(LOOK); check('one outline over two houses: measure by hand', r['miss'] and r['tier'] == 'manual', r)
    # on-site LF from other houses can't talk the score up, and only an outline you worked on comes back from the archive
    c = case(WRONG, [ROOF, BUSH], 21); W, G = case(WRONG, [], 21)['foot'], 111320
    ring2 = [[y, x] for x, y in W['destinations'][0]['primary']['displayPolygon']['coordinates'][0][:-1]]
    def reopen(**own):
        page = go(c); H = [{'k': 'h%d' % i, 'label': '%d Test Ave' % i, 'updated': 1, 'hand': 95 + i, 'final': {'wallLF': 100, 'wallSF': 600, 'wallFP': True, 'src': 'map', 'roofLF': 110}, 'actual': {'structLF': 95 + i, 't': 1}, 'runs': []} for i in range(4)]
        H.append({'k': '1sampleroad', 'label': '1 Sample Rd, Anytown, NJ', 'updated': 9e12, 'final': {'wallLF': 226, 'wallFP': True, 'src': 'map', 'roofLF': 236}, 'shape': dict({'src': 'map', 'roof': ring2, 'wall': ring2, 'gut': [True] * len(ring2), 'gutAll': 1, 'wallSet': False, 'wallFP': True, 'edited': False, 'moved': False, 'lined': 1}, **own), 'runs': []})
        f = tempfile.NamedTemporaryFile('w', suffix='.json', delete=False); json.dump({'app': 'magic-measure-archive', 'houses': H}, f); f.close(); page.wait_for_timeout(1200); page.set_input_files('#archimp', f.name); page.wait_for_function("/added or updated/.test(document.getElementById('status').innerText)")
        page.evaluate("document.getElementById('go').click()"); page.wait_for_function("!document.getElementById('go').disabled", timeout=60000); return page.evaluate(LOOK)
    r = reopen(); check('score with on-site LF matching on: still a site check', r['off'] and r['k'] == 1 and r['tier'] != 'auto', r); check('old outline nobody changed: measured again', not r['restored'] and near(r['roof'], ROOF_LF, 2), r)
    r = reopen(gut=[False] + [True] * 7); check('... also when only a gutter was tapped off on it', not r['restored'] and near(r['roof'], ROOF_LF, 2), r)
    r = reopen(wallSet=True); check('... also when a wall corner was only touched: the walls are still from the wrong outline', not r['restored'] and near(r['roof'], ROOF_LF, 2) and near(r['wall'], WALL, 2), r)
    c2 = case([(1, 1), (32, 1), (32, 52), (1, 52)], [], 21)['foot']['destinations'][0]['primary']['displayPolygon']['coordinates'][0][:-1]
    r = reopen(wallSet=True, wall=[[y, x] for x, y in c2]); check('... walls you did trace come back, with the roof in the photo', r['restored'] and near(r['wall'], 164, 1) and near(r['roof'], ROOF_LF, 2), r)
    r = reopen(edited=True); check('outline you fixed by hand: comes back', r['restored'] and near(r['roof'], per(WRONG), 1), r)
    # the white wall line follows the roof on Satellite, never Google's map outline (Devon, Dec 26 2026: "The white line is incorrect because it is using the maps view instead of the satellite view.")
    inside = lambda r, d: near(r['roof'] - r['wall'], 8 * d, 3)  # walls the overhang inside a square-cornered roof edge
    r = reopen(edited=True); check('roof edge fixed by hand: the walls follow it, not the map outline', near(r['wall'], per(WRONG) - 10, 1) and not r['fp'], r)
    r = reopen(edited=True, wallSet=True); check('... also when a wall corner of the map outline was touched', near(r['wall'], per(WRONG) - 10, 1), r)
    page = go(case(RIGHT, [ROOF, BUSH], 21)); r = page.evaluate(LOOK); check('right outline: walls inside the roof edge', inside(r, 1.25) and r['fp'], r)
    # drag the back edge of the roof out by 10 ft: the walls go with it at once
    page.click('#t-roof'); page.evaluate("""(()=>{const p=__am.G.roof.getPath(),a=p.getArray(),L=(m,n)=>new google.maps.LatLng(m,n),d=(i,j)=>google.maps.geometry.spherical.computeDistanceBetween(a[i],a[j]),i=[0,1,2,3].reduce((b,i)=>d(i,(i+1)%4)<d(b,(b+1)%4)?i:b,0),j=(i+1)%4,k=(i+3)%4,l=(i+2)%4,f=3.048/d(k,i);
      const o=(q,z)=>L(q.lat()+(q.lat()-z.lat())*f,q.lng()+(q.lng()-z.lng())*f),A=o(a[i],a[k]),B=o(a[j],a[l]);p.setAt(i,A);p.setAt(j,B)})()"""); q = page.evaluate(LOOK)
    check('roof edge dragged on the live map: the walls follow at once', near(q['roof'], r['roof'] + 20, 1) and inside(q, 1.25), q)
    page.evaluate("(()=>{const p=__am.G.wall.getPath(),q=p.getArray()[0];p.setAt(0,new google.maps.LatLng(q.lat()+.00001,q.lng()))})()"); w = page.evaluate(LOOK)['wall']; page.evaluate("(()=>{const p=__am.G.roof.getPath(),q=p.getArray()[0];p.setAt(0,new google.maps.LatLng(q.lat()+.00003,q.lng()))})()")
    check('walls you moved yourself stay when the roof edge changes', near(page.evaluate(LOOK)['wall'], w, .01), w)
    page.click('#t-wall'); check('Walls tool stays on Satellite and never points to Map view', page.get_attribute('#mt-satellite', 'aria-pressed') == 'true' and 'Map view' not in page.inner_text('body') and 'gray building' not in page.inner_text('body'), page.inner_text('#maphint'))
    check('next to the map: what the lines are and the version', 'Version ' in page.inner_text('#lines') and 'satellite' in page.inner_text('#lines'), page.inner_text('#lines'))
    # the roof photo: Google's links to it die after an hour, so a saved answer is no use without the saved images (Dec 26 2026: every later
    # measure of a house then silently fell back to the map outline). And when there is no photo to check with, the page says why.
    DB = "new Promise(ok=>{const q=indexedDB.open('magic-measure',1);q.onsuccess=()=>{const s=q.result.transaction('net','readwrite').objectStore('net'),g=s.getAllKeys();g.onsuccess=()=>{%s}}})"
    def later(drop=True, dead=True, c=case(WRONG, [ROOF, BUSH], 21)):
        page = go(c); page.wait_for_timeout(600); saved = page.evaluate(DB % "const k=g.result.find(k=>/dataLayers/.test(k)),v=s.get(k);v.onsuccess=()=>ok(JSON.parse(new TextDecoder().decode(v.result.body)))")
        if drop: page.evaluate(DB % "for(const k of g.result)if(k.includes('fake?'))s.delete(k);ok(1)")
        page.asked = 0; page.dead = dead
        def layers(route): page.asked += 1; route.fulfill(content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps({k: v + '&n=1' if k.endswith('Url') else v for k, v in saved.items()}))
        page.route('**/v1/dataLayers*', layers)
        page.route('**/fake?*', lambda route: route.fallback() if '&n=1' in route.request.url and page.dead != 'all' else route.fulfill(status=403, headers={'Access-Control-Allow-Origin': '*'}, body='{}'))
        page.reload(); page.fill('#addr', '1 Sample Rd'); return page
    def again(page): page.click('#go'); page.wait_for_function("!document.getElementById('go').disabled&&window.__am.last", timeout=60000); r = page.evaluate(LOOK); r['asked'] = page.asked; r['lines'] = page.inner_text('#lines'); return r
    r = again(later()); check('measured again, photo links expired and images not saved: the roof in the photo', r['off'] and near(r['roof'], ROOF_LF, 2) and r['asked'] == 1, r)
    r = again(later(drop=False)); check('measured again, images still saved: no new roof photo call', r['off'] and near(r['roof'], ROOF_LF, 2) and r['asked'] == 0, r)
    page = later(dead='all'); r = again(page); check('photo doesn\'t load: says so, never without a site check', not r['off'] and r['tier'] != 'auto' and r['score'] <= 70 and "roof photo didn't load" in r['text'] and "roof photo didn't load" in r['lines'] and "didn't load" in r['status'], r)
    page.dead = True; r = again(page); check('... Measure again gets it, without paying for a second photo', r['off'] and near(r['roof'], ROOF_LF, 2) and r['asked'] == 1, r)
    page = go(case(RIGHT, [ROOF], 21), layers=False); r = page.evaluate(LOOK); check('Google has no photo of the house: says so, never without a site check', not r['off'] and r['tier'] != 'auto' and r['score'] <= 70 and 'Google has no roof photo here' in r['text'] and 'Google has no roof photo here' in page.inner_text('#lines'), r)
    b.close()
print('page errors:', errs); raise SystemExit(0 if ok_all and not errs else 1)
