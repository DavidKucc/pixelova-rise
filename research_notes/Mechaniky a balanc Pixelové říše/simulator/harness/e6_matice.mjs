import { suite, suiteHead, table, runAll, nm, pc } from './pool.mjs'; import fs from 'node:fs';
const FL = k => ({ type: 'pincer', k, weight: 'mass', q: 0.33 }), EN = max => ({ max, time: 8, rule: 'order', inContact: false, frontOnly: true });
const PK = (k, e, x = {}) => ({ forestBoth: 1, solid: true, pool: true, flank: FL(k), ent: e ? EN(e) : null, ...x });
let md = '';
const Ss = { 'čelní útok 1 armádou': {}, 'zakopaná 1 armáda': { order: 'hold', ent: 1 }, 'kleště (už na místě)': { mode: 'pincer', k: 2 }, 'kovadlina + záloha': { mode: 'ambush', k: 2, share1: 0.5, ent: 1, order1: 'ambush', wait: 1 }, '2 vedle sebe útočí': { mode: 'side', k: 2 }, '2 vedle sebe zakopané': { mode: 'side', k: 2, order: 'hold', ent: 1 } };
const Bs = { 'čelně 1 armádou': { order: 'attackMain' }, 'kleště': { mode: 'pincer', k: 2 }, '2 vedle sebe': { mode: 'side', k: 2 }, '3 vedle sebe': { mode: 'side', k: 3 }, 'stojí zakopaná': { order: 'hold', ent: 1 } };
for (const [k, e] of [[0.5, 0.3], [1, 0.3]]) { const L = [], idx = []; for (const [sn, S] of Object.entries(Ss)) for (const [bn, B] of Object.entries(Bs)) { if ((S.order === 'hold') && B.order === 'hold') continue; if (sn.startsWith('kovadlina') && B.order === 'hold') continue; L.push({ name: sn + '|' + bn, spec: { S, B, D: 45, mech: PK(k, e) } }); }
  await suite(L, { n: 10 }); const get = (a, b, i) => { const c = L.find(c => c.name === a + '|' + b); return c ? c.row[i] : 'pat'; };
  md += `\n### 22 Matice taktik, vyrovnaný poměr B:S (kleště k=${k}, zakopání ${e * 100} %)\n` + table(['S \\ B', ...Object.keys(Bs)], Object.keys(Ss).map(a => [a, ...Object.keys(Bs).map(b => get(a, b, 6))]));
  md += `\n### 22b Totéž při poměru 1:1,5: kdo vyhrál a kolik mu zbylo (k=${k})\n` + table(['S \\ B', ...Object.keys(Bs)], Object.keys(Ss).map(a => [a, ...Object.keys(Bs).map(b => get(a, b, 2))])); }
const L = []; for (const k of [0.5, 1]) for (const rs of [1, 0.85, 0.7]) for (const [n, B] of [['jde dál po čele', { order: 'attackMain' }], ['při sevření uhne kolmo na 6 s', { order: 'evade' }]]) L.push({ name: `k=${k}, rychlost ústupu v dotyku ×${rs}, B ${n}`, spec: { S: Ss['kovadlina + záloha'], B, D: 45, mech: PK(k, 0.3, { retreatSpeed: rs }) } });
await suite(L, { n: 10 }); md += '\n### 23 Únik z kleští\n' + table(suiteHead, L.map(c => c.row));
const cf = []; for (const rs of [1, 0.9, 0.85, 0.8, 0.7]) cf.push({ name: `×${rs}`, spec: { mech: { retreatSpeed: rs, forestBoth: 1 }, S: { units: 200, order: 'hitrun', hit: 5, rest: 1e9 }, B: { units: 300 }, maxT: 60, idleMax: 99 } });
await runAll(cf, 20); md += '\n### 24 Ústup 200 před pronásledujícími 300 po 5 s boje, stav v 60 s\n' + table(['rychlost ústupu v dotyku', 'n', 'S zbývá', 'B zbývá', 'doba dotyku [s]'], cf.map(c => [c.name, c.n, pc(c.agg.sp), pc(c.agg.bp), nm(c.agg.t)]));
fs.writeFileSync('results/e6.md', md); console.log(md);
