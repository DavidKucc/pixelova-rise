const { fight, breakeven } = await import('../harness/sim.mjs');
const base = { forestBoth: 1, solid: true, pool: true, capAdv: 2, flank: { type: 'pincer', k: 0.5, weight: 'mass', q: 0.33 }, ent: { max: 0.25, time: 8.33, rule: 'order', frontOnly: true }, forestArmy: 0.4, forestHoldOnly: 'pre' };
const H = { units: 200, order: 'hold', ent: 1, held: true }, wood = { type: 'disc', t: 1, add: 3 };
const waves = { mode: 'ambush', share1: 0.5, order1: 'attack', off: 150, wait: 70, k: 2 };
const ms = a => { const m = a.reduce((x, y) => x + y, 0) / a.length; return m.toFixed(2) + '±' + Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1)).toFixed(2); };
for (const [n, t] of [['les', wood], ['rovina', undefined]]) {
  for (const [bn, B] of [['jedna armáda', {}], ['dvě vlny po sobě', waves]]) {
    const spec = { S: H, B: { ...B }, D: 45, terrain: t, axis: true, maxT: 5000, idleMax: 400, mech: base };
    const be = []; for (let s = 0; s < 8; s++) be.push(breakeven({ ...spec, seed: s }, 0.5, 5));
    const f = []; for (const r of [1.5, 2]) { const g = []; for (let s = 0; s < 8; s++) g.push(fight({ ...spec, seed: s, B: { ...spec.B, units: 200 * r } })); f.push(`1:${r} S ${ms(g.map(x => x.s))} B ${ms(g.map(x => x.b))} vyhry ${g.filter(x => x.win > 0).length}/8`); }
    console.log(n, '|', bn, '| vyrovnáno', ms(be), '|', f.join(' | '));
  }
}
