// Projede zápas dvou počítačů a v zadaných časech udělá obrázek: node obrazky.mjs mapa cas:x:y:priblizeni:jmeno ...
import { open, ADDRESS } from './okno.mjs';
const [seed, ...list] = process.argv.slice(2), w = await open({ url: `${ADDRESS}?divak=1&mapa=${seed}${process.env.SOUPERU ? '&souperu=' + process.env.SOUPERU : ''}`, port: Number(process.env.PORT_OKNA) || 9342 });
for (let k = 0; k < 60; k++) { await w.sleep(300); if (await w.run(`return window.T && T.ui.isRunning === true`)) break; }
for (const item of list) {
  const [time, x, y, cell, name] = item.split(':');
  await w.run(`T.skip(${time} - T.S.time); T.ui.speed = 1;`);
  if (x === 'boj') await w.run(`const q = T.S.squads.filter(q => q.contactN > 0).sort((a, b) => b.contacts.length - a.contacts.length)[0] || T.S.squads[0]; T.lookAt(q.x, q.y, ${cell}, true);`);
  else await w.run(`T.lookAt(${x}, ${y}, ${cell}, true);`);
  await w.run('T.settle()'); await w.sleep(1500);
  await w.shot(`${name}.jpg`);
}
console.log(w.errors.slice(0, 6).join('\n'));
await w.close();
