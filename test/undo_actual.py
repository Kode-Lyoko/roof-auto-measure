"""A wrong Structure LF on the On-site numbers card can be taken back: clear the field and save, and it is gone from the archive and the
test list, so Magic Measure stops learning from it. What you did not clear stays. Lidar and Google are faked; no key needed.
Run: python3 test/undo_actual.py   (needs playwright with Chromium/Chrome)"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from harness import *
from playwright.sync_api import sync_playwright

DB = "new Promise(ok=>{const q=indexedDB.open('magic-measure',1);q.onsuccess=()=>{const g=q.result.transaction('houses').objectStore('houses').getAll();g.onsuccess=()=>{const h=g.result[0]||{},a=h.actual||{};ok({hand:h.hand||null,lf:a.structLF||null,attic:a.atticSF||null,tests:JSON.parse(localStorage.getItem('am-tests')||'[]').map(t=>t.hand),field:document.getElementById('hand').value})}}})"
ok_all = True
def check(name, got, want):
    global ok_all; good = got == want; ok_all &= good; print('PASS' if good else 'FAIL', name, '|', got, '' if good else 'expected %s' % want)
def save(page, **f):
    for k, v in f.items(): page.fill('#' + k.replace('_', '-'), v)
    page.click('#savetest'); page.wait_for_timeout(500); return page.evaluate(DB)
with sync_playwright() as p:
    chrome = '/usr/bin/google-chrome'; b = p.chromium.launch(args=['--no-sandbox'], executable_path=chrome if os.path.exists(chrome) else None); errs = []
    page = b.new_context().new_page(); page.on('pageerror', lambda e: errs.append(str(e))); measure(page, roofs=[roof, shed]); page.wait_for_timeout(1200)
    page.evaluate("document.querySelectorAll('details').forEach(d=>d.open=true)")
    check('a typed Structure LF is saved', save(page, hand='999', a_attic='900'), {'hand': 999, 'lf': 999, 'attic': 900, 'tests': [999], 'field': '999'})
    check('clearing it takes it back, the attic number stays', save(page, hand=''), {'hand': None, 'lf': None, 'attic': 900, 'tests': [], 'field': ''})
    save(page, hand='999', a_attic='')
    check('so does clearing the only number on the card', save(page, hand=''), {'hand': None, 'lf': None, 'attic': None, 'tests': [], 'field': ''})
    save(page, hand='150'); page.fill('#hand', ''); page.select_option('#a-found', 'crawl'); page.wait_for_timeout(300)
    check('a cleared field stays clear when you pick the foundation before saving', page.input_value('#hand'), '')
    save(page, hand='150'); page.evaluate("localStorage.removeItem('am-tests')"); page.evaluate("__am.report&&__am.report()")
    page.select_option('#a-st', '2'); page.wait_for_timeout(300)
    check('a number kept only in the archive still shows and is not lost', save(page, a_attic='800'), {'hand': 150, 'lf': 150, 'attic': 800, 'tests': [150], 'field': '150'})
    b.close()
print('page errors:', errs); raise SystemExit(0 if ok_all and not errs else 1)
