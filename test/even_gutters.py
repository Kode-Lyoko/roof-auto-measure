"""The roofline is the gutter line, and every measurement given out is an even number (Devon, Dec 22 2026).
Lidar and Google are faked; no key needed. Run: python3 test/even_gutters.py   (needs playwright with Chromium/Chrome)"""
import json, os, re
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from harness import *
from playwright.sync_api import sync_playwright

HOUSE = dict(roofs=[roof, shed])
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
    b.close()
print('page errors:', errs); raise SystemExit(0 if ok_all and not errs else 1)
