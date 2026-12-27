"""Attic sq ft is Google's sq ft (Devon, Dec 22 2026). Google is faked; no key needed.
Run: python3 test/attic_sqft.py   (needs playwright with Chromium/Chrome)"""
import json, os, re
SRC = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'partial_building.py'), encoding='utf-8').read()
exec(SRC[:SRC.index('near = lambda')])  # the fake-Google harness: measure(), solar() ...
from playwright.sync_api import sync_playwright
BOX = [(-6.5, -5), (6.5, -5), (6.5, 5), (-6.5, 5)]  # 13 x 10 m roof: 130 m2 = 1,399 sq ft
house = lambda m2: dict(bi=solar((-6.5, -5), (6.5, 5), m2), foot=None, roofs=[BOX])
GET = "(()=>{const a=window.__am.last;return {at:a.atticSF,why:a.atticWhy,st:a.wallSFg,e:a.E.sf,ga:a.groundSF,copy:window.__am.graphText()}})()"
ok_all = True
def check(name, cond, info=''):
    global ok_all; ok_all &= bool(cond); print('PASS' if cond else 'FAIL', name, '|', info)
line = lambda r: int(re.search(r'\nAttic sq ft \([^:\n]*\): ([\d,]+)', r['copy']).group(1).replace(',', ''))
with sync_playwright() as p:
    chrome = '/usr/bin/google-chrome'; b = p.chromium.launch(args=['--no-sandbox'], executable_path=chrome if os.path.exists(chrome) else None); errs = []
    def run(m2):
        page = b.new_context().new_page(); page.on('pageerror', lambda e: errs.append(str(e))); measure(page, **house(m2)); return page, page.evaluate(GET)
    page, r = run(115); check("Google's roof size is the attic", r['ga'] > 0 and r['at'] == r['ga'] and 0 <= line(r) - r['ga'] * (1 - r['e'] / 100) < 2 and line(r) % 2 == 0, (r['at'], r['why'], line(r)))
    page.fill('#a-gsf', '1251'); page.click('#savetest'); page.wait_for_function("window.__am.last.atticSF===1251"); r = page.evaluate(GET); check('typed Google sq ft wins', line(r) == 1252, (r['why'], line(r)))
    _, r = run(40); check('Google size far off the outline: structure sq ft', r['ga'] > 0 and r['at'] == r['st'], (r['ga'], r['at'], r['why']))
    b.close()
print('page errors:', errs); raise SystemExit(0 if ok_all and not errs else 1)
