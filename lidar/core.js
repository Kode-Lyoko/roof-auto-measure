/* Lidar Search: the measuring math. No network and no page code here, so it can be tested by itself (test/lidar_core.test.js).
   Points come in as metres around the address pin: x east, y north, z up. The numbers that go out are metres too; the page turns them into feet. */
(function (root) {
'use strict';
const R = 6378137, E2 = 0.00669437999014, RAD = Math.PI / 180;
const merc = (lat, lng) => [R * lng * RAD, R * Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2))];
const unmerc = (x, y) => ({ lat: (2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) / RAD, lng: x / R / RAD });
// Web Mercator metres are stretched. These turn them into real metres on the ground (east and north differ a little: the earth isn't a ball).
function ground(lat) {
  const s = Math.sin(lat * RAD), c = Math.cos(lat * RAD), w = 1 - E2 * s * s;
  return { kx: c / Math.sqrt(w), ky: c * (1 - E2) / Math.pow(w, 1.5) };
}

// ---- the USGS streaming copy (EPT): a tree of small files. Only the files over the house are read.
function nodeBox(b, key) {
  const [d, x, y] = key.split('-').map(Number), n = Math.pow(2, d), s = (b[3] - b[0]) / n;
  return [b[0] + x * s, b[1] + y * s, b[0] + (x + 1) * s, b[1] + (y + 1) * s];
}
const over = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
async function nodesOver(ept, box, getPage) { // -> [{ key, n }], coarse to fine
  const out = [], pages = {};
  async function walk(pageKey, key) {
    const page = pages[pageKey] || (pages[pageKey] = await getPage(pageKey)), n = page[key];
    if (n === undefined || !over(nodeBox(ept.bounds, key), box)) return;
    if (n === -1) { if (pageKey === key) return; return walk(key, key) }
    if (n > 0) out.push({ key, n });
    const [d, x, y, z] = key.split('-').map(Number), kids = [];
    for (let i = 0; i < 8; i++) kids.push([d + 1, x * 2 + (i & 1), y * 2 + (i >> 1 & 1), z * 2 + (i >> 2 & 1)].join('-'));
    for (const k of kids) await walk(pageKey, k);
  }
  await walk('0-0-0-0', '0-0-0-0');
  return out;
}

// ---- small helpers
const med = a => { if (!a.length) return NaN; const b = Float64Array.from(a).sort(), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2 };
const pctl = (a, p) => { if (!a.length) return NaN; const b = Float64Array.from(a).sort(); return b[Math.min(b.length - 1, Math.max(0, Math.round(p * (b.length - 1))))] };
function hash(idx, X, Y, c) { const m = new Map(); for (const i of idx) { const k = Math.floor(X[i] / c) * 100003 + Math.floor(Y[i] / c); const a = m.get(k); if (a) a.push(i); else m.set(k, [i]) } return { m, c, X, Y } }
function near(H, x, y, r, fn) {
  const c = H.c, x0 = Math.floor((x - r) / c), x1 = Math.floor((x + r) / c), y0 = Math.floor((y - r) / c), y1 = Math.floor((y + r) / c), r2 = r * r;
  for (let a = x0; a <= x1; a++) for (let b = y0; b <= y1; b++) { const l = H.m.get(a * 100003 + b); if (l) for (const j of l) { const dx = H.X[j] - x, dy = H.Y[j] - y, d = dx * dx + dy * dy; if (d <= r2) fn(j, d) } }
}
const areaOf = P => { let t = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; t += a[0] * b[1] - b[0] * a[1] } return t / 2 };
const perim = P => P.reduce((t, a, i) => { const b = P[(i + 1) % P.length]; return t + Math.hypot(b[0] - a[0], b[1] - a[1]) }, 0);
const inPoly = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c };
function inset(P, d) { // move every side inward by d and meet the sides again at the corners
  const n = P.length, s = areaOf(P) > 0 ? 1 : -1, L = P.map((a, i) => { const b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * s, ny = (b[0] - a[0]) / l * s; return { x: a[0] + nx * d, y: a[1] + ny * d, dx: (b[0] - a[0]) / l, dy: (b[1] - a[1]) / l } });
  return L.map((q, i) => { const p = L[(i + n - 1) % n], D = p.dx * q.dy - p.dy * q.dx; if (Math.abs(D) < 1e-6) return [q.x, q.y]; const t = ((q.x - p.x) * q.dy - (q.y - p.y) * q.dx) / D; return [p.x + p.dx * t, p.y + p.dy * t] });
}

// ---- yard level: the survey's own ground points (class 2), filled in under the house from around it
function groundLevel(P) {
  const { x, y, z, cls } = P, c = 2, S = new Map(); let n = 0;
  for (let i = 0; i < x.length; i++) if (cls[i] === 2) { n++; const k = Math.round(x[i] / c) * 100003 + Math.round(y[i] / c), a = S.get(k) || [0, 0]; a[0] += z[i]; a[1]++; S.set(k, a) }
  if (n < 30) { const g = pctl(z, 0.03); return { at: () => g, n } }
  const memo = new Map();
  return { n, at(px, py) {
    const a = Math.round(px / c), b = Math.round(py / c), k = a * 100003 + b; if (memo.has(k)) return memo.get(k);
    let sw = 0, sz = 0;
    for (let r = 0; r <= 25 && (sw === 0 || r <= 2); r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const q = S.get((a + i) * 100003 + b + j); if (q) { const w = q[1] / (1 + i * i + j * j); sw += w; sz += w * q[0] / q[1] } }
    const v = sw ? sz / sw : NaN; memo.set(k, v); return v } };
}

// ---- which points are roof: raised, and lying on a flat plane with their neighbors. Leaves and branches are raised too, but rough.
function roofPoints(P, g) {
  const { x, y, z, cls, nr } = P, n = x.length, h = new Float32Array(n), up = [];
  for (let i = 0; i < n; i++) { h[i] = z[i] - g.at(x[i], y[i]); if (h[i] > 2 && h[i] < 45 && cls[i] !== 2 && cls[i] !== 7 && cls[i] !== 9 && cls[i] !== 17 && cls[i] !== 18 && cls[i] !== 20) up.push(i) }
  const H = hash(up, x, y, 1), pl = new Array(n), sure = [];
  for (const i of up) {
    let k = 0, sx = 0, sy = 0, sz = 0, xx = 0, xy = 0, yy = 0, xz = 0, yz = 0, zz = 0, one = 0;
    near(H, x[i], y[i], 1.4, j => { const c = z[j] - z[i]; if (Math.abs(c) > 1.8) return; const a = x[j] - x[i], b = y[j] - y[i]; k++; if (nr[j] <= 1) one++; sx += a; sy += b; sz += c; xx += a * a; xy += a * b; yy += b * b; xz += a * c; yz += b * c; zz += c * c });
    if (k < 6) continue;
    const mx = sx / k, my = sy / k, mz = sz / k, A = xx / k - mx * mx, B = xy / k - mx * my, C = yy / k - my * my, D = xz / k - mx * mz, F = yz / k - my * mz, G = zz / k - mz * mz, det = A * C - B * B;
    if (det < 0.004) continue;
    const a = (D * C - F * B) / det, b = (F * A - D * B) / det, rms = Math.sqrt(Math.max(0, G - a * D - b * F));
    const tilt = Math.hypot(a, b); if (rms > 0.12 + 0.12 * Math.min(1.2, tilt) || tilt > 2 || one < k * 0.55) continue; // steep roofs read rougher
    pl[i] = { a, b, c: mz - a * mx - b * my + z[i], rms }; sure.push(i); // plane height at the point itself is c
  }
  // Points at a ridge or an edge don't sit on one plane with all their neighbors. Take them in when they lie on the roof next to them.
  let on = sure.slice(); const has = new Set(sure);
  for (let pass = 0; pass < 3; pass++) {
    const S = hash(on, x, y, 1), add = [];
    for (const i of up) { if (has.has(i) || P.rn[i] > 1) continue; let bd = Infinity, bj = -1; near(S, x[i], y[i], 1.1, (j, d) => { if (d < bd && Math.abs(pl[j].c + pl[j].a * (x[i] - x[j]) + pl[j].b * (y[i] - y[j]) - z[i]) < 0.3) { bd = d; bj = j } }); if (bj >= 0) add.push([i, bj]) }
    if (!add.length) break; for (const [i, j] of add) { const q = pl[j]; pl[i] = { a: q.a, b: q.b, c: q.c + q.a * (x[i] - x[j]) + q.b * (y[i] - y[j]), rms: 9 }; has.add(i); on.push(i) }
  }
  return { h, up, H, pl, sure, on };
}
function clusters(sure, x, y, r) {
  const H = hash(sure, x, y, r), seen = new Set(), out = [];
  for (const s of sure) { if (seen.has(s)) continue; const q = [s]; seen.add(s); for (let k = 0; k < q.length; k++) near(H, x[q[k]], y[q[k]], r, j => { if (!seen.has(j)) { seen.add(j); q.push(j) } }); if (q.length >= 25) out.push(q) }
  return out;
}

// ---- a picture of the roof made of small squares, then its edge as straight sides
function makeMask(pts, X, Y, th, cell, r) {
  const c = Math.cos(th), s = Math.sin(th), u = pts.map(i => X[i] * c + Y[i] * s), v = pts.map(i => -X[i] * s + Y[i] * c), pad = r + 4 * cell;
  let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity; for (let i = 0; i < u.length; i++) { u0 = Math.min(u0, u[i]); u1 = Math.max(u1, u[i]); v0 = Math.min(v0, v[i]); v1 = Math.max(v1, v[i]) }
  u0 -= pad; v0 -= pad; const w = Math.ceil((u1 + pad - u0) / cell), h = Math.ceil((v1 + pad - v0) / cell); let m = new Uint8Array(w * h);
  for (let i = 0; i < u.length; i++) m[Math.floor((v[i] - v0) / cell) * w + Math.floor((u[i] - u0) / cell)] = 1;
  const D = disk(r / cell); m = morph(m, w, h, D, 1); m = morph(m, w, h, D, 0); // close the gaps between points
  holes(m, w, h); const O = disk(0.6 / cell); m = morph(m, w, h, O, 0); m = morph(m, w, h, O, 1); // and take off thin whiskers
  biggest(m, w, h); return { m, w, h, u0, v0, cell, c, s, u, v };
}
function disk(r) { const o = [], k = Math.floor(r); for (let y = -k; y <= k; y++) for (let x = -k; x <= k; x++) if (x * x + y * y <= r * r + 0.5) o.push([x, y]); return o }
function morph(m, w, h, D, on) { const o = on ? new Uint8Array(w * h) : Uint8Array.from(m); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!!m[y * w + x] === !!on) for (const [a, b] of D) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < w && Y < h) o[Y * w + X] = on } return o }
function holes(m, w, h) { const o = new Uint8Array(w * h), q = [0]; o[0] = 1; for (let k = 0; k < q.length; k++) { const i = q[k], x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !o[j] && !m[j]) { o[j] = 1; q.push(j) } } for (let i = 0; i < w * h; i++) if (!o[i]) m[i] = 1 }
function biggest(m, w, h) { const L = new Int32Array(w * h); let best = 0, bn = 0, id = 0; for (let s = 0; s < w * h; s++) if (m[s] && !L[s]) { id++; const q = [s]; L[s] = id; for (let k = 0; k < q.length; k++) { const i = q[k], x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && m[j] && !L[j]) { L[j] = id; q.push(j) } } if (q.length > bn) { bn = q.length; best = id } } for (let i = 0; i < w * h; i++) m[i] = L[i] === best && best ? 1 : 0 }
function contour(M) { // the outside edge of the squares, counterclockwise, corners only
  const { m, w, h } = M, at = (x, y) => x >= 0 && y >= 0 && x < w && y < h && m[y * w + x]; let sx = -1, sy = -1;
  for (let i = 0; i < w * h && sx < 0; i++) if (m[i]) { sx = i % w; sy = (i - sx) / w } if (sx < 0) return [];
  const P = []; let x = sx, y = sy, d = 0; const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
  // walk with the roof on the left: d 0 east, 1 north, 2 west, 3 south
  const L = (x, y, d) => d === 0 ? at(x, y) : d === 1 ? at(x - 1, y) : d === 2 ? at(x - 1, y - 1) : at(x, y - 1), Rr = (x, y, d) => d === 0 ? at(x, y - 1) : d === 1 ? at(x, y) : d === 2 ? at(x - 1, y) : at(x - 1, y - 1);
  let last = -1, guard = 0; do { if (d !== last) { P.push([x, y]); last = d } x += DX[d]; y += DY[d]; if (Rr(x, y, d)) d = (d + 3) % 4; else if (!L(x, y, d)) d = (d + 1) % 4; } while ((x !== sx || y !== sy) && guard++ < 4 * w * h);
  return P;
}
function dp(P, eps) { // Douglas-Peucker on a closed ring
  if (P.length < 4) return P.slice(); let a = 0, b = 0, bd = -1; for (let i = 0; i < P.length; i++) { const d = Math.hypot(P[i][0] - P[0][0], P[i][1] - P[0][1]); if (d > bd) { bd = d; b = i } }
  const run = (i, j) => { let k = -1, m = eps; const A = P[i % P.length], B = P[j % P.length], l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1; for (let t = i + 1; t < j; t++) { const q = P[t % P.length], e = Math.abs((B[0] - A[0]) * (A[1] - q[1]) - (A[0] - q[0]) * (B[1] - A[1])) / l; if (e > m) { m = e; k = t } } return k < 0 ? [A] : run(i, k).concat(run(k, j)) };
  return run(a, b).concat(run(b, P.length));
}
function headingOf(P) { // the turn that lines the building up with the squares: its sides are shortest end to end when they run straight
  let best = 0, bv = Infinity; const v = t => { const c = Math.cos(t), s = Math.sin(t); let k = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dy = b[1] - a[1]; k += Math.abs(dx * c + dy * s) + Math.abs(-dx * s + dy * c) } return k };
  for (let t = 0; t < 90; t += 0.5) { const k = v(t * RAD); if (k < bv) { bv = k; best = t } } return best * RAD;
}
// Roofs slope square to the walls, so the slopes say which way the building sits, more exactly than a ragged edge can.
function headingBySlope(idx, pl) {
  let c = 0, s = 0, n = 0; for (const i of idx) { const q = pl[i], t = Math.hypot(q.a, q.b); if (q.rms > 0.1 || t < 0.12) continue; const a = 4 * Math.atan2(q.b, q.a), w = Math.min(t, 0.6); c += w * Math.cos(a); s += w * Math.sin(a); n += w }
  if (n < 20) return null; const k = Math.hypot(c, s) / n; if (k < 0.75) return null; let t = Math.atan2(s, c) / 4; if (t < 0) t += Math.PI / 2; return t;
}
// Sides as positions: even entries are level sides (their v), odd entries are upright sides (their u). A corner is where two meet.
function toSides(P) { const n = P.length, o = []; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; o.push(Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]) ? { k: 'v', p: a[1] } : { k: 'u', p: a[0] }) } return o }
function fromSides(S) { return S.map((s, i) => { const q = S[(i + S.length - 1) % S.length]; return s.k === 'v' ? [q.p, s.p] : [s.p, q.p] }) } // corner before side i
const sideLen = (S, i) => { const n = S.length; return Math.abs(S[(i + 1) % n].p - S[(i + n - 1) % n].p) };
function dropJogs(S, min) {
  S = S.map(s => ({ ...s }));
  while (S.length > 4) {
    let bi = -1, bl = min; for (let i = 0; i < S.length; i++) { const l = sideLen(S, i); if (l < bl) { bl = l; bi = i } } if (bi < 0) break;
    const n = S.length, a = (bi + n - 1) % n, b = (bi + 1) % n, la = sideLen(S, a), lb = sideLen(S, b), t = la + lb; // the two sides next to a short jog become one, in the middle by length
    S[a].p = t > 0 ? (S[a].p * la + S[b].p * lb) / t : S[a].p; const drop = [bi, b].sort((p, q) => q - p); drop.forEach(i => S.splice(i, 1));
  }
  return S;
}
// Points rarely land right on the edge, so the last one in each stretch sits a little inside. How far depends on how dense the points are.
function fitSides(S, M, dens, shift) {
  const n = S.length, P = fromSides(S), ccw = areaOf(P) > 0 ? 1 : -1, w = 1, out = S.map(s => ({ ...s, seen: 0, bins: 0 }));
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n], len = Math.hypot(b[0] - a[0], b[1] - a[1]), k = S[i].k; if (len < 1.6) { out[i].short = true; continue }
    const dir = k === 'v' ? Math.sign(b[0] - a[0]) : Math.sign(b[1] - a[1]), sgn = k === 'v' ? -dir * ccw : dir * ccw; // outward
    const lo = Math.min(k === 'v' ? a[0] : a[1], k === 'v' ? b[0] : b[1]) + 0.3, hi = lo + len - 0.6, nb = Math.max(1, Math.round((hi - lo) / w)), bw = (hi - lo) / nb, mx = new Array(nb).fill(-Infinity);
    for (let j = 0; j < M.u.length; j++) { const t = k === 'v' ? M.u[j] : M.v[j], q = (k === 'v' ? M.v[j] : M.u[j]) * sgn, e = S[i].p * sgn; if (t < lo || t >= hi || q < e - 1.3 || q > e + 0.9) continue; const z = Math.floor((t - lo) / bw); if (q > mx[z]) mx[z] = q }
    const ok = mx.filter(isFinite).sort((p, q) => p - q); out[i].bins = nb; out[i].seen = ok.length; if (ok.length < Math.max(1, nb * 0.4)) continue;
    const cut = Math.floor(ok.length * 0.15), use = ok.slice(cut, ok.length - cut || undefined), avg = use.reduce((t, q) => t + q, 0) / use.length; out[i].rough = Math.sqrt(use.reduce((t, q) => t + (q - avg) * (q - avg), 0) / use.length);
    const to = avg + 1 / (dens * bw) + shift; out[i].p = sgn * Math.max(S[i].p * sgn - 0.9, Math.min(S[i].p * sgn + 0.9, to)); out[i].fit = true;
  }
  return out;
}

const DEF = { over: 0.381, jog: 1.2, shift: 0, close: 0.8 }; // over: walls 1.25 ft inside the roof edge, the same start as the Estimator
function measure(P, opt) {
  const o = Object.assign({}, DEF, opt || {}), { x, y, z, rn } = P, n = x.length; if (n < 200) return { err: 'few', n };
  const g = groundLevel(P), rp = roofPoints(P, g), { h, up, pl, on } = rp, C = clusters(on, x, y, 1.5); if (!C.length) return { err: 'noroof', n, h, up };
  // lot: the property line around the pin. It only says which roof is this house; the sizes stay lidar's.
  const lot = !o.pick && o.lot && o.lot.length >= 3 ? o.lot : null, inLot = i => inPoly(x[i], y[i], lot);
  // The building under the pin. If the pin is beside it, a big roof wins over a closer shed.
  const px = o.pick ? o.pick[0] : 0, py = o.pick ? o.pick[1] : 0; let best = null;
  for (const c of C) { let d = Infinity; for (const i of c) d = Math.min(d, Math.hypot(x[i] - px, y[i] - py)); const v = d <= 1.5 ? d - 100 : o.pick ? d : d - Math.min(1, c.length / 500) * 8 - (lot && c.filter(inLot).length > c.length / 2 ? 50 : 0); if (!best || v < best.v) best = { c, d, v } }
  if (best.d > (o.pick ? 6 : 30)) return { err: 'noroof', n, h, up };
  // Attached homes read as one roof. When a good part of it lies past the property line, keep this lot's part.
  let split = false; if (lot) { const out = inset(lot, areaOf(lot) > 0 ? -1.2 : -1.2), past = best.c.filter(i => !inPoly(x[i], y[i], out)).length, own = best.c.filter(inLot); if (past > best.c.length * 0.12 && own.length >= 60) { best = Object.assign({}, best, { c: own }); split = true } }
  const mem = new Set(best.c);
  const pts = [...mem], cell = 0.25, M0 = makeMask(pts, x, y, 0, cell, o.close), C0 = contour(M0); if (C0.length < 4) return { err: 'noroof', n, h, up };
  const tryAt = t => { // sides at one turn of the building, and how ragged the points are along them
    const M = makeMask(pts, x, y, t, cell, o.close), K = contour(M), maskA = M.m.reduce((q, v) => q + v, 0) * cell * cell; if (K.length < 4) return null;
    const hit = pts.filter((i, k) => M.m[Math.floor((M.v[k] - M.v0) / cell) * M.w + Math.floor((M.u[k] - M.u0) / cell)]).length, dens = hit / Math.max(1, maskA);
    const first = fitSides(dropJogs(toSides(K.map(p => [M.u0 + p[0] * cell, M.v0 + p[1] * cell])), o.jog), M, dens, o.shift), sides = fitSides(dropJogs(first, o.jog), M, dens, o.shift);
    let a = 0, b = 0; sides.forEach((q, i) => { const l = sideLen(sides, i); b += l; a += l * (q.rough === undefined ? 0.5 : q.rough) }); return { t, M, K, maskA, dens, sides, bad: a / b + sides.length * 0.012 };
  };
  const by = headingBySlope(best.c, pl); let B = null; const go = t => { const q = tryAt(t); if (q && (!B || q.bad < B.bad)) B = q };
  if (by !== null) go(by); else { const t0 = headingOf(dp(C0, 0.7 / cell)); for (let d = -6; d <= 6; d += 1.5) go(t0 + d * RAD); if (B) { const t1 = B.t; [-1, -0.5, 0.5, 1].forEach(d => go(t1 + d * RAD)) } }
  if (!B) return { err: 'noroof', n, h, up };
  const { M, K, maskA, dens, sides } = B, th = B.t; let Q = fromSides(sides);
  // how well straight, square sides describe this roof
  const Qi = inset(Q, 0.7), Qo = inset(Q, -0.5); let miss = 0; for (let b = 0; b < M.h; b++) for (let a = 0; a < M.w; a++) { const X = M.u0 + (a + 0.5) * cell, Y = M.v0 + (b + 0.5) * cell, on = M.m[b * M.w + a]; if (on ? !inPoly(X, Y, Qo) : inPoly(X, Y, Qi)) miss++ } miss = miss * cell * cell / Math.max(1, maskA);
  let angled = false; if (miss > 0.07) { const D = dp(K.map(p => [M.u0 + p[0] * cell, M.v0 + p[1] * cell]), 0.8); if (D.length >= 4) { Q = inset(D, -0.5 / (dens * 1)); angled = true } }
  const back = p => [p[0] * M.c - p[1] * M.s, p[0] * M.s + p[1] * M.c], roof = Q.map(back), wall = inset(Q, o.over).map(back), A = Math.abs(areaOf(roof));
  // heights: the low edge of the roof along each side, and the top
  const Uh = hash(pts, x, y, 1), ev = []; for (let i = 0; i < roof.length; i++) { const a = roof[i], b = roof[(i + 1) % roof.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), hs = []; if (l < 2) continue; for (let t = 0.5; t < l; t += 0.5) near(Uh, a[0] + (b[0] - a[0]) * t / l, a[1] + (b[1] - a[1]) * t / l, 0.6, j => hs.push(h[j])); if (hs.length > 3) ev.push({ h: pctl(hs, 0.25), l }) }
  ev.sort((a, b) => a.h - b.h); let half = ev.reduce((t, e) => t + e.l, 0) / 2, eave = NaN; for (const e of ev) { half -= e.l; if (half <= 0) { eave = e.h; break } }
  const slopes = [], fac = []; for (const i of best.c) if (pl[i].rms < 0.08) { const t = Math.hypot(pl[i].a, pl[i].b); slopes.push(t); fac.push(Math.sqrt(1 + t * t)) }
  // trees: raised points that aren't anyone's roof, close to the outline
  const roofs = new Set(on), rough = up.filter(i => !mem.has(i) && !roofs.has(i)), T = hash(rough, x, y, 1); let hid = 0, tot = 0;
  for (let i = 0; i < roof.length; i++) { const a = roof[i], b = roof[(i + 1) % roof.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let t = 0.5; t < l; t++) { const X = a[0] + (b[0] - a[0]) * t / l, Y = a[1] + (b[1] - a[1]) * t / l; let k = 0, r = 0; near(T, X, Y, 1, () => k++); near(Uh, X, Y, 1.2, () => r++); tot++; if (k > r || !r && !split) hid++ } }
  const reach = o.reach || Infinity, cut = roof.some(p => Math.max(Math.abs(p[0]), Math.abs(p[1])) > reach - 1), under = inPoly(px, py, roof);
  const f = sides.filter(s => s.fit && s.rough !== undefined), hidden = tot ? hid / tot : 0;
  const lf = perim(roof), wlf = perim(wall), e1 = 1 / (dens || 1) * 0.35 + 0.1, band = Math.max(3, Math.min(30, (8 * e1 / lf + (angled ? 0.05 : 0) + hidden * 0.15 + miss * 0.5) * 100));
  const why = [], limits = []; let score = 100 - 2 * band; const cap = (v, t) => { if (score > v) score = v; why.push(t); limits.push([v, t]) };
  if (cut) cap(30, 'The building runs past the area that was read.'); if (A < 45) cap(40, 'This roof is small. It may be a garage or shed: tap the house on the picture.'); if (A > 700) cap(50, 'This is a big roof. It may be more than one home.');
  if (hidden > 0.3) cap(45, 'Trees hide ' + Math.round(hidden * 100) + '% of the roof edge.'); else if (hidden > 0.12) cap(65, 'Trees hide ' + Math.round(hidden * 100) + '% of the roof edge.');
  if (split) cap(60, 'Attached home: the roof was cut at the property line, which can be a few feet off.'); if (dens < 1.5) cap(45, 'Few lidar points hit this roof.'); if (angled) cap(60, 'Some sides are not square to each other, so corners are less exact.'); if (!under && !o.pick) cap(55, 'The address pin is ' + Math.round(best.d * 3.28084) + ' ft from this roof. Check it is the right house.');
  const own = limits.slice(); cap(70, 'Walls are set 1.25 ft inside the roof edge. Tape one wall.');
  return { ok: true, n, h, up, pts, roof, wall, th, dens, roofLF: lf, roofSF: A, wallLF: wlf, wallSF: Math.abs(areaOf(wall)), eave, peak: pctl(pts.map(i => h[i]), 0.99), slope: med(slopes), sloped: A * (fac.length ? fac.reduce((t, v) => t + v, 0) / fac.length : 1), miss, hidden, angled, under, split, limits: own, band, score: Math.max(0, Math.round(score)), why, edgeRough: f.length ? med(f.map(s => s.rough)) : NaN, others: C.length - 1 };
}
const API = { merc, unmerc, ground, nodeBox, nodesOver, measure, perim, areaOf, inset, inPoly, DEF, _: { dropJogs, toSides, fromSides, contour, dp, headingOf } };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.LidarCore = API;
})(typeof self !== 'undefined' ? self : this);
