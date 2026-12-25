import { runAll, table, pc, nm } from './pool.mjs'; import fs from 'node:fs';
const O = { orig: true }, cf = [];
// A) armáda jde rovně skrz plnou zeď (žádný nepřítel v cestě, S je 1 daleká jednotka mimo)
const rows = [];
for (const u of [50, 200, 1000]) for (const d of [3, 6, 12, 20, 28, 40]) cf.push({ g: 'wall', name: `${u} jednotek skrz zeď tloušťky ${d}`, u, spec: { mech: O, S: { units: 200, order: 'hold' }, B: { units: u, order: 'through', gu: 40 - 0 }, D: 90, terrain: { type: 'wall', u0: -30 - d, len: d }, trackPass: -30, stopOnPass: true, maxT: 60 } });
// B) proražení obránce v soutěsce rozkazem "jdi za něj"
for (const w of [3, 6, 12]) for (const r of [1, 1.5, 2, 3]) cf.push({ g: 'pass', name: `soutěska š. ${w}, délka 20, obránce 200 uvnitř, útočník ${200 * r} jde na bod 45 buněk za ním`, spec: { mech: O, S: { units: 200, order: 'hold' }, B: { units: 200 * r, order: 'through', gu: 45 }, D: 45, terrain: { type: 'corridor', w, len: 20, u0: -10 }, trackPass: 10, stopOnPass: true, maxT: 300 } });
for (const r of [1, 1.5, 2, 3]) cf.push({ g: 'pass', name: `louka, obránce 200, útočník ${200 * r} jde na bod 45 buněk za ním`, spec: { mech: O, axis: true, S: { units: 200, order: 'hold' }, B: { units: 200 * r, order: 'through', gu: 45 }, D: 45, trackPass: 10, stopOnPass: true, maxT: 300 } });
// C) ústup z plného boje
for (const h of [5, 15]) for (const [n, so, rest] of [['bojuje dál', 'attack', 0], ['ustoupí', 'hitrun', 1e9]]) cf.push({ g: 'flee', name: `200 v 300, po ${h} s boje S ${n}; stav po dalších 25 s`, spec: { mech: O, S: { units: 200, order: so, hit: h, rest }, B: { units: 300 }, maxT: 10 / 4 + h + 25, idleMax: 99 } });
for (const h of [5, 15]) cf.push({ g: 'flee', name: `200 v 300, stav přesně po ${h} s boje`, spec: { mech: O, S: { units: 200 }, B: { units: 300 }, maxT: 2.5 + h, idleMax: 99 } });
await runAll(cf, 20);
let md = '\n### Průchod armády zdí\n' + table(['případ', 'n', 'prošlo', 'čas od startu [s] (jen kdo prošel)', 'doba bez buněk na mapě [s]', 'jednotek zbylo'], cf.filter(c => c.g === 'wall').map(c => { const p = c.res.filter(r => r.passT > 0); return [c.name, c.n, `${p.length}/${c.n}`, p.length ? (p.reduce((a, r) => a + r.passT, 0) / p.length).toFixed(1) : '-', nm(c.agg.nocells), pc(c.agg.bp)]; }));
md += '\n### Průchod kolem / skrz obránce rozkazem „jdi za něj“\n' + table(['případ', 'n', 'prošlo za živého obránce', 'čas dotyku do průchodu [s]', 'obránci zbývá', 'útočníkovi zbývá'], cf.filter(c => c.g === 'pass').map(c => { const p = c.res.filter(r => r.passT > 0 && r.s > 0); const av = k => p.length ? p.reduce((a, r) => a + r[k], 0) / p.length : NaN; return [c.name, c.n, `${p.length}/${c.n}`, av('t').toFixed(1), (100 * av('sp')).toFixed(0) + '%', (100 * av('bp')).toFixed(0) + '%']; }));
md += '\n### Ústup z boje\n' + table(['případ', 'n', 'S zbývá', 'B zbývá', 'doba dotyku'], cf.filter(c => c.g === 'flee').map(c => [c.name, c.n, pc(c.agg.sp), pc(c.agg.bp), nm(c.agg.t)]));
fs.writeFileSync('results/e2.md', md); console.log(md);
