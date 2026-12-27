"""Lidar Search page, end to end with a made-up house: fake state lookup, fake USGS files (plain LAS points, so only the unpacking step is stubbed).
Run: python3 test/lidar_page.py     Optional: LAZ_SAMPLES=<folder with .laz files> also checks the real unpacking."""
import http.server, json, math, os, re, struct, threading, glob, sys, functools, random
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start(); BASE = f'http://127.0.0.1:{srv.server_port}/lidar/'
LAT, LNG = 40.8, -74.48; R = 6378137; rad = math.pi / 180
MX, MY = R * LNG * rad, R * math.log(math.tan(math.pi / 4 + LAT * rad / 2)); s2 = 1 - 0.00669437999014 * math.sin(LAT * rad) ** 2; KX, KY = math.cos(LAT * rad) / math.sqrt(s2), math.cos(LAT * rad) * (1 - 0.00669437999014) / s2 ** 1.5
rnd = random.Random(4); W, D = 14.0, 9.0 # metres: 45.9 x 29.5 ft, 150.9 LF
T0 = (1514764800 - 315964800) - 1e9 # Jan 2018 in the survey's own clock
def pts():
    for _ in range(int(4.5 * 96 * 96)):
        x, y = rnd.uniform(-48, 48), rnd.uniform(-48, 48); u, v = x * .94 + y * .342, -x * .342 + y * .94; on = abs(u) < W / 2 and abs(v) < D / 2
        yield x + rnd.gauss(0, .1), y + rnd.gauss(0, .1), 100 + (5.5 + (D / 2 - abs(v)) * .5 if on else 0) + rnd.gauss(0, .03), 1 if on else 2
def las(P): # LAS 1.4, point format 6
    off, sc = (MX, MY, 0.0), 0.001; h = bytearray(375); h[0:4] = b'LASF'; h[24] = 1; h[25] = 4; struct.pack_into('<H', h, 94, 375); struct.pack_into('<I', h, 96, 375); h[104] = 6; struct.pack_into('<H', h, 105, 30)
    struct.pack_into('<3d', h, 131, sc, sc, sc); struct.pack_into('<3d', h, 155, *off); struct.pack_into('<Q', h, 247, len(P)); b = bytearray()
    for x, y, z, c in P: b += struct.pack('<iiiHBBBBhHd', round(x / KX / sc), round(y / KY / sc), round(z / sc), 0, 0x11, 0, c, 0, 0, 1, T0)
    return bytes(h + b)
ALL = list(pts()); third = len(ALL) // 3; FILES = {k: las(ALL[i * third:(i + 1) * third]) for i, k in enumerate(['0-0-0-0', '1-0-0-0', '2-1-1-1'])}
EPT = {'bounds': [MX - 100, MY - 100, -100, MX + 300, MY + 300, 300], 'boundsConforming': [MX - 90, MY - 90, 0, MX + 90, MY + 90, 200]}
asked = []; MODE = {'geo': 'one', 'fail': 0}
def geo(r):
    asked.append((r.request.method, r.request.url, r.request.post_data)); c = lambda a, s, dx=0, t='PointAddress': {'address': a, 'score': s, 'location': {'x': LNG + dx, 'y': LAT}, 'attributes': {'Addr_type': t}}
    r.fulfill(json={'candidates': {'one': [c('9 PINE ST, MORRISTOWN, NJ', 100)], 'two': [c('9 PINE ST, MORRISTOWN, NJ', 88), c('9 PINE ST, DOVER, NJ', 88, .1)], 'none': [], 'street': [c('9 PINE ST, MORRISTOWN, NJ', 100, 0, 'StreetAddress')]}[MODE['geo']]}, headers={'Access-Control-Allow-Origin': '*'})
def s3(r):
    u = r.request.url; H = {'Access-Control-Allow-Origin': '*'}; asked.append(('GET', u, None))
    if MODE['fail'] > 0: MODE['fail'] -= 1; return r.abort()
    if 'NJ_NW6Co_2017' not in u: return r.fulfill(json={**EPT, 'boundsConforming': [0, 0, 0, 1, 1, 1]}, headers=H)
    if u.endswith('ept.json'): return r.fulfill(json=EPT, headers=H)
    if 'hierarchy' in u: return r.fulfill(json={k: third for k in FILES} | {'1-1-1-0': 50}, headers=H)
    return r.fulfill(body=FILES[re.search(r'ept-data/(.+)\.laz', u)[1]], headers=H)
bad = []
def ok(c, t): print(('ok   ' if c else 'FAIL ') + t); c or bad.append(t)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); c = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True); g = c.new_page(); errs = []; g.on('pageerror', lambda e: errs.append(str(e)))
    c.route('https://geo.nj.gov/**', geo); c.route('https://s3-us-west-2.amazonaws.com/**', s3); c.route('https://services2.arcgis.com/**', lambda r: r.fulfill(json={'features': []}, headers={'Access-Control-Allow-Origin': '*'})); g.goto(BASE)
    if os.environ.get('LAZ_SAMPLES'):
        for f in sorted(glob.glob(os.environ['LAZ_SAMPLES'] + '/**/0-0-0-0.laz', recursive=True)):
            r = g.evaluate("async b=>{const u=Uint8Array.from(atob(b),c=>c.charCodeAt(0)),H=Copc.Las.Header.parse(u),lp=await Copc.Las.PointData.createLazPerf({locateFile:f=>'vendor/'+f}),raw=await Copc.Las.PointData.decompressFile(u,lp),P={x:[],y:[],z:[],cls:[],rn:[],nr:[],t:[]};LidarRead.decode(raw,H,[-1e9,-1e9,1e9,1e9],[0,0],{kx:1,ky:1},P);const q=a=>[Math.min(...a),Math.max(...a)];return {v:H.majorVersion+'.'+H.minorVersion,pf:H.pointDataRecordFormat,n:H.pointCount,got:P.x.length,x:q(P.x),y:q(P.y),z:q(P.z)}}", __import__('base64').b64encode(open(f, 'rb').read()).decode())
            e = json.load(open(os.path.dirname(os.path.dirname(f)) + '/ept.json'))['boundsConforming']; ok(r['n'] == r['got'] and r['x'][0] >= e[0] - 1 and r['x'][1] <= e[3] + 1 and r['y'][0] >= e[1] - 1 and r['z'][1] <= e[5] + 1, f"real unpacking, LAS {r['v']} format {r['pf']}: {r['got']} points in bounds")
    g.evaluate("()=>{Copc.Las.PointData={createLazPerf:async()=>1,decompressFile:async b=>b.slice(375)}}")
    def go(a): g.fill('#addr', a); g.click('#go'); g.wait_for_function("()=>!document.getElementById('go').disabled"); g.wait_for_timeout(150)
    txt = lambda s: g.inner_text(s)
    MODE['fail'] = 1; go('9 Pine St, Morristown'); r = g.evaluate('()=>CUR&&CUR.rec'); ok(bool(r), 'measures, and gets past one dropped connection: ' + txt('#status'))
    ok(r and abs(r['roofLF'] - 150.9) < 3.5 and abs(r['roofSF'] - 1356) < 60, f"known house 150.9 LF, 1,356 sf: got {r['roofLF']} LF, {r['roofSF']} sf"); ok(abs(r['wallLF'] - (r['roofLF'] - 10)) < .3, 'walls are 1.25 ft inside: ' + str(r['wallLF'])); ok(r['flown'] == 'January 2018', 'day flown ' + r['flown']); ok(r['score'] <= 70, 'score ' + str(r['score'])); ok(5.7 < r['pitch'] < 6.3, 'pitch ' + str(r['pitch']))
    ok(all(m == 'POST' and 'pine' not in u.lower() for m, u, d in asked if 'geo.nj' in u), 'the address is not put in a web address'); ok(not any('1-1-1-0' in a[1] for a in asked), 'files beside the house are not read'); ok(not any('google' in a[1] for a in asked), 'nothing asked of Google')
    ok(g.evaluate('()=>document.documentElement.scrollWidth<=390'), 'fits a phone'); g.screenshot(path='/tmp/lidar_page.png', full_page=True)
    g.fill('#t-wall', '140'); g.click('#tf button'); ok('Structure ' in txt('#tres') and '1 taped house' in g.text_content('#acc'), txt('#tres') + ' ' + g.text_content('#acc')); n = len(asked); go('9 Pine St, Morristown'); ok(len(asked) == n and 'Saved' in txt('#status'), 'the same house opens from the device'); ok(g.input_value('#t-wall') == '140', 'taped number kept')
    MODE['geo'] = 'two'; go('9 Pine St'); ok(g.locator('.pick').count() == 2, 'two matches: asks which one'); g.locator('.pick').first.click(); g.wait_for_function("()=>CUR&&CUR.rec"); ok('MORRISTOWN' in txt('#out'), 'picked one is measured'); ok(g.locator('.pick').count() == 0, 'choices close')
    MODE['geo'] = 'street'; go('9 Pine Street x'); ok(g.evaluate('()=>CUR.rec.score') <= 55, 'a guessed pin lowers the score')
    MODE['geo'] = 'none'; go('zzz'); ok('not found' in txt('#status') and not txt('#out'), 'unknown address: ' + txt('#status')); go('40.8000, -74.4400'); ok('No searchable lidar' in txt('#status') and not txt('#out'), 'outside the surveys: no number'); go('40.80001, -74.48001'); ok(g.evaluate('()=>!!CUR.rec'), 'coordinates work')
    g.tap('#cv', position={'x': 12, 'y': 12}); ok(g.evaluate('()=>!CUR.rec') and 'No roof' in txt('#status'), 'tap on the yard: no number'); bx = g.locator('#cv').bounding_box(); g.locator('#cv').tap(position={'x': bx['width'] / 2, 'y': bx['height'] / 2}); ok(g.evaluate('()=>!!CUR.rec'), 'tap on the house measures it')
    g.goto(BASE + '#a=' + '9%20Pine%20St%2C%20Morristown'); g.reload(); g.wait_for_function("()=>CUR&&CUR.rec"); ok(g.input_value('#addr') == '9 Pine St, Morristown' and '#' not in g.url, 'opens from a link, address wiped from the bar'); ok(not errs, 'no page errors ' + str(errs)); b.close()
print('all passed' if not bad else f'{len(bad)} failed'); sys.exit(1 if bad else 0)
