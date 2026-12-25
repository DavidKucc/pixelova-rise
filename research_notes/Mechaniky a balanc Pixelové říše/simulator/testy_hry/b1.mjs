// Boj ve skutečných modulech hry proti tabulce z reportu: node b1.mjs situace [semen] ; bez parametru vypíše seznam
import { load, print } from './env.mjs';
const [,, sit, nSeeds = '10'] = process.argv;
const H = await load(process.env.VER || '240'); const { g, G, U, C, A, gameState } = H;
const TARGET = { celne: 1.00, zakop: 1.21, zakopKlest: 0.76, klestNaZakop: 1.31, klestNaZalohu: 0.93, klestNaDve: 0.83, lecka: 1.39, leckaDve: 1.05, leckaUhne: 0.98, roj8: 1.00, roj20: 0.87, les: 1.40, lesZakop: 1.58, lesZakopKlest: 1.07, lesUtok: 1.00, lesPrusmykDve: 1.55, prusmykDve: 1.20, bazina: 1.36, bazinaKlest: 0.84 };
const KRAJINA = /^(les|bazina|vBazine|prusmyk)/.test(sit || ''); const PA = await import('file:///' + (process.env.HRA || 'C:/moje gamesa') + '/js/modules/paths.js?v=' + (process.env.VER || '240')).catch(() => null);
if (!sit) { print(Object.keys(TARGET).join(' ')); process.exit(); }
const rad = u => Math.sqrt(A.cellsForUnits(u) / Math.PI);
let rs = 1; const rnd = () => { rs = (rs * 1103515245 + 12345) & 0x7fffffff; return rs / 0x7fffffff; };
const ME = 'local_player', AI = 'ai_1';
async function fight(units, ratio, seed) {
  await H.start({ empty: true, seed: seed + 1 }); H.me().activeExpeditions = []; H.ai().activeExpeditions = []; H.me().units = 0; H.ai().units = 0; rs = seed * 7919 + 13; for (let i = 0; i < 5; i++) rnd();
  let SU = units, BU = units * ratio, an = rnd() * 2 * Math.PI, O = { x: 200 + (rnd() - 0.5) * 60, y: 200 + (rnd() - 0.5) * 60 }, D = 45;
  if (KRAJINA) { an = Math.floor(rnd() * 4) * Math.PI / 2; O = { x: Math.round(O.x), y: Math.round(O.y) }; if (/usmyk/.test(sit)) D = 60; if (/azin/.test(sit)) D = 55; }
  const W = (u, v) => ({ x: O.x + u * Math.cos(an) - v * Math.sin(an), y: O.y + u * Math.sin(an) + v * Math.cos(an) });
  const put = (pid, u, v, n, order, dug) => { const w = W(u, v), e = H.army(pid, w.x, w.y, n); e.isHolding = order === 'hold' || order === 'ambush'; e.dug = dug ? C.DIG_MAX : 0; e.standing = e.isHolding ? 99 : 0; e.o = order; e.pid = pid; return e; };
  if (KRAJINA) { const co = Math.round(Math.cos(an)), si = Math.round(Math.sin(an)), rS = rad(SU), u0 = -20 - Math.round(Math.sqrt(Math.min(1500, SU / 2) / Math.PI)); for (let u = -110; u <= 110; u++) for (let v = -110; v <= 110; v++) { const x = Math.round(O.x + u * co - v * si), y = Math.round(O.y + u * si + v * co); if (!G.inBounds(x, y)) continue; const i = y * 400 + x;
      if (/usmyk/.test(sit) && u >= u0 && u < u0 + 20 && (v < -7 || v > 8)) { G.terrain[i] = 4; G.solid[i] = 1; }
      if (/^les/.test(sit)) { const r = rS + (sit === 'les' || sit === 'lesUtok' ? 12 : 3); if (u * u + v * v <= r * r) G.terrain[i] = 1; }
      if (sit === 'vBazine' && u * u + v * v <= (rS + 3) ** 2) G.terrain[i] = 3;
      if (/^bazina/.test(sit) && u >= -rS - 16 && u < -rS) G.terrain[i] = 3; } PA.preparePaths(); }
  // vlastní strana S v počátku, soupeř B přichází z u = -D
  const around = (pid, cu, dir, k, n, order) => { const each = n / k, re = rad(each), d = Math.max(D, k * (2 * re + 1) / (2 * Math.PI)); for (let i = 0; i < k; i++) { const a = i * 2 * Math.PI / k; put(pid, cu + dir * d * Math.cos(a), d * Math.sin(a), each, order); } };
  const abreast = (pid, cu, dir, k, n) => { const each = n / k, re = rad(each); for (let i = 0; i < k; i++) put(pid, cu + dir * D, (i - (k - 1) / 2) * (2 * re + 1.5), each, 'attack'); };
  const ambush = (pid, n, other, o1) => { const r1 = rad(n / 2); put(pid, 0, 0, n / 2, o1, true); put(pid, -r1 - rad(other), rad(other) + r1 + 6, n / 2, 'ambush', false); };
  if (sit === 'celne') { put(ME, 0, 0, SU, 'attack'); put(AI, -D, 0, BU, 'attack'); }
  if (sit === 'zakop') { put(ME, 0, 0, SU, 'hold', true); put(AI, -D, 0, BU, 'attack'); }
  if (sit === 'zakopKlest') { put(ME, 0, 0, SU, 'hold', true); around(AI, 0, -1, 2, BU, 'attack'); }
  if (sit === 'klestNaZakop') { put(AI, 0, 0, BU, 'hold', true); around(ME, 0, 1, 2, SU, 'attack'); }
  if (sit === 'klestNaZalohu') { ambush(AI, BU, SU, 'ambushFront'); around(ME, 0, -1, 2, SU, 'attack'); }
  if (sit === 'klestNaDve') { ambush(AI, BU, SU, 'attack'); for (const e of H.ai().activeExpeditions) { e.o = 'attack'; e.dug = C.DIG_MAX; } around(ME, 0, -1, 2, SU, 'attack'); }
  if (sit === 'lecka') { ambush(ME, SU, BU, 'ambushFront'); put(AI, -D, 0, BU, 'attackMain'); }
  if (sit === 'leckaDve') { ambush(ME, SU, BU, 'ambushFront'); abreast(AI, 0, -1, 2, BU); }
  if (sit === 'leckaUhne') { ambush(ME, SU, BU, 'hold'); put(AI, -D, 0, BU, 'evade'); }
  if (/^(lesZakop|bazina|vBazine)$/.test(sit)) { put(ME, 0, 0, SU, 'hold', true); put(AI, -D, 0, BU, 'attack'); }
  if (sit === 'les') { put(ME, 0, 0, SU, 'hold', false).nodig = true; put(AI, -D, 0, BU, 'attack'); }
  if (sit === 'lesUtok') { put(ME, 0, 0, SU, 'attack'); put(AI, -D, 0, BU, 'attack'); }
  if (/^(lesZakopKlest|bazinaKlest)$/.test(sit)) { put(ME, 0, 0, SU, 'hold', true); around(AI, 0, -1, 2, BU, 'attack'); }
  if (/usmykDve/.test(sit)) { put(ME, 0, 0, SU, 'hold', true); abreast(AI, 0, -1, 2, BU); }
  if (sit === 'roj8' || sit === 'roj20') { put(AI, 0, 0, BU, 'attack'); around(ME, 0, 1, +sit.slice(3), SU, 'attack'); }
  for (const pid of [ME, AI]) for (const e of gameState.players[pid].activeExpeditions) if (e.o === 'ambushFront') { e.isHolding = true; }
  let next = 0; const P = () => [H.me().activeExpeditions, H.ai().activeExpeditions];
  const go = (e, x, y) => { e.isHolding = false; e.blocked = false; e.dug = 0; e.arrived = false; e.progress = 0; e.startX = e.x; e.startY = e.y; e.targetX = x; e.targetY = y; };
  const control = (e, foes, mine) => { if (e.o === 'hold') return; if (e.o === 'ambushFront' || e.o === 'ambush') { if (!e.go) { e.go = mine.some(z => z !== e && z.inC >= 1) && !e.contactN; if (!e.go) return; } }
    let best = null, bd = 1e9; for (const f of foes) { const d = Math.hypot(f.x - e.x, f.y - e.y) - rad(f.unitsLeft); if (d < bd) { bd = d; best = f; } } if (!best) return;
    if (e.o === 'attackMain' || e.o === 'evade') { e.main ??= foes[0]; if (foes.includes(e.main)) best = e.main; }
    if (e.o === 'evade') { if (e.evT > 0) { e.evT--; return; } if (e.flank > 0.3) { e.evT = 6; const front = e.contacts.find(c => c.enemy === e.frontEnemy), l = Math.hypot(front.dx, front.dy) || 1, mx = front.dx / l, my = front.dy / l; const sg = foes.reduce((q, f) => q + ((f.x - e.x) * -my + (f.y - e.y) * mx), 0) > 0 ? -1 : 1; go(e, e.x - my * sg * 40, e.y + mx * sg * 40); return; } }
    go(e, best.x, best.y); };
  const secs = H.run(2500, t => { const [a, b] = P(); if (!a.length || !b.length) return false; for (const e of [...a, ...b]) if (e.nodig) e.dug = 0; for (const e of [...a, ...b]) e.inC = e.contactN > 0 ? (e.inC || 0) + 0.1 : 0; if (t >= next) { next += 1; for (const e of a) control(e, b, a); for (const e of b) control(e, a, b); } }, 10);
  const sum = L => L.reduce((q, e) => q + Math.max(0, e.unitsLeft), 0); const [a, b] = P(); return { s: sum(a), b: sum(b), t: secs };
}
const be = async (seed) => { const run = async r => { const f = await fight(200, r, seed); return f.s > 0 && f.b <= 0 ? 1 : -1; }; let a = Math.log(0.4), b = Math.log(4); for (let i = 0; i < 9; i++) { const c = (a + b) / 2; if (await run(Math.exp(c)) > 0) a = c; else b = c; } return Math.exp((a + b) / 2); };
const r = []; for (let s = 0; s < +nSeeds; s++) r.push(await be(s)); const m = r.reduce((x, y) => x + y, 0) / r.length, sd = Math.sqrt(r.reduce((x, y) => x + (y - m) ** 2, 0) / (r.length - 1 || 1));
const f = await fight(200, 1.5, 3); print(`${Math.abs(m - TARGET[sit]) <= 0.05 ? 'OK   ' : 'JINAK'} ${sit.padEnd(14)} hra ${m.toFixed(2)}±${sd.toFixed(2)}, tabulka ${TARGET[sit].toFixed(2)} | 200 proti 300: zbylo ${Math.round(f.s)} / ${Math.round(f.b)} za ${Math.round(f.t)} s`);
