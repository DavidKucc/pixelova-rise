import { suite, suiteHead, table, runAll, nm, pc } from './pool.mjs'; import fs from 'node:fs';
const L = []; const add = (g, name, spec, x = {}) => L.push({ g, name, spec, ...x });
const P2 = { mode: 'pincer', k: 2 }, H = { order: 'hold', ent: 1 }, MAINB = { order: 'attackMain' }, SIDE = { mode: 'side', k: 2 };
const FL = k => ({ type: 'pincer', k, weight: 'mass', q: 0.33 }), EN = max => ({ max, time: 8, rule: 'order', inContact: false, frontOnly: true });
const PK = (k, e, x = {}) => ({ forestBoth: 1, solid: true, pool: true, flank: FL(k), ent: e ? EN(e) : null, ...x });
const AMB = (s1, x = {}) => ({ mode: 'ambush', k: 2, share1: s1, ent: 1, ...x });
const disc = (t, a = 2) => ({ type: 'disc', t, add: a }), cor = w => ({ type: 'corridor', w, len: 20, u0: -10 });
for (const k of [0, 0.5, 1, 1.5]) for (const e of [0, 0.3]) for (const s1 of [0.5, 0.7]) add('11 Kovadlina a kladivo: S1 stojí, S2 udeří ze strany 1 s po dotyku; B jde po S1', `kleště k=${k}, zakopání ${e * 100} %, čelo ${s1 * 100} %`, { S: AMB(s1), B: MAINB, D: 45, mech: PK(k, e) });
for (const w of [5, 10, 20]) add('11b Zpoždění úderu ze zálohy (k=1, zakopání 30 %, čelo 50 %)', `úder ${w} s po dotyku`, { S: AMB(0.5, {}), B: MAINB, D: 45, mech: PK(1, 0.3), wait: w });
for (const D of [30, 45, 70]) for (const d of [0.35, 0.2]) add('11c Obejití za pochodu: S1 stojí zakopaná, S2 obchází od začátku (k=1, zakopání 30 %)', `start ${D} buněk, poškození ${d}/hrana/s`, { S: { mode: 'maneuver', k: 2, order1: 'hold', ent: 1 }, B: MAINB, D, mech: PK(1, 0.3, { dmg: d }) });
// protitahy proti kovadlině
for (const [n, B] of [['B 1 armáda po čele', MAINB], ['B uhýbá z kleští kolmo', { order: 'evade' }], ['B 2 vedle sebe', SIDE], ['B 3 vedle sebe', { mode: 'side', k: 3 }], ['B sama v kleštích kolem S1', P2], ['B stojí zakopaná', { order: 'hold', ent: 1 }]]) for (const k of [0.5, 1]) add('12 Protitahy silnějšího proti kovadlině (zakopání 30 %, čelo 50 %)', `k=${k}; ${n}`, { S: n.includes('stojí') ? { ...P2 } : AMB(0.5), B, D: 45, mech: PK(k, 0.3) });
// obranné postavení: vrstvení bonusů
const ter = { 'louka': [null, {}], 'les −25 % (jen stojící)': [disc(1), { forestArmy: 0.25, forestHoldOnly: true }], 'kopec h=0.2': [disc(4), { hillArmy: 0.2 }], 'za bažinou 10, +50 %, rychlost ×0.5': [{ type: 'belt', t: 3, w: 10 }, { swampArmy: 0.5, swampSpeed: 0.5 }], 'soutěska š. 6': [cor(6), {}], 'soutěska š. 6 + les': [[cor(6), disc(1, 12)], { forestArmy: 0.25, forestHoldOnly: true }] };
for (const [bn, B] of [['B čelně', {}], ['B kleště', P2]]) for (const [tn, [t, x]] of Object.entries(ter)) if (!(bn === 'B kleště' && tn.includes('soutěska'))) add(`13 Obrana: zakopání 30 % (jen čelem) + terén, kleště k=0.5; ${bn}`, tn, { S: H, B, D: 50, axis: true, terrain: t, maxT: 3000, mech: PK(0.5, 0.3, x) });
for (const tn of ['soutěska š. 6', 'soutěska š. 6 + les']) add('13 Obrana: zakopání 30 % (jen čelem) + terén, kleště k=0.5; B 2 armády vedle sebe před soutěskou', tn, { S: H, B: SIDE, D: 50, axis: true, terrain: ter[tn][0], maxT: 3000, mech: PK(0.5, 0.3, ter[tn][1]) });
// nejhorší vrstvení
for (const [e, f] of [[0.3, 0.3], [0.4, 0.4], [0.5, 0.5]]) for (const cap of [0, 0.5]) for (const eng of [null, { c: 1, mode: 'exp' }]) add('14 Nejhorší vrstvení: soutěska š. 3 + les + zakopání', `zakopání ${e}, les ${f}${cap ? ', strop −50 %' : ''}${eng ? ', exponent podle rozvinuté fronty' : ''}`, { S: H, B: {}, D: 60, axis: true, terrain: [cor(3), disc(1, 12)], maxT: 4000, mech: PK(0.5, e, { forestArmy: f, forestHoldOnly: true, capLoss: cap, engaged: eng }) });
// velikosti
for (const u of [50, 200, 1000]) { add('15 Závislost na velikosti (k=1, zakopání 30 %)', `S=${u}, kovadlina a kladivo`, { S: { ...AMB(0.5), units: u }, B: MAINB, D: 20 + 3 * Math.sqrt(u / 2), mech: PK(1, 0.3) }); add('15 Závislost na velikosti (k=1, zakopání 30 %)', `S=${u}, jen zakopání`, { S: { ...H, units: u }, B: {}, mech: PK(1, 0.3) }); add('15 Závislost na velikosti (k=1, zakopání 30 %)', `S=${u}, čelní útok bez taktiky`, { S: { units: u }, B: {}, mech: PK(1, 0.3) }); }
// exponent masy v kombinaci
for (const e of [0.25, 0.5]) for (const [n, S, B, D] of [['kovadlina', AMB(0.5), MAINB, 45], ['jen zakopání', H, {}, 45], ['bez taktiky', {}, {}, 45]]) add('16 Balíček k=1, zakopání 30 % při nižším exponentu masy', `exponent ${e}; ${n}`, { S, B, D, mech: PK(1, 0.3, { massExp: e }) });
// morálka v kombinaci
for (const mf of [1, 2]) for (const [n, S, B] of [['kovadlina', AMB(0.5), MAINB], ['kovadlina v B 2 vedle sebe', AMB(0.5), SIDE], ['S zakopaná v B čelně', H, {}], ['S zakopaná v B kleště', H, P2], ['bez taktiky', {}, {}]]) add('17 Balíček k=0.5, zakopání 30 % + morálka X=0.5', `mf=${mf}; ${n}`, { S, B, D: 45, mech: PK(0.5, 0.3, { morale: { X: 0.5, mf, T: 8, speed: 1.25, deal: 0.25, regen: 1 / 30 } }) });
// roje s celým balíčkem
for (const k of [1, 2, 4, 8, 20, 40]) for (const [n, B] of [['útočí', {}], ['stojí zakopaná', { order: 'hold', ent: 1 }]]) add('18 Roj proti celému balíčku (k=0.5, zakopání 30 %)', `S na ${k} armád, B ${n}`, { S: k === 1 ? {} : { mode: 'around', k }, B, mech: PK(0.5, 0.3) });
for (const br of [false, true]) for (const [n, S] of [['jeden náraz', {}], ['udeř a uteč', { order: 'hitrun', hit: 3, rest: 5.2 }]]) add('19 Náraz +100 % 3 s proti stojícímu obránci', `${n}${br ? ', stojící náraz ruší' : ''}`, { S, B: { order: 'hold' }, maxT: 4000, mech: { forestBoth: 1, chargeBrace: br, charge: { c: 1, dur: 3, recharge: 5, minMove: 6 } } });
for (const c of L) if (c.spec.wait) { c.spec.S = { ...c.spec.S, wait: c.spec.wait }; delete c.spec.wait; }
await suite(L, { n: 10 });
let md = ''; for (const g of [...new Set(L.map(c => c.g))]) md += `\n### ${g}\n` + table(suiteHead, L.filter(c => c.g === g).map(c => c.row));
// cena ústupu
const cf = []; for (const rs of [1, 0.7, 0.5, 0.3]) for (const bo of ['attack', 'hold']) cf.push({ name: `rychlost ústupu v dotyku ×${rs}, B ${bo === 'attack' ? 'pronásleduje' : 'stojí'}`, spec: { mech: { retreatSpeed: rs, forestBoth: 1 }, S: { units: 200, order: 'hitrun', hit: 5, rest: 1e9 }, B: { units: 300, order: bo }, maxT: 60, idleMax: 99 } });
await runAll(cf, 20); md += '\n### 20 Cena ústupu: 200 v 300, ústup po 5 s boje, stav v čase 60 s\n' + table(['pravidlo', 'n', 'S zbývá', 'B zbývá', 'doba dotyku [s]'], cf.map(c => [c.name, c.n, pc(c.agg.sp), pc(c.agg.bp), nm(c.agg.t)]));
// morálka: co zbude poraženému
const mf = []; for (const X of [0.3, 0.5, 0.7]) for (const r of [1, 1.5, 2, 3]) mf.push({ name: `X=${X}, 200 v ${200 * r}`, spec: { mech: { forestBoth: 1, pool: true, flank: FL(0), morale: { X, mf: 0, T: 8, speed: 1.25, deal: 0.25, regen: 1 / 30 } }, S: { units: 200 }, B: { units: 200 * r } } });
for (const r of [1.5, 2]) mf.push({ name: `X=0.5, 200 v ${200 * r}, boj pokračuje po zlomení až do konce`, spec: { playOn: true, idleMax: 90, mech: { forestBoth: 1, pool: true, flank: FL(0), morale: { X: 0.5, mf: 0, T: 8, speed: 1.25, deal: 0.25, regen: 1 / 30 } }, S: { units: 200 }, B: { units: 200 * r } } });
await runAll(mf, 10); md += '\n### 21 Morálka: stav obou stran v okamžiku zlomení\n' + table(['případ', 'n', 'S zbývá', 'B zbývá', 'doba dotyku [s]', 'konec'], mf.map(c => [c.name, c.n, pc(c.agg.sp), pc(c.agg.bp), nm(c.agg.t, 0), c.agg.ends]));
fs.writeFileSync('results/e5.md', md); console.log(md);
