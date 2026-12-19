"""Structure sq ft matched to Google: with Google sq ft saved for 3+ houses, the next house's sq ft is scaled by the median
Google ÷ Magic Measure ratio of the other houses, and only when that gets closer to Google. Google is faked; no key needed.
Run: python3 test/google_sqft.py   (needs playwright with Chromium/Chrome)"""
import json, os, re, statistics, tempfile
SRC = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'partial_building.py'), encoding='utf-8').read()
exec(SRC[:SRC.index('near = lambda')])  # the fake-Google harness: measure(), solar(), BASE ...
from playwright.sync_api import sync_playwright

HOUSE = dict(bi=solar((-6.5, -5), (6.5, 5), 130), foot=None, roofs=[[(-6.5, -5), (6.5, -5), (6.5, 5), (-6.5, 5)]])  # walls from the overhang estimate
def arch(rows):  # rows: (raw MM sq ft, Google sq ft)
    H = [{'k': 'h%d' % i, 'label': '%d Test Ave, Town, NJ' % (i + 10), 'updated': 1, 'final': {'wallSF': raw, 'wallLF': 150, 'wallSet': False, 'wallFP': False, 'src': 'map'},
          'actual': {'googleSF': g, 't': 1}, 'runs': []} for i, (raw, g) in enumerate(rows)]
    f = tempfile.NamedTemporaryFile('w', suffix='.json', delete=False); json.dump({'app': 'magic-measure-archive', 'houses': H}, f); f.close(); return f.name
def load(page, rows):
    page.set_input_files('#archimp', arch(rows)); page.wait_for_function("/added or updated/.test(document.getElementById('status').innerText)")
def run(page, rows):
    page = b.new_context().new_page(); page.on('pageerror', lambda e: errs.append(str(e)))  # a clean archive each time
    r = measure(page, **HOUSE)
    if rows is not None:
        load(page, rows); page.evaluate("document.getElementById('go').click()"); page.wait_for_function("!document.getElementById('go').disabled", timeout=60000)
    return page.evaluate("(()=>{const a=window.__am.last,c=window.__am.SFCAL;return {raw:a.wallSF,shown:a.wallSFg,k:a.sfK,sf:a.E.sf,cal:c,notes:document.getElementById('out').innerText}})()")

ok_all = True
def check(name, cond, info):
    global ok_all; ok_all &= bool(cond); print('PASS' if cond else 'FAIL', name, '|', info)
with sync_playwright() as p:
    chrome = '/usr/bin/google-chrome'; b = p.chromium.launch(args=['--no-sandbox'], executable_path=chrome if os.path.exists(chrome) else None)
    page = b.new_page(); errs = []; page.on('pageerror', lambda e: errs.append(str(e)))
    # 1. fewer than 3 houses: nothing changes
    r = run(page, [(1300, 1450), (1500, 1660)])
    check('2 houses: sq ft left as measured', r['k'] == 1 and abs(r['shown'] - r['raw']) < 1, {k: r[k] for k in ('raw', 'shown', 'k')})
    # 2. Google steadily ~12% higher: learned and applied, and the miss on a new house drops by far more than half
    rows = [(1300, 1450), (1500, 1690), (1100, 1228), (1800, 2010), (1250, 1405)]
    r = run(page, rows); ratios = [g / m for m, g in rows]; want = statistics.median(ratios)
    c = r['cal']; check('steady 12%: ratio = median of the houses', abs(r['k'] - want) < 0.002 and abs(r['shown'] - r['raw'] * want) < 1, {'k': round(r['k'], 4), 'want': round(want, 4), 'raw': round(r['raw']), 'shown': round(r['shown'])})
    check('steady 12%: at least 50% closer to Google', c['on'] and c['after'] <= c['before'] * 0.5, {'before %': round(c['before'], 2), 'after %': round(c['after'], 2)})
    check('steady 12%: ± is the measured miss', abs(r['sf'] - max(3, c['after'])) < 0.01, round(r['sf'], 2))
    check('steady 12%: copy text says matched to Google', 'matched to Google' in r['notes'], '')
    # 3. no steady pattern: not applied
    r = run(page, [(1300, 1170), (1500, 1650), (1100, 1100), (1800, 1620), (1250, 1380), (1400, 1400)])
    check('scattered: left as measured', r['k'] == 1 and not r['cal']['on'], {'before': round(r['cal']['before'], 1), 'after': round(r['cal']['after'], 1)})
    b.close()
print('page errors:', errs); raise SystemExit(0 if ok_all and not errs else 1)
