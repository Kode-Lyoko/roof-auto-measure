"""Regression test: Google's Solar API sometimes returns a box around one corner of a big house.
The app must measure the whole house, not that corner. All Google calls are faked; no key or network needed.
Run: python3 test/partial_building.py   (needs playwright with Chromium/Chrome)"""
import functools, http.server, json, math, os, threading
from playwright.sync_api import sync_playwright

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
small_house = [(x / FT, y / FT) for x, y in [(-20, -15), (20, -15), (20, 15), (-20, 15)]]
ll = lambda p: {'latitude': LAT + p[1] / 111320, 'longitude': LNG + p[0] / KX}
ring = lambda P: [[LNG + x / KX, LAT + y / 111320] for x, y in P + P[:1]]
def solar(sw, ne, area): return {'center': ll(((sw[0] + ne[0]) / 2, (sw[1] + ne[1]) / 2)), 'boundingBox': {'sw': ll(sw), 'ne': ll(ne)}, 'imageryQuality': 'HIGH', 'solarPotential': {'wholeRoofStats': {'areaMeters2': area * 1.1, 'groundAreaMeters2': area}, 'roofSegmentStats': []}}
CORNER = solar((6, 2), (13, 10), 54)  # a 23 x 26 ft corner of the house
bld = lambda P: {'structureType': 'BUILDING', 'displayPolygon': {'type': 'Polygon', 'coordinates': [ring(P)]}}
FOOT = {'destinations': [{'primary': bld(wall), 'subDestinations': [bld(shed)]}]}

# fake GeoTIFF reader: draws the roofs listed in window.__roofs around the requested centre, 0.1 m per pixel
TIFF = """window.GeoTIFF={fromArrayBuffer:async b=>{const q=JSON.parse(new TextDecoder().decode(b)),n=Math.round(q.r*20),A=new Float32Array(n*n);
const inP=(x,y,P)=>{let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++)if((P[i][1]>y)!==(P[j][1]>y)&&x<(P[j][0]-P[i][0])*(y-P[i][1])/(P[j][1]-P[i][1])+P[i][0])c=!c;return c};
for(let y=0;y<n;y++)for(let x=0;x<n;x++){const X=q.x+(x+.5-n/2)/10,Y=q.y-(y+.5-n/2)/10,on=q.roofs.some(P=>inP(X,Y,P));A[y*n+x]=q.k==='dsm'?(on?106:100):q.k==='mask'?(on?1:0):(on?170:60)}
return{getImage:async()=>({getWidth:()=>n,getHeight:()=>n,readRasters:async()=>q.k==='rgb'?[A,A,A]:[A],getResolution:()=>[.1,-.1],getOrigin:()=>null})}}}"""
MAPS = """(()=>{class LL{constructor(a,b){this.a=a;this.b=b}lat(){return this.a}lng(){return this.b}}
class Arr{constructor(v){this.v=v;this.h={}}getArray(){return this.v.slice()}getLength(){return this.v.length}addListener(k,f){this.h[k]=f}setAt(i,p){this.v[i]=p;this.h.set_at&&this.h.set_at(i)}removeAt(i){this.v.splice(i,1);this.h.remove_at&&this.h.remove_at(i)}}
class Shape{constructor(o){this.p=new Arr(o.paths||o.path||[])}getPath(){return this.p}setPath(v){this.p=new Arr(v)}setMap(){}setEditable(){}setOptions(){}addListener(){}}
class Bounds{extend(){}}class M{addListener(){}fitBounds(){}setMapTypeId(){}getZoom(){return 20}setZoom(){}}
const d=(a,b)=>Math.hypot((a.lng()-b.lng())*111320*Math.cos(a.lat()*Math.PI/180),(a.lat()-b.lat())*111320);
const g={maps:{LatLng:LL,LatLngBounds:Bounds,Map:M,Polygon:Shape,Polyline:Shape,event:{trigger(){}},geometry:{spherical:{computeDistanceBetween:d,computeLength:a=>a.slice(1).reduce((t,p,i)=>t+d(a[i],p),0),computeArea:a=>{const k=111320*Math.cos(a[0].lat()*Math.PI/180);return Math.abs(a.reduce((t,p,i)=>{const q=a[(i+1)%a.length];return t+(p.lng()-a[0].lng())*k*(q.lat()-a[0].lat())*111320-(q.lng()-a[0].lng())*k*(p.lat()-a[0].lat())*111320},0)/2)}}}}};window.google=g;CB})()"""

def measure(page, bi, foot, roofs, layers=True, maps=True):
    import re, urllib.parse as U
    def handle(route):
        u = route.request.url; q = U.parse_qs(U.urlparse(u).query)
        js = lambda o, st=200: route.fulfill(status=st, content_type='application/json', headers={'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*'}, body=json.dumps(o))
        if u.startswith('http://127.0.0.1'): return route.fulfill(content_type='text/javascript', body=TIFF) if 'geotiff' in u else route.continue_()
        if route.request.method == 'OPTIONS': return js({})
        if '/geocode/json' in u: return js({'status': 'OK', 'results': [{'geometry': {'location': {'lat': LAT, 'lng': LNG}}, 'formatted_address': '1 Sample Rd, Anytown, NJ'}]})
        if '/v4/geocode/destinations' in u: return js(foot) if foot else js({'error': {'status': 'PERMISSION_DENIED'}}, 403)
        if 'buildingInsights' in u: return js(bi) if bi else js({}, 404)
        if 'dataLayers' in u:
            if not layers: return js({}, 404)
            s = {'x': (float(q['location.longitude'][0]) - LNG) * KX, 'y': (float(q['location.latitude'][0]) - LAT) * 111320, 'r': float(q['radiusMeters'][0])}
            return js({k + 'Url': 'https://solar.googleapis.com/fake?d=' + U.quote(json.dumps(dict(s, k=k, roofs=roofs))) for k in ('mask', 'rgb', 'dsm')})
        if '/fake?' in u: return route.fulfill(headers={'Access-Control-Allow-Origin': '*'}, body=q['d'][0])
        if '/maps/api/js' in u and maps: return route.fulfill(content_type='text/javascript', body=MAPS.replace('CB', 'window.' + q['callback'][0] + '()' if 'callback' in q else ''))
        route.abort()
    page.unroute_all(); page.route('**/*', handle); page.goto(BASE); page.evaluate("localStorage.setItem('am-key','test')"); page.reload()
    # every scenario reuses the same address, so skip the on-device archive (it would reopen the previous scenario's house)
    page.evaluate("document.getElementById('fresh').click()")
    page.fill('#addr', '1 Sample Rd'); page.click('#go')
    page.wait_for_function("!document.getElementById('go').disabled", timeout=60000)
    r = page.evaluate("(()=>{const a=window.__am.last,S=window.__am.S;return a&&{src:a.src,wall:a.wallLF,roof:a.roofLF,err:a.E.lf,small:!!a.small,forced:a.forced||'',kind:S.res.kind,fp:a.wallFP,text:document.getElementById('out').innerText,status:document.getElementById('status').innerText}})()")
    return r

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/' % srv.server_port
near = lambda a, b, pct: abs(a / b - 1) * 100 <= pct
with sync_playwright() as p:
    chrome = '/usr/bin/google-chrome'; b = p.chromium.launch(args=['--no-sandbox'], executable_path=chrome if os.path.exists(chrome) else None)
    page = b.new_page(); errs = []; page.on('pageerror', lambda e: errs.append(str(e)))
    ROOF_LF, small_lf = per(eave_ft), 140
    cases = [  # name, inputs, check
        ('corner box, footprint found', dict(bi=CORNER, foot=FOOT, roofs=[roof, shed]), lambda r: r['src'] == 'map' and r['kind'] == 'trace' and r['fp'] and near(r['wall'], WALL_LF, 1) and near(r['roof'], ROOF_LF, 4)),
        ('corner box, footprint, no map', dict(bi=CORNER, foot=FOOT, roofs=[roof, shed], maps=False), lambda r: r['src'] == 'photo' and near(r['wall'], WALL_LF, 1)),
        ('corner box, footprint, roof not traceable', dict(bi=CORNER, foot=FOOT, roofs=[]), lambda r: r['kind'] == 'footprint' and near(r['wall'], WALL_LF, 1) and near(r['roof'], ROOF_LF, 1)),
        ('corner box, footprint, no roof image', dict(bi=CORNER, foot=FOOT, roofs=[], layers=False), lambda r: r['kind'] == 'footprint' and near(r['wall'], WALL_LF, 1)),
        ('no solar data at all, footprint', dict(bi=None, foot=FOOT, roofs=[roof]), lambda r: near(r['wall'], WALL_LF, 1)),
        ('corner box, footprint refused', dict(bi=CORNER, foot=None, roofs=[roof, shed]), lambda r: r['kind'] == 'whole' and near(r['wall'], WALL_LF, 5) and '403' in r['text']),
        ('corner box and nothing else', dict(bi=CORNER, foot=None, roofs=[], layers=False), lambda r: r['small'] and r['err'] > 60 and "Don't use this number yet" in r['text']),
        ('touching neighbour stays out', dict(bi=solar((-6.5, -5), (6.5, 5), 120), foot={'destinations': [{'primary': bld(small_house)}]}, roofs=[[(-6.5, -5), (6.5, -5), (6.5, 5), (-6.5, 5)], [(6.4, -5), (19, -5), (19, 5), (6.4, 5)]]), lambda r: near(r['wall'], small_lf, 1) and r['roof'] < 170),
        ('normal house, no footprint', dict(bi=solar((-6.5, -5), (6.5, 5), 130), foot=None, roofs=[[(-6.5, -5), (6.5, -5), (6.5, 5), (-6.5, 5)]]), lambda r: r['kind'] == 'trace' and near(r['wall'], small_lf, 3) and not r['small']),
    ]
    bad = 0
    for name, kw, ok in cases:
        r = measure(page, **kw); good = bool(r and ok(r)); bad += not good
        print('PASS' if good else 'FAIL', name, '|', r and {k: (round(v, 1) if isinstance(v, float) else v) for k, v in r.items() if k != 'text'})
    b.close()
print('page errors:', errs); raise SystemExit(1 if bad or errs else 0)
