/* ink.js: paints a character design as brush ink on paper.
   Design space is 1000 x 1000 units, y down. A glyph is {strokes:[[[x,y],...],...]}.
   A design says which strokes to hide or reshape, and adds art (brush, line, shape, wash, dot, motif). */
(function (G) {
'use strict';
const TAU = Math.PI * 2, D2R = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const bump = (x, s) => Math.exp(-(x / s) * (x / s));
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const ang = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
function hash(n) { n |= 0; n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); n ^= n >>> 16; return (n & 0xffff) / 32768 - 1; }
function noise(x, sd) { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(hash(i * 7919 + sd * 104729), hash((i + 1) * 7919 + sd * 104729), u); }
function rng(seed) { let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

const INK = [22, 19, 17], RED = [194, 48, 30], GRAY = [96, 92, 88];
const PAPERS = { rice: '#f6f2e9', grid: '#fbfaf6', peach: '#f1d4c2', white: '#ffffff' };
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
// 'white' is pure white: the ink layer is multiplied onto the paper, so white leaves the paper showing
const colorOf = name => name === 'red' ? RED : name === 'gray' ? GRAY : name === 'white' ? [255, 255, 255] : INK;

/* ---------- geometry ---------- */
function cornerIdx(P) {
  const out = [];
  for (let i = 1; i < P.length - 1; i++) {
    if (dist(P[i - 1], P[i]) < 16 || dist(P[i], P[i + 1]) < 16) continue;
    let d = Math.abs(ang(P[i], P[i + 1]) - ang(P[i - 1], P[i]));
    if (d > Math.PI) d = TAU - d;
    if (d > 0.9) out.push(i);
  }
  return out;
}
// centripetal Catmull-Rom (alpha .5) through P, sampled every `step` units
function crCtrl(p0, p1, p2, p3) {
  const d01 = dist(p0, p1), d12 = dist(p1, p2), d23 = dist(p2, p3);
  const a01 = Math.sqrt(d01), a12 = Math.sqrt(d12), a23 = Math.sqrt(d23);
  let c1 = p1, c2 = p2;
  if (a01 > 1e-6 && a12 > 1e-6) { const a = 2 * d01 + 3 * a01 * a12 + d12, m = 3 * a01 * (a01 + a12); c1 = [(p1[0] * a - p0[0] * d12 + p2[0] * d01) / m, (p1[1] * a - p0[1] * d12 + p2[1] * d01) / m]; }
  if (a23 > 1e-6 && a12 > 1e-6) { const b = 2 * d23 + 3 * a23 * a12 + d12, m = 3 * a23 * (a23 + a12); c2 = [(p2[0] * b + p1[0] * d23 - p3[0] * d12) / m, (p2[1] * b + p1[1] * d23 - p3[1] * d12) / m]; }
  return [c1, c2];
}
function smooth(P, step) {
  const n = P.length;
  if (n < 2) return P.slice();
  const out = [P[0]];
  for (let i = 0; i < n - 1; i++) {
    const p1 = P[i], p2 = P[i + 1], [c1, c2] = crCtrl(P[i - 1] || p1, p1, p2, P[i + 2] || p2);
    const m = Math.max(1, Math.ceil(dist(p1, p2) / step));
    for (let j = 1; j <= m; j++) {
      const t = j / m, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
      out.push([a * p1[0] + b * c1[0] + c * c2[0] + d * p2[0], a * p1[1] + b * c1[1] + c * c2[1] + d * p2[1]]);
    }
  }
  return out;
}
function trace(P, step) {
  const ci = cornerIdx(P), parts = [];
  let last = 0;
  for (const i of ci) { parts.push(P.slice(last, i + 1)); last = i; }
  parts.push(P.slice(last));
  let S = []; const cs = [];
  parts.forEach((p, j) => { const s = smooth(p, step || 2.5); if (j) { cs.push(S.length - 1); s.shift(); } S = S.concat(s); });
  const n = S.length, L = new Float32Array(n);
  for (let i = 1; i < n; i++) L[i] = L[i - 1] + dist(S[i - 1], S[i]);
  return { S, L, T: L[n - 1], corners: cs.map(i => L[i]) };
}
const idxAt = (L, s) => { let i = 0; while (i < L.length - 1 && L[i] < s) i++; return i; };

// what kind of brush stroke this is, from its shape
function classify(tr, W) {
  const { S, L, T, corners } = tr, n = S.length;
  if (!corners.length && T < Math.max(105, 1.9 * W)) return { end: 'dot' };
  const lc = corners.length ? corners[corners.length - 1] : -1;
  if (lc >= 0 && T - lc < Math.min(150, T * 0.33)) return { end: 'hook', hs: lc };
  const back = Math.max(50, T * 0.22);
  let j = n - 1; while (j > 0 && T - L[j] < back) j--;
  const ae = ang(S[j], S[n - 1]) / D2R, ach = ang(S[0], S[n - 1]) / D2R;
  if (ae < -20 && ae > -170) {
    if (!corners.length && ach < -15 && ach > -85 && T < 340) return { end: 'rise' };
    return { end: 'hook', hs: Math.max(T - Math.max(60, T * 0.2), T * 0.5) };
  }
  if (ae > 100 && ae < 178) {
    // a vertical whose tip only drifts left is still a vertical with a blunt end
    const upright = ach > 72 && ach < 108 && Math.abs(S[n - 1][0] - S[j][0]) < 40;
    return { end: upright ? 'press' : 'taper' };
  }
  if (ae > 12 && ae < 68 && ach > 8 && ach < 70 && T > 200) return { end: 'na' };
  return { end: 'press' };
}
function describe(P, W) {
  const tr = trace(P), c = classify(tr, W || 60), S = tr.S;
  const e = tr.corners.length ? idxAt(tr.L, tr.corners[0]) : S.length - 1;
  const a = ang(S[0], S[e]) / D2R;
  let base = c.end === 'dot' ? 'dot' : a > -35 && a < 28 ? 'horizontal' : a >= 28 && a < 62 ? 'down-right' : a >= 62 && a < 118 ? 'vertical' : a >= 118 && a <= 180 ? 'left-falling' : 'rising';
  if (c.end === 'na') base = base === 'horizontal' ? 'flat sweep' : 'right-falling sweep';
  if (c.end === 'taper' && base === 'vertical') base = 'vertical-to-left sweep';
  const turns = tr.corners.length - (c.end === 'hook' && tr.corners.length && c.hs === tr.corners[tr.corners.length - 1] ? 1 : 0);
  return base + (turns > 0 ? ' + turn' : '') + (c.end === 'hook' ? ' + hook' : '');
}

/* ---------- brush ---------- */
let scratch = null;
function layerFor(w, h) {
  if (!scratch) scratch = document.createElement('canvas');
  scratch.width = Math.max(1, Math.ceil(w)); scratch.height = Math.max(1, Math.ceil(h));
  return scratch.getContext('2d');
}
const DRY = { taper: 0.55, na: 0.5, hook: 0.42, rise: 0.45, press: 0.22, dot: 0, line: 0, round: 0.12, flat: 0.3 };

function brush(dst, P, o) {
  if (!P || !P.length) return;
  if (P.length === 1) P = [P[0], [P[0][0] + 0.8, P[0][1] + 0.8]];
  const k = dst.k, W = Math.max(0.6, o.w), tr = trace(P, clamp(W * 0.16, 0.4, 2.5)), { S, L, T } = tr, n = S.length;
  const cls = o.end && o.end !== 'auto' ? { end: o.end, hs: tr.corners.length ? tr.corners[tr.corners.length - 1] : T * 0.72 } : classify(tr, W);
  const end = cls.end, w = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const s = L[i], t = T > 0 ? s / T : 0, se = T - s;
    let v;
    if (end === 'dot') v = 0.36 + 0.96 * Math.sin(Math.min(1, t * 1.15) * Math.PI / 2);
    else if (end === 'na') v = t < 0.8 ? 0.34 + 1.3 * Math.pow(t / 0.8, 1.5) : 1.64 * Math.pow(Math.max(0, (1 - t) / 0.2), 0.6) + 0.05;
    else if (end === 'line') v = Math.min(1, 0.35 + s / (3 * W)) * Math.min(1, 0.22 + se / (3 * W));
    else if (end === 'round') v = 1;
    else {
      v = 0.9 + 0.16 * bump(s - 0.3 * W, 0.34 * W);
      if (end === 'press') v *= 1 + 0.1 * bump(se - 0.3 * W, 0.3 * W);
      else if (end === 'taper') v *= 1 - 0.95 * Math.pow(sstep(0.25, 1, t), 1.1);
      else if (end === 'rise') v = (1.02 + 0.2 * bump(s, 0.45 * W)) * (0.05 + 0.95 * Math.pow(1 - t, 0.9));
      else if (end === 'hook') v *= s < cls.hs ? 1 + 0.2 * bump(cls.hs - s, 0.45 * W) : 0.05 + 0.95 * Math.pow(Math.max(0, (T - s) / Math.max(1, T - cls.hs)), 0.95);
    }
    for (const c of tr.corners) if (!(end === 'hook' && c === cls.hs)) v *= 1 + 0.2 * bump(s - c, 0.42 * W);
    w[i] = W * v;
  }
  // the stroke is the union of a slanted brush tip pressed along the path: angled starts, pressed ends
  const sd = (o.seed | 0) + 1, TG = [], rough = o.rough == null ? 1 : o.rough;
  const ratio = o.tip || (end === 'line' || end === 'round' ? 1 : 0.64), rot = Math.PI / 4, norm = 1 / Math.sqrt((1 + ratio * ratio) / 2);
  let tx = 1, ty = 0, minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
  const A = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = S[Math.max(0, i - 2)], b = S[Math.min(n - 1, i + 2)], dx = b[0] - a[0], dy = b[1] - a[1], m = Math.hypot(dx, dy);
    if (m > 1e-6) { tx = dx / m; ty = dy / m; }
    TG.push([tx, ty]);
    A[i] = Math.max(0.35 / k, w[i] / 2 * norm * (1 + rough * (0.06 * noise(L[i] / 40, sd) + 0.025 * noise(L[i] / 8, sd + 2))));
    const x = S[i][0] * k, y = S[i][1] * k, r = A[i] * k;
    minx = Math.min(minx, x - r); maxx = Math.max(maxx, x + r); miny = Math.min(miny, y - r); maxy = Math.max(maxy, y + r);
  }
  const pad = 12 + W * k * 0.2, bx = Math.floor(minx - pad), by = Math.floor(miny - pad);
  const ctx = layerFor(maxx - minx + 2 * pad, maxy - miny + 2 * pad);
  ctx.translate(-bx, -by);
  const col = colorOf(o.color, dst.paper), alpha = clamp(o.ink == null ? 1 : o.ink, 0.04, 1);
  const g = ctx.createLinearGradient(S[0][0] * k, S[0][1] * k, S[n - 1][0] * k + 0.01, S[n - 1][1] * k);
  g.addColorStop(0, rgba(col, alpha)); g.addColorStop(1, rgba(col, alpha * 0.92));
  ctx.fillStyle = g;
  const path = new Path2D(), cr = Math.cos(rot), sr = Math.sin(rot);
  for (let i = 0; i < n; i++) {
    const x = S[i][0] * k, y = S[i][1] * k, a = A[i] * k;
    path.moveTo(x + a * cr, y + a * sr);
    path.ellipse(x, y, a, a * ratio, rot, 0, TAU);
  }
  ctx.fill(path);
  // dry brush: bristles run out of ink toward the end of fast strokes
  const dry = o.dry == null ? (DRY[end] || 0) * (end === 'press' ? sstep(300, 600, T) : 1) : clamp(o.dry, 0, 1);
  if (dry > 0.01 && W * k > 5) {
    const r = rng(sd * 97), K = clamp(Math.round(W * k / 2.4), 6, 34), from = end === 'press' ? 0.62 : 0.42;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round';
    for (let b = 0; b < K; b++) {
      const u = (b + 0.5) / K - 0.5 + (r() - 0.5) / K, fr = 14 + r() * 34, edge = Math.abs(u) > 0.34 ? 0.22 : 0;
      ctx.lineWidth = (W * k / K) * (0.6 + r() * 0.7);
      ctx.strokeStyle = `rgba(0,0,0,${0.75 + r() * 0.25})`;
      ctx.beginPath();
      let on = false;
      for (let i = 0; i < n; i += 2) {
        const th = (dry + edge) * sstep(from, 1, L[i] / T), v = 0.5 + 0.5 * noise(L[i] / fr, sd * 13 + b * 7);
        const px = (S[i][0] - TG[i][1] * u * w[i] * 1.05) * k, py = (S[i][1] + TG[i][0] * u * w[i] * 1.05) * k;
        if (v < th) { if (!on) { ctx.moveTo(px, py); on = true; } else ctx.lineTo(px, py); } else on = false;
      }
      ctx.stroke();
    }
  }
  // set the stroke onto the sheet; a soft halo is the ink bleeding into the paper
  const d = dst.ctx;
  d.save();
  d.setTransform(1, 0, 0, 1, 0, 0);
  if (o.halo !== false) { d.shadowColor = rgba(col, 0.3 * alpha); d.shadowBlur = clamp(W * k * 0.09, 1.2, 7); }
  d.drawImage(ctx.canvas, bx, by);
  d.restore();
}

/* ---------- filled shapes and washes ---------- */
function closedPath(P, sharp) {
  const n = P.length, p = new Path2D();
  if (n < 2) return p;
  p.moveTo(P[0][0], P[0][1]);
  if (sharp || n < 3) { for (let i = 1; i < n; i++) p.lineTo(P[i][0], P[i][1]); p.closePath(); return p; }
  for (let i = 0; i < n; i++) {
    const p1 = P[i], p2 = P[(i + 1) % n], [c1, c2] = crCtrl(P[(i - 1 + n) % n], p1, p2, P[(i + 2) % n]);
    p.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], p2[0], p2[1]);
  }
  p.closePath();
  return p;
}
function fill(dst, path, o) {
  const { ctx, k } = dst, col = colorOf(o.color, dst.paper), a = clamp(o.ink == null ? 0.92 : o.ink, 0.02, 1);
  ctx.save();
  if (o.blur > 0) {
    const OFF = 30000;
    ctx.setTransform(k, 0, 0, k, -OFF, 0);
    ctx.shadowOffsetX = OFF; ctx.shadowBlur = o.blur * k; ctx.shadowColor = rgba(col, a);
    ctx.fillStyle = '#000';
  } else {
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.fillStyle = rgba(col, a);
    if (o.color !== 'white') { ctx.shadowBlur = 1.6 * k; ctx.shadowColor = rgba(col, a * 0.35); }
  }
  ctx.fill(path);
  ctx.restore();
}
function circle(x, y, r, m) { const P = []; m = m || 18; for (let i = 0; i < m; i++) { const a = i / m * TAU; P.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); } return P; }
function dot(dst, x, y, r, o, seed) {
  const P = [], m = 11;
  for (let i = 0; i < m; i++) { const a = i / m * TAU, rr = r * (1 + 0.1 * noise(i * 0.9, seed)); P.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]); }
  fill(dst, closedPath(P), o);
}

/* ---------- motifs: small ink-painting elements drawn in a 100-unit box ---------- */
const spiral = (cx, cy, R, r, turns, a0, dir) => { const P = [], N = Math.ceil(turns * 16); for (let i = 0; i <= N; i++) { const t = i / N, a = a0 + dir * t * turns * TAU, rr = lerp(R, r, t); P.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); } return P; };
const MOTIFS = {
  cloud: () => [
    { t: 'wash', pts: [[-48, 10], [-30, -18], [-6, -26], [20, -18], [42, -6], [50, 12], [20, 18], [-20, 18]], ink: 0.12, blur: 7 },
    { t: 'line', pts: spiral(-12, -2, 22, 4, 1.25, Math.PI * 0.95, 1), w: 4.2, ink: 0.82 },
    { t: 'line', pts: spiral(20, 2, 15, 3, 1.15, Math.PI * 0.1, -1), w: 3.6, ink: 0.75 },
    { t: 'line', pts: [[-33, 6], [-12, 20], [14, 18], [34, 17]], w: 3.4, ink: 0.7 },
    { t: 'line', pts: [[-34, 6], [-52, 16], [-66, 30], [-74, 46]], w: 3.2, ink: 0.55 }
  ],
  crane: () => [
    { t: 'shape', pts: [[-6, -4], [-14, -30], [-24, -52], [-38, -66], [-30, -44], [-22, -22], [-16, -6]], color: 'gray', ink: 0.16 },
    { t: 'shape', pts: [[2, -4], [-2, -26], [-12, -50], [-30, -72], [-52, -80], [-38, -58], [-26, -34], [-14, -10]], color: 'white', ink: 1 },
    { t: 'line', pts: [[2, -4], [-2, -26], [-12, -50], [-30, -72], [-52, -80]], w: 1.6, ink: 0.7 },
    { t: 'brush', pts: [[-30, -72], [-46, -79], [-60, -80]], w: 6, end: 'taper', ink: 0.95 },
    { t: 'brush', pts: [[-24, -60], [-42, -67], [-58, -70]], w: 6, end: 'taper', ink: 0.95 },
    { t: 'brush', pts: [[-19, -48], [-36, -54], [-53, -58]], w: 6, end: 'taper', ink: 0.9 },
    { t: 'brush', pts: [[-15, -36], [-30, -41], [-46, -46]], w: 5.5, end: 'taper', ink: 0.85 },
    { t: 'brush', pts: [[-12, -24], [-24, -29], [-38, -34]], w: 5, end: 'taper', ink: 0.8 },
    { t: 'shape', pts: [[-22, -2], [-6, -9], [12, -8], [22, -2], [12, 6], [-6, 7]], color: 'white', ink: 1 },
    { t: 'line', pts: [[-22, -2], [-6, -9], [12, -8], [22, -2], [12, 6], [-6, 7], [-22, -1]], w: 1.5, ink: 0.7 },
    { t: 'brush', pts: [[-21, -1], [-31, 2], [-38, 6]], w: 5, end: 'taper', ink: 0.92 },
    { t: 'brush', pts: [[18, -4], [28, -9], [36, -15], [42, -18]], w: 3.6, end: 'round', ink: 0.95 },
    { t: 'dot', x: 44, y: -18.5, r: 3.1, ink: 0.95 },
    { t: 'dot', x: 44.5, y: -21.2, r: 1.7, color: 'red', ink: 0.95 },
    { t: 'line', pts: [[46, -18], [52, -16.5], [57, -15]], w: 1.4, ink: 0.85 },
    { t: 'line', pts: [[-12, 5], [-34, 10], [-58, 14]], w: 1.2, ink: 0.75 },
    { t: 'line', pts: [[-10, 6], [-33, 13], [-57, 18]], w: 1.2, ink: 0.75 }
  ],
  moon: () => [{ t: 'shape', pts: circle(0, 0, 48, 24), color: 'gray', ink: 0.1 }, { t: 'line', pts: circle(0, 0, 48, 40).concat([[48, 0]]), w: 2, ink: 0.45, end: 'round' }],
  sun: () => [{ t: 'shape', pts: circle(0, 0, 48, 24), color: 'red', ink: 0.86 }],
  mountains: () => [
    { t: 'wash', pts: [[-50, 34], [-40, 4], [-30, -8], [-18, -30], [-8, -18], [4, -26], [16, -6], [30, -14], [42, 6], [50, 34]], ink: 0.16, blur: 4 },
    { t: 'wash', pts: [[-50, 40], [-34, 14], [-22, 0], [-10, 10], [2, -4], [14, 12], [28, 6], [50, 40]], ink: 0.3, blur: 3 },
    { t: 'brush', pts: [[-30, -8], [-18, -30], [-8, -18]], w: 4, end: 'taper', ink: 0.7 },
    { t: 'brush', pts: [[4, -26], [16, -6]], w: 3.5, end: 'taper', ink: 0.6 },
    { t: 'wash', pts: [[-56, 36], [56, 36], [56, 48], [-56, 48]], ink: 0.08, blur: 8 }
  ],
  waves: () => [
    { t: 'line', pts: [[-50, 10], [-34, -2], [-18, -6], [-6, -2], [-4, 6], [-12, 8], [-14, 2]], w: 3.2, ink: 0.8 },
    { t: 'line', pts: [[-8, 14], [8, 2], [24, -4], [36, 0], [38, 8], [30, 10], [28, 4]], w: 3.2, ink: 0.8 },
    { t: 'line', pts: [[-56, 22], [-30, 16], [0, 22], [30, 16], [56, 22]], w: 2.4, ink: 0.55 },
    { t: 'wash', pts: [[-56, 14], [56, 10], [56, 30], [-56, 30]], ink: 0.1, blur: 6 }
  ],
  bird: () => [{ t: 'shape', sharp: false, pts: [[-30, -14], [-8, -6], [6, -3], [14, -6], [20, -4], [14, 1], [4, 3], [-6, 10], [-26, 22], [-14, 6], [-22, 2], [-40, 4], [-26, -4]], ink: 0.92 }],
  blossom: () => [
    ...[0, 1, 2, 3, 4].map(i => ({ t: 'dot', x: Math.cos(i * TAU / 5 - 1.57) * 11, y: Math.sin(i * TAU / 5 - 1.57) * 11, r: 9, color: 'red', ink: 0.78 })),
    ...[0, 1, 2, 3, 4, 5].map(i => ({ t: 'line', pts: [[0, 0], [Math.cos(i * 1.05) * 9, Math.sin(i * 1.05) * 9]], w: 0.9, ink: 0.8 })),
    ...[0, 1, 2, 3, 4, 5].map(i => ({ t: 'dot', x: Math.cos(i * 1.05) * 10, y: Math.sin(i * 1.05) * 10, r: 1.3, ink: 0.9 }))
  ],
  grass: () => [[-22, -40], [-8, -52], [4, -46], [16, -36], [-30, -26]].map(([x, y], i) => ({ t: 'brush', pts: [[i * 4 - 8, 40], [x * 0.5, 0], [x, y]], w: 4.5, end: 'taper', ink: 0.85 })),
  leaf: () => [{ t: 'brush', pts: [[-48, 6], [-10, -6], [30, -6], [52, -14]], w: 15, end: 'taper', ink: 0.9 }],
  mist: () => [{ t: 'wash', pts: [[-60, 0], [-30, -10], [10, -8], [60, -2], [40, 10], [-20, 12]], ink: 0.14, blur: 14 }],
  rain: () => [[-40, -40], [-12, -46], [14, -36], [38, -44], [-26, -6], [2, -2], [28, -8]].map(([x, y]) => ({ t: 'line', pts: [[x, y], [x - 7, y + 28]], w: 1.6, ink: 0.6 })),
  ripple: () => [0, 1, 2].map(i => ({ t: 'line', pts: circle(0, 0, 1, 30).map(([x, y]) => [x * (16 + i * 16), y * (5 + i * 5)]).concat([[16 + i * 16, 0]]), w: 2 - i * 0.4, ink: 0.7 - i * 0.18, end: 'round' })),
  splash: (seed) => { const r = rng(seed * 7 + 3), out = [{ t: 'dot', x: 0, y: 0, r: 14, ink: 0.95 }]; for (let i = 0; i < 18; i++) { const a = r() * TAU, d = 16 + r() * 34; out.push({ t: 'dot', x: Math.cos(a) * d, y: Math.sin(a) * d, r: 0.8 + r() * 4 * (1 - d / 60), ink: 0.9 }); } return out; }
};
const BACK = { moon: 1, sun: 1, mountains: 1, mist: 1 };

function xform(P, m) {
  const c = Math.cos(m.r * D2R), s = Math.sin(m.r * D2R), f = m.flip ? -1 : 1, k = m.s / 100;
  return P.map(([x, y]) => { x *= f * k; y *= k; return [m.x + x * c - y * s, m.y + x * s + y * c]; });
}

/* ---------- one art item ---------- */
function drawItem(dst, it, seed, scaleW) {
  const t = it.t;
  if (t === 'brush' || t === 'line') {
    brush(dst, it.pts, { w: (it.w || (t === 'line' ? 4 : 24)) * (scaleW || 1), end: it.end || (t === 'line' ? 'line' : 'taper'), ink: it.ink, color: it.color, seed, dry: it.dry, rough: t === 'line' ? 0.4 : 1, head: t === 'line' ? false : it.head });
  } else if (t === 'shape' || t === 'wash') {
    const path = it.d ? new Path2D(it.d) : closedPath(it.pts, it.sharp);
    fill(dst, path, { color: it.color || (t === 'wash' ? 'ink' : 'ink'), ink: it.ink == null ? (t === 'wash' ? 0.18 : 0.92) : it.ink, blur: t === 'wash' ? (it.blur == null ? 10 : it.blur) : 0 });
  } else if (t === 'dot') {
    dot(dst, it.x, it.y, it.r, { color: it.color, ink: it.ink == null ? 0.95 : it.ink }, seed);
  } else if (t === 'motif' && MOTIFS[it.name]) {
    const m = { x: it.x, y: it.y, s: it.s || 100, r: it.r || 0, flip: !!it.flip }, kk = m.s / 100;
    for (const sub of MOTIFS[it.name](seed)) {
      const c = Object.assign({}, sub);
      if (it.ink != null) c.ink = (c.ink == null ? 0.9 : c.ink) * it.ink;
      if (c.pts) c.pts = xform(c.pts, m);
      if (c.t === 'dot') { [[c.x, c.y]] = xform([[c.x, c.y]], m); c.r *= kk; }
      if (c.w) c.w *= kk;
      if (c.blur) c.blur *= kk;
      drawItem(dst, c, seed + 1);
    }
  }
}
const isBack = it => it.z === 'back' || (it.z !== 'front' && (it.t === 'wash' || (it.t === 'motif' && BACK[it.name])));

/* ---------- paper and seal ---------- */
function paper(ctx, size, kind, seed) {
  const r = rng(seed * 31 + 7), k = size / 1000;
  ctx.fillStyle = PAPERS[kind] || PAPERS.rice;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 26; i++) {
    const x = r() * size, y = r() * size, rad = (80 + r() * 260) * k, g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, r() < 0.5 ? 'rgba(120,96,60,0.035)' : 'rgba(255,255,255,0.08)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  ctx.lineCap = 'round';
  for (let i = 0; i < 900; i++) {
    const x = r() * size, y = r() * size, a = r() * TAU, l = (4 + r() * 22) * k;
    ctx.strokeStyle = `rgba(110,90,60,${0.03 + r() * 0.06})`; ctx.lineWidth = (0.4 + r() * 0.8) * k;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.cos(a + 0.6) * l * 0.6, y + Math.sin(a + 0.6) * l * 0.6, x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
  }
  if (kind === 'grid') {
    const m = 40 * k, e = size - m;
    ctx.strokeStyle = 'rgba(120,112,104,0.55)'; ctx.lineWidth = 2.2 * k; ctx.strokeRect(m, m, e - m, e - m);
    ctx.setLineDash([14 * k, 11 * k]); ctx.lineWidth = 1.6 * k; ctx.strokeStyle = 'rgba(120,112,104,0.4)';
    ctx.beginPath(); ctx.moveTo(size / 2, m); ctx.lineTo(size / 2, e); ctx.moveTo(m, size / 2); ctx.lineTo(e, size / 2);
    ctx.moveTo(m, m); ctx.lineTo(e, e); ctx.moveTo(e, m); ctx.lineTo(m, e); ctx.stroke(); ctx.setLineDash([]);
  }
}
function seal(ctx, text, x, y, size, k, font, seed) {
  const chars = Array.from(text || '').slice(0, 4);
  if (!chars.length) return;
  const S = size * k, c = document.createElement('canvas'), r = rng(seed * 5 + 11);
  c.width = c.height = Math.ceil(S * 1.2);
  const g = c.getContext('2d'), o = S * 0.1;
  g.fillStyle = rgba(RED, 0.92);
  g.beginPath();
  const edge = (x0, y0, x1, y1) => { for (let i = 0; i <= 12; i++) { const t = i / 12; g.lineTo(lerp(x0, x1, t) + (r() - 0.5) * S * 0.025, lerp(y0, y1, t) + (r() - 0.5) * S * 0.025); } };
  g.moveTo(o, o); edge(o, o, o + S, o); edge(o + S, o, o + S, o + S); edge(o + S, o + S, o, o + S); edge(o, o + S, o, o);
  g.fill();
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = '#000'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const n = chars.length, cols = n <= 2 ? 1 : 2, rows = n === 1 ? 1 : 2, cw = S * 0.84 / cols, ch = S * 0.84 / rows;
  g.font = `900 ${Math.min(cw, ch) * (n === 1 ? 0.86 : 0.92)}px ${font}`;
  chars.forEach((t, i) => {
    const col = cols - 1 - Math.floor(i / rows), row = i % rows; // read top-down, right-to-left
    const cx = o + S * 0.08 + cw * (col + 0.5), cy = o + S * 0.08 + ch * (row + 0.5);
    g.save(); g.translate(cx, cy); if (n === 2) g.scale(1.9, 1); g.fillText(t, 0, ch * 0.04); g.restore();
  });
  for (let i = 0; i < 60; i++) { g.globalAlpha = 0.5 + r() * 0.5; g.beginPath(); g.arc(o + r() * S, o + r() * S, r() * S * 0.018, 0, TAU); g.fill(); }
  ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(c, x * k - S / 2 - o, y * k - S / 2 - o); ctx.restore();
}

/* ---------- the whole sheet ---------- */
function strokeWeight(n) { return clamp(104 - 4.4 * n, 30, 80); }
function render(canvas, glyph, design, opt) {
  opt = opt || {};
  const size = canvas.width, k = size / 1000, seed = opt.seed || 7, pk = opt.paper || 'rice';
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  paper(ctx, size, pk, seed);
  const ink = document.createElement('canvas'); ink.width = ink.height = size;
  const dst = { ctx: ink.getContext('2d'), k, paper: pk };
  const D = design || {}, art = D.art || [], ops = {};
  (D.strokes || []).forEach(s => { ops[s.i] = s; });
  const W = strokeWeight(glyph.strokes.length) * (opt.weight || 1) * clamp(D.weight || 1, 0.4, 1.6);
  art.forEach((it, i) => { if (isBack(it)) drawItem(dst, it, seed * 100 + i); });
  glyph.strokes.forEach((P, i) => {
    const op = ops[i] || {};
    if (op.do === 'hide') return;
    const pts = op.do === 'reshape' && op.pts && op.pts.length > 1 ? op.pts : P;
    brush(dst, pts, { w: W * (op.w || 1), end: op.end, ink: op.ink, color: op.color, seed: seed * 50 + i });
  });
  art.forEach((it, i) => { if (!isBack(it)) drawItem(dst, it, seed * 100 + i, it.t === 'brush' && it.scaleWithChar ? W / 60 : 1); });
  ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(ink, 0, 0); ctx.restore();
  if (D.seal && opt.seal !== false) seal(ctx, D.seal, (D.sealAt || [905, 905])[0], (D.sealAt || [905, 905])[1], Array.from(D.seal).length > 2 ? 74 : 64, k, opt.sealFont || 'serif', seed);
}

// a plain reference sheet for Claude: grid, strokes and their numbers
function guide(canvas, glyph) {
  const size = canvas.width, k = size / 1000, c = canvas.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, size, size);
  c.font = `${13 * size / 768}px sans-serif`; c.fillStyle = '#9a9a9a'; c.strokeStyle = '#e4e4e4'; c.lineWidth = 1;
  for (let v = 0; v <= 1000; v += 100) {
    c.beginPath(); c.moveTo(v * k, 0); c.lineTo(v * k, size); c.moveTo(0, v * k); c.lineTo(size, v * k); c.stroke();
    if (v && v < 1000) { c.fillText(String(v), v * k + 3, 14 * size / 768); c.fillText(String(v), 3, v * k - 4); }
  }
  const W = strokeWeight(glyph.strokes.length) * 0.55;
  c.lineCap = c.lineJoin = 'round';
  glyph.strokes.forEach(P => { c.strokeStyle = 'rgba(30,30,30,0.55)'; c.lineWidth = W * k; c.beginPath(); P.forEach(([x, y], j) => j ? c.lineTo(x * k, y * k) : c.moveTo(x * k, y * k)); c.stroke(); });
  glyph.strokes.forEach((P, i) => {
    const [x, y] = P[0], r = 15 * size / 768;
    c.fillStyle = '#d23a22'; c.beginPath(); c.arc(x * k, y * k, r, 0, TAU); c.fill();
    c.fillStyle = '#fff'; c.font = `bold ${r * 1.15}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(String(i), x * k, y * k + 1);
  });
  c.textAlign = 'start'; c.textBaseline = 'alphabetic';
}

G.Ink = { render, guide, describe, strokeWeight, MOTIFS: Object.keys(MOTIFS), PAPERS };
})(window);
