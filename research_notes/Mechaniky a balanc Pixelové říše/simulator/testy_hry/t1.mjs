import { load, print } from './env.mjs';
const ver = process.argv[2] || '240', cast = process.argv[3]; let cislo = 0; const moje = () => cast === undefined || +cast === cislo++; const H = await load(ver); const { G, U, gameState } = H;
const wallData = { name: 'zeď', cost: 0 };
const block = (x, y, w, h) => { for (let i = 0; i < h; i += 4) for (let j = 0; j < w; j += 4) U.createStructure('village', x + j, y + i, Math.min(4, w - j), Math.min(4, h - i), wallData, null); };
const rnd = (a, b) => a + Math.random() * (b - a);
// 1) zeď přes celou mapu
for (const d of [1, 3, 12, 28, 40]) for (const u of [10, 200, 1000]) { if (!moje()) continue; let passed = 0, held = 0; const n = 20;
  for (let s = 0; s < n; s++) { await H.start({ empty: true, seed: s + 1 }); H.ai().activeExpeditions = [];
    block(200, 0, d, 400); const y = rnd(80, 320); const e = H.army('local_player', 175, y, u, 200 + d + 40, y + rnd(-25, 25));
    H.run(75, () => !(e.cells?.some(c => c % 400 >= 200 + d))); if (e.cells.some(c => c % 400 >= 200 + d)) passed++; if (e.isHolding) held++; }
  print(`v${ver} zeď ${d}, ${u} jednotek: prošlo ${passed}/${n}, zastavilo se ${held}`); }
// 2) obránce ucpal úzký průchod
for (const w of [3, 6]) for (const r of [1, 1.5, 3]) { if (!moje()) continue; let slipped = 0; const n = 20;
  for (let s = 0; s < n; s++) { await H.start({ empty: true, seed: s + 1 }); const y0 = Math.floor(rnd(150, 250));
    block(190, 0, 20, y0); block(190, y0 + w, 20, 400 - y0 - w);
    const d = H.army('ai_1', 200, y0 + (w - 1) / 2, 200); const e = H.army('local_player', 160, y0 + (w - 1) / 2 + rnd(-4, 4), 200 * r, 245, y0 + 1);
    let hit = false; H.run(150, () => { if (!gameState.players.ai_1.activeExpeditions.length || !gameState.players.local_player.activeExpeditions.length) return false; const c = e.cells; if (c?.length && c.filter(i => i % 400 >= 210).length > c.length / 2) { hit = true; return false; } }); if (hit) slipped++; }
  print(`v${ver} průchod š. ${w}, 200 brání proti ${200 * r}: proklouzlo ${slipped}/${n}`); }
