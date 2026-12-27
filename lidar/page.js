/* Lidar Search, the page: address -> New Jersey's free address lookup -> only the lidar files over that house (USGS streaming copy) -> core.js measures the roof. No Google. */
'use strict';
const VER = '12/27 B', FT = 3.28084, SF = FT * FT, C = LidarCore, $ = id => document.getElementById(id);
const S3 = 'https://s3-us-west-2.amazonaws.com/usgs-lidar-public/', GEO = 'https://geo.nj.gov/arcgis/rest/services/Tasks/NJ_Geocode/GeocodeServer/findAddressCandidates';
const SURVEYS = [ // newest first. from/to: when the planes flew
  { id: 'NJ_NW6Co_2017', years: '2017 to 2018', from: 2017, to: 2018 },
  { id: 'USGS_Lidar_Point_Cloud_NJ_SdL5_2014_LAS_2015', years: '2014', from: 2013, to: 2015 },
];
const HALF = 42, KEY = 'lidar-search', MAXH = 400; // metres read on each side of the address pin
let CUR = null, BUSY = 0, LP = null, NET = { bytes: 0, files: 0 };
const say = (t, bad) => { $('status').textContent = t; $('status').className = bad ? 'status bad' : 'status' };
const el = (tag, txt, cls) => { const e = document.createElement(tag); if (txt !== undefined) e.textContent = txt; if (cls) e.className = cls; return e };
const nf = (v, d = 0) => Number(v).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
const norm = a => String(a).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

async function get(url, what, opt) { // one retry: phones drop connections
  for (let t = 0; ; t++) {
    const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 25000);
    try { const r = await fetch(url, Object.assign({ signal: ac.signal }, opt)); if (!r.ok) { const e = new Error(what + ' answered ' + r.status + '.'); e.hard = r.status < 500; throw e } return new Uint8Array(await r.arrayBuffer()) }
    catch (e) { if (t || e.hard) throw new Error(e.hard ? e.message : what + ' could not be reached. Check your connection and search again.'); await new Promise(r => setTimeout(r, 700)) }
    finally { clearTimeout(tm) }
  }
}
const json = async (u, w, o) => JSON.parse(new TextDecoder().decode(await get(u, w, o)));

async function findAddress(text) { // -> [{ label, lat, lng, exact }]
  const ll = text.match(/^\s*(-?\d{2}\.\d+)\s*,\s*(-?\d{2,3}\.\d+)\s*$/); if (ll) return [{ label: text.trim(), lat: +ll[1], lng: +ll[2], exact: true }];
  const j = await json(GEO, 'The state address lookup', { method: 'POST', body: new URLSearchParams({ SingleLine: text, outFields: 'Match_addr,Addr_type', outSR: '4326', maxLocations: '6', f: 'json' }) });
  if (j.error) throw new Error('The state address lookup: ' + (j.error.message || 'error') + '.');
  const seen = new Set(), A = (j.candidates || []).filter(c => c.score >= 78 && c.location && /address/i.test((c.attributes || {}).Addr_type || '')).map(c => ({ label: c.address, lat: c.location.y, lng: c.location.x, score: c.score, exact: /^(point|sub)/i.test(c.attributes.Addr_type) })).filter(c => { const k = norm(c.label); if (seen.has(k)) return false; seen.add(k); return true });
  A.sort((a, b) => b.score - a.score || b.exact - a.exact); if (!A.length) return [];
  return A[0].score >= 95 && (A.length < 2 || A[0].score - A[1].score >= 2 || A[0].exact && !A[1].exact) ? [A[0]] : A.slice(0, 5);
}

const META = {}, PAGES = {};
async function readSurvey(sv, at) { // the points within HALF metres of the pin, in metres around it
  const base = S3 + sv.id + '/', ept = META[sv.id] || (META[sv.id] = await json(base + 'ept.json', 'The lidar server')), m = C.merc(at.lat, at.lng), g = C.ground(at.lat), b = ept.boundsConforming;
  const hx = HALF / g.kx, hy = HALF / g.ky, box = [m[0] - hx, m[1] - hy, m[0] + hx, m[1] + hy]; if (m[0] < b[0] || m[0] > b[3] || m[1] < b[1] || m[1] > b[4]) return null;
  const nodes = await C.nodesOver(ept, box, k => PAGES[sv.id + k] || (PAGES[sv.id + k] = json(base + 'ept-hierarchy/' + k + '.json', 'The lidar server').catch(e => { delete PAGES[sv.id + k]; throw e })));
  if (nodes.length < 3) return null; const P = { x: [], y: [], z: [], cls: [], rn: [], nr: [], t: [] }; let done = 0;
  LP = LP || Copc.Las.PointData.createLazPerf({ locateFile: f => new URL('vendor/' + f, document.baseURI).href }); const lp = await LP;
  await pool(nodes, 6, async nd => { const buf = await get(base + 'ept-data/' + nd.key + '.laz', 'The lidar server'); NET.bytes += buf.length; NET.files++; const H = Copc.Las.Header.parse(buf); decode(await Copc.Las.PointData.decompressFile(buf, lp), H, box, m, g, P); say('Reading lidar: ' + ++done + ' of ' + nodes.length + ' pieces…') });
  return P;
}
async function pool(A, n, fn) { let i = 0; await Promise.all(Array.from({ length: Math.min(n, A.length) }, async () => { while (i < A.length) await fn(A[i++]) })) }
function decode(raw, H, box, m, g, P) {
  const L = H.pointDataRecordLength, n = Math.floor(raw.length / L), D = new DataView(raw.buffer, raw.byteOffset, raw.byteLength), new6 = H.pointDataRecordFormat >= 6, s = H.scale, o = H.offset, hasT = new6 || [1, 3, 4, 5].includes(H.pointDataRecordFormat);
  for (let i = 0, p = 0; i < n; i++, p += L) {
    const X = D.getInt32(p, true) * s[0] + o[0]; if (X < box[0] || X > box[2]) continue; const Y = D.getInt32(p + 4, true) * s[1] + o[1]; if (Y < box[1] || Y > box[3]) continue;
    const r = D.getUint8(p + 14); P.x.push((X - m[0]) * g.kx); P.y.push((Y - m[1]) * g.ky); P.z.push(D.getInt32(p + 8, true) * s[2] + o[2]);
    if (new6) { P.rn.push(r & 15); P.nr.push(r >> 4); P.cls.push(D.getUint8(p + 16)) } else { P.rn.push(r & 7); P.nr.push(r >> 3 & 7); P.cls.push(D.getUint8(p + 15) & 31) }
    P.t.push(hasT ? D.getFloat64(p + (new6 ? 22 : 20), true) : 0);
  }
}
function flown(P, idx, sv) { // the day the plane passed, when the survey kept full GPS time
  const t = idx.map(i => P.t[i]).filter(v => v > 0).sort((a, b) => a - b); if (!t.length) return sv.years;
  const d = new Date((315964800 + 1e9 + t[t.length >> 1]) * 1000), y = d.getUTCFullYear(); return y >= sv.from && y <= sv.to ? d.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }) : sv.years;
}
async function readHouse(at) { // the newest survey that really covers the lot
  let best = null; for (const sv of SURVEYS) { const P = await readSurvey(sv, at); if (!P) continue; const q = [0, 0, 0, 0]; for (let i = 0; i < P.x.length; i++) q[(P.x[i] > 0) + 2 * (P.y[i] > 0)]++; const v = Math.min(...q) / (HALF * HALF); if (v > 0.8) return { sv, P }; if (!best || v > best.v) best = { sv, P, v } }
  if (best && best.v > 0.3) return best; throw new Error('No searchable lidar here yet. It covers Bergen, Essex, Hudson, Morris, Passaic, Sussex and Union counties.');
}

const books = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {} } catch (e) { return {} } };
function keep(B) { const k = Object.keys(B); if (k.length > MAXH) k.sort((a, b) => (B[a].tw ? 1 : 0) - (B[b].tw ? 1 : 0) || B[a].at - B[b].at).slice(0, k.length - MAXH).forEach(x => delete B[x]); try { localStorage.setItem(KEY, JSON.stringify(B)); return true } catch (e) { return false } }

async function search(text, again) {
  text = text.trim(); if (!text) return say('Type an address first.', true); const me = ++BUSY, old = books()[norm(text)]; $('picks').textContent = '';
  if (old && old.v === VER && !again) { CUR = { rec: old, key: norm(text) }; show(); return say('Saved result from this device.') }
  $('go').disabled = true; $('out').textContent = ''; $('pic').hidden = $('tape').hidden = true; CUR = null; say('Finding the address…');
  try {
    const A = await findAddress(text); if (me !== BUSY) return; if (!A.length) throw new Error('Address not found. Add the town and NJ.');
    if (A.length > 1) { say('Which one?'); A.forEach(a => { const b = el('button', a.label, 'pick'); b.type = 'button'; b.onclick = () => { $('addr').value = a.label; $('picks').textContent = ''; run(a, norm(a.label)) }; $('picks').append(b) }); return }
    await run(A[0], norm(text));
  } catch (e) { if (me === BUSY) say(e.message, true) } finally { if (me === BUSY) $('go').disabled = false }
}
async function run(at, key) {
  const me = ++BUSY; $('go').disabled = true; NET = { bytes: 0, files: 0 }; const t0 = performance.now(); say('Reading lidar…');
  try { const { sv, P } = await readHouse(at); if (me !== BUSY) return; CUR = { at, sv, P, key, pick: null, net: NET, secs: (performance.now() - t0) / 1000 }; measureNow() }
  catch (e) { if (me === BUSY) say(e.message, true) } finally { if (me === BUSY) $('go').disabled = false }
}
function measureNow() {
  const c = CUR, m = C.measure(c.P, { pick: c.pick, reach: HALF }); c.m = m;
  if (!m.ok) { c.rec = null; $('out').textContent = ''; $('tape').hidden = true; draw(); $('pic').hidden = false; $('pichint').textContent = 'Tap a building to measure it.'; return say(m.err === 'few' ? 'Too few lidar points here to measure.' : 'No roof found at the address. It may be under trees, or newer than the survey. Measure by hand.', true) }
  if (!c.at.exact && !c.pick) { m.score = Math.min(m.score, 55); m.why.unshift('The state lookup only knows about where on the street this address is. Check it is the right house.') }
  const r1 = v => Math.round(v * 100) / 100, had = books()[c.key] || {};
  c.rec = { v: VER, at: Date.now(), label: c.at.label, roofLF: r1(m.roofLF * FT), roofSF: Math.round(m.roofSF * SF), wallLF: r1(m.wallLF * FT), wallSF: Math.round(m.wallSF * SF), sloped: Math.round(m.sloped * SF), eave: r1(m.eave * FT), peak: r1(m.peak * FT), pitch: r1(m.slope * 12), band: r1(m.band), score: m.score, why: m.why, dens: r1(m.dens), hidden: r1(m.hidden), flown: flown(c.P, m.pts, c.sv), roof: m.roof.map(p => p.map(r1)), wall: m.wall.map(p => p.map(r1)), mb: r1(c.net.bytes / 1048576), files: c.net.files, secs: r1(c.secs), tw: had.tw || 0, tr: had.tr || 0 };
  const B = books(); B[c.key] = c.rec; const ok = keep(B); show(); say('Done. Read ' + nf(c.rec.mb, 1) + ' MB in ' + nf(c.rec.secs, 1) + ' seconds.' + (ok ? '' : ' This browser would not save the result.'), !ok);
}
const tier = s => s >= 80 ? 'Solid' : s >= 55 ? 'Check on site' : 'Measure by hand';
const span = (v, b) => nf(v * (1 - b / 100)) + ' to ' + nf(v * (1 + b / 100));
function show() {
  const r = CUR.rec, o = $('out'); o.textContent = ''; o.append(el('h2', r.label));
  const k = el('div', undefined, 'kpis'); [['Roof edge', nf(r.roofLF) + ' LF', span(r.roofLF, r.band)], ['Structure', nf(r.wallLF) + ' LF', span(r.wallLF, r.band)], ['Structure', nf(r.wallSF) + ' sf', span(r.wallSF, Math.min(40, r.band * 1.6))]].forEach(q => { const d = el('div'); d.append(el('small', q[0]), el('b', q[1]), el('small', q[2])); k.append(d) }); o.append(k);
  const t = el('table'), b = el('tbody'); [['Confidence', r.score + '/100, ' + tier(r.score)], ['Survey flown', r.flown], ['Roof footprint', nf(r.roofSF) + ' sq ft'], ['Roof surface, with slope', nf(r.sloped) + ' sq ft'], ['Roof edge height', nf(r.eave) + ' ft'], ['Highest point', nf(r.peak) + ' ft'], ['Usual pitch', nf(r.pitch) + '/12']].forEach(q => { const x = el('tr'); x.append(el('td', q[0]), el('td', q[1])); b.append(x) }); t.append(b); o.append(t);
  const u = el('ul', undefined, 'why'); r.why.forEach(w => u.append(el('li', w))); o.append(u, el('p', 'These are the measurements as read, so you can compare them with your tape. Porch roofs are counted. Attached homes read as one building. Additions built after the survey are not in them.', 'hint'));
  if (!CUR.P) { const a = el('button', 'Read this house again'); a.type = 'button'; a.onclick = () => search($('addr').value || r.label, true); o.append(a) }
  $('pic').hidden = false; $('pichint').textContent = CUR.P ? 'Yellow is the roof edge, white is the walls. Wrong building? Tap the right one.' : 'Yellow is the roof edge, white is the walls.'; draw(); $('tape').hidden = false; $('t-wall').value = r.tw || ''; $('t-roof').value = r.tr || ''; tapeLine(); listHouses();
}
const miss = (a, h) => (a - h) / h * 100, sg = v => (v >= 0 ? '+' : '') + nf(v, 1) + '%';
function tapeLine() { const r = CUR.rec, a = []; if (r.tw) a.push('Structure ' + sg(miss(r.wallLF, r.tw))); if (r.tr) a.push('Roof edge ' + sg(miss(r.roofLF, r.tr))); $('tres').textContent = a.length ? 'Lidar against your tape: ' + a.join(', ') + '.' : 'Type what you taped to see how close lidar gets. It stays on this device.' }

const VIEW = 30; // metres each way in the picture
function draw() {
  const c = CUR, cv = $('cv'), g = cv.getContext('2d'), W = cv.width, s = W / (2 * VIEW), X = x => W / 2 + x * s, Y = y => W / 2 - y * s; g.fillStyle = '#0b0d0f'; g.fillRect(0, 0, W, W);
  if (c.P && c.m.h) { const P = c.P, h = c.m.h, set = new Set(c.m.pts || []), q = Math.max(3, s * 0.42); for (let i = 0; i < P.x.length; i++) { if (Math.abs(P.x[i]) > VIEW || Math.abs(P.y[i]) > VIEW) continue; const v = h[i], on = set.has(i); g.fillStyle = v < 1.5 ? '#23282d' : on ? 'hsl(' + (215 - Math.min(1, v / 11) * 190) + ' 70% 55%)' : '#4a5a4c'; g.fillRect(X(P.x[i]) - q / 2, Y(P.y[i]) - q / 2, q, q) } }
  const ring = (R, col, w) => { if (!R) return; g.beginPath(); R.forEach((p, i) => i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))); g.closePath(); g.strokeStyle = '#0b0d0f'; g.lineWidth = w + 4; g.stroke(); g.strokeStyle = col; g.lineWidth = w; g.stroke() };
  const r = c.rec; if (r) { ring(r.wall, '#fff', 3); ring(r.roof, '#ffd23d', 5); g.font = '700 26px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; let cx = 0, cy = 0; r.roof.forEach(p => { cx += p[0] / r.roof.length; cy += p[1] / r.roof.length }); const put = []; r.roof.map((a, i) => ({ a, b: r.roof[(i + 1) % r.roof.length] })).map(e => ({ ...e, l: Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) })).sort((p, q) => q.l - p.l).forEach(({ a, b, l }) => { if (l < 1.5) return; const sgn = C.areaOf(r.roof) > 0 ? 1 : -1, nx = (b[1] - a[1]) / l * sgn, ny = -(b[0] - a[0]) / l * sgn, tx = X((a[0] + b[0]) / 2 + nx * 1.7), ty = Y((a[1] + b[1]) / 2 + ny * 1.7), t = nf(l * FT); if (put.some(p => Math.abs(p[0] - tx) < 38 && Math.abs(p[1] - ty) < 28)) return; put.push([tx, ty]); g.lineWidth = 6; g.strokeStyle = '#0b0d0f'; g.strokeText(t, tx, ty); g.fillStyle = '#fff'; g.fillText(t, tx, ty) }) }
  g.fillStyle = '#ff7a4d'; g.beginPath(); g.arc(X(0), Y(0), 7, 0, 7); g.fill(); g.fillStyle = '#e6e2d8'; g.font = '600 24px system-ui,sans-serif'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText('N ↑   ' + nf(20) + ' ft', 20, W - 22); g.fillRect(20, W - 14, 20 / FT * s, 4);
}
$('cv').onclick = e => { if (!CUR || !CUR.P) return; const c = $('cv'), r = c.getBoundingClientRect(), s = r.width / (2 * VIEW); CUR.pick = [(e.clientX - r.left - r.width / 2) / s, -(e.clientY - r.top - r.height / 2) / s]; measureNow() };
$('f').onsubmit = e => { e.preventDefault(); $('addr').blur(); search($('addr').value) };
$('tf').onsubmit = e => { e.preventDefault(); if (!CUR || !CUR.rec) return; CUR.rec.tw = Math.max(0, parseFloat($('t-wall').value) || 0); CUR.rec.tr = Math.max(0, parseFloat($('t-roof').value) || 0); const B = books(); B[CUR.key] = CUR.rec; if (!keep(B)) return say('This browser would not save it.', true); tapeLine(); listHouses() };
const medA = a => { const b = a.slice().sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2 };
function listHouses() {
  const B = books(), k = Object.keys(B).sort((a, b) => B[b].at - B[a].at), l = $('hl'); $('hn').textContent = k.length; l.textContent = '';
  k.slice(0, 60).forEach(x => { const r = B[x], tr = el('tr'), b = el('button', r.label, 'lnk'), td = el('td'); b.type = 'button'; b.onclick = () => { $('addr').value = r.label; CUR = { rec: r, key: x }; $('picks').textContent = ''; show(); say('Saved result from this device.'); scrollTo(0, 0) }; td.append(b); tr.append(td, el('td', nf(r.wallLF) + ' LF' + (r.tw ? ' (' + sg(miss(r.wallLF, r.tw)) + ')' : ''))); l.append(tr) });
  const d = k.map(x => B[x]).filter(r => r.tw).map(r => Math.abs(miss(r.wallLF, r.tw))); $('acc').textContent = d.length ? 'Typical structure LF miss: ' + nf(medA(d), 1) + '% on ' + d.length + ' taped house' + (d.length === 1 ? '' : 's') + '. Worst: ' + nf(Math.max(...d), 1) + '%.' : 'Tape a few houses and type the numbers in. The typical miss shows here.';
}
$('copy').onclick = async () => { const B = books(), t = ['Lidar Search ' + VER, 'house | structure LF | taped | miss | roof edge LF | taped | miss | confidence | flown | points per sq m | trees'].concat(Object.keys(B).map((x, i) => { const r = B[x]; return [i + 1, nf(r.wallLF), r.tw || '-', r.tw ? sg(miss(r.wallLF, r.tw)) : '-', nf(r.roofLF), r.tr || '-', r.tr ? sg(miss(r.roofLF, r.tr)) : '-', r.score, r.flown, r.dens, nf(r.hidden * 100) + '%'].join(' | ') })).join('\n'); try { await navigator.clipboard.writeText(t); say('Copied, with no addresses.') } catch (e) { say('Copy was blocked by the browser.', true) } };
let sure = 0; $('clear').onclick = () => { if (Date.now() - sure > 4000) { sure = Date.now(); $('clear').textContent = 'Tap again to clear'; setTimeout(() => { $('clear').textContent = 'Clear this list' }, 4000); return } sure = 0; try { localStorage.removeItem(KEY) } catch (e) {} $('clear').textContent = 'Clear this list'; listHouses() };
listHouses(); { const h = location.hash.match(/[#&]a=([^&]+)/); if (h) { let a = ''; try { a = decodeURIComponent(h[1]) } catch (e) {} history.replaceState(null, '', location.pathname); if (a) { $('addr').value = a; search(a) } } } // same link form as Magic Measure
