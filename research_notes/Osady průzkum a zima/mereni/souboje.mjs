// Souboje na rovině: kdo vyhraje, kolik mu zbude a za jak dlouho.
import { startGame, step } from '../hra/js/sim/game.js'; import { S } from '../hra/js/sim/state.js'; import * as M from '../hra/js/sim/map.js'; import { createSquad, giveOrder, removeSquad } from '../hra/js/sim/squads.js'; import { preparePaths } from '../hra/js/sim/paths.js'; import { prepareLand } from '../hra/js/sim/land.js';
export function field(land = 0) { startGame({ seed: 1, players: [{}, {}] }); M.terrain.fill(0); M.solid.fill(0); M.land.fill(land); S.towns.forEach((t, k) => { t.x = t.y = k ? M.N - 12 : 12; }); preparePaths(); prepareLand(); S.finds = []; S.places = []; // hrady do rohů, ať nestřílejí
  for (const q of [...S.squads]) removeSquad(q); for (const p of S.players) p.people = 0; S.towns.forEach(t => { t.reach = 0.1; }); }
export function duel(a, b, { gap = 12, terrain, hold = false, time = 120, setup } = {}) {
  field(); if (terrain !== undefined) for (let y = 105; y < 135; y++) for (let x = 112; x < 135; x++) M.terrain[y * M.N + x] = terrain;
  const make = (list, side) => list.map(([kind, dx = 0, dy = 0], k) => createSquad(side, kind, 120 + (side ? 0 : -gap) + dx, 120 + dy + k * 0.01));
  const A = make(a, 0), B = make(b, 1); for (let k = 0; k < 60; k++) if (hold) step();
  for (const q of A) giveOrder(q, { type: 'attack', id: B[0].id }); if (!hold) for (const q of B) giveOrder(q, { type: 'attack', id: A[0].id });
  setup?.(A, B); let t = 0, met = null; const sum = l => l.reduce((s, q) => s + (S.squads.includes(q) ? q.units : 0), 0);
  while (t < time * 10 && sum(A) > 0 && sum(B) > 0) { step(); t++; if (met === null && A.some(q => q.contactN)) met = t; for (const q of A) if (q.order.type === 'idle') { const foe = B.find(o => S.squads.includes(o)); if (foe) giveOrder(q, { type: 'attack', id: foe.id }); } if (!hold) for (const q of B) if (q.order.type === 'idle') { const foe = A.find(o => S.squads.includes(o)); if (foe) giveOrder(q, { type: 'attack', id: foe.id }); } }
  return `${sum(A).toFixed(1)} : ${sum(B).toFixed(1)}  střet v ${met === null ? '-' : (met / 10).toFixed(1)} s, konec ${(t / 10).toFixed(1)} s`;
}
if (process.argv[1].endsWith('souboje.mjs')) {
  const K = ['spear', 'bow', 'horse']; for (const a of K) for (const b of K) console.log(a, 'x', b, duel([[a]], [[b]]));
  console.log('kopí x kopí v krytu', duel([['spear']], [['spear']], { hold: true })); console.log('kopí x kopí v lese', duel([['spear']], [['spear']], { hold: true, terrain: 1 })); console.log('jízda x luk v lese', duel([['horse']], [['bow']], { hold: true, terrain: 1 }));
  console.log('2 kopí x 1 kopí zepředu', duel([['spear', 0, -5], ['spear', 0, 5]], [['spear']])); console.log('2 kopí zepředu x stojící kopí', duel([['spear', 0, -3], ['spear', 0, 3]], [['spear']], { hold: true })); console.log('2 kopí ze dvou stran x stojící kopí', duel([['spear'], ['spear', 24]], [['spear']], { hold: true })); console.log('kopí a jízda do zad x stojící 2 kopí', duel([['spear'], ['horse', 24]], [['spear', 0, -3], ['spear', 0, 3]], { hold: true })); console.log('2 kopí x 2 kopí', duel([['spear', 0, -3], ['spear', 0, 3]], [['spear', 0, -3], ['spear', 0, 3]]));
  console.log('kopí+luk x 2 kopí', duel([['spear', 4], ['bow', -3]], [['spear', 0, -3], ['spear', 0, 3]])); console.log('kopí+luk x 2 jízdy', duel([['spear', 4], ['bow', -3]], [['horse', 0, -3], ['horse', 0, 3]])); console.log('kopí+luk x luk+jízda', duel([['spear', 4], ['bow', -3]], [['horse', -4], ['bow', 3]]));
}
