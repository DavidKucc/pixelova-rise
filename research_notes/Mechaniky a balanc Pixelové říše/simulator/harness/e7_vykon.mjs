// Cena jednoho kroku simulace, jedno vlákno
import { A, G, gameState, resolveFrontCombat, mechCombat, DEF, C } from './sim.mjs'; import fs from 'node:fs'; import os from 'node:os';
const q = (a, p) => a.slice().sort((x, y) => x - y)[Math.floor(p * (a.length - 1))];
function world(n, units, touching) { G.resetGrid(); A.resetArmies(); gameState.players = {}; for (let p = 0; p < 4; p++) gameState.players['p' + p] = { index: p, activeExpeditions: [] };
  const r = Math.sqrt(Math.min(1500, units / 2) / Math.PI), side = Math.ceil(Math.sqrt(n / 2)), out = [], sp = Math.min(380 / side, 4 * r + 24);
  for (let i = 0; i < n; i++) { const pair = i >> 1, cx = 200 + ((pair % side) - (side - 1) / 2) * sp, cy = 200 + (Math.floor(pair / side) - (Math.ceil(n / 2 / side) - 1) / 2) * (2 * r + 6); const d = touching ? r * 0.8 : r + 3; const x = cx + (i & 1 ? d : -d);
    const e = { id: i, x, y: cy, unitsLeft: units, code: (i & 1) + 1, ent: 1, chT: 0, rout: 0, arrived: true, lx: x, ly: cy }; out.push(e); gameState.players['p' + (i & 1)].activeExpeditions.push(e); } return out; }
const P = { ...DEF, forestBoth: 1, pool: true, flank: { type: 'pincer', k: 0.5, weight: 'mass' }, ent: { max: 0.3, time: 8, frontOnly: true } };
const FULL = { ...DEF, forestBoth: 1, pool: true, solid: true, capAdv: 2, flank: { type: 'pincer', k: 0.5, weight: 'mass' }, ent: { max: 0.25, time: 8.33, frontOnly: true }, forestArmy: 0.4, engaged: { mode: 'cap', K: 20, per: 'total' } };
const variants = { 'flank by spread of directions': { ...DEF, forestBoth: 1, flank: { type: 'spread', k: 0.5 } }, 'full package A+B+C+D+E with x2 cap': FULL, 'prototyp, vše vypnuto': { ...DEF }, 'jen kleště': { ...DEF, flank: P.flank, forestBoth: 1 }, 'kleště + sdílená masa + zakopání': P, '+ terén podle armády (les, bažina, kopec)': { ...P, forestArmy: 0.25, swampArmy: 0.5, hillArmy: 0.2 }, 'obrys v dotyku (outline)': { ...DEF, flank: { type: 'outline', k: 1 } } };
const rows = []; const STEPS = 400, WARM = 150;
for (const [n, u, touch] of [[2, 200, true], [8, 2400, false], [8, 2400, true], [8, 3000, true], [40, 200, true], [40, 3000 / 4, true]]) {
  const m = {}; const rec = (k, v) => (m[k] ??= []).push(v); let cells = 0, edges = 0;
  const w = world(n, u, touch);
  for (let s = 0; s < STEPS; s++) { for (const e of w) { e.unitsLeft = u; e.x += Math.sin(s / 7) * 0.2; }
    let t = performance.now(); const fr = A.stepArmies(); let d = performance.now() - t; if (s >= WARM) rec('step', d);
    cells = w.reduce((a, e) => a + e.cells.length, 0); edges = fr.length / 3;
    t = performance.now(); resolveFrontCombat(fr, 0.1); d = performance.now() - t; if (s >= WARM) rec('orig', d);
    for (const [k, v] of Object.entries(variants)) { for (const e of w) e.unitsLeft = u; t = performance.now(); mechCombat(w, v, 0.1); d = performance.now() - t; if (s >= WARM) rec(k, d); } }
  const f = k => `${q(m[k], 0.5).toFixed(3)} / ${q(m[k], 0.95).toFixed(3)}`;
  rows.push([`${n} armád po ${u} jedn. (${cells} buněk, ${edges} hran)`, f('step'), f('orig'), ...Object.keys(variants).map(f)]); }
const h = ['situace', 'stepArmies (dnes)', 'resolveFrontCombat (dnes)', ...Object.keys(variants)];
const md = `\n### Výkon, medián / 95. percentil v ms na krok (n=${STEPS - WARM} kroků, ${os.cpus()[0].model.trim()}, Node ${process.version})\n| ${h.join(' | ')} |\n|${h.map(() => '---').join('|')}|\n` + rows.map(r => '| ' + r.join(' | ') + ' |').join('\n') + '\n';
fs.writeFileSync('results/e7.md', md); console.log(md);
