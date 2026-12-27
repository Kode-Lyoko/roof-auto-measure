"""Devon, Dec 26 2026: "Always use lower likely range for magic measure measurements". Every measurement shown or copied is the low end
of its likely range; what Magic Measure learns from (the archive) stays the measurement itself.
Google is faked; no key needed. Run: python3 test/low_range.py   (needs playwright with Chromium/Chrome)"""
import json, os, re
SRC = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'partial_building.py'), encoding='utf-8').read()
exec(SRC[:SRC.index('near = lambda')])  # the fake-Google harness
from playwright.sync_api import sync_playwright

num = lambda s: int(s.replace(',', ''))
GET = "(()=>{const a=window.__am.last;return {gut:a.gutLF,roof:a.roofLF,wall:a.wallLFg,sf:a.wallSFg,at:a.atticSF,base:a.baseSF,E:a.E,kpi:[...document.querySelectorAll('.kpis b')].map(x=>x.textContent),out:document.getElementById('out').innerText,copy:window.__am.graphText().split('\\nMM-SHAPE')[0]}})()"
DB = "new Promise(ok=>{const q=indexedDB.open('magic-measure',1);q.onsuccess=()=>{const g=q.result.transaction('houses').objectStore('houses').getAll();g.onsuccess=()=>ok(g.result[0].final)}})"
ok_all = True
def check(name, cond, info=''):
    global ok_all; ok_all &= bool(cond); print('PASS' if cond else 'FAIL', name, '|', info)
with sync_playwright() as p:
    chrome = '/usr/bin/google-chrome'; b = p.chromium.launch(args=['--no-sandbox'], executable_path=chrome if os.path.exists(chrome) else None); errs = []
    page = b.new_context().new_page(); page.on('pageerror', lambda e: errs.append(str(e))); measure(page, bi=CORNER, foot=FOOT, roofs=[roof, shed]); r = page.evaluate(GET)
    even = lambda v: 2 * -int(-(v - .05) // 2); low = lambda v, e: even(v * (1 - r['E'][e] / 100))
    want = {'gut': low(r['gut'], 'gut'), 'wall': low(r['wall'], 'lf'), 'sf': low(r['sf'], 'sf')}
    lows = [num(x) for x in re.search(r'Likely range: gutters ([\d,]+)–[\d,]+ LF, structure ([\d,]+)–[\d,]+ LF, ([\d,]+)–', r['out']).groups()]
    check('big numbers are the low end of the likely range', [num(x) for x in r['kpi']] == lows == list(want.values()) and lows[0] < r['gut'] and lows[1] < r['wall'] and lows[2] < r['sf'], (r['kpi'], lows, want))
    got = lambda k: num(re.search(r'\n' + k + r'[^:\n]*: ([\d,]+)', r['copy']).group(1))
    copied = {k: got(k) for k in ('Gutters', 'Roof edge', r'Structure \(', 'Structure sq ft', 'Attic sq ft')}
    check('copied numbers are the same low end', list(copied.values()) == [want['gut'], low(r['roof'], 'gut'), want['wall'], want['sf'], low(r['at'], 'sf')], copied)
    check('the copy says so, and leaves no ± to take off again', 'low end of the likely range' in r['copy'] and '±' not in r['copy'], r['copy'])
    page.wait_for_timeout(1300); f = page.evaluate(DB); check('the archive keeps the measurement itself, for calibration', abs(f['gutLF'] - r['gut']) < .1 and abs(f['wallLFg'] - r['wall']) < .1, (f['gutLF'], f['wallLFg']))
    page.fill('#a-gsf', '1251'); page.click('#savetest'); page.wait_for_function("window.__am.last.atticSF===1251"); r = page.evaluate(GET); check('a number you typed stays as typed', got('Attic sq ft') == 1252, got('Attic sq ft'))
    b.close()
print('page errors:', errs); raise SystemExit(0 if ok_all and not errs else 1)
