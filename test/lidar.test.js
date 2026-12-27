// The lidar measurement on made-up survey points with known sizes. No network. Run: node test/lidar.test.js
const fs = require('fs'), assert = require('assert'), vm = require('vm');
vm.runInThisContext(fs.readFileSync(__dirname + '/../lidar.js', 'utf8')); const M = globalThis.MMLidar;
const FT = 3.28084, near = (a, b, pct, what) => assert.ok(Math.abs(a / b - 1) * 100 <= pct, what + ': got ' + a.toFixed(1) + ', wanted ' + b.toFixed(1) + ' within ' + pct + '%');
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const turn = (P, d) => { const c = Math.cos(d * Math.PI / 180), s = Math.sin(d * Math.PI / 180); return P.map(([x, y]) => [x * c - y * s, x * s + y * c]) };
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
// A survey of a flat yard: 3.5 pulses per sq m, each a little off. things: [{ in: polygon, z: (x, y) => height, tree }], the last one that covers a spot wins.
function survey(things, deg = 0, half = 28, dens = 3.5) {
  const P = [], n = Math.round(4 * half * half * dens), c = Math.cos(-deg * Math.PI / 180), s = Math.sin(-deg * Math.PI / 180);
  for (let i = 0; i < n; i++) { const x = (rnd() * 2 - 1) * half, y = (rnd() * 2 - 1) * half, u = x * c - y * s, v = x * s + y * c, e = (rnd() - .5) * .06; let t = null; for (const q of things) if (M.inPoly([u, v], q.in)) t = q;
    if (!t) P.push([x, y, 100 + e, 1, 1, 1]); else if (t.tree) { P.push([x, y, 100 + t.z(u, v) * (.5 + rnd() * .5), 0, 1, 0]); if (rnd() < .3) P.push([x, y, 100 + e, 1, 0, 1]) } else P.push([x, y, 100 + t.z(u, v) + e, 0, 1, 1]) }
  return P;
}
const gable = (y0, y1, eave = 5, rise = .5) => (x, y) => eave + rise * ((y1 - y0) / 2 - Math.abs(y - (y0 + y1) / 2));
const box = rect(-7, -4.5, 7, 4.5), house = { in: box, z: gable(-4.5, 4.5) };

for (const deg of [0, 17, 41]) { // 14 x 9 m, pitch 26.6 degrees, turned
  const r = M.measure(survey([house], deg), { hint: turn(box, deg) }); assert.ok(r.ok, r.why); assert.strictEqual(M.refuse(r, turn(box, deg)), '');
  assert.strictEqual(r.poly.length, 4, 'a plain house has 4 sides'); near(M.perim(r.poly), 46, 3, 'roof edge, turned ' + deg); near(M.area(r.poly), 126, 5, 'roof area, turned ' + deg); near(r.pitch, 26.57, 6, 'pitch'); near(r.slope, 1.118, 2, 'slope');
}
{ // an L
  const L = [[-8, -6], [8, -6], [8, 2], [0, 2], [0, 7], [-8, 7]], r = M.measure(survey([{ in: L, z: () => 4.5 }], 20), { hint: turn(L, 20) }); assert.ok(r.ok, r.why); assert.strictEqual(r.poly.length, 6, 'an L has 6 sides'); near(M.perim(r.poly), 58, 4, 'L roof edge');
}
{ // the size comes from the survey, never from the outline: an outline drawn a fifth too big changes nothing
  const P = survey([house]), a = M.measure(P, { hint: box }), b = M.measure(P, { hint: box.map(p => p.map(v => v * 1.2)) }); near(M.perim(b.poly), M.perim(a.poly), .5, 'a bigger outline');
}
{ // no outline: the roof at the pin
  const r = M.measure(survey([house]), {}); assert.ok(r.ok); near(M.perim(r.poly), 46, 3, 'pin only');
}
{ // a tree against one side is not roof, and is reported
  const r = M.measure(survey([house, { in: rect(7, -4, 12, 4), z: () => 9, tree: 1 }]), { hint: box }); assert.ok(r.ok, r.why); near(M.perim(r.poly), 46, 7, 'with a tree'); assert.ok(r.veg > .1, 'tree along the edge: ' + r.veg);
}
{ // a low deck behind a two-storey house is left out and reported
  const r = M.measure(survey([house, { in: rect(-3, 4.5, 3, 8), z: () => 2.7 }]), { hint: box }); assert.ok(r.ok, r.why); near(M.perim(r.poly), 46, 4, 'with a deck'); assert.ok(r.deck > 8, 'deck reported: ' + r.deck);
}
{ // attached to a neighbor: no number
  const r = M.measure(survey([{ in: rect(-7, -4.5, 21, 4.5), z: gable(-4.5, 4.5) }]), { hint: box }); assert.ok(!r.ok || /neighbor/.test(M.refuse(r, box)), 'attached neighbor must be refused');
}
{ // an empty lot, and a house built after the flight: no number
  assert.ok(!M.measure(survey([]), { hint: box }).ok); const r = M.measure(survey([{ in: rect(-7, -4.5, -1, 4.5), z: () => 4 }]), { hint: rect(-7, -4.5, 9, 4.5) }); assert.ok(!r.ok || M.refuse(r, rect(-7, -4.5, 9, 4.5)), 'most of the building is missing from the survey');
}
(async () => { // house(): newest survey first, an older one only if the newest can't, nothing if none covers the spot
  const at = { lat: 40.8, lng: -74.5 }, R = 6378137 * Math.PI / 180, hint = box.map(([x, y]) => ({ lat: at.lat + (y + M.SHIFT[1]) / R, lng: at.lng + (x + M.SHIFT[0]) / R / Math.cos(at.lat * Math.PI / 180) }));
  const good = survey([house]), empty = survey([]), asked = [];
  M.points = async s => { asked.push(s.id); return { P: good, day: '2017-04-10' } }; let r = await M.house(at.lat, at.lng, hint); assert.ok(r.ok, r.why); assert.strictEqual(r.day, '2017-04-10'); assert.deepStrictEqual(asked, [M.SURVEYS[0].id]);
  const back = r.poly.map(p => [(p.lng - at.lng) * R * Math.cos(at.lat * Math.PI / 180) * FT, (p.lat - at.lat) * R * FT]); near(M.perim(back), 46 * FT, 3, 'in feet, from latitude and longitude');
  M.points = async s => s === M.SURVEYS[0] ? { P: [], day: '' } : { P: good, day: '2014-03-27' }; r = await M.house(at.lat, at.lng, hint); assert.ok(r.ok); assert.strictEqual(r.sid, M.SURVEYS[1].id);
  M.points = async () => ({ P: [], day: '' }); r = await M.house(at.lat, at.lng, hint); assert.ok(!r.ok && !r.poly && /no lidar survey/.test(r.why), r.why);
  M.points = async () => ({ P: empty, day: '2014-03-27' }); r = await M.house(at.lat, at.lng, hint); assert.ok(!r.ok && !r.poly && r.day === '2014-03-27', 'refused, with the survey date');
  M.points = async () => { throw new Error('Lidar survey: network error. Check your connection.') }; await assert.rejects(M.house(at.lat, at.lng, hint), /network error/);
  console.log('lidar tests passed');
})().catch(e => { console.error(e); process.exit(1) });
