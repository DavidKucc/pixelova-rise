// Sečte výpisy zápasů: node souhrn.mjs jmeno ...
import fs from 'node:fs'; import { pathToFileURL } from 'node:url';
// Vzácná místa, obory, poklady: kolik jich je a jestli jejich držitel vyhrává
function extra(r, n, avg) {
  if (!r[0].mista) return '';
  const share = (test) => { const v = r.flatMap(x => Array.from({ length: n }, (_, i) => [test(x, i), x.w === i])).filter(([t]) => t); return `${Math.round(100 * v.filter(([, w]) => w).length / Math.max(1, v.length))}% z ${v.length}`; }, most = (k) => share((x, i) => (x.mista[i][k] || 0) > 0.35 && (x.mista[i][k] || 0) > 0.15 + Math.max(...x.mista.map((m, j) => j === i ? 0 : m[k] || 0)));
  return `místa (kdo ho držel nejdéle, vyhrál): pastviny ${most('pasture')}, lom ${most('quarry')}, pramen ${most('spring')}; víc pokladů než soupeř ${share((x, i) => x.poklady[i] > Math.max(...x.poklady.filter((_, j) => j !== i)))}, pokladů za zápas ${avg(r.map(x => x.poklady.reduce((a, b) => a + b, 0)))}
   obory na hráče: ${['fort', 'market', 'granary', 'barracks'].map(k => k + ' ' + avg(r.flatMap(x => x.obory.map(o => o[k] || 0)))).join(', ')}; kořist ${avg(r.flatMap(x => x.korist))} dřeva, v posádce průměrně ${avg(r.flatMap(x => x.posadky))} oddílu`;
}
export function summary(name) {
  const text = fs.readdirSync('.').filter(f => f.startsWith(name + '.') && /\.\d+\.txt$/.test(f)).map(f => fs.readFileSync(f, 'utf8')).join('\n'), bad = text.split('\n').find(l => /Error/.test(l)), r = text.split('\n').filter(l => l.startsWith('{')).map(l => JSON.parse(l)); if (!r.length) return name + ': nic ' + (bad || '');
  const q = (v, k) => { v = v.filter(x => x !== null && x !== undefined).sort((a, b) => a - b); return v.length ? v[Math.min(v.length - 1, Math.floor(v.length * k))] : '-'; }, avg = v => v.length ? +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(2) : '-', n = r[0].uz[0]?.length || 2, wins = Array.from({ length: n }, (_, i) => r.filter(x => x.w === i).length), led = k => { const v = r.map(x => x[k]).filter(x => x !== null); return v.length ? `${Math.round(100 * v.filter(Boolean).length / v.length)}% z ${v.length}` : '-'; }, ev = k => avg(r.map(x => x.ev[k] || 0)), how = {}, kinds = {};
  r.forEach(x => { how[x.jak] = (how[x.jak] || 0) + 1; x.druhy.forEach(d => Object.entries(d).forEach(([k, v]) => { kinds[k] = (kinds[k] || 0) + v; })); });
  const per = k => avg(r.flatMap(x => x[k])), land = i => { const v = r.map(x => x.uz[i]).filter(Boolean); return v.length ? avg(v.flat()) : '-'; };
  const gap = r.map(x => x.konec[0] - Math.max(...x.konec.slice(1))), mid = avg(gap), err = +(Math.sqrt(gap.reduce((s, g) => s + (g - mid) ** 2, 0) / Math.max(1, gap.length - 1) / gap.length)).toFixed(1), hits = r.flatMap(x => x.rany || []), group = (test) => { const v = hits.filter(test); return `${v.length}× soupeř −${avg(v.map(h => h[1]))} %, dobyvatel +${avg(v.map(h => h[2]))} %`; };
  return `${name}: ${r.length} zápasů, výhry ${wins.join(':')}, délka ${q(r.map(x => x.min), 0)}/${q(r.map(x => x.min), 0.5)}/${q(r.map(x => x.min), 0.999)} ${JSON.stringify(how)}${bad ? ' CHYBA ' + bad : ''}
   >>> první má na konci o ${mid} ± ${err} % země víc; slabých míst na hráče ${avg(r.map(x => x.slabych))}; do minuty po dobytí slabého místa ${group(h => h[0] >= 2.5)}; obyčejné osady ${group(h => h[0] < 2.5)}
   střet ${q(r.map(x => x.prvni), 0.5)}s, dotek ${q(r.map(x => x.dotek), 0.5)}s, plno ${q(r.map(x => x.plno), 0.5)}s (${r.filter(x => x.plno).length}), bojuje se ${avg(r.map(x => x.boj))}, ticho ${q(r.map(x => x.ticho), 0.5)}s, oddílů ${avg(r.map(x => x.oddilu))}
   země 3/5/8/11 min ${land(0)}/${land(1)}/${land(2)}/${land(3)}, vedoucí vyhraje ve 3.: ${led('led3')}, 5.: ${led('led5')}, 8.: ${led('led8')}, 10.: ${led('led10')}; vítěz ztrácel nejvíc ${q(r.map(x => x.dohnal), 0.5)} (max ${q(r.map(x => x.dohnal), 0.999)}) %, změn vedení ${avg(r.map(x => x.zmen))}, zlom ${avg(r.map(x => x.zlom))}
   na hráče: založeno ${per('zalozeno')}, dobyto ${per('dobyto')}, přidáno ${per('pridano')}, zpustlo ${per('zpustlo')}, hradeb ${per('hradeb')}, nálezů ${per('nalezy')}, padlo oddílů ${per('padlo')}; naverbováno ${Object.entries(kinds).map(([k, v]) => k + ' ' + (v / r.length / n).toFixed(1)).join(', ')}
   ${extra(r, n, avg)}
   za zápas: odříznutí ${ev('cut')}+${ev('cut*')}z, obléhání ${ev('siege')}+${ev('siege*')}z, dobytí ${ev('conquered')}+${ev('conquered*')}z, přepadených osadníků ${avg(r.map(x => (x.ev.robbed || 0) + (x.ev['robbed*'] || 0)))}, přepady ${ev('ambush')}, utopených ${ev('drowned')}; ${avg(r.map(x => x.sek))} s na zápas`;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) for (const n of process.argv.slice(2)) console.log(summary(n));
