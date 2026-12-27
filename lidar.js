// Roof measurement from public lidar survey points alone. Pure functions, no page and no network, so node can test them.
// Points are [x, y, z, ground, first, last]: metres east and north of the house pin, height in metres, 1 when the survey marked it ground,
// and whether it was the pulse's first and last echo.
(root => {
const ROOF_MIN = 2.2;   // m above the yard: lower than any eave, higher than cars and fences
const med = a => { const b = a.slice().sort((x, y) => x - y), k = b.length >> 1; return b.length ? b.length % 2 ? b[k] : (b[k - 1] + b[k]) / 2 : NaN };
const cross = (a, b) => a[0] * b[1] - b[0] * a[1];
const perim = P => P.reduce((t, p, i) => { const q = P[(i + 1) % P.length]; return t + Math.hypot(q[0] - p[0], q[1] - p[1]) }, 0);
const area = P => Math.abs(P.reduce((t, p, i) => t + cross(p, P[(i + 1) % P.length]), 0) / 2);
const inPoly = (p, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > p[1]) !== (P[j][1] > p[1]) && p[0] < (P[j][0] - P[i][0]) * (p[1] - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c };
const segDist = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy) };

// squares of side c over the points, for "what is near here"
function bins(P, c) {
  const m = new Map(); P.forEach((p, i) => { const k = Math.floor(p[0] / c) * 4096 + Math.floor(p[1] / c); const a = m.get(k); if (a) a.push(i); else m.set(k, [i]) });
  return (x, y, r, f) => { const X0 = Math.floor((x - r) / c), X1 = Math.floor((x + r) / c), Y0 = Math.floor((y - r) / c), Y1 = Math.floor((y + r) / c); for (let X = X0; X <= X1; X++) for (let Y = Y0; Y <= Y1; Y++) { const a = m.get(X * 4096 + Y); if (a) for (const i of a) { const d = Math.hypot(P[i][0] - x, P[i][1] - y); if (d <= r) f(i, d) } } };
}
// Yard height anywhere: the ground points around it, nearer ones counting more, so a sloped lot is followed under the house.
function yard(P) {
  const G = P.filter(p => p[3]), c = 3, cell = new Map(); G.forEach(p => { const k = Math.floor(p[0] / c) + ',' + Math.floor(p[1] / c); (cell.get(k) || cell.set(k, []).get(k)).push(p) });
  const C = [...cell.values()].filter(a => a.length > 1).map(a => [a.reduce((t, p) => t + p[0], 0) / a.length, a.reduce((t, p) => t + p[1], 0) / a.length, med(a.map(p => p[2]))]); if (C.length < 12) return null;
  const memo = new Map(); return (x, y) => { const k = Math.round(x) * 4096 + Math.round(y); let v = memo.get(k); if (v != null) return v; let s = 0, w = 0; for (const q of C) { const d = 1 / (((q[0] - x) ** 2 + (q[1] - y) ** 2) ** 1.5 + 1); s += d * q[2]; w += d } memo.set(k, v = s / w); return v };
}
// Best plane through points near p; rms = how far they stray from it. Roofs are flat to a few centimetres, tree crowns are not.
function plane(Q) {
  const n = Q.length; let mx = 0, my = 0, mz = 0; for (const q of Q) { mx += q[0]; my += q[1]; mz += q[2] } mx /= n; my /= n; mz /= n;
  let a = 0, b = 0, c = 0, d = 0, e = 0; for (const q of Q) { const x = q[0] - mx, y = q[1] - my, z = q[2] - mz; a += x * x; b += x * y; c += y * y; d += x * z; e += y * z }
  const D = a * c - b * b; if (D < 1e-3 * n * n * .01) return null; const u = (d * c - e * b) / D, v = (e * a - d * b) / D; let s = 0; for (const q of Q) s += (q[2] - mz - u * (q[0] - mx) - v * (q[1] - my)) ** 2;
  return { u, v, z: (x, y) => mz + u * (x - mx) + v * (y - my), rms: Math.sqrt(s / n) };
}
// ---- which points are roof ----
// Roof is smooth and solid: single echoes on a plane, ROOF_MIN or more above the yard. Tree crowns scatter and send back several echoes per pulse.
// Pulses that clip the roof's edge send back two; they count as roof too, because they straddle the edge evenly and so place it.
function roofPoints(P, yd, gap) {
  const H = P.filter(p => !p[3]).map(p => [p[0], p[1], p[2], p[2] - yd(p[0], p[1]), p[4], p[5]]).filter(p => p[3] > ROOF_MIN), near = bins(H, 2), r = gap * 1.25, one = p => p[4] && p[5];
  // the plane through p and two neighbors that most neighbors lie on; at a ridge or next to a lower roof that is the plane p itself is part of
  const seeds = H.map(p => { if (!p[5]) return null; const Q = []; let clean = 0, all = 0; near(p[0], p[1], r, j => { const q = H[j]; if (q[5]) Q.push(q); if (q[2] > p[2] - 1.5) { all++; if (one(q)) clean++ } }); const n = Q.length; if (n < 5 || clean < all * .6) return null; let top = 0, fit = null;
    for (let k = 0; k < 30; k++) { const a = Q[k * 7 % n], b = Q[(k * 11 + 3) % n], x1 = a[0] - p[0], y1 = a[1] - p[1], x2 = b[0] - p[0], y2 = b[1] - p[1], D = x1 * y2 - x2 * y1; if (Math.abs(D) < .25) continue;
      const u = ((a[2] - p[2]) * y2 - (b[2] - p[2]) * y1) / D, v = ((b[2] - p[2]) * x1 - (a[2] - p[2]) * x2) / D; if (u * u + v * v > 3.2) continue; let c = 0; for (const q of Q) if (Math.abs(q[2] - p[2] - u * (q[0] - p[0]) - v * (q[1] - p[1])) < .1) c++; if (c > top) { top = c; fit = { u, v } } }
    if (top < Math.max(5, n * .4)) return null; const f = plane(Q.filter(q => Math.abs(q[2] - p[2] - fit.u * (q[0] - p[0]) - fit.v * (q[1] - p[1])) < .1)); return f && Math.abs(f.z(p[0], p[1]) - p[2]) < .12 ? f : null });
  const on = H.map((p, i) => { if (seeds[i]) return 1; let n = 0, fit = 0, many = 0, all = 0; near(p[0], p[1], r * 1.15, j => { const q = H[j]; if (Math.abs(q[2] - p[2]) < 1.5) { all++; if (!one(q)) many++ } if (seeds[j]) { if (Math.abs(q[2] - p[2]) < r * .8) n++; if (Math.abs(seeds[j].z(p[0], p[1]) - p[2]) < .2) fit++ } }); return fit >= 2 || one(p) && n >= 2 && many < all * .4 ? 2 : 0 });
  return H.map((p, i) => ({ x: p[0], y: p[1], z: p[2], h: p[3], first: p[4], last: p[5], f: seeds[i] })).filter((_, i) => on[i]);
}
// Pieces of roof: points within gap of each other belong together, whatever their heights (a garage roof against a taller wall is one building from above),
// unless the survey saw the ground between them. low: points that came back from the ground.
function pieces(R, gap, low) {
  const near = bins(R.map(p => [p.x, p.y]), gap), gr = bins(low, 1), id = new Int32Array(R.length).fill(-1), out = [];
  const open = (a, b) => { let n = 0; gr((a.x + b.x) / 2, (a.y + b.y) / 2, .45, () => { n++ }); return n > 0 };
  R.forEach((_, s) => { if (id[s] >= 0) return; const st = [s], a = []; id[s] = out.length; while (st.length) { const i = st.pop(); a.push(R[i]); near(R[i].x, R[i].y, gap, (j, d) => { if (id[j] < 0 && (d < .7 || !open(R[i], R[j]))) { id[j] = out.length; st.push(j) } }) } out.push(a) });
  return out;
}
// A deck is dead level and lower than any eave next to a taller roof. Decks aren't roof, so they're left out (and the page says so).
const isDeck = p => p.f && p.h < 3.3 && Math.hypot(p.f.u, p.f.v) < .05;
// Points -> filled shape on a grid turned by th: every spot within rho of a point, then pulled back in by rho, so gaps between scan lines close and the edge stays put.
function shape(R, th, px, rho) {
  const c = Math.cos(th), s = Math.sin(th), U = R.map(p => p.x * c + p.y * s), V = R.map(p => p.y * c - p.x * s), m = rho + 4 * px, u0 = Math.min(...U) - m, v0 = Math.min(...V) - m, W = Math.ceil((Math.max(...U) + m - u0) / px), H = Math.ceil((Math.max(...V) + m - v0) / px);
  const k = Math.round(rho / px), D = []; for (let y = -k; y <= k; y++) for (let x = -k; x <= k; x++) if (x * x + y * y <= k * k) D.push([x, y]);
  const a = new Uint8Array(W * H), b = new Uint8Array(W * H).fill(1); R.forEach((_, i) => { const X = Math.floor((U[i] - u0) / px), Y = Math.floor((V[i] - v0) / px); for (const [x, y] of D) a[(Y + y) * W + X + x] = 1 });
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) { const i = Y * W + X; if (!a[i]) { b[i] = 0; if (a[i - 1] || a[i + 1] || a[i - W] || a[i + W]) for (const [x, y] of D) { const A = X + x, B = Y + y; if (A >= 0 && B >= 0 && A < W && B < H) b[B * W + A] = 0 } } }
  return { m: b, W, H, u0, v0, px };
}
const disc = r => { const D = []; for (let y = -Math.ceil(r); y <= r; y++) for (let x = -Math.ceil(r); x <= r; x++) if (x * x + y * y <= r * r) D.push([x, y]); return D };
function open(g, r) { // drop bits narrower than 2r: too small for the survey's point spacing to be sure of
  const { m, W, H } = g, D = disc(r / g.px), a = new Uint8Array(W * H), b = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) if (m[i]) a[i] = 1;
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) { const i = Y * W + X; if (!m[i] && (m[i - 1] || m[i + 1] || m[i - W] || m[i + W])) for (const [x, y] of D) { const A = X + x, B = Y + y; if (A >= 0 && B >= 0 && A < W && B < H) a[B * W + A] = 0 } }
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) { const i = Y * W + X; if (a[i]) { b[i] = 1; if (!(a[i - 1] && a[i + 1] && a[i - W] && a[i + W])) for (const [x, y] of D) { const A = X + x, B = Y + y; if (A >= 0 && B >= 0 && A < W && B < H) b[B * W + A] = 1 } } } return Object.assign({}, g, { m: b });
}
function biggest(g) { // the largest joined part, with its holes filled
  const { m, W, H } = g, seen = new Uint8Array(W * H); let best = [];
  for (let s = 0; s < W * H; s++) if (m[s] && !seen[s]) { const st = [s], a = []; seen[s] = 1; while (st.length) { const i = st.pop(); a.push(i); for (const j of [i - 1, i + 1, i - W, i + W]) if (m[j] && !seen[j]) { seen[j] = 1; st.push(j) } } if (a.length > best.length) best = a }
  const o = new Uint8Array(W * H), out = new Uint8Array(W * H); best.forEach(i => { o[i] = 1 }); const st = [0]; out[0] = 1; while (st.length) { const i = st.pop(), x = i % W; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < W * H && !o[j] && !out[j]) { out[j] = 1; st.push(j) } }
  return Object.assign({}, g, { m: out.map(v => v ? 0 : 1) });
}
// Sides shorter than jog go, and the two beside each become one.
function tidy(L, jog) {
  while (L.length > 4) { const n = L.length, len = i => L[(i + 1) % n].at - L[(i - 1 + n) % n].at; let k = -1, b = jog; L.forEach((_, i) => { const v = Math.abs(len(i)); if (v < b) { b = v; k = i } }); if (k < 0) break;
    const a = (k - 1 + n) % n, c = (k + 1) % n, la = len(a), lc = len(c), wa = Math.abs(la), wc = Math.abs(lc);
    L[a] = { flat: L[a].flat, at: la * lc < 0 ? (wa > wc ? L[a].at : L[c].at) : (L[a].at * wa + L[c].at * wc) / (wa + wc || 1) }; L = L.filter((_, i) => i !== k && i !== c) }
  return L;
}
// Grid shape -> sides, each on a line of the grid; jogs shorter than jog are smoothed away.
function sides(g, jog) {
  const { m, W, H, px } = g, at = (x, y) => x >= 0 && y >= 0 && x < W && y < H && m[y * W + x], DX = [1, 0, -1, 0], DY = [0, 1, 0, -1]; let s = m.indexOf(1); if (s < 0) return [];
  const right = (x, y, d) => d === 0 ? at(x, y) : d === 1 ? at(x - 1, y) : d === 2 ? at(x - 1, y - 1) : at(x, y - 1), left = (x, y, d) => d === 0 ? at(x, y - 1) : d === 1 ? at(x, y) : d === 2 ? at(x - 1, y) : at(x - 1, y - 1);
  const x0 = s % W, y0 = Math.floor(s / W), C = []; let x = x0, y = y0, d = 0, guard = 0, was = 3;
  do { if (d !== was) C.push([x, y]); was = d; x += DX[d]; y += DY[d]; for (const t of [3, 0, 1, 2]) { const e = (d + t) % 4; if (right(x, y, e) && !left(x, y, e)) { d = e; break } } } while (!(x === x0 && y === y0) && ++guard < 4 * W * H);
  let L = C.map((p, i) => { const flat = C[(i + 1) % C.length][1] === p[1]; return { flat, at: (flat ? p[1] : p[0]) * px + (flat ? g.v0 : g.u0) } });
  return tidy(L, jog);
}
const corners = L => L.map((x, i) => { const y = L[(i - 1 + L.length) % L.length]; return x.flat ? [y.at, x.at] : [x.at, y.at] });
// Put each side where it best parts the roof from what is not roof. Pulses that hit both count on both sides, so the line runs through the middle of them.
function settle(L, A) { // A: [u, v, roof, other] pulses near the house in the turned frame
  const n = L.length, P = corners(L), cc = P.reduce((t, p, i) => t + cross(p, P[(i + 1) % n]), 0) > 0;
  return L.map((s, i) => { const a = P[i], b = P[(i + 1) % n], k = s.flat ? 0 : 1, lo = Math.min(a[k], b[k]) + .25, hi = Math.max(a[k], b[k]) - .25, dir = b[k] - a[k] > 0, out = (s.flat ? (dir ? -1 : 1) : (dir ? 1 : -1)) * (cc ? 1 : -1);
    if (hi - lo < .8) return s; const Ro = [], Ot = []; for (const q of A) { if (q[k] < lo || q[k] > hi) continue; const d = (q[1 - k] - s.at) * out; if (d < -1.6 || d > 1.6) continue; if (q[2]) Ro.push(d); if (q[3]) Ot.push(d) }
    if (Ro.length < 4) return Object.assign({ thin: 1 }, s); let best = 1e9, f = 0, t = 0; for (let v = -1; v <= 1.001; v += .05) { let c = 0; for (const d of Ro) if (d > v) c += Math.min(d - v, .7); for (const d of Ot) if (d < v) c += Math.min(v - d, .7); if (c < best - 1e-6) { best = c; f = t = v } else if (c < best + 1e-6) t = v }
    return Object.assign({}, s, { at: s.at + out * Math.min((f + t) / 2, f + .3), miss: best / (hi - lo), seen: Ot.length }) });
}
// Which ways the walls may run: the direction most of the roof's rim follows, and the turn of the tightest box around it.
function turns(R, rho) {
  const g = biggest(shape(R, 0, .25, rho)), { m, W, H } = g, C = sides(g, 0).length ? rim(g) : []; let sx = 0, sy = 0; const n = C.length, k = 14; // 14 steps of .25 m: a 3.5 m stretch of rim
  for (let i = 0; i < n; i++) { const a = C[i], b = C[(i + k) % n], t = Math.atan2(b[1] - a[1], b[0] - a[0]) * 4, l = Math.hypot(b[0] - a[0], b[1] - a[1]) ** 4; sx += l * Math.cos(t); sy += l * Math.sin(t) }
  const size = d => { const c = Math.cos(d), s = Math.sin(d); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const p of R) { const u = p.x * c + p.y * s, v = p.y * c - p.x * s; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v } return (u1 - u0) * (v1 - v0) };
  let b = 0, bs = 1e9; for (let d = -45; d < 45; d += 1.5) { const v = size(d * Math.PI / 180); if (v < bs) { bs = v; b = d } } return [Math.atan2(sy, sx) / 4, b * Math.PI / 180];
}
function rim({ m, W, H }) { const at = (x, y) => x >= 0 && y >= 0 && x < W && y < H && m[y * W + x], DX = [1, 0, -1, 0], DY = [0, 1, 0, -1], s = m.indexOf(1), x0 = s % W, y0 = Math.floor(s / W), C = []; let x = x0, y = y0, d = 0, guard = 0;
  const right = (x, y, d) => d === 0 ? at(x, y) : d === 1 ? at(x - 1, y) : d === 2 ? at(x - 1, y - 1) : at(x, y - 1), left = (x, y, d) => d === 0 ? at(x, y - 1) : d === 1 ? at(x, y) : d === 2 ? at(x - 1, y) : at(x - 1, y - 1);
  do { C.push([x, y]); x += DX[d]; y += DY[d]; for (const t of [3, 0, 1, 2]) { const e = (d + t) % 4; if (right(x, y, e) && !left(x, y, e)) { d = e; break } } } while (!(x === x0 && y === y0) && ++guard < 4 * W * H); return C }
// How wide the survey's gaps get: the empty circle around a spot is this wide or less for 97 spots in 100.
function holes(P, x0, y0, x1, y1) { const near = bins(P, 1), D = []; for (let y = y0 + 3; y < y1 - 3; y += 1.7) for (let x = x0 + 3; x < x1 - 3; x += 1.7) { let b = 1.5; near(x, y, 1.5, (i, d) => { if (d < b) b = d }); D.push(b) } D.sort((a, b) => a - b); return Math.max(.8, Math.min(2.4, 2 * (D[Math.floor(D.length * .97)] || 1))) }
// ---- the whole measurement ----
// at: where the address is ([0, 0] is the pin). hint: Google's outline of the building, only to say which roof is meant and whether a neighbor is attached.
function measure(P, o = {}) {
  const at = o.at || [0, 0], hint = o.hint, bad = why => ({ ok: false, why }); const hc = hint ? [0, 1].map(k => (Math.min(...hint.map(p => p[k])) + Math.max(...hint.map(p => p[k]))) / 2) : at, reach = Math.min(50, Math.max(28, hint ? Math.max(...hint.map(p => Math.hypot(p[0] - hc[0], p[1] - hc[1]))) + 13 : 0));
  P = P.filter(p => Math.abs(p[0] - hc[0]) < reach && Math.abs(p[1] - hc[1]) < reach);
  const firsts = P.filter(p => p[4]).length, yd = yard(P); if (!firsts) return bad('no lidar survey covers this spot'); if (!yd) return bad('the survey shows too little ground here to tell the roof from the yard');
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of P) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]) }
  const dens = firsts / Math.max(1, (x1 - x0) * (y1 - y0)), gap = Math.max(1.1, Math.min(1.7, 2.6 / Math.sqrt(dens))), hole = holes(P, x0, y0, x1, y1); // gap: m between neighboring points of one roof; hole: m between scan lines
  const link = Math.max(1, hole + .15), rho = Math.max(.75, hole * .5 + .2), R0 = roofPoints(P, yd, gap), tall = med(R0.map(p => p.h)) > 4.5, deckNear = bins(R0.filter(isDeck).map(p => [p.x, p.y]), 1.2), R = R0.filter(p => { if (!tall || p.h > 3.3) return true; let n = 0; deckNear(p.x, p.y, 1.2, () => { n++ }); return n < 3 }), low = P.filter(p => p[5] && p[2] - yd(p[0], p[1]) < 1.5);
  const all = pieces(R, link, low).filter(a => a.length >= 20); if (!all.length) return bad('no clear roof in the survey here');
  const far = a => hint ? -a.filter(p => inPoly([p.x, p.y], hint)).length : Math.min(...a.map(p => Math.hypot(p.x - at[0], p.y - at[1]))); all.sort((a, b) => far(a) - far(b)); const mine = all[0];
  if (hint ? far(mine) > -12 : far(mine) > 15) return bad('no clear roof in the survey at this address');
  const isRoof = new Map(R.map(p => [p.x + ',' + p.y + ',' + p.z, p])), A = []; for (const p of P) { const r = isRoof.get(p[0] + ',' + p[1] + ',' + p[2]), low = p[2] - yd(p[0], p[1]) < ROOF_MIN; A.push([p[0], p[1], r ? 1 : 0, r ? (r.first && r.last ? 0 : 1) : low && p[5] ? 1 : 0]) }
  const tryAt = th => { const c = Math.cos(th), s = Math.sin(th), T = A.map(q => [q[0] * c + q[1] * s, q[1] * c - q[0] * s, q[2], q[3]]); let L = sides(biggest(open(biggest(shape(mine, th, .2, rho)), .7)), o.jog || .9); if (L.length < 4) return null;
    const jog = o.jog || .9; L = tidy(settle(tidy(settle(L, T), jog), T), jog * .8); const Q = corners(L); let miss = 0; for (const q of T) { if (q[2] && q[3]) continue; const i = inPoly(q, Q); if (q[2] ? !i && Q.some((a, k) => segDist(q, a, Q[(k + 1) % Q.length]) < 2.5) : i && q[3]) miss++ }
    return { th, L, Q, miss: miss / dens, cost: miss / dens + L.length * .8, poly: Q.map(q => [q[0] * c - q[1] * s, q[0] * s + q[1] * c]) } };
  const D = Math.PI / 180; let best = null; const go = th => { const t = tryAt(th); if (t && (!best || t.cost < best.cost - 1e-9)) best = t }; turns(mine, rho).forEach(go); for (const d of [4, 2, 1]) { if (!best) break; const b = best.th; go(b - d * D); go(b + d * D) } if (!best) return bad('the roof edge is too broken up in the survey');
  return Object.assign({ ok: true, poly: best.poly, th: best.th, sides: best.L, miss: best.miss, dens, hole }, doubts({ poly: best.poly, P, R, R0, mine, yd, hint, dens, box: [x0, y0, x1, y1] }));
}
// What could make this roof edge wrong, in numbers the page can explain.
function doubts({ poly, P, R, R0, mine, yd, hint, dens, box }) {
  const n = poly.length, S = [], cc = Math.sign(poly.reduce((t, p, i) => t + cross(p, poly[(i + 1) % n]), 0)), ours = new Set(R.map(p => p.x + ',' + p.y + ',' + p.z)), eave = med(mine.map(p => p.h));
  poly.forEach((a, i) => { const b = poly[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(l / .5)); for (let j = 0; j < k; j++) { const t = (j + .5) / k; S.push([a[0] + (b[0] - a[0]) * t + (b[1] - a[1]) / l * cc * .7, a[1] + (b[1] - a[1]) * t - (b[0] - a[0]) / l * cc * .7]) } }); // spots .7 m outside the edge
  const tree = bins(P.filter(p => p[2] - yd(p[0], p[1]) > Math.max(2.5, eave * .5) && !ours.has(p[0] + ',' + p[1] + ',' + p[2])), 1.1), any = bins(P, 1.5); let veg = 0, blank = 0;
  for (const [x, y] of S) { let c = 0, e = 0; tree(x, y, 1.1, () => { c++ }); any(x, y, 1.5, () => { e++ }); if (c >= 3) veg++; if (!e || x < box[0] + 1.5 || y < box[1] + 1.5 || x > box[2] - 1.5 || y > box[3] - 1.5) blank++ }
  const deck = R0.filter(p => !ours.has(p.x + ',' + p.y + ',' + p.z) && !inPoly([p.x, p.y], poly) && poly.some((a, i) => segDist([p.x, p.y], a, poly[(i + 1) % n]) < 4)).length / dens, f = mine.filter(p => p.f), sl = f.map(p => Math.hypot(p.f.u, p.f.v));
  let own = 1, seen = 1; if (hint) { const near = p => inPoly(p, hint) || hint.some((a, i) => segDist(p, a, hint[(i + 1) % hint.length]) < 2.5); own = mine.filter(p => near([p.x, p.y])).length / mine.length; let c = 0, k = 0; const X = hint.map(p => p[0]), Y = hint.map(p => p[1]); for (let x = Math.min(...X); x < Math.max(...X); x += .7) for (let y = Math.min(...Y); y < Math.max(...Y); y += .7) if (inPoly([x, y], hint)) { k++; if (inPoly([x, y], poly)) c++ } seen = k ? c / k : 1 }
  return { veg: veg / S.length, cut: blank / S.length, deck, own, seen, eave, pitch: sl.length ? Math.atan(sl.reduce((t, v) => t + v, 0) / sl.length) * 180 / Math.PI : 0, slope: sl.length ? sl.reduce((t, v) => t + Math.sqrt(1 + v * v), 0) / sl.length : 1 };
}
// Reasons not to give a number at all. Strictly lidar: where it can't show this house's roof, the house is measured by hand, never from another source.
const SQFT = 10.7639;
function refuse(r, hint) {
  const a = area(r.poly), sf = Math.round(a * SQFT / 10) * 10;
  if (r.cut >= .02) return 'the roof runs past the part of the survey that was read, so this is a very large or attached building';
  if (hint && r.own < .85) return 'the roof runs on into a neighbor\'s, and lidar can\'t see the wall between them';
  if (a < 45) return 'the survey only shows a small roof here (about ' + sf.toLocaleString('en-US') + ' sq ft)';
  if (!hint && a > 370) return 'the roof is about ' + sf.toLocaleString('en-US') + ' sq ft, and nothing shows whether that is one house or several attached ones';
  if (hint && r.seen < .5) return 'the survey shows a roof on only ' + Math.round(r.seen * 100) + '% of the building at this address: it was built or changed after the flight, or trees hide it';
  if (r.veg > .75) return 'trees hide most of the roof edge';
  return '';
}

// ---- reading the public survey files ----
// USGS 3DEP point clouds on Amazon's open data (free, no key), stored so that a page can fetch just the squares around one house.
// Newest first. EPT squares ("d-x-y-z") halve in size at each depth d; the ones above depth 7 add almost nothing at house scale.
const BASE = 'https://usgs-lidar-public.s3.us-west-2.amazonaws.com/', TOP = 7, R0 = 6378137, RAD = Math.PI / 180;
const SURVEYS = [
  { id: 'nw17', dir: 'NJ_NW6Co_2017', name: 'USGS lidar, northwest New Jersey 2017-18', b: [-8384951, 4915123, 150382], ground: [2] },
  { id: 'ne14', dir: 'USGS_Lidar_Point_Cloud_NJ_SdL5_2014_LAS_2015', name: 'USGS lidar, northeast New Jersey 2014', b: [-8344569, 4877261, 155164], ground: [2, 18] } ];
// The surveys are on the NAD83 datum, about 1 m from the WGS84 of Google's pins and pictures. Same shift on 278 New Jersey houses, both surveys. m east, north.
const SHIFT = [-.3, 1];
const merc = (lat, lng) => [lng * RAD * R0, Math.log(Math.tan((90 + lat) * RAD / 2)) * R0];
const get = async (u, as) => { let r; try { r = await fetch(BASE + u) } catch (e) { throw new Error('Lidar survey: network error. Check your connection.') } if (r.status === 404 || r.status === 403) return null; if (!r.ok) throw new Error('Lidar survey failed (' + r.status + ')'); try { return await r[as]() } catch (e) { throw new Error('Lidar survey: network error. Check your connection.') } };
const HIER = new Map(), TILES = new Map(); // kept while the page is open; the last tiles too, because the next house is often on the same one
const once = (M, k, max, f) => { if (M.has(k)) { const v = M.get(k); M.delete(k); M.set(k, v); return v } const v = f(); M.set(k, v); v.catch(() => M.delete(k)); while (M.size > max) M.delete(M.keys().next().value); return v };
const hier = (s, k) => once(HIER, s.dir + k, 400, () => get(s.dir + '/ept-hierarchy/' + k + '.json', 'json'));
async function squares(s, x, y, r) { // the squares that hold points within r of x, y
  const [bx, by, size] = s.b, out = []; if (x < bx || y < by || x > bx + size || y > by + size) return out;
  const walk = async (d, X, Y, Z, H) => { const k = [d, X, Y, Z].join('-'), w = size / 2 ** d, x0 = bx + X * w, y0 = by + Y * w; if (H[k] == null || x0 > x + r || x0 + w < x - r || y0 > y + r || y0 + w < y - r) return; if (H[k] === -1) { H = await hier(s, k); if (!H || !(H[k] > 0)) return }
    if (d >= TOP) out.push(k); await Promise.all([0, 1, 2, 3, 4, 5, 6, 7].map(i => walk(d + 1, X * 2 + (i & 1), Y * 2 + (i >> 1 & 1), Z * 2 + (i >> 2), H))) };
  const H = await hier(s, '0-0-0-0'); if (!H) throw new Error('Lidar survey failed (no index)'); await walk(0, 0, 0, 0, H); return out;
}
let LZ = null; const laz = () => LZ || (LZ = root.MMLidar.decoder().catch(e => { LZ = null; throw e }));
// One square's points within r of x, y (map metres), as measure() wants them; k turns map metres into metres on the ground.
function readLaz(M, buf, s, x, y, r, k, out, days) {
  const u8 = new Uint8Array(buf), d = new DataView(buf), n = d.getUint32(107, true), len = d.getUint16(105, true), f = o => d.getFloat64(o, true), sx = f(131), sy = f(139), sz = f(147), ox = f(155), oy = f(163), oz = f(171);
  if (d.getUint32(0, true) !== 0x4653414c || (d.getUint8(104) & 63) > 5) throw new Error('Lidar survey failed (unexpected file)');
  const p = M._malloc(u8.length), q = M._malloc(len), z = new M.LASZip();
  try { M.HEAPU8.set(u8, p); z.open(p, u8.length); let v = new DataView(M.HEAPU8.buffer, q, len);
    for (let i = 0; i < n; i++) { z.getPoint(q); if (v.buffer !== M.HEAPU8.buffer) v = new DataView(M.HEAPU8.buffer, q, len); const X = v.getInt32(0, true) * sx + ox - x, Y = v.getInt32(4, true) * sy + oy - y; if (X > r || X < -r || Y > r || Y < -r) continue; const c = v.getUint8(15) & 31, e = v.getUint8(14); if (c === 7) continue;
      out.push([X / k, Y / k, v.getInt32(8, true) * sz + oz, s.ground.includes(c) ? 1 : 0, (e & 7) === 1 ? 1 : 0, (e & 7) === (e >> 3 & 7) ? 1 : 0]); if (len >= 28) days.push(v.getFloat64(20, true)) }
  } finally { z.delete(); M._free(p); M._free(q) }
}
// GPS seconds (less a billion, as survey files store them) -> the day of the flight
const day = t => t > 0 ? new Date(Date.UTC(1980, 0, 6) + (t + 1e9) * 1000).toISOString().slice(0, 10) : '';
async function points(s, lat, lng, r) {
  const [x, y] = merc(lat, lng), k = 1 / Math.cos(lat * RAD), keys = await squares(s, x, y, r * k), P = [], days = []; if (!keys.length) return { P, day: '' };
  const [M, ...B] = await Promise.all([laz()].concat(keys.map(q => once(TILES, s.dir + q, 24, () => get(s.dir + '/ept-data/' + q + '.laz', 'arrayBuffer'))))); B.forEach(b => { if (b) readLaz(M, b, s, x, y, r * k, k, P, days) });
  return { P, day: day(med(days.length > 4000 ? days.filter((_, i) => i % 11 === 0) : days)) };
}
// lat, lng: the house. hint: Google's outline of the building as [{lat, lng}], or null; it says which roof is meant and how far this building goes, never how big it is.
// -> { ok, poly: [{lat, lng}], survey, day, ... } or { ok: false, why, survey, day }
async function house(lat, lng, hint, jog) {
  const kx = R0 * RAD * Math.cos(lat * RAD), ky = R0 * RAD, h = hint && hint.map(p => [(p.lng - lng) * kx - SHIFT[0], (p.lat - lat) * ky - SHIFT[1]]), reach = h ? Math.min(50, Math.max(28, Math.max(...h.map(p => Math.max(Math.abs(p[0]), Math.abs(p[1])))) + 14)) : 30; let first = null;
  for (const s of SURVEYS) {
    const look = async m => { const { P, day } = await root.MMLidar.points(s, lat, lng, m); return P.filter(p => p[4]).length < m * m * 4 * .8 ? null : [measure(P, { at: [-SHIFT[0], -SHIFT[1]], hint: h, jog }), day] }; // under .8 pulses per sq m: the edge of a survey, or another one's
    let got = await look(reach); if (got && !h && got[0].ok && got[0].cut >= .02) got = await look(48) || got; if (!got) continue; // only a pin to go by: the house may reach further than the first look
    const [r, day] = got, why = r.ok ? refuse(r, h) : r.why, tag = { survey: s.name, sid: s.id, day }; if (why) { first = first || Object.assign({ ok: false, why }, tag); continue }
    return Object.assign(r, tag, { poly: r.poly.map(p => ({ lat: lat + (p[1] + SHIFT[1]) / ky, lng: lng + (p[0] + SHIFT[0]) / kx })) });
  }
  return first || { ok: false, why: 'no lidar survey this page can read covers this address', survey: '', day: '' };
}
function decoder() { // laz-perf unpacks the survey's compressed points; loaded the first time it's needed
  return new Promise((ok, bad) => { if (root.createLazPerf) return ok(root.createLazPerf); const e = document.createElement('script'); e.src = 'vendor/laz-perf-0.0.7.js'; e.onload = () => ok(root.createLazPerf); e.onerror = () => bad(new Error('Lidar reader: network error. Check your connection.')); document.head.appendChild(e) })
    .then(f => f({ locateFile: () => 'vendor/laz-perf-0.0.7.wasm' })).catch(e => { throw /network error/.test(e.message) ? e : new Error('Lidar reader: network error. Check your connection.') });
}
root.MMLidar = { perim, area, inPoly, measure, refuse, points, house, decoder, SURVEYS, SHIFT };
})(typeof window === 'undefined' ? globalThis : window);
