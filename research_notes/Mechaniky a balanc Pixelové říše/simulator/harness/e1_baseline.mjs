import { runAll, table, fightRow, fightHead, pc, nm } from './pool.mjs'; import fs from 'node:fs';
const O = { orig: true }, cf = []; const add = (g, name, spec, x = {}) => cf.push({ g, name, spec: { mech: O, ...spec }, ...x });
for (const u of [25, 50, 100, 200, 500, 1000, 3000]) add('A 1:1', `${u}v${u}`, { S: { units: u }, B: { units: u } });
for (const u of [50, 200, 1000]) for (const r of [1.25, 1.5, 2, 4]) add('B poměry', `${u}v${u * r} (1:${r})`, { S: { units: u }, B: { units: u * r } });
for (const [so, bo] of [['attack', 'attack'], ['hold', 'attack'], ['attack', 'hold']]) add('C stání/útok', `200 ${so} v 300 ${bo}`, { S: { units: 200, order: so }, B: { units: 300, order: bo } });
for (const [so, bo] of [['attack', 'attack'], ['hold', 'attack']]) add('C stání/útok', `200 ${so} v 200 ${bo}`, { S: { units: 200, order: so }, B: { units: 200, order: bo } });
for (const bo of ['hold', 'attack']) { for (const [n, s] of [['1 armáda', {}], ['2 vedle sebe', { mode: 'side', k: 2 }], ['2 kleště 180°', { mode: 'pincer', k: 2 }], ['3 ze stran 120°', { mode: 'pincer', k: 3 }], ['4 ze stran 90°', { mode: 'pincer', k: 4 }], ['8 dokola', { mode: 'around', k: 8 }], ['20 dokola', { mode: 'around', k: 20 }]])
  add('D dělení (S=300 proti 200, B ' + bo + ')', `300 jako ${n}`, { S: { units: 300, ...s }, B: { units: 200, order: bo } }); }
for (const [n, s] of [['1 armáda', {}], ['2 kleště 180°', { mode: 'pincer', k: 2 }], ['3 ze stran', { mode: 'pincer', k: 3 }], ['obejití do týlu za pochodu', { mode: 'maneuver', k: 2 }]]) add('E menší dělí', `200 jako ${n} v 300 útočí`, { S: { units: 200, ...s }, B: { units: 300 } });
// ústup
add('F ústup', '200 utíká před 300 (start v dotyku, 30 s)', { S: { units: 200, order: 'flee' }, B: { units: 300 }, gap: 0, maxT: 30, idleMax: 5 });
add('F ústup', '200 hit&run 3s/5s v 300 útočí', { S: { units: 200, order: 'hitrun', hit: 3, rest: 5 }, B: { units: 300 }, maxT: 900 });
// les
for (const [n, t] of [['louka', null], ['náhodný les jako ve hře (6 % buněk)', { type: 'forestRandom' }], ['souvislý les všude', { type: 'all', t: 1 }], ['les jen pod obráncem (poloměr +2)', { type: 'disc', t: 1, add: 2 }]])
  for (const b of [200, 300, 400]) add('G les (S=200 stojí)', `${n}, 200 v ${b}`, { S: { units: 200, order: 'hold' }, B: { units: b }, terrain: t, axis: true });
// soutěska
for (const w of [3, 6, 12]) for (const [pn, u0] of [['uvnitř', -10], ['hned za ústím', null], ['10 buněk za ústím', 'far'], ['před vchodem (zeď v zádech)', 'front']]) for (const r of [1.5, 2, 3]) {
  const rS = Math.sqrt(100 / Math.PI); const u = u0 === null ? -20 - Math.round(rS) : u0 === 'far' ? -30 - Math.round(rS) : u0 === 'front' ? Math.round(rS) : -10;
  add('H soutěska délky 20', `šířka ${w}, obránce ${pn}, 200 v ${200 * r}`, { S: { units: 200, order: 'hold' }, B: { units: 200 * r }, terrain: { type: 'corridor', w, len: 20, u0: u }, D: 60 }); }
await runAll(cf, 20);
let md = ''; for (const g of [...new Set(cf.map(c => c.g))]) md += `\n### ${g}\n` + table([...fightHead, 'obrys v dotyku S', 'konec'], cf.filter(c => c.g === g).map(c => [...fightRow(c), nm(c.agg.shS, 2) , c.agg.ends]));
// efektivní exponent
const ex = cf.filter(c => c.g === 'B poměry').map(c => { const f = c.res.map(r => { const S0 = c.spec.S.units, B0 = c.spec.B.units; let lo = 1.001, hi = 4; for (let i = 0; i < 50; i++) { const p = (lo + hi) / 2; (Math.pow(B0, p) - Math.pow(S0, p) - Math.pow(r.b, p)) > 0 ? hi = p : lo = p; } return lo; }); return [c.name, f.length, Math.min(...f).toFixed(4), Math.max(...f).toFixed(4)]; });
md += '\n### Efektivní Lanchesterův exponent\n' + table(['boj', 'n', 'min', 'max'], ex);
fs.writeFileSync('results/e1.md', md); console.log(md);
