// Magic Measure (roof auto-measure): address -> Google Geocoding -> Solar API building insights + roof mask -> roof outline in feet.
// The API key is typed once and kept only in this browser (localStorage). Nothing is sent anywhere but Google.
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
// per billing account, so calls made from another device or app don't show here. The address lookup and the building outline
// (Geocoding v4) are the same Geocoding SKU at Google, so they share one count: 10,000 free a month.
const GCK = 'am-gcount', GFREE = { geo: 10000, bi: 10000, dl: 1000 };
const gsku = u => /buildingInsights/.test(u) ? 'bi' : /dataLayers/.test(u) ? 'dl' : /geocode\/destinations|maps\/api\/geocode/.test(u) ? 'geo' : '';
const gmonth = t => new Date(t || Date.now()).toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' }).slice(0, 7); // Google's month turns over at midnight Pacific
function gcounts() { let o = null; try { o = JSON.parse(localStorage.getItem(GCK)) } catch (e) {} return o && o.m === gmonth() ? o : { m: gmonth(), geo: 0, bi: 0, dl: 0 } }
function gcount(url) { const k = gsku(url); if (!k) return; const o = gcounts(); o[k] = (o[k] || 0) + 1; try { localStorage.setItem(GCK, JSON.stringify(o)) } catch (e) {} }
// pace: during a batch, at least 150 ms between calls to Google (under 400 a minute; Solar allows 600)
let gateAt = 0;
async function gate() { if (!BATCH.running) return; const now = Date.now(), at = Math.max(now, gateAt); gateAt = at + 150; if (at > now) await new Promise(r => setTimeout(r, at - now)) }
async function gget(url, what, o = {}) { // keep: false = don't store the answer, fresh: true = don't use a stored one
  const ck = netKey(url), hit = o.fresh ? null : await netGet(ck); if (hit) return new Response(hit.body);
  let r;
  await gate(); gcount(url);
  try { r = await fetch(url) } catch (e) { throw new Error(what + ': network error. Check your connection.') }
  if (!r.ok) {
    let m = ''; try { const j = await r.json(); m = j.error && (j.error.message || j.error.status) || '' } catch (e) {}
    if (r.status === 404) throw new Error(what + ': Google has no roof data for this spot.');
    if (r.status === 403) throw new Error(what + ': the key was refused (' + (m || 'permission denied') + '). Check the API is enabled and the key allows this site.');
    throw new Error(what + ' failed (' + r.status + ')' + (m ? ': ' + m : ''));
  }
  if (o.keep !== false) try { netPut(ck, await r.clone().arrayBuffer()) } catch (e) {}
  return r;
}
// ---- archive: every measurement is kept on this device (IndexedDB), for speed and to learn from (Devon, Dec 17 2026) ----
// houses: your own measurements (numbers, final roof/wall outlines, gutter marks, your hand LF), kept until you delete them.
// net: Google's raw answers (address lookup, building outline, roof data, roof images). A house measured again opens from these
// with no waiting. Google's terms allow caching them for 30 days at most, so they're deleted after 30 days.
const RAW_DAYS = 30, DAY = 864e5;
let dbP = null, FRESH = false, HITS = 0, MISSES = 0;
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
async function netGet(k) { if (FRESH) return null; const v = await idb('net', 'readonly', s => s.get(k)); if (v && Date.now() - v.t < RAW_DAYS * DAY) { HITS++; return v } MISSES++; return null }
function netPut(k, body) { return idb('net', 'readwrite', s => { s.put({ k, t: Date.now(), body }) }) }
function netDel(k) { return idb('net', 'readwrite', s => { s.delete(k) }) }
async function purgeOld() { // Google's own outline (not fixed by you) counts as Google data: drop the shape after 30 days, keep your numbers
  const old = Date.now() - RAW_DAYS * DAY, L = await housesAll(); for (const h of L) if (h.shape && !(h.updated > old) && !h.shape.edited && !h.shape.wallSet) { delete h.shape; await housePut(h) } }
function purgeRaw() { const old = Date.now() - RAW_DAYS * DAY; return idb('net', 'readwrite', s => { const c = s.openCursor(); c.onsuccess = () => { const x = c.result; if (!x) return; if (!(x.value.t > old)) x.delete(); x.continue() } }) }
const houseKey = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const houseGet = label => idb('houses', 'readonly', s => s.get(houseKey(label)));
const housesAll = () => idb('houses', 'readonly', s => s.getAll()).then(a => (a || []).sort((x, y) => y.updated - x.updated));
const housePut = rec => idb('houses', 'readwrite', s => { s.put(rec) });
let RUN = null, RESTORE = null, saveT = 0, ARCH = [];
let BATCH = { on: false, running: false, items: [], todo: [], parts: null, done: 0, ok: 0, bad: 0, i: 0, stop: false, why: '' };
const r1 = v => Math.round((v || 0) * 10) / 10;
function nums(L) { return { wallLF: r1(L.wallLF), wallLFg: r1(L.wallLFg || L.wallLF), lfK: L.lfK ? Math.round(L.lfK * 1000) / 1000 : 1, wallSF: Math.round(L.wallSF || 0), wallSFg: Math.round(L.wallSFg || L.wallSF || 0), sfK: L.sfK ? Math.round(L.sfK * 1000) / 1000 : 1, gutLF: r1(L.gutLF), roofLF: r1(L.roofLF), roofSF: Math.round(L.roofSF || 0), slopeSF: Math.round(L.slopeSF || 0), pitch: r1(L.pitch), spouts: L.spouts, noGut: L.noGut,
  E: { lf: r1(L.E.lf), sf: r1(L.E.sf), gut: r1(L.E.gut) }, conf: L.conf ? { score: L.conf.score, tier: L.conf.tier } : null, src: L.src, wallSet: !!L.wallSet, wallFP: !!L.wallFP, forced: L.forced || '', small: !!L.small, edited: !!L.edited, over: OVER, atticEst: Math.round(L.atticSF || 0), baseEst: Math.round(L.baseSF || 0) } }
function shapeLL() {
  const q = p => [Math.round(p.lat * 1e7) / 1e7, Math.round(p.lng * 1e7) / 1e7];
  if (view === 'map' && G.roof) { const f = a => a.map(p => q({ lat: p.lat(), lng: p.lng() })); return { src: 'map', roof: f(pathArr(G.roof)), wall: f(pathArr(G.wall)), gut: G.gut.slice(), gutAll: 1, wallSet: !!G.wallSet, wallFP: !!G.wallFP, edited: !!G.edited, moved: !!G.moved, lined: 1 } }
  if (!S || S.P.length < 3) return null; const f = P => P.map(p => q(px2ll(p, S.res)));
  return { src: 'photo', roof: f(S.P), wall: f(wallPx()), gut: S.gut.slice(), gutAll: 1, wallSet: false, wallFP: !!(S.wall && !roofEdited()), edited: roofEdited(), lined: 1 };
}
// called after every report(): the first report of a fresh measure is Google's untouched result ("auto"), the latest is "final"
function archiveNote() { if (!RUN || !last || !S) return; if (!RUN.auto) RUN.auto = nums(last); clearTimeout(saveT); saveT = setTimeout(archiveSave, 800) }
async function archiveSave() {
  if (!RUN || !last || !S) return; const run = RUN, L = last, sh = shapeLL(), k = houseKey(L.label); if (!k || !sh) return;
  const old = await houseGet(L.label) || { k, label: L.label, first: run.t, runs: [] }, fin = nums(L), t = tests().find(x => x.label === L.label);
  const runs = (old.runs || []).filter(x => x.t !== run.t); runs.push({ t: run.t, auto: run.auto, final: fin, restored: !!run.restored }); while (runs.length > 20) runs.shift();
  const bp = houseKey(L.label) in BPCT ? BPCT[houseKey(L.label)] : old.basePct || 0;
  const rec = Object.assign(old, { basePct: bp, label: L.label, addr: run.addr || old.addr || '', updated: Date.now(), auto: run.restored && old.auto ? old.auto : run.auto, final: fin, shape: sh, hand: t ? t.hand : old.hand || null,
    imagery: L.date ? [L.date.year, L.date.month, L.date.day].filter(Boolean).join('-') : old.imagery || '', q: L.q || old.q || '', runs });
  await housePut(rec); ARCH = await housesAll(); calibrate(); showArchive();
}
// re-open a house from the archive: your last outline goes back on the photo and the live map
function restoreShape(rec, res) {
  let s = rec && rec.shape; if (!s || !s.roof || s.roof.length < 3) return false; const own = s.gutAll || (rec.actual && rec.actual.gutOK); // older saves hold guessed marks: only trust the ones checked on site
  if (s.wallSet) { const A = (s.wall || []).map(([lat, lng]) => ll2px({ lat, lng }, res)), like = f => Math.abs(f(A) / f(res.fp) - 1) < .02; // still Google's map outline, or no walls: not really traced, so they follow the roof
    if (A.length < 3 || res.fp && like(area) && like(perim)) s = Object.assign({}, s, { wallSet: false }) }
  if (res.fpOff && !s.edited) { // the roof edge was never fixed by hand, so it came from the wrong outline: keep only walls that were traced
    if (!s.wallSet) return false;
    s = Object.assign({}, s, { roof: S.P.map(p => { const q = px2ll(p, res); return [q.lat, q.lng] }), gut: null }) }
  if (!s.edited && !s.wallSet && (res.fpOff || !s.moved && !(own && s.gut && s.gut.includes(false)))) return false; // you never fixed its shape: measure again, so a mistake in Google's outline isn't kept
  if (res.slide && !s.lined && !s.edited && !s.wallSet) { // saved before outlines were lined up with the photo, and never fixed by hand
    const mv = a => a && a.map(([lat, lng]) => { const p = ll2px({ lat, lng }, res), q = px2ll([p[0] + res.slide[0], p[1] + res.slide[1]], res); return [q.lat, q.lng] }); s = Object.assign({}, s, { wall: mv(s.wall), roof: res.kind === 'footprint' ? mv(s.roof) : s.roof }) }
  S.P = s.roof.map(([lat, lng]) => ll2px({ lat, lng }, res));
  S.gut = own && s.gut && s.gut.length === S.P.length ? s.gut.slice() : allGutters(S.P);
  RESTORE = { res, s: Object.assign({}, s, { gut: S.gut.slice() }) }; return true;
}
// ---- on-site numbers and learned estimates (Devon, Dec 17 2026: improve accuracy for gutters, attic and basement/crawl sq ft) ----
// Your on-site numbers are the ground truth. Attic and basement/crawl can't be seen from above, so they're estimated as a share
// of the structure footprint; the share is learned from your saved houses (same foundation and stories first), else a default.
const FOUND = { basement: 'Basement', crawl: 'Crawl space', slab: 'Slab', mixed: 'Basement + crawl' }, DEF_RATIO = { base: 0.9 };
let ACTD = {}, BPCT = {}; // BPCT: basement/crawl % of the structure footprint you picked, per house // what you've typed but not saved yet, per house, so live-map edits don't wipe it
const curHouse = () => last ? ARCH.find(h => h.k === houseKey(last.label)) : null;
function ratio(kind, found, stories, skipK) { // kind: attic | base. Median of your on-site sq ft / structure sq ft
  const med = a => { const b = a.slice().sort((x, y) => x - y), k = b.length >> 1; return b.length % 2 ? b[k] : (b[k - 1] + b[k]) / 2 };
  const S0 = ARCH.filter(h => h.k !== skipK && h.actual && h.final && h.final.wallSF > 0 && h.actual[kind + 'SF'] > 0).map(h => ({ r: h.actual[kind + 'SF'] / h.final.wallSF, f: h.actual.found || '', s: h.actual.stories || '' }));
  const tries = [[x => x.f === found && x.s === stories && found && stories, 'your ' + (FOUND[found] || '').toLowerCase() + ', ' + stories + '-story houses'], [x => x.f === found && found, 'your ' + (FOUND[found] || '').toLowerCase() + ' houses'], [() => true, 'all your houses']];
  for (const [ok, why] of tries) { const L = S0.filter(ok); if (L.length >= 3) return { r: med(L.map(x => x.r)), n: L.length, why } }
  return { r: DEF_RATIO[kind], n: 0, why: 'default until 3 houses have your on-site numbers' };
}
// Attic sq ft is Google's sq ft (Devon, Dec 22 2026): the Google sq ft you typed for the house, else Google's roof size. When Google has no
// size, or it is far off the outline (it covers another part, or a neighbor too), the structure sq ft is used. 1.3 is the usual outline-to-roof-size
// gap, the same check The Inspector uses.
function atticEst(typed, ga, roofSF, structSF) {
  if (typed > 0) return { v: typed, typed: true, why: 'Google sq ft you typed' };
  const r = ga > 0 && roofSF > 0 ? roofSF / ga / 1.3 : 0;
  return r && Math.max(r, 1 / r) <= 1.6 ? { v: ga, why: 'Google\'s roof size' } : { v: structSF, why: 'structure sq ft, ' + (ga > 0 ? 'Google\'s roof size doesn\'t match this house' : 'no Google roof size here') };
}
function footEst(wallSF, act, skipK, pct) {
  const f = act && act.found || '', s = act && act.stories || '', b = pct ? { r: pct / 100, n: 0, why: 'you picked ' + pct + '%' } : ratio('base', f, s, skipK);
  return { base: f === 'slab' && !pct ? 0 : wallSF * b.r, baseWhy: b, slab: f === 'slab' && !pct, pct };
}
function actHTML(L) {
  const h = curHouse(), a = Object.assign({}, h && h.actual || {}, ACTD[houseKey(L.label)] || {}), t = tests().find(x => x.label === L.label), v = k => a[k] != null && a[k] !== '' ? esc(a[k]) : '';
  const hand = a.structLF != null ? a.structLF : t ? t.hand : '', num = (id, lab, ph, val) => '<label class="act"><span>' + lab + '</span><input id="' + id + '" type="number" inputmode="decimal" min="0" step="any" placeholder="' + ph + '" value="' + esc(val) + '"></label>';
  return '<div class="card test"><h2>On-site numbers (what you actually measured)</h2><p class="hint">Fill in what you have after the inspection; leave the rest blank. These are what Magic Measure learns from.</p>' +
    '<div class="actg">' + num('hand', 'Structure LF', 'e.g. 148', hand) + num('a-gut', 'Gutter LF', nE(L.low.gut), v('gutLF')) +
    '<label class="act"><span>Foundation</span><select id="a-found"><option value="">Not set</option>' + Object.keys(FOUND).map(k => '<option value="' + k + '"' + (a.found === k ? ' selected' : '') + '>' + FOUND[k] + '</option>').join('') + '</select></label>' +
    '<label class="act"><span>Stories</span><select id="a-st"><option value="">Not set</option>' + ['1', '1.5', '2', '2.5', '3'].map(k => '<option' + (String(a.stories) === k ? ' selected' : '') + '>' + k + '</option>').join('') + '</select></label>' +
    num('a-gsf', 'Google sq ft (structure)', 'Google Earth / Maps', v('googleSF')) + num('a-attic', 'Attic sq ft', nE(L.low.attic), v('atticSF')) + num('a-base', 'Basement / crawl sq ft', L.baseSF ? nE(L.low.base) : '', v('baseSF')) + '</div>' +
    '<label class="hint chk"><input type="checkbox" id="a-gutok"' + (a.gutOK ? ' checked' : '') + '> Gutter edges on the outline match the house (checked on site)</label>' +
    '<div class="row"><button class="pri" id="savetest">Save on-site numbers</button></div><p id="diff" class="hint" aria-live="polite"></p><div id="tests"></div></div>';
}
function readAct() { const g = id => { const e = $(id); return e ? e.value.trim() : '' }, n = id => { const x = parseFloat(g(id)); return x > 0 ? Math.round(x * 10) / 10 : null };
  return { structLF: n('hand'), gutLF: n('a-gut'), googleSF: n('a-gsf'), atticSF: n('a-attic'), baseSF: n('a-base'), found: g('a-found'), stories: g('a-st'), gutOK: !!($('a-gutok') && $('a-gutok').checked) } }
async function saveActual() {
  if (!last) return; const a = readAct(), k = houseKey(last.label);
  if (!a.structLF && !a.gutLF && !a.googleSF && !a.atticSF && !a.baseSF && !a.found && !a.stories && !a.gutOK) { status('Type at least one on-site number first.', true); return }
  if (a.gutOK) confirmGutters(); // the gutter marks on this outline become a learning example
  if (a.structLF) { const L = tests().filter(t => t.label !== last.label); L.push({ label: last.label, hand: a.structLF, wall: r1(last.wallLF), roof: r1(last.roofLF), sf: Math.round(last.wallSF), edited: last.edited, wallSet: !!last.wallSet, wallFP: !!last.wallFP }); try { localStorage.setItem(TESTK, JSON.stringify(L)) } catch (e) {} }
  delete ACTD[k]; clearTimeout(saveT); await archiveSave();
  const rec = await houseGet(last.label); if (rec) { rec.actual = Object.assign({}, a, { t: Date.now() }); rec.hand = a.structLF || rec.hand || null; await housePut(rec) }
  ARCH = await housesAll(); calibrate(); showArchive(); if (S) report();
  status('On-site numbers saved to the archive.' + (CAL ? ' Structure calibration: overhang ' + CAL.over + ' ft, typical miss ' + CAL.loo.toFixed(1) + '%.' : '') + (a.googleSF ? ' ' + sfCalLine() : '') + (a.structLF && LFCAL ? ' ' + lfCalLine() : ''));
}
// accuracy report: Magic Measure's number (as it stood when you saved) vs your on-site number, per item
function accuracy() {
  const items = [['Structure LF', h => h.actual && h.actual.structLF || h.hand, h => h.final.wallLFg || h.final.wallLF], ['Gutter LF', h => h.actual && h.actual.gutLF, h => h.final.gutLF],
    ['Structure sq ft vs Google', h => h.actual && h.actual.googleSF, h => h.final.wallSFg || h.final.wallSF], ['Attic sq ft', h => h.actual && h.actual.atticSF, h => h.final.atticEst], ['Basement / crawl sq ft', h => h.actual && h.actual.baseSF, h => h.final.baseEst]];
  return items.map(([name, A, E]) => { const L = ARCH.filter(h => h.final && A(h) > 0 && E(h) > 0).sort((x, y) => ((x.actual || {}).t || x.updated) - ((y.actual || {}).t || y.updated)).map(h => ({ h, m: (E(h) - A(h)) / A(h) * 100 }));
    const avg = a => a.length ? a.reduce((t, x) => t + Math.abs(x.m), 0) / a.length : null, recent = L.slice(-10), early = L.length > 10 ? L.slice(0, -10) : null;
    return { name, n: L.length, avg: avg(L), recent: L.length >= 6 ? avg(recent) : null, early: early ? avg(early) : null, bias: L.length ? L.reduce((t, x) => t + x.m, 0) / L.length : 0, worst: L.slice().sort((x, y) => Math.abs(y.m) - Math.abs(x.m)).slice(0, 2).filter(x => Math.abs(x.m) > 8).map(x => x.h.label) } });
}
function tierRows() { return ARCH.filter(h => h.final && h.final.conf && (h.actual && h.actual.structLF > 0) && (h.final.wallLFg || h.final.wallLF) > 0).map(h => ({ score: h.final.conf.score, tier: h.final.conf.tier, miss: ((h.final.wallLFg || h.final.wallLF) - h.actual.structLF) / h.actual.structLF * 100, label: h.label })) }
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
function archText() { // for pasting to Claude: Google's first try vs your final outline vs your hand number
  return ARCH.map(h => { const a = h.auto || {}, f = h.final || {}, p = (x, y) => x > 0 && y > 0 ? ((x - y) / y * 100 >= 0 ? '+' : '') + ((x - y) / y * 100).toFixed(1) + '%' : '';
    return [h.label, dstr(h.updated), 'Google first: structure ' + nE(a.wallLF || 0) + ' LF, roof edge ' + nE(a.roofLF || 0) + ' LF, gutters ' + nE(a.gutLF || 0) + ' LF',
      'final: structure ' + nE(f.wallLF || 0) + ' LF (' + (f.wallSet ? 'walls traced on map' : f.wallFP ? 'inside the roof edge' : 'overhang ' + (f.over || OVER) + ' ft') + '), roof edge ' + nE(f.roofLF || 0) + ' LF, gutters ' + nE(f.gutLF || 0) + ' LF, ' + nE(f.wallSF || 0) + ' sq ft' + (f.edited ? ', roof fixed by hand' : ''),
      'your fixes ' + p(f.wallLF, a.wallLF), h.actual ? 'on site: ' + [h.actual.googleSF ? 'Google ' + h.actual.googleSF + ' sq ft (MM ' + p(f.wallSFg || f.wallSF, h.actual.googleSF) + ')' : '', h.actual.gutLF ? 'gutters ' + h.actual.gutLF + ' LF (MM ' + p(f.gutLF, h.actual.gutLF) + ')' : '', h.actual.atticSF ? 'attic ' + h.actual.atticSF + ' sq ft (MM est ' + p(f.atticEst, h.actual.atticSF) + ')' : '', h.actual.baseSF ? 'basement/crawl ' + h.actual.baseSF + ' sq ft (MM est ' + p(f.baseEst, h.actual.baseSF) + ')' : '', h.actual.found ? FOUND[h.actual.found] : '', h.actual.stories ? h.actual.stories + ' stories' : '', h.actual.gutOK ? 'gutter edges checked' : ''].filter(Boolean).join(', ') : '', h.hand ? 'your LF ' + h.hand + ' (final ' + p(f.wallLFg || f.wallLF, h.hand) + ')' : '', 'measured ' + (h.runs || []).length + 'x'].filter(Boolean).join(' | ') }).join('\n');
}
function showArchive() {
  const el = $('archlist'); if (!el) return; $('archn').textContent = ARCH.length ? ARCH.length.toLocaleString('en-US') + ' house' + (ARCH.length > 1 ? 's' : '') : 'empty';
  const fx = ARCH.filter(h => h.auto && h.final && h.auto.wallLF > 0 && Math.abs(h.final.wallLF - h.auto.wallLF) > 0.5);
  $('archstat').textContent = ARCH.length ? (fx.length ? 'Your fixes changed structure LF on ' + fx.length + ' of ' + ARCH.length + ' houses, by ' + (fx.reduce((t, h) => t + Math.abs(h.final.wallLF - h.auto.wallLF) / h.auto.wallLF * 100, 0) / fx.length).toFixed(1) + '% on average.' : 'No hand fixes yet.') + (CAL && CAL.map ? ' Calibration also uses ' + CAL.map + ' house' + (CAL.map > 1 ? 's' : '') + ' with walls traced on the map.' : '') : '';
  if ($('archacc')) $('archacc').innerHTML = accHTML() + tierHTML() + '<p class="hint">' + esc(sfCalLine()) + (lfCalLine() ? ' ' + esc(lfCalLine()) : '') + '</p>';
  el.innerHTML = ARCH.slice(0, 60).map((h, i) => { const f = h.final || {}; return '<tr><td><button type="button" class="lnk" data-arch="' + i + '">' + esc(h.label) + '</button><small>' + esc(dstr(h.updated)) + (f.wallSet ? ' · walls traced' : '') + (h.hand ? ' · your ' + n0(h.hand) + ' LF' : '') + '</small></td><td>' + nE(low(f.wallLFg || f.wallLF, (f.E || {}).lf || 0)) + ' LF</td></tr>' }).join('');
}
function exportArchive() {
  const blob = new Blob([JSON.stringify({ app: 'magic-measure-archive', v: 1, saved: new Date().toISOString(), houses: ARCH }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'magic-measure-archive-' + new Date().toISOString().slice(0, 10) + '.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  status('Archive saved as a file (' + ARCH.length + ' house' + (ARCH.length === 1 ? '' : 's') + '). Keep it somewhere safe, or send it to Claude to look for misses.');
}
async function importArchive(file) {
  let j; try { j = JSON.parse(await file.text()) } catch (e) { return status('That file isn\'t a Magic Measure archive.', true) }
  const L = j && j.app === 'magic-measure-archive' && Array.isArray(j.houses) ? j.houses : null; if (!L) return status('That file isn\'t a Magic Measure archive.', true);
  let add = 0; for (const h of L) { if (!h || typeof h.label !== 'string' || !h.k) continue; const old = await houseGet(h.label); if (!old || (h.updated || 0) > (old.updated || 0)) { await housePut(Object.assign({}, h, { k: houseKey(h.label) })); add++ } }
  ARCH = await housesAll(); calibrate(); showArchive(); status(add + ' house' + (add === 1 ? '' : 's') + ' added or updated from the file.');
}
async function geocode(addr) {
  const r = await gget('https://maps.googleapis.com/maps/api/geocode/json?address=' + encodeURIComponent(addr) + '&key=' + encodeURIComponent(key), 'Address lookup');
  const j = await r.json();
  if (j.status !== 'OK' || !j.results || !j.results.length) netDel(netKey('https://maps.googleapis.com/maps/api/geocode/json?address=' + encodeURIComponent(addr)));
  if (j.status !== 'OK' || !j.results || !j.results.length) throw new Error(j.status === 'ZERO_RESULTS' ? 'Address not found. Add the town and state.' : 'Address lookup: ' + (j.error_message || j.status));
  const g = j.results[0]; return { lat: g.geometry.location.lat, lng: g.geometry.location.lng, label: g.formatted_address };
}
// Google's outline of the whole building (the gray shape on Map view), from the Geocoding API v4. Solar's own building box
// can cover just one corner of a big house, so this outline decides what counts as the house.
async function footprint(g) {
  const ask = async body => {
    const ck = netKey('https://geocode.googleapis.com/v4/geocode/destinations', JSON.stringify(body)), hit = await netGet(ck); if (hit) return pickFootprint(JSON.parse(hit.body), g);
    await gate(); gcount('https://geocode.googleapis.com/v4/geocode/destinations');
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), 8000);
    try {
      const r = await fetch('https://geocode.googleapis.com/v4/geocode/destinations', { method: 'POST', signal: ac.signal, body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'destinations.primary,destinations.containingPlaces,destinations.subDestinations' } });
      if (!r.ok) throw new Error('Google refused the lookup (' + r.status + ')');
      const txt = await r.text(); netPut(ck, txt); return pickFootprint(JSON.parse(txt), g);
    } finally { clearTimeout(t) }
  };
  return await ask({ addressQuery: { addressQuery: g.label } }) || await ask({ locationQuery: { location: { latitude: g.lat, longitude: g.lng }, placeFilter: { structureType: 'BUILDING', addressability: 'PRIMARY' } } });
}
function pickFootprint(j, g) { // -> outer ring as [{lat,lng}], or null
  const kx = 111320 * Math.cos(g.lat * Math.PI / 180), rings = [];
  (j.destinations || []).forEach(d => [d.primary].concat(d.containingPlaces || [], d.subDestinations || []).forEach(v => {
    const q = v && v.structureType === 'BUILDING' && v.displayPolygon; if (!q || !q.coordinates) return;
    (q.type === 'MultiPolygon' ? q.coordinates : [q.coordinates]).forEach(poly => {
      const m = (poly[0] || []).map(c => [(c[0] - g.lng) * kx, (c[1] - g.lat) * 111320]); if (m.length > 1 && Math.hypot(m[0][0] - m[m.length - 1][0], m[0][1] - m[m.length - 1][1]) < 0.01) m.pop();
      if (m.length < 3) return; const a = area(m), away = inPoly([0, 0], m) ? 0 : Math.min(...m.map((p, i) => segDist([0, 0], p, m[(i + 1) % m.length])));
      if (a >= 20 && a <= 5000 && away <= 60) rings.push({ m, a, away });
    });
  }));
  if (!rings.length) return null;
  rings.sort((x, y) => (x.away > 0) - (y.away > 0) || y.a - x.a); // the one under the address pin, else the biggest (not the shed)
  return rings[0].m.map(p => ({ lat: g.lat + p[1] / 111320, lng: g.lng + p[0] / kx }));
}
const inPoly = (p, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > p[1]) !== (P[j][1] > p[1]) && p[0] < (P[j][0] - P[i][0]) * (p[1] - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c };
async function insights(lat, lng) {
  const r = await gget('https://solar.googleapis.com/v1/buildingInsights:findClosest?location.latitude=' + lat + '&location.longitude=' + lng + '&requiredQuality=BASE&key=' + encodeURIComponent(key), 'Roof data');
  return r.json();
}
const withKey = url => url + (url.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(key);
// This is the call Google charges for after the free 1,000 a month, so a house isn't paid for twice: an answer whose images are still
// saved here is reused, and one just received is kept in memory for a retry. Its image links die after an hour, so without the images
// a saved answer is useless and Google is asked again.
const DLMEM = new Map();
async function layers(lat, lng, radius, batch) {
  const url = 'https://solar.googleapis.com/v1/dataLayers:get?location.latitude=' + lat + '&location.longitude=' + lng + '&radiusMeters=' + radius + '&view=IMAGERY_LAYERS&requiredQuality=BASE&pixelSizeMeters=0.1&key=' + encodeURIComponent(key);
  const ck = netKey(url), mem = FRESH ? null : DLMEM.get(ck); if (mem && Date.now() - mem.t < 20 * 60000) return mem.j;
  const hit = await netGet(ck);
  if (hit) try { const j = JSON.parse(typeof hit.body === 'string' ? hit.body : new TextDecoder().decode(hit.body)), all = await Promise.all([j.maskUrl, j.rgbUrl, j.dsmUrl].filter(Boolean).map(u => netGet(netKey(withKey(u))))); if (all.length >= 2 && all.every(Boolean)) return j } catch (e) {}
  const j = await (await gget(url, 'Roof image', { keep: !batch, fresh: true })).json(); DLMEM.set(ck, { t: Date.now(), j }); return j;
}
async function tiff(url, what, batch) {
  const r = await gget(withKey(url), what, { keep: !batch });
  const t = await GeoTIFF.fromArrayBuffer(await r.arrayBuffer()), im = await t.getImage();
  const rs = await im.readRasters(); let res = [0.1]; try { res = im.getResolution() } catch (e) {}
  let geo = null; try { const o = im.getOrigin(), k = im.geoKeys || {}, epsg = k.ProjectedCSTypeGeoKey; if (o && res && epsg >= 32601 && epsg <= 32760) geo = { ox: o[0], oy: o[1], rx: res[0], ry: res[1], zone: epsg % 100, south: epsg > 32700 } } catch (e) {}
  return { w: im.getWidth(), h: im.getHeight(), bands: rs, px: Math.abs(res[0]) || 0.1, geo };
}

// ---- image pixel -> latitude/longitude (Solar GeoTIFFs are in UTM, WGS84) ----
function utmToLL(E, N, zone, south) {
  const a = 6378137, f = 1 / 298.257223563, e2 = f * (2 - f), ep2 = e2 / (1 - e2), k0 = 0.9996;
  const x = E - 500000, y = south ? N - 10000000 : N, M = y / k0, mu = M / (a * (1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 ** 3 / 256));
  const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
  const p1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 * e1 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu) + (151 * e1 ** 3 / 96) * Math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu);
  const s1 = Math.sin(p1), c1 = Math.cos(p1), t1 = Math.tan(p1), C1 = ep2 * c1 * c1, T1 = t1 * t1, N1 = a / Math.sqrt(1 - e2 * s1 * s1), R1 = a * (1 - e2) / Math.pow(1 - e2 * s1 * s1, 1.5), D = x / (N1 * k0);
  const lat = p1 - (N1 * t1 / R1) * (D * D / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * D ** 4 / 24 + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * D ** 6 / 720);
  const lng = (D - (1 + 2 * T1 + C1) * D ** 3 / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * D ** 5 / 120) / c1;
  return { lat: lat * 180 / Math.PI, lng: (zone - 1) * 6 - 180 + 3 + lng * 180 / Math.PI };
}
function llToUtm(lat, lng, zone) {
  const a = 6378137, f = 1 / 298.257223563, e2 = f * (2 - f), ep2 = e2 / (1 - e2), k0 = 0.9996, r = Math.PI / 180;
  const p = lat * r, l0 = ((zone - 1) * 6 - 180 + 3) * r, N = a / Math.sqrt(1 - e2 * Math.sin(p) ** 2), T = Math.tan(p) ** 2, C = ep2 * Math.cos(p) ** 2, A = Math.cos(p) * (lng * r - l0);
  const M = a * ((1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 ** 3 / 256) * p - (3 * e2 / 8 + 3 * e2 * e2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * p) + (15 * e2 * e2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * p) - (35 * e2 ** 3 / 3072) * Math.sin(6 * p));
  const E = k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000;
  let Nn = k0 * (M + N * Math.tan(p) * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720));
  if (lat < 0) Nn += 10000000; return [E, Nn];
}
function ll2px(ll, res) { // inverse of px2ll, in rgb-image pixels
  const g = res.rgb.geo;
  if (g) { const [E, N] = llToUtm(ll.lat, ll.lng, g.zone); return [(E - g.ox) / g.rx - .5, (N - g.oy) / g.ry - .5] }
  const c = res.center, m = res.rgb.px;
  return [res.rgb.w / 2 + (ll.lng - c.lng) * 111320 * Math.cos(c.lat * Math.PI / 180) / m, res.rgb.h / 2 - (ll.lat - c.lat) * 111320 / m];
}
function px2ll(p, res) { // p in rgb-image pixels
  const g = res.rgb.geo;
  if (g) return utmToLL(g.ox + (p[0] + .5) * g.rx, g.oy + (p[1] + .5) * g.ry, g.zone, g.south);
  const c = res.center, m = res.rgb.px; // fallback: image centred on the requested point
  return { lat: c.lat - (p[1] - res.rgb.h / 2) * m / 111320, lng: c.lng + (p[0] - res.rgb.w / 2) * m / (111320 * Math.cos(c.lat * Math.PI / 180)) };
}

// ---- shadows: a shadow is dark but lies flat on the ground; a roof is raised. Google's height map (DSM, metres
// above sea level) lets us keep only rooftop pixels that stand well above the ground around the house.
function refineByHeight(mask, dsm, w, h, clip, px = 0.1) {
  if (!dsm) return { mask, dropped: 0 };
  const M = Math.round(8 / px); // look 8 m out, so the "yard" sample reaches real ground and not just more roof
  const x0 = clip ? Math.max(0, Math.floor(clip[0]) - M) : 0, y0 = clip ? Math.max(0, Math.floor(clip[1]) - M) : 0, x1 = clip ? Math.min(w - 1, Math.ceil(clip[2]) + M) : w - 1, y1 = clip ? Math.min(h - 1, Math.ceil(clip[3]) + M) : h - 1;
  const ground = []; for (let y = y0; y <= y1; y += 2) for (let x = x0; x <= x1; x += 2) { const i = y * w + x, v = dsm[i]; if (!mask[i] && isFinite(v) && v > -500) ground.push(v) }
  if (ground.length < 50) return { mask, dropped: 0 };
  ground.sort((a, b) => a - b); const g = ground[Math.floor(ground.length * 0.2)]; // typical yard level next to the house
  const out = new Uint8Array(w * h); let dropped = 0;
  for (let i = 0; i < w * h; i++) if (mask[i]) { if (dsm[i] - g >= 2) out[i] = 1; else dropped++ } // eaves sit 2 m+ above the yard
  if (clip) { let all = 0, kept = 0; for (let y = Math.max(0, Math.floor(clip[1])); y <= Math.min(h - 1, clip[3]); y++) for (let x = Math.max(0, Math.floor(clip[0])); x <= Math.min(w - 1, clip[2]); x++) if (mask[y * w + x]) { all++; kept += out[y * w + x] }
    if (all && kept < all / 2) return { mask, dropped: 0 } } // it threw away most of the house: the yard level was wrong, so don't use it
  return { mask: out, dropped, ground: g };
}
// ---- outline from the roof mask ----
// Keep the rooftop blob at (or nearest to) the middle of the image: that's the building Google picked.
// Neighbouring roofs often touch in Google's roof mask (close or attached houses, overhanging eaves), so a plain
// flood fill can swallow two houses. So: only look inside Google's own box for the chosen building (clip), cut thin
// bridges by shrinking the mask before picking the middle roof, then grow it back inside the original mask.
function fill(mask, w, h, seed) {
  const out = new Uint8Array(w * h), st = [seed]; out[seed] = 1; let n = 0;
  while (st.length) { const i = st.pop(); n++; const x = i % w, y = (i / w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; if (mask[j] && !out[j]) { out[j] = 1; st.push(j) } } }
  return { out, n };
}
function grow(m, w, h, r, shrink) { // square erode (shrink) or dilate by r pixels, separable
  const t = new Uint8Array(w * h), o = new Uint8Array(w * h), want = shrink ? 0 : 1;
  for (let y = 0; y < h; y++) { let run = -1e9; const row = y * w; // horizontal pass via distance to nearest "want" pixel
    const L = new Int32Array(w); for (let x = 0; x < w; x++) { if (m[row + x] === want) run = x; L[x] = x - run }
    run = 1e9; for (let x = w - 1; x >= 0; x--) { if (m[row + x] === want) run = x; const d = Math.min(L[x], run - x); t[row + x] = d <= r ? want : 1 - want } }
  for (let x = 0; x < w; x++) { let run = -1e9; const L = new Int32Array(h);
    for (let y = 0; y < h; y++) { if (t[y * w + x] === want) run = y; L[y] = y - run }
    run = 1e9; for (let y = h - 1; y >= 0; y--) { if (t[y * w + x] === want) run = y; const d = Math.min(L[y], run - y); o[y * w + x] = d <= r ? want : 1 - want } }
  return o;
}
function blob(mask0, w, h, clip, cut) {
  let mask = mask0;
  if (clip) { mask = new Uint8Array(w * h); const x0 = Math.max(0, Math.floor(clip[0])), y0 = Math.max(0, Math.floor(clip[1])), x1 = Math.min(w - 1, Math.ceil(clip[2])), y1 = Math.min(h - 1, Math.ceil(clip[3]));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) mask[y * w + x] = mask0[y * w + x] ? 1 : 0 }
  const cx = clip ? (clip[0] + clip[2]) / 2 : w >> 1, cy = clip ? (clip[1] + clip[3]) / 2 : h >> 1;
  const near = m => { let seed = -1, bd = 1e18; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) { const d = (x - cx) ** 2 + (y - cy) ** 2; if (d < bd) { bd = d; seed = y * w + x } } return seed };
  let seed = near(mask); if (seed < 0) return null;
  let { out, n } = fill(mask, w, h, seed);
  if (cut > 0) { // cut bridges narrower than about 2*cut pixels, then keep only the roof nearest the middle
    const er = grow(mask, w, h, cut, true), s2 = near(er);
    if (s2 >= 0) {
      const core = fill(er, w, h, s2).out, other = new Uint8Array(w * h); let any = 0;
      for (let i = 0; i < w * h; i++) if (er[i] && !core[i] && out[i]) { other[i] = 1; any = 1 }
      if (any) { // another roof hangs off this one: drop the parts that belong to it
        const mine = grow(core, w, h, cut + 1, false), theirs = grow(other, w, h, cut + 1, false), m2 = new Uint8Array(w * h);
        for (let i = 0; i < w * h; i++) m2[i] = out[i] && (mine[i] || !theirs[i]) && !(theirs[i] && !mine[i]) ? 1 : 0;
        const s3 = m2[s2] ? s2 : near(m2); if (s3 >= 0) { const r = fill(m2, w, h, s3); if (r.n > n * 0.2) { out = r.out; n = r.n } }
      }
    }
  }
  // fill small holes (vents, skylights) so the edge is the outside only
  const outside = new Uint8Array(w * h), q = [];
  for (let x = 0; x < w; x++) { q.push(x, (h - 1) * w + x) } for (let y = 0; y < h; y++) { q.push(y * w, y * w + w - 1) }
  q.forEach(i => { if (!out[i]) outside[i] = 1 });
  const s2 = q.filter(i => outside[i]);
  while (s2.length) { const i = s2.pop(), x = i % w, y = (i / w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; if (!out[j] && !outside[j]) { outside[j] = 1; s2.push(j) } } }
  for (let i = 0; i < w * h; i++) if (!outside[i]) out[i] = 1;
  return { m: out, n };
}
// Trace the outside boundary (Moore neighbour), giving pixel-corner points.
function trace(m, w, h) {
  const at = (x, y) => x >= 0 && y >= 0 && x < w && y < h && m[y * w + x];
  let sx = -1, sy = -1;
  outer: for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y)) { sx = x; sy = y; break outer }
  if (sx < 0) return [];
  // walk the pixel edges with the shape on the right: square tracing on the corner lattice
  const pts = []; let x = sx, y = sy, dir = 0; // 0 right,1 down,2 left,3 up along corner grid, start at top-left corner of first pixel
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
  // pixel to the right of travel and left of travel, for an edge from corner (x,y) in direction d
  const right = (x, y, d) => d === 0 ? at(x, y) : d === 1 ? at(x - 1, y) : d === 2 ? at(x - 1, y - 1) : at(x, y - 1);
  const left = (x, y, d) => d === 0 ? at(x, y - 1) : d === 1 ? at(x, y) : d === 2 ? at(x - 1, y) : at(x - 1, y - 1);
  const x0 = x, y0 = y; let guard = 0;
  do {
    pts.push([x, y]);
    x += DX[dir]; y += DY[dir];
    // choose next direction: prefer turning left, then straight, then right
    for (const t of [3, 0, 1, 2]) { const d = (dir + t) % 4; if (right(x, y, d) && !left(x, y, d)) { dir = d; break } }
    if (++guard > 4 * w * h) break;
  } while (!(x === x0 && y === y0));
  return pts;
}
function dp(P, eps) { // Douglas-Peucker on a closed ring
  if (P.length < 4) return P.slice();
  let a = 0, b = 0, bd = -1; P.forEach((p, i) => { const d = (p[0] - P[0][0]) ** 2 + (p[1] - P[0][1]) ** 2; if (d > bd) { bd = d; b = i } });
  const seg = (S) => { if (S.length < 3) return S; const A = S[0], B = S[S.length - 1], L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1; let mi = 0, md = 0;
    for (let i = 1; i < S.length - 1; i++) { const d = Math.abs((B[0] - A[0]) * (A[1] - S[i][1]) - (A[0] - S[i][0]) * (B[1] - A[1])) / L; if (d > md) { md = d; mi = i } }
    if (md <= eps) return [A, B]; const l = seg(S.slice(0, mi + 1)), r = seg(S.slice(mi)); return l.slice(0, -1).concat(r) };
  const r1 = seg(P.slice(a, b + 1)), r2 = seg(P.slice(b).concat([P[0]]));
  return r1.slice(0, -1).concat(r2.slice(0, -1));
}
// Square up: snap each side to the building's main direction (or 90 degrees off it) when it's close.
function heading(P) { // the way the building's sides run, in radians
  const n = P.length; let sx = 0, sy = 0;
  for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), t = Math.atan2(dy, dx) * 4; sx += L * Math.cos(t); sy += L * Math.sin(t) }
  return Math.atan2(sy, sx) / 4;
}
function square(P) {
  const n = P.length, th = heading(P), c = Math.cos(th), s = Math.sin(th);
  const R = P.map(p => [p[0] * c + p[1] * s, -p[0] * s + p[1] * c]);
  const kind = R.map((a, i) => { const b = R[(i + 1) % n], ang = Math.abs(Math.atan2(b[1] - a[1], b[0] - a[0])) % Math.PI, d = Math.min(ang, Math.PI - ang); return d < 0.26 ? 'h' : Math.abs(ang - Math.PI / 2) < 0.26 ? 'v' : 'x' });
  // each corner sits where its two neighbouring sides meet; a snapped side is a horizontal/vertical line through its midpoint
  const line = i => { const a = R[i], b = R[(i + 1) % n]; return kind[i] === 'h' ? { h: (a[1] + b[1]) / 2 } : kind[i] === 'v' ? { v: (a[0] + b[0]) / 2 } : { a, b } };
  const meet = (L1, L2, fb) => {
    if (L1.h != null && L2.v != null) return [L2.v, L1.h]; if (L1.v != null && L2.h != null) return [L1.v, L2.h];
    if (L1.h != null && L2.a) { const { a, b } = L2; if (Math.abs(b[1] - a[1]) < 1e-6) return fb; const t = (L1.h - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), L1.h] }
    if (L1.v != null && L2.a) { const { a, b } = L2; if (Math.abs(b[0] - a[0]) < 1e-6) return fb; const t = (L1.v - a[0]) / (b[0] - a[0]); return [L1.v, a[1] + t * (b[1] - a[1])] }
    if (L2.h != null || L2.v != null) return meet(L2, L1, fb);
    return fb };
  const Q = R.map((p, i) => { const prev = line((i - 1 + n) % n), cur = line(i); if ((prev.h != null && cur.h != null) || (prev.v != null && cur.v != null)) return p; return meet(prev, cur, p) });
  // drop corners that became straight (two snapped sides in a row the same way)
  const keep = Q.filter((p, i) => { const k0 = kind[(i - 1 + n) % n], k1 = kind[i]; return !((k0 === 'h' && k1 === 'h') || (k0 === 'v' && k1 === 'v')) });
  const out = (keep.length >= 3 ? keep : Q).map(p => [p[0] * c - p[1] * s, p[0] * s + p[1] * c]);
  return out;
}
const perim = P => P.reduce((t, p, i) => { const q = P[(i + 1) % P.length]; return t + Math.hypot(q[0] - p[0], q[1] - p[1]) }, 0);
const area = P => Math.abs(P.reduce((t, p, i) => { const q = P[(i + 1) % P.length]; return t + p[0] * q[1] - q[0] * p[1] }, 0) / 2);
function inset(P, d) {
  const n = P.length, sg = Math.sign(P.reduce((t, q, i) => { const r = P[(i + 1) % n]; return t + (q[0] * r[1] - r[0] * q[1]) }, 0)) || 1, L = [];
  for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * sg, ny = (b[0] - a[0]) / l * sg; L.push([[a[0] + nx * d, a[1] + ny * d], [b[0] + nx * d, b[1] + ny * d]]) }
  return L.map((e, i) => { const p = L[(i - 1 + n) % n], [x1, y1] = p[0], [x2, y2] = p[1], [x3, y3] = e[0], [x4, y4] = e[1], den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4); if (Math.abs(den) < 1e-9) return e[0]; const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / den; return [x1 + t * (x2 - x1), y1 + t * (y2 - y1)] });
}
function outline(mask, w, h, pxM, detail, clip) {
  const b = blob(mask, w, h, clip, Math.round(0.4 / pxM)); if (!b) return null;
  const raw = trace(b.m, w, h); if (raw.length < 4) return null;
  const eps = (detail === 'fine' ? 0.25 : detail === 'rough' ? 0.8 : 0.45) / pxM; // metres -> pixels
  let P = dp(raw, eps); if (P.length >= 4) P = square(P);
  return { px: P, ft: P.map(p => [p[0] * pxM * M2FT, p[1] * pxM * M2FT]) };
}
// ---- is Google's building outline right about this roof? ----
// Devon, Dec 26 2026, on a marked-up screenshot of a house: "The areas marked red is not a roof. The areas marked in white should be the roof."
// The outline is drawn from Google's map, not from the photo. On some houses it takes in yard or driveway and leaves out part of the roof. The height
// map settles it: ground inside the outline is not roof, and roof past it is. A raised spot that the roof image doesn't call roof is usually a tree over
// the house, so it counts neither way. Roof past the outline is this house's if it ends within REACH; if it runs on, it is a neighbor's.
const OFFBY = 6, SLACK = 1.2, REACH = 5; // % of the outline that may be wrong; m of overhang and drift that is normal; m a house's own roof may go on
// The roof image around the outline, turned so the building's sides run along the rows and columns.
function turned({ mask, dsm, w, h, px, fp }, th) {
  const c = Math.cos(th), s = Math.sin(th), U = fp.map(p => p[0] * c + p[1] * s), V = fp.map(p => p[1] * c - p[0] * s), pad = 12 / px, u0 = Math.min(...U) - pad, v0 = Math.min(...V) - pad;
  const W = Math.ceil(Math.max(...U) + pad - u0), H = Math.ceil(Math.max(...V) + pad - v0), m = new Uint8Array(W * H), d = new Float32Array(W * H).fill(-9999);
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) { const u = u0 + X + .5, v = v0 + Y + .5, x = Math.floor(u * c - v * s), y = Math.floor(u * s + v * c); if (x >= 0 && y >= 0 && x < w && y < h) { m[Y * W + X] = mask[y * w + x] ? 1 : 0; d[Y * W + X] = dsm ? dsm[y * w + x] : -9999 } }
  return { m, d, W, H, fp: U.map((u, i) => [u - u0, V[i] - v0]), back: P => P.map(([X, Y]) => [(X + u0) * c - (Y + v0) * s, (X + u0) * s + (Y + v0) * c]) };
}
// Yard level next to a spot: the low end of the open ground within 7 m, so the high side of a sloped lot doesn't pass for a roof.
function yardLevel(mask, dsm, w, h, px, g) {
  const c = Math.max(1, Math.round(1 / px)), W = Math.ceil(w / c), H = Math.ceil(h / c), med = new Float32Array(W * H).fill(NaN), memo = [], r = 7; // 1 m squares
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) { const v = []; let n = 0;
    for (let y = Y * c; y < Math.min(h, (Y + 1) * c); y += 2) for (let x = X * c; x < Math.min(w, (X + 1) * c); x += 2) { n++; const i = y * w + x; if (!mask[i] && dsm[i] > -500) v.push(dsm[i]) }
    if (v.length * 2 > n) med[Y * W + X] = v.sort((a, b) => a - b)[v.length >> 1] }
  return (x, y) => { const X = Math.floor(x / c), Y = Math.floor(y / c), k = Y * W + X; if (memo[k] != null) return memo[k]; const v = [];
    for (let b = Math.max(0, Y - r); b <= Math.min(H - 1, Y + r); b++) for (let a = Math.max(0, X - r); a <= Math.min(W - 1, X + r); a++) { const t = med[b * W + a]; if (t === t) v.push(t) }
    return memo[k] = v.length > 9 ? v.sort((a, b) => a - b)[Math.floor(v.length / 10)] : g };
}
// -> own: this house's roof in the photo, up: raised spots of the outline that aren't seen as roof (both turned), and ground, past, on, more: % of the
// outline that is ground, that the roof goes on past it, that is this roof, and that is another roof.
function seenRoof(o, th) {
  const px = o.px, R = m => Math.round(m / px), t = turned(o, th == null ? heading(o.fp) : th), { m, d, W, H, fp } = t, n = W * H, xs = fp.map(p => p[0]), ys = fp.map(p => p[1]);
  const box = r => [Math.min(...xs) - r / px, Math.min(...ys) - r / px, Math.max(...xs) + r / px, Math.max(...ys) + r / px], hm = refineByHeight(m, d, W, H, box(0), px), blind = hm.ground == null; // blind: no height map to go by, only the roof image
  const near = new Uint8Array(n); let all = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (inPoly([x + .5, y + .5], fp)) { near[y * W + x] = 1; all++ }
  const zone = grow(near, W, H, R(REACH), false), tol = grow(near, W, H, R(SLACK), false), done = new Uint8Array(n), away = new Uint8Array(n), fills = a => a.reduce((t, v, i) => t + (v && near[i] ? 1 : 0), 0); let any = false, own = new Uint8Array(n);
  for (let left = hm.mask.map((v, i) => v && zone[i] ? 1 : 0), half = fills(left) / 2, best = 0, k = 0; k < 4 && best <= half; k++) { const b = blob(left, W, H, box(REACH), R(.4)); if (!b) break; if (fills(b.m) > best) { best = fills(b.m); own = b.m } left = left.map((v, i) => v && !b.m[i] ? 1 : 0) } // the piece that fills most of the outline
  for (let s = 0; s < n; s++) if (own[s] && !tol[s] && !done[s]) { const st = [s], piece = []; let on = false; done[s] = 1; // one piece of roof past the outline: does it end, or run on?
    while (st.length) { const i = st.pop(); piece.push(i); for (const j of [i - 1, i + 1, i - W, i + W]) if (hm.mask[j] && !zone[j]) on = true; else if (own[j] && !tol[j] && !done[j]) { done[j] = 1; st.push(j) } }
    if (on) { any = true; piece.forEach(i => { away[i] = 1 }) } }
  const eave = grow(near, W, H, R(OVER / M2FT), false); if (any) { const cut = grow(away, W, H, R(SLACK) + 2, false); for (let i = 0; i < n; i++) if (cut[i] && !eave[i]) own[i] = 0 } // a neighbor's roof: on that side stop at the outline plus the overhang
  let bx0 = W, bx1 = -1, by0 = H, by1 = -1; if (blind) own.forEach((v, i) => { if (v) { const x = i % W, y = Math.floor(i / W); bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y) } });
  const inside = i => { const x = i % W, y = Math.floor(i / W); return x >= bx0 && x <= bx1 && y >= by0 && y <= by1 }; // blind: a gap within the roof's own rectangle may be a tree, so the outline stands there; past it there is no sign of a roof
  const level = blind ? null : yardLevel(m, d, W, H, px, hm.ground), low = new Uint8Array(n), up = new Uint8Array(n), more = new Uint8Array(n); let dropped = 0, on = 0, past = 0, size = 0;
  for (let i = 0; i < n; i++) { if (tol[i] && m[i] && !hm.mask[i]) dropped++;
    if (own[i]) { size++; if (near[i]) on++; else if (!tol[i]) past++ } else if (near[i] && hm.mask[i]) more[i] = 1; else if (eave[i]) { if (blind ? !inside(i) : d[i] > -500 && d[i] - level(i % W, Math.floor(i / W)) < 2) low[i] = near[i]; else up[i] = 1 } }
  const thick = (a, by = a) => { const q = grow(grow(a.map((v, i) => v || by[i] ? 1 : 0), W, H, R(.5), true), W, H, R(.5), false); return a.map((v, i) => v && q[i] ? 1 : 0) }, pc = v => v / (all || 1) * 100, sum = a => thick(a).reduce((t, v) => t + v, 0); // slivers under about 3 ft wide don't count
  return { own, blind, up: thick(up, own), W, H, back: t.back, box: box(REACH), dropped, size: size * px * px, ground: pc(sum(low)), past: pc(past), on: pc(on), more: pc(sum(more)) };
}
// The way the roof itself lies, when that boxes it clearly tighter than the outline's direction does. Radians to add.
function ownTurn({ own, W }) {
  const P = []; own.forEach((v, i) => { if (v && !(own[i - 1] && own[i + 1] && own[i - W] && own[i + W])) P.push([i % W, Math.floor(i / W)]) });
  const size = a => { const c = Math.cos(a), s = Math.sin(a); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const [x, y] of P) { const u = x * c + y * s, v = y * c - x * s; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v } return (u1 - u0) * (v1 - v0) };
  let best = 0, bs = size(0) * .97; for (let k = -29; k <= 30; k++) { const a = k * Math.PI / 120, v = size(a); if (v < bs) { bs = v; best = a } } return best;
}
// Does a good part of the building outline run slanted to the rest of it? Then the roof has slanted sides too.
const slanted = (P, px) => { const th = heading(P); return P.reduce((t, a, i) => { const b = P[(i + 1) % P.length], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); return t + (l * px > 2 && Math.abs(Math.sin(2 * (Math.atan2(dy, dx) - th))) > .39 ? l : 0) }, 0) > perim(P) * .1 };
// The edge of a (turned) roof as plain straight sides: bites, bumps and jogs too small to be real (1.3 ft on Fine detail) are smoothed away, so a ragged
// roof image doesn't add feet.
function plainEdge(m, W, H, px, detail, box, slant) {
  const jog = (detail === 'fine' ? .4 : detail === 'rough' ? 1.2 : .7) / px, r = Math.round(jog), b = blob(grow(grow(grow(m, W, H, r, false), W, H, 2 * r, true), W, H, r, false), W, H, box, 0);
  if (!b || slant) { const u = outline(b ? b.m : m, W, H, px, detail === 'fine' ? '' : detail, box); return u && u.px }
  const P = trace(b.m, W, H), C = P.filter((p, i) => { const a = P[(i - 1 + P.length) % P.length], c = P[(i + 1) % P.length]; return a[0] !== c[0] && a[1] !== c[1] }); // corners only
  let L = C.map((p, i) => { const flat = C[(i + 1) % C.length][1] === p[1]; return { flat, at: flat ? p[1] : p[0] } }); // each side as the line it lies on; its ends are its neighbors' lines
  while (L.length > 4) { const n = L.length, len = i => L[(i + 1) % n].at - L[(i - 1 + n) % n].at; let k = -1, s = jog; L.forEach((_, i) => { const v = Math.abs(len(i)); if (v < s) { s = v; k = i } }); if (k < 0) break;
    const a = (k - 1 + n) % n, c = (k + 1) % n, la = len(a), lc = len(c), wa = Math.abs(la), wc = Math.abs(lc); // drop the short side: the two beside it become one
    L[a] = { flat: L[a].flat, at: la * lc < 0 ? (wa > wc ? L[a].at : L[c].at) : (L[a].at * wa + L[c].at * wc) / (wa + wc || 1) }; L = L.filter((_, i) => i !== k && i !== c) }
  return L.map((x, i) => { const y = L[(i - 1 + L.length) % L.length]; return x.flat ? [y.at, x.at] : [x.at, y.at] });
}
// ---- which outline is the house? Never let a small Solar box stand in for a whole house.
// fp: Google's building footprint in mask pixels (or null). clip: Solar's building box. ga: Solar's roof footprint, sq m.
const SMALL = 65; // sq m (700 sq ft): a Solar "building" smaller than this is more likely one piece of a house
function chooseOutline(o) {
  const { mask, dsm, w, h, px, detail, clip, fp, ga } = o, m2 = P => area(P) * px * px, box = clip ? (clip[2] - clip[0]) * (clip[3] - clip[1]) * px * px : 0, ref = ga || box;
  const cut = (c, m) => { const hm = dsm ? refineByHeight(m, dsm, w, h, c, px) : { mask: m, dropped: 0 }; return { hm, ol: outline(hm.mask, w, h, px, detail, c) } };
  const pack = (r, kind, more) => Object.assign({ ol: r.ol, kind, heightChecked: r.hm.ground != null, dropped: r.hm.dropped }, more);
  if (fp) {
    const fa = m2(fp), part = a => !!(ref && a > ref * 1.5), solarPartial = part(fa), ring = P => ({ px: P, ft: P.map(p => [p[0] * px * M2FT, p[1] * px * M2FT]) });
    let s = mask ? seenRoof(o) : null; const off = !!s && s.ground + s.past > OFFBY;
    if (off && s.on >= 40 && s.more < 10 && s.size >= 45) { // the outline is wrong here: the roof in the photo is the house. Where a tree hides it, only its own rectangle is filled in
      const a = ownTurn(s); if (a) s = seenRoof(o, heading(fp) + a) || s;
      const { own, up, W } = s; let x0 = 1e9, x1 = 0, y0 = 1e9, y1 = 0; own.forEach((v, i) => { if (v) { const x = i % W, y = Math.floor(i / W); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y } });
      const P = plainEdge(own.map((v, i) => v || up[i] && i % W >= x0 && i % W <= x1 && i >= y0 * W && i < (y1 + 1) * W ? 1 : 0), W, s.H, px, detail, s.box, slanted(fp, px));
      if (P) return { ol: ring(s.back(P)), kind: 'trace', heightChecked: !s.blind, dropped: s.dropped, solarPartial: part(m2(P)), fpOff: { blind: s.blind, ground: s.ground / 100 * fa, past: s.past / 100 * fa } };
    }
    if (s && !off && s.on >= 80) { const P = plainEdge(s.own.map((v, i) => v || s.up[i] ? 1 : 0), s.W, s.H, px, detail, s.box, slanted(fp, px)); if (P) return { ol: ring(s.back(P)), kind: 'trace', heightChecked: !s.blind, dropped: s.dropped, solarPartial } }
    const P = inset(fp, -OVER / M2FT / px); // the roof trace missed part of the house: footprint plus the overhang
    return { ol: ring(P), kind: 'footprint', heightChecked: !!s && !s.blind, dropped: 0, solarPartial, fpMiss: off, fpUnseen: !!s && !off };
  }
  if (!mask) return { ol: null, small: !!ref && ref < SMALL };
  const a = cut(clip, mask); if (!clip) return pack(a, 'trace');
  const b = cut(null, mask), B = b.ol && b.ol.px, edge = B && B.some(p => p[0] < 2 || p[1] < 2 || p[0] > w - 2 || p[1] > h - 2), mine = a.ol ? m2(a.ol.px) : ref, more = B && m2(B) > mine * 1.5;
  if (B && !edge && m2(B) < 1500 && (!a.ol || ref < SMALL && more)) return pack(b, 'whole', { solarPartial: !!more }); // step outside the box
  return pack(a, 'trace', { cutoff: !!more, small: !!ref && ref < SMALL && (!a.ol || !!more) });
}
// ---- line the building outline up with the photo ----
// Google draws building outlines from its map, not from the photo, so the two can sit a few feet apart (Devon, Dec 24 2026: "why is the
// outline not center with satellite view"). Slide the outline, never resize it, to where its sides fall on the edges of the roof in
// Google's roof image. A side shared with an attached neighbour has no edge there, so it can't pull the outline; a tie means no move.
// With a height map, raised spots that aren't seen as roof (a porch, a tree over the eaves) count half, and yard inside the outline counts against it.
const SLIDE = 3; // m, about 10 ft: further than that is probably another roof
function alignShift(o) { // fp: outline in mask pixels. Returns [dx, dy] in mask pixels, or null to leave it
  const { mask, dsm, w, h, px, fp } = o; if (!mask || !fp || fp.length < 3) return null;
  const xs = fp.map(p => p[0]), ys = fp.map(p => p[1]), [x0, y0, x1, y1] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], { mask: m, ground: g } = refineByHeight(mask, dsm, w, h, [x0, y0, x1, y1], px), step = .5 / px, In = [];
  if (g != null) for (let y = y0 + step / 2; y < y1; y += step) for (let x = x0 + step / 2; x < x1; x += step) if (inPoly([x, y], fp)) In.push([x, y]);
  const P = inset(fp, -OVER / M2FT / px), sg = Math.sign(P.reduce((t, a, i) => { const b = P[(i + 1) % P.length]; return t + a[0] * b[1] - b[0] * a[1] }, 0)) || 1, T = [];
  P.forEach((a, i) => { const b = P[(i + 1) % P.length], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), n = Math.round(L * px / 0.25); for (let j = 0; j < n; j++) { const t = (j + .5) / n; T.push([a[0] + dx * t, a[1] + dy * t, dy / L * sg / px, -dx / L * sg / px]) } }); // point on a side, then 1 m outward
  if (!T.length) return null;
  const at = (x, y) => { x = Math.floor(x); y = Math.floor(y); if (x < 0 || y < 0 || x >= w || y >= h) return 0; const i = y * w + x; return m[i] ? 1 : g != null && dsm[i] - g >= 2 ? .5 : 0 };
  const score = (X, Y) => { let t = 0, yard = 0; for (const [x, y, nx, ny] of T) for (const d of [.3, .6, .9]) t += at(x + X - nx * d, y + Y - ny * d) - at(x + X + nx * d, y + Y + ny * d); for (const [x, y] of In) if (!at(x + X, y + Y)) yard++; return t / T.length / 3 - yard / (In.length || 1) }; // 1 = roof inside and none outside, all the way round
  const s0 = score(0, 0); let best = null, bs = s0 + .08; // it has to fit clearly better, and more so the further it moves
  for (let i = -15; i <= 15; i++) for (let j = -15; j <= 15; j++) { const d = Math.hypot(i, j) * .2; if (d < .3 || d > SLIDE) continue; const v = score(i * .2 / px, j * .2 / px) - .03 * d; if (v > bs) { bs = v; best = [i * .2 / px, j * .2 / px] } }
  return best;
}
window.__am = { alignShift, graphText, shapeFt, calibrate, get CAL() { return CAL }, get OVER() { return OVER }, pickFootprint, chooseOutline, rowsToBook, parseCSV, readXlsx, importFile, addToBook, book, errorBand, lfCalibrate, lfFor, get LFCAL() { return LFCAL }, sfCalibrate, sfFor, get SFCAL() { return SFCAL }, boxOutline, refineByHeight, edgeFeatures, learnStats, llToUtm, ll2px, get G() { return G }, sideLabels, get MINLAB() { return MINLAB }, showView, mapTool, mapType, utmToLL, px2ll, blob, trace, dp, square, outline, perim, area, inset, get S() { return S }, get last() { return last } }; // for testing

// ---- picture + editable outline ----
// S holds the live outline in image pixels. Edges flagged false in S.gut have no gutter (gable ends, porches).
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
  S = { res, f: res.rgb.px * M2FT, P: res.ol ? res.ol.px.map(p => [p[0] * k, p[1] * k]) : [], orig: null, gut: [] };
  S.wall = !!(res.fp && !res.fpOff && S.P.length >= 3); // Google's building outline backs up the size of the walls; they're always drawn from the roof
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
const roofEdited = () => JSON.stringify(S.P) !== JSON.stringify(S.orig.P);
// Walls: the overhang inside the roof edge, never Google's map outline (Devon, Dec 26 2026: "The white line is incorrect because it is using the maps
// view instead of the satellite view"). Only walls you move yourself on the live map leave the roof.
const wallPx = () => inset(S.P, OVER / S.f);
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
  mode = m; ['move', 'gut', 'meas'].forEach(k => { const b = $('m-' + k); if (b) b.setAttribute('aria-pressed', String(k === m)) });
  $('modehint').textContent = { '': 'Tap Fix corners to see the roof edge and change it.', move: 'Drag a yellow corner to fix the outline. Drag a white dot to add a corner. Double-tap a corner to remove it.', gut: 'Tap a roof edge to switch it between gutter (yellow) and no gutter (orange, like a gable end).', meas: 'Drag anywhere on the picture to measure a distance in feet.' }[m];
  if (m !== 'meas') meas = null; if (S) draw();
}
function pt(e) { const c = $('cv'), r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height] }
function tol() { const c = $('cv'); return 22 * c.width / c.getBoundingClientRect().width } // ~22 css px, finger-sized
function segDist(p, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy) }
function nearCorner(p) { let bi = -1, bd = tol(); S.P.forEach((q, i) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; bi = i } }); return bi }
function nearEdge(p, mid) { let bi = -1, bd = tol(); const P = S.P; P.forEach((a, i) => { const b = P[(i + 1) % P.length], d = mid ? Math.hypot((a[0] + b[0]) / 2 - p[0], (a[1] + b[1]) / 2 - p[1]) : segDist(p, a, b); if (d < bd) { bd = d; bi = i } }); return bi }
function down(e) {
  if (!S) return; const p = pt(e);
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
function changed() { draw(); report() }
function resetOutline() { S.P = S.orig.P.map(p => p.slice()); S.gut = S.orig.gut.slice(); changed(); status('Outline reset to Google\'s.') }

function canvasMeasures() {
  const n = S.P.length, ft = n >= 3 ? S.P.map(p => [ftOf(p[0]), ftOf(p[1])]) : null, W = ft ? wallPx().map(p => [ftOf(p[0]), ftOf(p[1])]) : null, edited = roofEdited();
  return { src: 'photo', wallFP: !!S.wall && !edited, sides: ft ? S.P.map((_, i) => sideFt(i)) : [], gut: S.gut, roofLF: ft ? perim(ft) : 0, roofSF: ft ? area(ft) : 0, wallLF: W ? perim(W) : 0, wallSF: W ? area(W) : 0, edited };
}
function report() { report0(); sendToGraph(); archiveNote() }
function report0() {
  const res = S.res, m = view === 'map' && G.roof ? mapMeasures() : canvasMeasures();
  const { roofLF, roofSF, wallLF, wallSF, sides, edited } = m;
  const gutLF = sides.reduce((t, L, i) => t + (m.gut[i] !== false ? L : 0), 0), noGut = sides.filter((L, i) => m.gut[i] === false).length;
  let runs = 0; sides.forEach((L, i) => { if (m.gut[i] !== false && m.gut[(i - 1 + sides.length) % sides.length] === false) runs++ }); if (!runs && gutLF > 0) runs = 1;
  const sp = res.bi.solarPotential || {}, whole = sp.wholeRoofStats || {}, segs = sp.roofSegmentStats || [];
  const pitch = segs.length ? segs.reduce((t, s) => t + (s.pitchDegrees || 0) * ((s.stats && s.stats.areaMeters2) || 0), 0) / Math.max(1, segs.reduce((t, s) => t + ((s.stats && s.stats.areaMeters2) || 0), 0)) : 0;
  const part = res.solarPartial, slopeSF = part ? (pitch ? roofSF / Math.cos(pitch * Math.PI / 180) : 0) : (whole.areaMeters2 || 0) * M2SQFT, groundSF = part ? 0 : (whole.groundAreaMeters2 || 0) * M2SQFT; // Solar's totals are only for its piece
  const rise = pitch ? Math.round(Math.tan(pitch * Math.PI / 180) * 12) : 0;
  const E = errorBand(res, m), sfc = sfFor(sfSrc(m), res.label), wallSFg = wallSF * sfc.k, lfc = lfFor(m, res.label), wallLFg = wallLF * lfc.k;
  if (lfc.k !== 1) { E.lf = Math.max(2, LFCAL.after, E.own); E.why.push([LFCAL.after, 'structure LF matched to your on-site LF on ' + lfc.n + ' houses']) }
  if (sfc.k !== 1 && SFCAL && SFCAL.on) { E.sf = Math.max(3, SFCAL.after, 2 * E.own); E.why.push([SFCAL.after, 'sq ft matched to Google on ' + sfc.why]) }
  if ($('hand') && last && last.label === res.label) ACTD[houseKey(res.label)] = readAct(); // keep what's typed while the outline changes
  const hk0 = houseKey(res.label), ch = ARCH.find(h => h.k === hk0); if (!(hk0 in BPCT) && ch && ch.basePct) BPCT[hk0] = ch.basePct;
  const fe = footEst(wallSF, Object.assign({}, ch && ch.actual || {}, ACTD[hk0] || {}), hk0, BPCT[hk0] || 0), at = atticEst(+(ch && ch.actual || {}).googleSF || 0, groundSF, roofSF, wallSFg);
  const CF = confidence(res, m, E), spouts = gutLF > 0 ? Math.max(runs, Math.ceil(low(gutLF, E.gut) / 35)) : 0;
  last = { conf: CF, atticSF: at.v, atticWhy: at.why, baseSF: fe.base, E, forced: res.forced, spouts, label: res.label, src: m.src, wallSet: !!m.wallSet, wallFP: !!m.wallFP, small: res.small, roofLF, gutLF, noGut, roofSF, wallLF, lfK: lfc.k, wallLFg, wallSF, wallSFg, sfK: sfc.k, sfWhy: sfc.why, slopeSF, groundSF, pitch, rise, segs: segs.length, date: res.bi.imageryDate, q: res.bi.imageryQuality, sides, edited };
  const lo = last.low = { gut: low(gutLF, E.gut), roof: low(roofLF, E.gut), wall: low(wallLFg, E.lf), sf: low(wallSFg, E.sf), roofSF: low(roofSF, E.sf), attic: at.typed ? at.v : low(at.v, E.sf), base: low(fe.base, E.sf) };
  const d = last.date ? [last.date.month, last.date.day, last.date.year].filter(Boolean).join('/') : '';
  $('lines').textContent = 'Yellow: ' + (m.edited ? 'the roof edge you fixed (it started as ' : '') + (res.fpOff ? 'the roof in the satellite picture; Google\'s map outline didn\'t fit' : res.kind === 'footprint' || res.forced ? 'Google\'s map outline, because ' + (res.noPhoto || 'the roof couldn\'t be checked in the satellite picture') : 'the roof in the satellite picture') + (m.edited ? ')' : '') + '. White: ' + (m.wallSet ? 'walls you moved' : 'walls, ' + OVER + ' ft inside it') + '. Version ' + VER + '.';
  $('out').innerHTML =
    '<h2>' + esc(res.label) + '</h2>' +
    (res.small && !m.edited ? '<p class="warn">Don\'t use this number yet: Google only outlined a small piece of this building. On the Live map, tap Roof edge and drag the yellow line around the whole house.</p>' :
      res.forced ? '<p class="warn">Forced estimate: the roof couldn\'t be traced, so this uses Google\'s building box. Fix it on the Live map to narrow the error.</p>' : '') +
    (res.cutoff && !res.small && !m.edited ? '<p class="warn">The roof keeps going past Google\'s box for this building. On the Live map, tap Roof edge and check that the yellow line covers the whole house (or that a neighbor isn\'t attached).</p>' : '') +
    '<p class="' + (CF.tier === 'manual' ? 'warn' : 'hint') + '"><b>Confidence ' + CF.score + '/100: ' + TIER[CF.tier] + '.</b> ' + (CF.tier === 'auto' ? 'These numbers can fill the graph and notes without a site check.' : CF.tier === 'check' ? 'Check one wall on site before you quote.' : 'Don\'t quote these numbers. Measure on site.') + (CF.why.length ? ' Reasons: ' + esc(CF.why.join('; ')) + '.' : '') + ' (Version ' + VER + ')</p>' +
    '<div class="kpis"><div><b>' + nE(lo.gut) + '</b><small>Gutter LF' + (noGut ? ', ' + noGut + ' edge' + (noGut > 1 ? 's' : '') + ' without' : '') + '</small></div><div><b>' + nE(lo.wall) + '</b><small>Structure LF' + (lfc.k !== 1 ? ', matched to your LF' : '') + '</small></div><div><b>' + nE(lo.sf) + '</b><small>Structure sq ft' + (sfc.k !== 1 ? ', matched to Google' : '') + '</small></div></div>' +
    '<p class="hint">' + LOWNOTE + ' Likely range: gutters ' + rng(gutLF, E.gut) + ' LF, structure ' + rng(wallLFg, E.lf) + ' LF, ' + rng(wallSFg, E.sf) + ' sq ft.' + (lfc.k !== 1 ? ' Structure LF is the walls inside the roof edge (' + nE(wallLF) + ' LF) × ' + lfc.k.toFixed(3) + ', learned from your on-site LF on ' + lfc.n + ' houses.' : '') + (sfc.k !== 1 ? ' Sq ft is the outline\'s ' + nE(wallSF) + ' × ' + sfc.k.toFixed(3) + ', learned from Google sq ft on ' + esc(sfc.why) + '.' : '') + '</p>' +
    '<table><tbody>' +
    '<tr><td>Downspouts (est.)</td><td>' + spouts + ' (about 1 per 35 ft of gutter, at least 1 per gutter run)</td></tr>' +
    '<tr><td>Gutter edges</td><td>' + (noGut ? 'The roofline, less the ' + noGut + ' edge' + (noGut > 1 ? 's' : '') + ' you turned off' : 'The whole roofline') + '. Tap Gutters on/off to change an edge.</td></tr>' +
    '<tr><td>Roof edge, all sides</td><td>' + nE(lo.roof) + ' LF</td></tr>' +
    '<tr><td>Attic sq ft (est.)</td><td>' + nE(lo.attic) + '<small class="hint"> · ' + esc(at.why) + '</small></td></tr>' +
    '<tr><td>Basement / crawl sq ft (est.)<div class="pcts" role="group" aria-label="Basement or crawl space, share of the foundation">' + [100, 75, 50, 25].map(v => '<button type="button" data-bpct="' + v + '" aria-pressed="' + (fe.pct === v) + '">' + v + '%</button>').join('') + '</div></td><td>' + (fe.slab ? 'none (slab)' : nE(lo.base) + '<small class="hint"> · ' + Math.round(fe.baseWhy.r * 100) + '% of the ' + nE(low(wallSF, E.sf)) + ' sq ft foundation, ' + esc(fe.baseWhy.why) + (fe.pct ? '' : '. Tap a % to set it') + '</small>') + '</td></tr>' +
    '<tr><td>Roof footprint (from above)</td><td>' + nE(lo.roofSF) + ' sq ft</td></tr>' +
    (groundSF ? '<tr><td>Google\'s roof footprint</td><td>' + nE(groundSF) + ' sq ft</td></tr>' : '') +
    (slopeSF ? '<tr><td>Sloped roof surface' + (part ? ' (est. from pitch)' : '') + '</td><td>' + nE(slopeSF) + ' sq ft</td></tr>' : '') +
    (pitch ? '<tr><td>Average pitch</td><td>about ' + rise + '/12 (' + Math.round(pitch) + '°), ' + last.segs + ' roof planes</td></tr>' : '') +
    (sides.length ? '<tr><td>Sides, roof edge</td><td>' + sides.filter(s => s >= 1).map(fmtL).join(', ') + '</td></tr>' : '') +
    (groundSF && roofSF > groundSF * 1.3 ? '<tr><td colspan="2" class="warn">This outline is much bigger than Google\'s own roof size (' + nE(roofSF) + ' vs ' + nE(groundSF) + ' sq ft). It may include a neighbor\'s roof. Fix corners or check it on the Live map.</td></tr>' : '') +
    '<tr><td>How sure</td><td>' + esc(E.why.map(w => w[1] + ' (±' + Math.round(w[0]) + '%)').join('; ') + (m.wallSet ? '' : m.wallFP ? '; structure is ' + OVER + ' ft inside the roof edge, and Google\'s building outline is about that size' : '; structure uses a ' + OVER + ' ft overhang guess')) + '</td></tr>' +
    '<tr><td>Building outline</td><td>' + (res.fp ? 'Found, ' + nE(area(res.fp) * S.f * S.f) + ' sq ft' + (res.fpOff ? '. Not used: in the photo, ' + [[res.fpOff.ground, res.fpOff.blind ? ' of it is not roof' : ' of it is open ground'], [res.fpOff.past, ' of roof is left out']].filter(x => x[0] >= 1).map(x => nE(x[0] * M2SQFT) + ' sq ft' + x[1]).join(' and ') : res.slide ? ', moved ' + Math.max(1, Math.round(Math.hypot(...res.slide) * S.f)) + ' ft to line up with the roof photo' : '') + (part ? '. Solar data only covered part of the house, so it wasn\'t used for size' : '') : esc('Not available' + (res.fpWhy ? ': ' + res.fpWhy : ' for this address'))) + '</td></tr>' +
    '<tr><td>Shadows</td><td>' + (res.heightChecked ? 'Checked with Google\'s height map' + (res.shadowFt2 >= 5 ? ': ' + nE(res.shadowFt2) + ' sq ft at ground level left out' : '') : 'No height map for this spot; check edges by eye') + '</td></tr>' +
    '<tr><td>Imagery</td><td>' + esc([d, last.q ? last.q.toLowerCase() + ' quality' : ''].filter(Boolean).join(', ')) + '</td></tr>' +
    '<tr><td>Outline</td><td>' + (m.src === 'map' ? 'Live map: walls ' + (m.wallSet ? 'moved by you' : OVER + ' ft inside the roof edge') : (edited ? 'Fixed by hand on photo' : res.kind === 'footprint' ? 'Google\'s building outline plus ' + OVER + ' ft overhang' : 'As Google traced it')) + '</td></tr>' +
    '</tbody></table>' +
    '<p class="hint">' + (m.src === 'map' ? 'White = walls (' + (m.wallSet ? 'moved by you' : OVER + ' ft inside the roof edge') + '). Yellow numbers = roof edge lengths as drawn; tap Roof edge to see the line. Orange = no gutter.' : 'Yellow numbers = roof edge lengths as drawn. Orange dashed = no gutter. Dashed white = structure, estimated ' + OVER + ' ft inside the roof edge.') + ' Check one wall on site.</p>' +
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
  const T0 = tests().filter(t => t.roof > 0 && t.hand > 0 && !t.wallSet && !t.wallFP), seen = new Set(tests().map(t => houseKey(t.label)));
  // archive houses whose walls you traced on the live map count too: the traced walls are the true structure for that roof edge
  const T1 = ARCH.filter(h => h.final && h.final.wallSet && h.final.src === 'map' && h.final.roofLF > 0 && h.final.wallLF > 0 && !seen.has(h.k)).map(h => ({ label: h.label, roof: h.final.roofLF, hand: h.final.wallLF, wall: (h.auto && h.auto.wallLF) || h.final.wallLF, map: 1 }));
  const T = T0.concat(T1), med = a => { const b = a.slice().sort((x, y) => x - y), k = b.length >> 1; return b.length % 2 ? b[k] : (b[k - 1] + b[k]) / 2 };
  if (T.length < 3) { OVER = OVER0; CAL = null; sfCalibrate(); lfCalibrate(); return }
  const d = T.map(t => (t.roof - t.hand) / 8), clamp = v => Math.max(0, Math.min(4, v));
  const loo = T.map((t, i) => { const di = clamp(med(d.filter((_, j) => j !== i))); return Math.abs((t.roof - 8 * di) - t.hand) / t.hand * 100 });
  const before = T.map(t => Math.abs(t.wall - t.hand) / t.hand * 100);
  OVER = Math.round(clamp(med(d)) * 100) / 100;
  sfCalibrate(); lfCalibrate();
  CAL = { n: T.length, map: T1.length, over: OVER, loo: loo.reduce((a, b) => a + b, 0) / loo.length, looMax: Math.max(...loo), before: before.reduce((a, b) => a + b, 0) / before.length, outliers: T.filter((t, i) => loo[i] > 8).map(t => t.label) };
}
// ---- structure LF from Google's building outline, matched to your on-site LF (Devon, Dec 19 2026) ----
// The overhang calibration below only learns from houses whose walls were estimated inside the roof edge. Houses whose walls
// came from Google's building outline (most of them) were never checked against your Structure LF. Here each such house gives a
// ratio, your on-site LF ÷ Magic Measure's LF; the median of your other houses multiplies the next house's structure LF, and
// only when leave-one-out shows it gets closer to your numbers. Walls you traced on the map are left as traced.
let LFCAL = null;
const lfUse = f => !!(f && f.wallFP && !f.wallSet);
function lfRows() { return ARCH.map(h => ({ h, a: (h.actual && h.actual.structLF) || h.hand })).filter(x => x.a > 0 && x.h.final && x.h.final.wallLF > 0 && lfUse(x.h.final)).map(x => ({ k: x.h.k, raw: x.h.final.wallLF, a: x.a, r: x.a / x.h.final.wallLF })) }
function lfPick(rows, skipK) { const med = a => { const b = a.slice().sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2 }, L = rows.filter(x => x.k !== skipK);
  return L.length >= 3 ? { k: Math.max(0.7, Math.min(1.3, med(L.map(x => x.r)))), n: L.length } : null }
function lfCalibrate() {
  const rows = lfRows(); if (rows.length < 3) { LFCAL = rows.length ? { n: rows.length, on: false } : null; return }
  const miss = (v, a) => Math.abs(v - a) / a * 100, b = [], af = [];
  rows.forEach(x => { const p = lfPick(rows, x.k); b.push(miss(x.raw, x.a)); af.push(miss(x.raw * (p ? p.k : 1), x.a)) });
  const avg = v => v.reduce((t, x) => t + x, 0) / v.length; LFCAL = { n: rows.length, on: avg(af) < avg(b), before: avg(b), after: avg(af) };
}
function lfFor(m, label) { if (!lfUse(m) || !LFCAL || !LFCAL.on) return { k: 1, n: 0 }; const p = lfPick(lfRows(), houseKey(label)); return p || { k: 1, n: 0 } }
function lfCalLine() {
  if (!LFCAL) return ''; if (LFCAL.n < 3) return 'Structure LF on ' + LFCAL.n + ' of 3 houses with Google\'s building outline needed to start matching it to your on-site LF.';
  return LFCAL.on ? 'Structure LF (Google building outline) vs your on-site LF: was ' + LFCAL.before.toFixed(1) + '% off on average, now ' + LFCAL.after.toFixed(1) + '% (' + Math.round((1 - LFCAL.after / LFCAL.before) * 100) + '% closer) on ' + LFCAL.n + ' houses.'
    : 'Structure LF vs your on-site LF: ' + LFCAL.before.toFixed(1) + '% off on ' + LFCAL.n + ' houses, with no steady pattern to correct yet.';
}
// ---- structure sq ft matched to Google (Devon, Dec 19 2026: "structural sq ft 50% closer to Google's measurement") ----
// Type the house's sq ft as Google Earth / Google Maps measures it in On-site numbers. Each house gives a ratio, Google sq ft ÷
// Magic Measure's own sq ft. The median ratio of your other houses (same wall source first: traced, Google outline or overhang
// estimate) multiplies the next house's sq ft. Leave-one-out says how far off a new house would have been, before and after;
// the ratio is only used when it actually gets closer to Google. Until 3 houses have a Google number, nothing changes.
let SFCAL = null;
const sfSrc = f => f.wallSet ? 'set' : f.wallFP ? 'fp' : 'est', SFNAME = { set: 'walls traced on the map', fp: 'Google building outline', est: 'overhang estimate' };
function sfRows() { return ARCH.filter(h => h.final && h.final.wallSF > 0 && h.actual && h.actual.googleSF > 0).map(h => ({ k: h.k, label: h.label, s: sfSrc(h.final), raw: h.final.wallSF, g: h.actual.googleSF, r: h.actual.googleSF / h.final.wallSF })) }
function sfPick(rows, src, skipK) { // -> { k, n, why } from your other houses
  const med = a => { const b = a.slice().sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2 }, L = rows.filter(x => x.k !== skipK);
  const same = L.filter(x => x.s === src), use = same.length >= 3 ? same : L.length >= 3 ? L : null;
  if (!use) return null; return { k: Math.max(0.6, Math.min(1.6, med(use.map(x => x.r)))), n: use.length, why: use === same ? 'your ' + use.length + ' houses with the ' + SFNAME[src] : 'your ' + use.length + ' houses' };
}
function sfCalibrate() {
  const rows = sfRows(); if (rows.length < 3) { SFCAL = rows.length ? { n: rows.length, on: false } : null; return }
  const miss = (v, g) => Math.abs(v - g) / g * 100, b = [], a = [];
  rows.forEach(x => { const p = sfPick(rows, x.s, x.k); b.push(miss(x.raw, x.g)); a.push(miss(x.raw * (p ? p.k : 1), x.g)) });
  const avg = v => v.reduce((t, x) => t + x, 0) / v.length, before = avg(b), after = avg(a);
  SFCAL = { n: rows.length, on: after < before, before, after, bias: avg(rows.map(x => (x.raw - x.g) / x.g * 100)) };
}
function sfFor(src, label) { // -> { k, why } for the house on screen (its own Google number is left out, so it can be checked)
  if (!SFCAL || !SFCAL.on) return { k: 1, why: '' }; const p = sfPick(sfRows(), src, houseKey(label)); return p ? { k: p.k, why: p.why } : { k: 1, why: '' };
}
function sfCalLine() {
  if (!SFCAL) return 'Type Google sq ft for 3 houses to match structure sq ft to Google.';
  if (SFCAL.n < 3) return 'Google sq ft on ' + SFCAL.n + ' of 3 houses needed to start matching structure sq ft to Google.';
  const cut = SFCAL.before > 0 ? (1 - SFCAL.after / SFCAL.before) * 100 : 0;
  return SFCAL.on ? 'Structure sq ft vs Google: was ' + SFCAL.before.toFixed(1) + '% off on average, now ' + SFCAL.after.toFixed(1) + '% (' + Math.round(cut) + '% closer) on ' + SFCAL.n + ' houses.'
    : 'Structure sq ft vs Google: ' + SFCAL.before.toFixed(1) + '% off on ' + SFCAL.n + ' houses, with no steady pattern to correct yet, so it is left as measured.';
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
  L.push({ label: last.label, hand: v, wall: Math.round(last.wallLF * 10) / 10, roof: Math.round(last.roofLF * 10) / 10, sf: Math.round(last.wallSF), edited: last.edited, wallSet: !!last.wallSet, wallFP: !!last.wallFP });
  try { localStorage.setItem(TESTK, JSON.stringify(L)) } catch (e) {}
  calibrate(); status('Saved to the test list on this device.' + (CAL ? ' Calibrated: overhang ' + CAL.over + ' ft, typical miss ' + CAL.loo.toFixed(1) + '%.' : '')); showTests(); if (S) { if (G.roof && !G.wallSet && window.google && google.maps && google.maps.event) { try { buildMap() } catch (e) {} } report() }
}
function testText() { return tests().map(t => t.label + ' | yours ' + t.hand + ' LF | auto structure ' + ev(t.wall) + ' LF (' + (pct(t.wall, t.hand) >= 0 ? '+' : '') + pct(t.wall, t.hand).toFixed(1) + '%)' + (t.roof ? ' | roof edge ' + ev(t.roof) + ' LF' : '') + ' | ' + ev(t.sf) + ' sq ft' + (t.edited ? ' | outline fixed by hand' : '')).join('\n') }
function showTests() {
  const L = tests(), el = $('tests'); if (!el) return; if (!L.length) { el.innerHTML = ''; return }
  el.innerHTML = '<table><tbody>' + L.map(t => { const p = pct(t.wall, t.hand); return '<tr><td>' + esc(t.label) + '</td><td>' + nE(t.wall) + ' vs ' + n0(t.hand) + ' (' + (p >= 0 ? '+' : '') + p.toFixed(1) + '%)</td></tr>' }).join('') + '</tbody></table>' +
    (CAL ? '<p class="hint"><b>Calibration:</b> overhang ' + CAL.over + ' ft (was ' + OVER0 + '). Typical miss on a new house ' + CAL.loo.toFixed(1) + '% (worst ' + CAL.looMax.toFixed(1) + '%), was ' + CAL.before.toFixed(1) + '% before.' + (CAL.outliers.length ? ' Check these, they miss by more than 8%: ' + esc(CAL.outliers.join('; ')) + '.' : '') + '</p>' : '<p class="hint">Save 3 or more houses (outline as Google traced it, walls not traced) to calibrate.</p>') +
    '<div class="row"><button id="copytests">Copy test list</button><button id="cleartests">Clear list</button></div>';
  $('copytests').onclick = async () => status(await copyText(testText()) ? 'Test list copied. Paste it to Claude.' : 'Copy was blocked.', false);
  $('cleartests').onclick = () => { try { localStorage.removeItem(TESTK) } catch (e) {} calibrate(); showTests() };
}
function notesText() {
  const L = last; if (!L) return '';
    return [L.label, (L.conf ? 'Confidence: ' + L.conf.score + '/100, ' + TIER[L.conf.tier] + (L.conf.tier === 'manual' ? ' (do not quote)' : '') + '\n' : '') + (L.small && !L.edited ? 'DO NOT USE: only part of the house was outlined\n' : '') + (L.forced ? 'FORCED ESTIMATE (roof not traced, from Google building box)\n' : '') + LOWNOTE + '\n' + 'Gutters: ' + nE(L.low.gut) + ' LF (range ' + rng(L.gutLF, L.E.gut) + ')' + (L.noGut ? ' (' + L.noGut + ' roof edge' + (L.noGut > 1 ? 's' : '') + ' without gutter)' : ''), 'Downspouts (est.): ' + L.spouts, 'Roof edge, all sides: ' + nE(L.low.roof) + ' LF', (L.wallSet ? 'Structure (traced on map): ' : L.wallFP ? 'Structure (inside the roof edge' + (L.lfK && L.lfK !== 1 ? ', matched to your on-site LF' : '') + '): ' : 'Structure (est. ' + OVER + ' ft inside roof edge): ') + nE(L.low.wall) + ' LF (range ' + rng(L.wallLFg, L.E.lf) + ')', 'Structure sq ft' + (L.sfK && L.sfK !== 1 ? ' (matched to Google)' : L.wallSet || L.wallFP ? '' : ' (est.)') + ': ' + nE(L.low.sf) + ' (range ' + rng(L.wallSFg, L.E.sf) + ')', 'Roof footprint: ' + nE(L.low.roofSF) + ' sq ft', 'Attic sq ft (' + L.atticWhy + '): ' + nE(L.low.attic)]
    .concat(L.slopeSF ? ['Sloped roof surface: ' + nE(L.slopeSF) + ' sq ft'] : [], L.pitch ? ['Average pitch: about ' + L.rise + '/12'] : [], ['Source: Magic Measure (Google Solar API roof data)' + (L.src === 'map' ? ', checked on Google satellite and map view' : '') + (L.edited ? ', outline adjusted by hand' : '') + '. Verify on site.']).join('\n');
}
async function copyText(t) { try { await navigator.clipboard.writeText(t); return true } catch (e) { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); let ok = false; try { ok = document.execCommand('copy') } catch (x) {} a.remove(); return ok } }
// ---- Copy for the graph: the numbers plus the outlines in feet (north up, y down), for the Property graph to draw on its grid.
// The live map's tiles can't be copied into another page. The roof photo (Solar API image, the Photo view) can, so Copy for the graph
// carries a small cut-out of it as MM-PHOTO, in the same feet as the outline. Copy for the notes and the archive never carry it.
function shapeFt() {
  if (view === 'map' && G.roof) {
    const r = pathArr(G.roof), w = pathArr(G.wall); if (r.length < 3) return null;
    const lat0 = r[0].lat(), lng0 = r[0].lng(), R = 6371008.8 * M2FT, k = Math.PI / 180, c = Math.cos(lat0 * k);
    const f = p => [(p.lng() - lng0) * k * R * c, -(p.lat() - lat0) * k * R];
    return { roof: r.map(f), wall: w.length > 2 ? w.map(f) : null, at: p => { const q = px2ll(p, S.res); return f({ lat: () => q.lat, lng: () => q.lng }) } };
  }
  if (!S || S.P.length < 3) return null;
  return { roof: S.P.map(p => [ftOf(p[0]), ftOf(p[1])]), wall: wallPx().map(p => [ftOf(p[0]), ftOf(p[1])]), at: p => [ftOf(p[0]), ftOf(p[1])] };
}
const PIC_MAX = 60000, PIC_EDGE = 20; // characters a copied picture may take; ft of yard kept around the house
// The roof photo around the house, redrawn north up in the outline's own feet so 1 ft on the graph is 1 ft in the picture. at: photo pixel -> feet
function roofPic(sh) {
  if (!S || !base || !sh.at || S.res.rgb.blank) return null;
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
  const sh = shapeFt(); if (!sh) return notesText();
  const all = sh.roof.concat(sh.wall || []), cx = (Math.min(...all.map(p => p[0])) + Math.max(...all.map(p => p[0]))) / 2, cy = (Math.min(...all.map(p => p[1])) + Math.max(...all.map(p => p[1]))) / 2;
  const q = P => P && P.map(p => [Math.round((p[0] - cx) * 100) / 100, Math.round((p[1] - cy) * 100) / 100]);
  const gut = (view === 'map' && G.roof ? G.gut : S.gut) || [];
  const conf = last && last.conf ? { score: last.conf.score, tier: last.conf.tier } : null; // tier tells the graph whether to auto-fill
  let pic = null; if (withPic) try { pic = roofPic(sh) } catch (e) {} // no picture is better than no numbers
  const n2 = v => Math.round(v * 100) / 100;
  return notesText() + (pic ? '\nMM-PHOTO ' + JSON.stringify({ v: 1, x: n2(pic.x - cx), y: n2(pic.y - cy), w: n2(pic.w), h: n2(pic.h), src: pic.src }) : '') + '\nMM-SHAPE ' + JSON.stringify({ v: 1, roof: q(sh.roof), wall: q(sh.wall), gut: sh.roof.map((_, i) => gut[i] !== false), walls: last && last.wallSet ? 'traced' : last && last.wallFP ? 'outline' : 'est', conf });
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
  return { src: 'map', wallSet: G.wallSet, wallFP: !G.wallSet && S.wall && G.wallFP && !G.edited, edited: G.edited, gut: G.gut, sides: r.map((p, i) => sp.computeDistanceBetween(p, r[(i + 1) % r.length]) * M2FT), roofLF: ringLen(r), roofSF: ringArea(r), wallLF: ringLen(w), wallSF: ringArea(w) };
}
async function showView(v) {
  ['photo', 'map'].forEach(k => $('v-' + k).setAttribute('aria-pressed', String(k === v)));
  if (v === 'photo') { view = 'photo'; $('cvbox').hidden = false; $('mapbox').hidden = true; if (S) report(); return }
  if (!S || S.P.length < 3) return false;
  try { status('Loading the live map…'); await loadMaps() } catch (e) { status(e.message + ' Showing the roof photo instead.', true); showView('photo'); return false }
  view = 'map'; $('cvbox').hidden = true; $('mapbox').hidden = false;
  if (G.res !== S.res) buildMap(); else google.maps.event.trigger(G.map, 'resize');
  status('To fix the outline, tap Roof edge or Walls.'); report(); return true;
}
function buildMap() {
  const res = S.res; G.res = res; G.gut = S.gut.slice(); G.wallSet = false; G.wallFP = S.wall && !roofEdited(); G.edited = G.moved = G.moving = false;
  let roofLL = S.P.map(p => LL(px2ll(p, res))), wallLL = wallPx().map(p => LL(px2ll(p, res)));
  if (RESTORE && RESTORE.res === res) { const v = RESTORE.s, toLL = a => a.map(([lat, lng]) => LL({ lat, lng })); RESTORE = null; // back from the archive
    roofLL = toLL(v.roof); if (v.wall && v.wall.length >= 3 && v.wallSet) wallLL = toLL(v.wall); G.gut = v.gut && v.gut.length === roofLL.length ? v.gut.slice() : S.gut.slice(); G.wallSet = !!v.wallSet; G.wallFP = !!v.wallFP && !v.edited; G.edited = !!v.edited; G.moved = !!v.moved }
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
      was = null; other.setOptions({ visible: true }); setTimeout(() => { G.moving = false; G.moved = true; drawNoGut(); mapLabels(); report() }, 0) }) });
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
function resetMap() { if (S) { buildMap(); report(); status('Live map outline reset.') } }

// ---- gutters: the roofline is the gutter line (Devon, Dec 22 2026), so every roof edge counts until you tap it off with Gutters on/off.
// The marks you leave on a house are still kept on this device (learnFrom), as before.
const allGutters = P => P.length >= 3 ? P.map(() => true) : [];
const LEARNK = 'am-learn';
function edgeFeatures(P, res) { // P in rgb pixels; returns one feature per edge
  const n = P.length, px = res.rgb.px, sg = Math.sign(P.reduce((t, q, i) => { const r = P[(i + 1) % n]; return t + (q[0] * r[1] - r[0] * q[1]) }, 0)) || 1;
  const segs = ((res.bi.solarPotential || {}).roofSegmentStats || []).filter(s => s.center && s.pitchDegrees != null).map(s => ({ p: ll2px({ lat: s.center.latitude, lng: s.center.longitude }, res), az: s.azimuthDegrees || 0, pitch: s.pitchDegrees, a: (s.stats && s.stats.areaMeters2) || 0 }));
  const xs = P.map(p => p[0]), ys = P.map(p => p[1]), reach = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * 0.6;
  return P.map((a, i) => {
    const b = P[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    const nx = dy / L * sg, ny = -dx / L * sg; // outward normal in image space (x east, y south)
    const bearing = (Math.atan2(nx, -ny) * 180 / Math.PI + 360) % 360, lenFt = L * px * M2FT;
    let best = null;
    segs.forEach(s => { if (s.pitch < 5) return; const d = Math.hypot(s.p[0] - mx, s.p[1] - my); if (d > reach) return;
      const inside = (s.p[0] - mx) * nx + (s.p[1] - my) * ny < 0; if (!inside) return; // plane must sit on the house side of the edge
      const ang = Math.abs(((s.az - bearing) % 360 + 540) % 360 - 180); const sc = ang + d * px * 2; if (!best || sc < best.sc) best = { sc, ang } });
    const flat = segs.length > 0 && segs.every(s => s.pitch < 5);
    return { ang: best ? best.ang : null, lenFt, flat, key: (best ? 'a' + Math.min(5, Math.floor(best.ang / 15)) : flat ? 'flat' : 'none') + (lenFt < 8 ? 's' : '') };
  });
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

// ---- forced measurement: when the roof can't be traced, use Google's own box for the building, shrunk to
// Google's roof footprint size, so there is always a number (with a wide error band).
function boxOutline(res, clipPx) { // clipPx: building box in rgb pixels [x0,y0,x1,y1]
  let [x0, y0, x1, y1] = clipPx; const px = res.rgb.px, bw = (x1 - x0) * px, bh = (y1 - y0) * px, ga = ((res.bi.solarPotential || {}).wholeRoofStats || {}).groundAreaMeters2;
  if (ga && bw * bh > ga) { const k = Math.sqrt(ga / (bw * bh)), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; x0 = cx + (x0 - cx) * k; x1 = cx + (x1 - cx) * k; y0 = cy + (y0 - cy) * k; y1 = cy + (y1 - cy) * k }
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
}
function blankImage(res, radius) { const px = 0.1, n = Math.round(radius * 2 / px), v = new Uint8Array(n * n).fill(40); return { w: n, h: n, bands: [v, v, v], px, geo: null, blank: true } }
// ---- error estimate: each known weakness adds to a ± band (root-sum-square); your saved test houses calibrate it
function errorBand(res, m) {
  let own = 0; const why = [], add = (pct, t, here) => { if (pct > 0) why.push([pct, t]); if (here) own = Math.max(own, pct) }; // own: a doubt about this very house, which matching to your other houses can't take away
  const q = (res.bi.imageryQuality || '').toUpperCase(); add(q === 'HIGH' ? 2 : q === 'MEDIUM' ? 4 : 7, 'imagery quality ' + (q ? q.toLowerCase() : 'unknown'));
  if (res.small && !m.edited) add(70, 'Google only outlined a small piece of this building');
  else if (res.cutoff && !m.edited) add(20, 'the roof continues past Google\'s building box');
  if (res.kind === 'whole' && !m.edited) add(12, 'no building outline, followed the roof past Google\'s small box');
  if (res.kind === 'footprint' && !m.edited) add(6, 'roof not traced, used the building outline plus overhang');
  else if (res.forced) add(15, 'roof couldn\'t be traced, used Google\'s building box');
  else if (!res.heightChecked) add(4, 'no height map, shadows not checked');
  const ga = (((res.bi.solarPotential || {}).wholeRoofStats || {}).groundAreaMeters2 || 0) * M2SQFT;
  if (res.fpMiss && !m.edited && !m.wallSet) add(25, 'the building outline doesn\'t match what the photo shows', true);
  if (res.fp && !res.fpOff && res.kind === 'trace' && !m.edited) { const P = res.P0 || S.orig.P, t = perim(inset(P, OVER / (res.rgb.px * M2FT))), f = perim(res.fp), d = Math.abs(t / f - 1) * 100; if (d > 6) add(Math.min(25, d / 2), 'roof trace and building outline differ by ' + Math.round(d) + '%', !m.wallSet) }
  if (ga && m.roofSF && !m.edited && !res.solarPartial) { const d = Math.abs(m.roofSF / ga - 1) * 100; if (d > 8) add(Math.min(25, d / 2), 'outline size differs ' + Math.round(d) + '% from Google\'s roof size') }
  const base = Math.sqrt(why.reduce((t, w) => t + w[0] * w[0], 0));
  let lf;
  if (m.wallSet) lf = Math.sqrt(base * base + 1); // walls traced on the live map
  else if (m.wallFP) lf = Math.sqrt(base * base + 4); // walls from Google's building outline
  else if (CAL) { lf = Math.max(CAL.loo, Math.sqrt(base * base * 0.25 + CAL.loo * CAL.loo)); why.push([CAL.loo, 'calibrated on your ' + CAL.n + ' checked houses (overhang ' + CAL.over + ' ft)']) }
  else lf = Math.sqrt(base * base + 9); // fixed 1.25 ft overhang guess, not calibrated yet
  const T = tests(); if (!CAL && T.length >= 3) { const avg = T.reduce((t, x) => t + Math.abs(pct(x.wall, x.hand)), 0) / T.length; if (avg > lf) { why.push([avg, 'your ' + T.length + ' test houses were off by ' + avg.toFixed(1) + '% on average']); lf = avg } }
  const guessed = m.gut.length && !learnStats().houses; const gut = Math.sqrt(base * base + (guessed ? 6 * 6 : 3 * 3));
  return { lf: Math.max(2, lf), sf: Math.max(3, lf * 2), gut: Math.max(2, gut), roof: Math.max(2, base), own, why };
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
  if (res.noPhoto && !m.edited && !m.wallSet) limit(70, res.noPhoto);
  if (res.small && !m.edited) limit(20, 'only part of the house was outlined');
  if (res.forced && !m.edited) limit(40, 'roof not traced, used Google\'s building box');
  if (res.cutoff && !res.small && !m.edited) limit(55, 'roof runs past Google\'s building box');
  if (res.fpMiss && !m.edited && !m.wallSet) limit(40, 'Google\'s building outline doesn\'t match what the photo shows');
  if (res.fpOff && !m.edited) limit(70, 'Google\'s building outline doesn\'t match the roof, so the roof in the photo was measured' + (res.fpOff.blind ? ' (no height map here, so a tree may hide some of it)' : ''));
  if (res.fpUnseen && !m.edited && !m.wallSet) limit(70, 'part of the roof can\'t be seen in the photo, so Google\'s building outline was used');
  if (!m.wallSet && !m.wallFP) {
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

// The height map as the same squares as the roof image, in case Google sends the two in different sizes (they cover the same ground).
const fit = (t, to) => { const a = t.bands[0]; if (t.w === to.w && t.h === to.h) return a; const out = new Float32Array(to.w * to.h); for (let y = 0; y < to.h; y++) for (let x = 0; x < to.w; x++) out[y * to.w + x] = a[Math.floor((y + .5) * t.h / to.h) * t.w + Math.floor((x + .5) * t.w / to.w)]; return out };
// Shown with every result, so a screenshot tells which version measured. Change it together with ?v= in index.html, which makes phones load the new file.
const VER = '12/26 F';
let busy = false;
// One house from its address pin and Google's building outline to the traced roof (res.ol), with nothing drawn on the page. "Measure" and the
// photo batch both use it, so both follow the same rules. batch: a hiccup (no connection, too many calls, key refused) is thrown for a
// retry instead of falling back to the outline alone, and roof images are not stored on the device.
const LATER = /network error|refused|failed \((429|5\d\d)\)/;
async function traceHouse(g, fpLL, fpWhy, say, batch) {
  let mid = null, reach = 0; // middle of the house and metres from there to its furthest corner
  if (fpLL) { const la = fpLL.map(p => p.lat), ln = fpLL.map(p => p.lng); mid = { latitude: (Math.min(...la) + Math.max(...la)) / 2, longitude: (Math.min(...ln) + Math.max(...ln)) / 2 };
    const kx = 111320 * Math.cos(mid.latitude * Math.PI / 180); reach = Math.max(...fpLL.map(p => Math.hypot((p.lng - mid.longitude) * kx, (p.lat - mid.latitude) * 111320))) }
  say('Getting roof data…'); let bi; try { bi = await insights(mid ? mid.latitude : g.lat, mid ? mid.longitude : g.lng) } catch (e) { if (!fpLL || batch && LATER.test(e.message)) throw e; bi = {} }
  const c = mid || bi.center || { latitude: g.lat, longitude: g.lng }, bb = bi.boundingBox;
  let radius = 30;
  if (fpLL) radius = Math.min(75, Math.max(20, Math.ceil(reach + 10)));
  else if (bb && bb.sw && bb.ne) { const dLat = (bb.ne.latitude - bb.sw.latitude) * 111320, dLng = (bb.ne.longitude - bb.sw.longitude) * 111320 * Math.cos(c.latitude * Math.PI / 180); radius = Math.min(60, Math.max(30, Math.ceil(Math.hypot(dLat, dLng) / 2 + 6))) }
  say('Getting the roof image…');
  let dl = null, mk = null, rgb = null, dsm = null, noPhoto = '';
  try { dl = await layers(c.latitude, c.longitude, radius, batch); if (!dl.maskUrl || !dl.rgbUrl) throw new Error('no image');
    [mk, rgb, dsm] = await Promise.all([tiff(dl.maskUrl, 'Roof outline', batch), tiff(dl.rgbUrl, 'Roof image', batch), dl.dsmUrl ? tiff(dl.dsmUrl, 'Height map', batch).catch(e => { if (batch && LATER.test(e.message)) throw e; return null }) : null]) }
  catch (e) { if (batch && LATER.test(e.message) || !fpLL && !(bb && bb.sw && bb.ne)) throw e; mk = null; rgb = blankImage({}, radius);
    noPhoto = !dl && /no roof data/.test(e.message) ? 'Google has no roof photo here' : 'the roof photo didn\'t load (' + String(e.message || 'no reason given').replace(/\.$/, '').slice(0, 120) + ')' }
  say('Tracing the roof…');
  const res = { label: g.label, bi, rgb, mw: mk ? mk.w : rgb.w, center: { lat: c.latitude, lng: c.longitude }, fpWhy, noPhoto };
  if (fpLL) res.fp = fpLL.map(p => ll2px(p, res));
  let clipRgb = null, clip = null;
  if (bb && bb.sw && bb.ne) { const a = ll2px({ lat: bb.sw.latitude, lng: bb.sw.longitude }, res), b2 = ll2px({ lat: bb.ne.latitude, lng: bb.ne.longitude }, res);
    clipRgb = [Math.min(a[0], b2[0]), Math.min(a[1], b2[1]), Math.max(a[0], b2[0]), Math.max(a[1], b2[1])];
    if (mk) { const k = mk.w / rgb.w, mg = 1 / mk.px; clip = [clipRgb[0] * k - mg, clipRgb[1] * k - mg, clipRgb[2] * k + mg, clipRgb[3] * k + mg] } }
  const k = res.mw / rgb.w, o = { mask: mk && mk.bands[0], dsm: mk && dsm ? fit(dsm, mk) : null, w: mk ? mk.w : rgb.w, h: mk ? mk.h : rgb.h, px: mk ? mk.px : rgb.px,
    detail: $('detail').value, clip: clip || clipRgb, fp: res.fp ? res.fp.map(p => [p[0] * k, p[1] * k]) : null, ga: ((bi.solarPotential || {}).wholeRoofStats || {}).groundAreaMeters2 };
  const mv = alignShift(o); if (mv) { res.slide = [mv[0] / k, mv[1] / k]; res.fp = res.fp.map(p => [p[0] + res.slide[0], p[1] + res.slide[1]]); o.fp = o.fp.map(p => [p[0] + mv[0], p[1] + mv[1]]) } // line it up first, then see if it's right
  const pick = chooseOutline(o); let ol = pick.ol; ['kind', 'small', 'cutoff', 'solarPartial', 'heightChecked', 'fpOff', 'fpMiss', 'fpUnseen'].forEach(n => res[n] = pick[n]); res.shadowFt2 = mk ? (pick.dropped || 0) * mk.px * mk.px * M2SQFT : 0;
  if (!ol && clipRgb) { // force it: Google's building box, sized to Google's roof footprint
    const P = boxOutline(res, clipRgb); res.forced = mk ? 'box' : 'box-noimage'; res.mw = rgb.w;
    ol = { px: P, ft: P.map(p => [p[0] * rgb.px * M2FT, p[1] * rgb.px * M2FT]) } }
  res.ol = ol; res.photo = !!mk; return res;
}
async function run(e) {
  e && e.preventDefault(); if (busy) return; const addr = $('addr').value.trim().split(' — ')[0]; if (!addr) return;
  if (!key) return showKey(true);
  busy = true; $('go').disabled = true; $('out').innerHTML = ''; $('cvwrap').hidden = true; HITS = MISSES = 0; RUN = null; RESTORE = null;
  try {
    status('Finding the address…'); const g = await geocode(addr);
    let fpLL = null, fpWhy = ''; try { fpLL = await footprint(g) } catch (e) { fpWhy = e.name === 'AbortError' ? 'Google took too long' : e.message || 'lookup failed' }
    const res = await traceHouse(g, fpLL, fpWhy, status), ol = res.ol;
    const rec = FRESH ? null : await houseGet(res.label); RUN = { t: Date.now(), addr, auto: null };
    $('cvwrap').hidden = false; G.res = null; view = 'photo'; $('cvbox').hidden = false; $('mapbox').hidden = true; ['photo', 'map'].forEach(k => $('v-' + k).setAttribute('aria-pressed', String(k === 'photo'))); setup(res);
    const back = ol && restoreShape(rec, res); if (back) { RUN.restored = true; RUN.auto = rec.auto || null }
    const ago = back ? 'Opened from your archive (last measured ' + dstr(rec.updated) + '), with your outline as you left it. To start over from Google, tick "Ask Google again" and tap Measure. ' : HITS && !MISSES ? 'Reused Google\'s data saved on this device (under 30 days old). ' : '';
    draw(); if (ol) report();
    if (ol) { const ok = await showView('map'); // live map first: it's the most accurate way to finish the outline
      if (ok) { status(ago + (back ? '' : res.fpOff ? 'Google\'s building outline doesn\'t match the roof here, so the roof in the photo was measured instead. ' : res.fpMiss ? 'Google\'s building outline doesn\'t match what the photo shows. ' : res.small ? 'Google only outlined part of this house, so the number is too low. ' : res.forced ? 'Forced estimate from Google\'s building box. ' : res.noPhoto ? 'This is Google\'s map outline, not checked: ' + res.noPhoto + '. ' + (/didn't load/.test(res.noPhoto) ? 'Tap Measure to try again. ' : '') : '') + 'Live map: tap Roof edge and check it on Satellite. The white wall line follows it.', !!(res.forced || res.small || res.fpMiss || res.noPhoto) && !back); return } }
    status(!ol ? 'Google has no building outline here. Use the Property graph by hand.' : res.small ? 'Google only outlined part of this house, so the number is too low. Fix it on the Live map.' : res.forced ? 'Forced estimate from Google\'s building box (wide error band). Fix it on the Live map for a better number.' : 'Done. Check the outline against the picture.', !ol);
  } catch (err) { status(err.message || 'Something went wrong.', true) }
  finally { busy = false; $('go').disabled = false; FRESH = false; if ($('fresh')) $('fresh').checked = false }
}

// ---- QUICK MEASURE + BATCH (Devon, Dec 21 2026: "pre estimates automatically on accounts when button is pressed ... all accounts
// with confidence rate, I don't want to copy or paste") ----
// The Prospector's "Pre-estimate all" opens this page at #batch=1 and sends its address list. After you tap Start here, each
// address gets a QUICK measure: address lookup + Google's building outline + Solar building insights. No roof image (Solar Data
// Layers), so it stays inside Google's free monthly amounts. Walls come from Google's building outline; the roof edge is the
// outline plus the overhang; gutters are that same roof edge. Each result carries
// the same ± bands and confidence score as a full measure, capped at 70 ("check on site") because nobody looked at the roof photo. Results go back only to
// the window that opened this page. Quick results are not saved to the archive, so they never change the calibration.
const QUICK_CAP = 70, BATCH_MAX = 10000, PHOTO_MAX = 950; // PHOTO_MAX: roof photos a month; Google gives 1,000 free
// Also used on results measured before Dec 22 2026 and still kept on this device, so one file never mixes the two rules.
// lo: 1 = wall, sf, roof and gut are already the low end of the likely range. roofSF and ga stay as measured, because The Inspector compares the two.
const quickEven = r => { const l = (v, p) => ev(r.lo ? v : low(v, p || 0)), roof = l(r.roof, r.gutE); return Object.assign({}, r, { wall: l(r.wall, r.wallE), sf: l(r.sf, r.sfE), roof, gut: roof, roofSF: ev(r.roofSF), ga: ev(r.ga), lo: 1 }) };
// One Geocoding call for the address's place, its map pin and its building outline (Geocoding v4 SearchDestinations). If that
// answer has no pin, fall back to the usual address lookup + outline (2–3 calls).
async function quickPlace(addr) {
  const body = { addressQuery: { addressQuery: addr } }, ck = netKey('https://geocode.googleapis.com/v4/geocode/destinations', JSON.stringify(body));
  let txt = null; const hit = await netGet(ck); if (hit) txt = typeof hit.body === 'string' ? hit.body : new TextDecoder().decode(hit.body);
  if (txt == null) { await gate(); gcount('https://geocode.googleapis.com/v4/geocode/destinations');
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), 8000);
    try { const r = await fetch('https://geocode.googleapis.com/v4/geocode/destinations', { method: 'POST', signal: ac.signal, body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'destinations.primary,destinations.containingPlaces,destinations.subDestinations' } });
      if (r.status === 403) throw new Error('Address lookup: the key was refused. Check the API is enabled and the key allows this site.');
      if (r.status === 429) throw new Error('Address lookup failed (429)');
      if (!r.ok) return null; txt = await r.text(); netPut(ck, txt) }
    catch (e) { if (e.name === 'AbortError') return null; if (/refused|429/.test(e.message)) throw e; throw new Error('Address lookup: network error. Check your connection.') }
    finally { clearTimeout(t) } }
  let j = null; try { j = JSON.parse(txt) } catch (e) { return null }
  const pr = ((j.destinations || [])[0] || {}).primary || {}, loc = pr.location || {};
  if (!(typeof loc.latitude === 'number' && typeof loc.longitude === 'number')) return null;
  const g = { lat: loc.latitude, lng: loc.longitude, label: pr.formattedAddress || addr }; return { g, fpLL: pickFootprint(j, g) };
}
async function quickMeasure(addr) {
  let g, fpLL = null; const qp = await quickPlace(addr);
  if (qp) { g = qp.g; fpLL = qp.fpLL } else { g = await geocode(addr); try { fpLL = await footprint(g) } catch (e) { fpLL = null } }
  let mid = { lat: g.lat, lng: g.lng };
  if (fpLL) { const la = fpLL.map(p => p.lat), ln = fpLL.map(p => p.lng); mid = { lat: (Math.min(...la) + Math.max(...la)) / 2, lng: (Math.min(...ln) + Math.max(...ln)) / 2 } }
  let bi = {}; try { bi = await insights(mid.lat, mid.lng) } catch (e) { if (!fpLL) throw e; bi = {} }
  const whole = (bi.solarPotential || {}).wholeRoofStats || {}, ga = (whole.groundAreaMeters2 || 0) * M2SQFT, segs = (bi.solarPotential || {}).roofSegmentStats || [];
  const kx = 111320 * Math.cos(mid.lat * Math.PI / 180);
  let wall, roof, src;
  if (fpLL) { wall = fpLL.map(p => [(p.lng - mid.lng) * kx * M2FT, (p.lat - mid.lat) * 111320 * M2FT]); roof = inset(wall, -OVER); src = 'outline' }
  else { const bb = bi.boundingBox; // no outline: a box with Google's roof footprint, shaped like Solar's building box
    if (!(ga >= 700) || !(bb && bb.sw && bb.ne)) throw new Error(ga ? 'Google only has part of this building. Measure by hand.' : 'Google has no building data here.');
    const bw = Math.abs(bb.ne.longitude - bb.sw.longitude) * kx * M2FT, bh = Math.abs(bb.ne.latitude - bb.sw.latitude) * 111320 * M2FT, asp = bw > 0 && bh > 0 ? Math.max(1, Math.min(3, Math.max(bw, bh) / Math.min(bw, bh))) : 1.5;
    const b = Math.sqrt(ga / asp), a = ga / b; roof = [[-a / 2, -b / 2], [a / 2, -b / 2], [a / 2, b / 2], [-a / 2, b / 2]]; wall = inset(roof, OVER); src = 'box' }
  const res = { label: g.label, bi, small: false, cutoff: false, forced: src === 'box' ? 'box' : false, kind: src === 'outline' ? 'footprint' : 'box', heightChecked: false };
  const m = { src: 'quick', wallFP: src === 'outline', wallSet: false, edited: false, gut: [], roofSF: area(roof) };
  // the same weaknesses errorBand() weighs, for a measure that was never traced
  const why = [], add = (pct, t) => { if (pct > 0) why.push([pct, t]) }, q = (bi.imageryQuality || '').toUpperCase();
  add(q === 'HIGH' ? 2 : q === 'MEDIUM' ? 4 : 7, 'imagery quality ' + (q ? q.toLowerCase() : 'unknown'));
  if (src === 'outline') add(6, 'roof not traced, used the building outline plus overhang'); else add(15, 'no building outline, a box with Google\'s roof size');
  if (src === 'outline' && ga) { const d = Math.abs(m.roofSF / ga - 1) * 100; if (d > 8) add(Math.min(25, d / 2), 'outline size differs ' + Math.round(d) + '% from Google\'s roof size') }
  const base = Math.sqrt(why.reduce((t, w) => t + w[0] * w[0], 0));
  let lf = src === 'outline' ? Math.sqrt(base * base + 4) : CAL ? Math.max(CAL.loo, Math.sqrt(base * base * 0.25 + CAL.loo * CAL.loo)) : Math.sqrt(base * base + 9);
  const E = { lf: Math.max(2, lf), sf: Math.max(3, lf * 2), gut: Math.max(2, Math.sqrt(base * base + 12 * 12)), roof: Math.max(2, base), why };
  const wallLF = perim(wall), wallSF = area(wall), roofLF = perim(roof), lfc = lfFor(m, g.label), sfc = sfFor(sfSrc(m), g.label);
  if (lfc.k !== 1) E.lf = Math.max(2, LFCAL.after); if (sfc.k !== 1 && SFCAL && SFCAL.on) E.sf = Math.max(3, SFCAL.after);
  const CF = confidence(res, m, E);
  if (CF.score > QUICK_CAP) { CF.score = QUICK_CAP; CF.tier = CF.score >= CUTS.auto ? 'auto' : CF.score >= CUTS.check ? 'check' : 'manual' }
  CF.why.unshift('not checked against the roof photo');
  const pitch = segs.length ? segs.reduce((t, s) => t + (s.pitchDegrees || 0) * ((s.stats && s.stats.areaMeters2) || 0), 0) / Math.max(1, segs.reduce((t, s) => t + ((s.stats && s.stats.areaMeters2) || 0), 0)) : 0;
  return quickEven({ label: g.label, src, wall: wallLF * lfc.k, wallE: Math.round(E.lf), sf: wallSF * sfc.k, sfE: Math.round(E.sf), roof: roofLF, gutE: Math.round(E.gut),
    roofSF: m.roofSF, ga, rise: pitch ? Math.round(Math.tan(pitch * Math.PI / 180) * 12) : 0, q: q.toLowerCase(), conf: { score: CF.score, tier: CF.tier, why: CF.why.slice(0, 4) } });
}
// ---- PHOTO CHECK (Devon, Dec 26 2026: "Redo pre estimates measurements with new rules") ----
// The same full measure as the Measure button (outline checked against the roof photo and height map, roof measured in the photo where the
// outline is wrong), for the Prospector's best houses. Each new house costs one roof photo call (Solar Data Layers). Google gives 1,000 of
// those free a month and then charges, so this stops at PHOTO_MAX and has no button to go past it.
async function photoMeasure(addr) {
  let g, fpLL = null; const qp = await quickPlace(addr);
  if (qp) { g = qp.g; fpLL = qp.fpLL } else { g = await geocode(addr); try { fpLL = await footprint(g) } catch (e) { fpLL = null } }
  const res = await traceHouse(g, fpLL, '', () => {}, true); if (!res.ol) throw new Error('Google has no building outline here.');
  const f = res.rgb.px * M2FT, k = res.rgb.w / res.mw, P = res.ol.px.map(p => [p[0] * k, p[1] * k]), W = inset(P, OVER / f), ft = L => L.map(p => [p[0] * f, p[1] * f]); res.P0 = P;
  const m = { src: 'photo', wallFP: !!(res.fp && !res.fpOff), wallSet: false, edited: false, gut: allGutters(P), roofLF: perim(ft(P)), roofSF: area(ft(P)), wallLF: perim(ft(W)), wallSF: area(ft(W)) };
  const E = errorBand(res, m), lfc = lfFor(m, res.label), sfc = sfFor(sfSrc(m), res.label);
  if (lfc.k !== 1) E.lf = Math.max(2, LFCAL.after, E.own); if (sfc.k !== 1 && SFCAL && SFCAL.on) E.sf = Math.max(3, SFCAL.after, 2 * E.own);
  const CF = confidence(res, m, E), sp = res.bi.solarPotential || {}, segs = sp.roofSegmentStats || [], ar = t => (t.stats && t.stats.areaMeters2) || 0;
  const pitch = segs.length ? segs.reduce((t, x) => t + (x.pitchDegrees || 0) * ar(x), 0) / Math.max(1, segs.reduce((t, x) => t + ar(x), 0)) : 0;
  return quickEven({ label: res.label, src: res.forced ? 'box' : res.kind === 'trace' || res.kind === 'whole' ? 'photo' : 'outline', [res.photo ? 'ph' : 'np']: 1, off: res.fpOff ? 1 : 0,
    wall: m.wallLF * lfc.k, wallE: Math.round(E.lf), sf: m.wallSF * sfc.k, sfE: Math.round(E.sf), roof: m.roofLF, gutE: Math.round(E.gut), roofSF: m.roofSF,
    ga: res.solarPartial ? 0 : ((sp.wholeRoofStats || {}).groundAreaMeters2 || 0) * M2SQFT, rise: pitch ? Math.round(Math.tan(pitch * Math.PI / 180) * 12) : 0, q: (res.bi.imageryQuality || '').toLowerCase(),
    conf: { score: CF.score, tier: CF.tier, why: CF.why.concat(E.why.filter(w => w[0] >= 5).map(w => w[1])).slice(0, 5) } });
}
// Roof photos asked for on this device this month. The count in am-gcount only began Dec 21 2026; the saved answers go back 30 days, so the higher one counts.
async function photoCount() {
  const ks = (await idb('net', 'readonly', s => s.getAllKeys()) || []).filter(k => /dataLayers/.test(k)); let n = 0;
  for (const k of ks) { const v = await idb('net', 'readonly', s => s.get(k)); if (v && gmonth(v.t) === gmonth()) n++ }
  const c = gcounts(); if (n > (c.dl || 0)) { c.dl = n; try { localStorage.setItem(GCK, JSON.stringify(c)) } catch (e) {} } return gcounts().dl || 0;
}
// The list arrives in the link (#pre=…), deflated and base64url, in parts of at most ~30,000 characters because Safari refuses
// very long addresses. The part after # never leaves the browser. Parts are kept on this device until all have arrived.
// Results stay on this device (am-pre) and go back to the Prospector as one file: "Save results for the Prospector".
const BQK = 'am-bq', PREK = 'am-pre', PRE_DAYS = 30;
const preKey = a => String(a || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); // same as the Prospector's address key
function preAll() { try { const o = JSON.parse(localStorage.getItem(PREK)); return o && typeof o === 'object' ? o : {} } catch (e) { return {} } }
let PRE = null; const preMap = () => PRE || (PRE = preAll());
let preSaveT = 0; function preSave() { clearTimeout(preSaveT); preSaveT = setTimeout(preKeep, 400) }
function preKeep() {
  const P = preMap(), put = () => { try { localStorage.setItem(PREK, JSON.stringify(P)); return true } catch (e) { return false } }; clearTimeout(preSaveT); if (put()) return true;
  if (BATCH.photo) { const now = new Set(BATCH.items.map(it => preKey(it.a))); for (const k in P) if (!now.has(k) && !(P[k].r && P[k].r.ph)) delete P[k]; if (put()) return true } // quick results of other houses can be measured again for nothing
  BATCH.full = true; batchSay('This browser is out of room to keep more results. Tap Save results for the Prospector now.', true); return false }
// does this saved result answer the list on screen? A photo check needs a photo result (or a try that found no photo); a quick one doesn't count
const mine = r => !!r && !!(r.ok ? !BATCH.photo || r.r && (r.r.ph || r.r.np) : r.final && (!BATCH.photo || r.ph));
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
  const n = BATCH.items.length, c = gcounts(), todo = (BATCH.todo || []).length - BATCH.i, left = k => Math.max(0, GFREE[k] - (c[k] || 0)), fits = Math.min(left('geo'), left('bi')), ph = BATCH.photo, pics = Math.max(0, PHOTO_MAX - (c.dl || 0)), can = !ph || pics > 0;
  const P = BATCH.parts || { got: 0, n: 0 };
  box.innerHTML = '<h2>' + (ph ? 'Photo check ' : 'Pre-estimate ') + (n ? n.toLocaleString('en-US') + ' address' + (n === 1 ? '' : 'es') : 'from the Prospector') + '</h2>' +
    (P.n && P.got < P.n ? '<p class="hint"><b>Part ' + P.got + ' of ' + P.n + ' received.</b> Go back to the Prospector and tap <b>Send part ' + (P.got + 1) + '</b>. The parts are kept on this device until all ' + P.n + ' are here.</p>' :
      n && ph ? '<p class="hint">Each house gets the full measure: Google\'s outline is checked against the roof photo, and the roof in the photo is measured where the outline is wrong. Best houses go first.</p>' +
        '<p class="hint"><b>Roof photos this month: ' + (c.dl || 0).toLocaleString('en-US') + ' of ' + PHOTO_MAX + '.</b> Google gives 1,000 free. This stops at ' + PHOTO_MAX + ', so it adds no cost. It only sees photos asked for on this device. ' +
        (todo > 0 ? pics < todo ? pics > 0 ? 'About ' + pics.toLocaleString('en-US') + ' houses fit now; the rest wait for the 1st.' : 'No more until the 1st.' : 'All of these fit.' : '') + (todo > 0 && can ? ' Keep this page open with the screen on.' : '') + '</p>' :
      n ? '<p class="hint">Quick measure: one address + building outline lookup and one roof data lookup per new address, no roof image; addresses measured here in the last 30 days are reused for free' + (BATCH.done && !BATCH.running && BATCH.i === 0 ? ' (' + BATCH.done.toLocaleString('en-US') + ' already done)' : '') + '.</p>' +
        '<p class="hint">Google calls from this device this month: ' + ['geo', 'bi'].map(k => ({ geo: 'address and outline lookups (Geocoding)', bi: 'roof data (Solar)' })[k] + ' ' + (c[k] || 0).toLocaleString('en-US') + ' of ' + GFREE[k].toLocaleString('en-US') + ' free').join(', ') + '. ' +
        (todo > 0 ? (fits < todo ? '<b>About ' + fits.toLocaleString('en-US') + ' more new addresses fit in this month\'s free amount; it pauses there.</b>' : 'This fits in this month\'s free amount.') + ' Keep this page open with the screen on.' : '') + '</p>' : '<p class="hint">Tap Pre-estimate all in the Prospector to send its addresses here.</p>') +
    (n ? '<p class="bprog"><progress max="' + n + '" value="' + BATCH.done + '"></progress> ' + BATCH.done.toLocaleString('en-US') + ' of ' + n.toLocaleString('en-US') + ' · ' + BATCH.ok.toLocaleString('en-US') + ' measured · ' + BATCH.bad.toLocaleString('en-US') + ' with no data</p>' : '') +
    (BATCH.why ? '<p class="status' + (BATCH.why.bad ? ' bad' : '') + '">' + esc(BATCH.why.t) + '</p>' : '') +
    '<div class="row">' + (BATCH.running ? '<button type="button" id="bstop">Stop</button>' : n && todo > 0 && can ? '<button type="button" class="pri" id="bgo">' + (BATCH.i || BATCH.done ? 'Continue' : 'Start') + '</button>' : '') +
    (n && BATCH.ok + BATCH.bad && !BATCH.running ? '<button type="button" ' + (todo > 0 && can ? '' : 'class="pri" ') + 'id="bsave">Save results for the Prospector</button>' : '') + (!BATCH.running ? '<button type="button" id="bclose">Close this list</button>' : '') + '</div>' +
    (n && BATCH.ok + BATCH.bad && !BATCH.running ? '<p class="hint">Then in the Prospector: Sell › Pre-estimates › <b>Load results</b>, and pick the file (it\'s in Downloads).</p>' : '');
  const go = $('bgo'), st = $('bstop'), sv = $('bsave'); if (go) go.onclick = () => batchRun(!!(BATCH.why && BATCH.why.over)); if (st) st.onclick = () => { BATCH.stop = true; st.disabled = true; st.textContent = 'Stopping…' }; if (sv) sv.onclick = preDownload; const cl = $('bclose'); if (cl) cl.onclick = () => { try { localStorage.removeItem(BQK) } catch (e) {} BATCH.on = false; BATCH.items = []; BATCH.todo = []; BATCH.parts = null; batchDraw(); status('List closed. Results measured so far stay on this device for 30 days.') };
}
function batchSay(t, bad, over) { BATCH.why = t ? { t, bad: !!bad, over: !!over } : '' }
function preFile() { // one file for the Prospector: what it needs to price each address, nothing else
  const P = preMap(), items = [];
  for (const it of BATCH.items) { const r = P[preKey(it.a)]; if (!mine(r)) continue;
    items.push(r.ok ? Object.assign({ a: it.a }, quickEven(r.r), { t: r.t }) : { a: it.a, t: r.t, err: r.err || 'no data' }) }
  return { type: 'magic-measure-pre', v: 1, made: new Date().toISOString(), cuts: CUTS, items };
}
function preDownload() {
  const f = preFile(); if (!f.items.length) { batchSay('Nothing measured yet.'); batchDraw(); return }
  const d = new Date(), name = (BATCH.photo ? 'photo-check-' : 'pre-estimates-') + d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + '.json';
  const url = URL.createObjectURL(new Blob([JSON.stringify(f)], { type: 'application/json' })), a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  batchSay('Saved ' + name + ' (' + f.items.length.toLocaleString('en-US') + ' addresses). In the Prospector: Sell › Pre-estimates › Load results.'); batchDraw();
}
async function batchRun(overFree) {
  if (BATCH.running || !BATCH.items.length) return; if (!key) { showKey(true); status('Save your Google key, then tap Start.'); return }
  const photo = BATCH.photo; if (photo) overFree = false; BATCH.running = true; BATCH.stop = BATCH.full = false; batchSay('Measuring…'); let lock = null; try { lock = await navigator.wakeLock.request('screen') } catch (e) {}
  batchDraw();
  let fatal = '', over = '', sayAt = 0, fly = 0; const P = preMap(); if (photo) await photoCount();
  const one = async it => {
    for (let tryN = 0; tryN < 3; tryN++) {
      try { const r = await (photo ? photoMeasure : quickMeasure)(it.a); P[preKey(it.a)] = { ok: 1, t: Date.now(), r }; preSave(); return }
      catch (e) { const msg = String(e && e.message || e);
        if (/key was refused/.test(msg)) { fatal = msg; BATCH.i--; return false }
        if (/failed \((429|5\d\d)\)|RESOURCE_EXHAUSTED|network error|took too long/.test(msg) && tryN < 2) { await new Promise(r => setTimeout(r, 15000 * (tryN + 1))); continue }
        if (/network error/.test(msg)) { fatal = 'No connection. Tap Continue when you\'re back online.'; BATCH.i--; return false }
        if (photo && LATER.test(msg)) { fatal = 'Google isn\'t answering right now. Tap Continue in a few minutes.'; BATCH.i--; return false }
        const had = P[preKey(it.a)]; if (!(photo && had && had.ok)) P[preKey(it.a)] = { ok: 0, final: 1, t: Date.now(), err: msg.slice(0, 160), ph: photo ? 1 : 0 }; else P[preKey(it.a)] = Object.assign({}, had, { r: Object.assign({}, had.r, { np: 1 }) }); preSave(); return }
    }
  };
  const worker = async () => {
    while (!BATCH.stop && !BATCH.full && !fatal && !over && BATCH.i < BATCH.todo.length) {
      const c = gcounts(); if (!overFree && ['geo', 'bi'].some(k => (c[k] || 0) >= GFREE[k] - 50)) { over = 'Paused to stay inside Google\'s free monthly amount (' + GFREE.bi.toLocaleString('en-US') + ' of each kind of call). Save results now, or tap Continue to go past it; Google then bills your account.'; break }
      if (photo && fly && (c.dl || 0) < PHOTO_MAX && (c.dl || 0) + fly >= PHOTO_MAX) { await new Promise(r => setTimeout(r, 200)); continue } // the last free photo may be on its way
      if (photo && (c.dl || 0) >= PHOTO_MAX) { over = 'Stopped at ' + PHOTO_MAX + ' roof photos for this month, inside Google\'s free 1,000. Save results now. The rest of the list can go on the 1st.'; break }
      const it = BATCH.todo[BATCH.i++]; fly++; let done; try { done = await one(it) } finally { fly-- } if (done !== false) BATCH.done++;
      if (Date.now() - sayAt > 700) { sayAt = Date.now(); batchSay('Measuring… ' + BATCH.done.toLocaleString('en-US') + ' of ' + BATCH.items.length.toLocaleString('en-US')); batchDraw() }
    }
  };
  try { await Promise.all(photo ? [worker(), worker()] : [worker(), worker(), worker()]) }
  finally { BATCH.running = false; const kept = preKeep(); try { lock && lock.release() } catch (e) {}
    batchCounts(); const end = BATCH.i >= BATCH.todo.length;
    if (kept) batchSay(fatal || over || (BATCH.stop && !end ? 'Stopped. Tap Continue to pick up where it left off, or save what\'s done.' : end ? 'Done: ' + BATCH.ok.toLocaleString('en-US') + ' measured, ' + BATCH.bad.toLocaleString('en-US') + ' with no data. Tap Save results for the Prospector.' : ''), !!fatal, !!over && !photo);
    batchDraw(); if ((end || photo && over) && !fatal) preDownload() }
}
async function batchFromLink(m) { // m: [, b64, part, of, id, photo check]
  BATCH.on = true; const part = +m[2], n = +m[3], id = m[4];
  let list = []; try { list = await unpackList(m[1]) } catch (e) { batchSay('That part of the list could not be read. Send it from the Prospector again.', true); batchDraw(); return }
  let q = bqGet(); if (!q || q.id !== id || q.n !== n) q = { id, n, parts: {}, ph: m[5] ? 1 : 0 }; q.parts[part] = list;
  if (!bqSet(q)) { batchSay('This browser is out of room for the list.', true); batchDraw(); return }
  batchLoad(); batchSay(BATCH.items.length ? 'List ready: ' + BATCH.items.length.toLocaleString('en-US') + ' addresses. ' + (key ? 'Tap Start.' : 'Save your Google key, then tap Start.') : ''); batchDraw();
  status(BATCH.items.length ? 'The Prospector\'s list is here.' : 'Part ' + part + ' of ' + n + ' received.');
}
window.__am.quickMeasure = quickMeasure; window.__am.photoMeasure = photoMeasure; window.__am.photoCount = photoCount; window.__am.gcounts = gcounts; window.__am.preFile = preFile; Object.defineProperty(window.__am, 'BATCH', { get: () => BATCH });
$('f').addEventListener('submit', run);
$('keyf').addEventListener('submit', e => { e.preventDefault(); const v = $('keyin').value.trim(); if (!v) return; key = v; try { localStorage.setItem(KEYK, v) } catch (x) {} $('keyin').value = ''; showKey(false); status('Key saved on this device.') });
['move', 'gut', 'meas'].forEach(k => $('m-' + k).onclick = () => setMode(mode === k ? '' : k));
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
$('archclear').onclick = async e => { const b = e.currentTarget; if (b.dataset.arm !== '1') { b.dataset.arm = '1'; b.textContent = 'Tap again to delete all'; setTimeout(() => { b.dataset.arm = ''; b.textContent = 'Delete archive' }, 4000); return }
  b.dataset.arm = ''; b.textContent = 'Delete archive'; await idb('houses', 'readwrite', s => { s.clear() }); await idb('net', 'readwrite', s => { s.clear() }); ARCH = []; showArchive(); calibrate(); status('Archive deleted on this device.') };
$('chkey').onclick = () => showKey(true);
$('forget').onclick = () => { key = ''; try { localStorage.removeItem(KEYK) } catch (x) {} showKey(true) };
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
if (!BATCH.on && bqGet()) { BATCH.on = true; batchLoad(); batchDraw() } // a list from the Prospector that isn't finished or closed yet
$('keyf').addEventListener('submit', () => { if ($('addr').value.trim() && !$('out').innerHTML) setTimeout(run, 0) });
}
