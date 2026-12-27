"""Structure LF from Google's building outline, matched to your on-site LF: with on-site Structure LF saved for 3+ such houses,
the next one's structure LF is scaled by the median on-site ÷ Magic Measure ratio of the other houses, only when that gets
closer. Uses the 7 real pairs from Devon's archive (Dec 19 2026). Google is faked; no key needed.
Run: python3 test/structure_lf.py   (needs playwright with Chromium/Chrome)"""
import json, math, os, statistics, tempfile
SRC = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'partial_building.py'), encoding='utf-8').read()
exec(SRC[:SRC.index('near = lambda')])  # the fake-Google harness: measure(), solar(), FOOT, CORNER, roof, shed, WALL_LF ...
from playwright.sync_api import sync_playwright

OUTLINE = dict(bi=CORNER, foot=FOOT, roofs=[roof, shed])  # walls from Google's building outline (306 ft)
ESTIMATED = dict(bi=solar((-6.5, -5), (6.5, 5), 130), foot=None, roofs=[[(-6.5, -5), (6.5, -5), (6.5, 5), (-6.5, 5)]])  # walls estimated
PAIRS = [(127.4, 140), (170.7, 164), (166.1, 136), (184.4, 166), (154.1, 142), (161.9, 144), (220.2, 202)]  # Magic Measure LF, on-site LF
def arch(rows, traced=False):
    H = [{'k': 'h%d' % i, 'label': '%d Test Ave, Town, NJ' % (i + 10), 'updated': 1, 'hand': a, 'final': {'wallLF': m, 'wallSF': 1200, 'wallSet': traced, 'wallFP': not traced, 'src': 'map', 'roofLF': m},
          'actual': {'structLF': a, 't': 1}, 'runs': []} for i, (m, a) in enumerate(rows)]
    f = tempfile.NamedTemporaryFile('w', suffix='.json', delete=False); json.dump({'app': 'magic-measure-archive', 'houses': H}, f); f.close(); return f.name
def run(house, rows, traced=False):
    page = b.new_context().new_page(); page.on('pageerror', lambda e: errs.append(str(e)))  # a clean archive each time
    measure(page, **house)
    if rows is not None:
        page.set_input_files('#archimp', arch(rows, traced)); page.wait_for_function("/added or updated/.test(document.getElementById('status').innerText)")
        page.evaluate("document.getElementById('go').click()"); page.wait_for_function("!document.getElementById('go').disabled", timeout=60000)
    return page.evaluate("(()=>{const a=window.__am.last;return {raw:a.wallLF,shown:a.wallLFg,k:a.lfK,lf:a.E.lf,cal:window.__am.LFCAL,fp:a.wallFP,graph:window.__am.graphText(),arch:document.getElementById('archacc').textContent}})()")
ok_all = True
def check(name, cond, info):
    global ok_all; ok_all &= bool(cond); print('PASS' if cond else 'FAIL', name, '|', info)
with sync_playwright() as p:
    chrome = '/usr/bin/google-chrome'; b = p.chromium.launch(args=['--no-sandbox'], executable_path=chrome if os.path.exists(chrome) else None); errs = []
    r = run(OUTLINE, PAIRS[:2])
    check('2 houses: LF left as measured', r['fp'] and r['k'] == 1 and abs(r['shown'] - r['raw']) < 0.1, {k: r[k] for k in ('raw', 'shown', 'k')})
    r = run(OUTLINE, PAIRS); want = statistics.median(a / m for m, a in PAIRS); c = r['cal']
    check("Devon's 7 houses: ratio = their median", abs(r['k'] - want) < 0.002 and abs(r['shown'] - r['raw'] * want) < 0.5, {'k': round(r['k'], 4), 'want': round(want, 4), 'raw': round(r['raw'], 1), 'shown': round(r['shown'], 1)})
    check("Devon's 7 houses: closer to on-site LF", c['on'] and abs(c['before'] - 10.9) < 0.1 and abs(c['after'] - 6.1) < 0.1, {'before %': round(c['before'], 1), 'after %': round(c['after'], 1)})
    check('± is the measured miss', abs(r['lf'] - max(2, c['after'])) < 0.01, round(r['lf'], 2))
    line = next(l for l in r['graph'].split('\n') if l.startswith('Structure ('))
    check('copy text carries the matched LF', 'matched to your on-site LF' in line and str(2 * math.ceil((r['raw'] * want * (1 - r['lf'] / 100) - .05) / 2)) in line.replace(',', ''), line)
    check('archive card shows before and after', '10.9% off on average, now 6.1%' in r['arch'], '')
    r = run(ESTIMATED, PAIRS)
    check('walls estimated inside the roof edge: not touched', not r['fp'] and r['k'] == 1, {'k': r['k']})
    r = run(OUTLINE, PAIRS, traced=True)
    check('houses with traced walls do not count', r['k'] == 1 and r['cal'] is None, {'k': r['k'], 'cal': r['cal']})
    b.close()
print('page errors:', errs); raise SystemExit(0 if ok_all and not errs else 1)
