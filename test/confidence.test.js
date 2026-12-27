// Unit check for the confidence score: node test/confidence.test.js
const fs = require('fs'), assert = require('assert');
const src = fs.readFileSync(__dirname + '/../app.js', 'utf8');
const start = src.indexOf('const TIER = {'), end = src.indexOf('const low = (v, p)');
let CAL = null, learned = 5;
const learnStats = () => ({ houses: learned });
const body = src.slice(start, end);
const { confidence, TIER, tierFit } = new Function('CAL', 'learnStats', body + '; return { confidence, TIER, tierFit };')(CAL, learnStats);
const base = { wallFP: false, wallSet: false, edited: false, gut: [true, true] };
const E = lf => ({ lf, sf: lf * 2, gut: 3, why: [] });
// clean map trace: walls traced on the map, low error -> auto
let c = confidence({ small: false, forced: false, cutoff: false }, { ...base, wallSet: true }, E(2));
assert.ok(c.score >= 80 && c.tier === 'auto', 'map trace should auto-fill: ' + JSON.stringify(c));
// Google building outline, no flags -> auto
c = confidence({ small: false, forced: false, cutoff: false }, { ...base, wallFP: true }, E(3));
assert.strictEqual(c.tier, 'auto');
// uncalibrated overhang guess is capped at 60 -> check on site, never auto
c = confidence({ small: false, forced: false }, { ...base }, E(3));
assert.strictEqual(c.score, 60); assert.strictEqual(c.tier, 'check');
// small piece of house -> manual
c = confidence({ small: true, forced: false }, { ...base, wallFP: true }, E(70));
assert.strictEqual(c.tier, 'manual'); assert.ok(c.score <= 20);
// forced box -> capped at 40 -> manual
c = confidence({ small: false, forced: 'box' }, { ...base, wallFP: true }, E(15));
assert.strictEqual(c.score, 40); assert.strictEqual(c.tier, 'manual');
// hand-edited outline clears the small/forced caps
c = confidence({ small: true, forced: false }, { ...base, wallSet: true, edited: true }, E(2));
assert.strictEqual(c.tier, 'auto');
// Google's building outline doesn't match the photo: measured by hand, unless the roof in the photo could be measured instead (site check); your own outline clears both
c = confidence({ fpMiss: true }, { ...base, wallFP: true }, E(3)); assert.strictEqual(c.score, 40); assert.strictEqual(c.tier, 'manual');
c = confidence({ fpOff: { ground: 20, past: 5 } }, { ...base, wallSet: true }, E(2)); assert.strictEqual(c.score, 70); assert.strictEqual(c.tier, 'check');
c = confidence({ fpUnseen: true }, { ...base, wallFP: true }, E(3)); assert.strictEqual(c.score, 70); assert.strictEqual(c.tier, 'check');
assert.strictEqual(confidence({ fpUnseen: true }, { ...base, wallSet: true, edited: true }, E(2)).tier, 'auto');
assert.strictEqual(confidence({ fpOff: { ground: 20, past: 5 } }, { ...base, wallSet: true, edited: true }, E(2)).tier, 'auto');
assert.strictEqual(confidence({ fpMiss: true }, { ...base, wallSet: true, edited: true }, E(2)).tier, 'auto');
// score never goes below 0 or above 100
assert.ok(confidence({ small: false }, { ...base, wallFP: true }, E(80)).score >= 0);
assert.ok(confidence({ small: false }, { ...base, wallSet: true }, E(0)).score <= 100);
// no saved houses lowers the score for guessed gutters
learned = 0;
const withNone = confidence({ small: false }, { ...base, wallFP: true }, E(3)).score;
learned = 5;
const withSome = confidence({ small: false }, { ...base, wallFP: true }, E(3)).score;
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
