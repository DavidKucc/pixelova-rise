import { suite, suiteHead, runAll, table, pc, nm } from './pool.mjs'; import fs from 'node:fs';
const rr = u => Math.sqrt(Math.min(1500, u / 2) / Math.PI);
const base = { forestBoth: 1, solid: true, pool: true, capAdv: 2 };
const C = { flank: { type: 'pincer', k: 0.5, weight: 'mass', q: 0.33 } }, E = { ent: { max: 0.25, time: 8.33, rule: 'order', frontOnly: true } }, D = { forestArmy: 0.4, forestHoldOnly: 'pre' };
const K = { engaged: { mode: 'cap', K: 20, per: 'total' } }, Ks = { engaged: { mode: 'mass', c: 1 } }, F = { morale: { X: 0.4, mf: 0.4 / 0.225 - 1, T: 9, speed: 1.25, deal: 0.25, takes: 1.5, regen: 1 / 30 } }, G = { charge: { c: 0.75, dur: 4, recharge: 0, cd: 15, minMove: 8 }, chargeBrace: true };
const PK = { 'P1 = A+C+E': { ...base, ...C, ...E }, 'P2 = P1+D': { ...base, ...C, ...E, ...D }, 'P3 = P2+B (K=20)': { ...base, ...C, ...E, ...D, ...K }, 'P3s = P2+B (K scaled with √size)': { ...base, ...C, ...E, ...D, ...Ks }, 'P4 = P2+F': { ...base, ...C, ...E, ...D, ...F }, 'P5 = P2+G': { ...base, ...C, ...E, ...D, ...G } };
const P = { mode: 'pincer', k: 2 }, SIDE = { mode: 'side', k: 2 }, H = { order: 'hold', ent: 1, held: true }, AMB = { mode: 'ambush', k: 2, share1: 0.5, ent: 1, held: true, order1: 'ambush' }, MAIN = { order: 'attackMain' };
const wood = { type: 'disc', t: 1, add: 3 };
const pass = u => [{ type: 'corridor', w: 16, len: 20, u0: -20 - Math.round(rr(u)) }, wood];
const SIT = u => ({
  'S attacks head-on v B head-on (no play)': [{}, {}],
  'S dug in, open v B head-on': [H, {}],
  'S dug in, in forest v B head-on': [H, {}, wood],
  'S ambush (half dug in, half strikes the side) v B head-on': [AMB, MAIN],
  'S ambush, front half in forest v B head-on': [AMB, MAIN, wood],
  'S ambush v B two abreast': [AMB, SIDE],
  'S ambush v B pincer': [AMB, P],
  'S dug in, open v B pincer': [H, P],
  'S dug in, in forest v B pincer': [H, P, wood],
  'S in forest behind a 16-wide pass v B two abreast through the pass': [H, SIDE, pass(u)],
  'S pincer v B dug in, open': [P, H],
  'S as 8 small armies all round v B one army': [{ mode: 'around', k: 8 }, {}],
  'S as 20 small armies all round v B one army': [{ mode: 'around', k: 20 }, {}],
});
const L = []; for (const [pn, m] of Object.entries(PK)) for (const [sn, [S, B, t]] of Object.entries(SIT(200))) L.push({ pn, sn, name: sn, spec: { S, B, D: sn.includes('pass') ? 60 : 45, terrain: t, axis: !!t, maxT: 5000, mech: m } });
await suite(L, { n: 10 });
let md = '\nCap: the ratio of all bonuses between two armies is limited to ×2.\n\n### Break-even B:S by package (S=200)\n' + table(['situation', ...Object.keys(PK)], Object.keys(SIT(200)).map(s => [s, ...Object.keys(PK).map(p => L.find(l => l.pn === p && l.sn === s).row[6].replace(/\*/g, ''))]));
for (const p of ['P2 = P1+D', 'P3 = P2+B (K=20)', 'P4 = P2+F']) md += `\n### ${p}: detail\n` + table(suiteHead, L.filter(l => l.pn === p).map(l => l.row));
const M = []; for (const p of ['P2 = P1+D', 'P3 = P2+B (K=20)', 'P3s = P2+B (K scaled with √size)']) for (const u of [50, 200, 1000]) for (const s of ['S dug in, in forest v B head-on', 'S ambush (half dug in, half strikes the side) v B head-on', 'S ambush, front half in forest v B head-on', 'S ambush v B two abreast', 'S dug in, in forest v B pincer']) { const [S, B, t] = SIT(u)[s]; M.push({ p, u, s, name: 'x', spec: { S: { ...S, units: u }, B, D: 20 + rr(u) * 4, terrain: t, axis: !!t, maxT: 5000, mech: PK[p] } }); }
await suite(M, { n: 8 });
md += '\n### Size dependence, break-even B:S\n' + table(['situation', ...['P2', 'P3 K=20', 'P3s'].flatMap(p => [50, 200, 1000].map(u => `${p}, S=${u}`))], [...new Set(M.map(m => m.s))].map(s => [s, ...['P2 = P1+D', 'P3 = P2+B (K=20)', 'P3s = P2+B (K scaled with √size)'].flatMap(p => [50, 200, 1000].map(u => M.find(m => m.p === p && m.u === u && m.s === s).row[6].replace(/\*/g, '')))]));
// bez stropu ×2
const Q = []; for (const cap of [0, 2, 1.85]) for (const s of ['S dug in, in forest v B head-on', 'S ambush, front half in forest v B head-on']) { const [S, B, t] = SIT(200)[s]; for (const kk of [false, true]) Q.push({ name: `${s}; ${cap ? 'cap ×' + cap : 'no cap'}${kk ? ', K=20' : ''}`, spec: { S, B, D: 45, terrain: t, axis: true, maxT: 5000, mech: { ...PK[kk ? 'P3 = P2+B (K=20)' : 'P2 = P1+D'], capAdv: cap } } }); }
// hodnota C a E v balíčku
for (const c of [0.3, 0.5, 0.75]) for (const e of [0.2, 0.25, 0.35]) { const [S, B] = SIT(200)['S ambush (half dug in, half strikes the side) v B head-on']; Q.push({ name: `sweep: ambush, flank ×${1 + c}, digging −${e * 100} %`, spec: { S, B, D: 45, mech: { ...PK['P1 = A+C+E'], flank: { ...C.flank, k: c }, ent: { ...E.ent, max: e, time: e / 0.03 } } } }); }
await suite(Q, { n: 10 }); md += '\n### Effect of the ×2 cap and parameter sweep\n' + table(suiteHead, Q.map(q => q.row));
fs.writeFileSync('results/e11.md', md); console.log(md);
