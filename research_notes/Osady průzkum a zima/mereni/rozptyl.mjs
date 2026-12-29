// Jak velké rozdíly v zemi v zápasech vznikají: node rozptyl.mjs jmeno [jmeno...] (čte soubory po serie.mjs v aktuální složce)
import { readdirSync, readFileSync } from 'node:fs';
for (const name of process.argv.slice(2)) {
  const r = readdirSync('.').filter(f => f.startsWith(name + '.') && f.endsWith('.txt')).flatMap(f => readFileSync(f, 'utf8').split('\n').filter(l => l[0] === '{').map(l => JSON.parse(l)));
  const sd = v => Math.sqrt(v.reduce((a, b) => a + b * b, 0) / v.length).toFixed(1), at = k => r.filter(x => x.uz[k]).map(x => x.uz[k][0] - x.uz[k][1]);
  console.log(name.padEnd(12), r.length, 'zápasů; typický rozdíl země ve 3/5/8/11 min a na konci:', [0, 1, 2, 3].map(k => sd(at(k))).join(' / '), '/', sd(r.map(x => x.konec[0] - x.konec[1])));
}
