// Připravená bitva u hradu a zakládání osady, ať je na obrázku vidět všechno důležité. node scena.mjs [mapa]
import { open, ADDRESS } from './okno.mjs';
const seed = process.argv[2] || '34', w = await open({ url: `${ADDRESS}?mapa=${seed}`, port: Number(process.env.PORT_OKNA) || 9343, width: 1600, height: 900 });
for (let k = 0; k < 60; k++) { await w.sleep(300); if (await w.run(`return !!window.T && T.ui.isRunning === true`)) break; }
await w.run(`T.towns = await import('/js/sim/towns.js'); T.paths = await import('/js/sim/paths.js'); T.home = T.S.towns.find(t => t.owner === 0 && t.isCastle); document.getElementById('banner').click();`); await w.sleep(700);
// zakládání osady: místo na okraji kraje, kam se vejde a kde je vidět i myš s cenou
const site = await w.run(`T.ui.speed = 1; T.lookAt(T.home.x + 6, T.home.y + 2, 11.5, true); let best = null; for (let d = 24; d < 36; d++) for (let a = 0; a < 6.28; a += 0.1) { const x = Math.round(T.home.x + Math.cos(a) * d), y = Math.round(T.home.y + Math.sin(a) * d), px = (x - T.view.x) * T.view.cell, py = (y - T.view.y) * T.view.cell; if (px > 420 && px < 1200 && py > 260 && py < 620 && !T.towns.placeRefusal(0, x, y) && (!best || Math.abs(px - 1100) < Math.abs(best[0] - 1100))) best = [px, py]; } return best`);
await w.key('KeyB', 'b'); await w.mouse('mouseMoved', ...site, 'none'); await w.sleep(1300); await w.shot('zakladani.jpg'); await w.key('Escape');
// bitva dvou smíšených vojsk na louce u hradu
await w.run(`T.skip(30); const S = T.S, c = T.paths.nearestStandable(T.home.x + 34, T.home.y + 6, 4), put = (o, k, dx, dy) => { const p = T.paths.nearestStandable(c.x + dx, c.y + dy, 3); return T.createSquad(o, k, p.x, p.y); };
  const a = [put(0, 'spear', -7, -4), put(0, 'spear', -7, 4), put(0, 'bow', -14, 0), put(0, 'horse', -3, -13)], b = [put(1, 'spear', 5, -4), put(1, 'spear', 5, 4), put(1, 'bow', 13, 0), put(1, 'horse', 10, 10)];
  T.skip(0.5); const go = (q, o) => T.giveOrder(q, { type: 'attack', id: o.id }); go(a[0], b[0]); go(a[1], b[1]); go(a[2], b[1]); go(a[3], b[0]); go(b[0], a[0]); go(b[1], a[1]); go(b[3], a[1]); for (const q of a) T.ui.selected.add(q); T.lookAt(c.x, c.y, 17, true); T.skip(3.5)`);
await w.sleep(2200); await w.run('T.ui.isPaused = true'); await w.sleep(700); await w.shot('bitva.jpg');
console.log(w.errors.slice(0, 6).join('\n')); await w.close();
