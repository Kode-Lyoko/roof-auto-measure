// Unit check for the confidence score: node test/confidence.test.js
const fs = require('fs'), assert = require('assert');
const src = fs.readFileSync(__dirname + '/../app.js', 'utf8');
const start = src.indexOf('const TIER = {'), end = src.indexOf('const low = (v, p)');
let CAL = null, learned = 5;
const learnStats = () => ({ houses: learned });
const body = src.slice(start, end);
const { confidence, TIER, tierFit } = new Function('CAL', 'learnStats', 'DAY', body + '; return { confidence, TIER, tierFit };')(CAL, learnStats, 864e5);
const base = { wallSet: false, edited: false, gut: [true, true] };
const E = lf => ({ lf, sf: lf * 2, gut: 3, why: [] }), YEAR = 365.25 * 864e5, day = y => new Date(Date.now() - y * YEAR).toISOString().slice(0, 10);
const res = (lid, o) => Object.assign({ fp: [{}], lid: Object.assign({ day: day(5), veg: 0, deck: 0, seen: 1, own: 1 }, lid) }, o);
// walls traced on the map, recent lidar, nothing in the way -> auto
let c = confidence(res({}), { ...base, wallSet: true }, E(4)); assert.ok(c.score >= 80 && c.tier === 'auto', JSON.stringify(c));
// walls estimated and never checked against on-site numbers -> check on site, never auto
c = confidence(res({}), base, E(5)); assert.strictEqual(c.score, 75); assert.strictEqual(c.tier, 'check');
// each doubt about the survey stops the score, and says why
for (const [lid, o, cap, say] of [[{ day: day(12) }, {}, 75, /flown in 20/], [{ day: '' }, {}, 75, /unknown date/], [{ veg: .4 }, {}, 75, /trees/], [{ veg: .6 }, {}, 65, /trees/], [{ deck: 12 }, {}, 75, /deck/], [{ seen: .6 }, {}, 60, /only part/], [{ own: .9 }, {}, 60, /past the building/], [{}, { fp: null }, 60, /right house/]]) {
  c = confidence(res(lid, o), { ...base, wallSet: true }, E(2)); assert.strictEqual(c.score, cap, JSON.stringify([lid, o, c])); assert.strictEqual(c.tier, 'check'); assert.ok(say.test(c.why.join()), c.why.join()) }
// your own outline clears what lidar got wrong, but not the age of the survey
assert.strictEqual(confidence(res({ veg: .6, deck: 12, seen: .6, own: .9 }), { ...base, wallSet: true, edited: true }, E(2)).tier, 'auto');
assert.strictEqual(confidence(res({ day: day(12) }), { ...base, wallSet: true, edited: true }, E(2)).score, 75);
// score never goes below 0 or above 100
assert.ok(confidence(res({}), base, E(80)).score >= 0);
assert.ok(confidence(res({}), { ...base, wallSet: true }, E(0)).score <= 100);
// no saved houses lowers the score for guessed gutters
learned = 0;
const withNone = confidence(res({}), { ...base, wallSet: true }, E(3)).score;
learned = 5;
const withSome = confidence(res({}), { ...base, wallSet: true }, E(3)).score;
assert.ok(withNone < withSome, 'guessed gutters should lower the score');
assert.deepStrictEqual(Object.keys(TIER), ['auto', 'check', 'manual']);
// tierFit: refits cut-offs from real misses
assert.strictEqual(tierFit([{ score: 90, miss: 2 }]), null, 'needs 8 houses');
const R = [95, 90, 88, 85, 82, 70, 65, 50].map((score, i) => ({ score, miss: [1, 2, 3, 2, 4, 9, 12, 30][i] }));
let f = tierFit(R); assert.deepStrictEqual([f.auto, f.check], [82, 65], JSON.stringify(f));
// one bad house in the middle caps the cut above it
f = tierFit([95, 90, 88, 85, 82, 70, 65, 50].map((score, i) => ({ score, miss: [1, 2, 20, 2, 4, 9, 12, 30][i] }))); assert.strictEqual(f.auto, 90);
// nothing trustworthy -> 101 (never auto)
f = tierFit(Array.from({ length: 8 }, (_, i) => ({ score: 90 - i, miss: 40 }))); assert.deepStrictEqual([f.auto, f.check], [101, 101]);
// ties: equal scores are cut together
f = tierFit([90, 90, 90, 80, 80, 70, 60, 50].map((score, i) => ({ score, miss: [1, 1, 9, 1, 1, 1, 1, 1][i] }))); assert.strictEqual(f.auto, 100 > 0 ? f.auto : 0); assert.ok(f.auto >= 101 || f.auto < 90, 'tie with a bad house drops the whole group: ' + f.auto);
console.log('confidence tests passed');
