import { suite, suiteHead, runAll, table, pc, nm } from './pool.mjs'; import fs from 'node:fs';
const rr = u => Math.sqrt(Math.min(1500, u / 2) / Math.PI); let md = '';
const eng = K => K === 'none' ? null : K === 'scaled' ? { mode: 'mass', c: 1 } : { mode: 'cap', K, per: 'total' };
const base = (K, x = {}) => ({ forestBoth: 1, solid: true, pool: true, engaged: eng(K), ...x });
const Ks = ['none', 60, 40, 30, 20, 14, 10, 5, 'scaled'];
const ter = (w, u, pos) => w ? { type: 'corridor', w, len: 20, u0: pos === 'in' ? -10 : -20 - Math.round(rr(u)) } : null;
const pexp = (S0, B0, b) => { let lo = 0.3, hi = 4; for (let i = 0; i < 60; i++) { const p = (lo + hi) / 2; (Math.pow(B0, p) - Math.pow(S0, p) - Math.pow(b, p)) > 0 ? hi = p : lo = p; } return lo; };
// A) kolik přežije silnějšímu + exponent
let cf = []; for (const u of [50, 200, 1000]) for (const [pl, w, pos] of [['open', 0], ['plugging pass 6', 6, 'in'], ['plugging pass 16', 16, 'in'], ['at exit of pass 6', 6, 'out'], ['at exit of pass 16', 16, 'out']]) for (const K of Ks) for (const r of [1.5, 2, 3]) cf.push({ u, pl, K, r, name: `${u} ${pl} K=${K} 1:${r}`, spec: { axis: true, S: { units: u, order: 'hold' }, B: { units: u * r }, D: rr(u) + rr(u * r) + 36, terrain: ter(w, u, pos), mech: base(K), maxT: 4000 } });
await runAll(cf, 6);
for (const u of [50, 200, 1000]) { md += `\n### K sweep, S=${u} holds, no other bonus: survivors of the bigger side at 1:1.5 / 1:2 / 1:3 (effective exponent at 1:2; contact s at 1:2)\n` + table(['position', ...Ks.map(k => 'K=' + k)], [...new Set(cf.map(c => c.pl))].map(pl => [pl, ...Ks.map(K => { const c = [1.5, 2, 3].map(r => cf.find(q => q.u === u && q.pl === pl && q.K === K && q.r === r)); return c.map(q => q.agg.W ? 'S wins' : (100 * q.agg.bp[0]).toFixed(0)).join('/') + ` (${pexp(u, 2 * u, c[1].agg.b[0]).toFixed(2)}; ${c[1].agg.t[0].toFixed(0)} s)`; })])); }
// B) kolik edge → jednotek na hranu v boji bez stropu
// C) vyrovnaný poměr obránce s bonusem x0.6 a x0.75
const L = []; for (const def of [0.6, 0.75]) for (const u of [50, 200, 1000]) for (const [pl, w, pos] of [['open', 0], ['plugging pass 6', 6, 'in'], ['plugging pass 16', 16, 'in']]) for (const K of Ks) L.push({ def, u, pl, K, name: `x${def} ${u} ${pl} K=${K}`, spec: { axis: true, S: { units: u, order: 'hold', ent: 1 }, B: {}, D: rr(u) + rr(u * 3) + 36, terrain: ter(w, u, pos), maxT: 6000, mech: base(K, { ent: { max: 1 - def, time: 8, rule: 'order' } }) } });
await suite(L, { n: 5 });
for (const def of [0.6, 0.75]) md += `\n### Break-even B:S when the holding defender takes ×${def} (B attacks head-on)\n` + table(['size, position', ...Ks.map(k => 'K=' + k)], [50, 200, 1000].flatMap(u => ['open', 'plugging pass 6', 'plugging pass 16'].map(pl => [`S=${u}, ${pl}`, ...Ks.map(K => L.find(l => l.def === def && l.u === u && l.pl === pl && l.K === K).row[6].replace(/\*/g, ''))])));
// D) zneužití: definice stropu na dvojici vs na celou armádu
const M = []; for (const per of ['total', 'pair']) for (const K of [10, 20, 30]) for (const k of [1, 2, 4, 8, 20, 40]) M.push({ per, K, k, name: `cap ${per}, K=${K}, S in ${k}`, spec: { S: k === 1 ? {} : { mode: 'around', k }, B: {}, mech: { ...base(K), engaged: { mode: 'cap', K, per } } } });
for (const k of [1, 2, 4, 8, 20, 40]) M.push({ per: 'none', K: 0, k, name: `no cap, S in ${k}`, spec: { S: k === 1 ? {} : { mode: 'around', k }, B: {}, mech: base('none') } });
await suite(M, { n: 8 });
md += '\n### Swarm test of the cap: S=200 split into k armies around one attacking B, break-even B:S\n' + table(['rule', 'k=1', '2', '4', '8', '20', '40'], [['none', 0], ...['total', 'pair'].flatMap(p => [10, 20, 30].map(K => [p, K]))].map(([p, K]) => [p === 'none' ? 'summed mass, no cap' : `cap per ${p === 'pair' ? 'army pair' : 'whole army'}, K=${K}`, ...[1, 2, 4, 8, 20, 40].map(k => M.find(m => m.per === p && m.K === K && m.k === k).row[6].replace(/\*/g, ''))]));
// E) velikosti v rojích u 1000
const Q = []; for (const [p, K] of [['total', 20], ['pair', 20]]) for (const k of [2, 8, 20]) Q.push({ p, k, spec: { S: { units: 1000, mode: 'around', k }, B: {}, mech: { ...base(K), engaged: { mode: 'cap', K, per: p } } }, name: 'q' }); await suite(Q, { n: 5 });
md += '\n### Same, S=1000, K=20\n' + table(['rule', '2', '8', '20'], ['total', 'pair'].map(p => [p, ...[2, 8, 20].map(k => Q.find(q => q.p === p && q.k === k).row[6].replace(/\*/g, ''))]));
fs.writeFileSync('results/e9.md', md); console.log(md);
