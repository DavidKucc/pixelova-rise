// strážci v zápasech AI: kdy padnou, co stojí, kdo z toho má užitek, kdo se o ně zasekne cestou jinam. node s1.mjs od do
import { load, print } from './env.mjs'; const [,, lo, hi] = process.argv; const H = await load(process.env.VER || '240'); const { gameState, C } = H; const R = { padli: { site: [], rich: [] }, ztraty: 0, ukradeno: 0, celkem: 0, cestou: 0, cestouN: 0, n: 0, first: [] };
for (let s = +lo; s <= +hi; s++) { await H.start({ ai: true, seed: s, players: { ai_1: { name: 'A' }, ai_2: { name: 'B' } } }); const posts = gameState.guards.posts; const dead = new Set(), wait = []; let first = null; R.n++;
  H.run(1520, now => { if (gameState.matchOver) return false; const T = gameState.matchTime;
    for (const g of posts) { const st = gameState.structures.get(g.post); if (g.unitsLeft > 0) { for (const c of g.contacts || []) if (gameState.players[c.enemy.ownerId]) { R.ztraty += c.enemy.loss / 10 * 0 + 0; const e = c.enemy; if (Math.hypot(e.targetX - g.x, e.targetY - g.y) > 6) { R.cestou += 0.1; if (!e.__stuck) { e.__stuck = true; R.cestouN++; } } } }
      else if (!dead.has(g)) { dead.add(g); R.padli[st.type.includes('mine') ? 'rich' : 'site'].push(Math.round(T)); const killer = g.touchedBy ? [...g.touchedBy].sort((a, b) => b[1] - a[1])[0][0] : null; wait.push({ st, killer, t: T }); } }
    for (const w of wait) if (!w.done && w.st.ownerId) { w.done = true; R.celkem++; if (w.st.ownerId !== w.killer) R.ukradeno++; if (first === null) { first = T; } } }, 10); R.first.push(Math.round(first ?? 0)); }
print(JSON.stringify(R));
