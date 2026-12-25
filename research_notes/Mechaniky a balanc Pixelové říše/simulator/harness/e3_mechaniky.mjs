import { suite, suiteHead, table } from './pool.mjs'; import fs from 'node:fs';
const L = []; const add = (g, name, spec) => L.push({ g, name, spec });
const P2 = { mode: 'pincer', k: 2 }, MAN = { mode: 'maneuver', k: 2 }, SIDE = { mode: 'side', k: 2 };
const F = (type, k, x = {}) => ({ forestBoth: 1, flank: { type, k }, ...x });
// --- 0 páky základního vzorce
for (const e of [0, 0.25, 0.5]) for (const [n, s] of [['1 armáda', {}], ['kleště 2', P2], ['8 dokola', { mode: 'around', k: 8 }]]) add('0 Základní vzorec: exponent masy a sdílení masy', `exponent ${e}, S ${n}`, { S: { ...s }, B: {}, mech: { massExp: e } });
for (const [n, s] of [['1 armáda', {}], ['kleště 2', P2], ['8 dokola', { mode: 'around', k: 8 }]]) add('0 Základní vzorec: exponent masy a sdílení masy', `exponent 0.5 + sdílená masa, S ${n}`, { S: { ...s }, B: {}, mech: { pool: true } });
// --- 1 obklíčení
for (const type of ['outline', 'angle', 'pincer']) for (const pool of [false, true]) for (const k of [0.5, 1, 2]) for (const [n, S, B] of [['S 1 armáda v B 1 armáda', { order: 'hold' }, {}], ['S kleště v B 1 armáda', P2, {}]]) add(`1 Obklíčení typ ${type}`, `k=${k}${pool ? ' + sdílená masa' : ''}; ${n}`, { S, B, mech: F(type, k, { pool }) });
for (const pool of [false, true]) for (const [n, S, B] of [['S obchází za pochodu v B 1 armáda', MAN, {}], ['S 1 armáda stojí v B kleště', { order: 'hold' }, P2], ['S kleště v B 2 vedle sebe', P2, SIDE], ['S kleště v B 2 vedle sebe stojí', P2, { ...SIDE, order: 'hold' }]]) add('1b Kleště (pincer k=1): pochod a protitahy', `${pool ? 'sdílená masa; ' : ''}${n}`, { S, B, mech: F('pincer', 1, { pool }) });
// --- 2 terén
for (const f of [0.8, 0.7, 0.6, 0.5, 0.35]) add('2a Les jen pro stojícího v lese (plocha = obránce +2 buňky)', `ztráty ×${f}`, { S: { order: 'hold' }, B: {}, terrain: { type: 'disc', t: 1, add: 2 }, mech: { forestBoth: 1, forestLoss: f } });
for (const [n, t] of [['les +2 buňky', { type: 'disc', t: 1, add: 2 }], ['les +6 buněk', { type: 'disc', t: 1, add: 6 }], ['les 0,7 poloměru obránce', { type: 'disc', t: 1, rel: 0.7 }], ['les všude', { type: 'all', t: 1 }]]) for (const h of [false, true]) add('2b Velikost lesa a pravidlo „jen kdo stojí na rozkaz“ (ztráty ×0.6)', `${n}${h ? ', bonus jen stojícímu' : ''}`, { S: { order: 'hold' }, B: {}, terrain: t, mech: { forestBoth: 1, forestLoss: 0.6, forestHoldOnly: h } });
add('2b Velikost lesa a pravidlo „jen kdo stojí na rozkaz“ (ztráty ×0.6)', 'les všude, bonus jen stojícímu, B po dotyku zmáčkne Stát', { S: { order: 'hold' }, B: { order: 'attackHold' }, terrain: { type: 'all', t: 1 }, mech: { forestBoth: 1, forestLoss: 0.6, forestHoldOnly: true } });
for (const w of [4, 10]) for (const x of [1.25, 1.5, 2]) add('2c Bažina: pás těsně před obráncem, rychlost ×0.5', `pás ${w} buněk, ztráty stojícího v bažině ×${x}`, { S: { order: 'hold' }, B: {}, D: 45, terrain: { type: 'belt', t: 3, w }, mech: { forestBoth: 1, swampLoss: x, swampSpeed: 0.5 } });
add('2c Bažina: pás těsně před obráncem, rychlost ×0.5', 'pás 10, ×1.5, B obejde a útočí i zezadu (kleště)', { S: { order: 'hold' }, B: P2, D: 45, terrain: { type: 'belt', t: 3, w: 10 }, mech: { forestBoth: 1, swampLoss: 1.5, swampSpeed: 0.5 } });
add('2c Bažina: pás těsně před obráncem, rychlost ×0.5', 'obránce sám stojí v bažině, ×1.5', { S: { order: 'hold' }, B: {}, terrain: { type: 'disc', t: 3, add: 0 }, mech: { forestBoth: 1, swampLoss: 1.5, swampSpeed: 0.5 } });
for (const h of [0.15, 0.25, 0.4]) add('2d Kopec: brání dolů −h ztrát, útočí nahoru +h ztrát', `h=${h}`, { S: { order: 'hold' }, B: {}, terrain: { type: 'disc', t: 4, add: 0 }, mech: { forestBoth: 1, hill: h } });
add('2d Kopec: brání dolů −h ztrát, útočí nahoru +h ztrát', 'h=0.25, kopec o 4 buňky větší než obránce', { S: { order: 'hold' }, B: {}, terrain: { type: 'disc', t: 4, add: 4 }, mech: { forestBoth: 1, hill: 0.25 } });
// --- 3 zakopání
const E = (max, x = {}) => ({ forestBoth: 1, ent: { max, time: 8, inContact: false, rule: 'order', ...x } });
for (const x of [0.2, 0.3, 0.4, 0.5]) add('3a Zakopání (obránce připraven předem, útočník ne)', `−${x * 100} % ztrát`, { S: { order: 'hold', ent: 1 }, B: {}, mech: E(x) });
for (const [n, S, B, x] of [['v dotyku se nezakopává, B útočí', { ent: 1 }, {}, {}], ['v dotyku se zakopává, B po dotyku zmáčkne Stát', { ent: 1 }, { order: 'attackHold' }, { inContact: true }], ['v dotyku se nezakopává, B zmáčkne Stát', { ent: 1 }, { order: 'attackHold' }, {}], ['pravidlo „skutečně se nehýbe“, i v dotyku', { ent: 1 }, {}, { inContact: true, rule: 'moved' }], ['obránce nezakopaný, zakopává se i v dotyku', { ent: 0 }, {}, { inContact: true }]]) add('3b Zakopání −40 %, varianty pravidla (8 s)', n, { S: { order: 'hold', ...S }, B, mech: E(0.4, x) });
for (const [n, B, f] of [['B 1 armáda', {}, null], ['B kleště, zakopání platí všude', P2, { type: 'pincer', k: 0 }], ['B kleště, zakopání jen čelem', P2, { type: 'pincer', k: 0 }], ['B kleště, jen čelem + obklíčení k=0.5', P2, { type: 'pincer', k: 0.5 }]]) for (const pool of [false, true]) add('3c Protitah proti zakopání −40 %', `${n}${pool ? ', sdílená masa' : ''}`, { S: { order: 'hold', ent: 1 }, B, mech: { ...E(0.4, { frontOnly: n.includes('jen čelem') }), flank: f, pool } });
// --- 4 morálka
const M = (X, mf, x = {}) => ({ forestBoth: 1, pool: true, flank: { type: 'pincer', k: 0 }, morale: { X, mf, T: 8, speed: 1.25, deal: 0.25, regen: 1 / 30, ...x } });
for (const X of [0.3, 0.5, 0.7]) add('4a Morálka bez vlivu obklíčení (armáda se zlomí po ztrátě X síly)', `X=${X}`, { S: {}, B: {}, mech: M(X, 0) });
for (const mf of [0.5, 1, 2, 3]) add('4b Morálka X=0.5 + obklíčení ničí morálku ×(1+mf), sdílená masa', `mf=${mf}, S kleště`, { S: P2, B: {}, mech: M(0.5, mf) });
for (const [n, S, B] of [['S 1 armáda v B kleště', { order: 'hold' }, P2], ['S kleště v B 2 vedle sebe', P2, SIDE], ['S obchází za pochodu', MAN, {}]]) add('4c Morálka mf=2: protitahy', n, { S, B, mech: M(0.5, 2) });
// --- 5 náraz
const Ch = (c, dur, x = {}) => ({ forestBoth: 1, charge: { c, dur, recharge: 5, minMove: 6, ...x } });
for (const c of [0.5, 1, 2]) for (const d of [3, 6]) add('5a Náraz: S útočí, B stojí', `+${c * 100} % poškození po ${d} s`, { S: {}, B: { order: 'hold' }, mech: Ch(c, d) });
for (const c of [0.5, 1, 2]) for (const bo of ['hold', 'attack']) add('5b Náraz opakovaně (udeř 3 s, uteč, po 5 s znovu)', `+${c * 100} %, B ${bo === 'hold' ? 'stojí' : 'pronásleduje'}`, { S: { order: 'hitrun', hit: 3, rest: 5.2 }, B: { order: bo }, mech: Ch(c, 3), maxT: 3000 });
await suite(L, { n: 10 });
let md = ''; for (const g of [...new Set(L.map(c => c.g))]) md += `\n### ${g}\n` + table(suiteHead, L.filter(c => c.g === g).map(c => c.row));
fs.writeFileSync('results/e3.md', md); console.log(md);
