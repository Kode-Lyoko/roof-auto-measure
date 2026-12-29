/* Reads one house from the USGS lidar streaming copy: only the small files over that house. Used by Lidar Search and by Magic Measure. Needs vendor/copc-lazperf.js and core.js. */
(function () {
'use strict';
const C = LidarCore, HERE = document.currentScript.src, S3 = 'https://s3-us-west-2.amazonaws.com/usgs-lidar-public/', LOTS = 'https://services2.arcgis.com/XVOqAjTOJ5P6ngMu/ArcGIS/rest/services/Parcels_Composite_NJ_WM/FeatureServer/0/query';
const SURVEYS = [ // newest first. from/to: when the planes flew
  { id: 'NJ_NW6Co_2017', years: '2017 to 2018', from: 2017, to: 2018 },
  { id: 'USGS_Lidar_Point_Cloud_NJ_SdL5_2014_LAS_2015', years: '2014', from: 2013, to: 2015 },
];
const HALF = 42; // metres read on each side of the address pin
let LP = null;
async function get(url, what, opt) { // one retry: phones drop connections
  for (let t = 0; ; t++) {
    const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 25000);
    try { const r = await fetch(url, Object.assign({ signal: ac.signal }, opt)); if (!r.ok) { const e = new Error(what + ' answered ' + r.status + '.'); e.hard = r.status < 500; e.busy = !e.hard && r.status; throw e } return new Uint8Array(await r.arrayBuffer()) }
    catch (e) { if (t || e.hard) throw new Error(e.hard ? e.message : e.busy ? what + ' is busy (it answered ' + e.busy + '). Try again in a few minutes.' : what + ' could not be reached. Check your connection and search again.'); await new Promise(r => setTimeout(r, 700)) }
    finally { clearTimeout(tm) }
  }
}
const json = async (u, w, o) => JSON.parse(new TextDecoder().decode(await get(u, w, o)));

const META = {}, PAGES = {};
async function survey(sv, at, say, net) { // the points within HALF metres of the pin, in metres around it
  const base = S3 + sv.id + '/', ept = META[sv.id] || (META[sv.id] = await json(base + 'ept.json', 'The lidar server')), m = C.merc(at.lat, at.lng), g = C.ground(at.lat), b = ept.boundsConforming;
  const hx = HALF / g.kx, hy = HALF / g.ky, box = [m[0] - hx, m[1] - hy, m[0] + hx, m[1] + hy]; if (m[0] < b[0] || m[0] > b[3] || m[1] < b[1] || m[1] > b[4]) return null;
  { const k = Object.keys(PAGES); if (k.length > 60) k.slice(0, k.length - 60).forEach(x => delete PAGES[x]) } // a long list would fill the phone's memory
  const nodes = await C.nodesOver(ept, box, k => PAGES[sv.id + k] || (PAGES[sv.id + k] = json(base + 'ept-hierarchy/' + k + '.json', 'The lidar server').catch(e => { delete PAGES[sv.id + k]; throw e })));
  if (nodes.length < 3) return null; const P = { x: [], y: [], z: [], cls: [], rn: [], nr: [], t: [] }; let done = 0;
  LP = LP || Copc.Las.PointData.createLazPerf({ locateFile: f => new URL('vendor/' + f, HERE).href }); const lp = await LP.catch(e => { LP = null; throw new Error('The lidar reader did not load. Reload the page.') });
  await pool(nodes, 6, async nd => { const buf = await get(base + 'ept-data/' + nd.key + '.laz', 'The lidar server'); net.bytes += buf.length; net.files++; const H = Copc.Las.Header.parse(buf); decode(await Copc.Las.PointData.decompressFile(buf, lp), H, box, m, g, P); say('Reading lidar: ' + ++done + ' of ' + nodes.length + ' pieces…') });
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
// The property around the pin, from New Jersey's parcel map. It only says which roof is this house. No answer: carry on without it.
async function lotOf(at) {
  try {
    const j = await json(LOTS + '?' + new URLSearchParams({ geometry: at.lng + ',' + at.lat, geometryType: 'esriGeometryPoint', inSR: '4326', spatialRel: 'esriSpatialRelIntersects', outFields: 'OBJECTID', returnGeometry: 'true', outSR: '4326', geometryPrecision: '7', f: 'json' }), 'The property map');
    const m = C.merc(at.lat, at.lng), g = C.ground(at.lat); let best = null;
    for (const f of j.features || []) for (const ring of (f.geometry || {}).rings || []) { const P = ring.map(q => { const e = C.merc(q[1], q[0]); return [(e[0] - m[0]) * g.kx, (e[1] - m[1]) * g.ky] }); if (P.length > 3) P.pop(); if (P.length < 3 || !C.inPoly(0, 0, P)) continue; const a = Math.abs(C.areaOf(P)); if (a > 30 && (!best || a < best.a)) best = { a, P } }
    return best && best.P;
  } catch (e) { return null }
}
// New Jersey's own address lookup: free, no key.
const GEO = 'https://geo.nj.gov/arcgis/rest/services/Tasks/NJ_Geocode/GeocodeServer/findAddressCandidates';
const norm = a => String(a).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
async function findAddress(text) { // -> [{ label, lat, lng, exact }]
  const ll = text.match(/^\s*(-?\d{2}\.\d+)\s*,\s*(-?\d{2,3}\.\d+)\s*$/); if (ll) return [{ label: text.trim(), lat: +ll[1], lng: +ll[2], exact: true }];
  const j = await json(GEO, 'The state address lookup', { method: 'POST', body: new URLSearchParams({ SingleLine: text, outFields: 'Match_addr,Addr_type', outSR: '4326', maxLocations: '6', f: 'json' }) });
  if (j.error) throw new Error('The state address lookup: ' + (j.error.message || 'error') + '.');
  const seen = new Set(), A = (j.candidates || []).filter(c => c.score >= 78 && c.location && /address/i.test((c.attributes || {}).Addr_type || '')).map(c => ({ label: c.address, lat: c.location.y, lng: c.location.x, score: c.score, exact: /^(point|sub)/i.test(c.attributes.Addr_type) })).filter(c => { const k = norm(c.label); if (seen.has(k)) return false; seen.add(k); return true });
  A.sort((a, b) => b.score - a.score || b.exact - a.exact); if (!A.length) return [];
  return A[0].score >= 95 && (A.length < 2 || A[0].score - A[1].score >= 2 || A[0].exact && !A[1].exact) ? [A[0]] : A.slice(0, 5);
}
async function house(at, say) { // the newest survey that really covers the lot -> { sv, P, lot, bytes, files, secs }
  const t0 = performance.now(), net = { bytes: 0, files: 0 }, lotP = lotOf(at); let best = null; say = say || (() => {});
  for (const sv of SURVEYS) { const P = await survey(sv, at, say, net); if (!P) continue; const q = [0, 0, 0, 0]; for (let i = 0; i < P.x.length; i++) q[(P.x[i] > 0) + 2 * (P.y[i] > 0)]++; const v = Math.min(...q) / (HALF * HALF); if (!best || v > best.v) best = { sv, P, v }; if (v > 0.8) break }
  if (!best || best.v <= 0.3) throw new Error('No searchable lidar here yet. It covers Bergen, Essex, Hudson, Morris, Passaic, Sussex and Union counties.');
  return { sv: best.sv, P: best.P, lot: await lotP, bytes: net.bytes, files: net.files, secs: (performance.now() - t0) / 1000 };
}
window.LidarRead = { house, findAddress, flown, lotOf, json, decode, HALF, SURVEYS };
})();
