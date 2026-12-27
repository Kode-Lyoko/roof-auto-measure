"""Batch quick measure for the Prospector's "Pre-estimate all" (Devon, Dec 21 2026).
The list arrives in the link (#pre=...&p=k/n&id=...), in parts; the results go back as one file.
All Google calls are faked; no key or network needed.
Run: python3 test/batch_quick.py   (needs playwright with Chromium/Chrome)"""
import functools, http.server, json, math, os, threading, urllib.parse as U
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LAT, LNG, FT = 40.8, -74.5, 3.28084
KX = 111320 * math.cos(math.radians(LAT))
wall_ft = [(-25, -15), (25, -15), (25, 15), (-25, 15)]  # a 50 x 30 ft house: 160 LF, 1,500 sq ft
WALL_LF, WALL_SF = 160, 1500
ring = lambda P: [[LNG + x / FT / KX, LAT + y / FT / 111320] for x, y in P + P[:1]]
FOOT = {'destinations': [{'primary': {'structureType': 'BUILDING', 'displayPolygon': {'type': 'Polygon', 'coordinates': [ring(wall_ft)]}}}]}
ll = lambda x, y: {'latitude': LAT + y / FT / 111320, 'longitude': LNG + x / FT / KX}
BI = {'center': ll(0, 0), 'boundingBox': {'sw': ll(-27, -17), 'ne': ll(27, 17)}, 'imageryQuality': 'HIGH',
      'solarPotential': {'wholeRoofStats': {'areaMeters2': 170, 'groundAreaMeters2': 52.5 * 32.5 / 10.7639}, 'roofSegmentStats': []}}
# 4 addresses: two with an outline, one with only Solar's box (no outline), one Google can't find
ADDR = ['1 Oak St, Wayne, NJ 07470', '2 Oak St, Wayne, NJ 07470', '3 Box Rd, Wayne, NJ 07470', '9 Nowhere Ln, Wayne, NJ 07470']
calls = {'geo': 0, 'dest': 0, 'bi': 0, 'dl': 0}

def handle(route):
    u = route.request.url; q = U.parse_qs(U.urlparse(u).query)
    js = lambda o, st=200: route.fulfill(status=st, content_type='application/json', headers={'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*'}, body=json.dumps(o))
    if u.startswith('http://127.0.0.1'): return route.continue_()
    if route.request.method == 'OPTIONS': return js({})
    if '/geocode/json' in u:
        calls['geo'] += 1; a = q['address'][0]
        if 'Nowhere' in a: return js({'status': 'ZERO_RESULTS', 'results': []})
        return js({'status': 'OK', 'results': [{'geometry': {'location': {'lat': LAT, 'lng': LNG}}, 'formatted_address': a}]})
    if '/v4/geocode/destinations' in u:
        calls['dest'] += 1; body = route.request.post_data or ''
        return js({'destinations': []}) if 'Box' in body or 'locationQuery' in body and box_mode[0] else js(FOOT)
    if 'buildingInsights' in u: calls['bi'] += 1; return js(BI)
    if 'dataLayers' in u: calls['dl'] += 1; return js({}, 404)
    route.abort()
box_mode = [False]

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/' % srv.server_port
PACK = """async(list)=>{const u8=new Uint8Array(await new Response(new Blob([new TextEncoder().encode(list.join('\\n'))]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
let s='';for(const b of u8)s+=String.fromCharCode(b);return btoa(s).replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,'')}"""

with sync_playwright() as p:
    chrome = '/usr/bin/google-chrome'; b = p.chromium.launch(args=['--no-sandbox'], executable_path=chrome if os.path.exists(chrome) else None)
    ctx = b.new_context(accept_downloads=True); page = ctx.new_page(); errs = []; page.on('pageerror', lambda e: errs.append(str(e)))
    page.route('**/*', handle); page.goto(BASE); page.evaluate("localStorage.setItem('am-key','test')"); page.reload()
    # the Box address must get no outline from either lookup
    page.unroute_all()
    def handle2(route):
        if '/v4/geocode/destinations' in route.request.url:
            calls['dest'] += 1; b = json.loads(route.request.post_data or '{}'); a = (b.get('addressQuery') or {}).get('addressQuery', '')
            hdr = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*'}
            if 'Nowhere' in a: out = {'destinations': []}   # no place: falls back to the address lookup, which finds nothing
            elif 'Box' in a or not a: out = {'destinations': [{'primary': {'location': {'latitude': LAT, 'longitude': LNG}, 'formattedAddress': a}}]} if a else {'destinations': []}
            else: out = {'destinations': [{'primary': dict(FOOT['destinations'][0]['primary'], location={'latitude': LAT, 'longitude': LNG}, formattedAddress=a)}]}
            return route.fulfill(content_type='application/json', headers=hdr, body=json.dumps(out))
        return handle(route)
    last_geo = ['']
    page.route('**/*', handle2)
    p1, p2 = page.evaluate(PACK, ADDR[:2]), page.evaluate(PACK, ADDR[2:])
    # part 1 of 2: kept, waits for part 2
    page.goto(BASE + '#pre=' + p1 + '&p=1/2&id=t1'); page.wait_for_selector('#batchbox:not([hidden])')
    t = page.inner_text('#batchbox'); assert 'Part 1 of 2 received' in t and 'Send part 2' in t, t
    assert '#pre=' not in page.url, 'the list must be wiped from the address bar'
    page.goto(BASE + '#pre=' + p2 + '&p=2/2&id=t1'); page.wait_for_function("document.getElementById('bgo')")
    t = page.inner_text('#batchbox'); assert 'Pre-estimate 4 addresses' in t and 'fits in this month' in t, t
    with page.expect_download(timeout=60000) as dl:
        page.click('#bgo')
    f = json.load(open(dl.value.path()))
    assert f['type'] == 'magic-measure-pre' and len(f['items']) == 4, f
    by = {x['a']: x for x in f['items']}
    a = by[ADDR[0]]
    assert a['lo'] == 1 and abs(a['wall'] / (WALL_LF * (1 - a['wallE'] / 100)) - 1) < 0.02 and abs(a['sf'] / (WALL_SF * (1 - a['sfE'] / 100)) - 1) < 0.02, a  # the low end of the likely range
    L = page.evaluate('(()=>{const f=window.__am.preFile().items;return [f,window.__am.preFile().items]})()'); assert L[0] == L[1] == f['items'], 'saved again: the low end is not taken twice'
    assert a['src'] == 'outline' and a['roof'] / (1 - a['gutE'] / 100) > a['wall'] / (1 - a['wallE'] / 100) and a['gut'] == a['roof'] and all(a[k] % 2 == 0 for k in ('wall', 'sf', 'roof', 'gut', 'roofSF', 'ga')) and a['wallE'] >= 2, a
    assert a['conf']['score'] <= 90 and a['conf']['tier'] in ('auto', 'check'), a['conf']
    bx = by[ADDR[2]]
    assert bx['src'] == 'box' and bx['conf']['tier'] == 'manual' and bx['conf']['score'] <= 40, bx
    assert by[ADDR[3]].get('err') and 'not found' in by[ADDR[3]]['err'], by[ADDR[3]]
    assert calls['dl'] == 0, 'quick measure must not ask for roof images: %r' % calls
    n = page.evaluate("window.__am.gcounts()"); assert n['bi'] == calls['bi'] and n['geo'] == calls['geo'] + calls['dest'], (n, calls)
    assert calls['dest'] == 4 and calls['geo'] == 1, 'one Geocoding call per house, plus the fallback lookup for the one with no place: %r' % calls
    t = page.inner_text('#batchbox'); assert '3 measured' in t and '1 with no data' in t and 'Saved pre-estimates-' in t, t
    # the same list again: everything is fresh, nothing goes to Google
    before = dict(calls); page.goto(BASE + '#pre=' + p1 + '&p=1/2&id=t2'); page.goto(BASE + '#pre=' + p2 + '&p=2/2&id=t2'); page.wait_for_selector('#bsave')
    assert not page.query_selector('#bgo'), 'nothing left to measure'
    assert calls == before, (calls, before)
    # reopening the page shows the unfinished/unclosed list; Close removes it
    page.goto(BASE); page.wait_for_selector('#batchbox:not([hidden])'); page.click('#bclose'); assert page.is_hidden('#batchbox')
    page.reload(); assert page.is_hidden('#batchbox')
    # a bad part is refused politely
    page.goto(BASE + '#pre=AAAA&p=1/1&id=t3'); page.wait_for_selector('#batchbox:not([hidden])'); assert 'could not be read' in page.inner_text('#batchbox')
    assert not errs, errs
    print('batch quick tests passed', calls)
    b.close()
