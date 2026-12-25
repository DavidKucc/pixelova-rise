// Simulační jádro. Rozlévání armád = původní armies.js, boj = původní combat.js nebo prototyp mechCombat().
// Pohyb je opsaný z game.js moveExpeditions (lokální větev).
export function rng(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const log = console.log; console.log = () => {};
Math.random = rng(12345); // edgeNoise v armies.js se losuje při importu -> reprodukovatelné
export const C = await import('../js/modules/config.js?v=234');
export const G = await import('../js/modules/grid.js?v=234');
export const { gameState } = await import('../js/modules/state.js?v=234');
export const A = await import('../js/modules/armies.js?v=234');
export const { resolveFrontCombat } = await import('../js/modules/combat.js?v=234');
console.log = log;
const N = G.N;
export const FOREST = 1, SWAMP = 3, HILL = 4;

export const DEF = {
  orig: false,            // true = použij přímo původní resolveFrontCombat
  dmg: C.COMBAT_DAMAGE_PER_CONTACT, massExp: C.COMBAT_MASS_EXPONENT,
  forestBoth: C.COMBAT_FOREST_FACTOR, // současné pravidlo (hrana, kde je kdokoli v lese)
  forestLoss: 1,          // násobek ztrát jen pro buňku stojící v lese
  forestHoldOnly: false,  // bonus lesa jen pro armádu, která stojí na rozkaz
  swampLoss: 1, swampSpeed: 1,
  hill: 0,                // moje buňka na kopci a cizí ne: moje ztráty *(1-h), jeho *(1+h)
  ent: null,              // {max,time,inContact,rule:'order'|'moved',frontOnly}
  flank: null,            // {type:'outline'|'angle'|'pincer', k, s0, th}
  forestArmy: 0,          // ztráty *(1 - f * podíl mých buněk v lese)  [pravidlo na úrovni armády]
  swampArmy: 0,           // ztráty *(1 + x * podíl mých buněk v bažině)
  hillArmy: 0,            // ztráty *(1 - h * (můj podíl na kopci - podíl nepřítele))
  pool: false,            // hmotnost do faktoru masy = všechny mé armády v dotyku s týmž nepřítelem
  engaged: null,          // {c, mode:'mass'|'exp'} omezení faktoru masy rozvinutou frontou; {mode:'cap', K, per:'total'|'pair', swampK} = min(jednotky, K*hrany)
  capAdv: 0,              // strop poměru všech bonusů mezi dvojicí armád (např. 2)
  morale: null,           // {X, mf, T, speed, deal, regen}
  charge: null,           // {c, dur, recharge, minMove}
  chargeBrace: false,     // stojící (držící) armáda náraz ruší
  retreatSpeed: 1,        // rychlost ústupu, dokud trvá dotyk
  solid: false,           // střed armády nesmí vstoupit do zdi ani do cizí armády (oprava tunelování)
  capLoss: 0,             // spodní strop součinu obranných bonusů (0 = bez stropu)
};
let stepCount = 0;
const step = () => { stepCount++; return A.stepArmies(); };
const radius = u => Math.sqrt(A.cellsForUnits(u) / Math.PI);

// ---- prototyp boje ----
const eX = new Float32Array(400000), eY = new Float32Array(400000), eW = new Float32Array(400000), eH = new Int32Array(400000);
function terrainLoss(m, a, myT, enT) {
  let w = 1;
  if (m.forestBoth !== 1 && (myT === FOREST || enT === FOREST)) w *= m.forestBoth;
  if (myT === FOREST && m.forestLoss !== 1 && (!m.forestHoldOnly || a.arrived)) w *= m.forestLoss;
  if (myT === SWAMP) w *= m.swampLoss;
  if (m.hill) { if (myT === HILL && enT !== HILL) w *= 1 - m.hill; else if (enT === HILL && myT !== HILL) w *= 1 + m.hill; }
  return w;
}
export function mechCombat(list, m, dt) {
  let ne = 0;
  for (const a of list) {
    a.eS = ne; a.pairs = []; a.fl = 0; a.share = 0; a.loss = 0;
    const cells = a.cells, n = cells.length;
    if (!n || a.contactN === 0) { a.eN = 0; continue; }   // bez dotyku není co počítat
    let sx = 0, sy = 0, per = 0, nf = 0, nsw = 0, nh = 0; const at = m.forestArmy || m.swampArmy || m.hillArmy;
    const my = a.code;
    for (let i = 0; i < n; i++) {
      const idx = cells[i], x = idx % N, y = (idx / N) | 0; sx += x; sy += y;
      if (at) { const T = G.terrain[idx]; if (T === FOREST) nf++; else if (T === SWAMP) nsw++; else if (T === HILL) nh++; }
      for (let k = 0; k < 4; k++) {
        const nx = k === 0 ? x + 1 : k === 1 ? x - 1 : x, ny = k === 2 ? y + 1 : k === 3 ? y - 1 : y;
        if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        const j = ny * N + nx, o = G.armyOwner[j];
        if (G.armyAt[j] !== a.handle) per++;
        if (o === 0 || o === my) continue;
        eX[ne] = x; eY[ne] = y; eW[ne] = terrainLoss(m, a, G.terrain[idx], G.terrain[j]); eH[ne] = G.armyAt[j]; ne++;
      }
    }
    a.eN = ne - a.eS; a.cx = sx / n; a.cy = sy / n; a.per = per; a.sf = nf / n; a.ss = nsw / n; a.sh = nh / n;
    // součty po nepřátelských armádách
    for (let e = a.eS; e < ne; e++) {
      let p = null; for (const q of a.pairs) if (q.h === eH[e]) { p = q; break; }
      if (!p) { p = { h: eH[e], n: 0, w: 0, dx: 0, dy: 0 }; a.pairs.push(p); }
      p.n++; p.w += eW[e]; p.dx += eX[e] - a.cx; p.dy += eY[e] - a.cy;
    }
    a.share = a.eN / per;
    let main = a.pairs[0];
    for (const p of a.pairs) if (p.n > main.n) main = p;
    const old = a.pairs.find(p => p.h === a.mainH); if (old && old.n >= 0.5 * main.n) main = old;
    a.mainH = main.h;
    const ml = Math.hypot(main.dx, main.dy) || 1; a.mx = main.dx / ml; a.my = main.dy / ml;
    const f = m.flank;
    if (f) {
      if (f.type === 'spread') { let ux = 0, uy = 0; for (let e = a.eS; e < ne; e++) { const vx = eX[e] - a.cx, vy = eY[e] - a.cy, l = Math.hypot(vx, vy) || 1; ux += vx / l; uy += vy / l; }
        const z = 1 - Math.hypot(ux, uy) / a.eN, s0 = f.s0 ?? 0; a.fl = Math.max(0, Math.min(1, (z - s0) / (1 - s0))); }
      else if (f.type === 'outline') { const s0 = f.s0 ?? 0.35; a.fl = Math.max(0, Math.min(1, (a.share - s0) / (1 - s0))); }
      else {
        const ct = Math.cos((f.th ?? (f.type === 'angle' ? 100 : 75)) * Math.PI / 180); let c = 0;
        if (f.type === 'angle') for (let e = a.eS; e < ne; e++) { const vx = eX[e] - a.cx, vy = eY[e] - a.cy, l = Math.hypot(vx, vy) || 1; if ((vx * a.mx + vy * a.my) / l < ct) c++; }
        else for (const p of a.pairs) { if (p === main) continue; const l = Math.hypot(p.dx, p.dy) || 1; if ((p.dx * a.mx + p.dy * a.my) / l < ct) c += p.n; }
        a.fl = Math.min(1, 2 * c / a.eN);
        if (f.weight === 'mass' && f.type === 'pincer') { // plný bonus až když obchvat má aspoň q síly oběti
          let u = 0; for (const p of a.pairs) { if (p === main) continue; const l = Math.hypot(p.dx, p.dy) || 1; if ((p.dx * a.mx + p.dy * a.my) / l < ct) u += Math.max(0, A.getArmyByHandle(p.h)?.unitsLeft ?? 0); }
          a.fl = Math.min(1, u / a.unitsLeft / (f.q ?? 0.33)); }
      }
    }
  }
  const dep = a => Math.min(1, m.engaged.c * a.contactN / Math.max(1, C.ARMY_FRONT_FULL * 2 * A.armyRadius(a)));
  const kk = a => m.engaged.K * (1 - (m.engaged.swampK || 0) * (a.ss || 0));
  // en = počet hran mezi dvojicí (pro per:'pair')
  const eff = (a, en) => m.engaged?.mode === 'mass' ? a.unitsLeft * dep(a) : m.engaged?.mode === 'cap' ? Math.min(a.unitsLeft, kk(a) * (m.engaged.per === 'pair' ? en : a.contactN)) : a.unitsLeft;
  for (const a of list) {
    if (!a.eN) continue;
    let entF = 1;
    if (m.ent) entF = 1 - m.ent.max * a.ent * (m.ent.frontOnly ? 1 - a.fl : 1);
    const flF = m.flank ? 1 + m.flank.k * a.fl : 1;
    for (const p of a.pairs) {
      const b = A.getArmyByHandle(p.h); if (!b || b.unitsLeft <= 0) continue;
      let ma = eff(a, p.n), mb = eff(b, p.n);
      if (m.pool) {
        ma = 0; for (const q of b.pairs) { const z = A.getArmyByHandle(q.h); if (z && z.code === a.code) ma += eff(z, q.n); }
        mb = 0; for (const q of a.pairs) { const z = A.getArmyByHandle(q.h); if (z && z.code === b.code) mb += eff(z, q.n); }
      }
      const ex = m.engaged?.mode === 'exp' ? m.massExp * dep(ma >= mb ? a : b) : m.massExp;
      const pa = Math.pow(ma, ex), pb = Math.pow(mb, ex);
      let def = (p.w / p.n) * entF;
      if (m.forestArmy && (!m.forestHoldOnly || (m.forestHoldOnly === 'pre' ? a.holdT >= 3 : a.arrived))) def *= 1 - m.forestArmy * a.sf;
      if (m.swampArmy) def *= 1 + m.swampArmy * a.ss;
      if (m.hillArmy) def *= 1 - m.hillArmy * (a.sh - (b.sh || 0));
      if (m.capLoss && def < m.capLoss) def = m.capLoss;
      let mult = def * flF; if (m.leaveLoss && a.leaving && !a.arrived) mult *= m.leaveLoss;
      if (m.charge && b.chT > 0 && !(m.chargeBrace && a.arrived)) mult *= 1 + m.charge.c;
      p.k = mult; p.mass = 2 * pb / (pa + pb);
    }
  }
  for (const a of list) if (a.eN) for (const p of a.pairs) {
    const b = A.getArmyByHandle(p.h); if (!b || b.unitsLeft <= 0 || p.k === undefined) continue;
    let k = p.k; if (m.capAdv) { const q = b.pairs.find(q => q.h === a.handle); if (q && k > m.capAdv * q.k) k = m.capAdv * q.k; }
    if (m.morale) { if (b.rout > 0) k *= m.morale.deal; if (a.rout > 0) k *= m.morale.takes ?? 1; }
    a.loss += m.dmg * p.n * k * p.mass * dt;
  }
  const dead = [];
  for (const a of list) if (a.loss > 0) { a.unitsLeft -= a.loss; if (a.unitsLeft <= 0) dead.push({ playerId: a.ownerId, exp: a }); }
  return dead;
}
function stateUpdate(list, m, dt) {
  for (const a of list) {
    const c = a.contactN > 0; a.noC = c ? 0 : a.noC + dt; a.inC = c ? a.inC + dt : 0;
    const moved = Math.hypot(a.x - a.lx, a.y - a.ly); a.lx = a.x; a.ly = a.y;
    if (!a.arrived) a.holdT = 0; else if (!c) a.holdT += dt;
    if (m.ent) {
      const still = m.ent.rule === 'moved' ? moved < 0.02 : a.arrived;
      if (!still) a.ent = 0; else if (!c || m.ent.inContact) a.ent = Math.min(1, a.ent + dt / m.ent.time);
    }
    if (m.charge) {
      if (a.chT > 0) a.chT -= dt; if (a.cd > 0) a.cd -= dt;
      if (!c) { a.run = moved > 0.02 ? a.run + moved : 0; a.ready = a.noC >= (m.charge.recharge ?? 0) && a.cd <= 0 && a.run >= m.charge.minMove; }
      else { if (a.ready && !(m.chargeOnlyS && a.code !== 1)) { a.chT = m.charge.dur; a.cd = m.charge.cd ?? 0; } a.ready = false; a.run = 0; }
    }
    if (m.morale) {
      if (a.rout > 0) { a.rout -= dt; if (a.rout <= 0) { a.mor = 0.5; a.u0 = a.unitsLeft; a.arrived = true; } }
      else if (c) {
        a.mor -= (a.loss / a.u0) * (1 + m.morale.mf * a.fl) / m.morale.X; a.mor = Math.min(1, a.mor + (m.morale.regenC || 0) * dt);
        if (a.mor <= 0) { a.rout = m.morale.T; a.routs++; const f = 60; a.targetX = a.x - a.contactNX * f; a.targetY = a.y - a.contactNY * f; a.arrived = false; }
      } else { a.mor = Math.min(1, a.mor + m.morale.regen * dt); if (a.mor >= 1) a.u0 = a.unitsLeft; }
    }
  }
}
function move(list, m, dt) {
  for (const e of list) {
    if (e.arrived) continue;
    const tx = e.targetX - e.x, ty = e.targetY - e.y, rem = Math.hypot(tx, ty);
    let sp = C.EXPEDITION_SPEED;
    if (m.swampSpeed !== 1) { const i = Math.round(e.y) * N + Math.round(e.x); if (G.terrain[i] === SWAMP) sp *= m.swampSpeed; }
    if (e.rout > 0) sp *= m.morale.speed;
    const st = sp * dt;
    if (rem <= st) { e.x = e.targetX; e.y = e.targetY; e.arrived = true; continue; }
    let vx = tx / rem, vy = ty / rem;
    e.leaving = false;
    if (e.contactN > 0) { const cl = Math.hypot(e.contactNX, e.contactNY) || 1; const dot = (vx * e.contactNX + vy * e.contactNY) / cl; if (dot < (m.leaveCos ?? 0.5)) { e.leaving = true; const f = m.leaveSpeed ?? 1; vx *= f; vy *= f; } }
    if (e.contactN > 0 && vx * e.contactNX + vy * e.contactNY > 0) {
      const full = Math.max(1, Math.floor(C.ARMY_FRONT_FULL * 2 * A.armyRadius(e)));
      const free = Math.max(0, 1 - e.contactN / full); vx *= free; vy *= free;
    }
    const nx = Math.max(1, Math.min(N - 2, e.x + vx * st)), ny = Math.max(1, Math.min(N - 2, e.y + vy * st));
    if (m.solid) { // nejdřív celý krok, pak klouzání po osách
      const ok = (x, y) => { const i = Math.round(y) * N + Math.round(x); return G.structAt[i] < 0 && (G.armyOwner[i] === 0 || G.armyOwner[i] === e.code); };
      if (ok(nx, ny)) { e.x = nx; e.y = ny; } else if (ok(nx, e.y)) e.x = nx; else if (ok(e.x, ny)) e.y = ny;
    } else { e.x = nx; e.y = ny; }
  }
}
// ---- rozkazy (1x za sekundu, jako klikající hráč) ----
let list_ = [];
function control(a, foes, t) {
  if (a.rout > 0) return;
  const o = a.order;
  if (o === 'hold') return;
  if (a.wp && a.wp.length) { const w = a.wp[0]; if (Math.hypot(a.x - w.x, a.y - w.y) < 2.5) a.wp.shift(); else { a.targetX = w.x; a.targetY = w.y; a.arrived = false; return; } if (a.wp.length) return control(a, foes, t); }
  if (o === 'through') { if (!a.sent) { a.targetX = a.gx; a.targetY = a.gy; a.arrived = false; a.sent = true; } return; }
  if (o === 'ambush') { if (!a.go) { a.go = list_.some(z => z.code === a.code && z !== a && z.inC >= (a.wait ?? 1)) && !a.contactN; if (!a.go) return; } }
  let best = null, bd = 1e9; for (const f of foes) { const d = Math.hypot(f.x - a.x, f.y - a.y) - radius(f.unitsLeft); if (d < bd) { bd = d; best = f; } }
  if (!best) return;
  if (o === 'attackMain' && foes.includes(a.main ??= foes[0])) best = a.main;   // jde po čelní armádě (o záloze neví)
  if (o === 'evade' && foes.includes(a.main ??= foes[0])) best = a.main;
  if (o === 'evade') { // když je v kleštích, uhne kolmo na 6 s, pak zase útočí
    if (a.evT > 0) { a.evT--; return; }
    if (a.fl > 0.3) { a.evT = 6; const sg = (foes.reduce((q, f) => q + ((f.x - a.x) * -a.my + (f.y - a.y) * a.mx), 0) > 0) ? -1 : 1; a.targetX = a.x - a.my * sg * 40; a.targetY = a.y + a.mx * sg * 40; a.arrived = false; return; }
  }
  if (o === 'flee') { const d = Math.hypot(a.x - best.x, a.y - best.y) || 1; a.targetX = a.x + (a.x - best.x) / d * 40; a.targetY = a.y + (a.y - best.y) / d * 40; a.arrived = false; return; }
  if (o === 'attackHold') { if (a.contactN >= 0.6 * 2 * A.armyRadius(a)) { a.arrived = true; return; } }  // zmáčkne Stát hned po dotyku
  if (o === 'hitrun') {
    if (a.phase !== 'run' && a.inC >= a.hit) { a.phase = 'run'; }
    if (a.phase === 'run') { if (a.noC >= a.rest) a.phase = 'go'; else { const d = Math.hypot(a.x - best.x, a.y - best.y) || 1; a.targetX = a.x + (a.x - best.x) / d * 30; a.targetY = a.y + (a.y - best.y) / d * 30; a.arrived = false; return; } }
  }
  a.targetX = best.x; a.targetY = best.y; a.arrived = false;
}
// ---- terén v lokálních souřadnicích (u = osa útoku, S leží v u=0, B přichází z u<0) ----
function paint(ter, O, rot, R, rnd) {
  const L = 110;
  for (const t of (Array.isArray(ter) ? ter : [ter])) {
    if (t.type === 'forestRandom') { for (let i = 0; i < N * N; i++) if (rnd() < 0.1) G.terrain[i] = rnd() < 0.6 ? 1 : 2; continue; }
    if (t.type === 'all') { G.terrain.fill(t.t); continue; }
    for (let u = -L; u <= L; u++) for (let v = -L; v <= L; v++) {
      const x = Math.round(O.x + u * rot.c - v * rot.s), y = Math.round(O.y + u * rot.s + v * rot.c); if (!G.inBounds(x, y)) continue; const i = y * N + x;
      if (t.type === 'corridor') { // zeď od u0 délky len, díra šířky w
        const lo = -Math.floor((t.w - 1) / 2), hi = lo + t.w - 1; if (u >= t.u0 && u < t.u0 + t.len && (v < lo || v > hi)) G.structAt[i] = 0;
      } else if (t.type === 'wall') { if (u >= t.u0 && u < t.u0 + t.len) G.structAt[i] = 0; }
      else if (t.type === 'disc') { const r = t.r ?? R.S * (t.rel ?? 1) + (t.add ?? 0); if (u * u + v * v <= r * r) G.terrain[i] = t.t; }
      else if (t.type === 'belt') { const e = -R.S; if (u >= e - t.w - (t.off ?? 0) && u < e - (t.off ?? 0)) G.terrain[i] = t.t; }
    }
  }
}
function layout(side, other, D, R) { // pozice armád strany kolem středu nepřítele (0,0); hlavní směr = +1 na ose u
  const { mode = 'single', k = 1, units } = side, out = []; const each = units / k;
  if (mode === 'single') return [{ u: D, v: 0, n: units }];
  const re = radius(each);
  if (mode === 'side') { for (let i = 0; i < k; i++) out.push({ u: D, v: (i - (k - 1) / 2) * (2 * re + 1.5), n: each }); return out; }
  if (mode === 'front' || mode === 'around' || mode === 'pincer') { const arc = mode === 'front' ? 120 : 360;
    // kruh musí být tak velký, aby se vešly vedle sebe
    const need = k * (2 * re + 1) / (arc * Math.PI / 180); const d = Math.max(D, need);
    for (let i = 0; i < k; i++) { const an = (mode === 'front' ? (i / (k - 1) - 0.5) * 120 : i * 360 / k) * Math.PI / 180; out.push({ u: d * Math.cos(an), v: d * Math.sin(an), n: each }); } return out; }
  if (mode === 'unequal') { const sh = side.shares; sh.forEach((q, i) => { const an = (side.angles?.[i] ?? i * 360 / sh.length) * Math.PI / 180; out.push({ u: D * Math.cos(an), v: D * Math.sin(an), n: units * q }); }); return out; }
  if (mode === 'ambush') { // S1 čeká čelem, S2 schovaná stranou osy postupu (kolmo), vyrazí při dotyku
    const s1 = side.share1 ?? 0.5; const r2 = radius(units * (1 - s1)), r1 = radius(units * s1); const h = R.other + r2 + (side.off ?? 6);
    return [{ u: D, v: 0, n: units * s1, order: side.order1 ?? 'hold' }, { u: D - r1 - R.other - (side.behind ?? 0), v: h, n: units * (1 - s1), order: 'ambush', ent: 0 }]; }
  if (mode === 'maneuver') { // obě části vedle sebe, druhá obejde nepřítele obloukem do týlu
    const h = 2 * re + 2; const ro = R.other + re + 5;
    out.push({ u: D, v: 0, n: each, order: side.order1 }); out.push({ u: D, v: h, n: each, wp: [{ u: D * 0.4, v: ro + 2 }, { u: -ro * 0.7, v: ro * 0.8 }, { u: -ro, v: 0 }] }); return out; }
  throw new Error('mode ' + mode);
}
export function fight(spec) {
  const m = { ...DEF, ...(spec.mech || {}) };
  const rnd = rng(spec.seed + 1);
  while (stepCount % 840) step();         // srovnat střídání pořadí, ať výsledek nezávisí na předchozím běhu
  G.resetGrid(); A.resetArmies();
  gameState.players = { S: { index: 0, activeExpeditions: [] }, B: { index: 1, activeExpeditions: [] } };
  const S = spec.S, B = spec.B, gap = spec.gap ?? 10;
  const R = { S: radius(S.units), B: radius(B.units) };
  const quarter = spec.axis || spec.terrain; const an = quarter ? Math.floor(rnd() * 4) * Math.PI / 2 : rnd() * 2 * Math.PI;
  const rot = { c: quarter ? Math.round(Math.cos(an)) : Math.cos(an), s: quarter ? Math.round(Math.sin(an)) : Math.sin(an) };
  const O = { x: 200 + (rnd() - 0.5) * 60, y: 200 + (rnd() - 0.5) * 60 }; if (quarter) { O.x = Math.round(O.x); O.y = Math.round(O.y); }
  const D = spec.D ?? (R.S + R.B + gap);
  if (spec.terrain) paint(spec.terrain, O, rot, R, rnd);
  const W = (u, v) => ({ x: O.x + u * rot.c - v * rot.s, y: O.y + u * rot.s + v * rot.c });
  const all = [];
  const put = (id, side, p, extra) => { const w = W(p.u, p.v); const a = { id: id + all.length, x: w.x, y: w.y, lx: w.x, ly: w.y, unitsLeft: p.n, targetX: w.x, targetY: w.y, arrived: true, order: p.order ?? side.order ?? 'attack',
    code: id === 'S' ? 1 : 2, ent: p.ent ?? side.ent ?? 0, noC: 99, inC: 0, run: 0, chT: 0, mor: 1, u0: p.n, rout: 0, routs: 0, cd: 0, holdT: (side.ent ?? 0) > 0 || side.held ? 99 : 0, fl: 0, loss: 0, hit: side.hit ?? 3, wait: side.wait ?? 1, rest: side.rest ?? 5, ...extra };
    if (p.wp) a.wp = p.wp.map(q => W(q.u, q.v)); all.push(a); gameState.players[id].activeExpeditions.push(a); };
  // S main v (0,0); B hlavní v (-D,0). Více armád S se rozmístí kolem B, více armád B kolem S.
  for (const p of layout(S, B, D, { other: R.B })) put('S', S, { u: p.u - D, v: p.v, n: p.n, order: p.order, ent: p.ent, wp: p.wp?.map(q => ({ u: q.u - D, v: q.v })) }, S.order === 'through' ? { gx: W(S.gu, 0).x, gy: W(S.gu, 0).y } : {});
  for (const p of layout(B, S, D, { other: R.S })) put('B', B, { u: -p.u, v: p.v, n: p.n, wp: p.wp?.map(q => ({ u: -q.u, v: q.v })) }, B.order === 'through' ? { gx: W(B.gu, 0).x, gy: W(B.gu, 0).y } : {});
  const PS = gameState.players.S, PB = gameState.players.B, maxT = spec.maxT ?? 1800, dt = 0.1;
  let t = 0, tc = 0, first = -1, sumL = 0, flS = 0, flB = 0, shS = 0, shB = 0, idle = 0, end = '', passT = -1, passU = NaN, nocells = 0;
  step();
  while (t < maxT) {
    const list = [...PS.activeExpeditions, ...PB.activeExpeditions];
    list_ = list; if (Math.round(t * 10) % 10 === 0) for (const a of list) control(a, a.code === 1 ? PB.activeExpeditions : PS.activeExpeditions, t);
    for (let i = 0; i < 3; i++) move(list, m, dt / 3);
    const fr = step();
    const dead = m.orig ? resolveFrontCombat(fr, dt) : mechCombat(list, m, dt);
    stateUpdate(list, m, dt); t += dt;
    let L = 0; for (const a of PS.activeExpeditions) L += a.contactN;
    if (L > 0) { if (first < 0) first = t; tc += dt; sumL += L; idle = 0; let q = 0; for (const a of PS.activeExpeditions) q = Math.max(q, a.fl); flS += q; q = 0; let w = 0; for (const a of PB.activeExpeditions) { q = Math.max(q, a.fl); w = Math.max(w, a.share || 0); } flB += q; shB += w; w = 0; for (const a of PS.activeExpeditions) w = Math.max(w, a.share || 0); shS += w; } else idle += dt;
    if (spec.trackPass) { const b = PB.activeExpeditions[0]; if (b) { if (!b.cells.length) nocells += dt; let c = 0; for (const i of b.cells) { const x = i % N - O.x, y = ((i / N) | 0) - O.y; if (x * rot.c + y * rot.s > spec.trackPass) c++; } if (passT < 0 && b.cells.length && c > 0.5 * b.cells.length) { passT = t; passU = (b.x - O.x) * rot.c + (b.y - O.y) * rot.s; } if (passT > 0 && spec.stopOnPass) break; } }
    if (dead.length) { for (const { exp } of dead) { const p = exp.code === 1 ? PS : PB; p.activeExpeditions = p.activeExpeditions.filter(e => e !== exp); } step(); }
    if (!PS.activeExpeditions.length || !PB.activeExpeditions.length) { if (!spec.trackPass || !PB.activeExpeditions.length) { end = 'kill'; break; } }
    if (m.morale && first > 0) { const rs = PS.activeExpeditions.every(a => a.rout > 0), rb = PB.activeExpeditions.every(a => a.rout > 0); if (rs || rb) { end = rs && rb ? 'bothrout' : rs ? 'Srout' : 'Brout'; if (!spec.playOn) break; } }
    if (first > 0 && idle > (spec.idleMax ?? 60)) { end = 'idle'; break; }
  }
  const sum = p => p.activeExpeditions.reduce((s, a) => s + Math.max(0, a.unitsLeft), 0);
  const s = sum(PS), b = sum(PB), k = Math.max(1, tc / dt);
  let win = s > 0 && b <= 0 ? 1 : b > 0 && s <= 0 ? -1 : 0;
  if (end === 'Srout') win = -1; if (end === 'Brout') win = 1;
  if (!end) end = 'time';
  return { s, b, sp: s / S.units, bp: b / B.units, t: tc, win, end, L: sumL / k, flS: flS / k, flB: flB / k, shS: shS / k, shB: shB / k, passT, passU, nocells, first };
}
// Poměr B:S, při kterém je bitva vyrovnaná (půlení intervalu v log měřítku)
export function breakeven(spec, lo = 0.4, hi = 8, it = 9) {
  const run = r => { const f = fight({ ...spec, B: { ...spec.B, units: spec.S.units * r } }); return f.win > 0 ? 1 : f.win < 0 ? -1 : f.end === 'idle' || f.end === 'time' ? 1 : -1; };
  if (run(hi) > 0) return hi; if (run(lo) < 0) return lo;
  let a = Math.log(lo), b = Math.log(hi); for (let i = 0; i < it; i++) { const c = (a + b) / 2; if (run(Math.exp(c)) > 0) a = c; else b = c; }
  return Math.exp((a + b) / 2);
}
