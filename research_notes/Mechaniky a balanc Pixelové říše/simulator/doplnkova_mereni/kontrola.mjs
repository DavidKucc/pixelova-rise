const { breakeven } = await import('../harness/sim_odpoutani.mjs');
const m = { forestBoth: 1, solid: true, pool: true, capAdv: 2, flank: { type: 'pincer', k: 0.5, weight: 'mass', q: 0.33 }, ent: { max: 0.25, time: 8.33, rule: 'order', frontOnly: true }, forestArmy: 0.4, forestHoldOnly: 'pre', dmg: 0.25, leaveSpeed: 0.7, swampArmy: 0.25, swampSpeed: 0.5 };
const ms = a => { const m = a.reduce((x, y) => x + y, 0) / a.length; return m.toFixed(2) + '±' + Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1)).toFixed(2); };
const be = (spec, n = 10) => { const r = []; for (let s = 0; s < n; s++) r.push(breakeven({ maxT: 8000, D: 45, ...spec, mech: m, seed: s }, 0.4, 6)); return ms(r); };
const H = { units: 200, order: 'hold', ent: 1, held: true }, P = { mode: 'pincer', k: 2 }, wood = { type: 'disc', t: 1, add: 3 }, belt = { type: 'belt', t: 3, w: 16 };
const A = { units: 200, mode: 'ambush', k: 2, share1: 0.5, ent: 1, held: true, order1: 'ambush' }, MAIN = { order: 'attackMain' };
const pass = [{ type: 'corridor', w: 16, len: 20, u0: -20 - Math.round(Math.sqrt(100 / Math.PI)) }, wood];
const T = [['celne', { S: { units: 200 }, B: {} }], ['zakopane rovina/celne', { S: H, B: {} }], ['zakopane rovina/klest', { S: H, B: P }], ['klest na zakopaneho', { S: { units: 200, ...P }, B: { order: 'hold', ent: 1, held: true } }],
 ['klest na zakopaneho, ktery ma polovinu v zaloze', { S: { units: 200, ...P }, B: { ...A, units: undefined } }],
 ['bazina/celne', { S: H, B: {}, terrain: belt, axis: true, D: 55 }], ['bazina/klest', { S: H, B: P, terrain: belt, axis: true, D: 55 }],
 ['lecka/celne', { S: A, B: MAIN }], ['lecka/dve vedle sebe', { S: A, B: { mode: 'side', k: 2 } }], ['lecka/uhne', { S: { ...A, order1: 'hold' }, B: { order: 'evade' } }],
 ['les/celne', { S: H, B: {}, terrain: wood, axis: true }], ['les/klest', { S: H, B: P, terrain: wood, axis: true }], ['les za prusmykem/dve', { S: H, B: { mode: 'side', k: 2 }, terrain: pass, axis: true, D: 60 }]];
for (const [n, s] of T) console.log(n, be(s));
