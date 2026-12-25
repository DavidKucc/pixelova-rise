import { fight } from './sim.mjs';
// Regrese: prototyp s vypnutými mechanikami musí dát totéž co původní combat.js
let mx = 0; const t0 = performance.now();
for (const [s, b, so, bo, extra] of [[50, 50, 'attack', 'attack', {}], [200, 300, 'hold', 'attack', {}], [200, 400, 'attack', 'attack', { terrain: { type: 'forestRandom' } }], [300, 200, 'attack', 'hold', { smode: { mode: 'pincer', k: 2 } }]])
  for (let seed = 0; seed < 3; seed++) { const sp = o => ({ S: { units: s, order: so, ...(extra.smode || {}) }, B: { units: b, order: bo }, terrain: extra.terrain, seed, mech: { orig: o } }); const p = fight(sp(true)), q = fight(sp(false)); mx = Math.max(mx, Math.abs(p.s - q.s), Math.abs(p.b - q.b), Math.abs(p.t - q.t)); console.log(s, b, so, bo, seed, 'orig', p.s.toFixed(2), p.b.toFixed(2), p.t.toFixed(1), 'proto', q.s.toFixed(2), q.b.toFixed(2), q.t.toFixed(1), 'L', q.L.toFixed(1), 'share', q.shS.toFixed(2), q.shB.toFixed(2)); }
console.log('max odchylka', mx, 'ms/boj', (performance.now() - t0) / 24);
