// čtyři (nebo tři) AI: kdo vyhrává podle rohu. node ctyri.mjs od do [hráčů]
import { load, print } from './env.mjs'; const [,, lo, hi, n = '4'] = process.argv; const H = await load(process.env.VER || '240'); const { gameState } = H; const R = [];
for (let s = +lo; s <= +hi; s++) { await H.start({ ai: true, seed: s, players: Object.fromEntries(['ai_1', 'ai_2', 'ai_3', 'ai_4'].slice(0, +n).map(k => [k, { name: k }])) }); const P = Object.values(gameState.players); H.run(1520, () => gameState.matchOver ? false : undefined, 10); R.push({ s, w: P.findIndex(p => p.id === gameState.matchOver?.winnerId), t: Math.round(gameState.matchTime), r: gameState.matchOver?.reason, p: P.map(p => p.points), d: P.filter(p => p.defeated).length }); }
print(JSON.stringify(R));
