// Všech 12 krajů vedle sebe tak, jak je kreslí hra: node kraje.mjs [soubor.jpg]. První číslo mapy, které do kraje padne, najde samo.
import fs from 'node:fs'; import { open, ADDRESS } from './okno.mjs'; import { regionOf } from '../hra/js/sim/generate.js';
const seeds = new Map(); for (let s = 1; seeds.size < 12 && s < 500; s++) { const r = regionOf(s); if (!seeds.has(r)) seeds.set(r, s); }
const w = await open({ url: ADDRESS, port: Number(process.env.PORT_OKNA) || 9344, width: 1000, height: 700 });
await w.run(`T.g = await import('/js/view/ground.js'); T.m = await import('/js/sim/map.js'); T.names = await import('/js/view/names.js'); T.sheet = document.createElement('canvas'); T.sheet.width = 4 * 352 + 16; T.sheet.height = 3 * 384 + 16; const c = T.sheet.getContext('2d'); c.fillStyle = '#1b2633'; c.fillRect(0, 0, T.sheet.width, T.sheet.height);`);
let k = 0;
for (const [name, seed] of seeds) {
  await w.run(`T.begin({ foes: 1, seed: ${seed}, isWatching: true }); const c = T.sheet.getContext('2d'), x = 16 + ${k % 4} * 352, y = 16 + ${Math.floor(k / 4)} * 384; c.drawImage(T.g.smallMap(false), x, y);
    for (const p of T.S.homes) { const i = T.S.homes.indexOf(p); c.fillStyle = '#fff'; c.beginPath(); c.arc(x + p.x, y + p.y, 8, 0, 7); c.fill(); c.fillStyle = T.S.players[i].color; c.beginPath(); c.arc(x + p.x, y + p.y, 6, 0, 7); c.fill(); }
    for (const p of T.S.places) { c.save(); c.translate(x + p.x, y + p.y); c.rotate(Math.PI / 4); c.fillStyle = '#1b2633'; c.fillRect(-6, -6, 12, 12); c.fillStyle = '#ffd75e'; c.fillRect(-4, -4, 8, 8); c.restore(); }
    c.fillStyle = '#fff6dc'; c.font = '600 19px "Palatino Linotype", Georgia, serif'; c.fillText(T.S.region, x + 2, y + 336 + 24); return T.S.region`);
  k++;
}
const data = await w.run(`return T.sheet.toDataURL('image/jpeg', 0.88)`); fs.writeFileSync(process.argv[2] || 'kraje.jpg', Buffer.from(data.split(',')[1], 'base64')); console.log([...seeds].map(([n, s]) => `${n} ${s}`).join(', '), w.errors.slice(0, 3).join('\n')); await w.close();
