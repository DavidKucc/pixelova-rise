// Druhý počítač rozhoduje jen jednou za 3*k sekund: node pomaly.mjs od do k
import { load, print } from './env.mjs'; const [,, lo, hi, k = '1'] = process.argv; const H = await load(process.env.VER || '240'); const { gameState } = H; const R = [];
for (let s = +lo; s <= +hi; s++) { const swap = s % 2; await H.start({ ai: true, seed: s, players: { ai_1: { name: 'A' }, ai_2: { name: 'B' } } }); const P = Object.values(gameState.players), q = P[swap ? 0 : 1], o = P[swap ? 1 : 0]; let n = 0; const M = {}; 
  H.run(1520, () => { if (gameState.matchOver) return false; q.type = (Math.floor(gameState.matchTime / 3) % +k === 0) ? 'ai' : 'human'; const m = Math.round(gameState.matchTime); if (m % 120 === 0 && !M[m]) M[m] = [q, o].map(p => Math.round(p.units + p.activeExpeditions.reduce((a, e) => a + e.unitsLeft, 0))); }, 10); R.push({ s, w: gameState.matchOver?.winnerId === q.id ? 1 : 0, pts: [q.points, o.points].map(Math.round), M }); }
print(JSON.stringify(R));
