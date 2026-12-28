"""Delete old Google measurements (Devon, Dec 27 2026): what goes and what stays. Made-up houses only. Run: python3 test/archive_google.py"""
import json, sys, tempfile
from harness import *
from playwright.sync_api import sync_playwright
bad = []
def ok(name, c, info=''): print('PASS' if c else 'FAIL', name, '|', str(info)[:300] if not c else ''); c or bad.append(name)
DBALL = "new Promise(k=>{const q=indexedDB.open('magic-measure',1);q.onsuccess=()=>{const g=q.result.transaction('houses').objectStore('houses').getAll();g.onsuccess=()=>k(g.result)}})"
PUT = "h=>new Promise(k=>{const q=indexedDB.open('magic-measure',1);q.onsuccess=()=>{const t=q.result.transaction('houses','readwrite');t.objectStore('houses').put(h);t.oncomplete=()=>k(1)}})"
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'], executable_path='/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else None); errs = []
    g = b.new_context(viewport={'width': 390, 'height': 844}, accept_downloads=True).new_page(); g.on('pageerror', lambda e: errs.append(str(e)))
    measure(g, **HOUSE); sh = json.loads(g.evaluate('__am.graphText()').split('MM-SHAPE ')[1]); ok('outline is stamped lidar', sh['src'] == 'lidar', sh); g.wait_for_timeout(1200); L = g.evaluate(DBALL)[0]
    G = {**L, 'final': {**L['final'], 'ld': 0, 'wallLF': 111}, 'auto': {'wallLF': 111}, 'shape': {'roof': [[LAT, LNG]] * 3, 'edited': True}, 'runs': [{'t': 1, 'final': {'ld': 0}}], 'pick': None, 'actual': None, 'hand': None, 'basePct': 0}
    rows = {'plain': G, 'taped': {**G, 'actual': {'structLF': 200, 'googleSF': 999, 't': 5}}, 'hand': {**G, 'hand': 210}, 'gsf': {**G, 'actual': {'googleSF': 999, 't': 5}}, 'both': {**L, 'before': {'final': {'wallLF': 111}}, 'hand': 190}}
    for k, h in rows.items(): g.evaluate(PUT, {**h, 'k': k, 'label': k})
    g.reload(); g.wait_for_timeout(600); g.evaluate("document.querySelector('#archgoog').closest('details').open=true")
    ok('button counts them', g.inner_text('#archgoog') == 'Delete 5 old Google measurements', g.inner_text('#archgoog')); g.click('#archgoog'); g.wait_for_timeout(200)
    ok('one tap deletes nothing', len(g.evaluate(DBALL)) == 6 and 'again' in g.inner_text('#archgoog')); g.click('#archgoog'); g.wait_for_timeout(700); D = {h['k']: h for h in g.evaluate(DBALL)}
    ok('nothing from Google is left', not [k for k, h in D.items() if h.get('before') or h.get('final') and not h['final'].get('ld') or h.get('shape') and not h['shape'].get('ld')] and '999' not in json.dumps([h.get('actual') for h in D.values()]) and 111 not in [(h.get('auto') or {}).get('wallLF') for h in D.values()], D)
    ok('houses with nothing of yours are gone', 'plain' not in D and 'gsf' not in D, list(D)); ok('your taped numbers stay', D['taped']['actual']['structLF'] == 200 and D['hand']['hand'] == 210 and D['both']['hand'] == 190)
    ok('the lidar houses are untouched', D[L['k']] == L and D['both']['final'] == L['final'] and D['both']['shape'] == L['shape']); ok('button is gone', not g.is_visible('#archgoog')); t = g.inner_text('#archlist'); ok('list reads right', 'not measured from lidar yet' in t and 'NaN' not in t and 'undefined' not in t, t)
    f = tempfile.NamedTemporaryFile('w', suffix='.json', delete=False); json.dump({'app': 'magic-measure-archive', 'v': 1, 'houses': [{**G, 'k': 'x', 'label': 'Imported plain', 'updated': 9e12}, {**G, 'k': 'y', 'label': 'Imported taped', 'updated': 9e12, 'hand': 77}]}, f); f.close()
    g.set_input_files('#archimp', f.name); g.wait_for_timeout(700); D = {h['label']: h for h in g.evaluate(DBALL)}; ok('an old archive file cannot bring them back', 'Imported plain' not in D and D['Imported taped']['hand'] == 77 and 'final' not in D['Imported taped'])
    g.click('#archcopy'); g.reload(); g.wait_for_timeout(500); ok('no page errors', not errs, errs); b.close()
print('ALL PASS' if not bad else 'FAILED: ' + ', '.join(bad)); sys.exit(1 if bad else 0)
