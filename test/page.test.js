// The whole page from address to numbers, with a made-up lidar survey and Google faked. No key or network.
// Run: node test/page.test.js   (needs jsdom: npm install --no-save jsdom)
const fs = require('fs'), assert = require('assert'), path = require('path'), { JSDOM, VirtualConsole } = require('jsdom');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const LAT = 40.8, LNG = -74.5, FT = 3.28084, KX = 111320 * Math.cos(LAT * Math.PI / 180), wait = ms => new Promise(r => setTimeout(r, ms)), num = s => +String(s).replace(/,/g, ''), low = (v, pct) => 2 * Math.ceil((v * (1 - pct / 100) - .05) / 2);
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const box = [[-7, -4.5], [7, -4.5], [7, 4.5], [-7, 4.5]], ROOF_LF = 46 * FT; // a 14 x 9 m roof
function survey(P0) { const P = []; for (let i = 0; i < 11000; i++) { const x = (rnd() * 2 - 1) * 28, y = (rnd() * 2 - 1) * 28, e = (rnd() - .5) * .06, on = P0 && Math.abs(x) < 7 && Math.abs(y) < 4.5; P.push([x, y, on ? 105 + .5 * (4.5 - Math.abs(y)) + e : 100 + e, on ? 0 : 1, 1, 1]) } return P }
const HOUSE = survey(true), EMPTY = survey(false);
// a pretend IndexedDB, only what the page uses
function fakeIDB() { const D = {}, later = f => setTimeout(f, 0);
  const store = n => { const m = D[n] = D[n] || new Map(), q = v => { const r = { result: v }; later(() => r.onsuccess && r.onsuccess({ target: r })); return r };
    return { get: k => q(m.has(k) ? structuredClone(m.get(k)) : undefined), put: v => { m.set(v.k, structuredClone(v)); return q() }, delete: k => { m.delete(k); return q() }, clear: () => { m.clear(); return q() }, getAll: () => q([...m.values()].map(v => structuredClone(v))), getAllKeys: () => q([...m.keys()]), openCursor: () => q(null) } };
  return { D, open: () => { const r = { result: { objectStoreNames: { contains: () => true }, transaction: () => { const t = { objectStore: store }; setTimeout(() => t.oncomplete && t.oncomplete(), 3); return t } } }; later(() => r.onsuccess()); return r } } }
const MAPS = `(()=>{class LL{constructor(a,b){this.a=a;this.b=b}lat(){return this.a}lng(){return this.b}}
class Arr{constructor(v){this.v=v;this.h={}}getArray(){return this.v.slice()}getLength(){return this.v.length}addListener(k,f){this.h[k]=f}setAt(i,p){this.v[i]=p;this.h.set_at&&this.h.set_at(i)}removeAt(i){this.v.splice(i,1);this.h.remove_at&&this.h.remove_at(i)}}
class Shape{constructor(o){this.p=new Arr(o.paths||o.path||[])}getPath(){return this.p}setPath(v){this.p=new Arr(v)}setMap(){}setEditable(){}setOptions(){}addListener(){}}
class Bounds{extend(){}}class M{addListener(){}fitBounds(){}setMapTypeId(){}getZoom(){return 20}setZoom(){}}
const d=(a,b)=>Math.hypot((a.lng()-b.lng())*111320*Math.cos(a.lat()*Math.PI/180),(a.lat()-b.lat())*111320);
window.google={maps:{LatLng:LL,LatLngBounds:Bounds,Map:M,Polygon:Shape,Polyline:Shape,event:{trigger(){}},OverlayView:class{setMap(m){this._m=m;if(m){this.onAdd();this.draw()}else this.onRemove()}getMap(){return this._m}getPanes(){return{overlayLayer:document.getElementById('gmap')}}getProjection(){return{fromLatLngToDivPixel:p=>({x:(p.lng()+74.5)*4e6,y:-(p.lat()-40.8)*4e6})}}},
geometry:{spherical:{computeDistanceBetween:d,computeLength:a=>a.slice(1).reduce((t,p,i)=>t+d(a[i],p),0),computeArea:a=>{const k=111320*Math.cos(a[0].lat()*Math.PI/180);return Math.abs(a.reduce((t,p,i)=>{const q=a[(i+1)%a.length];return t+(p.lng()-a[0].lng())*k*(q.lat()-a[0].lat())*111320-(q.lng()-a[0].lng())*k*(p.lat()-a[0].lat())*111320},0)/2)}}}}}})()`;
async function open(o = {}) {
  const calls = [], errs = [], vc = new VirtualConsole(); vc.on('jsdomError', e => errs.push(e.detail || e)); const idb = o.idb || fakeIDB();
  const dom = new JSDOM(read('index.html').replace(/<script src=[^>]*><\/script>/g, ''), { url: 'https://example.test/' + (o.hash || ''), runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: vc }), w = dom.window;
  Object.assign(w, { indexedDB: idb, Response, Blob, TextDecoder, TextEncoder, structuredClone, DecompressionStream, CompressionStream, AbortController }); w.localStorage.setItem('am-key', 'test'); for (const k in o.store || {}) w.localStorage.setItem(k, o.store[k]);
  const ctx = new Proxy({}, { get: (t, k) => k in t ? t[k] : k === 'measureText' ? s => ({ width: s.length * 7 }) : k === 'createImageData' ? (W, H) => ({ data: new Uint8ClampedArray(W * H * 4) }) : () => {}, set: (t, k, v) => (t[k] = v, true) });
  w.HTMLCanvasElement.prototype.getContext = () => ctx; w.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/jpeg;base64,AAAA';
  w.navigator.clipboard = { writeText: async t => { w.__copied = t } }; let file = null; w.URL.createObjectURL = b => (file = b, 'blob:x'); w.URL.revokeObjectURL = () => {}; w.HTMLAnchorElement.prototype.click = () => {};
  const ring = box.concat([box[0]]).map(([x, y]) => [LNG + x / KX, LAT + y / 111320]), bld = a => ({ location: { latitude: LAT, longitude: LNG }, formattedAddress: a, structureType: 'BUILDING', displayPolygon: { type: 'Polygon', coordinates: [ring] } }), js = (v, st = 200) => new Response(JSON.stringify(v), { status: st });
  w.fetch = async (u, q = {}) => { calls.push(String(u)); if (/maps\/api\/geocode/.test(u)) return js({ status: 'OK', results: [{ geometry: { location: { lat: LAT, lng: LNG } }, formatted_address: '1 Sample Rd, Anytown, NJ' }] });
    if (/geocode\/destinations/.test(u)) return js({ destinations: [{ primary: bld((JSON.parse(q.body).addressQuery || {}).addressQuery || 'x') }] });
    if (/dataLayers/.test(u)) return o.photo === false ? js({}, 404) : js({ rgbUrl: 'https://solar.googleapis.com/fake', maskUrl: 'https://solar.googleapis.com/mask', dsmUrl: 'https://solar.googleapis.com/dsm' }); if (/\/fake/.test(u)) return new Response('x'); throw new Error('unexpected call: ' + u) };
  w.GeoTIFF = { fromArrayBuffer: async () => ({ getImage: async () => { const n = 400, A = new Uint8Array(n * n).fill(90); return { getWidth: () => n, getHeight: () => n, readRasters: async () => [A, A, A], getResolution: () => [.1, -.1], getOrigin: () => null } } }) };
  if (o.maps !== false) w.eval(MAPS); else { const ap = w.document.head.appendChild.bind(w.document.head); w.document.head.appendChild = e => { if (e.tagName === 'SCRIPT') { setTimeout(() => e.onerror && e.onerror(), 0); return e } return ap(e) } }
  w.eval(read('lidar.js')); w.MMLidar.points = o.points || (async () => ({ P: HOUSE, day: o.day || '2017-04-10' })); w.eval(read('app.js'));
  const $ = id => w.document.getElementById(id), text = id => $(id).textContent.replace(/\s+/g, ' ');
  const measure = async (a = '1 Sample Rd') => { $('addr').value = a; await w.__am.run(); return w.__am.last }, copy = async id => { $(id).click(); await wait(20); return w.__copied };
  await wait(30); return { w, $, text, measure, copy, calls, errs, idb, file: async () => JSON.parse(await file.text()) };
}
const tests = {
  async 'every number is the low, even end of the lidar measurement'() {
    const p = await open(), r = await p.measure(); assert.ok(r, p.text('status')); assert.ok(Math.abs(r.roofLF / ROOF_LF - 1) < .03, r.roofLF); assert.ok(Math.abs(r.gutLF - r.roofLF) < .01, 'every roof edge is gutter to start with');
    assert.ok(Math.abs(r.wallLF - (r.roofLF - 10)) < .5, 'walls 1.25 ft inside'); assert.strictEqual(r.atticSF, r.wallSF); assert.ok(Math.abs(r.pitch - 26.6) < 2, r.pitch);
    const want = [low(r.gutLF, r.E.gut), low(r.wallLF, r.E.lf), low(r.wallSF, r.E.sf)], kpi = [...p.w.document.querySelectorAll('.kpis b')].map(b => num(b.textContent)); assert.deepStrictEqual(kpi, want); assert.ok(want[0] < r.gutLF);
    const t = await p.copy('copy'), got = k => num(new RegExp('\\n' + k + '[^:\\n]*: ([\\d,]+)').exec(t)[1]);
    assert.deepStrictEqual([got('Gutters'), got('Structure \\('), got('Structure sq ft'), got('Attic sq ft'), got('Sloped roof surface')], [...want, want[2], low(r.slopeSF, r.E.sf)]);
    assert.ok(/low end of the likely range/.test(t) && /Confidence: \d+\/100/.test(t) && /Source: Magic Measure \(.*flown Apr 10, 2017\)/.test(t), t); for (const n of t.match(/[\d,]+(?= (?:LF|sq ft))/g)) assert.strictEqual(num(n) % 2, 0, n);
    assert.ok(/flown Apr 10, 2017/.test(p.text('out')), 'the survey date is on the card'); assert.ok(!/Google|Solar/.test(t), 'no Google source in the notes');
    assert.ok(!p.calls.some(u => /buildingInsights|\/mask|\/dsm/.test(u)), 'no Google measurement is asked for: ' + p.calls.join());
  },
  async 'where lidar has no answer there is no number, whatever Google has'() {
    for (const [points, say] of [[async () => ({ P: [], day: '' }), /no lidar survey/], [async () => ({ P: EMPTY, day: '2014-03-27' }), /flown Mar 27, 2014/]]) {
      const p = await open({ points }), r = await p.measure(); assert.strictEqual(r, null); assert.ok(say.test(p.text('out')) && /Measure it by hand/.test(p.text('out')), p.text('out')); assert.strictEqual(p.w.document.querySelectorAll('.kpis').length, 0); assert.ok(p.$('cvwrap').hidden); assert.ok(!/\d+ (LF|sq ft)/.test(p.text('out')));
      assert.ok(!p.calls.some(u => /solar/.test(u)), 'no photo call for a house without a number'); await wait(900); assert.ok(!p.idb.D.houses || !p.idb.D.houses.size, 'nothing saved') }
    const p = await open(); await p.measure(); p.w.MMLidar.points = async () => ({ P: EMPTY, day: '2014-03-27' }); assert.strictEqual(await p.measure(), null, 'the house before it must not stay on screen');
    p.w.MMLidar.points = async () => { throw new Error('Lidar survey: network error. Check your connection.') }; assert.strictEqual(await p.measure(), null); assert.ok(/network error/.test(p.text('status')));
  },
  async 'copy for the graph: shape, confidence and picture; no photo, no map: numbers all the same'() {
    const p = await open(); await p.measure(); const t = await p.copy('copygraph'), s = JSON.parse(/MM-SHAPE (.*)/.exec(t)[1]); assert.ok(t.indexOf('MM-PHOTO') > 0 && t.indexOf('MM-PHOTO') < t.indexOf('MM-SHAPE')); assert.strictEqual(s.roof.length, 4); assert.strictEqual(s.gut.length, 4); assert.strictEqual(s.walls, 'est'); assert.ok(s.conf.score > 0);
    assert.ok(Math.abs(p.w.__am.perim(s.roof) / ROOF_LF - 1) < .03); assert.ok(!/MM-PHOTO/.test(await p.copy('copy')));
    const q = await open({ photo: false, maps: false }), r = await q.measure(); assert.ok(Math.abs(r.roofLF / ROOF_LF - 1) < .03); assert.strictEqual(r.src, 'photo'); const u = await q.copy('copygraph'); assert.ok(!/MM-PHOTO/.test(u) && /MM-SHAPE/.test(u)); assert.ok(/no roof photo came back/.test(q.text('lines')));
  },
  async 'live map: lengths on the sides, an edge without gutter, a moved corner, traced walls'() {
    const p = await open(); await p.measure(); const am = p.w.__am, G = am.G, L = () => [...p.w.document.querySelectorAll('.mmlab span')].map(s => [s.className, parseInt(s.textContent)]); assert.deepStrictEqual(L().filter(x => x[0] === 'g').map(x => x[1]).sort((a, b) => a - b), [30, 30, 46, 46]); assert.strictEqual(L().filter(x => x[0] === 'w').length, 4);
    const before = am.last.gutLF; G.gut[0] = false; p.$('a-st').onchange(); assert.strictEqual(am.last.noGut, 1); assert.ok(am.last.gutLF < before - 20 && Math.abs(am.last.roofLF - before) < .1);
    const a = G.roof.getPath(), q = a.getArray()[1]; a.setAt(1, new p.w.google.maps.LatLng(q.lat() + 3e-5, q.lng() + 3e-5)); assert.ok(am.last.edited); assert.ok(!am.last.wallSet);
    const b = G.wall.getPath(), v = b.getArray()[1]; b.setAt(1, new p.w.google.maps.LatLng(v.lat() + 1e-5, v.lng())); assert.ok(am.last.wallSet); assert.ok(/Structure \(traced on map\)/.test(await p.copy('copy')));
  },
  async 'archive: a fixed house comes back as you left it; an outline from before lidar does not, and is kept'() {
    const p = await open(); await p.measure(); p.w.__am.G.gut[0] = false; p.$('a-st').onchange(); await wait(900); const h = [...p.idb.D.houses.values()][0]; assert.strictEqual(h.final.lid, 1); assert.strictEqual(h.final.day, '2017-04-10'); assert.ok(Math.abs(h.final.gutLF - p.w.__am.last.gutLF) < .1, 'the archive keeps the measurement itself');
    let r = await p.measure(); assert.strictEqual(r.noGut, 1); assert.ok(/Opened from your archive/.test(p.text('status')));
    await wait(900); const idb = fakeIDB(), old = structuredClone([...p.idb.D.houses.values()][0]); old.shape.edited = true; old.shape.roof = old.shape.roof.map(([a, b]) => [LAT + (a - LAT) * 2, LNG + (b - LNG) * 2]); delete old.shape.lid; delete old.final.lid; delete old.auto.lid; idb.D.houses = new Map([[old.k, old]]);
    const q = await open({ idb }); r = await q.measure(); assert.ok(Math.abs(r.roofLF / ROOF_LF - 1) < .03, 'measured by lidar again: ' + r.roofLF); assert.strictEqual(r.noGut, 0); await wait(900); const n = [...idb.D.houses.values()][0]; assert.strictEqual(n.final.lid, 1); assert.strictEqual(n.auto.lid, 1); assert.deepStrictEqual(n.preLidar.shape.roof, old.shape.roof);
  },
  async 'calibration learns only from houses measured by lidar'() {
    const t = (lid, i) => ({ label: 'House ' + i, lid, hand: 140, roof: 156, wall: 146, sf: 1200 }), store = n => ({ 'am-tests': JSON.stringify([1, 2, 3].map(i => t(n, i))) }), key = /const TESTK = '([^']+)'|TESTK = '([^']+)'/.exec(read('app.js')).slice(1).find(Boolean);
    let p = await open({ store: { [key]: store(0)['am-tests'] } }); assert.strictEqual(p.w.__am.CAL, null); assert.strictEqual(p.w.__am.OVER, 1.25);
    p = await open({ store: { [key]: store(1)['am-tests'] } }); assert.strictEqual(p.w.__am.CAL.n, 3); assert.strictEqual(p.w.__am.OVER, 2);
  },
  async 'the Prospector\'s list: lidar numbers or a reason, nothing old, one Google lookup a house'() {
    const list = ['1 Oak St, Wayne, NJ 07470', '2 Oak St, Wayne, NJ 07470', '3 Oak St, Wayne, NJ 07470'], z = Buffer.from(await new Response(new Blob([list.join('\n')]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()).toString('base64url');
    const old = { '1 oak st wayne nj 07470': { ok: 1, t: Date.now(), r: { label: 'x', src: 'outline', ph: 1, wall: 999, sf: 999, roof: 999, lo: 1, conf: { score: 90 } } } };
    let n = 0; const p = await open({ hash: '#pre=' + z + '&p=1/1&id=t1&photo=1', store: { 'am-pre': JSON.stringify(old) }, points: async () => (++n, { P: n > 1 && n < 4 ? EMPTY : HOUSE, day: '2017-04-10' }) }); await wait(60);
    assert.strictEqual(p.w.location.hash, ''); assert.ok(/Pre-estimate 3 addresses/.test(p.text('batchbox')) && /Use Wi-Fi/.test(p.text('batchbox')), p.text('batchbox')); assert.ok(!/already done/.test(p.text('batchbox')), 'a Google-based result does not count as done');
    p.$('bgo').click(); for (let i = 0; i < 100 && p.w.__am.BATCH.running; i++) await wait(100); await wait(50); const f = await p.file(), ok = f.items.filter(x => !x.err), bad = f.items.filter(x => x.err);
    assert.strictEqual(f.type, 'magic-measure-pre'); assert.strictEqual(f.items.length, 3); assert.ok(ok.length >= 1 && bad.length >= 1, JSON.stringify(f.items)); for (const x of ok) { assert.strictEqual(x.src, 'lidar'); assert.strictEqual(x.lid, 1); assert.strictEqual(x.day, '2017-04-10'); assert.strictEqual(x.ph, 1); assert.strictEqual(x.gut, x.roof); assert.ok(x.wall % 2 === 0 && x.wall < 146 && x.wall > 120, x.wall); assert.ok(x.lo) }
    for (const x of bad) { assert.ok(/Lidar can't measure this house.*flown Apr 10, 2017.*by hand/.test(x.err), x.err); assert.ok(!('wall' in x) && !('sf' in x)) }
    assert.strictEqual(p.calls.length, 3, p.calls.join()); assert.ok(p.calls.every(u => /geocode\/destinations/.test(u)));
  },
  async 'the list pauses when the survey does not answer, instead of marking houses as not measurable'() {
    const z = Buffer.from(await new Response(new Blob(['1 Oak St, Wayne']).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()).toString('base64url'), p = await open({ hash: '#pre=' + z + '&p=1/1&id=t2', points: async () => { throw new Error('Lidar survey failed (503)') } }); await wait(60); const st = p.w.setTimeout; p.w.setTimeout = (f, ms) => st(f, Math.min(ms, 5));
    p.$('bgo').click(); for (let i = 0; i < 100 && p.w.__am.BATCH.running; i++) await wait(50); assert.ok(/The lidar survey isn't answering/.test(p.text('batchbox')), p.text('batchbox')); assert.ok(/0 of 1/.test(p.text('batchbox')) && p.$('bgo'));
  },
};
(async () => { let bad = 0; for (const k in tests) { try { await tests[k](); console.log('PASS', k) } catch (e) { bad++; console.log('FAIL', k, '\n  ', String(e.stack || e).split('\n').slice(0, 6).join('\n   ')) } } process.exit(bad ? 1 : 0) })();
