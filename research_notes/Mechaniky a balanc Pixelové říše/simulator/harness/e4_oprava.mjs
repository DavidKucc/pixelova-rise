import { suite, suiteHead, table, runAll, nm, pc } from './pool.mjs'; import fs from 'node:fs';
const L = []; const add = (g, name, spec, x = {}) => L.push({ g, name, spec, ...x });
const P2 = { mode: 'pincer', k: 2 }, H = { order: 'hold' };
const PF = (k, x = {}) => ({ forestBoth: 1, pool: true, flank: { type: 'pincer', k, ...x } });
// terén na úrovni armády
const D = (t, add_) => ({ type: 'disc', t, add: add_ });
for (const f of [0.2, 0.3, 0.4, 0.5]) add('6a Les podle podílu buněk armády v lese (les = obránce +2)', `ztráty −${f * 100} % × podíl v lese`, { S: H, B: {}, terrain: D(1, 2), mech: { forestBoth: 1, forestArmy: f } });
for (const [n, t] of [['les +6', D(1, 6)], ['les +12', D(1, 12)], ['les všude', { type: 'all', t: 1 }]]) add('6a Les podle podílu buněk armády v lese (les = obránce +2)', `−40 %, ${n}`, { S: H, B: {}, terrain: t, mech: { forestBoth: 1, forestArmy: 0.4 } });
for (const h of [0.15, 0.25, 0.4]) add('6b Kopec podle podílu armády (kopec = obránce +2)', `h=${h}`, { S: H, B: {}, terrain: D(4, 2), mech: { forestBoth: 1, hillArmy: h } });
for (const w of [4, 10, 20]) for (const x of [0.5, 1]) add('6c Bažina podle podílu armády (pás před obráncem, rychlost ×0.5)', `pás ${w}, ztráty +${x * 100} % × podíl v bažině`, { S: H, B: {}, D: 55, terrain: { type: 'belt', t: 3, w }, mech: { forestBoth: 1, swampArmy: x, swampSpeed: 0.5 } });
// solid
for (const [n, m] of [['původní pohyb', {}], ['střed nesmí do cizí armády (solid)', { solid: true }]]) for (const [q, S, B] of [['čelně', {}, {}], ['kleště v 1', P2, {}]]) add('7a Oprava tunelování: vliv na otevřený boj', `${n}, ${q}`, { S, B, mech: { ...m } });
// soutěska + omezení masy frontou + zakopání
for (const [n, e] of [['současná masa', null], ['masa × rozvinutá fronta c=1', { c: 1, mode: 'mass' }], ['masa × rozvinutá fronta c=2', { c: 2, mode: 'mass' }], ['exponent × rozvinutá fronta c=2', { c: 2, mode: 'exp' }]]) for (const [tn, t] of [['louka', null], ['š. 3', 3], ['š. 6', 6], ['š. 12', 12]]) for (const ent of [0, 0.4]) add('7b Soutěska (obránce uvnitř, délka 20, solid) × omezení masy × zakopání', `${n}; ${tn}; zakopání ${ent ? '−40 %' : 'ne'}`, { S: { ...H, ent: 1 }, B: {}, D: 60, axis: true, terrain: t ? { type: 'corridor', w: t, len: 20, u0: -10 } : null, maxT: 3000, mech: { forestBoth: 1, solid: true, engaged: e, ent: ent ? { max: ent, time: 8, rule: 'order' } : null } });
// obchvat ze zálohy
for (const k of [0, 0.5, 1, 1.5]) for (const s1 of [0.5, 0.65]) add('8a Záloha: S1 stojí v cestě, S2 vyrazí ze strany při dotyku (kleště, sdílená masa)', `k=${k}, čelo ${s1 * 100} % síly`, { S: { mode: 'ambush', k: 2, share1: s1 }, B: {}, D: 45, mech: PF(k) });
for (const d of [0.35, 0.25, 0.15]) for (const [n, S] of [['záloha', { mode: 'ambush', k: 2 }], ['obejití za pochodu', { mode: 'maneuver', k: 2 }]]) add('8b Tempo boje a čas na obchvat (kleště k=1, sdílená masa)', `poškození ${d}/hrana/s, ${n}`, { S, B: {}, D: 45, mech: { ...PF(1), dmg: d } });
// praporek
for (const wt of ['edges', 'mass']) for (const sh of [[0.95, 0.05], [0.9, 0.1], [0.8, 0.2], [0.7, 0.3], [0.5, 0.5], [0.8, 0.05, 0.05, 0.05, 0.05]]) for (const bo of ['attack']) add(`8c Zneužití „praporkem“ (kleště k=1, sdílená masa), váha podle ${wt === 'edges' ? 'délky dotyku' : 'síly obchvatu (plný bonus od 33 % síly oběti)'}`, `podíly ${sh.map(x => x * 100).join('/')}`, { S: { mode: 'unequal', shares: sh }, B: { order: bo }, mech: PF(1, { weight: wt }) });
// roje
const mechs = { 'dnešní boj': {}, 'jen sdílená masa': { pool: true }, 'kleště k=0.5 (síla) + sdílená': PF(0.5, { weight: 'mass' }), 'kleště k=1 (síla) + sdílená': PF(1, { weight: 'mass' }), 'kleště k=1 (hrany) + sdílená': PF(1), 'náraz +100 % 3 s + sdílená': { pool: true, forestBoth: 1, charge: { c: 1, dur: 3, recharge: 5, minMove: 6 } }, 'morálka X=0.5 mf=1 + sdílená': { ...PF(0, { weight: 'mass' }), morale: { X: 0.5, mf: 1, T: 8, speed: 1.25, deal: 0.25, regen: 1 / 30 } } };
for (const [n, m] of Object.entries(mechs)) for (const k of [1, 2, 4, 8, 20, 40]) for (const bo of ['attack']) add('9 Zneužití rojem: S=200 rozdělená na k armád dokola proti jedné B', `${n}; k=${k}`, { S: k === 1 ? {} : { mode: 'around', k }, B: { order: bo }, mech: m }, { swarm: true });
// náraz: pomalé dobíjení
for (const r of [5, 10, 20]) add('10 Náraz +100 % 3 s, opakovaný proti stojícímu: vliv dobíjení', `dobíjení ${r} s mimo boj`, { S: { order: 'hitrun', hit: 3, rest: r + 0.2 }, B: H, maxT: 4000, mech: { forestBoth: 1, charge: { c: 1, dur: 3, recharge: r, minMove: 6 } } });
await suite(L, { n: 10 });
let md = ''; for (const g of [...new Set(L.map(c => c.g))]) md += `\n### ${g}\n` + table(suiteHead, L.filter(c => c.g === g).map(c => c.row));
// tunelování se solid
const cf = []; for (const w of [3, 6, 12]) for (const r of [1.5, 3]) for (const solid of [false, true]) cf.push({ name: `š. ${w}, 200 v ${200 * r}, ${solid ? 'solid' : 'původní'}`, spec: { mech: { solid, forestBoth: 1 }, S: { units: 200, order: 'hold' }, B: { units: 200 * r, order: 'through', gu: 45 }, D: 45, terrain: { type: 'corridor', w, len: 20, u0: -10 }, trackPass: 10, stopOnPass: true, maxT: 400 } });
for (const d of [3, 12, 40]) for (const solid of [false, true]) cf.push({ wall: 1, name: `zeď ${d}, 200 jednotek, ${solid ? 'solid' : 'původní'}`, spec: { mech: { solid }, S: { units: 200, order: 'hold' }, B: { units: 200, order: 'through', gu: 40 }, D: 90, terrain: { type: 'wall', u0: -30 - d, len: d }, trackPass: -30, stopOnPass: true, maxT: 60 } });
await runAll(cf, 20); md += '\n### Tunelování s opravou „solid“\n' + table(['případ', 'n', 'prošlo za živého obránce'], cf.map(c => [c.name, c.n, `${c.res.filter(r => r.passT > 0 && r.s > 0).length}/${c.n}`]));
fs.writeFileSync('results/e4.md', md); console.log(md);
