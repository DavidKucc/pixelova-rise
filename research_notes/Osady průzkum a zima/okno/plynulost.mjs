// Kolik snímků za vteřinu to dá na tomhle počítači: celá mapa, běžný pohled i detail, čtyři hráči, pozdní hra. node plynulost.mjs [mapa] [čas]
import { open, ADDRESS } from './okno.mjs';
const [seed = '41', time = '480'] = process.argv.slice(2), t0 = Date.now(), w = await open({ url: `${ADDRESS}?mapa=${seed}&sam=1&souperu=3`, port: Number(process.env.PORT_OKNA) || 9348, width: 1920, height: 1080 });
for (let k = 0; k < 90; k++) { if (await w.run(`return !!window.T && T.ui.isRunning === true`)) break; await w.sleep(100); }
console.log('od otevření stránky do hry', Date.now() - t0, 'ms (i se spuštěním prohlížeče)');
const t1 = Date.now(); await w.run(`T.skip(${time})`); console.log(`${time} s zápasu spočítáno za`, Date.now() - t1, 'ms');
const at = await w.run(`const t = T.S.towns.find(t => t.owner === 0 && t.isCastle) || T.S.towns[0], q = T.S.squads.filter(q => q.contactN > 0)[0] || t; return [Math.round(q.x), Math.round(q.y)]`);
for (const [name, cell] of [['celá mapa', 3.2], ['běžný pohled', 11.5], ['detail', 22]]) {
  const r = await w.run(`T.lookAt(${cell < 5 ? 'innerWidth, innerWidth' : at.join(', ')}, ${cell}, true); if (${cell} < 5) T.lookAt(168, 168, ${cell}, true); await new Promise(r => setTimeout(r, 700)); return new Promise(done => { let n = 0, last = performance.now(); const t0 = last, gaps = [], f = () => { const now = performance.now(); gaps.push(now - last); last = now; n++; if (now - t0 > 3000) { gaps.sort((a, b) => b - a); done([Math.round(n / (now - t0) * 1000), Math.round(gaps[0]), Math.round(gaps[Math.floor(gaps.length / 100)])]); } else requestAnimationFrame(f); }; requestAnimationFrame(f); })`);
  console.log(name.padEnd(13), r[0], 'snímků/s, nejdelší snímek', r[1], 'ms, setina snímků trvá přes', r[2], 'ms'); await w.shot(`f ${name}.jpg`);
}
console.log('oddílů', await w.run('return T.S.squads.length'), 'osad', await w.run('return T.S.towns.length'), w.errors.slice(0, 4).join('\n')); await w.close();
