"""A list where the free lookup is busy for one house (Dec 28 2026): that house is measured after Continue, none is left out or measured twice.
Made-up houses only. Run: python3 test/list_busy.py"""
import sys
from harness import *
from playwright.sync_api import sync_playwright
bad = []
def ok(name, c, info=''): print('PASS' if c else 'FAIL', name, '|', str(info)[:600] if not c else ''); c or bad.append(name)
PACK = "async(list)=>{const u8=new Uint8Array(await new Response(new Blob([new TextEncoder().encode(list.join('\\n'))]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());let s='';u8.forEach(b=>s+=String.fromCharCode(b));return btoa(s).replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,'')}"
# '11 Oak St' answers "busy" until BUSY is 0. The other answers take a moment, so the three workers overlap. Waits before a retry are skipped.
SLOW = """(()=>{const st=window.setTimeout;window.setTimeout=(f,t,...a)=>st(f,t===15000||t===30000?5:t,...a);window.BUSY=1;window.SEEN=[];const F=window.fetch;
window.fetch=async(u,o)=>{if(!String(u).includes('geo.nj.gov'))return F(u,o);const a=String(o.body.get('SingleLine'));if(window.BUSY&&a.startsWith('11 '))return new Response('busy',{status:503});window.SEEN.push(a);await new Promise(r=>st(r,60));return F(u,o)}})()"""
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox']); g = b.new_context(viewport={'width': 390, 'height': 844}, accept_downloads=True).new_page(); errs = []; g.on('pageerror', lambda e: errs.append(str(e))); fake(g, **HOUSE); g.goto(BASE)
    L = ['%d Oak St, Dover, NJ 07801' % i for i in range(10, 22)]; s = g.evaluate(PACK, L); g.add_init_script(SLOW); g.goto('about:blank'); g.goto(BASE + '#pre=' + s + '&p=1/1&id=t1')
    def go(): g.click('#bgo'); g.wait_for_timeout(100); g.wait_for_function('!__am.BATCH.running', timeout=40000)
    g.wait_for_selector('#bgo'); go(); ok('it stops and says so', 'busy' in g.inner_text('#batchbox') and g.locator('#bgo').count() == 1, g.inner_text('#batchbox')[-420:]); g.evaluate('window.BUSY=0'); go()
    f = g.evaluate('__am.preFile()'); got = [q['a'] for q in f['items']]; ok('every house is in the file', sorted(got) == sorted(L), [x for x in L if x not in got]); seen = g.evaluate('SEEN'); ok('none is measured twice', len(seen) == len(set(seen)) == len(L), seen)
    ok('the count is right', g.evaluate('[__am.BATCH.done,__am.BATCH.ok]') == [12, 12], g.evaluate('[__am.BATCH.done,__am.BATCH.ok]')); ok('no page errors', not errs, errs); b.close()
print('ALL PASS' if not bad else 'FAILED: ' + ', '.join(bad)); sys.exit(1 if bad else 0)
