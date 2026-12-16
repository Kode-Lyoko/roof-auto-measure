// Roof auto-measure: address -> Google Geocoding -> Solar API building insights + roof mask -> roof outline in feet.
// The API key is typed once and kept only in this browser (localStorage). Nothing is sent anywhere but Google.
{
const $ = id => document.getElementById(id);
const M2FT = 3.28084, M2SQFT = 10.7639;
const KEYK = 'am-key', OVER = 1.25; // structure estimated 1.25 ft inside the roof edge
let key = '', last = null;
try { key = localStorage.getItem(KEYK) || '' } catch (e) {}

const n0 = x => Math.round(x).toLocaleString('en-US');
const fmtL = f => { const i = Math.round(f * 12); return Math.floor(i / 12) + "'" + (i % 12 ? ' ' + (i % 12) + '"' : '') };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function status(t, bad) { const s = $('status'); s.textContent = t; s.className = bad ? 'status bad' : 'status' }
function showKey(on) { $('keybox').hidden = !on; $('main').hidden = on; if (on) $('keyin').focus() }

async function gget(url, what) {
  let r;
  try { r = await fetch(url) } catch (e) { throw new Error(what + ': network error. Check your connection.') }
  if (!r.ok) {
    let m = ''; try { const j = await r.json(); m = j.error && (j.error.message || j.error.status) || '' } catch (e) {}
    if (r.status === 404) throw new Error(what + ': Google has no roof data for this spot.');
    if (r.status === 403) throw new Error(what + ': the key was refused (' + (m || 'permission denied') + '). Check the API is enabled and the key allows this site.');
    throw new Error(what + ' failed (' + r.status + ')' + (m ? ': ' + m : ''));
  }
  return r;
}
async function geocode(addr) {
  const r = await gget('https://maps.googleapis.com/maps/api/geocode/json?address=' + encodeURIComponent(addr) + '&key=' + encodeURIComponent(key), 'Address lookup');
  const j = await r.json();
  if (j.status !== 'OK' || !j.results || !j.results.length) throw new Error(j.status === 'ZERO_RESULTS' ? 'Address not found. Add the town and state.' : 'Address lookup: ' + (j.error_message || j.status));
  const g = j.results[0]; return { lat: g.geometry.location.lat, lng: g.geometry.location.lng, label: g.formatted_address };
}
async function insights(lat, lng) {
  const r = await gget('https://solar.googleapis.com/v1/buildingInsights:findClosest?location.latitude=' + lat + '&location.longitude=' + lng + '&requiredQuality=BASE&key=' + encodeURIComponent(key), 'Roof data');
  return r.json();
}
async function layers(lat, lng, radius) {
  const r = await gget('https://solar.googleapis.com/v1/dataLayers:get?location.latitude=' + lat + '&location.longitude=' + lng + '&radiusMeters=' + radius + '&view=IMAGERY_LAYERS&requiredQuality=BASE&pixelSizeMeters=0.1&key=' + encodeURIComponent(key), 'Roof image');
  return r.json();
}
async function tiff(url, what) {
  const r = await gget(url + (url.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(key), what);
  const t = await GeoTIFF.fromArrayBuffer(await r.arrayBuffer()), im = await t.getImage();
  const rs = await im.readRasters(); let res = [0.1]; try { res = im.getResolution() } catch (e) {}
  return { w: im.getWidth(), h: im.getHeight(), bands: rs, px: Math.abs(res[0]) || 0.1 };
}

// ---- outline from the roof mask ----
// Keep the rooftop blob at (or nearest to) the middle of the image: that's the building Google picked.
function blob(mask, w, h) {
  const cx = w >> 1, cy = h >> 1; let seed = -1, bd = 1e9;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) { const d = (x - cx) ** 2 + (y - cy) ** 2; if (d < bd) { bd = d; seed = y * w + x } }
  if (seed < 0) return null;
  const out = new Uint8Array(w * h), st = [seed]; out[seed] = 1; let n = 0;
  while (st.length) { const i = st.pop(); n++; const x = i % w, y = (i / w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; if (mask[j] && !out[j]) { out[j] = 1; st.push(j) } } }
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
function square(P) {
  const n = P.length; let sx = 0, sy = 0;
  for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), t = Math.atan2(dy, dx) * 4; sx += L * Math.cos(t); sy += L * Math.sin(t) }
  const th = Math.atan2(sy, sx) / 4, c = Math.cos(th), s = Math.sin(th);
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
function outline(mask, w, h, pxM, detail) {
  const b = blob(mask, w, h); if (!b) return null;
  const raw = trace(b.m, w, h); if (raw.length < 4) return null;
  const eps = (detail === 'fine' ? 0.25 : detail === 'rough' ? 0.8 : 0.45) / pxM; // metres -> pixels
  let P = dp(raw, eps); if (P.length >= 4) P = square(P);
  return { px: P, ft: P.map(p => [p[0] * pxM * M2FT, p[1] * pxM * M2FT]) };
}
window.__am = { blob, trace, dp, square, outline, perim, area, inset, get S() { return S }, get last() { return last } }; // for testing

// ---- picture + editable outline ----
// S holds the live outline in image pixels. Edges flagged false in S.gut have no gutter (gable ends, porches).
let S = null, base = null, mode = 'move', drag = null, meas = null, lastTap = { t: 0, i: -1 };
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
  S.gut = S.P.map(() => true); S.orig = { P: S.P.map(p => p.slice()), gut: S.gut.slice() };
  meas = null; setMode('move');
}
function draw() {
  const c = $('cv'), x = c.getContext('2d'), w = c.width, P = S.P, n = P.length, u = w / ((c.getBoundingClientRect().width) || w); // u = 1 css px, so marks stay finger-sized
  x.setLineDash([]); x.drawImage(base, 0, 0);
  if (n >= 3) {
    const W = inset(P, OVER / S.f);
    x.beginPath(); W.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath();
    x.setLineDash([8 * u, 5 * u]); x.lineWidth = 2 * u; x.strokeStyle = '#ffffff'; x.stroke();
    for (let i = 0; i < n; i++) {
      const p = P[i], q = P[(i + 1) % n];
      x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]);
      x.setLineDash(S.gut[i] ? [] : [6 * u, 4 * u]); x.lineWidth = 3.5 * u; x.strokeStyle = S.gut[i] ? '#4cd07d' : '#ff9f43'; x.stroke();
    }
    x.setLineDash([]); x.font = '700 ' + Math.round(13 * u) + 'px Inter,system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (let i = 0; i < n; i++) {
      const p = P[i], q = P[(i + 1) % n], L = sideFt(i); if (L < 4) continue;
      const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, t = fmtL(L);
      x.lineWidth = 3 * u; x.strokeStyle = '#0b0d0f'; x.strokeText(t, mx, my - 9 * u); x.fillStyle = S.gut[i] ? '#ffd166' : '#ffb27a'; x.fillText(t, mx, my - 9 * u);
      if (mode === 'move') { x.beginPath(); x.arc(mx, my, 4 * u, 0, 7); x.fillStyle = 'rgba(255,255,255,.75)'; x.fill() }
    }
    if (mode === 'move') P.forEach(p => { x.beginPath(); x.arc(p[0], p[1], 6 * u, 0, 7); x.fillStyle = '#4cd07d'; x.fill(); x.lineWidth = 2 * u; x.strokeStyle = '#0b0d0f'; x.stroke() });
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
  $('modehint').textContent = { move: 'Drag a green corner to fix the outline. Drag a white dot to add a corner. Double-tap a corner to remove it.', gut: 'Tap a roof edge to switch it between gutter (green) and no gutter (orange, like a gable end).', meas: 'Drag anywhere on the picture to measure a distance in feet.' }[m];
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

function report() {
  const res = S.res, n = S.P.length, ft = n >= 3 ? S.P.map(p => [ftOf(p[0]), ftOf(p[1])]) : null;
  const roofLF = ft ? perim(ft) : 0, roofSF = ft ? area(ft) : 0, sides = ft ? S.P.map((_, i) => sideFt(i)) : [];
  const gutLF = sides.reduce((t, L, i) => t + (S.gut[i] ? L : 0), 0), noGut = sides.filter((L, i) => !S.gut[i]).length;
  const W = ft ? inset(ft, OVER) : null, wallLF = W ? perim(W) : 0, wallSF = W ? area(W) : 0;
  const sp = res.bi.solarPotential || {}, whole = sp.wholeRoofStats || {}, segs = sp.roofSegmentStats || [];
  const slopeSF = (whole.areaMeters2 || 0) * M2SQFT, groundSF = (whole.groundAreaMeters2 || 0) * M2SQFT;
  const pitch = segs.length ? segs.reduce((t, s) => t + (s.pitchDegrees || 0) * ((s.stats && s.stats.areaMeters2) || 0), 0) / Math.max(1, segs.reduce((t, s) => t + ((s.stats && s.stats.areaMeters2) || 0), 0)) : 0;
  const rise = pitch ? Math.round(Math.tan(pitch * Math.PI / 180) * 12) : 0;
  const edited = JSON.stringify(S.P) !== JSON.stringify(S.orig.P);
  last = { label: res.label, roofLF, gutLF, noGut, roofSF, wallLF, wallSF, slopeSF, groundSF, pitch, rise, segs: segs.length, date: res.bi.imageryDate, q: res.bi.imageryQuality, sides, edited };
  const d = last.date ? [last.date.month, last.date.day, last.date.year].filter(Boolean).join('/') : '';
  $('out').innerHTML =
    '<h2>' + esc(res.label) + '</h2>' +
    '<div class="kpis"><div><b>' + n0(gutLF) + '</b><small>Gutter LF' + (noGut ? ' (' + noGut + ' edge' + (noGut > 1 ? 's' : '') + ' without)' : '') + '</small></div><div><b>' + n0(wallLF) + '</b><small>Structure LF (est.)</small></div><div><b>' + n0(wallSF) + '</b><small>Structure sq ft (est.)</small></div></div>' +
    '<table><tbody>' +
    '<tr><td>Roof edge, all sides</td><td>' + n0(roofLF) + ' LF</td></tr>' +
    '<tr><td>Roof footprint (from above)</td><td>' + n0(roofSF) + ' sq ft</td></tr>' +
    (groundSF ? '<tr><td>Google\'s roof footprint</td><td>' + n0(groundSF) + ' sq ft</td></tr>' : '') +
    (slopeSF ? '<tr><td>Sloped roof surface</td><td>' + n0(slopeSF) + ' sq ft</td></tr>' : '') +
    (pitch ? '<tr><td>Average pitch</td><td>about ' + rise + '/12 (' + Math.round(pitch) + '°), ' + last.segs + ' roof planes</td></tr>' : '') +
    (sides.length ? '<tr><td>Sides, roof edge</td><td>' + sides.filter(s => s >= 1).map(fmtL).join(', ') + '</td></tr>' : '') +
    '<tr><td>Imagery</td><td>' + esc([d, last.q ? last.q.toLowerCase() + ' quality' : ''].filter(Boolean).join(', ')) + '</td></tr>' +
    '<tr><td>Outline</td><td>' + (edited ? 'Fixed by hand' : 'As Google traced it') + '</td></tr>' +
    '</tbody></table>' +
    '<p class="hint">Green = roof edge with gutter. Orange dashed = no gutter. Dashed white = structure, estimated ' + OVER + ' ft inside the roof edge. Check one wall on site.</p>' +
    '<div class="row"><button class="pri" id="copy">Copy for the notes</button><button id="copyimg">Copy picture</button></div>' +
    '<div class="card test"><h2>Check against your own number</h2><label class="hint" for="hand">Your structure LF for this house (from your graph)</label>' +
    '<div class="row"><input id="hand" type="number" inputmode="decimal" min="1" step="any" placeholder="e.g. 148" style="flex:1 1 8em"><button id="savetest">Save to test list</button></div>' +
    '<p id="diff" class="hint" aria-live="polite"></p><div id="tests"></div></div>';
  $('copy').onclick = copyNotes; $('copyimg').onclick = copyPic;
  const h = $('hand'), prev = tests().find(t => t.label === last.label); if (prev) h.value = prev.hand;
  h.oninput = showDiff; $('savetest').onclick = saveTest; showDiff(); showTests();
}
// ---- test list: compares auto structure LF with Devon's hand-measured LF, kept only in this browser ----
const TESTK = 'am-tests';
function tests() { try { return JSON.parse(localStorage.getItem(TESTK)) || [] } catch (e) { return [] } }
function pct(auto, hand) { return (auto - hand) / hand * 100 }
function showDiff() {
  const v = parseFloat($('hand').value), d = $('diff'); if (!(v > 0) || !last) { d.textContent = ''; return }
  const a = last.wallLF, p = pct(a, v);
  d.textContent = 'Auto ' + n0(a) + ' LF vs yours ' + n0(v) + ' LF: ' + (a >= v ? '+' : '') + n0(a - v) + ' LF (' + (p >= 0 ? '+' : '') + p.toFixed(1) + '%).';
}
function saveTest() {
  const v = parseFloat($('hand').value); if (!(v > 0) || !last) { status('Type your structure LF first.', true); return }
  const L = tests().filter(t => t.label !== last.label);
  L.push({ label: last.label, hand: v, wall: Math.round(last.wallLF * 10) / 10, roof: Math.round(last.roofLF), sf: Math.round(last.wallSF), edited: last.edited });
  try { localStorage.setItem(TESTK, JSON.stringify(L)) } catch (e) {}
  status('Saved to the test list on this device.'); showTests();
}
function testText() { return tests().map(t => t.label + ' | yours ' + t.hand + ' LF | auto structure ' + t.wall + ' LF (' + (pct(t.wall, t.hand) >= 0 ? '+' : '') + pct(t.wall, t.hand).toFixed(1) + '%) | roof edge ' + t.roof + ' LF | ' + t.sf + ' sq ft' + (t.edited ? ' | outline fixed by hand' : '')).join('\n') }
function showTests() {
  const L = tests(), el = $('tests'); if (!el) return; if (!L.length) { el.innerHTML = ''; return }
  el.innerHTML = '<table><tbody>' + L.map(t => { const p = pct(t.wall, t.hand); return '<tr><td>' + esc(t.label) + '</td><td>' + n0(t.wall) + ' vs ' + n0(t.hand) + ' (' + (p >= 0 ? '+' : '') + p.toFixed(1) + '%)</td></tr>' }).join('') + '</tbody></table>' +
    '<div class="row"><button id="copytests">Copy test list</button><button id="cleartests">Clear list</button></div>';
  $('copytests').onclick = async () => status(await copyText(testText()) ? 'Test list copied. Paste it to Claude.' : 'Copy was blocked.', false);
  $('cleartests').onclick = () => { try { localStorage.removeItem(TESTK) } catch (e) {} showTests() };
}
function notesText() {
  const L = last; if (!L) return '';
  const up = v => n0(Math.ceil(v - .05));
  return [L.label, 'Gutters: ' + up(L.gutLF) + ' LF' + (L.noGut ? ' (' + L.noGut + ' roof edge' + (L.noGut > 1 ? 's' : '') + ' without gutter)' : ''), 'Roof edge, all sides: ' + up(L.roofLF) + ' LF', 'Structure (est. ' + OVER + ' ft inside roof edge): ' + up(L.wallLF) + ' LF', 'Structure sq ft (est.): ' + n0(L.wallSF), 'Roof footprint: ' + n0(L.roofSF) + ' sq ft']
    .concat(L.slopeSF ? ['Sloped roof surface: ' + n0(L.slopeSF) + ' sq ft'] : [], L.pitch ? ['Average pitch: about ' + L.rise + '/12'] : [], ['Source: Google Solar API roof data' + (L.edited ? ', outline adjusted by hand' : '') + '. Verify on site.']).join('\n');
}
async function copyText(t) { try { await navigator.clipboard.writeText(t); return true } catch (e) { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); let ok = false; try { ok = document.execCommand('copy') } catch (x) {} a.remove(); return ok } }
async function copyNotes() { status(await copyText(notesText()) ? 'Copied. Paste or type these into Notes Builder.' : 'Copy was blocked.') }
async function copyPic() { const m = mode, keep = meas; mode = 'pic'; draw(); try { const b = await new Promise(r => $('cv').toBlob(r, 'image/png')); await navigator.clipboard.write([new ClipboardItem({ 'image/png': b })]); status('Picture copied.') } catch (e) { status('This browser blocked copying the picture. Take a screenshot instead.', true) } mode = m; meas = keep; draw() }

let busy = false;
async function run(e) {
  e && e.preventDefault(); if (busy) return; const addr = $('addr').value.trim(); if (!addr) return;
  if (!key) return showKey(true);
  busy = true; $('go').disabled = true; $('out').innerHTML = ''; $('cvwrap').hidden = true;
  try {
    status('Finding the address…'); const g = await geocode(addr);
    status('Getting roof data…'); const bi = await insights(g.lat, g.lng);
    const c = bi.center || { latitude: g.lat, longitude: g.lng }, bb = bi.boundingBox;
    let radius = 30;
    if (bb && bb.sw && bb.ne) { const dLat = (bb.ne.latitude - bb.sw.latitude) * 111320, dLng = (bb.ne.longitude - bb.sw.longitude) * 111320 * Math.cos(c.latitude * Math.PI / 180); radius = Math.min(60, Math.max(15, Math.ceil(Math.hypot(dLat, dLng) / 2 + 6))) }
    status('Getting the roof image…'); const dl = await layers(c.latitude, c.longitude, radius);
    if (!dl.maskUrl || !dl.rgbUrl) throw new Error('Google sent no roof image for this address.');
    const [mk, rgb] = await Promise.all([tiff(dl.maskUrl, 'Roof outline'), tiff(dl.rgbUrl, 'Roof image')]);
    status('Tracing the roof…');
    const ol = outline(mk.bands[0], mk.w, mk.h, mk.px, $('detail').value);
    const res = { label: g.label, bi, rgb, mw: mk.w, ol };
    $('cvwrap').hidden = false; setup(res); draw(); if (ol) report();
    status(ol ? 'Done. Check the outline against the picture.' : 'Couldn\'t trace this roof. Use the Property graph by hand.', !ol);
  } catch (err) { status(err.message || 'Something went wrong.', true) }
  finally { busy = false; $('go').disabled = false }
}

$('f').addEventListener('submit', run);
$('keyf').addEventListener('submit', e => { e.preventDefault(); const v = $('keyin').value.trim(); if (!v) return; key = v; try { localStorage.setItem(KEYK, v) } catch (x) {} $('keyin').value = ''; showKey(false); status('Key saved on this device.') });
['move', 'gut', 'meas'].forEach(k => $('m-' + k).onclick = () => setMode(k));
$('reset').onclick = () => S && resetOutline();
const cv = $('cv'); cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
$('chkey').onclick = () => showKey(true);
$('forget').onclick = () => { key = ''; try { localStorage.removeItem(KEYK) } catch (x) {} showKey(true) };
showKey(!key);
}
