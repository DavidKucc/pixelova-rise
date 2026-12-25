const { breakeven, fight } = await import('../harness/sim_odpoutani.mjs');
const base = (x={}) => ({ forestBoth: 1, solid: true, pool: true, capAdv: 2, flank: { type: 'pincer', k: 0.5, weight: 'mass', q: 0.33 }, ent: { max: 0.25, time: 8.33, rule: 'order', frontOnly: true }, forestArmy: 0.4, forestHoldOnly: 'pre', ...x });
const ms = a => { const m = a.reduce((x, y) => x + y, 0) / a.length; return m.toFixed(2) + '±' + Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1)).toFixed(2); };
const be = (spec, n = 8) => { const r = []; for (let s = 0; s < n; s++) r.push(breakeven({ maxT: 5000, B: {}, ...spec, seed: s }, 0.4, 6)); return ms(r); };
const LE = { units: 200, mode: 'ambush', k: 2, share1: 0.5, ent: 1, held: true, order1: 'hold' };
const H = { units: 200, order: 'hold', ent: 1, held: true };
for (const [ls, ll] of [[1, 1], [0.7, 1], [0.5, 1], [0.3, 1], [1, 1.5], [0.7, 1.5], [0.5, 1.5]]) { const m = base({ leaveSpeed: ls, leaveLoss: ll });
  const flee = []; for (let s = 0; s < 8; s++) flee.push(fight({ S: { units: 200, order: 'hitrun', hit: 5, rest: 1e9 }, B: { units: 300 }, maxT: 60, idleMax: 99, mech: m, seed: s }).sp * 100);
  console.log(`rychlost x${ls}, ztraty x${ll}: lecka v celne ${be({ S: LE, B: { order: 'attackMain' }, D: 45, mech: m })} | lecka v uhybajici ${be({ S: LE, B: { order: 'evade' }, D: 45, mech: m })} | zakopany v ze dvou stran ${be({ S: H, B: { mode: 'pincer', k: 2 }, D: 45, mech: m })} | utek po 5 s: zbyva ${ms(flee)} %`); }
