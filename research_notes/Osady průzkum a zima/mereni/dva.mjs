// Porovná oba hráče v sériích: node dva.mjs jmeno ... (co kdo založil, dobyl, ztratil; kolik měl země v čase)
import fs from 'node:fs';
for (const name of process.argv.slice(2)) {
  const r = fs.readdirSync('.').filter(f => f.startsWith(name + '.') && /\.\d+\.txt$/.test(f)).flatMap(f => fs.readFileSync(f, 'utf8').split('\n').filter(l => l[0] === '{').map(l => JSON.parse(l)));
  const avg = v => (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1), side = i => ['zalozeno', 'dobyto', 'pridano', 'zpustlo', 'hradeb', 'nalezy', 'padlo'].map(k => k + ' ' + avg(r.map(x => x[k][i]))).join(', ');
  const kinds = i => ['spear', 'bow', 'horse', 'scout'].map(k => k + ' ' + avg(r.map(x => x.druhy[i][k] || 0))).join(', ');
  console.log(name, r.length, 'zápasů'); for (const i of [0, 1]) console.log('  hráč', i + 1, '| země', [0, 1, 2, 3].map(m => avg(r.filter(x => x.uz[m]).map(x => x.uz[m][i]))).join('/'), 'konec', avg(r.map(x => x.konec[i])), '|', side(i), '|', kinds(i));
}
