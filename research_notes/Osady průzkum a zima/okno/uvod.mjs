// Vyfotí úvodní nabídku, nápovědu a začátek hry v různých oknech a ohlásí, jestli se vejdou. node uvod.mjs 1440x860 1000x700
import { open, ADDRESS } from './okno.mjs';
await Promise.all(process.argv.slice(2).map(async (size, k) => {
  const [width, height] = size.split('x').map(Number), w = await open({ url: ADDRESS, port: 9420 + k, width, height }); await w.sleep(700);
  const fits = (id) => w.run(`const e = document.getElementById('${id}'), b = e.querySelector('.box').getBoundingClientRect(); return (b.top >= 0 && b.bottom <= innerHeight ? 'vejde se' : 'posouvá se (' + Math.round(b.height) + ' v okně ' + innerHeight + ')')`);
  console.log(size, 'úvod', await fits('start')); await w.shot(`uvod ${size}.jpg`);
  const at = async (sel) => w.run(`const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]`);
  await w.click(...await at('#pick-length button:last-child')); await w.click(...await at('#go')); for (let n = 0; n < 60; n++) { await w.sleep(200); if (await w.run('return T.ui.isRunning && T.S.time > 0.5')) break; } await w.sleep(400);
  console.log(size, 'bez limitu:', await w.run('return T.S.isEndless'), '|', await w.run(`return document.getElementById('banner').innerText.replace(/\\n+/g, ' | ')`)); await w.shot(`zacatek ${size}.jpg`);
  await w.key('F1'); await w.sleep(300); await w.shot(`napoveda ${size}.jpg`); if (w.errors.length) console.log(w.errors.slice(0, 2).join(' ')); await w.close();
}));
