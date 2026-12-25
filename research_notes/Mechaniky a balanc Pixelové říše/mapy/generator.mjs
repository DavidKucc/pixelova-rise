// Prototype: symmetric terrain regions with guaranteed passes on a 400x400 grid.
import { writeFileSync } from 'fs';
import { deflateSync, crc32 } from 'zlib';
function png(f, rgb) { const n = 400, raw = Buffer.alloc(n * (n * 3 + 1)); for (let y = 0; y < n; y++) rgb.copy(raw, y * (n * 3 + 1) + 1, y * n * 3, (y + 1) * n * 3); const ch = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const b = Buffer.concat([Buffer.from(t), d]), c = Buffer.alloc(4); c.writeUInt32BE(crc32(b)); return Buffer.concat([l, b, c]); }; const h = Buffer.alloc(13); h.writeUInt32BE(n, 0); h.writeUInt32BE(n, 4); h[8] = 8; h[9] = 2; writeFileSync(f, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', h), ch('IDAT', deflateSync(raw)), ch('IEND', Buffer.alloc(0))])); }
const N = 400, C = (N - 1) / 2;
const NONE = 0, FOREST = 1, ROCK = 3, SWAMP = 4;
const BASES = [[50, 50], [350, 350], [350, 50], [50, 350]];

function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// value noise, lattice step = period cells, smoothstep interpolation, fBm octaves
function fbm(rand, period, octaves) {
  const out = new Float32Array(N * N); let amp = 1, p = period;
  for (let o = 0; o < octaves; o++) {
    const W = Math.ceil(N / p) + 2, lat = new Float32Array(W * W).map(() => rand());
    for (let y = 0; y < N; y++) { const fy = y / p, y0 = fy | 0; let ty = fy - y0; ty = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < N; x++) { const fx = x / p, x0 = fx | 0; let tx = fx - x0; tx = tx * tx * (3 - 2 * tx);
        const a = lat[y0 * W + x0], b = lat[y0 * W + x0 + 1], c = lat[(y0 + 1) * W + x0], d = lat[(y0 + 1) * W + x0 + 1];
        out[y * N + x] += amp * ((a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty); } }
    amp *= 0.5; p /= 2;
  }
  return out;
}
const rot = (x, y) => [N - 1 - y, x];           // 90 degree rotation, corners map to corners
function symmetrise(f) {                        // average over the 4-fold orbit: symmetric, no seams
  const g = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0, a = x, b = y; for (let k = 0; k < 4; k++) { s += f[b * N + a]; [a, b] = rot(a, b); } g[y * N + x] = s / 4; }
  return g;
}
function quantile(f, mask, q) { const v = []; for (let i = 0; i < f.length; i += 7) if (mask[i]) v.push(f[i]); v.sort((a, b) => a - b); return v[Math.floor(q * (v.length - 1))]; }

function smooth(t, type, passes) {              // cellular automaton: 5 of 9 majority
  for (let p = 0; p < passes; p++) { const s = t.slice();
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const i = y * N + x; if (s[i] !== NONE && s[i] !== type) continue;
      let c = 0; for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) if (s[i + dy * N + dx] === type) c++;
      t[i] = c >= 5 ? type : NONE; } }
}
function dropSmall(t, type, min) {
  const seen = new Uint8Array(N * N), st = new Int32Array(N * N); let kept = 0, sizes = [];
  for (let i = 0; i < N * N; i++) { if (t[i] !== type || seen[i]) continue; let n = 0; st[n++] = i; seen[i] = 1;
    for (let h = 0; h < n; h++) { const c = st[h], x = c % N; for (const j of [x > 0 ? c - 1 : -1, x < N - 1 ? c + 1 : -1, c - N, c + N]) if (j >= 0 && j < N * N && t[j] === type && !seen[j]) { seen[j] = 1; st[n++] = j; } }
    if (n < min) for (let h = 0; h < n; h++) t[st[h]] = NONE; else { kept++; sizes.push(n); } }
  return sizes.sort((a, b) => b - a);
}

export function generate(seed, o = {}) {
  const { centre = 42, thick = 6, passes = [16, 26], forest = 0.18, swamp = 0.07, baseClear = 38 } = o;
  const rand = rng(seed), t = new Uint8Array(N * N);
  // 1) one ridge arm from the central plaza to the middle of the top edge, copied 4x by rotation
  const wob = rng(seed ^ 0x9e37), knots = Array.from({ length: 6 }, () => (wob() - 0.5) * 44); knots[0] = knots[5] = 0;
  const L = C - centre, slots = passes.length;
  const gaps = passes.map((w, k) => { const c = centre + L * ((k + 0.5) / slots) + (rand() - 0.5) * L * 0.18; return [c - w / 2 - thick, c + w / 2 + thick]; });
  for (let r = centre; r <= C + 1; r += 0.5) {
    if (gaps.some(([a, b]) => r >= a && r < b)) continue;
    const u = (r - centre) / L * 5, k = Math.min(4, u | 0), f = u - k, s = f * f * (3 - 2 * f), off = knots[k] + (knots[k + 1] - knots[k]) * s;
    let px = C + off, py = C - r; const R = thick + (rand() - 0.5) * 2;
    for (let q = 0; q < 4; q++) {
      for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) { const x = Math.round(px + dx), y = Math.round(py + dy); if (x >= 0 && y >= 0 && x < N && y < N && dx * dx + dy * dy <= R * R) t[y * N + x] = ROCK; }
      [px, py] = [N - 1 - py, px];
    }
  }
  const nearBase = i => BASES.some(([bx, by]) => { const dx = i % N - bx, dy = (i / N | 0) - by; return dx * dx + dy * dy < baseClear * baseClear; });
  // 2) forest and swamp from two independent noise fields, thresholds taken as quantiles so coverage is fixed
  const free = new Uint8Array(N * N); for (let i = 0; i < N * N; i++) free[i] = t[i] === NONE && !nearBase(i) ? 1 : 0;
  const fF = symmetrise(fbm(rand, 48, 3)), fS = symmetrise(fbm(rand, 64, 2));
  const qF = quantile(fF, free, 1 - forest), qS = quantile(fS, free, 1 - swamp);
  for (let i = 0; i < N * N; i++) if (free[i]) { if (fF[i] > qF) t[i] = FOREST; else if (fS[i] > qS) t[i] = SWAMP; }
  smooth(t, FOREST, 3); smooth(t, SWAMP, 3);
  const src = t.slice(); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let a = x, b = y, m = y * N + x; for (let k = 0; k < 3; k++) { [a, b] = rot(a, b); m = Math.min(m, b * N + a); } t[y * N + x] = src[m]; }
  const fs = dropSmall(t, FOREST, 80), ss = dropSmall(t, SWAMP, 80);
  return { t, fs, ss, gaps };
}

const COST = { [NONE]: 1, [FOREST]: 1.43, [SWAMP]: 2, [ROCK]: Infinity };
export function dijkstra(t, sx, sy) {           // integration field with binary heap, 8 neighbours, no corner cutting
  const D = new Float64Array(N * N).fill(Infinity), hk = [], hv = [];
  const push = (k, v) => { let i = hk.length; hk.push(k); hv.push(v); while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= hk[i]) break; [hk[p], hk[i]] = [hk[i], hk[p]]; [hv[p], hv[i]] = [hv[i], hv[p]]; i = p; } };
  const pop = () => { const v = hv[0], k = hk[0], lk = hk.pop(), lv = hv.pop(); if (hk.length) { hk[0] = lk; hv[0] = lv; let i = 0; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < hk.length && hk[l] < hk[m]) m = l; if (r < hk.length && hk[r] < hk[m]) m = r; if (m === i) break; [hk[m], hk[i]] = [hk[i], hk[m]]; [hv[m], hv[i]] = [hv[i], hv[m]]; i = m; } } return [k, v]; };
  D[sy * N + sx] = 0; push(0, sy * N + sx);
  while (hk.length) { const [k, i] = pop(); if (k > D[i]) continue; const x = i % N, y = i / N | 0;
    for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) { if (!dx && !dy) continue; const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue; const j = ny * N + nx; if (t[j] === ROCK) continue; if (dx && dy && (t[y * N + nx] === ROCK || t[ny * N + x] === ROCK)) continue;
      const nd = k + (dx && dy ? Math.SQRT2 : 1) * COST[t[j]]; if (nd < D[j]) { D[j] = nd; push(nd, j); } } }
  return D;
}
function clearance(t) {                         // Chebyshev-free: brute distance to rock via multi-source BFS (4-neigh)
  const d = new Int32Array(N * N).fill(-1), q = new Int32Array(N * N); let n = 0;
  for (let i = 0; i < N * N; i++) if (t[i] === ROCK) { d[i] = 0; q[n++] = i; }
  for (let h = 0; h < n; h++) { const c = q[h], x = c % N; for (const j of [x > 0 ? c - 1 : -1, x < N - 1 ? c + 1 : -1, c - N, c + N]) if (j >= 0 && j < N * N && d[j] < 0) { d[j] = d[c] + 1; q[n++] = j; } }
  return d;
}
function components(t, minClear, d) { const s = new Uint8Array(N * N), q = new Int32Array(N * N); let n = 0; q[n++] = 50 * N + 50; s[q[0]] = 1; for (let h = 0; h < n; h++) { const c = q[h], x = c % N; for (const j of [x > 0 ? c - 1 : -1, x < N - 1 ? c + 1 : -1, c - N, c + N]) if (j >= 0 && j < N * N && !s[j] && t[j] !== ROCK && (d[j] < 0 || d[j] >= minClear)) { s[j] = 1; q[n++] = j; } } return BASES.map(([x, y]) => s[y * N + x]); }

function passWidths(t) {
  const lab = new Int32Array(N * N), pcs = []; for (let i = 0; i < N * N; i++) { if (t[i] !== ROCK || lab[i]) continue; const st = [i], cells = []; lab[i] = 1; while (st.length) { const c = st.pop(); cells.push(c); const x = c % N; for (const j of [x > 0 ? c - 1 : -1, x < N - 1 ? c + 1 : -1, c - N, c + N]) if (j >= 0 && j < N * N && t[j] === ROCK && !lab[j]) { lab[j] = 1; st.push(j); } } if (cells.length > 20) pcs.push(cells); }
  const top = pcs.filter(p => p.every(c => (c / N | 0) < 165)).sort((a, b) => a[0] - b[0]), w = [];
  for (let k = 0; k + 1 < top.length; k++) { let m = 1e9; for (const c of top[k]) for (const e of top[k + 1]) { const dx = c % N - e % N, dy = (c / N | 0) - (e / N | 0); m = Math.min(m, dx * dx + dy * dy); } w.push(Math.round(Math.sqrt(m) - 1)); }
  return w; }
const pct = (t, k) => (100 * t.reduce((a, v) => a + (v === k), 0) / (N * N)).toFixed(1);
let tg = 0, td = 0, ok = 0, M = 40; const rows = [];
for (let s = 1; s <= M; s++) {
  let a = performance.now(); const g = generate(s); tg += performance.now() - a;
  a = performance.now(); const D = dijkstra(g.t, 50, 50); td += performance.now() - a;
  let sym = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const [a2, b2] = rot(x, y); if (g.t[y * N + x] !== g.t[b2 * N + a2]) sym++; }
  const reach = BASES.every(([x, y]) => D[y * N + x] < Infinity); if (reach) ok++;
  const f = [[350, 50], [50, 350], [350, 350]].map(([x, y]) => Math.round(D[y * N + x]));
  rows.push({ s, forest: pct(g.t, FOREST), swamp: pct(g.t, SWAMP), rock: pct(g.t, ROCK), fRegions: g.fs.length, fMax: g.fs[0], sRegions: g.ss.length, asym: sym, widths: s <= 10 ? passWidths(g.t).join('/') : '', adj1: f[0], adj2: f[1], diag: f[2] });
}
console.table(rows.slice(0, 10));
const avg = k => (rows.reduce((a, r) => a + +r[k], 0) / M).toFixed(1);
console.log({ maps: M, reachable: ok, msGen: (tg / M).toFixed(0), msDijkstra: (td / M).toFixed(0), forest: avg('forest'), swamp: avg('swamp'), rock: avg('rock'), fRegions: avg('fRegions'), sRegions: avg('sRegions'), asymCells: avg('asym'), adjMin: Math.min(...rows.map(r => r.adj1)), adjMax: Math.max(...rows.map(r => r.adj1)), diagMin: Math.min(...rows.map(r => r.diag)), diagMax: Math.max(...rows.map(r => r.diag)), maxAdjDiff: Math.max(...rows.map(r => Math.abs(r.adj1 - r.adj2))) });
// draw one as PPM -> PNG elsewhere
const COL = { 0: [58, 74, 50], 1: [27, 94, 32], 3: [120, 113, 108], 4: [74, 92, 110] };
for (const s of [1, 2, 3, 4]) { const { t } = generate(s); const b = Buffer.alloc(N * N * 3); for (let i = 0; i < N * N; i++) b.set(COL[t[i]], i * 3); for (const [bx, by] of BASES) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) b.set([240, 80, 60], ((by + y) * N + bx + x) * 3); png(process.argv[2] + '/map' + s + '.png', b); }
