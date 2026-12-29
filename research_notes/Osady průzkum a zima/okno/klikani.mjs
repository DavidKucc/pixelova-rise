// Projde ovládání jako hráč: skutečné kliky a klávesy. Vypíše, co sedí a co ne. node klikani.mjs [mapa]
import { open, ADDRESS } from './okno.mjs';
const seed = process.argv[2] || '41', w = await open({ url: ADDRESS, port: Number(process.env.PORT_OKNA) || 9346 });
let bad = 0; const check = (name, ok, more = '') => { console.log(ok ? '  ok ' : 'CHYBA', name, ok ? '' : more); if (!ok) bad++; };
const center = (sel) => w.run(`const e = document.querySelector(${JSON.stringify(sel)}); if (!e || e.closest('[hidden]')) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]`);
const press = async (sel, name = sel) => { const p = await center(sel); if (!p) return check('na obrazovce je ' + name, false); await w.click(...p); await w.sleep(220); };
const started = async () => { for (let k = 0; k < 60; k++) { await w.sleep(150); if (await w.run(`return T.ui.isRunning && T.S.time > 0 && !T.S.over && document.getElementById('over').hidden`)) return true; } return false; };
await w.run(`document.getElementById('pick-seed').value = ${seed}`);
await press('#go'); check('hra běží po kliknutí na Hrát', await started());
await w.run(`T.towns = await import('/js/sim/towns.js'); T.paths = await import('/js/sim/paths.js'); T.vis = await import('/js/sim/vision.js'); T.map = await import('/js/sim/map.js');
  T.home = T.S.towns.find(t => t.owner === 0 && t.isCastle); T.free = (dx, dy) => { const p = T.paths.nearestStandable(T.home.x + dx, T.home.y + dy, 3); return [p.x, p.y]; };`);
const at = (x, y) => w.run(`return [(${x} + 0.5 - T.view.x) * T.view.cell / T.view.ratio, (${y} + 0.5 - T.view.y) * T.view.cell / T.view.ratio]`), spot = async (dx, dy) => { const p = await w.run(`return T.free(${dx}, ${dy})`); return [...p, ...await at(...p)]; };
check('na začátku se ohlásí kraj', await w.run(`return !document.getElementById('banner').hidden && document.getElementById('banner').textContent.includes(T.S.region)`));
await press('#banner'); check('klik ohlášení zavře', await w.run(`return document.getElementById('banner').hidden`));
await w.run(`T.S.players[1].ai.wait = 9999; T.S.players[1].ai.raids = 0; T.S.players[1].ai.treasure = 0; T.S.players[1].ai.planAt = 9999; for (const q of T.S.squads) if (q.owner === 1) T.S.squads.splice(T.S.squads.indexOf(q), 1)`); // soupeř zkoušku neruší
await w.sleep(1500); // zvěd odjede a jeho štítek nebude překážet
// výběr oddílu kliknutím
const q = await w.run(`const q = T.S.squads.find(q => q.owner === 0 && q.kind === 'spear'); return [q.id, q.x, q.y]`);
await w.click(...await at(q[1], q[2])); await w.sleep(200);
check('klik vybere oddíl', await w.run(`return [...T.ui.selected].length === 1 && [...T.ui.selected][0].id === ${q[0]}`));
const go = await spot(16, 12); await w.click(go[2], go[3], 'right'); await w.sleep(300);
check('pravé tlačítko pošle oddíl', await w.run(`const q = [...T.ui.selected][0]; return q.order.type === 'move' && Math.abs(q.order.x - ${go[0]}) < 2`));
// rámeček
const [ax, ay] = await at(await w.run('return T.home.x - 14'), await w.run('return T.home.y - 14')), [bx, by] = await at(await w.run('return T.home.x + 22'), await w.run('return T.home.y + 20'));
const drag = async (x0, y0, x1, y1, button = 'left') => { await w.mouse('mouseMoved', x0, y0, 'none'); await w.mouse('mousePressed', x0, y0, button); for (let k = 1; k <= 6; k++) await w.mouse('mouseMoved', x0 + (x1 - x0) * k / 6, y0 + (y1 - y0) * k / 6, button); await w.sleep(120); return async () => { await w.mouse('mouseReleased', x1, y1, button); await w.sleep(150); }; };
let drop = await drag(ax, ay, bx, by); await w.shot('u2 ramecek.jpg'); await drop();
check('rámeček vybere vojáky', await w.run(`return [...T.ui.selected].length >= 2 && [...T.ui.selected].every(q => q.kind === 'spear')`), await w.run(`return [...T.ui.selected].map(q => q.kind).join()`));
// pauza a rozkaz v ní, řada
await w.key('Space', ' '); await w.sleep(200); const t1 = await w.run('return T.S.time'); await w.sleep(500);
check('mezerník zastaví čas', t1 === await w.run('return T.S.time'));
const [cx, cy] = await at(await w.run('return T.home.x + 18'), await w.run('return T.home.y - 8')), [dx, dy] = await at(await w.run('return T.home.x + 18'), await w.run('return T.home.y + 12'));
drop = await drag(cx, cy, dx, dy, 'right'); await w.shot('u3 rada.jpg'); await drop();
check('tažení pravým rozestaví oddíly do řady', await w.run(`const l = [...T.ui.selected].map(q => q.order.y).sort((a, b) => a - b); return l[l.length - 1] - l[0] > 12`), await w.run(`return JSON.stringify([...T.ui.selected].map(q => q.order))`));
await w.key('Digit1', '1', 2); await w.key('Escape'); await w.sleep(100); check('Escape zruší výběr', await w.run('return T.ui.selected.size === 0')); await w.key('Digit1', '1'); await w.sleep(100); check('číslo vyvolá skupinu', await w.run('return T.ui.selected.size >= 2'));
// řada rozkazů se Shiftem (v pauze, ať se nic nesplní dřív)
const shift = async (x, y) => { await w.mouse('mouseMoved', x, y, 'none', 8); await w.mouse('mousePressed', x, y, 'right', 8); await w.mouse('mouseReleased', x, y, 'right', 8); await w.sleep(120); };
const p1 = await spot(20, -6), p2 = await spot(18, 9), p3 = await spot(10, 16); await w.click(p1[2], p1[3], 'right'); await shift(p2[2], p2[3]); await shift(p3[2], p3[3]); await w.sleep(200);
check('Shift a pravé tlačítko řadí rozkazy', await w.run(`return [...T.ui.selected].every(q => q.next.length === 2 && q.order.type === 'move')`), await w.run(`return JSON.stringify([...T.ui.selected].map(q => [q.order, ...q.next].map(o => [Math.round(o.x), Math.round(o.y)])))`));
await w.shot('u9 rada rozkazu.jpg');
check('panel říká, kolik rozkazů zbývá', await w.run(`return document.getElementById('selection').textContent.includes('Pak ještě 2 rozkazy')`));
await w.key('Space', ' ');
// osada
const site = await w.run(`for (let d = 26; d < 34; d++) for (let a = 0; a < 6.28; a += 0.2) { const x = Math.round(T.home.x + Math.cos(a) * d), y = Math.round(T.home.y + Math.sin(a) * d), px = (x - T.view.x) * T.view.cell / T.view.ratio, py = (y - T.view.y) * T.view.cell / T.view.ratio; if (px > 300 && px < 1130 && py > 200 && py < 620 && !T.towns.placeRefusal(0, x, y)) return [x, y]; } return null`);
check('v okolí hradu je místo na osadu', !!site);
await w.key('KeyB', 'b'); const [ox, oy] = await at(...site); await w.mouse('mouseMoved', ox, oy, 'none'); await w.sleep(700); await w.shot('u4 osada.jpg');
await w.click(ox, oy); await w.sleep(300);
check('osadníci vyrazili', await w.run('return T.S.wagons.filter(w => w.owner === 0).length === 1 && !T.ui.isFounding'));
await w.key('KeyQ', 'q'); await w.key('KeyR', 'r'); await w.sleep(300);
check('nábor z klávesnice', await w.run(`return T.S.players[0].queue.map(q => q.kind).join() === 'spear,scout'`), await w.run(`return JSON.stringify(T.S.players[0].queue)`));
// karta myší: nápověda a klik
await w.mouse('mouseMoved', ...await center('#card-bow'), 'none'); await w.sleep(400); check('karta ukáže vysvětlení', await w.run(`return !document.getElementById('tip').hidden && document.getElementById('tip').textContent.includes('Lučištníci')`)); await w.shot('u5 karta.jpg');
await press('[data-queue="1"]', 'fronta náboru'); check('klik na frontu nábor zruší', await w.run(`return T.S.players[0].queue.length === 1`));
// osada: výběr, obor myší, tržiště, nováčci
await w.run(`T.skip(45); T.lookAt(T.home.x + 4, T.home.y + 6, 11.5, true)`); check('řada rozkazů se splnila', await w.run(`return T.S.squads.filter(q => q.owner === 0 && q.kind === 'spear').some(q => q.next.length === 0 && Math.hypot(q.x - ${p3[0]}, q.y - ${p3[1]}) < 9)`), await w.run(`return JSON.stringify(T.S.squads.filter(q => q.owner === 0).map(q => [q.kind, Math.round(q.x), Math.round(q.y), q.order.type, q.next.length]))`)); await w.sleep(500);
const town = await w.run(`const t = T.S.towns.find(t => t.owner === 0 && !t.isCastle); return t && [t.x, t.y, t.id]`); check('osada stojí', !!town);
await w.run(`const t = T.S.towns.find(t => t.id === ${town[2]}); t.reach = 24; T.skip(2); T.S.players[0].iron = 90; T.S.players[0].wood = 400; T.lookAt((t.x + T.home.x) / 2, (t.y + T.home.y) / 2 + 6, 11.5, true)`); await w.sleep(400);
await w.click(...await at(town[0], town[1])); await w.sleep(250); check('klik vybere osadu', await w.run(`return [...T.ui.selected][0]?.id === ${town[2]}`)); await w.shot('u6 osada vybrana.jpg');
await w.mouse('mouseMoved', ...await center('[data-kind="market"]'), 'none'); await w.sleep(300); check('obor ukáže, co dělá', await w.run(`return document.getElementById('tip').textContent.includes('Tržiště')`));
await press('[data-kind="market"]', 'tlačítko Tržiště'); check('klik postaví tržiště', await w.run(`return [...T.ui.selected][0].work?.kind === 'market'`)); await w.key('KeyY', 'y'); await w.sleep(150); check('nováčci sem', await w.run(`return T.S.players[0].rally === ${town[2]}`));
await w.run('T.skip(12)'); await w.sleep(300); check('tržiště stojí', await w.run(`return [...T.ui.selected][0].craft === 'market'`)); await press('[data-act="trade"][data-n="1"]', 'volba obchodu'); check('klik změní, co se mění', await w.run(`return [...T.ui.selected][0].trade === 1`)); await w.shot('u10 trziste.jpg');
const iron = await w.run('return T.S.players[0].iron'); await w.run('T.skip(20)'); check('tržiště vyrábí železo ze dřeva', await w.run(`return T.S.players[0].iron > ${iron} + 3`));
// posádka
await w.key('KeyA', 'a'); await w.sleep(100); await w.click(...await at(town[0], town[1]), 'right'); await w.sleep(200); await w.run('T.skip(30)'); await w.sleep(300);
check('kopiníci se schovají v osadě', await w.run(`return T.S.squads.filter(q => q.inTown === ${town[2]}).length === 2`), await w.run(`return JSON.stringify(T.S.squads.filter(q => q.owner === 0).map(q => [q.kind, q.order.type, q.inTown]))`)); await w.shot('u11 posadka.jpg');
await w.key('KeyA', 'a'); await w.sleep(100); check('A posádku nevytáhne', await w.run(`const own = T.S.squads.filter(q => q.owner === 0 && q.kind !== 'scout'); return T.ui.selected.size === own.length - 2 && ![...T.ui.selected].some(q => q.inTown)`), await w.run(`return JSON.stringify(T.S.squads.filter(q => q.owner === 0).map(q => [q.kind, q.inTown, T.ui.selected.has(q)]))`)); await w.key('Escape');
await w.click(...await at(town[0], town[1])); await w.sleep(200); await press('[data-act="guards"]', 'Vybrat posádku'); check('tlačítko vybere posádku', await w.run(`return T.ui.selected.size === 2 && [...T.ui.selected].every(q => q.inTown)`));
await w.click(p2[0] ? (await at(p2[0], p2[1]))[0] : 0, (await at(p2[0], p2[1]))[1], 'right'); await w.sleep(200); await w.run('T.skip(4)'); check('pravé tlačítko posádku pošle ven', await w.run(`return !T.S.squads.some(q => q.owner === 0 && q.inTown)`));
// zima, zvěst a poklad
await w.run('T.skip(161 - T.S.time)'); await w.sleep(500); check('zvěst o pokladu se ohlásí', await w.run(`return document.getElementById('banner').textContent.includes('Zvěst o pokladu') && !document.getElementById('treasure').hidden`)); await w.shot('u12 zvest.jpg');
const look = () => w.run(`return [T.view.x + T.view.width / T.view.cell / 2, T.view.y + T.view.height / T.view.cell / 2]`), isAt = async (x, y, by = 14) => { const v = await look(); return Math.hypot(v[0] - x, v[1] - y) < by; }, chest = await w.run('return [T.S.treasure.x, T.S.treasure.y]');
await press('#treasure', 'štítek pokladu'); await w.sleep(900); check('klik na štítek skočí k pokladu', await isAt(...chest), JSON.stringify([await look(), chest])); await w.key('KeyG', 'g'); await w.sleep(900); check('G skočí k hradu', await isAt(...await w.run('return [T.home.x, T.home.y]'), 25)); await w.key('KeyP', 'p'); await w.sleep(900); check('P skočí k pokladu', await isAt(...chest));
await w.run(`const s = T.free(12, 12), q = T.createSquad(0, 'horse', ...s); q.x = ${chest[0]} - 2; q.y = ${chest[1]}; q.post = { x: q.x, y: q.y }; T.skip(T.S.untilChange + 1.5)`); await w.sleep(400); await w.shot('u13 kope se.jpg'); const had = await w.run('return T.S.players[0].wood'); await w.run('T.skip(9)'); check('oddíl poklad vykope', await w.run(`return T.S.treasure === null && T.S.players[0].treasures === 1 && T.S.players[0].wood > ${had} + 60`), await w.run('return JSON.stringify(T.S.treasure)'));
// mapka, nápověda
await press('#minimap', 'mapka'); await w.sleep(100); check('mapka skočí doprostřed', await isAt(await w.run('return T.map.N / 2'), await w.run('return T.map.N / 2'), 4));
await w.key('F1'); await w.sleep(300); check('F1 otevře nápovědu a zastaví hru', await w.run(`return !document.getElementById('help').hidden && T.ui.isPaused`)); await w.shot('u7 napoveda.jpg'); await w.run(`document.getElementById('help-close').click()`); await w.sleep(200); check('zavření nápovědy hru pustí', await w.run(`return document.getElementById('help').hidden && !T.ui.isPaused`));
// konec: nová mapa, stejná mapa, nabídka
const end = async () => { await w.run('T.skip(1200)'); await w.sleep(600); return w.run(`return !document.getElementById('over').hidden`); }, map = () => w.run('return JSON.stringify([T.S.seed, T.S.region])');
check('na konci se ukáže výsledek', await end()); await w.shot('u8 konec.jpg'); const first = JSON.parse(await map());
await press('#again'); check('Nová mapa spustí další hru', await started()); const second = JSON.parse(await map()); check('druhá mapa je v jiném kraji', second[0] !== first[0] && second[1] !== first[1], JSON.stringify([first, second]));
await end(); await press('#same'); check('Tahle mapa znovu', await started() && await map() === JSON.stringify(second)); await end(); await press('#menu'); check('Nabídka vrátí úvod', await w.run(`return !document.getElementById('start').hidden`));
check('délka zápasu jde vybrat', await w.run(`return document.querySelectorAll('#pick-length button').length === 2`)); await press('#pick-length button:last-child', 'Do posledního hradu');
await w.run(`document.getElementById('pick-seed').value = ''`); await press('#go'); check('bez čísla se vybere nová mapa', await started() && JSON.parse(await map())[1] !== second[1], await map()); check('zápas do posledního hradu nemá limit', await w.run('return T.S.isEndless === true') && !(await w.run(`return document.getElementById('season-name').textContent`)).includes('ze 4'));
console.log('chyby na stránce:', w.errors.length, w.errors.slice(0, 4).join('\n')); console.log(bad ? `NESEDÍ ${bad}` : 'VŠECHNO SEDÍ');
await w.close();
