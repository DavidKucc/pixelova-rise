// Jak často padají hrady a co to rozhodne: node hrady.mjs zapasu hráčů odMapy [bez]
// „bez“ = zápas bez limitu, po 45 minutách hry to vzdá. A1 až A4 = nastavení počítačů jako u zapasy.mjs. Hraje nejvýš 14 zápasů najednou, jiný počet dá PROCESU.
import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const [,, first, count = '2', from = '4001', way] = process.argv, isEndless = way === 'bez';
if (process.env.JEDEN) await play(+first); else await all();

/** Odehraje jeden zápas a vypíše, co se v něm dělo s hrady a dobytými osadami. */
async function play(seed) {
  const { startGame, step } = await import('../hra/js/sim/game.js'), { S } = await import('../hra/js/sim/state.js');
  const opt = (k) => Object.fromEntries((process.env['A' + (k + 1)] || '').split(',').filter(Boolean).map(v => { const [a, b] = v.split(':'); return [a, +b]; }));
  startGame({ seed, isEndless, players: Array.from({ length: +count }, (_, k) => ({ isAI: true, ai: opt(k) })) });
  const falls = [], taken = [], limit = isEndless ? 2700 : 1200; let lead = null, sieges = 0;
  while (!S.over && S.time < limit) {
    step();
    for (const e of S.events) {
      if (e.kind === 'defeat') falls.push({ who: e.owner, by: e.by, at: Math.round(S.time) });
      if (e.kind === 'siege' && e.town?.isCastle) sieges++;
      if (e.kind === 'conquered' && e.from >= 0) { for (const t of taken) if (t.id === e.town.id && !t.end) t.end = S.time; taken.push({ id: e.town.id, at: S.time }); }
      if (e.kind === 'starved') for (const t of taken) if (t.id === e.town.id && !t.end) t.end = S.time;
    }
    S.events.length = 0;
    if (Math.round(S.time * 10) === 4800) { const v = S.players.map(p => p.share), top = Math.max(...v), who = v.indexOf(top); if (top - Math.max(...v.filter((_, i) => i !== who)) >= 0.03) lead = who; }
  }
  const end = S.over?.time ?? S.time, old = taken.filter(t => end - t.at >= 120);
  console.log(JSON.stringify({ seed, how: S.over?.reason ?? 'nerozhodnuto', winner: S.over?.winner ?? -1, minutes: end / 60, falls, sieges, lead, shares: S.players.map(p => 100 * p.share), taken: taken.length, old: old.length, lost: old.filter(t => t.end && t.end - t.at <= 120).length }));
}

/** Rozdělí zápasy mezi procesy a sečte je. */
async function all() {
  const seeds = Array.from({ length: +first }, (_, k) => +from + k), rows = [];
  await Promise.all(Array.from({ length: Math.min(Number(process.env.PROCESU || 14), seeds.length) }, async () => {
    while (seeds.length) await new Promise(done => {
      const child = spawn(process.execPath, [fileURLToPath(import.meta.url), seeds.shift(), count, from, way ?? ''], { env: { ...process.env, JEDEN: 1 }, stdio: ['ignore', 'pipe', 'inherit'] }); let text = '';
      child.stdout.on('data', d => { text += d; }); child.on('close', () => { for (const l of text.split('\n')) if (l[0] === '{') rows.push(JSON.parse(l)); done(); });
    });
  }));
  const mid = (v) => v.length ? [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)].toFixed(1) : '-', sum = (k) => rows.reduce((n, r) => n + r[k], 0), part = (a, b) => `${a} z ${b}`;
  const how = (k) => rows.filter(r => r.how === k).length, fell = rows.filter(r => r.falls.length), led = rows.filter(r => r.lead !== null), each = (f) => [0, 1, 2, 3].slice(0, +count).map(f).join(':');
  console.log(`${rows.length} zápasů, ${count} hráči, mapy ${from} až ${+from + rows.length - 1}${isEndless ? ', bez limitu' : ''}`);
  console.log(`  konec: poslední hrad ${how('castle')}, země ${how('land')}, čas ${how('time')}, nerozhodnuto ${how('nerozhodnuto')}; délka ${mid(rows.map(r => r.minutes))} min (od ${Math.min(...rows.map(r => r.minutes)).toFixed(1)})`);
  console.log(`  hrad padl v ${part(fell.length, rows.length)} zápasů (celkem ${rows.reduce((n, r) => n + r.falls.length, 0)}), první v ${mid(fell.map(r => r.falls[0].at / 60))}. minutě, nejdřív v ${fell.length ? (Math.min(...fell.map(r => r.falls[0].at)) / 60).toFixed(1) : '-'}.; kdo nějaký dobyl, vyhrál ${part(fell.filter(r => r.falls.some(f => f.by === r.winner)).length, fell.length)}; od prvního pádu do konce ${mid(fell.map(r => r.minutes - r.falls[0].at / 60))} min`);
  console.log(`  podle pořadí hráčů: výhry ${each(i => rows.filter(r => r.winner === i).length)}, země na konci ${each(i => (rows.reduce((n, r) => n + r.shares[i], 0) / rows.length).toFixed(1))} %, dobyl hradů ${each(i => rows.reduce((n, r) => n + r.falls.filter(f => f.by === i).length, 0))}, ztratil ${each(i => rows.reduce((n, r) => n + r.falls.filter(f => f.who === i).length, 0))}`);
  console.log(`  dobytých osad na zápas ${(sum('taken') / rows.length).toFixed(1)}, do dvou minut o ně dobyvatel zase přišel v ${(100 * sum('lost') / Math.max(1, sum('old'))).toFixed(0)} %; náskok 3 % země v 8. minutě vyhrál ${part(led.filter(r => r.lead === r.winner).length, led.length)}`);
}
