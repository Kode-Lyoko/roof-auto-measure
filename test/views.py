"""One outline, two views (Dec 28 2026): a fix made on the live map or in the Lidar view stays when you switch, in the archive, and when the
house is opened again. Made-up houses only. Run: python3 test/views.py"""
import sys
from harness import *
from playwright.sync_api import sync_playwright
bad = []
def ok(name, c, info=''): print('PASS' if c else 'FAIL', name, '|', str(info)[:400] if not c else ''); c or bad.append(name)
near = lambda a, b, d=.5: abs(a - b) <= d
DBALL = "new Promise(k=>{const q=indexedDB.open('magic-measure',1);q.onsuccess=()=>{const g=q.result.transaction('houses').objectStore('houses').getAll();g.onsuccess=()=>k(g.result)}})"
PUT = "h=>new Promise(k=>{const q=indexedDB.open('magic-measure',1);q.onsuccess=()=>{const t=q.result.transaction('houses','readwrite');t.objectStore('houses').put(h);t.oncomplete=()=>k(1)}})"
NOW = "(()=>{const a=__am.last;return{src:a.src,roof:a.roofLF,gut:a.gutLF,wall:a.wallLF,edited:!!a.edited,set:!!a.wallSet,score:a.conf.score,tier:a.conf.tier}})()"
REPORT = "document.getElementById('a-st').onchange()"
def pull(path, i=0, d=.00008): return "(()=>{const p=__am.G.%s.getPath(),q=p.getArray()[%d];p.setAt(%d,new google.maps.LatLng(q.lat()-%s,q.lng()))})()" % (path, i, i, d)
# what Google's map does when you drag a shape: the corners move, with dragstart before and dragend after
SLIDE = "(d=>{const r=__am.G.roof;r.l.dragstart();const p=r.getPath();p.v=p.v.map(q=>new google.maps.LatLng(q.lat()+d[0],q.lng()+d[1]));r.l.dragend()})(%s)"
TOP = "(()=>{const S=__am.S,q=__am.px2ll(S.P[0],S.res);return[q.lat,q.lng]})()"
MAP0 = "(()=>{const q=__am.G.roof.getPath().getArray()[0];return[q.lat(),q.lng()]})()"
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox']); errs = []
    def new(): g = b.new_context(viewport={'width': 390, 'height': 844}).new_page(); g.on('pageerror', lambda e: errs.append(str(e))); return g
    def saved(g): g.wait_for_timeout(950); return g.evaluate(DBALL)[0]
    def again(g): g.click('#go'); wait(g); return g.evaluate(NOW)
    def view(g, v): g.click('#v-' + v); g.wait_for_timeout(80); return g.evaluate(NOW)

    print('-- fixed on the live map'); g = new(); measure(g, fresh=False, **HOUSE); a = g.evaluate(NOW); g.evaluate(pull('roof')); f = g.evaluate(NOW); ok('the fix counts', f['roof'] > a['roof'] + 5 and f['edited'], [a, f])
    v = view(g, 'photo'); ok('the Lidar view keeps it', near(v['roof'], f['roof']) and near(v['wall'], f['wall']) and v['edited'], [f, v]); h = saved(g); ok('so does the archive', near(h['final']['roofLF'], f['roof']) and h['final']['edited'] and h['shape']['edited'], h['final'])
    v = view(g, 'map'); ok('and the map again', near(v['roof'], f['roof']) and v['edited'], v); v = again(g); ok('and the next time you measure it', near(v['roof'], f['roof']) and v['edited'] and 'Opened from your archive' in g.inner_text('#status'), v)
    v = view(g, 'photo'); g.click('#reset'); v = g.evaluate(NOW); ok('Reset goes back to lidar', near(v['roof'], a['roof']) and not v['edited'], v); v = view(g, 'map'); ok('on the map too', near(v['roof'], a['roof']) and not v['edited'], v)
    g.evaluate(pull('roof')); view(g, 'photo'); view(g, 'map'); g.click('#mreset'); v = g.evaluate(NOW); ok('Reset on the map goes back to lidar', near(v['roof'], a['roof']) and not v['edited'], v)

    print('-- fixed in the Lidar view'); g = new(); measure(g, fresh=False, **HOUSE); view(g, 'photo'); g.click('#m-move'); q = g.evaluate("(()=>{const c=document.getElementById('cv'),r=c.getBoundingClientRect(),P=__am.S.P[0],k=r.width/c.width;c.scrollIntoView({block:'center'});const t=c.getBoundingClientRect();return[t.left+P[0]*k,t.top+P[1]*k]})()")
    g.mouse.move(*q); g.mouse.down(); g.mouse.move(q[0] + 20, q[1] + 30, steps=4); g.mouse.up(); f = g.evaluate(NOW); ok('the fix counts', f['edited'] and not near(f['roof'], a['roof'], 3), f)
    v = view(g, 'map'); ok('the map keeps it', near(v['roof'], f['roof']) and near(v['wall'], f['wall']) and v['edited'], [f, v]); h = saved(g); ok('so does the archive', near(h['final']['roofLF'], f['roof']) and h['final']['edited'], h['final'])

    print('-- walls and gutters'); g = new(); measure(g, fresh=False, **HOUSE); g.evaluate(pull('wall')); g.evaluate("__am.G.gut[1]=false;" + REPORT); f = g.evaluate(NOW); v = view(g, 'photo')
    ok('walls you moved and a gutter you turned off stay in the Lidar view', v['set'] and near(v['wall'], f['wall']) and near(v['gut'], f['gut']) and v['gut'] < v['roof'] - 5 and not v['edited'], [f, v]); ok('its notes say so', 'moved by you' in g.inner_text('#out') and '1.25 ft inside the roof edge' not in g.inner_text('#out'))
    saved(g); v = again(g); ok('and after opening it again, in both views', v['set'] and near(v['wall'], f['wall']) and not v['edited'], v); v = view(g, 'photo'); ok('(Lidar view)', v['set'] and near(v['wall'], f['wall']) and near(v['gut'], f['gut']) and not v['edited'], v)

    print('-- Move outline is about the satellite picture only'); g = new(); measure(g, fresh=False, **HOUSE); t0, m0 = g.evaluate(TOP), g.evaluate(MAP0); D = [.00002, .00003]; g.evaluate(SLIDE % D); g.wait_for_timeout(80); v = view(g, 'photo'); t1 = g.evaluate(TOP)
    ok('the lidar outline stays on the lidar roof', max(abs(x - y) for x, y in zip(t0, t1)) < 1e-7 and near(v['roof'], a['roof']) and not v['edited'], [t0, t1]); view(g, 'map'); m1 = g.evaluate(MAP0); moved = lambda m: all(abs(m[i] - m0[i] - D[i]) < 3e-7 for i in (0, 1)); ok('the map keeps it where you put it', moved(m1), [m0, m1])
    h = saved(g); ok('the archive knows', h['shape']['moved'] and h['shape'].get('off'), h['shape']); again(g); ok('and after opening it again', moved(g.evaluate(MAP0)), g.evaluate(MAP0)); view(g, 'photo'); t2 = g.evaluate(TOP); ok('(Lidar view)', max(abs(x - y) for x, y in zip(t0, t2)) < 3e-7, [t0, t2])
    old = {k: x for k, x in h['shape'].items() if k != 'off'}; saved(g); g.evaluate(PUT, {**h, 'shape': old}); view(g, 'map'); again(g); v = view(g, 'photo'); t3 = g.evaluate(TOP); ok('a house saved before this keeps its place too', max(abs(x - y) for x, y in zip(t0, t3)) < 3e-7 and not v['edited'], [t0, t3])

    print('-- a gutter turned off is not a fixed outline'); g = new(); S = dict(roofs=[[(-3, -3), (3, -3), (3, 3), (-3, 3)]]); measure(g, fresh=False, maps=False, **S); a = g.evaluate(NOW); g.evaluate("__am.S.gut[0]=false;" + REPORT); f = g.evaluate(NOW); saved(g); v = again(g)
    ok('the very small roof still says measure by hand', a['score'] == f['score'] == v['score'] and v['tier'] == 'manual' and not v['edited'], [a, f, v]); ok('the gutter is still off', near(v['gut'], f['gut']) and v['gut'] < v['roof'] - 5, v)

    ok('no page errors', not errs, errs); b.close()
print('ALL PASS' if not bad else 'FAILED: ' + ', '.join(bad)); sys.exit(1 if bad else 0)
