"""Shared test setup: a made-up house in made-up USGS lidar, a fake address lookup and a fake live map. No key or network needed.
Any other call, above all one asking Google about a building, is written to ASKED and refused."""
import functools, http.server, json, math, os, random, re, struct, threading, urllib.parse as U

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LAT, LNG, FT = 40.8, -74.5, 3.28084
KX = 111320 * math.cos(math.radians(LAT))
# an L-shaped 306 ft house (walls), turned 35 degrees, in metres east/north of the address pin
wall_ft = [(-50, -27), (50, -27), (50, 14), (10, 14), (10, 26), (-50, 26)]
def turn(P, d=35):
    c, s = math.cos(math.radians(d)), math.sin(math.radians(d)); return [(x * c - y * s, x * s + y * c) for x, y in P]
def per(P): return sum(math.dist(a, b) for a, b in zip(P, P[1:] + P[:1]))
WALL_LF = per(wall_ft)
eave_ft = [(-51.25, -28.25), (51.25, -28.25), (51.25, 15.25), (11.25, 15.25), (11.25, 27.25), (-51.25, 27.25)]
wall, roof = ([(x / FT, y / FT) for x, y in turn(P)] for P in (wall_ft, eave_ft))
shed = [(22, -14), (27, -14), (27, -9), (22, -9)]
HOUSE = dict(roofs=[roof, shed])
MAPS = """(()=>{class LL{constructor(a,b){this.a=a;this.b=b}lat(){return this.a}lng(){return this.b}}
class Arr{constructor(v){this.v=v;this.h={}}getArray(){return this.v.slice()}getLength(){return this.v.length}addListener(k,f){this.h[k]=f}setAt(i,p){this.v[i]=p;this.h.set_at&&this.h.set_at(i)}removeAt(i){this.v.splice(i,1);this.h.remove_at&&this.h.remove_at(i)}}
class Shape{constructor(o){this.p=new Arr(o.paths||o.path||[])}getPath(){return this.p}setPath(v){this.p=new Arr(v)}setMap(){}setEditable(){}setOptions(){}addListener(k,f){(this.l=this.l||{})[k]=f}}
class Bounds{extend(){}}class M{addListener(){}fitBounds(){}setMapTypeId(){}getZoom(){return 20}setZoom(){}}
const d=(a,b)=>Math.hypot((a.lng()-b.lng())*111320*Math.cos(a.lat()*Math.PI/180),(a.lat()-b.lat())*111320);
const g={maps:{LatLng:LL,LatLngBounds:Bounds,Map:M,Polygon:Shape,Polyline:Shape,event:{trigger(){}},geometry:{spherical:{computeDistanceBetween:d,computeLength:a=>a.slice(1).reduce((t,p,i)=>t+d(a[i],p),0),computeArea:a=>{const k=111320*Math.cos(a[0].lat()*Math.PI/180);return Math.abs(a.reduce((t,p,i)=>{const q=a[(i+1)%a.length];return t+(p.lng()-a[0].lng())*k*(q.lat()-a[0].lat())*111320-(q.lng()-a[0].lng())*k*(p.lat()-a[0].lat())*111320},0)/2)}}}}};window.google=g;CB})()"""


R = 6378137; _r = math.radians(LAT); _s = 1 - 0.00669437999014 * math.sin(_r) ** 2; GX, GY = math.cos(_r) / math.sqrt(_s), math.cos(_r) * (1 - 0.00669437999014) / _s ** 1.5
MX, MY = R * math.radians(LNG), R * math.log(math.tan(math.pi / 4 + _r / 2)); T0 = (1514764800 - 315964800) - 1e9  # January 2018
def _in(x, y, P):
    c = False
    for a, b in zip(P, P[-1:] + P[:-1]):
        if (a[1] > y) != (b[1] > y) and x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]: c = not c
    return c
@functools.lru_cache(None)
def lidar(key, dens=5):  # flat roofs 6 m up, sampled like the survey; LAS 1.4 format 6, not packed (the page test covers unpacking)
    roofs = json.loads(key); rnd = random.Random(7); pts = bytearray(); n = 0
    for _ in range(int(dens * 88 * 88)):
        x, y = rnd.uniform(-44, 44), rnd.uniform(-44, 44); on = any(_in(x, y, P) for P in roofs); n += 1
        pts += struct.pack('<iiiHBBBBhHd', round((x + rnd.gauss(0, .08)) / GX / .001), round((y + rnd.gauss(0, .08)) / GY / .001), round((100 + 6 * on + rnd.gauss(0, .03)) / .001), 0, 0x11, 0, 1 if on else 2, 0, 0, 1, T0)
    h = bytearray(375); h[0:4] = b'LASF'; h[24] = 1; h[25] = 4; struct.pack_into('<H', h, 94, 375); struct.pack_into('<I', h, 96, 375); h[104] = 6; struct.pack_into('<H', h, 105, 30)
    struct.pack_into('<3d', h, 131, .001, .001, .001); struct.pack_into('<3d', h, 155, MX, MY, 0); struct.pack_into('<Q', h, 247, n); return bytes(h + pts)
EPT = {'bounds': [MX - 100, MY - 100, -100, MX + 300, MY + 300, 300], 'boundsConforming': [MX - 90, MY - 90, 0, MX + 90, MY + 90, 200]}
ASKED = []
STUB = "(()=>{const t=setInterval(()=>{if(window.Copc&&Copc.Las){clearInterval(t);Copc.Las.PointData={createLazPerf:async()=>1,decompressFile:async b=>b.slice(375)}}},1)})()"
def fake(page, roofs, maps=True, lot=None, place='ROOFTOP', lidar_down=False):
    key = json.dumps(roofs)
    def handle(route):
        u = route.request.url; q = U.parse_qs(U.urlparse(u).query); H = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*'}
        js = lambda o, st=200: route.fulfill(status=st, content_type='application/json', headers=H, body=json.dumps(o))
        if u.startswith(('http://127.0.0.1', 'blob:', 'data:')): return route.continue_()
        ASKED.append(u)
        if '/geocode/json' in u: a = q['address'][0]; return js({'status': 'OK', 'results': [{'geometry': {'location': {'lat': LAT, 'lng': LNG}, 'location_type': place}, 'formatted_address': a + ', Anytown, NJ' if 'Anytown' not in a else a}]})
        if 'usgs-lidar-public' in u:
            if lidar_down: return route.abort()
            if u.endswith('ept.json'): return js(EPT)
            if 'ept-hierarchy' in u: return js({'0-0-0-0': 5, '1-0-0-0': 5, '2-1-1-1': 5})
            return route.fulfill(headers=H, body=lidar(key) if '0-0-0-0.laz' in u else lidar(json.dumps([]), 0.001))
        if 'geo.nj.gov' in u:
            a = U.parse_qs(route.request.post_data)['SingleLine'][0]; ASKED[-1] = 'NJ'; c = lambda l, s=100: {'address': l, 'score': s, 'location': {'x': LNG, 'y': LAT}, 'attributes': {'Addr_type': 'PointAddress'}}
            return js({'candidates': [] if 'Nowhere' in a else [c('2 Oak Street, Dover, New Jersey, 07801'), c('2 Oak Street, Dover, New Jersey, 08753')] if a.startswith('2 ') else [c(a)]})
        if 'services2.arcgis.com' in u: return js({'features': [{'geometry': {'rings': [[[LNG + x / KX, LAT + y / 111048] for x, y in lot + lot[:1]]]}}] if lot else []})
        if '/maps/api/js' in u and maps: return route.fulfill(content_type='text/javascript', body=MAPS.replace('CB', 'window.' + q['callback'][0] + '()' if 'callback' in q else ''))
        route.abort()
    page.unroute_all(); page.route('**/*', handle); page.add_init_script(STUB)
def building_calls(): return [u for u in ASKED if re.search(r'solar\.googleapis|geocode\.googleapis|dataLayers|buildingInsights', u)]
def wait(page): page.wait_for_function("!document.getElementById('go').disabled", timeout=60000)
def measure(page, roofs, maps=True, fresh=True, addr='1 Sample Rd', **k):
    fake(page, roofs, maps, **k); page.goto(BASE); page.evaluate("localStorage.setItem('am-key','test')"); page.reload()
    if fresh: page.evaluate("document.getElementById('fresh').click()")  # scenarios reuse one address: skip the on-device archive
    page.fill('#addr', addr); page.click('#go'); wait(page)
    return page.evaluate("(()=>{const a=window.__am.last;return a&&{src:a.src,wall:a.wallLF,roof:a.roofLF,sf:a.wallSF,attic:a.atticSF,E:a.E,conf:a.conf,flown:a.flown,text:document.getElementById('out').innerText,status:document.getElementById('status').innerText}})()")

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/' % srv.server_port
