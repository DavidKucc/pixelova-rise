// Rozhoduje o vítězi místo hradu? Každou mapu zahraje víckrát s jinou náhodou: node spravedlnost.mjs od do kolikrát [hráčů]
import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const [,, from = '1', to = '14', times = '6', players = '2'] = process.argv, here = fileURLToPath(new URL('zapasy.mjs', import.meta.url)), jobs = [], rows = [];
for (let s = +from; s <= +to; s++) for (let n = 1; n <= +times; n++) jobs.push([s, n]);
const total = jobs.length, run = ([s, n]) => new Promise(done => { let text = ''; const c = spawn(process.execPath, [here, s, s, players], { env: { ...process.env, NAHODA: n } }); c.stdout.on('data', d => { text += d; }); c.stderr.on('data', d => { text += d; }); c.on('close', () => { const l = text.split('\n').find(l => l[0] === '{'); if (l) rows.push(JSON.parse(l)); else console.log('chyba', s, n, text.slice(0, 300)); done(); }); });
await Promise.all(Array.from({ length: Math.min(14, total) }, async () => { while (jobs.length) await run(jobs.shift()); }));
const maps = Map.groupBy(rows, r => r.s), avg = v => v.reduce((a, b) => a + b, 0) / v.length, spread = v => Math.sqrt(v.reduce((a, b) => a + (b - avg(v)) ** 2, 0) / Math.max(1, v.length - 1)), sum = [];
for (const [s, list] of [...maps].sort((a, b) => a[0] - b[0])) {
  if (+players === 2) { const d = list.map(r => r.konec[0] - r.konec[1]), w = list.filter(r => r.w === 0).length; sum.push({ d, w }); console.log(String(s).padStart(5), list[0].kraj.padEnd(16), `výhry prvního ${w} z ${list.length}, země navíc ${avg(d).toFixed(1)} ± ${(spread(d) / Math.sqrt(d.length)).toFixed(1)} %`); }
  else { const w = Array.from({ length: +players }, (_, k) => list.filter(r => r.w === k).length); sum.push({ w }); console.log(String(s).padStart(5), list[0].kraj.padEnd(16), 'výhry', w.join(':')); }
}
if (+players === 2) for (const [k, name] of [[1, 'v 5. minutě'], [2, 'v 8. minutě']]) {
  const groups = [...maps.values()].map(list => list.filter(r => r.uz[k]).map(r => r.uz[k][0] - r.uz[k][1])), ins = avg(groups.map(d => spread(d) ** 2)), mean = spread(groups.map(avg)) ** 2;
  console.log(`${name}: náhoda ±${Math.sqrt(ins).toFixed(1)} % země, vliv mapy ±${Math.sqrt(Math.max(0, mean - ins / +times)).toFixed(1)} %`);
}
if (+players === 2) {
  const inside = avg(sum.map(m => spread(m.d) ** 2)), means = spread(sum.map(m => avg(m.d))) ** 2, map = Math.sqrt(Math.max(0, means - inside / +times)), always = sum.filter(m => m.w === 0 || m.w === +times).length;
  console.log(`náhoda v jednom zápase ±${Math.sqrt(inside).toFixed(1)} % země, vliv mapy ±${map.toFixed(1)} %; na ${always} z ${sum.length} map vyhrál pokaždé ten samý (čistou náhodou by to bylo ${(sum.length * 2 * 0.5 ** +times).toFixed(1)}); lepší místo vyhrává ${Math.round(100 * avg(sum.map(m => Math.max(m.w, +times - m.w) / +times)))} %`);
}
