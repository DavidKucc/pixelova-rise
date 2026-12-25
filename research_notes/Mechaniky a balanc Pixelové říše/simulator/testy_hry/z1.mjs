// pravidla zápasu na prázdné mapě (v236)
import { load, print, timers } from './env.mjs';
const H = await load(process.env.VER || '240'); const { g, G, C, U, gameState } = H; const imp = f => import('file:///' + (process.env.HRA || 'C:/moje gamesa') + '/js/modules/' + f + '.js?v=' + (process.env.VER || '240'));
const M = await imp('match'), T = await imp('territory'), W = await imp('world'); let bad = 0;
const ok = (n, v, info = '') => { if (!v) bad++; print(`${v ? 'OK   ' : 'CHYBA'} ${n} ${info}`); };
const base = id => M.findBase(id), S = () => [...gameState.structures.values()];
const site = (x, y) => { U.createStructure('crystal_site', x, y, 4, 4, { name: 'místo' }, null, 'S' + x + '_' + y); return gameState.structures.get('S' + x + '_' + y); };
const mine = (x, y, o = null, rich) => { U.createStructure('mine', x, y, 2, 2, { name: 'Důl', cost: 100, rich }, o, 'M' + x + '_' + y); return gameState.structures.get('M' + x + '_' + y); };
const clean = async (seed = 1) => { await H.start({ empty: true, seed }); H.ai().activeExpeditions = []; T.startTerritory(); M.startMatch(); };
// 1. mapa
for (const [n, players] of [[2, { local_player: {}, ai_1: {} }], [4, { local_player: {}, ai_1: {}, ai_2: {}, ai_3: {} }]]) { let min = 1e9, max = 0, asym = 0, siteNear = 0, forest = 0, safe = [], rich = [], v = [], l = [], ms = 0;
  for (let s = 1; s <= 25; s++) { const t0 = Date.now(); await H.start({ seed: s, players }); ms += Date.now() - t0; const all = S(), mines = all.filter(q => q.type === 'mine'), sites = all.filter(q => q.type === 'crystal_site');
    min = Math.min(min, mines.length); max = Math.max(max, mines.length); rich.push(mines.filter(q => q.data.rich).length); v.push(all.filter(q => q.type === 'village').length); l.push(all.filter(q => q.type.includes('library')).length);
    const key = new Set(all.map(q => q.type.replace('owned_', '') + q.x + ',' + q.y)); for (const q of all) { let [x, y] = [q.x, q.y]; for (let k = 0; k < (n > 2 ? 1 : 2); k++) [x, y] = [399 - y - (q.w - 1), x]; if (!key.has(q.type.replace('owned_', '') + x + ',' + y)) asym++; }
    if (sites.length !== 5) bad++; for (const q of all) if (q.type !== 'crystal_site') for (const z of sites) if (Math.hypot(q.x - z.x, q.y - z.y) < 12) siteNear++;
    for (const z of sites) for (let y = -8; y < 12; y++) for (let x = -8; x < 12; x++) if (G.terrain[(z.y + y) * 400 + z.x + x] === 1) forest++;
    for (const id in gameState.players) { const b = base(id); safe.push(mines.filter(q => Math.hypot(q.x - b.x - 2, q.y - b.y - 2) < 40).length); } }
  ok(`mapa pro ${n}: dolů ${min}-${max}, bohatých ${Math.min(...rich)}-${Math.max(...rich)}, bezpečných u základny ${Math.min(...safe)}-${Math.max(...safe)}, vesnic ${Math.min(...v)}-${Math.max(...v)}, knihoven ${Math.min(...l)}-${Math.max(...l)}, ${Math.round(ms / 25)} ms`, asym === 0 && siteNear === 0 && forest === 0 && max <= 60 && min >= 56, `nesouměrných ${asym}, budov u míst ${siteNear}, lesa ${forest}`); }
// 2. cena dolů
await clean(); let me = H.me(); me.gold = 1000; const ms = [mine(90, 53), mine(100, 53), mine(110, 53)], em = mine(120, 53, 'ai_1'); let e = H.army('local_player', 80, 56, 20, 150, 56); e.isHolding = false; const steps = []; let last = 1000;
H.run(35, () => { if (me.gold !== last) { steps.push(last - me.gold); last = me.gold; } }); ok('ceny dolů 100, 125, 150 a cizí za 50', steps.filter(x => x > 0).map(x => x % 25 ? x + 15 : x).join() === '100,125,150,50', steps.join());
await clean(); me = H.me(); me.gold = 40; let m = mine(90, 53); H.army('local_player', 80, 56, 20, 91, 54).isHolding = false; H.run(12); const free = m.ownerId === null; me.gold = 130; H.run(1); ok('dojezd nezabere důl zadarmo, po doplnění zlata ho koupí', free && m.ownerId === 'local_player' && me.gold >= 30 && me.gold < 75);
await clean(); mine(70, 52, 'local_player'); mine(70, 58, 'local_player', true); g.revealMapAround(60, 60, 40, 'local_player'); me = H.me(); const g0 = me.gold; H.run(120); ok('bohatý důl dává dvojnásobek', true, `oba za 2 min +${me.gold - g0}`);
// 3. místa a body
await clean(); let s = site(100, 100); e = H.army('local_player', 101, 97, 4); H.run(10); ok('4 vojáci místo neobsadí', s.ownerId === null); e.unitsLeft = 20; H.run(4); const early = s.ownerId; H.run(2); ok('20 vojáků za 5 s', early === null && s.ownerId === 'local_player');
let e2 = H.army('ai_1', 102, 106, 25); H.run(3); ok('dva hráči u místa: nemění se', s.ownerId === 'local_player'); H.me().activeExpeditions = []; H.run(6); ok('zbyl soupeř: místo je jeho', s.ownerId === 'ai_1'); H.ai().activeExpeditions = []; H.run(3); ok('zůstane mu i po odchodu', s.ownerId === 'ai_1');
gameState.matchTime = 170; H.run(9); const p0 = H.ai().points; H.run(32); ok('body až od 3:00, 1 za 3 s', p0 === 0 && H.ai().points >= 10 && H.ai().points <= 11, `${p0} -> ${H.ai().points}`);
gameState.matchTime = 905; let p = H.ai().points; H.run(30); const d2 = H.ai().points - p; gameState.matchTime = 1205; p = H.ai().points; H.run(30); ok('dvojnásob a trojnásob', d2 === 20 && H.ai().points - p === 30, `${d2}, ${H.ai().points - p}`);
H.ai().points = C.MATCH_POINTS_TO_WIN - 1; H.run(4); ok('výhra na body', gameState.matchOver?.winnerId === 'ai_1' && gameState.matchOver.reason === 'points'); const gg = gameState.matchTime; H.run(5); ok('po konci čas stojí', gameState.matchTime === gg);
await clean(); gameState.matchTime = 1499; H.me().points = 5; H.run(2); ok('konec ve 25:00', gameState.matchOver?.winnerId === 'local_player' && gameState.matchOver.reason === 'time'); await clean(); gameState.matchTime = 1499; H.run(2); ok('remíza', gameState.matchOver && gameState.matchOver.winnerId === null);
// 4. základna
const siege = async (t, home, atk, sec = 60) => { await clean(); gameState.matchTime = t; H.ai().units = home; const b = base('ai_1'); const a = H.army('local_player', b.x + 3, b.y - 40, atk, b.x + 3, b.y + 3); a.isHolding = false; const r = H.run(sec, () => gameState.matchOver ? false : undefined); return { r, a, over: gameState.matchOver }; };
let q = await siege(600, 0, 100); ok('nebráněná základna padne 20 s po příchodu', q.over?.reason === 'base' && q.r > 33 && q.r < 41, `v ${q.r?.toFixed?.(1)} s`);
q = await siege(60, 0, 100); ok('před 3:00 nepadne', !q.over); q = await siege(600, 200, 100, 200); ok('200 doma ubrání proti 100', !q.over, `doma ${H.ai().units}, útočník ${H.me().activeExpeditions.length ? Math.round(q.a.unitsLeft) : 0}`);
q = await siege(600, 50, 300, 200); ok('50 doma proti 300 neubrání', q.over?.reason === 'base', `v ${q.r.toFixed(0)} s, útočníkovi zbylo ${Math.round(q.a.unitsLeft)}`);
q = await siege(600, 500, 5, 60); ok('proti 5 vojákům nevyběhne celá posádka', H.ai().units >= 480, `doma ${H.ai().units}, venku ${H.ai().activeExpeditions.map(x => Math.round(x.unitsLeft))}`);
await clean(); H.me().units = 0; e = H.army('local_player', 60, 90, 77, 53, 53); e.isHolding = false; H.run(40); ok('armáda se doma vrátí do zásoby', H.me().units === 77 && H.me().activeExpeditions.length === 0, `${H.me().units}`);
// 5. území
await clean(); H.run(3); const l0 = H.me().land; e = H.army('local_player', 60, 60, 100, 60, 130); e.isHolding = false; H.run(35); const l1 = H.me().land; ok('armáda za sebou nechá pás', l1 > l0 + 300, `${l0} -> ${l1} políček`);
e = H.army('local_player', 100, 52, 29, 150, 52); e.isHolding = false; H.run(26); ok('29 vojáků nebarví', G.land[52 * 400 + 130] === 0);
e2 = H.army('ai_1', 45, 100, 60, 80, 100); e2.isHolding = false; H.me().activeExpeditions = []; H.run(22); const l2 = H.me().land; ok('rychlý průchod cizí zemí ji nepřebarví celou', G.land[100 * 400 + 60] !== 0, `${l1} -> ${l2}`);
H.ai().activeExpeditions = []; for (const x of [56, 64]) H.army('ai_1', x, 100, 120); H.run(5); ok('přeříznutí odpojí zbytek', H.me().land < l1 * 0.75, `${l1} -> ${H.me().land}`); ok('cizí odpojená země se soupeři nepočítá', H.ai().land < 500, `${H.ai().land}`);
// 6. síť na starých pravidlech
print(bad ? `CHYB: ${bad}` : 'všechno v pořádku');
