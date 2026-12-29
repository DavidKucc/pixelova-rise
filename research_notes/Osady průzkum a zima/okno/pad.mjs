// Shodí prohlížeči grafiku v různých chvílích a zkontroluje, že se krajina i hrad samy vrátí. node pad.mjs
import { open, ADDRESS } from './okno.mjs';
const WHEN = ['v nabídce', 'při malování mapy', 've hře', 'v zimě', 'po konci zápasu'];
// Kolik různých barev je na plátně krajiny; prázdné má jednu, namalované přes 300
const COLORS = `return new Promise(done => requestAnimationFrame(() => { const s = document.createElement('canvas'); s.width = 96; s.height = 60; const x = s.getContext('2d', { willReadFrequently: true }), set = new Set(); try { x.drawImage(document.getElementById('ground'), 0, 0, 96, 60); } catch {} const d = x.getImageData(0, 0, 96, 60).data; for (let i = 0; i < d.length; i += 4) set.add((d[i] >> 3) << 10 | (d[i + 1] >> 3) << 5 | d[i + 2] >> 3); done(set.size); }))`;
// Kolik neprůhledných bodů je tam, kde má stát hrad
const CASTLE = `const h = T.S.towns.find(t => t.owner === 0 && t.isCastle), v = T.view, x = (h.x + .5 - v.x) * v.cell, y = (h.y + .5 - v.y) * v.cell, d = document.getElementById('world').getContext('2d').getImageData(Math.max(0, x - 60), Math.max(0, y - 90), 120, 100).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n++; return n`;
await Promise.all(WHEN.map(async (when, k) => {
  const port = 9400 + k, w = await open({ port }), { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
  const crash = () => new Promise(done => { const all = new WebSocket(webSocketDebuggerUrl); all.onopen = () => { all.send(JSON.stringify({ id: 1, method: 'Browser.crashGpuProcess' })); setTimeout(() => { all.close(); done(); }, 300); }; });
  const until = async (code, seconds) => { for (let t = 0; t < seconds * 10; t++) { if (await w.run(code)) return true; await w.sleep(100); } return false; };
  if (k === 0) await crash();
  await w.run(`document.getElementById('pick-seed').value = 5; document.getElementById('go').click()`);
  if (k === 1) await w.sleep(300); else { await until('return T.ui.isRunning && T.S.time > 0', 12); await w.sleep(800); }
  if (k === 3) { await w.run('T.skip(172 - T.S.time); T.settle()'); await w.sleep(1200); }
  if (k === 4) { await w.run('Object.assign(T.S.players[1].ai, { wait: 9999, raids: 0, treasure: 0, planAt: 9999 }); T.skip(2000)'); await w.sleep(800); }
  const before = Date.now(); if (k) await crash();
  await until(`return T.ui.isRunning && document.getElementById('loading').hidden && await (async () => { ${COLORS} })() > 60`, 15); const took = (Date.now() - before) / 1000;
  await w.sleep(900); const colors = await w.run(COLORS), castle = await w.run(CASTLE), isFine = colors > 60 && castle > 2500 && !w.errors.length;
  console.log(isFine ? '  ok ' : 'CHYBA', `pád ${when}:`.padEnd(24), `krajina ${colors} barev, hrad ${castle} bodů${k ? `, zpátky za ${took.toFixed(1)} s` : ''}`, w.errors.slice(0, 2).join(' ')); await w.close();
}));
