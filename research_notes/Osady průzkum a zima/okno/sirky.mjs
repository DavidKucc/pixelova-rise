// Vyfotí rozehranou hru v různě širokých oknech a ohlásí panely, které se překrývají. node sirky.mjs 1440x860 1024x768 ...
import { open, ADDRESS } from './okno.mjs';
const FIND = `const ids = ['resources', 'middle', 'center', 'clock', 'goals', 'mapbox', 'selection', 'buttons', 'alerts'], box = ids.map(i => [i, document.getElementById(i)]).filter(([, e]) => e && !e.hidden && e.offsetWidth && e.offsetHeight).map(([i, e]) => [i, e.getBoundingClientRect()]), out = [];
  for (let a = 0; a < box.length; a++) { const p = box[a][1]; if (p.right > innerWidth + 1 || p.left < -1 || p.bottom > innerHeight + 1 || p.top < -1) out.push(box[a][0] + ' mimo okno'); for (let b = a + 1; b < box.length; b++) { const q = box[b][1]; if (p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom) out.push(box[a][0] + ' × ' + box[b][0]); } } return out.join(', ')`;
await Promise.all(process.argv.slice(2).map(async (size, k) => {
  const [width, height] = size.split('x').map(Number), w = await open({ url: `${ADDRESS}?mapa=41&sam=1&souperu=${k % 2 ? 3 : 1}`, port: 9360 + k, width, height });
  for (let n = 0; n < 60; n++) { await w.sleep(300); if (await w.run(`return !!window.T && T.ui.isRunning === true`)) break; }
  const report = async (name) => { const hits = await w.run(FIND); await w.shot(`sirka ${size} ${name}.jpg`); console.log(size, name.padEnd(7), hits || 'nic se nepřekrývá'); };
  await w.run(`T.skip(161.5); T.ui.selected.add(T.S.squads.find(q => q.owner === 0 && q.kind !== 'scout'))`); await w.sleep(4200); await report('zvěst'); // ohlášený poklad, vybraný oddíl
  await w.run(`T.skip(90); T.ui.selected.clear(); const t = T.S.towns.find(t => t.owner === 0 && !t.isCastle && !t.craft && t.reach > 20) || T.S.towns.find(t => t.owner === 0); T.ui.selected.add(t); T.S.players[0].wood = 300; T.S.players[0].iron = 100; T.lookAt(t.x, t.y, 11.5, true); T.ui.isPaused = true`); await w.sleep(900); await report('osada'); // panel osady s obory, pauza
  await w.run(`const t = [...T.ui.selected][0]; t.craft = 'market'; t.work = null`); await w.sleep(500); await report('trh');
  // nabídka na pravé tlačítko se musí celá vejít, i když je osada u kraje okna
  for (const [name, dx, dy] of [['střed', 0, 0], ['vlevo dole', 14, -9], ['vpravo nahoře', -14, 9]]) {
    await w.run(`const t = [...T.ui.selected][0]; T.town = t; T.ui.selected.clear(); T.lookAt(t.x + ${dx}, t.y + ${dy}, 11.5, true)`); await w.sleep(400);
    const [x, y] = await w.run(`return [(T.town.x + 0.5 - T.view.x) * T.view.cell / T.view.ratio, (T.town.y + 0.2 - T.view.y) * T.view.cell / T.view.ratio]`); await w.click(x, y, 'right'); await w.sleep(400);
    const said = await w.run(`const e = document.getElementById('popup'), r = e.getBoundingClientRect(); return e.hidden ? 'neotevřela se (' + (document.elementFromPoint(${x}, ${y})?.id || 'panel') + ')' : r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight ? 'přesahuje okno' : e.scrollHeight > e.clientHeight + 1 ? 'musí se posouvat (' + e.scrollHeight + ' > ' + e.clientHeight + ')' : 'celá v okně'`);
    console.log(size, 'nabídka ' + name, said); if (name === 'střed') await w.shot(`sirka ${size} nabidka.jpg`); await w.run('T.ui.selected.clear(); T.ui.selected.add(T.town)');
  }
  if (w.errors.length) console.log(size, w.errors.slice(0, 2).join(' ')); await w.close();
}));
