// Kdo jak rychle dobude osadu a co ho to stojí. Osada je spojená s hradem 42 políček za ní a nikdo jiný jí nepomáhá.
import { field } from './souboje.mjs'; import { step } from '../hra/js/sim/game.js'; import { S } from '../hra/js/sim/state.js'; import { createSquad, giveOrder } from '../hra/js/sim/squads.js'; import { addTown, militiaMax } from '../hra/js/sim/towns.js'; import { KINDS, castleMilitia } from '../hra/js/sim/config.js';
const LEVEL = { tábor: 12, vesnice: 24, městečko: 33 };
const feed = () => { for (const p of S.players) p.wood = p.iron = p.people = 300; }, run = (n) => { for (let k = 0; k < n; k++) { feed(); step(); } };
function siege(attackers, level, { guards = 0, craft = null, limit = 180 } = {}) {
  field(); S.towns.splice(S.towns.findIndex(t => t.owner === 1), 1); const castle = addTown(1, 210, 168, true); castle.reach = 41; const t = addTown(1, 168, 168); t.reach = LEVEL[level]; if (craft) { t.craft = craft; t.fort = craft === 'fort'; } run(30); t.reach = LEVEL[level]; t.militia = militiaMax(t);
  for (let g = 0; g < guards; g++) { const q = createSquad(1, 'spear', 168, 171); giveOrder(q, { type: 'garrison', id: t.id }); } run(60); t.militia = militiaMax(t);
  const start = t.militia, men = attackers.reduce((s, k) => s + KINDS[k].size, 0), had = { ...S.players[1] }, l = attackers.map((k, i) => createSquad(0, k, 168 - 16 + (i % 2) * 2, 168 - 5 + i * 5)); for (const q of l) giveOrder(q, { type: 'siege', id: t.id });
  let k = 0, first = null; for (; k < limit * 10 && t.owner === 1; k++) { const militia = t.militia; t.reach = LEVEL[level]; feed(); step(); if (first === null && t.militia < militia - 0.01) first = k; for (const q of l) if (S.squads.includes(q) && q.order.type === 'idle' && !q.inTown) giveOrder(q, { type: 'siege', id: t.id }); if (!l.some(q => S.squads.includes(q))) break; }
  const left = l.reduce((s, q) => s + (S.squads.includes(q) ? q.units : 0), 0); return { won: t.owner === 0, time: first === null ? null : (k - first) / 10, lost: men - left, men, start };
}
const say = (name, r) => console.log(name.padEnd(46), r.won ? `dobyto za ${r.time.toFixed(0).padStart(3)} s` : 'NEDOBYTO      ', ` padlo ${r.lost.toFixed(0).padStart(2)} z ${r.men}`, ` obránců bylo ${r.start.toFixed(0)}`), names = { spear: 'kopiníci', bow: 'lučištníci', horse: 'jezdci' };
for (const level of Object.keys(LEVEL)) for (const kind of ['spear', 'bow', 'horse']) say(`${level}: 1× ${names[kind]}`, siege([kind], level));
for (const kind of ['spear', 'bow', 'horse']) say(`městečko: 2× ${names[kind]}`, siege([kind, kind], 'městečko')); say('městečko: lučištníci a kopiníci', siege(['bow', 'spear'], 'městečko'));
for (const kind of ['spear', 'horse']) say(`pevnost: 2× ${names[kind]}`, siege([kind, kind], 'městečko', { craft: 'fort' })); say('pevnost: 2× lučištníci a 1× kopiníci', siege(['bow', 'bow', 'spear'], 'městečko', { craft: 'fort' })); say('pevnost: 3× kopiníci', siege(['spear', 'spear', 'spear'], 'městečko', { craft: 'fort' }));
for (const g of [1, 2]) { say(`městečko s posádkou ${g}× kopiníci: 2× kopiníci`, siege(['spear', 'spear'], 'městečko', { guards: g })); say(`městečko s posádkou ${g}× kopiníci: 3× kopiníci`, siege(['spear', 'spear', 'spear'], 'městečko', { guards: g })); say(`městečko s posádkou ${g}× kop.: 2× luk a 2× kop.`, siege(['bow', 'bow', 'spear', 'spear'], 'městečko', { guards: g })); }

/** Hrad bez pomoci zvenku. guards = kolik oddílů kopiníků je uvnitř, starve = vojáci stojí 14 políček od něj, kam hrad nedostřelí, a počkají, až mu dojdou obránci. */
function castle(attackers, year, { starve = false, guards = 0 } = {}) {
  field(); S.year = year; S.isEndless = year > 4; S.towns.splice(S.towns.findIndex(t => t.owner === 1), 1); const t = addTown(1, 168, 168, true); t.reach = 41; for (let g = 0; g < guards; g++) giveOrder(createSquad(1, 'spear', 168, 171), { type: 'garrison', id: t.id }); run(60); t.militia = militiaMax(t);
  const inside = () => S.squads.reduce((n, q) => n + (q.inTown === t.id ? q.units : 0), 0), start = t.militia + inside(), men = attackers.reduce((s, k) => s + KINDS[k].size, 0), l = attackers.map((kind, i) => { const a = i / attackers.length * 6.283; return createSquad(0, kind, 168 + Math.cos(a) * 14, 168 + Math.sin(a) * 14); });
  for (const q of l) giveOrder(q, starve ? { type: 'hold' } : { type: 'siege', id: t.id });
  let k = 0, storms = !starve; for (; k < 2400 && !S.players[1].out; k++) { feed(); step(); if (!storms && t.militia + inside() < 0.5) { storms = true; for (const q of l) giveOrder(q, { type: 'siege', id: t.id }); } if (!l.some(q => S.squads.includes(q))) break; }
  return { won: S.players[1].out, time: k / 10, lost: men - l.reduce((s, q) => s + (S.squads.includes(q) ? q.units : 0), 0), men, start };
}
console.log('\nHRAD: nejmíň kopiníků, kteří ho vezmou rovnou, a dva oddíly, které ho nechají vyhladovět');
for (const year of [1, 2, 3, 4, 5]) {
  let n = 1, r = null; for (; n <= 12; n++) { r = castle(Array(n).fill('spear'), year); if (r.won) break; }
  say(`${year}. rok, ${castleMilitia(year)} obránců: útok ${n}× kopiníci`, r); say(`${year}. rok: vyhladovění 2× kopiníci`, castle(['spear', 'spear'], year, { starve: true }));
}
for (const [year, guards] of [[2, 1], [3, 1], [3, 3], [4, 1], [4, 3]]) {
  let n = 1, r = null; for (; n <= 14; n++) { r = castle(Array(n).fill('spear'), year, { guards }); if (r.won) break; }
  say(`${year}. rok s posádkou ${guards}× kopiníci: útok ${n}× kopiníci`, r); say(`${year}. rok s posádkou ${guards}× kop.: vyhladovění 2× kop.`, castle(['spear', 'spear'], year, { starve: true, guards }));
}
