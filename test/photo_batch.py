"""Photo check for the Prospector's best houses (Devon, Dec 26 2026: "Redo pre estimates measurements with new rules").
Full measure for a list, in the list's order, never past 950 roof photos a month. Houses are made up, Google is faked.
Run: python3 test/photo_batch.py   (needs playwright with Chromium/Chrome)"""
import json, os, re, urllib.parse as U
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = open(os.path.join(HERE, 'partial_building.py'), encoding='utf-8').read(); exec(SRC[:SRC.index('with sync_playwright')])
BQ = open(os.path.join(HERE, 'batch_quick.py'), encoding='utf-8').read(); exec(BQ[BQ.index('PACK = '):BQ.index('with sync_playwright')])
rect = lambda x0, y0, x1, y1: [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
put = lambda P: [((x - 17) / FT, (y - 27) / FT) for x, y in P]
ROOF, RIGHT = rect(0, 0, 33.6, 53.2), rect(1.25, 1.25, 32.35, 51.95)
WRONG = [(-2.4, -4.4), (20.4, -4.4), (20.4, -13), (33, -13), (33, 64.4), (15.5, 64.4), (15.5, 49.6), (-2.4, 49.6)]
GA = 33.6 * 53.2 / FT ** 2 / 1.05
state = {'flaky': 0}; asked = {}; order = []

def handle(route):
    r = route.request; u = r.url; q = U.parse_qs(U.urlparse(u).query); H = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*'}
    js = lambda o, st=200: route.fulfill(status=st, content_type='application/json', headers=H, body=json.dumps(o))
    if u.startswith('http://127.0.0.1'): return route.fulfill(content_type='text/javascript', body=TIFF) if 'geotiff' in u else route.continue_()
    if r.method == 'OPTIONS': return js({})
    if '/geocode/json' in u: return js({'status': 'ZERO_RESULTS', 'results': []})
    if '/v4/geocode/destinations' in u:
        a = json.loads(r.post_data)['addressQuery']['addressQuery'] if 'addressQuery' in r.post_data else ''
        if 'Nowhere' in a or not a: return js({'destinations': []})
        n = int(a.split()[0]); dy = n * 1000; P = put(WRONG if 'Wrong' in a else RIGHT); g = [[LNG + x / KX, LAT + (y + dy) / 111320] for x, y in P + P[:1]]
        return js({'destinations': [{'primary': {'structureType': 'BUILDING', 'displayPolygon': {'type': 'Polygon', 'coordinates': [g]}, 'location': {'latitude': LAT + dy / 111320, 'longitude': LNG}, 'formattedAddress': a}}]})
    if 'buildingInsights' in u:
        n = round((float(q['location.latitude'][0]) - LAT) * 111320 / 1000); dy = n * 1000; P = put(RIGHT); xs, ys = zip(*P)
        return js(solar((min(xs), min(ys) + dy), (max(xs), max(ys) + dy), GA))
    if 'dataLayers' in u:
        y = (float(q['location.latitude'][0]) - LAT) * 111320; n = round(y / 1000); asked[n] = asked.get(n, 0) + 1; order.append(n)
        if n == 40: return js({}, 404)  # no roof photo here
        s = {'x': (float(q['location.longitude'][0]) - LNG) * KX, 'y': y - n * 1000, 'r': float(q['radiusMeters'][0]), 'n': n}
        return js({k + 'Url': 'https://solar.googleapis.com/fake?d=' + U.quote(json.dumps(dict(s, k=k, roofs=[put(ROOF)]))) for k in ('mask', 'rgb', 'dsm')})
    if '/fake?' in u:
        d = json.loads(q['d'][0])
        if d['n'] == 3 and d['k'] == 'mask' and not state['flaky']: state['flaky'] = 1; return route.abort()  # the connection drops after the photo call was made
        return route.fulfill(headers=H, body=q['d'][0])
    route.abort()

with sync_playwright() as p:
    chrome = '/usr/bin/google-chrome'; b = p.chromium.launch(args=['--no-sandbox'], executable_path=chrome if os.path.exists(chrome) else None)
    page = b.new_context(accept_downloads=True, viewport={'width': 390, 'height': 844}).new_page(); errs = []; page.on('pageerror', lambda e: errs.append(str(e)))
    page.add_init_script("const st=window.setTimeout;window.setTimeout=(f,t,...a)=>st(f,t>=15000&&t<60000?50:t,...a)")  # no 15 s waits before a retry
    page.route('**/*', handle); page.goto(BASE); page.evaluate("localStorage.setItem('am-key','test')"); page.reload()
    send = lambda L, i, ph='&photo=1': page.goto(BASE + '#pre=' + page.evaluate(PACK, L) + '&p=1/1&id=' + i + ph)
    def go():
        with page.expect_download(timeout=120000) as dl: page.click('#bgo')
        return dl.value.suggested_filename, json.load(open(dl.value.path()))
    count = lambda: page.evaluate('__am.gcounts().dl')
    L = ['5 Right St, Wayne, NJ', '2 Wrong St, Wayne, NJ', '3 Right St, Wayne, NJ', '40 Right St, Wayne, NJ', '9 Nowhere Ln, Wayne, NJ', '1 Right St, Wayne, NJ']
    # a quick list first: every house stops at 70, and no roof photo is asked for
    send(L, 'q1', ''); page.wait_for_selector('#bgo'); name, f = go(); assert name.startswith('pre-estimates-') and not asked
    assert all(x['conf']['score'] <= 70 and x['conf']['tier'] != 'auto' and 'not checked against the roof photo' in x['conf']['why'] for x in f['items'] if 'conf' in x), f
    # the photo check measures them again
    send(L, 'p1'); page.wait_for_selector('#bgo'); t = page.inner_text('#batchbox'); assert 'Photo check 6 addresses' in t and '0 of 950' in t and '0 measured' in t, t
    name, f = go(); assert name.startswith('photo-check-') and f['type'] == 'magic-measure-pre' and [x['a'] for x in f['items']] == L, f
    by = {x['a'].split(',')[0]: x for x in f['items']}
    r = by['5 Right St']; assert r['ph'] == 1 and r['src'] == 'photo' and r['lo'] == 1 and near(r['roof'], 173.6 * (1 - r['gutE'] / 100), 2) and near(r['wall'], 163.6 * (1 - r['wallE'] / 100), 2) and near(r['roofSF'], 1787.5, 2) and r['conf']['score'] >= 80 and r['conf']['tier'] == 'auto', r
    w = by['2 Wrong St']; assert w['ph'] == 1 and w['off'] == 1 and near(w['roof'], 173.6 * (1 - w['gutE'] / 100), 2) and near(w['wall'], 163.6 * (1 - w['wallE'] / 100), 2) and w['conf']['score'] <= 70 and w['conf']['tier'] != 'auto' and "doesn't match the roof" in w['conf']['why'][0], w
    n = by['40 Right St']; assert n['np'] == 1 and 'ph' not in n and n['conf']['score'] <= 70 and n['conf']['why'][0] == 'Google has no roof photo here', n
    assert 'err' in by['9 Nowhere Ln'] or by['9 Nowhere Ln'].get('np'), by['9 Nowhere Ln']
    assert state['flaky'] and all(v == 1 for v in asked.values()) and count() == 5, ('one roof photo call a house, also after a dropped connection', asked, count())
    # the same numbers as the Measure button
    page.fill('#addr', L[1]); page.evaluate("window.google=undefined"); one = page.evaluate("async a=>{const r=await __am.photoMeasure(a);return r}", '2 Wrong St, Wayne, NJ'); assert one['wall'] == w['wall'] and one['conf'] == w['conf'], one
    keys = page.evaluate("new Promise(ok=>{const q=indexedDB.open('magic-measure',1);q.onsuccess=()=>{const g=q.result.transaction('net').objectStore('net').getAllKeys();g.onsuccess=()=>ok(g.result)}})")
    assert not [k for k in keys if 'fake?' in k or 'dataLayers' in k], 'roof images must not fill the device'
    # sent again: nothing to measure, nothing asked
    k = dict(asked); send(L, 'p2'); page.wait_for_selector('#bsave'); assert not page.query_selector('#bgo') and asked == k
    # never past 950: with 947 used, 3 more, in list order, and then no button to go on
    page.evaluate("(()=>{const c=__am.gcounts();c.dl=947;localStorage.setItem('am-gcount',JSON.stringify(c))})()"); order.clear()
    M = ['%d Right St, Wayne, NJ' % i for i in (19, 11, 17, 12, 18, 13)]; send(M, 'p3'); page.wait_for_selector('#bgo'); t = page.inner_text('#batchbox'); assert '947 of 950' in t and 'About 3 houses fit now' in t, t
    name, f = go(); assert count() == 950 and sorted(order) == [11, 17, 19] and [x['a'] for x in f['items']] == M[:3], (count(), order)
    t = page.inner_text('#batchbox'); assert not page.query_selector('#bgo') and 'No more until the 1st' in t and '3 of 6' in t, t
    page.evaluate("__am.BATCH.why={over:true}"); page.reload(); page.wait_for_selector('#bsave'); assert not page.query_selector('#bgo') and count() == 950 and len(order) == 3
    # a new month: the rest of the list goes on
    page.evaluate("localStorage.setItem('am-gcount',JSON.stringify({m:'2020-01',geo:0,bi:0,dl:950}))"); page.reload(); page.wait_for_selector('#bgo'); name, f = go(); assert len(f['items']) == 6 and len(order) == 6 and count() == 3, (order, count())
    # photos asked for before the count began still count: their answers are saved on the device
    page.evaluate("""new Promise(ok=>{const q=indexedDB.open('magic-measure',1);q.onsuccess=()=>{const t=q.result.transaction('net','readwrite'),s=t.objectStore('net');for(let i=0;i<9;i++)s.put({k:'https://x/dataLayers:get?'+i,t:Date.now(),body:'{}'});s.put({k:'https://x/dataLayers:get?old',t:Date.now()-40*864e5,body:'{}'});t.oncomplete=()=>ok()}})""")
    assert page.evaluate('__am.photoCount()') == 9 and count() == 9
    assert not errs, errs
    print('photo batch tests passed', len(asked), 'houses'); b.close()
