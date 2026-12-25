import { Worker } from 'node:worker_threads'; import os from 'node:os';
const ms = a => { const n = a.length, m = a.reduce((x, y) => x + y, 0) / n; return [m, Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / Math.max(1, n - 1))]; };
export async function runAll(cfgs, seeds) { // cfgs: [{name, spec, be?, seeds?}]
  const jobs = []; cfgs.forEach((c, ci) => { c.res = []; for (let s = 0; s < (c.seeds ?? seeds); s++) jobs.push({ id: jobs.length, ci, seed: s, spec: c.spec, be: c.be, lo: c.lo, hi: c.hi }); });
  const nw = Math.min(jobs.length, Math.max(2, os.cpus().length - 4)); let next = 0, done = 0;
  await new Promise((res, rej) => { for (let i = 0; i < nw; i++) { const w = new Worker(new URL('./worker.mjs', import.meta.url)); const feed = () => { if (next < jobs.length) w.postMessage(jobs[next++]); else w.terminate(); };
    w.on('error', rej); w.on('message', ({ id, r }) => { if (r.err) return rej(new Error(cfgs[jobs[id].ci].name + r.err)); cfgs[jobs[id].ci].res.push(r); if (++done === jobs.length) res(); feed(); }); feed(); } });
  for (const c of cfgs) { const f = k => ms(c.res.map(r => r[k])); c.n = c.res.length; if (c.be) c.agg = { be: f('be') }; else { c.agg = {}; for (const k of ['s', 'b', 'sp', 'bp', 't', 'L', 'flS', 'flB', 'shS', 'shB', 'passT', 'nocells']) c.agg[k] = f(k); c.agg.W = c.res.filter(r => r.win > 0).length; c.agg.L_ = c.res.filter(r => r.win < 0).length; c.agg.Dr = c.res.filter(r => r.win === 0).length; c.agg.ends = [...new Set(c.res.map(r => r.end))].join('/'); } }
  return cfgs;
}
export const pc = ([m, s]) => `${(100 * m).toFixed(1)}±${(100 * s).toFixed(1)}%`;
export const nm = ([m, s], d = 1) => `${m.toFixed(d)}±${s.toFixed(d)}`;
export const table = (h, rows) => '| ' + h.join(' | ') + ' |\n|' + h.map(() => '---').join('|') + '|\n' + rows.map(r => '| ' + r.join(' | ') + ' |').join('\n') + '\n';
export const fightRow = c => [c.name, c.n, `${c.agg.W}/${c.agg.Dr}/${c.agg.L_}`, pc(c.agg.sp), pc(c.agg.bp), nm(c.agg.t, 0), nm(c.agg.L)];
export const fightHead = ['Konfigurace', 'n', 'S výhra/remíza/prohra', 'přežije S', 'přežije B', 'doba dotyku [s]', 'průměrná fronta [hran]'];

// Sada 4 poměrů + vyrovnaný poměr pro jednu konfiguraci
export async function suite(list, { S = 200, n = 10, ratios = [1, 1.5, 2, 3] } = {}) {
  const cf = []; for (const c of list) { const u = c.spec.S.units ?? S; const mk = r => ({ ...c.spec, S: { ...c.spec.S, units: u }, B: { ...c.spec.B, units: u * r } });
    c.f = ratios.map(r => { const q = { name: c.name + ' ' + r, spec: mk(r) }; cf.push(q); return q; }); c.q = { name: c.name + ' be', spec: mk(1), be: true, lo: c.lo ?? 0.3, hi: c.hi ?? 8 }; cf.push(c.q); }
  await runAll(cf, n);
  const cell = q => { const a = q.agg; if (a.W === q.n) return `S ${pc(a.sp)}`; if (a.L_ === q.n) return `B ${pc(a.bp)}`; if (a.Dr === q.n) return a.ends.includes('kill') ? 'draw (both 0)' : `stalemate (S ${pc(a.sp)}, B ${pc(a.bp)})`; return `mixed: S wins ${a.W}, draw ${a.Dr}, B wins ${a.L_}`; };
  const be = q => { const [m, s] = q.agg.be; return m >= 7.9 ? '**>8**' : m <= 0.31 ? '**<0.3**' : `**${m.toFixed(2)}**±${s.toFixed(2)}`; };
  for (const c of list) c.row = [c.name, ...c.f.map(cell), c.f.map(q => q.agg.t[0].toFixed(0)).join('/'), be(c.q)];
  return list;
}
export const suiteHead = ['Configuration', '1:1', '1:1.5', '1:2', '1:3', 'contact time s (4 ratios)', 'break-even B:S'];
