"""Copy for the graph carries a cut-out of the roof photo (MM-PHOTO) that sits exactly under the outline. Google is faked; no key needed.
Run: python3 test/graph_picture.py [file to save the copied text to]   (needs playwright with Chromium/Chrome)"""
import os, sys
SRC = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'side_labels.py'), encoding='utf-8').read()
__file__ = os.path.abspath(__file__)
exec(SRC[SRC.index('import os'):SRC.index('with sync_playwright')])
# how much of the bright roof in the picture and the inside of the outline cover each other (1 = the same shape in the same place)
MATCH = """async t=>{const j=k=>{const i=t.indexOf(k+' ');return i<0?null:JSON.parse(t.slice(i+k.length+1).split('\\n')[0])},p=j('MM-PHOTO'),s=j('MM-SHAPE');if(!p)return{pic:false,shape:!!s};
const im=new Image();im.src=p.src;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const x=c.getContext('2d');x.drawImage(im,0,0);const a=x.getImageData(0,0,c.width,c.height).data;
x.fillStyle='#000';x.fillRect(0,0,c.width,c.height);x.fillStyle='#fff';x.beginPath();s.roof.forEach(q=>x.lineTo((q[0]-p.x)/p.w*c.width,(q[1]-p.y)/p.h*c.height));x.fill();const b=x.getImageData(0,0,c.width,c.height).data;
let both=0,any=0;for(let i=0;i<a.length;i+=4){const A=a[i]>115,B=b[i]>127;both+=A&&B;any+=A||B}
return{pic:true,shape:!!s,cover:both/any,size:p.src.length,w:p.w,h:p.h,ew:Math.max(...s.roof.map(q=>q[0]))-Math.min(...s.roof.map(q=>q[0])),px:c.width/p.w}}"""
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox']); errs = []
    def go(**k):
        page = b.new_context(viewport={'width': 390, 'height': 844}).new_page(); page.on('pageerror', lambda e: errs.append(str(e)))
        page.add_init_script("Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.__clip=t}}})"); measure(page, **{**HOUSE, **k}); return page
    def copy(page, btn): page.evaluate("window.__clip=''"); page.click(btn); page.wait_for_function("window.__clip"); return page.evaluate("window.__clip")
    page = go(); t = copy(page, '#copygraph'); r = page.evaluate(MATCH, t)
    check('live map: picture and outline cover each other', r['pic'] and r['cover'] > .95, r)
    check('small enough to paste, yard kept around the house', r['size'] <= 60000 and r['w'] > r['ew'] + 39, [r['size'], r['w']])
    check('the button says so', 'with the roof picture' in page.inner_text('#status'), page.inner_text('#status'))
    check('picture comes before the shape line', 0 < t.index('MM-PHOTO') < t.index('MM-SHAPE'), '')
    check('Copy for the notes has no picture', 'MM-PHOTO' not in copy(page, '#copy'), '')
    if len(sys.argv) > 1: open(sys.argv[1], 'w').write(t)
    r = page.evaluate(MATCH, copy(go(maps=False), '#copygraph')); check('photo view: picture and outline cover each other', r['pic'] and r['cover'] > .95, r)
    # an image on Google's own map grid, which is turned a little from true north: at() still puts every corner where the outline has it
    r = page.evaluate("""()=>{const S=__am.S,[E,N]=llToUtm(40.8,-74.5,18),n=S.res.rgb.w;S.res.rgb.geo={zone:18,ox:E-n/20,oy:N+n/20,rx:.1,ry:-.1,south:false};const sh=__am.shapeFt(),q=__am.G.roof.getPath().getArray();
      return Math.max(...q.map((c,i)=>{const f=sh.at(ll2px({lat:c.lat(),lng:c.lng()},S.res));return Math.hypot(f[0]-sh.roof[i][0],f[1]-sh.roof[i][1])}))}"""); check('image on the UTM grid lands within half an inch', r < .04, r)
    page = go(layers=False); r = page.evaluate(MATCH, copy(page, '#copygraph')); check('no roof image: numbers and outline still copied, no picture', r == {'pic': False, 'shape': True}, r)
    b.close()
print('page errors:', errs); raise SystemExit(0 if ok_all and not errs else 1)
