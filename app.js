// Magic Measure (roof auto-measure): address -> USGS lidar over that house -> roof outline in feet (lidar/read.js reads it, lidar/core.js measures it).
// Every measurement comes from lidar only (Devon, Dec 27 2026: "I strictly want lidar measurements to be the use for magic measure outline").
// Google only finds the address and draws the live map under the outline. Nothing it says about the building is used.
// The API key is typed once and kept only in this browser (localStorage).
{
const $ = id => document.getElementById(id);
const M2FT = 3.28084, M2SQFT = 10.7639;
const KEYK = 'am-key', OVER0 = 1.25; // default: structure 1.25 ft inside the roof edge
let OVER = OVER0, CAL = null; // OVER is re-fitted from Devon's saved test houses (see calibrate)
let key = '', last = null;
try { key = localStorage.getItem(KEYK) || '' } catch (e) {}

const n0 = x => Math.round(x).toLocaleString('en-US');
// Every measurement Magic Measure gives out is an even number (Devon, Dec 22 2026). Totals (LF, sq ft) go up to the next even number, so
// a quote never comes up short; the lengths written on single sides go to the nearest one. The archive keeps the exact numbers to learn from.
const ev = v => Math.max(0, 2 * Math.ceil(((v || 0) - .05) / 2)), nE = v => ev(v).toLocaleString('en-US');
const fmtL = f => 2 * Math.round(f / 2) + "'";
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function status(t, bad) { const s = $('status'); s.textContent = t; s.className = bad ? 'status bad' : 'status' }
function showKey(on) { $('keybox').hidden = !on; $('main').hidden = on; if (on) $('keyin').focus() }

// ---- Google calls this month on this device (Devon, Dec 21 2026): the batch stops before Google's free monthly amount ----
// Only calls that really go to Google count (answers reused from the 30-day archive are free). Google bills per month,
// per billing account, so calls made from another device or app don't show here. The address lookup is Google's Geocoding: 10,000 free a month.
const GCK = 'am-gcount', GFREE = { geo: 10000 };
const gsku = u => /maps\/api\/geocode/.test(u) ? 'geo' : '';
const gmonth = t => new Date(t || Date.now()).toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' }).slice(0, 7); // Google's month turns over at midnight Pacific
function gcounts() { let o = null; try { o = JSON.parse(localStorage.getItem(GCK)) } catch (e) {} return o && o.m === gmonth() ? o : { m: gmonth(), geo: 0 } }
function gcount(url) { const k = gsku(url); if (!k) return; const o = gcounts(); o[k] = (o[k] || 0) + 1; try { localStorage.setItem(GCK, JSON.stringify(o)) } catch (e) {} }
// pace: during a batch, at least 150 ms between calls to Google (under 400 a minute)
let gateAt = 0;
async function gate() { if (!BATCH.running) return; const now = Date.now(), at = Math.max(now, gateAt); gateAt = at + 150; if (at > now) await new Promise(r => setTimeout(r, at - now)) }
async function gget(url, what, o = {}) { // keep: false = don't store the answer, fresh: true = don't use a stored one
  const ck = netKey(url), hit = o.fresh ? null : await netGet(ck); if (hit) return new Response(hit.body);
  let r;
  await gate(); gcount(url);
  try { r = await fetch(url) } catch (e) { throw new Error(what + ': network error. Check your connection.') }
  if (!r.ok) {
    let m = ''; try { const j = await r.json(); m = j.error && (j.error.message || j.error.status) || '' } catch (e) {}
    if (r.status === 404) throw new Error(what + ': nothing found.');
    if (r.status === 403) throw new Error(what + ': the key was refused (' + (m || 'permission denied') + '). Check the API is enabled and the key allows this site.');
    throw new Error(what + ' failed (' + r.status + ')' + (m ? ': ' + m : ''));
  }
  if (o.keep !== false) try { netPut(ck, await r.clone().arrayBuffer()) } catch (e) {}
  return r;
}
// ---- archive: every measurement is kept on this device (IndexedDB), for speed and to learn from (Devon, Dec 17 2026) ----
// houses: your own measurements (numbers, final roof/wall outlines, gutter marks, your hand LF), kept until you delete them.
// net: Google's address answers. Google's terms allow caching them for 30 days at most, so they're deleted after 30 days.
const RAW_DAYS = 30, DAY = 864e5;
let dbP = null, FRESH = false;
function db() {
  if (dbP) return dbP;
  dbP = new Promise((ok, bad) => { let r; try { r = indexedDB.open('magic-measure', 1) } catch (e) { return bad(e) }
    r.onupgradeneeded = () => { const d = r.result; ['net', 'houses'].forEach(n => { if (!d.objectStoreNames.contains(n)) d.createObjectStore(n, { keyPath: 'k' }) }) };
    r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); r.onblocked = () => bad(new Error('blocked')) }).catch(() => null);
  return dbP;
}
async function idb(store, mode, fn) {
  const d = await db(); if (!d) return null;
  return new Promise(ok => { let out = null; try { const tx = d.transaction(store, mode), q = fn(tx.objectStore(store)); if (q) q.onsuccess = () => { out = q.result }; tx.oncomplete = () => ok(out); tx.onerror = tx.onabort = () => ok(null) } catch (e) { ok(null) } });
}
const netKey = (url, body) => url.replace(/([?&])key=[^&]*(&|$)/, '$1').replace(/[?&]$/, '') + (body ? ' ' + body : '');
async function netGet(k) { if (FRESH) return null; const v = await idb('net', 'readonly', s => s.get(k)); if (v && Date.now() - v.t < RAW_DAYS * DAY) return v; return null }
function netPut(k, body) { return idb('net', 'readwrite', s => { s.put({ k, t: Date.now(), body }) }) }
function netDel(k) { return idb('net', 'readwrite', s => { s.delete(k) }) }
async function purgeOld() { // Google's own outline (not fixed by you) counts as Google data: drop the shape after 30 days, keep your numbers
  const old = Date.now() - RAW_DAYS * DAY, L = await housesAll(); for (const h of L) if (h.shape && !h.shape.ld && !(h.updated > old) && !h.shape.edited && !h.shape.wallSet) { delete h.shape; await housePut(h) } }
function purgeRaw() { const old = Date.now() - RAW_DAYS * DAY; return idb('net', 'readwrite', s => { const c = s.openCursor(); c.onsuccess = () => { const x = c.result; if (!x) return; if (!(x.value.t > old)) x.delete(); x.continue() } }) }
const houseKey = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const houseGet = label => idb('houses', 'readonly', s => s.get(houseKey(label)));
const housesAll = () => idb('houses', 'readonly', s => s.getAll()).then(a => (a || []).sort((x, y) => y.updated - x.updated));
const housePut = rec => idb('houses', 'readwrite', s => { s.put(rec) });
let RUN = null, saveT = 0, ARCH = [];
let BATCH = { on: false, running: false, items: [], todo: [], parts: null, done: 0, ok: 0, bad: 0, i: 0, stop: false, why: '' };
const r1 = v => Math.round((v || 0) * 10) / 10;
function nums(L) { return { wallLF: r1(L.wallLF), wallLFg: r1(L.wallLFg || L.wallLF), lfK: L.lfK ? Math.round(L.lfK * 1000) / 1000 : 1, wallSF: Math.round(L.wallSF || 0), wallSFg: Math.round(L.wallSFg || L.wallSF || 0), sfK: L.sfK ? Math.round(L.sfK * 1000) / 1000 : 1, gutLF: r1(L.gutLF), roofLF: r1(L.roofLF), roofSF: Math.round(L.roofSF || 0), slopeSF: Math.round(L.slopeSF || 0), pitch: r1(L.pitch), spouts: L.spouts, noGut: L.noGut,
  E: { lf: r1(L.E.lf), sf: r1(L.E.sf), gut: r1(L.E.gut) }, conf: L.conf ? { score: L.conf.score, tier: L.conf.tier } : null, src: L.src, wallSet: !!L.wallSet, wallFP: false, forced: '', small: false, ld: 1, flown: L.flown || '', edited: !!L.edited, over: OVER, atticEst: Math.round(L.atticSF || 0), baseEst: Math.round(L.baseSF || 0) } }
function shapeLL() {
  const q = p => [Math.round(p.lat * 1e7) / 1e7, Math.round(p.lng * 1e7) / 1e7];
  if (!S || S.P.length < 3) return null; const f = P => P.map(p => q(onMap(p))); // where the live map shows it; off is how far Move outline slid it
  return { ld: 1, src: view, roof: f(S.P), wall: f(wallPx()), gut: S.gut.slice(), gutAll: 1, wallSet: !!S.wall, wallFP: false, edited: roofEdited(), moved: !!S.off, off: S.off || undefined, lined: 1 };
}
// called after every report(): the first report of a fresh measure is lidar's untouched result ("auto"), the latest is "final"
function archiveNote() { if (!RUN || !last || !S) return; if (!RUN.auto) RUN.auto = nums(last); clearTimeout(saveT); saveT = setTimeout(archiveSave, 800) }
// Devon, Dec 27 2026: "Delete old google ones". Takes out what Google measured; what you typed on site stays. False: nothing is left worth keeping.
const isGoogle = h => !!(h.before || h.final && !h.final.ld || h.shape && !h.shape.ld);
function dropGoogle(h) {
  delete h.before; if (h.actual) { delete h.actual.googleSF; if (!Object.keys(h.actual).some(k => k !== 't' && h.actual[k])) delete h.actual }
  if (h.shape && !h.shape.ld) delete h.shape; h.runs = (h.runs || []).filter(x => x.final && x.final.ld); if (h.final && !h.final.ld) { delete h.final; delete h.auto; delete h.pick }
  return !!(h.final || h.actual || h.hand || h.basePct);
}
async function deleteGoogle() {
  const L = (await housesAll()).filter(isGoogle); let kept = 0; for (const h of L) { if (dropGoogle(h)) { kept++; await housePut(h) } else await idb('houses', 'readwrite', s => { s.delete(h.k) }) }
  ARCH = await housesAll(); calibrate(); showArchive(); status('Deleted the Google measurements of ' + L.length + ' house' + (L.length === 1 ? '' : 's') + '.' + (kept ? ' ' + kept + ' stayed on the list with your on-site numbers or a lidar result.' : ''));
}
async function archiveSave() {
  if (!RUN || !last || !S) return; const run = RUN, L = last, sh = shapeLL(), k = houseKey(L.label); if (!k || !sh) return;
  const old = await houseGet(L.label) || { k, label: L.label, first: run.t, runs: [] }, fin = nums(L), t = tests().find(x => x.label === L.label);
  if (isGoogle(old)) dropGoogle(old); // the lidar result takes its place
  const runs = (old.runs || []).filter(x => x.t !== run.t); runs.push({ t: run.t, auto: run.auto, final: fin, restored: !!run.restored }); while (runs.length > 20) runs.shift();
  const bp = houseKey(L.label) in BPCT ? BPCT[houseKey(L.label)] : old.basePct || 0;
  const rec = Object.assign(old, { basePct: bp, label: L.label, addr: run.addr || old.addr || '', updated: Date.now(), auto: run.restored && old.auto ? old.auto : run.auto, final: fin, pick: S.res.pick || null, shape: sh, hand: t ? t.hand : old.hand || null,
    imagery: L.flown || '', q: '', runs });
  await housePut(rec); ARCH = await housesAll(); calibrate(); showArchive();
}
// re-open a house from the archive: the outline you fixed goes back on the picture and the live map. An outline from before lidar never does.
function restoreShape(rec, res) {
  const s = rec && rec.shape; if (!s || !s.ld || !s.roof || s.roof.length < 3) return false;
  if (!s.edited && !s.wallSet && !s.moved && !(s.gut && s.gut.includes(false))) return false; // you never changed it: measure again
  const O = S.orig.P, at = a => a.map(([lat, lng]) => ll2px({ lat: lat - (S.off ? S.off[0] : 0), lng: lng - (S.off ? S.off[1] : 0) }, res)), wall = s.wallSet && s.wall && s.wall.length >= 3 ? s.wall : null; let P = at(s.roof);
  const dx = P[0][0] - O[0][0], dy = P[0][1] - O[0][1], q = px2ll(O[0], res);
  if (s.moved) S.off = s.off || (!s.edited && samePts(P.map(p => [p[0] - dx, p[1] - dy]), O, 1) ? [s.roof[0][0] - q.lat, s.roof[0][1] - q.lng] : null); // before Dec 28 2026 the archive didn't say how far
  P = at(s.roof); if (s.edited || !samePts(P, O, 1)) S.P = P; // still lidar's outline: keep lidar's own points
  if (!s.edited) S.same = JSON.stringify(S.P); // only gutters, walls or its place on Satellite changed: not a fix, so lidar's warnings still count
  S.gut = s.gut && s.gut.length === S.P.length ? s.gut.slice() : allGutters(S.P); S.wall = wall && at(wall); return true;
}
// ---- on-site numbers and learned estimates (Devon, Dec 17 2026: improve accuracy for gutters, attic and basement/crawl sq ft) ----
// Your on-site numbers are the ground truth. Attic and basement/crawl can't be seen from above, so they're estimated as a share
// of the structure footprint; the share is learned from your saved houses (same foundation and stories first), else a default.
const FOUND = { basement: 'Basement', crawl: 'Crawl space', slab: 'Slab', mixed: 'Basement + crawl' }, DEF_RATIO = { base: 0.9 };
let ACTD = {}, BPCT = {}; // BPCT: basement/crawl % of the structure footprint you picked, per house // what you've typed but not saved yet, per house, so live-map edits don't wipe it
const curHouse = () => last ? ARCH.find(h => h.k === houseKey(last.label)) : null;
function ratio(kind, found, stories, skipK) { // kind: attic | base. Median of your on-site sq ft / structure sq ft
  const med = a => { const b = a.slice().sort((x, y) => x - y), k = b.length >> 1; return b.length % 2 ? b[k] : (b[k - 1] + b[k]) / 2 };
  const S0 = ARCH.filter(h => h.k !== skipK && h.actual && h.final && h.final.ld && h.final.wallSF > 0 && h.actual[kind + 'SF'] > 0).map(h => ({ r: h.actual[kind + 'SF'] / h.final.wallSF, f: h.actual.found || '', s: h.actual.stories || '' }));
  const tries = [[x => x.f === found && x.s === stories && found && stories, 'your ' + (FOUND[found] || '').toLowerCase() + ', ' + stories + '-story houses'], [x => x.f === found && found, 'your ' + (FOUND[found] || '').toLowerCase() + ' houses'], [() => true, 'all your houses']];
  for (const [ok, why] of tries) { const L = S0.filter(ok); if (L.length >= 3) return { r: med(L.map(x => x.r)), n: L.length, why } }
  return { r: DEF_RATIO[kind], n: 0, why: 'default until 3 houses have your on-site numbers' };
}
function footEst(wallSF, act, skipK, pct) {
  const f = act && act.found || '', s = act && act.stories || '', b = pct ? { r: pct / 100, n: 0, why: 'you picked ' + pct + '%' } : ratio('base', f, s, skipK);
  return { base: f === 'slab' && !pct ? 0 : wallSF * b.r, baseWhy: b, slab: f === 'slab' && !pct, pct };
}
function actHTML(L) {
  const h = curHouse(), d = ACTD[houseKey(L.label)], a = Object.assign({}, h && h.actual || {}, d || {}), t = tests().find(x => x.label === L.label), v = k => a[k] != null && a[k] !== '' ? esc(a[k]) : '';
  const hand = a.structLF != null ? a.structLF : d ? '' : t ? t.hand : h && h.hand || '', num = (id, lab, ph, val) => '<label class="act"><span>' + lab + '</span><input id="' + id + '" type="number" inputmode="decimal" min="0" step="any" placeholder="' + ph + '" value="' + esc(val) + '"></label>';
  return '<div class="card test"><h2>On-site numbers (what you actually measured)</h2><p class="hint">Fill in what you have after the inspection; leave the rest blank. These are what Magic Measure learns from.</p>' +
    '<div class="actg">' + num('hand', 'Structure LF', 'e.g. 148', hand) + num('a-gut', 'Gutter LF', nE(L.low.gut), v('gutLF')) +
    '<label class="act"><span>Foundation</span><select id="a-found"><option value="">Not set</option>' + Object.keys(FOUND).map(k => '<option value="' + k + '"' + (a.found === k ? ' selected' : '') + '>' + FOUND[k] + '</option>').join('') + '</select></label>' +
    '<label class="act"><span>Stories</span><select id="a-st"><option value="">Not set</option>' + ['1', '1.5', '2', '2.5', '3'].map(k => '<option' + (String(a.stories) === k ? ' selected' : '') + '>' + k + '</option>').join('') + '</select></label>' +
    num('a-attic', 'Attic sq ft', nE(L.low.attic), v('atticSF')) + num('a-base', 'Basement / crawl sq ft', L.baseSF ? nE(L.low.base) : '', v('baseSF')) + '</div>' +
    '<label class="hint chk"><input type="checkbox" id="a-gutok"' + (a.gutOK ? ' checked' : '') + '> Gutter edges on the outline match the house (checked on site)</label>' +
    '<div class="row"><button class="pri" id="savetest">Save on-site numbers</button></div><p id="diff" class="hint" aria-live="polite"></p><div id="tests"></div></div>';
}
function readAct() { const g = id => { const e = $(id); return e ? e.value.trim() : '' }, n = id => { const x = parseFloat(g(id)); return x > 0 ? Math.round(x * 10) / 10 : null };
  return { structLF: n('hand'), gutLF: n('a-gut'), atticSF: n('a-attic'), baseSF: n('a-base'), found: g('a-found'), stories: g('a-st'), gutOK: !!($('a-gutok') && $('a-gutok').checked) } }
async function saveActual() {
  if (!last) return; const a = readAct(), k = houseKey(last.label), h = curHouse(); // clearing what you saved takes it back, even the only number
  if (!(h && (h.actual || h.hand)) && !tests().some(t => t.label === last.label) && !a.structLF && !a.gutLF && !a.atticSF && !a.baseSF && !a.found && !a.stories && !a.gutOK) { status('Type at least one on-site number first.', true); return }
  if (a.gutOK) confirmGutters(); // the gutter marks on this outline become a learning example
  { const L = tests().filter(t => t.label !== last.label); if (a.structLF) L.push({ label: last.label, hand: a.structLF, wall: r1(last.wallLF), roof: r1(last.roofLF), sf: Math.round(last.wallSF), edited: last.edited, wallSet: !!last.wallSet, ld: 1 }); try { localStorage.setItem(TESTK, JSON.stringify(L)) } catch (e) {} }
  delete ACTD[k]; clearTimeout(saveT); await archiveSave();
  const rec = await houseGet(last.label); if (rec) { rec.actual = Object.assign(rec.actual && rec.actual.googleSF ? { googleSF: rec.actual.googleSF } : {}, a, { t: Date.now() }); rec.hand = a.structLF || null; await housePut(rec) }
  ARCH = await housesAll(); calibrate(); showArchive(); if (S) report();
  status('On-site numbers saved to the archive.' + (CAL ? ' Structure calibration: overhang ' + CAL.over + ' ft, typical miss ' + CAL.loo.toFixed(1) + '%.' : ''));
}
// accuracy report: Magic Measure's number (as it stood when you saved) vs your on-site number, per item
function accuracy() {
  const items = [['Structure LF', h => h.actual && h.actual.structLF || h.hand, h => h.final.wallLFg || h.final.wallLF], ['Gutter LF', h => h.actual && h.actual.gutLF, h => h.final.gutLF],
    ['Attic sq ft', h => h.actual && h.actual.atticSF, h => h.final.atticEst], ['Basement / crawl sq ft', h => h.actual && h.actual.baseSF, h => h.final.baseEst]];
  return items.map(([name, A, E]) => { const L = ARCH.filter(h => h.final && h.final.ld && A(h) > 0 && E(h) > 0).sort((x, y) => ((x.actual || {}).t || x.updated) - ((y.actual || {}).t || y.updated)).map(h => ({ h, m: (E(h) - A(h)) / A(h) * 100 }));
    const avg = a => a.length ? a.reduce((t, x) => t + Math.abs(x.m), 0) / a.length : null, recent = L.slice(-10), early = L.length > 10 ? L.slice(0, -10) : null;
    return { name, n: L.length, avg: avg(L), recent: L.length >= 6 ? avg(recent) : null, early: early ? avg(early) : null, bias: L.length ? L.reduce((t, x) => t + x.m, 0) / L.length : 0, worst: L.slice().sort((x, y) => Math.abs(y.m) - Math.abs(x.m)).slice(0, 2).filter(x => Math.abs(x.m) > 8).map(x => x.h.label) } });
}
function tierRows() { return ARCH.filter(h => h.final && h.final.ld && h.final.conf && (h.actual && h.actual.structLF > 0) && (h.final.wallLFg || h.final.wallLF) > 0).map(h => ({ score: h.final.conf.score, tier: h.final.conf.tier, miss: ((h.final.wallLFg || h.final.wallLF) - h.actual.structLF) / h.actual.structLF * 100, label: h.label })) }
function tierHTML() {
  const rows = tierRows(); if (!rows.length) return '<p class="hint">Confidence check: save on-site structure LF for a few houses and each tier\'s real miss shows here.</p>';
  const per = ['auto', 'check', 'manual'].map(t => { const r = rows.filter(x => x.tier === t); return '<tr><td>' + TIER[t] + '<small>' + r.length + ' house' + (r.length === 1 ? '' : 's') + '</small></td><td>' + (r.length ? (r.reduce((a, x) => a + Math.abs(x.miss), 0) / r.length).toFixed(1) + '%<small>worst ' + Math.max(...r.map(x => Math.abs(x.miss))).toFixed(1) + '%</small>' : '–') + '</td></tr>' }).join('');
  const fit = tierFit(rows), cur = 'Now: Auto-fill at ' + CUTS.auto + '+, Check on site at ' + CUTS.check + '+.';
  const tip = !fit ? 'Need 8 houses with a score and an on-site number to suggest cut-offs (have ' + rows.length + '). ' + cur : (fit.auto === CUTS.auto && fit.check === CUTS.check ? 'Cut-offs match your ' + fit.n + ' houses. ' + cur : 'Suggested from ' + fit.n + ' houses: Auto-fill at ' + (fit.auto > 100 ? 'none yet' : fit.auto + '+') + ', Check on site at ' + (fit.check > 100 ? 'none yet' : fit.check + '+') + '. ' + cur + ' <button type="button" id="tiersuse" data-a="' + fit.auto + '" data-c="' + fit.check + '">Use suggested cut-offs</button>');
  return '<table class="acc"><thead><tr><td>Confidence tiers vs your on-site LF</td><td>Avg miss</td></tr></thead><tbody>' + per + '</tbody></table><p class="hint">' + tip + '</p>';
}
function accHTML() {
  const R = accuracy(); if (!R.some(r => r.n)) return '<p class="hint">Accuracy report: save on-site numbers for a few houses and the average miss for each item shows here.</p>';
  return '<table class="acc"><thead><tr><td>Accuracy vs your on-site numbers</td><td>Avg miss</td></tr></thead><tbody>' + R.map(r => '<tr><td>' + esc(r.name) + '<small>' + (r.n ? r.n + ' house' + (r.n > 1 ? 's' : '') + (Math.abs(r.bias) >= 2 ? ', usually ' + (r.bias > 0 ? 'high' : 'low') + ' by ' + Math.abs(r.bias).toFixed(1) + '%' : '') + (r.worst.length ? '. Check: ' + esc(r.worst.join('; ')) : '') : 'no on-site numbers yet') + '</small></td><td>' +
    (r.n ? r.avg.toFixed(1) + '%' + (r.early != null ? '<small>last 10: ' + r.recent.toFixed(1) + '%, before: ' + r.early.toFixed(1) + '%</small>' : '') : '–') + '</td></tr>').join('') + '</tbody></table>';
}
const dstr = t => { try { return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) } catch (e) { return '' } };
function archText() { // for pasting to Claude: lidar's first try vs your final outline vs your hand number
  return ARCH.map(h => { const a = h.auto || {}, f = h.final || {}, p = (x, y) => x > 0 && y > 0 ? ((x - y) / y * 100 >= 0 ? '+' : '') + ((x - y) / y * 100).toFixed(1) + '%' : '';
    return [h.label, dstr(h.updated), (f.ld ? 'lidar' + (f.flown ? ' flown ' + f.flown : '') : h.final ? 'from Google, before lidar' : 'not measured from lidar yet') + ', first: structure ' + nE(a.wallLF || 0) + ' LF, roof edge ' + nE(a.roofLF || 0) + ' LF, gutters ' + nE(a.gutLF || 0) + ' LF',
      'final: structure ' + nE(f.wallLF || 0) + ' LF (' + (f.wallSet ? 'walls traced on map' : f.wallFP ? 'inside the roof edge' : 'overhang ' + (f.over || OVER) + ' ft') + '), roof edge ' + nE(f.roofLF || 0) + ' LF, gutters ' + nE(f.gutLF || 0) + ' LF, ' + nE(f.wallSF || 0) + ' sq ft' + (f.edited ? ', roof fixed by hand' : ''),
      'your fixes ' + p(f.wallLF, a.wallLF), h.actual ? 'on site: ' + [h.actual.gutLF ? 'gutters ' + h.actual.gutLF + ' LF (MM ' + p(f.gutLF, h.actual.gutLF) + ')' : '', h.actual.atticSF ? 'attic ' + h.actual.atticSF + ' sq ft (MM est ' + p(f.atticEst, h.actual.atticSF) + ')' : '', h.actual.baseSF ? 'basement/crawl ' + h.actual.baseSF + ' sq ft (MM est ' + p(f.baseEst, h.actual.baseSF) + ')' : '', h.actual.found ? FOUND[h.actual.found] : '', h.actual.stories ? h.actual.stories + ' stories' : '', h.actual.gutOK ? 'gutter edges checked' : ''].filter(Boolean).join(', ') : '', h.hand ? 'your LF ' + h.hand + ' (final ' + p(f.wallLFg || f.wallLF, h.hand) + ')' : '', 'measured ' + (h.runs || []).length + 'x'].filter(Boolean).join(' | ') }).join('\n');
}
function showArchive() {
  const el = $('archlist'); if (!el) return; $('archn').textContent = ARCH.length ? ARCH.length.toLocaleString('en-US') + ' house' + (ARCH.length > 1 ? 's' : '') : 'empty';
  const fx = ARCH.filter(h => h.auto && h.final && h.auto.wallLF > 0 && Math.abs(h.final.wallLF - h.auto.wallLF) > 0.5);
  $('archstat').textContent = ARCH.length ? (fx.length ? 'Your fixes changed structure LF on ' + fx.length + ' of ' + ARCH.length + ' houses, by ' + (fx.reduce((t, h) => t + Math.abs(h.final.wallLF - h.auto.wallLF) / h.auto.wallLF * 100, 0) / fx.length).toFixed(1) + '% on average.' : 'No hand fixes yet.') + (CAL && CAL.map ? ' Calibration also uses ' + CAL.map + ' house' + (CAL.map > 1 ? 's' : '') + ' with walls traced on the map.' : '') : '';
  if ($('archacc')) $('archacc').innerHTML = accHTML() + tierHTML();
  const old = ARCH.filter(isGoogle).length, gb = $('archgoog'); if (gb && gb.dataset.arm !== '1') { gb.hidden = !old; gb.textContent = 'Delete ' + old + ' old Google measurement' + (old === 1 ? '' : 's') }
  el.innerHTML = ARCH.slice(0, 60).map((h, i) => { const f = h.final || {}; return '<tr><td><button type="button" class="lnk" data-arch="' + i + '">' + esc(h.label) + '</button><small>' + esc(dstr(h.updated)) + (f.ld ? '' : h.final ? ' · from Google, not used' : ' · not measured from lidar yet') + (f.wallSet ? ' · walls traced' : '') + (h.hand ? ' · your ' + n0(h.hand) + ' LF' : '') + '</small></td><td>' + (h.final ? nE(low(f.wallLFg || f.wallLF, (f.E || {}).lf || 0)) + ' LF' : '–') + '</td></tr>' }).join('');
}
function exportArchive() {
  const blob = new Blob([JSON.stringify({ app: 'magic-measure-archive', v: 1, saved: new Date().toISOString(), houses: ARCH }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'magic-measure-archive-' + new Date().toISOString().slice(0, 10) + '.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  status('Archive saved as a file (' + ARCH.length + ' house' + (ARCH.length === 1 ? '' : 's') + '). Keep it somewhere safe, or send it to Claude to look for misses.');
}
async function importArchive(file) {
  let j; try { j = JSON.parse(await file.text()) } catch (e) { return status('That file isn\'t a Magic Measure archive.', true) }
  const L = j && j.app === 'magic-measure-archive' && Array.isArray(j.houses) ? j.houses : null; if (!L) return status('That file isn\'t a Magic Measure archive.', true);
  let add = 0; for (const h of L) { if (!h || typeof h.label !== 'string' || !h.k || isGoogle(h) && !dropGoogle(h)) continue; const old = await houseGet(h.label); if (!old || (h.updated || 0) > (old.updated || 0)) { await housePut(Object.assign({}, h, { k: houseKey(h.label) })); add++ } }
  ARCH = await housesAll(); calibrate(); showArchive(); status(add + ' house' + (add === 1 ? '' : 's') + ' added or updated from the file.');
}
async function geocode(addr) {
  if ((gcounts().geo || 0) >= GFREE.geo - 100) throw new Error('Stopped to stay free: this device has used ' + GFREE.geo.toLocaleString('en-US') + ' Google address lookups this month. It opens again on the 1st. Lidar Search still works.');
  const r = await gget('https://maps.googleapis.com/maps/api/geocode/json?address=' + encodeURIComponent(addr) + '&key=' + encodeURIComponent(key), 'Address lookup');
  const j = await r.json();
  if (j.status !== 'OK' || !j.results || !j.results.length) netDel(netKey('https://maps.googleapis.com/maps/api/geocode/json?address=' + encodeURIComponent(addr)));
  if (j.status !== 'OK' || !j.results || !j.results.length) throw new Error(j.status === 'ZERO_RESULTS' ? 'Address not found. Add the town and state.' : 'Address lookup: ' + (j.error_message || j.status));
  const g = j.results[0]; return { lat: g.geometry.location.lat, lng: g.geometry.location.lng, label: g.formatted_address, rough: !!g.geometry.location_type && g.geometry.location_type !== 'ROOFTOP' };
}
function ll2px(ll, res) { // inverse of px2ll, in rgb-image pixels
  const c = res.center, m = res.rgb.px;
  return [res.rgb.w / 2 + (ll.lng - c.lng) * 111320 * Math.cos(c.lat * Math.PI / 180) / m, res.rgb.h / 2 - (ll.lat - c.lat) * 111320 / m];
}
function px2ll(p, res) { // p in rgb-image pixels
  const c = res.center, m = res.rgb.px; // the picture is centred on the address pin
  return { lat: c.lat - (p[1] - res.rgb.h / 2) * m / 111320, lng: c.lng + (p[0] - res.rgb.w / 2) * m / (111320 * Math.cos(c.lat * Math.PI / 180)) };
}

const perim = P => P.reduce((t, p, i) => { const q = P[(i + 1) % P.length]; return t + Math.hypot(q[0] - p[0], q[1] - p[1]) }, 0);
const area = P => Math.abs(P.reduce((t, p, i) => { const q = P[(i + 1) % P.length]; return t + p[0] * q[1] - q[0] * p[1] }, 0) / 2);
function inset(P, d) {
  const n = P.length, sg = Math.sign(P.reduce((t, q, i) => { const r = P[(i + 1) % n]; return t + (q[0] * r[1] - r[0] * q[1]) }, 0)) || 1, L = [];
  for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * sg, ny = (b[0] - a[0]) / l * sg; L.push([[a[0] + nx * d, a[1] + ny * d], [b[0] + nx * d, b[1] + ny * d]]) }
  return L.map((e, i) => { const p = L[(i - 1 + n) % n], [x1, y1] = p[0], [x2, y2] = p[1], [x3, y3] = e[0], [x4, y4] = e[1], den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4); if (Math.abs(den) < 1e-9) return e[0]; const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / den; return [x1 + t * (x2 - x1), y1 + t * (y2 - y1)] });
}
// ---- the outline: lidar only ----
// h: one house from lidar/read.js. pick: metres from the pin to the building you tapped, when the pin was on the wrong one.
function lidarRes(label, at, h, pick, bare) {
  const m = LidarCore.measure(h.P, { pick, lot: h.lot, reach: LidarRead.HALF, over: OVER / M2FT }), far = m.ok ? Math.max(...m.roof.flat().map(Math.abs)) + 6 : 99, px = 0.1, n = Math.round(Math.min(LidarRead.HALF, Math.max(26, far)) * 2 / px), q = p => [n / 2 + p[0] / px, n / 2 - p[1] / px];
  const res = { label, h, pick: pick || null, at, rgb: bare ? { w: n, h: n, px } : lidarPic(h.P, m, n, px), mw: n, center: { lat: at.lat, lng: at.lng }, kind: 'lidar', ol: null, why: m.err };
  if (!m.ok) return res;
  const P = m.roof.map(q); res.ol = { px: P, ft: P.map(p => [p[0] * px * M2FT, p[1] * px * M2FT]) };
  res.ld = { flown: LidarRead.flown(h.P, m.pts, h.sv), band: m.band, limits: m.limits.slice(), slope: m.slope, k: m.sloped / m.roofSF, eave: m.eave * M2FT, peak: m.peak * M2FT, dens: m.dens, split: m.split };
  if (at.rough && !pick) res.ld.limits.push([55, 'the address lookup only knows about where on the street this house is; check it is the right one']);
  return res;
}
// The picture under the outline: the lidar points themselves from above, brighter = higher roof. Trees are dark green, the yard is dark.
function lidarPic(P, m, n, px) {
  const R = new Uint8Array(n * n).fill(22), G = new Uint8Array(n * n).fill(25), B = new Uint8Array(n * n).fill(28), on = new Set(m.pts || []), h = m.h || [], order = [[], [], []];
  for (let i = 0; i < P.x.length; i++) order[on.has(i) ? 2 : h[i] > 2 ? 1 : 0].push(i);
  order.forEach((L, k) => { const s = k === 2 ? 5 : 3; for (const i of L) { const cx = Math.round(n / 2 + P.x[i] / px), cy = Math.round(n / 2 - P.y[i] / px), t = Math.min(1, Math.max(0, (h[i] - 2) / 9)), c = k === 2 ? [135 + 85 * t, 165 + 65 * t, 200 + 50 * t] : k ? [52, 74, 58] : [38, 44, 50];
    for (let y = Math.max(0, cy - s); y <= Math.min(n - 1, cy + s); y++) for (let x = Math.max(0, cx - s); x <= Math.min(n - 1, cx + s); x++) { const j = y * n + x; R[j] = c[0]; G[j] = c[1]; B[j] = c[2] } } });
  return { w: n, h: n, bands: [R, G, B], px };
}
window.__am = { preAll, prePack, graphText, shapeFt, calibrate, get CAL() { return CAL }, get OVER() { return OVER }, rowsToBook, parseCSV, readXlsx, importFile, addToBook, book, errorBand, confidence, tierFit, edgeFeatures, learnStats, ll2px, get G() { return G }, sideLabels, get MINLAB() { return MINLAB }, showView, mapTool, mapType, px2ll, perim, area, inset, get S() { return S }, get last() { return last } }; // for testing

// ---- picture + editable outline ----
// S holds the outline for both views, in image pixels. Edges flagged false in S.gut have no gutter (gable ends, porches). S.wall: walls you moved
// on the live map (null: they follow the roof edge). S.off: how far Move outline slid it on Satellite, in degrees; the lidar picture never needs that.
let S = null, base = null, mode = '', drag = null, meas = null, lastTap = { t: 0, i: -1 };
const ftOf = d => d * S.f; // image pixels -> feet
const sideFt = i => { const P = S.P, q = P[(i + 1) % P.length]; return ftOf(Math.hypot(q[0] - P[i][0], q[1] - P[i][1])) };
function setup(res) {
  const c = $('cv'), { w, h } = res.rgb; c.width = w; c.height = h;
  base = document.createElement('canvas'); base.width = w; base.height = h;
  const bx = base.getContext('2d'), img = bx.createImageData(w, h), [R, G, B] = res.rgb.bands;
  for (let i = 0; i < w * h; i++) { img.data[i * 4] = R[i]; img.data[i * 4 + 1] = G ? G[i] : R[i]; img.data[i * 4 + 2] = B ? B[i] : R[i]; img.data[i * 4 + 3] = 255 }
  bx.putImageData(img, 0, 0);
  const k = w / res.mw;
  S = { res, f: res.rgb.px * M2FT, P: res.ol ? res.ol.px.map(p => [p[0] * k, p[1] * k]) : [], orig: null, gut: [], wall: null, off: null };
  S.gut = allGutters(S.P); S.orig = { P: S.P.map(p => p.slice()), gut: S.gut.slice() };
  meas = null; setMode('');
}
// ---- side lengths on the lines (Devon, Dec 19 2026: "show measurements on lines in feet on snapshot; under 10 ft don't show") ----
// Roof edge lengths sit just outside the roof edge, wall lengths just inside the white one. Sides under MINLAB ft get no label,
// and wall labels are left off when the walls are the same line as the roof edge.
const MINLAB = 10;
function sideLabels(P, lenOf, out, gap, size) { // P: points on screen (y down). out: 1 = outside the shape, -1 = inside. gap: px between line and text. size(t) -> [w, h] px
  const n = P.length, sg = Math.sign(P.reduce((t, q, i) => { const r = P[(i + 1) % n]; return t + (q[0] * r[1] - r[0] * q[1]) }, 0)) || 1, L = [];
  for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], f = lenOf(i); if (!(f >= MINLAB)) continue;
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l * sg * -out, ny = dx / l * sg * -out; // (-dy, dx)·sg points inside
    const t = fmtL(f), [tw, th] = size(t), off = gap + Math.abs(nx) * tw / 2 + Math.abs(ny) * th / 2; // clear the line whichever way the side runs
    L.push({ i, x: (a[0] + b[0]) / 2 + nx * off, y: (a[1] + b[1]) / 2 + ny * off, t }) }
  return L;
}
const samePts = (A, B, eps) => A.length === B.length && A.every((p, i) => Math.abs(p[0] - B[i][0]) < eps && Math.abs(p[1] - B[i][1]) < eps);
const roofEdited = () => { const p = JSON.stringify(S.P); return p !== JSON.stringify(S.orig.P) && p !== S.same };
const onMap = p => { const q = px2ll(p, S.res); return S.off ? { lat: q.lat + S.off[0], lng: q.lng + S.off[1] } : q }; // image pixel -> where the live map shows it
// Walls: the overhang inside the lidar roof edge. Lidar sees roofs from above, never walls. Only walls you move yourself on the live map leave the roof.
const wallPx = () => S.wall || inset(S.P, OVER / S.f);
// The roof edge isn't drawn over the house (Devon, Dec 23 2026: "Remove green outline"). It shows, in the yellow of its lengths, only while a
// tool that changes it is on. Edges with no gutter stay marked in orange.
const EDGE = '#ffd166', showsEdge = t => t === 'move' || t === 'slide' || t === 'roof' || t === 'gut' || t === 'del';
function draw() {
  const c = $('cv'), x = c.getContext('2d'), w = c.width, P = S.P, n = P.length, u = w / ((c.getBoundingClientRect().width) || w); // u = 1 css px, so marks stay finger-sized
  x.setLineDash([]); x.drawImage(base, 0, 0);
  if (n >= 3) {
    const W = wallPx();
    x.beginPath(); W.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath();
    x.setLineDash([8 * u, 5 * u]); x.lineWidth = 2 * u; x.strokeStyle = '#ffffff'; x.stroke();
    for (let i = 0; i < n; i++) {
      const p = P[i], q = P[(i + 1) % n]; if (S.gut[i] && !showsEdge(mode)) continue;
      x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]);
      x.setLineDash(S.gut[i] ? [] : [6 * u, 4 * u]); x.lineWidth = 3.5 * u; x.strokeStyle = S.gut[i] ? EDGE : '#ff9f43'; x.stroke();
    }
    x.setLineDash([]); x.font = '700 ' + Math.round(13 * u) + 'px Inter,system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const lab = (o, c) => { x.lineWidth = 3 * u; x.strokeStyle = '#0b0d0f'; x.strokeText(o.t, o.x, o.y); x.fillStyle = c; x.fillText(o.t, o.x, o.y) };
    const tsz = t => [x.measureText(t).width, 13 * u];
    sideLabels(P, sideFt, 1, 4 * u, tsz).forEach(o => lab(o, S.gut[o.i] ? '#ffd166' : '#ffb27a'));
    if (!samePts(W, P, 0.5)) sideLabels(W, i => ftOf(Math.hypot(W[(i + 1) % W.length][0] - W[i][0], W[(i + 1) % W.length][1] - W[i][1])), -1, 4 * u, tsz).forEach(o => lab(o, '#ffffff'));
    if (mode === 'move') for (let i = 0; i < n; i++) { const p = P[i], q = P[(i + 1) % n]; x.beginPath(); x.arc((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 4 * u, 0, 7); x.fillStyle = 'rgba(255,255,255,.75)'; x.fill() }
    if (mode === 'move') P.forEach(p => { x.beginPath(); x.arc(p[0], p[1], 6 * u, 0, 7); x.fillStyle = EDGE; x.fill(); x.lineWidth = 2 * u; x.strokeStyle = '#0b0d0f'; x.stroke() });
  }
  if (meas) {
    const [a, b] = meas, L = ftOf(Math.hypot(b[0] - a[0], b[1] - a[1]));
    x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.setLineDash([]); x.lineWidth = 3 * u; x.strokeStyle = '#5ab0ff'; x.stroke();
    [a, b].forEach(p => { x.beginPath(); x.arc(p[0], p[1], 4 * u, 0, 7); x.fillStyle = '#5ab0ff'; x.fill() });
    const t = fmtL(L); x.font = '800 ' + Math.round(16 * u) + 'px Inter,system-ui,sans-serif'; x.lineWidth = 4 * u; x.strokeStyle = '#0b0d0f';
    x.strokeText(t, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 14 * u); x.fillStyle = '#9fd0ff'; x.fillText(t, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 14 * u);
  }
}
function setMode(m) {
  mode = m; ['pick', 'move', 'gut', 'meas'].forEach(k => { const b = $('m-' + k); if (b) b.setAttribute('aria-pressed', String(k === m)) });
  $('modehint').textContent = { '': 'Wrong house? Tap Pick building, then tap the right roof. Tap Fix corners to change the outline.', pick: 'Tap the roof you want to measure.', move: 'Drag a yellow corner to fix the outline. Drag a white dot to add a corner. Double-tap a corner to remove it.', gut: 'Tap a roof edge to switch it between gutter (yellow) and no gutter (orange, like a gable end).', meas: 'Drag anywhere on the picture to measure a distance in feet.' }[m];
  if (m !== 'meas') meas = null; if (S) draw();
}
function pt(e) { const c = $('cv'), r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height] }
function tol() { const c = $('cv'); return 22 * c.width / c.getBoundingClientRect().width } // ~22 css px, finger-sized
function segDist(p, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy) }
function nearCorner(p) { let bi = -1, bd = tol(); S.P.forEach((q, i) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; bi = i } }); return bi }
function nearEdge(p, mid) { let bi = -1, bd = tol(); const P = S.P; P.forEach((a, i) => { const b = P[(i + 1) % P.length], d = mid ? Math.hypot((a[0] + b[0]) / 2 - p[0], (a[1] + b[1]) / 2 - p[1]) : segDist(p, a, b); if (d < bd) { bd = d; bi = i } }); return bi }
function down(e) {
  if (!S) return; const p = pt(e); if (mode === 'pick') { e.preventDefault(); return pickAt(p) }
  if (mode === 'meas') { meas = [p, p]; drag = { meas: true } }
  else if (!mode) return;
  else if (mode === 'gut') { const i = nearEdge(p, false); if (i >= 0) { S.gut[i] = !S.gut[i]; changed() } return }
  else {
    let i = nearCorner(p);
    if (i >= 0) {
      const now = Date.now();
      if (lastTap.i === i && now - lastTap.t < 350 && S.P.length > 3) { S.P.splice(i, 1); S.gut.splice(i === 0 ? S.gut.length - 1 : i - 1, 1); lastTap = { t: 0, i: -1 }; changed(); return }
      lastTap = { t: now, i }; drag = { i };
    } else if ((i = nearEdge(p, true)) >= 0) { S.P.splice(i + 1, 0, p); S.gut.splice(i + 1, 0, S.gut[i]); drag = { i: i + 1 } }
    else return;
  }
  $('cv').setPointerCapture(e.pointerId); e.preventDefault(); draw();
}
function move(e) {
  if (!drag) return; const p = pt(e), c = $('cv'); p[0] = Math.max(0, Math.min(c.width, p[0])); p[1] = Math.max(0, Math.min(c.height, p[1]));
  if (drag.meas) meas[1] = p; else S.P[drag.i] = p; draw(); e.preventDefault();
}
function up() { if (!drag) return; const was = drag; drag = null; if (was.meas) { if (Math.hypot(meas[1][0] - meas[0][0], meas[1][1] - meas[0][1]) < 2) meas = null; draw() } else changed() }
function changed() { G.res = null; draw(); report() } // the live map is drawn again from S when you go back to it
function pickAt(p) { // the pin was on the wrong building: measure the one you tapped, from the points already here
  const o = S.res, px = o.rgb.px, res = lidarRes(o.label, o.at, o.h, [(p[0] - o.rgb.w / 2) * px, (o.rgb.h / 2 - p[1]) * px]);
  if (!res.ol) { status('No roof there. Tap the middle of a roof.', true); return }
  RUN = { t: Date.now(), addr: RUN && RUN.addr || $('addr').value.trim(), auto: null }; G.res = null; view = 'photo'; setup(res); $('v-map').disabled = false; draw(); report(); status('Measured the building you tapped. It is kept for this address.');
}
function toLidar() { S.P = S.orig.P.map(p => p.slice()); S.gut = S.orig.gut.slice(); S.wall = S.off = null }
function resetOutline() { toLidar(); changed(); status('Outline reset to lidar\'s.') }

function canvasMeasures() {
  const n = S.P.length, ft = n >= 3 ? S.P.map(p => [ftOf(p[0]), ftOf(p[1])]) : null, W = ft ? wallPx().map(p => [ftOf(p[0]), ftOf(p[1])]) : null, edited = roofEdited();
  return { src: 'photo', wallSet: !!S.wall, wallFP: false, sides: ft ? S.P.map((_, i) => sideFt(i)) : [], gut: S.gut, roofLF: ft ? perim(ft) : 0, roofSF: ft ? area(ft) : 0, wallLF: W ? perim(W) : 0, wallSF: W ? area(W) : 0, edited };
}
function report() { if (!S || !S.res.ld) return; if (view === 'map') fromMap(); report0(); sendToGraph(); archiveNote() }
function report0() {
  const res = S.res, m = view === 'map' && G.roof ? mapMeasures() : canvasMeasures();
  const { roofLF, roofSF, wallLF, wallSF, sides, edited } = m;
  const gutLF = sides.reduce((t, L, i) => t + (m.gut[i] !== false ? L : 0), 0), noGut = sides.filter((L, i) => m.gut[i] === false).length;
  let runs = 0; sides.forEach((L, i) => { if (m.gut[i] !== false && m.gut[(i - 1 + sides.length) % sides.length] === false) runs++ }); if (!runs && gutLF > 0) runs = 1;
  const D = res.ld, pitch = Math.atan(D.slope) * 180 / Math.PI, rise = Math.round(D.slope * 12), slopeSF = roofSF * D.k;
  const E = errorBand(res, m);
  if ($('hand') && last && last.label === res.label) ACTD[houseKey(res.label)] = readAct(); // keep what's typed while the outline changes
  const hk0 = houseKey(res.label), ch = ARCH.find(h => h.k === hk0); if (!(hk0 in BPCT) && ch && ch.basePct) BPCT[hk0] = ch.basePct;
  const fe = footEst(wallSF, Object.assign({}, ch && ch.actual || {}, ACTD[hk0] || {}), hk0, BPCT[hk0] || 0), at = { v: wallSF, why: 'lidar structure sq ft' };
  const CF = confidence(res, m, E), spouts = gutLF > 0 ? Math.max(runs, Math.ceil(low(gutLF, E.gut) / 35)) : 0;
  last = { conf: CF, atticSF: at.v, atticWhy: at.why, baseSF: fe.base, E, ld: 1, flown: D.flown, spouts, label: res.label, src: m.src, wallSet: !!m.wallSet, roofLF, gutLF, noGut, roofSF, wallLF, wallLFg: wallLF, wallSF, wallSFg: wallSF, slopeSF, pitch, rise, eave: D.eave, peak: D.peak, sides, edited };
  const lo = last.low = { gut: low(gutLF, E.gut), roof: low(roofLF, E.gut), wall: low(wallLF, E.lf), sf: low(wallSF, E.sf), roofSF: low(roofSF, E.sf), slope: low(slopeSF, E.sf), attic: low(at.v, E.sf), base: low(fe.base, E.sf) };
  $('lines').textContent = 'Yellow: ' + (m.edited ? 'the roof edge you fixed (it started as the lidar outline)' : 'the roof edge in the lidar') + '. White: ' + (m.wallSet ? 'walls you moved' : 'walls, ' + OVER + ' ft inside it') + '. Version ' + VER + '.';
  $('out').innerHTML =
    '<h2>' + esc(res.label) + '</h2>' +
    '<p class="' + (CF.tier === 'manual' ? 'warn' : 'hint') + '"><b>Confidence ' + CF.score + '/100: ' + TIER[CF.tier] + '.</b> ' + (CF.tier === 'auto' ? 'These numbers can fill the graph and notes without a site check.' : CF.tier === 'check' ? 'Check one wall on site before you quote.' : 'Don\'t quote these numbers. Measure on site.') + (CF.why.length ? ' Reasons: ' + esc(CF.why.join('; ')) + '.' : '') + ' (Version ' + VER + ')</p>' +
    '<div class="kpis"><div><b>' + nE(lo.gut) + '</b><small>Gutter LF' + (noGut ? ', ' + noGut + ' edge' + (noGut > 1 ? 's' : '') + ' without' : '') + '</small></div><div><b>' + nE(lo.wall) + '</b><small>Structure LF</small></div><div><b>' + nE(lo.sf) + '</b><small>Structure sq ft</small></div></div>' +
    '<p class="hint">' + LOWNOTE + ' Likely range: gutters ' + rng(gutLF, E.gut) + ' LF, structure ' + rng(wallLF, E.lf) + ' LF, ' + rng(wallSF, E.sf) + ' sq ft.</p>' +
    '<table><tbody>' +
    '<tr><td>Downspouts (est.)</td><td>' + spouts + ' (about 1 per 35 ft of gutter, at least 1 per gutter run)</td></tr>' +
    '<tr><td>Gutter edges</td><td>' + (noGut ? 'The roofline, less the ' + noGut + ' edge' + (noGut > 1 ? 's' : '') + ' you turned off' : 'The whole roofline') + '. Tap Gutters on/off to change an edge.</td></tr>' +
    '<tr><td>Roof edge, all sides</td><td>' + nE(lo.roof) + ' LF</td></tr>' +
    '<tr><td>Attic sq ft (est.)</td><td>' + nE(lo.attic) + '<small class="hint"> · ' + esc(at.why) + '</small></td></tr>' +
    '<tr><td>Basement / crawl sq ft (est.)<div class="pcts" role="group" aria-label="Basement or crawl space, share of the foundation">' + [100, 75, 50, 25].map(v => '<button type="button" data-bpct="' + v + '" aria-pressed="' + (fe.pct === v) + '">' + v + '%</button>').join('') + '</div></td><td>' + (fe.slab ? 'none (slab)' : nE(lo.base) + '<small class="hint"> · ' + Math.round(fe.baseWhy.r * 100) + '% of the ' + nE(low(wallSF, E.sf)) + ' sq ft foundation, ' + esc(fe.baseWhy.why) + (fe.pct ? '' : '. Tap a % to set it') + '</small>') + '</td></tr>' +
    '<tr><td>Roof footprint (from above)</td><td>' + nE(lo.roofSF) + ' sq ft</td></tr>' +
    '<tr><td>Sloped roof surface</td><td>' + nE(lo.slope) + ' sq ft</td></tr>' +
    '<tr><td>Usual pitch</td><td>about ' + rise + '/12 (' + Math.round(pitch) + '°)</td></tr>' +
    '<tr><td>Height</td><td>roof edge about ' + n0(D.eave) + ' ft, highest point about ' + n0(D.peak) + ' ft</td></tr>' +
    (sides.length ? '<tr><td>Sides, roof edge</td><td>' + sides.filter(s => s >= 1).map(fmtL).join(', ') + '</td></tr>' : '') +
    '<tr><td>How sure</td><td>' + esc(E.why.map(w => w[1] + ' (±' + Math.round(w[0]) + '%)').join('; ') + (m.wallSet || CAL ? '' : '; structure uses a ' + OVER + ' ft overhang guess')) + '</td></tr>' +
    '<tr><td>Lidar</td><td>USGS, flown ' + esc(D.flown) + '. Anything built after that isn\'t in it. Porch roofs count as roof.</td></tr>' +
    '<tr><td>Outline</td><td>' + (m.src === 'map' ? 'Live map: walls ' + (m.wallSet ? 'moved by you' : OVER + ' ft inside the roof edge') : (edited ? 'Fixed by hand' : 'As lidar shows it') + (m.wallSet ? ', walls moved by you' : '')) + (D.split ? '. Attached home: cut at the property line' : '') + '</td></tr>' +
    '</tbody></table>' +
    '<p class="hint">' + (m.src === 'map' ? 'White = walls (' + (m.wallSet ? 'moved by you' : OVER + ' ft inside the roof edge') + '). Yellow numbers = roof edge lengths as drawn; tap Roof edge to see the line. Orange = no gutter.' : 'Yellow numbers = roof edge lengths as drawn. Orange dashed = no gutter. Dashed white = ' + (m.wallSet ? 'walls, moved by you.' : 'structure, estimated ' + OVER + ' ft inside the roof edge.')) + ' Check one wall on site.</p>' +
    '<div class="row"><button class="pri" id="copy">Copy for the notes</button><button id="copygraph">Copy for the graph</button><button id="copyimg">Copy picture</button></div>' +
    actHTML(last);
  $('copy').onclick = copyNotes; $('copygraph').onclick = copyGraph; $('copyimg').onclick = copyPic;
  document.querySelectorAll('[data-bpct]').forEach(b => b.onclick = () => { const v = +b.dataset.bpct; BPCT[hk0] = BPCT[hk0] === v ? 0 : v; report() }); // tap again to go back to the learned estimate
  $('hand').oninput = showDiff; $('savetest').onclick = saveActual; showDiff(); showTests();
  ['a-found', 'a-st'].forEach(id => $(id).onchange = () => { ACTD[houseKey(res.label)] = readAct(); report() }); // estimates follow foundation and stories
}
// ---- test list: compares auto structure LF with Devon's hand-measured LF, kept only in this browser ----
const TESTK = 'am-tests';
function tests() { try { return JSON.parse(localStorage.getItem(TESTK)) || [] } catch (e) { return [] } }
function pct(auto, hand) { return (auto - hand) / hand * 100 }
// ---- calibration: the hand-drawn structure LF vs. the roof edge LF tells us the real overhang. Going in d ft all
// round an outline with square corners shortens it by 8·d, so d = (roof LF - your LF) / 8 for each test house. The
// median over your houses becomes the overhang; leave-one-out shows how far off a new house is likely to be.
function calibrate() {
  const T0 = ARCH.filter(h => h.final && h.final.ld && !h.final.wallSet && h.final.roofLF > 0 && ((h.actual && h.actual.structLF) || h.hand) > 0).map(h => ({ label: h.label, roof: h.final.roofLF, hand: (h.actual && h.actual.structLF) || h.hand, wall: h.final.wallLF })), seen = new Set(T0.map(t => houseKey(t.label))); // houses measured from Google before lidar teach nothing here
  // archive houses whose walls you traced on the live map count too: the traced walls are the true structure for that roof edge
  const T1 = ARCH.filter(h => h.final && h.final.ld && h.final.wallSet && h.final.roofLF > 0 && h.final.wallLF > 0 && !seen.has(h.k)).map(h => ({ label: h.label, roof: h.final.roofLF, hand: h.final.wallLF, wall: (h.auto && h.auto.wallLF) || h.final.wallLF, map: 1 }));
  const T = T0.concat(T1), med = a => { const b = a.slice().sort((x, y) => x - y), k = b.length >> 1; return b.length % 2 ? b[k] : (b[k - 1] + b[k]) / 2 };
  if (T.length < 3) { OVER = OVER0; CAL = null; return }
  const d = T.map(t => (t.roof - t.hand) / 8), clamp = v => Math.max(0, Math.min(4, v));
  const loo = T.map((t, i) => { const di = clamp(med(d.filter((_, j) => j !== i))); return Math.abs((t.roof - 8 * di) - t.hand) / t.hand * 100 });
  const before = T.map(t => Math.abs(t.wall - t.hand) / t.hand * 100);
  OVER = Math.round(clamp(med(d)) * 100) / 100;
  CAL = { n: T.length, map: T1.length, over: OVER, loo: loo.reduce((a, b) => a + b, 0) / loo.length, looMax: Math.max(...loo), before: before.reduce((a, b) => a + b, 0) / before.length, outliers: T.filter((t, i) => loo[i] > 8).map(t => t.label) };
}
function showDiff() {
  const v = parseFloat($('hand').value), d = $('diff'); if (!(v > 0) || !last) { d.textContent = ''; return }
  const a = ev(last.wallLFg || last.wallLF), p = pct(a, v);
  d.textContent = 'Middle of the likely range ' + n0(a) + ' LF vs yours ' + n0(v) + ' LF: ' + (a >= v ? '+' : '') + n0(a - v) + ' LF (' + (p >= 0 ? '+' : '') + p.toFixed(1) + '%).';
}
function saveTest() {
  const v = parseFloat($('hand').value); if (!(v > 0) || !last) { status('Type your structure LF first.', true); return }
  confirmGutters();
  const L = tests().filter(t => t.label !== last.label);
  L.push({ label: last.label, hand: v, wall: Math.round(last.wallLF * 10) / 10, roof: Math.round(last.roofLF * 10) / 10, sf: Math.round(last.wallSF), edited: last.edited, wallSet: !!last.wallSet, ld: 1 });
  try { localStorage.setItem(TESTK, JSON.stringify(L)) } catch (e) {}
  calibrate(); status('Saved to the test list on this device.' + (CAL ? ' Calibrated: overhang ' + CAL.over + ' ft, typical miss ' + CAL.loo.toFixed(1) + '%.' : '')); showTests(); if (S) { if (G.roof && !G.wallSet && window.google && google.maps && google.maps.event) { try { buildMap() } catch (e) {} } report() }
}
function testText() { return tests().map(t => t.label + ' | yours ' + t.hand + ' LF | auto structure ' + ev(t.wall) + ' LF (' + (pct(t.wall, t.hand) >= 0 ? '+' : '') + pct(t.wall, t.hand).toFixed(1) + '%)' + (t.roof ? ' | roof edge ' + ev(t.roof) + ' LF' : '') + ' | ' + ev(t.sf) + ' sq ft' + (t.edited ? ' | outline fixed by hand' : '')).join('\n') }
function showTests() {
  const L = tests(), el = $('tests'); if (!el) return; if (!L.length) { el.innerHTML = ''; return }
  el.innerHTML = '<table><tbody>' + L.map(t => { const p = pct(t.wall, t.hand); return '<tr><td>' + esc(t.label) + '</td><td>' + nE(t.wall) + ' vs ' + n0(t.hand) + ' (' + (p >= 0 ? '+' : '') + p.toFixed(1) + '%)</td></tr>' }).join('') + '</tbody></table>' +
    (CAL ? '<p class="hint"><b>Calibration:</b> overhang ' + CAL.over + ' ft (was ' + OVER0 + '). Typical miss on a new house ' + CAL.loo.toFixed(1) + '% (worst ' + CAL.looMax.toFixed(1) + '%), was ' + CAL.before.toFixed(1) + '% before.' + (CAL.outliers.length ? ' Check these, they miss by more than 8%: ' + esc(CAL.outliers.join('; ')) + '.' : '') + '</p>' : '<p class="hint">Save 3 or more houses measured from lidar (walls not traced) to calibrate.</p>') +
    '<div class="row"><button id="copytests">Copy test list</button><button id="cleartests">Clear list</button></div>';
  $('copytests').onclick = async () => status(await copyText(testText()) ? 'Test list copied. Paste it to Claude.' : 'Copy was blocked.', false);
  $('cleartests').onclick = () => { try { localStorage.removeItem(TESTK) } catch (e) {} calibrate(); showTests() };
}
function notesText() {
  const L = last; if (!L) return '';
    return [L.label, (L.conf ? 'Confidence: ' + L.conf.score + '/100, ' + TIER[L.conf.tier] + (L.conf.tier === 'manual' ? ' (do not quote)' : '') + '\n' : '') + LOWNOTE + '\n' + 'Gutters: ' + nE(L.low.gut) + ' LF (range ' + rng(L.gutLF, L.E.gut) + ')' + (L.noGut ? ' (' + L.noGut + ' roof edge' + (L.noGut > 1 ? 's' : '') + ' without gutter)' : ''), 'Downspouts (est.): ' + L.spouts, 'Roof edge, all sides: ' + nE(L.low.roof) + ' LF', (L.wallSet ? 'Structure (traced on map): ' : 'Structure (est. ' + OVER + ' ft inside roof edge): ') + nE(L.low.wall) + ' LF (range ' + rng(L.wallLFg, L.E.lf) + ')', 'Structure sq ft' + (L.wallSet ? '' : ' (est.)') + ': ' + nE(L.low.sf) + ' (range ' + rng(L.wallSFg, L.E.sf) + ')', 'Roof footprint: ' + nE(L.low.roofSF) + ' sq ft', 'Attic sq ft (' + L.atticWhy + '): ' + nE(L.low.attic)]
    .concat(L.slopeSF ? ['Sloped roof surface: ' + nE(L.low.slope) + ' sq ft'] : [], L.pitch ? ['Average pitch: about ' + L.rise + '/12'] : [], ['Source: Magic Measure (USGS lidar, flown ' + L.flown + ')' + (L.edited ? ', outline adjusted by hand' : '') + '. Verify on site.']).join('\n');
}
async function copyText(t) { try { await navigator.clipboard.writeText(t); return true } catch (e) { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); let ok = false; try { ok = document.execCommand('copy') } catch (x) {} a.remove(); return ok } }
// ---- Copy for the graph: the numbers plus the outlines in feet (north up, y down), for the Property graph to draw on its grid.
// The live map's tiles can't be copied into another page. The lidar view can, so Copy for the graph
// carries a small cut-out of it as MM-PHOTO, in the same feet as the outline. Copy for the notes and the archive never carry it.
function shapeFt() {
  if (view === 'map' && G.roof) {
    const r = pathArr(G.roof), w = pathArr(G.wall); if (r.length < 3) return null;
    const lat0 = r[0].lat(), lng0 = r[0].lng(), R = 6371008.8 * M2FT, k = Math.PI / 180, c = Math.cos(lat0 * k);
    const f = p => [(p.lng() - lng0) * k * R * c, -(p.lat() - lat0) * k * R];
    return { roof: r.map(f), wall: w.length > 2 ? w.map(f) : null, at: p => { const q = onMap(p); return f({ lat: () => q.lat, lng: () => q.lng }) } };
  }
  if (!S || S.P.length < 3) return null;
  return { roof: S.P.map(p => [ftOf(p[0]), ftOf(p[1])]), wall: wallPx().map(p => [ftOf(p[0]), ftOf(p[1])]), at: p => [ftOf(p[0]), ftOf(p[1])] };
}
const PIC_MAX = 60000, PIC_EDGE = 20; // characters a copied picture may take; ft of yard kept around the house
// The lidar picture around the house, redrawn north up in the outline's own feet so 1 ft on the graph is 1 ft in the picture. at: photo pixel -> feet
function roofPic(sh) {
  if (!S || !base || !sh.at || !S.res.rgb.bands) return null;
  const { w, h } = S.res.rgb, a = sh.at([0, 0]), b = sh.at([w, 0]), c = sh.at([0, h]), all = sh.roof.concat(sh.wall || []);
  const lo = i => Math.min(...all.map(p => p[i])) - PIC_EDGE, hi = i => Math.max(...all.map(p => p[i])) + PIC_EDGE, x = lo(0), y = lo(1), W = hi(0) - x, H = hi(1) - y;
  for (let k = Math.min(5, 640 / Math.max(W, H)), q = .8; q > .3; k *= .85, q -= .08) {
    const cv = document.createElement('canvas'); cv.width = Math.round(W * k); cv.height = Math.round(H * k); const kx = cv.width / W, ky = cv.height / H, g = cv.getContext('2d');
    g.fillStyle = '#16191c'; g.fillRect(0, 0, cv.width, cv.height); g.imageSmoothingQuality = 'high';
    g.setTransform((b[0] - a[0]) / w * kx, (b[1] - a[1]) / w * ky, (c[0] - a[0]) / h * kx, (c[1] - a[1]) / h * ky, (a[0] - x) * kx, (a[1] - y) * ky); g.drawImage(base, 0, 0);
    const src = cv.toDataURL('image/jpeg', q); if (/^data:image\/jpeg/.test(src) && src.length <= PIC_MAX) return { src, x, y, w: W, h: H };
  }
  return null;
}
function graphText(withPic) {
  const sh = S && S.res.ld ? shapeFt() : null; if (!sh) return notesText(); // only a lidar outline leaves this page
  const all = sh.roof.concat(sh.wall || []), cx = (Math.min(...all.map(p => p[0])) + Math.max(...all.map(p => p[0]))) / 2, cy = (Math.min(...all.map(p => p[1])) + Math.max(...all.map(p => p[1]))) / 2;
  const q = P => P && P.map(p => [Math.round((p[0] - cx) * 100) / 100, Math.round((p[1] - cy) * 100) / 100]);
  const gut = (view === 'map' && G.roof ? G.gut : S.gut) || [];
  const conf = last && last.conf ? { score: last.conf.score, tier: last.conf.tier } : null; // tier tells the graph whether to auto-fill
  let pic = null; if (withPic) try { pic = roofPic(sh) } catch (e) {} // no picture is better than no numbers
  const n2 = v => Math.round(v * 100) / 100;
  return notesText() + (pic ? '\nMM-PHOTO ' + JSON.stringify({ v: 1, x: n2(pic.x - cx), y: n2(pic.y - cy), w: n2(pic.w), h: n2(pic.h), src: pic.src }) : '') + '\nMM-SHAPE ' + JSON.stringify({ v: 1, roof: q(sh.roof), wall: q(sh.wall), gut: sh.roof.map((_, i) => gut[i] !== false), walls: last && last.wallSet ? 'traced' : 'est', src: 'lidar', conf }); // src: The Inspector takes no outline without it
}
// Opened from the Property graph (#a=...&ret=1): send the numbers and outlines back to the graph window after every measure
// or edit, so the graph fills in by itself. Only the page that opened this one receives it.
let RET = false;
function sendToGraph() { try { if (!RET || !window.opener || window.opener.closed || !S) return false; window.opener.postMessage({ type: 'magic-measure-shape', v: 1, text: graphText() }, '*'); return true } catch (e) { return false } }
async function copyGraph() { confirmGutters(); const t = graphText(true); status(await copyText(t) ? 'Copied' + (t.includes('MM-PHOTO ') ? ' with the roof picture' : '') + '. In the Property graph, tap Totals, then Paste Magic Measure numbers.' : 'Copy was blocked.') }
async function copyNotes() { confirmGutters(); status(await copyText(notesText()) ? 'Copied. Paste or type these into Notes Builder.' : 'Copy was blocked.') }
async function copyPic() { const m = mode, keep = meas; mode = 'pic'; draw(); try { const b = await new Promise(r => $('cv').toBlob(r, 'image/png')); await navigator.clipboard.write([new ClipboardItem({ 'image/png': b })]); status('Picture copied.') } catch (e) { status('This browser blocked copying the picture. Take a screenshot instead.', true) } mode = m; meas = keep; draw() }

// ---- live Google map: Satellite shows the roof edge, the white walls sit inside it ----
let view = 'photo', G = {}, gmLoad = null;
function loadMaps() {
  if (window.google && google.maps && google.maps.geometry) return Promise.resolve();
  if (gmLoad) return gmLoad;
  gmLoad = new Promise((ok, bad) => {
    window.__gmReady = ok;
    window.gm_authFailure = () => { gmLoad = null; const m = 'Google refused the live map. Turn on "Maps JavaScript API" in Google Cloud and allow it on your key, then reload this page.'; bad(new Error(m)); if (view === 'map') { showView('photo'); status(m, true) } };
    const sc = document.createElement('script');
    sc.src = 'https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(key) + '&libraries=geometry&v=weekly&loading=async&callback=__gmReady';
    sc.async = true; sc.onerror = () => { gmLoad = null; bad(new Error('Could not load Google Maps. Check your connection.')) };
    document.head.appendChild(sc);
  });
  return gmLoad;
}
const LL = o => new google.maps.LatLng(o.lat, o.lng);
const pathArr = pg => pg.getPath().getArray();
const ringLen = a => a.length < 2 ? 0 : google.maps.geometry.spherical.computeLength(a.concat([a[0]])) * M2FT;
const ringArea = a => a.length < 3 ? 0 : google.maps.geometry.spherical.computeArea(a) * M2SQFT;
function mapMeasures() {
  const r = pathArr(G.roof), w = pathArr(G.wall), sp = google.maps.geometry.spherical;
  return { src: 'map', wallSet: G.wallSet, wallFP: false, edited: G.edited, gut: G.gut, sides: r.map((p, i) => sp.computeDistanceBetween(p, r[(i + 1) % r.length]) * M2FT), roofLF: ringLen(r), roofSF: ringArea(r), wallLF: ringLen(w), wallSF: ringArea(w) };
}
async function showView(v) {
  ['photo', 'map'].forEach(k => $('v-' + k).setAttribute('aria-pressed', String(k === v)));
  if (v === 'photo') { view = 'photo'; $('cvbox').hidden = false; $('mapbox').hidden = true; if (S) { draw(); report() } return }
  if (!S || S.P.length < 3) return false;
  try { status('Loading the live map…'); await loadMaps() } catch (e) { status(e.message + ' Showing the lidar view instead.', true); showView('photo'); return false }
  view = 'map'; $('cvbox').hidden = true; $('mapbox').hidden = false;
  if (G.res !== S.res) buildMap(); else google.maps.event.trigger(G.map, 'resize');
  status('To fix the outline, tap Roof edge or Walls.'); report(); return true;
}
function buildMap() {
  G.res = S.res; G.gut = S.gut.slice(); G.wallSet = !!S.wall; G.edited = roofEdited(); G.moving = false;
  const roofLL = S.P.map(p => LL(onMap(p))), wallLL = wallPx().map(p => LL(onMap(p)));
  const b = new google.maps.LatLngBounds(); roofLL.forEach(p => b.extend(p));
  if (!G.map) {
    G.map = new google.maps.Map($('gmap'), { mapTypeId: 'satellite', tilt: 0, heading: 0, rotateControl: false, mapTypeControl: false, streetViewControl: false, fullscreenControl: true, clickableIcons: false, gestureHandling: 'greedy', maxZoom: 22, disableDoubleClickZoom: true });
    G.map.addListener('click', e => mapClick(e.latLng));
  }
  [G.roof, G.wall, G.meas].forEach(o => o && o.setMap(null)); (G.noGut || []).forEach(o => o.setMap(null)); G.noGut = [];
  G.roof = new google.maps.Polygon({ map: G.map, paths: roofLL, strokeColor: EDGE, strokeOpacity: 0, strokeWeight: 3, fillOpacity: 0, zIndex: 2 });
  G.wall = new google.maps.Polygon({ map: G.map, paths: wallLL, strokeColor: '#ffffff', strokeWeight: 2, fillColor: '#ffffff', fillOpacity: .08, zIndex: 1 });
  G.meas = new google.maps.Polyline({ map: G.map, path: [], strokeColor: '#5ab0ff', strokeWeight: 3, zIndex: 3 }); G.measPts = [];
  watchPath(G.roof, 'roof'); watchPath(G.wall, 'wall');
  [G.roof, G.wall].forEach(pg => pg.addListener('click', e => polyClick(pg, e))); watchSlide();
  fitHouse(roofLL, b); mapTool(''); mapType('satellite'); mapLabels();
}
// What you change on the live map goes back into S after every edit, so the Lidar view, Copy picture and the archive have it too.
function fromMap() {
  if (!G.roof || G.res !== S.res) return; const o = S.off || [0, 0], px = pg => pathArr(pg).map(p => ll2px({ lat: p.lat() - o[0], lng: p.lng() - o[1] }, S.res));
  if (G.edited) S.P = px(G.roof); S.gut = G.gut.slice(); S.wall = G.wallSet ? px(G.wall) : null;
}
// Zoom so the house fills the map (Devon, Dec 17 2026: about twice as close as fitBounds' padded fit). fitBounds only steps whole
// zoom levels with padding, which often leaves the house at half the frame; work the zoom out directly with a few pixels of margin.
function fitHouse(ll, b) {
  const el = $('gmap'), W = el.clientWidth, H = el.clientHeight; if (!W || !H || !G.map.setCenter || ll.length < 2) return G.map.fitBounds(b, 8);
  const x = p => (p.lng() + 180) / 360 * 256, y = p => { const s = Math.sin(p.lat() * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256 };
  const xs = ll.map(x), ys = ll.map(y), w0 = Math.max(...xs) - Math.min(...xs), h0 = Math.max(...ys) - Math.min(...ys), m = 12;
  const z = Math.floor(Math.log2(Math.min((W - 2 * m) / Math.max(w0, 1e-9), (H - 2 * m) / Math.max(h0, 1e-9))));
  G.map.setCenter(b.getCenter ? b.getCenter() : ll[0]); G.map.setZoom(Math.max(17, Math.min(21, z))); // past 21 satellite imagery often goes blank
}
function mapLabels() {
  if (!G.map || !google.maps.OverlayView) return; // older Maps scripts: no labels, nothing else changes
  if (!G.lab) { class Lab extends google.maps.OverlayView {
      onAdd() { this.div = document.createElement('div'); this.div.className = 'mmlab'; this.getPanes().overlayLayer.appendChild(this.div) }
      onRemove() { if (this.div) this.div.remove(); this.div = null }
      draw() { const pr = this.getProjection(); if (!this.div || !pr || !G.roof) return;
        const tsz = t => [t.length * 7.6, 15], sp = google.maps.geometry.spherical, px = a => a.map(p => { const q = pr.fromLatLngToDivPixel(p); return [q.x, q.y] }), r = pathArr(G.roof), w = pathArr(G.wall), len = a => i => sp.computeDistanceBetween(a[i], a[(i + 1) % a.length]) * M2FT;
        const R = sideLabels(px(r), len(r), 1, 5, tsz).map(o => Object.assign(o, { c: G.gut[o.i] === false ? 'n' : 'g' })),
          same = w.length === r.length && w.every((p, i) => p.lat() === r[i].lat() && p.lng() === r[i].lng()),
          Wl = same || w.length < 3 ? [] : sideLabels(px(w), len(w), -1, 5, tsz).map(o => Object.assign(o, { c: 'w' }));
        this.div.innerHTML = R.concat(Wl).map(o => '<span class="' + o.c + '" style="left:' + o.x.toFixed(1) + 'px;top:' + o.y.toFixed(1) + 'px">' + esc(o.t) + '</span>').join('') } }
    G.lab = new Lab(); }
  if (G.lab.getMap() !== G.map) G.lab.setMap(G.map); else G.lab.draw();
}
function watchPath(pg, which) {
  const p = pg.getPath(), on = kind => () => {
    if (G.moving) return; // sliding the whole outline changes no size
    if (which === 'wall') G.wallSet = true; else G.edited = true;
    if (which === 'roof' && !G.wallSet) { const P = pathArr(G.roof).map(q => ll2px({ lat: q.lat(), lng: q.lng() }, S.res)); if (P.length >= 3) { G.wall.setPath(inset(P, OVER / S.f).map(q => LL(px2ll(q, S.res)))); watchPath(G.wall, 'wall') } } // the walls go with the roof
    if (which === 'roof' && kind === 'insert') { /* keep gutter flags lined up with edges */ }
    syncGut(); drawNoGut(); mapLabels(); report();
  };
  p.addListener('set_at', on('set')); p.addListener('insert_at', i => { if (which === 'roof') G.gut.splice(i, 0, G.gut[i - 1] !== false); on('insert')() }); p.addListener('remove_at', i => { if (which === 'roof') G.gut.splice(Math.max(0, i - 1), 1); on('remove')() });
}
// Move outline: drag the roof edge or the walls and both go together, same shape and size.
function watchSlide() {
  const both = [G.roof, G.wall]; both.forEach((pg, i) => { let was = null; const other = both[1 - i];
    pg.addListener('dragstart', () => { G.moving = true; was = both.map(pathArr); other.setOptions({ visible: false }); if (G.lab) G.lab.setMap(null) });
    pg.addListener('dragend', () => { if (!was) return; const from = was[i][0], to = pathArr(pg)[0], a = to.lat() - from.lat(), b = to.lng() - from.lng();
      both.forEach((q, j) => { const path = q.getPath(); was[j].forEach((p, n) => path.setAt(n, LL({ lat: p.lat() + a, lng: p.lng() + b }))) });
      was = null; other.setOptions({ visible: true }); S.off = [(S.off ? S.off[0] : 0) + a, (S.off ? S.off[1] : 0) + b]; setTimeout(() => { G.moving = false; drawNoGut(); mapLabels(); report() }, 0) }) });
}
function syncGut() { const n = G.roof.getPath().getLength(); while (G.gut.length < n) G.gut.push(true); G.gut.length = n }
function drawNoGut() {
  (G.noGut || []).forEach(o => o.setMap(null)); G.noGut = [];
  const r = pathArr(G.roof); r.forEach((p, i) => { if (G.gut[i] === false) G.noGut.push(new google.maps.Polyline({ map: G.map, path: [p, r[(i + 1) % r.length]], strokeColor: '#ff9f43', strokeWeight: 5, zIndex: 4, clickable: false })) });
}
function nearestEdge(a, ll) {
  const proj = p => [(p.lng() - ll.lng()) * 111320 * Math.cos(ll.lat() * Math.PI / 180), (p.lat() - ll.lat()) * 111320];
  let bi = -1, bd = Infinity; a.forEach((p, i) => { const d = segDist([0, 0], proj(p), proj(a[(i + 1) % a.length])); if (d < bd) { bd = d; bi = i } }); return bi;
}
function polyClick(pg, e) {
  if (G.tool === 'meas') return mapClick(e.latLng);
  if (G.tool === 'del' && e.vertex != null) { if (pg.getPath().getLength() > 3) pg.getPath().removeAt(e.vertex); return }
  if (G.tool === 'gut' && pg === G.roof) { const i = nearestEdge(pathArr(G.roof), e.latLng); if (i >= 0) { G.gut[i] = G.gut[i] === false; drawNoGut(); mapLabels(); report() } }
}
function mapClick(ll) {
  if (G.tool !== 'meas') return;
  if (G.measPts.length >= 2) G.measPts = []; G.measPts.push(ll); G.meas.setPath(G.measPts);
  if (G.measPts.length === 2) { const d = google.maps.geometry.spherical.computeDistanceBetween(G.measPts[0], G.measPts[1]) * M2FT; $('maphint').textContent = 'Distance: ' + fmtL(d) + '. Tap again to start a new one.' }
  else $('maphint').textContent = 'Now tap the second point.';
}
function mapTool(t) {
  G.tool = t; ['slide', 'roof', 'wall', 'gut', 'del', 'meas'].forEach(k => $('t-' + k).setAttribute('aria-pressed', String(k === t)));
  G.roof.setEditable(t === 'roof' || t === 'del'); G.wall.setEditable(t === 'wall' || t === 'del');
  G.roof.setOptions({ clickable: showsEdge(t), draggable: t === 'slide', strokeOpacity: showsEdge(t) ? 1 : 0 }); G.wall.setOptions({ clickable: t === 'wall' || t === 'del' || t === 'slide', draggable: t === 'slide' });
  if (t !== 'meas') { G.measPts = []; G.meas.setPath([]) }
  $('maphint').textContent = { '': 'Outline off the roof? Tap Move outline. To change its shape, tap Roof edge or Walls.', slide: 'Drag the outline onto the roof. The sizes stay the same.', roof: 'Drag the yellow corners onto the roof edge on Satellite. The white wall line follows. Drag a small middle dot to add a corner.', wall: 'Drag the white corners onto the walls, just inside the roof edge. This becomes your structure LF. Until you do, the white line follows the roof edge.', gut: 'Tap a yellow roof edge to switch gutter on/off.', del: 'Tap a corner to remove it.', meas: 'Tap two points on the map to measure.' }[t];
  if ((t === 'roof' || t === 'slide' || t === 'wall') && G.type !== 'satellite') mapType('satellite');
}
function mapType(t) { G.type = t; G.map.setMapTypeId(t); if (t === 'roadmap' && G.map.getZoom() < 19) G.map.setZoom(19); ['satellite', 'roadmap'].forEach(k => $('mt-' + k).setAttribute('aria-pressed', String(k === t))) }
function resetMap() { if (S) { toLidar(); buildMap(); report(); status('Live map outline reset.') } }

// ---- gutters: the roofline is the gutter line (Devon, Dec 22 2026), so every roof edge counts until you tap it off with Gutters on/off.
// The marks you leave on a house are still kept on this device (learnFrom), as before.
const allGutters = P => P.length >= 3 ? P.map(() => true) : [];
const LEARNK = 'am-learn';
function edgeFeatures(P, res) { // P in picture pixels; returns one feature per edge
  return P.map((a, i) => { const b = P[(i + 1) % P.length], lenFt = Math.hypot(b[0] - a[0], b[1] - a[1]) * res.rgb.px * M2FT; return { lenFt, key: 'none' + (lenFt < 8 ? 's' : '') } });
}
function learned() { try { return JSON.parse(localStorage.getItem(LEARNK)) || {} } catch (e) { return {} } }
function learnStats() { const H = learned(), b = {}; Object.values(H).forEach(h => h.forEach(([k, g]) => { const t = b[k] || (b[k] = { g: 0, n: 0 }); t.n++; if (g) t.g++ })); return { b, houses: Object.keys(H).length } }
function learnFrom(label, P, gut, res) { // remember this house's final gutter marks
  if (!P || P.length < 3) return; const F = edgeFeatures(P, res), H = learned();
  H[label] = F.map((f, i) => [f.key, gut[i] !== false ? 1 : 0]);
  try { localStorage.setItem(LEARNK, JSON.stringify(H)) } catch (e) {}
}
function currentEdgesPx() { // outline of whichever view is in use, in rgb pixels
  if (view === 'map' && G.roof) return pathArr(G.roof).map(p => ll2px({ lat: p.lat(), lng: p.lng() }, S.res));
  return S.P;
}
function confirmGutters() { if (!S || !last) return; learnFrom(last.label, currentEdgesPx(), view === 'map' && G.roof ? G.gut : S.gut, S.res) }

// ---- error estimate: each known weakness adds to a ± band (root-sum-square); your saved test houses calibrate it
function errorBand(res, m) {
  const why = [], D = res.ld, base = m.edited ? 3 : D.band; why.push([base, m.edited ? 'outline fixed by hand' : 'lidar, about ' + D.dens.toFixed(1) + ' points per square meter on this roof']);
  let lf;
  if (m.wallSet) lf = Math.sqrt(base * base + 1); // walls traced on the live map
  else if (CAL) { lf = Math.max(CAL.loo, Math.sqrt(base * base * 0.25 + CAL.loo * CAL.loo)); why.push([CAL.loo, 'calibrated on your ' + CAL.n + ' checked houses (overhang ' + CAL.over + ' ft)']) }
  else lf = Math.sqrt(base * base + 9); // fixed 1.25 ft overhang guess, not calibrated yet
  const gut = Math.sqrt(base * base + (m.gut.length && !learnStats().houses ? 6 * 6 : 3 * 3));
  return { lf: Math.max(2, lf), sf: Math.max(3, lf * 2), gut: Math.max(2, gut), roof: Math.max(2, base), own: 0, why };
}
// ---- confidence: 0–100 score per measurement and the tier that decides how it is used ----
// Score starts from the structure error band (100 − 2 × ±%), then hard flags cap it, so a known-bad
// measurement can never score high just because its error band looks small.
// Tiers (cut-offs in CUTS): auto numbers may fill the graph and notes without a site check; check: verify one wall on site;
// manual: do not quote, measure by hand.
const TIER = { auto: 'Auto-fill', check: 'Check on site', manual: 'Measure by hand' };
// Cut-offs between tiers. 80/55 are starting values; "Use suggested cut-offs" in the accuracy report refits them from your saved houses.
let CUTS = { auto: 80, check: 55 };
try { const c = JSON.parse(localStorage.getItem('am-cuts')); if (c && c.auto > c.check && c.check >= 0 && c.auto <= 101) CUTS = { auto: +c.auto, check: +c.check } } catch (e) {}
// Fit cut-offs to real misses. rows: [{ score, miss }] with miss = % your on-site structure LF was off. A cut is the lowest score where
// every house at or above it missed by no more than the limit (auto: 8%, check: 15%). Needs 8 houses. null cut = nothing earned that tier yet.
function tierFit(rows, autoMax = 8, checkMax = 15) {
  if (rows.length < 8) return null;
  const S = rows.slice().sort((a, b) => b.score - a.score);
  const cut = max => { let c = null; for (let i = 0; i < S.length; i++) { if (Math.abs(S[i].miss) > max) break; if (i === S.length - 1 || S[i + 1].score !== S[i].score) c = S[i].score } return c };
  const a = cut(autoMax), k = cut(checkMax);
  return { n: S.length, auto: a == null ? 101 : a, check: Math.min(k == null ? 101 : k, a == null ? 101 : a) };
}
function confidence(res, m, E) {
  const why = [];
  let s = 100 - 2 * E.lf, cap = 100;
  const limit = (c, t) => { cap = Math.min(cap, c); why.push(t) };
  if (!m.edited) res.ld.limits.forEach(([c, t]) => limit(c, t.replace(/\.$/, '')));
  if (!m.wallSet) {
    if (CAL) limit(85, 'walls estimated, calibrated on ' + CAL.n + ' of your houses');
    else limit(60, 'walls estimated, not calibrated yet');
  }
  if (m.gut.length && !learnStats().houses) { s -= 5; why.push('gutters counted on every roof edge, no saved houses yet') }
  const score = Math.round(Math.max(0, Math.min(100, s, cap)));
  return { score, tier: score >= CUTS.auto ? 'auto' : score >= CUTS.check ? 'check' : 'manual', why };
}
// Devon, Dec 26 2026: "Always use lower likely range for magic measure measurements". Every measurement shown, copied or sent is the low end of
// its likely range. What it learns from (calibration, the archive) stays the measurement itself, or it would learn the low end twice.
const low = (v, p) => (v || 0) * (1 - Math.min(50, p) / 100);
const rng = (v, p) => nE(low(v, p)) + '–' + nE(v * (1 + p / 100));
const LOWNOTE = 'All numbers are the low end of the likely range.'; // The Inspector looks for "low end of the likely range", so it doesn't take the low end again

// ---- address book: addresses from the Prospector's report files, kept only in this browser (never uploaded) ----
const BOOKK = 'am-book';
function book() { try { return JSON.parse(localStorage.getItem(BOOKK)) || [] } catch (e) { return [] } }
const H = s => String(s == null ? '' : s).trim().toLowerCase().replace(/[^a-z0-9]/g, '');
function rowsToBook(rows) { // rows[0] = header row of a company report (same columns the Prospector reads)
  if (!rows || rows.length < 2) return [];
  let hi = rows.findIndex((r, i) => i < 12 && Array.isArray(r) && r.filter(c => /addr|city|zip|street/i.test(String(c || ''))).length >= 2); if (hi < 0) return [];
  const hd = rows[hi].map(H), col = (...names) => { for (const n of names) { const i = hd.indexOf(n); if (i >= 0) return i } return -1 };
  const c = { num: col('siteaddressstreetnumber', 'streetnumber'), st: col('siteaddressstreetname', 'streetname'), suf: col('siteaddressstreetsuffix', 'streetsuffix'),
    full: col('siteaddress', 'address', 'contactaddress', 'serviceaddress', 'addressline1', 'street'), city: col('siteaddresscity', 'city', 'sitecity'), state: col('siteaddressstate', 'state'), zip: col('siteaddresszip', 'zip', 'zipcode', 'postalcode'),
    fn: col('sitefirstname', 'firstname', 'accountfirstname'), ln: col('sitelastname', 'lastname', 'accountlastname'), nm: col('customername', 'accountname', 'sitename', 'thename', 'name', 'sitebusinessname', 'accountbusinessname') };
  const v = (r, i) => i >= 0 && r[i] != null ? String(r[i]).trim() : '', out = [];
  for (const r of rows.slice(hi + 1)) { if (!Array.isArray(r)) continue;
    let street = v(r, c.num) && v(r, c.st) ? [v(r, c.num), v(r, c.st), v(r, c.suf)].filter(Boolean).join(' ') : v(r, c.full); if (!/\d/.test(street)) continue;
    let zip = v(r, c.zip).replace(/\.0$/, ''); if (/^\d{4}$/.test(zip)) zip = '0' + zip;
    const addr = [street, v(r, c.city), [v(r, c.state) || (v(r, c.city) ? 'NJ' : ''), zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    const name = v(r, c.fn) || v(r, c.ln) ? [v(r, c.fn), v(r, c.ln)].filter(Boolean).join(' ') : v(r, c.nm);
    out.push([addr.replace(/\s+/g, ' '), name.replace(/\s+/g, ' ')]) }
  return out;
}
function parseCSV(t) { const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < t.length; i++) { const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { f += '"'; i++ } else q = false } else f += ch }
    else if (ch === '"') q = true; else if (ch === ',' || ch === '\t') { row.push(f); f = '' } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = '' } else f += ch }
  if (f || row.length) { row.push(f); rows.push(row) } return rows }
async function unzip(buf) { // minimal .zip reader (stored + deflate) for .xlsx files
  const d = new DataView(buf), u8 = new Uint8Array(buf), files = {}; let e = buf.byteLength - 22; while (e > 0 && d.getUint32(e, true) !== 0x06054b50) e--;
  let p = d.getUint32(e + 16, true); const n = d.getUint16(e + 10, true), td = new TextDecoder();
  for (let k = 0; k < n; k++) { const m = d.getUint16(p + 10, true), cs = d.getUint32(p + 20, true), nl = d.getUint16(p + 28, true), xl = d.getUint16(p + 30, true), cl = d.getUint16(p + 32, true), lo = d.getUint32(p + 42, true), name = td.decode(u8.subarray(p + 46, p + 46 + nl));
    files[name] = { m, cs, lo }; p += 46 + nl + xl + cl }
  return async name => { const f = files[name]; if (!f) return null; const ln = d.getUint16(f.lo + 26, true), lx = d.getUint16(f.lo + 28, true), data = u8.subarray(f.lo + 30 + ln + lx, f.lo + 30 + ln + lx + f.cs);
    if (f.m === 0) return td.decode(data); const s = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')); return td.decode(await new Response(s).arrayBuffer()) };
}
async function readXlsx(buf) {
  const get = await unzip(buf), xml = s => new DOMParser().parseFromString(s, 'application/xml');
  const ss = await get('xl/sharedStrings.xml'), strs = ss ? [...xml(ss).getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent).join('')) : [];
  const wb = xml(await get('xl/workbook.xml') || ''), rels = xml(await get('xl/_rels/workbook.xml.rels') || ''), first = wb.getElementsByTagName('sheet')[0];
  let path = 'xl/worksheets/sheet1.xml'; if (first) { const id = first.getAttribute('r:id'), rel = [...rels.getElementsByTagName('Relationship')].find(r => r.getAttribute('Id') === id); if (rel) path = 'xl/' + rel.getAttribute('Target').replace(/^\/?xl\//, '') }
  const sh = xml(await get(path) || ''), rows = [];
  for (const r of sh.getElementsByTagName('row')) { const row = []; for (const c of r.getElementsByTagName('c')) { const ref = c.getAttribute('r') || '', col = ref.replace(/\d+/g, '').split('').reduce((t, ch) => t * 26 + ch.charCodeAt(0) - 64, 0) - 1, t = c.getAttribute('t'), vEl = c.getElementsByTagName('v')[0], isEl = c.getElementsByTagName('is')[0];
      row[col] = t === 's' ? strs[+vEl.textContent] : t === 'inlineStr' ? (isEl ? isEl.textContent : '') : vEl ? vEl.textContent : '' } rows.push(row) }
  return rows;
}
async function importFile(file) {
  const nm = file.name.toLowerCase(); let found = [];
  if (nm.endsWith('.xlsx')) found = rowsToBook(await readXlsx(await file.arrayBuffer()));
  else if (nm.endsWith('.json')) { const j = JSON.parse(await file.text()); // Prospector shape {files:{name:[rows]}} or any rows array
    const sets = j && j.files ? Object.values(j.files) : Array.isArray(j) ? [j] : []; sets.forEach(rows => { found = found.concat(rowsToBook(rows)) }) }
  else found = rowsToBook(parseCSV(await file.text()));
  return found;
}
function addToBook(found) {
  const B = book(), seen = new Map(B.map(b => [H(b[0]), b])); let added = 0;
  found.forEach(([a, n]) => { const k = H(a); if (!k) return; const old = seen.get(k); if (!old) { const e = [a, n]; B.push(e); seen.set(k, e); added++ } else if (n && !old[1]) old[1] = n });
  try { localStorage.setItem(BOOKK, JSON.stringify(B)) } catch (e) { status('This browser is out of room for the address book.', true) }
  showBook(); return added;
}
function pasteToBook(t) { const lines = t.split(/\n+/).map(s => s.trim()).filter(s => /\d/.test(s)); if (lines.length && /addr|street|city|zip/i.test(lines[0] + t.split('\n')[0])) return addToBook(rowsToBook(parseCSV(t))); return addToBook(lines.map(l => [l, ''])) }
function showBook() { const n = book().length; $('bookn').textContent = n ? n.toLocaleString('en-US') + ' addresses saved on this device' : 'No addresses loaded yet' }
function suggest() { // type-ahead: matches street, town, zip or customer name; top 40
  const q = $('addr').value.trim().toLowerCase(), dl = $('booklist'); if (q.length < 2) { dl.innerHTML = ''; return }
  const words = q.split(/\s+/), out = [];
  for (const [a, n] of book()) { const hay = (a + ' ' + n).toLowerCase(); if (words.every(w => hay.includes(w))) { out.push([a, n]); if (out.length >= 40) break } }
  dl.innerHTML = out.map(([a, n]) => '<option value="' + esc(a) + '">' + esc(n) + '</option>').join('');
}

// Shown with every result, so a screenshot tells which version measured. Change it together with ?v= in index.html, which makes phones load the new file.
const VER = '12/28 B';
let busy = false;
// One address to one house from lidar. Used by Measure and by the Prospector's lists, so both follow the same rules. There is no other source: with no roof in the lidar there is no number.
const NOROOF = 'No roof found in the lidar at this address. It may be under trees or newer than the survey. Measure by hand.';
async function run(e) {
  e && e.preventDefault(); if (busy) return; const addr = $('addr').value.trim().split(' — ')[0]; if (!addr) return;
  if (!key) return showKey(true);
  busy = true; $('go').disabled = true; $('out').innerHTML = ''; $('cvwrap').hidden = true; RUN = null;
  try {
    status('Finding the address…'); const g = await geocode(addr);
    status('Reading lidar…'); const h = await LidarRead.house(g, status), rec = FRESH ? null : await houseGet(g.label), res = lidarRes(g.label, g, h, rec && rec.final && rec.final.ld && rec.pick || null), ol = res.ol;
    RUN = { t: Date.now(), addr, auto: null };
    $('cvwrap').hidden = false; G.res = null; view = 'photo'; $('cvbox').hidden = false; $('mapbox').hidden = true; ['photo', 'map'].forEach(k => $('v-' + k).setAttribute('aria-pressed', String(k === 'photo'))); setup(res); $('v-map').disabled = !ol;
    if (!ol) { last = null; RUN = null; draw(); setMode('pick'); status(NOROOF + ' If you can see the house on the picture, tap it.', true); return }
    const back = restoreShape(rec, res); if (back) { RUN.restored = true; RUN.auto = rec.auto || null }
    draw(); report();
    const say = back ? 'Opened from your archive (last measured ' + dstr(rec.updated) + '), with your outline as you left it. To start over from lidar, tick "Start over from lidar" and tap Measure. ' : rec && rec.final && !rec.final.ld ? 'Measured again from lidar; the older number came from Google. ' : '';
    if (await showView('map')) status(say + 'Live map: the outline is from lidar. Satellite is only there to look at. Wrong house? Tap Lidar view, then Pick building.');
    else status(say + 'Done. Wrong house? Tap Pick building.');
  } catch (err) { status(err.message || 'Something went wrong.', true) }
  finally { busy = false; $('go').disabled = false; FRESH = false; if ($('fresh')) $('fresh').checked = false }
}

// ---- QUICK MEASURE + BATCH (Devon, Dec 21 2026: "pre estimates automatically on accounts when button is pressed ... all accounts
// with confidence rate, I don't want to copy or paste") ----
// The Prospector's "Pre-estimate all" and "Photo check" open this page with their address list. After you tap Start, each address gets the
// same lidar measure as the Measure button (Devon, Dec 27 2026: lidar only, "make sure it is free"). Nothing here goes to Google and no key is needed: the
// address comes from New Jersey's free lookup. Results go back as one file. They are not saved to the archive, so they never change the calibration.
const BATCH_MAX = 10000, MB_EACH = 5; // MB of lidar an average house reads
// lo: 1 = wall, sf, roof and gut are already the low end of the likely range. ph: 1 tells the Prospector to use this score as it is. ga 0: no Google roof size.
const quickEven = r => { const l = (v, p) => ev(r.lo ? v : low(v, p || 0)), roof = l(r.roof, r.gutE); return Object.assign({}, r, { wall: l(r.wall, r.wallE), sf: l(r.sf, r.sfE), roof, gut: roof, roofSF: ev(r.roofSF), ga: 0, lo: 1 }) };
async function listMeasure(addr) {
  const A = await LidarRead.findAddress(addr), z = (addr.match(/\b\d{5}\b(?!.*\b\d{5}\b)/) || [''])[0], hit = A.length < 2 ? A : A.filter(a => z && a.label.includes(z)); if (hit.length !== 1) throw new Error(A.length ? 'More than one place has this address. Measure it on its own.' : 'Address not found. Measure it on its own.');
  const g = Object.assign({ rough: !hit[0].exact }, hit[0]), res = lidarRes(g.label, g, await LidarRead.house(g), null, true); if (!res.ol) throw new Error(NOROOF);
  const f = res.rgb.px * M2FT, P = res.ol.px, W = inset(P, OVER / f), ft = L => L.map(p => [p[0] * f, p[1] * f]), m = { src: 'photo', wallSet: false, edited: false, gut: allGutters(P), roofLF: perim(ft(P)), roofSF: area(ft(P)), wallLF: perim(ft(W)), wallSF: area(ft(W)) };
  const E = errorBand(res, m), CF = confidence(res, m, E), mid = k => P.reduce((t, p) => t + p[k], 0) / P.length - res.mw / 2, mlat = 111320, wk = (g.lat - mid(1) * res.rgb.px / mlat).toFixed(5) + ',' + (g.lng + mid(0) * res.rgb.px / (mlat * Math.cos(g.lat * Math.PI / 180))).toFixed(5); // wk: where this roof is; the Prospector uses it to see accounts that share a building
  return quickEven({ label: g.label, wk, src: 'lidar', ld: 1, ph: 1, flown: res.ld.flown, wall: m.wallLF, wallE: Math.round(E.lf), sf: m.wallSF, sfE: Math.round(E.sf), roof: m.roofLF, gutE: Math.round(E.gut), roofSF: m.roofSF, ga: 0, rise: Math.round(res.ld.slope * 12), q: '',
    conf: { score: CF.score, tier: CF.tier, why: ['lidar flown ' + res.ld.flown].concat(CF.why).slice(0, 5) } });
}
// The list arrives in the link (#pre=…), deflated and base64url, in parts of at most ~30,000 characters because Safari refuses
// very long addresses. The part after # never leaves the browser. Parts are kept on this device until all have arrived.
// Results stay on this device (am-pre) and go back to the Prospector as one file: "Save results for the Prospector".
const BQK = 'am-bq', PREK = 'am-pre', PRE_DAYS = 30;
const preKey = a => String(a || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); // same as the Prospector's address key
// Results are kept short: iPhone Safari gives a page about 2.6 million characters, and 6,400 full records need 3.8 million. Each house is one row of
// PF fields, and texts that repeat (reasons, flight dates) are kept once in w.
const PF = ['label', 'wk', 'wall', 'wallE', 'sf', 'sfE', 'roof', 'gutE', 'roofSF', 'gut', 'rise'];
function prePack(P) { const w = [], at = new Map(), i = t => { if (!at.has(t)) { at.set(t, w.length); w.push(t) } return at.get(t) }, p = {};
  for (const k in P) { const e = P[k]; if (!mine(e)) continue; const r = e.r; p[k] = e.ok ? [e.t, i(r.flown), r.conf.score, i(r.conf.tier), r.conf.why.map(i), ...PF.map(f => r[f])] : [e.t, i(e.err || '')] } return { v: 2, w, p } }
function preAll() { try { const o = JSON.parse(localStorage.getItem(PREK)); if (!o || typeof o !== 'object') return {}; if (o.v !== 2) return o; const P = {};
  for (const k in o.p) { const x = o.p[k]; P[k] = x.length > 2 ? { ok: 1, t: x[0], r: Object.assign({ src: 'lidar', ld: 1, ph: 1, ga: 0, lo: 1, flown: o.w[x[1]], conf: { score: x[2], tier: o.w[x[3]], why: x[4].map(n => o.w[n]) } }, Object.fromEntries(PF.map((f, n) => [f, x[5 + n]]))) } : { ok: 0, final: 1, ld: 1, t: x[0], err: o.w[x[1]] } } return P } catch (e) { return {} } }
let PRE = null; const preMap = () => PRE || (PRE = preAll());
let preSaveT = 0; function preSave() { clearTimeout(preSaveT); preSaveT = setTimeout(preKeep, 400) }
function preKeep() {
  const P = preMap(), put = () => { try { localStorage.setItem(PREK, JSON.stringify(prePack(P))); return true } catch (e) { return false } }; clearTimeout(preSaveT); if (put()) return true; // results from before lidar are not kept
  BATCH.full = true; batchSay('This browser is out of room to keep more results. Tap Save results for the Prospector now.', true); return false }
// does this saved result count? Only when it came from lidar
const mine = r => !!r && !!(r.ok ? r.r && r.r.ld : r.final && r.ld);
function bqGet() { try { const o = JSON.parse(localStorage.getItem(BQK)); return o && o.id ? o : null } catch (e) { return null } }
function bqSet(o) { try { localStorage.setItem(BQK, JSON.stringify(o)); return true } catch (e) { return false } }
async function unpackList(b64) {
  const s = b64.replace(/-/g, '+').replace(/_/g, '/'), bin = atob(s + '==='.slice((s.length + 3) % 4)), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const txt = await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  return txt.split('\n').map(a => a.replace(/\s+/g, ' ').trim().slice(0, 200)).filter(a => a && /\d/.test(a));
}
function batchLoad() { // the full list, once every part is here
  const q = bqGet(); if (!q) { BATCH.items = []; return } BATCH.photo = !!q.ph;
  const got = Object.keys(q.parts || {}).length; BATCH.parts = { got, n: q.n }; if (got < q.n) { BATCH.items = []; return }
  const seen = new Set(), items = []; for (let i = 1; i <= q.n; i++) for (const a of q.parts[i] || []) { const k = preKey(a); if (k && !seen.has(k)) { seen.add(k); items.push({ a }) } }
  BATCH.items = items.slice(0, BATCH_MAX); const P = preMap(), fresh = it => { const r = P[preKey(it.a)]; return mine(r) && Date.now() - r.t < PRE_DAYS * DAY };
  BATCH.todo = BATCH.items.filter(it => !fresh(it)); BATCH.i = 0; BATCH.done = BATCH.items.length - BATCH.todo.length;
}
function batchCounts() { const P = preMap(); let ok = 0, bad = 0; for (const it of BATCH.items) { const r = P[preKey(it.a)]; if (mine(r)) { if (r.ok) ok++; else bad++ } } BATCH.ok = ok; BATCH.bad = bad }
function batchDraw() {
  const box = $('batchbox'); if (!box) return; box.hidden = !BATCH.on; if (!BATCH.on) return; batchCounts();
  const n = BATCH.items.length, todo = (BATCH.todo || []).length - BATCH.i, mb = todo * MB_EACH;
  const P = BATCH.parts || { got: 0, n: 0 };
  box.innerHTML = '<h2>Pre-estimate from lidar: ' + (n ? n.toLocaleString('en-US') + ' address' + (n === 1 ? '' : 'es') : 'from the Prospector') + '</h2>' +
    (P.n && P.got < P.n ? '<p class="hint"><b>Part ' + P.got + ' of ' + P.n + ' received.</b> Go back to the Prospector and tap <b>Send part ' + (P.got + 1) + '</b>. The parts are kept on this device until all ' + P.n + ' are here.</p>' :
      n ? '<p class="hint">Each house gets the full lidar measure, the same as the Measure button. <b>It is free:</b> nothing goes to Google and no key is needed. Houses measured from lidar here in the last 30 days are reused' + (BATCH.done && !BATCH.running && BATCH.i === 0 ? ' (' + BATCH.done.toLocaleString('en-US') + ' already done)' : '') + '.</p>' +
        (todo > 0 ? '<p class="hint"><b>Use Wi-Fi: about ' + (mb >= 1000 ? (mb / 1000).toFixed(1) + ' GB' : mb + ' MB') + ' of lidar for the ' + todo.toLocaleString('en-US') + ' left.</b> Nothing is saved but the numbers. Keep this page open with the screen on. Best houses go first, so you can stop, save what is done and continue later.</p>' : '') : 
        '<p class="hint">Tap Pre-estimate all in the Prospector to send its addresses here.</p>') +
    (n ? '<p class="bprog"><progress max="' + n + '" value="' + BATCH.done + '"></progress> ' + BATCH.done.toLocaleString('en-US') + ' of ' + n.toLocaleString('en-US') + ' · ' + BATCH.ok.toLocaleString('en-US') + ' measured · ' + BATCH.bad.toLocaleString('en-US') + ' with no data</p>' : '') +
    (BATCH.why ? '<p class="status' + (BATCH.why.bad ? ' bad' : '') + '">' + esc(BATCH.why.t) + '</p>' : '') +
    '<div class="row">' + (BATCH.running ? '<button type="button" id="bstop">Stop</button>' : n && todo > 0 ? '<button type="button" class="pri" id="bgo">' + (BATCH.i || BATCH.done ? 'Continue' : 'Start') + '</button>' : '') +
    (n && BATCH.ok + BATCH.bad && !BATCH.running ? '<button type="button" ' + (todo > 0 ? '' : 'class="pri" ') + 'id="bsave">Save results for the Prospector</button>' : '') + (!BATCH.running ? '<button type="button" id="bclose">Close this list</button>' : '') + '</div>' +
    (n && BATCH.ok + BATCH.bad && !BATCH.running ? '<p class="hint">Then in the Prospector: Sell › Pre-estimates › <b>Load results</b>, and pick the file (it\'s in Downloads).</p>' : '');
  const go = $('bgo'), st = $('bstop'), sv = $('bsave'); if (go) go.onclick = () => batchRun(); if (st) st.onclick = () => { BATCH.stop = true; st.disabled = true; st.textContent = 'Stopping…' }; if (sv) sv.onclick = preDownload; const cl = $('bclose'); if (cl) cl.onclick = () => { try { localStorage.removeItem(BQK) } catch (e) {} BATCH.on = false; BATCH.items = []; BATCH.todo = []; BATCH.parts = null; batchDraw(); status('List closed. Results measured so far stay on this device for 30 days.') };
}
function batchSay(t, bad) { BATCH.why = t ? { t, bad: !!bad } : '' }
function preFile() { // one file for the Prospector: what it needs to price each address, nothing else
  const P = preMap(), items = [];
  for (const it of BATCH.items) { const r = P[preKey(it.a)]; if (!mine(r)) continue;
    items.push(r.ok ? Object.assign({ a: it.a }, quickEven(r.r), { t: r.t }) : { a: it.a, t: r.t, ld: 1, err: r.err || 'no data' }) }
  return { type: 'magic-measure-pre', v: 1, made: new Date().toISOString(), cuts: CUTS, items };
}
function preDownload() {
  const f = preFile(); if (!f.items.length) { batchSay('Nothing measured yet.'); batchDraw(); return }
  const d = new Date(), name = 'pre-estimates-lidar-' + d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + '.json';
  const url = URL.createObjectURL(new Blob([JSON.stringify(f)], { type: 'application/json' })), a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  batchSay('Saved ' + name + ' (' + f.items.length.toLocaleString('en-US') + ' addresses). In the Prospector: Sell › Pre-estimates › Load results.'); batchDraw();
}
async function batchRun() {
  if (BATCH.running || !BATCH.items.length) return;
  BATCH.running = true; BATCH.stop = BATCH.full = false; batchSay('Measuring…'); let lock = null; try { lock = await navigator.wakeLock.request('screen') } catch (e) {}
  batchDraw();
  let fatal = '', sayAt = 0; const P = preMap();
  const one = async it => {
    for (let tryN = 0; tryN < 3; tryN++) {
      try { const r = await listMeasure(it.a); P[preKey(it.a)] = { ok: 1, t: Date.now(), r }; preSave(); return }
      catch (e) { const msg = String(e && e.message || e);
        if (/failed \((429|5\d\d)\)|answered (429|5\d\d)|could not be reached/.test(msg) && tryN < 2) { await new Promise(r => setTimeout(r, 15000 * (tryN + 1))); continue }
        if (/could not be reached|failed \((429|5\d\d)\)|answered (429|5\d\d)/.test(msg)) { fatal = /could not be reached/.test(msg) ? 'No connection. Tap Continue when you\'re back online.' : 'The free address or lidar service is busy. Nothing is lost. Tap Continue in a few minutes.'; BATCH.todo.splice(BATCH.i, 0, it); return false } // next in line, also when the other two workers are ahead
        P[preKey(it.a)] = { ok: 0, final: 1, ld: 1, t: Date.now(), err: msg.slice(0, 160) }; preSave(); return }
    }
  };
  const worker = async () => {
    while (!BATCH.stop && !BATCH.full && !fatal && BATCH.i < BATCH.todo.length) {
      const it = BATCH.todo[BATCH.i++]; const done = await one(it); if (done !== false) BATCH.done++;
      if (Date.now() - sayAt > 700) { sayAt = Date.now(); batchSay('Measuring… ' + BATCH.done.toLocaleString('en-US') + ' of ' + BATCH.items.length.toLocaleString('en-US')); batchDraw() }
    }
  };
  try { await Promise.all([worker(), worker(), worker()]) }
  finally { BATCH.running = false; const kept = preKeep(); try { lock && lock.release() } catch (e) {}
    batchCounts(); const end = BATCH.i >= BATCH.todo.length;
    if (kept) batchSay(fatal || (BATCH.stop && !end ? 'Stopped. Tap Continue to pick up where it left off, or save what\'s done.' : end ? 'Done: ' + BATCH.ok.toLocaleString('en-US') + ' measured, ' + BATCH.bad.toLocaleString('en-US') + ' with no data. Tap Save results for the Prospector.' : ''), !!fatal);
    batchDraw(); if (end && !fatal) preDownload() }
}
async function batchFromLink(m) { // m: [, b64, part, of, id, photo check]
  BATCH.on = true; if (!key) { $('keybox').hidden = true; $('main').hidden = false } const part = +m[2], n = +m[3], id = m[4];
  let list = []; try { list = await unpackList(m[1]) } catch (e) { batchSay('That part of the list could not be read. Send it from the Prospector again.', true); batchDraw(); return }
  let q = bqGet(); if (!q || q.id !== id || q.n !== n) q = { id, n, parts: {}, ph: m[5] ? 1 : 0 }; q.parts[part] = list;
  if (!bqSet(q)) { batchSay('This browser is out of room for the list.', true); batchDraw(); return }
  batchLoad(); batchSay(BATCH.items.length ? 'List ready: ' + BATCH.items.length.toLocaleString('en-US') + ' addresses. Tap Start.' : ''); batchDraw();
  status(BATCH.items.length ? 'The Prospector\'s list is here.' : 'Part ' + part + ' of ' + n + ' received.');
}
window.__am.listMeasure = listMeasure; window.__am.gcounts = gcounts; window.__am.preFile = preFile; Object.defineProperty(window.__am, 'BATCH', { get: () => BATCH });
$('f').addEventListener('submit', run);
$('keyf').addEventListener('submit', e => { e.preventDefault(); const v = $('keyin').value.trim(); if (!v) return; key = v; try { localStorage.setItem(KEYK, v) } catch (x) {} $('keyin').value = ''; showKey(false); status('Key saved on this device.') });
['pick', 'move', 'gut', 'meas'].forEach(k => $('m-' + k).onclick = () => setMode(mode === k ? '' : k));
$('reset').onclick = () => S && resetOutline();
['photo', 'map'].forEach(k => $('v-' + k).onclick = () => showView(k));
['slide', 'roof', 'wall', 'gut', 'del', 'meas'].forEach(k => $('t-' + k).onclick = () => G.roof && mapTool(G.tool === k ? '' : k));
['satellite', 'roadmap'].forEach(k => $('mt-' + k).onclick = () => G.map && mapType(k));
$('mreset').onclick = resetMap;
const cv = $('cv'); cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
$('addr').addEventListener('input', suggest);
$('bookfile').addEventListener('change', async e => { const fs = [...e.target.files]; let add = 0, rows = 0; for (const f of fs) { try { const found = await importFile(f); rows += found.length; add += addToBook(found) } catch (x) { status('Couldn\'t read ' + f.name + '. Use .xlsx, .csv or the Prospector\'s .json.', true) } } e.target.value = ''; if (rows) status('Found ' + rows.toLocaleString('en-US') + ' addresses, ' + add.toLocaleString('en-US') + ' new. Start typing a street, town or name.'); else if (fs.length) status('No addresses found in that file. It needs address, city or zip columns.', true) });
$('bookpaste').onclick = () => { const t = $('bookta').value; if (!t.trim()) return; const n = pasteToBook(t); $('bookta').value = ''; status(n + ' new addresses saved.') };
$('bookclear').onclick = () => { try { localStorage.removeItem(BOOKK) } catch (x) {} showBook(); status('Address book cleared on this device.') };
calibrate();
showBook();
purgeRaw(); purgeOld().then(housesAll).then(a => { ARCH = a; showArchive(); calibrate() });
$('fresh').onchange = e => { FRESH = e.target.checked };
$('archexp').onclick = exportArchive;
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('#tiersuse'); if (!b) return; const a = +b.dataset.a, c = +b.dataset.c; if (!(a > c && c >= 0)) return;
  CUTS = { auto: a, check: c }; try { localStorage.setItem('am-cuts', JSON.stringify(CUTS)) } catch (x) {} showArchive(); if (S && last) report(); status('Cut-offs saved on this device: Auto-fill at ' + (a > 100 ? 'none yet' : a + '+') + ', Check on site at ' + (c > 100 ? 'none yet' : c + '+') + '.') });
$('archimp').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) importArchive(f) });
$('archcopy').onclick = async () => status(await copyText(archText()) ? 'Archive copied (' + ARCH.length + ' house' + (ARCH.length === 1 ? '' : 's') + '). Paste it to Claude to look for misses.' : 'Copy was blocked.', false);
$('archlist').addEventListener('click', e => { const b = e.target.closest('[data-arch]'); if (!b) return; const h = ARCH[+b.dataset.arch]; if (!h) return; $('addr').value = h.addr || h.label; run() });
$('archgoog').onclick = async e => { const b = e.currentTarget; if (b.dataset.arm !== '1') { b.dataset.arm = '1'; b.textContent = 'Tap again to delete for good'; setTimeout(() => { if (b.dataset.arm) { b.dataset.arm = ''; showArchive() } }, 4000); return } b.dataset.arm = ''; await deleteGoogle() };
$('archclear').onclick = async e => { const b = e.currentTarget; if (b.dataset.arm !== '1') { b.dataset.arm = '1'; b.textContent = 'Tap again to delete all'; setTimeout(() => { b.dataset.arm = ''; b.textContent = 'Delete archive' }, 4000); return }
  b.dataset.arm = ''; b.textContent = 'Delete archive'; await idb('houses', 'readwrite', s => { s.clear() }); await idb('net', 'readwrite', s => { s.clear() }); ARCH = []; showArchive(); calibrate(); status('Archive deleted on this device.') };
$('chkey').onclick = () => showKey(true);
$('forget').onclick = () => { key = ''; try { localStorage.removeItem(KEYK) } catch (x) {} showKey(true) };
if (!window.LidarRead || !window.LidarCore) status('The lidar reader did not load. Reload the page.', true);
showKey(!key);
// Opened from the Prospector's "Magic Measure" button: the address rides in the #fragment, which browsers never send
// to any server. Read it, wipe it from the address bar and history, then measure.
const fromLink = () => {
  const pm = /^#pre=([A-Za-z0-9_-]+)&p=(\d{1,2})\/(\d{1,2})&id=([a-z0-9]{1,16})(&photo=1)?$/.exec(location.hash);
  if (pm) { try { history.replaceState(null, '', location.pathname + location.search) } catch (e) {} if (+pm[2] >= 1 && +pm[2] <= +pm[3]) batchFromLink(pm); return }
  const m = /^#a=([^&]+)(&ret=1)?$/.exec(location.hash); if (!m) return; RET = !!m[2]; let a = ''; try { a = decodeURIComponent(m[1].replace(/\+/g, ' ')) } catch (e) {}
  try { history.replaceState(null, '', location.pathname + location.search) } catch (e) {}
  a = a.trim().slice(0, 200); if (!a) return; $('addr').value = a; if (key) run(); else status('Save your Google key, then tap Measure.') };
fromLink(); window.addEventListener('hashchange', fromLink);
if (!BATCH.on && bqGet()) { BATCH.on = true; if (!key) { $('keybox').hidden = true; $('main').hidden = false } batchLoad(); batchDraw() } // a list from the Prospector that isn't finished or closed yet
$('keyf').addEventListener('submit', () => { if ($('addr').value.trim() && !$('out').innerHTML) setTimeout(run, 0) });
}
