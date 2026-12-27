"""The roofline is the gutter line, and every measurement given out is an even number (Devon, Dec 22 2026).
Google is faked; no key needed. Run: python3 test/even_gutters.py   (needs playwright with Chromium/Chrome)"""
import json, os, re
SRC = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'partial_building.py'), encoding='utf-8').read()
exec(SRC[:SRC.index('near = lambda')])  # the fake-Google harness: measure(), solar(), FOOT, CORNER, roof, shed ...
from playwright.sync_api import sync_playwright

HOUSE = dict(bi=CORNER, foot=FOOT, roofs=[roof, shed])
num = lambda s: int(s.replace(',', ''))
GET = "(()=>{const a=window.__am.last;return {gut:a.gutLF,roof:a.roofLF,e:a.E.gut,noGut:a.noGut,out:document.getElementById('out').innerText,copy:window.__am.graphText().split('\\nMM-SHAPE')[0]}})()"
AGAIN = "document.getElementById('go').click()"
ok_all = True
def check(name, cond, info=''):
    global ok_all; ok_all &= bool(cond); print('PASS' if cond else 'FAIL', name, '|', info)
def evens(text): return [n for n in map(num, re.findall(r'([\d,]+) (?:LF|sq ft)', text))]
def again(page): page.evaluate(AGAIN); page.wait_for_function("!document.getElementById('go').disabled", timeout=60000)
with sync_playwright() as p:
    chrome = '/usr/bin/google-chrome'; b = p.chromium.launch(args=['--no-sandbox'], executable_path=chrome if os.path.exists(chrome) else None); errs = []
    page = b.new_context().new_page(); page.on('pageerror', lambda e: errs.append(str(e))); measure(page, **HOUSE); r = page.evaluate(GET)
    check('gutter length = roofline', abs(r['gut'] - r['roof']) < 0.01 and r['noGut'] == 0, (r['gut'], r['roof']))
    g, e = (num(re.search(k + r': ([\d,]+) LF', r['copy']).group(1)) for k in ('Gutters', 'Roof edge, all sides'))
    check('copied gutter = copied roofline, even, never short', g == e and g % 2 == 0 and 0 <= g - r['roof'] * (1 - r['e'] / 100) < 2, (g, e))
    for where in ('out', 'copy'): L = evens(r[where]); check('every LF and sq ft is even: ' + where, len(L) >= 4 and all(n % 2 == 0 for n in L), L)
    kp = page.eval_on_selector_all('.kpis b', 'L=>L.map(x=>x.textContent)'); check('big numbers are even', len(kp) == 3 and all(num(x) % 2 == 0 for x in kp), kp)
    sides = re.search(r'Sides, roof edge\s+(.*)', r['out']).group(1); check('side lengths are even feet', all(re.fullmatch(r"\d*[02468]'", x.strip()) for x in sides.split(',')), sides)
    # an edge you turn off comes out, and stays out when the house is reopened
    page.evaluate("window.__am.showView('photo')"); page.evaluate("(()=>{window.__am.S.gut[0]=false;document.getElementById('a-st').onchange()})()"); r2 = page.evaluate(GET)
    check('edge turned off is left out', r2['noGut'] == 1 and r2['gut'] < r2['roof'] - 1, (r2['gut'], r2['roof']))
    page.wait_for_timeout(1200); again(page); r3 = page.evaluate(GET); check('still off when reopened', r3['noGut'] == 1, r3['gut'])
    # a house saved before this change holds guessed marks: they are dropped, unless checked on site
    OLD = """async ok=>{const d=await new Promise(r=>{const q=indexedDB.open('magic-measure');q.onsuccess=()=>r(q.result)}),t=d.transaction('houses','readwrite'),s=t.objectStore('houses'),q=s.getAll();
      await new Promise(r=>{q.onsuccess=()=>{for(const h of q.result){delete h.shape.gutAll;h.actual=ok?{gutOK:true}:null;s.put(h)}};t.oncomplete=r});d.close()}"""
    page.evaluate(OLD, True); again(page); r4 = page.evaluate(GET); check('older save, checked on site: marks kept', r4['noGut'] == 1, r4['noGut'])
    page.wait_for_timeout(1200); page.evaluate(OLD, False); again(page); r5 = page.evaluate(GET); check('older save, guessed marks: whole roofline', r5['noGut'] == 0 and abs(r5['gut'] - r5['roof']) < 0.01, r5['noGut'])
    b.close()
print('page errors:', errs); raise SystemExit(0 if ok_all and not errs else 1)
