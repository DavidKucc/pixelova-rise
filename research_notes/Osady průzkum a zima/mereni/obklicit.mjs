// Vyhraje ten, kdo se na nic neohlíží a jde rovnou vyhladovět soupeřův hrad? Hráč 0 v danou minutu sebere všechny vojáky,
// obklíčí jimi nejbližší hrad, počká, až mu dojdou obránci, a pak ho vezme. Zbytek jeho říše hraje počítač dál.
// node obklicit.mjs map hráčů odMapy ; MINUTY=2,3,5,8,11 ; ROVNOU=1 = nečeká na hlad a hned útočí ; PROCESU=14
import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { startGame, step } from '../hra/js/sim/game.js'; import { S } from '../hra/js/sim/state.js'; import { giveOrder } from '../hra/js/sim/squads.js'; import { nearestStandable, distancesFrom } from '../hra/js/sim/paths.js';
const [,, first, count = '2', from = '4001'] = process.argv, minutes = (process.env.MINUTY || '2,3,5,8,11').split(',').map(Number), far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), men = (l) => l.reduce((n, q) => n + q.units, 0);
if (process.env.JEDEN) for (const minute of minutes) play(+first, minute); else await all();

function play(s, minute) {
  startGame({ seed: s, players: Array.from({ length: +count }, () => ({ isAI: true, ai: {} })) }); const t0 = minute * 60, r = { s, minuta: minute }, me = S.players[0]; let team = null, aim = null, victim = null, spot = null, phase = 'home', since = 0;
  while (!S.over && S.time < t0 + 300) {
    step(); S.events.length = 0; if (S.time < t0 || Math.round(S.time * 10) % 10) continue; if (me.out) { r.ztratilSvuj = true; break; }
    if (!team) {
      const home = S.towns.find(t => t.owner === 0 && t.isCastle), way = distancesFrom(home.x, home.y); aim = S.towns.filter(t => t.isCastle && t.owner > 0).sort((a, b) => way(a.x, a.y) - way(b.x, b.y))[0]; victim = aim.owner; team = [];
      const base = S.towns.filter(t => t.owner === 0 && t.linked).sort((a, b) => far(a, aim) - far(b, aim))[0]; spot = nearestStandable(base.x + 5, base.y + 5, 3); since = S.time; Object.assign(r, { dalka: Math.round(way(aim.x, aim.y)), zeme0: me.share });
    }
    if (phase === 'home') for (const q of S.squads) if (q.owner === 0 && q.kind !== 'scout' && !q.inTown && !team.includes(q)) team.push(q);
    team = team.filter(q => S.squads.includes(q)); if (S.players[victim].out) { r.padl = Math.round(S.time - t0); break; }
    if (phase === 'home' && (S.time - since > 40 || (S.time - since > 12 && men(team.filter(q => far(q, spot) < 15)) > men(team) * 0.85))) { phase = 'ring'; since = S.time; r.muzu = Math.round(men(team)); }
    if (phase === 'ring' && r.naMiste === undefined && men(team.filter(q => far(q, aim) < 18)) > men(team) * 0.7) { r.naMiste = Math.round(men(team)); r.cesta = Math.round(S.time - t0); }
    if (phase === 'ring' && ((process.env.ROVNOU && r.naMiste) || aim.militia + aim.guards * 20 < 3)) phase = 'storm';
    if (r.muzu && men(team) < r.muzu * 0.15) { r.rozprasen = true; break; }
    team.forEach((q, k) => { q.duty = { type: 'allin', until: S.time + 999 }; const a = k / team.length * 6.283, to = phase === 'home' ? { x: spot.x + (k % 4 - 1.5) * 5, y: spot.y + (Math.floor(k / 4) - 0.5) * 5 } : nearestStandable(aim.x + Math.cos(a) * 13, aim.y + Math.sin(a) * 13, 2);
      if (phase === 'storm') { if (q.order.type !== 'siege' || q.order.id !== aim.id) giveOrder(q, { type: 'siege', id: aim.id }); } else if (q.contactN === 0 && (q.order.type !== 'move' ? far(q, to) > 4 : far(q.order, to) > 6)) giveOrder(q, { type: 'move', ...to }); });
    r.nejmin = Math.min(r.nejmin ?? 99, Math.round(aim.militia)); if (aim.isHungry) r.hladovel = (r.hladovel || 0) + 1;
  }
  r.konec = S.over?.reason ?? null; r.zeme1 = me.share; r.zbylo = team ? Math.round(men(team.filter(q => S.squads.includes(q)))) : 0; console.log(JSON.stringify(r));
}

/** Rozdělí mapy mezi procesy a sečte, jak to v které minutě dopadlo. */
async function all() {
  const seeds = Array.from({ length: +first }, (_, k) => +from + k), rows = [], avg = (v) => v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(0) : '-';
  await Promise.all(Array.from({ length: Math.min(Number(process.env.PROCESU || 14), seeds.length) }, async () => { while (seeds.length) await new Promise(done => {
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), seeds.shift(), count, from], { env: { ...process.env, JEDEN: 1 }, stdio: ['ignore', 'pipe', 'inherit'] }); let text = '';
    child.stdout.on('data', d => { text += d; }); child.on('close', () => { for (const l of text.split('\n')) if (l[0] === '{') rows.push(JSON.parse(l)); done(); });
  }); }));
  console.log(`${first} map od ${from}, ${count} hráči, ${process.env.ROVNOU ? 'rovnou útok' : 'vyhladovění'}`);
  for (const m of minutes) { const g = rows.filter(x => x.minuta === m), ok = g.filter(x => x.padl), there = g.filter(x => x.naMiste);
    console.log(`  od ${String(m).padStart(2)}. minuty: hrad padl ${ok.length} z ${g.length}${ok.length ? ` (za ${avg(ok.map(x => x.padl))} s)` : ''}, vyrazilo ${avg(g.map(x => x.muzu ?? 0))} mužů, došlo ${there.length}× a ${avg(there.map(x => x.naMiste))} mužů, hrad hladověl ${g.filter(x => x.hladovel).length}×, útočníci rozprášeni ${g.filter(x => x.rozprasen).length}×, země ${avg(g.map(x => 100 * x.zeme0))} → ${avg(g.map(x => 100 * x.zeme1))} %`); }
}
