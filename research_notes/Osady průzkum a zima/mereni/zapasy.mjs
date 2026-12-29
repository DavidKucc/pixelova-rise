// Zápasy počítačů proti sobě: node zapasy.mjs od do [hráčů] [podrobně]. Na řádek jeden výsledek. A1..A4 = nastavení počítačů, třeba A1=slow:3,smart:1
import { startGame, step } from '../hra/js/sim/game.js'; import { S, soldiersOf } from '../hra/js/sim/state.js'; import * as M from '../hra/js/sim/map.js';
const [,, lo, hi, count = '2', verbose] = process.argv, opt = (k) => Object.fromEntries((process.env['A' + (k + 1)] || '').split(',').filter(Boolean).map(v => { const [a, b] = v.split(':'); return [a, +b]; }));
for (let s = +lo; s <= +hi; s++) {
  const T0 = Date.now(); startGame({ seed: s, luck: Number(process.env.NAHODA || 0), players: Array.from({ length: +count }, (_, k) => ({ isAI: true, ai: opt(k) })) });
  const rows = [], ev = {}, lead = []; let first = null, meet = null, full = null, fights = 0, secs = 0, quiet = 0, longest = 0, changes = 0, leader = null, lastChange = 0, sq = 0, weak = 0, weakN = 0; const hits = [], open = []; const behind = S.players.map(() => 0), held = S.players.map(() => ({})), inside = S.players.map(() => 0);
  while (!S.over && S.time < 1200) {
    step();
    for (const e of S.events) { const k = e.kind + (S.winter ? '*' : ''); ev[k] = (ev[k] || 0) + 1; if (e.kind === 'conquered' && e.from >= 0) open.push({ t: S.time + 60, from: e.from, by: e.owner, cuts: e.town.cuts / M.openCells, had: S.players[e.from].share, got: S.players[e.owner].share }); } S.events.length = 0;
    while (open.length && open[0].t <= S.time) { const h = open.shift(); hits.push([+(100 * h.cuts).toFixed(1), +(100 * (h.had - S.players[h.from].share)).toFixed(1), +(100 * (S.players[h.by].share - h.got)).toFixed(1)]); }
    const tick = Math.round(S.time * 10); if (tick % 10) continue;
    if (S.time > 240 && tick % 200 === 0) { weakN++; weak += S.towns.filter(t => t.owner >= 0 && t.cuts > 0.025 * M.openCells).length / +count; }
    for (const p of S.places) if (p.owner >= 0) held[p.owner][p.kind] = (held[p.owner][p.kind] || 0) + 1; for (const q of S.squads) if (q.inTown) inside[q.owner]++;
    const busy = S.squads.some(q => q.contactN > 0); if (busy) first ??= S.time; secs++; if (busy) { fights++; quiet = 0; } else if (first) longest = Math.max(longest, ++quiet); sq += S.squads.length;
    const sh = S.players.map(p => p.share), order = sh.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]);
    if (order[0][0] - order[1][0] > 0.01 && leader !== order[0][1]) { if (leader !== null) { changes++; lastChange = S.time; } leader = order[0][1]; }
    sh.forEach((v, i) => { behind[i] = Math.max(behind[i], order[0][0] - v); });
    if (sh.reduce((a, b) => a + b, 0) > 0.75) full ??= S.time;
    if (meet === null && tick % 50 === 0) { let e = 0; for (let i = 0; i < M.N * (M.N - 1); i++) { const a = M.land[i]; if (a && ((M.land[i + 1] && M.land[i + 1] !== a) || (M.land[i + M.N] && M.land[i + M.N] !== a))) e++; } if (e > 30) meet = S.time; }
    if (tick % 600 === 0) rows.push(S.players.map(p => ({ land: +(100 * p.share).toFixed(1), voj: Math.round(soldiersOf(p.id)), odd: S.squads.filter(q => q.owner === p.id).length, os: S.towns.filter(t => t.owner === p.id).length, L: Math.round(p.people), D: Math.round(p.wood), Z: Math.round(p.iron), iL: Math.round(p.income?.people), iD: Math.round(p.income?.wood), iZ: Math.round(p.income?.iron) })));
  }
  const o = S.over, w = o ? o.winner : -1, led = (m) => { const r = rows[m - 1]; if (!r) return null; const v = r.map(x => x.land), t = Math.max(...v), rest = Math.max(...v.filter((_, i) => i !== v.indexOf(t))); return t - rest < 3 ? null : v.indexOf(t) === w; };
  const sum = (k) => S.players.map(p => p[k] || 0);
  console.log(JSON.stringify({ s, kraj: S.region, min: +((o?.time ?? S.time) / 60).toFixed(1), jak: o?.reason ?? 'NEKONEC', w, prvni: first && Math.round(first), dotek: meet && Math.round(meet), plno: full && Math.round(full), boj: +(fights / secs).toFixed(3), ticho: longest, oddilu: +(sq / secs / +count).toFixed(1), led3: led(3), led5: led(5), led8: led(8), led10: led(10), dohnal: w >= 0 ? +(100 * behind[w]).toFixed(1) : 0, zmen: changes, zlom: +(lastChange / (o?.time || 1200)).toFixed(2), uz: [3, 5, 8, 11].map(m => rows[m - 1]?.map(r => r.land) ?? null), konec: S.players.map(p => +(100 * p.share).toFixed(1)), zalozeno: sum('founded'), dobyto: sum('conquered'), pridano: sum('joined'), zpustlo: sum('starved'), padlo: sum('lost'), hradeb: S.players.map(p => p.crafts?.fort || 0), obory: S.players.map(p => p.crafts || {}), poklady: sum('treasures'), korist: sum('loot').map(Math.round), mista: held.map(h => Object.fromEntries(Object.entries(h).map(([k, v]) => [k, +(v / secs).toFixed(2)]))), posadky: inside.map(v => +(v / secs).toFixed(2)), nalezy: sum('found'), druhy: S.players.map(p => p.made || {}), slabych: +(weak / Math.max(1, weakN)).toFixed(2), rany: hits, ev, sek: +((Date.now() - T0) / 1000).toFixed(1) }));
  if (verbose) rows.forEach((r, i) => console.log(`  ${i + 1}m ` + r.map(x => `úz ${x.land}% voj ${x.voj}/${x.odd} os ${x.os} | L${x.L}(${x.iL}) D${x.D}(${x.iD}) Z${x.Z}(${x.iZ})`).join('  ||  ')));
}
