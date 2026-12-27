// Lidar Search: made-up houses with known sizes, sampled the way the survey planes do it (random points, trees, a neighbor, a sloping yard).
// Run: node test/lidar_core.test.js
const L = require('../lidar/core.js'), assert = require('assert');
const FT = 3.28084;
function rng(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
const gauss = r => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
// boxes: roof parts [x0, y0, x1, y1, eave height, pitch, ridge axis 'x' | 'y' | 'hip']
function scene({ boxes, turn = 0, dens = 4.5, seed = 1, trees = 0, neighbor = false, slope = 0, noise = 0.1 }) {
  const r = rng(seed), P = { x: [], y: [], z: [], cls: [], rn: [], nr: [] }, W = 40, c = Math.cos(turn), s = Math.sin(turn);
  const E = Math.max(...boxes.map(b => b[2])), all = boxes.concat(neighbor ? [[E + 3.5, -5, E + 13, 6, 5.5, 0.5, 'x']] : []);
  const top = (u, v) => { let b = 0; for (const [x0, y0, x1, y1, e, p, ax] of all) if (u >= x0 && u <= x1 && v >= y0 && v <= y1) { const dx = Math.min(u - x0, x1 - u), dy = Math.min(v - y0, y1 - v), d = ax === 'x' ? dy : ax === 'y' ? dx : Math.min(dx, dy); b = Math.max(b, e + d * p) } return b };
  const T = []; for (let i = 0; i < trees; i++) { const a = r() * 6.28, d = 8 + r() * 12; T.push([Math.cos(a) * d, Math.sin(a) * d, 2 + r() * 2.5, 6 + r() * 8]) }
  const put = (x, y, z, k, rn, nr) => { P.x.push(x + gauss(r) * noise); P.y.push(y + gauss(r) * noise); P.z.push(z + gauss(r) * 0.04 + 100); P.cls.push(k); P.rn.push(rn); P.nr.push(nr) };
  for (let i = 0; i < dens * 4 * W * W; i++) {
    const x = (r() * 2 - 1) * W, y = (r() * 2 - 1) * W, u = x * c + y * s, v = -x * s + y * c, g = x * slope, t = top(u, v), tr = T.find(q => Math.hypot(x - q[0], y - q[1]) < q[2]);
    const under = () => t > 0 ? [g + t, 1] : [g, 2];
    if (tr && r() < 0.6) { const z = g + tr[3] - 3 * r() * r() - Math.pow(Math.hypot(x - tr[0], y - tr[1]) / tr[2], 2) * 3; if (z > g + t + 0.5) { const more = r() < 0.6; put(x, y, z, 1, 1, more ? 2 : 1); if (more) { const [q, k] = under(); put(x, y, r() < 0.5 ? q : g + t + (z - g - t) * r(), r() < 0.5 ? k : 1, 2, 2) } continue } }
    const [q, k] = under(); put(x, y, q, k, 1, 1);
  }
  return P;
}
const one = (w, d, e = 5.5, p = 0.5, ax = 'x') => [-w / 2, -d / 2, w / 2, d / 2, e, p, ax];
const CASES = {
  ranch: { boxes: [one(16, 8.5, 2.9, 0.4)], lf: 49, sf: 136 },
  colonial: { boxes: [one(12, 9)], lf: 42, sf: 108 },
  hip: { boxes: [one(13, 10, 5.4, 0.5, 'hip')], lf: 46, sf: 130 },
  'with a lower garage': { boxes: [one(12, 9), [6, -4.5, 12.2, 2.5, 2.8, 0.4, 'y']], lf: 54.4, sf: 108 + 43.4 },
  'L shape': { boxes: [one(14, 8), [2, 4, 7, 10, 5.5, 0.5, 'y']], lf: 56, sf: 112 + 30 },
  'small cape': { boxes: [one(9, 7.5, 2.8, 0.9)], lf: 33, sf: 67.5 },
  'flat roof': { boxes: [one(8, 14, 7, 0)], lf: 44, sf: 112 },
};
let bad = 0; const rows = [];
for (const [name, k] of Object.entries(CASES)) {
  const lf = [], sf = []; let fail = 0;
  for (let i = 0; i < 24; i++) {
    const P = scene({ boxes: k.boxes, turn: (i * 13 % 90) * Math.PI / 180, seed: i + 1, trees: i % 3 * 2, neighbor: i % 4 === 1, slope: i % 5 * 0.02 }), m = L.measure(P, { reach: 40 });
    if (!m.ok) { fail++; continue } if (m.hidden > 0.12) continue; lf.push((m.roofLF / k.lf - 1) * 100); sf.push((m.roofSF / k.sf - 1) * 100);
  }
  const abs = lf.map(Math.abs).sort((a, b) => a - b), med = abs[abs.length >> 1], p90 = abs[Math.floor(abs.length * 0.9)], bias = lf.reduce((t, v) => t + v, 0) / lf.length, sm = sf.map(Math.abs).sort((a, b) => a - b)[sf.length >> 1];
  rows.push([name.padEnd(20), 'LF miss typical ' + med.toFixed(1) + '%, 9 in 10 within ' + p90.toFixed(1) + '%, lean ' + bias.toFixed(1) + '% | sq ft typical ' + sm.toFixed(1) + '% | used ' + lf.length + ', failed ' + fail].join(' '));
  if (process.env.ALL) console.log(name, lf.map(v => v.toFixed(1)).join(' '));
  if (med > 3 || p90 > 7 || fail) { bad++; rows[rows.length - 1] += '  <-- FAIL' }
}
rows.forEach(r => console.log(r));

// the pin picks the building; a tap picks another
{ const P = scene({ boxes: CASES.colonial.boxes, neighbor: true, seed: 5 }), a = L.measure(P), b = L.measure(P, { pick: [14, 0] }); assert(a.ok && Math.abs(a.roofSF - 108) < 9, 'house under the pin ' + a.roofSF); assert(b.ok && Math.abs(b.roofSF - 9.5 * 11) < 9, 'tapped neighbor ' + b.roofSF); assert(a.under) }
// attached homes: one long roof, cut at this home's property line; a lot line far from the roof changes nothing
{ const P = scene({ boxes: [[-15, -5, 15, 5, 6, 0.4, 'x']], seed: 6 }), lot = [[-4, -15], [3, -15], [3, 20], [-4, 20]], a = L.measure(P, { lot }), b = L.measure(P); assert(a.split && Math.abs(a.roofLF - 34) < 2.2, 'one home of the row ' + a.roofLF); assert(a.score <= 60); assert(!a.why.some(w => /Trees/.test(w)), 'a neighbor roof is not a tree: ' + a.why); assert(!b.split && Math.abs(b.roofLF - 80) < 3); const c = L.measure(P, { lot: [[-20, -20], [20, -20], [20, 20], [-20, 20]] }); assert(!c.split && Math.abs(c.roofLF - b.roofLF) < 0.01); assert(!L.measure(P, { lot, pick: [10, 0] }).split) }
// heights and pitch
{ const m = L.measure(scene({ boxes: [one(12, 9, 5.5, 0.5)], seed: 7 })); assert(Math.abs(m.eave - 5.5) < 0.45, 'eave ' + m.eave); assert(Math.abs(m.slope - 0.5) < 0.05, 'pitch ' + m.slope); assert(Math.abs(m.peak - 7.75) < 0.4, 'peak ' + m.peak) }
// nothing there, or trees only: never a number
{ assert.strictEqual(L.measure(scene({ boxes: [[500, 500, 501, 501, 1, 0, 'x']], seed: 3 })).err, 'noroof'); assert.strictEqual(L.measure(scene({ boxes: [[500, 500, 501, 501, 1, 0, 'x']], trees: 12, seed: 4 })).err, 'noroof'); assert.strictEqual(L.measure({ x: [], y: [], z: [], cls: [], rn: [], nr: [] }).err, 'few') }
// the score never says the walls are proven
assert(L.measure(scene({ boxes: CASES.ranch.boxes, seed: 9 })).score <= 70);
// map stretch: 100 m east and north near Morristown, checked against the WGS84 ellipsoid lengths of a degree (111,048.5 m north, 84,373 m east at 40.8)
{ const g = L.ground(40.8), a = L.merc(40.8, -74.48), b = L.merc(40.801, -74.479); assert(Math.abs((b[0] - a[0]) * g.kx - 84.37) < 0.15, 'east ' + (b[0] - a[0]) * g.kx); assert(Math.abs((b[1] - a[1]) * g.ky - 111.05) < 0.15, 'north ' + (b[1] - a[1]) * g.ky); const u = L.unmerc(...a); assert(Math.abs(u.lat - 40.8) < 1e-9 && Math.abs(u.lng + 74.48) < 1e-9) }
// only the files over the house are read, and a list that continues in another file is followed
(async () => {
  const ept = { bounds: [0, 0, 0, 1024, 1024, 1024] }, pages = { '0-0-0-0': { '0-0-0-0': 10, '1-0-0-0': 5, '1-1-1-0': 7, '2-0-0-0': -1 }, '2-0-0-0': { '2-0-0-0': 3, '3-0-0-0': 2, '3-1-1-0': 9 } }, asked = [];
  const got = await L.nodesOver(ept, [10, 10, 20, 20], async k => { asked.push(k); return pages[k] }); assert.deepStrictEqual(got.map(g => g.key), ['0-0-0-0', '1-0-0-0', '2-0-0-0', '3-0-0-0']); assert.deepStrictEqual(asked, ['0-0-0-0', '2-0-0-0']);
  console.log(bad ? bad + ' house types over the limit' : 'all passed'); process.exit(bad ? 1 : 0);
})();

