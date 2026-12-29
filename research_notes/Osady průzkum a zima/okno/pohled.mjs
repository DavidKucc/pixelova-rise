// Hra očima hráče, za kterého hraje počítač: najde zajímavé chvíle a vyfotí je. node pohled.mjs mapa [soupeřů] [jen,tyhle,chvíle]
import { open, ADDRESS } from './okno.mjs';
const [seed = '41', foes = '1', only = ''] = process.argv.slice(2), scenes = {
  zvest:     [9,  `T.until(() => T.S.treasure && !T.S.treasure.isOpen && T.S.untilChange < 47 && T.S.treasure, 840)`],
  zima:      [10, `T.until(() => T.S.winter && T.S.untilChange < 25 && T.S.squads.find(q => q.owner === 0 && q.kind !== 'scout' && T.map.terrain[Math.round(q.y) * T.map.N + Math.round(q.x)] === T.map.WATER), 840)`],
  misto:     [13, `T.until(() => T.S.places.find(p => p.owner === 0 && T.S.squads.some(q => q.owner === 0 && T.near(p, q, 14))), 840)`],
  poklad:    [14, `T.until(() => { const t = T.S.treasure; return t && t.isOpen && T.see(t) && T.S.squads.some(q => q.owner === 0 && T.near(t, q, 11)) && T.S.squads.some(q => q.owner > 0 && T.near(t, q, 13)) && t; }, 840)`],
  posadka:   [14, `T.until(() => T.S.towns.find(t => t.owner === 0 && t.guards > 0 && t.siegeBy > 0), 840)`],
  oblehani:  [13, `T.until(() => T.S.towns.find(t => t.siegeBy === 0 && t.owner > 0 && T.see(t) && t.militia > 4 && T.S.squads.filter(q => q.owner === 0 && T.near(t, q, 9)).length > 1), 840)`],
  drancuji:  [14, `T.until(() => T.S.towns.find(t => T.S.time - (t.plundered ?? -99) < 1 && T.see(t)), 840)`],
  odriznuti: [13, `T.until(() => T.S.towns.find(t => t.owner > 0 && !t.linked && T.see(t) && t.supplies > 5 && t.supplies < 24), 840)`],
  slabe:     [8,  `T.until(() => T.S.towns.find(t => t.owner > 0 && t.cuts > 0.04 * T.map.openCells && T.see(t)), 840)`],
  schovany:  [15, `T.until(() => T.S.squads.find(q => q.owner === 0 && T.vis.isHidden(q)), 840)`]
};
const w = await open({ url: `${ADDRESS}?mapa=${seed}&sam=1&souperu=${foes}`, port: Number(process.env.PORT_OKNA) || 9347, width: 1600, height: 900 });
for (const [name, [cell, code]] of Object.entries(scenes)) {
  if (only && !only.split(',').includes(name)) continue;
  await w.run(`T.begin({ foes: ${foes}, seed: ${seed}, isAuto: true }); T.ui.isRunning = true; T.ui.isEnded = false; T.vis = await import('/js/sim/vision.js'); T.map = await import('/js/sim/map.js'); T.near = (a, b, d) => Math.hypot(a.x - b.x, a.y - b.y) < d; T.see = (o) => T.vis.isSeen(0, o.x, o.y);
    T.until = (test, limit) => { while (T.S.time < limit && !T.S.over) { T.skip(0.5); const r = test(); if (r) return r; } return null; };`);
  const at = await w.run(`const o = ${code}; if (!o) return null; T.lookAt(o.x, o.y, ${cell}, true); T.settle(); T.ui.selected.clear(); if (o.id !== undefined) T.ui.selected.add(o); if (!['zvest', 'poklad'].includes('${name}')) (await import('/js/ui/hud.js')).resetHud(); return [Math.round(T.S.time), Math.round(o.x), Math.round(o.y)]`);
  if (!at) { console.log(name, 'nenalezeno'); continue; }
  await w.sleep(name === 'slabe' ? 1200 : 5200); await w.run('T.ui.isPaused = true'); await w.sleep(500); await w.shot(`p${seed} ${name}.jpg`); await w.run('T.ui.isPaused = false'); console.log(name, at.join(' '));
}
console.log(w.errors.slice(0, 5).join('\n')); await w.close();
