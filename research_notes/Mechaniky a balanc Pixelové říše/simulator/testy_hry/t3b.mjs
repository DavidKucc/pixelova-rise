// 300 výprav po jedné mapě na proces, vypíše opozdilce
import { load, print } from './env.mjs';
const ver = process.env.VER || '240', s = +process.argv[2]; const H = await load(ver); const PA = await import('file:///' + (process.env.HRA || 'C:/moje gamesa') + '/js/modules/paths.js?v=' + ver); const { g, G, gameState } = H;
await H.start({ seed: s }); H.me().units = 1e6; H.ai().activeExpeditions = [];
const S = [...gameState.structures.values()].filter(q => !q.ownerId); const list = [];
for (let i = 0; i < 30; i++) { const toB = i % 2 === 0; const q = S[Math.floor(Math.random() * S.length)]; const tx = toB ? q.x + Math.floor(q.w / 2) : Math.floor(Math.random() * 396) + 2, ty = toB ? q.y + Math.floor(q.h / 2) : Math.floor(Math.random() * 396) + 2;
  const u = [1, 5, 25, 100, 600][i % 5]; g.launchExpedition('local_player', tx, ty, u); const e = H.me().activeExpeditions.at(-1); e.plan = PA.findRoute(e.x, e.y, e.targetX, e.targetY, u).cost / 2; e.t = null; list.push(e); }
H.run(260, t => { for (const e of list) if (e.arrived && e.t === null) e.t = t; }, 15);
const merged = list.filter(e => !e.arrived && !H.me().activeExpeditions.includes(e) && list.some(o => o !== e && o.targetX === e.targetX && o.targetY === e.targetY && H.me().activeExpeditions.includes(o))); // dvě výpravy se stejným cílem se sloučily
const bad = list.filter(e => !e.arrived && !merged.includes(e)); print(`mapa ${s}: dorazilo ${list.length - bad.length - merged.length}/30, sloučilo se ${merged.length}, později než podle cesty o >3 s: ${list.filter(e => e.t > e.plan + 3).map(e => `${e.initialUnits} voj. plán ${e.plan.toFixed(0)} přišla ${e.t.toFixed(0)}`).join('; ') || 0}` + bad.map(e => ` | NEDOŠLA ${e.unitsLeft} voj. [${e.startX},${e.startY}]->[${e.targetX},${e.targetY}] je na ${e.x.toFixed(1)},${e.y.toFixed(1)} stojí ${e.isHolding} plán ${e.plan.toFixed(0)} s, stavba v cíli ${G.getStructureAt(e.targetX, e.targetY)?.type}, obsazena ${e.homeFor}`).join(''));
