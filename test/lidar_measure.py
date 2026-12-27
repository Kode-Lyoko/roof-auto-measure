"""Magic Measure measures from lidar only (Devon, Dec 27 2026). Run: python3 test/lidar_measure.py   (needs playwright with Chromium/Chrome)"""
import json, re, sys
from harness import *
from playwright.sync_api import sync_playwright
bad = []
def ok(name, c, info=''): print('PASS' if c else 'FAIL', name, '|', str(info)[:230]); c or bad.append(name)
near = lambda a, b, p: abs(a / b - 1) * 100 <= p
DBALL = "new Promise(k=>{const q=indexedDB.open('magic-measure',1);q.onsuccess=()=>{const g=q.result.transaction('houses').objectStore('houses').getAll();g.onsuccess=()=>k(g.result)}})"
PUT = "h=>new Promise(k=>{const q=indexedDB.open('magic-measure',1);q.onsuccess=()=>{const t=q.result.transaction('houses','readwrite');t.objectStore('houses').put(h);t.oncomplete=()=>k(1)}})"
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'], executable_path='/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else None); errs = []
    def new(): g = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, accept_downloads=True).new_page(); g.on('pageerror', lambda e: errs.append(str(e))); return g
    g = new(); r = measure(g, **HOUSE)
    ok('L-shaped house: roof edge', near(r['roof'], per(eave_ft), 2), (r['roof'], per(eave_ft))); ok('structure LF', near(r['wall'], WALL_LF, 2), (r['wall'], WALL_LF)); ok('structure sq ft', near(r['sf'], 100 * 53 - 40 * 12, 3), r['sf'])
    ok('attic sq ft is the lidar structure sq ft', r['attic'] == r['sf']); ok('opens on the live map', r['src'] == 'map', r['status']); ok('says lidar and the date flown', 'USGS, flown January 2018' in r['text'] and 'Google' not in r['text'], re.findall('Google.{0,60}', r['text']))
    ok('score: check on site until walls are calibrated', 55 <= r['conf']['score'] <= 60 and r['conf']['tier'] == 'check', r['conf'])
    t = g.evaluate('__am.graphText(true)'); sh = json.loads(t.split('MM-SHAPE ')[1]); ok('graph text: lidar source, shape and picture', 'Source: Magic Measure (USGS lidar, flown January 2018)' in t and 'MM-PHOTO' in t and len(sh['roof']) == 6 and 'Google' not in t, t[:400])
    g.click('#v-photo'); g.locator('#cvwrap').screenshot(path='/tmp/mm_lidar.png') ; g.screenshot(path='/tmp/mm_page.png', full_page=True)
    # another building
    g.click('#m-pick'); bx = g.locator('#cv').bounding_box(); n = g.evaluate('__am.S.res.rgb.w') / 20; k = bx['width'] / (2 * n); g.mouse.click(bx['x'] + (n + 24.5) * k, bx['y'] + (n + 11.5) * k); a = g.evaluate('__am.last.roofLF'); ok('Pick building measures the shed you tapped', near(a, per(shed) * FT, 5), a)
    ok('a small roof says so', 'garage or shed' in g.inner_text('#out'), g.evaluate('__am.last.conf')); g.click('#m-pick'); bx = g.locator('#cv').bounding_box(); g.mouse.click(bx['x'] + 6, bx['y'] + 6); ok('a tap on the yard changes nothing', g.evaluate('__am.last.roofLF') == a and 'No roof there' in g.inner_text('#status'))
    g.wait_for_timeout(1200); g.click('#go'); wait(g); ok('the pick is remembered for the address', near(g.evaluate('__am.last.roofLF'), a, .5)); g.evaluate("document.getElementById('fresh').click()"); g.click('#go'); wait(g); ok('Start over goes back to the pin', near(g.evaluate('__am.last.roofLF'), r['roof'], .5))
    # a fixed corner comes back; an untouched outline is measured again
    g.wait_for_timeout(1200); g.evaluate("(()=>{const G=__am.G,q=G.roof.getPath().getArray()[0];G.roof.getPath().setAt(0,new google.maps.LatLng(q.lat()-0.00005,q.lng()))})()"); f = g.evaluate('__am.last.roofLF'); g.wait_for_timeout(1200); g.click('#go'); wait(g); ok('your fix comes back', near(g.evaluate('__am.last.roofLF'), f, .2) and 'as you left it' in g.inner_text('#status'), g.inner_text('#status'))
    # a house from before lidar: measured again, old kept aside, teaches nothing
    g = new(); measure(g, fresh=False, **HOUSE); g.wait_for_timeout(1200); h = g.evaluate(DBALL)[0]; w = [[LAT, LNG], [LAT + .0002, LNG], [LAT + .0002, LNG + .0002]]
    for i in range(4): g.evaluate(PUT, {**h, 'k': f'old{i}', 'label': f'Old {i}', 'actual': {'structLF': 200, 'googleSF': 999}, 'final': {**h['final'], 'ld': 0, 'roofLF': 400}})
    g.evaluate(PUT, {**h, 'final': {**h['final'], 'ld': 0, 'wallLF': 111}, 'auto': {'wallLF': 111}, 'shape': {'roof': w, 'edited': True, 'gutAll': 1, 'gut': [True] * 3}, 'pick': None}); g.reload(); g.wait_for_timeout(400)
    ok('older Google houses do not calibrate the walls', g.evaluate('__am.CAL') is None and g.evaluate('__am.OVER') == 1.25); g.fill('#addr', '1 Sample Rd'); g.click('#go'); wait(g); ok('older Google outline is not reused', near(g.evaluate('__am.last.roofLF'), per(eave_ft), 2) and 'came from Google' in g.inner_text('#status'), g.inner_text('#status'))
    g.wait_for_timeout(1200); h2 = [x for x in g.evaluate(DBALL) if x['label'].startswith('1 Sample')][0]; ok('the older one is kept to look back at', h2['before']['final']['wallLF'] == 111 and h2['before']['shape']['edited'] and h2['final']['ld'] == 1)
    # your tape teaches the wall distance, from lidar houses only
    for i in range(3): g.evaluate(PUT, {**h2, 'k': f'new{i}', 'label': f'New {i}', 'before': None, 'actual': {'structLF': 284}, 'final': {**h2['final'], 'roofLF': 300, 'wallLF': 290, 'wallSet': False}})
    g.reload(); g.wait_for_timeout(500); ok('three taped lidar houses set the wall distance', g.evaluate('__am.OVER') == 2 and g.evaluate('__am.CAL.n') == 3, g.evaluate('__am.CAL'))
    # honest when there is nothing
    g = new(); r = measure(g, roofs=[shed_far := [(30, 30), (36, 30), (36, 38), (30, 38)]]); ok('pin 40 m from any roof: no number', r is None and not g.inner_text('#out') and 'No roof found' in g.inner_text('#status'), g.inner_text('#status')); ok('and it asks you to tap', g.get_attribute('#m-pick', 'aria-pressed') == 'true' and g.is_disabled('#v-map')); g.click('#v-photo')
    g = new(); r = measure(g, lidar_down=True, **HOUSE); ok('lidar not reachable: no number, no other source', r is None and 'could not be reached' in g.inner_text('#status'), g.inner_text('#status'))
    g = new(); r = measure(g, place='RANGE_INTERPOLATED', **HOUSE); ok('a rough address lowers the score', r['conf']['score'] <= 55 and 'check it is the right one' in r['text'], r['conf'])
    row = [(-16, -5), (16, -5), (16, 5), (-16, 5)]; g = new(); r = measure(g, roofs=[row], lot=[(-4, -20), (3.5, -20), (3.5, 20), (-4, 20)]); ok('attached home: cut at the property line', near(r['roof'], 35 * FT, 6) and 'cut at the property line' in r['text'], r['roof'] / FT)
    ok('a phone fits', g.evaluate('document.documentElement.scrollWidth') <= 390)
    # the Prospector's list
    PACK = "async(list)=>{const u8=new Uint8Array(await new Response(new Blob([new TextEncoder().encode(list.join('\\n'))]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());let s='';u8.forEach(b=>s+=String.fromCharCode(b));return btoa(s).replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,'')}"
    g = new(); fake(g, **HOUSE); g.goto(BASE); ok('no key: the page asks for one', g.is_visible('#keybox')); mark = len(ASKED); g.evaluate("localStorage.setItem('am-pre',JSON.stringify({'1 oak st dover nj 07801':{ok:1,t:Date.now(),r:{ph:1,wall:99,sf:9}}}))"); s = g.evaluate(PACK, ['1 Oak St, Dover, NJ 07801', '2 Oak St, Dover, NJ 07801', '9 Nowhere St, Dover, NJ 07801']); g.goto('about:blank'); g.goto(BASE + '#pre=' + s + '&p=1/1&id=t1&photo=1'); g.wait_for_selector('#bgo'); ok('list: old Google results do not count', '0 of 3' in g.inner_text('#batchbox') and 'Use Wi-Fi: about 15 MB' in g.inner_text('#batchbox'), g.inner_text('#batchbox')); ok('list wiped from the address bar', '#pre' not in g.url)
    with g.expect_download(timeout=60000) as d: g.click('#bgo')
    F = json.load(open(d.value.path())); I = F['items']; json.dump(F, open('/tmp/pre-lidar.json', 'w')); ok('file for the Prospector', F['type'] == 'magic-measure-pre' and len(I) == 3 and all(q['ld'] == 1 for q in I) and ',' in I[0]['wk'] and I[1].get('wall') and 'not found' in I[2]['err'] and d.value.suggested_filename.startswith('pre-estimates-lidar-'), d.value.suggested_filename); x = I[0]
    ok('each row: lidar, its own score, even numbers, no Google size', x['ph'] == 1 and x['ga'] == 0 and x['lo'] == 1 and x['conf']['tier'] == 'check' and x['wall'] % 2 == x['sf'] % 2 == 0 and near(x['wall'], WALL_LF, 9) and 'lidar flown January 2018' in x['conf']['why'], x)
    ok('the list is free: not one call to Google, no key', not [u for u in ASKED[mark:] if 'google' in u] and 'NJ' in ASKED[mark:] and g.evaluate("localStorage.getItem('am-key')") is None, [u for u in ASKED[mark:] if 'google' in u])
    g = new(); fake(g, **HOUSE); g.goto(BASE); g.evaluate("localStorage.setItem('am-key','test');localStorage.setItem('am-gcount',JSON.stringify({m:new Date().toLocaleDateString('en-CA',{timeZone:'America/Los_Angeles'}).slice(0,7),geo:9900}))"); g.reload(); n = len(ASKED); g.fill('#addr', '7 Elm St'); g.click('#go'); wait(g); ok('Measure stops before Google could charge', len(ASKED) == n and 'stay free' in g.inner_text('#status'), g.inner_text('#status'))
    ok('Google was never asked about a building', not building_calls() and ASKED, building_calls()); ok('only the address lookup and the map go to Google', all('/maps/api/geocode/json' in u or '/maps/api/js' in u for u in ASKED if 'google' in u)); ok('no page errors', not errs, errs); b.close()
print('all passed' if not bad else f'{len(bad)} FAILED: {bad}'); sys.exit(1 if bad else 0)
